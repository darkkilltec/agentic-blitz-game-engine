// The behavior layer (D-013): pure world-state simulation, no three.js.
// Consumed by the browser viewer (per frame) and by headless Node tests
// (scripted inputs) — a block's end state must be assertable without a GPU.
import type { DoorObj, Vec3, World } from "../world.ts";

const DOOR_SPEED = 2.5; // fraction of full travel per second
const BLOCK_THRESHOLD = 0.8;

export interface DoorRec {
  key: string;
  obj: DoorObj;
  /** 0 = closed, 1 = fully open. */
  open: number;
}

export interface Sim {
  world: World;
  doors: DoorRec[];
  time: number;
}

export interface SimInput {
  /** Player eye position. */
  pos: Vec3;
  /** True on a frame where the player pressed the interact key. */
  interact?: boolean;
}

/** Stable key for a world object: its id, or its index for anonymous objects. */
export function blockKey(obj: { id?: string }, index: number): string {
  return obj.id ?? `#${index}`;
}

export function createSim(world: World): Sim {
  const sim: Sim = { world, doors: [], time: 0 };
  world.objects.forEach((obj, index) => {
    if (obj.type === "door") {
      sim.doors.push({
        key: blockKey(obj, index),
        obj,
        open: obj.behavior.opensOn === "always" ? 1 : 0,
      });
    }
  });
  return sim;
}

function playerDistance(pos: Vec3, target: readonly number[]): number {
  return Math.hypot(pos[0] - target[0], pos[2] - target[2]);
}

function doorTarget(door: DoorRec, input: SimInput): number {
  const behavior = door.obj.behavior;
  if (behavior.opensOn === "always") return 1;
  return playerDistance(input.pos, door.obj.pos) <= behavior.radius ? 1 : 0;
}

export function tick(sim: Sim, input: SimInput, dt: number): void {
  sim.time += dt;
  for (const door of sim.doors) {
    const target = doorTarget(door, input);
    const step = DOOR_SPEED * dt;
    door.open =
      target > door.open
        ? Math.min(target, door.open + step)
        : Math.max(target, door.open - step);
  }
}

/** A door blocks movement until it is mostly open. */
export function doorBlocks(door: DoorRec): boolean {
  return door.open < BLOCK_THRESHOLD;
}

/** Structured runtime state for tests and the observer channel. */
export function snapshot(sim: Sim): Record<string, unknown> {
  return {
    time: Number(sim.time.toFixed(3)),
    doors: sim.doors.map((d) => ({
      id: d.key,
      open: Number(d.open.toFixed(3)),
      blocking: doorBlocks(d),
    })),
  };
}
