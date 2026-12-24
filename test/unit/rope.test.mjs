import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ropeToy, PURPLE, WHITE } from '../../web/src/pure/rope.js';
import { TOY } from '../../web/src/pure/residents.js';
import { readFileSync } from 'node:fs';

const toy = ropeToy(), n = toy.position.length / 3, at = i => toy.position.slice(3 * i, 3 * i + 3);
const span = k => { let lo = Infinity, hi = -Infinity; for (let i = 0; i < n; i++) { lo = Math.min(lo, at(i)[k]); hi = Math.max(hi, at(i)[k]); } return [lo, hi]; };

test('Jessi\'s rope toy is big enough to see from standing height, no longer than she can carry, and lies on the floor', () => {
  const [x0, x1] = span(0), [y0, y1] = span(1), [z0, z1] = span(2);
  assert.ok(x1 - x0 > 0.28 && x1 - x0 < 0.36, `${((x1 - x0) * 100).toFixed(1)} cm long`);
  assert.ok(y1 - y0 > 0.05 && z1 - z0 > 0.05, 'its knots stand out from the rope');
  assert.ok(Math.abs(toy.rest + y0 - 0.0008) < 1e-9, 'its lowest point just clear of the floor');
});

test('it is purple and white and nothing else', () => {
  const hue = c => { const [r, g, b] = c, m = Math.max(r, g, b); return [r / m, g / m, b / m]; }, near = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 0.06);
  let purple = 0, white = 0;
  for (let i = 0; i < n; i++) {
    const h = hue(toy.color.slice(3 * i, 3 * i + 3));
    if (near(h, hue(PURPLE))) purple++; else if (near(h, hue(WHITE))) white++; else assert.fail(`corner ${i} is ${h}`);
  }
  assert.ok(purple / n > 0.3 && purple / n < 0.36 && white + purple === n, `${purple} purple, ${white} white of ${n}`);
});

test('every face is whole and faces outward, so no slivers of one strand show through another', () => {
  for (const v of [toy.position, toy.normal, toy.color]) assert.ok(v.length === 3 * n && v.every(Number.isFinite));
  assert.ok(Math.max(...toy.index) < n);
  let back = 0, thin = 0;
  for (let k = 0; k < toy.index.length; k += 3) {
    const [a, b, c] = [0, 1, 2].map(j => toy.index[k + j]), [A, B, C] = [a, b, c].map(at);
    const u = B.map((v, i) => v - A[i]), w = C.map((v, i) => v - A[i]), f = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const mean = [0, 1, 2].map(i => toy.normal[3 * a + i] + toy.normal[3 * b + i] + toy.normal[3 * c + i]);
    // The flat ends of the strands and yarns are square to their corners' normals, so they count as neither.
    const size = Math.hypot(...f);
    if (size < 1e-10) thin++; else if ((f[0] * mean[0] + f[1] * mean[1] + f[2] * mean[2]) / size < -0.6) back++;
  }
  assert.deepEqual({ back, thin }, { back: 0, thin: 0 });
});

test('it lies by her bed, clear of it and of everything else', () => {
  const world = JSON.parse(readFileSync(new URL('../../web/assets/world.json', import.meta.url), 'utf8')), [bx, by] = world.points.jessi_bed;
  const gap = c => Math.hypot(Math.max(c.min[0] - TOY[0], 0, TOY[0] - c.max[0]), Math.max(c.min[1] - TOY[1], 0, TOY[1] - c.max[1]));
  const bed = Math.hypot(TOY[0] - bx, TOY[1] - by) - 0.485;
  assert.ok(bed > 0.18 && bed < 0.8, `${bed.toFixed(2)} m from the bed`);
  for (const c of world.colliders.filter(c => c.max[2] > 0.02 && c.min[2] < 0.1)) assert.ok(gap(c) > 0.18, `${c.name} is ${gap(c).toFixed(2)} m off`);
});
