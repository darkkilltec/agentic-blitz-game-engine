// End-to-end replay of the golden puzzle room: scripted waypoints through the
// whole progression, asserting each stage — the headless version of "walk
// puzzle-01 start to finish".
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { createSim, doorBlocks, tick } from "../src/sim/sim.ts";
import { applyDefaults } from "../src/world.ts";
import { stand } from "./helpers.mts";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..");

test("puzzle-01: key → key door → trigger zone → lever → final door", () => {
  const world = applyDefaults(
    JSON.parse(readFileSync(join(REPO, "examples", "puzzle-01.json"), "utf8"))
  );
  const sim = createSim(world);
  const door = (id: string) => sim.doors.find((d) => d.key === id)!;

  // At spawn: every progression door is shut.
  stand(sim, [0, 1, 10], 0.5);
  for (const id of ["key-door", "gate-door", "final-door"]) {
    assert.ok(doorBlocks(door(id)), `${id} starts blocking`);
  }

  // Key door without the key: stays shut.
  stand(sim, [0, 1, 5.2], 1);
  assert.ok(doorBlocks(door("key-door")), "key door needs the key");

  // Fetch the key: the alcove door opens on approach, the key is inside.
  stand(sim, [2, 1, 7.5], 1);
  assert.ok(!doorBlocks(door("alcove-door")), "alcove door opens on proximity");
  stand(sim, [4.5, 1, 7.5], 0.5);
  assert.ok(sim.heldKeys.has("gold"), "key collected");

  // Back to the key door — now it opens.
  stand(sim, [0, 1, 5.2], 1);
  assert.ok(!doorBlocks(door("key-door")), "key door opens with the key");

  // Cross into the trigger zone: the gate rises and stays open (no onExit).
  stand(sim, [0, 1, 0], 1);
  assert.ok(!doorBlocks(door("gate-door")), "zone raises the gate");
  stand(sim, [0, 1, -5], 0.5);
  assert.ok(!doorBlocks(door("gate-door")), "gate stays open after leaving the zone");

  // Flip the lever: the final door opens.
  tick(sim, { pos: [-4.3, 1, -8], interact: true }, 0.1);
  stand(sim, [0, 1, -10], 1);
  assert.ok(!doorBlocks(door("final-door")), "lever opens the final door");

  // Walk out.
  stand(sim, [0, 1, -13], 0.5);
  assert.ok(!doorBlocks(door("final-door")), "still open on the way out");
});

test("puzzle-01: the pressure plate is an alternative to the lever", () => {
  const world = applyDefaults(
    JSON.parse(readFileSync(join(REPO, "examples", "puzzle-01.json"), "utf8"))
  );
  const sim = createSim(world);
  const finalDoor = sim.doors.find((d) => d.key === "final-door")!;

  stand(sim, [4, 1, -8], 1); // stand on the plate
  assert.ok(!doorBlocks(finalDoor), "plate opens the final door while pressed");
  stand(sim, [0, 1, -8], 1); // step off
  assert.ok(doorBlocks(finalDoor), "released plate closes it again");
});
