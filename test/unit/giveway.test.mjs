import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeNav } from '../../web/src/pure/nav.js';
import { makeCollision, R } from '../../web/src/pure/collide.js';
import { PLANTS, SCOPE, PEN } from '../../web/src/pure/residents.js';
import { FAN_SPOT } from '../../web/src/pure/desk.js';
import { BOT, GONE, TOUCH, KEEP, CLEAR, gap, mayRoll, along, ahead, discs, inWay, pushing, inside, wayOff, stepPast, topUnder, pinning, underMe } from '../../web/src/pure/giveway.js';

const W = JSON.parse(readFileSync(new URL('../../web/assets/world.json', import.meta.url), 'utf8'));
const nav = makeNav(W, { off: n => n === 'slider_slide' });
const at = (x, z, y = 0) => ({ x, y, z });
const t3 = p => at(p[0], -p[1], p[2]);
const none = () => {};

test('the gap is the nearest point of my room on the same floor', () => {
  const room = [at(0, 0), at(2, 0)];
  assert.equal(gap(room, at(3, 0)), 1);
  assert.equal(gap(room, at(3, 0), true), 3, 'only where I am');
  assert.equal(gap(room, at(0, 0, 3)), Infinity, 'upstairs is not near');
  assert.equal(gap([at(0, 0, 0.6)], at(0.3, 0)), 0.3, 'in the air above it still is');
  assert.equal(gap([], at(0, 0)), Infinity);
});

test('BH-22 never rolls closer to me than it keeps, and may always roll away', () => {
  const room = [at(0, 0)];
  assert.equal(mayRoll(room, at(KEEP + 0.02, 0), at(KEEP - 0.02, 0)), false);
  assert.equal(mayRoll(room, at(1, 0), at(0.9, 0)), true);
  assert.equal(mayRoll(room, at(0.3, 0), at(0.32, 0)), true, 'out of my room');
  assert.equal(mayRoll(room, at(0.45, 0), at(0.45, 0.02)), true, 'round me');
  assert.equal(mayRoll([at(5, 0), at(0, 0)], at(0.52, 0), at(0.45, 0)), false, 'nor into the spot I am about to stand on');
  assert.equal(mayRoll([at(5, 0), at(0, 0)], at(0.52, 0), at(0.45, 0), 'aside'), true);
  // However it is driven at me, frame after frame, it stops short.
  for (const dt of [1 / 144, 1 / 60, 1 / 20]) {
    let b = at(3, 0);
    for (let i = 0; i < 1000; i++) { const n = at(b.x - 1.6 * dt, 0); if (mayRoll(room, b, n)) b = n; }
    assert.ok(b.x >= KEEP && b.x < KEEP + 0.09, `stops at ${b.x}`);
  }
});

test('BH-22 stands in my way only when the next stretch of it goes through where it stands', () => {
  assert.equal(inWay(at(0, 0), at(3, 0), at(1, 0.2)), true);
  assert.equal(inWay(at(0, 0), at(3, 0), at(1, 0.6)), false);
  assert.equal(inWay(at(0, 0), at(3, 0), at(2.5, 0)), false, 'not yet');
  assert.equal(inWay(at(0, 0), at(3, 0), at(-0.6, 0)), false, 'behind me');
  assert.equal(inWay(at(0, 0), at(0, 0), at(0, 0)), false);
});

test('I push it when I walk into it or against its side, not when I walk by with room, away from it or stand still', () => {
  const on = { x: 1, z: 0 };
  assert.equal(pushing(at(0, 0), on, at(0.41, 0)), true, 'into it');
  assert.equal(pushing(at(0, 0), on, at(0.1, 0.4)), true, 'against its side: on the stairs we would stand there for good');
  assert.equal(pushing(at(0, 0), on, at(0.2, 0.5)), false, 'by with room');
  assert.equal(pushing(at(0, 0), on, at(-0.1, 0.4)), false, 'past it');
  assert.equal(pushing(at(0, 0), on, at(0.7, 0)), false, 'not yet at it');
  assert.equal(pushing(at(0, 0), { x: 0, z: 0 }, at(0.41, 0)), false, 'standing');
  assert.equal(pushing(at(0, 0), on, { x: 0.41, y: -3, z: 0 }), false, 'on another floor');
});

test('it pins me when it is right up against me, wherever, as I want on and get nowhere; not when I get on, stand still or am clear of it', () => {
  const on = { x: 1, z: 0 };
  for (const bot of [at(0.41, 0), at(0.1, 0.4), at(-0.1, 0.4), at(-0.3, -0.28)]) assert.equal(pinning(at(0, 0), on, 0, bot), true, JSON.stringify(bot));
  assert.equal(pinning(at(0, 0), on, 1.9, at(-0.1, 0.4)), false, 'I get on');
  assert.equal(pinning(at(0, 0), { x: 0, z: 0 }, 0, at(0.41, 0)), false, 'standing');
  assert.equal(pinning(at(0, 0), on, 0, at(-0.1, 0.5)), false, 'clear of it');
  assert.equal(pinning(at(0, 0), on, 0, at(0.41, 0, -3)), false, 'on another floor');
});

