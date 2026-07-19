// The behavior layer (D-013): pure world-state simulation, no three.js.
// Consumed by the browser viewer (per frame) and by headless Node tests
// (scripted inputs) — a block's end state must be assertable without a GPU.
//
// Signals (D-014): blocks send activate / deactivate / toggle to the ids in
// their targets lists. v0 receivers are doors with opensOn: "switch".
import type {
  DoorObj,
  PickupKeyObj,
  PressurePlateObj,
  SwitchObj,
  Vec3,
  World,
  ZoneTriggerObj,
} from "../world.ts";

const DOOR_SPEED = 2.5; // fraction of full travel per second
const BLOCK_THRESHOLD = 0.8;
const INTERACT_REACH = 1.5; // meters (XZ)
const PICKUP_RADIUS = 0.8; // meters (XZ)
const KEY_RESPAWN_SECONDS = 10;

export interface DoorRec {
  key: string;
  obj: DoorObj;
  /** 0 = closed, 1 = fully open. */
  open: number;
  /** Signal state for opensOn: "switch" doors. */
  signalOn: boolean;
}

export interface SwitchRec {
  key: string;
  obj: SwitchObj;
  on: boolean;
  used: boolean;
}

export interface PlateRec {
  key: string;
  obj: PressurePlateObj;
  pressed: boolean;
  used: boolean;
}

export interface ZoneRec {
  key: string;
  obj: ZoneTriggerObj;
  inside: boolean;
  enterFired: boolean;
  exitFired: boolean;
}

export interface KeyRec {
  key: string;
  obj: PickupKeyObj;
  collected: boolean;
  respawnAt: number | null;
}

export interface Sim {
  world: World;
  doors: DoorRec[];
  switches: SwitchRec[];
  plates: PlateRec[];
  zones: ZoneRec[];
  keys: KeyRec[];
  heldKeys: Set<string>;
  time: number;
  private_doorsById: Map<string, DoorRec>;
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
  const sim: Sim = {
    world,
    doors: [],
    switches: [],
    plates: [],
    zones: [],
    keys: [],
    heldKeys: new Set(),
    time: 0,
    private_doorsById: new Map(),
  };
  world.objects.forEach((obj, index) => {
    const key = blockKey(obj, index);
    switch (obj.type) {
      case "door": {
        const rec: DoorRec = {
          key,
          obj,
          open: obj.behavior.opensOn === "always" ? 1 : 0,
          signalOn: false,
        };
        sim.doors.push(rec);
        if (obj.id) sim.private_doorsById.set(obj.id, rec);
        break;
      }
      case "switch":
        sim.switches.push({ key, obj, on: false, used: false });
        break;
      case "pressure-plate":
        sim.plates.push({ key, obj, pressed: false, used: false });
        break;
      case "zone-trigger":
        sim.zones.push({ key, obj, inside: false, enterFired: false, exitFired: false });
        break;
      case "pickup-key":
        sim.keys.push({ key, obj, collected: false, respawnAt: null });
        break;
    }
  });
  return sim;
}

type Verb = "activate" | "deactivate" | "toggle";

function dispatch(sim: Sim, targetId: string, verb: Verb): void {
  const door = sim.private_doorsById.get(targetId);
  if (!door || door.obj.behavior.opensOn !== "switch") return;
  if (verb === "activate") door.signalOn = true;
  else if (verb === "deactivate") door.signalOn = false;
  else door.signalOn = !door.signalOn;
}

function distXZ(pos: Vec3, target: readonly number[]): number {
  return Math.hypot(pos[0] - target[0], pos[2] - target[2]);
}

function handleInteract(sim: Sim, input: SimInput): void {
  if (!input.interact) return;
  let nearest: SwitchRec | null = null;
  let nearestDist = INTERACT_REACH;
  for (const sw of sim.switches) {
    if (sw.obj.once && sw.used) continue;
    const dist = distXZ(input.pos, sw.obj.pos);
    if (dist <= nearestDist) {
      nearest = sw;
      nearestDist = dist;
    }
  }
  if (!nearest) return;
  nearest.on = !nearest.on;
  nearest.used = true;
  for (const target of nearest.obj.targets) dispatch(sim, target, "toggle");
}

