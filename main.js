import * as THREE from 'three';

const $ = s => document.querySelector(s);
const TAU = Math.PI * 2, ISLE_R = 46, WORLD_R = 330;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const touch = matchMedia('(pointer: coarse)').matches;

// ---------- Fields ----------
const FIELDS = [
  { k: 'vla', name: 'Robot Brains', sub: 'Foundation models and VLAs', color: '#f2b61f', who: 'Robot Brain Surgeon' },
  { k: 'legged', name: 'Leg Land', sub: 'Humanoids and quadrupeds', color: '#ee6c3a', who: 'Humanoid Whisperer' },
  { k: 'manip', name: 'Grasp Harbor', sub: 'Manipulation and grasping', color: '#3f7fd0', who: 'Certified Gripper' },
  { k: 'learning', name: 'Policy Peaks', sub: 'Robot learning', color: '#c84f86', who: 'Reward Hacker' },
  { k: 'slam', name: 'SLAM Shores', sub: 'Mapping and localization', color: '#2c9c93', who: 'Never Lost, Just Relocalizing' },
  { k: 'planning', name: 'Path Plains', sub: 'Motion planning', color: '#6aa53b', who: 'Collision-Free Overthinker' },
  { k: 'driving', name: 'Autonomy Avenue', sub: 'Self-driving', color: '#5b6b7d', who: 'Hands-Off Driver' },
  { k: 'drones', name: 'Drone Heights', sub: 'Aerial robots', color: '#45a5e0', who: 'Certified Hoverer' },
  { k: 'soft', name: 'Squish Island', sub: 'Soft robotics', color: '#ef8fa6', who: 'Professional Squisher' },
  { k: 'hri', name: 'Handshake Bay', sub: 'Human-robot interaction', color: '#e09a4e', who: 'Friend of Robots' },
  { k: 'medical', name: 'Scalpel Point', sub: 'Surgical robots and exoskeletons', color: '#d9434a', who: 'Doctor Robot' },
  { k: 'swarm', name: 'Swarm Reef', sub: 'Multi-robot systems', color: '#7a62b8', who: 'Head of the Hive' },
];
FIELDS.forEach((f, i) => {
  const ring = i < 6 ? 130 : 228, a = (i % 6) * TAU / 6 + (i < 6 ? 0 : TAU / 12) + Math.PI;
  f.x = Math.sin(a) * ring; f.z = Math.cos(a) * ring; f.i = i;
});
const byKey = Object.fromEntries(FIELDS.map(f => [f.k, f]));

// ---------- Saved progress ----------
let visited = new Set();
try { visited = new Set(JSON.parse(localStorage.getItem('rw-visited') || '[]')); } catch {}
const saveVisited = () => { try { localStorage.setItem('rw-visited', JSON.stringify([...visited])); } catch {} };

// ---------- Scene ----------
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas: $('#scene'), antialias: true }); }
catch (e) { $('#tagline').textContent = 'This world needs WebGL, which is turned off or unsupported in this browser.'; $('#start').hidden = true; throw e; }
renderer.setPixelRatio(Math.min(devicePixelRatio, touch ? 1.5 : 2));
renderer.shadowMap.enabled = !touch; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
scene.background = new THREE.Color('#a9dfe3');
scene.fog = new THREE.Fog('#a9dfe3', 130, 430);
const camera = new THREE.PerspectiveCamera(52, 1, .5, 900);
scene.add(new THREE.HemisphereLight('#f4fbff', '#c2ad86', 2.1));
const sun = new THREE.DirectionalLight('#ffe7bd', 2.7);
sun.castShadow = !touch; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -75, right: 75, top: 75, bottom: -75, near: 1, far: 260 });
sun.shadow.normalBias = .15; scene.add(sun, sun.target);

const GEO = {
  box: new THREE.BoxGeometry(1, 1, 1), cyl: new THREE.CylinderGeometry(.5, .5, 1, 14),
  cone: new THREE.ConeGeometry(.5, 1, 8), sph: new THREE.SphereGeometry(.5, 12, 8),
};
const mats = {};
const mat = c => mats[c] ||= new THREE.MeshLambertMaterial({ color: c });
const mesh = (g, c, x, y, z, sx = 1, sy = sx, sz = sx) => {
  const m = new THREE.Mesh(GEO[g], mat(c)); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.castShadow = true; return m;
};
const shade = (c, l) => '#' + new THREE.Color(c).offsetHSL(0, 0, l).getHexString();
const mix = (a, b, t) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString();
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

// All static scenery is collected here, then drawn as four instanced meshes.
const parts = { box: [], cyl: [], cone: [], sph: [] };
function site(x, z, ry, pid) {
  const c = Math.cos(ry), s = Math.sin(ry);
  // ly is the bottom of the part above ground
  return (g, lx, ly, lz, sx, sy, sz, color, turn = 0, rz = 0) =>
    parts[g].push({ x: x + lx * c + lz * s, y: 1.2 + ly + sy / 2, z: z - lx * s + lz * c, sx, sy, sz, ry: ry + turn, rz, color, pid });
}

const sea = new THREE.Mesh(new THREE.CircleGeometry(800, 64), mat('#46b3bd'));
sea.rotation.x = -Math.PI / 2; sea.receiveShadow = true; scene.add(sea);
const foams = [];
function island(x, z, r, color) {
  const sand = new THREE.Mesh(new THREE.CylinderGeometry(r + 1, r + 5, 1.4, 56), mat('#f3dfb2'));
  sand.position.set(x, .2, z);
  const land = new THREE.Mesh(new THREE.CylinderGeometry(r - 2.5, r - 1.5, .6, 56), mat(mix(color, '#f7efd2', .62)));
  land.position.set(x, .9, z);
  sand.receiveShadow = land.receiveShadow = true;
  const foam = new THREE.Mesh(new THREE.RingGeometry(r + 5, r + 7.5, 56), new THREE.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: .4, depthWrite: false }));
  foam.rotation.x = -Math.PI / 2; foam.position.set(x, .08, z); foams.push(foam);
  scene.add(sand, land, foam);
}
function textSprite(title, sub) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 256; const g = c.getContext('2d');
  g.textAlign = 'center'; g.lineJoin = 'round'; g.strokeStyle = '#fffaf0'; g.fillStyle = '#17323a';
  let size = 96; do g.font = `800 ${size -= 4}px Unbounded, sans-serif`; while (g.measureText(title).width > 960);
  g.lineWidth = 22; g.strokeText(title, 512, 118); g.fillText(title, 512, 118);
  g.font = '700 46px Figtree, sans-serif'; g.lineWidth = 14; g.strokeText(sub, 512, 196); g.fillText(sub, 512, 196);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, fog: false, depthWrite: false }));
  s.scale.set(56, 14, 1); return s;
}

