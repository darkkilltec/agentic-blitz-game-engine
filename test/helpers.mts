// Shared helpers for headless sim tests.
import { tick, type Sim } from "../src/sim/sim.ts";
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
