// Headless behavior tests: worlds + scripted inputs in, end state asserted.
// No browser, no GPU — this is the catalog's acceptance rule for blocks.
import assert from "node:assert/strict";
import test from "node:test";
import { createSim, doorBlocks, snapshot, tick, type Sim } from "../src/sim/sim.ts";
import { applyDefaults, type Vec3, type World } from "../src/world.ts";

export function makeWorld(objects: unknown[]): World {
  return applyDefaults({
    formatVersion: 0,
    meta: { name: "test world" },
    objects: [{ type: "floor", size: [20, 20] }, ...objects],
  });
}

/** Advance the sim in 100 ms steps with the player standing at pos. */
export function stand(sim: Sim, pos: Vec3, seconds: number): void {
  for (let t = 0; t < seconds; t += 0.1) tick(sim, { pos }, 0.1);
}

test("proximity door opens within radius and closes after leaving", () => {
  const sim = createSim(
    makeWorld([{ type: "door", id: "d", pos: [0, 0, -5], "behavior": { opensOn: "proximity", radius: 2 } }])
  );
  const door = sim.doors[0];

  stand(sim, [0, 1, 3], 1); // far away
  assert.equal(door.open, 0);
  assert.ok(doorBlocks(door));

  stand(sim, [0, 1, -3.5], 1); // within radius
  assert.equal(door.open, 1);
  assert.ok(!doorBlocks(door));

  stand(sim, [0, 1, 3], 1); // leave
  assert.equal(door.open, 0);
  assert.ok(doorBlocks(door));
});

test("always-open door starts open and never blocks", () => {
  const sim = createSim(
    makeWorld([{ type: "door", id: "d", pos: [0, 0, -5], "behavior": { opensOn: "always" } }])
  );
  assert.equal(sim.doors[0].open, 1);
  stand(sim, [0, 1, 3], 1);
  assert.ok(!doorBlocks(sim.doors[0]));
});

test("door blocks while opening until mostly open", () => {
  const sim = createSim(
    makeWorld([{ type: "door", id: "d", pos: [0, 0, -5], "behavior": { opensOn: "proximity", radius: 2 } }])
  );
  const door = sim.doors[0];
  tick(sim, { pos: [0, 1, -4] }, 0.1); // one step: open = 0.25
  assert.ok(door.open > 0 && doorBlocks(door), "partially open door still blocks");
});

test("snapshot exposes structured door state", () => {
  const sim = createSim(
    makeWorld([{ type: "door", id: "north-door", pos: [0, 0, -5] }])
  );
  const snap = snapshot(sim) as { doors: Array<{ id: string; blocking: boolean }> };
  assert.equal(snap.doors[0].id, "north-door");
  assert.equal(snap.doors[0].blocking, true);
});
