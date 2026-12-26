import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { makeCollision } from '../../web/src/pure/collide.js';
import { CUP, HALO } from '../../web/src/pure/downglow.js';

const WORLD = JSON.parse(readFileSync(new URL('../../web/assets/world.json', import.meta.url), 'utf8'));
// A zone's meshes as the page gets them, in Blender axes (x east, y north, z up), each triangle with its mesh's name.
function triangles(zone) {
  const b = readFileSync(new URL(`../../web/assets/zones/${zone}.glb`, import.meta.url));
  const len = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + len).toString()), bin = 20 + len + 8;
  const read = a => {
    const A = j.accessors[a], v = j.bufferViews[A.bufferView], T = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array }[A.componentType];
    const at = bin + (v.byteOffset || 0) + (A.byteOffset || 0), n = A.count * (A.type === 'VEC3' ? 3 : 1);
    return new T(b.buffer.slice(b.byteOffset + at, b.byteOffset + at + n * T.BYTES_PER_ELEMENT));
  };
  const out = [];
  for (const n of j.nodes.filter(n => n.mesh !== undefined)) {
    assert.ok(!n.rotation && !n.scale, `${zone} ${n.name} is only moved, never turned or scaled`);
    const [tx, ty, tz] = n.translation || [0, 0, 0];
    for (const pr of j.meshes[n.mesh].primitives) {
      const pos = read(pr.attributes.POSITION), idx = read(pr.indices);
      const at = i => [pos[3 * i] + tx, -(pos[3 * i + 2] + tz), pos[3 * i + 1] + ty];
      for (let k = 0; k < idx.length; k += 3) out.push({ name: n.name, p: [at(idx[k]), at(idx[k + 1]), at(idx[k + 2])] });
    }
  }
  return out;
}
// Jessi's bed is round: the corners of its boxes all lie on its edge.
const BED = (([x, y], boxes) => { const r = Math.max(...boxes.map(b => Math.hypot(b.max[0] - x, b.max[1] - y))); return { x, y, r, min: [x - r, y - r], max: [x + r, y + r] }; })(WORLD.points.jessi_bed, WORLD.colliders.filter(c => c.name === 'dog_bed'));
const sub = (a, c) => a.map((v, i) => v - c[i]), dot = (a, c) => a[0] * c[0] + a[1] * c[1] + a[2] * c[2];
const cross = (a, c) => [a[1] * c[2] - a[2] * c[1], a[2] * c[0] - a[0] * c[2], a[0] * c[1] - a[1] * c[0]];
const area = poly => poly.reduce((s, a, k) => { const c = poly[(k + 1) % poly.length]; return s + a[0] * c[1] - a[1] * c[0]; }, 0) / 2;
function clip(poly, by) {
  for (let i = 0; i < by.length && poly.length; i++) {
    const a = by[i], c = by[(i + 1) % by.length], side = p => (c[0] - a[0]) * (p[1] - a[1]) - (c[1] - a[1]) * (p[0] - a[0]), was = poly;
    poly = [];
    was.forEach((P, k) => {
      const Q = was[(k + 1) % was.length], sp = side(P), sq = side(Q);
      if (sp >= 0) poly.push(P);
      if ((sp >= 0) !== (sq >= 0)) { const u = sp / (sp - sq); poly.push([P[0] + (Q[0] - P[0]) * u, P[1] + (Q[1] - P[1]) * u]); }
    });
  }
  return poly;
}
// Same-facing faces sharing a plane flicker and bake black; a patch pressed all over by an opposite face is out of sight.
function lyingOnEachOther(tris) {
  const shared = new Map(), flat = [];
  for (const t of tris) {
    const n = cross(sub(t.p[1], t.p[0]), sub(t.p[2], t.p[0])), L = Math.hypot(...n);
    if (L > 1e-9) flat.push({ ...t, n: n.map(v => v / L), d: dot(n, t.p[0]) / L });
  }
  flat.sort((a, c) => a.d - c.d);
  for (let i = 0; i < flat.length; i++) {
    const A = flat[i], ax = A.n.map(Math.abs).indexOf(Math.max(...A.n.map(Math.abs))), keep = [0, 1, 2].filter(q => q !== ax);
    const on = t => { const p = t.p.map(v => keep.map(q => v[q])); return area(p) < 0 ? p.reverse() : p; };
    for (let k = i + 1; k < flat.length && flat[k].d - A.d < 2e-4; k++) {
      const B = flat[k];
      if (dot(A.n, B.n) < 0.99995) continue;
      const P = clip(on(A), on(B)), a = Math.abs(area(P));
      if (a <= 1e-6) continue;
      const pressed = flat.filter(C => Math.abs(C.d + A.d) < 2e-4 && dot(C.n, A.n) < -0.99995).reduce((s, C) => s + Math.abs(area(clip(P, on(C)))), 0);
      if (pressed < a - 1e-7) { const key = [A.name, B.name].sort().join(' and '); shared.set(key, (shared.get(key) || 0) + a - pressed); }
    }
  }
  return shared;
}

