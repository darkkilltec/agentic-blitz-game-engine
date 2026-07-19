import * as THREE from "three";
import type { Collider } from "./scene";
import { doorBlocks } from "./sim/sim.ts";

const SPEED = 4; // m/s
const PLAYER_RADIUS = 0.3;
const BODY_BELOW_EYE = 0.9;
const BODY_ABOVE_EYE = 0.4;

export class FirstPersonControls {
  readonly position = new THREE.Vector3();
  private yaw = 0;
  private pitch = 0;
  private readonly keys = new Set<string>();

  constructor(
    private readonly camera: THREE.PerspectiveCamera,
    private readonly dom: HTMLElement
  ) {
    this.camera.rotation.order = "YXZ";

    dom.addEventListener("click", () => dom.requestPointerLock());
    document.addEventListener("mousemove", (e) => {
      if (document.pointerLockElement !== dom) return;
      this.yaw -= e.movementX * 0.002;
      this.pitch = THREE.MathUtils.clamp(this.pitch - e.movementY * 0.002, -1.5, 1.5);
    });
    document.addEventListener("keydown", (e) => this.keys.add(e.code));
    document.addEventListener("keyup", (e) => this.keys.delete(e.code));
    window.addEventListener("blur", () => this.keys.clear());
  }

  /** Place the player at an eye position, looking along -Z. */
  spawn(eye: THREE.Vector3): void {
    this.position.copy(eye);
    this.yaw = 0;
    this.pitch = 0;
  }

  get pointerLocked(): boolean {
    return document.pointerLockElement === this.dom;
  }

  update(dt: number, colliders: Collider[]): void {
    let move = new THREE.Vector3(
      (this.keys.has("KeyD") ? 1 : 0) - (this.keys.has("KeyA") ? 1 : 0),
      0,
      (this.keys.has("KeyS") ? 1 : 0) - (this.keys.has("KeyW") ? 1 : 0)
    );
    if (move.lengthSq() > 0 && this.pointerLocked) {
      move = move.normalize().applyAxisAngle(new THREE.Vector3(0, 1, 0), this.yaw);
      move.multiplyScalar(SPEED * dt);
      // Per-axis moves give free wall sliding.
      this.tryMove(move.x, 0, colliders);
      this.tryMove(0, move.z, colliders);
    }

    this.camera.position.copy(this.position);
    this.camera.rotation.set(this.pitch, this.yaw, 0);
  }

  private tryMove(dx: number, dz: number, colliders: Collider[]): void {
    const x = this.position.x + dx;
    const z = this.position.z + dz;
    for (const c of colliders) {
      if (c.door && !doorBlocks(c.door)) continue;
      const yOverlap =
        c.max.y > this.position.y - BODY_BELOW_EYE && c.min.y < this.position.y + BODY_ABOVE_EYE;
      if (!yOverlap) continue;
      const xzOverlap =
        x > c.min.x - PLAYER_RADIUS &&
        x < c.max.x + PLAYER_RADIUS &&
        z > c.min.z - PLAYER_RADIUS &&
        z < c.max.z + PLAYER_RADIUS;
      if (xzOverlap) return; // blocked
    }
    this.position.x = x;
    this.position.z = z;
  }
}
