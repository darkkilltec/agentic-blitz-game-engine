// Per-block headless tests: world + scripted inputs in, end state asserted.
import assert from "node:assert/strict";
import test from "node:test";
import { createSim, doorBlocks, tick, type Sim } from "../src/sim/sim.ts";
import type { Vec3 } from "../src/world.ts";
import { makeWorld, stand } from "./helpers.mts";

/** One frame with the interact key pressed. */
function interactAt(sim: Sim, pos: Vec3): void {
  tick(sim, { pos, interact: true }, 0.1);
}

const AWAY: Vec3 = [8, 1, 8];

function switchDoorWorld(extra: Record<string, unknown> = {}) {
  return makeWorld([
    { type: "door", id: "exit", pos: [0, 0, -5], behavior: { opensOn: "switch" } },
    { type: "switch", id: "lever", pos: [2, 0, 0], targets: ["exit"], ...extra },
  ]);
}

test("switch toggles its target door; out-of-reach interact does nothing", () => {
  const sim = createSim(switchDoorWorld());
  const door = sim.doors[0];

  interactAt(sim, [2 + 3, 1, 0]); // 3 m away — out of reach
  stand(sim, AWAY, 1);
  assert.equal(door.open, 0, "out-of-reach interact must not toggle");

  interactAt(sim, [2.5, 1, 0.5]); // within reach
  stand(sim, AWAY, 1);
  assert.equal(door.open, 1, "toggle opens the switch door");
  assert.ok(!doorBlocks(door));

  interactAt(sim, [2.5, 1, 0.5]);
  stand(sim, AWAY, 1);
  assert.equal(door.open, 0, "second toggle closes it");
});

test("once switch works only the first time", () => {
  const sim = createSim(switchDoorWorld({ once: true }));
  interactAt(sim, [2, 1, 0]);
  stand(sim, AWAY, 1);
  assert.equal(sim.doors[0].open, 1);
  interactAt(sim, [2, 1, 0]);
  stand(sim, AWAY, 1);
  assert.equal(sim.doors[0].open, 1, "once switch cannot toggle back");
});

test("pressure plate: activate while pressed, deactivate on release", () => {
  const sim = createSim(
    makeWorld([
      { type: "door", id: "exit", pos: [0, 0, -5], behavior: { opensOn: "switch" } },
      { type: "pressure-plate", id: "plate", pos: [3, 0, 3], size: [1, 1], targets: ["exit"] },
    ])
  );
  const door = sim.doors[0];

  stand(sim, [3, 1, 3], 1); // stand on the plate
  assert.equal(sim.plates[0].pressed, true);
  assert.equal(door.open, 1);

  stand(sim, AWAY, 1); // step off
  assert.equal(sim.plates[0].pressed, false);
  assert.equal(door.open, 0, "release closes the switch door");
});

test("once plate stays latched after the first press", () => {
  const sim = createSim(
    makeWorld([
      { type: "door", id: "exit", pos: [0, 0, -5], behavior: { opensOn: "switch" } },
      { type: "pressure-plate", pos: [3, 0, 3], targets: ["exit"], once: true },
    ])
  );
  stand(sim, [3, 1, 3], 1);
  stand(sim, AWAY, 1);
  assert.equal(sim.plates[0].pressed, true, "latched");
  assert.equal(sim.doors[0].open, 1, "door stays open");
});

test("zone trigger: enter activates, exit deactivates; once fires once", () => {
  const sim = createSim(
    makeWorld([
      { type: "door", id: "exit", pos: [0, 0, -5], behavior: { opensOn: "switch" } },
      { type: "zone-trigger", pos: [4, 1.5, 4], size: [2, 3, 2], onEnter: ["exit"], onExit: ["exit"] },
    ])
  );
  const door = sim.doors[0];

  stand(sim, [4, 1, 4], 1); // inside the volume
  assert.equal(sim.zones[0].inside, true);
  assert.equal(door.open, 1);

  stand(sim, AWAY, 1);
  assert.equal(door.open, 0, "exit deactivates");

  // once variant
  const simOnce = createSim(
    makeWorld([
      { type: "door", id: "exit", pos: [0, 0, -5], behavior: { opensOn: "switch" } },
      { type: "zone-trigger", pos: [4, 1.5, 4], size: [2, 3, 2], onEnter: ["exit"], once: true },
    ])
  );
  stand(simOnce, [4, 1, 4], 1);
  stand(simOnce, AWAY, 1);
  assert.equal(simOnce.doors[0].open, 1, "no onExit list, once: door stays open");
  // toggle it shut via nothing — re-entering must not re-fire
  simOnce.doors[0].signalOn = false;
  stand(simOnce, AWAY, 1);
  stand(simOnce, [4, 1, 4], 1);
  assert.equal(simOnce.doors[0].open, 0, "once zone does not fire again");
});

test("pickup-key: collect, open key door; without key it stays shut", () => {
  const sim = createSim(
    makeWorld([
      { type: "pickup-key", id: "the-key", pos: [3, 0.5, 3], keyId: "gold" },
      { type: "door", id: "vault", pos: [0, 0, -5], behavior: { opensOn: "key", keyId: "gold", radius: 2 } },
    ])
  );
  const door = sim.doors[0];

  stand(sim, [0, 1, -3.5], 1); // at the door, no key
  assert.equal(door.open, 0, "no key, no entry");

  stand(sim, [3, 1, 3], 0.5); // walk over the key
  assert.ok(sim.heldKeys.has("gold"));
  assert.equal(sim.keys[0].collected, true);

  stand(sim, [0, 1, -3.5], 1); // back to the door
  assert.equal(door.open, 1, "key opens the door");
});

test("respawning key reappears after 10 seconds", () => {
  const sim = createSim(
    makeWorld([{ type: "pickup-key", pos: [3, 0.5, 3], keyId: "gold", respawn: true }])
  );
  stand(sim, [3, 1, 3], 0.5);
  assert.equal(sim.keys[0].collected, true);
  stand(sim, AWAY, 10.5);
  assert.equal(sim.keys[0].collected, false, "respawned");
});

test("signals to proximity doors are ignored (v0 receivers are switch doors)", () => {
  const sim = createSim(
    makeWorld([
      { type: "door", id: "prox", pos: [0, 0, -5], behavior: { opensOn: "proximity" } },
      { type: "switch", pos: [2, 0, 0], targets: ["prox"] },
    ])
  );
  interactAt(sim, [2, 1, 0]);
  stand(sim, AWAY, 1);
  assert.equal(sim.doors[0].open, 0, "proximity door ignores signals");
});