test('the sofa and the armchairs have no two faces lying on each other, so their backs never flash black', () => {
  const boxes = WORLD.colliders.filter(c => /^(couch_e(_arm\d)?|armchair\d)$/.test(c.name));
  assert.equal(boxes.length, 5);
  const inside = p => boxes.some(c => p[0] >= c.min[0] - 0.01 && p[0] <= c.max[0] + 0.01 && p[1] >= c.min[1] - 0.01 && p[1] <= c.max[1] + 0.01 && p[2] > -0.45 && p[2] < 0.4);
  // Their undersides (the base's and the arms' bottoms, 12 cm over the floor) face the floor, where no eye goes.
  const up = t => { const n = cross(sub(t.p[1], t.p[0]), sub(t.p[2], t.p[0])); return n[2] / Math.hypot(...n) > -0.9; };
  const seen = triangles('lounge_soft').filter(t => t.p.every(inside) && up(t));
  assert.ok(seen.length > 15000, `${seen.length} triangles on the three`);
  const shared = lyingOnEachOther(seen);
  assert.equal(shared.size, 0, [...shared].map(([k, a]) => `${k}: ${(a * 1e4).toFixed(1)} cm2`).join('; '));
});

test('the club chairs in the video corner have no two faces lying on each other, so their arms never show a black patch', () => {
  const boxes = WORLD.colliders.filter(c => /^lounge_chair\d$/.test(c.name));
  assert.equal(boxes.length, 2);
  const inside = p => boxes.some(c => p[0] >= c.min[0] - 0.02 && p[0] <= c.max[0] + 0.02 && p[1] >= c.min[1] - 0.02 && p[1] <= c.max[1] + 0.02 && p[2] > 0 && p[2] < 1);
  // The gallery is one baked mesh, so each triangle is named by where it sits.
  const at = t => [0, 1, 2].map(i => ((t.p[0][i] + t.p[1][i] + t.p[2][i]) / 3).toFixed(2)).join(' ');
  const seen = triangles('gallery').filter(t => t.p.every(inside)).map(t => ({ ...t, name: at(t) }));
  assert.ok(seen.length > 4000, `${seen.length} triangles on the two`);
  const shared = [...lyingOnEachOther(seen)].sort((a, c) => c[1] - a[1]);
  assert.equal(shared.length, 0, `${(shared.reduce((s, [, a]) => s + a, 0) * 1e4).toFixed(1)} cm2: ` + shared.slice(0, 4).map(([k, a]) => `${k}: ${(a * 1e4).toFixed(1)} cm2`).join('; '));
});

const bounds = pts => ({ lo: [0, 1, 2].map(i => Math.min(...pts.map(v => v[i]))), hi: [0, 1, 2].map(i => Math.max(...pts.map(v => v[i]))) });
const normal = t => { const n = cross(sub(t.p[1], t.p[0]), sub(t.p[2], t.p[0])), L = Math.hypot(...n); return n.map(v => v / L); };

test('a brass bar and a skirting run round the lounge from one side of the steps to the other, and lie on nothing', () => {
  const tris = triangles('edging'), [x0, y0, x1, y1] = [2.4, 7, 9.8, 13.6], near = (a, b) => Math.abs(a - b) < 1e-4;
  const long = (axis, at, z) => tris.some(t => t.p.every(v => near(v[axis], at) && v[2] > z[0] - 1e-4 && v[2] < z[1] + 1e-4));
  for (const [d, z] of [[0.021, [-0.038, -0.002]], [0.014, [-0.45, -0.386]]]) for (const [axis, at] of [[0, x0 + d], [0, x1 - d], [1, y0 + d], [1, y1 - d]]) assert.ok(long(axis, at, z), `nothing ${d} m off the wall at ${at}`);
  // Every piece shows its face to the lounge or up, never to the wall it stands against.
  const mid = [(x0 + x1) / 2, (y0 + y1) / 2];
  assert.equal(tris.filter(t => { const n = normal(t); return n[2] < 0.5 && n[2] > -0.99 && n[0] * (mid[0] - t.p[0][0]) + n[1] * (mid[1] - t.p[0][1]) < 0.01; }).length, 0, 'a face looks into the wall');
  assert.ok(tris.every(t => t.p.every(v => v[0] < x1 - 0.022 || v[1] < 8.8001 || v[1] > 11.7999)), 'the steps stay free');
  const shared = lyingOnEachOther([...tris, ...triangles('steps')]);
  assert.equal(shared.size, 0, [...shared].map(([k, a]) => `${k}: ${(a * 1e4).toFixed(1)} cm2`).join('; '));
});

