import * as THREE from "three";
import { materialFor } from "./materials";
import { blockKey, doorBlocks, type DoorRec, type Sim } from "./sim/sim.ts";
import type { BoxObj, DoorObj, FloorObj, LightObj, WallObj, World } from "./world";

export interface Collider {
  min: THREE.Vector3;
  max: THREE.Vector3;
  /** When set, the collider only blocks while the door is closed. */
  door?: DoorRec;
}

interface DoorVisual {
  rec: DoorRec;
  mesh: THREE.Mesh;
  baseY: number;
  height: number;
}

export interface BuiltScene {
  group: THREE.Group;
  colliders: Collider[];
  doorVisuals: DoorVisual[];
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

function buildDoor(obj: DoorObj, rec: DoorRec, out: BuiltScene): void {
  const [width, height] = obj.size;
  const rotY = deg(obj.rotationY);
  const geo = new THREE.BoxGeometry(width, height, DOOR_THICKNESS);
  const mesh = new THREE.Mesh(geo, materialFor(obj.material));
  const baseY = obj.pos[1] + height / 2;
  mesh.position.set(obj.pos[0], baseY, obj.pos[2]);
  mesh.rotation.y = rotY;
  out.group.add(mesh);
  out.doorVisuals.push({ rec, mesh, baseY, height });

  const collider = rotatedFootprint(
    obj.pos[0],
    obj.pos[2],
    width / 2,
    DOOR_COLLIDER_THICKNESS / 2,
    rotY,
    obj.pos[1],
    obj.pos[1] + height
  );
  out.colliders.push({ ...collider, door: rec });
}

export function buildScene(world: World, scene: THREE.Scene, sim: Sim): BuiltScene {
  const out: BuiltScene = { group: new THREE.Group(), colliders: [], doorVisuals: [] };
  const doorByKey = new Map(sim.doors.map((d) => [d.key, d]));

  world.objects.forEach((obj, index) => {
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
        buildDoor(obj, doorByKey.get(blockKey(obj, index))!, out);
        break;
    }
  });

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

/** Sync render state from the sim. Slide up: the door panel rises out of the doorway. */
export function updateVisuals(built: BuiltScene): void {
  for (const visual of built.doorVisuals) {
    const eased = THREE.MathUtils.smoothstep(visual.rec.open, 0, 1);
    visual.mesh.position.y = visual.baseY + eased * visual.height;
  }
}

export { doorBlocks };