test('a hop comes down in my way only where I am about to be, and nearer to me than it was', () => {
  const way = ahead(at(0, 0), { x: 1, z: 0 }, 1.2);
  assert.equal(underMe(way, at(2, 0), at(1.4, 0)), true, 'onto the tread I am walking to');
  assert.equal(underMe(way, at(2.6, 0), at(2, 0)), false, 'with room to spare');
  assert.equal(underMe(way, at(0.6, 0), at(1.2, 0)), false, 'away from me, before me');
  assert.equal(underMe([], at(2, 0), at(1.4, 0)), false, 'I stand still');
  assert.equal(underMe(way, at(2, 0, 3), at(1.4, 0, 3)), false, 'on another floor');
});

test('inside: up against it, beside it on a stair or on top of it is not; in it is', () => {
  const b = at(0, 0);
  assert.equal(inside(at(TOUCH, 0), b), false);
  assert.equal(inside(at(0, 0, BOT.h), b), false);
  assert.equal(inside(at(0.2, 0), b), true);
  assert.equal(inside(at(0.2, 0, 3), b), false);
  assert.equal(inside(at(0.2, 0, -2.4), b), false, 'a floor below');
});

test('jumped onto it, the way off is the side I came down on; beside it there is none', () => {
  const b = at(1, 1);
  const off = wayOff(at(1.1, 1, BOT.h + 0.02), b, 0, 0);
  assert.ok(Math.abs(off.x - 1) < 1e-9 && Math.abs(off.z) < 1e-9);
  assert.deepEqual(wayOff(at(1, 1, BOT.h), b, 0, Math.PI / 2), { x: 1, z: Math.cos(Math.PI / 2) }, 'dead centre, the way I face');
  assert.equal(wayOff(at(1.42, 1, 0.02), b, 0, 0), null, 'against its side');
  assert.equal(wayOff(at(1.39, 1, 0.19), b, 0.19, 0), null, 'a stair up, on the stair');
  assert.equal(wayOff(at(1, 1, 0.8), b, 0, 0), null, 'over it');
});

test('without the physics engine: no step ends inside BH-22 or a wall, whichever way I push', () => {
  const col = makeCollision({ floors: [{ min: [0, 0], max: [6, 6], z: 0 }], colliders: [{ name: 'wall', min: [-1, -1, 0], max: [0, 12, 3] }, { name: 'south', min: [-1, -1, 0], max: [12, 0, 3] }] });
  const free = p => p.x >= R - 1e-6 && p.z <= -R + 1e-6;
  // In front of a wall, in the corner and out on the floor: every heading, half a second of it at a run.
  for (const b of [at(0.75, -3), at(0.7, -0.7), at(3, -3)]) for (let a = 0; a < Math.PI * 2; a += 0.2) for (let from = 0; from < Math.PI * 2; from += 0.4) {
    const p = at(b.x + Math.cos(from) * 0.6, b.z + Math.sin(from) * 0.6);
    if (!free(p)) continue;
    for (let i = 0; i < 30; i++) {
      const was = { ...p };
      p.x += Math.cos(a) * 5.6 / 60; p.z += Math.sin(a) * 5.6 / 60;
      stepPast(p, was, b, q => col.pushOut(q, 0));
      assert.ok(Math.hypot(p.x - b.x, p.z - b.z) >= TOUCH - 2e-3, `in BH-22 at ${b.x}, heading ${a}`);
      assert.ok(free(p), `in the wall at ${p.x}, ${p.z}`);
      assert.ok(Math.hypot(p.x - was.x, p.z - was.z) < 0.2, 'never thrown');
    }
  }
});

test('without the physics engine: over it in a jump, down onto its top, and out of it when put inside it', () => {
  const b = at(0, 0), over = at(0.3, 0, 0.5);
  stepPast(over, at(0.4, 0, 0.5), b, none);
  assert.equal(over.x, 0.3);
  assert.equal(topUnder(at(0.3, 0, 0.4), b), BOT.h);
  assert.equal(topUnder(at(0.3, 0, 0.1), b), -10, 'not from below');
  assert.equal(topUnder(at(0.6, 0, 0.4), b), -10, 'not beside it');
  const stuck = at(0.2, 0);
  stepPast(stuck, at(0.1, 0), b, none);
  assert.equal(stuck.x, 0.2, 'free to walk out');
});

