import test from 'node:test';
import assert from 'node:assert/strict';
import { loadFigure } from './figure.mjs';

// His hands as they stand in the file: a thumb and four fingers on a whole palm, one closed skin each, its end up the sleeve.
const fig = loadFigure('web/assets/behbod_v3.glb'), prims = fig.meshes.V3_body, rig = fig.rig(), SIZE = 0.9;
rig.fk();
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = a => Math.hypot(...a);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const bone = n => Array.from(rig.WP[fig.bones.findIndex(b => b.name === n)], x => x / SIZE), between = (a, b, t) => a.map((x, c) => x + (b[c] - x) * t);

// One hand with the points that lie on each other joined, metres in the file's own size.
function hand(s) {
  const pts = [], nor = [], held = [], tris = [], spots = new Map();
  for (const p of prims) {
    const at = i => Array.from(p.pos.subarray(i * 3, i * 3 + 3)), to = Array.from({ length: p.pos.length / 3 }, (_, i) => {
      const key = at(i).map(x => Math.round(x * 1e5)).join(); if (!spots.has(key)) { spots.set(key, pts.length); pts.push(at(i)); nor.push(Array.from(p.nor.subarray(i * 3, i * 3 + 3))); held.push([0, 1, 2, 3].map(c => [fig.bones[p.joints[i * 4 + c]].name, p.weights[i * 4 + c]]).filter(([, w]) => w > 0)); }
      return spots.get(key);
    });
    for (let t = 0; t < p.idx.length; t += 3) { const f = [0, 1, 2].map(c => to[p.idx[t + c]]); if (pts[f[0]][0] > 0 === (s === 'l')) tris.push(f); }
  }
  return { pts, nor, held, tris, used: [...new Set(tris.flat())] };
}
// How far a line through `o` along `d` runs inside the skin, and how often it meets it.
function through({ pts, tris }, o, d) {
  const hits = [];
  for (const [a, b, c] of tris) { const u = sub(pts[b], pts[a]), v = sub(pts[c], pts[a]), h = cross(d, v), k = dot(u, h); if (Math.abs(k) < 1e-12) continue; const q = sub(o, pts[a]), x = dot(q, h) / k, r = cross(q, u), y = dot(d, r) / k; if (x >= 0 && y >= 0 && x + y <= 1) hits.push(dot(v, r) / k); }
  hits.sort((x, y) => x - y); return { hits, thick: hits.at(-1) - hits[0], inside: hits.length % 2 === 0 && hits.filter(h => h > 0).length % 2 === 1 };
}

for (const s of 'lr') {
  const H = hand(s), name = s === 'l' ? 'left' : 'right';
  const FINGERS = ['index', 'middle', 'ring', 'pinky'].map(f => [f, bone(`${f}_02_${s}`), bone(`${f}_03_${s}`)]), thick = Math.max(...FINGERS.map(([, a, b]) => through(H, between(a, b, 0.5), [0, 1, 0]).thick));
  test(`the ${name} hand is one closed skin, turned outward`, () => {
    const sides = new Map(), next = new Map(H.used.map(i => [i, []])); let vol = 0, against = 0;
    for (const f of H.tris) {
      const [a, b, c] = f.map(i => H.pts[i]), n = cross(sub(b, a), sub(c, a)); vol += dot(a, cross(b, c)) / 6; against += f.some(i => dot(H.nor[i], n) <= 0);
      f.forEach((i, k) => { const j = f[(k + 1) % 3]; sides.set(`${i},${j}`, (sides.get(`${i},${j}`) || 0) + 1); next.get(i).push(j); next.get(j).push(i); });
    }
    const open = [...sides].filter(([k, n]) => n !== 1 || sides.get(k.split(',').reverse().join()) !== 1);
    assert.equal(open.length, 0, `${open.length} edges are open, shared by more than two triangles or turned over`);
    const seen = new Set([H.used[0]]), todo = [H.used[0]]; while (todo.length) for (const j of next.get(todo.pop())) if (!seen.has(j)) { seen.add(j); todo.push(j); }
    assert.equal(seen.size, H.used.length, 'a piece hangs loose'); assert.ok(vol > 0, 'inside out'); assert.equal(against, 0, `${against} triangles against their normals`);
  });
  test(`the ${name} hand has a palm and fingers that are whole all round`, () => {
    const spots = [...FINGERS.flatMap(([f, a, b]) => [[f, between(a, b, 0.5), 0.015, 0.03], [`the palm under the ${f} finger`, between(bone(`hand_${s}`), bone(`${f}_01_${s}`), 0.75), 0.03, 0.055]])];
    for (const [what, o, least, most] of spots) { const r = through(H, o, [0, 1, 0]); assert.ok(r.inside && r.thick > least && r.thick < most, `${what}: ${(r.thick * 1000).toFixed(1)} mm thick, met ${r.hits.length} times`); }
    const thumb = through(H, between(bone(`thumb_02_${s}`), bone(`thumb_03_${s}`), 0.5), [0, 1, 0]); assert.ok(thumb.inside && thumb.thick > 0.015, 'the thumb is hollow');
  });
  test(`no triangle of the ${name} hand is stretched`, () => {
    const long = Math.max(...H.tris.flatMap(f => f.map((i, k) => len(sub(H.pts[i], H.pts[f[(k + 1) % 3]])))));
    assert.ok(long <= thick * 2, `${(long * 1000).toFixed(1)} mm, a finger is ${(thick * 1000).toFixed(1)} mm thick`);
  });
  test(`the ${name} hand moves with its own bones, its end with the forearm up the sleeve`, () => {
    const W = bone(`hand_${s}`), E = bone(`lowerarm_${s}`), ax = sub(W, E).map(x => x / len(sub(W, E))), own = new RegExp(`^(hand|(thumb|index|middle|ring|pinky)_.+)_${s}$`), arm = `lowerarm_${s}`; let back = 0;
    for (const i of H.used) {
      const x = dot(sub(H.pts[i], W), ax), fore = H.held[i].find(([n]) => n === arm)?.[1] || 0; back = Math.min(back, x);
      assert.ok(Math.abs(H.held[i].reduce((t, [, w]) => t + w, 0) - 1) < 1e-4, 'weights that do not add up'); for (const [n] of H.held[i]) assert.ok(n === arm || own.test(n), `held by ${n}`);
      const reach = Math.sqrt(Math.max(0, len(sub(H.pts[i], W)) ** 2 - x * x)); assert.ok(x > 0.008 || reach < 0.044, `the wrist reaches ${(reach * 1000).toFixed(1)} mm out in a cuff 48 mm wide`);
      assert.ok(x < 0.05 || fore < 0.1, `the forearm holds ${fore.toFixed(2)} of a point ${(x * 1000).toFixed(0)} mm into the hand`); assert.ok(x > -0.035 || fore > 0.85, 'the end leaves the forearm');
    }
    assert.ok(back < -0.04, `the end is only ${(-back * 1000).toFixed(0)} mm up the sleeve`);
  });
}
