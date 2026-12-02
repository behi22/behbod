// My watch in first person, at the desk and on every gun at the range, is only added to the hands. Two pages, one with
// the watch worn and one without, run the same frames on a clock run by hand: every bone of both hands must sit exactly
// the same in every frame, the hands' picture may change only where the watch is, and the worn watch never comes near
// a hand, a sleeve, the gun, the keyboard or the desk (a touch where the bare cuff under it is itself already in the
// other arm or the gun is counted apart), nor over the sight while aiming; at the range it wears my watch's colours,
// gold too. The saber view draws no hands, so it can show no watch: checked as well, to run again whenever the saber
// changes. Page pictures of both to outdir.
//   LOFT_URL=http://127.0.0.1:8817 node test/fpwatch.js [outdir] [desk|range|saber ...]
const pw = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const fs = require('fs');
const { launch } = require('./quiet');
const BASE = process.env.LOFT_URL || 'http://127.0.0.1:8810';
const OUT = process.argv[2] || 'test-output/fpwatch';
const ONLY = process.argv.slice(3);
const want = k => !ONLY.length || ONLY.includes(k);
fs.mkdirSync(OUT, { recursive: true });
const b2t = (x, y, z) => ({ x, y: z, z: -y });
let fails = 0;
const check = (name, ok, detail = '') => { if (!ok) fails++; console.log(`${name}${detail ? ' ' + detail : ''} ${ok ? 'PASS' : 'FAIL'}`); };
const mm = x => (x * 1000).toFixed(1);
// Clear of every hand and sleeve by a millimetre, of the gun, keyboard and desk by two.
const LEAST = { hands: 0.001, sleeves: 0.001, gun: 0.002, 'desk and keyboard': 0.002 };
const nearest = r => Object.entries(r.near).map(([k, d]) => `${k} ${mm(d)} mm (${r.where[k]})`).join(', ');
const clear = r => Object.entries(r.near).every(([k, d]) => d >= LEAST[k]);
const shared = r => Object.keys(r.shared).length ? `; the bare cuff under the watch already in ${Object.entries(r.shared).map(([k, s]) => `the ${k === 'sleeves' ? 'other sleeve' : k === 'hands' ? 'other hand' : k} in ${s.frames} frames from ${s.from}`).join(', ')}, the watch touching there too` : '';

