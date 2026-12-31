// An inventor's garage in Lagos: flying danfos, live experiments and a robot arm.
// Scroll position is the only timeline, so every frame can be scrubbed both ways.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { Dog } from "../robots/engines/dog.mjs";
import { dogMesh } from "../robots/dogmesh.js";

const stage = document.querySelector(".stage");
const canvas = document.querySelector(".stage canvas");
const beats = [...document.querySelectorAll(".beat")];
const reduce = matchMedia("(prefers-reduced-motion: reduce)");
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const mix = (a, b, t) => a + (b - a) * t;
const ease = (t) => t * t * (3 - 2 * t);
const V = (x, y, z) => new THREE.Vector3(x, y, z);

function rng(a) { return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" }); } catch (e) { document.documentElement.classList.add("no-world"); }
if (renderer) boot();

function boot() {
  const rand = rng(20), small = () => innerWidth < 760 || innerWidth / innerHeight < 0.8;
  const scene = new THREE.Scene();
  const FOG = new THREE.Color("#c9774f"), FOG_OUT = new THREE.Color("#0b1a20");
  scene.fog = new THREE.Fog(FOG.clone(), 34, 135);
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 400);
  renderer.shadowMap.enabled = !small();
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 0.98;
  // Metal and wet tar need something to reflect. Phones skip it and use the cheaper flat look.
  const rich = !small();
  if (rich) { scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.05).texture; scene.environmentIntensity = 0.24; }

  // Everything still is baked into a few big meshes, one per colour.
  const bins = new Map();
  function add(geo, color, m) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.deleteAttribute("uv");
    if (m) g.applyMatrix4(m);
    if (!bins.has(color)) bins.set(color, []);
    bins.get(color).push(g);
  }
  const at = (x, y, z, ry = 0, rx = 0, rz = 0) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(1, 1, 1));
  const box = (w, h, d, c, x, y, z, ry, rx, rz) => add(new THREE.BoxGeometry(w, h, d), c, at(x, y, z, ry, rx, rz));
  const cyl = (r1, r2, h, c, x, y, z, s = 10, rx = 0, rz = 0) => add(new THREE.CylinderGeometry(r1, r2, h, s), c, at(x, y, z, 0, rx, rz));

  /* Sky */
  const sky = new THREE.Mesh(new THREE.SphereGeometry(190, 24, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { on: { value: 1 } },
    vertexShader: "varying vec3 p; void main(){ p = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }",
    fragmentShader: `varying vec3 p; uniform float on;
      void main(){ float h = clamp(p.y*1.5,0.,1.);
        vec3 a = mix(vec3(.93,.45,.22), vec3(.52,.27,.31), smoothstep(0.,.22,h)); a = mix(a, vec3(.05,.17,.2), smoothstep(.15,.62,h));
        vec3 b = mix(vec3(.07,.13,.17), vec3(.01,.03,.05), smoothstep(0.,.5,h));
        float sun = smoothstep(.9965,.9972, dot(normalize(p), normalize(vec3(-.42,.07,-1.))));
        a += sun * vec3(.6,.35,.12);
        gl_FragColor = vec4(mix(b,a,on),1.); }`,
  }));
  scene.add(sky);
  const starPos = new Float32Array(900 * 3);
  for (let i = 0; i < 900; i++) { const a = rand() * 6.283, y = 0.12 + rand() * 0.85, r = Math.sqrt(1 - y * y); starPos.set([Math.cos(a) * r * 180, y * 180, Math.sin(a) * r * 180], i * 3); }
  const stars = new THREE.Points(new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(starPos, 3)), new THREE.PointsMaterial({ color: "#dfeeff", size: 1.7, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false }));
  scene.add(stars);

  /* Ground, road, lagoon */
  box(240, 0.2, 62, "#3a4a42", 0, -0.1, -10);
  box(240, 0.06, 9, "#23292b", 0, 0.02, 13);
  for (let x = -110; x < 110; x += 5) box(2, 0.03, 0.16, "#d9c27a", x, 0.07, 13);
  box(240, 0.24, 1.3, "#77796c", 0, 0.1, 7.9);
  box(240, 0.24, 1.3, "#77796c", 0, 0.1, 18.2);
  add(new THREE.PlaneGeometry(400, 170), "#24454d", at(0, -0.4, -125, 0, -Math.PI / 2));

  /* Buildings with windows that lose power */
  const win = [], winBackup = [];
  const PAINT = ["#cdb596", "#b98a72", "#9db5a6", "#c4aa6d", "#8fa2ab", "#d6cbb4", "#a8776b", "#87998a"];
  function building(x, z, w, d, floors, face) {
    const h = floors * 3 + 0.6, c = PAINT[Math.floor(rand() * PAINT.length)];
    box(w, h, d, c, x, h / 2, z);
    box(w + 0.4, 0.35, d + 0.4, "#57483f", x, h + 0.1, z);
    if (rand() < 0.75) { cyl(0.8, 0.8, 1.5, "#1d2325", x + (rand() - 0.5) * w * 0.5, h + 1.9, z, 12); box(1.9, 1, 1.9, "#57483f", x, h + 0.6, z); }
    if (rand() < 0.4) cyl(0.05, 0.05, 4, "#2a2f31", x - w * 0.3, h + 2, z, 5);
    const n = Math.max(2, Math.floor(w / 2.3));
    for (let f = 0; f < floors; f++) {
      if (f && rand() < 0.5) { box(w * 0.92, 0.18, 1, "#57483f", x, f * 3 + 0.25, z + face * (d / 2 + 0.5)); box(w * 0.92, 0.7, 0.08, "#2f3a3a", x, f * 3 + 0.7, z + face * (d / 2 + 0.98)); }
      for (let i = 0; i < n; i++) {
        if (rand() < 0.2) continue;
        const wx = x - w / 2 + (w / n) * (i + 0.5), wy = f * 3 + 1.9;
        (rand() < 0.14 ? winBackup : win).push([wx, wy, z + face * (d / 2 + 0.03), rand()]);
      }
    }
  }
  for (const side of [-1, 1]) { let x = side * 13.5; for (let i = 0; i < 7; i++) { const w = 7 + rand() * 5; building(x + side * w / 2, -1 - rand() * 3, w, 9, side < 0 ? 1 : 2 + Math.floor(rand() * 4), 1); x += side * (w + 1 + rand() * 1.5); } }
  for (let row = 0; row < 2; row++) for (let x = -80; x < 80;) { const w = 8 + rand() * 6; building(x + w / 2, -19 - row * 13, w, 9, x < 4 ? 1 + Math.floor(rand() * 2) : 2 + Math.floor(rand() * (4 + row * 2)), 1); x += w + 1.5 + rand() * 3; }
  function windows(list) {
    const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.15, 1.35), new THREE.MeshBasicMaterial({ color: "#fff" }), list.length);
    const warm = ["#ffd08a", "#ffb765", "#ffe6b8", "#bfe3ea", "#3b332f"], c = new THREE.Color();
    list.forEach((w, i) => { m.setMatrixAt(i, at(w[0], w[1], w[2])); m.setColorAt(i, c.set(warm[Math.floor(w[3] * warm.length)])); });
    scene.add(m); return m.material;
  }
  const glass = windows(win), glassBackup = windows(winBackup);

  /* Power lines */
  const wire = new THREE.LineBasicMaterial({ color: "#12181a" });
  for (let i = -5; i <= 5; i++) {
    const x = i * 14 + 7;
    cyl(0.13, 0.18, 9.5, "#4a3a30", x, 4.75, 8.4, 7); box(0.14, 0.14, 2.6, "#4a3a30", x, 8.7, 8.4); box(0.14, 0.14, 1.9, "#4a3a30", x, 7.9, 8.4);
    if (i === -1) { cyl(0.55, 0.55, 1.3, "#5d686b", x, 6.6, 8.9, 10); }
    if (i < 5) for (const [y, z] of [[8.8, 7.2], [8.8, 9.6], [8, 7.6], [8, 9.2]]) {
      const pts = []; const sag = 0.7 + rand() * 0.9;
      for (let k = 0; k <= 14; k++) { const t = k / 14; pts.push(V(x + t * 14, y - sag * 4 * t * (1 - t), z)); }
      scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), wire));
    }
  }

  /* The long bridge over the lagoon */
  box(300, 1, 5, "#6f6a63", 0, 6, -78);
  for (let x = -140; x <= 140; x += 10) box(1.4, 7, 3.4, "#57524c", x, 2.6, -78);
  const lampPos = [];
  for (let x = -140; x <= 140; x += 7) { cyl(0.06, 0.06, 3, "#3b3b3b", x, 8, -76, 4); lampPos.push(x, 9.6, -76); }
  const points = (arr, color, s) => { const p = new THREE.Points(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(arr, 3)), new THREE.PointsMaterial({ color, size: s, sizeAttenuation: false, transparent: true, fog: false, depthWrite: false })); scene.add(p); return p; };
  const lamps = points(lampPos, "#ffcf87", 4);
  const cars = [points(Array.from({ length: 26 * 3 }, (_, i) => (i % 3 === 0 ? rand() * 280 - 140 : i % 3 === 1 ? 7 : -75.4)), "#fff2cf", 3), points(Array.from({ length: 26 * 3 }, (_, i) => (i % 3 === 0 ? rand() * 280 - 140 : i % 3 === 1 ? 7 : -76.6)), "#ff5a3c", 3)];

  /* Hand-painted lettering and cloth */
  const painted = [];
  function paint(w, h, pxW, draw2d, x, y, z, ry = 0, parent = scene, glow = false) {
    const c = document.createElement("canvas"); c.width = pxW; c.height = Math.round((pxW * h) / w);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const mat = new (glow ? THREE.MeshBasicMaterial : THREE.MeshLambertMaterial)({ map: tex, transparent: true });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.set(x, y, z); m.rotation.y = ry; parent.add(m);
    const go = () => { const g = c.getContext("2d"); g.clearRect(0, 0, c.width, c.height); draw2d(g, c.width, c.height); tex.needsUpdate = true; }; go(); painted.push(go); return mat;
  }
  const words = (g, t, x, y, px, color, wide) => { g.font = `800 ${px}px "Bricolage Grotesque", sans-serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = color; g.fillText(t, x, y, wide); };
  // Adire: indigo cloth, resist-dyed. The pattern is drawn from circles, combs and dots.
  function adire(g, W, H, n) {
    g.fillStyle = "#1b2a6b"; g.fillRect(0, 0, W, H); const s = W / n; g.strokeStyle = g.fillStyle = "#cfdcf5";
    for (let r = 0; r * s < H; r++) for (let k = 0; k < n; k++) {
      const x = k * s, y = r * s, cx = x + s / 2, cy = y + s / 2; g.lineWidth = s * 0.035; g.strokeRect(x + s * 0.05, y + s * 0.05, s * 0.9, s * 0.9);
      const t = (r * 3 + k * 2) % 4;
      if (t === 0) for (let i = 1; i < 5; i++) { g.beginPath(); g.arc(cx, cy, s * 0.085 * i, 0, 7); g.stroke(); }
      if (t === 1) for (let i = 0; i < 8; i++) { g.beginPath(); g.ellipse(cx + Math.cos(i * 0.785) * s * 0.2, cy + Math.sin(i * 0.785) * s * 0.2, s * 0.14, s * 0.05, i * 0.785, 0, 7); g.fill(); }
      if (t === 2) for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(x + s * 0.14, y + s * (0.2 + i * 0.12)); g.lineTo(cx, y + s * (0.12 + i * 0.12)); g.lineTo(x + s * 0.86, y + s * (0.2 + i * 0.12)); g.stroke(); }
      if (t === 3) for (let i = 0; i < 25; i++) { g.beginPath(); g.arc(x + s * (0.2 + (i % 5) * 0.15), y + s * (0.2 + Math.floor(i / 5) * 0.15), s * 0.035, 0, 7); g.fill(); }
    }
  }

  /* Danfos. They fly now. */
  const GLOW = new THREE.MeshBasicMaterial({ color: "#8fe9ff" });
  const SAY = ["NO SHAKING", "KETU  MILE 12", "E GO BE", "OSHODI  LEKKI", "SLOW BUT SURE", "NO TIME", "GOD IS GOOD"]; let said = 0;
  function bus() {
    const parts = new Map(), g = new THREE.Group();
    const p = (geo, c, m) => { const q = geo.index ? geo.toNonIndexed() : geo; q.deleteAttribute("uv"); q.applyMatrix4(m); (parts.get(c) || parts.set(c, []).get(c)).push(q); };
    const b = (w, h, d, c, x, y, z) => p(new THREE.BoxGeometry(w, h, d), c, at(x, y, z));
    b(4.6, 1.05, 1.9, "#f7c315", 0, 0.95, 0); b(3.9, 0.85, 1.75, "#f7c315", -0.3, 1.85, 0); b(4.62, 0.13, 1.92, "#151515", 0, 1.02, 0); b(4.62, 0.13, 1.92, "#151515", 0, 0.76, 0);
    b(3.5, 0.52, 1.78, "#20323a", -0.35, 1.86, 0); b(0.05, 0.5, 1.5, "#20323a", 1.67, 1.85, 0); b(3.2, 0.1, 1.5, "#5a4a3c", -0.4, 2.34, 0); b(1.4, 0.45, 1.1, "#a5524a", -0.9, 2.6, 0);
    for (const x of [-1.45, 1.45]) for (const z of [-0.75, 0.75]) b(1, 0.2, 0.5, "#23292b", x, 0.36, z);
    parts.forEach((list, c) => { const m = new THREE.Mesh(mergeGeometries(list), rich ? new THREE.MeshStandardMaterial({ color: c, flatShading: true, roughness: c === "#20323a" ? 0.12 : 0.38, metalness: c === "#20323a" ? 0.6 : 0.15 }) : new THREE.MeshLambertMaterial({ color: c, flatShading: true })); m.castShadow = true; g.add(m); });
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.24, 1.5), new THREE.MeshBasicMaterial({ color: "#fff3c4" })); lamp.position.set(2.32, 0.98, 0); g.add(lamp);
    for (const x of [-1.45, 1.45]) { const pad = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.06, 1.9), GLOW); pad.position.set(x, 0.24, 0); g.add(pad); }
    // Every danfo carries a slogan and its route.
    const say = SAY[said++ % SAY.length];
    for (const f of [1, -1]) paint(3.6, 0.42, 512, (c, W, H) => words(c, say, W / 2, H / 2 + 2, 50, "#151515", W - 20), -0.2, 1.28, f * 0.965, f > 0 ? 0 : Math.PI, g);
    scene.add(g); return g;
  }
  const buses = [[0, 1, 11, 5.2, 0.5], [55, 1, 11, 5.2, 0.5], [20, -1, 15.2, 4.3, 0.5], [84, -1, 15.2, 4.3, 0.5], [40, 1, -12, 6.5, 10.6], [96, -1, -26, 5, 19], [18, -1, -26, 5, 17]].map(([o, dir, z, v, y]) => { const g = bus(); g.rotation.y = dir > 0 ? 0 : Math.PI; g.position.z = z; return { g, o, dir, v, y, z }; });

  /* Street life: suya spot, buka umbrella, a wall that is not for sale */
  box(3.6, 0.9, 1.4, "#7d3b26", 11.6, 0.6, 7.2); box(3.9, 0.12, 1.7, "#2a2320", 11.6, 1.1, 7.2);
  for (const x of [9.8, 13.4]) box(0.12, 3.6, 0.12, "#3a2c24", x, 1.9, 6.4);
  box(4.4, 0.12, 2.6, "#c43c25", 11.6, 3.72, 7, 0, 0.12); for (let i = 0; i < 6; i++) box(0.36, 0.13, 2.62, "#f2efe4", 9.8 + i * 0.73, 3.73, 7, 0, 0.12);
  for (let i = 0; i < 9; i++) { const x = 10.2 + i * 0.35; box(0.03, 0.03, 0.9, "#d9b07a", x, 1.3, 7.2); box(0.13, 0.1, 0.5, "#8a3a20", x, 1.32, 7.1); }
  const coals = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.05, 1), new THREE.MeshBasicMaterial({ color: "#ff5a1f" })); coals.position.set(11.6, 1.19, 7.2); scene.add(coals);
  const suya = paint(3, 0.8, 384, (g, W, H) => { g.fillStyle = "#141414"; g.fillRect(0, 0, W, H); words(g, "SUYA SPOT", W / 2, H / 2 + 4, 66, "#ffd24a", W - 24); }, 11.6, 4.4, 7.4, 0, scene, true);
  const smokeGeo = new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(new Float32Array(16 * 3), 3));
  const puff = document.createElement("canvas"); puff.width = puff.height = 64; { const g = puff.getContext("2d"), r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, "rgba(255,240,225,.55)"); r.addColorStop(1, "rgba(255,240,225,0)"); g.fillStyle = r; g.fillRect(0, 0, 64, 64); }
  const smoke = new THREE.Points(smokeGeo, new THREE.PointsMaterial({ map: new THREE.CanvasTexture(puff), size: 2.6, transparent: true, depthWrite: false, opacity: 0.32 })); smoke.frustumCulled = false; scene.add(smoke);
  paint(8.6, 2.5, 768, (g, W, H) => { words(g, "THIS HOUSE IS", W / 2, H * 0.28, 84, "#f2efe4", W - 20); words(g, "NOT FOR SALE", W / 2, H * 0.72, 84, "#f2efe4", W - 20); }, 6.68, 3.4, 0.2, Math.PI / 2);
  cyl(0.05, 0.05, 3.2, "#c9cfcc", -10.2, 1.8, 6.4, 6); // buka umbrella, green and white
  for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4, t = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute([0, 3.7, 0, Math.cos(a) * 1.7, 2.95, Math.sin(a) * 1.7, Math.cos(a + 0.785) * 1.7, 2.95, Math.sin(a + 0.785) * 1.7, 0, 3.7, 0, Math.cos(a + 0.785) * 1.7, 2.95, Math.sin(a + 0.785) * 1.7, Math.cos(a) * 1.7, 2.95, Math.sin(a) * 1.7], 3)); t.computeVertexNormals(); add(t, i % 2 ? "#f2efe4" : "#0f8a4b", at(-10.2, 0, 6.4)); }
  box(1.5, 0.7, 0.8, "#8a6844", -10.2, 0.55, 6.4); cyl(0.32, 0.26, 0.42, "#c9cfcc", -10.5, 1.1, 6.4, 14); cyl(0.26, 0.26, 0.04, "#e8562a", -10.5, 1.31, 6.4, 14); cyl(0.26, 0.2, 0.34, "#c9cfcc", -9.85, 1.06, 6.4, 14);
  // Party bulbs from the workshop to both poles
  const bulbsPos = []; for (const [x1, x2] of [[6.8, 21]]) for (let k = 0; k <= 16; k++) { const t = k / 16; bulbsPos.push(mix(x1, x2, t), 6.6 - 4 * 0.75 * t * (1 - t), 6.2); }
  const party = points(bulbsPos, "#ffe08a", 5);

  /* The workshop */
  const W = 13, D = 10, H = 6;
  box(W, 0.2, D, "#6b665b", 0, 0.12, 0); box(W, H, 0.3, "#3f7564", 0, H / 2, -D / 2);
  box(0.3, H, D, "#3f7564", -W / 2, H / 2, 0); box(0.3, H, D, "#3f7564", W / 2, H / 2, 0);
  box(W + 0.9, 0.2, D + 1.6, "#8d4a35", 0, H + 0.15, 0.3); for (let x = -W / 2; x <= W / 2; x += 0.6) box(0.16, 0.12, D + 1.6, "#a55a41", x, H + 0.3, 0.3);
  box(W, 1.5, 0.3, "#18513f", 0, H + 1, 4.8);
  box(6.4, 2.6, 0.1, "#c7a878", 0, 3.7, -4.78); // pegboard
  const HANG = ["#d8dcdc", "#ff6b1a", "#f7c315", "#2f3a3a"];
  for (let i = 0; i < 11; i++) { const x = -2.8 + i * 0.56, h = 0.6 + rand() * 0.8; box(0.12, h, 0.08, HANG[i % 4], x, 4.4 - h / 2, -4.68); box(i % 2 ? 0.34 : 0.22, 0.18, 0.1, "#2f3a3a", x, 4.4 - h, -4.66); }
  const jars = [];
  for (const s of [-1, 1]) { for (let y = 1.2; y < 5; y += 1.3) { box(1.2, 0.08, 6, "#8a6844", s * 5.7, y, -1.4); for (let k = 0; k < 5; k++) if (rand() < 0.55) jars.push([s * 5.55, y + 0.33, -3.8 + k * 1.15, rand()]); else box(0.7, 0.4 + rand() * 0.5, 0.7, PAINT[Math.floor(rand() * 8)], s * 5.7, y + 0.35, -3.8 + k * 1.15 + rand() * 0.2); } box(0.08, 5, 0.08, "#8a6844", s * 5.15, 2.5, 1.5); box(0.08, 5, 0.08, "#8a6844", s * 5.15, 2.5, -4.2); }
  box(9.6, 0.18, 2.6, "#a97c4c", 0, 1.1, 0.1); box(9.6, 0.05, 2.5, "#1c5b47", 0, 1.22, 0.1); // bench and cutting mat
  for (const x of [-4.5, 4.5]) for (const z of [-0.9, 1.1]) box(0.2, 1.1, 0.2, "#7d5a36", x, 0.55, z);
  box(1.1, 0.6, 0.8, "#c43c25", 3.6, 0.5, 2.9, 0.4); box(1.2, 0.7, 0.9, "#f7c315", -5, 0.55, 3.7, -0.3); // toolbox, generator
  cyl(0.06, 0.06, 0.5, "#222", -5.3, 1.1, 3.6, 6);
  const sign = document.createElement("canvas"); sign.width = 1024; sign.height = 160;
  const signTex = new THREE.CanvasTexture(sign); signTex.colorSpace = THREE.SRGBColorSpace; signTex.anisotropy = 4;
  const signMat = new THREE.MeshBasicMaterial({ map: signTex });
  const signMesh = new THREE.Mesh(new THREE.PlaneGeometry(9, 1.4), signMat); signMesh.position.set(0, H + 1, 4.97); scene.add(signMesh);
  if (document.fonts) document.fonts.load('800 60px "Bricolage Grotesque"').then(() => painted.forEach((f) => f()));
  const paintSign = () => { const c = sign.getContext("2d"); c.fillStyle = "#121212"; c.fillRect(0, 0, 1024, 160); c.fillStyle = "#f4f1ea"; c.font = '800 118px "Bricolage Grotesque", sans-serif'; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("MARVEL’S WORKSHOP", 512, 88, 960); signTex.needsUpdate = true; };
  paintSign(); if (document.fonts) document.fonts.load('800 118px "Bricolage Grotesque"').then(paintSign);

  /* Experiments: glowing jars, a coil that never stops, things that should not float */
  const LIQUID = ["#ff8a3c", "#ffd24a", "#7fe3ff", "#ff7fa8"];
  const jarMat = new THREE.MeshBasicMaterial({ color: "#fff" }), jarMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.21, 0.21, 0.5, 12), jarMat, jars.length);
  jars.forEach((j, i) => { jarMesh.setMatrixAt(i, at(j[0], j[1], j[2])); jarMesh.setColorAt(i, new THREE.Color(LIQUID[Math.floor(j[3] * 4)])); cyl(0.14, 0.23, 0.16, "#2f3a3a", j[0], j[1] + 0.33, j[2], 12); }); scene.add(jarMesh);
  const COIL = V(4.2, 3.35, -3.3);
  cyl(0.5, 0.6, 0.5, "#2f3a3a", COIL.x, 0.45, COIL.z, 16); cyl(0.16, 0.2, 2.9, "#b9693a", COIL.x, 2.1, COIL.z, 14); for (let y = 1; y < 3.4; y += 0.24) cyl(0.24, 0.24, 0.07, "#d88a4e", COIL.x, y, COIL.z, 14);
  add(new THREE.TorusGeometry(0.52, 0.17, 10, 24), "#c9cfcc", at(COIL.x, COIL.y, COIL.z, 0, Math.PI / 2));
  const boltGeo = new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(new Float32Array(3 * 14 * 3), 3));
  const bolts = new THREE.LineSegments(boltGeo, new THREE.LineBasicMaterial({ color: "#c9f4ff", fog: false })); bolts.frustumCulled = false; scene.add(bolts);
  let boltAt = -1;
  function strike() {
    const a = boltGeo.attributes.position.array; let n = 0;
    for (let b = 0; b < 3; b++) { const an = Math.random() * 6.28, len = 0.9 + Math.random() * 0.8; let x = COIL.x + Math.cos(an) * 0.55, y = COIL.y, z = COIL.z + Math.sin(an) * 0.55;
      for (let k = 0; k < 7; k++) { a[n++] = x; a[n++] = y; a[n++] = z; x += Math.cos(an) * len / 7 + (Math.random() - 0.5) * 0.22; y += (Math.random() - 0.35) * 0.34; z += Math.sin(an) * len / 7 + (Math.random() - 0.5) * 0.22; a[n++] = x; a[n++] = y; a[n++] = z; } }
    boltGeo.attributes.position.needsUpdate = true;
  }
  const floaters = [[new THREE.TorusGeometry(0.26, 0.09, 8, 18), "#ff6a10", -2.6, 5.1, -2.6], [new THREE.OctahedronGeometry(0.3), "#ffd24a", -1.2, 5.35, -3], [new THREE.BoxGeometry(0.36, 0.36, 0.36), "#7fe3ff", 1.3, 5.3, -3], [new THREE.IcosahedronGeometry(0.28), "#ff7fa8", 2.6, 5.05, -2.6]].map(([g, c, x, y, z]) => { const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: c, flatShading: true })); m.position.set(x, y, z); scene.add(m); return { m, y }; });
  const board = document.createElement("canvas"); board.width = 512; board.height = 400;
  const boardTex = new THREE.CanvasTexture(board); boardTex.colorSpace = THREE.SRGBColorSpace;
  const boardMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 1.64), new THREE.MeshLambertMaterial({ map: boardTex })); boardMesh.position.set(-4.35, 3.75, -4.8); scene.add(boardMesh);
  const chalk = () => { const c = board.getContext("2d"); c.fillStyle = "#17302f"; c.fillRect(0, 0, 512, 400); c.strokeStyle = "#c7a878"; c.lineWidth = 16; c.strokeRect(0, 0, 512, 400); c.fillStyle = c.strokeStyle = "#eef2e6"; c.font = '700 44px "Bricolage Grotesque", sans-serif'; c.fillText("danfo − wheels", 44, 84); c.fillText("= no potholes", 44, 138); c.lineWidth = 5; c.lineJoin = "round"; c.strokeRect(120, 210, 230, 74); c.strokeRect(150, 180, 150, 30); for (const x of [160, 290]) { c.beginPath(); c.moveTo(x, 296); c.lineTo(x - 16, 336); c.moveTo(x + 14, 296); c.lineTo(x + 14, 344); c.moveTo(x + 28, 296); c.lineTo(x + 44, 336); c.stroke(); } c.font = '700 34px "Bricolage Grotesque", sans-serif'; c.fillText("works!", 376, 260); boardTex.needsUpdate = true; };
  chalk(); if (document.fonts) document.fonts.load('700 44px "Bricolage Grotesque"').then(chalk);

  /* A small helper that hovers around and watches you */
  const bot = new THREE.Group(), botEye = new THREE.Group();
  { const M = (g, c, x, y, z, basic) => { const m = new THREE.Mesh(g, basic ? new THREE.MeshBasicMaterial({ color: c }) : new THREE.MeshLambertMaterial({ color: c })); m.position.set(x, y, z); return m; };
    bot.add(M(new THREE.BoxGeometry(0.62, 0.44, 0.44), "#f2efe4", 0, 0, 0), M(new THREE.BoxGeometry(0.5, 0.3, 0.04), "#121a1c", 0, 0, 0.23), M(new THREE.CylinderGeometry(0.24, 0.25, 0.2, 16), "#1b2a6b", 0, 0.3, 0), M(new THREE.CylinderGeometry(0.255, 0.255, 0.05, 16), "#ffd24a", 0, 0.24, 0), (() => { const m = M(new THREE.CylinderGeometry(0.2, 0.235, 0.1, 16), "#24388a", 0.05, 0.42, 0); m.rotation.z = -0.32; return m; })(), M(new THREE.BoxGeometry(0.12, 0.08, 0.5), "#ff6a10", -0.38, 0, 0), M(new THREE.BoxGeometry(0.12, 0.08, 0.5), "#ff6a10", 0.38, 0, 0), M(new THREE.CylinderGeometry(0.16, 0.08, 0.07, 12), "#8fe9ff", 0, -0.27, 0, 1));
    botEye.add(M(new THREE.CapsuleGeometry(0.035, 0.07, 4, 8), "#8fe9ff", -0.1, 0, 0, 1), M(new THREE.CapsuleGeometry(0.035, 0.07, 4, 8), "#8fe9ff", 0.1, 0, 0, 1)); botEye.position.z = 0.27; bot.add(botEye); bot.position.set(3, 4, 7); scene.add(bot); }
  const botTo = V(3, 4, 7);

  /* Soft halos: a cheap, controllable glow around every lamp and eye */
  const haloTex = (() => { const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d"), r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, "rgba(255,255,255,1)"); r.addColorStop(0.25, "rgba(255,255,255,.42)"); r.addColorStop(0.6, "rgba(255,255,255,.09)"); r.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = r; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })();
  const halo = (color, size, x, y, z, parent = scene, op = 0.8, wide = 1) => { const h = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, color, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); h.scale.set(size * wide, size, 1); h.position.set(x, y, z); h.userData.op = op; parent.add(h); return h; };
  // Light lying on wet tar
  const pool = (color, x, z, w, d, op = 0.3) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: haloTex, color, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.14, z); m.userData.op = op; scene.add(m); return m; };
  const mains = [pool("#ffb062", 0, 12, 17, 7, 0.5), pool("#ffd24a", 11.6, 11.5, 6, 5, 0.34), pool("#8fe9ff", -4, 14.5, 9, 3, 0.16), halo("#ffcf8a", 3.4, -3, 4.5, 0.9, scene, 0.42), halo("#ffcf8a", 3.4, 3, 4.5, 0.9, scene, 0.42), halo("#ffe0a8", 13, 0, 7, 5.3, scene, 0.22, 1.5)];
  // Neon tube along the roof edge
  const TUBE = new THREE.MeshBasicMaterial({ color: "#8fe9ff", toneMapped: false }); for (const [w, h, d, x, y, z] of [[13.9, 0.07, 0.07, 0, 6.04, 5.62], [0.07, 0.07, 10.4, -6.96, 6.04, 0.4], [0.07, 0.07, 10.4, 6.96, 6.04, 0.4]]) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), TUBE); m.position.set(x, y, z); scene.add(m); }
  mains.push(halo("#8fe9ff", 2.2, 0, 6.04, 5.7, scene, 0.3, 8));

  /* The big one. Painted like a danfo, works like a crane, and looks at whoever is looking at it. */
  const rb = (w, h, d, r) => new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.01, h / 2.01, d / 2.01)), std = (color, roughness, metalness) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const mechM = { Y: std("#f5b914", 0.4, 0.15), K: std("#181d1f", 0.5, 0.35), S: std("#5f6b6e", 0.32, 0.85), O: std("#ff6a10", 0.42, 0.1), E: new THREE.MeshBasicMaterial({ color: "#a6efff", toneMapped: false }) };
  const mech = new THREE.Group(), MX = -1.4, MZ = -10.4; mech.position.set(MX, 0, MZ); scene.add(mech);
  const put = (geo, mat, x, y, z, parent) => { const m = new THREE.Mesh(geo, mechM[mat]); m.position.set(x, y, z); m.castShadow = mat !== "E"; parent.add(m); return m; };
  const chest = new THREE.Group(); chest.position.y = 10.6; mech.add(chest);
  put(rb(6.2, 3.5, 3.6, 0.7), "Y", 0, 0, 0, chest); put(rb(6.26, 0.34, 3.66, 0.05), "K", 0, -0.55, 0, chest); put(rb(6.26, 0.34, 3.66, 0.05), "K", 0, -1.15, 0, chest); put(rb(3.4, 0.95, 0.3, 0.2), "K", 0, 0.72, 1.76, chest); put(rb(4.4, 1, 3, 0.3), "K", 0, -2, 0, chest); for (const x of [-1, 1]) { put(new THREE.CylinderGeometry(0.42, 0.42, 0.3, 28).rotateX(Math.PI / 2), "S", x * 2.35, 0.75, 1.75, chest); put(new THREE.CylinderGeometry(0.31, 0.31, 0.32, 28).rotateX(Math.PI / 2), "E", x * 2.35, 0.75, 1.78, chest); mains.push(halo("#fff0c8", 2.6, x * 2.35, 0.75, 2.1, chest, 0.5)); put(rb(0.9, 2.5, 0.9, 0.2), "S", x * 1.5, 0.9, -2, chest); }
  paint(3.1, 0.72, 512, (g, W, H) => words(g, "NO SHAKING", W / 2, H / 2 + 4, 84, "#ffd24a", W - 24), 0, 0.72, 1.93, 0, chest, true);
  put(new THREE.CylinderGeometry(1.15, 1.3, 1.6, 28), "S", 0, 7.8, 0, mech); put(rb(4.2, 1.7, 2.9, 0.4), "Y", 0, 6.6, 0, mech); for (const x of [-1.35, 1.35]) { put(rb(1.5, 6, 1.9, 0.35), "Y", x, 3, 0, mech); put(rb(1.9, 0.8, 3, 0.25), "K", x, 0.4, 0.4, mech); }
  const neck = new THREE.Group(); neck.position.set(0, 2, 0.2); chest.add(neck); put(new THREE.CylinderGeometry(0.5, 0.7, 0.8, 24), "S", 0, 0, 0, neck); const skull = new THREE.Group(); skull.position.y = 1.15; neck.add(skull); put(rb(3, 1.9, 2.2, 0.55), "Y", 0, 0, 0, skull); put(rb(2.5, 1.2, 0.3, 0.35), "K", 0, -0.02, 1.02, skull); put(rb(3.04, 0.18, 2.24, 0.05), "K", 0, 0.62, 0, skull); for (const x of [-1, 1]) { put(new THREE.CylinderGeometry(0.42, 0.42, 0.3, 24).rotateZ(Math.PI / 2), "O", x * 1.6, 0, 0, skull); } put(new THREE.CylinderGeometry(0.04, 0.05, 1.5, 8), "S", 1.1, 1.6, -0.5, skull); const tipL = put(new THREE.SphereGeometry(0.13, 14, 10), "E", 1.1, 2.4, -0.5, skull);
  const mEyes = [-0.52, 0.52].map((x) => put(new THREE.CapsuleGeometry(0.17, 0.32, 6, 16), "E", x, 0, 1.2, skull)); const eyeGlow = [-0.52, 0.52].map((x) => halo("#7fe3ff", 2, x, 0, 1.4, skull, 0.65)); halo("#7fe3ff", 1.1, 1.1, 2.4, -0.5, skull, 0.8);
  const A1 = 4.5, A2 = 4.7;
  const limb = () => { const g = new THREE.Group(); mech.add(g); const bone = (len, w) => { const b = new THREE.Group(); g.add(b); put(rb(w, len * 0.86, w * 1.05, 0.28), "Y", 0, 0, 0, b); put(rb(w + 0.05, 0.3, w * 1.05 + 0.05, 0.05), "K", 0, len * 0.18, 0, b); put(rb(w + 0.05, 0.3, w * 1.05 + 0.05, 0.05), "K", 0, len * 0.02, 0, b); for (const k of [-1, 1]) put(new THREE.CylinderGeometry(0.11, 0.11, len * 0.7, 12), "S", k * (w / 2 + 0.14), 0, 0, b); return b; }; const a = bone(A1, 1.25), b = bone(A2, 1.05), sh = put(new THREE.SphereGeometry(1.12, 28, 20), "K", 0, 0, 0, g), cap = put(rb(2.1, 1.1, 2.3, 0.45), "Y", 0, 0, 0, g), el = put(new THREE.SphereGeometry(0.72, 24, 16), "S", 0, 0, 0, g), hand = new THREE.Group(); g.add(hand); put(rb(1.3, 0.55, 1.3, 0.2), "K", 0, 0, 0, hand); put(new THREE.SphereGeometry(0.5, 18, 14), "S", 0, -0.35, 0, hand); const f = [[-0.45, 0.4], [0, 0.45], [0.45, 0.4], [0, -0.55]].map(([x, z]) => { const p = new THREE.Group(); p.position.set(x, 0.25, z); hand.add(p); put(rb(0.32, 0.95, 0.32, 0.1), "S", 0, 0.42, 0, p); p.userData.z = Math.sign(z); return p; }); return { a, b, sh, cap, el, hand, f, at: V(0, 0, 0) }; };
  const armL = limb(), armR = limb(), m1 = V(0, 0, 0), m2 = V(0, 0, 0), m3 = V(0, 0, 0), POLE = V(0, 0, 0);
  // Two bones between a shoulder and a hand, elbow pushed outwards.
  function reachTo(L, sx, sy, sz, target, out, open) {
    m1.set(sx, sy, sz); m2.copy(target).sub(m1); let d = m2.length(); const dir = m2.clone().normalize(); d = Math.min(d, A1 + A2 - 0.05); const a = (A1 * A1 + d * d - A2 * A2) / (2 * d), h = Math.sqrt(Math.max(0, A1 * A1 - a * a)); POLE.set(out, -0.55, -0.35).addScaledVector(dir, -POLE.dot(dir)).normalize(); const e = m1.clone().addScaledVector(dir, a).addScaledVector(POLE, h); m3.copy(m1).addScaledVector(dir, d);
    span(L.a, m1, e); span(L.b, e, m3); L.sh.position.copy(m1); L.cap.position.set(sx, sy + 0.55, sz); L.el.position.copy(e); L.hand.position.copy(m3); L.at.copy(m3); L.f.forEach((p) => (p.rotation.x = p.userData.z * (-0.5 + open)));
  }
  // The danfo it is fixing, and the drones welding it
  const patient = bus(); patient.scale.setScalar(1.12); const seam = V(0, 0, 0);
  const quad = (s, cargo) => { const g = new THREE.Group(); g.scale.setScalar(s); scene.add(g); put(rb(0.7, 0.24, 0.7, 0.1), "O", 0, 0, 0, g); put(rb(0.4, 0.13, 0.08, 0.04), "K", 0, 0, 0.35, g); for (const k of [-0.09, 0.09]) put(rb(0.06, 0.08, 0.04, 0.02), "E", k, 0, 0.4, g); const r = []; for (const x of [-1, 1]) for (const z of [-1, 1]) { const b = put(new THREE.CylinderGeometry(0.035, 0.035, 0.75, 6), "K", x * 0.38, 0.03, z * 0.38, g); b.rotation.set(0, (x * z * Math.PI) / 4, Math.PI / 2, "YXZ"); put(new THREE.CylinderGeometry(0.07, 0.07, 0.16, 10), "S", x * 0.63, 0.08, z * 0.63, g); r.push(put(rb(0.7, 0.012, 0.05, 0.005), "K", x * 0.63, 0.18, z * 0.63, g)); } if (cargo) { put(rb(0.7, 0.55, 0.7, 0.05), "Y", 0, -0.55, 0, g); put(rb(0.72, 0.08, 0.72, 0.02), "K", 0, -0.55, 0, g); } halo("#ff5a3c", 0.9, 0, -0.1, -0.5, g, 0.8); return { g, r }; };
  const welders = [quad(1.15), quad(1.15)], couriers = [quad(1, 1), quad(0.9, 1), quad(0.85, 1)];
  const NS = 110, spPos = new Float32Array(NS * 3).fill(-50), spVel = new Float32Array(NS * 3), spLife = new Float32Array(NS), sparks = new THREE.Points(new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(spPos, 3)), new THREE.PointsMaterial({ color: "#ffd890", size: 0.17, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); sparks.frustumCulled = false; scene.add(sparks); const arc = halo("#cfeaff", 4, 0, -50, 0, scene, 0.9), arcLight = new THREE.PointLight("#bfe4ff", 0, 16, 1.5); scene.add(arcLight); let spAt = 0;

  /* The street dog: same brain as the Pothole Dog project */
  const street = new THREE.Group(); street.position.set(0, 0.22, 0); street.scale.setScalar(1.75); scene.add(street); const dog = new Dog(), dogBody = dogMesh(street, { color: "#ff6a10" }); dog.x = -1.4; dog.z = 5.1; dog.yaw = 1.2; dog.speed = 1.7; dog.feet.forEach((f, i) => { const h = dog.hip(i); f.x = h[0]; f.z = h[1]; }); let dogT = 0;
  const wave = { until: -1 }; addEventListener("marvel:wave", () => { wave.until = time + 3.4; wake(); });
  let halted = !!window.__halt; addEventListener("marvel:halt", (e) => { halted = e.detail; wake(); });
  const heroOn = () => u < 1.02 || u > beats.length - 1.95, face = V(0, 0, 0), lookQ = new THREE.Quaternion(), LK = new THREE.Object3D();
  function machines(dt) {
    const on = heroOn(); mech.visible = patient.visible = on; for (const q of [...welders, ...couriers]) q.g.visible = on; sparks.visible = arc.visible = on; if (!on) { arcLight.intensity = 0; return; }
    const br = Math.sin(time * 0.9) * 0.09, sm = small(); mech.position.y = sm ? -2.1 : 0; mech.position.x = sm ? 0.4 : MX; patient.visible = on && !sm; for (const q of welders) q.g.visible = on && !sm; if (sm) street.scale.setScalar(1.2); for (const o of [armL.a, armL.b, armL.el, armL.hand]) o.visible = !sm; chest.position.y = 10.6 + br; chest.rotation.y = pointer.sx * 0.1; chest.rotation.x = 0.06;
    // Head: follow the pointer; look around when there is none
    face.set(camera.position.x + (pointer.on ? pointer.sx * 20 : Math.sin(time * 0.5) * 9 - 3), 5 + (pointer.on ? -pointer.sy * 11 : Math.sin(time * 0.37) * 3), 26); LK.position.set(MX, 13.8 + mech.position.y, MZ); LK.lookAt(face); lookQ.copy(LK.quaternion); skull.quaternion.slerp(lookQ, 1 - Math.exp(-dt * 5)); const bl = time % 5.1 < 0.14 ? 0.12 : 1; mEyes.forEach((e) => (e.scale.y = bl)); eyeGlow.forEach((h) => (h.material.opacity = 0.65 * bl)); mechM.E.color.set(powerGoal ? "#a6efff" : "#ffe08a"); tipL.visible = Math.sin(time * 4) > 0;
    const lx = 7.4 + Math.sin(time * 0.5) * 0.35, ly = 12.2 + Math.sin(time * 0.7) * 0.4 + br; patient.position.set(lx, ly + 0.45, -5.2); patient.rotation.set(0.06, 0.32 + Math.sin(time * 0.4) * 0.08, 0.05 + Math.sin(time * 0.7) * 0.03); reachTo(armR, 3.9, 11.4 + br, 0, m3.set(lx - MX, ly - 0.35, -5.2 - MZ).clone(), 1, 0.15);
    const wv = clamp((wave.until - time) * 2, 0, 1) * clamp((time - wave.until + 3.4) * 2.5, 0, 1); reachTo(armL, -3.9, 11.4 + br, 0, V(mix(-5.4, -7.4 + Math.sin(time * 8) * 1.2, wv), mix(6.95, 16.6, wv), mix(6.4, 3.4, wv)), -1, wv ? 0.55 : 0.1); armL.hand.rotation.set(mix(Math.PI, 0.1, wv), 0, wv * Math.sin(time * 8) * 0.25);
    welders.forEach((q, i) => { const t = time * 0.55 + i * 3.1; q.g.position.set(lx + Math.sin(t) * 2.6, ly + 2.1 + Math.sin(t * 2.3) * 0.5 + i * 0.5, -3.1 + Math.cos(t) * 0.6); q.g.lookAt(lx, ly + 1, -5.2); });
    couriers.forEach((q, i) => { const w = 96, x = (((time * (3.2 + i) + i * 34) % w) + w) % w - w / 2; q.g.position.set(i % 2 ? -x : x, 9.5 + i * 2.6 + Math.sin(time * 1.4 + i * 2) * 0.35, i === 1 ? 4 : -7 - i * 4); q.g.rotation.set(0.05, i % 2 ? -Math.PI / 2 : Math.PI / 2, 0); });
    for (const q of [...welders, ...couriers]) q.r.forEach((r, k) => (r.rotation.y = time * (k % 2 ? 31 : -31)));
    seam.copy(patient.position).add(m1.set(Math.sin(time * 0.35) * 1.8, 0.7, 1.15)); const weld = !halted && !sm && Math.sin(time * 0.8) > -0.35, fl = weld ? 0.55 + Math.random() * 0.45 : 0; arc.position.copy(seam); arc.material.opacity = fl * 0.9; arc.scale.setScalar(2.4 + fl * 2.2); arcLight.position.copy(seam); arcLight.position.z += 1; arcLight.intensity = fl * 60;
    if (dt > 0) { for (let i = 0; i < NS; i++) { spLife[i] -= dt; const k = i * 3; if (spLife[i] <= 0) { if (weld && spAt++ % 2) { spLife[i] = 0.5 + Math.random() * 0.9; spPos[k] = seam.x; spPos[k + 1] = seam.y; spPos[k + 2] = seam.z; const a = Math.random() * 6.28, v = 1 + Math.random() * 3.4; spVel[k] = Math.cos(a) * v; spVel[k + 1] = Math.random() * 3.6; spVel[k + 2] = Math.sin(a) * v * 0.6 + 1; } else spPos[k + 1] = -50; continue; } spVel[k + 1] -= 11 * dt; spPos[k] += spVel[k] * dt; spPos[k + 1] += spVel[k + 1] * dt; spPos[k + 2] += spVel[k + 2] * dt; } sparks.geometry.attributes.position.needsUpdate = true; }
    // Street dog wanders, or trots after the pointer
    dogT -= dt; if (dogT <= 0) { dogT = pointer.on ? 0.5 : 2.5 + Math.random() * 2; const c = sm ? 0.6 : 0.4, w = sm ? 2.2 : 5; dog.goal = { x: c + (pointer.on ? pointer.sx * w : (Math.random() - 0.5) * 2 * w * 0.8), z: 5 + Math.random() * 1.2 + (sm ? 1.6 : 0) }; } if (dt > 0) dog.update(dt); dogBody.pose(dog); street.visible = u < 1.02;
  }

  const hang = [];
  for (const x of [-3, 3]) { cyl(0.02, 0.02, 1.2, "#111", x, 5.4, 0.8, 4); add(new THREE.ConeGeometry(0.55, 0.45, 14, 1, true), "#e9e4d6", at(x, 4.7, 0.8)); const b = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), new THREE.MeshBasicMaterial({ color: "#ffe2ab" })); b.position.set(x, 4.5, 0.8); scene.add(b); hang.push(b); }

  const GLOSS = { "#23292b": [0.5, 0], "#24454d": [0.12, 0.6], "#2f3a3a": [0.4, 0.6], "#c9cfcc": [0.28, 0.85], "#5d686b": [0.4, 0.7], "#d88a4e": [0.25, 0.9], "#8d4a35": [0.55, 0.4], "#a55a41": [0.5, 0.45], "#1c5b47": [0.5, 0.05] };
  const still = (color) => { const side = color === "#e9e4d6" ? THREE.DoubleSide : THREE.FrontSide, [r, m] = GLOSS[color] || [0.82, 0.02]; return rich ? new THREE.MeshStandardMaterial({ color, roughness: r, metalness: m, flatShading: true, side }) : new THREE.MeshLambertMaterial({ color, flatShading: true, side }); };
  bins.forEach((list, color) => { const m = new THREE.Mesh(mergeGeometries(list), still(color)); m.receiveShadow = true; m.castShadow = true; scene.add(m); });

  // Adire panels hang on the side walls, and a bubbling pot of jollof is the main experiment.
  paint(3, 2.4, 512, (g, W, H) => adire(g, W, H, 5), 4.45, 3.95, -4.82);
  paint(12.6, 0.8, 1024, (g, W, H) => adire(g, W, H, 16), 0, 0.72, 1.42);
  cyl(0.42, 0.34, 0.5, "#23292b", -4.1, 1.5, -0.7, 18); cyl(0.47, 0.47, 0.06, "#c9cfcc", -4.1, 1.76, -0.7, 18);
  const jollof = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.05, 18), new THREE.MeshBasicMaterial({ color: "#ff6a2a" })); jollof.position.set(-4.1, 1.79, -0.7); scene.add(jollof);
  const bubbles = [0, 1, 2, 3].map((i) => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), new THREE.MeshBasicMaterial({ color: "#ffb04a" })); scene.add(m); return m; });

  /* Light */
  const hemi = new THREE.HemisphereLight("#f3cdb8", "#3d5a58", 1.9); scene.add(hemi);
  const sun = new THREE.DirectionalLight("#ff9a5c", 1.7); sun.position.set(-30, 16, 26); scene.add(sun);
  const bulbs = [-3, 3].map((x) => { const l = new THREE.PointLight("#ffdcae", 46, 17, 1.7); l.position.set(x, 4.35, 1); scene.add(l); return l; });
  const key = new THREE.SpotLight("#ffe0b4", 90, 16, 0.75, 0.6, 1.5); key.position.set(0.5, 5.6, 5.4); key.target.position.set(0, 1.6, 0); key.castShadow = !small(); key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -0.002; scene.add(key, key.target);
  const torch = new THREE.PointLight("#9fd4ff", 0, 9, 1.6); scene.add(torch);

  /* The robot arm, solved every frame */
  const ORANGE = new THREE.MeshStandardMaterial({ color: "#e24e00", emissive: "#3d1000", roughness: 0.5, metalness: 0 }), STEEL = new THREE.MeshStandardMaterial({ color: "#2a2d2e", roughness: 0.5, metalness: 0.5 });
  const L1 = 2.75, L2 = 2.6, S = V(0, 2.05, -1.9), UP = V(0, 1, 0);
  const mesh = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; scene.add(m); return m; };
  const base = mesh(new THREE.CylinderGeometry(0.55, 0.75, 0.55, 24), STEEL); base.position.set(0, 1.5, -1.9);
  box(2, 1.2, 1.4, "#4b3b2c", 0, 0.6, -1.9); { const m = new THREE.Mesh(new THREE.BoxGeometry(2, 1.2, 1.4), new THREE.MeshLambertMaterial({ color: "#4b3b2c" })); m.position.set(0, 0.62, -1.9); scene.add(m); }
  const upper = mesh(new THREE.CapsuleGeometry(0.24, L1, 6, 16), ORANGE), fore = mesh(new THREE.CapsuleGeometry(0.18, L2, 6, 16), ORANGE), wrist = mesh(new THREE.CapsuleGeometry(0.11, 0.42, 4, 12), STEEL);
  const joint = (r, l) => mesh(new THREE.CylinderGeometry(r, r, l, 20), STEEL), jS = joint(0.36, 0.8), jE = joint(0.3, 0.66), jW = joint(0.2, 0.46);
  { const ring = new THREE.MeshBasicMaterial({ color: "#8fe9ff", toneMapped: false }); for (const [j, r, l] of [[jS, 0.36, 0.8], [jE, 0.3, 0.66], [jW, 0.2, 0.46]]) for (const k of [-1, 1]) { const t = new THREE.Mesh(new THREE.TorusGeometry(r * 0.62, 0.02, 8, 28), ring); t.rotation.x = Math.PI / 2; t.position.y = (k * l) / 2; j.add(t); } for (const [m, L, r] of [[upper, L1, 0.24], [fore, L2, 0.18]]) { for (const y of [-0.3, 0.3]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(r + 0.025, r + 0.025, 0.12, 20), STEEL); c.position.y = L * y; m.add(c); } const h = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, L * 0.8, 8), STEEL); h.position.set(r + 0.07, 0, 0); m.add(h); } }
  const jaws = [-1, 1].map(() => mesh(new THREE.BoxGeometry(0.1, 0.42, 0.24), STEEL)), palm = mesh(new THREE.BoxGeometry(0.62, 0.12, 0.26), STEEL);
  const q = new THREE.Quaternion(), t1 = V(0, 0, 0), t2 = V(0, 0, 0), side = V(0, 0, 0), elbow = V(0, 0, 0), wr = V(0, 0, 0);
  const span = (m, a, b) => { m.position.copy(a).add(b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(UP, t1.copy(b).sub(a).normalize()); };
  function pose(grip, upDir, open) {
    // The wrist sits just below whatever is being held.
    wr.copy(grip).addScaledVector(upDir, -0.62);
    t2.copy(wr).sub(S);
    const r = Math.hypot(t2.x, t2.z) || 1e-4, max = L1 + L2 - 0.02, d0 = t2.length();
    if (d0 > max) { t2.multiplyScalar(max / d0); wr.copy(S).add(t2); }
    const d = Math.min(d0, max), a = Math.atan2(t2.y, r), b = Math.acos(clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1));
    const th = a + b, dx = t2.x / r, dz = t2.z / r;
    elbow.set(S.x + dx * Math.cos(th) * L1, S.y + Math.sin(th) * L1, S.z + dz * Math.cos(th) * L1);
    span(upper, S, elbow); span(fore, elbow, wr); span(wrist, wr, grip);
    side.set(dz, 0, -dx); q.setFromUnitVectors(UP, side);
    for (const [j, p] of [[jS, S], [jE, elbow], [jW, wr]]) { j.position.copy(p); j.quaternion.copy(q); }
    palm.position.copy(grip).addScaledVector(upDir, -0.16); const x = t1.set(1, 0, 0).applyQuaternion(hold.quaternion);
    palm.quaternion.copy(hold.quaternion);
    jaws.forEach((j, i) => { j.quaternion.copy(hold.quaternion); j.position.copy(grip).addScaledVector(upDir, 0.06).addScaledVector(x, (i ? 1 : -1) * open); });
  }

  /* Project screens the arm hands over */
  const loader = new THREE.TextureLoader(), hold = new THREE.Object3D();
  const items = beats.filter((b) => b.dataset.img).map((b, i, all) => {
    const ar = +b.dataset.ar || 1.6, h = ar > 1 ? 1.62 : 2.3, w = h * ar, g = new THREE.Group();
    const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, h + 0.14, 0.1), new THREE.MeshStandardMaterial({ color: "#121212", roughness: 0.4 })); frame.castShadow = true;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: "#1b2b28", toneMapped: false })); face.position.z = 0.056;
    loader.load(b.dataset.img, (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; face.material.map = t; face.material.color.set("#fff"); face.material.needsUpdate = true; draw(); });
    g.add(frame, face); scene.add(g);
    const n = all.length, x = mix(-3.7, 3.7, n > 1 ? i / (n - 1) : 0.5), s = 0.62;
    return { g, h, w, fit: 1, front: V(0, 3, 1), card: b.querySelector(".panel"), shown: -1, beat: beats.indexOf(b), slot: V(x, 1.62, 0.35), slotQ: new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.95, 0, 0)), s };
  });

  /* Camera path: one key per beat, plus a way in through the door */
  function keys() {
    const m = small(), k = [];
    beats.forEach((b, i) => {
      const n = items.findIndex((it) => it.beat === i);
      if (i === 0) k.push(m ? [V(1.4, 4.3, 27.5), V(0.1, 10.9, 0)] : [V(13, 3.2, 25), V(-5.2, 7.6, 0)]);
      else if (n >= 0) { const sway = (n - (items.length - 1) / 2) * 0.22; k.push(m ? [V(sway, 3.7, 9.4), V(0, 1.75, 0)] : [V(-1.2 + sway, 3.4, 7), V(-0.9 + sway * 0.4, 2.6, 0)]); }
      else k.push(m ? [V(0, 13, 26), V(0, 30, -60)] : [V(-6, 13, 22), V(-10, 27, -60)]);
    });
    return k;
  }
  // Fit each screen into the free space beside (or above) its card, measured in pixels.
  const depth = () => (small() ? 6.6 : 5.4);
  let path = [], anchors = [], VW = 1, VH = 1;
  function measure() {
    path = keys();
    const probe = new THREE.PerspectiveCamera(camera.fov, VW / VH, 0.1, 10), T = Math.tan((camera.fov * Math.PI) / 360) * depth(), unit = (2 * T) / VH;
    anchors = beats.map((b, i) => {
      if (i === 0) return 0;
      const it = items.find((x) => x.beat === i);
      if (!it) return stage.offsetHeight - innerHeight * 1.02;
      const card = b.querySelector(".panel"), ph = card.offsetHeight; card.style.setProperty("--ph", ph + "px");
      const top = parseFloat(getComputedStyle(card).top) || 0, r = card.getBoundingClientRect();
      const bx = small() ? [16, VW - 16, 72, top - 34] : [r.right + 48, VW - 44, 76, innerHeight - 92];
      it.fit = Math.min(((bx[1] - bx[0]) * unit) / (it.w + 0.14), ((bx[3] - bx[2]) * unit) / (it.h + 0.14), 2);
      const cx = (bx[0] + bx[1]) / 2, cy = (bx[2] + bx[3]) / 2;
      probe.position.copy(path[i][0]); probe.lookAt(path[i][1]);
      it.front = V((cx - VW / 2) * unit, (VH / 2 - cy) * unit, -depth()).applyQuaternion(probe.quaternion).add(probe.position);
      return b.offsetTop + (b.offsetHeight - ph) / 2 - top;
    });
  }
  const presentQ = new THREE.Quaternion();

  let u = 0, goal = 0, power = 1, powerGoal = 1, backup = 1, offAt = -1, time = 0, last = 0, raf = 0, seen = true;
  const pointer = { x: 0, y: 0, sx: 0, sy: 0, on: false };
  let shownVeil = 1, shownLit = 1;
  const light = document.querySelector("#light");
  const camP = V(0, 0, 0), camL = V(0, 0, 0), up = V(0, 1, 0), grip = V(0, 3, 1), want = V(0, 0, 0);

  const HC = new THREE.Color("#f3cdb8"), HC_OFF = new THREE.Color("#6d93b5");
  function progress() {
    const y = -stage.getBoundingClientRect().top;
    if (y <= 0) return 0;
    for (let i = 1; i < anchors.length; i++) if (y < anchors[i]) return i - 1 + (y - anchors[i - 1]) / (anchors[i] - anchors[i - 1]);
    return anchors.length - 1;
  }

  function update(dt) {
    const live = halted ? 0 : dt; time += live;
    u = reduce.matches ? Math.round(goal) : u + (goal - u) * (1 - Math.exp(-dt * 7));
    power += (powerGoal - power) * (1 - Math.exp(-dt * 9));
    // After a power cut, a few places start their generators.
    const gen = powerGoal ? 1 : offAt >= 0 && time - offAt > 1.6 ? 1 : 0;
    backup += (gen - backup) * (1 - Math.exp(-dt * 6));
    const flick = powerGoal === 1 && power < 0.96 ? (Math.sin(time * 70) > 0 ? 1 : 0.55) : 1, p = power * flick;
    sky.material.uniforms.on.value = 0.25 + 0.75 * power; stars.material.opacity = (1 - power) * 0.95;
    scene.fog.color.copy(FOG_OUT).lerp(FOG, 0.12 + 0.88 * power);
    glass.color.setScalar(0.06 + 0.94 * p); glassBackup.color.setScalar(0.06 + 0.94 * backup);
    hemi.intensity = 0.5 + 1.4 * power; sun.intensity = 0.2 + 1.5 * power; hemi.color.copy(HC_OFF).lerp(HC, power);
    bulbs.forEach((b) => (b.intensity = 34 * p)); key.intensity = 10 + 58 * p; hang.forEach((h) => h.material.color.set("#ffe2ab").multiplyScalar(0.08 + 0.92 * p));
    signMat.color.setScalar(0.2 + 0.8 * p); lamps.material.opacity = 0.08 + 0.92 * p;
    torch.intensity = (1 - power) * 26;
    party.material.opacity = 0.12 + 0.88 * backup; suya.color.setScalar(0.35 + 0.65 * backup); coals.material.color.setRGB(1, 0.3 + 0.08 * Math.sin(time * 5), 0.1);
    { const a = smokeGeo.attributes.position.array; for (let i = 0; i < 16; i++) { const t = (time * 0.22 + i / 16) % 1; a[i * 3] = 11.6 + Math.sin(i * 2.4) * 1.1 + t * 1.6; a[i * 3 + 1] = 4 + t * 5.5; a[i * 3 + 2] = 6 + Math.cos(i * 1.7) * 0.5; } smokeGeo.attributes.position.needsUpdate = true; }
    bubbles.forEach((b, i) => { const t = (time * 0.8 + i * 0.27) % 1; b.position.set(-4.1 + Math.sin(i * 2.1) * 0.22, 1.8 + t * 0.32, -0.7 + Math.cos(i * 2.1) * 0.2); b.scale.setScalar(Math.sin(t * Math.PI)); });

    const w = 118; for (const b of buses) { b.g.position.x = b.dir * ((((b.o + time * b.v) % w) + w) % w - w / 2); b.g.visible = b.z !== 15.2 || !small(); b.g.position.y = b.y + Math.sin(time * 1.6 + b.o) * 0.12; b.g.rotation.z = Math.sin(time * 1.1 + b.o) * 0.025; }
    cars.forEach((c, i) => (c.position.x = ((time * (i ? -7 : 7)) % 20)));

    // Camera
    const i = clamp(Math.floor(u), 0, path.length - 1), j = Math.min(i + 1, path.length - 1);
    let f = ease(clamp(u - i, 0, 1));
    // Phones never fly between the street and the bench: a tall screen would show only sky and a cropped sign.
    // The picture fades out, the camera moves while nobody sees it, and the picture fades back in.
    let veil = 1;
    if (small() && i !== j && (i === 0 || j === path.length - 1)) { const at = i === 0 ? 0.42 : 0.58, k = u - i; f = k < at ? 0 : 1; veil = clamp((Math.abs(k - at) - 0.02) / 0.1, 0, 1); }
    const lit = small() ? clamp(1 - (u - 0.1) / 0.15, 0, 1) : 1; if (lit !== shownLit) { shownLit = lit; light.style.opacity = lit; light.style.visibility = lit ? "" : "hidden"; }
    if (veil !== shownVeil) { shownVeil = veil; canvas.style.opacity = veil; }
    camP.lerpVectors(path[i][0], path[j][0], f); camL.lerpVectors(path[i][1], path[j][1], f);
    if (i === 0 && !small()) camP.y -= Math.sin(f * Math.PI) * 0.5; // duck under the signboard
    pointer.sx += (pointer.x - pointer.sx) * (1 - Math.exp(-live * 4)); pointer.sy += (pointer.y - pointer.sy) * (1 - Math.exp(-live * 4));
    const drift = reduce.matches ? 0 : 1, amt = u < 0.5 ? 1.1 : 0.32;
    camera.position.set(camP.x + pointer.sx * amt * drift, camP.y - pointer.sy * amt * 0.5 * drift, camP.z);
    camera.lookAt(camL);

    // Which screen is being handed over?
    presentQ.copy(camera.quaternion);
    let act = null, best = 0;
    for (const it of items) {
      const d = Math.abs(u - it.beat), a = small() ? ease(clamp((0.47 - d) / 0.17, 0, 1)) : ease(clamp((0.44 - d) / 0.26, 0, 1)); it.a = a;
      it.g.position.lerpVectors(it.slot, it.front, a); it.g.position.y += Math.sin(a * Math.PI) * 0.55; it.g.quaternion.slerpQuaternions(it.slotQ, presentQ, a);
      if (a > 0.98 && drift) it.g.position.y += Math.sin(time * 1.3) * 0.025;
      it.g.scale.setScalar(mix(it.s, it.fit, a));
      const show = Math.round(clamp(((small() ? 0.47 : 0.35) - d) / (small() ? 0.07 : 0.1), 0, 1) * 50) / 50;
      if (show !== it.shown) { it.shown = show; it.card.style.opacity = show; it.card.classList.toggle("off", show < 0.5); }
      if (a > best) { best = a; act = it; }
    }
    const lip = (it) => want.set(0, -(it.h / 2 + 0.07) * it.g.scale.y - 0.17, 0).applyQuaternion(it.g.quaternion).add(it.g.position);
    let open = 0.11;
    if (act) { lip(act); hold.quaternion.copy(act.g.quaternion); grip.copy(want); }
    else {
      // Hands free: travel between screens, or wave at the pointer from the street.
      const first = items[0], lastIt = items[items.length - 1]; open = 0.24;
      if (u <= first.beat - 0.44) { const k = ease(clamp((u - (first.beat - 0.8)) / 0.36, 0, 1)); lip(first); hold.quaternion.copy(first.g.quaternion); t2.set(pointer.on ? 0.4 + pointer.sx * 2.6 : Math.sin(time * 0.7) * 1.6, pointer.on ? 3.7 - pointer.sy * 1.3 : 3.9 + Math.sin(time * 1.4) * 0.5, 1.3); grip.lerpVectors(t2, want, k); q.setFromUnitVectors(UP, t1.set(pointer.sx * 0.5, 1, 0.5).normalize()); hold.quaternion.slerp(q, 1 - k); }
      else if (u >= lastIt.beat + 0.44) { lip(lastIt); t2.copy(want); hold.quaternion.copy(lastIt.g.quaternion); const k = ease(clamp((u - lastIt.beat - 0.44) / 0.4, 0, 1)); grip.lerpVectors(t2, want.set(1.6, 3.9, 0.6), k); }
      else { const b = items.findIndex((it) => it.beat > u), A = items[b - 1], B = items[b], k = ease(clamp((u - A.beat - 0.44) / 0.12, 0, 1)); lip(A); t2.copy(want); lip(B); grip.lerpVectors(t2, want, k); grip.y += Math.sin(k * Math.PI) * 0.5; hold.quaternion.slerpQuaternions(A.g.quaternion, B.g.quaternion, k); }
    }
    up.set(0, 1, 0).applyQuaternion(hold.quaternion); pose(grip, up, open);
    const spark = time - boltAt; if (spark > 0.07) { boltAt = time; if (!halted) strike(); } bolts.visible = drift === 0 || Math.sin(time * 2.1) > -0.55;
    jarMat.color.setScalar(0.72 + 0.2 * Math.sin(time * 1.7)); floaters.forEach((f, i) => { f.m.position.y = f.y + Math.sin(time * 1.2 + i * 1.7) * 0.12; f.m.rotation.set(time * 0.5 + i, time * 0.7, 0); });
    // The helper hovers beside whatever is on show.
    if (act && best > 0.5) botTo.set(((act.w / 2) * act.g.scale.x - 0.35) * (small() ? -1 : 1), (act.h / 2) * act.g.scale.y + 0.34, 0.1).applyQuaternion(act.g.quaternion).add(act.g.position); else if (u < (small() ? 0.42 : 0.6)) botTo.set(small() ? 2.6 : 3.2, 3.4, 7.5); else botTo.set(1.6, 4.5, 1.4);
    botTo.y += Math.sin(time * 1.9) * 0.05; bot.position.lerp(botTo, drift && !halted ? 1 - Math.exp(-dt * 4) : 1);
    bot.lookAt(camera.position); bot.rotateY(pointer.sx * 0.5); bot.rotateX(pointer.sy * 0.25); bot.scale.setScalar(u < (small() ? 0.42 : 0.6) ? 1.6 : 0.8); botEye.scale.y = time % 4.3 < 0.13 ? 0.15 : 1; botEye.position.x = pointer.sx * 0.06;
    machines(live); const lamp = 0.12 + 0.88 * p; for (const h of mains) h.material.opacity = h.userData.op * lamp; TUBE.color.set("#8fe9ff").multiplyScalar(0.15 + 0.85 * backup);
    torch.position.copy(grip).addScaledVector(up, 0.3).add(t1.set(0, 0.2, 0.9));
  }
  function draw() { renderer.render(scene, camera); }
  let slow = 0, ratio = 1, moved = 0, woke = 0, skip = false;
  function frame(now) {
    raf = 0;
    if (seen && !document.hidden && !reduce.matches && !(halted && now - woke > 2500)) raf = requestAnimationFrame(frame);
    // Phones draw every other frame while nothing is being scrolled, to save battery.
    if (small() && now - moved > 900 && (skip = !skip)) return;
    const gap = last ? now - last : 16, dt = Math.min(0.05, gap / 1000); last = now;
    // If the device struggles, lower the resolution a step at a time.
    if (now - moved < 400 && gap < 200) { slow = slow * 0.95 + gap * 0.05; if (slow > 25 && ratio > 0.8) { ratio = Math.max(0.8, ratio - 0.25); slow = 14; renderer.setPixelRatio(ratio); } }
    goal = progress(); update(dt); draw();
  }
  function wake() { woke = performance.now(); if (!raf && seen && !document.hidden) { last = 0; raf = requestAnimationFrame(frame); } }

  function size() {
    const el = canvas.parentElement, w = Math.round(el.clientWidth);
    // On touch screens a height change is only the address bar. Keep the first height, or the scene would zoom.
    const touch = matchMedia("(pointer: coarse)").matches;
    if (!touch || w !== VW) { el.style.height = ""; if (touch) el.style.height = Math.max(el.clientHeight, Math.min(screen.height, innerHeight + 110)) + "px"; }
    const h = Math.round(el.clientHeight);
    // Resizing a canvas blanks it, and phones fire resize whenever the address bar moves.
    if (w !== VW || h !== VH) {
      VW = w; VH = h; ratio = Math.min(devicePixelRatio || 1, small() ? 1.5 : 1.75);
      renderer.setPixelRatio(ratio); renderer.setSize(w, h, false);
      camera.aspect = w / h; camera.fov = small() ? 50 : 45; camera.updateProjectionMatrix();
    }
    measure(); wake();
  }
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); document.documentElement.classList.add("no-world"); });
  canvas.addEventListener("webglcontextrestored", () => { document.documentElement.classList.remove("no-world"); wake(); });
  if (document.fonts) document.fonts.ready.then(size);
  addEventListener("resize", size);
  addEventListener("scroll", () => { moved = performance.now(); wake(); }, { passive: true });
  document.addEventListener("visibilitychange", wake);
  new IntersectionObserver((e) => { seen = e[0].isIntersecting; wake(); }).observe(stage);
  stage.addEventListener("pointermove", (e) => { if (e.pointerType === "touch") return; pointer.on = true; pointer.x = (e.clientX / innerWidth) * 2 - 1; pointer.y = (e.clientY / innerHeight) * 2 - 1; });
  light.hidden = false;
  light.addEventListener("click", () => { powerGoal = powerGoal ? 0 : 1; offAt = powerGoal ? -1 : time; light.textContent = powerGoal ? "Take the light" : "Bring back the light"; if (reduce.matches) { power = backup = powerGoal; } wake(); });

  document.documentElement.classList.add("has-world"); size();
  if (reduce.matches) { goal = u = progress(); }
}