// ---------- One building style per field ----------
const CREAM = '#fff6e2', DARK = '#29434c';
const windows = (p, w, h, d, c = DARK) => { for (let y = 1.2; y < h - 1; y += 1.7) p('box', 0, y, d / 2 + .02, w * .68, .7, .1, c); };
const STYLE = {
  vla(p, h, c) { const n = Math.ceil(h / 3); for (let i = 0; i < n; i++) p('box', 0, i * h / n, 0, 4 - i * .25, h / n - .25, 4 - i * .25, i % 2 ? CREAM : c, i * .32); p('sph', 0, h - .1, 0, 2.6, 2.6, 2.6, shade(c, .15)); },
  legged(p, h, c) { const l = h * .42; for (const a of [-1, 1]) for (const b of [-1, 1]) { p('box', a * 1.5, 0, b * 1.3, .7, l, .7, DARK); p('box', a * 1.5, 0, b * 1.3 + .3, 1.1, .45, 1.6, c); } p('box', 0, l, 0, 4.4, h - l, 3.8, c); p('box', 0, h - 1.5, 1.95, 2.8, .8, .1, CREAM); },
  manip(p, h, c) { p('box', 0, 0, 0, 4, h * .72, 4, c); windows(p, 4, h * .72, 4, CREAM); p('cyl', 0, h * .72, 0, 1.8, .7, 1.8, DARK); p('box', -.5, h * .72 + .4, 0, .7, 3, .7, CREAM, 0, .4); p('box', .5, h * .72 + 2.6, 0, 2.8, .6, .6, CREAM); p('box', 1.7, h * .72 + 1.6, 0, .25, 1.1, .9, DARK); },
  learning(p, h, c) { const n = 5; for (let i = 0; i < n; i++) p('box', 0, i * h / n, 0, 5.4 - i * .95, h / n, 5.4 - i * .95, i % 2 ? shade(c, .12) : c); p('box', 0, h, 0, .15, 2, .15, DARK); p('box', .6, h + 1.2, 0, 1.2, .8, .1, CREAM); },
  slam(p, h, c) { p('cyl', 0, 0, 0, 3.8, h * .5, 3.8, CREAM); p('cyl', 0, h * .5, 0, 3.4, h * .25, 3.4, c); p('cyl', 0, h * .75, 0, 3, h * .25, 3, CREAM); p('cyl', 0, h, 0, 4, .35, 4, DARK); p('cyl', 0, h + .35, 0, 1.8, 1.4, 1.8, '#ffe27a'); p('cone', 0, h + 1.75, 0, 2.8, 1.3, 2.8, c); },
  planning(p, h, c) { const n = Math.max(3, Math.round(h / 2.2)); for (let i = 0; i < n; i++) p('box', [.8, 0, -.8, 0][i % 4], i * h / n, [0, .8, 0, -.8][i % 4], 3.4, h / n, 3.4, [c, CREAM, shade(c, -.1)][i % 3]); },
  driving(p, h, c) { const n = Math.max(2, Math.round(h / 2)); for (let i = 0; i <= n; i++) p('box', 0, i * h / n, 0, 5, .4, 4.4, i % 2 ? CREAM : c); for (const a of [-2, 2]) for (const b of [-1.7, 1.7]) p('box', a, 0, b, .4, h, .4, DARK); for (let i = 0; i < n; i++) p('box', (i % 3 - 1) * 1.1, i * h / n + .4, .8, 1.1, .75, 2, ['#e5481d', '#f2b61f', '#46b3bd'][i % 3]); },
  drones(p, h, c) { p('cyl', 0, 0, 0, 1.6, h, 1.6, CREAM); p('cyl', 0, h * .55, 0, 3.4, .5, 3.4, c); p('cyl', 0, h, 0, 5, .5, 5, c); p('cyl', 0, h + .5, 0, 3.6, .06, 3.6, CREAM); p('box', 0, h + .57, 0, .5, .05, 2, DARK); },
  soft(p, h, c) { const n = Math.max(2, Math.round(h / 2.4)); for (let i = 0; i < n; i++) { const w = 5 - i * 2.4 / n; p('sph', 0, i * h / n * .92, 0, w, h / n * 1.35, w, i % 2 ? shade(c, .09) : c); } },
  hri(p, h, c) { p('box', 0, 0, 0, 4.2, h, 3.8, c); p('box', 0, h, 0, 4.8, .5, 4.4, DARK); const y = h - 2; p('sph', -.95, y, 1.95, 1, 1, .4, CREAM); p('sph', .95, y, 1.95, 1, 1, .4, CREAM); p('sph', -.95, y + .25, 2.12, .45, .45, .3, DARK); p('sph', .95, y + .25, 2.12, .45, .45, .3, DARK); p('box', 0, y - .6, 1.95, 1.3, .25, .1, CREAM); p('cyl', 0, h + .5, 0, .18, 1.2, .18, DARK); p('sph', 0, h + 1.5, 0, .7, .7, .7, c); },
  medical(p, h, c) { p('box', 0, 0, 0, 4, h, 4, CREAM); p('box', 0, h, 0, 4.4, .5, 4.4, c); p('box', 0, h - 2.6, 2.05, .6, 2, .12, c); p('box', 0, h - 1.9, 2.05, 2, .6, .12, c); for (let y = .8; y < h - 4; y += 1.6) p('box', 0, y, 2.02, 2.8, .7, .1, DARK); },
  swarm(p, h, c) { for (let i = 0; i < 7; i++) { const a = i * TAU / 6, r = i < 6 ? 1.75 : 0, hh = i < 6 ? h * (.45 + .4 * rnd()) : h; p('cyl', Math.sin(a) * r, 0, Math.cos(a) * r, 1.7, hh, 1.7, i % 2 ? c : shade(c, .1)); p('sph', Math.sin(a) * r, hh - .3, Math.cos(a) * r, 1.1, 1.1, 1.1, CREAM); } },
};
function construction(p, c) {
  for (const a of [-1.8, 1.8]) for (const b of [-1.8, 1.8]) p('box', a, 0, b, .22, 4.4, .22, '#f2b61f');
  for (const y of [1.5, 3, 4.4]) for (const b of [-1.8, 1.8]) { p('box', 0, y, b, 3.8, .18, .18, '#f2b61f'); p('box', b, y, 0, .18, .18, 3.8, '#f2b61f'); }
  p('box', 0, 0, 0, 2.8, 1.6, 2.8, c);
  p('box', 2.9, 0, -1, .4, 7.5, .4, '#e5481d'); p('box', 1, 7.2, -1, 6, .35, .35, '#e5481d'); p('box', -1.4, 5, -1, .07, 2.2, .07, DARK); p('box', -1.4, 4.4, -1, .9, .7, .9, CREAM);
}

