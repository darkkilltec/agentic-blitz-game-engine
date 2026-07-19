# Agentic Blitz — Specification

**Status:** v0 draft · **Last updated:** 2026-07-18 · **Codename:** `agentic-blitz-game-engine` (rename expected; GitHub redirects old repo URLs)

This document is the project's constitution. Agents and humans read it before changing anything. When reality and this document disagree, fix one of them in the same pull request.

## Vision

Agentic Blitz is an AI-native game creation platform: you describe a world in natural language and walk through it in your browser seconds later. Worlds are declarative, schema-validated data — not code — so AI agents can create and modify them reliably. Behavior comes from a curated library of tested, parameterizable building blocks; generated code is a rare, sandboxed escape hatch. Every agent change is verifiable (schema validation, tests, visual and state feedback) and diffable (git), with humans reviewing and playing rather than typing. The renderer is replaceable: the world format is the source of truth, starting with a browser Three.js viewer and growing toward a full engine layer (Godot + MCP) as needs harden.

## The bet

Classical tools optimize formats for human writing ergonomics. In the agentic era the primary author is a model, and the design criterion shifts to **verifiability**: can a machine check the output before it reaches the engine, and can a human audit the diff afterwards? Constraints are not a limitation here — they are what makes agent output reliable. A schema-validated world format plus a tested block library gives agents a space in which they can barely go wrong, and a code escape hatch covers the genuinely novel rest.

## MVP definition

> One room, described via prompt, walkable in the browser.

Acceptance criteria, in order of delivery:

1. The viewer loads `examples/room-01.json` and renders it (floor, walls, boxes, lights, door).
2. First-person controls: WASD + mouse look (pointer lock), spawn at `meta.spawn`, facing −Z.
3. The door with `behavior.opensOn = "proximity"` animates open when the player is within `radius`.
4. Editing the world file reloads the scene automatically (hot reload).
5. Invalid worlds never render silently: schema validation on load with a readable error overlay.
6. (Phase 2) A prompt field sends the current world + user intent to an LLM, receives an edited world JSON, validates it, and hot-reloads on success.

## Non-goals for v0

Multiplayer, accounts, moderation tooling, generative 3D assets, skeletal animation, real physics (a simple collision approximation is enough), mobile controls, and any in-browser visual editor. These are all real, later — see roadmap.

## Architecture north star

Two structures from the design phase govern everything.

**The layer stack.** Human (intent, diff review, playtesting) → agent orchestration → tool API (MCP) → engine core → export. The feedback channel from engine back to agents — screenshots, structured state, logs, input injection — is the actual product; an agent that cannot observe results is generating blindly. In Phase 1–2 the "engine" is a Three.js viewer and the "tool API" is a validate-and-reload loop; the shape stays the same as the stack matures toward Godot + MCP.

**The three expression layers.** (1) Declarative world data covers structure: objects, properties, placement — verified by JSON Schema. (2) Building blocks cover common behavior: doors, switches, triggers, platforms — verified by per-block tests. (3) Generated code is the escape hatch for novel behavior — verified by sandbox + unit tests. Content should live as high in this stack as possible; pushing something down a layer requires a decision-log entry.

## World format v0

Normative definition: [`schema/world.schema.json`](../schema/world.schema.json). Golden example: [`examples/room-01.json`](../examples/room-01.json). The schema wins over prose if they conflict.

### Conventions

| Topic | Convention |
|---|---|
| Units | Meters. Sizes and positions are floats. |
| Axes | Right-handed, **Y up** (Three.js default). Ground plane is XZ. |
| Facing | Player initially looks along **−Z**. `rotationY` is degrees around Y, counterclockwise seen from above. |
| Anchors | `box.pos` = center of the box. `door.pos` = bottom-center. `floor.pos` = center of the plane. `wall` uses `from` (bottom corner) → `to` (opposite top corner); height = `to.y − from.y`. `switch.pos` = bottom-center. `pressure-plate.pos` = center, on the floor surface. `zone-trigger.pos` = center of the volume. `pickup-key.pos` = center. |
| Signals | Blocks send `activate` / `deactivate` / `toggle` to the objects listed in `targets` (by `id`). A `switch` sends `toggle` per use; a `pressure-plate` sends `activate` while pressed and `deactivate` on release; a `zone-trigger` sends `activate` to `onEnter` targets and `deactivate` to `onExit` targets. v0 receivers: doors with `opensOn: "switch"`. Duplicate ids and dangling target ids fail validation. |
| Colors | 6-digit hex strings (`#ffd9a0`). |
| Materials | Named enum from a curated set; the viewer maps names to colors/textures. Agents never invent material names. |
| IDs | Optional, lowercase-kebab. Required in practice once behaviors reference other objects. |
| Defaults | Every optional property has a schema default; the viewer applies them. A minimal world stays minimal. |

### Evolution rules

`formatVersion` is a single integer, currently `0`. Additive, backward-compatible changes (new optional properties, new object types, new enum values) do not bump it. Breaking changes bump it and ship with a migration note in this file. Every schema change updates the golden examples in the same commit and must pass `python3 tools/validate.py`.

## Feedback loop

What agents must eventually be able to do, and when it lands:

| Capability | Phase |
|---|---|
| Validate a world without rendering it | 0 (done — `tools/validate.py`) |
| Render a world and hot-reload on change | 1 |
| Edit the world via LLM with schema-checked output | 2 |
| Capture screenshots of the running viewer (CDP/Playwright) | 3 (done — `tools/observe.mjs --shot`) |
| Query structured runtime state (player pos, door states, FPS) | 3 (done — `GET /api/state`, `tools/observe.mjs`) |
| Inject inputs / replay recorded input sequences as tests | 3 (done headlessly — scripted inputs against `src/sim/`, see `test/`) |
| Same capabilities against a native engine (Godot headless + MCP) | 4 |

