# Spike 02 — the AI loop

Save this file as `prompts/spike-02-ai-loop.md`, then in a **fresh** Claude Code session at the repo root: *"Read CLAUDE.md, then execute prompts/spike-02-ai-loop.md."*

---

Read `CLAUDE.md` and `docs/spec.md` first, then build Phase 2 on a feature branch `feat/spike-02-ai-loop`. Commit this brief under `prompts/` as part of the branch if it is not in the repo yet.

**Goal:** the magic moment. In the running viewer, the user types an instruction ("make the floor stone"), an LLM edits the world file, the server validates and writes it to disk, and the existing hot-reload polling makes the change appear in seconds. The world file stays the single source of truth — every accepted edit is an ordinary, reviewable git diff.

## Architecture (fixed — do not redesign)

1. **Server-side, as a Vite dev-server plugin.** Add a plugin in `vite.config.ts` using `configureServer` middleware that exposes `POST /api/edit` with JSON body `{ "world": string, "intent": string }`. The API key must never reach the client bundle; no separate server process.
2. **The endpoint flow:** validate that `world` matches `^[a-z0-9-]+$` (reject anything else — path traversal guard), resolve to `examples/<world>.json`, read the current JSON, call the Claude API (below), parse the response, validate the resulting document against `schema/world.schema.json` with ajv. On success: write the file to disk (2-space indent, trailing newline) and respond `{ "ok": true }` — the browser's existing polling does the rest; no new scene code. On validation failure: retry **once**, sending the validation errors back to the model with an instruction to fix them. If it fails again, respond `{ "ok": false, "errors": [...] }` and **do not touch the file**. API/network errors follow the same rule: file untouched, errors reported.
3. **Shared validation module.** Extract the ajv setup from `tools/validate.mjs` into one shared module used by both the CLI validator and the endpoint. One schema, one validator, two consumers.
4. **Stateless by design.** Each request is (current world + intent) → new world. No chat history, no session. The file is the state.

## The LLM call

- Dependency: `@anthropic-ai/sdk`. Key from `ANTHROPIC_API_KEY` (use Vite's `loadEnv` or `process.env`; `.env` is already gitignored — add a `.env.example` with the variable name and a comment).
- Model: read from env `EDIT_MODEL`, default `claude-sonnet-4-6`. `max_tokens: 4096`. Leave sampling parameters at their defaults (some newer models reject non-default sampling); determinism comes from the validation gate, not from temperature.
- **System prompt, built at request time:** role ("You edit declarative world files for a walkable 3D viewer"), the **full current schema file read from disk** (never a copied-in snapshot — it must not drift), a short conventions digest (meters, Y-up, player faces −Z, anchor semantics per type), and hard output rules: return ONLY the complete updated JSON document — no markdown fences, no commentary; preserve every object the intent does not touch; keep existing `id`s stable; give new objects sensible ids; use only schema types and material names — if the intent asks for something the schema lacks, approximate it with existing types instead of inventing properties.
- **User message:** the current world JSON followed by the user's intent, verbatim.
- Defensively strip accidental ``` fences from the response before `JSON.parse`.

## UI (minimal)

A slim command bar in the viewer: pressing `Enter` releases pointer lock and focuses the input; `Esc` closes it and re-locks. Submit shows a pending indicator; `ok: false` shows the errors in a small non-blocking panel; success needs no confirmation — the world visibly changes. No history UI, no streaming, no chat transcript.

## Docs & housekeeping

- Decision log entries in `docs/spec.md`: **D-009** full-document rewrite instead of JSON patches (revisit when worlds outgrow the context window or token cost bites); **D-010** the edit channel is a server-side file write reusing the existing hot reload — edits are git diffs by construction; **D-011** Vite middleware instead of a standalone server (revisit when the loop must run outside dev).
- Update `CLAUDE.md`: commands section (env setup, `.env.example`), and after merge set "Current phase" to Phase 3 (building blocks, see `docs/building-blocks.md`).
- Update `README.md`: an "AI loop" section with a three-line quickstart (copy `.env.example` → `.env`, add key, `npm run dev`, type an instruction).

## Out of scope (do not build)

Streaming responses, edit history or undo UI, auto-commit per edit, JSON patches, multi-file worlds, authentication, deploying the endpoint anywhere, prompt suggestions, and any change to Phase 1 rendering code beyond what the command bar needs.

## Definition of done (play it literally)

1. `.env` with a real key, `npm run dev`: type **"make the floor stone"** → the floor changes within seconds, no page reload.
2. **"add two more crates near the south wall"** → they appear; `git diff` shows only additions, existing ids unchanged.
3. **"put a door in the south wall that is always open"** → the south wall is split into segments plus a door with `opensOn: "always"`; you can walk through it.
4. Fault injection for the gate: a unit test (or a temporary hook) forces an invalid model response → the file on disk is untouched, the UI shows the validation errors, the retry path is exercised.
5. After every accepted edit, the world file still passes `npm run validate` and `python3 tools/validate.py` (by construction), and the git diff reads like a change a human would review.
6. Verify everything, then **stop on the feature branch and report** — merging to main happens after user review, like in spike 01.