// ---------- Animated landmarks ----------
const ticks = [];
const LANDMARK = {
  vla(g, c) { const b = mesh('sph', c, 0, 11, 0, 9); g.add(b); const rings = [0, 1, 2].map(i => { const r = new THREE.Mesh(new THREE.TorusGeometry(6.4 + i, .22, 6, 48), mat(i % 2 ? DARK : CREAM)); r.position.y = 11; g.add(r); return r; }); return t => { b.position.y = 11 + Math.sin(t) * .5; rings.forEach((r, i) => r.rotation.set(t * .4 + i, t * .3 * (i + 1), 0)); }; },
  legged(g, c) { const body = new THREE.Group(); body.add(mesh('box', c, 0, 0, 0, 5, 4, 10), mesh('box', CREAM, 0, 1.5, 6, 3.4, 2.6, 3), mesh('box', DARK, 0, 1.7, 7.55, 2.4, .7, .1)); g.add(body); const legs = [[-2.4, 3.6], [2.4, 3.6], [-2.4, -3.6], [2.4, -3.6]].map(([x, z]) => { const l = new THREE.Group(); l.position.set(x, 8.5, z); l.add(mesh('box', DARK, 0, -3.5, 0, 1.2, 7, 1.4), mesh('box', c, 0, -7, .3, 1.8, .9, 2.4)); g.add(l); return l; }); return t => { body.position.y = 9.5 + Math.abs(Math.sin(t * 3)) * .4; legs.forEach((l, i) => l.rotation.x = Math.sin(t * 3 + (i === 0 || i === 3 ? 0 : Math.PI)) * .38); }; },
  manip(g, c) { g.add(mesh('cyl', DARK, 0, 1, 0, 7, 2, 7)); const a = new THREE.Group(), b = new THREE.Group(), w = new THREE.Group(); a.position.y = 2; a.add(mesh('box', c, 0, 5, 0, 1.8, 10, 1.8), mesh('sph', DARK, 0, 10, 0, 3)); b.position.y = 10; b.add(mesh('box', CREAM, 4, 0, 0, 8, 1.4, 1.4)); w.position.x = 8; const f1 = mesh('box', DARK, 0, -1.6, -.9, .8, 3, .4), f2 = mesh('box', DARK, 0, -1.6, .9, .8, 3, .4); w.add(mesh('box', c, 0, 0, 0, 1.6, 1.4, 3), f1, f2); b.add(w); a.add(b); g.add(a); return t => { a.rotation.y = Math.sin(t * .5) * 1.6; a.rotation.z = Math.sin(t * .7) * .18; b.rotation.z = Math.sin(t * .9) * .4; w.rotation.z = -b.rotation.z - a.rotation.z; const o = 1 + Math.sin(t * 2) * .45; f1.position.z = -o; f2.position.z = o; }; },
  learning(g, c) { g.add(mesh('box', DARK, 0, 3, 0, 18, .5, .8), mesh('box', CREAM, -8, 1.5, 0, 1, 3, 1), mesh('box', CREAM, 8, 1.5, 0, 1, 3, 1)); const cart = new THREE.Group(), pole = new THREE.Group(); cart.position.y = 4.2; cart.add(mesh('box', c, 0, 0, 0, 4, 2, 2.6)); pole.position.y = 1; pole.add(mesh('box', CREAM, 0, 4.5, 0, .6, 9, .6), mesh('sph', c, 0, 9, 0, 2)); cart.add(pole); g.add(cart); return t => { cart.position.x = Math.sin(t * 1.1) * 4.5; pole.rotation.z = Math.sin(t * 1.1) * .22 + Math.sin(t * 3.1) * .05; }; },
  slam(g, c) { g.add(mesh('cyl', CREAM, 0, 6, 0, 5, 12, 5), mesh('cyl', c, 0, 6, 0, 5.2, 3, 5.2)); const h = new THREE.Group(); h.position.y = 13.2; h.add(mesh('cyl', DARK, 0, 0, 0, 4.4, 2.4, 4.4)); const beam = new THREE.Mesh(new THREE.CircleGeometry(30, 12, 0, .5), new THREE.MeshBasicMaterial({ color: '#ffef9a', transparent: true, opacity: .38, side: 2, depthWrite: false })); beam.rotation.x = -Math.PI / 2; h.add(beam); g.add(h); return t => { h.rotation.y = t * 1.4; }; },
  planning(g, c) { const nodes = [[0, 0, 0]], balls = [mesh('sph', DARK, 0, 1, 0, 1.4)]; for (let i = 0; i < 40; i++) { const q = [(rnd() - .5) * 20, rnd() * 18, (rnd() - .5) * 20]; const n = nodes.reduce((a, b) => Math.hypot(a[0] - q[0], a[1] - q[1], a[2] - q[2]) < Math.hypot(b[0] - q[0], b[1] - q[1], b[2] - q[2]) ? a : b); const v = new THREE.Vector3(q[0] - n[0], q[1] - n[1], q[2] - n[2]).setLength(3.2); const e = [n[0] + v.x, Math.max(0, n[1] + v.y), n[2] + v.z]; nodes.push(e); const A = new THREE.Vector3(...n), B = new THREE.Vector3(...e), m = mesh('cyl', i % 5 ? c : '#e5481d', 0, 0, 0, .35, A.distanceTo(B), .35); m.position.copy(A).add(B).multiplyScalar(.5); m.position.y += 1; m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.sub(A).normalize()); balls.push(m, mesh('sph', CREAM, e[0], e[1] + 1, e[2], .8)); } g.add(...balls); return t => { const n = 1 + Math.floor((t * 7) % 110); balls.forEach((b, i) => b.visible = i < n); }; },
  driving(g, c) { const road = new THREE.Mesh(new THREE.TorusGeometry(8, 1.7, 2, 48), mat(DARK)); road.rotation.x = Math.PI / 2; road.scale.z = .1; road.position.y = .15; g.add(road, mesh('cyl', CREAM, 0, 5, 0, .8, 10, .8), mesh('box', DARK, 0, 11, 0, 2.6, 6.4, 2.6)); const lamps = ['#e5481d', '#f2b61f', '#6aa53b'].map((k, i) => { const l = mesh('sph', k, 0, 13 - i * 2, 1.3, 1.6); g.add(l); return l; }); const cars = ['#e5481d', '#f2b61f', CREAM].map(k => { const a = new THREE.Group(); a.add(mesh('box', k, 0, .9, 0, 1.7, .9, 3.2), mesh('box', DARK, 0, 1.6, -.2, 1.4, .7, 1.6)); g.add(a); return a; }); return t => { lamps.forEach((l, i) => l.scale.setScalar(Math.floor(t / 1.5) % 3 === i ? 2 : 1.2)); cars.forEach((a, i) => { const q = t * .8 + i * TAU / 3; a.position.set(Math.sin(q) * 8, 0, Math.cos(q) * 8); a.rotation.y = q + Math.PI / 2; }); }; },
  drones(g, c) { g.add(mesh('cyl', CREAM, 0, .6, 0, 13, 1.2, 13), mesh('cyl', c, 0, 1.25, 0, 9, .1, 9)); const ds = [0, 1, 2, 3].map(i => { const d = new THREE.Group(); d.add(mesh('box', i % 2 ? c : DARK, 0, 0, 0, 1.8, .8, 1.8)); d.props = []; for (const a of [-1, 1]) for (const b of [-1, 1]) { const p = mesh('box', CREAM, a * 1.5, .6, b * 1.5, 2, .1, .3); d.add(p, mesh('box', DARK, a * .9, .1, b * .9, .3, .3, .3)); d.props.push(p); } g.add(d); return d; }); return t => ds.forEach((d, i) => { const q = t * .8 + i * TAU / 4; d.position.set(Math.sin(q) * 7, 9 + i * 1.6 + Math.sin(t * 2 + i), Math.cos(q) * 7); d.props.forEach(p => p.rotation.y = t * 30); }); },
  soft(g, c) { const head = mesh('sph', c, 0, 8, 0, 8.5, 9.5, 8.5); g.add(head, mesh('sph', CREAM, -1.7, 8.5, 3.7, 1.8), mesh('sph', CREAM, 1.7, 8.5, 3.7, 1.8), mesh('sph', DARK, -1.7, 8.5, 4.5, .8), mesh('sph', DARK, 1.7, 8.5, 4.5, .8)); const arms = [...Array(8)].map((_, i) => { const a = i * TAU / 8; return [...Array(8)].map((_, j) => { const s = mesh('sph', j % 2 ? c : shade(c, .08), 0, 0, 0, 2.6 - j * .24); g.add(s); return { s, a, j }; }); }).flat(); return t => { head.scale.y = 9.5 + Math.sin(t * 2) * .5; for (const { s, a, j } of arms) { const q = a + Math.sin(t * 1.5 + j * .5 + a) * .06 * j, r = 2.8 + j * 1.15; s.position.set(Math.sin(q) * r, Math.max(.8, 4.5 - j * 1.1) + Math.max(0, j - 4) * (1 + Math.sin(t * 2 + a)) * .7, Math.cos(q) * r); } }; },
  hri(g, c) { g.add(mesh('box', c, 0, 4, 0, 6, 8, 4.4), mesh('cyl', DARK, 0, 8.4, 0, 1.6, 1, 1.6)); const h = new THREE.Group(); h.position.y = 11.6; h.add(mesh('box', CREAM, 0, 0, 0, 7.4, 5.4, 5.4), mesh('box', DARK, 0, 0, 2.75, 6, 3.6, .1), mesh('sph', '#7df0dc', -1.5, .3, 2.85, 1.2), mesh('sph', '#7df0dc', 1.5, .3, 2.85, 1.2), mesh('box', '#7df0dc', 0, -1.1, 2.85, 1.6, .3, .15)); const arm = new THREE.Group(); arm.position.set(3.4, 7, 0); arm.add(mesh('box', c, 0, 3, 0, 1.4, 6, 1.4), mesh('sph', CREAM, 0, 6.6, 0, 2.6)); g.add(h, arm, mesh('box', c, -3.8, 4.4, 0, 1.4, 6, 1.4)); return t => { arm.rotation.z = -.5 + Math.sin(t * 4) * .35; h.rotation.z = Math.sin(t * 1.3) * .08; h.rotation.y = Math.sin(t * .6) * .3; }; },
  medical(g, c) { g.add(mesh('cyl', CREAM, 0, 1, 0, 10, 2, 10)); const x = new THREE.Group(); x.add(mesh('box', c, 0, 0, 0, 3, 10, 3), mesh('box', c, 0, 0, 0, 10, 3, 3)); x.position.y = 9.5; g.add(x); return t => { x.rotation.y = t * .6; const b = Math.pow(Math.max(0, Math.sin(t * 5)), 6) * .1; x.scale.setScalar(1 + b); }; },
  swarm(g, c) { g.add(mesh('cyl', DARK, 0, .5, 0, 9, 1, 9)); const bs = [...Array(36)].map((_, i) => { const b = mesh('sph', i % 3 ? c : CREAM, 0, 0, 0, 1.2); g.add(b); return b; }); return t => bs.forEach((b, i) => { const a = i * 2.4 + t * .7, y = 1 - 2 * (i + .5) / 36, r = Math.sqrt(1 - y * y) * (6 + Math.sin(t * .8) * 2.4); b.position.set(Math.sin(a) * r, 10 + y * 7, Math.cos(a) * r); }); },
};

