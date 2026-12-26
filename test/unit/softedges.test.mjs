import test from 'node:test';
import assert from 'node:assert/strict';
import { rims } from '../../web/src/pure/softedges.js';

// A solid from its corners and its flat faces, each face with corners of its own as the models have them.
const solid = (points, faces) => {
  const at = [], tris = [];
  for (const f of faces) { const o = at.length / 3; for (const i of f) at.push(...points[i]); for (let k = 1; k < f.length - 1; k++) tris.push(o, o + k, o + k + 1); }
  return { at, ...rims(Float32Array.from(at), tris) };
};
const rows = ({ strips }) => Array.from({ length: strips.length / 5 }, (_, i) => [...strips.subarray(i * 5, i * 5 + 5)]);
const box = (x = 0) => [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]].map(([a, b, c]) => [a + x, b, c]);
const SIDES = [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [2, 3, 7, 6], [1, 2, 6, 5], [0, 4, 7, 3]];

test('a box has a strip on both sides of each of its twelve edges, and one of the two counts with both faces seen', () => {
  const all = rows(solid(box(), SIDES));
  assert.equal(all.length, 24); assert.equal(all.filter(r => r[4]).length, 12); assert.ok(all.every(r => r[3] >= 0 && r[2] !== r[3]));
});
test('a strip runs round its own face, so that its outside is on the right', () => {
  const at = [0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0], { strips, normals } = rims(Float32Array.from(at), [0, 1, 2, 0, 2, 3]);
  const out = rows({ strips }); assert.equal(out.length, 4, 'the cut across a flat face is no edge'); assert.deepEqual([...normals.slice(0, 3)], [0, 0, 1]);
  for (const [a, b, , over] of out) {
    assert.equal(over, -1); const run = [at[b * 3] - at[a * 3], at[b * 3 + 1] - at[a * 3 + 1]], mid = [(at[b * 3] + at[a * 3]) / 2 - 0.5, (at[b * 3 + 1] + at[a * 3 + 1]) / 2 - 0.5];
    assert.ok(run[1] * mid[0] - run[0] * mid[1] > 0, 'right of the way is away from the middle');
  }
});
test('a corner that goes in has no strips, and faces that carry on round a curve have them for their outline only', () => {
  // An L seen from its side: its one corner going in.
  const flat = [[0, 0], [2, 0], [2, 1], [1, 1], [1, 2], [0, 2]], l = [...flat.map(p => [...p, 0]), ...flat.map(p => [...p, 1])];
  const s = solid(l, [[0, 5, 4, 3, 2, 1], [6, 7, 8, 9, 10, 11], ...flat.map((_, i) => [i, (i + 1) % 6, 6 + (i + 1) % 6, 6 + i])]), all = rows(s), up = (x, y) => all.filter(r => r.slice(0, 2).every(c => s.at[c * 3] === x && s.at[c * 3 + 1] === y)).length;
  assert.equal(all.length, 34); assert.deepEqual([up(2, 0), up(1, 1)], [2, 0]);
  const n = 32, ring = Array.from({ length: n }, (_, i) => [Math.cos(i / n * 2 * Math.PI), Math.sin(i / n * 2 * Math.PI)]), tube = [...ring.map(p => [...p, 0]), ...ring.map(p => [...p, 1])];
  const along = rows(solid(tube, ring.map((_, i) => [i, (i + 1) % n, n + (i + 1) % n, n + i]))).filter(r => r[3] >= 0);
  assert.equal(along.length, 2 * n); assert.ok(along.every(r => r[4] === 0));
});
