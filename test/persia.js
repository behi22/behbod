// The Shahnameh pieces in a browser:  LOFT_URL=http://127.0.0.1:8815 node test/persia.js [outdir]
const fs = require('fs'), path = require('path');
const pw = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const { launch } = require('./quiet');
const BASE = process.env.LOFT_URL || 'http://127.0.0.1:8810';
const OUT = process.argv[2] || 'test-output/persia';
fs.mkdirSync(OUT, { recursive: true });
const b2t = (x, y, z) => ({ x, y: z, z: -y });
let fails = 0;
const check = (name, ok, detail = '') => { if (!ok) fails++; console.log(`${name}${detail ? ' ' + detail : ''} ${ok ? 'PASS' : 'FAIL'}`); };
const DESK = { viewport: { width: 1280, height: 800 } };
const UPRIGHT = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const SIDEWAYS = { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true };
const OUTSIDE = /youtube|google|gstatic|ytimg|ggpht|doubleclick|open-meteo/;

function watch(p, errs, got) {
  p.on('pageerror', e => errs.push(e.message));
  p.on('response', r => { if (/\/src\/persia\/|\/assets\/feasts\//.test(r.url())) got.push(r.url().split(/\/src\/persia\/|\/assets\//)[1]); if (r.status() >= 400 && !OUTSIDE.test(r.url())) errs.push(`http ${r.status()} ${r.url().slice(0, 140)}`); });
  p.on('requestfailed', r => { if (!OUTSIDE.test(r.url()) && !/run\.mp3|\.mp4/.test(r.url())) errs.push(`failed ${r.url().slice(0, 140)}`); });
  p.on('console', m => {
    if (m.type() === 'error' && !/favicon/.test(m.text()) && !OUTSIDE.test(m.location()?.url || '')) errs.push(m.text().slice(0, 200));
    if (m.type() === 'warning' && /\[(loft|range)\]/.test(m.text())) errs.push(m.text().slice(0, 200));
  });
}
// `answer`: what becomes of the request for the holiday's table, when not the file itself.
async function enter(b, opts, query = '', answer = null) {
  const p = await b.newPage(opts), errs = [], got = [];
  watch(p, errs, got);
  if (answer) await p.route('**/assets/feasts/yalda.glb', answer);
  await p.goto(`${BASE}/?auto&q=${opts.isMobile ? 'medium' : 'high'}${query}`);
  await p.waitForFunction(() => window.__loft && window.__persia && window.__loft.renderer.info.render.calls > 0, null, { timeout: 120000 });
  return { p, errs, got };
}
async function open(...how) {
  const { p, errs, got } = await enter(...how);
  await p.evaluate(() => Promise.race([__persia.tableReady, new Promise((_, no) => setTimeout(() => no(new Error('the coffee table was never settled')), 60000))]));
  await p.waitForTimeout(800);
  return { p, errs, got };
}
// Stand on a spot (Blender axes) and let the page notice.
async function standAt(p, at) {
  await p.evaluate(v => { __loft.pos.set(v.x, v.y + 0.05, v.z); }, b2t(...at));
  await p.waitForTimeout(450);
}
const toast = p => p.evaluate(() => document.getElementById('toast').textContent);
// Rays at the haft-sin's mirror from the south, which it faces, and from the window behind it, beside the leg it leans on:
// how far from where each was aimed is the first thing it meets.
async function mirrorBothWays() {
  const THREE = await import('three'), solid = [];
  __persia.table.group.traverse(o => { if (/^feast_(items|small)$/.test(o.material?.name)) solid.push(o); });
  return [[4.5, 0.25, -9.6], [4.54, 0.2, -11.7]].map(e => { const from = new THREE.Vector3(...e), at = new THREE.Vector3(e[0], 0.13, -10.94); return new THREE.Raycaster(from, at.clone().sub(from).normalize()).intersectObjects(solid)[0]?.point.distanceTo(at) ?? null; });
}
// What a ray straight down on the coffee table's books, and on its bowl, meets first in the baked lounge.
async function onTable() {
  const THREE = await import('three'), lounge = __loft.scene.getObjectByName('lounge_baked');
  return [[4.54, 10.26], [4.48, 10.69]].map(([x, y]) => +new THREE.Raycaster(new THREE.Vector3(x, 0.5, -y), new THREE.Vector3(0, -1, 0)).intersectObject(lounge)[0].point.y.toFixed(3));
}
// How bright the cloth is (the page's own picture of it), its candles left out of it, and of the sofa beside the table.
async function brightness() {
  const L = __loft, THREE = await import('three'), r = L.renderer, c = new THREE.PerspectiveCamera(20, 1, 0.05, 50);
  const target = new THREE.WebGLRenderTarget(32, 32), was = r.getRenderTarget(), px = new Uint8Array(32 * 32 * 4);
  const of = (eye, at) => {
    c.position.set(...eye); c.lookAt(...at); c.updateMatrixWorld();
    r.setRenderTarget(target); r.render(L.scene, c); r.readRenderTargetPixels(target, 0, 0, 32, 32, px); r.setRenderTarget(was);
    return px.reduce((s, v, i) => (i % 4 < 3 ? s + v : s), 0) / (32 * 32 * 3);
  };
  const out = { cloth: of([5.4, 0.6, -10.5], [4.82, -0.12, -10.5]), sofa: of([5.95, 1.2, -10.5], [6.05, -0.2, -10.5]) };
  target.dispose();
  return out;
}
// Ninety places an eye can be, round the coffee table and close over it, and what it looks at, from the table's middle.
const EYES = Array.from({ length: 90 }, (_, i) => {
  const near = i % 2, high = 0.06 + 1.2 * ((i * 0.618) % 1), a = i * 2.39996, d = near ? 0.4 : 0.9 + (i % 3) * 0.3;
  const to = near ? [0.24 * Math.sin(i * 1.7), 0.05, 0.42 * Math.cos(i * 2.3)] : [0, 0, 0];
  return [[Math.cos(high) * Math.sin(a), Math.sin(high), Math.cos(high) * Math.cos(a)].map((q, k) => q * d + to[k]), to];
});
// From each of them: the largest patch, in square millimetres, where a thing shows its back, and
// the largest patch of cloth that lies inside a thing. Undersides nobody can see are left out of the file, so from straight
// below such a patch the thing shows its back; an eye meets it only through a hole. The page draws no backs, so one right
// before its own front (a leaf is two sheets a tenth of a millimetre apart) is no hole.
async function holes(eyes) {
  const THREE = await import('three'), r = __loft.renderer, scene = new THREE.Scene(), W = 480, H = 360, at = new THREE.Vector3(4.5, -0.03, -10.5);
  scene.background = new THREE.Color(0, 0, 0);
  const parts = {}, copy = (o, m, to) => { const c = new THREE.Mesh(o.geometry, m); c.matrixAutoUpdate = false; c.matrix.copy(o.matrixWorld); c.frustumCulled = false; to.add(c); };
  __persia.table.group.traverse(o => { const kind = /^feast_(cloth|items|small)$/.exec(o.material?.name)?.[1]; if (kind) parts[kind] = o; });
  // Straight up from the lowest foot on the cloth (a fold of it may stand higher): does the first thing met show its back?
  const cloth = new THREE.Box3().setFromObject(parts.items).min.y - 0.0005, below = new THREE.Scene(), up = new THREE.OrthographicCamera(-0.4, 0.4, 0.7, -0.7, 0, 1), plan = new THREE.WebGLRenderTarget(640, 1120, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  const flat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'void main() { gl_FragColor = vec4(gl_FrontFacing ? 0.0 : 1.0, 0.0, 0.0, 1.0); }' });
  copy(parts.items, flat, below); copy(parts.small, flat, below);
  up.position.set(at.x, cloth, at.z); up.up.set(0, 0, 1); up.lookAt(at.x, cloth + 1, at.z); up.updateMatrixWorld();
  const front = new THREE.WebGLRenderTarget(W, H, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  const fronts = new THREE.ShaderMaterial({ vertexShader: 'varying float vFar; void main() { vec4 p = modelViewMatrix * vec4(position, 1.0); vFar = -p.z; gl_Position = projectionMatrix * p; }', fragmentShader: 'varying float vFar; void main() { gl_FragColor = vec4(vFar, 0.0, 0.0, 1.0); }' });
  for (const kind in parts) copy(parts[kind], new THREE.ShaderMaterial({ side: THREE.DoubleSide,
    uniforms: { front: { value: front.texture }, plan: { value: plan.texture }, toPlan: { value: new THREE.Matrix4().multiplyMatrices(up.projectionMatrix, up.matrixWorldInverse) } },
    vertexShader: 'uniform mat4 toPlan; varying float vFar; varying vec4 vPlan; void main() { vec4 w = modelMatrix * vec4(position, 1.0), p = viewMatrix * w; vFar = -p.z; vPlan = toPlan * w; gl_Position = projectionMatrix * p; }',
    fragmentShader: `uniform sampler2D front, plan; varying float vFar; varying vec4 vPlan; void main() { float shown = texture2D(front, gl_FragCoord.xy / vec2(${W}.0, ${H}.0)).r, mark = gl_FrontFacing || (shown > 0.0 && shown - vFar < 0.001) ? 0.0 : 1.0; ${kind === 'cloth' ? 'if (gl_FrontFacing && vPlan.z < -0.99 && texture2D(plan, vPlan.xy * 0.5 + 0.5).r > 0.5) mark = 2.0;' : ''} gl_FragColor = vec4(mark, 0.0, vFar, 1.0); }` }), scene);
  const target = new THREE.WebGLRenderTarget(W, H, { type: THREE.FloatType }), px = new Float32Array(W * H * 4), was = r.getRenderTarget(), cam = new THREE.PerspectiveCamera(40, W / H, 0.02, 10);
  const k = H / 2 / Math.tan(20 * Math.PI / 180), worst = { views: 0, back: { mm2: 0 }, inside: { mm2: 0 } };
  r.setRenderTarget(plan); r.render(below, up);
  for (const [i, [from, to]] of eyes.entries()) {
    cam.position.fromArray(from).add(at); cam.lookAt(at.clone().add(new THREE.Vector3(...to))); cam.updateMatrixWorld();
    scene.overrideMaterial = fronts; r.setRenderTarget(front); r.render(scene, cam); scene.overrideMaterial = null;
    r.setRenderTarget(target); r.render(scene, cam); r.readRenderTargetPixels(target, 0, 0, W, H, px);
    let backs = 0, drawn = 0;
    for (let o = 0; o < px.length; o += 4) if (px[o + 2]) { drawn++; backs += px[o] === 1; }
    // An eye that landed inside the watermelon.
    if (backs > drawn * 0.06) continue;
    worst.views++;
    for (const [what, is] of [['back', o => px[o] === 1], ['inside', o => px[o] === 2]]) {
      // Only a spot marked all round it: along an edge a thin line of backs shows on whole things too.
      const seen = new Uint8Array(W * H), full = c => { const x = c % W; if (!x || x === W - 1 || c < W || c >= W * (H - 1)) return false; for (const dy of [-W, 0, W]) for (const dx of [-1, 0, 1]) if (!is(4 * (c + dy + dx))) return false; return true; };
      for (let s = 0; s < W * H; s++) {
        if (seen[s] || !full(s)) continue;
        const todo = [s]; let mm2 = 0; seen[s] = 1;
        while (todo.length) {
          const c = todo.pop(), x = c % W; mm2 += (px[4 * c + 2] / k * 1000) ** 2;
          for (const n of [x ? c - 1 : -1, x < W - 1 ? c + 1 : -1, c - W, c + W]) if (n >= 0 && n < W * H && !seen[n] && full(n)) { seen[n] = 1; todo.push(n); }
        }
        if (mm2 > worst[what].mm2) { const f = px[4 * s + 2], v = new THREE.Vector3(((s % W) + 0.5 - W / 2) / k * f, (Math.floor(s / W) + 0.5 - H / 2) / k * f, -f).applyMatrix4(cam.matrixWorld).sub(at); worst[what] = { mm2: +mm2.toFixed(1), at: [v.x, -v.z, v.y].map(q => +q.toFixed(3)).join(), eye: i }; }
      }
    }
  }
  r.setRenderTarget(was); target.dispose(); front.dispose(); plan.dispose(); flat.dispose(); fronts.dispose(); scene.traverse(o => o.material?.dispose());
  return worst;
}
// From each of them, every joined piece of whatever is laid on the coffee table: how many are seen, and the largest view, in
// square millimetres, of one that carries no light of the room. A rod whose only corners are sunk in other things leaves the
// bake like that, black from end to end.
async function unlit(eyes) {
  const THREE = await import('three'), r = __loft.renderer, scene = new THREE.Scene(), W = 480, H = 360, at = new THREE.Vector3(4.5, -0.03, -10.5), v = new THREE.Vector3(), pieces = [null];
  scene.background = new THREE.Color(0, 0, 0);
  __persia.group.traverse(o => {
    const kind = /^feast_(cloth|items|small|fish)$/.exec(o.material?.name)?.[1];
    if (!kind) return;
    const { attributes, index } = o.geometry, n = attributes.position.count, spots = new Map(), spot = new Int32Array(n), whole = new THREE.BufferGeometry(), piece = new Float32Array(n);
    const place = i => v.fromBufferAttribute(attributes.position, i).applyMatrix4(o.matrixWorld);
    for (let i = 0; i < n; i++) { const k = place(i).toArray().map(q => Math.round(q * 20000)).join(); if (!spots.has(k)) spots.set(k, spots.size); spot[i] = spots.get(k); }
    const up = Int32Array.from({ length: spots.size }, (_, i) => i), top = x => { while (up[x] !== x) x = up[x] = up[up[x]]; return x; };
    for (let i = 0; i < index.count; i++) up[top(spot[index.array[i]])] = top(spot[index.array[i - i % 3]]);
    const number = new Map();
    for (let i = 0; i < n; i++) { const t = top(spot[i]); if (!number.has(t)) { number.set(t, pieces.length); pieces.push({ kind, seen: 0, dark: 0, most: 0, box: new THREE.Box3() }); } piece[i] = number.get(t); pieces[piece[i]].box.expandByPoint(place(i).sub(at)); }
    for (const k in attributes) whole.setAttribute(k, attributes[k]);
    whole.setAttribute('piece', new THREE.BufferAttribute(piece, 1)).setIndex(index);
    const drawn = kind === 'cloth' || kind === 'items';
    const m = new THREE.Mesh(whole, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { light: { value: drawn ? r.properties.get(o.material).uniforms.uLight.value : null } },
      vertexShader: `${drawn ? '' : 'attribute vec4 _light;'} attribute float piece; varying float vFar, vPiece; varying vec3 vLit; void main() { vPiece = piece; vLit = ${drawn ? 'vec3(uv, 0.0)' : '_light.rgb'}; vec4 p = modelViewMatrix * vec4(position, 1.0); vFar = -p.z; gl_Position = projectionMatrix * p; }`,
      // The baked picture and the corners' own bytes hold light the same way: x / (1 + x), coded as the eye sees.
      fragmentShader: `uniform sampler2D light; varying float vFar, vPiece; varying vec3 vLit; void main() { vec3 l = ${drawn ? 'textureLod(light, vLit.xy, 0.0).rgb' : 'mix(vLit / 12.92, pow((vLit + 0.055) / 1.055, vec3(2.4)), step(0.04045, vLit))'}; gl_FragColor = vec4(gl_FrontFacing ? floor(vPiece + 0.5) : 0.0, max(l.r, max(l.g, l.b)), vFar, 1.0); }` }));
    m.matrixAutoUpdate = false; m.matrix.copy(o.matrixWorld); m.frustumCulled = false; scene.add(m);
  });
  const target = new THREE.WebGLRenderTarget(W, H, { type: THREE.FloatType }), px = new Float32Array(W * H * 4), was = r.getRenderTarget(), cam = new THREE.PerspectiveCamera(40, W / H, 0.02, 10), k = H / 2 / Math.tan(20 * Math.PI / 180);
  for (const [from, to] of eyes) {
    cam.position.fromArray(from).add(at); cam.lookAt(at.clone().add(new THREE.Vector3(...to))); cam.updateMatrixWorld();
    r.setRenderTarget(target); r.render(scene, cam); r.readRenderTargetPixels(target, 0, 0, W, H, px);
    const here = new Map();
    for (let o = 0; o < px.length; o += 4) if (px[o]) { const mm2 = (px[o + 2] / k * 1000) ** 2, p = pieces[px[o]]; p.seen += mm2; if (px[o + 1] < 0.01) { p.dark += mm2; here.set(p, (here.get(p) || 0) + mm2); } }
    for (const [p, mm2] of here) p.most = Math.max(p.most, mm2);
  }
  r.setRenderTarget(was); target.dispose(); scene.traverse(o => o.material?.dispose());
  const black = pieces.filter(p => p?.seen && p.dark > 0.9 * p.seen).sort((a, b) => b.most - a.most), { min, max } = black[0]?.box || {};
  return { seen: pieces.filter(p => p?.seen).length, black: black.length, mm2: +(black[0]?.most || 0).toFixed(1), kind: black[0]?.kind, from: min && [min.x, -max.z, min.y].map(q => +q.toFixed(3)).join(), to: max && [max.x, -min.z, max.y].map(q => +q.toFixed(3)).join() };
}
const shot = async (p, name, eye, at, w = 960, h = 600) => {
  const url = await p.evaluate(async ([e, a, w, h]) => {
    const L = __loft, c = L.camera.clone(), r = L.renderer, THREE = await import('three');
    c.position.set(e.x, e.y, e.z); c.lookAt(a.x, a.y, a.z); c.fov = 55; c.aspect = w / h; c.near = 0.02; c.updateProjectionMatrix();
    const pr = r.getPixelRatio(), size = r.getSize(new THREE.Vector2());
    r.setPixelRatio(1); r.setSize(w, h, false);
    const vis = L.me.root.visible; L.me.root.visible = false;
    r.render(L.scene, c);
    const out = r.domElement.toDataURL('image/png');
    L.me.root.visible = vis; r.setPixelRatio(pr); r.setSize(size.x, size.y, false);
    return out;
  }, [b2t(...eye), b2t(...at), w, h]);
  fs.writeFileSync(path.join(OUT, name + '.png'), Buffer.from(url.split(',')[1], 'base64'));
};

(async () => {
  const P = await import('../web/src/pure/persia.js');
  const { CHARM } = await import('../web/src/pure/smith.js');
  const today = P.feastAt(new Date());
  const b = await launch(pw.chromium, { channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
  try {
    // ---------- a computer, today ----------
    {
      const { p, errs, got } = await open(b, DESK);
      const cost = await p.evaluate(async () => {
        await new Promise(r => setTimeout(r, 2600));
        const g = __persia.group, out = { meshes: 0, tris: 0, textures: [] };
        // The holiday table, when it is out, has its own check below.
        await __persia.tableReady; __persia.table?.group.removeFromParent();
        g.traverse(o => { if (o.isMesh) { out.meshes++; const pos = o.geometry.attributes.position; out.tris += (o.geometry.index ? o.geometry.index.count : pos.count) / 3; if (o.material.map) out.textures.push(`${o.material.map.image.width}x${o.material.map.image.height}`); } });
        if (__persia.table) g.add(__persia.table.group);
        out.feast = __persia.feast; out.painted = __persia.mini.painted;
        out.picture = __persia.mini.picture.material.map.image.width;
        out.colliders = __loft.meta.colliders.filter(c => c.name === 'persia_shelf').length;
        return out;
      });
      console.log(`cost: ${cost.meshes} meshes, ${Math.round(cost.tris)} triangles, textures ${cost.textures.join(' ')}; files ${got.join(' ')}`);
      check('the pieces are in the house, cheaply', cost.meshes <= 10 && cost.tris < 30000, `${cost.meshes} meshes, ${Math.round(cost.tris)} triangles`);
      check('the painting is painted soon after the house is up, at 768 px across', cost.painted && cost.picture === 768, `${cost.picture}`);
      check('the shelf stands in the walls and the walk grid', cost.colliders === 1);
      check(`no holiday table today unless it is one (${today || 'none'})`, cost.feast === today && got.some(f => f.startsWith('feasts')) === !!today, `${cost.feast}; fetched: ${got.filter(f => f.startsWith('feasts')).join(', ') || 'nothing of it'}`);
      // Each spot: the prompt names it, E answers with its card.
      for (const s of P.SPOTS) {
        await standAt(p, s.at);
        const near = await p.evaluate(() => [__loft.near, document.getElementById('prompt').textContent]);
        check(`${s.id}: standing there, E is offered`, near[0] === s.id && near[1].includes(s.label), near.join(' | '));
        const lines = P.SAYS[s.id];
        for (let k = 0; k < lines.length; k++) {
          await p.keyboard.press('KeyE');
          await p.waitForTimeout(200);
          const t = await toast(p);
          check(`${s.id}: E says line ${k + 1}`, t === lines[k], t.slice(0, 60));
        }
      }
      // The shelf: walking straight at it stops in front of it, and a click on its corner leads only up to it.
      await standAt(p, [10.75, 1.4, 0]);
      await p.evaluate(() => { __loft.yaw = Math.PI; __loft.keys.add('KeyW'); });
      await p.waitForTimeout(2500);
      const walked = await p.evaluate(() => { __loft.keys.delete('KeyW'); return -__loft.pos.z; });
      await standAt(p, [10.75, 1.4, 0]);
      await p.evaluate(() => __loft.walkTo(10.75, 0.12, 0));
      await p.waitForTimeout(3500);
      const led = await p.evaluate(() => -__loft.pos.z);
      check('nobody walks into the shelf', walked > P.PLACES.shelf.max[1] + 0.1 && walked < 0.9 && led > P.PLACES.shelf.max[1] + 0.1, `walking stopped at y ${walked.toFixed(2)}, a click at ${led.toFixed(2)}`);
      await shot(p, 'simorgh-lounge', [7.5, 7.4, 2.2], [0.4, 6.6, 4.9]);
      await shot(p, 'simorgh-mezz', [3.6, 6.4, 5.0], [0.1, 6.0, 5.1]);
      await shot(p, 'shelf', [10.1, 1.6, 1.45], [10.75, 0.15, 1.05]);
      await shot(p, 'painting', [5.1, 1.5, 4.55], [5.1, 0.0, 4.5]);
      // Frame cost in the lounge, the pieces shown and hidden.
      await standAt(p, [3.0, 6.6, 0]);
      const frames = await p.evaluate(async () => {
        const L = __loft, g = __persia.group, ms = async () => { const t = []; let l = performance.now(); for (let i = 0; i < 90; i++) { await new Promise(r => requestAnimationFrame(r)); const n = performance.now(); t.push(n - l); l = n; } t.sort((a, b) => a - b); return +t[45].toFixed(2); };
        g.visible = false; await ms(); const off = await ms(), offCalls = L.renderer.info.render.calls;
        g.visible = true; await ms(); const on = await ms(), onCalls = L.renderer.info.render.calls;
        return { off, on, offCalls, onCalls };
      });
      console.log(`frame (median, looking at the stairs): ${frames.off} ms without, ${frames.on} ms with; draw calls ${frames.offCalls} without, ${frames.onCalls} with`);
      check('no error on a computer', errs.length === 0, errs.slice(0, 3).join(' | '));
      await p.close();
    }
    // ---------- the two holidays, previewed ----------
    for (const [h, feast] of [['nowruz', 'haftsin'], ['sizdah', 'haftsin'], ['yalda', 'yalda'], ['halloween', null]]) {
      const { p, errs, got } = await open(b, DESK, `&holiday=${h}`);
      const t = await p.evaluate(async () => {
        const t = await __persia.tableReady;
        if (!t) return null;
        let meshes = 0, tris = 0;
        t.group.traverse(o => { if (o.isMesh || o.isSprite) meshes++; if (o.isMesh) tris += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3; });
        return { id: t.id, meshes, tris: Math.round(tris) };
      });
      check(`?holiday=${h}: ${feast || 'no table'}`, (t?.id ?? null) === feast && got.some(f => f.startsWith('feasts/')) === !!feast, JSON.stringify(t));
      const stood = await p.evaluate(onTable);
      check(`?holiday=${h}: the coffee table's books and bowl are ${feast ? 'put away' : 'on it'}`, feast ? stood.every(y => y < -0.028) : stood.every(y => y > -0.02), stood.join(', '));
      if (feast) {
        check(`?holiday=${h}: the table is cheap enough`, t.meshes <= 16 && t.tris < (feast === 'haftsin' ? 165000 : 130000), `${t.meshes} things drawn, ${t.tris} triangles`);
        const gaps = await p.evaluate(holes, EYES);
        check(`?holiday=${h}: no hole in anything on the table, from ${gaps.views} places`, gaps.views > 75 && gaps.back.mm2 < 6 && gaps.inside.mm2 < 6, JSON.stringify(gaps));
        const black = await p.evaluate(unlit, EYES);
        check(`?holiday=${h}: nothing on the table is black all over, of ${black.seen} pieces seen`, black.seen > 20 && black.mm2 < 6, JSON.stringify(black));
        const spot = P.FEAST_SPOTS[feast];
        await standAt(p, spot.at);
        await p.keyboard.press('KeyE');
        await p.waitForTimeout(200);
        check(`?holiday=${h}: E at the table says what it is`, (await toast(p)) === P.SAYS[feast][0]);
        const moves = await p.evaluate(async () => {
          const t = __persia.table, f = t.group.getObjectByName('feast_fish'), fl = t.group.getObjectByName('feast_flames');
          const now = () => [f?.children[0].position.x, fl.children[0].scale.y], a = now();
          await new Promise(r => setTimeout(r, 300));
          return [a, now()];
        });
        check(`?holiday=${h}: the candles flicker${feast === 'haftsin' ? ' and the goldfish swim' : ''}`, moves[0][1] !== moves[1][1] && (feast !== 'haftsin' || moves[0][0] !== moves[1][0]), JSON.stringify(moves));
        if (feast === 'haftsin') {
          const [face, back] = await p.evaluate(mirrorBothWays);
          check(`?holiday=${h}: the mirror has a face and a back, not a hole`, face !== null && face < 0.05 && back !== null && back < 0.09, `met ${face?.toFixed(3)} and ${back?.toFixed(3)} m from its middle`);
          // Over ten minutes of swimming, no fish comes near the glass or out of the water.
          const swim = await p.evaluate(() => { const t = __persia.table, f = t.group.getObjectByName('feast_fish'); let far = 0, high = -1, low = 1; for (let s = 0; s < 600; s += 0.25) { t.tick(0.25, s); for (const c of f.children) { far = Math.max(far, Math.hypot(c.position.x, c.position.z)); high = Math.max(high, c.position.y); low = Math.min(low, c.position.y); } } return { fish: f.children.length, far, high, low }; });
          check(`?holiday=${h}: two goldfish, always in the water and off the glass`, swim.fish === 2 && swim.far < 0.043 && swim.high < 0.012 && swim.low > -0.034, JSON.stringify(swim));
        }
        await shot(p, `table-${h}`, [5.4, 10.2, 0.75], [4.45, 10.5, -0.05]);
        // The lamps off: the cloth goes down as far as the house's own baked things do.
        const lit = await p.evaluate(brightness);
        await p.evaluate(() => { __lights.set(false); });
        await p.waitForTimeout(2500);
        const dark = await p.evaluate(brightness);
        const share = o => dark[o] / lit[o];
        check(`?holiday=${h}: with the lamps off the table dims as the room does, and is never black`, dark.cloth > 1 && share('cloth') < 0.75 && Math.abs(share('cloth') / share('sofa') - 1) < 0.25, `cloth ${lit.cloth.toFixed(1)} to ${dark.cloth.toFixed(1)}, sofa ${lit.sofa.toFixed(1)} to ${dark.sofa.toFixed(1)}`);
        await shot(p, `table-${h}-dark`, [5.4, 10.2, 0.75], [4.45, 10.5, -0.05]);
      }
      check(`?holiday=${h}: no error`, errs.length === 0, errs.slice(0, 3).join(' | '));
      await p.close();
    }
    // ---------- a holiday's table that comes late ----------
    const near = p => p.evaluate(() => __loft.near ?? null), YALDA = P.FEAST_SPOTS.yalda, painting = P.SPOTS.find(s => s.id === 'miniature');
    // By way of the painting: a house that has only just opened offers nothing anywhere yet.
    const offeredAt = async (p, at) => {
      await standAt(p, painting.at);
      await p.waitForFunction(() => __loft.near === 'miniature', null, { timeout: 20000 });
      await standAt(p, at);
      return near(p);
    };
    {
      let come;
      const { p, errs } = await enter(b, DESK, '&holiday=yalda', r => { come = () => r.continue(); });
      await p.waitForFunction(() => document.getElementById('gate').classList.contains('gone'), null, { timeout: 60000 });
      const before = await offeredAt(p, YALDA.at), stood = await p.evaluate(onTable), asked = !!come;
      come?.();
      await p.evaluate(() => __persia.tableReady.then(() => {}));
      await p.waitForTimeout(300);
      const after = await near(p);
      check('while a holiday\'s table is on its way the house is open and the ordinary table is not called by its name; once it stands there, it is', asked && before !== YALDA.id && after === YALDA.id && stood.every(y => y > -0.02), `asked for: ${asked}; ${before}, then ${after}; ${stood.join(', ')}`);
      check('late: no error', errs.length === 0, errs.slice(0, 3).join(' | '));
      await p.close();
    }
    // ---------- a holiday whose table does not arrive, or never answers ----------
    for (const [how, answer] of [['does not arrive', r => r.fulfill({ status: 404, body: '' })], ['never answers', () => {}]]) {
      const { p, errs } = await open(b, DESK, '&holiday=yalda', answer);
      const stood = await p.evaluate(onTable), told = await offeredAt(p, YALDA.at);
      check(`a holiday whose table ${how} leaves the table as it was, and nobody is told to look at it`, told !== YALDA.id && stood.every(y => y > -0.02), `${told}; ${stood.join(', ')}`);
      check('and nothing else goes wrong', errs.some(e => e.includes('table could not be set')) && errs.every(e => /yalda|status of 404|table could not be set/.test(e)), errs.join(' | ').slice(0, 300));
      await p.close();
    }
    // ---------- phones, both ways up: the Use button reads the cards ----------
    for (const [name, opts] of [['upright', UPRIGHT], ['sideways', SIDEWAYS]]) {
      const { p, errs } = await open(b, opts, '&holiday=yalda');
      await p.evaluate(() => __persia.tableReady);
      for (const id of ['miniature', 'persia_shelf', 'yalda']) {
        const s = [...P.SPOTS, ...Object.values(P.FEAST_SPOTS)].find(x => x.id === id);
        await standAt(p, s.at);
        const use = await p.evaluate(() => { const r = document.getElementById('use').getBoundingClientRect(); return { w: r.width, h: r.height, x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
        await p.touchscreen.tap(use.x, use.y);
        await p.waitForTimeout(250);
        const t = await toast(p), box = await p.evaluate(() => { const c = document.querySelector('#lane .nt'), r = c.getBoundingClientRect(); return [r.left, r.right, innerWidth]; });
        check(`${name}: Use at ${id} reads its card, and it fits the screen`, t === P.SAYS[id][0] && box[0] >= 0 && box[1] <= box[2], `${t.slice(0, 40)} ${box.map(Math.round).join(',')}`);
        await p.screenshot({ path: path.join(OUT, `phone-${name}-${id}.png`) });
      }
      check(`${name}: no error`, errs.length === 0, errs.slice(0, 3).join(' | '));
      await p.close();
    }
    // ---------- the Simorgh feather on the gunsmith's bench ----------
    {
      const { p, errs } = await open(b, DESK, '&allguns&gunsmith');
      await p.evaluate(() => __loft.range.load());
      await p.waitForFunction(() => __loft.range.ready, null, { timeout: 60000 });
      await p.evaluate(() => { if (!__loft.world.doors.secret.open) __loft.act('secret'); });
      await p.waitForTimeout(1500);
      const at = await p.evaluate(() => __loft.meta.interact.find(i => i.id === 'range').at);
      await standAt(p, at);
      await p.evaluate(() => __loft.act('range'));
      await p.waitForTimeout(1200);
      await p.evaluate(() => [...document.querySelectorAll('.rg-acts button')].find(x => x.textContent === 'Gunsmith')?.click());
      await p.waitForFunction(() => __loft.range.bench?.open, null, { timeout: 40000 });
      await p.evaluate(() => { __loft.range.bench.pick('charm'); });
      const listed = await p.evaluate(() => [...document.querySelectorAll('.gs-opt')].map(x => [x.querySelector('span')?.textContent, x.disabled]));
      check('the bench lists the Simorgh feather among the charms, free', listed.some(([n, off]) => n === 'Simorgh feather' && !off), listed.map(x => x[0]).join(', '));
      await p.evaluate(() => __loft.range.bench.put('charm', 'feather'));
      await p.waitForFunction(() => __loft.range.bench.gun?.charm === 'feather', null, { timeout: 20000 }).catch(() => {});
      const on = await p.evaluate(() => ({ charm: __loft.range.bench.gun?.charm, blurb: document.querySelector('.gs-blurb')?.textContent || '' }));
      check('the feather hangs on the gun and the bench says what it is', on.charm === 'feather' && on.blurb.includes(CHARM.feather.about), JSON.stringify(on).slice(0, 160));
      await p.waitForTimeout(800);
      await p.screenshot({ path: path.join(OUT, 'bench-feather.png') });
      check('the bench: no error', errs.length === 0, errs.slice(0, 3).join(' | '));
      await p.close();
    }
  } finally {
    await b.close();
  }
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