test('a point every hand\'s breadth, both ends in', () => {
  const l = along(at(0, 0), at(1, 0, 0.5));
  assert.deepEqual(l[0], at(0, 0)); assert.deepEqual(l.at(-1), at(1, 0, 0.5));
  for (let i = 1; i < l.length; i++) assert.ok(l[i].x - l[i - 1].x <= 0.2 + 1e-9);
  assert.equal(along(at(1, 1), at(1, 1)).length, 2);
  assert.equal(ahead(at(0, 0), { x: 0, z: 1 }, 2).at(-1).z, 2);
});

// ---------- in the house ----------
const SEATS = W.interact.filter(i => i.seat);
const roomOf = it => along(t3([it.seat[0], it.seat[1], it.at[2]]), t3(it.at));
test('at every seat BH-22 brings its tea beside the spot I stand up on, never onto it or my way there', () => {
  assert.ok(SEATS.length >= 15);
  for (const it of SEATS) {
    const room = roomOf(it), p = nav.path([14.6, 9.4, 0], it.at, { avoid: discs(room), reach: 0.8 });
    assert.ok(p, `${it.id}: no spot`);
    const e = t3(p.at(-1));
    assert.ok(gap(room, e) >= CLEAR - 1e-6, `${it.id}: ${gap(room, e)} from my way up`);
    assert.ok(Math.hypot(e.x - it.at[0], e.z + it.at[1]) <= 0.8 && Math.hypot(e.x - it.seat[0], e.z + it.seat[1]) < 2, `${it.id}: too far`);
  }
});

test('at every seat, standing anywhere in my way, BH-22 finds its way out of it', () => {
  let tried = 0;
  for (const it of SEATS) {
    const room = roomOf(it), [cx, cy, z] = it.at;
    for (let x = cx - 1.2; x < cx + 1.2; x += 0.1) for (let y = cy - 1.2; y < cy + 1.2; y += 0.1) {
      const c = nav.path([x, y, z], [x, y, z])[0];
      if (Math.hypot(c[0] - x, c[1] - y) > 0.15 || gap(room, t3([x, y, z])) >= TOUCH) continue;
      tried++;
      const p = nav.path([x, y, z], null, { avoid: discs(room, CLEAR, true) });
      assert.ok(p && p.length > 1, `${it.id}: stuck at ${x.toFixed(1)}, ${y.toFixed(1)}`);
      assert.ok(gap(room, t3(p.at(-1))) >= CLEAR - 1e-6);
    }
  }
  assert.ok(tried > 300, `${tried} spots`);
});

test('wherever BH-22 stands, a walk to it from any room ends beside it, in reach, with nothing between', () => {
  const s = W.spots;
  const byPot = ({ name, floor }) => {
    const { min, max } = W.colliders.find(c => c.name === name), pot = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2], e = nav.path([14.6, 9.4, 0], [...pot, floor]).at(-1), d = Math.hypot(e[0] - pot[0], e[1] - pot[1]);
    return [pot[0] + (e[0] - pot[0]) / d * 0.42, pot[1] + (e[1] - pot[1]) / d * 0.42, floor];
  };
  const stands = [W.points.bh22_dock, s.lounge, s.window, s.desk, [14.6, 9.4, 0], [16.0, 8.9, 0], [9.0, 3.6, 0], [2.6, 2.4, 0], [12.0, 12.0, 0], FAN_SPOT, PEN.pick, SCOPE.stand, W.points.pen_line, ...PLANTS.map(byPot)];
  for (const b of stands) for (const from of [[1, 9, 0], [12, 9.4, 0], [7, 10, -0.45], [6, 2.5, 3], [19, 3, 0.45], [10, 17, 0], [2.5, 1.2, 0]]) {
    const p = nav.path(from, b, { avoid: [[...b, 0.52]], reach: 0.7 });
    assert.ok(p, `no way to ${b} from ${from}`);
    const e = p.at(-1), d = Math.hypot(e[0] - b[0], e[1] - b[1]);
    assert.ok(d >= 0.5 && d <= 0.7 && Math.abs(e[2] - b[2]) < 0.6, `${b} from ${from}: ends ${d} away`);
  }
});

test('until his body is there BH-22 is in nobody\'s way: nothing at his place holds me, lifts me or sends me round', () => {
  const dock = { x: W.points.bh22_dock[0], y: 0, z: -W.points.bh22_dock[1] }, step = { ...dock };
  assert.equal(inWay({ ...dock, x: dock.x - 1 }, dock, GONE), false);
  stepPast(step, { ...dock, x: dock.x - 0.5 }, GONE, () => {});
  assert.deepEqual(step, dock);
  assert.ok(topUnder({ ...dock, y: 0.6 }, GONE) < 0 && topUnder({ x: 0, y: 0.6, z: 0 }, GONE) < 0);
  assert.equal(wayOff({ x: 0, y: 0.35, z: 0 }, GONE, 0, 0), null);
});
