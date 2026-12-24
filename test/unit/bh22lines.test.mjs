import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FACE, WAIST, NOSE, ring, bar, band, fill } from '../../web/src/pure/bh22lines.js';
import { heart, arch, cross } from '../../web/src/pure/bh22.js';

const three = list => Array.from({ length: list.length / 3 }, (_, i) => list.slice(i * 3, i * 3 + 3));
const size = v => Math.hypot(...v), dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0), near = (a, b, by = 1e-9) => Math.abs(a - b) < by;
// How far a part of the model reaches, by the name of its look.
function reach(file, part, look) {
  const b = readFileSync(new URL(`../../web/assets/${file}`, import.meta.url)), doc = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8')), node = doc.nodes.find(n => n.name === part);
  const family = [node, ...(node.children || []).map(i => doc.nodes[i])].filter(n => n.mesh !== undefined).flatMap(n => doc.meshes[n.mesh].primitives), { min, max } = doc.accessors[family.find(p => doc.materials[p.material].name === look).attributes.POSITION];
  return { min, max };
}

test('the lines lie where the model has room for them: round the glass of its face, and half let into its waist', () => {
  const glass = reach('bh22.glb', 'dome', 'bh_glass'), waist = reach('bh22.glb', 'body', 'bh_plastic');
  assert.ok(near(FACE.w / 2 - FACE.half, glass.max[0], 1e-4) && near(FACE.at[1] + FACE.h / 2 - FACE.half, glass.max[1], 1e-4) && near(FACE.at[1] - FACE.h / 2 + FACE.half, glass.min[1], 1e-4), 'from the edge of the glass outwards');
  assert.ok(FACE.at[2] <= glass.max[2] && FACE.at[2] > glass.min[2], 'no further out than the glass');
  assert.ok(near(WAIST.w / 2 - WAIST.out, waist.max[0], 1e-4) && near(WAIST.h / 2 - WAIST.out, waist.max[2], 1e-4), 'its inner half is in the collar');
  assert.ok(WAIST.at[1] - WAIST.half > waist.min[1] && WAIST.at[1] + WAIST.half < waist.max[1]);
});

test('a line round a rounded rectangle goes once round, straight out all the way, both its sides at every point', () => {
  for (const [r, lying] of [[FACE, false], [WAIST, true]]) {
    const g = ring(r, lying), at = three(g.position), along = three(g.along), out = three(g.out), up = three(g.up);
    assert.equal(at.length, 72); assert.equal(g.index.length, 36 * 6); assert.equal(Math.max(...g.index), 71);
    let round = 0;
    for (let i = 0; i < at.length; i += 2) {
      assert.deepEqual(at[i], at[i + 1]); assert.deepEqual([g.side[i], g.side[i + 1]], [-1, 1]);
      round += size(at[i].map((v, k) => v - at[(i + 2) % 72][k]));
      assert.ok(near(size(up[i]), r.half) && near(size(out[i]), r.out || 0) && near(size(along[i]), 1));
      assert.ok(Math.abs(dot(along[i], up[i])) < 0.1 * r.half && Math.abs(dot(along[i], out[i])) < 0.1 * r.half, `corner ${i}: across its way`);
      if (r.out) assert.ok(dot(out[i], at[i].map((v, k) => v - r.at[k])) > 0, 'out, not in');
    }
    assert.ok(near(round, 2 * (r.w + r.h) - (8 - 2 * Math.PI) * r.r, 5e-4), `${round} m round`);
  }
  const nose = bar(NOSE);
  assert.deepEqual(nose.index.length, 6); assert.deepEqual(three(nose.along)[0], [1, 0, 0]);
});

test('the arcs and the x as bands: down their middle, as wide as their outlines', () => {
  const arc = band(arch()), mid = three(arc.position), up = three(arc.up);
  assert.ok(mid.every(p => near(Math.hypot(p[0], p[1] + 0.012 * 0.45), 0.012 - 0.00225)) && up.every(v => near(size(v), 0.00225)));
  for (const c of cross()) {
    const b = band(c), [p, , q] = three(b.position);
    assert.ok(near(size(p.map((v, i) => v - q[i])), 0.024) && three(b.up).every(v => near(size(v), 0.00275)));
  }
});

test('a heart fills round its middle, its rim where the outline is', () => {
  const pts = heart(), g = fill(pts), up = three(g.up);
  assert.ok(g.position.every(v => v === 0) && g.along.every(v => v === 0));
  assert.equal(g.side[0], 0); assert.ok(g.side.slice(1).every(s => s === 1));
  pts.forEach(([x, y], i) => assert.deepEqual(up[i + 1], [x, y, 0]));
  assert.equal(g.index.length, pts.length * 3);
  // Seen from its middle its rim never doubles back, or the light would lie over itself.
  const turn = pts.map(([x, y], i) => { const [u, v] = pts[(i + 1) % pts.length]; return x * v - y * u; });
  assert.ok(turn.every(t => t < 0) || turn.every(t => t > 0), JSON.stringify(turn.map(t => +(t * 1e6).toFixed(2))));
});
