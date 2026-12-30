import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import * as S from './shaders.js';

const $ = s => document.querySelector(s), TAU = Math.PI * 2;
const params = new URLSearchParams(location.search);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, touch = matchMedia('(pointer: coarse)').matches;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, k) => a + (b - a) * k, ease = k => k * k * k * (k * (k * 6 - 15) + 10);
const fmt = n => n.toLocaleString('en-US'), count = (n, w) => `${fmt(n)} ${w}${n === 1 ? '' : 's'}`;

// ---------- Fields: name, planet kind, surface colors, atmosphere, title in the flight log ----------
// kinds: 0 gas giant, 1 cratered rock, 2 oceans and land, 3 volcanic, 4 fractured ice, 5 haze
const FIELDS = [
  ['vla', 'Robot foundation models', 'Foundation', 0, '#c9a06a', '#efe0c4', '#8a5a33', '#d8b98a', 'Robot Brain Surgeon'],
  ['legged', 'Legged and humanoid robots', 'Legged', 1, '#8d4a2c', '#c07a4c', '#4a2b20', '#d89a72', 'Humanoid Whisperer'],
  ['manip', 'Manipulation and grasping', 'Manipulation', 2, '#0c2c55', '#4c6136', '#a08a5e', '#6fa8ef', 'Certified Gripper'],
  ['learning', 'Robot learning', 'Learning', 3, '#6b3a2a', '#c07a52', '#ff6a24', '#ffa070', 'Reward Hacker'],
  ['slam', 'SLAM and localization', 'SLAM', 2, '#0a3b45', '#7c6a4a', '#b9a27a', '#7fc4d4', 'Never Lost, Just Relocalizing'],
  ['planning', 'Motion planning', 'Planning', 5, '#b7a878', '#dccfa2', '#8d8a5c', '#d9d3a4', 'Collision-Free Overthinker'],
  ['driving', 'Autonomous driving', 'Driving', 1, '#6b6763', '#97928b', '#403e3c', '#8b8b90', 'Hands-Off Driver'],
  ['drones', 'Aerial robots', 'Aerial', 5, '#4f87b8', '#8fbfdc', '#2f5f97', '#8cc4f2', 'Certified Hoverer'],
  ['soft', 'Soft robotics', 'Soft', 0, '#c78f7c', '#f0cdb9', '#a45f56', '#e8b6a4', 'Professional Squisher'],
  ['hri', 'Human-robot interaction', 'HRI', 0, '#93704f', '#dcc6a4', '#b0522f', '#dcbf98', 'Friend of Robots'],
  ['medical', 'Medical robots and exoskeletons', 'Medical', 4, '#cfd3d2', '#f0efe9', '#8c4a36', '#c9dcea', 'Doctor Robot'],
  ['swarm', 'Multi-robot systems', 'Multi-robot', 4, '#7f98b5', '#c6d7e6', '#34507c', '#a5c5ea', 'Head of the Hive'],
].map(([k, name, short, kind, c1, c2, c3, atm, who], i) => ({ k, name, short, kind, c: [c1, c2, c3, atm].map(h => new THREE.Color(h)), dot: i === 3 ? '#ff7a42' : ['driving', 'medical', 'swarm', 'drones', 'legged'].includes(k) ? c2 : atm, who }));
const byKey = Object.fromEntries(FIELDS.map(f => [f.k, f]));
const LENSES = [['field', 'Fields'], ['uni', 'Universities'], ['lab', 'Labs'], ['co', 'Companies'], ['cited', 'Most cited'], ['used', 'Most used now']];
const SUNS = ['#ffd9b0', '#fff1e2', '#ffb877', '#dfe8ff', '#ffe6c8', '#ffc890', '#bfd2ff', '#fff6ee'].map(c => new THREE.Color(c));

let visited = new Set();
try { visited = new Set(JSON.parse(localStorage.getItem('ru-visited') || '[]')); } catch {}

// ---------- Renderer ----------
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas: $('#scene'), antialias: false, powerPreference: 'high-performance' }); }
catch (e) { $('#tagline').textContent = 'This needs 3D graphics. Turn on hardware acceleration in your browser settings, then restart the browser.'; $('#start').hidden = true; throw e; }
renderer.toneMapping = THREE.ACESFilmicToneMapping;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(42, 1, .5, 30000);
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: touch ? 2 : 4 }));
const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), .38, .55, 1);
composer.addPass(new RenderPass(scene, camera)); composer.addPass(bloom); composer.addPass(new OutputPass());
const U = { uTime: { value: 0 }, uProj: { value: 1 } };

// Milky Way, drawn once into a cube map, plus sharp foreground stars
{
  const sky = new THREE.Scene(), size = touch ? 1024 : 2048, target = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  sky.add(new THREE.Mesh(new THREE.BoxGeometry(10, 10, 10), new THREE.ShaderMaterial({ vertexShader: S.skyVert, fragmentShader: S.skyFrag, side: THREE.BackSide, depthWrite: false })));
  new THREE.CubeCamera(.1, 100, target).update(renderer, sky); scene.background = target.texture;
}
let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const farStars = (() => {
  const n = 5200, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), siz = new Float32Array(n), c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const z = rnd() * 2 - 1, a = rnd() * TAU, r = Math.sqrt(1 - z * z), m = Math.pow(rnd(), 9), t = rnd();
    pos.set([r * Math.cos(a), z, r * Math.sin(a)], i * 3); c.set(t < .16 ? '#ffc59a' : t < .5 ? '#fff0e0' : t < .82 ? '#f3f5ff' : '#b9ccff').multiplyScalar(.14 + m * 2.4); col.set([c.r, c.g, c.b], i * 3); siz[i] = 1 + m * 2.1;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('size', new THREE.BufferAttribute(siz, 1));
  const p = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: { uDpr: { value: 1 } }, depthWrite: false, transparent: true, blending: THREE.AdditiveBlending,
    vertexShader: 'attribute float size; attribute vec3 color; varying vec3 c; uniform float uDpr; void main(){ c=color; gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position*100.,1.); gl_Position.z=gl_Position.w*.999999; gl_PointSize=size*uDpr*1.25; }',
    fragmentShader: 'varying vec3 c; void main(){ float d=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(c*max(exp(-d*d*3.4)-.0334,0.),1.); }' }));
  p.frustumCulled = false; p.renderOrder = -10; scene.add(p); return p;
})();

