# Spike 03 — building blocks & observer channel

To execute: in a Claude Code session at the repo root: *"Read CLAUDE.md, then execute prompts/spike-03-building-blocks.md."*

---

Read `CLAUDE.md`, `docs/spec.md`, and `docs/building-blocks.md` first, then build Phase 3 on a feature branch `feat/spike-03-building-blocks`. Work in **small commits, one concern each** — this phase has several separable concerns (see numbered work items); do not squash them into one.

**Goal:** the first five behavior blocks from the catalog, composable through signals, each testable headlessly — plus an observer channel so an agent can *verify* what its edit did instead of generating blindly. Exit criterion (roadmap): an agent can build a small puzzle room unattended and verify it.

## Work items (in order, one commit each minimum)

### 1. Behavior layer, separated from rendering

Extract behavior/state logic out of the viewer into a pure module (`src/sim/`, no three.js imports) that both the browser viewer and headless Node tests consume. It owns: world state (door open/closed, switch on/off, keys held, triggers fired), a fixed-step `tick(state, inputs, dt)`, the signal bus, and player representation (position + an `interact` action). The existing door proximity logic moves here — the viewer keeps only rendering and input capture. This is the load-bearing refactor; do it first and keep the viewer behavior pixel-identical (same DoD as spike 01 still passes).

### 2. Schema extension for signals (schema + spec + golden examples in ONE commit)

Additive, no `formatVersion` bump. Per `docs/building-blocks.md`: blocks communicate through object `id`s and three signals — `activate`, `deactivate`, `toggle`. Concretely:

- `id` stays optional in general but becomes **required for any object referenced by a `targets` list** (validated by the shared validator: dangling target ids are an error — extend `tools/validator.mjs` and `tools/validate.py` equivalently).
- New object types: `switch` (`targets[]`, `once`), `pressure-plate` (`targets[]`, `minWeight` may be deferred — plates react to the player in v0), `zone-trigger` (`size`, `onEnter[]`, `onExit[]`, `once`), `pickup-key` (`keyId`, `respawn`).
- `door.behavior.opensOn` gains `switch` and `key` variants (`linkedTo` implicit via targets, `keyId`).
- Conventions rows in `docs/spec.md` for anchors of the new types; every optional property gets a schema `default` the viewer applies (prime rule 4).

### 3. The five blocks, each with headless tests

`door` (extended), `switch`, `pressure-plate`, `zone-trigger`, `pickup-key`. A block ships only with (a) its schema fragment (item 2), (b) headless tests — given a world and a scripted input sequence (timed moves + interacts), assert the end state — and (c) a one-paragraph doc row updated in `docs/building-blocks.md` (planned → implemented). Test harness runs under `npm run test` (node:test, like `server/edit.test.mjs`).

### 4. Viewer support

Minimal renderings with existing materials: switch = small lever box that visibly flips; pressure plate = thin plate that lowers when stood on; pickup-key = small floating box that disappears on pickup; zone-trigger = invisible (render a wireframe outline only with `?debug=1`). Interaction key: `E` within ~1.5 m. Update the hint text.

### 5. Observer channel (dev server)

- The viewer POSTs its runtime state (player position, per-block state, fps) to the dev server on an interval; `GET /api/state` returns the latest snapshot as JSON. Same vite-plugin pattern as `/api/edit`.
- `tools/observe.mjs`: a small script that captures a screenshot of the running viewer to a file (puppeteer-core against system Chrome — flags that work on this machine are documented in the script) and/or dumps `GET /api/state`. This is the agent-facing feedback loop from the spec's layer stack.
- Update the feedback-loop table in `docs/spec.md` (capabilities now landed).

### 6. Golden puzzle room

`examples/puzzle-01.json`: spawn → pick up a key behind a proximity door → key opens a `key` door → a switch and a pressure plate both target a final `switch` door → walkable to the end. Must validate with both validators and be fully playable. This is the world the headless integration test replays end-to-end.

### 7. (Optional, separate commit, only if everything above is green) Emissive materials

Add `lava` to the material enum: schema + spec + viewer mapping (emissive orange, subtle glow) + a golden-example usage in one commit — the fix for the "make the floor lava" finding. If time or review capacity is tight, skip; it has its own decision-log row either way.

## Decision log entries

**D-013** behavior layer as pure TS module shared browser/headless (rationale: blocks must be "testable headlessly" per the catalog's acceptance rule; revisit when the engine layer lands in Phase 4). **D-014** signals as flat `targets[]` id lists with three verbs, no conditional logic in data (per building-blocks.md design rules; revisit if blocks start needing branching config). **D-015** observer channel = state endpoint + screenshot script, no input injection API yet (headless harness covers replay; revisit in Phase 4 with MCP).

## Out of scope (do not build)

Blocks #6–17 from the catalog (collectible, counter, timer, teleporter, platforms, NPCs, …), real physics, sounds, block-editing UI, any change to the AI-loop code (the system prompt reads the schema from disk — it picks the extension up automatically; verifying that is part of the DoD), multiplayer, Godot, MCP.

## Definition of done (play it literally)

1. `npm run test`: all block tests + the puzzle-01 end-to-end replay pass headlessly.
2. Both validators pass on all examples; a world with a dangling `targets` id **fails** validation with a readable error.
3. Manual: walk puzzle-01 start to finish in the browser — key pickup, key door, switch, pressure plate, final door.
4. `curl /api/state` while walking shows live player position and block states; `tools/observe.mjs` writes a real screenshot.
5. Spike-01 DoD still holds on room-01 (no behavior regression from the refactor).
6. The magic-moment check: via the command bar, ask the AI to "add a switch near the crates that opens the north door" → works without any prompt-code change, because the schema in the system prompt already contains the new types.
7. Stop on the feature branch and report — merge after user review, as in spikes 01/02.