function tickKeys(sim: Sim, input: SimInput): void {
  for (const rec of sim.keys) {
    if (rec.collected) {
      if (rec.respawnAt !== null && sim.time >= rec.respawnAt) {
        rec.collected = false;
        rec.respawnAt = null;
      }
      continue;
    }
    if (distXZ(input.pos, rec.obj.pos) <= PICKUP_RADIUS) {
      rec.collected = true;
      sim.heldKeys.add(rec.obj.keyId);
      if (rec.obj.respawn) rec.respawnAt = sim.time + KEY_RESPAWN_SECONDS;
    }
  }
}

function tickPlates(sim: Sim, input: SimInput): void {
  for (const plate of sim.plates) {
    if (plate.obj.once && plate.used) continue; // latched after first press
    const [width, depth] = plate.obj.size;
    const onPlate =
      Math.abs(input.pos[0] - plate.obj.pos[0]) <= width / 2 &&
      Math.abs(input.pos[2] - plate.obj.pos[2]) <= depth / 2;
    if (onPlate && !plate.pressed) {
      plate.pressed = true;
      plate.used = true;
      for (const target of plate.obj.targets) dispatch(sim, target, "activate");
    } else if (!onPlate && plate.pressed) {
      plate.pressed = false;
      for (const target of plate.obj.targets) dispatch(sim, target, "deactivate");
    }
  }
}

function tickZones(sim: Sim, input: SimInput): void {
  for (const zone of sim.zones) {
    const { pos, size } = zone.obj;
    const inside =
      Math.abs(input.pos[0] - pos[0]) <= size[0] / 2 &&
      Math.abs(input.pos[1] - pos[1]) <= size[1] / 2 &&
      Math.abs(input.pos[2] - pos[2]) <= size[2] / 2;
    if (inside && !zone.inside) {
      zone.inside = true;
      if (!zone.obj.once || !zone.enterFired) {
        zone.enterFired = true;
        for (const target of zone.obj.onEnter) dispatch(sim, target, "activate");
      }
    } else if (!inside && zone.inside) {
      zone.inside = false;
      if (!zone.obj.once || !zone.exitFired) {
        zone.exitFired = true;
        for (const target of zone.obj.onExit) dispatch(sim, target, "deactivate");
      }
    }
  }
}

function doorTarget(door: DoorRec, sim: Sim, input: SimInput): number {
  const behavior = door.obj.behavior;
  switch (behavior.opensOn) {
    case "always":
      return 1;
    case "switch":
      return door.signalOn ? 1 : 0;
    case "key":
      return distXZ(input.pos, door.obj.pos) <= behavior.radius &&
        sim.heldKeys.has(behavior.keyId!)
        ? 1
        : 0;
    default: // proximity
      return distXZ(input.pos, door.obj.pos) <= behavior.radius ? 1 : 0;
  }
}

export function tick(sim: Sim, input: SimInput, dt: number): void {
  sim.time += dt;
  handleInteract(sim, input);
  tickKeys(sim, input);
  tickPlates(sim, input);
  tickZones(sim, input);
  for (const door of sim.doors) {
    const target = doorTarget(door, sim, input);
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
    switches: sim.switches.map((s) => ({ id: s.key, on: s.on, used: s.used })),
    plates: sim.plates.map((p) => ({ id: p.key, pressed: p.pressed })),
    zones: sim.zones.map((z) => ({ id: z.key, inside: z.inside })),
    keys: sim.keys.map((k) => ({ id: k.key, keyId: k.obj.keyId, collected: k.collected })),
    heldKeys: [...sim.heldKeys],
  };
}
