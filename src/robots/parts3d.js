// Shared look for the 3D projects: metal, paint, light and a camera you can drag.
import * as THREE from "three"; import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js"; import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { C, clock, mini, ui } from "./lab.js";
export const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const paint = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.42, metalness: 0.12, ...o });
export const steel = (color = "#5b6669", o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.34, metalness: 0.85, ...o });
export const glow = (color, k = 1) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), toneMapped: false });
export const rbox = (w, h, d, r = 0.05) => new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.01, h / 2.01, d / 2.01));
export function mesh(geo, mat, x = 0, y = 0, z = 0, parent) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = !mat.isMeshBasicMaterial; if (parent) parent.add(m); return m; }
const UP = V(0, 1, 0), D = V(0, 0, 0);
export function span(m, a, b) { m.position.copy(a).add(b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(UP, D.copy(b).sub(a).normalize()); }
// No 3D on this device: show a picture of the robot and say so, instead of an empty box.
function start3d(canvas) {
  try { return new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" }); } catch (e) {
    const id = location.pathname.split("/").filter(Boolean).pop(); document.documentElement.classList.add("no-gl"); canvas.parentElement.style.backgroundImage = `url("/media/robots/${id}.webp")`;
    ui.say("This robot needs 3D graphics, and this browser has them switched off. This is a picture. The flat ones, like Shove Me, will still run."); throw e;
  }
}
export function stage3d({ look = [0, 1, 0], dist = 11, yaw = 0.6, pitch = 0.5, fov = 38, bg = C.night, fog = [18, 46], shadow = 9, min = 0.12, wide = 1.3 } = {}) {
  const canvas = document.querySelector(".floor canvas"), renderer = start3d(canvas), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(fov, 1, 0.1, 400);
  scene.background = new THREE.Color(bg); if (fog) scene.fog = new THREE.Fog(bg, ...fog); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.55;
  const sun = new THREE.DirectionalLight("#ffd9a8", 2.6); sun.position.set(-7, 13, 7); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03; Object.assign(sun.shadow.camera, { left: -shadow, right: shadow, top: shadow, bottom: -shadow, near: 1, far: 40 }); scene.add(sun, sun.target); const rim = new THREE.DirectionalLight(C.sky, 1.1); rim.position.set(8, 5, -9); scene.add(rim);
  const v = { scene, camera, renderer, canvas, sun, look: V(...look), yaw, pitch, dist, shake: 0 };
  const size = () => { const r = canvas.parentElement.getBoundingClientRect(); renderer.setPixelRatio(Math.min(devicePixelRatio || 1, mini ? 1 : 1.75)); renderer.setSize(r.width, r.height, false); camera.aspect = r.width / r.height; v.fit = Math.max(1, wide / camera.aspect); camera.updateProjectionMatrix(); if (fog) { scene.fog.near = fog[0] * v.fit; scene.fog.far = fog[1] * v.fit; } clock.poke(); };
  new ResizeObserver(size).observe(canvas.parentElement); size();
  const hit = new THREE.Raycaster(), P = new THREE.Vector2(); v.ray = (e) => { const r = canvas.getBoundingClientRect(); P.set(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2); hit.setFromCamera(P, camera); return hit; };
  v.ground = (e) => { const { origin: o, direction: d } = v.ray(e).ray; if (d.y > -0.01) return null; const t = -o.y / d.y; return [o.x + d.x * t, o.z + d.z * t]; };
  let from = null; canvas.style.touchAction = "pan-y"; canvas.addEventListener("pointerdown", (e) => { from = { x: e.clientX, y: e.clientY, yaw: v.yaw, pitch: v.pitch, far: 0 }; }); addEventListener("pointermove", (e) => { if (!from) return; const dx = e.clientX - from.x, dy = e.clientY - from.y; from.far = Math.max(from.far, Math.hypot(dx, dy)); if (from.far > 6) { v.yaw = from.yaw - dx * 0.006; v.pitch = Math.min(1.45, Math.max(min, from.pitch + dy * 0.005)); clock.poke(); } });
  addEventListener("pointerup", (e) => { if (from && from.far <= 6 && v.tap) { v.tap(e); clock.poke(); } from = null; }); addEventListener("pointercancel", () => (from = null));
  v.render = () => { const d = v.dist * v.fit, c = Math.cos(v.pitch); camera.position.set(v.look.x + Math.sin(v.yaw) * c * d, v.look.y + Math.sin(v.pitch) * d, v.look.z + Math.cos(v.yaw) * c * d); camera.lookAt(v.look); renderer.render(scene, camera); };
  return v;
}
// Painted floor with a grid, scuffs and yellow lane tape.
export function floorTex(draw, size = 1024, repeat) { const c = document.createElement("canvas"); c.width = c.height = size; draw(c.getContext("2d"), size); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat); } return t; }