// ---------- Instanced planets, rings and stars ----------
const attr = (n, size) => new THREE.InstancedBufferAttribute(new Float32Array(n * size), size).setUsage(THREE.DynamicDrawUsage);
let A = {}, planetMeshes = [], ringMesh, sunMeshes = [], ringA, sunA;
function makeMeshes(max, maxSuns) {
  A = { aPos: attr(max, 3), aSun: attr(max, 3), aData: attr(max, 4), aC1: attr(max, 3), aC2: attr(max, 3), aC3: attr(max, 3), aAtm: attr(max, 3) };
  const inst = (geo, attrs, mat) => { const g = new THREE.InstancedBufferGeometry(); g.index = geo.index; g.setAttribute('position', geo.attributes.position); for (const k in attrs) g.setAttribute(k, attrs[k]); const m = new THREE.Mesh(g, mat); m.frustumCulled = false; scene.add(m); return m; };
  const quad = new THREE.PlaneGeometry(2, 2), add = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
  planetMeshes = [inst(quad, A, new THREE.ShaderMaterial({ uniforms: U, vertexShader: S.planetVert, fragmentShader: S.planetFrag, defines: { HALO: '1.0' }, alphaToCoverage: true })),
    inst(quad, A, new THREE.ShaderMaterial({ uniforms: U, vertexShader: S.planetVert, fragmentShader: S.haloFrag, defines: { HALO: '1.32' }, ...add }))];
  ringA = { aPos: attr(max, 3), aSun: attr(max, 3), aC1: attr(max, 3), aRing: attr(max, 2) };
  const rg = new THREE.RingGeometry(1.45, 2.5, 160, 1); rg.rotateX(-Math.PI / 2);
  ringMesh = inst(rg, ringA, new THREE.ShaderMaterial({ uniforms: U, vertexShader: S.ringVert, fragmentShader: S.ringFrag, side: THREE.DoubleSide, transparent: true, depthWrite: false }));
  sunA = { aPos: attr(maxSuns, 3), aC1: attr(maxSuns, 3), aStar: attr(maxSuns, 2) };
  sunMeshes = [inst(quad, sunA, new THREE.ShaderMaterial({ uniforms: U, vertexShader: S.starVert, fragmentShader: S.starFrag, defines: { GLOW: '1.02' } })),
    inst(quad, sunA, new THREE.ShaderMaterial({ uniforms: U, vertexShader: S.starVert, fragmentShader: S.starFrag, defines: { GLOW: '9.0' }, ...add }))];
}
const eraGroup = new THREE.Group(); scene.add(eraGroup);
const circle = new THREE.BufferGeometry().setFromPoints([...Array(257)].map((_, i) => new THREE.Vector3(Math.sin(i / 256 * TAU), 0, Math.cos(i / 256 * TAU))));
const eraMat = new THREE.LineBasicMaterial({ color: '#8fa0b8', transparent: true, opacity: 0, depthWrite: false });

