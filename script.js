/* =========================================================
   THE OFFICE — interactive 3D portfolio (Three.js)
   ========================================================= */
import * as THREE from './assets/three.module.js';

/* ---------------------------------------------------------
   helpers
   --------------------------------------------------------- */
const $ = (s) => document.querySelector(s);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const canvas = $('#scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = false;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xf3ecdf);

/* ---------- camera (isometric orthographic) ---------- */
const CAM_DIR = new THREE.Vector3(1, 0.95, 1).normalize();
const camTarget = new THREE.Vector3(6, 0, 34);
const camGoal = new THREE.Vector3(6, 0, 34);

const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 500);
camera.position.copy(camTarget).addScaledVector(CAM_DIR, 120);
camera.lookAt(camTarget);

function fitCamera() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const aspect = w / h;

  let viewW, viewH;
  if (aspect < 1) {
    viewW = 30;
    viewH = viewW / aspect;
  } else {
    viewH = 34;
    viewW = viewH * aspect;
  }
  camera.left = -viewW / 2;
  camera.right = viewW / 2;
  camera.top = viewH / 2;
  camera.bottom = -viewH / 2;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h, false);
}
fitCamera();
window.addEventListener('resize', fitCamera);

/* ---------- lights ---------- */
const hemi = new THREE.HemisphereLight(0xffffff, 0xd8c9ae, 1.25);
scene.add(hemi);

const sun = new THREE.DirectionalLight(0xfff3e0, 1.5);
sun.position.set(30, 46, 34);
sun.castShadow = false;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -46;
sun.shadow.camera.right = 46;
sun.shadow.camera.top = 46;
sun.shadow.camera.bottom = -46;
sun.shadow.camera.near = 1;
sun.shadow.camera.far = 140;
sun.shadow.bias = -0.0006;
scene.add(sun);

const fill = new THREE.DirectionalLight(0xdfe9ff, 0.35);
fill.position.set(-20, 24, -18);
scene.add(fill);

/* ---------- palette + materials ---------- */
const C = {
  floor: 0xf1e8d8,
  walk: 0xd9d1c2,
  wall: 0xf8f2e7,
  wallTop: 0xa7c4ae,
  sage: 0x8fae9b,
  sageDark: 0x2f5445,
  wood: 0xc9a26b,
  woodDark: 0xa9814f,
  white: 0xffffff,
  ink: 0x2a2823,
  plant: 0x3f7a52,
  plant2: 0x548f63,
  pot: 0xe6dfd0,
  screen: 0x2b2f36,
  chair: 0x39463f,
  black: 0x22221f,
  skin: 0xd9a87f,
  hair: 0x241c17,
  rug: 0xe3d8c4,
  sofa: 0x8fa898
};

const matCache = new Map();
function mat(color, opts) {
  const key = color + '|' + JSON.stringify(opts || {});
  if (!matCache.has(key)) {
    matCache.set(key, new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.92, metalness: 0 }, opts || {})));
  }
  return matCache.get(key);
}

const world = new THREE.Group();
scene.add(world);

function addBox(w, h, d, color, x, y, z, opts) {
  opts = opts || {};
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color, opts.mat));
  m.position.set(x, y, z);
  m.castShadow = opts.cast !== false;
  m.receiveShadow = opts.receive !== false;
  world.add(m);
  return m;
}

/* ---------------------------------------------------------
   NAVIGATION GRID  (A* pathfinding, so nobody walks through
   walls, tables or chairs)
   --------------------------------------------------------- */
const CELL = 0.5;
const GW = Math.round(36 / CELL);
const GH = Math.round(42 / CELL);
const navBlocked = new Uint8Array(GW * GH);

function blockRect(x0, z0, x1, z1, margin) {
  if (margin === undefined) margin = 0.45;
  const cx0 = Math.max(0, Math.floor((Math.min(x0, x1) - margin) / CELL));
  const cx1 = Math.min(GW - 1, Math.floor((Math.max(x0, x1) + margin) / CELL));
  const cz0 = Math.max(0, Math.floor((Math.min(z0, z1) - margin) / CELL));
  const cz1 = Math.min(GH - 1, Math.floor((Math.max(z0, z1) + margin) / CELL));
  for (let z = cz0; z <= cz1; z++) {
    for (let x = cx0; x <= cx1; x++) navBlocked[z * GW + x] = 1;
  }
}

function cellOf(x, z) {
  return [clamp(Math.floor(x / CELL), 0, GW - 1), clamp(Math.floor(z / CELL), 0, GH - 1)];
}
function isFree(cx, cz) {
  return cx >= 0 && cz >= 0 && cx < GW && cz < GH && !navBlocked[cz * GW + cx];
}
function nearestFree(cx, cz) {
  if (isFree(cx, cz)) return [cx, cz];
  for (let r = 1; r < 14; r++) {
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.abs(dx) !== r && Math.abs(dz) !== r) continue;
        if (isFree(cx + dx, cz + dz)) return [cx + dx, cz + dz];
      }
    }
  }
  return null;
}

function lineFree(x0, z0, x1, z1) {
  const dist = Math.hypot(x1 - x0, z1 - z0);
  const steps = Math.max(1, Math.ceil(dist / (CELL * 0.5)));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const cx = Math.floor((x0 + (x1 - x0) * t) / CELL);
    const cz = Math.floor((z0 + (z1 - z0) * t) / CELL);
    if (!isFree(cx, cz)) return false;
  }
  return true;
}

