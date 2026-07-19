# Building blocks — behavior catalog

Building blocks are the middle expression layer: pre-built, tested, parameterizable behaviors that agents compose declaratively instead of writing code. Each block that ships must come with (1) a schema fragment, (2) tests, (3) a one-paragraph doc. Blocks communicate through object `id`s and three simple signals — `activate`, `deactivate`, `toggle` — so composition needs no scripting.

**v0 status:** blocks #1–#5 are implemented (Phase 3): `door` with `opensOn: proximity | always | switch | key`, plus `switch`, `pressure-plate`, `zone-trigger`, and `pickup-key` — each with a schema fragment, headless tests (`test/`), and a golden usage in `examples/puzzle-01.json`. Signals work as described above (a switch sends `toggle`; a plate sends `activate` while pressed and `deactivate` on release; a zone sends `activate` to `onEnter` targets and `deactivate` to `onExit` targets; v0 receivers are doors with `opensOn: switch`). `linkedTo` from the door row is subsumed by `targets` on the sender side. Blocks #6 onward remain the planned vocabulary.

| # | Block | What it does | Key parameters |
|---|---|---|---|
| 1 | `door` | Opens/closes; blocks passage while closed | `opensOn: proximity\|switch\|key\|always`, `radius`, `linkedTo`, `keyId` |
| 2 | `switch` | Interactable lever/button; sends `toggle` to targets | `targets[]`, `once` |
| 3 | `pressure-plate` | Active while something stands on it | `targets[]`, `minWeight` |
| 4 | `zone-trigger` | Invisible volume; fires on enter/exit | `size`, `onEnter[]`, `onExit[]`, `once` |
| 5 | `pickup-key` | Grants a key when collected | `keyId`, `respawn` |
| 6 | `collectible` | Increments a counter/score when collected | `counterId`, `value` |
| 7 | `counter` | Fires targets when a threshold is reached | `threshold`, `targets[]` |
| 8 | `timer` | Delayed or repeating activation | `delay`, `interval`, `targets[]` |
| 9 | `teleporter` | Moves the player to a destination | `destination`, `targets[]` |
| 10 | `moving-platform` | Moves along waypoints | `waypoints[]`, `speed`, `mode: loop\|pingpong` |
| 11 | `elevator` | Vertical platform with call points | `levels[]`, `speed` |
| 12 | `light-toggle` | A light that can be switched | inherits `light` + `activatable` |
| 13 | `sign` | Shows text on interact/proximity | `text`, `trigger: interact\|proximity` |
| 14 | `spawner` | Spawns props at an interval | `template`, `interval`, `max` |
| 15 | `patrol-npc` | Walks waypoints; no combat in early phases | `waypoints[]`, `speed`, `model` |
| 16 | `checkpoint` | Updates the player respawn point | — |
| 17 | `win-zone` | Ends the session with a message | `message`, `condition` |

## Design rules

A block is accepted into the catalog only if it is (a) explainable in one sentence, (b) fully configured by data, and (c) testable headlessly — given a world and an input script, its end state must be assertable. If a proposed block needs branching logic in its config to be useful, it is not a block; it is a sign that either two simpler blocks are missing or the code escape hatch is the right tool.

The escape hatch (generated, sandboxed code) is for behavior that cannot be expressed by composing blocks — and every escape-hatch use is a data point: recurring patterns get promoted into new blocks.
