import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hatchWay, wayTime, wayAt } from '../../web/src/pure/hatch.js';

// The case as the site builds it: 0.66 m of glass on a 1 m plinth, its frame 0.714 m tall, the lid lifting 0.2 m.
const box = { centre: [5.6, 0, -5.8], half: [0.33, 0.33], top: 1.714, lift: 0.2, clear: 0.08 };
const BOTTOM = 1.0, R = 0.062, HOVER = 0.012;
const home = [5.81, 1.046, -5.6], station = [8.85, 1.47, -5.8];
// The lid eases open as knight.js does it (lidK += (1 - lidK) * dt * 4, then smoothed).
const lidTop = t => { const k = 1 - Math.exp(-4 * t); return box.top + box.lift * k * k * (3 - 2 * k); };

// Every 5 ms: the drone (radius R, bobbing HOVER) is wholly inside or wholly outside the glass while level with it,
// and inside the footprint above the glass it stays under the lid as it is at that moment.
function crossings(legs, lidOpenAt = 0) {
  const bad = [];
  for (let t = 0; t <= wayTime(legs) + 1e-9; t += 0.005) {
    const { p } = wayAt(legs, t), dx = Math.abs(p[0] - box.centre[0]), dz = Math.abs(p[2] - box.centre[2]);
    const lo = p[1] - R - HOVER, hi = p[1] + R + HOVER;
    const within = dx + R < box.half[0] && dz + R < box.half[1], clear = dx - R > box.half[0] || dz - R > box.half[1];
    if (hi > BOTTOM && lo < box.top && !within && !clear) bad.push(`through the glass at ${t.toFixed(2)} s`);
    if (!clear && hi > box.top && hi >= lidTop(t - lidOpenAt)) bad.push(`into the lid at ${t.toFixed(2)} s`);
  }
  return bad;
}

test('out of the case: up inside the glass, out through the gap under the lid, then to its spot', () => {
  const legs = hatchWay(box, home, station);
  assert.deepEqual(crossings(legs), []);
  const end = wayAt(legs, wayTime(legs)).p;
  assert.ok(Math.hypot(end[0] - station[0], end[1] - station[1], end[2] - station[2]) < 1e-9, 'it ends at its spot');
  assert.equal(legs.filter(l => l.free).length, 1, 'one free leg, after it is out');
  const first = legs.findIndex(l => l.free);
  const out = legs[first].a;
  assert.ok(out[0] - R > box.centre[0] + box.half[0], 'the free leg starts clear of the glass, on the side facing the spot');
});

test('back into the case the same way, from wherever it is in the room; the lid is still up', () => {
  for (const from of [station, [7.2, 2.1, -5.2], [4.6, 1.3, -6.9], [5.6, 1.9, -4.9]]) {
    const legs = hatchWay(box, from, home);
    assert.deepEqual(crossings(legs, -10), [], `from ${from}`);
    const end = wayAt(legs, wayTime(legs)).p;
    assert.ok(Math.hypot(end[0] - home[0], end[1] - home[1], end[2] - home[2]) < 1e-9);
    assert.equal(legs.at(-1).free, false, 'it comes down inside the glass, not through it');
  }
});

test('called again from halfway out (the saber taken again), it still goes by the gap', () => {
  const legs = hatchWay(box, home, station);
  const mid = wayAt(legs, 0.5).p;
  assert.deepEqual(crossings(hatchWay(box, mid, station), -10), []);
  assert.deepEqual(crossings(hatchWay(box, mid, home), -10), []);
  assert.deepEqual(hatchWay(box, mid, home).map(l => l.free), [false], 'put back before it is out, it goes straight down inside the glass');
});

// The lid rises on four rods that come out of the corner posts.
const RODS = 0.006;
test('past the lid\'s corner rods with room to spare, out and back in', () => {
  const a = box;
  for (const [from, to] of [[home, station], [station, home], [[7.2, 2.1, -5.2], home], [[4.6, 1.3, -6.9], home]]) {
    const legs = hatchWay(a, from, to);
    for (let t = 0; t <= wayTime(legs) + 1e-9; t += 0.005) {
      const { p } = wayAt(legs, t);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const d = Math.hypot(p[0] - (a.centre[0] + sx * a.half[0]), p[2] - (a.centre[2] + sz * a.half[1]));
        if (p[1] - R < a.top + a.lift && p[1] + R > a.top) assert.ok(d > R + RODS + 0.005, `${from} -> ${to}: ${d.toFixed(3)} from a rod at ${t.toFixed(2)} s`);
      }
    }
  }
});
