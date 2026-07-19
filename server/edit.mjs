// The /api/edit flow: (current world + intent) -> validated world file write.
// Stateless by design — the file is the state. The model call is injectable so
// the validation gate is testable without the network (server/edit.test.mjs).
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import { createWorldValidator } from "../tools/validator.mjs";

const WORLD_NAME_RE = /^[a-z0-9-]+$/;
const DEFAULT_ANTHROPIC_MODEL = "claude-sonnet-4-6";
const DEFAULT_OLLAMA_MODEL = "qwen2.5:7b";

const CONVENTIONS = `Conventions (see the schema for the normative definitions):
- Units are meters; the coordinate system is right-handed with Y up; the ground plane is XZ.
- The player spawns at meta.spawn (an eye position) facing -Z. "North" is -Z, "south" is +Z, "east" is +X, "west" is -X.
- Anchors: box.pos is the center of the box; door.pos is the bottom-center of the door; floor.pos is the center of the floor plane; a wall runs from "from" (one bottom corner) to "to" (the opposite top corner), height = to.y - from.y.
- Doors occupy gaps that are modeled explicitly: to put a door into a wall, split the wall into segments that leave a gap of the door's width, and place the door in the gap.
- rotationY is degrees around Y, counterclockwise seen from above. Colors are 6-digit hex strings.`;

const OUTPUT_RULES = `Output rules (hard requirements):
- Return ONLY the complete updated JSON document. No markdown fences, no commentary, no explanations.
- Preserve every object the intent does not touch, byte-for-byte where possible.
- Keep existing "id" values stable. Give new objects sensible lowercase-kebab ids.
- Use only object types, properties, and material names that exist in the schema. If the intent asks for something the schema lacks, approximate it with existing types instead of inventing properties.`;

function buildSystemPrompt(schemaText) {
  return [
    "You edit declarative world files for a walkable 3D viewer. You receive the current world JSON and a user intent, and you return the complete updated world JSON.",
    "The world format is defined by this JSON Schema (normative):",
    schemaText,
    CONVENTIONS,
    OUTPUT_RULES,
  ].join("\n\n");
}

// Keep AI edits reviewable as git diffs: number arrays and short objects stay
// inline, matching the hand-written style of the golden files (DoD 5).
const INLINE_WIDTH = 160;

function fmtInline(value) {
  if (Array.isArray(value)) return `[${value.map(fmtInline).join(", ")}]`;
  if (value && typeof value === "object") {
    const entries = Object.entries(value).map(([k, v]) => `${JSON.stringify(k)}: ${fmtInline(v)}`);
    return `{ ${entries.join(", ")} }`;
  }
  return JSON.stringify(value);
}

function fmtValue(value, indent) {
  const inline = fmtInline(value);
  if (indent.length + inline.length <= INLINE_WIDTH) return inline;
  if (Array.isArray(value)) {
    const items = value.map((v) => `${indent}  ${fmtValue(v, indent + "  ")}`);
    return `[\n${items.join(",\n")}\n${indent}]`;
  }
  if (value && typeof value === "object") {
    const entries = Object.entries(value).map(
      ([k, v]) => `${indent}  ${JSON.stringify(k)}: ${fmtValue(v, indent + "  ")}`
    );
    return `{\n${entries.join(",\n")}\n${indent}}`;
  }
  return inline;
}

export function formatWorld(world) {
  return fmtValue(world, "") + "\n";
}

/** Strip accidental ``` fences from a model response. */
export function stripFences(text) {
  const trimmed = text.trim();
  const match = trimmed.match(/^```(?:json)?\s*\n([\s\S]*?)\n```$/);
  return match ? match[1] : trimmed;
}

function anthropicCallModel(apiKey) {
  const client = apiKey ? new Anthropic({ apiKey }) : new Anthropic();
  const model = process.env.EDIT_MODEL || DEFAULT_ANTHROPIC_MODEL;
  return async ({ system, messages }) => {
    const response = await client.messages.create({
      model,
      max_tokens: 4096,
      system,
      messages,
    });
    return response.content
      .filter((block) => block.type === "text")
      .map((block) => block.text)
      .join("");
  };
}

// EDIT_PROVIDER=ollama: run edits against a local Ollama (D-012). Free and
// offline; good for simple edits, weaker on multi-object geometry — the
// validation gate applies either way.
function ollamaCallModel() {
  const url = process.env.OLLAMA_URL || "http://localhost:11434";
  const model = process.env.EDIT_MODEL || DEFAULT_OLLAMA_MODEL;
  return async ({ system, messages }) => {
    const res = await fetch(`${url}/api/chat`, {
      method: "POST",
      body: JSON.stringify({
        model,
        stream: false,
        think: false,
        messages: [{ role: "system", content: system }, ...messages],
        options: { num_ctx: 8192 },
      }),
    });
    if (!res.ok) throw new Error(`Ollama HTTP ${res.status} (is \`ollama serve\` running at ${url}?)`);
    const data = await res.json();
    if (data.error) throw new Error(data.error);
    return data.message.content;
  };
}