// ---------- Group papers into star systems ----------
let papers = [], ORGS = {}, lenses = {}, lens = null, nodes = [], byId = {};
const hashOf = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return ((h >>> 0) % 9973) / 9973; };
const orbit = j => 62 + 50 * Math.sqrt(Math.max(0, j));   // even spacing, however many papers there are
// Each field's own selection, plus up to eight widely used papers that came in through an organization
const fieldPapers = k => { const all = papers.filter(p => p.c === k); return [...all.filter(p => p.core), ...all.filter(p => !p.core && p.r >= 300).sort((a, b) => b.r - a.r).slice(0, 8)]; };
function makeLens(key) {
  let groups;
  if (key === 'field') groups = FIELDS.map(f => ({ id: f.k, name: f.name, papers: fieldPapers(f.k) }));
  else if (key === 'cited') groups = [{ id: 'cited', name: 'Most cited', papers: [...papers].sort((a, b) => b.n - a.n).slice(0, 50) }];
  else if (key === 'used') groups = [{ id: 'used', name: 'Most used now', papers: papers.filter(p => p.r).sort((a, b) => b.r - a.r).slice(0, 50) }];
  else groups = Object.entries(ORGS).filter(([, o]) => o.t === key).map(([id, o]) => ({ id, name: o.n, kind: key === 'co' ? (o.s ? 'Startup' : 'Company') : '', papers: papers.filter(p => p.o.includes(id)).sort((a, b) => b.n - a.n).slice(0, 36) })).sort((a, b) => b.papers.length - a.papers.length);
  const ranked = key === 'cited' || key === 'used', out = { key, systems: [], nodes: [] };
  groups.forEach((g, i) => {
    const a = i * 2.39996 + .6, r = groups.length === 1 ? 0 : 760 * Math.sqrt(i + .55), h = hashOf(g.id);
    const s = { ...g, i, ranked, pos: new THREE.Vector3(Math.sin(a) * r, groups.length === 1 ? 0 : (h - .5) * 260, Math.cos(a) * r), color: SUNS[Math.floor(h * 97) % SUNS.length], h };
    const list = ranked ? g.papers : [...g.papers].sort((a, b) => b.y - a.y || b.n - a.n);
    s.nodes = list.map((p, j) => {
      const q = j * 2.39996 + h * TAU, rad = orbit(j), v = hashOf(p.id), n = key === 'used' ? p.r * 3 : p.n;
      return { p, s, j, rad, seed: v, r: (1.5 + 2.05 * Math.max(0, Math.log10(n + 1) - 1)) * (tall() ? 1.9 : 1), pos: new THREE.Vector3(s.pos.x + Math.sin(q) * rad, s.pos.y + (v - .5) * rad * .13, s.pos.z + Math.cos(q) * rad) };
    });
    s.R = orbit(list.length); s.eras = [];
    if (ranked) for (const n of [10, 25, 50]) { if (list.length >= n) s.eras.push({ r: orbit(n - .5), t: `Top ${n}` }); }
    else { let last = null; list.forEach((p, j) => { const e = p.y >= 2020 ? p.y : Math.floor(p.y / 10) * 10; if (last !== null && e !== last && (s.eras.at(-1)?.r ?? 0) < orbit(j) - 26) s.eras.push({ r: orbit(j - .5), t: p.y >= 2020 ? `${e}` : `${e}s` }); last = e; }); }
    out.systems.push(s); out.nodes.push(...s.nodes);
  });
  out.R = Math.max(260, ...out.systems.map(s => Math.hypot(s.pos.x, s.pos.z) + s.R * .6)); return out;
}
let morph = null;
function setLens(key, instant) {
  const from = new Map(); nodes.forEach(n => { if (!from.has(n.p.id)) from.set(n.p.id, n.at); });
  lens = lenses[key]; nodes = lens.nodes; const rings = nodes.filter(n => n.p.n >= 5000);
  nodes.forEach((n, i) => {
    n.i = i; const f = byKey[n.p.c]; n.from = from.get(n.p.id)?.clone() || n.pos.clone().sub(n.s.pos).multiplyScalar(.05).add(n.s.pos); n.at = instant ? n.pos.clone() : n.from.clone(); n.delay = instant ? 0 : hashOf(n.p.t) * .35;
    A.aData.setXYZW(i, n.r, f.kind, n.seed, visited.has(n.p.id) ? 1 : 0); const v = .82 + n.seed * .36, c = new THREE.Color();
    [A.aC1, A.aC2, A.aC3].forEach((a, k) => { c.copy(f.c[k]).offsetHSL((n.seed - .5) * .045, (hashOf(n.p.t) - .5) * .16, 0).multiplyScalar(v); a.setXYZ(i, c.r, c.g, c.b); }); A.aAtm.setXYZ(i, f.c[3].r, f.c[3].g, f.c[3].b);
    A.aSun.setXYZ(i, n.s.pos.x, n.s.pos.y, n.s.pos.z);
  });
  rings.forEach((n, i) => { n.ring = i; const c = byKey[n.p.c].c[1]; ringA.aSun.setXYZ(i, n.s.pos.x, n.s.pos.y, n.s.pos.z); ringA.aC1.setXYZ(i, c.r, c.g, c.b); ringA.aRing.setXY(i, n.r, n.seed); });
  lens.systems.forEach((s, i) => { sunA.aPos.setXYZ(i, s.pos.x, s.pos.y, s.pos.z); sunA.aC1.setXYZ(i, s.color.r, s.color.g, s.color.b); sunA.aStar.setXY(i, 13 + s.h * 4, s.h); });
  planetMeshes.forEach(m => m.geometry.instanceCount = nodes.length); ringMesh.geometry.instanceCount = rings.length; sunMeshes.forEach(m => m.geometry.instanceCount = lens.systems.length);
  for (const g of [A, ringA, sunA]) for (const k in g) g[k].needsUpdate = true;
  morph = { t: instant || calm ? 1 : 0 }; writePositions();
  document.querySelectorAll('#lenses button').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === key));
}
function writePositions() {
  for (const n of nodes) { const k = ease(clamp(morph.t * 1.35 - n.delay)); n.at.lerpVectors(n.from, n.pos, k); A.aPos.setXYZ(n.i, n.at.x, n.at.y, n.at.z); if (n.ring !== undefined && n.p.n >= 5000) ringA.aPos.setXYZ(n.ring, n.at.x, n.at.y, n.at.z); }
  A.aPos.needsUpdate = ringA.aPos.needsUpdate = true; if (morph.t >= 1) morph = null;
}