async function open(b, worn) {
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } }), errs = [];
  p.on('pageerror', e => errs.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/favicon|youtube/.test(m.text() + (m.location()?.url || ''))) errs.push(m.text().slice(0, 200)); });
  await p.addInitScript(w => { localStorage.setItem('loft.look', JSON.stringify({ head: 'hood', acc: w ? ['watch'] : [] })); }, worn);
  await p.goto(`${BASE}/?auto&allguns&q=high&time=13:00&weather=clear`);
  await p.waitForFunction(() => window.__loft && __loft.renderer.info.render.calls > 0, null, { timeout: 120000 });
  await p.evaluate(require('./pagegap'));
  await p.evaluate(async LEAST => {
    const THREE = await import('three');
    const f32 = new Float32Array(16), u32 = new Uint32Array(f32.buffer), v = new THREE.Vector3();
    window.__fp = {
      THREE, LEAST,
      // Every bone's place in `space` (the hands' group, the gun's eye) folded into one number: the same bits or not.
      hash(roots, space) {
        let h = 2166136261;
        const inv = new THREE.Matrix4().copy(space.matrixWorld).invert(), m = new THREE.Matrix4();
        for (const r of roots) r.traverse(o => {
          if (!o.isBone) return;
          f32.set(m.multiplyMatrices(inv, o.matrixWorld).elements);
          for (const x of u32) { h ^= x; h = Math.imul(h, 16777619) >>> 0; }
        });
        return h.toString(16);
      },
      // The hands' meshes, their sleeves and the watch, from the hands' roots.
      parts(roots) {
        const out = { hands: [], sleeves: [], watch: [] };
        for (const r of roots) r.traverse(o => { if (o.isSkinnedMesh) out.hands.push(o); else if (o.name === 'sleeve') out.sleeves.push(o); else if (o.name === 'watch') out.watch.push(o); });
        return out;
      },
      // Triangles of still things, kept only round a box (the desk's merged meshes are large).
      crop(meshes, box) {
        const b = new THREE.Box3(), out = [];
        for (const m of meshes) {
          const keep = [];
          for (let t = 0; t < m.index.length; t += 3) {
            b.makeEmpty();
            for (let c = 0; c < 3; c++) b.expandByPoint(v.fromArray(m.pos, m.index[t + c] * 3));
            if (b.intersectsBox(box)) keep.push(m.index[t], m.index[t + 1], m.index[t + 2]);
          }
          if (keep.length) out.push({ pos: m.pos, index: keep });
        }
        return out;
      },
      // The watch's closest approach to each set so far, and where.
      closest(res, label, w, sets, reach = 0.02) {
        for (const [k, set] of Object.entries(sets)) {
          const d = __gap(w, set, reach);
          if (!(k in res.near) || d < res.near[k]) { res.near[k] = d; res.where[k] = label; }
        }
      },
      // A camera where it is now, its place rounded off, so two pages' cameras that settled alike are exactly alike.
      still(camera) {
        camera.updateMatrixWorld(true);
        const c = new THREE.PerspectiveCamera().copy(camera, false), m = camera.matrixWorld.clone();
        m.elements.forEach((x, i) => { m.elements[i] = Math.round(x * 1e5) / 1e5; });
        m.decompose(c.position, c.quaternion, c.scale);
        c.updateMatrixWorld(true);
        return c;
      },
      // The picture of `root` alone from `camera` (a scene as it is, a group plainly lit), and where the shown watch is.
      shot(root, camera, w, h) {
        const r = __loft.renderer, t = new THREE.WebGLRenderTarget(w, h), was = r.getRenderTarget(), parent = root.parent;
        let scene = root;
        if (!root.isScene) {
          scene = new THREE.Scene();
          const d = new THREE.DirectionalLight(0xffffff, 1.6);
          d.position.set(0.3, 1, 0.5);
          scene.add(new THREE.HemisphereLight(0xdde6ff, 0x30281e, 1.4), d, root);
        }
        const clear = r.getClearColor(new THREE.Color()), alpha = r.getClearAlpha();
        r.setRenderTarget(t); r.setClearColor(0x202428, 1); r.clear(); r.render(scene, camera); r.setRenderTarget(was); r.setClearColor(clear, alpha);
        if (scene !== root) parent.add(root);
        const px = new Uint8Array(w * h * 4), box = [w, h, -1, -1];
        r.readRenderTargetPixels(t, 0, 0, w, h, px);
        t.dispose();
        root.traverse(o => {
          if (o.name !== 'watch') return;
          for (let x = o; x; x = x.parent) if (!x.visible) return;
          o.traverse(m => {
            if (!m.isMesh) return;
            const P = m.geometry.attributes.position;
            for (let i = 0; i < P.count; i++) {
              v.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld).project(camera);
              const x = (v.x + 1) / 2 * w, y = (v.y + 1) / 2 * h;
              box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y);
            }
          });
        });
        let s = '';
        for (let i = 0; i < px.length; i += 32768) s += String.fromCharCode.apply(null, px.subarray(i, i + 32768));
        return { px: btoa(s), box, w, h };
      },
      // The bare sleeve right under the watch (its triangles along the watch's span, 4 mm more either way) where it is now,
      // to tell where the arm itself is already in something, watch or no watch. Sleeve and watch hang from the same arm.
      under(watch, sleeve) {
        let lo = Infinity, hi = -Infinity;
        watch.updateMatrix();
        watch.traverse(m => {
          if (!m.isMesh) return;
          const A = m.geometry.attributes.position;
          for (let k = 0; k < A.count; k++) { const x = v.fromBufferAttribute(A, k).applyMatrix4(watch.matrix).x; lo = Math.min(lo, x); hi = Math.max(hi, x); }
        });
        const meshes = [];
        sleeve.traverse(m => { if (m.isMesh) meshes.push(m); });
        return () => __now(meshes).map((s, i) => {
          const P = meshes[i].geometry.attributes.position, at = new Map(), pos = [], index = [];
          for (let t = 0; t < s.index.length; t += 3) {
            const tri = [s.index[t], s.index[t + 1], s.index[t + 2]];
            if (!tri.every(j => P.getX(j) > lo - 0.004 && P.getX(j) < hi + 0.004)) continue;
            for (const j of tri) {
              if (!at.has(j)) { at.set(j, at.size); pos.push(s.pos[j * 3], s.pos[j * 3 + 1], s.pos[j * 3 + 2]); }
              index.push(at.get(j));
            }
          }
          return { pos: Float32Array.from(pos), index };
        });
      },
    };
  }, LEAST);
  return { p, errs };
}
// Pixels that differ between the two pictures, and how many lie outside the watch's own area (3 px round it).
function compare(a, b) {
  const A = Buffer.from(a.px, 'base64'), B = Buffer.from(b.px, 'base64'), [x0, y0, x1, y1] = a.box;
  let diff = 0, outside = 0;
  for (let i = 0; i < A.length; i += 4) {
    if (A[i] === B[i] && A[i + 1] === B[i + 1] && A[i + 2] === B[i + 2]) continue;
    diff++;
    const x = (i / 4) % a.w, y = Math.floor(i / 4 / a.w);
    if (x < x0 - 3 || x > x1 + 3 || y < y0 - 3 || y > y1 + 3) outside++;
  }
  return { diff, outside, box: a.box.map(Math.round) };
}
const both = (pages, fn, arg) => Promise.all(pages.map(({ p }) => p.evaluate(fn, arg)));
const waitBoth = (pages, fn, arg, timeout = 60000) => Promise.all(pages.map(({ p }) => p.waitForFunction(fn, arg, { timeout })));
const snap = (pages, name) => Promise.all(pages.map(({ p }, i) => p.screenshot({ path: `${OUT}/${name}-${i ? 'off' : 'on'}.png` })));
// The same frame drawn with the watch shown and hidden: the two pictures may differ only where the watch is.
function samePictures(label, [on, off], mayHide = false) {
  const c = compare(on, off);
  check(`${label}: the picture changes only where the watch is`, c.outside === 0 && (c.diff > 0 || mayHide),
    c.diff ? `${c.diff} pixels differ, ${c.outside} outside the watch's area ${JSON.stringify(c.box)}` : 'the watch is out of the picture here, nothing differs');
}
function sameBones(label, a, b) {
  const same = a.hashes.filter((h, i) => h === b.hashes[i]).length;
  check(`${label}: every hand bone sits exactly the same in every frame, watch on or off`, a.worn && !b.worn && same === a.hashes.length && a.hashes.length === b.hashes.length && same > 0,
    `${same} of ${a.hashes.length} frames${a.worn && !b.worn ? '' : ' (the watch is not worn on exactly one side)'}`);
}
const twoShots = (root, camera) => {
  const watch = []; root.traverse(o => { if (o.name === 'watch') watch.push(o); });
  const cam = __fp.still(camera), was = watch.map(w => w.visible);
  const on = __fp.shot(root, cam, 960, 600);
  watch.forEach(w => { w.visible = false; });
  const off = __fp.shot(root, cam, 960, 600);
  watch.forEach((w, i) => { w.visible = was[i]; });
  return [on, off];
};