test('the three light lines on the pit\'s steps sit alike, each flush in the face of its brass nosing, and nothing on the steps lies on anything else', () => {
  const tris = triangles('steps'), baked = tris.filter(t => t.name === 'steps_baked');
  for (const name of ['pit_edge_led', 'pit_step0_led', 'pit_step1_led']) {
    const { lo, hi } = bounds(tris.filter(t => t.name === name).flatMap(t => t.p));
    assert.ok(hi[0] - lo[0] < 1e-5 && Math.abs(hi[2] - lo[2] - 0.007) < 1e-4 && hi[1] - lo[1] > 2.8, `${name}: ${JSON.stringify({ lo, hi })}`);
    // The bar's face runs on above and below it, in the same plane.
    const face = baked.filter(t => normal(t)[0] < -0.999 && t.p.every(v => Math.abs(v[0] - lo[0]) < 1e-5)).flatMap(t => t.p);
    assert.ok(face.some(v => v[2] > hi[2] + 0.013) && face.some(v => v[2] < lo[2] - 0.014), `${name}: no nosing face round it`);
    // And the step or the hall floor it lights is 16 mm over its top, so the feet see no change.
    const step = WORLD.floors.find(f => Math.abs(f.z - hi[2] - 0.016) < 1e-4 && f.min[0] - hi[0] < 0.022 && f.min[0] > lo[0] && f.min[1] <= lo[1] && f.max[1] >= hi[1]);
    assert.ok(step, `${name}: no step over it`);
  }
  for (const z of [-0.15, -0.3]) assert.ok(baked.some(t => normal(t)[2] > 0.999 && t.p.every(v => Math.abs(v[2] - z) < 1e-5)), `a tread's top at ${z}`);
  const shared = lyingOnEachOther(tris);
  assert.equal(shared.size, 0, [...shared].map(([k, a]) => `${k}: ${(a * 1e4).toFixed(1)} cm2`).join('; '));
});

test('the glass wall\'s frame, the stairs and the skirting have no two faces lying on each other where you can see them', () => {
  // Out of sight: what stands on the ground's underside, the south wall's outside and the frame's top over the ceiling.
  const seen = triangles('shell').filter(t => { const n = normal(t); return t.name === 'shell_baked' && !(n[2] < -0.9 && t.p[0][2] < 1e-3) && !(n[1] < -0.9 && t.p[0][1] < 1e-3) && !(n[2] > 0.9 && t.p[0][2] > 6.499); });
  assert.ok(seen.length > 2000);
  // Under a tenth of a square centimetre is two walls meeting at one line, rounded a micron over each other in the file.
  const shared = [...lyingOnEachOther(seen)].filter(([, a]) => a >= 0.1e-4).map(([k, a]) => `${k}: ${(a * 1e4).toFixed(1)} cm2`);
  assert.deepEqual(shared, []);
});

test('the radiator, Jessi\'s bed and the plant by the piano have no two faces lying on each other', () => {
  const corner = triangles('corner');
  for (const [name, top] of [['radiator', 0.75], ['dog_bed', 0.3], ['piano_plant', 1.6]]) {
    const c = name === 'dog_bed' ? BED : WORLD.colliders.find(o => o.name === name);
    const inside = p => p[0] >= c.min[0] - 0.02 && p[0] <= c.max[0] + 0.02 && p[1] >= c.min[1] - 0.02 && p[1] <= c.max[1] + 0.02 && p[2] > -0.01 && p[2] < top;
    const at = t => [0, 1, 2].map(i => ((t.p[0][i] + t.p[1][i] + t.p[2][i]) / 3).toFixed(2)).join(' ');
    const tris = corner.filter(t => t.p.every(inside)).map(t => ({ ...t, name: t.name.endsWith('_baked') ? at(t) : t.name }));
    assert.ok(tris.length > 3000, `${name}: ${tris.length} triangles`);
    const shared = [...lyingOnEachOther(tris)].sort((a, b) => b[1] - a[1]);
    assert.equal(shared.length, 0, `${name}: ` + shared.slice(0, 4).map(([k, a]) => `${k}: ${(a * 1e4).toFixed(1)} cm2`).join('; '));
  }
});

