// The camera's way to the backgammon table (web/src/games/pure/bgway.js), followed from everywhere a visitor can stand.
import test from 'node:test';
import assert from 'node:assert/strict';
import { WALL, wayIn, turnTo, shows, aheadOn, nearTable } from '../../web/src/games/pure/bgway.js';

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

// `frame`: seconds a frame takes; `ready`: how far along the way the board joins.
const changeOver = (frame, ready = 0) => { let was = 0; const seen = []; for (let u = ready; u <= 1; u += frame / 1.6) seen.push([u, was = shows(u, frame, was)]); return seen; };

test('the board changes over halfway, in a blink, and at once on a slow machine', () => {
  const fast = changeOver(1 / 60), slow = changeOver(0.12);
  for (const [u, k] of fast) assert.ok(u < 0.5 ? k === 0 : u > 0.62 ? k === 1 : k > 0, `u ${u}: ${k}`);
  for (const [u, k] of slow) assert.equal(k, u < 0.5 ? 0 : 1, `u ${u}`);
  assert.ok(fast.filter(([, k]) => k > 0 && k < 1).length <= 7, 'both boards show for longer than a blink');
});

test('a board that is ready late comes in as quickly, and one slow frame never makes it fade back', () => {
  const late = changeOver(1 / 60, 0.8).findIndex(([, k]) => k === 1);
  assert.ok(late >= 0 && late <= 7, `in after ${late} frames`);
  let was = 0;
  for (let i = 48; i < 60; i++) { const now = shows(i / 100, i === 52 ? 0.2 : 1 / 60, was); assert.ok(now >= was, `u ${i / 100}: ${was}, then ${now}`); was = now; }
  assert.equal(was, 1);
});

test('a game is made ready once one comes near its table, and given back only after a while away', () => {
  const watch = nearTable({ near: 9, away: 13, linger: 30000 }), say = (far, s, open) => watch(far, s * 1000, open);
  assert.deepEqual([say(Infinity, 0), say(20, 1), say(8.9, 2), say(5, 3), say(12, 4)], [null, null, 'ready', null, null]);
  // Off for a moment and back: kept.
  assert.deepEqual([say(14, 10), say(14, 39), say(12.9, 41), say(14, 42), say(14, 71)], [null, null, null, null, null]);
  assert.deepEqual([say(14, 73), say(30, 200), say(8, 201)], ['back', null, 'ready']);
});

test('opened from afar, the game stays while it is played and is given back after', () => {
  const watch = nearTable({ near: 9, away: 13, linger: 30000 }), say = (far, s, open) => watch(far, s * 1000, open);
  assert.deepEqual([say(40, 0), say(40, 1, true), say(40, 90, true), say(40, 91), say(40, 122)], [null, null, null, null, 'back']);
});

test('a phone with little memory makes the board for the press; one that does not say how much makes it beside the table', () => {
  const make = (phone, memory) => aheadOn({ phone, memory }).make;
  assert.deepEqual([make(true, 2), make(true, 4), make(true, 8), make(true, undefined), make(false, 4)], [false, false, true, true, true]);
  const phone = aheadOn({ phone: true, memory: 4 }), desk = aheadOn({ phone: false });
  assert.ok(phone.near < desk.near && phone.away < desk.away && phone.linger < desk.linger);
});
