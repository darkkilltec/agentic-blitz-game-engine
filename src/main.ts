import * as THREE from "three";
import { setupCommandBar } from "./commandbar";
import { FirstPersonControls } from "./controls";
import { buildScene, disposeScene, updateDoors, type BuiltScene } from "./scene";
import { hideErrors, showErrors, validateWorld } from "./validate";
import { applyDefaults } from "./world";

const WORLD_NAME = new URLSearchParams(location.search).get("world") ?? "room-01";
const WORLD_PATH = `/examples/${WORLD_NAME}.json`;
const POLL_MS = 500;

const app = document.getElementById("app")!;
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(window.devicePixelRatio);
renderer.setSize(window.innerWidth, window.innerHeight);
app.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 200);
const controls = new FirstPersonControls(camera, renderer.domElement);

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

let built: BuiltScene | null = null;
let lastText: string | null = null;

async function loadWorld(text: string, respawn: boolean): Promise<void> {
  const result = await validateWorld(text);
  if (!result.ok) {
    showErrors(WORLD_PATH, result.errors);
    return;
  }
  hideErrors();

  const world = applyDefaults(result.data);
  if (built) disposeScene(built, scene);
  built = buildScene(world, scene);
  if (respawn) controls.spawn(new THREE.Vector3(...world.meta.spawn));
}

async function fetchWorld(): Promise<void> {
  let text: string;
  try {
    const res = await fetch(WORLD_PATH, { cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    text = await res.text();
  } catch (exc) {
    showErrors(WORLD_PATH, [`Could not fetch world: ${(exc as Error).message}`]);
    return;
  }
  if (text === lastText) return;
  const firstLoad = lastText === null;
  lastText = text;
  await loadWorld(text, firstLoad); // hot reload keeps the player where they stand
}

const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.1);
  if (built) {
    controls.update(dt, built.colliders);
    updateDoors(built, controls.position, dt);
  }
  renderer.render(scene, camera);
});

setupCommandBar(WORLD_NAME, () => {
  renderer.domElement.requestPointerLock()?.catch?.(() => {});
});

const hint = document.getElementById("hint")!;
document.addEventListener("pointerlockchange", () => {
  hint.style.display = controls.pointerLocked ? "none" : "";
});

void fetchWorld();
setInterval(fetchWorld, POLL_MS);