test('Jessi\'s bed has room for her curled up or on her side, its cushion where the page lays her, and it keeps clear of the radiator', () => {
  const rad = WORLD.colliders.find(c => c.name === 'radiator'), at = WORLD.points.jessi_bed, { x: cx, y: cy } = BED;
  for (const b of WORLD.colliders.filter(c => c.name === 'dog_bed')) assert.ok(Math.hypot(at[0] - (b.min[0] + b.max[0]) / 2, at[1] - (b.min[1] + b.max[1]) / 2) < 1e-6, 'she lies in its middle');
  const tris = triangles('corner').filter(t => t.p.every(p => Math.hypot(p[0] - cx, p[1] - cy) < 0.6 && p[2] < 0.3));
  // The bolster's inside face just over the cushion, round every side but the low front where she steps in: at least
  // 56 cm across (curled up she is about 36 cm, on her side about 50 by 30).
  const inside = Array(36).fill(Infinity);
  for (const p of tris.flatMap(t => t.p)) {
    const r = Math.hypot(p[0] - cx, p[1] - cy);
    if (p[2] > at[2] + 0.005 && p[2] < at[2] + 0.02 && r > 0.2) { const k = Math.floor((Math.atan2(p[1] - cy, p[0] - cx) + Math.PI) / (2 * Math.PI) * 36) % 36; inside[k] = Math.min(inside[k], r); }
  }
  const sides = inside.filter(Number.isFinite);
  assert.ok(sides.length >= 27 && Math.min(...sides) > 0.28 && Math.max(...sides) < 0.4, inside.map(r => (r * 100).toFixed(0)).join(' '));
  // The cushion's top, where she lies, within a centimetre of where the page puts her.
  const top = Math.max(...tris.filter(t => t.p.every(p => Math.hypot(p[0] - cx, p[1] - cy) < 0.05)).flatMap(t => t.p.map(p => p[2])));
  assert.ok(Math.abs(top - at[2]) < 0.01, `cushion top ${top.toFixed(3)} against ${at[2]}`);
  assert.ok(rad.min[1] - BED.max[1] > 0.03, 'a gap to the radiator');
  // Her plush bone on the bolster's back is the right way out (it once baked black, inside out): its top faces up.
  const bone = tris.filter(t => t.p.every(p => p[2] > at[2] + 0.04 && Math.hypot(p[0] - cx, p[1] - cy) > 0.3 && Math.hypot(p[0] - cx, p[1] - cy) < 0.47));
  // (Two faces under its little fabric tag look down.)
  const down = bone.filter(t => normal(t)[2] <= 0).length;
  assert.ok(bone.length > 100 && down < 5, `${down} of ${bone.length} faces on the bone's top face down`);
});

test("there is a way in to the cat tree between the egg chair and the consoles' shelf, wide enough for Pishi", () => {
  const tall = name => WORLD.colliders.filter(c => c.name === name && c.max[2] > 0.3), gap = (a, b) => Math.hypot(...[0, 1].map(i => Math.max(a.min[i] - b.max[i], 0, b.min[i] - a.max[i])));
  const [shelf] = tall('console_shelf'), [tree] = tall('cat_tree'), egg = tall('egg_chair');
  assert.equal(egg.length, 2);
  for (const c of [tree, ...egg]) assert.ok(gap(shelf, c) > 0.56, `${c.name} leaves ${(100 * gap(shelf, c)).toFixed(0)} cm`);
  const { groundAt } = makeCollision(WORLD);
  assert.equal(groundAt(1.8 + 0.25, -13.3, 0), 0.045, 'a foot on the stand is on its base, not in it');
});

test('beside Jessi\'s round bed you stand on the floor, never on air, and on it you stand on the bed', () => {
  const { groundAt } = makeCollision(WORLD), at = r => Array.from({ length: 72 }, (_, i) => groundAt(BED.x + r * Math.cos(i * Math.PI / 36), -(BED.y + r * Math.sin(i * Math.PI / 36)), 0.2));
  // The page lets a foot stand 5 cm past a box's edges, so 7 cm past its corner.
  assert.ok(at(BED.r + 0.075).every(g => g === 0), 'on air past its rim');
  assert.ok(at(BED.r - 0.07).every(g => g === 0.16), 'through its rim');
});

test('the plant stands back by the glass, every leaf clear of the glass wall and its frame', () => {
  const c = WORLD.colliders.find(o => o.name === 'piano_plant'), glass = WORLD.colliders.find(o => o.name === 'glass_e');
  assert.ok((c.min[1] + c.max[1]) / 2 > 14.3, 'moved back toward the glass');
  const near = triangles('corner').filter(t => t.p.every(p => Math.abs(p[0] - (c.min[0] + c.max[0]) / 2) < 1.2 && Math.abs(p[1] - (c.min[1] + c.max[1]) / 2) < 1.2));
  const north = Math.max(...near.flatMap(t => t.p.map(p => p[1])));
  // The mullions' room face is 2 cm short of the glass collider's.
  assert.ok(north < glass.min[1] - 0.04, `its furthest leaf reaches y ${north.toFixed(3)}`);
});