/* tiny binary heap for A* */
function Heap() { this.a = []; }
Heap.prototype.push = function (n) {
  const a = this.a;
  a.push(n);
  let i = a.length - 1;
  while (i > 0) {
    const p = (i - 1) >> 1;
    if (a[p].f <= a[i].f) break;
    const t = a[p]; a[p] = a[i]; a[i] = t;
    i = p;
  }
};
Heap.prototype.pop = function () {
  const a = this.a;
  const top = a[0];
  const last = a.pop();
  if (a.length) {
    a[0] = last;
    let i = 0;
    for (;;) {
      const l = i * 2 + 1, r = l + 1;
      let m = i;
      if (l < a.length && a[l].f < a[m].f) m = l;
      if (r < a.length && a[r].f < a[m].f) m = r;
      if (m === i) break;
      const t = a[m]; a[m] = a[i]; a[i] = t;
      i = m;
    }
  }
  return top;
};
Heap.prototype.size = function () { return this.a.length; };

function findPath(sx, sz, tx, tz) {
  const s = nearestFree.apply(null, cellOf(sx, sz));
  const g = nearestFree.apply(null, cellOf(tx, tz));
  if (!s || !g) return [[tx, tz]];

  const startIdx = s[1] * GW + s[0];
  const goalIdx = g[1] * GW + g[0];

  const came = new Int32Array(GW * GH).fill(-1);
  const gScore = new Float32Array(GW * GH).fill(Infinity);
  const closed = new Uint8Array(GW * GH);

  const open = new Heap();
  gScore[startIdx] = 0;
  open.push({ idx: startIdx, f: Math.hypot(g[0] - s[0], g[1] - s[1]) });

  const DIRS = [
    [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
    [1, 1, 1.4142], [1, -1, 1.4142], [-1, 1, 1.4142], [-1, -1, 1.4142]
  ];

  let found = false;
  while (open.size()) {
    const cur = open.pop();
    if (closed[cur.idx]) continue;
    if (cur.idx === goalIdx) { found = true; break; }
    closed[cur.idx] = 1;

    const cx = cur.idx % GW;
    const cz = (cur.idx / GW) | 0;

    for (let k = 0; k < DIRS.length; k++) {
      const dx = DIRS[k][0], dz = DIRS[k][1], cost = DIRS[k][2];
      const nx = cx + dx, nz = cz + dz;
      if (!isFree(nx, nz)) continue;
      if (dx && dz) {
        /* no cutting corners */
        if (!isFree(cx + dx, cz) || !isFree(cx, cz + dz)) continue;
      }
      const ni = nz * GW + nx;
      if (closed[ni]) continue;
      const ng = gScore[cur.idx] + cost;
      if (ng < gScore[ni]) {
        gScore[ni] = ng;
        came[ni] = cur.idx;
        open.push({ idx: ni, f: ng + Math.hypot(g[0] - nx, g[1] - nz) });
      }
    }
  }

  if (!found) return [[tx, tz]];

  /* rebuild cell path */
  const cells = [];
  let cur = goalIdx;
  while (cur !== -1) {
    cells.push([cur % GW, (cur / GW) | 0]);
    if (cur === startIdx) break;
    cur = came[cur];
  }
  cells.reverse();

  /* world points */
  let pts = cells.map(c => [(c[0] + 0.5) * CELL, (c[1] + 0.5) * CELL]);
  pts[0] = [sx, sz];
  pts[pts.length - 1] = [tx, tz];

  /* smooth: drop points we can see past */
  const out = [pts[0]];
  let i = 0;
  while (i < pts.length - 1) {
    let j = pts.length - 1;
    while (j > i + 1 && !lineFree(pts[i][0], pts[i][1], pts[j][0], pts[j][1])) j--;
    out.push(pts[j]);
    i = j;
  }
  return out;
}

/* ---------------------------------------------------------
   FLOOR + WALLS
   --------------------------------------------------------- */
addBox(38, 0.3, 45, C.floor, 18, -0.15, 21, { cast: false });
addBox(36, 0.32, 6.5, C.walk, 18, -0.14, 39.2, { cast: false });

for (let i = 0; i < 7; i++) {
  addBox(0.5, 0.34, 2.6, C.white, 3.2 + i * 0.95, -0.13, 39.6, { cast: false });
}

function wall(x1, z1, x2, z2, h) {
  h = h || 1.5;
  const len = Math.hypot(x2 - x1, z2 - z1);
  const cx = (x1 + x2) / 2;
  const cz = (z1 + z2) / 2;
  const w = (z1 === z2) ? len : 0.26;
  const d = (z1 === z2) ? 0.26 : len;
  addBox(w, h, d, C.wall, cx, h / 2, cz);
  addBox(w + 0.03, 0.1, d + 0.03, C.wallTop, cx, h + 0.05, cz);
  blockRect(Math.min(x1, x2) - 0.13, Math.min(z1, z2) - 0.13, Math.max(x1, x2) + 0.13, Math.max(z1, z2) + 0.13, 0.3);
}

function wallRun(axis, fixed, from, to, gaps, h) {
  gaps = (gaps || []).slice().sort((a, b) => a.at - b.at);
  let cur = from;
  for (const g of gaps) {
    const gs = g.at - g.w / 2;
    const ge = g.at + g.w / 2;
    if (gs > cur + 0.05) {
      if (axis === 'x') wall(cur, fixed, gs, fixed, h); else wall(fixed, cur, fixed, gs, h);
    }
    cur = ge;
  }
  if (cur < to - 0.05) {
    if (axis === 'x') wall(cur, fixed, to, fixed, h); else wall(fixed, cur, fixed, to, h);
  }
}

/* perimeter */
wallRun('z', 0, 0, 36, [], 1.6);
wallRun('z', 36, 0, 36, [], 1.6);
wallRun('x', 0, 0, 36, [], 1.6);
wallRun('x', 36, 0, 36, [{ at: 6, w: 4.4 }], 1.6);

/* internal partitions with door gaps */
const gaps = [{ at: 6, w: 3 }, { at: 18, w: 3 }, { at: 30, w: 3 }];
wallRun('x', 24, 0, 36, gaps, 1.45);
wallRun('x', 12, 0, 36, gaps, 1.45);
wallRun('z', 12, 0, 36, gaps, 1.45);
wallRun('z', 24, 0, 36, gaps, 1.45);

/* ---------------------------------------------------------
   TEXT / SIGN HELPERS
   --------------------------------------------------------- */
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function makeSignTexture(text, opt) {
  opt = opt || {};
  const W = opt.w || 512;
  const H = opt.h || 128;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  if (opt.bg !== null) {
    ctx.fillStyle = opt.bg || '#8fae9b';
    roundRect(ctx, 0, 0, W, H, opt.radius === undefined ? 16 : opt.radius);
    ctx.fill();
  }
  ctx.fillStyle = opt.fg || '#ffffff';
  ctx.font = (opt.weight || 600) + ' ' + (opt.size || 54) + 'px Inter, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, W / 2, H / 2 + 2);
  const tex = new THREE.CanvasTexture(cv);
  tex.anisotropy = 4;
  return tex;
}

function sign(text, x, y, z, w, h, opt) {
  opt = opt || {};
  const tex = makeSignTexture(text, opt);
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true })
  );
  m.position.set(x, y, z);
  if (opt.rotY) m.rotation.y = opt.rotY;
  world.add(m);
  return m;
}