// ---------- Camera: map, then system, then planet ----------
const cam = { target: new THREE.Vector3(), dist: 3000, yaw: .5, pitch: .55, sx: 0, sy: 0 }; let flight = null, level = 'map', sys = null, focus = null;
const tall = () => innerWidth / innerHeight < .8;
const near = a => Math.atan2(Math.sin(a - cam.yaw), Math.cos(a - cam.yaw)) + cam.yaw;
function fly(to, done) {
  const d = cam.target.distanceTo(to.target), k = Math.abs(Math.log(cam.dist / to.dist));
  flight = { t: 0, dur: calm ? .01 : clamp(1.3 + k * .28 + d / 2600, 1.3, 3.4), a: { ...cam, target: cam.target.clone() }, b: { ...cam, sx: 0, sy: 0, ...to, yaw: near(to.yaw ?? cam.yaw) }, hop: clamp(d / Math.max(cam.dist, to.dist) * .35, 0, 1.6), done };
}
const setHash = h => history.replaceState(null, '', h ? '#' + h : location.pathname + location.search);
function goMap() {
  level = 'map'; sys = focus = null; closePanels(); refresh(); setHash(lens.key === 'field' ? '' : lens.key);
  if (lens.systems.length === 1) return goSystem(lens.systems[0]);
  fly({ target: new THREE.Vector3(), dist: lens.R * (tall() ? 3.9 : 2.32), pitch: tall() ? .95 : .66, sy: tall() ? .03 : .085 });
}
function goSystem(s, panel) {
  level = 'system'; sys = s; focus = null; $('#card').hidden = true; if (!panel) $('#find').hidden = true; makeEras(s); refresh(); setHash(s.id);
  fly({ target: s.pos.clone(), dist: s.R * (tall() ? 3.9 : 2.5), pitch: tall() ? 1.02 : .5, sy: tall() ? .02 : .04 });
}
function goPaper(p, keep) {
  let n = (keep && sys && level !== 'map' && sys.nodes.find(n => n.p === p)) || nodes.find(n => n.p === p);
  if (!n) { const k = p.core ? 'field' : ORGS[p.o[0]].t; setLens(k); n = nodes.find(n => n.p === p); }
  if (!n) return;
  if (sys !== n.s) makeEras(n.s); sys = n.s; focus = n; level = 'paper'; $('#find').hidden = true; setHash(p.id);
  const a = Math.atan2(n.s.pos.x - n.pos.x, n.s.pos.z - n.pos.z), m = tall();
  fly({ target: n.pos.clone(), dist: n.r * (n.p.n >= 5000 ? 8.4 : 5.6) * (m ? 1.75 : 1), yaw: a + .98 + n.seed * .25, pitch: .16 + n.seed * .12, sx: m ? 0 : .17, sy: m ? .22 : 0 }, () => { if (focus === n) openCard(n); });
  refresh();
}
function makeEras(s) { eraGroup.clear(); eraGroup.position.copy(s.pos); s.eras.forEach(e => { const l = new THREE.Line(circle, eraMat); l.scale.setScalar(e.r); eraGroup.add(l); }); eraMat.opacity = 0; }

// ---------- Input ----------
const cv = $('#scene'), pts = new Map(); let drag = null, hover = null, lastInput = 0;
const zoom = f => { if (flight) return; lastInput = performance.now(); const lo = focus ? focus.r * 2.1 : 40; cam.dist = clamp(cam.dist * f, lo, lens.R * 6);
  if (level === 'paper' && cam.dist > focus.r * 45) goSystem(sys); else if (level === 'system' && cam.dist > sys.R * 6.5 && lens.systems.length > 1) goMap(); };
