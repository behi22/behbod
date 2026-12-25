// What an eye would catch of Pishi, Jessi and BH-22, measured on every frame: how deep a skin is in the other's, in BH-22,
// in a piece of furniture or in the floor, how far a planted paw slides and how far a joint leaps from one frame to the
// next. It runs in the page (test/together.js) and in node alike, on the residents as creatures.js gives them.
//   const eyes = makeEyes({ C, boxes, groundAt }); each frame: eyes.see(t); then eyes.worst: { 'jessi floor': { mm, t, what } }
import * as THREE from 'three';

const JOINTS = ['hips', 'spine2', 'chest', 'head', 'arm.L', 'thigh.L', 'paw.L', 'paw.R', 'foot.L', 'foot.R', 'tail3'], PAWS = ['paw.L', 'paw.R', 'foot.L', 'foot.R'];
const P = new THREE.Vector3(), M = new THREE.Matrix4(), ROUND = Array.from({ length: 80 }, (_, i) => { const y = 1 - (i + 0.5) / 40, a = i * 2.4, r = Math.sqrt(1 - y * y); return new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r); });

// The posed skins of a pet: { V, idx, n }, each its corners in the house.
export function skins(body) {
  const out = [];
  for (const m of body.meshes) {
    if (m.material.name === 'wet' || /whisker/.test(m.material.name)) continue;
    const G = m.geometry, pos = G.attributes.position, joint = G.attributes.skinIndex, share = G.attributes.skinWeight, n = pos.count, V = new Float32Array(n * 3);
    const E = m.skeleton.bones.map((b, k) => new THREE.Matrix4().multiplyMatrices(b.matrixWorld, m.skeleton.boneInverses[k]).multiply(m.bindMatrix).elements);
    for (let v = 0; v < n; v++) {
      const x = pos.getX(v), y = pos.getY(v), z = pos.getZ(v);
      for (let k = 0; k < 4; k++) {
        const w = share.getComponent(v, k);
        if (!w) continue;
        const e = E[joint.getComponent(v, k)];
        for (let c = 0; c < 3; c++) V[v * 3 + c] += w * (e[c] * x + e[4 + c] * y + e[8 + c] * z + e[12 + c]);
      }
    }
    out.push({ V, idx: G.index.array, n });
  }
  return out;
}
export function bounds(shapes) {
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (const { V, n } of shapes) for (let i = 0; i < n * 3; i++) { const k = i % 3; if (V[i] < lo[k]) lo[k] = V[i]; if (V[i] > hi[k]) hi[k] = V[i]; }
  return { lo, hi };
}
// Closed shapes as a solid of small cells: filled wherever the outside cannot get to. depth(x, y, z): how deep a point is in it.
export function solidOf(shapes, cell) {
  const { lo: l, hi } = bounds(shapes), lo = l.map(q => q - 2.5 * cell), N = hi.map((h, k) => Math.ceil((h - lo[k]) / cell) + 3), sx = N[0], sy = N[0] * N[1];
  const g = new Uint8Array(sy * N[2]), at = (x, y, z) => Math.floor((x - lo[0]) / cell) + sx * Math.floor((y - lo[1]) / cell) + sy * Math.floor((z - lo[2]) / cell);
  for (const { V, idx } of shapes) for (let i = 0; i < idx.length; i += 3) {
    const [a, b, c] = [idx[i] * 3, idx[i + 1] * 3, idx[i + 2] * 3], side = (p, q) => Math.hypot(V[p] - V[q], V[p + 1] - V[q + 1], V[p + 2] - V[q + 2]), n = Math.ceil(Math.max(side(a, b), side(b, c), side(c, a)) / cell * 1.6) + 1;
    for (let u = 0; u <= n; u++) for (let w = 0; w + u <= n; w++) {
      const k = n - u - w, mix = q => (V[a + q] * u + V[b + q] * w + V[c + q] * k) / n;
      g[at(mix(0), mix(1), mix(2))] = 1;
    }
  }
  // Flooded from a corner: 2 is outside.
  const todo = [0], open = i => { if (i >= 0 && i < g.length && !g[i]) { g[i] = 2; todo.push(i); } };
  g[0] = 2;
  while (todo.length) { const i = todo.pop(), x = i % sx; if (x) open(i - 1); if (x < sx - 1) open(i + 1); if (Math.floor(i / sx) % N[1]) open(i - sx); if (Math.floor(i / sx) % N[1] < N[1] - 1) open(i + sx); open(i - sy); open(i + sy); }
  const out = (x, y, z) => x < 0 || y < 0 || z < 0 || x >= N[0] || y >= N[1] || z >= N[2] || g[x + sx * y + sy * z] === 2;
  return { lo, hi, depth(px, py, pz) {
    const x = Math.floor((px - lo[0]) / cell), y = Math.floor((py - lo[1]) / cell), z = Math.floor((pz - lo[2]) / cell);
    if (out(x, y, z)) return 0;
    for (let r = 1; r < 25; r++) for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) for (let c = -r; c <= r; c += Math.abs(a) === r || Math.abs(b) === r ? 1 : 2 * r) if (out(x + a, y + b, z + c)) return (r - 1) * cell;
    return 24 * cell;
  } };
}
// BH-22 as solids that move, each in its own frame; its tool once it is out.
function botSolids(r2, kept) {
  r2.root.updateMatrixWorld(true);
  const tool = r2.vacuum?.groups[0], out = [];
  for (const [name, g, not] of [['dome', r2.dome, [r2.cup]], ['body', r2.body, [r2.dome, tool]], ['wheel left', r2.wheels[0], []], ['wheel right', r2.wheels[1], []], ['tool', tool, []]]) {
    if (!g || (g === tool && !(r2.vacuum.k > 0.99))) continue;
    if (!kept[name]) {
      const back = g.matrixWorld.clone().invert(), shapes = [];
      g.traverse(o => {
        if (!o.isMesh || o.isInstancedMesh || o.material.isShaderMaterial || o.material.blending === THREE.AdditiveBlending) return;
        for (let p = o; p !== g; p = p.parent) if (not.includes(p) || !p.visible) return;
        const pos = o.geometry.attributes.position, V = new Float32Array(pos.count * 3);
        for (let i = 0; i < pos.count; i++) P.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld).applyMatrix4(back).toArray(V, i * 3);
        shapes.push({ V, n: pos.count, idx: o.geometry.index?.array ?? Uint32Array.from({ length: pos.count }, (_, i) => i) });
      });
      kept[name] = solidOf(shapes, 0.002);
    }
    out.push({ name, back: g.matrixWorld.clone().invert(), s: kept[name] });
  }
  return out;
}

