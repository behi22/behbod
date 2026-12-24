import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { aim, besideOf, dealer, fly, lob, secsOf, wayAt, BALL_R, MOUTH } from '../../web/src/pure/jessi.js';

const flat = () => 0, open = () => true, end = at => at[at.length - 1];

test('a ball let go falls, bounces lower each time and lies still on the floor, never under it', () => {
  const at = fly([0, 1, 0], [1.5, 0, 0], flat), tops = [];
  for (let i = 1; i < at.length - 1; i++) if (at[i][1] > at[i - 1][1] && at[i][1] >= at[i + 1][1]) tops.push(at[i][1]);
  assert.ok(at.every(p => p[1] >= BALL_R - 1e-9));
  assert.ok(tops.length >= 1 && tops.every((t, i) => !i || t < tops[i - 1]), String(tops));
  assert.ok(Math.abs(end(at)[1] - BALL_R) < 1e-9);
});

test('a throw leaves the hand upwards, comes down where it was meant to and is over within four seconds', () => {
  const at = lob([0, 1.1, 0], Math.PI / 2, 2.8, flat);
  const down = at.find((p, i) => i > 3 && p[1] <= BALL_R + 1e-9);
  assert.ok(at[1][1] > 1.1);
  assert.ok(Math.abs(down[0] - 2.8) < 0.1 && Math.abs(down[2]) < 1e-6, String(down));
  assert.ok(secsOf(at) < 4);
});

test('the throw is the longest that stays clear to where it lies still', () => {
  const far = aim([0, 1.1, 0], 0, flat, open), wall = 3, near = aim([0, 1.1, 0], 0, flat, (a, b) => b[2] < wall);
  assert.ok(end(far)[2] > wall);
  assert.ok(near.every(p => p[2] < wall));
  // Blocked straight ahead, it goes a little to one side.
  const side = aim([0, 1.1, 0], 0, flat, (a, b) => b[2] < 1 || b[0] > 0.15 * b[2]);
  assert.ok(end(side)[0] > 0.1 && end(side)[2] > 1);
  assert.equal(aim([0, 1.1, 0], 0, flat, () => false), null);
});

test('its place between two sixtieths is between the two, and stays at the end once it lies still', () => {
  const at = [[0, 0, 0], [1, 2, 3], [2, 2, 3]];
  assert.deepEqual(wayAt(at, 0.5 / 60).map(v => +v.toFixed(6)), [0.5, 1, 1.5]);
  assert.deepEqual(wayAt(at, 99), [2, 2, 3]);
  assert.deepEqual(wayAt(at, -1), [0, 0, 0]);
});

test('she stands her reach away from what she takes, on the side she comes from, or the next with room', () => {
  const p = besideOf([1, 0, 1], [3, 0, 1], 0.27, open);
  assert.ok(Math.abs(p[0] - 1.27) < 1e-9 && Math.abs(p[2] - 1) < 1e-9);
  const q = besideOf([1, 0, 1], [3, 0, 1], 0.27, a => a[0] < 1.1);
  assert.ok(q[0] < 1.1 && Math.abs(Math.hypot(q[0] - 1, q[2] - 1) - 0.27) < 1e-9);
  assert.equal(besideOf([1, 0, 1], [3, 0, 1], 0.27, () => false), null);
});

test('on her side, on her back and rolling over she lies on the floor, never over it', () => {
  const T = JSON.parse(readFileSync(new URL('../../blender/pets/jessi_ground.json', import.meta.url), 'utf8'));
  // A moment as she tips over her shoulder; in the belly rub it was two seconds in all, 2.3 cm up.
  for (const clip of ['belly', 'dead', 'roll']) {
    let over = 0, most = 0;
    for (const mm of T[clip].low) { over = mm > 5 ? over + 1 : 0; most = Math.max(most, over); }
    assert.ok(most <= 4 && Math.max(...T[clip].low) < 14, `${clip}: ${most} frames together, ${Math.max(...T[clip].low)} mm`);
  }
});

test('every trick comes up once each round and none twice running', () => {
  let s = 3;
  const next = dealer(['a', 'b', 'c', 'd'], () => (s = (s * 48271) % 2147483647) / 2147483647), got = Array.from({ length: 400 }, next);
  for (let i = 0; i < 400; i += 4) assert.equal(new Set(got.slice(i, i + 4)).size, 4);
  for (let i = 1; i < 400; i++) assert.notEqual(got[i], got[i - 1]);
});

test('what she takes in her mouth is where her mouth is, in the clips as they were built', () => {
  const b = readFileSync(new URL('../../web/assets/pets/jessi.glb', import.meta.url));
  const { clips } = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8')).extras;
  for (const [name, [t, ahead]] of Object.entries(MOUTH)) {
    assert.equal(clips[name].mouth[0], t, name);
    assert.ok(Math.abs(clips[name].mouth[1] - ahead) < 0.003, `${name}: ${clips[name].mouth}`);
    // And as high as the ball lies: it does not jump into her mouth or out of it.
    if (name !== 'treat') assert.ok(Math.abs(clips[name].mouth[2] - BALL_R) < 0.008, `${name}: ${clips[name].mouth}`);
  }
});