## Roadmap

| Phase | Deliverable | Exit criterion |
|---|---|---|
| 0 — Founding | Spec, schema v0, golden example, validation | `validate.py` passes; this document exists |
| 1 — Viewer spike | Three.js viewer per `prompts/spike-01-viewer.md` | JSON in, walkable room out, hot reload, validation overlay |
| 2 — AI loop | Prompt → world edit → validate → reload | The magic-moment demo: describe a change, see it in seconds |
| 3 — Building blocks | First 5 blocks from `docs/building-blocks.md`, each with tests; observer channel (state + screenshots) | An agent builds a small "puzzle room" unattended and verifies it |
| 4 — Engine layer | Godot headless renders the same format; MCP server exposes the tool API | `room-01.json` renders comparably in browser and Godot |
| 5 — Platform | Shareable world links, curated asset/prop library, moderation stance | A stranger plays a world you described |

## Decision log

| # | Date | Decision | Rationale | Revisit when |
|---|---|---|---|---|
| D-001 | 2026-07 | Wrap/compose existing tech instead of building an engine from scratch | Rendering/physics are solved; the innovation is the agent layer above | Never, realistically |
| D-002 | 2026-07 | Declarative-first, three expression layers (data → blocks → code) | Verifiability per layer; avoids reinventing a programming language in JSON | If blocks cover <50% of real requests |
| D-003 | 2026-07 | Three.js (Vite) for the spike, not Godot web export | Iteration speed; spike tests the product thesis, not the engine thesis; renderer is replaceable by design | Phase 4 |
| D-004 | 2026-07 | 3D rooms from day one, not 2D | The wow moment is the product promise; primitive-based 3D is barely harder | If spike stalls >2 weeks |
| D-005 | 2026-07 | JSON + JSON Schema, not YAML or a custom DSL | Best tooling, constrained decoding support, trivial for LLMs to emit | If hand-editing pain dominates |
| D-006 | 2026-07 | Repository language is English | Open-source reach; models handle English specs best | Community says otherwise |
| D-007 | 2026-07 | Codename `agentic-blitz-game-engine`, rename allowed | Naming later is cheap: GitHub redirects renamed repos | At public launch |
| D-008 | 2026-07 | Doors occupy gaps modeled explicitly (split wall segments) | Keeps geometry declarative; no CSG in v0 | If authoring pain appears |
| D-009 | 2026-07 | AI edits rewrite the full world document, not JSON patches | Simplest correct thing; the validation gate checks a whole document; worlds are small | When worlds outgrow the context window or token cost bites |
| D-010 | 2026-07 | The edit channel is a server-side file write reusing the existing hot reload | World file stays the single source of truth; edits are git diffs by construction; no new scene code | If the loop needs to run without a writable checkout |
| D-011 | 2026-07 | Vite dev-server middleware instead of a standalone server | One process, key stays server-side, zero deployment surface | When the loop must run outside dev |
| D-012 | 2026-07 | Optional local edit provider (`EDIT_PROVIDER=ollama`, default model `qwen2.5:7b`); Claude API stays the default | Test/build the loop free and offline; benchmarked viable for property edits and adding objects, fails multi-object geometry (wall splits) — the validation gate applies either way | When local models handle the door/wall-split intent, or Phase 3 blocks need stronger semantics |
| D-013 | 2026-07 | Behavior layer is a pure TS module (`src/sim/`), shared by browser viewer and headless Node tests | Blocks must be testable headlessly per the catalog's acceptance rule; rendering stays a replaceable consumer | Phase 4, when the engine layer needs its own runtime |
| D-014 | 2026-07 | Signals are flat `targets[]` id lists with three verbs (activate/deactivate/toggle); no conditional logic in data | Per building-blocks.md design rules — a block needing branching config is two missing blocks or an escape-hatch case | If blocks start needing branching config |
| D-015 | 2026-07 | Observer channel = state endpoint (`/api/state`) + screenshot script (`tools/observe.mjs`); no input-injection API | The headless sim harness covers input replay; the network surface stays minimal | Phase 4, when MCP exposes the tool API |
| D-016 | 2026-07 | Emissive materials enter the curated set, starting with `lava` | The "make the floor lava" edit showed the expressiveness gap: without emissives, models approximate mood with sky/ambient hacks | When more emissives are wanted (crystal, screen, neon) — consider a generic `emissive` property instead of more enum values |
| D-017 | 2026-07 | No credentials + no explicit `EDIT_PROVIDER` → loud fallback to local Ollama (server log) | Fresh clones get a working loop out of the box; loudness prevents blaming the system for local-model quality | If provider count grows beyond two — then a real provider registry |
| D-018 | 2026-07 | Generic `openai-compat` provider (base URL + key + model from env) instead of per-vendor integrations | One plain-fetch provider covers DeepSeek, HF Inference Providers, GitHub Models, Gemini, Groq, OpenRouter; provider choice becomes a `.env` concern | If a vendor needs non-OpenAI request shapes (then revisit the D-017 registry note) |

## Open questions

How the curated prop/asset library is referenced (by id? with versioning?). Which physics approach Phase 3+ uses (simple AABB vs. a real engine). Whether the Phase 2 LLM edits whole worlds or emits JSON patches. Multiplayer architecture. Moderation stance for user-described worlds. Record answers here as decisions when they're made.
