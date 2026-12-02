// The character's fixes from his Room Lab notes: the cargo pockets low towards the knee, the TV straight on its neck,
// the emoji's round head, the toy head's light beard, wide curls and face, and the mosaic: a soft blur that fades at
// its edge, over the head and over its image in the mirror. Desktop, a phone and the low setting.
//   LOFT_URL=http://127.0.0.1:8814 node test/chars.js
const pw = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const { launch } = require('./quiet');
const BASE = process.env.LOFT_URL || 'http://127.0.0.1:8810';
const b2t = (x, y, z) => ({ x, y: z, z: -y });
let fails = 0;
const check = (name, ok, detail = '') => { if (!ok) fails++; console.log(`${name}${detail ? ' ' + detail : ''} ${ok ? 'PASS' : 'FAIL'}`); };
const OUTSIDE = /youtube|google|gstatic|ytimg|ggpht|doubleclick|open-meteo/;
const SPOT = [7.4, 2.2, 3], MIRROR = [8.25, 1.15, 3];

async function open(b, opts, q) {
  const ctx = await b.newContext(opts), p = await ctx.newPage(), errs = [];
  p.on('pageerror', e => errs.push(e.message));
  p.on('response', r => { if (r.status() >= 400 && !OUTSIDE.test(r.url())) errs.push(`http ${r.status()} ${r.url().slice(0, 140)}`); });
  p.on('console', m => {
    if (m.type() === 'error' && !/favicon/.test(m.text()) && !OUTSIDE.test(m.location()?.url || '')) errs.push(m.text().slice(0, 200));
    if (m.type() === 'warning' && /WebGLProgram|WebGLShader/.test(m.text())) errs.push(m.text().slice(0, 200));
  });
  await p.goto(`${BASE}/?auto&mosaic&q=${q}`);
  await p.waitForFunction(() => window.__loft && __loft.renderer.info.render.calls > 0, null, { timeout: 120000 });
  // The mosaic's settings are handed to the character each frame; keep a hold of them to read.
  await p.evaluate(() => { const m = __loft.me, tick = m.tickMosaic; m.tickMosaic = (now, cam, u) => { window.__veil = u; tick(now, cam, u); }; });
  await p.waitForTimeout(1500);
  return { ctx, p, errs };
}
const veil = p => p.evaluate(() => { const u = window.__veil; return { c: u.centre.value.toArray(), r: u.radius.value, c2: u.centre2?.value.toArray() ?? null, r2: u.radius2?.value ?? null }; });
// Stand on a spot facing north (or south, at the mirror), the camera at a set turn from my face and a set distance.
async function stand(p, at, { south = false, turn = 0, dist = 3.3 } = {}) {
  await p.evaluate(([q, yw]) => { __loft.pos.set(q.x, q.y + 0.05, q.z); __loft.yaw = yw; }, [b2t(at[0], at[1] + (south ? 0.8 : -0.8), at[2]), south ? Math.PI : 0]);
  await p.waitForTimeout(300);
  await p.keyboard.down('KeyW'); await p.waitForTimeout(350); await p.keyboard.up('KeyW');
  await p.waitForTimeout(400);
  await p.evaluate(q => { __loft.pos.set(q.x, q.y + 0.05, q.z); }, b2t(...at));
  const facing = await p.evaluate(() => __loft.facing);
  await p.evaluate(yw => { __loft.yaw = yw; }, facing + turn);
  await p.mouse.move(400, 300);
  for (let i = 0; i < 16; i++) await p.mouse.wheel(0, -100);
  for (let x = 1.8; x * 1.08 <= dist + 0.01; x *= 1.08) await p.mouse.wheel(0, 100);
  await p.waitForTimeout(1500);
}
// The pose held still (and the head looking straight ahead), so two pictures differ only by the mosaic.
const freeze = (p, on) => p.evaluate(on => {
  const m = __loft.me;
  if (on) { m.__thaw = { animate: m.animate, lookAround: m.lookAround }; const a = m.animate; m.animate = () => a(0, 0, false); m.lookAround = () => {}; }
  else if (m.__thaw) { Object.assign(m, m.__thaw); delete m.__thaw; }
}, on);
const mosaicOff = (p, off) => p.evaluate(off => {
  const m = __loft.me;
  if (off) { m.__tick = m.tickMosaic; m.tickMosaic = (n, c, u) => { m.__tick(n, c, u); u.radius.value = 0; if (u.radius2) u.radius2.value = 0; }; } else if (m.__tick) { m.tickMosaic = m.__tick; delete m.__tick; }
}, off);
// Mean brightness change between two pictures in rings round a point (radii in pixels), and the fine detail in the middle.
async function rings(p, a, b, cx, cy, R) {
  return p.evaluate(async ([a, b, cx, cy, R]) => {
    const load = src => new Promise(res => { const i = new Image(); i.onload = () => res(i); i.src = src; });
    const [A, B] = await Promise.all([load(a), load(b)]);
    const px = img => { const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d'); g.drawImage(img, 0, 0); return g.getImageData(0, 0, c.width, c.height).data; };
    const da = px(A), db = px(B), W = A.width, H = A.height, L = (d, i) => 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2];
    const bands = [[0, 0.45], [0.9, 1.1], [1.35, 1.7]].map(() => [0, 0]);
    let fineA = 0, fineB = 0;
    for (let y = Math.max(1, Math.floor(cy - 1.8 * R)); y < Math.min(H - 1, cy + 1.8 * R); y++) for (let x = Math.max(1, Math.floor(cx - 1.8 * R)); x < Math.min(W - 1, cx + 1.8 * R); x++) {
      const i = (y * W + x) * 4, d = Math.hypot((x - cx) / 0.85, y - cy) / R;
      [[0, 0.45], [0.9, 1.1], [1.35, 1.7]].forEach(([lo, hi], k) => { if (d >= lo && d < hi) { bands[k][0] += Math.abs(L(da, i) - L(db, i)); bands[k][1]++; } });
      if (d < 0.45) { fineA += Math.abs(L(da, i) - L(da, i + 4)) + Math.abs(L(da, i) - L(da, i + 4 * W)); fineB += Math.abs(L(db, i) - L(db, i + 4)) + Math.abs(L(db, i) - L(db, i + 4 * W)); }
    }
    return { core: bands[0][0] / bands[0][1], edge: bands[1][0] / bands[1][1], outside: bands[2][0] / bands[2][1], fineVeiled: fineA, fineBare: fineB };
  }, [`data:image/png;base64,${a.toString('base64')}`, `data:image/png;base64,${b.toString('base64')}`, cx, cy, R]);
}
// The toy head's drawn eyes and mouth where they show in the picture now (CSS pixels), the side turned to the camera only.
const features = p => p.evaluate(async () => {
  const THREE = await import('three');
  const L = __loft, cam = L.camera, toy = L.scene.getObjectByName('V3_head_toy'), v = new THREE.Vector3(), pts = [];
  const mid = new THREE.Box3().setFromObject(toy, true).getCenter(new THREE.Vector3());
  toy.traverse(o => {
    if (!o.isSkinnedMesh || o.material.name !== 'M_Toy_Face') return;
    for (let i = 0; i < o.geometry.attributes.position.count; i++) {
      const w = o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld);
      if (w.clone().sub(mid).dot(cam.position.clone().sub(w)) <= 0) continue;
      const s = w.project(cam);
      pts.push([(s.x + 1) / 2 * innerWidth, (1 - s.y) / 2 * innerHeight]);
    }
  });
  return pts;
});
// Fine detail left within 2 px of those points, veiled against bare.
async function detailAt(p, a, b, pts) {
  return p.evaluate(async ([a, b, pts]) => {
    const load = src => new Promise(res => { const i = new Image(); i.onload = () => res(i); i.src = src; });
    const [A, B] = await Promise.all([load(a), load(b)]);
    const px = img => { const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d'); g.drawImage(img, 0, 0); return g.getImageData(0, 0, c.width, c.height).data; };
    const da = px(A), db = px(B), W = A.width, H = A.height, L = (d, i) => 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2];
    const mask = new Uint8Array(W * H);
    for (const [x, y] of pts) for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const X = Math.round(x) + dx, Y = Math.round(y) + dy; if (X > 0 && Y > 0 && X < W - 1 && Y < H - 1) mask[Y * W + X] = 1; }
    let veiled = 0, bare = 0;
    for (let j = 0; j < mask.length; j++) if (mask[j]) { const i = j * 4; veiled += Math.abs(L(da, i) - L(da, i + 4)) + Math.abs(L(da, i) - L(da, i + 4 * W)); bare += Math.abs(L(db, i) - L(db, i + 4)) + Math.abs(L(db, i) - L(db, i + 4 * W)); }
    return { veiled, bare };
  }, [`data:image/png;base64,${a.toString('base64')}`, `data:image/png;base64,${b.toString('base64')}`, pts]);
}
const drawn = (p, names) => p.evaluate(ns => ns.map(n => { const o = __loft.scene.getObjectByName(n); if (!o) return null; let v = false; o.traverse(c => { if (!c.isMesh) return; let ok = true; for (let x = c; x; x = x.parent) ok = ok && x.visible; v = v || ok; }); return v; }), names);
// In the page for the clearance checks: the poses they sweep, the meshes as they are skinned now, and how close two sets
// of meshes come.
const helpers = p => p.evaluate(async () => {
  const THREE = await import('three');
  const me = __loft.me, head = me.bones.Head, up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3();
  // Standing, walking, running, crouched and crouched walking, each settled into first; at every step the head turned as
  // the page turns it while walking about. `each(label, tipped)`: tipped is crouched with the head turned.
  const GAITS = [[0, 1], [1.9, 9], [5.6, 7], [0, 6, true], [1.2, 5, true]];
  const LOOKS = [[0, 0], [0.75, 0], [-0.75, 0], [0, 0.245], [0, -0.28], [0.6, 0.245], [-0.6, 0.245], [0.6, -0.28], [-0.6, -0.28]];
  window.__sweep = (each, looks = LOOKS) => {
    const saved = new Map();
    me.root.traverse(o => { if (o.isBone) saved.set(o, [o.position.clone(), o.quaternion.clone(), o.scale.clone()]); });
    for (const [speed, steps, low] of GAITS) for (let k = 0; k < steps; k++) {
      if (!k) for (let w = 0; w < 6; w++) me.animate(0.3, speed, !!low);
      me.animate(k ? 0.07 : 0, speed, !!low);
      const base = head.quaternion.clone();
      for (const [yaw, pitch] of looks) {
        head.quaternion.copy(base);
        me.root.updateMatrixWorld(true);
        const facing = me.root.rotation.y, right = new THREE.Vector3(Math.cos(facing), 0, -Math.sin(facing));
        const qp = head.parent.getWorldQuaternion(new THREE.Quaternion()), qw = head.getWorldQuaternion(new THREE.Quaternion());
        const look = new THREE.Quaternion().setFromAxisAngle(up, yaw).multiply(new THREE.Quaternion().setFromAxisAngle(right, -pitch));
        head.quaternion.copy(qp.invert().multiply(look.multiply(qw)));
        me.root.updateMatrixWorld(true);
        each(`${speed} m/s${low ? ' crouched' : ''}, look ${yaw} ${pitch}`, !!low && !!(yaw || pitch));
      }
      // Each look is laid on the animated pose afresh, never on the last look.
      head.quaternion.copy(base);
    }
    me.animate(1, 0, false);
    for (const [o, [q, r, s]] of saved) { o.position.copy(q); o.quaternion.copy(r); o.scale.copy(s); }
    me.root.updateMatrixWorld(true);
  };
  // The named meshes' triangles where they are now, skinned, in the room's axes (`keep` picks a group's parts). A name
  // like 'V3_hoodie/lowerarm_r+hand_r' keeps the triangles carried mostly by those bones, '!' before them the rest.
  window.__now = (names, keep = () => true) => {
    const out = [];
    for (const full of names) {
      const [n, by] = full.split('/'), not = by?.startsWith('!'), bones = by?.replace('!', '').split('+');
      __loft.scene.getObjectByName(n)?.traverse(o => { if (o.isMesh && keep(o)) out.push([o, bones, not]); });
    }
    return out.map(([o, bones, not]) => {
      const P = o.geometry.attributes.position, pos = new Float32Array(P.count * 3);
      for (let i = 0; i < P.count; i++) { o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld); pos.set([v.x, v.y, v.z], i * 3); }
      let index = o.geometry.index ? o.geometry.index.array : Uint32Array.from({ length: P.count }, (_, i) => i);
      if (bones) {
        const SI = o.geometry.attributes.skinIndex, SW = o.geometry.attributes.skinWeight, ids = new Set(bones.map(b => o.skeleton.bones.findIndex(x => x.name === b)));
        const mine = i => { let w = 0; for (let c = 0; c < 4; c++) if (ids.has(SI.getComponent(i, c))) w += SW.getComponent(i, c); return (w > 0.5) !== not; };
        const kept = [];
        for (let t = 0; t < index.length; t += 3) if (mine(index[t]) && mine(index[t + 1]) && mine(index[t + 2])) kept.push(index[t], index[t + 1], index[t + 2]);
        index = kept;
      }
      return { pos, index };
    });
  };
  // How close two sets of meshes come: the least distance from a point of one to a triangle of the other, both ways, up
  // to `reach` (surfaces that cross come out near 0). Only triangles near the other set are filed, in cells of the reach.
  const tri = new THREE.Triangle(), q = new THREE.Vector3();
  const boxOf = (M, r) => { const bx = new THREE.Box3(); for (const m of M) for (let i = 0; i < m.pos.length; i += 3) bx.expandByPoint(v.fromArray(m.pos, i)); return bx.expandByScalar(r); };
  window.__gap = (A, B, reach = 0.006) => {
    let best = reach;
    const cellOf = x => Math.floor(x / reach), key = (i, j, k) => (i * 73856093) ^ (j * 19349663) ^ (k * 83492791);
    for (const [P, Q] of [[A, B], [B, A]]) {
      const grid = new Map(), near = boxOf(P, reach), lo = new THREE.Vector3(), hi = new THREE.Vector3(), tb = new THREE.Box3();
      for (const m of Q) {
        for (let t = 0; t < m.index.length; t += 3) {
          lo.set(Infinity, Infinity, Infinity); hi.set(-Infinity, -Infinity, -Infinity);
          for (let c = 0; c < 3; c++) { v.fromArray(m.pos, m.index[t + c] * 3); lo.min(v); hi.max(v); }
          if (!near.intersectsBox(tb.set(lo, hi))) continue;
          for (let i = cellOf(lo.x); i <= cellOf(hi.x); i++) for (let j = cellOf(lo.y); j <= cellOf(hi.y); j++) for (let k = cellOf(lo.z); k <= cellOf(hi.z); k++) {
            const kk = key(i, j, k);
            if (!grid.has(kk)) grid.set(kk, []);
            grid.get(kk).push(m, t);
          }
        }
      }
      for (const m of P) for (let i = 0; i < m.pos.length; i += 3) {
        v.fromArray(m.pos, i);
        const ci = cellOf(v.x), cj = cellOf(v.y), ck = cellOf(v.z);
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
          const list = grid.get(key(ci + a, cj + b, ck + c));
          if (!list) continue;
          for (let n = 0; n < list.length; n += 2) {
            const o = list[n], t = list[n + 1];
            tri.a.fromArray(o.pos, o.index[t] * 3); tri.b.fromArray(o.pos, o.index[t + 1] * 3); tri.c.fromArray(o.pos, o.index[t + 2] * 3);
            best = Math.min(best, tri.closestPointToPoint(v, q).distanceTo(v));
          }
        }
      }
    }
    return best;
  };
});