test('the downlights sit flush in their holes on an even grid, clear of the beams and the skylight, one fitting drawn at every spot', () => {
  const H = 6.5, UNDER = 2.75, SKY = [17.3, 10.0, 19.3, 12.0], BEAMS = [6.5, 9.0, 13.0], { from, at } = WORLD.downlights;
  const roof = at.filter(([, , z]) => z === H), under = at.filter(([, , z]) => z === UNDER);
  assert.deepEqual([roof.length, under.length, at.length], [39, 8, 47]);
  assert.ok(roof.every(l => l[3] === 1) && under.every(l => l[3] === 0.74), 'smaller under the mezzanine');
  assert.ok(at.some(l => l.every((v, i) => i === 3 || v === from[i])), 'the one in the file stands at a real spot');
  const cols = [...new Set(roof.map(l => l[0]))].sort((a, b) => a - b), rows = [...new Set(roof.map(l => l[1]))].sort((a, b) => a - b);
  assert.deepEqual(cols.map((x, i) => +(x - i * 2.75).toFixed(3)), Array(8).fill(1.375), 'eight columns 2.75 m apart');
  assert.deepEqual(rows, [1.6, 4.8, 7.75, 11.0, 14.05]);
  assert.deepEqual([...new Set(under.map(l => l[0]))].sort((a, b) => a - b), cols.slice(0, 4), 'under the mezzanine on the same columns');
  const fit = triangles('downlight'), trim = bounds(fit.filter(t => t.name === 'downlight_baked').flatMap(t => t.p)), lens = bounds(fit.filter(t => t.name === 'downlight_lens').flatMap(t => t.p));
  assert.deepEqual([...new Set(fit.map(t => t.name))].sort(), ['downlight_baked', 'downlight_lens']);
  assert.ok(Math.abs(trim.lo[2] - (from[2] - 0.003)) < 1e-4 && Math.abs(lens.lo[2] - (from[2] + 0.094)) < 1e-4, 'its flange 3 mm proud of the ceiling, its lens 9.4 cm up in the baffle');
  for (const i of [0, 1]) assert.ok(Math.abs((trim.lo[i] + trim.hi[i]) / 2 - from[i]) < 1e-3 && Math.abs((trim.hi[i] - trim.lo[i]) / 2 - 0.115) < 1e-3, 'round its spot');
  const flat = triangles('shell').filter(t => t.name === 'shell_baked' && [H, UNDER].some(z => t.p.every(p => Math.abs(p[2] - z) < 1e-4)));
  const covers = (z, [u, v]) => flat.some(({ p: [P, Q, R] }) => {
    if (Math.abs(P[2] - z) > 1e-3) return false;
    const d = (Q[0] - P[0]) * (R[1] - P[1]) - (R[0] - P[0]) * (Q[1] - P[1]);
    const a = ((u - P[0]) * (R[1] - P[1]) - (R[0] - P[0]) * (v - P[1])) / d, b = ((Q[0] - P[0]) * (v - P[1]) - (u - P[0]) * (Q[1] - P[1])) / d;
    return a >= 0 && b >= 0 && a + b <= 1;
  });
  for (const [x, y, z, k] of at) {
    assert.ok(z === UNDER || BEAMS.every(b => Math.abs(y - b) > 0.1 + 0.115 * k + 0.05), `${x} ${y} is under a beam`);
    assert.ok(!(x > SKY[0] - 0.45 && x < SKY[2] + 0.45 && y > SKY[1] - 0.45 && y < SKY[3] + 0.45), `${x} ${y} is by the skylight`);
    const spots = [[x, y], ...[0, 1, 2, 3, 4, 5].map(i => [x + 0.085 * k * Math.cos(i), y + 0.085 * k * Math.sin(i)])];
    assert.ok(!spots.some(p => covers(z, p)), `${x} ${y}: the ceiling is not open over it`);
    for (let i = 0; i < 24; i++) assert.ok(covers(z, [x + 0.1 * k * Math.cos(i / 4), y + 0.1 * k * Math.sin(i / 4)]), `${x} ${y}: a gap in the ceiling by its flange`);
  }
  // No needle-thin faces: along the metre-long ones a cut slab had, the page's wood slats tore into a crack.
  const below = flat.filter(t => normal(t)[2] < -0.99);
  const thin = below.map(({ p: [P, Q, R] }) => { const e = [sub(Q, P), sub(R, Q), sub(P, R)].map(v => Math.hypot(...v)); return Math.hypot(...cross(sub(Q, P), sub(R, P))) / Math.max(...e) ** 2; });
  assert.ok(below.length > 1000 && Math.min(...thin) > 0.01, `${below.length} faces, the thinnest ${Math.min(...thin).toFixed(5)}`);
});

