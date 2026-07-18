import * as THREE from "three";
import { materialFor } from "./materials";
import type { BoxObj, DoorObj, FloorObj, LightObj, WallObj, World } from "./world";

export interface Collider {
  min: THREE.Vector3;
  max: THREE.Vector3;
  /** When set, the collider only blocks while the door is closed. */
  door?: DoorRuntime;
}

export interface DoorRuntime {
  mesh: THREE.Mesh;
  baseY: number;
  height: number;
  center: THREE.Vector3;
  behavior: DoorObj["behavior"];
  /** 0 = closed, 1 = fully open. */
  open: number;
}

export interface BuiltScene {
  group: THREE.Group;
  colliders: Collider[];
  doors: DoorRuntime[];
}

const FLOOR_THICKNESS = 0.1;
const DOOR_THICKNESS = 0.05;
const DOOR_COLLIDER_THICKNESS = 0.3;

const deg = (d: number) => (d * Math.PI) / 180;

/** XZ footprint of a Y-rotated box, as an axis-aligned collider. */
function rotatedFootprint(
  cx: number,
  cz: number,
  halfX: number,
  halfZ: number,
  rotY: number,
  minY: number,
  maxY: number
): { min: THREE.Vector3; max: THREE.Vector3 } {
  const c = Math.abs(Math.cos(rotY));
  const s = Math.abs(Math.sin(rotY));
  const hx = c * halfX + s * halfZ;
  const hz = s * halfX + c * halfZ;
  return {
    min: new THREE.Vector3(cx - hx, minY, cz - hz),
    max: new THREE.Vector3(cx + hx, maxY, cz + hz),
  };
}

function buildFloor(obj: FloorObj, out: BuiltScene): void {
  const geo = new THREE.BoxGeometry(obj.size[0], FLOOR_THICKNESS, obj.size[1]);
  const mesh = new THREE.Mesh(geo, materialFor(obj.material));
  mesh.position.set(obj.pos[0], obj.pos[1] - FLOOR_THICKNESS / 2, obj.pos[2]);
  out.group.add(mesh);
}

function buildWall(obj: WallObj, out: BuiltScene): void {
  const dx = obj.to[0] - obj.from[0];
  const dz = obj.to[2] - obj.from[2];
  const length = Math.hypot(dx, dz);
  const height = obj.to[1] - obj.from[1];
  const cx = (obj.from[0] + obj.to[0]) / 2;
  const cz = (obj.from[2] + obj.to[2]) / 2;
  const rotY = -Math.atan2(dz, dx);

  const geo = new THREE.BoxGeometry(length, height, obj.thickness);
  const mesh = new THREE.Mesh(geo, materialFor(obj.material));
  mesh.position.set(cx, obj.from[1] + height / 2, cz);
  mesh.rotation.y = rotY;
  out.group.add(mesh);

  out.colliders.push(
    rotatedFootprint(cx, cz, length / 2, obj.thickness / 2, rotY, obj.from[1], obj.to[1])
  );
}

function buildBox(obj: BoxObj, out: BuiltScene): void {
  const geo = new THREE.BoxGeometry(obj.size[0], obj.size[1], obj.size[2]);
  const mesh = new THREE.Mesh(geo, materialFor(obj.material));
  mesh.position.set(obj.pos[0], obj.pos[1], obj.pos[2]);
  mesh.rotation.y = deg(obj.rotationY);
  out.group.add(mesh);

  out.colliders.push(
    rotatedFootprint(
      obj.pos[0],
      obj.pos[2],
      obj.size[0] / 2,
      obj.size[2] / 2,
      deg(obj.rotationY),
      obj.pos[1] - obj.size[1] / 2,
      obj.pos[1] + obj.size[1] / 2
    )
  );
}

function buildLight(obj: LightObj, out: BuiltScene): void {
  const light = new THREE.PointLight(obj.color, obj.intensity, 0, 1);
  light.position.set(obj.pos[0], obj.pos[1], obj.pos[2]);
  out.group.add(light);
}

function buildDoor(obj: DoorObj, out: BuiltScene): void {
  const [width, height] = obj.size;
  const rotY = deg(obj.rotationY);
  const geo = new THREE.BoxGeometry(width, height, DOOR_THICKNESS);
  const mesh = new THREE.Mesh(geo, materialFor(obj.material));
  const baseY = obj.pos[1] + height / 2;
  mesh.position.set(obj.pos[0], baseY, obj.pos[2]);
  mesh.rotation.y = rotY;
  out.group.add(mesh);

  const door: DoorRuntime = {
    mesh,
    baseY,
    height,
    center: new THREE.Vector3(obj.pos[0], obj.pos[1] + height / 2, obj.pos[2]),
    behavior: obj.behavior,
    open: obj.behavior.opensOn === "always" ? 1 : 0,
  };
  out.doors.push(door);

  const collider = rotatedFootprint(
    obj.pos[0],
    obj.pos[2],
    width / 2,
    DOOR_COLLIDER_THICKNESS / 2,
    rotY,
    obj.pos[1],
    obj.pos[1] + height
  );
  out.colliders.push({ ...collider, door });
}

export function buildScene(world: World, scene: THREE.Scene): BuiltScene {
  const out: BuiltScene = { group: new THREE.Group(), colliders: [], doors: [] };

  for (const obj of world.objects) {
    switch (obj.type) {
      case "floor":
        buildFloor(obj, out);
        break;
      case "wall":
        buildWall(obj, out);
        break;
      case "box":
        buildBox(obj, out);
        break;
      case "light":
        buildLight(obj, out);
        break;
      case "door":
        buildDoor(obj, out);
        break;
    }
  }

  scene.background = new THREE.Color(world.meta.skyColor);
  out.group.add(new THREE.AmbientLight(world.meta.ambientLight));
  scene.add(out.group);
  return out;
}

/** Remove a previously built scene and free its GPU resources. */
export function disposeScene(built: BuiltScene, scene: THREE.Scene): void {
  scene.remove(built.group);
  built.group.traverse((node) => {
    if (node instanceof THREE.Mesh) node.geometry.dispose();
  });
}

const DOOR_SPEED = 2.5; // fraction of full travel per second

export function updateDoors(built: BuiltScene, playerPos: THREE.Vector3, dt: number): void {
  for (const door of built.doors) {
    let target = 1;
    if (door.behavior.opensOn === "proximity") {
      const dx = playerPos.x - door.center.x;
      const dz = playerPos.z - door.center.z;
      target = Math.hypot(dx, dz) <= door.behavior.radius ? 1 : 0;
    }
    door.open = THREE.MathUtils.clamp(
      door.open + Math.sign(target - door.open) * DOOR_SPEED * dt,
      0,
      1
    );
    // Slide up: the door panel rises out of the doorway.
    const eased = THREE.MathUtils.smoothstep(door.open, 0, 1);
    door.mesh.position.y = door.baseY + eased * door.height;
  }
}

/** A door blocks movement until it is mostly open. */
export function doorBlocks(door: DoorRuntime): boolean {
  return door.open < 0.8;
}