// ---------- the desk: typing, on frames run here ----------
// Two fresh pairs of desk hands on the page's own code, one wearing my watch and one with none, made and run together
// on the same hand-run clock (the hands' idle sway follows their own clock), every key reaching both.
async function deskMake() {
  const { makeDeskHands } = await import('/src/deskhands.js');
  const L = __loft, base = { scene: L.scene, world: L.world, renderer: L.renderer, camera: L.camera };
  // The page's own desk hands already work the keyboard's keys; these two leave the baked keyboard alone (hidden from
  // them by name while they build).
  const baked = [];
  L.scene.traverse(o => { if (o.name === 'studio_baked') baked.push(o); });
  baked.forEach(o => { o.name = 'studio_baked_hidden'; });
  const on = makeDeskHands({ ...base, me: L.me }), off = makeDeskHands({ ...base, me: { root: L.me.root, watchKit: () => ({ parts: [], wear() {} }) } });
  window.__deskPair = { on, off, hashes: { on: [], off: [] }, near: {}, where: {} };
  await Promise.all([on.ready(), off.ready()]);
  baked.forEach(o => { o.name = 'studio_baked'; });
}
function deskRun([from, to]) {
  const D = __deskPair, rnd = Math.random, words = 'the quick brown fox jumps over the lazy dog';
  const roots = h => ['realhand_left', 'realhand_right'].map(n => h.group.getObjectByName(n)), P = __fp.parts(roots(D.on)), watch = P.watch[0];
  D.worn = !!watch?.visible;
  if (!D.still) {
    D.on.group.updateMatrixWorld(true);
    const box = new __fp.THREE.Box3().setFromObject(D.on.group).expandByScalar(0.1), merged = [];
    __loft.scene.traverse(o => { if (o.isMesh && /^merged_/.test(o.name)) merged.push(o); });
    D.still = __fp.crop(__now([...__loft.world.deskThings, ...merged]), box);
  }
  Math.random = () => 0.5;
  for (let f = from; f < to; f++) {
    if (f >= 40 && f < 40 + words.length * 7 && (f - 40) % 7 === 0) {
      const ch = words[(f - 40) / 7], code = ch === ' ' ? 'Space' : 'Key' + ch.toUpperCase();
      dispatchEvent(new KeyboardEvent('keydown', { code, key: ch }));
      dispatchEvent(new KeyboardEvent('keyup', { code, key: ch }));
    }
    for (const k of ['on', 'off']) { D[k].tick(1 / 60, true, false); D[k].group.updateMatrixWorld(true); D.hashes[k].push(__fp.hash(roots(D[k]), D[k].group)); }
    if (D.worn && f % 3 === 0) __fp.closest(D, `frame ${f}`, __now([watch]), { hands: __now(P.hands), sleeves: __now(P.sleeves), 'desk and keyboard': D.still });
  }
  Math.random = rnd;
  return { on: { hashes: D.hashes.on, worn: D.worn }, off: { hashes: D.hashes.off, worn: false }, near: D.near, where: D.where };
}
async function desk(pages) {
  const { p } = pages[0];
  await p.evaluate(() => __loft.useDesk());
  await p.waitForFunction(() => __loft.mode === 'desk', null, { timeout: 60000 });
  await p.evaluate(deskMake);
  await p.waitForFunction(() => __deskPair.on.loaded && __deskPair.off.loaded, null, { timeout: 60000 });
  await p.evaluate(deskRun, [0, 160]);
  const shots = await p.evaluate(`(${twoShots})(__deskPair.on.group, __loft.camera)`);
  const r = await p.evaluate(deskRun, [160, 420]);
  sameBones('desk, typing', r.on, r.off);
  samePictures('desk, typing (frame 160)', shots);
  check('desk: the watch never touches a hand, a sleeve, the keyboard or the desk', clear(r) && Object.keys(r.near).length === 3, nearest(r));
  await p.evaluate(() => { for (const h of [__deskPair.on, __deskPair.off]) h.group.removeFromParent(); __loft.leaveDesk(); });
  await p.waitForFunction(() => __loft.mode === 'walk', null, { timeout: 30000 });
  // His pictures: the page's own desk hands, sitting and typing, watch worn and not.
  await both(pages, () => __loft.useDesk());
  await waitBoth(pages, () => __loft.mode === 'desk' && __deskHands.loaded);
  await Promise.all(pages.map(({ p: q }) => q.waitForTimeout(2500)));
  for (const ch of 'hello') await Promise.all(pages.map(({ p: q }) => q.keyboard.press('Key' + ch.toUpperCase())));
  await Promise.all(pages.map(({ p: q }) => q.waitForTimeout(150)));
  await snap(pages, 'desk-typing');
  // And in gold, once earned, on the watch-on page. The desk's watch wears its own copies of my materials, in my colours
  // and gold, whose lamp highlight is held to a glint.
  const deskDress = () => p.evaluate(names => {
    const pairs = [];
    __deskHands.group.traverse(o => { if (o.isMesh && o.userData.wears) pairs.push([o.material, o.userData.wears]); });
    const same = pairs.length > 0 && pairs.every(([m, s]) => m !== s && m.color.equals(s.color) && m.metalness === s.metalness && m.roughness === s.roughness && m.envMap === s.envMap);
    const golden = pairs.filter(([m]) => m.envMap && m.metalness >= 0.85 && m.roughness <= 0.28).map(([m]) => m.name).sort().join('+');
    return { same, glint: pairs.every(([m]) => m.customProgramCacheKey() === 'desk-glint'), gold: golden === [...names].sort().join('+'), golden };
  }, WATCH_MATS);
  const plainDesk = await deskDress();
  await p.evaluate(() => { window.__had = { unlocked: __loft.progress.unlocked, colour: __loft.me.look.colours.watch }; __loft.progress.unlocked = () => ['gold']; __loft.me.setLook({ colours: { watch: 'gold' } }); });
  await p.waitForTimeout(400);
  await p.screenshot({ path: `${OUT}/desk-typing-gold.png` });
  const goldDesk = await deskDress();
  check("desk: the watch wears my colours and gold in its own materials, the lamps' highlight held to a glint", plainDesk.same && plainDesk.glint && !plainDesk.golden && goldDesk.same && goldDesk.glint && goldDesk.gold,
    `plain: ${plainDesk.same ? 'as mine' : 'NOT AS MINE'}, ${plainDesk.glint ? 'glint' : 'NO GLINT'}; gold: ${goldDesk.same ? 'as mine' : 'NOT AS MINE'}, gold on ${goldDesk.golden || 'nothing'}`);
  await p.evaluate(() => { __loft.progress.unlocked = __had.unlocked; __loft.me.setLook({ colours: { watch: __had.colour } }); delete window.__had; });
  await both(pages, () => __loft.leaveDesk());
  await Promise.all(pages.map(({ p: q }) => q.waitForTimeout(1500)));
}

