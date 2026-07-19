import * as THREE from "three";
import { setupCommandBar } from "./commandbar";
import { FirstPersonControls } from "./controls";
import { buildScene, disposeScene, updateVisuals, type BuiltScene } from "./scene";
import { createSim, snapshot, tick, type Sim } from "./sim/sim.ts";
import { hideErrors, showErrors, validateWorld } from "./validate";
import { applyDefaults } from "./world";

const QUERY = new URLSearchParams(location.search);
const WORLD_NAME = QUERY.get("world") ?? "room-01";
const WORLD_PATH = `/examples/${WORLD_NAME}.json`;
const DEBUG = QUERY.get("debug") === "1";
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
let sim: Sim | null = null;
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
  sim = createSim(world);
  built = buildScene(world, scene, sim, { debug: DEBUG });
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

let interactPending = false;
document.addEventListener("keydown", (e) => {
  if (e.code === "KeyE" && document.pointerLockElement) interactPending = true;
});

const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.1);
  if (dt > 0) smoothedFps += (1 / dt - smoothedFps) * 0.1;
  if (built && sim) {
    controls.update(dt, built.colliders);
    tick(
      sim,
      {
        pos: [controls.position.x, controls.position.y, controls.position.z],
        interact: interactPending,
      },
      dt
    );
    interactPending = false;
    updateVisuals(built, sim.time);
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

// Observer channel: report structured runtime state to the dev server so
// agents can verify what their edits did (GET /api/state, D-015).
let smoothedFps = 60;
setInterval(() => {
  if (!sim) return;
  void fetch("/api/state", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      world: WORLD_NAME,
      player: [controls.position.x, controls.position.y, controls.position.z],
      fps: Math.round(smoothedFps),
      state: snapshot(sim),
    }),
  }).catch(() => {});
}, POLL_MS);
