import * as THREE from "three";
import type { MaterialName } from "./world";

// The single place where schema material names map to viewer appearance.
export const MATERIAL_COLORS: Record<MaterialName, number> = {
  plaster: 0xe8e2d5,
  wood: 0x8b5a2b,
  brick: 0x9c4f38,
  stone: 0x8a8a8a,
  metal: 0x7a8794,
  grass: 0x4e9a4e,
};

const cache = new Map<MaterialName, THREE.MeshStandardMaterial>();

export function materialFor(name: MaterialName): THREE.MeshStandardMaterial {
  let mat = cache.get(name);
  if (!mat) {
    mat = new THREE.MeshStandardMaterial({ color: MATERIAL_COLORS[name], roughness: 0.9 });
    cache.set(name, mat);
  }
  return mat;
}