function makeTag(text, color) {
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 96;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#ffffff';
  roundRect(ctx, 6, 16, 244, 64, 32);
  ctx.fill();
  ctx.strokeStyle = color || '#2f5445';
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.fillStyle = color || '#2f5445';
  ctx.font = '600 34px Inter, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 50);
  const tex = new THREE.CanvasTexture(cv);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
  sp.scale.set(1.55, 0.58, 1);
  sp.position.y = 2.62;
  return sp;
}

/* ---------------------------------------------------------
   FURNITURE  (each one also blocks the navigation grid)
   --------------------------------------------------------- */
function plant(x, z, s) {
  s = s || 1;
  const g = new THREE.Group();
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.3 * s, 0.24 * s, 0.5 * s, 12), mat(C.pot));
  pot.position.y = 0.25 * s;
  g.add(pot);
  const f1 = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42 * s, 0), mat(C.plant));
  f1.position.y = 0.86 * s;
  g.add(f1);
  const f2 = new THREE.Mesh(new THREE.IcosahedronGeometry(0.3 * s, 0), mat(C.plant2));
  f2.position.set(0.24 * s, 1.12 * s, 0.1 * s);
  g.add(f2);
  const f3 = new THREE.Mesh(new THREE.IcosahedronGeometry(0.26 * s, 0), mat(C.plant));
  f3.position.set(-0.22 * s, 1.08 * s, -0.1 * s);
  g.add(f3);
  g.position.set(x, 0, z);
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  world.add(g);
  blockRect(x - 0.4 * s, z - 0.4 * s, x + 0.4 * s, z + 0.4 * s);
  return g;
}

function chair(x, z, rot) {
  const g = new THREE.Group();
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.1, 0.56), mat(C.chair));
  seat.position.y = 0.52;
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.56, 0.1), mat(C.chair));
  back.position.set(0, 0.82, -0.24);
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.46, 8), mat(C.black));
  post.position.y = 0.26;
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.06, 12), mat(C.black));
  base.position.y = 0.05;
  g.add(seat, back, post, base);
  g.position.set(x, 0, z);
  g.rotation.y = rot || 0;
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  world.add(g);
  blockRect(x - 0.42, z - 0.42, x + 0.42, z + 0.42);
  return g;
}

function desk(x, z, rot, w, d) {
  w = w || 2.2; d = d || 0.9;
  const g = new THREE.Group();
  const top = new THREE.Mesh(new THREE.BoxGeometry(w, 0.08, d), mat(C.wood));
  top.position.y = 0.78;
  g.add(top);
  const legA = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.74, d * 0.9), mat(C.woodDark));
  legA.position.set(-w / 2 + 0.14, 0.39, 0);
  const legB = legA.clone(); legB.position.x = w / 2 - 0.14;
  g.add(legA, legB);
  g.position.set(x, 0, z);
  g.rotation.y = rot || 0;
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  world.add(g);
  const swapped = Math.abs(Math.sin(rot || 0)) > 0.5;
  const hw = swapped ? d / 2 : w / 2;
  const hd = swapped ? w / 2 : d / 2;
  blockRect(x - hw, z - hd, x + hw, z + hd);
  return g;
}

function monitor(x, z, rot) {
  const g = new THREE.Group();
  const screen = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.44, 0.05), mat(C.screen));
  screen.position.y = 1.08;
  const stand = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.26, 0.1), mat(C.black));
  stand.position.y = 0.9;
  g.add(screen, stand);
  g.position.set(x, 0, z);
  g.rotation.y = rot || 0;
  world.add(g);
  return g;
}

function sofa(x, z, rot) {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.42, 0.95), mat(C.sofa));
  base.position.y = 0.32;
  const back = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.62, 0.22), mat(C.sofa));
  back.position.set(0, 0.72, -0.42);
  const armA = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.6, 0.95), mat(C.sofa));
  armA.position.set(-1.2, 0.55, 0);
  const armB = armA.clone(); armB.position.x = 1.2;
  g.add(base, back, armA, armB);
  g.position.set(x, 0, z);
  g.rotation.y = rot || 0;
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  world.add(g);
  blockRect(x - 1.2, z - 0.5, x + 1.2, z + 0.5);
  return g;
}

