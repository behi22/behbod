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
  p.on('response', r => { if (/\/src\/persia\//.test(r.url())) got.push(r.url().split('/src/persia/')[1]); if (r.status() >= 400 && !OUTSIDE.test(r.url())) errs.push(`http ${r.status()} ${r.url().slice(0, 140)}`); });
  p.on('requestfailed', r => { if (!OUTSIDE.test(r.url()) && !/run\.mp3|\.mp4/.test(r.url())) errs.push(`failed ${r.url().slice(0, 140)}`); });
  p.on('console', m => {
    if (m.type() === 'error' && !/favicon/.test(m.text()) && !OUTSIDE.test(m.location()?.url || '')) errs.push(m.text().slice(0, 200));
    if (m.type() === 'warning' && /\[(loft|range)\]/.test(m.text())) errs.push(m.text().slice(0, 200));
  });
}
async function open(b, opts, query = '', quality = opts.isMobile ? 'medium' : 'high') {
  const p = await b.newPage(opts), errs = [], got = [];
  watch(p, errs, got);
  await p.goto(`${BASE}/?auto&q=${quality}${query}`);
  await p.waitForFunction(() => window.__loft && window.__persia && window.__loft.renderer.info.render.calls > 0, null, { timeout: 120000 });
  await p.waitForTimeout(800);
  return { p, errs, got };
}
// Stand on a spot (Blender axes) and let the page notice.
async function standAt(p, at) {
  await p.evaluate(v => { __loft.pos.set(v.x, v.y + 0.05, v.z); }, b2t(...at));
  await p.waitForTimeout(450);
}
const toast = p => p.evaluate(() => document.getElementById('toast').textContent);
// A ray from the west, where the E spot is, through the upper half of the mirror: where it first meets the table.
async function mirrorFromSpot() {
  const THREE = await import('three');
  const from = new THREE.Vector3(3.0, 0.55, -10.5), to = new THREE.Vector3(4.27, 0.19, -10.5);
  const hit = new THREE.Raycaster(from, to.sub(from).normalize()).intersectObject(__persia.table.group, true)[0];
  return hit ? +hit.point.x.toFixed(3) : null;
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
        out.colliders = __loft.meta.colliders.filter(c => c.name === 'persia_shelf').length;
        return out;
      });
      console.log(`cost: the shelf ${cost.shelf} meshes, ${Math.round(cost.shelfTris)} triangles; ${JSON.stringify(cost.walls)}; files ${got.join(' ')}`);
      check('the shelf is in the house, cheaply', cost.shelf >= 1 && cost.shelf <= 6 && cost.shelfTris < 30000, `${cost.shelf} meshes, ${Math.round(cost.shelfTris)} triangles`);
      const sheets = cost.held ? 3 : 5;
      check('the sun and the painting hang in full, each in a few meshes', cost.walls.persia_sun.meshes === sheets && cost.walls.persia_sun.tris > 100000 && cost.walls.persia_frame.meshes === sheets && cost.walls.persia_frame.tris > 90000, JSON.stringify(cost.walls));
      check('the shelf stands in the walls and the walk grid', cost.colliders === 1);
      check(`no holiday table today unless it is one (${today || 'none'})`, cost.feast === today && got.includes('feasts.js') === !!today, `${cost.feast}; feasts.js fetched: ${got.includes('feasts.js')}`);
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
    // ---------- the two holidays, previewed ----------
    for (const [h, feast] of [['nowruz', 'haftsin'], ['sizdah', 'haftsin'], ['yalda', 'yalda'], ['halloween', null]]) {
      const { p, errs, got } = await open(b, DESK, `&holiday=${h}`);
      const t = await p.evaluate(async () => {
        const t = await __persia.tableReady;
        if (!t) return null;
        let meshes = 0, tris = 0;
        t.group.traverse(o => { if (o.isMesh) { meshes++; tris += o.geometry.attributes.position.count / 3; } });
        return { id: t.id, meshes, tris: Math.round(tris) };
      });
      check(`?holiday=${h}: ${feast || 'no table'}`, (t?.id ?? null) === feast && got.includes('feasts.js') === !!feast, JSON.stringify(t));
      if (feast) {
        const spot = P.FEAST_SPOTS[feast];
        await standAt(p, spot.at);
        await p.keyboard.press('KeyE');
        await p.waitForTimeout(200);
        check(`?holiday=${h}: E at the table says what it is`, (await toast(p)) === P.SAYS[feast][0]);
        const moves = await p.evaluate(async () => {
          const t = __persia.table, f = t.group.getObjectByName('feast_fish'), fl = t.group.getObjectByName('feast_flames');
          const a = [f?.rotation.y, fl.children[0].scale.y];
          await new Promise(r => setTimeout(r, 300));
          return [a, [f?.rotation.y, fl.children[0].scale.y]];
        });
        check(`?holiday=${h}: the candles flicker${feast === 'haftsin' ? ' and the goldfish swim' : ''}`, moves[0][1] !== moves[1][1] && (feast !== 'haftsin' || moves[0][0] !== moves[1][0]), JSON.stringify(moves));
        if (feast === 'haftsin') {
          const hitX = await p.evaluate(mirrorFromSpot);
          check(`?holiday=${h}: from the E spot the mirror shows its back, not a hole`, hitX !== null && Math.abs(hitX - 4.267) < 0.01, `first hit at x ${hitX}`);
        }
        await shot(p, `table-${h}`, [5.4, 10.2, 0.75], [4.45, 10.5, -0.05]);
      }
      check(`?holiday=${h}: no error`, errs.length === 0, errs.slice(0, 3).join(' | '));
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
        const { p, errs } = await open(other, opts, '', 'low'), name = `${type.name()}, ${size}`;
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
