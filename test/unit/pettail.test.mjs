import test from 'node:test';
import assert from 'node:assert/strict';
import { clearTail, makeTail } from '../../web/src/pure/pettail.js';

const N = 8, LENS = Array(N).fill(0.04), DT = 1 / 60;
const same = v => Array.from({ length: N }, () => [...v]);
// How far the end of any of its bones is inside a box.
function inside(root, lines, b) {
  let p = [...root], deep = -1;
  lines.forEach((v, i) => { p = p.map((q, k) => q + v[k] * LENS[i]); deep = Math.max(deep, Math.min(p[0] - b.x0, b.x1 - p[0], p[1] - b.y0, b.y1 - p[1], p[2] - b.z0, b.z1 - p[2])); });
  return deep;
}
const angle = (v, w) => Math.acos(Math.min(1, v[0] * w[0] + v[1] * w[1] + v[2] * w[2]));

test('jumping down, her tail slides over the ledge she leaves, never a centimetre into it, and no bone of it is thrown about', () => {
  const ledge = { x0: 0, x1: 1, y0: 0, y1: 1, z0: -1, z1: 1 }, T = makeTail(N), was = same([0.96, -0.28, 0]);
  let last = null, turned = 0;
  for (let t = 0; t < 0.44; t += DT) {
    const root = [-0.1 - 1.4 * t, 1.12 - 4.9 * t * t, 0], lines = was.map(v => [...v]);
    if (clearTail(root, lines, LENS, [ledge], T, DT)) turned++;
    assert.ok(inside(root, lines, ledge) < 0.01, `${t.toFixed(2)} s: ${inside(root, lines, ledge)}`);
    for (const v of lines) assert.ok(Math.abs(Math.hypot(...v) - 1) < 1e-9);
    if (last) lines.forEach((v, i) => assert.ok(angle(v, last[i]) / DT < 30, `${t.toFixed(2)} s, bone ${i}: ${angle(v, last[i]) / DT}`));
    last = lines;
  }
  assert.ok(turned > 5);
  assert.ok(last.every((v, i) => angle(v, was[i]) < 0.02), 'clear of it, her tail has its own line again');
});

test('along a wall her tail lies on her side of it; swung into it straight, it goes up along it', () => {
  const wall = { x0: 0, x1: 0.2, y0: 0, y1: 3, z0: -2, z1: 2 };
  for (const v of [[0.3, 0, 0.954], [1, 0, 0]]) {
    const T = makeTail(N), root = [-0.08, 0.3, 0]; let lines;
    for (let f = 0; f < 30; f++) { lines = same(v); clearTail(root, lines, LENS, [wall], T, DT); }
    assert.ok(inside(root, lines, wall) < 0.001, `${v}: ${inside(root, lines, wall)}`);
    if (v[0] === 1) assert.ok(lines.at(-1)[1] > 0.95, `${lines.at(-1)}`); else assert.ok(Math.abs(lines.at(-1)[1]) < 0.1 && lines.at(-1)[2] > 0.95, `${lines.at(-1)}`);
  }
});

test('nothing near, or lying on a seat whose box is higher than its cushion: her tail is as the clip has it', () => {
  const seat = { x0: -1, x1: 1, y0: 0, y1: 0.5, z0: -1, z1: 1 }, far = { x0: 3, x1: 4, y0: 0, y1: 1, z0: 0, z1: 1 };
  for (const boxes of [[], [far], [seat]]) {
    const lines = same([0, 0, 1]);
    assert.equal(clearTail([0, 0.4, 0], lines, LENS, boxes, makeTail(N), DT), false);
    assert.deepEqual(lines, same([0, 0, 1]));
  }
});