/**
 * Provider resolution (D-017): an explicit EDIT_PROVIDER always wins; without
 * one, Anthropic is used when credentials exist, else we fall back to local
 * Ollama — loudly, so quality differences are never a silent surprise.
 */
export function resolveProvider(apiKey) {
  if (process.env.EDIT_PROVIDER) {
    return { provider: process.env.EDIT_PROVIDER, fallback: false };
  }
  if (apiKey || process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN) {
    return { provider: "anthropic", fallback: false };
  }
  return { provider: "ollama", fallback: true };
}

// EDIT_PROVIDER=openai-compat: any OpenAI-compatible endpoint (D-018) —
// DeepSeek, Hugging Face Inference Providers, GitHub Models, Gemini, Groq,
// OpenRouter. Configured entirely via OPENAI_BASE_URL / OPENAI_API_KEY /
// EDIT_MODEL; plain fetch, no extra dependency.
function openAICompatCallModel() {
  const base = (process.env.OPENAI_BASE_URL || "").replace(/\/+$/, "");
  const apiKey = process.env.OPENAI_API_KEY;
  const model = process.env.EDIT_MODEL;
  return async ({ system, messages }) => {
    if (!base || !apiKey || !model) {
      throw new Error(
        "EDIT_PROVIDER=openai-compat needs OPENAI_BASE_URL, OPENAI_API_KEY and EDIT_MODEL in .env"
      );
    }
    const res = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model,
        max_tokens: 4096,
        messages: [{ role: "system", content: system }, ...messages],
      }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      // Some providers (e.g. Gemini's OpenAI layer) wrap the error in an array.
      const err = Array.isArray(data) ? data[0]?.error : data?.error;
      throw new Error(`${base} HTTP ${res.status}: ${err?.message ?? "unknown error"}`);
    }
    const text = data?.choices?.[0]?.message?.content;
    if (typeof text !== "string" || text === "") {
      throw new Error("Provider returned no text content");
    }
    return text;
  };
}

function defaultCallModel(apiKey) {
  const { provider, fallback } = resolveProvider(apiKey);
  if (fallback) {
    console.log(
      "[edit] no Anthropic credentials found — falling back to local Ollama " +
        "(quality differs; set ANTHROPIC_API_KEY or EDIT_PROVIDER in .env to choose explicitly)"
    );
  }
  switch (provider) {
    case "ollama":
      return ollamaCallModel();
    case "openai-compat":
      return openAICompatCallModel();
    case "anthropic":
      return anthropicCallModel(apiKey);
    default:
      return async () => {
        throw new Error(
          `Unknown EDIT_PROVIDER "${provider}" — use anthropic, ollama, or openai-compat`
        );
      };
  }
}

/**
 * Perform one edit. Returns { ok: true } or { ok: false, errors: [...] }.
 * The world file is written only when the edited document validates;
 * on any failure (validation twice, API error) the file is untouched.
 */
export async function performEdit({ root, world, intent, callModel, apiKey }) {
  if (typeof world !== "string" || !WORLD_NAME_RE.test(world)) {
    return { ok: false, errors: [`Invalid world name: ${JSON.stringify(world)}`] };
  }
  if (typeof intent !== "string" || intent.trim() === "") {
    return { ok: false, errors: ["Missing intent."] };
  }

  const worldPath = join(root, "examples", `${world}.json`);
  const schemaPath = join(root, "schema", "world.schema.json");

  let currentText, schemaText, validateWorld;
  try {
    currentText = readFileSync(worldPath, "utf8");
    JSON.parse(currentText); // refuse to edit a world that is already broken
    schemaText = readFileSync(schemaPath, "utf8");
    validateWorld = createWorldValidator(schemaPath);
  } catch (exc) {
    return { ok: false, errors: [`Could not load world or schema: ${exc.message}`] };
  }

  const system = buildSystemPrompt(schemaText);
  const messages = [
    {
      role: "user",
      content: `Current world JSON:\n\n${currentText}\n\nUser intent: ${intent}`,
    },
  ];
  const call = callModel ?? defaultCallModel(apiKey);

  let lastErrors = [];
  for (let attempt = 0; attempt < 2; attempt++) {
    let responseText;
    try {
      responseText = await call({ system, messages });
    } catch (exc) {
      return { ok: false, errors: [`Model call failed: ${exc.message}`] };
    }

    let edited;
    try {
      edited = JSON.parse(stripFences(responseText));
      lastErrors = validateWorld(edited);
    } catch (exc) {
      lastErrors = [`Response is not valid JSON: ${exc.message}`];
    }

    if (edited !== undefined && lastErrors.length === 0) {
      writeFileSync(worldPath, formatWorld(edited));
      return { ok: true };
    }

    // Retry once, feeding the errors back to the model.
    messages.push(
      { role: "assistant", content: responseText },
      {
        role: "user",
        content: `That document is invalid. Fix these errors and return ONLY the corrected complete JSON document:\n${lastErrors.join("\n")}`,
      }
    );
  }

  return { ok: false, errors: lastErrors };
}