// ---------- Player ----------
const bot = new THREE.Group(), botBody = new THREE.Group(), eyes = [];
{
  botBody.add(mesh('box', '#ff6b3d', 0, 1.5, 0, 2.2, 1.7, 2), mesh('box', '#fffaf0', 0, 2.95, .1, 2.5, 1.5, 1.9), mesh('box', DARK, 0, 2.95, 1.06, 2.1, 1.05, .08),
    mesh('cyl', DARK, .8, 4.1, -.2, .1, 1, .1), mesh('sph', '#ff6b3d', .8, 4.7, -.2, .42), mesh('cyl', DARK, 0, .5, 0, 2.5, .35, 2.5), mesh('box', '#fffaf0', 0, 1.6, -1.2, 1.5, 1.2, .6));
  for (const x of [-.5, .5]) { const e = mesh('box', '#7df0dc', x, 2.98, 1.12, .34, .5, .06); eyes.push(e); botBody.add(e); }
  bot.add(botBody); bot.position.set(0, 1.4, 6); scene.add(bot);
}
const you = { heading: Math.PI, vx: 0, vz: 0, yaw: 0, pitch: .34, dist: 20, fly: null };

// ---------- Build ----------
let papers = [], byId = {}, solids = [], lampMeshes = {};
const picks = [];
function build(list) {
  island(0, 0, 17, '#f2b61f');
  for (const f of FIELDS) {
    island(f.x, f.z, ISLE_R, f.color);
    const mine = f.papers = list.filter(p => p.c === f.k).sort((a, b) => b.n - a.n);
    mine.forEach((p, i) => {
      const r = Math.sqrt(169 + (1600 - 169) * (i + .5) / mine.length), a = i * 2.39996;
      p.f = f; p.rank = i + 1; p.x = f.x + Math.sin(a) * r; p.z = f.z + Math.cos(a) * r;
      p.h = p.new ? 7.5 : 3 + Math.max(0, Math.log10(p.n + 1) - 1.7) * 6;
      const put = site(p.x, p.z, a, papers.length);   // front faces outward
      p.new ? construction(put, f.color) : STYLE[f.k](put, p.h, f.color);
      put('box', 0, 0, 3.6, 1.7, .12, 1.7, visited.has(p.id) ? '#7df0dc' : CREAM);   // doormat lights up once visited
      p.mat = parts.box.length - 1;
      solids.push([p.x, p.z, 3.1, p.h]); byId[p.id] = p; papers.push(p);
    });
    for (let i = 0; i < 26; i++) {
      const a = i * TAU / 26 + rnd() * .1, put = site(f.x + Math.sin(a) * 43, f.z + Math.cos(a) * 43, 0, -1), s = .8 + rnd() * .6;
      if (i % 13 === 0) continue;
      put('cyl', 0, 0, 0, .4, 1.4 * s, .4, '#8b6844');
      i % 2 ? put('cone', 0, 1.1 * s, 0, 2.3 * s, 3.4 * s, 2.3 * s, '#4c9468') : put('sph', 0, 1.1 * s, 0, 2.4 * s, 2.4 * s, 2.4 * s, '#73ad5c');
    }
    const g = new THREE.Group(); g.position.set(f.x, 1.2, f.z); g.rotation.y = Math.atan2(-f.x, -f.z); scene.add(g);
    const tick = LANDMARK[f.k](g, f.color); tick(f.i); ticks.push({ f, tick }); solids.push([f.x, f.z, 8, 14]);
    f.label = textSprite(f.name, f.sub); f.label.position.set(f.x, 33, f.z); scene.add(f.label);
  }
  // Signposts on the home island, one pointing at each inner field
  for (const f of FIELDS.slice(0, 6)) { const a = Math.atan2(f.x, f.z), put = site(Math.sin(a) * 13, Math.cos(a) * 13, a, -1); put('box', 0, 0, 0, .3, 2.6, .3, DARK); put('box', 0, 2, 0, 3, 1, .3, f.color); }
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3(), col = new THREE.Color();
  for (const g in parts) {
    const im = new THREE.InstancedMesh(GEO[g], new THREE.MeshLambertMaterial(), parts[g].length);
    parts[g].forEach((p, i) => { im.setMatrixAt(i, m.compose(v.set(p.x, p.y, p.z), q.setFromEuler(e.set(0, p.ry, p.rz, 'YXZ')), s.set(p.sx, p.sy, p.sz))); im.setColorAt(i, col.set(p.color)); });
    im.castShadow = im.receiveShadow = true; im.frustumCulled = false; im.userData.g = g; scene.add(im); picks.push(im); lampMeshes[g] = im;
  }
}
function markVisited(p) {
  if (visited.has(p.id)) return;
  visited.add(p.id); saveVisited();
  lampMeshes.box.setColorAt(p.mat, new THREE.Color('#7df0dc')); lampMeshes.box.instanceColor.needsUpdate = true;
  updateStamps();
}
const stamped = () => FIELDS.filter(f => f.papers.some(p => visited.has(p.id)));
const updateStamps = () => { $('#stampCount').textContent = `${stamped().length}/12`; };

