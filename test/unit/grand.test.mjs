import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SHINE, strings } from '../../web/src/pure/grand.js';
import { onPath } from '../../web/src/pure/sitway.js';

const { grand, interact } = JSON.parse(readFileSync('web/assets/world.json')), way = JSON.parse(readFileSync('web/assets/sitposes.json')).families.piano;
test('every note has its strings, one low down, then two, then three, over the bridge and onto their pins', () => {
  const s = strings(grand.strings), rows = Array.from({ length: s.length / 8 }, (_, i) => [...s.subarray(i * 8, i * 8 + 8)]);
  const count = 8 + 12 * 2 + 68 * 3; assert.equal(grand.strings.length, 88); assert.equal(rows.length, count * 5);
  for (let i = 0; i < rows.length; i += 5) {
    const [a, b, c] = rows.slice(i, i + 3), same = (p, q) => p.slice(3, 6).every((v, k) => Math.abs(v - q[k]) < 1e-6);
    assert.ok(same(a, b) && same(b, c), 'the three lengths of a string meet');
    assert.ok(rows.slice(i, i + 5).every(r => r.every(Number.isFinite) && r[2] > 0.84 && r[5] > 0.84 && r[2] < 0.9 && r[5] < 0.9), 'above the iron frame and under the lid');
  }
});
test('every finish the model names is one the page has', () => {
  const kinds = [...readFileSync('blender/zones/grand.py', 'utf8').matchAll(/'(?:gr_\w+|paper)': \((\d),/g)].map(m => +m[1]);
  assert.ok(kinds.length >= 18 && kinds.every(k => SHINE[k]) && SHINE.every((_, k) => kinds.includes(k)));
});
test('the way to the piano begins where I stand at the end of its bench and ends on it, the bench pulled in', () => {
  const it = interact.find(i => i.id === 'piano'), first = onPath(way.path, 0), last = onPath(way.path, 1), hip = way.hip.map(v => v * 0.9);
  assert.deepEqual(last, [0, 0, 1]); assert.equal(first[2], 0);
  // Facing north: out to his left is west, ahead is north.
  assert.ok(Math.abs(it.seat[0] - first[0] - it.at[0]) < 0.002 && Math.abs(it.seat[1] + hip[1] + first[1] - it.at[1]) < 0.002, 'it begins at the stand point');
  let was = first; for (let i = 1; i <= 90; i++) { const now = onPath(way.path, i / 90); assert.ok(now[2] >= was[2] && Math.hypot(now[0] - was[0], now[1] - was[1]) < 0.035); was = now; }
});