cv.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(clamp(e.deltaY, -80, 80) * .0022)); }, { passive: false });
cv.addEventListener('pointerdown', e => { try { cv.setPointerCapture(e.pointerId); } catch {} pts.set(e.pointerId, [e.clientX, e.clientY]); drag ||= { id: e.pointerId, x: e.clientX, y: e.clientY, m: 0 }; lastInput = performance.now(); });
cv.addEventListener('pointermove', e => {
  if (!pts.has(e.pointerId)) { if (!touch) { hover = pickNode(e.clientX, e.clientY); cv.classList.toggle('over', !!hover); } return; }
  const b = [...pts.values()].map(a => [...a]); pts.set(e.pointerId, [e.clientX, e.clientY]);
  if (pts.size === 2) { const g = a => Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]); zoom(g(b) / Math.max(1, g([...pts.values()]))); drag && (drag.m = 99); return; }
  if (drag?.id !== e.pointerId) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; drag.m += Math.abs(dx) + Math.abs(dy); lastInput = performance.now();
  if (!flight) { cam.yaw -= dx * .0052; cam.pitch = clamp(cam.pitch + dy * .0042, -1.35, 1.45); }
});
const lift = e => { pts.delete(e.pointerId); if (drag?.id !== e.pointerId) return; const d = drag; drag = null; if (e.type === 'pointerup' && d.m < 8 && !document.body.classList.contains('intro')) { const h = pickNode(e.clientX, e.clientY); if (h) h.p ? goPaper(h.p, true) : goSystem(h); } };
cv.addEventListener('pointerup', lift); cv.addEventListener('pointercancel', lift);
const v = new THREE.Vector3();
function project(pos) { v.copy(pos).project(camera); return v.z > 1 ? null : [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; }
function pickNode(x, y) { const n = nearest(x, y); return n && n.gap <= 4 ? n.hit : pool.find(d => !d.hidden && d.hit && x > d.box[0] - 4 && x < d.box[0] + d.box[2] + 4 && y > d.box[1] - 4 && y < d.box[1] + d.box[3] + 4)?.hit || n?.hit || null; }   // planet, then its title, then the closest planet nearby
function nearest(x, y) {
  let best = null, bd = 1e9; const px = innerHeight / (2 * Math.tan(camera.fov * Math.PI / 360));
  if (level === 'map') { for (const s of lens.systems) { const q = project(s.pos); if (!q) continue; const d = Math.hypot(q[0] - x, q[1] - y), R = Math.max(26, s.R * .75 * px / camera.position.distanceTo(s.pos)); if (d < R && d < bd) { bd = d; best = s; } } return best && { hit: best, gap: 0 }; }
  for (const n of sys?.nodes || []) { const q = project(n.at); if (!q) continue; const c = camera.position.distanceTo(n.at), d = Math.hypot(q[0] - x, q[1] - y) - n.r * px / c; if (d < (touch ? 32 : 26) && d < bd) { bd = d; best = n; } } return best && { hit: best, gap: bd };
}
addEventListener('keydown', e => {
  if (e.key === 'Escape') { if (!$('#log').hidden) return void ($('#log').hidden = true); if (!$('#find').hidden) return void ($('#find').hidden = true); return back(); }
  if (e.target.matches?.('input') || e.metaKey || e.ctrlKey || e.altKey || document.body.classList.contains('intro')) return;
  if (e.key === '/') { e.preventDefault(); openFind(); } if (e.key === 'ArrowRight' && sys) step1(1); if (e.key === 'ArrowLeft' && sys) step1(-1);
});
const step1 = d => { const j = focus ? (focus.j + d + sys.nodes.length) % sys.nodes.length : 0; goPaper(sys.nodes[j].p, true); };
function back() { if (level === 'paper') goSystem(sys); else if (level === 'system' && lens.systems.length > 1) goMap(); }
$('#back').onclick = back;

// ---------- Panels ----------
let toastText = '', toastT = 0; const toast = s => { toastText = s; clearTimeout(toastT); toastT = setTimeout(() => { toastText = ''; hint(); }, 2600); hint(); };
function closePanels() { $('#card').hidden = $('#find').hidden = true; }
const seenIn = l => l.filter(p => visited.has(p.id)).length, stamped = () => FIELDS.filter(f => papers.some(p => p.c === f.k && visited.has(p.id)));
function refresh() {
  const L = LENSES.find(l => l[0] === lens.key)[1];
  $('#whereName').textContent = level === 'map' ? L : sys.name;
  $('#whereSub').textContent = level === 'map' ? { field: 'Each star is a field. Its planets are papers.', uni: 'Each star is a university.', lab: 'Each star is a research lab.', co: 'Each star is a company or startup.' }[lens.key] : lens.key === 'cited' ? 'The 50 most-cited papers here, closest to the star first' : lens.key === 'used' ? 'Ranked by citations received since 2025' : `${sys.kind ? sys.kind + ', ' : ''}${count(sys.papers.length, 'paper')}, newest closest to the star`;
  $('#back').hidden = level === 'map' || (level === 'system' && lens.systems.length === 1); $('#back').setAttribute('aria-label', level === 'paper' ? `Back to ${sys.name}` : 'Back to the map'); hint();
}
function hint() { $('#hint').textContent = toastText || (level === 'map' ? (touch ? 'Tap a star to visit it. Drag to look around.' : 'Click a star to visit it. Drag to look around, scroll to zoom.') : level === 'system' ? (touch ? 'Tap a planet to open the paper. Bigger means more cited.' : 'Click a planet to open the paper. Bigger means more cited.') : ''); }
function openCard(n) {
  const p = n.p, f = byKey[p.c], first = !visited.has(p.id) && !stamped().includes(f); visited.add(p.id); try { localStorage.setItem('ru-visited', JSON.stringify([...visited])); } catch {}
  $('#logCount').textContent = `${stamped().length}/12`; const c = $('#card'); c.hidden = false; c.scrollTop = 0; c.style.setProperty('--field', f.dot);
  c.querySelector('.field').textContent = f.name; c.querySelector('h2').textContent = p.t; c.querySelector('.authors').textContent = p.a; $('#cYear').textContent = p.y; $('#cCites').textContent = p.new ? 'New' : fmt(p.n);
  $('#cRecent').textContent = p.r === undefined ? '–' : fmt(p.r); c.querySelector('.venue').textContent = p.new ? `Posted to arXiv on ${p.d}` : p.v; $('#read').href = p.u;
  $('#orgs').replaceChildren(...p.o.slice(0, 5).map(o => { const b = document.createElement('button'); b.textContent = ORGS[o].n; b.title = `See all papers from ${ORGS[o].n}`; b.onclick = () => openOrg(o); return b; }));
  if (first) toast(stamped().length === 12 ? 'All 12 fields explored' : `${f.name} added to your log`);
}
function openOrg(id) { const k = byKey[id] ? 'field' : ORGS[id].t; if (lens.key !== k) setLens(k); goSystem(lens.systems.find(s => s.id === id)); }
document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => { $('#' + b.dataset.close).hidden = true; });
$('#next').onclick = () => step1(1);
$('#copy').onclick = async () => { try { await navigator.clipboard.writeText(`${location.origin}${location.pathname}#${focus.p.id}`); toast('Link copied'); } catch { toast('Your browser blocked copying'); } };
function row(color, text, small, fn) { const b = document.createElement('button'), i = document.createElement('i'), s = document.createElement('span'), m = document.createElement('small'); i.style.background = color; s.textContent = text; m.textContent = small; b.append(i, s, m); b.onclick = fn; return b; }
function results() {
  const q = $('#q').value.trim().toLowerCase(), box = $('#results'); $('#findTitle').textContent = q ? 'Results' : level === 'map' ? LENSES.find(l => l[0] === lens.key)[1] : sys.name;
  const paper = p => row(byKey[p.c].dot, p.t, p.y, () => goPaper(p, true));
  if (!q) return box.replaceChildren(...(level === 'map' ? lens.systems.map(s => row('#' + s.color.getHexString(), s.name, count(s.papers.length, 'paper'), () => goSystem(s))) : sys.nodes.map(n => paper(n.p))));
  const w = q.split(/\s+/), has = s => w.every(x => s.toLowerCase().includes(x)), out = [];
  for (const f of FIELDS) if (has(f.name)) out.push(row(f.dot, f.name, 'Field', () => openOrg(f.k)));
  for (const [id, o] of Object.entries(ORGS)) if (has(o.n)) out.push(row('#fff', o.n, { uni: 'University', lab: 'Lab', co: o.s ? 'Startup' : 'Company' }[o.t], () => openOrg(id)));
  out.push(...papers.filter(p => has(`${p.t} ${p.a} ${byKey[p.c].name} ${p.o.map(o => ORGS[o].n).join(' ')}`)).sort((a, b) => b.n - a.n).slice(0, 40).map(paper));
  if (!out.length) { const n = document.createElement('p'); n.textContent = 'Nothing matches. Try one word from the title, or an author.'; out.push(n); } box.replaceChildren(...out);
}
function openFind() { $('#card').hidden = true; $('#find').hidden = false; $('#q').value = ''; results(); if (!touch) $('#q').focus(); }
$('#findBtn').onclick = openFind; $('#q').oninput = results;
$('#lenses').append(...LENSES.map(([k, n]) => { const b = document.createElement('button'); b.textContent = n; b.dataset.k = k; b.onclick = () => { if (lens.key !== k) setLens(k); goMap(); b.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' }); }; return b; }));

// ---------- Flight log ----------
function persona() { const b = FIELDS.map(f => [f, papers.filter(p => p.c === f.k && visited.has(p.id)).length]).sort((a, b) => b[1] - a[1]); return !b[0][1] ? 'Awaiting Launch' : stamped().length === 12 ? 'Citizen of the Robotics Universe' : b[0][0].who; }
function drawLog() {
  const g = $('#logCanvas').getContext('2d'), F = '"Instrument Sans", sans-serif'; g.fillStyle = '#050609'; g.fillRect(0, 0, 1200, 675);
  if (snap) { const s = Math.max(1200 / snap.width, 675 / snap.height); g.drawImage(snap, (1200 - snap.width * s) / 2, (675 - snap.height * s) / 2, snap.width * s, snap.height * s); g.fillStyle = '#000000a6'; g.fillRect(0, 0, 1200, 675); }
  g.textAlign = 'left'; g.fillStyle = '#d3cfc7'; g.font = `500 26px ${F}`; g.fillText('Robotics Universe', 64, 84); const who = persona(); let z = 88; do g.font = `500 ${z -= 2}px ${F}`; while (g.measureText(who).width > 1070); g.fillStyle = '#fff'; g.fillText(who, 60, 190);
  const seen = papers.filter(p => visited.has(p.id)); g.font = `400 31px ${F}`; g.fillStyle = '#ece8e1'; g.fillText(`${count(seen.length, 'paper')} explored, with ${fmt(seen.reduce((a, p) => a + p.n, 0))} citations between them`, 64, 248);
  FIELDS.forEach((f, i) => { const x = 64 + (i % 6) * 181, y = 340 + Math.floor(i / 6) * 160, n = papers.filter(p => p.c === f.k && visited.has(p.id)).length, cx = x + 42, r = 34; const q = g.createRadialGradient(cx - 14, y - 14, 2, cx, y, r * 1.15); const hex = c => '#' + c.getHexString(); q.addColorStop(0, n ? hex(f.c[1]) : '#33363d'); q.addColorStop(.55, n ? hex(f.c[0]) : '#1b1d22'); q.addColorStop(1, '#030304'); g.fillStyle = q; g.beginPath(); g.arc(cx, y, r, 0, TAU); g.fill();
    g.fillStyle = n ? '#fff' : '#83868d'; g.font = `500 34px ${F}`; g.fillText(n, x + 90, y + 12); g.font = `400 22px ${F}`; g.fillText(f.short, x + 8, y + 72); });
}
let snap = null;
$('#logBtn').onclick = () => { render(); snap = document.createElement('canvas'); snap.width = cv.width; snap.height = cv.height; snap.getContext('2d').drawImage(cv, 0, 0); drawLog(); $('#log').hidden = false; $('#save').focus(); };
$('#save').onclick = () => $('#logCanvas').toBlob(b => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'robotics-universe-log.png'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); });
$('#post').onclick = () => { const local = /^(localhost|127\.)/.test(location.hostname); open('https://x.com/intent/post?text=' + encodeURIComponent(`I'm a "${persona()}" in the Robotics Universe.\n\n${count(visited.size, 'paper')} explored across ${count(stamped().length, 'field')}. What are you?`) + (local ? '' : '&url=' + encodeURIComponent(location.origin + location.pathname)), '_blank', 'noopener'); };

// ---------- Labels ----------
const pool = []; const tag = i => pool[i] ||= $('#labels').appendChild(Object.assign(document.createElement('div'), { hidden: true }));
const short = t => { t = t.split(/: | [—–] /)[0]; return t.length > 58 ? t.slice(0, 55).replace(/\s\S*$/, '') + '…' : t; };
function placeLabels() {
  const ring = $('#aim'), aim = level === 'system' && !flight && !morph && hover?.at ? project(hover.at) : null; ring.hidden = !aim;
  if (aim) { const R = Math.max(11, hover.r * innerHeight / (2 * Math.tan(camera.fov * Math.PI / 360)) / camera.position.distanceTo(hover.at) + 7); ring.style.cssText = `width:${R * 2}px;height:${R * 2}px;transform:translate(${aim[0] - R}px,${aim[1] - R}px)`; }
  const want = [], px = innerHeight / (2 * Math.tan(camera.fov * Math.PI / 360)), settled = !morph;
  if (level === 'map' && settled) for (const s of lens.systems) want.push({ hit: s, k: s.id, c: 'sys' + (hover === s ? ' hot' : ''), t: s.name, s: (s.kind === 'Startup' ? 'Startup, ' : '') + count(s.papers.length, 'paper'), pos: s.pos, off: Math.max(12, 20 * px / camera.position.distanceTo(s.pos)) });
  else if (sys && settled && !(flight && flight.t < .6)) {
    const top = level === 'system' ? [...sys.nodes].sort((a, b) => b.r - a.r).slice(0, tall() ? 6 : 11) : [], h = hover?.p && hover !== focus ? hover : null; if (h) want.push({ hit: h, k: h.p.id, c: 'hot', t: short(h.p.t), s: `${h.p.y}, ${h.p.new ? 'new on arXiv' : count(h.p.n, 'citation')}`, pos: h.at, off: h.r * px / camera.position.distanceTo(h.at) + 5 });
    for (const n of top) if (n !== h) want.push({ hit: n, k: n.p.id, c: '', t: short(n.p.t), pos: n.at, off: n.r * px / camera.position.distanceTo(n.at) + 4 });
    if (level === 'system') sys.eras.forEach((e, i) => { const a = cam.yaw + .16; want.push({ k: 'e' + i, c: 'era', t: e.t, pos: new THREE.Vector3(sys.pos.x + Math.sin(a) * e.r, sys.pos.y, sys.pos.z + Math.cos(a) * e.r), off: -8 }); });
  }
  const used = []; let i = 0;
  for (const w of want) {
    const q = project(w.pos); if (!q || q[0] < 10 || q[0] > innerWidth - 10 || q[1] < 70 || q[1] > innerHeight - 145) continue; const d = tag(i), key = w.k + w.c + (w.s || '');
    if (d.key !== key) { d.key = key; d.className = w.c; d.textContent = w.t; if (w.s) { const m = document.createElement('small'); m.textContent = w.s; d.append(m); } d.w = 0; } d.hidden = false; if (!d.w) { d.w = d.offsetWidth; d.h = d.offsetHeight; }
    const x = clamp(q[0], d.w / 2 + 8, innerWidth - d.w / 2 - 8), free = y => !used.some(u => Math.abs(u[0] - x) < (u[2] + d.w) / 2 + 8 && y < u[1] + u[3] + 3 && u[1] < y + d.h + 3);
    let y = q[1] + w.off; if (!free(y)) y = q[1] - w.off - d.h; if (!free(y) || y < 66) { d.hidden = true; d.key = ''; continue; }
    used.push([x, y, d.w, d.h]); d.hit = w.hit; d.box = [x - d.w / 2, y, d.w, d.h]; d.style.transform = `translate(${x - d.w / 2}px,${y}px)`; i++;
  }
  for (; i < pool.length; i++) pool[i].hidden = true;
}

// ---------- Loop ----------
let quality = 1, slow = 0, fast = 0;   // lowers resolution on slower machines so motion stays smooth
function pace(ms) { if (ms > 120 || document.hidden) return; if (ms > 24) { fast = 0; if (++slow > 24 && quality > .45) { quality *= .82; slow = 0; resize(); } } else if (slow > 0) slow -= .5; }
function resize(w = innerWidth, h = innerHeight, dpr = clamp(devicePixelRatio, 1.5, touch ? 1.5 : 1.75) * quality) { renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); composer.setPixelRatio(dpr); composer.setSize(w, h); bloom.setSize(w * dpr / 2, h * dpr / 2); camera.aspect = w / h; U.uProj.value = h * dpr / (2 * Math.tan(camera.fov * Math.PI / 360)); farStars.material.uniforms.uDpr.value = dpr * h / 900 + .3; camera.w = w; camera.h = h; }
addEventListener('resize', () => resize()); resize();
function render() {
  const lean = tour && !calm && onHome(), yaw = cam.yaw + (lean ? tour.yaw : 0), pitch = cam.pitch + (lean ? tour.pitch : 0), c = Math.cos(pitch) * cam.dist; camera.position.set(cam.target.x + Math.sin(yaw) * c, cam.target.y + Math.sin(pitch) * cam.dist, cam.target.z + Math.cos(yaw) * c); camera.lookAt(cam.target);
  camera.setViewOffset(camera.w, camera.h, cam.sx * camera.w, cam.sy * camera.h, camera.w, camera.h); camera.near = clamp(cam.dist * .02, .3, 40); camera.updateProjectionMatrix(); camera.updateMatrixWorld(); composer.render();
}
function step(dt, now) {
  if (!calm) U.uTime.value += dt;
  if (morph) { morph.t = Math.min(1, morph.t + dt / 2.2); writePositions(); }
  const home = tour && !calm && onHome(); if (home) tourStep(dt);
  if (flight) {
    const f = flight; f.t = Math.min(1, f.t + dt / f.dur); const k = ease(f.t), a = f.a, b = f.b; cam.target.lerpVectors(a.target, b.target, k); cam.dist = Math.exp(lerp(Math.log(a.dist), Math.log(b.dist), k)) * (1 + f.hop * Math.sin(k * Math.PI));
    for (const q of ['yaw', 'pitch', 'sx', 'sy']) cam[q] = lerp(a[q], b[q], k); if (f.t === 1) { flight = null; f.done?.(); }
  } else if (!home && !calm && !drag && now - lastInput > 2500) cam.yaw += dt * (level === 'paper' ? .012 : .018);
  eraMat.opacity += ((level === 'system' ? .3 : 0) - eraMat.opacity) * Math.min(1, dt * 3); render(); if (!document.body.classList.contains('intro')) placeLabels();
}

// ---------- Homepage: the camera drifts around one real paper, then glides on to the next ----------
const onHome = () => document.body.classList.contains('intro'), mouse = { x: 0, y: 0, yaw: 0, pitch: 0 }; let tour = null;
addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { mouse.x = e.clientX / innerWidth - .5; mouse.y = e.clientY / innerHeight - .5; } });
const stopView = (n, k = 1) => ({ target: n.pos.clone(), dist: n.r * (n.p.n >= 5000 ? 11.8 : 7.4) * (tall() ? 1.4 : 1) * k, yaw: Math.atan2(n.s.pos.x - n.pos.x, n.s.pos.z - n.pos.z) + 1.1, pitch: .13 + n.seed * .1, sx: tall() ? 0 : -.25, sy: tall() ? .235 : .215 });
function startTour(all) {
  const stops = [all.shift()]; while (all.length) { const d = n => n.pos.distanceTo(stops.at(-1).pos); stops.push(all.splice(all.indexOf([...all].sort((a, b) => d(a) - d(b))[0]), 1)[0]); }   // nearest next, so trips stay short
  Object.assign(cam, stopView(stops[0], calm ? 1 : 2.6)); tour = { stops, i: 0, hold: 0, yaw: 0, pitch: 0 };
  $('#passing').onclick = () => { const p = tour.stops[tour.i].p; document.body.classList.remove('intro'); refresh(); goPaper(p); };
  if (calm) return showPassing(true); cam.yaw -= .5; fly(stopView(stops[0])); flight.dur = 4;
}
function showPassing(on) { const n = tour.stops[tour.i], b = $('#passing'); if (on) { b.querySelector('b').textContent = short(n.p.t); b.querySelector('span').textContent = `${n.p.y}, ${count(n.p.n, 'citation')}`; } b.classList.toggle('on', on); b.tabIndex = on ? 0 : -1; }
function tourStep(dt) {
  if (!flight) {
    if (!tour.hold) showPassing(true); tour.hold += dt; cam.yaw += dt * .055; cam.dist *= 1 - dt * .014;
    if (tour.hold > 6) { showPassing(false); tour.hold = 0; tour.i = (tour.i + 1) % tour.stops.length; const n = tour.stops[tour.i], far = cam.target.distanceTo(n.pos); fly(stopView(n)); flight.dur = clamp(2.6 + far / 1100, 2.8, 4.2); }
  }
  // The view leans a little toward the mouse
  const k = Math.min(1, dt * 2.5), y = tour.yaw + (mouse.x * .22 - tour.yaw) * k, p = tour.pitch + (mouse.y * .12 - tour.pitch) * k; tour.yaw = y; tour.pitch = p;
}
let last = performance.now(); const frame = now => { requestAnimationFrame(frame); pace(now - last); const dt = Math.min(.05, (now - last) / 1000); last = now; step(dt, now); };

