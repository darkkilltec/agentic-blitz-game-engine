# CLAUDE.md — project constitution

Agentic Blitz is an AI-native game creation platform: worlds are declarative, schema-validated JSON; agents build, humans review diffs and play. Read `docs/spec.md` before making non-trivial changes — it is the source of truth for vision, conventions, and the decision log.

## Prime rules

1. **The schema is law.** `schema/world.schema.json` defines the world format. Never invent object types, properties, or material names that are not in the schema. If something is missing, propose a schema change explicitly (schema + spec + golden examples in one commit).
2. **Golden files must always validate.** After any change to `schema/` or `examples/`, run `python3 tools/validate.py` and make it pass before committing.
3. **Prefer the highest expression layer.** Declarative data > building block > generated code. Dropping down a layer requires a decision-log entry in `docs/spec.md`.
4. **Every schema default is real.** If you add an optional property, give it a `default` and make the viewer apply it.
5. **Small, reviewable diffs.** One concern per commit. Imperative, conventional-style commit messages (`feat:`, `fix:`, `docs:`, `chore:`).
6. **Log decisions.** Any architectural choice (library, format, convention) gets a row in the decision log with rationale and a revisit condition.
7. **Stay in scope.** Do not build features from later roadmap phases "while you're at it." The current phase and task are listed below.
8. **English** for all code, comments, and docs.

## Repository map

```
schema/world.schema.json    world format (normative)
examples/room-01.json       golden world — must always validate
docs/spec.md                vision, MVP, conventions, roadmap, decision log
docs/building-blocks.md     planned behavior vocabulary
prompts/                    scoped task briefs for agent sessions
tools/validate.py           validates all examples against the schema
```

## Commands

```
npm install                   # once
cp .env.example .env          # once — add your ANTHROPIC_API_KEY (enables the AI loop)
npm run dev                   # start the viewer (Vite dev server + /api/edit)
npm run validate              # validate all example worlds (ajv)
npm run test                  # server-side tests (edit flow validation gate)
npm run build                 # typecheck + production build

pip install jsonschema        # once (Python toolchain)
python3 tools/validate.py     # validate all example worlds (jsonschema)
```

`npm run validate` and `python3 tools/validate.py` are behaviorally equivalent; both must pass. The viewer runs without a `.env`; only the AI editing loop needs the key.

## Current phase

**Phase 3 — building blocks.** The planned behavior vocabulary is `docs/building-blocks.md`; the roadmap row in `docs/spec.md` defines the exit criterion (first 5 blocks with tests, observer channel). Phases 1 (viewer, `prompts/spike-01-viewer.md`) and 2 (AI loop, `prompts/spike-02-ai-loop.md`) are done.