test('the light in a fitting lies inside its baffle, from the mouth to just under the lens, a hint below and over white above', () => {
  const [x, y, z] = WORLD.downlights.from, trim = triangles('downlight').filter(t => t.name === 'downlight_baked');
  const [first, last] = [CUP[0], CUP.at(-1)];
  assert.ok(first[0] > 0.004 && last[0] < 0.094, 'between the bezel and the lens');
  for (const { p } of trim) for (let k = 0; k < 3; k++) for (const u of [0, 0.25, 0.5, 0.75]) {
    const q = p[k].map((v, i) => v + (p[(k + 1) % 3][i] - v) * u), h = q[2] - z, r = Math.hypot(q[0] - x, q[1] - y);
    if (h < first[0] || h > last[0] || r > 0.08) continue;
    const lit = first[1] + (last[1] - first[1]) * (h - first[0]) / (last[0] - first[0]);
    assert.ok(r - lit > 0.0002, `the baffle is at ${(r * 1000).toFixed(2)} mm where the light is at ${(lit * 1000).toFixed(2)}, ${(h * 1000).toFixed(1)} mm up`);
  }
  assert.ok(first[2] < 0.2 && last[2] > 1 && CUP.every((c, i) => !i || c[2] > CUP[i - 1][2]), 'it only grows toward the lens');
  assert.ok(HALO.r < 0.3 && HALO.glow < 0.5, 'the halo stays small and soft');
});

test('the skylight is a deep walnut-lined well, its glass on top, a light line all round it just under the glass', () => {
  const H = 6.5, SKY = [17.3, 10.0, 19.3, 12.0], tris = triangles('ceiling'), box = re => bounds(tris.filter(t => re.test(t.name)).flatMap(t => t.p));
  const glass = box(/^window_glass_roof$/), led = box(/^ceiling_light_sky$/);
  assert.ok(Math.abs(glass.lo[2] - (H + 0.624)) < 1e-4 && glass.lo[0] < SKY[0] - 0.019 && glass.hi[0] > SKY[2] + 0.019, JSON.stringify(glass));
  // On its ledge 2.6 cm under the glass, 4 mm behind the ledge's edge, so it is out of sight from straight below.
  assert.ok(Math.abs(led.hi[2] - (glass.lo[2] - 0.026)) < 1e-4 && Math.abs(led.hi[2] - led.lo[2] - 0.008) < 1e-4, JSON.stringify(led));
  const inner = re => { const pts = tris.filter(t => re.test(t.name)).flatMap(t => t.p), near = (i, side) => pts.filter(p => p[2] > glass.lo[2] - 0.04 && p[2] < glass.lo[2] - 0.02).map(p => (p[i] - (SKY[i] + SKY[i + 2]) / 2) * side).filter(v => v > 0); return [[0, -1], [0, 1], [1, -1], [1, 1]].map(([i, s]) => Math.min(...near(i, s))); };
  for (const v of inner(/^ceiling_light_sky$/)) assert.ok(Math.abs(v - 0.988) < 1e-4, `the line's face ${v.toFixed(4)} m from the middle`);
  for (const v of inner(/^ceiling_baked$/)) assert.ok(Math.abs(v - 0.984) < 1e-4, `its ledge's edge ${v.toFixed(4)} m from the middle`);
  assert.ok(!triangles('shell').some(t => /^skylight_(frame|glass)/.test(t.name)), 'the old frame and glass are gone');
  const shared = lyingOnEachOther([...tris, ...triangles('downlight')]);
  assert.equal(shared.size, 0, [...shared].map(([k, a]) => `${k}: ${(a * 1e4).toFixed(1)} cm2`).join('; '));
});

test('the round piano step and platform hold you right out to the rim you see, and not a step past it', () => {
  const X = 18.3, Y = 11, col = makeCollision({ ...WORLD, colliders: [] }), points = triangles('shell').filter(t => t.name === 'shell_baked').flatMap(t => t.p);
  for (const z of [0.15, 0.3]) {
    const rim = Math.max(...points.filter(p => Math.abs(p[2] - z) < 1e-3).map(p => Math.hypot(p[0] - X, p[1] - Y)).filter(r => r < 2.5));
    assert.ok(rim > 1.5, `the rim at ${z} m is ${rim} m out`);
    const wrong = [];
    for (let d = 0; d < 360; d += 0.5) {
      const holds = r => col.groundAt(X + r * Math.cos(d * Math.PI / 180), -(Y + r * Math.sin(d * Math.PI / 180)), z) >= z;
      if (!holds(rim - 0.03) || !holds(rim - 0.3)) wrong.push(`short at ${d} degrees`);
      if (holds(rim + 0.002)) wrong.push(`on air at ${d} degrees`);
    }
    assert.deepEqual(wrong.slice(0, 5), [], `${wrong.length} of 720 directions at ${z} m`);
  }
});

test('the cat tree has no two faces lying on each other, so its den\'s edges never show a black line', () => {
  const c = WORLD.colliders.find(c => c.name === 'cat_tree');
  const inside = p => p[0] >= c.min[0] && p[0] <= c.max[0] && p[1] >= c.min[1] && p[1] <= c.max[1] && p[2] > -0.01 && p[2] <= c.max[2];
  const tris = triangles('lounge').filter(t => t.p.every(inside));
  assert.ok(tris.length > 1000, `${tris.length} triangles on the cat tree`);
  const shared = lyingOnEachOther(tris);
  const total = [...shared.values()].reduce((s, a) => s + a, 0);
  assert.equal(shared.size, 0, `${(total * 1e4).toFixed(1)} cm2 shared`);
});

