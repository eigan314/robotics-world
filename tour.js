// The 15-second launch tour. Open the site with ?tour to play it on a loop.
// Every frame depends only on the time, so the live tour and the exported video match exactly.
export const LENGTH = 15;
const INK = '#17323a', PAPER = '#fffaf0', HOT = '#e5481d';

export function createTour({ THREE, scene, camera, renderer, bot, botBody, FIELDS, papers, ticks, foams, sun, visited, drawPassport, passCanvas }) {
  const F = Object.fromEntries(FIELDS.map(f => [f.k, f]));
  const lerp = (a, b, k) => a + (b - a) * k, ease = k => k * k * (3 - 2 * k), clamp = k => Math.min(1, Math.max(0, k));
  // A point near an island: `out` units from its center toward home, `side` units to the left as seen from home
  const at = (f, out, side, y) => { const d = Math.hypot(f.x, f.z), ux = -f.x / d, uz = -f.z / d; return new THREE.Vector3(f.x + ux * out - uz * side, y, f.z + uz * out + ux * side); };
  const place = (v, look) => { bot.position.copy(v); bot.rotation.y = Math.atan2(look.x - v.x, look.z - v.z); };
  const orb = papers.find(p => p.t.startsWith('ORB-SLAM:')) || F.slam.papers[0];

  const SHOTS = [
    { end: 3, text: ['I turned robotics', 'papers into a world'], go(k) {
      const e = lerp(96, 52, k), c = lerp(5, -3, k), p = at(F.slam, e, c - 8.5, .4); place(p, at(F.slam, 0, c - 8.5, 0));
      camera.position.copy(at(F.slam, e + 20, c, lerp(10, 8, k))); camera.lookAt(at(F.slam, e - 22, c, 6)); } },
    { end: 5.8, text: ['Every building', 'is a real paper'], tag: orb, go(k) {
      const a = lerp(-.7, .55, k) + Math.atan2(orb.x - orb.f.x, orb.z - orb.f.z), r = lerp(30, 24, k); place(at(F.slam, 60, 0, .4), at(F.slam, 0, 0, 0));
      camera.position.set(orb.x + Math.sin(a) * r, lerp(27, 22, k), orb.z + Math.cos(a) * r); camera.lookAt(orb.x, 17, orb.z); } },
    { end: 8.4, text: ['Taller means', 'more citations'], go(k) {
      const e = lerp(66, 56, k), c = lerp(8, -3, k); place(at(F.hri, e - 13, c - 7, 1.4), at(F.hri, 0, c - 7, 0));
      camera.position.copy(at(F.hri, e + 4, c, 8.5)); camera.lookAt(at(F.hri, 15, c * .5, 7)); } },
    { end: 9.7, text: ['12 fields,', '12 islands'], go(k) { place(at(F.soft, 60, 0, .4), at(F.soft, 0, 0, 0)); camera.position.copy(at(F.soft, lerp(33, 27, k), lerp(-9, 3, k), 21)); camera.lookAt(at(F.soft, 0, 0, 7)); } },
    { end: 11, text: ['12 fields,', '12 islands'], go(k) { place(at(F.legged, 60, 0, .4), at(F.legged, 0, 0, 0)); camera.position.copy(at(F.legged, lerp(27, 24, k), lerp(19, 13, k), 25)); camera.lookAt(at(F.legged, 0, 0, 8)); } },
    { end: 13, wide: true, text: [`${papers.length} papers`, 'to explore'], go(k) {
      const a = lerp(.35, .75, k), r = lerp(150, 330, ease(k)); place(new THREE.Vector3(0, 1.4, 6), new THREE.Vector3(0, 0, -9));
      camera.position.set(Math.sin(a) * r, lerp(75, 165, ease(k)), Math.cos(a) * r); camera.lookAt(0, 5, 0); } },
    { end: LENGTH, wide: true, card: true, go(k) { const a = lerp(.75, .85, k); camera.position.set(Math.sin(a) * 330, 165, Math.cos(a) * 330); camera.lookAt(0, 5, 0); } },
  ];

  function world(t, wide) {
    for (const k of ticks) k.tick(t + k.f.i);
    foams.forEach((f, i) => { f.scale.setScalar(1 + Math.sin(t * .9 + i) * .012); f.material.opacity = .32 + Math.sin(t * .9 + i) * .12; });
    botBody.position.y = Math.sin(t * 4) * .13;
    scene.fog.near = wide ? 330 : 130; scene.fog.far = wide ? 900 : 430;
    const c = camera.position;
    for (const f of FIELDS) f.label.material.opacity = clamp((Math.hypot(c.x - f.x, c.z - f.z) - 62) / 14);
  }
  const lightAt = (x, z, wide) => { const s = sun.shadow.camera, r = wide ? 290 : 75; if (s.right !== r) { s.left = s.bottom = -r; s.right = s.top = r; s.far = wide ? 700 : 260; s.updateProjectionMatrix(); } const m = wide ? 3 : 1; sun.position.set(x + 60 * m, 110 * m, z + 45 * m); sun.target.position.set(x, 0, z); };

  // Captions sit on solid blocks so they stay readable in a small, muted feed
  function blocks(g, lines, x, bottom, size, fill, ink) {
    g.font = `800 ${size}px Unbounded, sans-serif`; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    const h = size * 1.42; lines.forEach((s, i) => { const y = bottom - (lines.length - i) * h; g.fillStyle = fill; g.fillRect(x, y, g.measureText(s).width + size * .8, h + 1); g.fillStyle = ink; g.fillText(s, x + size * .4, y + size * 1.06); });
  }
  let cardReady = false;
  function sampleCard() {   // an example passport for the end card; never saved
    if (cardReady) return; cardReady = true; visited.clear();
    [['legged', 9], ['vla', 6], ['learning', 5], ['slam', 4], ['manip', 3], ['drones', 2], ['soft', 2], ['hri', 1]].forEach(([k, n]) => F[k].papers.slice(0, n).forEach(p => visited.add(p.id)));
    drawPassport();
  }
  function overlay(g, w, h, shot, k, into) {
    const u = Math.min(w, h * 16 / 9) / 1920;
    if (shot.tag) {
      const v = new THREE.Vector3(shot.tag.x, shot.tag.h + 5.5, shot.tag.z).project(camera), x = (v.x + 1) / 2 * w, y = (1 - v.y) / 2 * h, a = shot.tag.t.split(':')[0], b = `${shot.tag.n.toLocaleString('en-US')} citations`;
      g.font = `700 ${44 * u}px Figtree, sans-serif`; const bw = Math.max(g.measureText(a).width, g.measureText(b).width) + 56 * u;
      g.fillStyle = INK; g.beginPath(); g.roundRect(x - bw / 2, y - 134 * u, bw, 126 * u, 14 * u); g.fill();
      g.textAlign = 'center'; g.fillStyle = PAPER; g.fillText(a, x, y - 82 * u); g.fillStyle = '#ffb08f'; g.fillText(b, x, y - 30 * u);
    }
    if (shot.card) {
      sampleCard(); const p = ease(clamp(into / .45)), cw = 1010 * u, ch = cw * 675 / 1200, x = (w - cw) / 2, y = h * .285 + (1 - p) * h;
      blocks(g, ['Which roboticist are you?'], (w - 1530 * u) / 2, h * .2, 88 * u, HOT, '#fff');
      g.fillStyle = PAPER; g.beginPath(); g.roundRect(x - 16 * u, y - 16 * u, cw + 32 * u, ch + 32 * u, 26 * u); g.fill(); g.drawImage(passCanvas, x, y, cw, ch);
    } else blocks(g, shot.text, 80 * u, h - 80 * u, 92 * u, PAPER, INK);
  }
  function draw(g, w, h, t) {
    const i = SHOTS.findIndex(s => t < s.end), shot = SHOTS[i < 0 ? SHOTS.length - 1 : i], from = i > 0 ? SHOTS[i - 1].end : i < 0 ? SHOTS.at(-2).end : 0;
    const k = clamp((t - from) / (shot.end - from)); camera.aspect = w / h; camera.updateProjectionMatrix(); shot.go(k);
    world(t, shot.wide); shot.wide ? lightAt(0, 0, true) : lightAt(...(shot.tag ? [shot.tag.x, shot.tag.z] : [camera.position.x * .6 + bot.position.x * .4, camera.position.z * .6 + bot.position.z * .4]));
    renderer.render(scene, camera); g.clearRect(0, 0, w, h); return () => overlay(g, w, h, shot, k, t - from);
  }
  // Link preview image: big title over the whole world
  function preview(g, w, h) {
    camera.aspect = w / h; camera.updateProjectionMatrix(); place(new THREE.Vector3(0, 1.4, 6), new THREE.Vector3(0, 0, -9));
    camera.position.set(Math.sin(.12) * 262, 96, Math.cos(.12) * 262); camera.lookAt(0, 38, 0);
    world(2, true); FIELDS.forEach(f => f.label.material.opacity = 0); lightAt(0, 0, true); renderer.render(scene, camera);
    g.drawImage(renderer.domElement, 0, 0, w, h); g.fillStyle = INK; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    let s = 150; do g.font = `800 ${s -= 2}px Unbounded, sans-serif`; while (g.measureText('Robotics World').width > w * .9);
    g.fillText('Robotics World', w / 2, 142); g.font = '700 38px Figtree, sans-serif'; g.fillText(`${papers.length} real papers. 12 islands. One small robot.`, w / 2, 204);
  }
  function play() {
    document.body.className = 'touring';
    const c = document.createElement('canvas'), g = c.getContext('2d'); c.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none'; document.body.append(c);
    const t0 = performance.now(); requestAnimationFrame(function loop(now) {
      requestAnimationFrame(loop); const r = renderer.getPixelRatio(), w = innerWidth * r, h = innerHeight * r; if (c.width !== Math.round(w) || c.height !== Math.round(h)) { c.width = w; c.height = h; }
      draw(g, c.width, c.height, Math.max(0, now - t0) / 1000 % LENGTH)();
    });
  }
  return { draw, preview, play };
}