function table(x, z, w, d, h) {
  w = w || 1.6; d = d || 0.9; h = h || 0.52;
  const top = addBox(w, 0.07, d, C.wood, x, h, z);
  addBox(0.1, h - 0.07, 0.1, C.woodDark, x - w / 2 + 0.2, (h - 0.07) / 2, z - d / 2 + 0.2);
  addBox(0.1, h - 0.07, 0.1, C.woodDark, x + w / 2 - 0.2, (h - 0.07) / 2, z + d / 2 - 0.2);
  blockRect(x - w / 2, z - d / 2, x + w / 2, z + d / 2);
  return top;
}

/* ---------------------------------------------------------
   ROOM FURNITURE
   --------------------------------------------------------- */

/* — RECEPTION (x 0..12, z 24..36) — */
desk(6, 26.5, 0, 4.2, 1.05);
sign('RECEPTION', 6, 0.8, 25.95, 2.6, 0.6, { size: 60 });
plant(1.4, 34.6, 1.0);
plant(10.6, 34.6, 1.0);
plant(10.9, 24.9, 0.95);
sign('ABDUL AHAD', 2.9, 1.02, 24.16, 3.8, 0.72, { bg: '#2f5445', size: 56 });

/* outside board above the entrance */
sign('THE OFFICE', 6, 1.85, 36.2, 4.2, 0.78, { bg: '#2f5445', size: 56 });
sign('INTERACTIVE 3D PORTFOLIO', 6, 1.32, 36.2, 3.6, 0.34, { bg: '#8fae9b', size: 30 });

/* MILI AI billboard beside the entrance */
sign('MILI AI  ↗', 10.6, 1.12, 36.2, 2.4, 0.62, { bg: '#c5b47e', fg: '#2f5445', size: 58 });
sign('abdul-ahad07.github.io', 10.6, 0.7, 36.2, 2.6, 0.34, { bg: '#2f5445', size: 28 });

/* — WORK STUDIO (x 12..24, z 24..36) — */
desk(15.2, 28.4, 0, 2.2, 0.9);
desk(18, 28.4, 0, 2.2, 0.9);
desk(20.8, 28.4, 0, 2.2, 0.9);
monitor(15.2, 28.2, 0);
monitor(18, 28.2, 0);
monitor(20.8, 28.2, 0);
chair(15.2, 29.4, Math.PI);
chair(18, 29.4, Math.PI);
chair(20.8, 29.4, Math.PI);
plant(12.9, 25.2, 1.0);
plant(23.1, 34.4, 0.95);
sign('WORK STUDIO', 14.2, 1.05, 24.16, 3.4, 0.68, { size: 54 });

/* — DESIGN ROOM (x 24..36, z 24..36) — */
desk(27.4, 28.4, 0, 2.4, 0.9);
desk(30.6, 28.4, 0, 2.4, 0.9);
monitor(27.4, 28.2, 0);
monitor(30.6, 28.2, 0);
chair(27.4, 29.4, Math.PI);
chair(30.6, 29.4, Math.PI);
plant(34.4, 25.2, 1.05);
plant(24.9, 34.6, 0.9);
sign('DESIGN ROOM', 26.2, 1.05, 24.16, 3.4, 0.68, { size: 54 });

/* — MEETING ROOM (x 0..12, z 12..24) — */
table(6, 18, 4.2, 1.5, 0.76);
chair(6, 16.4, 0);
chair(6, 19.6, Math.PI);
chair(3.6, 18, Math.PI / 2);
chair(8.4, 18, -Math.PI / 2);
plant(1.5, 13.4, 1.0);
plant(10.6, 22.6, 0.9);
sign('MEETING ROOM', 2.3, 1.05, 12.16, 3.6, 0.7, { size: 54 });

/* — OPERATIONS (x 12..24, z 12..24) — */
desk(14.4, 20.4, 0, 2.0, 0.85);
desk(17.0, 20.4, 0, 2.0, 0.85);
monitor(14.4, 20.2, 0);
monitor(17.0, 20.2, 0);
chair(14.4, 21.3, Math.PI);
chair(17.0, 21.3, Math.PI);
addBox(1.6, 1.9, 0.6, C.woodDark, 22.4, 0.95, 22.6);
blockRect(21.6, 22.3, 23.2, 22.9);
plant(22.6, 13.4, 0.95);
sign('OPERATIONS', 14.2, 1.05, 12.16, 3.4, 0.68, { size: 54 });

/* — THE LOUNGE (x 24..36, z 12..24) — */
sofa(30, 15.4, 0);
table(30, 17.6, 1.7, 0.9, 0.45);
chair(32.4, 17.6, -Math.PI / 2);
plant(34.6, 13.2, 1.05);
plant(25.2, 22.4, 0.95);
addBox(5.2, 0.03, 3.6, C.rug, 30, 0.02, 17.2, { cast: false });
sign('THE LOUNGE', 26.2, 1.05, 12.16, 3.2, 0.66, { size: 54 });

/* — BOSS CABIN (x 12..24, z 0..12) — */
desk(18, 5.4, 0, 3.0, 1.1);
monitor(18, 5.2, 0);
chair(18, 4.1, 0);
plant(13.0, 1.4, 1.0);
plant(23.0, 1.4, 1.0);
addBox(2.4, 0.03, 3.0, C.rug, 18, 0.02, 7.4, { cast: false });
sign('BOSS CABIN', 18, 1.1, 0.2, 4.0, 0.8, { bg: '#2f5445', size: 60 });