// ---------- the range: every gun drawn, idle, aimed, fired, reloaded and aimed again ----------
// On both pages from before the gun is picked, on the clock run by hand; each bone is taken in the eye's own space.
async function gunRun(script) {
  const R = __loft.range, g = R.gun, roots = [g.hands.right.root, g.hands.left.root], P = __fp.parts(roots), watch = P.watch[0];
  const res = ((window.__gunRuns ||= {})[g.id] ||= { hashes: [], worn: !!watch?.visible, near: {}, where: {}, shared: {}, hidden: { near: {}, where: {}, shared: {} }, sight: 9, inView: 0, aim: 0, phases: [], sleeveSeen: {} });
  const v = new __fp.THREE.Vector3(), rnd = Math.random, left = __fp.parts([g.hands.left.root]), right = __fp.parts([g.hands.right.root]);
  const cuff = watch && __fp.under(watch, right.sleeves[0]);
  Math.random = () => 0.5;
  for (const [n, act] of script) {
    if (act?.[0] === 'key') { dispatchEvent(new KeyboardEvent('keydown', { code: act[1] })); dispatchEvent(new KeyboardEvent('keyup', { code: act[1] })); } else if (act) R.press(act[0], act[1]);
    for (let i = 0; i < n; i++) {
      R.advance(1 / 60);
      await new Promise(r => requestAnimationFrame(() => r()));
      g.scene.updateMatrixWorld(true);
      res.hashes.push(__fp.hash(roots, g.camera));
      res.aim = Math.max(res.aim, g.aim);
      if (res.phases.at(-1) !== R.debug.weapon.phase + '/' + R.state) res.phases.push(R.debug.weapon.phase + '/' + R.state);
      // Each sleeve runs off the picture in every frame: its far end never in view, and it never cut open by the
      // camera's near plane where it shows (both would show where the sleeve stops).
      for (const side of ['left', 'right']) {
        const cloth = g.hands[side].root.getObjectByName('sleeve')?.children[1];
        if (!cloth) continue;
        const A = cloth.geometry.attributes.position, ring = 27;
        let end = false, cut = false;
        for (let k = 0; k < A.count; k++) {
          v.fromBufferAttribute(A, k).applyMatrix4(cloth.matrixWorld).applyMatrix4(g.camera.matrixWorldInverse);
          const ahead = -v.z;
          if (ahead <= g.camera.near) continue;
          v.applyMatrix4(g.camera.projectionMatrix);
          if (Math.abs(v.x) >= 1 || Math.abs(v.y) >= 1) continue;
          if (k >= A.count - ring) end = true;
          if (ahead < g.camera.near + 0.02) cut = true;
        }
        if (end || cut) (res.sleeveSeen[side] ||= { frames: 0, from: `${R.debug.weapon.phase} frame ${res.hashes.length}${end ? ', its end' : ''}${cut ? ', cut open' : ''}` }).frames++;
      }
      if (!res.worn || res.hashes.length % 2) continue;
      // Whether any of the watch is in the picture, and while aiming how near the middle it comes.
      let seen = false, sight = 9;
      watch.traverse(m => {
        if (!m.isMesh) return;
        const A = m.geometry.attributes.position;
        for (let k = 0; k < A.count; k += 3) {
          v.fromBufferAttribute(A, k).applyMatrix4(m.matrixWorld).project(g.camera);
          if (v.z >= 1) continue;
          if (Math.abs(v.x) < 1 && Math.abs(v.y) < 1) seen = true;
          sight = Math.min(sight, Math.hypot(v.x * g.camera.aspect, v.y));
        }
      });
      if (seen) res.inView++;
      if (g.aim > 0.9) res.sight = Math.min(res.sight, sight);
      const label = `${R.debug.weapon.phase} frame ${res.hashes.length}`, into = seen ? res : res.hidden;
      // A touch where the bare cuff under the watch is itself already in the other arm or the gun (the pose's own, the same
      // with no watch) is counted apart; every other touch counts, and always one on its own arm's hand or sleeve.
      const w = __now([watch]), sets = { hands: __now(P.hands), sleeves: __now(P.sleeves), gun: __now([g.model]) };
      const bare = { hands: () => __now(left.hands), sleeves: () => __now(left.sleeves), gun: () => sets.gun };
      const mine = { hands: () => __now(right.hands), sleeves: () => __now(right.sleeves), gun: () => [] };
      for (const [k, set] of Object.entries(sets)) {
        const d = __gap(w, set, 0.02), least = __fp.LEAST[k];
        if (d < least && __gap(w, mine[k](), 0.02) >= least && __gap(cuff(), bare[k](), 0.01) < least) { (into.shared[k] ||= { frames: 0, from: label }).frames++; continue; }
        if (!(k in into.near) || d < into.near[k]) { into.near[k] = d; into.where[k] = label; }
      }
    }
  }
  Math.random = rnd;
  return { id: g.id, hashes: res.hashes, worn: res.worn, near: res.near, where: res.where, shared: res.shared, hidden: res.hidden, sight: res.sight, inView: res.inView, frames: res.hashes.length, aim: res.aim, phases: res.phases, sleeveSeen: res.sleeveSeen };
}
// The sniper's whole look over, on both pages: every frame the stock stays clear of the right hand, the bare sleeve and
// the watch, and the hands sit the same with the watch on or off.
async function lookOverRun() {
  const R = __loft.range, g = R.gun, roots = [g.hands.right.root, g.hands.left.root], right = __fp.parts([g.hands.right.root]);
  const stock = [];
  g.model.traverse(o => { if (o.isMesh && /^LNG_(stock|butt|cheek)/.test(o.name)) stock.push(o); });
  const step = async () => { R.advance(1 / 60); await new Promise(r => requestAnimationFrame(() => r())); g.scene.updateMatrixWorld(true); };
  for (let i = 0; i < 90; i++) await step();
  const out = { hashes: [], rows: [], worn: !!right.watch[0]?.visible, began: false }, rnd = Math.random;
  Math.random = () => 0.5;
  dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF' })); dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyF' }));
  for (let i = 0; i < 210; i++) {
    await step();
    out.began ||= g.inspecting;
    out.hashes.push(__fp.hash(roots, g.camera));
    const S = __now(stock), gap = set => +(__gap(S, __now(set), 0.03) * 1000).toFixed(1);
    out.rows.push([gap(right.hands), gap(right.sleeves), out.worn ? gap(right.watch) : null]);
  }
  Math.random = rnd;
  return out;
}
async function lookOver(pages) {
  const [a, c] = await both(pages, lookOverRun);
  sameBones('range, sniper, the whole look over', a, c);
  const least = (r, k) => Math.min(...r.rows.map(x => x[k]));
  console.log("(range, sniper, look over: the stock's closest to the right hand, the bare sleeve and the watch, mm, frame by frame)");
  for (let i = 0; i < a.rows.length; i += 6) console.log('  ' + a.rows.slice(i, i + 6).map((x, j) => `${String(i + j).padStart(3)}: ${x.join('/')}`).join('   '));
  const ok = a.began && [0, 1, 2].every(k => least(a, k) >= 2) && [0, 1].every(k => least(c, k) >= 2);
  check('range, sniper: through the whole look over the stock stays 2 mm or more from the hand, the bare sleeve and the watch, watch on and off', ok,
    `closest: hand ${least(a, 0)} mm, sleeve ${least(a, 1)} mm, watch ${least(a, 2)} mm (watch off: hand ${least(c, 0)}, sleeve ${least(c, 1)})${a.began ? '' : ', THE LOOK OVER NEVER STARTED'}`);
}