// ---------- Movement ----------
const keys = new Set(), stick = { x: 0, y: 0 };
const typing = e => e.target.matches?.('input');
addEventListener('keydown', e => {
  if (e.key === 'Escape') return closeAll();
  if (typing(e) || e.metaKey || e.ctrlKey || e.altKey || document.body.classList.contains('intro')) return;
  if (e.key.startsWith('Arrow')) e.preventDefault();
  keys.add(e.code);
  if (e.code === 'KeyE' && near) openPaper(near);
  if (e.key === '/') { e.preventDefault(); openExplore(); }
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
const held = (...k) => k.some(x => keys.has(x)) ? 1 : 0;

function flyTo(x, z, faceX, faceZ, done) {
  const d = Math.hypot(x - bot.position.x, z - bot.position.z);
  const heading = Math.atan2(faceX - x, faceZ - z);
  const turn = (a, b) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a));
  you.vx = you.vz = 0;
  you.fly = { t: 0, dur: calm ? .01 : Math.min(2.4, .5 + d / 160), x0: bot.position.x, z0: bot.position.z, x, z, up: calm ? 0 : Math.min(34, d * .22), h0: you.heading, h1: turn(you.heading, heading), y0: you.yaw, y1: turn(you.yaw, heading + Math.PI), done };
}
const flyToField = f => { const d = Math.hypot(f.x, f.z), k = (d - ISLE_R - 2) / d; flyTo(f.x * k, f.z * k, f.x, f.z); };
function flyToPaper(p) { const a = Math.atan2(p.x - p.f.x, p.z - p.f.z); flyTo(p.x + Math.sin(a) * 6, p.z + Math.cos(a) * 6, p.x, p.z, () => openPaper(p)); }

