// The camera's way to the backgammon table (web/src/games/pure/bgway.js), followed from everywhere a visitor can stand.
import test from 'node:test';
import assert from 'node:assert/strict';
import { WALL, wayIn, turnTo, shows } from '../../web/src/games/pure/bgway.js';

const SEATS = [[0, 0.54, 0.51], [0.35, 1.1, 0]];
const starts = [];
for (const x of [-1.4, -1.2, -0.6, 0, 0.6, 1]) for (const z of [-3.5, -1.7, -0.9, 0, 0.9, 1.7, 3.5]) if (Math.hypot(x, z) > 0.8) for (const y of [0.4, 0.8, 1.5]) starts.push([x, y, z]);

test('from anywhere on the balcony the camera ends at the seat, in one go, and never in the glass wall', () => {
  for (const p0 of starts) for (const p1 of SEATS) {
    const way = Array.from({ length: 121 }, (_, i) => wayIn(p0, p1, i / 120)), at = JSON.stringify([p0, p1]);
    way[0].forEach((v, k) => assert.ok(Math.abs(v - p0[k]) < 1e-9, `${at} starts where the visitor stood`));
    way[120].forEach((v, k) => assert.ok(Math.abs(v - p1[k]) < 0.002, `${at} ends at the seat: ${way[120]}`));
    let turned = 0;
    way.forEach((p, i) => {
      assert.ok(p[0] >= -1.4 - 1e-9 && (p0[0] < -WALL || p[0] >= -WALL), `${at} frame ${i} at ${p}`);
      assert.ok(Math.hypot(p[0], p[2]) > 0.3, `${at} goes over the board at frame ${i}`);
      if (!i) return;
      const d = turnTo(way[i - 1], p);
      assert.ok(d * turnTo(p0, p1) >= -1e-6, `${at} turns back at frame ${i}`);
      assert.ok(Math.hypot(...p.map((v, k) => v - way[i - 1][k])) < 0.2, `${at} jumps at frame ${i}`);
      turned += Math.abs(d);
    });
    assert.ok(turned <= Math.PI + 1e-6, `${at} takes the longer way`);
  }
});

test('the board changes over halfway, in a blink, and at once on a slow machine', () => {
  for (let u = 0; u <= 1; u += 0.01) {
    const a = shows(u, false, 0), b = shows(u, true, 0);
    assert.ok(u < 0.5 ? a === 0 && b === 0 : b === 1 && (u < 0.56 || a === 1), `u ${u}: ${a}, ${b}`);
  }
});

test('one slow frame in the middle of it: the board never fades back', () => {
  let was = 0;
  for (let i = 48; i < 60; i++) { const now = shows(i / 100, i === 52, was); assert.ok(now >= was, `u ${i / 100}: ${was}, then ${now}`); was = now; }
  assert.equal(was, 1);
});