// `boxes`: the furniture as { name, min, max } in Blender axes; `ball`: the ball's place, or null while there is none.
export function makeEyes({ C, boxes, groundAt, ball = () => null, ballR = 0.032 }) {
  const pets = { pishi: C.pishi, jessi: C.jessi }, r2 = C.bh22, last = {}, stood = {}, kept = {}, worst = {};
  const solids = boxes.map(b => ({ name: b.name, lo: [b.min[0], b.min[2], -b.max[1]], hi: [b.max[0], b.max[2], -b.min[1]] }));
  const touch = (a, b) => a.lo.every((l, k) => l < b.hi[k]) && b.lo.every((l, k) => l < a.hi[k]);
  let t0 = null, n = 0;
  function see(t) {
    t0 ??= t; n++;
    const note = (key, mm, what) => { if (!(worst[key]?.mm >= mm)) worst[key] = { mm: +mm.toFixed(1), t: +(t - t0).toFixed(2), what }; };
    const S = {}, B = {}, near = pets.pishi.pos.distanceTo(pets.jessi.pos) < 0.8;
    for (const [who, a] of Object.entries(pets)) {
      a.root.updateMatrixWorld(true);
      const does = `${a.state}, ${a.m.clip?.name || a.m.way?.name || a.m.mode}`, now = {}, was = last[who];
      for (const j of JOINTS) now[j] = P.setFromMatrixPosition(a.body.bone(j).matrixWorld).toArray();
      const moved = was && Object.fromEntries(JOINTS.map(j => [j, now[j].map((q, k) => q - was.now[j][k])]));
      if (was?.moved) for (const j of JOINTS) note(`${who} jolt`, Math.hypot(...moved[j].map((q, k) => q - was.moved[j][k])) * 1000, `${j}, ${does}`);
      last[who] = { now, moved };
      // A planted paw stays where it was set down; on BH-22, where it is on its top.
      const top = a.riding && M.copy(r2.dome.matrixWorld).invert();
      PAWS.forEach((j, i) => {
        const paw = a.m.paws.paws[i], at = P.fromArray(now[j]), key = top ? 'top' : paw.x.toFixed(5) + paw.z.toFixed(5), k = who + i;
        if (top) at.applyMatrix4(top);
        if (!a.m.stepping || !paw.down) { stood[k] = null; return; }
        if (stood[k]?.key === key) note(`${who} slide`, Math.hypot(at.x - stood[k].x, at.z - stood[k].z) * 1000, `${j}, ${does}`);
        else stood[k] = { key, x: at.x, z: at.z };
      });
      const byBot = a.pos.distanceTo(r2.pos) < 0.7, asleep = moved && Math.hypot(...moved.hips) < 1e-5 && a.sleepK === 1;
      if (n % (asleep ? 30 : near || byBot ? 2 : 6)) continue;
      S[who] = skins(a.body); B[who] = bounds(S[who]);
      const by = solids.filter(b => touch(b, B[who]));
      for (const { V, n } of S[who]) for (let i = 0; i < n * 3; i += 3) {
        const p = [V[i], V[i + 1], V[i + 2]], under = p[1] < a.pos.y + 0.02 ? (groundAt(p[0], p[2], a.pos.y + 0.05) - p[1]) * 1000 : 0;
        // Beside a step's edge the next floor is no floor she is on.
        if (under > 0 && under < 30) note(`${who} floor`, under, does);
        for (const b of by) if (p.every((q, k) => q > b.lo[k] && q < b.hi[k])) note(`${who} furniture`, Math.min(...p.map((q, k) => Math.min(q - b.lo[k], b.hi[k] - q))) * 1000, `${b.name}, ${does}`);
      }
      if (byBot) for (const { name, back, s } of botSolids(r2, kept)) for (const { V, n } of S[who]) for (let i = 0; i < n * 3; i += 3) {
        P.fromArray(V, i).applyMatrix4(back);
        if (P.x > s.lo[0] && P.x < s.hi[0] && P.y > s.lo[1] && P.y < s.hi[1] && P.z > s.lo[2] && P.z < s.hi[2]) note(`${who} in BH-22`, s.depth(P.x, P.y, P.z) * 1000, `${name}, ${does}`);
      }
    }
    if (S.pishi && S.jessi && touch(B.pishi, B.jessi)) {
      const s = solidOf([S.pishi[0]], 0.003), { V, n } = S.jessi[0];
      for (let i = 0; i < n * 3; i += 3) note('pets in each other', s.depth(V[i], V[i + 1], V[i + 2]) * 1000, `${pets.pishi.state}, ${pets.jessi.state}`);
    }
    // The ball: a leap is a change of its speed no bounce makes; and never under the floor.
    const b = ball();
    if (b) {
      const now = b.toArray(), moved = last.ball && now.map((q, k) => q - last.ball.now[k]);
      if (last.ball) note('ball step', Math.hypot(...moved) * 1000, `${pets.jessi.state}, ${r2.state}`);
      last.ball = { now };
      note('ball floor', Math.max(0, groundAt(b.x, b.z, b.y + 0.05) + ballR - b.y) * 1000, `${pets.jessi.state}, ${r2.state}`);
      if (b.distanceTo(r2.pos) < 0.4) for (const { name, back, s } of botSolids(r2, kept)) for (const q of ROUND) {
        P.copy(q).multiplyScalar(ballR).add(b).applyMatrix4(back);
        note('ball in BH-22', s.depth(P.x, P.y, P.z) * 1000, `${name}, ${r2.state}`);
      }
      // As her teeth close on it or let it go, her mouth is round it.
      if (S.jessi && !/pickup|drop/.test(pets.jessi.m.clip?.name)) for (const { V, n } of S.jessi) for (let i = 0; i < n * 3; i += 3) note('ball in Jessi', (ballR - Math.hypot(V[i] - b.x, V[i + 1] - b.y, V[i + 2] - b.z)) * 1000, `${pets.jessi.state}, ${pets.jessi.m.clip?.name || pets.jessi.m.mode}`);
    } else last.ball = null;
  }
  return { see, worst };
}