/* — garden corners — */
plant(3.2, 3.2, 1.3);
plant(6.4, 5.2, 1.1);
plant(2.6, 8.2, 1.0);
plant(30.2, 3.2, 1.3);
plant(33.6, 5.4, 1.1);
plant(33.0, 8.6, 1.0);
addBox(9.0, 0.06, 9.0, 0xdfe6d3, 6, 0.02, 5.4, { cast: false });
addBox(9.0, 0.06, 9.0, 0xdfe6d3, 30, 0.02, 5.4, { cast: false });

/* ---------------------------------------------------------
   CHARACTERS
   --------------------------------------------------------- */
function makePerson(cfg) {
  const g = new THREE.Group();

  const legGeo = new THREE.BoxGeometry(0.24, 0.8, 0.28);
  const legL = new THREE.Group();
  legL.position.set(-0.15, 0.86, 0);
  const lm1 = new THREE.Mesh(legGeo, mat(cfg.pants));
  lm1.position.y = -0.4;
  legL.add(lm1);

  const legR = new THREE.Group();
  legR.position.set(0.15, 0.86, 0);
  const lm2 = new THREE.Mesh(legGeo, mat(cfg.pants));
  lm2.position.y = -0.4;
  legR.add(lm2);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.7, 0.32), mat(cfg.shirt));
  torso.position.y = 1.2;

  const armGeo = new THREE.BoxGeometry(0.16, 0.62, 0.2);
  const armL = new THREE.Group();
  armL.position.set(-0.39, 1.52, 0);
  const am1 = new THREE.Mesh(armGeo, mat(cfg.shirt));
  am1.position.y = -0.31;
  armL.add(am1);

  const armR = new THREE.Group();
  armR.position.set(0.39, 1.52, 0);
  const am2 = new THREE.Mesh(armGeo, mat(cfg.shirt));
  am2.position.y = -0.31;
  armR.add(am2);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.25, 18, 14), mat(C.skin));
  head.position.y = 1.82;

  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.27, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.58),
    mat(cfg.hair || C.hair)
  );
  hair.position.y = 1.84;

  g.add(legL, legR, torso, armL, armR, head, hair);

  if (cfg.female) {
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10), mat(cfg.hair || C.hair));
    bun.position.set(0, 1.92, -0.24);
    g.add(bun);
  }

  g.traverse(o => { if (o.isMesh) o.castShadow = true; });

  return { group: g, legL, legR, armL, armR, phase: 0, path: [], speed: 2.6, onDone: null };
}

const visitor = makePerson({ shirt: 0x3f6fd8, pants: 0x2b2f3a });
visitor.group.position.set(6, 0, 41);
visitor.group.rotation.y = Math.PI;
visitor.group.add(makeTag('YOU', '#2f5445'));
scene.add(visitor.group);

const receptionist = makePerson({ shirt: 0x2f3b46, pants: 0x23262e, female: true });
receptionist.group.position.set(6, 0, 25.2);
receptionist.group.add(makeTag('RECEPTIONIST', '#5b564c'));
scene.add(receptionist.group);

const knockTag = makeTag('KNOCK KNOCK...', '#b45309');
knockTag.position.y = 3.35;
knockTag.scale.set(2.15, 0.78, 1);
knockTag.visible = false;
receptionist.group.add(knockTag);

const boss = makePerson({ shirt: 0xf2efe6, pants: 0x2b2f3a });
boss.group.position.set(18, 0, 3.6);
boss.group.add(makeTag('ABDUL AHAD', '#2f5445'));
scene.add(boss.group);

const walkers = [visitor, receptionist];

function stopWalk(p) { p.path = []; p.onDone = null; }

function walkPath(p, pts, speed, onDone) {
  p.path = pts.map(pt => ({ x: pt[0], z: pt[1] }));
  p.speed = speed || 2.6;
  p.onDone = onDone || null;
}

function posOf(p) { return [p.group.position.x, p.group.position.z]; }

function updateWalkers(dt) {
  for (const p of walkers) {
    let moving = false;

    if (p.path.length) {
      const t = p.path[0];
      const pos = p.group.position;
      const dx = t.x - pos.x;
      const dz = t.z - pos.z;
      const dist = Math.hypot(dx, dz);

      if (dist < 0.09) {
        p.path.shift();
        if (!p.path.length && p.onDone) {
          const cb = p.onDone;
          p.onDone = null;
          cb();
        }
      } else {
        const step = Math.min(dist, p.speed * dt);
        pos.x += (dx / dist) * step;
        pos.z += (dz / dist) * step;

        const targetRot = Math.atan2(dx, dz);
        let diff = targetRot - p.group.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        p.group.rotation.y += diff * Math.min(1, dt * 12);

        moving = true;
      }
    }

    if (moving) {
      p.phase += dt * 8.4 * (p.speed / 2.6);
      const s = Math.sin(p.phase) * 0.55;
      p.legL.rotation.x = s;
      p.legR.rotation.x = -s;
      p.armL.rotation.x = -s * 0.8;
      p.armR.rotation.x = s * 0.8;
      p.group.position.y = Math.abs(Math.sin(p.phase)) * 0.035;
    } else {
      p.legL.rotation.x *= 0.82;
      p.legR.rotation.x *= 0.82;
      p.armL.rotation.x *= 0.82;
      p.armR.rotation.x *= 0.82;
      p.group.position.y *= 0.8;
    }
  }
}

