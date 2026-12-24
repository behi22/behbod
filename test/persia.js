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
// The house's own walls as they will be once their light is baked with the pieces in it: the shell's model says so.
const SHELL = path.join(__dirname, '../web/assets/zones/shell.glb');
function shellHolding() {
  const b = fs.readFileSync(SHELL), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n).toString('utf8'));
  j.scenes[0].extras = { ...j.scenes[0].extras, holds: ['wall pieces'] };
  let s = Buffer.from(JSON.stringify(j)); s = Buffer.concat([s, Buffer.alloc(-s.length & 3, ' ')]);
  const out = Buffer.concat([b.subarray(0, 20), s, b.subarray(20 + n)]);
  out.writeUInt32LE(out.length, 8); out.writeUInt32LE(s.length, 12);
  return out;
}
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
// `files`: what becomes of a request for one of the page's files, when it does not get the file itself. `sets` is what is
// laid on the coffee table and its shelf in the first frame of the open house.
const MISSING = r => r.fulfill({ status: 404, body: '' }), SILENT = () => {};
const laid = p => p.evaluate(() => __persia.group.children.filter(c => c.name.startsWith('feast_')).map(c => c.name.slice(6)).sort().join(' '));
async function enter(b, opts, query = '', files = {}) {
  const p = await b.newPage(opts), errs = [], got = [];
  for (const [file, answer] of Object.entries(files)) await p.route(`**/${file}`, answer);
  watch(p, errs, got);
  await p.goto(`${BASE}/?auto${query.includes('&q=') ? '' : `&q=${opts.isMobile ? 'medium' : 'high'}`}${query}`);
  await p.waitForFunction(() => window.__loft && window.__persia && window.__loft.renderer.info.render.calls > 0, null, { timeout: 120000 });
  return { p, errs, got, sets: await laid(p) };
}
async function open(...how) {
  const page = await enter(...how);
  await page.p.evaluate(() => Promise.race([__persia.tableReady, new Promise((_, no) => setTimeout(() => no(new Error('the coffee table was never settled')), 60000))]));
  await page.p.waitForTimeout(800);
  return page;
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
// The pictures of what is on the coffee table and under it, as the graphics card holds them: four bytes a dot, and a third
// more for the smaller copies of each.
async function pictures() {
  await __persia.tableReady;
  const held = new Set(), kept = __loft.renderer.properties;
  for (const s of __persia.group.children) if (s.name.startsWith('feast_')) s.traverse(o => { if (o.material) for (const u of Object.values(kept.get(o.material).uniforms ?? {})) if (u?.value?.isTexture && u.value.image) held.add(u.value.image); });
  const sizes = [...held].map(i => [i.width, i.height]);
  return { mb: +(sizes.reduce((sum, [w, h]) => sum + (w * h * 16) / 3, 0) / 1e6).toFixed(1), widest: Math.max(...sizes.map(([w]) => w)), count: sizes.length };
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
// Places on each table and the colour an eye sees there with the lamps on and no daylight: where in metres (east, north and
// up from the middle of the table top), how wide a patch, and from where (straight above when nothing is said). A set that
// is made anew may need new colours; the check prints what it saw.
const LOOKS = {
  everyday: { tea: [[0.1465, 0.207, 0.05], 0.03, [149, 50, 10]], khayyam: [[0.068, -0.300, 0.055], 0.03, [111, 99, 87]], hafez: [[0.003, -0.325, 0.031], 0.012, [176, 108, 69]], vase: [[-0.082, -0.036, 0.06], 0.03, [84, 110, 161], [0.35, 0, 0.12]], teapot: [[0.06, 0.25, 0.06], 0.03, [223, 197, 180]], cloth: [[0.20, 0, 0], 0.08, [106, 110, 82]] },
  yalda: { tea: [[0.179, 0.280, 0.05], 0.03, [148, 49, 10]], melon: [[-0.170, -0.262, 0.19], 0.05, [96, 125, 64]], hafez: [[0.142, 0.040, 0.065], 0.05, [219, 196, 174]], cloth: [[0.25, 0.10, 0], 0.08, [159, 99, 92]] },
  haftsin: { tea: [[0.228, 0.078, 0.045], 0.04, [139, 73, 42], [0.35, 0, 0.12]], sumac: [[-0.050, -0.142, 0.050], 0.03, [160, 45, 52]], shahnameh: [[0.146, -0.122, 0.06], 0.05, [223, 203, 175]], cloth: [[0.22, 0.14, 0], 0.08, [102, 134, 128]] },
};
// The colours at those places, and what a still picture does not say: that tea and glass are drawn, that the table gets the
// house's own daylight, how far each flame stands over what it burns on, and how much the candles light the cloth by one.
async function looks(spots) {
  const L = __loft, THREE = await import('three'), r = L.renderer, table = __persia.table, S = 48, px = new Float32Array(S * S * 4), was = r.getRenderTarget();
  const target = new THREE.WebGLRenderTarget(S, S, { type: THREE.FloatType }), cam = new THREE.PerspectiveCamera(10, 1, 0.02, 3), parts = {};
  const draw = ([x, y, h], wide, [dx, dy, dh] = [0, -0.02, 0.4]) => {
    const at = new THREE.Vector3(4.5 + x, -0.03 + h, -10.5 - y);
    cam.position.set(at.x + dx, at.y + dh, at.z - dy); cam.fov = 2 * Math.atan(wide / 2 / Math.hypot(dx, dy, dh)) * 180 / Math.PI; cam.updateProjectionMatrix(); cam.lookAt(at); cam.updateMatrixWorld();
    r.setRenderTarget(target); r.render(L.scene, cam); r.readRenderTargetPixels(target, 0, 0, S, S, px); r.setRenderTarget(was);
    return px.slice();
  };
  const mean = p => [0, 1, 2].map(c => p.reduce((s, v, i) => (i % 4 === c ? s + v : s), 0) / (S * S)), bright = p => mean(p).reduce((s, v) => s + v);
  const seen = v => { const c = Math.min(Math.max(v, 0), 1); return 255 * (c < 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055); };
  table.group.traverse(o => { const kind = /^feast_(\w+)$/.exec(o.material?.name)?.[1]; if (kind) parts[kind] = o; });
  const U = r.properties.get(parts.cloth.material).uniforms, glow = U.uGlow.value, house = [], out = { colours: {} };
  // The same patch with the candles and without them.
  const by = [[0.21, -0.455, 0], 0.02], lit = bright(draw(...by)); U.uGlow.value = 0; out.candles = lit - bright(draw(...by)); U.uGlow.value = glow;
  if (spots) {
    __persia.shelf.group.traverse(o => { if (o.material?.vertexColors) house.push(o.material.color); });
    const day = house[0].toArray(), k = (day[0] - 1) / 0.12;
    out.day = { house: day, table: U.uDay.value.toArray() };
    table.day(0);
    for (const [name, [at, wide, , from]] of Object.entries(spots)) out.colours[name] = mean(draw(at, wide, from)).map(v => Math.round(seen(v)));
    for (const kind of ['drink', 'glass']) {
      const by = [spots.tea[0], 0.07, [0.3, 0, 0.2]], full = draw(...by); parts[kind].visible = false; const bare = draw(...by); parts[kind].visible = true;
      out[kind] = full.reduce((s, v, i) => (i % 4 < 3 ? s + Math.abs(seen(v) - seen(bare[i])) : s), 0) / (S * S * 3);
    }
    const cloth = spots.cloth.slice(0, 2), night = bright(draw(...cloth)); table.day(1); out.brighter = bright(draw(...cloth)) / night; table.day(k);
    const ray = new THREE.Raycaster(), foot = new THREE.Vector3();
    out.over = (table.group.getObjectByName('feast_flames')?.children ?? []).filter(o => o.isMesh).map(f => { f.getWorldPosition(foot).y += 0.002; ray.set(foot, new THREE.Vector3(0, -1, 0)); return (ray.intersectObjects([parts.items, parts.small])[0]?.distance ?? 1) - 0.002; });
  }
  target.dispose();
  return out;
}
// The table from ninety places an eye can be: the largest patch, in square millimetres, where a thing shows its back, and
// the largest patch of cloth that lies inside a thing. Undersides nobody can see are left out of the file, so from straight
// below such a patch the thing shows its back; an eye meets it only through a hole. The page draws no backs, so one right
// before its own front (a leaf is two sheets a tenth of a millimetre apart) is no hole. And every dot that is no number
// when the edges are smoothed by the card, as in the house's mirrors and on a phone: the glow makes a black block of one.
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
  const real = new THREE.Scene(), smooth = new THREE.WebGLRenderTarget(W, H, { type: THREE.FloatType, samples: 4 });
  real.background = scene.background;
  __persia.table.group.traverse(o => { if (o.isMesh) copy(o, o.material, real); });
  const target = new THREE.WebGLRenderTarget(W, H, { type: THREE.FloatType }), px = new Float32Array(W * H * 4), was = r.getRenderTarget(), cam = new THREE.PerspectiveCamera(40, W / H, 0.02, 10);
  const k = H / 2 / Math.tan(20 * Math.PI / 180), worst = { views: 0, broken: 0, back: { mm2: 0 }, inside: { mm2: 0 } };
  r.setRenderTarget(plan); r.render(below, up);
  for (const [i, [from, to]] of eyes.entries()) {
    cam.position.fromArray(from).add(at); cam.lookAt(at.clone().add(new THREE.Vector3(...to))); cam.updateMatrixWorld();
    r.setRenderTarget(smooth); r.render(real, cam); r.readRenderTargetPixels(smooth, 0, 0, W, H, px);
    for (let o = 0; o < px.length; o += 4) if (!Number.isFinite(px[o] + px[o + 1] + px[o + 2])) worst.broken++;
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
  r.setRenderTarget(was); target.dispose(); smooth.dispose(); front.dispose(); plan.dispose(); flat.dispose(); fronts.dispose(); scene.traverse(o => o.material?.dispose());
  return worst;
}
// Dots that are no number, and the brightest one, in the two pieces with their edges smoothed, as the mezzanine's mirror
// draws them. One was enough for the glow to black out half the screen, and light read past a tile's corner sparkled.
async function badDots() {
  const THREE = await import('three'), L = __loft, r = L.renderer, [w, h] = [960, 540];
  const t = new THREE.WebGLRenderTarget(w, h, { type: THREE.FloatType, samples: 4 }), px = new Float32Array(w * h * 4), c = new THREE.PerspectiveCamera(30, w / h, 0.05, 120);
  let bad = 0, most = 0;
  for (const [eye, at] of [...[12.5, 10.1, 7.7, 5.3].map(x => [[x, 5.2, -3.6], [0, 4.8, -7.06]]), ...[3.9, 4.6, 5.3, 6.6].map(x => [[x, 4.7, -1.1], [5.1, 4.6, 0]])]) {
    c.position.set(...eye); c.lookAt(...at); c.updateMatrixWorld();
    r.setRenderTarget(t); r.clear(); r.render(L.scene, c); r.readRenderTargetPixels(t, 0, 0, w, h, px); r.setRenderTarget(null);
    for (const v of px) if (Number.isFinite(v)) most = Math.max(most, v); else bad++;
  }
  t.dispose();
  return { bad, most: Math.round(most) };
}
// What the pieces are drawn with. `upright`: how alike the painting on the wall and its file are, and the file turned over.
// `rooms`: whether each mirrors its own room. `blossom`: how much the drawing on the tiles changes a tile close by. `day`: how
// far they brighten with the daylight.
async function drawnWith() {
  const L = __loft, r = L.renderer, THREE = await import('three'), g = id => __persia.group.getObjectByName(`persia_${id}`);
  const uniforms = id => { let m; g(id).traverse(o => { if (o.name === `${id}_far`) m = o.parent.children[0].material; }); return r.properties.get(m).uniforms; };
  const S = uniforms('sun'), F = uniforms('frame');
  const pixels = (img, w, h, sx = 0, sw = img.width) => { const c = new OffscreenCanvas(w, h).getContext('2d'); c.drawImage(img, sx, 0, sw, img.height, 0, 0, w, h); return c.getImageData(0, 0, w, h).data; };
  const file = async url => createImageBitmap(await (await fetch(`assets/persia/${url}`)).blob());
  const grey = (d, w, h, turned) => Array.from({ length: w * h }, (_, i) => { const y = Math.floor(i / w), k = ((turned ? h - 1 - y : y) * w + i % w) * 4; return d[k] * 0.3 + d[k + 1] * 0.6 + d[k + 2] * 0.1; });
  const alike = (a, b) => { const m = x => x.reduce((s, v) => s + v, 0) / x.length, [p, q] = [m(a), m(b)]; let ab = 0, aa = 0, bb = 0; a.forEach((v, i) => { ab += (v - p) * (b[i] - q); aa += (v - p) ** 2; bb += (b[i] - q) ** 2; }); return +(ab / Math.sqrt(aa * bb)).toFixed(2); };
  const draw = (cam, w, h) => { const t = new THREE.WebGLRenderTarget(w, h, { colorSpace: THREE.SRGBColorSpace }), px = new Uint8Array(w * h * 4); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); r.setRenderTarget(t); r.render(L.scene, cam); r.readRenderTargetPixels(t, 0, 0, w, h, px); r.setRenderTarget(null); t.dispose(); return px; };
  const flat = new THREE.OrthographicCamera(-0.3, 0.3, 0.33735, -0.33735, 0.05, 1.2);
  flat.position.set(5.1, 4.55, -0.6); flat.lookAt(5.1, 4.55, 0);
  const [w, h] = [53, 60], hung = grey(draw(flat, w, h), w, h, true), its = pixels(await file('painting.webp'), w, h, 0, 1060);
  const same = async (img, url) => { const a = pixels(img, 32, 16), b = pixels(await file(url), 32, 16); return a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) / a.length < 2; };
  const close = new THREE.PerspectiveCamera(30, 1, 0.05, 10); close.position.set(0.9, 4.0, -7.1); close.lookAt(0, 4.0, -7.1);
  const was = S.uBloom.value, withIt = draw(close, 900, 900);
  S.uBloom.value = new THREE.DataTexture(new Uint8Array(4), 1, 1); S.uBloom.value.needsUpdate = true;
  const without = draw(close, 900, 900); S.uBloom.value = was;
  return { upright: [alike(hung, grey(its, w, h)), alike(hung, grey(its, w, h, true))], rooms: [await same(S.uRoom.value.image, 'sun-room.webp'), await same(F.uRoom.value.image, 'frame-room.webp')],
    blossom: withIt.filter((v, i) => Math.abs(v - without[i]) > 20).length / withIt.length, day: +S.uDay.value.x.toFixed(2) };
}
// The most the light on the paper round the painting differs, of 255, between the phone's frame and the full one. A phone's
// paper that had read its light off the gilded lip above it showed two upright edges.
async function paperLight() {
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js'), { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js'), THREE = await import('three');
  const paper = async file => {
    const got = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(`assets/persia/${file}`), m = got.scene.children[0], a = m.geometry.attributes, out = [];
    m.updateWorldMatrix(true, false);
    for (let i = 0; i < a.position.count; i++) if (Math.round(a._made.getY(i) * 255) === 70) out.push({ at: new THREE.Vector3().fromBufferAttribute(a.position, i).applyMatrix4(m.matrixWorld), lit: ['getX', 'getY', 'getZ', 'getW'].map(k => a._lit[k](i) * 255) });
    return out;
  };
  const [full, phone] = [await paper('frame.glb'), await paper('frame-phone.glb')];
  let most = 0;
  for (const c of phone) {
    const near = full.reduce((b, f) => { const d = f.at.distanceTo(c.at); return d < b.d ? { d, f } : b; }, { d: Infinity }).f;
    most = Math.max(most, ...c.lit.map((v, k) => Math.abs(v - near.lit[k])));
  }
  return { corners: phone.length, most: Math.round(most) };
}
// How bright each wall piece is in the page's own picture of it, with the house's lamps on, off and on again.
async function wallLight() {
  const L = __loft, THREE = await import('three'), r = L.renderer, room = __lights.uniforms.room.value, lamps = room.clone(), out = {};
  const target = new THREE.WebGLRenderTarget(64, 64), px = new Uint8Array(64 * 64 * 4), c = new THREE.PerspectiveCamera(30, 1, 0.05, 50);
  for (const [id, eye, at] of [['sun', [2.6, 4.8, -7.06], [0.05, 4.8, -7.06]], ['painting', [5.1, 4.5, -0.95], [5.1, 4.55, 0]], ['slanted', [3.4, 5.0, -1.9], [5.1, 4.55, 0]]]) {
    c.position.set(...eye); c.lookAt(...at); c.updateMatrixWorld();
    const seen = () => {
      const was = r.getRenderTarget();
      __persia.tick(0, 1);
      r.setRenderTarget(target); r.render(L.scene, c); r.readRenderTargetPixels(target, 0, 0, 64, 64, px); r.setRenderTarget(was);
      return Math.round(px.reduce((s, v, i) => (i % 4 < 3 ? s + v : s), 0) / (64 * 64 * 3) * 10) / 10;
    };
    out[id] = { on: seen() };
    room.setScalar(0.05); out[id].off = seen();
    room.copy(lamps); out[id].again = seen();
  }
  target.dispose();
  return out;
}
// Which of the two shapes of each piece is drawn, from this close and from across the house, and how many corners' worth.
async function shapes() {
  const L = __loft, r = L.renderer, THREE = await import('three'), t = new THREE.WebGLRenderTarget(1200, 800, { colorSpace: THREE.SRGBColorSpace }), c = new THREE.PerspectiveCamera(55, 1.5, 0.05, 120), out = {};
  for (const [id, eye, at] of [['sun', [1.1, 4.8, -7.06], [0, 4.8, -7.06]], ['sun', [10, 1.65, -9], [0, 4.8, -7.06]], ['frame', [5.1, 4.55, -1.1], [5.1, 4.55, 0]], ['frame', [6, 1.65, -9], [5.1, 4.55, 0]]]) {
    c.position.set(...eye); c.lookAt(...at); c.updateMatrixWorld();
    r.setRenderTarget(t); r.render(L.scene, c); r.setRenderTarget(null);
    const g = __persia.group.getObjectByName(`persia_${id}`), far = g.getObjectByName(`${id}_far`);
    (out[id] ||= []).push(far.visible, far.parent.children.filter(o => o.visible).reduce((s, o) => s + o.geometry.index.count / 3, 0));
  }
  // At the very place where the one gives way to the other: how far the two pictures differ, of 255, over blocks of 4 dots.
  const px = new Uint8Array(1200 * 800 * 4), soft = () => {
    r.setRenderTarget(t); r.render(L.scene, c); r.readRenderTargetPixels(t, 0, 0, 1200, 800, px); r.setRenderTarget(null);
    const a = new Float32Array(300 * 200);
    for (let y = 0; y < 800; y++) for (let x = 0; x < 1200; x++) { const i = (y * 1200 + x) * 4; a[(y >> 2) * 300 + (x >> 2)] += (px[i] * 0.3 + px[i + 1] * 0.6 + px[i + 2] * 0.1) / 16; }
    return a;
  };
  for (const [id, way, at] of [['sun', [1, -0.2, -0.35], [0, 4.8, -7.06]], ['frame', [0.35, 0.05, -1], [5.1, 4.55, 0]]]) {
    const swap = __persia.group.getObjectByName(`${id}_far`).parent, size = swap.size, l = Math.hypot(...way), away = size * c.projectionMatrix.elements[5] * 800 / 2 + 0.05;
    c.position.set(...at.map((v, i) => v + way[i] / l * away)); c.lookAt(...at); c.updateMatrixWorld();
    swap.size = 1; const near = soft(); swap.size = 0; const far = soft(); swap.size = size;
    const d = near.map((v, i) => Math.abs(v - far[i])).filter(v => v > 0).sort();
    out[id].push({ mean: +(d.reduce((s, v) => s + v, 0) / d.length).toFixed(2), most: +d[Math.floor(d.length * 0.99)].toFixed(1) });
  }
  t.dispose();
  return out;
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
        const out = { shelf: 0, shelfTris: 0, walls: {}, feast: __persia.feast };
        const tris = o => (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3;
        __persia.shelf.group.traverse(o => { if (o.isMesh) { out.shelf++; out.shelfTris += tris(o); } });
        for (const id of ['persia_sun', 'persia_frame']) {
          const w = out.walls[id] = { meshes: 0, tris: 0 };
          __persia.group.getObjectByName(id)?.traverse(o => { if (o.isMesh) { w.meshes++; w.tris += tris(o); } });
        }
        out.held = __loft.scene.children.some(z => z.userData.holds?.includes('wall pieces'));
        // The coffee table's sets have their own checks below.
        await __persia.tableReady; out.sets = __persia.group.children.filter(c => c.name.startsWith('feast_')).map(s => s.name.slice(6));
        out.colliders = __loft.meta.colliders.filter(c => c.name === 'persia_shelf').length;
        return out;
      });
      console.log(`cost: the shelf ${cost.shelf} meshes, ${Math.round(cost.shelfTris)} triangles; ${JSON.stringify(cost.walls)}; files ${got.join(' ')}`);
      check('the shelf is in the house, cheaply', cost.shelf >= 1 && cost.shelf <= 6 && cost.shelfTris < 30000, `${cost.shelf} meshes, ${Math.round(cost.shelfTris)} triangles`);
      const sheets = cost.held ? 3 : 5;
      check('the sun and the painting hang in full, each in a few meshes', cost.walls.persia_sun.meshes === sheets && cost.walls.persia_sun.tris > 100000 && cost.walls.persia_frame.meshes === sheets && cost.walls.persia_frame.tris > 90000, JSON.stringify(cost.walls));
      check('the shelf stands in the walls and the walk grid', cost.colliders === 1);
      const files = got.filter(f => f.startsWith('feasts/')).sort().join(' ');
      check(`the coffee table is laid for ${today || 'an ordinary day'}, and nothing else is fetched for it`, cost.feast === today && cost.sets.sort().join(' ') === [today || 'everyday', 'shelf'].sort().join(' ') && files === `feasts/${today || 'everyday'}.glb feasts/shelf.glb`, `${cost.sets.join(', ')}; fetched: ${files}`);
      // Each spot: the prompt names it, E answers with its card.
      for (const s of P.SPOTS) {
        await standAt(p, s.at);
        const near = await p.evaluate(() => [__loft.near, document.getElementById('prompt').textContent]);
        check(`${s.id}: standing there, E is offered`, near[0] === s.id && near[1].includes(s.label), near.join(' | '));
        // The painting's E opens its close view, with the caption there: test/gaze.js.
        const lines = s.id === 'miniature' ? [] : P.SAYS[s.id];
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
      await shot(p, 'sun-lounge', [7.5, 7.4, 2.2], [0.0, 7.06, 4.7]);
      await shot(p, 'sun-mezz', [3.0, 4.1, 4.65], [0.0, 7.06, 4.7]);
      // The lamps light the two pieces, and go off with the house's.
      const glow = await p.evaluate(wallLight);
      check('the sun and the painting go dark with the lamps, and come back with them', glow.sun.off < glow.sun.on * 0.6 && glow.painting.off < glow.painting.on * 0.6 && Math.abs(glow.sun.again - glow.sun.on) < 3 && Math.abs(glow.painting.again - glow.painting.on) < 3, JSON.stringify(glow));
      check('from the side the painting is as clear as from the front, its own shade behind it', glow.slanted.on > 42, JSON.stringify(glow.slanted));
      const stand = await p.evaluate(shapes);
      check('close by each is itself, and from across the house a plain shape stands in for it', ['sun', 'frame'].every(id => !stand[id][0] && stand[id][1] > 100000 && stand[id][2] && stand[id][3] < 8000), JSON.stringify(stand));
      check('where the one gives way to the other nobody could tell', ['sun', 'frame'].every(id => stand[id][4].mean < 3 && stand[id][4].most < 14), JSON.stringify([stand.sun[4], stand.frame[4]]));
      const dots = await p.evaluate(badDots);
      check('no dot of either is no number or a flash, with its edges smoothed', !dots.bad && dots.most <= 6, JSON.stringify(dots));
      const with_ = await p.evaluate(drawnWith);
      check('the painting hangs the right way up, each piece mirrors its own room, and the tiles have their drawing', with_.upright[0] > 0.7 && with_.upright[1] < 0.4 && with_.rooms.every(Boolean) && with_.blossom > 0.02, JSON.stringify(with_));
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
    // ---------- a file of theirs that never answers ----------
    {
      const p = await b.newPage(DESK), errs = [], wanted = [];
      let send = null;
      const answer = new Promise(done => { send = done; });
      watch(p, errs, []);
      await p.route(/persia\/(sun\.glb|frame-room\.webp)/, async r => { wanted.push(r.request().url().split('/').pop()); await answer; await r.continue(); });
      await p.goto(`${BASE}/?auto&q=high&weather=clear&date=2027-05-20&time=13:00`, { waitUntil: 'commit' });
      const up = await p.waitForFunction(() => window.__loft?.renderer.info.render.calls > 0, null, { timeout: 120000 }).then(() => true, () => false);
      const hung = () => p.evaluate(() => ['persia_sun', 'persia_frame'].filter(id => __persia.group.getObjectByName(id)));
      check('the house opens with bare walls when the sun and the frame do not come', up && wanted.length === 2 && (await hung()).length === 0, wanted.join(' '));
      send();
      const both = await p.waitForFunction(() => ['persia_sun', 'persia_frame'].every(id => __persia.group.getObjectByName(id)), null, { timeout: 60000 }).then(() => true, () => false);
      check('and both are hung when they come after all', both && errs.length === 0, errs.slice(0, 3).join(' | '));
      const day = both ? (await p.evaluate(drawnWith)).day : 0;
      check('they brighten with the daylight', day >= 1.08, String(day));
      await p.close();
    }
    // ---------- the coffee table on a holiday, previewed, and on an ordinary day ----------
    for (const [h, feast] of [['nowruz', 'haftsin'], ['sizdah', 'haftsin'], ['yalda', 'yalda'], ['halloween', null]]) {
      const { p, errs, got, sets } = await open(b, DESK, `&time=12:30&holiday=${h}`);
      check(`?holiday=${h}: the table and the low shelf are laid before the door opens`, sets === [feast || 'everyday', 'shelf'].sort().join(' '), sets);
      const t = await p.evaluate(async () => {
        const t = await __persia.tableReady;
        if (!t) return null;
        const weigh = g => { let meshes = 0, tris = 0; g.traverse(o => { if (o.isMesh || o.isSprite) meshes++; if (o.isMesh) tris += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3; }); return { meshes, tris: Math.round(tris) }; };
        return { id: t.id, ...weigh(t.group), shelf: weigh(__persia.group.getObjectByName('feast_shelf')) };
      });
      check(`?holiday=${h}: ${feast || 'an ordinary day\'s table'}`, t?.id === (feast || 'everyday') && got.filter(f => f.startsWith('feasts/')).length === 2, JSON.stringify(t));
      const stood = await p.evaluate(onTable);
      check(`?holiday=${h}: the baked books and bowl have made room`, stood.every(y => y < -0.028), stood.join(', '));
      check(`?holiday=${h}: the table is cheap enough, and so is the low shelf`, t.meshes <= 16 && t.tris < (feast === 'haftsin' ? 165000 : 130000) && t.shelf.meshes <= 2 && t.shelf.tris < 5000, `${t.meshes} things drawn, ${t.tris} triangles; the shelf ${t.shelf.meshes} and ${t.shelf.tris}`);
      const gaps = await p.evaluate(holes, EYES);
      check(`?holiday=${h}: no hole in anything on the table, from ${gaps.views} places`, gaps.views > 75 && gaps.back.mm2 < 6 && gaps.inside.mm2 < 6, JSON.stringify(gaps));
      check(`?holiday=${h}: every dot of the table is a number, its edges smoothed`, gaps.broken === 0, `${gaps.broken} are not`);
      const its = LOOKS[t.id], was = await p.evaluate(looks, its), off = Object.entries(its).map(([name, [, , c]]) => [Math.max(...c.map((v, i) => Math.abs(v - was.colours[name][i]))), name]);
      check(`?holiday=${h}: the table's colours are the ones it was made with`, off.every(([far]) => far <= 15), off.map(([far, name]) => `${name} ${was.colours[name]} off by ${far}`).join(', '));
      check(`?holiday=${h}: tea and glass are on it`, was.drink > 5 && was.glass > 1.5, `tea changes the picture by ${was.drink.toFixed(1)}, glass by ${was.glass.toFixed(1)}`);
      check(`?holiday=${h}: it brightens with the daylight as the house does`, was.day.house[0] > 1.03 && was.day.house.every((v, i) => Math.abs(v - was.day.table[i]) < 0.01) && was.brighter > 1.08, `${JSON.stringify(was.day)}, full day ${was.brighter.toFixed(2)}`);
      if (feast) check(`?holiday=${h}: every flame stands on its candle`, was.over.length >= 4 && was.over.every(d => d < 0.012), was.over.map(d => `${(d * 1000).toFixed(1)} mm`).join(', '));
      if (feast) {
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
      }
      await shot(p, `table-${h}`, [5.4, 10.2, 0.75], [4.45, 10.5, -0.05]);
      // The lamps off: the cloth goes down as far as the house's own baked things do.
      const lit = await p.evaluate(brightness);
      await p.evaluate(() => { __lights.set(false); });
      await p.waitForTimeout(2500);
      const dark = await p.evaluate(brightness);
      const share = o => dark[o] / lit[o];
      if (feast) { const { candles } = await p.evaluate(looks); check(`?holiday=${h}: with the lamps off the candles light the cloth as before`, was.candles > 0.01 && candles > was.candles * 0.9, `${was.candles.toFixed(3)} and ${candles.toFixed(3)}`); }
      check(`?holiday=${h}: with the lamps off the table dims as the room does, and is never black`, dark.cloth > 1 && share('cloth') < 0.75 && Math.abs(share('cloth') / share('sofa') - 1) < 0.25, `cloth ${lit.cloth.toFixed(1)} to ${dark.cloth.toFixed(1)}, sofa ${lit.sofa.toFixed(1)} to ${dark.sofa.toFixed(1)}`);
      await shot(p, `table-${h}-dark`, [5.4, 10.2, 0.75], [4.45, 10.5, -0.05]);
      check(`?holiday=${h}: no error`, errs.length === 0, errs.slice(0, 3).join(' | '));
      await p.close();
    }
    // ---------- files that are missing, never answer or come late ----------
    const YALDA = P.FEAST_SPOTS.yalda, painting = P.SPOTS.find(q => q.id === 'miniature'), yalda = 'assets/feasts/yalda.glb';
    // By way of the painting: a house that has only just opened offers nothing anywhere yet.
    const offeredAt = async (p, at) => {
      await standAt(p, painting.at);
      await p.waitForFunction(() => __loft.near === 'miniature', null, { timeout: 20000 });
      await standAt(p, at);
      return p.evaluate(() => __loft.near ?? null);
    };
    for (const [how, answer] of [['is missing', MISSING], ['never answers', SILENT]]) {
      const { p, errs, sets } = await enter(b, DESK, '&holiday=yalda', { [yalda]: answer }), told = await offeredAt(p, YALDA.at);
      check(`a holiday whose table ${how} has the everyday one before the door opens`, sets === 'everyday shelf', sets);
      check('and nobody is told to look at the holiday table that is not there', told !== YALDA.id, told);
      check('and nothing else goes wrong', errs.every(e => /yalda|status of 404/.test(e)) && (how !== 'is missing' || errs.some(e => e.includes('yalda table could not be set'))), errs.join(' | ').slice(0, 300));
      await p.close();
    }
    {
      const { p, errs, sets } = await enter(b, DESK, '&holiday=yalda', { 'assets/feasts/*.glb': SILENT });
      check('the house opens though none of the tables\' files answers, with a bare table', sets === '' && errs.every(e => e.includes('could not be set')), `${sets} ${errs.join(' | ').slice(0, 200)}`);
      await p.close();
    }
    {
      let come = null;
      const { p, errs, sets } = await enter(b, DESK, '&holiday=yalda', { [yalda]: r => { come = () => r.continue(); } });
      // I stand west of the table and look at it, then turn my back on it.
      await standAt(p, [2.6, 10.5, -0.45]);
      const facing = async yaw => {
        await p.evaluate(yaw => { __loft.yaw = yaw; }, yaw);
        await p.waitForTimeout(2000);
        return p.evaluate(async () => { const T = await import('three'), c = __loft.camera; return new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)).containsPoint(new T.Vector3(4.5, 0, -10.5)); });
      };
      const looking = await facing(-Math.PI / 2);
      come();
      await p.waitForTimeout(10000);
      const before = await laid(p), away = !await facing(Math.PI / 2);
      await p.waitForFunction(() => __persia.table?.id === 'yalda', null, { timeout: 30000 }).catch(() => {});
      const after = await laid(p), told = await offeredAt(p, YALDA.at);
      check('a holiday\'s table that comes when the house is open waits until nobody looks at the table', sets === 'everyday shelf' && looking && before === 'everyday shelf' && away && after === 'shelf yalda', `${sets}; seen ${looking}: ${before}; not seen ${away}: ${after}`);
      check('and only then is it called by its name', told === YALDA.id, told);
      check('late: no error', errs.length === 0, errs.slice(0, 3).join(' | '));
      await p.close();
    }
    {
      const { p, errs, sets } = await open(b, UPRIGHT, '&holiday=none', { 'src/pictureworker.js': SILENT }), got = await p.evaluate(pictures);
      check('a phone whose picture worker never begins has the table all the same, its pictures small', await laid(p) === 'everyday shelf' && got.widest === 768 && errs.length === 0, `${sets}; ${JSON.stringify(got)}; ${errs.join(' | ').slice(0, 200)}`);
      await p.close();
    }
    // ---------- every table's pictures: a quarter of the memory on a phone and on the lowest quality, whole on a computer ----------
    const tables = fs.readdirSync(path.join(__dirname, '../web/assets/feasts')).map(f => f.replace('.glb', '')).filter(id => id !== 'shelf');
    for (const [where, id, opts, q] of [...tables.map(id => ['a phone', id, UPRIGHT, '']), ['the lowest quality', 'everyday', DESK, '&q=low'], ['a computer', 'everyday', DESK, '']]) {
      const { p, errs } = await open(b, opts, `${q}&holiday=${P.FEASTS[id]?.holidays.at(-1) ?? 'none'}`), got = await p.evaluate(pictures), laid = await p.evaluate(() => __persia.table?.id);
      check(`${where}: the pictures of the ${id} table and the low shelf are ${where === 'a computer' ? 'whole' : 'small enough'}`, laid === id && (where === 'a computer' ? got.widest === 1536 && got.mb > 40 : got.widest === 768 && got.mb > 8 && got.mb < 17), JSON.stringify({ laid, ...got }));
      check(`${where}, the ${id} table: no error`, errs.length === 0, errs.slice(0, 3).join(' | '));
      await p.close();
    }
    // ---------- phones, both ways up: the Use button reads the cards ----------
    for (const [name, opts] of [['upright', UPRIGHT], ['sideways', SIDEWAYS]]) {
      const { p, errs } = await open(b, opts, '&holiday=yalda');
      await p.evaluate(() => __persia.tableReady);
      const tris = await p.evaluate(() => { let n = 0; for (const id of ['persia_sun', 'persia_frame']) __persia.group.getObjectByName(id)?.traverse(o => { if (o.isMesh) n += o.geometry.index.count / 3; }); return n; });
      check(`${name}: the wall pieces hang, with fewer corners for a phone`, tris > 90000 && tris < 160000, `${Math.round(tris)} triangles`);
      if (opts === UPRIGHT) {
        const paper = await p.evaluate(paperLight);
        check(`${name}: the phone's paper is lit like the full one's, with no edge drawn on it`, paper.corners > 400 && paper.most < 60, JSON.stringify(paper));
      }
      for (const id of ['simorgh', 'miniature', 'persia_shelf', 'yalda']) {
        const s = [...P.SPOTS, ...Object.values(P.FEAST_SPOTS)].find(x => x.id === id);
        await standAt(p, s.at);
        await p.tap('#use');
        // The painting is looked at up close first (test/gaze.js); its words come on the way back from it.
        if (id === 'miniature') { await p.waitForFunction(() => __loft.mode === 'gaze' && !__loft.gaze.moving); await p.tap('#use'); await p.waitForFunction(() => __loft.mode === 'walk' && !__loft.gaze.moving); }
        await p.waitForTimeout(250);
        const t = await toast(p), box = await p.evaluate(() => { const c = document.querySelector('#lane .nt'), r = c.getBoundingClientRect(); return [r.left, r.right, innerWidth]; });
        check(`${name}: Use at ${id} reads its card, and it fits the screen`, t === P.SAYS[id][0] && box[0] >= 0 && box[1] <= box[2], `${t.slice(0, 40)} ${box.map(Math.round).join(',')}`);
        await p.screenshot({ path: path.join(OUT, `phone-${name}-${id}.png`) });
      }
      check(`${name}: no error`, errs.length === 0, errs.slice(0, 3).join(' | '));
      await p.close();
    }
    // ---------- a house whose own walls hold the pieces' shade and light: nothing of it is drawn a second time ----------
    {
      const context = await b.newContext(DESK), asked = [];
      await context.route('**/zones/shell.glb', r => r.fulfill({ body: shellHolding(), contentType: 'model/gltf-binary' }));
      context.on('request', r => { if (/-wall\.webp/.test(r.url())) asked.push(r.url()); });
      const { p, errs } = await open(context, {});
      const meshes = await p.evaluate(() => ['persia_sun', 'persia_frame'].map(id => { let n = 0; __persia.group.getObjectByName(id)?.traverse(o => { n += o.isMesh ? 1 : 0; }); return n; }));
      const glow = await p.evaluate(wallLight);
      check('walls that hold the pieces: no shade or glow is drawn over them, nor fetched', meshes.join() === '3,3' && !asked.length && glow.sun.on > 40 && glow.painting.on > 60 && !errs.length, `${meshes} ${asked.length} ${JSON.stringify(glow)} ${errs.slice(0, 2)}`);
      await context.close();
    }
    // ---------- the wall pieces in the other browsers, on a computer and at a phone's size ----------
    for (const type of [pw.firefox, pw.webkit]) {
      const other = await launch(type);
      let desk = null;
      for (const [size, opts] of [['desk', DESK], ['phone', type === pw.firefox ? { viewport: UPRIGHT.viewport, hasTouch: true } : UPRIGHT]]) {
        const { p, errs } = await open(other, opts, '&q=low'), name = `${type.name()}, ${size}`;
        const glow = await p.evaluate(wallLight);
        // A phone's lighter piece is as bright as the computer's, or its light was read off the wrong corners.
        const bright = !desk ? glow.sun.on > 40 && glow.painting.on > 60 : ['sun', 'painting'].every(id => Math.abs(glow[id].on / desk[id].on - 1) < 0.06);
        desk ||= glow;
        check(`${name}: the sun and the painting are drawn, lit by the lamps`, bright && glow.sun.off < glow.sun.on * 0.6 && glow.painting.off < glow.painting.on * 0.6, JSON.stringify(glow));
        await standAt(p, P.SPOTS[0].at);
        await p.evaluate(() => __loft.act('simorgh'));
        await p.waitForFunction(t => document.getElementById('toast').textContent === t, P.SAYS.simorgh[0], { timeout: 8000 }).catch(() => {});
        check(`${name}: the Simorgh's card, and no error`, (await toast(p)) === P.SAYS.simorgh[0] && errs.length === 0, errs.slice(0, 3).join(' | '));
        await shot(p, `sun-${type.name()}-${size}`, [3.2, 7.06, 4.4], [0, 7.06, 4.7]);
        await shot(p, `painting-${type.name()}-${size}`, [5.1, 1.5, 4.55], [5.1, 0.0, 4.5]);
        await p.close();
      }
      await other.close();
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
