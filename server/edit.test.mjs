// Fault injection for the /api/edit validation gate (DoD item 4):
// an invalid model response must leave the world file untouched and
// exercise the retry path exactly once.
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { formatWorld, performEdit, resolveProvider, stripFences } from "./edit.mjs";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function makeFixtureRoot() {
  const root = mkdtempSync(join(tmpdir(), "blitz-edit-test-"));
  cpSync(join(REPO, "schema"), join(root, "schema"), { recursive: true });
  cpSync(join(REPO, "examples"), join(root, "examples"), { recursive: true });
  return root;
}

const worldPath = (root) => join(root, "examples", "room-01.json");
const validWorld = (name) =>
  JSON.stringify({
    formatVersion: 0,
    meta: { name },
    objects: [{ type: "floor", size: [10, 10] }],
  });

test("invalid model response: file untouched, retry exercised, errors reported", async () => {
  const root = makeFixtureRoot();
  const before = readFileSync(worldPath(root), "utf8");
  const calls = [];
  const callModel = async ({ messages }) => {
    calls.push(messages.length);
    return '{"formatVersion": 0, "meta": {}, "objects": []}'; // schema-invalid
  };

  const result = await performEdit({ root, world: "room-01", intent: "break it", callModel });

  assert.equal(result.ok, false);
  assert.ok(result.errors.length > 0);
  assert.equal(calls.length, 2, "must retry exactly once");
  assert.equal(calls[1], 3, "retry must carry the error feedback turn");
  assert.equal(readFileSync(worldPath(root), "utf8"), before, "file must be untouched");
  rmSync(root, { recursive: true, force: true });
});

test("retry succeeding on second attempt writes the file", async () => {
  const root = makeFixtureRoot();
  let attempt = 0;
  const callModel = async () => (++attempt === 1 ? "not json at all" : validWorld("Fixed"));

  const result = await performEdit({ root, world: "room-01", intent: "fix", callModel });

  assert.deepEqual(result, { ok: true });
  const written = readFileSync(worldPath(root), "utf8");
  assert.equal(JSON.parse(written).meta.name, "Fixed");
  assert.ok(written.endsWith("\n"), "trailing newline");
  rmSync(root, { recursive: true, force: true });
});

test("markdown fences are stripped before parsing", async () => {
  const root = makeFixtureRoot();
  const callModel = async () => "```json\n" + validWorld("Fenced") + "\n```";

  const result = await performEdit({ root, world: "room-01", intent: "x", callModel });

  assert.deepEqual(result, { ok: true });
  assert.equal(JSON.parse(readFileSync(worldPath(root), "utf8")).meta.name, "Fenced");
  rmSync(root, { recursive: true, force: true });
});

test("path traversal and bad world names are rejected before any I/O", async () => {
  const root = makeFixtureRoot();
  const before = readFileSync(worldPath(root), "utf8");
  const callModel = async () => {
    throw new Error("model must not be called");
  };

  for (const world of ["../secrets", "room 01", "Room-01", "", undefined, "a/b"]) {
    const result = await performEdit({ root, world, intent: "x", callModel });
    assert.equal(result.ok, false, `world name ${JSON.stringify(world)} must be rejected`);
  }
  assert.equal(readFileSync(worldPath(root), "utf8"), before);
  rmSync(root, { recursive: true, force: true });
});

test("API error: file untouched, error reported", async () => {
  const root = makeFixtureRoot();
  const before = readFileSync(worldPath(root), "utf8");
  const callModel = async () => {
    throw new Error("network down");
  };

  const result = await performEdit({ root, world: "room-01", intent: "x", callModel });

  assert.equal(result.ok, false);
  assert.match(result.errors[0], /network down/);
  assert.equal(readFileSync(worldPath(root), "utf8"), before);
  rmSync(root, { recursive: true, force: true });
});