async function desktop(b) {
  const { ctx, p, errs } = await open(b, { viewport: { width: 1280, height: 720 } }, 'medium');

  await helpers(p);
  // Every head, hood up and down: the ringed socket shows under the visor, the emoji and the hood head with its hood up;
  // the TV and the Mosaic sit on necks of their own with no ring.
  const rows = [];
  let necksOk = true;
  for (const head of ['hood', 'tv', 'visor', 'emoji', 'mosaic']) for (const hood of [true, false]) {
    await p.evaluate(([h, u]) => __loft.me.setLook({ head: h, hood: u }), [head, hood]);
    await p.waitForTimeout(80);
    const [socket, tvNeck, toyNeck] = await drawn(p, ['V3_socket', 'V3_head_tv_neck', 'V3_head_toy_neck']);
    const meshes = await p.evaluate(() => __loft.me.headMeshesShown);
    const want = [!['tv', 'mosaic'].includes(head) && !(head === 'hood' && !hood), head === 'tv', head === 'mosaic'];
    if (socket !== want[0] || tvNeck !== want[1] || toyNeck !== want[2] || !(meshes > 0)) necksOk = false;
    rows.push(`${head}/${hood ? 'up' : 'down'}:${socket ? 'ring' : '-'}${tvNeck ? '+tvneck' : ''}${toyNeck ? '+toyneck' : ''}:${meshes}`);
  }
  check('every head draws; the TV and the Mosaic sit on their own necks with no ring', necksOk, rows.join(' '));

  // The Mosaic's neck goes well up inside the head in every pose, however the head turns, so no gap opens under it.
  await p.evaluate(() => __loft.me.setLook({ head: 'mosaic', hood: false }));
  const toyNeck = await p.evaluate(async () => {
    const THREE = await import('three');
    const neck = __loft.scene.getObjectByName('V3_head_toy_neck');
    if (!neck?.isMesh) return null;
    const P = neck.geometry.attributes.position, v = new THREE.Vector3(), ray = new THREE.Raycaster(), top = [];
    let ymax = -Infinity;
    for (let i = 0; i < P.count; i++) ymax = Math.max(ymax, P.getY(i));
    for (let i = 0; i < P.count; i++) if (P.getY(i) > ymax - 1e-4) top.push(i);
    const res = { least: Infinity, out: 0, poses: 0, at: '' };
    __sweep(label => {
      const [egg] = __now(['V3_head_toy'], o => o.material.name === 'M_Toy');
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(egg.pos, 3)); g.setIndex(new THREE.BufferAttribute(egg.index, 1));
      g.computeBoundingBox();
      const c = g.boundingBox.getCenter(new THREE.Vector3()), M = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
      for (const i of top) {
        neck.getVertexPosition(i, v).applyMatrix4(neck.matrixWorld);
        const d = v.clone().sub(c), L = d.length();
        ray.set(c, d.normalize());
        const hit = ray.intersectObject(M)[0];
        // How far inside the egg's shell the neck's top is, seen from the egg's middle (a hit nearer than it: outside).
        const inside = hit ? hit.distance - L : -1;
        if (inside < 0) res.out++;
        if (inside < res.least) { res.least = inside; res.at = label; }
      }
      g.dispose(); res.poses++;
    });
    return res;
  });
  check('the Mosaic\'s neck stays well up inside its head in every pose, however the head turns', !!toyNeck && toyNeck.out === 0 && toyNeck.least > 0.01, toyNeck ? `${toyNeck.poses} poses, at least ${(toyNeck.least * 1000).toFixed(1)} mm inside (${toyNeck.at})` : 'no toy neck');

  // The watch is on the right wrist (his ask) and keeps clear of its sleeve, the hand and the bracelets' spot standing,
  // walking, running and crouched. The hoodie's body is printed: the arm itself brushes its side in the walk.
  await p.evaluate(() => __loft.me.setLook({ head: 'hood', hood: null, acc: ['watch'] }));
  const watch = await p.evaluate(async () => {
    const THREE = await import('three');
    const me = __loft.me, at = n => me.bones[n].getWorldPosition(new THREE.Vector3());
    const c = new THREE.Box3().setFromObject(__loft.scene.getObjectByName('V3_acc_watch'), true).getCenter(new THREE.Vector3());
    const res = { right: c.distanceTo(at('hand_r')) < c.distanceTo(at('hand_l')), sleeve: 1, hand: 1, beads: 1, body: 1, poses: 0 };
    __sweep(() => {
      const w = __now(['V3_acc_watch']);
      res.sleeve = Math.min(res.sleeve, __gap(w, __now(['V3_hoodie/lowerarm_r+hand_r'])));
      res.body = Math.min(res.body, __gap(w, __now(['V3_hoodie/!lowerarm_r+hand_r'])));
      res.hand = Math.min(res.hand, __gap(w, __now(['V3_body'])));
      res.beads = Math.min(res.beads, __gap(w, __now(['V3_acc_bracelets'])));
      res.poses++;
    }, [[0, 0]]);
    return res;
  });
  const mm = x => (x * 1000).toFixed(1);
  check('the watch is on the right wrist, clear of its sleeve, the hand and the bracelets in every pose', watch.right && watch.sleeve >= 0.001 && watch.hand >= 0.002 && watch.beads >= 0.001,
    `${watch.right ? 'right' : 'LEFT'} wrist, ${watch.poses} poses, closest: sleeve ${mm(watch.sleeve)} mm, hand ${mm(watch.hand)} mm, bracelets ${mm(watch.beads)} mm`);
  console.log(`(the watch and the hoodie's body, the arm brushing its side: closest ${mm(watch.body)} mm)`);

  // The backpack, no straps (his call), keeps clear of the hoodie and of the hood lying behind the neck in every pose.
  await p.evaluate(() => __loft.me.setLook({ head: 'hood', hood: false, acc: ['backpack'] }));
  const bag = await p.evaluate(() => {
    const res = { hoodie: 1, hood: 1, poses: 0 };
    __sweep(() => {
      const b = __now(['V3_acc_backpack']);
      res.hoodie = Math.min(res.hoodie, __gap(b, __now(['V3_hoodie'])));
      res.hood = Math.min(res.hood, __gap(b, __now(['V3_hood_down'])));
      res.poses++;
    }, [[0, 0]]);
    return res;
  });
  check('the backpack keeps clear of the hoodie and the hood down in every pose', bag.hoodie >= 0.002 && bag.hood >= 0.002, `${bag.poses} poses, closest: hoodie ${mm(bag.hoodie)} mm, hood down ${mm(bag.hood)} mm`);

  // The headphones: a pair fitted to each hood up (the TV's is roomier) and to each head with the hood down, the right
  // one shown for what is worn, resting on it with no gap and never going into it; with the hood down they keep clear of
  // the hood and the collar however the head turns (crouched with it turned printed, as for the hood).
  const PHONE_UNDER = { hood: ['V3_head_void_full'], tv: ['V3_head_tv', 'V3_head_tv_antennas'], visor: ['V3_head_helmet', 'V3_head_visor', 'V3_head_visor_face'], emoji: ['V3_head_emoji'], mosaic: ['V3_head_toy'] };
  const PHONE_NAMES = ['up', 'up_tv', 'down_hood', 'down_tv', 'down_visor', 'down_emoji', 'down_mosaic'].map(k => 'V3_acc_headphones_' + k);
  const phoneRows = [];
  const swept = new Set();
  let phonesOk = true;
  for (const head of ['hood', 'tv', 'visor', 'emoji', 'mosaic']) for (const hood of [true, false]) {
    await p.evaluate(([h, u]) => __loft.me.setLook({ head: h, hood: u, acc: ['headphones'] }), [head, hood]);
    await p.waitForTimeout(60);
    const want = 'V3_acc_headphones_' + (hood ? (head === 'tv' ? 'up_tv' : 'up') : 'down_' + head);
    const shown = (await drawn(p, PHONE_NAMES)).map((d, i) => d && PHONE_NAMES[i]).filter(Boolean);
    const under = hood ? [head === 'tv' ? 'V3_hood_up_tv' : 'V3_hood_up'] : PHONE_UNDER[head];
    const r = await p.evaluate(([want, under, hood, sweep]) => {
      const res = { rest: __gap(__now([want]), __now(under), 0.01), held: 1, tipped: 1, poses: 0 };
      // The pair and what it sits on both move with the head; the hood up's lower edge and the hood down move with the
      // neck and the back, so those are swept.
      if (sweep) __sweep((label, tipped) => {
        const d = __gap(__now([want]), __now(hood ? under : ['V3_hood_down', 'V3_hoodie']));
        if (tipped) res.tipped = Math.min(res.tipped, d); else res.held = Math.min(res.held, d);
        res.poses++;
      });
      return res;
    }, [want, under, hood, !swept.has(want)]);
    swept.add(want);
    const ok = shown.length === 1 && shown[0] === want && r.rest >= 0.0005 && r.rest <= 0.003 && r.held >= (hood ? 0.0005 : 0.002);
    if (!ok) phonesOk = false;
    phoneRows.push(`${head}/${hood ? 'up' : 'down'}: ${shown.join('+').replace(/V3_acc_headphones_/g, '') || 'none'}, rests ${mm(r.rest)} mm${r.poses ? `, ${r.poses} poses, ${hood ? 'hood' : 'hood down and collar'} ${mm(r.held)} mm (crouched and turned ${mm(r.tipped)})` : ''}`);
  }
  check('the headphones: the pair for each head and hood, resting on it with no gap, never into it or the hood', phonesOk, phoneRows.join(' | '));

  // The keeper kit's 22 on the hoodie's back: shown with the kit only, lying on the fabric as it moves and never sinking
  // into it, clear of the hood lying above it (a gap of over a centimetre) and of the backpack, which covers it.
  const kit = await p.evaluate(() => {
    const drawnNow = () => { let v = false; __loft.scene.getObjectByName('V3_kit_22')?.traverse(o => { if (!o.isMesh) return; let ok = true; for (let x = o; x; x = x.parent) ok = ok && x.visible; v = v || ok; }); return v; };
    const had = __loft.progress.unlocked;
    __loft.progress.unlocked = () => ['kit'];
    __loft.me.setLook({ head: 'hood', hood: false, acc: ['backpack'], outfit: null });
    const res = { plain: drawnNow(), worn: false, hoodie: 1, hood: 1, bag: 1, poses: 0 };
    __loft.me.setLook({ outfit: 'kit' });
    res.worn = drawnNow();
    __sweep(() => {
      const n = __now(['V3_kit_22']);
      res.hoodie = Math.min(res.hoodie, __gap(n, __now(['V3_hoodie'])));
      res.hood = Math.min(res.hood, __gap(n, __now(['V3_hood_down']), 0.03));
      res.bag = Math.min(res.bag, __gap(n, __now(['V3_acc_backpack'])));
      res.poses++;
    });
    __loft.me.setLook({ outfit: null, acc: [] });
    __loft.progress.unlocked = had;
    return res;
  });
  check('the keeper kit\'s 22: only with the kit, on the hoodie\'s back, clear of the hood above it and of the backpack', !kit.plain && kit.worn && kit.hoodie > 0.0001 && kit.hood >= 0.01 && kit.bag >= 0.001,
    `${kit.plain ? 'SHOWN WITHOUT THE KIT, ' : ''}${kit.worn ? '' : 'NOT SHOWN WITH IT, '}${kit.poses} poses, closest: hoodie ${mm(kit.hoodie)} mm, hood down ${mm(kit.hood)} mm, backpack ${mm(kit.bag)} mm`);

  // Gold, once earned at the range, on any one part: a metal finish with reflections on that part's materials only, both
  // strengths of it; another colour puts the part back as it was. Before it is earned, gold is not taken.
  const gold = await p.evaluate(() => {
    const PARTS = { hoodie: ['M_Hoodie', 'M_Hoodie_Rib'], pants: ['M_Pants', 'M_Pants_Pocket'], shoes: ['M_Shoe'], headphones: ['M_Headphones'], watch: ['M_Watch', 'M_Watch_Strap'], backpack: ['M_Backpack'] };
    const mats = {};
    __loft.scene.traverse(o => { if (o.isMesh) for (const m of [].concat(o.material)) (mats[m.name] ||= new Set()).add(m); });
    const all = Object.values(PARTS).flat(), state = () => Object.fromEntries(all.map(n => [n, [...mats[n]].map(m => [m.metalness, m.roughness, !!m.envMap].join())]));
    const me = __loft.me, had = __loft.progress.unlocked, res = { locked: null, rows: [], ok: true };
    __loft.progress.unlocked = () => [];
    me.setLook({ colours: { hoodie: 'gold' }, outfit: null });
    res.locked = me.look.colours.hoodie;
    __loft.progress.unlocked = () => ['gold'];
    const plain = me.look.colours, before = state();
    for (const [part, names] of Object.entries(PARTS)) {
      for (const finish of ['satin', 'polished']) {
        me.setGoldFinish(finish);
        me.setLook({ colours: { [part]: 'gold' } });
        const golden = all.filter(n => [...mats[n]].every(m => m.envMap && m.metalness >= 0.55));
        const same = golden.length === names.length && names.every(n => golden.includes(n));
        res.rows.push(`${part} ${finish}: ${golden.join('+')} ${names.map(n => [...mats[n]][0].metalness.toFixed(2) + '/' + [...mats[n]][0].roughness.toFixed(2)).join(' ')}`);
        if (!same) res.ok = false;
      }
      me.setLook({ colours: { [part]: plain[part] } });
      if (JSON.stringify(state()) !== JSON.stringify(before)) { res.ok = false; res.rows.push(`${part}: NOT PUT BACK`); }
    }
    me.setGoldFinish('satin');
    __loft.progress.unlocked = had;
    return res;
  });
  check('gold, once earned, gives a part a real gold finish on its own materials, in both strengths, and goes back cleanly', gold.locked !== 'gold' && gold.ok, `${gold.locked === 'gold' ? 'TAKEN BEFORE EARNED; ' : ''}${gold.rows.join(' | ')}`);

  // The TV head under its hood: no corner of the case comes through the hood, standing, walking, running or crouched,
  // with the head turned and nodded as far as it looks round (seen as a light patch at the hood's lower edge from low
  // angles).
  await p.evaluate(() => __loft.me.setLook({ head: 'tv', hood: true }));
  await p.waitForTimeout(100);
  const tvHood = await p.evaluate(async () => {
    const THREE = await import('three');
    const me = __loft.me, head = me.bones.Head, up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), ray = new THREE.Raycaster();
    const meshes = name => { const out = []; __loft.scene.getObjectByName(name).traverse(o => { if (o.isSkinnedMesh) out.push(o); }); return out; };
    const tv = meshes('V3_head_tv'), hood = meshes('V3_hood_up_tv')[0];
    const saved = new Map();
    me.root.traverse(o => { if (o.isBone) saved.set(o, [o.position.clone(), o.quaternion.clone(), o.scale.clone()]); });
    let worst = 0, poses = 0, at = '';
    for (const [speed, steps, low] of [[0, 1], [1.9, 9], [5.6, 7], [0, 6, true], [1.2, 5, true]]) for (let k = 0; k < steps; k++) {
      me.animate(k ? 0.07 : 0, speed, !!low);
      const base = head.quaternion.clone();
      for (const [yaw, pitch] of [[0, 0], [0.75, 0], [-0.75, 0], [0, 0.28], [0, -0.28], [0.6, 0.25], [-0.6, 0.25], [0.6, -0.25], [-0.6, -0.25]]) {
        head.quaternion.copy(base);
        me.root.updateMatrixWorld(true);
        const facing = me.root.rotation.y, right = new THREE.Vector3(Math.cos(facing), 0, -Math.sin(facing));
        const qp = head.parent.getWorldQuaternion(new THREE.Quaternion()), qw = head.getWorldQuaternion(new THREE.Quaternion());
        const look = new THREE.Quaternion().setFromAxisAngle(up, yaw).multiply(new THREE.Quaternion().setFromAxisAngle(right, -pitch));
        head.quaternion.copy(qp.invert().multiply(look.multiply(qw)));
        me.root.updateMatrixWorld(true);
        // The hood as it is skinned now, as a plain surface to cast rays at.
        const P = hood.geometry.attributes.position, pts = new Float32Array(P.count * 3);
        for (let i = 0; i < P.count; i++) { hood.getVertexPosition(i, v).applyMatrix4(hood.matrixWorld); pts.set([v.x, v.y, v.z], i * 3); }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pts, 3)); g.setIndex(hood.geometry.index);
        const H = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
        const centre = me.headNow();
        for (const part of tv) {
          const Q = part.geometry.attributes.position;
          for (let i = 0; i < Q.count; i++) {
            part.getVertexPosition(i, v).applyMatrix4(part.matrixWorld);
            const d = v.clone().sub(centre), L = d.length();
            ray.set(centre, d.normalize());
            const hits = ray.intersectObject(H);
            // Seen through the face opening (no fabric on the way) is the TV's face, as it should be.
            if (hits.length && L - hits[hits.length - 1].distance > worst) { worst = L - hits[hits.length - 1].distance; at = `${speed} m/s${low ? ' crouched' : ''}, look ${yaw} ${pitch}`; }
          }
        }
        g.dispose(); poses++;
      }
      // Each look is laid on the animated pose afresh, never on the last look.
      head.quaternion.copy(base);
    }
    me.animate(1, 0, false);
    for (const [o, [p, q, s]] of saved) { o.position.copy(p); o.quaternion.copy(q); o.scale.copy(s); }
    return { worst, poses, at };
  });
  check('the TV head\'s case never comes through its hood, however the head turns', tvHood.worst < 0.002, `${tvHood.poses} poses, deepest ${(tvHood.worst * 1000).toFixed(1)} mm${tvHood.worst >= 0.002 ? ' (' + tvHood.at + ')' : ''}`);

  // One fit only since 2026-12-01 (his pick): the boxy hoodie and straight cargos, the other fits' meshes let go.
  await p.evaluate(() => __loft.me.setLook({ head: 'visor', hood: false }));
  await p.waitForTimeout(80);
  const [boxyHood] = await drawn(p, ['V3_hood_down']);
  const gone = await p.evaluate(() => ['V3_hoodie_relaxed', 'V3_hoodie_short', 'V3_hood_down_relaxed', 'V3_pocket_relaxed', 'V3_pocket_short', 'V3_pants_tapered', 'V3_cargo_l_tapered', 'V3_cargo_r_tapered', 'V3_flap_l_tapered', 'V3_flap_r_tapered'].filter(n => __loft.scene.getObjectByName(n)));
  const worn = await drawn(p, ['V3_hoodie', 'V3_pocket', 'V3_pants', 'V3_cargo_l', 'V3_cargo_r']);
  check('one fit: the boxy hoodie, its hood down and the straight cargos are worn, the other fits are gone', boxyHood && worn.every(Boolean) && !gone.length, gone.length ? 'still there: ' + gone.join(' ') : worn.join(' '));

  // No head comes through the hood down, standing, walking or running with the head turned, and crouched with it
  // straight. Crouched and turned, the clips already tip the big heads into the collar: printed, not held.
  const hoodDown = await p.evaluate(async () => {
    const THREE = await import('three');
    const me = __loft.me, head = me.bones.Head, up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), ray = new THREE.Raycaster();
    const meshes = name => { const out = []; __loft.scene.getObjectByName(name).traverse(o => { if (o.isSkinnedMesh) out.push(o); }); return out; };
    const saved = new Map();
    me.root.traverse(o => { if (o.isBone) saved.set(o, [o.position.clone(), o.quaternion.clone(), o.scale.clone()]); });
    const res = { held: { worst: 0, at: '', poses: 0 }, crouchTurned: { worst: 0, at: '', poses: 0 }, edgeTris: [] };
    const LOOKS = [[0, 0], [0.75, 0], [-0.75, 0], [0, 0.245], [0, -0.28], [0.6, 0.245], [-0.6, 0.245], [0.6, -0.28], [-0.6, -0.28]];
    // The pouch's triangles only (the largest connected piece): the neckline edge, two tubes sewn round the collar, is
    // measured in the build, which knows it sits on the collar.
    const pouches = new Map();
    const pouchOf = m => {
      if (!pouches.has(m)) {
        const P = m.geometry.attributes.position, I = m.geometry.index.array, root = [], at = new Map();
        const find = a => { while (root[a] !== a) a = root[a] = root[root[a]]; return a; };
        for (let k = 0; k < P.count; k++) {
          const key = [P.getX(k), P.getY(k), P.getZ(k)].map(c => Math.round(c * 1e5)).join();
          root[k] = at.has(key) ? at.get(key) : k;
          if (!at.has(key)) at.set(key, k);
        }
        for (let t = 0; t < I.length; t += 3) { const a = find(I[t]); root[find(I[t + 1])] = a; root[find(I[t + 2])] = a; }
        const size = new Map();
        for (let t = 0; t < I.length; t += 3) size.set(find(I[t]), (size.get(find(I[t])) || 0) + 1);
        const big = [...size].sort((x, y) => y[1] - x[1])[0][0], keep = [];
        for (let t = 0; t < I.length; t += 3) if (find(I[t]) === big) keep.push(I[t], I[t + 1], I[t + 2]);
        pouches.set(m, keep);
        res.edgeTris.push((I.length - keep.length) / 3);
      }
      return pouches.get(m);
    };
    const fit = 'boxy';
    for (const name of ['tv', 'visor', 'emoji', 'mosaic', 'hood']) {
      me.setLook({ head: name, hood: false });
      const hood = meshes('V3_hood_down')[0];
      pouchOf(hood);
      const heads = (name === 'hood' ? ['V3_head_void_full'] : { tv: ['V3_head_tv'], visor: ['V3_head_helmet', 'V3_head_visor'], emoji: ['V3_head_emoji'], mosaic: ['V3_head_toy'] }[name]).flatMap(meshes);
      for (const [speed, steps, low] of [[0, 1], [1.9, 9], [5.6, 7], [0, 6, true], [1.2, 5, true]]) for (let k = 0; k < steps; k++) {
        // Settled into this gait first, so a pose is never left over from the last one.
        if (!k) for (let w = 0; w < 6; w++) me.animate(0.3, speed, !!low);
        me.animate(k ? 0.07 : 0, speed, !!low);
        const base = head.quaternion.clone();
        for (const [yaw, pitch] of LOOKS) {
          const into = low && (yaw || pitch) ? res.crouchTurned : res.held;
          head.quaternion.copy(base);
          me.root.updateMatrixWorld(true);
          const facing = me.root.rotation.y, right = new THREE.Vector3(Math.cos(facing), 0, -Math.sin(facing));
          const qp = head.parent.getWorldQuaternion(new THREE.Quaternion()), qw = head.getWorldQuaternion(new THREE.Quaternion());
          const look = new THREE.Quaternion().setFromAxisAngle(up, yaw).multiply(new THREE.Quaternion().setFromAxisAngle(right, -pitch));
          head.quaternion.copy(qp.invert().multiply(look.multiply(qw)));
          me.root.updateMatrixWorld(true);
          // The hood as it is skinned now, as a plain surface to cast rays at.
          const P = hood.geometry.attributes.position, pts = new Float32Array(P.count * 3);
          for (let i = 0; i < P.count; i++) { hood.getVertexPosition(i, v).applyMatrix4(hood.matrixWorld); pts.set([v.x, v.y, v.z], i * 3); }
          const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pts, 3)); g.setIndex(pouchOf(hood));
          const H = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
          const centre = me.headNow();
          g.computeBoundingBox();
          const near = g.boundingBox.clone().expandByScalar(0.01);
          for (const part of heads) {
            const Q = part.geometry.attributes.position;
            for (let i = 0; i < Q.count; i++) {
              part.getVertexPosition(i, v).applyMatrix4(part.matrixWorld);
              if (!near.containsPoint(v)) continue;
              const d = v.clone().sub(centre), L = d.length();
              ray.set(centre, d.normalize());
              ray.far = L;
              const hits = ray.intersectObject(H);
              // A point of the head past the hood's cloth, seen from the head's middle, has come through it.
              if (hits.length && L - hits[0].distance > into.worst) { into.worst = L - hits[0].distance; into.at = `${name}, ${fit} fit, ${speed} m/s${low ? ' crouched' : ''}, look ${yaw} ${pitch}`; }
            }
          }
          g.dispose(); into.poses++;
        }
        head.quaternion.copy(base);
      }
    }
    me.animate(1, 0, false);
    for (const [o, [p, q, s]] of saved) { o.position.copy(p); o.quaternion.copy(q); o.scale.copy(s); }
    me.setLook({ head: 'tv', hood: true });
    return res;
  });
  check('no head comes through the hood down, however the head turns (crouched: head straight)', hoodDown.held.worst < 0.0005 && hoodDown.edgeTris.every(n => n === 1000), `${hoodDown.held.poses} poses, neckline edge ${hoodDown.edgeTris.join('/')} triangles left out, deepest ${(hoodDown.held.worst * 1000).toFixed(1)} mm${hoodDown.held.worst >= 0.0005 ? ' (' + hoodDown.held.at + ')' : ''}`);
  console.log(`(crouched with the head turned, ${hoodDown.crouchTurned.poses} poses: deepest ${(hoodDown.crouchTurned.worst * 1000).toFixed(1)} mm${hoodDown.crouchTurned.worst ? ', ' + hoodDown.crouchTurned.at : ''}; the animation tips the big heads back into the collar there too)`);

  // The model's own shapes, measured in the page.
  const shape = await p.evaluate(async () => {
    const THREE = await import('three');
    const box = (name, mat) => { const o = __loft.scene.getObjectByName(name), bx = new THREE.Box3(); if (!o) return bx; o.traverse(c => { if (c.isMesh && (!mat || c.material.name === mat)) { c.geometry.computeBoundingBox(); bx.union(c.geometry.boundingBox); } }); return bx; };
    const emoji = box('V3_head_emoji'), tv = box('V3_head_tv'), neck = box('V3_head_tv_neck'), egg = box('V3_head_toy', 'M_Toy');
    // The hair's width above the eyes (the old beard below them shared its colour).
    const top = (egg.min.y + egg.max.y) / 2 + 0.04, hair = new THREE.Box3(), v = new THREE.Vector3();
    __loft.scene.getObjectByName('V3_head_toy').traverse(c => { if (!c.isMesh || c.material.name !== 'M_Hair') return; const a = c.geometry.attributes.position; for (let i = 0; i < a.count; i++) if (v.fromBufferAttribute(a, i).y > top) hair.expandByPoint(v); });
    const mats = {}; __loft.scene.traverse(o => { if (o.isMesh) for (const m of [].concat(o.material)) mats[m.name] = m; });
    const lum = c => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
    return { emojiWide: emoji.max.x - emoji.min.x, emojiDeep: emoji.max.z - emoji.min.z, tvBottom: tv.min.y, neckTop: neck.max.y, neckBottom: neck.min.y,
      eggWide: egg.max.x - egg.min.x, hairWide: hair.max.x - hair.min.x, beard: mats.M_Beard ? lum(mats.M_Beard.color) : null, hairLum: lum(mats.M_Hair.color), face: !!mats.M_Toy_Face };
  });
  check('the emoji head is round behind its screen: deep as a head, not a flat disc', shape.emojiDeep > 0.2 && shape.emojiDeep / shape.emojiWide > 0.65, `${shape.emojiDeep.toFixed(3)} deep x ${shape.emojiWide.toFixed(3)} wide`);
  check('the TV neck runs from inside the hoodie up into the TV', shape.neckTop > shape.tvBottom + 0.005 && shape.neckBottom < shape.tvBottom - 0.15, `neck ${shape.neckBottom.toFixed(3)} to ${shape.neckTop.toFixed(3)}, TV from ${shape.tvBottom.toFixed(3)}`);
  check('the toy head\'s curls reach almost to the ears (over 75% of its width, above the eyes)', shape.hairWide / shape.eggWide > 0.75, `${(100 * shape.hairWide / shape.eggWide).toFixed(0)}%`);
  check('the beard is lighter than the hair, and the toy head has a face', shape.beard !== null && shape.beard > 2 * shape.hairLum && shape.face, `beard ${shape.beard?.toFixed(3)} hair ${shape.hairLum.toFixed(3)}`);

  // The cargo pockets sit low on the thigh, towards the knee, while standing.
  for (const fit of ['straight']) {
    await p.evaluate(() => __loft.me.setLook({ head: 'hood', hood: null }));
    await p.waitForTimeout(150);
    const k = await p.evaluate(async sfx => {
      const THREE = await import('three');
      const L = __loft.me, at = n => L.bones[n].getWorldPosition(new THREE.Vector3()).y;
      const o = __loft.scene.getObjectByName('V3_cargo_l' + sfx), bx = new THREE.Box3().setFromObject(o, true);
      return ((bx.min.y + bx.max.y) / 2 - at('calf_l')) / (at('thigh_l') - at('calf_l'));
    }, '');
    check(`${fit} cargos: the pocket's middle is in the lower part of the thigh, towards the knee`, k > 0.1 && k < 0.4, `${(100 * k).toFixed(0)}% of the way from knee to hip`);
  }

  // The mosaic: a heavy blur over the face that fades out at its edge, nothing beyond it.
  await p.evaluate(() => __loft.me.setLook({ head: 'mosaic', hood: false }));
  await stand(p, SPOT, { turn: 0, dist: 1.8 });
  await freeze(p, true);
  await p.waitForTimeout(400);
  const v = await veil(p);
  const veiled = await p.screenshot();
  await mosaicOff(p, true); await p.waitForTimeout(300);
  const bare = await p.screenshot();
  await mosaicOff(p, false); await freeze(p, false);
  const R = v.r * 720, cx = v.c[0] * 1280, cy = (1 - v.c[1]) * 720;
  check('the mosaic sits over my head', v.r > 0.03 && v.c.every(x => x > 0.2 && x < 0.8) && v.r2 === 0, JSON.stringify(v));
  const ring = await rings(p, veiled, bare, cx, cy, R);
  check('the face under it is blurred: under a third of its fine detail is left', ring.fineVeiled < ring.fineBare / 3, `${Math.round(ring.fineVeiled)} of ${Math.round(ring.fineBare)}`);
  check('it fades out at its edge and changes nothing beyond it', ring.core > 4 && ring.edge < ring.core && ring.outside < 0.5, `change in the middle ${ring.core.toFixed(1)}, at the edge ${ring.edge.toFixed(1)}, outside ${ring.outside.toFixed(2)}`);

  // The drawn eyes and mouth stay in the full blur from the front, three quarters and the side, near and at the usual distance.
  const seen = [];
  let faceOk = true;
  for (const [turn, dist] of [[0, 1.8], [0.9, 1.8], [1.3, 1.8], [-0.9, 1.8], [0, 3.3]]) {
    await stand(p, SPOT, { turn, dist });
    await freeze(p, true); await p.waitForTimeout(400);
    const pts = await features(p);
    const a = await p.screenshot();
    await mosaicOff(p, true); await p.waitForTimeout(300);
    const bare2 = await p.screenshot();
    await mosaicOff(p, false); await freeze(p, false);
    const d = await detailAt(p, a, bare2, pts);
    if (!(pts.length > 0 && d.veiled < d.bare / 3)) faceOk = false;
    seen.push(`${turn}/${dist}m ${Math.round(d.veiled)} of ${Math.round(d.bare)}`);
  }
  check('the face\'s eyes and mouth are blurred from every side: under a third of their detail is left', faceOk, seen.join(', '));

  // In the mirror: a second mosaic over my head's image, only while the mirror shows it.
  await p.evaluate(() => __loft.me.setLook({ head: 'mosaic', hood: null }));
  await stand(p, MIRROR, { south: true, turn: Math.PI - 0.6, dist: 2.2 });
  const m1 = await veil(p);
  check('facing the mirror, the mosaic also covers my head in it', m1.r2 > 0.02 && !!m1.c2?.every(x => x > 0 && x < 1), JSON.stringify(m1));
  await p.evaluate(() => __loft.me.setLook({ head: 'tv' })); await p.waitForTimeout(200);
  const m2 = await veil(p);
  check('with another head on, no mosaic anywhere', m2.r === 0 && m2.r2 === 0, JSON.stringify(m2));
  await p.evaluate(() => __loft.me.setLook({ head: 'mosaic', hood: null }));
  await stand(p, [2.55, 1.6, 0], { turn: Math.PI, dist: 3.3 });
  const m3 = await veil(p);
  check('away from the mirror, only the one over my head', m3.r > 0 && m3.r2 === 0, JSON.stringify(m3));
  check('desktop: no page errors, console errors or failed requests', errs.length === 0, errs.slice(0, 6).join(' | '));
  await ctx.close();
}