// The watch in the hand takes my watch's colours, a plain one and gold once earned, in the range's own copy of its
// materials; a picture of it in gold, looked over (on the watch-on page only, after the two pages are compared).
const WATCH_MATS = ['M_Watch', 'M_Watch_Strap'];
async function dressed(p, id) {
  const set = c => p.evaluate(([c, names]) => {
    const me = __loft.me, watch = __loft.range.gun.hands.right.root.getObjectByName('watch'), pairs = [];
    window.__had ||= { unlocked: __loft.progress.unlocked, colour: me.look.colours.watch };
    __loft.progress.unlocked = () => ['gold'];
    me.setLook({ colours: { watch: c } });
    watch.traverse(o => { if (o.userData.wears) pairs.push([o.material, o.userData.wears]); });
    const same = pairs.length > 0 && pairs.every(([m, s]) => m !== s && m.color.equals(s.color) && m.metalness === s.metalness && m.roughness === s.roughness && m.envMap === s.envMap);
    const golden = [...new Set(pairs.filter(([m]) => m.envMap && m.metalness >= 0.85 && m.roughness <= 0.28).map(([m]) => m.name))].sort();
    return { same, golden, gold: golden.join() === [...names].sort().join() };
  }, [c, WATCH_MATS]);
  const plain = await set('#2a6f97'), gold = await set('gold');
  check(`range, ${id}: the watch in the hand wears my watch's colour, and gold once earned`, plain.same && !plain.golden.length && gold.same && gold.gold,
    `plain: ${plain.same ? 'same as mine' : 'NOT AS MINE'}, gold on ${plain.golden.join('+') || 'nothing'}; gold: ${gold.same ? 'same as mine' : 'NOT AS MINE'}, gold on ${gold.golden.join('+') || 'nothing'}`);
  await p.evaluate(gunRun, [[1, ['key', 'KeyF']], [70, null]]);
  await p.waitForTimeout(200);
  await p.screenshot({ path: `${OUT}/range-${id}-looked over-gold.png` });
  await p.evaluate(() => { __loft.progress.unlocked = __had.unlocked; __loft.me.setLook({ colours: { watch: __had.colour } }); delete window.__had; });
}
async function range(pages) {
  await both(pages, () => __loft.range.load());
  // Every gun's every move on the hand-run clock, from before the pistol (in the hand on arriving) first moves.
  await both(pages, () => __loft.range.film(true));
  await both(pages, () => { if (!__loft.world.doors.secret.open) __loft.act('secret'); });
  await Promise.all(pages.map(({ p }) => p.waitForTimeout(1500)));
  for (const { p } of pages) {
    const at = await p.evaluate(() => __loft.meta.interact.find(i => i.id === 'range').at);
    await p.evaluate(v => { __loft.pos.set(v.x, v.y + 0.05, v.z); }, b2t(...at));
  }
  await Promise.all(pages.map(({ p }) => p.waitForTimeout(400)));
  await both(pages, () => __loft.act('range'));
  await Promise.all(pages.map(({ p }) => p.waitForTimeout(1200)));
  await waitBoth(pages, () => __loft.mode === 'range' && document.querySelectorAll('.rg-guns button').length > 0);
  // A first run to the pause card (the card the guns are picked from below); the pistol goes last, picked afresh.
  await both(pages, () => document.querySelector('.rg-card .rg-acts button.go').click());
  await both(pages, async () => { for (let i = 0; i < 600 && __loft.range.state !== 'play'; i++) { __loft.range.advance(1 / 60); await new Promise(r => requestAnimationFrame(() => r())); } });
  await both(pages, () => __loft.range.escape());
  await Promise.all(pages.map(({ p }) => p.waitForTimeout(300)));
  await both(pages, () => [...document.querySelectorAll('.rg-card .rg-acts button')].find(x => x.textContent === 'Stages').click());
  await Promise.all(pages.map(({ p }) => p.waitForTimeout(300)));
  const ids = await pages[0].p.evaluate(async () => Object.keys((await import('/src/pure/rigs.js')).RIGS));
  ids.push(ids.shift());
  const shoot = `(${twoShots})(__loft.range.gun.scene, __loft.range.gun.camera)`;
  for (const id of ids) {
    const name = await pages[0].p.evaluate(async g => (await import('/src/pure/arsenal.js')).GUN[g].name, id);
    await both(pages, () => __loft.range.film(true));
    await both(pages, n => [...document.querySelectorAll('.rg-guns button')].find(x => x.textContent === n).click(), name);
    await waitBoth(pages, g => __loft.range.held === g && __loft.range.gun?.id === g, id);
    await both(pages, () => document.querySelector('.rg-card .rg-acts button.go').click());
    // The count-down, the gun at rest, aimed (a picture), fired three times while aimed, reloaded (a picture), looked
    // over (a picture), at rest and aimed again.
    await both(pages, async () => { for (let i = 0; i < 600 && __loft.range.state !== 'play'; i++) { __loft.range.advance(1 / 60); await new Promise(r => requestAnimationFrame(() => r())); } });
    const pics = {};
    const picture = async (label, script) => {
      await both(pages, gunRun, script);
      pics[label] = await pages[0].p.evaluate(shoot);
      await Promise.all(pages.map(({ p }) => p.waitForTimeout(200)));
      if (id === 'pistol') await snap(pages, `range-${id}-${label}`);
    };
    await both(pages, gunRun, [[30, null]]);
    await picture('aimed', [[44, ['aim', true]]]);
    await both(pages, gunRun, [[1, ['fire', true]], [12, ['fire', false]], [1, ['fire', true]], [12, ['fire', false]], [1, ['fire', true]], [12, ['fire', false]], [24, ['aim', false]]]);
    await picture('reloading', [[1, ['reload', true]], [40, ['reload', false]]]);
    await both(pages, gunRun, [[150, null]]);
    await picture('looked over', [[1, ['key', 'KeyF']], [70, null]]);
    const [a, c] = await both(pages, gunRun, [[120, null], [40, ['aim', true]], [20, ['aim', false]]]);
    sameBones(`range, ${id}`, a, c);
    check(`range, ${id}: the hands really moved through the run (${a.phases.join(' > ')}), aiming fully`, new Set(a.hashes).size > a.hashes.length / 2 && a.aim > 0.99, `${new Set(a.hashes).size} different poses in ${a.hashes.length} frames, aimed up to ${a.aim.toFixed(2)}`);
    for (const [label, two] of Object.entries(pics)) samePictures(`range, ${id}, ${label}`, two, true);
    check(`range, ${id}: in the picture the watch never touches a hand, a sleeve or the gun, but where the bare cuff under it already does`, clear(a),
      `in view in ${a.inView} of ${Math.floor(a.frames / 2)} frames looked at${a.inView ? '; closest: ' + nearest(a) : ''}${shared(a)}`);
    console.log(`(range, ${id}, out of the picture: ${nearest(a.hidden)}${shared(a.hidden)})`);
    check(`range, ${id}: while aiming the watch stays well off the sight and the cross in the middle`, a.sight > 0.35, a.sight < 9 ? `closest ${a.sight.toFixed(2)} of the picture's height from its middle` : 'not aimed');
    // His note (2026-12-02): on the long guns the left sleeve ended in view, as if the arm came out of nowhere.
    check(`range, ${id}: both sleeves run off the picture through every move, their ends never in view`, !Object.keys(a.sleeveSeen).length && !Object.keys(c.sleeveSeen).length, JSON.stringify({ watch: a.sleeveSeen, bare: c.sleeveSeen }));
    if (id === 'sniper') await lookOver(pages);
    if (id === ids.at(-1)) await dressed(pages[0].p, id);
    await both(pages, () => { __loft.range.film(false); __loft.range.escape(); });
    await Promise.all(pages.map(({ p }) => p.waitForTimeout(300)));
    await both(pages, () => [...document.querySelectorAll('.rg-card .rg-acts button')].find(x => x.textContent === 'Stages').click());
    await Promise.all(pages.map(({ p }) => p.waitForTimeout(300)));
  }
  await both(pages, () => __loft.range.exit());
  await Promise.all(pages.map(({ p }) => p.waitForTimeout(1500)));
}