test("formatWorld keeps diffs human-reviewable (golden-file style)", () => {
  // Fixed fixture — examples/ on disk is mutable state (live AI edits).
  const fixture = {
    formatVersion: 0,
    meta: {
      name: "Fixture",
      description:
        "A long description that pushes the meta object over the inline width so it wraps like the golden files do.",
      spawn: [0, 1, 3],
    },
    objects: [
      { type: "floor", id: "main-floor", size: [10, 10], material: "wood" },
      {
        type: "door",
        id: "north-door",
        pos: [0, 0, -5],
        size: [1.2, 2.1],
        material: "metal",
        behavior: { opensOn: "proximity", radius: 2 },
      },
    ],
  };
  const text = formatWorld(fixture);
  assert.deepEqual(JSON.parse(text), fixture, "formatting must not change the data");
  assert.ok(text.includes('"spawn": [0, 1, 3]'), "number arrays stay inline");
  assert.ok(
    text.includes('{ "type": "floor", "id": "main-floor", "size": [10, 10], "material": "wood" }'),
    "world objects stay on one line"
  );
  assert.ok(text.includes('"description"'), "meta wraps into its own lines");
  assert.equal(text.split("\n").length, 13, "12 compact lines plus the trailing newline");
});

test("provider resolution: explicit wins, credentials pick anthropic, else ollama fallback", () => {
  const saved = {
    EDIT_PROVIDER: process.env.EDIT_PROVIDER,
    ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY,
    ANTHROPIC_AUTH_TOKEN: process.env.ANTHROPIC_AUTH_TOKEN,
  };
  try {
    delete process.env.EDIT_PROVIDER;
    delete process.env.ANTHROPIC_API_KEY;
    delete process.env.ANTHROPIC_AUTH_TOKEN;

    assert.deepEqual(resolveProvider(undefined), { provider: "ollama", fallback: true });
    assert.deepEqual(resolveProvider("sk-ant-x"), { provider: "anthropic", fallback: false });

    process.env.ANTHROPIC_API_KEY = "sk-ant-x";
    assert.deepEqual(resolveProvider(undefined), { provider: "anthropic", fallback: false });

    process.env.EDIT_PROVIDER = "ollama"; // explicit beats credentials
    assert.deepEqual(resolveProvider("sk-ant-x"), { provider: "ollama", fallback: false });
  } finally {
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test("openai-compat provider: end-to-end against a fake endpoint", async (t) => {
  const requests = [];
  const fake = createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      requests.push({ url: req.url, auth: req.headers.authorization, body: JSON.parse(body) });
      res.setHeader("content-type", "application/json");
      res.end(
        JSON.stringify({ choices: [{ message: { role: "assistant", content: validWorld("From Fake") } }] })
      );
    });
  });
  await new Promise((r) => fake.listen(0, r));
  const port = fake.address().port;

  const saved = { ...process.env };
  t.after(() => {
    fake.close();
    process.env = saved;
  });
  process.env.EDIT_PROVIDER = "openai-compat";
  process.env.OPENAI_BASE_URL = `http://localhost:${port}/v1/`; // trailing slash on purpose
  process.env.OPENAI_API_KEY = "sk-test";
  process.env.EDIT_MODEL = "fake-model";

  const root = makeFixtureRoot();
  const result = await performEdit({ root, world: "room-01", intent: "x" }); // no injected callModel
  assert.deepEqual(result, { ok: true });
  assert.equal(JSON.parse(readFileSync(worldPath(root), "utf8")).meta.name, "From Fake");
  assert.equal(requests[0].url, "/v1/chat/completions");
  assert.equal(requests[0].auth, "Bearer sk-test");
  assert.equal(requests[0].body.model, "fake-model");
  assert.equal(requests[0].body.messages[0].role, "system");
  rmSync(root, { recursive: true, force: true });
});

test("openai-compat provider: missing config yields a readable error, file untouched", async (t) => {
  const saved = { ...process.env };
  t.after(() => {
    process.env = saved;
  });
  process.env.EDIT_PROVIDER = "openai-compat";
  delete process.env.OPENAI_BASE_URL;
  delete process.env.OPENAI_API_KEY;

  const root = makeFixtureRoot();
  const before = readFileSync(worldPath(root), "utf8");
  const result = await performEdit({ root, world: "room-01", intent: "x" });
  assert.equal(result.ok, false);
  assert.match(result.errors[0], /OPENAI_BASE_URL, OPENAI_API_KEY and EDIT_MODEL/);
  assert.equal(readFileSync(worldPath(root), "utf8"), before);
  rmSync(root, { recursive: true, force: true });
});

test("stripFences leaves plain JSON alone", () => {
  assert.equal(stripFences('{"a": 1}'), '{"a": 1}');
  assert.equal(stripFences('```\n{"a": 1}\n```'), '{"a": 1}');
  assert.equal(stripFences('```json\n{"a": 1}\n```'), '{"a": 1}');
});
