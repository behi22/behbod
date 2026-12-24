import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FIRE, byTheFire, outOfStep, BALL, onField, rollWay, TAG, course, RIDE, SEAT, nearestOn, offTo } from '../../web/src/pure/together.js';
import { fly } from '../../web/src/pure/jessi.js';
import { MOMENTS } from '../../web/src/pure/moments.js';
import { JOINTS } from '../../web/src/pure/bh22.js';
import { makeCollision } from '../../web/src/pure/collide.js';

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

test('the ball rolls past her to where it stays on the open floor', () => {
  const way = (p, v) => fly(p, v, () => 0);
  let ways = 0;
  for (const her of [[14, 0, -11], [11.2, 0, -9.4], [15.8, 0, -13], [12.5, 0, -12.6]]) for (let k = 0; k < 8; k++) {
    const from = [her[0] + Math.sin(k * 0.785) * 1.05, 0.032, her[2] + Math.cos(k * 0.785) * 1.05];
    if (!onField([from[0], -from[2]])) continue;
    const th = rollWay(from, her, way), at = way([from[0] + Math.sin(th) * BALL.nose, 0.032, from[2] + Math.cos(th) * BALL.nose], [Math.sin(th) * BALL.roll, 0, Math.cos(th) * BALL.roll]);
    assert.notEqual(th, null); ways++;
    for (const p of at) { assert.ok(onField([p[0], -p[2]])); assert.ok(Math.hypot(p[0] - her[0], p[2] - her[2]) > BALL.past); }
  }
  assert.ok(ways > 15);
  assert.equal(rollWay([14, 0, -11], [14, 0, -11.2], way), null, 'she stands on it: no way');
});

test('her ball lies on the open floor by her bed, and nothing stands on that floor', () => {
  assert.ok(onField(BALL.home));
  for (const c of W.colliders) if (c.max[2] > 0.02 && c.min[2] < 0.3) assert.ok(c.max[0] < BALL.field[0][0] || c.min[0] > BALL.field[1][0] || c.max[1] < BALL.field[0][1] || c.min[1] > BALL.field[1][1], c.name);
});

test('the way they run at tag is one smooth line through the lounge, clear of everything that stands there', () => {
  const way = course(TAG.way), solid = W.colliders.filter(c => c.max[2] > TAG.z + 0.03 && c.min[2] < 0);
  assert.ok(way.long > 11 && way.long < 16, `${way.long}`);
  assert.deepEqual(way.at(0), TAG.way[0]); assert.ok(flat(way.at(way.long + 1), TAG.way.at(-1)) < 1e-9);
  for (let s = 0; s < way.long - 0.05; s += 0.05) {
    const p = way.at(s), q = way.at(s + 0.05);
    assert.ok(Math.abs(flat(p, q) - 0.05) < 0.003, `even steps at ${s}`);
    for (const c of solid) assert.ok(Math.hypot(Math.max(c.min[0] - p[0], 0, p[0] - c.max[0]), Math.max(c.min[1] - p[1], 0, p[1] - c.max[1])) > 0.28, `${c.name} at ${p}`);
  }
});

test('the round of the ride is closed, smooth, on one floor and clear of everything, and free floor to jump down to is never far', () => {
  const way = course(RIDE.way, true), floor = makeCollision(W).groundAt, solid = W.colliders.filter(c => c.max[2] > 0.05 && c.min[2] < 0.7);
  const off = ([x, y]) => Math.min(...solid.map(c => Math.hypot(Math.max(c.min[0] - x, 0, x - c.max[0]), Math.max(c.min[1] - y, 0, y - c.max[1]))));
  assert.ok(way.long > 20 && way.long < 28, `${way.long}`);
  assert.ok(flat(way.at(0), way.at(way.long)) < 1e-9 && flat(way.at(-1), way.at(way.long - 1)) < 1e-9);
  for (let s = 0; s < way.long; s += 0.1) {
    const p = way.at(s), q = way.at(s + 0.1), r = way.at(s + 0.2), th = Math.atan2(q[0] - p[0], p[1] - q[1]), turn = Math.atan2(r[0] - q[0], q[1] - r[1]) - th;
    assert.ok(Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))) < 0.1 / 0.42, `too tight a bend at ${p}`);
    assert.ok(off(p) > 0.4, `too close to something at ${p}`);
    // The floor under it, and round it: no edge, no step.
    for (let k = 0; k < 8; k++) assert.ok(Math.abs(floor(p[0] + Math.sin(k * 0.785) * 0.33, -p[1] + Math.cos(k * 0.785) * 0.33, 0.05)) < 0.02, `an edge by ${p}`);
    // I stand right before them: she still has somewhere to go, within a turn she makes in the spring.
    const me = [p[0] + Math.sin(th) * 0.7, -p[1] + Math.cos(th) * 0.7], to = offTo([p[0], -p[1]], th, (x, z) => off([x, -z]) > 0.16 && Math.abs(floor(x, z, 0.05)) < 0.02 && Math.hypot(x - me[0], z - me[1]) > 0.45), way2 = Math.atan2(to[0] - p[0], to[1] + p[1]) - th;
    assert.ok(off([to[0], -to[1]]) > 0.16 && Math.abs(Math.atan2(Math.sin(way2), Math.cos(way2))) < 1.31, `nowhere to jump at ${p}`);
  }
});

test('where she waits on her walks the round comes by, and the nearest place on it is found', () => {
  const way = course(RIDE.way, true);
  for (const p of [[11.5, 11], [10.6, 11.6], [6.6, 6.4], [14, 10.5]]) assert.ok(nearestOn(way, p).far < RIDE.by, `${p}`);
  const { s, far } = nearestOn(way, RIDE.way[5]);
  assert.ok(far < 0.04 && flat(way.at(s), RIDE.way[5]) < 0.04);
});

test('she sits on its top with every paw, clear of its feeler', () => {
  for (const [x, z] of SEAT.paws) {
    assert.ok(Math.abs(x) < 0.075 && Math.abs(z) < 0.065, `${x}, ${z}`);
    assert.ok(Math.hypot(x - JOINTS.tip[0], z - JOINTS.tip[2]) > 0.05);
  }
});

test('with nowhere free to jump to she still jumps', () => { assert.equal(offTo([0, 0], 0, () => false).length, 2); });

test('what they do together is rare', () => {
  for (const id of ['fireside', 'ballgame', 'tag', 'ride']) assert.ok(MOMENTS[id].cool >= 900 && MOMENTS[id].weight <= 2, id);
});