test('the cat tree\'s den is closed: a ray at its front stops on the door board unless it goes through the round door, and one at a side or the back stops on that board', () => {
  // The den as lounge_props.py builds it: x, y, z ranges, its boards' thickness, the door hole's centre (y, z) and radius.
  const X = [0.32, 0.92], Y = [13.95, 14.27], Z = [0.035, 0.4], T = 0.018, DOOR = [14.11, 0.2075, 0.1];
  const near = p => p[0] > X[0] - 0.05 && p[0] < X[1] + 0.05 && p[1] > Y[0] - 0.05 && p[1] < Y[1] + 0.05 && p[2] > Z[0] - 0.05 && p[2] < Z[1] + 0.05;
  const tris = triangles('lounge').filter(t => t.p.every(near));
  // Where a ray along axis ax first meets the den, coming from the + side (s = -1) or the - side (s = 1), at (u, v) on the other two axes.
  const firstHit = ax => {
    const [i, j] = [0, 1, 2].filter(q => q !== ax), cell = new Map(), C = 0.005, key = (a, b) => a * 100000 + b;
    for (const t of tris) {
      const us = t.p.map(p => p[i]), vs = t.p.map(p => p[j]);
      for (let a = Math.floor(Math.min(...us) / C); a <= Math.floor(Math.max(...us) / C); a++) {
        for (let b = Math.floor(Math.min(...vs) / C); b <= Math.floor(Math.max(...vs) / C); b++) {
          if (!cell.has(key(a, b))) cell.set(key(a, b), []);
          cell.get(key(a, b)).push(t);
        }
      }
    }
    return (s, u, v) => {
      let best = s < 0 ? -Infinity : Infinity;
      for (const { p: [P, Q, R] } of cell.get(key(Math.floor(u / C), Math.floor(v / C))) || []) {
        const d = (Q[i] - P[i]) * (R[j] - P[j]) - (R[i] - P[i]) * (Q[j] - P[j]);
        if (Math.abs(d) < 1e-14) continue;
        const l1 = ((u - P[i]) * (R[j] - P[j]) - (R[i] - P[i]) * (v - P[j])) / d, l2 = ((Q[i] - P[i]) * (v - P[j]) - (u - P[i]) * (Q[j] - P[j])) / d;
        if (l1 < -1e-9 || l2 < -1e-9 || l1 + l2 > 1 + 1e-9) continue;
        const at = P[ax] + l1 * (Q[ax] - P[ax]) + l2 * (R[ax] - P[ax]);
        best = s < 0 ? Math.max(best, at) : Math.min(best, at);
      }
      return best;
    };
  };
  // Every square millimetre of a face; rays skimming along a bevelled edge or seam that runs with them are left out.
  const grid = (a, b, f) => { for (let u = a[0] + 0.00037; u < a[1]; u += 0.001) for (let v = b[0] + 0.00037; v < b[1]; v += 0.001) f(u, v); };
  const alongX = firstHit(0), alongY = firstHit(1), open = { front: 0, back: 0, left: 0, right: 0 };
  grid(Y, Z, (y, z) => {
    if (Math.min(y - Y[0], Y[1] - y) < 0.004) return;
    if (Math.hypot(y - DOOR[0], z - DOOR[1]) > DOOR[2] + 0.001 && alongX(-1, y, z) < X[1] - T - 0.0005) open.front++;
    if (alongX(1, y, z) > X[0] + T + 0.0005) open.back++;
  });
  grid(X, Z, (x, z) => {
    if (Math.min(x - X[0], X[1] - x) < 0.004) return;
    if (alongY(1, x, z) > Y[0] + T + 0.0005) open.left++;
    if (alongY(-1, x, z) < Y[1] - T - 0.0005) open.right++;
  });
  assert.deepEqual(open, { front: 0, back: 0, left: 0, right: 0 }, `square millimetres open: ${JSON.stringify(open)}`);
});