/* ---------------------------------------------------------
   ROOMS + PANELS
   --------------------------------------------------------- */
const ROOMS = {
  reception: { title: 'Reception', stand: [6, 28.8], cam: [6, 29.5] },
  work: { title: 'Work Studio', stand: [18, 26.0], cam: [18, 28.5] },
  design: { title: 'Design Room', stand: [30, 26.0], cam: [30, 28.5] },
  meeting: { title: 'Meeting Room', stand: [6, 14.8], cam: [6, 18] },
  operations: { title: 'Operations', stand: [18, 14.8], cam: [18, 18] },
  lounge: { title: 'The Lounge', stand: [30, 13.6], cam: [30, 18] },
  boss: { title: 'Boss Cabin', stand: [18, 8.6], cam: [18, 6.5] }
};

const DESK_SPOT = [6, 25.2];

const PANELS = {
  reception: `
    <small class="kicker">01 / RECEPTION</small>
    <h3>Welcome to the office</h3>
    <p class="lead">I'm Abdul Ahad — a developer from Bahawalpur, Pakistan. I build websites, Android apps and AI tools end to end, from design and code to launch.</p>
    <div class="stat-row">
      <div class="stat"><b>3+</b><span>PROJECTS</span></div>
      <div class="stat"><b>100%</b><span>SATISFACTION</span></div>
      <div class="stat"><b>1+</b><span>YEAR CODING</span></div>
    </div>
    <a class="panel-promo" href="https://abdul-ahad07.github.io/" target="_blank" rel="noopener">
      <b>MILI AI</b>
      <span>My flagship AI assistant for Android &amp; Windows — visit the website ↗</span>
    </a>`,
  work: `
    <small class="kicker">02 / WORK STUDIO</small>
    <h3>Work that speaks.</h3>
    <a class="proj" href="https://abdul-ahad07.github.io/electraman.pk/" target="_blank" rel="noopener">
      <img src="assets/work-electraman.jpg" alt="ElectraMan"><div><b>ElectraMan</b><span>ECOMMERCE · 2025</span></div><em>↗</em>
    </a>
    <a class="proj" href="https://abdul-ahad07.github.io/mashriqbyahmad/index.html" target="_blank" rel="noopener">
      <img src="assets/work-mashriq.jpg" alt="Mashriq by Ahmad"><div><b>Mashriq by Ahmad</b><span>WEBSITES · 2025</span></div><em>↗</em>
    </a>
    <a class="proj" href="https://abdul-ahad07.github.io/genomelab.pk/" target="_blank" rel="noopener">
      <img src="assets/work-genomelab.jpg" alt="GenomeLab"><div><b>GenomeLab</b><span>TOOLS · 2025</span></div><em>↗</em>
    </a>`,
  design: `
    <small class="kicker">03 / DESIGN ROOM</small>
    <h3>More than code. Crafting experiences.</h3>
    <p class="lead">Clean layouts, responsive interfaces and details that make a website feel alive.</p>
    <div class="chip-row">
      <span class="chip">HTML5</span><span class="chip">CSS3</span><span class="chip">JavaScript</span>
      <span class="chip">Firebase</span><span class="chip">WordPress</span><span class="chip">Figma</span>
      <span class="chip">Canva</span><span class="chip">Android Studio</span><span class="chip">Gemini</span>
      <span class="chip">Capacitor</span><span class="chip">Node.js</span><span class="chip">Electron</span>
    </div>`,
  meeting: `
    <small class="kicker">04 / MEETING ROOM</small>
    <h3>Let's talk about your project.</h3>
    <p class="lead">Have a website, app or AI tool in mind? Book a meeting — or send the details straight to WhatsApp.</p>
    <button class="cta" data-action="contact" type="button">Book a meeting ↗</button>`,
  operations: `
    <small class="kicker">05 / OPERATIONS</small>
    <h3>Keep building. Keep shipping.</h3>
    <div class="timeline">
      <div class="tl"><b>2023—24</b><p><strong>Website Development</strong>Started with HTML, CSS and JavaScript — built my first responsive websites.</p></div>
      <div class="tl"><b>2024—25</b><p><strong>App Development</strong>Learned to build Android apps and ship them to real phones.</p></div>
      <div class="tl"><b>2025—26</b><p><strong>AI Agents Developer</strong>Building AI agents and automation tools for businesses.</p></div>
    </div>`,
  lounge: `
    <small class="kicker">06 / THE LOUNGE</small>
    <h3>A little about me.</h3>
    <div class="photo-row">
      <img src="assets/photo.webp" alt="Abdul Ahad">
      <p class="lead" style="margin:0">I'm Abdul Ahad — a developer from Bahawalpur, Pakistan. I build websites, Android apps and AI tools end to end, from design and code to launch.</p>
    </div>
    <div class="stat-row">
      <div class="stat"><b>3+</b><span>PROJECTS</span></div>
      <div class="stat"><b>100%</b><span>SATISFACTION</span></div>
      <div class="stat"><b>1+</b><span>YEAR CODING</span></div>
    </div>`,
  boss: `
    <small class="kicker">07 / BOSS CABIN</small>
    <h3>Let's build together.</h3>
    <p class="lead">Got a website or app in mind? Let's make something people love to use.</p>
    <div class="links">
      <a href="mailto:abdulahad6217647@gmail.com">abdulahad6217647@gmail.com <span>↗</span></a>
      <a href="https://wa.me/923144005234" target="_blank" rel="noopener">WhatsApp · +92 314 4005234 <span>↗</span></a>
    </div>
    <button class="cta" data-action="contact" type="button">Start a conversation ↗</button>`
};