let near = null;
const groundY = (x, z) => (Math.hypot(x, z) < 18 || FIELDS.some(f => Math.hypot(x - f.x, z - f.z) < ISLE_R + 1)) ? 1.4 : .35;
function move(dt, t) {
  const P = bot.position;
  if (you.fly) {
    const f = you.fly; f.t = Math.min(1, f.t + dt / f.dur); const k = f.t * f.t * (3 - 2 * f.t);
    P.set(f.x0 + (f.x - f.x0) * k, 0, f.z0 + (f.z - f.z0) * k); P.y = groundY(P.x, P.z) + Math.sin(k * Math.PI) * f.up;
    you.heading = f.h0 + (f.h1 - f.h0) * k; you.yaw = f.y0 + (f.y1 - f.y0) * k;
    if (f.t === 1) { you.fly = null; f.done?.(); }
  } else {
    let ix = held('KeyD', 'ArrowRight') - held('KeyA', 'ArrowLeft') + stick.x, iy = held('KeyW', 'ArrowUp') - held('KeyS', 'ArrowDown') - stick.y;
    const l = Math.hypot(ix, iy); if (l > 1) { ix /= l; iy /= l; }
    const max = held('ShiftLeft', 'ShiftRight') || Math.hypot(stick.x, stick.y) > .95 ? 58 : 30, s = Math.sin(you.yaw), c = Math.cos(you.yaw);
    const tx = (-s * iy + c * ix) * max, tz = (-c * iy - s * ix) * max, k = 1 - Math.exp(-dt * 5);
    you.vx += (tx - you.vx) * k; you.vz += (tz - you.vz) * k; P.x += you.vx * dt; P.z += you.vz * dt;
    if (l > .1) {
      const want = Math.atan2(tx, tz); you.heading += Math.atan2(Math.sin(want - you.heading), Math.cos(want - you.heading)) * (1 - Math.exp(-dt * 9));
      if (!drag) you.yaw -= ix * dt * 1.25;
    }
    for (const [x, z, r] of solids) { const dx = P.x - x, dz = P.z - z, d = Math.hypot(dx, dz), R = r + 1.2; if (d < R && d > .001) { P.x = x + dx / d * R; P.z = z + dz / d * R; } }
    const d = Math.hypot(P.x, P.z); if (d > WORLD_R) { P.x *= WORLD_R / d; P.z *= WORLD_R / d; }
    P.y += (groundY(P.x, P.z) - P.y) * (1 - Math.exp(-dt * 8));
  }
  bot.rotation.y = you.heading;
  const sp = Math.hypot(you.vx, you.vz);
  botBody.position.y = calm ? 0 : Math.sin(t * 4) * .13; botBody.rotation.x = sp * .005;
  const blink = t % 3.7 < .12 ? .12 : 1; eyes.forEach(e => e.scale.y = .5 * blink);
}

// ---------- Look and click ----------
let drag = null;
const pointers = new Map(), cv = $('#scene');
cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); pointers.set(e.pointerId, [e.clientX, e.clientY]); if (!drag) drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0 }; });
cv.addEventListener('pointermove', e => {
  if (!pointers.has(e.pointerId)) return;
  const before = [...pointers.values()]; pointers.set(e.pointerId, [e.clientX, e.clientY]);
  if (pointers.size === 2) { const gap = a => Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]); zoom((gap(before) - gap([...pointers.values()])) * .08); drag && (drag.moved = 99); return; }
  if (drag?.id !== e.pointerId) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; drag.moved += Math.abs(dx) + Math.abs(dy);
  you.yaw -= dx * .005; you.pitch = Math.min(1.25, Math.max(.12, you.pitch + dy * .004));
});
const lift = e => { pointers.delete(e.pointerId); if (drag?.id !== e.pointerId) return; const d = drag; drag = null; if (e.type === 'pointerup' && d.moved < 8 && !document.body.classList.contains('intro')) pick(e.clientX, e.clientY); };
cv.addEventListener('pointerup', lift); cv.addEventListener('pointercancel', lift);
const zoom = d => { you.dist = Math.min(60, Math.max(11, you.dist + d)); };
cv.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.sign(e.deltaY) * Math.min(4, Math.abs(e.deltaY) * .04)); }, { passive: false });
const ray = new THREE.Raycaster();
function pick(x, y) {
  ray.setFromCamera(new THREE.Vector2(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2), camera);
  const hit = ray.intersectObjects(picks)[0]; if (!hit) return;
  const pid = parts[hit.object.userData.g][hit.instanceId].pid; if (pid >= 0) flyToPaper(papers[pid]);
}
{
  const el = $('#stick'), knob = el.firstElementChild; let id = null;
  const set = e => { const r = el.getBoundingClientRect(); let x = (e.clientX - r.left - r.width / 2) / 46, y = (e.clientY - r.top - r.height / 2) / 46; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } stick.x = x; stick.y = y; knob.style.transform = `translate(${x * 34}px,${y * 34}px)`; };
  el.addEventListener('pointerdown', e => { id = e.pointerId; el.setPointerCapture(id); set(e); });
  el.addEventListener('pointermove', e => e.pointerId === id && set(e));
  for (const n of ['pointerup', 'pointercancel']) el.addEventListener(n, () => { id = null; stick.x = stick.y = 0; knob.style.transform = ''; });
}

// ---------- Panels ----------
let current = null, toastTimer = 0, toastText = '';
const toast = s => { toastText = s; clearTimeout(toastTimer); toastTimer = setTimeout(() => toastText = '', 2200); };
function openPaper(p) {
  current = p; const first = !p.f.papers.some(q => visited.has(q.id)); markVisited(p);
  $('#explore').hidden = true; const c = $('#card'); c.hidden = false; c.scrollTop = 0; c.style.setProperty('--field', p.f.color);
  c.querySelector('.field').textContent = p.f.name; c.querySelector('h2').textContent = p.t; c.querySelector('.authors').textContent = p.a;
  $('#cYear').textContent = p.y; $('#cCites').textContent = p.new ? 'New' : p.n.toLocaleString('en-US'); $('#cRank').textContent = p.new ? 'Under construction' : `#${p.rank} of ${p.f.papers.length}`;
  c.querySelector('.venue').textContent = p.new ? `Posted to arXiv on ${p.d}` : p.v; $('#read').href = p.u;
  if (first) toast(stamped().length === 12 ? 'All 12 fields stamped. You toured the whole world.' : `${p.f.name} stamped in your passport`);
}
const DIALOGS = ['card', 'explore', 'passport'];
function closeAll() { DIALOGS.forEach(d => $('#' + d).hidden = true); current = null; }
document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => { $('#' + b.dataset.close).hidden = true; if (b.dataset.close === 'card') current = null; });
$('#next').onclick = () => {
  const P = bot.position, dist = p => Math.hypot(p.x - P.x, p.z - P.z);
  const pool = papers.filter(p => !visited.has(p.id)), here = pool.filter(p => p.f === current?.f), from = here.length ? here : pool;
  from.length ? flyToPaper(from.reduce((a, b) => dist(a) < dist(b) ? a : b)) : toast('You have visited every paper');
};
const linkTo = p => `${location.origin}${location.pathname}#${p.id}`;
$('#copy').onclick = async () => { try { await navigator.clipboard.writeText(linkTo(current)); toast('Link copied'); } catch { toast('Your browser blocked copying'); } };

