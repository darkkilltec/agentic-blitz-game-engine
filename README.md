# Agentic Blitz

> Describe a world. Walk through it seconds later.

An experiment in AI-native game creation. Worlds are declarative, schema-validated JSON — not code — so AI agents can build and modify them reliably, humans review diffs and play, and the renderer stays replaceable.

**Status:** pre-alpha, design phase. The world format, spec, and validation exist; the browser viewer is the next step. Codename `agentic-blitz-game-engine` — a rename later is expected and cheap (GitHub redirects old repo URLs).

## The thesis

Classical engines optimize file formats for humans typing in IDEs. In the agentic era the primary author is a model, and the design criterion shifts to **verifiability**: machine-checkable before it reaches the engine, human-auditable as a diff afterwards. Three expression layers make that concrete — declarative world data (checked by JSON Schema), a curated library of tested behavior building blocks, and generated code only as a sandboxed escape hatch. Constraints are the feature: they are what lets agents build without breaking things.

The long-term shape is a platform in the spirit of Roblox — curated assets, composable behaviors, instant results — with an engine-grade tool layer (MCP, observer channel, feedback loop) underneath that can later stand on its own.

## Repository layout

```
schema/world.schema.json    the world format (normative source of truth)
examples/room-01.json       golden example world — must always validate
docs/spec.md                vision, MVP, conventions, roadmap, decision log
docs/building-blocks.md     the planned behavior vocabulary
prompts/spike-01-viewer.md  task brief for the Phase 1 viewer
tools/validate.py           validates all examples against the schema
CLAUDE.md                   constitution for agent coding sessions
```

## Getting started

```bash
pip install jsonschema
python3 tools/validate.py
```

## Running the viewer

```bash
npm install
npm run dev
```

Open the printed URL (default http://localhost:5173), click into the scene, and walk with WASD + mouse look. The viewer loads `examples/room-01.json` by default; pick another world with `?world=<name>`. Editing the world file hot-reloads the scene in place; an invalid world shows a full-screen error overlay instead of rendering. `npm run validate` checks all example worlds against the schema (same behavior as `python3 tools/validate.py`).

## AI loop

```bash
cp .env.example .env   # then put your ANTHROPIC_API_KEY in .env
npm run dev
# in the viewer: press Enter, type "make the floor stone", press Enter
```

The instruction goes to a dev-server endpoint that asks Claude for the complete edited world, validates it against the schema (with one retry on validation errors), and writes it to `examples/<world>.json` — the running scene updates via the existing hot reload, and the change is an ordinary `git diff`. Invalid results never touch the file.

No API key (or offline)? Set `EDIT_PROVIDER=ollama` in `.env` to run edits against a local Ollama (`ollama pull qwen2.5:7b` once). Fine for simple edits — changing properties, adding objects; multi-object geometry (e.g. putting a door into a wall) is where the Claude API earns its keep.

## Roadmap (condensed)

Founding docs ✅ → browser viewer spike → AI editing loop (prompt → validated world edit → hot reload) → behavior building blocks + observer channel → engine layer (Godot headless + MCP) → shareable worlds. Details and exit criteria in [`docs/spec.md`](docs/spec.md).

## Contributing

Too early for process. Open an issue with ideas, or read `docs/spec.md` and argue with the decision log.

## License

MIT — see [`LICENSE`](LICENSE).