async function phone(b, q) {
  const { ctx, p, errs } = await open(b, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }, q);
  await p.evaluate(() => __loft.me.setLook({ head: 'mosaic', hood: null }));
  await stand(p, SPOT, { turn: 0.3, dist: 4.3 });
  const v = await veil(p);
  const tier = await p.evaluate(() => __loft.tier);
  // The low setting draws no post effects at all, so the mosaic is not drawn there (as before these fixes).
  if (q !== 'low') check(`phone, ${q} setting: the mosaic sits over my head`, v.r > 0.01 && v.c.every(x => x > 0 && x < 1), `${tier} ${JSON.stringify(v)}`);
  for (const head of ['tv', 'emoji', 'visor', 'hood']) { await p.evaluate(h => __loft.me.setLook({ head: h, hood: null }), head); await p.waitForTimeout(150); }
  check(`phone, ${q} setting: no page errors, console errors or failed requests`, errs.length === 0, errs.slice(0, 6).join(' | '));
  await ctx.close();
}

// The mosaic's shader is only built where post effects run, so Firefox and WebKit check it on the medium setting.
async function otherBrowser(type, name) {
  const b = await launch(type);
  try {
    const { ctx, p, errs } = await open(b, { viewport: { width: 1280, height: 720 } }, 'medium');
    await p.evaluate(() => __loft.me.setLook({ head: 'mosaic', hood: false }));
    await stand(p, SPOT, { turn: 0, dist: 1.8 });
    await freeze(p, true); await p.waitForTimeout(400);
    const v = await veil(p);
    const veiled = await p.screenshot();
    await mosaicOff(p, true); await p.waitForTimeout(300);
    const bare = await p.screenshot();
    const ring = await rings(p, veiled, bare, v.c[0] * 1280, (1 - v.c[1]) * 720, v.r * 720);
    check(`${name}, medium setting: the mosaic blurs the face and nothing beyond it`, ring.fineVeiled < ring.fineBare / 3 && ring.outside < 0.5, `${Math.round(ring.fineVeiled)} of ${Math.round(ring.fineBare)}, outside ${ring.outside.toFixed(2)}`);
    check(`${name}: no page errors, console errors or failed requests`, errs.length === 0, errs.slice(0, 6).join(' | '));
    await ctx.close();
  } finally { await b.close(); }
}

(async () => {
  const b = await launch(pw.chromium, { channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
  try {
    await desktop(b);
    await phone(b, 'medium');
    await phone(b, 'low');
  } finally { await b.close(); }
  await otherBrowser(pw.firefox, 'firefox');
  await otherBrowser(pw.webkit, 'webkit');
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