function row(color, text, small, fn) {
  const b = document.createElement('button'), i = document.createElement('i'), s = document.createElement('span'), m = document.createElement('small');
  i.style.background = color; s.textContent = text; m.textContent = small; b.append(i, s, m); b.onclick = fn; return b;
}
function renderResults() {
  const q = $('#q').value.trim().toLowerCase(), box = $('#results');
  if (!q) return box.replaceChildren(...FIELDS.map(f => row(f.color, `${f.name}: ${f.sub}`, `${f.papers.filter(p => visited.has(p.id)).length}/${f.papers.length}`, () => { $('#explore').hidden = true; flyToField(f); })));
  const words = q.split(/\s+/), hits = papers.filter(p => { const s = `${p.t} ${p.a} ${p.f.name} ${p.f.sub}`.toLowerCase(); return words.every(w => s.includes(w)); }).sort((a, b) => b.n - a.n).slice(0, 30);
  if (hits.length) box.replaceChildren(...hits.map(p => row(p.f.color, p.t, p.y, () => { $('#explore').hidden = true; flyToPaper(p); })));
  else { const n = document.createElement('p'); n.textContent = 'No papers match. Try one word from the title.'; box.replaceChildren(n); }
}
function openExplore() { $('#card').hidden = true; $('#explore').hidden = false; $('#q').value = ''; renderResults(); if (!touch) $('#q').focus(); }
$('#exploreBtn').onclick = openExplore; $('#q').oninput = renderResults;

function persona() {
  const best = FIELDS.map(f => [f, f.papers.filter(p => visited.has(p.id)).length]).sort((a, b) => b[1] - a[1]);
  if (!best[0][1]) return 'Fresh Off the Assembly Line';
  return stamped().length === 12 ? 'Citizen of Robotics World' : best[0][0].who;
}
function drawPassport() {
  const g = $('#passCanvas').getContext('2d'), F = 'Unbounded, sans-serif', B = 'Figtree, sans-serif';
  g.fillStyle = '#17323a'; g.fillRect(0, 0, 1200, 675); g.fillStyle = '#fffaf0'; g.textAlign = 'left';
  g.font = `600 26px ${F}`; g.fillText('Robotics World', 64, 84);
  let size = 72; const who = persona(); do g.font = `800 ${size -= 2}px ${F}`; while (g.measureText(who).width > 1070);
  g.fillStyle = '#ffb08f'; g.fillText(who, 64, 190);
  const seen = papers.filter(p => visited.has(p.id)), cites = seen.reduce((a, p) => a + p.n, 0);
  g.fillStyle = '#fffaf0'; g.font = `600 32px ${B}`;
  g.fillText(`${seen.length} ${seen.length === 1 ? 'paper' : 'papers'} visited, with ${cites.toLocaleString('en-US')} citations between them`, 64, 250);
  FIELDS.forEach((f, i) => {
    const x = 64 + (i % 6) * 181, y = 316 + Math.floor(i / 6) * 160, n = f.papers.filter(p => visited.has(p.id)).length;
    g.beginPath(); g.roundRect(x, y, 167, 138, 14); g.fillStyle = n ? f.color : '#23444d'; g.fill();
    g.textAlign = 'center'; g.fillStyle = n ? (['vla', 'soft', 'drones', 'planning', 'legged'].includes(f.k) ? '#17323a' : '#fff') : '#7f9ba3';
    g.font = `800 42px ${F}`; g.fillText(n || '–', x + 83, y + 66);
    let fs = 21; do g.font = `700 ${fs--}px ${B}`; while (g.measureText(f.name).width > 150); g.fillText(f.name, x + 83, y + 106); g.textAlign = 'left';
  });
}
$('#passBtn').onclick = () => { drawPassport(); $('#passport').hidden = false; $('#save').focus(); };
$('#save').onclick = () => $('#passCanvas').toBlob(b => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'robotics-world-passport.png'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); });
$('#post').onclick = () => {
  const n = visited.size, local = /^(localhost|127\.|\[::1\])/.test(location.hostname);
  const text = `I'm a "${persona()}" in Robotics World.\n\n${n} ${n === 1 ? 'paper' : 'papers'} visited, ${stamped().length}/12 fields stamped. What are you?`;
  open('https://x.com/intent/post?text=' + encodeURIComponent(text) + (local ? '' : '&url=' + encodeURIComponent(location.origin + location.pathname)), '_blank', 'noopener');
};

// ---------- Map, labels, status ----------
const mapC = $('#map'), mg = mapC.getContext('2d'), MS = 150 / 290;
function drawMap() {
  mg.clearRect(0, 0, 300, 300); mg.fillStyle = '#17323a'; mg.beginPath(); mg.arc(150, 150, 150, 0, TAU); mg.fill();
  const dot = (x, z, r, c) => { mg.fillStyle = c; mg.beginPath(); mg.arc(150 + x * MS, 150 + z * MS, r, 0, TAU); mg.fill(); };
  dot(0, 0, 8, '#f3dfb2'); FIELDS.forEach(f => dot(f.x, f.z, 22, f.color));
  const x = 150 + bot.position.x * MS, y = 150 + bot.position.z * MS, dx = Math.sin(you.heading), dy = Math.cos(you.heading);
  mg.fillStyle = '#fff'; mg.strokeStyle = '#17323a'; mg.lineWidth = 3; mg.beginPath(); mg.moveTo(x + dx * 15, y + dy * 15); mg.lineTo(x - dx * 9 + dy * 9, y - dy * 9 - dx * 9); mg.lineTo(x - dx * 9 - dy * 9, y - dy * 9 + dx * 9); mg.closePath(); mg.stroke(); mg.fill();
}
mapC.onclick = e => { const r = mapC.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width * 300 - 150) / MS, z = ((e.clientY - r.top) / r.height * 300 - 150) / MS; const f = FIELDS.reduce((a, b) => Math.hypot(a.x - x, a.z - z) < Math.hypot(b.x - x, b.z - z) ? a : b); if (Math.hypot(x, z) < 35) flyTo(0, 0, 0, -1); else if (Math.hypot(f.x - x, f.z - z) < 65) flyToField(f); };
const tags = [...Array(touch ? 3 : 5)].map(() => { const d = document.createElement('div'); d.hidden = true; $('#labels').append(d); return d; });
const v3 = new THREE.Vector3(); let shown = [];
function status() {
  const P = bot.position, f = FIELDS.find(f => Math.hypot(P.x - f.x, P.z - f.z) < ISLE_R + 6);
  $('#whereName').textContent = f ? f.name : Math.hypot(P.x, P.z) < 22 ? 'Home' : 'Open water';
  const em = document.createElement('em'); em.textContent = f ? f.sub + ', ' : '';
  $('#whereSub').replaceChildren(em, f ? `${f.papers.filter(p => visited.has(p.id)).length}/${f.papers.length} visited` : `${visited.size} ${visited.size === 1 ? 'paper' : 'papers'} visited`);
  shown = f && !you.fly ? f.papers.map(p => [Math.hypot(P.x - p.x, P.z - p.z), p]).sort((a, b) => a[0] - b[0]).slice(0, tags.length).filter(a => a[0] < 24) : [];
  if (current && !you.fly && Math.hypot(P.x - current.x, P.z - current.z) > 20) { $('#card').hidden = true; current = null; }
  near = shown[0]?.[0] < 8 ? shown[0][1] : null;
  tags.forEach((d, i) => { const p = shown[i]?.[1]; if (p && d.pid !== p.id) { d.textContent = p.t; d.pid = p.id; } d.classList.toggle('near', p === near && !!p); });
  $('#hint').textContent = toastText || (you.fly || current ? '' : near ? (touch ? 'Tap the building to open it' : 'Press E to open this paper') : moved ? '' : touch ? 'Use the stick to drive. Tap a building to visit it.' : 'WASD to drive, Shift to boost, drag to look around');
  drawMap();
}
let moved = false;
function placeTags() {
  const used = [];
  tags.forEach((d, i) => {
    const p = shown[i]?.[1]; if (!p) return void (d.hidden = true);
    v3.set(p.x, Math.min(p.h, 9) + 3.4, p.z).project(camera);
    const x = (v3.x + 1) / 2 * innerWidth, y = (1 - v3.y) / 2 * innerHeight;
    const hide = v3.z > 1 || x < 0 || x > innerWidth || y < 80 || y > innerHeight || used.some(u => Math.abs(u[0] - x) < 185 && Math.abs(u[1] - y) < 44);
    d.hidden = hide; if (hide) return; used.push([x, y]); d.style.transform = `translate(${x}px,${y}px) translate(-50%,-100%)`;
  });
}

