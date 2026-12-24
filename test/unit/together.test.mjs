import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FIRE, byTheFire, outOfStep } from '../../web/src/pure/together.js';
import { MOMENTS } from '../../web/src/pure/moments.js';

const flat = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const W = JSON.parse(readFileSync(new URL('../../web/assets/world.json', import.meta.url), 'utf8'));

test('by the fire whoever comes second lies down beside the first, never on her', () => {
  for (const [one, two] of [['pishi', 'jessi'], ['jessi', 'pishi']]) {
    const a = byTheFire(one, null, []), b = byTheFire(two, a, []);
    assert.ok(Math.abs(flat(a, b) - FIRE.apart) < 1e-9, `${two} beside ${one}`);
    // Pishi to the north of her: so each has the other at her head's side, and neither reaches over the other.
    const p = one === 'pishi' ? a : b, j = one === 'pishi' ? b : a;
    assert.ok(p[1] > j[1]);
  }
});

test('they look for a place where nobody stands, and go away again if there is none', () => {
  const first = byTheFire('jessi', null, []), next = byTheFire('jessi', null, [first]);
  assert.ok(flat(first, next) >= FIRE.near - 1e-9);
  assert.equal(byTheFire('pishi', null, FIRE.at.map(n => [FIRE.x, n, 0])), null);
  // I sit where the second would lie: the first keeps to a place with one left beside it.
  const me = [FIRE.x, FIRE.at[0] - FIRE.apart - 0.3, 0], a = byTheFire('pishi', null, [me]);
  assert.ok(byTheFire('jessi', a, [me]), 'room for the other');
});

test('their places are on the open floor between the hearth and the lounge', () => {
  const stone = W.colliders.filter(c => c.max[2] > 0.03 && c.min[2] < 0.3);
  for (const n of FIRE.at) for (const who of ['pishi', 'jessi']) {
    const y = who === 'pishi' ? n : n - FIRE.apart;
    for (const c of stone) assert.ok(FIRE.x < c.min[0] - 0.15 || FIRE.x > c.max[0] + 0.15 || y < c.min[1] - 0.15 || y > c.max[1] + 0.15, `${who} at ${y} in ${c.name}`);
  }
});

test('their breaths drift half a breath apart from wherever they begin, and hardly quicker or slower', () => {
  for (let k = 0; k < 20; k++) {
    let a = k / 20, b = 0.3;
    for (let i = 0; i < 40 * 60; i++) { const [p, q] = outOfStep(a, b); assert.ok(Math.abs(p - 1) < 0.121 && Math.abs(q - 1) < 0.121); a = (a + 0.28 * p / 60) % 1; b = (b + 0.28 * q / 60) % 1; }
    const off = Math.abs(((a - b) % 1 + 1) % 1 - 0.5);
    assert.ok(off < 0.03 || k === 6, `${k}: ${off}`);
  }
});

test('what they do together is rare', () => {
  for (const id of ['fireside']) assert.ok(MOMENTS[id].cool >= 900 && MOMENTS[id].weight <= 2, id);
});