const roomPanel = $('#roomPanel');
const panelBody = $('#panelBody');
const toast = $('#toast');
const toastKicker = $('#toastKicker');
const toastTitle = $('#toastTitle');
const toastText = $('#toastText');
const walkBtn = $('#walkBtn');
const roomPicker = $('#roomPicker');

function showToast(kicker, title, text) {
  toastKicker.textContent = kicker;
  toastTitle.textContent = title;
  toastText.textContent = text;
  toast.classList.remove('hide');
}
function hideToast() { toast.classList.add('hide'); }

function setWalkBtn(text) {
  if (!text) { walkBtn.hidden = true; return; }
  walkBtn.hidden = false;
  walkBtn.innerHTML = text + ' <span>→</span>';
}

function setActive(id) {
  document.querySelectorAll('[data-room]').forEach(b => {
    b.classList.toggle('active', b.getAttribute('data-room') === id);
  });
}

function openPanel(id) {
  panelBody.innerHTML = PANELS[id] || '';
  roomPanel.hidden = false;
  roomPanel.scrollTop = 0;
}
function closePanel() { roomPanel.hidden = true; }

/* ---------------------------------------------------------
   ESCORT SYSTEM
   visitor -> reception -> receptionist leads the way ->
   arrives -> receptionist walks back to her desk
   --------------------------------------------------------- */
let phase = 'intro1';
let followVisitor = true;
let escortToken = 0;

function hidePicker() {
  if (roomPicker) roomPicker.hidden = true;
}

/* receptionist asks the visitor where to go */
function askRoom() {
  phase = 'choose';
  followVisitor = false;
  hideToast();
  setWalkBtn(null);
  if (roomPicker) roomPicker.hidden = false;
}

if (roomPicker) {
  roomPicker.addEventListener('click', (e) => {
    const b = e.target.closest('[data-pick]');
    if (!b) return;
    hidePicker();
    goToRoom(b.getAttribute('data-pick'));
  });
}

function goToRoom(roomId) {
  const token = ++escortToken;
  const room = ROOMS[roomId];
  setActive(roomId);
  followVisitor = true;
  hideToast();
  hidePicker();
  if (phase !== 'intro2') setWalkBtn(null);

  const rec = ROOMS.reception.stand;
  const vp = posOf(visitor);

  if (Math.hypot(vp[0] - rec[0], vp[1] - rec[1]) < 1.2) {
    leadTo(token, roomId);
  } else {
    showToast('YOUR VISIT', room.title, 'Heading back to reception');
    walkPath(visitor, findPath(vp[0], vp[1], rec[0], rec[1]), 3.0, () => {
      if (token !== escortToken) return;
      leadTo(token, roomId);
    });
  }
}

function leadTo(token, roomId) {
  if (token !== escortToken) return;
  const room = ROOMS[roomId];
  const rp = posOf(receptionist);
  const vp = posOf(visitor);

  /* receptionist walks out to the visitor */
  walkPath(receptionist, findPath(rp[0], rp[1], vp[0], vp[1]), 3.1, () => {
    if (token !== escortToken) return;

    showToast('YOUR VISIT', room.title, 'Follow your receptionist to ' + room.title);

    const lead = findPath(vp[0], vp[1], room.stand[0], room.stand[1]);

    walkPath(receptionist, lead, 2.6, () => {
      if (token !== escortToken) return;
      onLeadArrive(token, roomId);
    });

    setTimeout(() => {
      if (token !== escortToken) return;
      walkPath(visitor, lead, 2.6, () => {
        if (token !== escortToken) return;
        onVisitorArrive(token, roomId);
      });
    }, 560);
  });
}

function onLeadArrive(token, roomId) {
  if (token !== escortToken) return;
  if (roomId === 'boss') {
    knockTag.visible = true;
    showToast('YOUR VISIT', 'Boss Cabin', 'Knocking on the boss cabin…');
    setTimeout(() => {
      if (token === escortToken) {
        knockTag.visible = false;
        showToast('YOUR VISIT', 'Boss Cabin', 'Please step inside.');
      }
    }, 1500);
  }
}

function onVisitorArrive(token, roomId) {
  if (token !== escortToken) return;
  const room = ROOMS[roomId];
  phase = 'free';
  followVisitor = false;
  camGoal.set(room.cam[0], 0, room.cam[1]);
  openPanel(roomId);
  setActive(roomId);
  setWalkBtn(null);
  hideToast();

  /* the receptionist leaves the visitor and walks back to her desk */
  const rp = posOf(receptionist);
  walkPath(receptionist, findPath(rp[0], rp[1], DESK_SPOT[0], DESK_SPOT[1]), 2.9, () => {
    if (token !== escortToken) return;
    receptionist.group.rotation.y = 0;
  });

  /* back at reception -> the receptionist asks where to go */
  if (roomId === 'reception') {
    setTimeout(() => { if (token === escortToken) askRoom(); }, 800);
  }
}

/* nav + room menu */
document.querySelectorAll('[data-room]').forEach(btn => {
  btn.addEventListener('click', () => goToRoom(btn.getAttribute('data-room')));
});
$('#brandLink').addEventListener('click', (e) => { e.preventDefault(); goToRoom('reception'); });
$('#panelClose').addEventListener('click', closePanel);

panelBody.addEventListener('click', (e) => {
  const b = e.target.closest('[data-action="contact"]');
  if (b) openContact();
});

/* ---------------------------------------------------------
   CONTACT MODAL
   --------------------------------------------------------- */
const modal = $('#contactModal');
function openContact() { modal.hidden = false; }
function closeContact() { modal.hidden = true; }