// ---------- Loop ----------
const resize = () => { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); };
addEventListener('resize', resize); resize();
let last = performance.now(), statusAt = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(.05, (now - last) / 1000); last = now; step(dt, now);
}
// Pull the camera in when a building stands between it and the robot
function clearDistance(P, full) {
  const s = Math.sin(you.yaw), c = Math.cos(you.yaw), flat = Math.cos(you.pitch); let best = full;
  for (const [x, z, r, h] of solids) {
    const dx = x - P.x, dz = z - P.z, along = dx * s + dz * c, side = Math.abs(dx * c - dz * s);
    if (along < 0 || along > full * flat + r || side > r) continue;
    const hit = Math.max(0, along - Math.sqrt(r * r - side * side)) / flat;
    if (hit < best && 3 + hit * Math.sin(you.pitch) < h + 2) best = hit;
  }
  return Math.max(6, best - .8);
}
function step(dt, now) {
  const t = now / 1000;
  const intro = document.body.classList.contains('intro'), P = bot.position;
  move(dt, t); if (Math.hypot(you.vx, you.vz) > 8) moved = true;
  if (!calm) { for (const k of ticks) if (Math.hypot(P.x - k.f.x, P.z - k.f.z) < 240) k.tick(t + k.f.i); foams.forEach((f, i) => { f.scale.setScalar(1 + Math.sin(t * .9 + i) * .012); f.material.opacity = .32 + Math.sin(t * .9 + i) * .12; }); }
  if (intro) { const a = calm ? .4 : t * .04; camera.position.set(Math.sin(a) * 255, 105, Math.cos(a) * 255); camera.lookAt(0, innerHeight > innerWidth ? 20 : 52, 0); }
  else {
    const full = you.dist * (innerHeight > innerWidth ? 1.25 : 1), room = you.fly ? full : clearDistance(P, full);
    you.cam = you.cam === undefined ? room : you.cam + (room - you.cam) * (1 - Math.exp(-dt * (room < you.cam ? 14 : 4)));
    const pitch = Math.min(1.3, you.pitch + (1 - you.cam / full) * .75), c = Math.cos(pitch) * you.cam;
    camera.position.set(P.x + Math.sin(you.yaw) * c, P.y + 3 + Math.sin(pitch) * you.cam, P.z + Math.cos(you.yaw) * c); camera.lookAt(P.x, P.y + 6.5, P.z);
  }
  for (const f of FIELDS) if (f.label) f.label.material.opacity = intro ? 1 : Math.min(1, Math.max(0, (Math.hypot(P.x - f.x, P.z - f.z) - 48) / 14));
  const sx = intro ? 0 : P.x, sz = intro ? 0 : P.z; sun.position.set(sx + 60, 110, sz + 45); sun.target.position.set(sx, 0, sz);
  if (!intro) { if (now - statusAt > 120) { statusAt = now; status(); } placeTags(); }
  renderer.render(scene, camera);
}

function fromHash() { const p = byId[location.hash.slice(1)]; if (p) flyToPaper(p); return !!p; }
try {
  const [data] = await Promise.all([fetch('papers.json').then(r => { if (!r.ok) throw Error(r.status); return r.json(); }), document.fonts.load('800 60px Unbounded').catch(() => {}), document.fonts.load('700 40px Figtree').catch(() => {})]);
  build(data.papers); updateStamps();
  $('#tagline').textContent = `Every island is a field. Every building is a real paper. There are ${papers.length} to visit.`;
  const b = $('#start'); b.disabled = false; b.textContent = byId[location.hash.slice(1)] ? 'Fly to this paper' : 'Start exploring';
  b.onclick = () => { document.body.classList.remove('intro'); b.blur(); fromHash(); };
  addEventListener('hashchange', () => { if (!document.body.classList.contains('intro')) fromHash(); });
} catch (e) { console.error(e); $('#tagline').textContent = 'The papers did not load. Refresh the page to try again.'; $('#start').hidden = true; }
const params = new URLSearchParams(location.search);
if (params.has('tour') && papers.length) {
  const { createTour, LENGTH } = await import('./tour.js');
  const tour = createTour({ THREE, scene, camera, renderer, bot, botBody, FIELDS, papers, ticks, foams, sun, visited, drawPassport, passCanvas: $('#passCanvas') });
  if (params.get('tour') === 'export') window.__tour = { ...tour, LENGTH, renderer }; else tour.play();
} else requestAnimationFrame(frame);
if (new URLSearchParams(location.search).has('debug')) window.__w = { bot, you, FIELDS, papers, renderer, flyToPaper, flyToField, visited, run(sec) { statusAt = 0; let now = performance.now(); for (let i = 0; i < sec * 60; i++) step(1 / 60, now += 1000 / 60); statusAt = 0; } };
