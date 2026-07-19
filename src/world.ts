// World format types mirroring schema/world.schema.json (v0), plus default
// application. The schema is normative; ajv cannot apply defaults inside
// oneOf branches, so defaults are applied here (CLAUDE.md rule 4).

export type Vec2 = [number, number];
export type Vec3 = [number, number, number];

export type MaterialName = "plaster" | "wood" | "brick" | "stone" | "metal" | "grass" | "lava";

export interface Meta {
  name: string;
  description?: string;
  spawn: Vec3;
  skyColor: string;
  ambientLight: string;
}

export interface FloorObj {
  type: "floor";
  id?: string;
  pos: Vec3;
  size: Vec2;
  material: MaterialName;
}

export interface WallObj {
  type: "wall";
  id?: string;
  from: Vec3;
  to: Vec3;
  thickness: number;
  material: MaterialName;
}

export interface BoxObj {
  type: "box";
  id?: string;
  pos: Vec3;
  size: Vec3;
  rotationY: number;
  material: MaterialName;
}

export interface LightObj {
  type: "light";
  id?: string;
  pos: Vec3;
  color: string;
  intensity: number;
}

export interface DoorBehavior {
  opensOn: "proximity" | "always" | "switch" | "key";
  radius: number;
  keyId?: string;
}

export interface DoorObj {
  type: "door";
  id?: string;
  pos: Vec3;
  size: Vec2;
  rotationY: number;
  material: MaterialName;
  behavior: DoorBehavior;
}

export interface SwitchObj {
  type: "switch";
  id?: string;
  pos: Vec3;
  targets: string[];
  once: boolean;
  material: MaterialName;
}

export interface PressurePlateObj {
  type: "pressure-plate";
  id?: string;
  pos: Vec3;
  size: Vec2;
  targets: string[];
  once: boolean;
  material: MaterialName;
}

export interface ZoneTriggerObj {
  type: "zone-trigger";
  id?: string;
  pos: Vec3;
  size: Vec3;
  onEnter: string[];
  onExit: string[];
  once: boolean;
}

export interface PickupKeyObj {
  type: "pickup-key";
  id?: string;
  pos: Vec3;
  keyId: string;
  respawn: boolean;
}

export type WorldObject =
  | FloorObj
  | WallObj
  | BoxObj
  | LightObj
  | DoorObj
  | SwitchObj
  | PressurePlateObj
  | ZoneTriggerObj
  | PickupKeyObj;

export interface World {
  formatVersion: 0;
  meta: Meta;
  objects: WorldObject[];
}

/** Fill in every schema default so the rest of the viewer never branches on undefined. */
export function applyDefaults(raw: unknown): World {
  const world = structuredClone(raw) as World;

  world.meta.spawn ??= [0, 1, 4];
  world.meta.skyColor ??= "#87ceeb";
  world.meta.ambientLight ??= "#555555";

  for (const obj of world.objects) {
    switch (obj.type) {
      case "floor":
        obj.pos ??= [0, 0, 0];
        obj.material ??= "plaster";
        break;
      case "wall":
        obj.thickness ??= 0.2;
        obj.material ??= "plaster";
        break;
      case "box":
        obj.rotationY ??= 0;
        obj.material ??= "plaster";
        break;
      case "light":
        obj.color ??= "#ffffff";
        obj.intensity ??= 1;
        break;
      case "door":
        obj.size ??= [1, 2.1];
        obj.rotationY ??= 0;
        obj.material ??= "plaster";
        obj.behavior ??= { opensOn: "proximity", radius: 2 };
        obj.behavior.radius ??= 2;
        break;
      case "switch":
        obj.once ??= false;
        obj.material ??= "plaster";
        break;
      case "pressure-plate":
        obj.size ??= [1, 1];
        obj.once ??= false;
        obj.material ??= "plaster";
        break;
      case "zone-trigger":
        obj.onEnter ??= [];
        obj.onExit ??= [];
        obj.once ??= false;
        break;
      case "pickup-key":
        obj.respawn ??= false;
        break;
    }
  }
  return world;
}