// ---------- the saber: in the hand, lit and swung, with no hands drawn ----------
async function saber(pages) {
  const at = require('../web/assets/world.json').interact.find(i => i.id === 'vader').at;
  // saber.js and the modules of ours it brings in (the hilt in the hand, the knight's parts): none of them builds hands.
  const srcs = await pages[0].p.evaluate(async () => {
    const text = async f => (await fetch('/src/' + f)).text(), main = await text('saber.js'), out = { 'saber.js': main };
    for (const [, f] of main.matchAll(/from '\.\/([\w/]+\.js)'/g)) out[f] = await text(f);
    return out;
  });
  const hands = Object.keys(srcs).filter(f => /realhand|makeSleeve|makeWatch|makeRealHand/.test(srcs[f]));
  check('saber: the saber view builds no first-person hands, so it has no watch to come near the hilt', hands.length === 0,
    hands.length ? `${hands.join(', ')} now use the hands: give the watch a clearance check against the hilt here` : `looked in ${Object.keys(srcs).join(', ')}`);
  for (const { p } of pages) {
    await p.evaluate(v => { __loft.pos.set(v.x, v.y + 0.05, v.z); }, b2t(...at));
    await p.waitForTimeout(600);
    await p.keyboard.press('KeyE');
    await p.waitForTimeout(1300);
    await p.keyboard.press('Space');
    await p.waitForTimeout(500);
    await p.mouse.move(300, 600);
    await p.waitForTimeout(200);
    await p.mouse.move(1000, 250, { steps: 4 });
    await p.waitForTimeout(400);
  }
  const held = await both(pages, () => {
    let watches = 0;
    __loft.scene.traverse(o => { if (o.name !== 'watch') return; let on = true; for (let x = o; x; x = x.parent) on = on && x.visible; if (on) watches++; });
    return { mode: __loft.mode, lit: __saber.lit, watches };
  });
  check('saber: held and lit, and no watch of the hands is drawn anywhere', held.every(h => h.mode === 'saber' && h.lit && h.watches === 0), JSON.stringify(held));
  await snap(pages, 'saber-held');
}

(async () => {
  const b = await launch(pw.chromium, { channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
  try {
    const pages = [await open(b, true), await open(b, false)];
    if (want('desk')) await desk(pages);
    if (want('range')) await range(pages);
    if (want('saber')) await saber(pages);
    for (const [i, { errs }] of pages.entries()) check(`watch ${i ? 'off' : 'on'}: no page errors`, errs.length === 0, errs.slice(0, 4).join(' | '));
  } finally { await b.close(); }
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
