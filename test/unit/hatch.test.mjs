import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hatchWay, wayTime, wayAt } from '../../web/src/pure/hatch.js';

// The case as the site builds it: 0.66 m of glass on a 1 m plinth, 0.7 m tall from 1.01, the lid lifting 0.2 m.
const box = { centre: [5.6, 0, -5.8], half: [0.33, 0.33], top: 1.71, lift: 0.2, clear: 0.08 };
const BOTTOM = 1.01, R = 0.062, HOVER = 0.012;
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

// The case's other openings (?case=a|b|c). a lifts its lid on four rods that come out of the corner posts.
const RODS = 0.006, FRAME = 0.014;
test('a: past the lid\'s corner rods with room to spare, out and back in', () => {
  const a = { ...box, top: 1.714 };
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

// b: a round port in the top over the drone's cradle, its cover sliding 0.21 m aside on the lid's clock.
// How open the lid or cover is t seconds after it was told to open (none before).
const opened = t => { if (t <= 0) return 0; const k = 1 - Math.exp(-4 * t); return k * k * (3 - 2 * k); };
const PORT = { ...box, kind: 'port', top: 1.714, port: [5.81, -5.6], above: 0.16 }, HOLE = 0.085, COVER = 0.095, SLIDE = 0.21;
function portCrossings(legs, openAt = 0) {
  const bad = [];
  for (let t = 0; t <= wayTime(legs) + 1e-9; t += 0.005) {
    const { p } = wayAt(legs, t), dx = Math.abs(p[0] - PORT.centre[0]), dz = Math.abs(p[2] - PORT.centre[2]);
    const lo = p[1] - R - HOVER, hi = p[1] + R + HOVER, axis = Math.hypot(p[0] - PORT.port[0], p[2] - PORT.port[1]);
    const within = dx + R < PORT.half[0] && dz + R < PORT.half[1], clear = dx - R > PORT.half[0] + FRAME || dz - R > PORT.half[1] + FRAME;
    if (hi > BOTTOM && lo < PORT.top && !within && !clear) bad.push(`through the glass at ${t.toFixed(2)} s`);
    if (!clear && hi > PORT.top - 0.004 && lo < PORT.top + FRAME && axis + R >= HOLE) bad.push(`through the top at ${t.toFixed(2)} s`);
    const k = opened(t - openAt), cover = PORT.port[0] - SLIDE * k;
    if (hi > PORT.top && lo < PORT.top + FRAME && Math.hypot(p[0] - cover, p[2] - PORT.port[1]) < R + COVER) bad.push(`into the cover at ${t.toFixed(2)} s`);
  }
  return bad;
}
test('b: out through the port in the top once its cover has slid clear, then to its spot', () => {
  const legs = hatchWay(PORT, home, station);
  assert.deepEqual(portCrossings(legs), []);
  assert.ok(Math.hypot(...wayAt(legs, wayTime(legs)).p.map((v, j) => v - station[j])) < 1e-9);
  const rise = legs.find(l => !l.free && l.b[1] > l.a[1]);
  assert.ok(Math.abs(rise.a[0] - PORT.port[0]) < 1e-9 && Math.abs(rise.b[2] - PORT.port[1]) < 1e-9, 'it rises on the port\'s axis');
});
test('b: back down through the port from anywhere in the room, from behind the case too, the cover still open', () => {
  for (const from of [station, [7.2, 2.1, -5.2], [4.6, 1.3, -6.9], [5.6, 1.9, -4.9], [5.0, 1.2, -5.8]]) {
    const legs = hatchWay(PORT, from, home);
    assert.deepEqual(portCrossings(legs, -10), [], `from ${from}`);
    assert.ok(Math.hypot(...wayAt(legs, wayTime(legs)).p.map((v, j) => v - home[j])) < 1e-9);
    assert.equal(legs.at(-1).free, false);
  }
});
test('b: called back halfway (the saber put back while it rises, or taken again), still only by the port', () => {
  const out = hatchWay(PORT, home, station);
  for (const t of [0.3, 0.6, 0.9, 1.2]) {
    const mid = wayAt(out, t).p;
    assert.deepEqual(portCrossings(hatchWay(PORT, mid, home), -10), [], `back at ${t}`);
    assert.deepEqual(portCrossings(hatchWay(PORT, mid, station), -10), [], `out again at ${t}`);
  }
});

// c: the lid hinged on the far (-x) edge swings up to 1.25 rad on the lid's clock; only the +x face opens.
const HINGE = { ...box, kind: 'hinge', top: 1.714, face: 1 }, SWING = 1.25;
function hingeCrossings(legs, openAt = 0) {
  const bad = [], hx = HINGE.half[0], ax = HINGE.centre[0] - hx;
  for (let t = 0; t <= wayTime(legs) + 1e-9; t += 0.005) {
    const { p } = wayAt(legs, t), dx = Math.abs(p[0] - HINGE.centre[0]), dz = Math.abs(p[2] - HINGE.centre[2]);
    const lo = p[1] - R - HOVER, hi = p[1] + R + HOVER;
    const within = dx + R < hx && dz + R < HINGE.half[1], clear = dx - R > hx + FRAME || dz - R > HINGE.half[1] + FRAME;
    if (hi > BOTTOM && lo < HINGE.top && !within && !clear) bad.push(`through the glass at ${t.toFixed(2)} s`);
    // The lid as a slab 2 cm thick from its hinge, at the angle it has at that moment.
    const a = SWING * opened(t - openAt);
    const u = Math.max(0, Math.min(2 * hx + FRAME, (p[0] - ax) * Math.cos(a) + (p[1] - HINGE.top) * Math.sin(a)));
    const gap = Math.hypot(p[0] - (ax + u * Math.cos(a)), p[1] - (HINGE.top + u * Math.sin(a)));
    if (dz - R < HINGE.half[1] + FRAME && gap < R + HOVER + 0.01) bad.push(`into the lid at ${t.toFixed(2)} s`);
  }
  return bad;
}
test('c: out level over the front wall once the lid has swung up, then to its spot', () => {
  const legs = hatchWay(HINGE, home, station);
  assert.deepEqual(hingeCrossings(legs), []);
  assert.ok(Math.hypot(...wayAt(legs, wayTime(legs)).p.map((v, j) => v - station[j])) < 1e-9);
  const free = legs.find(l => l.free);
  assert.ok(free.a[0] - R > HINGE.centre[0] + HINGE.half[0], 'it is past the front wall before it flies free');
});
test('c: back in only by the open front, going round the case when it starts behind or beside it', () => {
  for (const from of [station, [7.2, 2.1, -5.2], [4.6, 1.3, -6.9], [5.6, 1.9, -4.9], [4.9, 1.5, -5.8], [5.6, 1.4, -6.6]]) {
    const legs = hatchWay(HINGE, from, home);
    assert.deepEqual(hingeCrossings(legs, -10), [], `from ${from}`);
    assert.ok(Math.hypot(...wayAt(legs, wayTime(legs)).p.map((v, j) => v - home[j])) < 1e-9);
  }
});
test('c: called back halfway, still only by the open front', () => {
  const out = hatchWay(HINGE, home, station);
  for (const t of [0.3, 0.7, 1.0, 1.3, 1.7]) {
    const mid = wayAt(out, t).p;
    assert.deepEqual(hingeCrossings(hatchWay(HINGE, mid, home), -10), [], `back at ${t}`);
    assert.deepEqual(hingeCrossings(hatchWay(HINGE, mid, station), -10), [], `out again at ${t}`);
  }
});
