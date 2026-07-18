# Spike 01 — world viewer

Copy everything below into Claude Code (or any coding agent) at the repository root.

---

Read `CLAUDE.md` and `docs/spec.md` first, then build the Phase 1 viewer spike.

**Goal:** a minimal browser viewer that renders `examples/room-01.json` as a walkable first-person scene, per `schema/world.schema.json`.

**Stack:** Vite + vanilla TypeScript + `three` + `ajv` (with `ajv-formats` if needed). No framework, no state library, single package at the repo root (`package.json`, `src/`, `index.html`). Target roughly ≤600 lines of source excluding dependencies.

**Requirements:**

1. Load `examples/room-01.json` (make the world file path a query param, default `room-01`), validate it against `schema/world.schema.json` with ajv. On failure: do not render; show a full-screen overlay listing each error with its JSON path.
2. Apply schema defaults for all optional properties.
3. Render object types: `floor` (plane/thin box), `wall` (box derived from `from`/`to`/`thickness`), `box` (with `rotationY` in degrees), `light` (THREE.PointLight; plus ambient light and background color from `meta`), `door` (box of `size` [w,h] with ~0.05m thickness at `pos` = bottom-center).
4. Materials: map the schema's material enum to flat `MeshStandardMaterial` colors (pick sensible hex values; wood ≈ brown, brick ≈ red-brown, stone ≈ gray, metal ≈ blue-gray, grass ≈ green, plaster ≈ off-white). One shared mapping module.
5. First-person controls: PointerLock + WASD, eye height from `meta.spawn`, initial view facing −Z. Simple collision so the player cannot walk through walls or closed doors (AABB checks are fine; sliding along walls is a plus, not a requirement).
6. Door behavior: `opensOn: "always"` → starts open; `opensOn: "proximity"` → animates open (slide up or swing) when the player is within `radius`, closes when they leave. A closed door blocks movement; an open one does not.
7. Hot reload: watch the world file (Vite HMR or polling refetch) and rebuild the scene on change without a full page reload if feasible.
8. Add `npm run validate` that validates all files in `examples/` against the schema (ajv-cli or a small node script — equivalent in behavior to `tools/validate.py`).
9. Update `CLAUDE.md`'s Commands section and add a short "Running the viewer" section to `README.md`.

**Out of scope (do not build):** physics engines, shadows/postprocessing, model loading, sounds, mobile controls, any editing UI, any LLM integration. Those come in later phases.

**Definition of done:** `npm install && npm run dev` → open browser → walk around room-01, approach the north door, it opens, you walk through; edit a wall color/position in the JSON → scene updates; break the JSON → readable error overlay; `npm run validate` and `python3 tools/validate.py` both pass.