test('the warm pool under the arc lamp is a light only the shell bakes with, and every bake lets go of its light map', () => {
  const ROOT = fileURLToPath(new URL('../../', import.meta.url)), read = f => readFileSync(ROOT + f, 'utf8').replaceAll('\r\n', '\n');
  assert.match(read('blender/zones/lounge.py'), /^\s+spot\('L_lounge_pool', [\d.]+, \(LX, LY - [\d.]+, z \+ [\d.]+\), .*, zone='shell'\)$/m);
  // bake.py's own bake() on stand-ins for Blender, for every zone of the house.
  const py = `import ast, json, os, sys, types
S = types.SimpleNamespace
class Nodes(dict):
    active = None
    def new(self, kind):
        self['bake_target'] = S(image=None)
        return self['bake_target']
class Obj(S):
    def get(self, k, d=None):
        return getattr(self, k, d)
    def select_set(self, v):
        pass
def run(zid):
    baked = Obj(name=zid + '_baked', type='MESH', hide_render=False, data=S(polygons=[]), material_slots=[S(material=S(node_tree=S(nodes=Nodes()))) for _ in range(2)])
    lights = [Obj(name='L_lounge_pool', type='LIGHT', hide_render=False, material_slots=[], zone='shell'), Obj(name='L_lounge_lamp', type='LIGHT', hide_render=False, material_slots=[])]
    seen = []
    bpy = S(context=S(scene=S(cycles=S(samples=0, use_denoising=True, sample_clamp_indirect=0.0), objects=[baked] + lights), view_layer=S(objects=S(active=None))),
            data=S(images=S(new=lambda *a, **k: S(save=lambda: None), remove=lambda im: None)),
            ops=S(object=S(select_all=lambda **k: None, bake=lambda **k: seen.extend(o.name for o in lights if o.hide_render))))
    ns = {'bpy': bpy, 'os': os, 'GROUPS': {zid: {'object': baked}}}
    exec(compile(ast.Module([n for n in tree.body if isinstance(n, ast.FunctionDef) and n.name in ('shut_lights', 'own_pass', 'bake')], []), 'bake.py', 'exec'), ns)
    ns['bake'](zid, 64, 1, '.')
    return {'off': seen, 'still_off': [o.name for o in lights if o.hide_render], 'maps_held': sum(s.material.node_tree.nodes['bake_target'].image is not None for s in baked.material_slots)}
tree = ast.parse(open(sys.argv[1], encoding='utf-8').read())
print(json.dumps({z: run(z) for z in json.loads(sys.argv[2])}))`;
  const zones = WORLD.zones.map(z => z.id), r = spawnSync(process.env.PYTHON || 'python', ['-c', py, ROOT + 'blender/lib/bake.py', JSON.stringify(zones)], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const got = JSON.parse(r.stdout.trim().split('\n').pop());
  assert.ok(zones.includes('shell') && zones.length > 5, zones.join());
  for (const z of zones) assert.deepEqual(got[z], { off: z === 'shell' ? [] : ['L_lounge_pool'], still_off: [], maps_held: 0 }, z);
});

test('a strip too thin for the light map takes the light of the faces beside it, not black, and spoils nothing round it', () => {
  // Two lit squares, warm and cool, and between them a strip 0.4 texels wide that no texel's middle lies in; a second such strip touches nothing.
  // A green square's own edge lies one texel from the first strip.
  const py = `import json, sys
sys.path.insert(0, sys.argv[1]); sys.dont_write_bytecode = True
import numpy as np
from mend import mend
x, filled = np.zeros((64, 64, 3), np.float32), np.zeros((64, 64), bool)
quad = lambda x0, y0, x1, y1: [[[x0, y0], [x1, y0], [x1, y1]], [[x0, y0], [x1, y1], [x0, y1]]]
x[4:20, 4:20], x[30:46, 4:20] = (0.8, 0.4, 0.2), (0.2, 0.4, 0.8)
x[11:20, 30:46] = (0, 1, 0)
filled[4:20, 4:20] = filled[30:46, 4:20] = filled[11:20, 30:46] = True
uv = np.array(quad(4, 4, 20, 20) + quad(4, 30, 20, 46) + quad(30, 10.55, 46, 10.95) + quad(30, 40.55, 46, 40.95) + quad(30, 12, 46, 20), float) / 64
corner = np.array([[0, 1, 2], [0, 2, 3], [4, 5, 6], [4, 6, 7], [3, 2, 5], [3, 5, 4], [8, 9, 10], [8, 10, 11], [12, 13, 14], [12, 14, 15]])
was = x.copy()
missed = mend(x, filled, corner, uv, np.zeros(10, int))
print(json.dumps(dict(missed=int(missed), strip=x[10, 30:46].tolist(), squares=bool((x[:, :21] == was[:, :21]).all() and (x[11:20, 30:46] == was[11:20, 30:46]).all()), lone=float(x[36:46, 28:48].max()), far=float(x[20:, 26:].max()))))`;
  const r = spawnSync(process.env.PYTHON || 'python', ['-c', py, fileURLToPath(new URL('../../blender/lib', import.meta.url))], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const got = JSON.parse(r.stdout);
  assert.equal(got.missed, 2);
  assert.ok(got.strip.every(([a, b, c]) => a > 0.19 && a < 0.81 && Math.abs(b - 0.4) < 0.01 && Math.abs(a + c - 1) < 0.02), JSON.stringify(got.strip.slice(0, 3)));
  assert.ok(got.squares && got.lone === 0 && got.far === 0, JSON.stringify(got));
});