$('#modalClose').addEventListener('click', closeContact);
modal.addEventListener('click', (e) => { if (e.target === modal) closeContact(); });

$('#contactForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const name = $('#fName').value.trim();
  const email = $('#fEmail').value.trim();
  const phone = $('#fPhone').value.trim();
  const type = $('#fType').value;
  const budget = $('#fBudget').value;
  const msg = $('#fMsg').value.trim();

  const text = 'Hi Abdul Ahad, I\'m ' + name + '.\n'
    + 'Email: ' + email + '\n'
    + (phone ? 'WhatsApp: ' + phone + '\n' : '')
    + 'Project: ' + type + '\n'
    + 'Budget: ' + budget + '\n\n'
    + msg;

  window.open('https://wa.me/923144005234?text=' + encodeURIComponent(text), '_blank', 'noopener');
  closeContact();
  e.target.reset();
});

/* ---------------------------------------------------------
   CLICK ON THE FLOOR → WALK THERE
   --------------------------------------------------------- */
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const hitPoint = new THREE.Vector3();

canvas.addEventListener('pointerdown', (e) => {
  pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
  pointer.y = -(e.clientY / window.innerHeight) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  if (raycaster.ray.intersectPlane(floorPlane, hitPoint)) {
    const x = clamp(hitPoint.x, 1.5, 34.5);
    const z = clamp(hitPoint.z, 1.5, 41);
    escortToken++;
    phase = 'free';
    followVisitor = false;
    hideToast();
    setWalkBtn(null);
    knockTag.visible = false;
    const vp = posOf(visitor);
    walkPath(visitor, findPath(vp[0], vp[1], x, z), 3.2, null);
  }
});

/* ---------------------------------------------------------
   QUALITY TOGGLE
   --------------------------------------------------------- */
const qualityBtn = $('#qualityBtn');
let highQuality = false;

function applyQuality() {
  renderer.setPixelRatio(highQuality ? Math.min(window.devicePixelRatio || 1, 2) : 1);
  renderer.shadowMap.enabled = highQuality;
  sun.castShadow = highQuality;
  renderer.shadowMap.needsUpdate = true;
  scene.traverse(o => { if (o.isMesh && o.material) o.material.needsUpdate = true; });
  qualityBtn.textContent = highQuality ? 'High' : 'Lightweight';
}
qualityBtn.addEventListener('click', () => {
  highQuality = !highQuality;
  applyQuality();
});
applyQuality();

/* ---------------------------------------------------------
   INTRO SEQUENCE
   --------------------------------------------------------- */
function startIntro() {
  phase = 'intro1';
  followVisitor = true;
  showToast('WELCOME', 'Welcome to the office', 'Walking to reception');
  setWalkBtn('Skip to reception');

  const vp = posOf(visitor);
  walkPath(visitor, findPath(vp[0], vp[1], ROOMS.reception.stand[0], ROOMS.reception.stand[1]), 2.8, () => {
    askRoom();
  });
}

walkBtn.addEventListener('click', () => {
  if (phase === 'intro1') {
    escortToken++;
    stopWalk(visitor);
    visitor.group.position.set(ROOMS.reception.stand[0], 0, ROOMS.reception.stand[1]);
    askRoom();
  } else {
    escortToken++;
    stopWalk(visitor);
    stopWalk(receptionist);
    visitor.group.position.set(ROOMS.boss.stand[0], 0, ROOMS.boss.stand[1]);
    receptionist.group.position.set(18, 0, 9.6);
    knockTag.visible = false;
    followVisitor = false;
    camGoal.set(ROOMS.boss.cam[0], 0, ROOMS.boss.cam[1]);
    openPanel('boss');
    setActive('boss');
    hideToast();
    setWalkBtn(null);
    phase = 'free';
    walkPath(receptionist, findPath(18, 9.6, DESK_SPOT[0], DESK_SPOT[1]), 2.9, null);
  }
});

/* ---------------------------------------------------------
   RENDER LOOP
   --------------------------------------------------------- */
const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.1);

  updateWalkers(dt);

  if (followVisitor) {
    camGoal.set(visitor.group.position.x, 0, visitor.group.position.z + 1.5);
  }

  camTarget.lerp(camGoal, 1 - Math.exp(-dt * 2.2));
  camera.position.copy(camTarget).addScaledVector(CAM_DIR, 120);
  camera.lookAt(camTarget);

  renderer.render(scene, camera);
}

/* first frame + loader off + intro */
renderer.render(scene, camera);
requestAnimationFrame(() => {
  $('#loader').classList.add('done');
  setTimeout(() => { $('#loader').style.display = 'none'; }, 600);
  startIntro();
});
animate();

/* debug hook */
window.__office = { visitor, receptionist, boss, ROOMS, findPath, getPhase: () => phase, blockedAt: (x, z) => !isFree(Math.floor(x / CELL), Math.floor(z / CELL)) };

/* ---------------------------------------------------------
   VISIT COUNTER (pure JS, localStorage) — shared across all my sites
   --------------------------------------------------------- */
(function () {
  const badge = document.getElementById('visitBadge');
  if (!badge) return;
  try {
    const key = 'office_visits';
    const n = parseInt(localStorage.getItem(key) || '0', 10) + 1;
    localStorage.setItem(key, String(n));
    badge.textContent = n >= 2
      ? 'WELCOME BACK · VISIT ' + String(n).padStart(2, '0')
      : 'VISIT ' + String(n).padStart(2, '0');
    badge.classList.toggle('back', n >= 2);
    badge.hidden = false;
  } catch (e) {
    /* storage blocked — ignore */
  }
})();