function fromHash() { const h = decodeURIComponent(location.hash.slice(1)); if (byId[h]) return goPaper(byId[h]), true; if (byKey[h] || ORGS[h]) return openOrg(h), true; if (lenses[h]) return setLens(h), goMap(), true; return false; }
try {
  const [data] = await Promise.all([fetch('space.json').then(r => { if (!r.ok) throw Error(r.status); return r.json(); }), document.fonts.load('500 40px "Instrument Sans"').catch(() => {})]);
  papers = data.papers; ORGS = data.orgs; papers.forEach(p => byId[p.id] = p); LENSES.forEach(([k]) => lenses[k] = makeLens(k));
  makeMeshes(Math.max(...Object.values(lenses).map(l => l.nodes.length)), Math.max(...Object.values(lenses).map(l => l.systems.length))); setLens('field', true);
  const pick = t => nodes.find(n => n.p.t.startsWith(t));
  startTour([nodes.filter(n => n.p.n >= 5000 && byKey[n.p.c].kind === 0)[0], pick('Diffusion policy'), pick('ORB-SLAM: A'), pick('Learning agile and dynamic'), pick('π₀: A'), pick('Safety Barrier Certificates')].filter(Boolean));
  $('#logCount').textContent = `${stamped().length}/12`; $('#tagline').textContent = `Fly through ${fmt(papers.length)} real research papers, by field, university, lab and company.`;
  const b = $('#start'), h = location.hash.slice(1); b.disabled = false; b.textContent = byId[h] ? 'Fly to this paper' : 'Start exploring';
  b.onclick = () => { document.body.classList.remove('intro'); b.blur(); refresh(); if (!fromHash()) { goMap(); flight.b.yaw = near(stopView(tour.stops[0]).yaw); } };
  addEventListener('hashchange', () => { if (!document.body.classList.contains('intro')) fromHash(); });
  requestAnimationFrame(frame);
} catch (e) { console.error(e); $('#tagline').textContent = 'The papers did not load. Refresh the page to try again.'; $('#start').hidden = true; }
if (params.has('debug')) window.__u = { cam, THREE, renderer, camera, resize, render, setLens, goMap, goSystem, goPaper, openOrg, pickNode, project, visited, get lens() { return lens; }, get lenses() { return lenses; }, get level() { return level; }, get flight() { return flight; }, pace, get quality() { return quality; }, run(s) { let n = performance.now(); for (let i = 0; i < s * 30; i++) step(1 / 30, n); } };
