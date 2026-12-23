import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeMoves } from '../../web/src/bh22moves.js';
import { TRACK, WHEEL, wrap } from '../../web/src/pure/drive.js';
import { TOUCH, KEEP, gap, ahead, discs, inWay } from '../../web/src/pure/giveway.js';
import { RIM, brink } from '../../web/src/pure/brink.js';
import { DANCE, JOY, dance, joy } from '../../web/src/pure/bh22acts.js';
import { makeNav } from '../../web/src/pure/nav.js';
import { STEP, makeCollision } from '../../web/src/pure/collide.js';

// BH-22 in the real house: its real floors, walk grid and boxes, with a stand-in for its body.
const DT = 1 / 60, W = JSON.parse(readFileSync(new URL('../../web/assets/world.json', import.meta.url)));
const shut = new Set(W.doors.map(d => d.collider)), nav = makeNav({ floors: W.floors, colliders: W.colliders }, { off: n => shut.has(n) && n !== 'secret_door' }), { groundAt, pushOut } = makeCollision(W);
const xyz = () => ({ x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } }), part = () => ({ position: xyz(), rotation: xyz(), scale: xyz() });
const at = ([x, y, z]) => ({ x, y: z, z: -y });
function robot(from, facing, pets = [], room = []) {
  const r2 = { pos: at(from), facing, speed: 0.9, route: [], then: null, pending: null, moving: false, body: part(), dome: part(), eye: part(), wheels: [part(), part()] };
  const solid = W.colliders.filter(c => !shut.has(c.name)).map(c => ({ name: c.name, x0: c.min[0], x1: c.max[0], z0: -c.max[1], z1: -c.min[1], y0: c.min[2], y1: c.max[2] }));
  const moves = makeMoves(r2, { ground: (x, z, y) => groundAt(x, z, y), solid, others: () => pets, room: () => room });
  let t = 0;
  // Along the house's own way to `to`, a look at every frame.
  const go = (to, each = () => {}, time = 60, dt = DT) => {
    const path = nav.path([r2.pos.x, -r2.pos.z, r2.pos.y], to, { rim: RIM });
    let done = null;
    r2.route = path.slice(1).map(at); r2.then = ok => { done = ok; };
    for (const end = t + time; t < end && done === null; t += dt) { moves.tick(dt, t); moves.pose(dt); each(r2, moves); }
    return done;
  };
  return { r2, moves, go };
}

test('it gets where it is sent all over the house, clear of every box, its wheels rolling as far as it goes', () => {
  for (const [from, to] of [[[1.5, 5.75, 0], W.spots.window], [[11.5, 11, 0], [7.5, 10.4, -0.45]], [[7.5, 10.4, -0.45], [12, 9.8, 0]], [[12, 8.5, 0], W.spots.desk], [[8, 13.9, 0], [7.5, 15.8, 0]]]) {
    const start = nav.path(from, to)[0], { r2, go } = robot(start, 0.3), name = `${from} to ${to}`;
    let was = null, near = Infinity, spun = 0;
    const there = go(to, (r, m) => {
      const now = { x: r.pos.x, y: r.pos.y, z: r.pos.z, f: r.facing, l: r.wheels[0].rotation.x, r: r.wheels[1].rotation.x };
      if (m.hopping) { was = null; return; }
      near = Math.min(near, m.clearOf(r.pos.x, r.pos.z, r.pos.y, 0));
      onFloor(r, name);
      if (was) {
        const d = wrap(now.f - was.f), f = was.f + d / 2, dx = now.x - was.x, dz = now.z - was.z, on = dx * Math.sin(f) + dz * Math.cos(f);
        assert.ok(Math.abs(dx * Math.cos(f) - dz * Math.sin(f)) < 1e-4, `${name}: slides sideways`);
        assert.ok(Math.abs((now.l + now.r - was.l - was.r) / 2 * WHEEL - on) < 1e-4, `${name}: the wheels roll something else than the way it goes`);
        if (Math.abs(on) < 0.02 * Math.abs(d)) spun += Math.abs(d);
        assert.ok(Math.abs(now.y - was.y) < 0.021, `${name}: jumps ${(now.y - was.y).toFixed(3)} up or down in a frame`);
      }
      was = now;
    });
    assert.equal(there, true, name);
    assert.ok(near > 0.2, `${name}: ${near.toFixed(2)} m from a box`);
    assert.ok(spun < 0.4, `${name}: ${spun.toFixed(2)} rad on the spot`);
  }
});

test('a pet asleep in its way: it goes round, never through, whichever side it is on and however near it starts', () => {
  for (const pet of [[13.3, 8.95, 0], [13.3, 8.75, 0], [13.3, 9.1, 0], [13.9, 9.1, 0], [12.5, 8.65, 0]].map(at)) {
    const { r2, go } = robot([12, 8.5, 0], 1.2, [pet]), name = `pet at ${pet.x}, ${-pet.z}`;
    let near = Infinity;
    const there = go([14.6, 9.4, 0], r => { near = Math.min(near, Math.hypot(r.pos.x - pet.x, r.pos.z - pet.z)); }, 20);
    assert.ok(near > 0.29, `${name}: ${near.toFixed(2)} m`);
    assert.ok(there && Math.hypot(r2.pos.x - 14.6, r2.pos.z + 9.4) < 0.2, `${name}: ends at ${r2.pos.x.toFixed(2)}, ${(-r2.pos.z).toFixed(2)}`);
  }
});

test('a pet lying right where it is going: it stops beside it and calls that there', () => {
  const pet = at([14.6, 9.4, 0]), { r2, go } = robot([12, 8.5, 0], 1.2, [pet]);
  assert.equal(go([14.6, 9.4, 0], () => {}, 20), true);
  const d = Math.hypot(r2.pos.x - pet.x, r2.pos.z - pet.z);
  assert.ok(d > 0.29 && d < 0.5, `${d.toFixed(2)} m`);
});

test('asked to face someone, it does, from any heading, and its body comes to rest', () => {
  for (const facing of [0, 2.9, -2.9, 6.2, -7.5]) {
    const { r2, moves } = robot([14.6, 9.4, 0], facing), p = { x: r2.pos.x + 1, z: r2.pos.z };
    for (let t = 0; t < 5; t += DT) { moves.face(p, true); moves.tick(DT, t); moves.pose(DT); }
    assert.ok(moves.off(p) < 0.06, `${facing}: ${moves.off(p).toFixed(2)} off`);
    assert.ok(Math.abs(r2.body.rotation.x) < 0.03 && Math.abs(r2.body.rotation.z) < 0.02 && Math.abs(r2.body.position.y) < 0.012);
  }
});

test('looking far up or down its whole body leans with it, so its head never sinks into its waist', () => {
  for (const want of [-0.42, 0.35, -0.1]) {
    const { r2, moves } = robot([14, 9, 0], 0.4); let most = 0;
    for (let t = 0; t < 3; t += DT) { moves.act.headYaw = 0; moves.act.headPitch = want; moves.tick(DT, t); moves.pose(DT); most = Math.max(most, Math.abs(r2.dome.rotation.x)); }
    const looks = r2.body.rotation.x + r2.dome.rotation.x;
    assert.ok(most <= 0.2001, `its head tips ${most.toFixed(3)} against its waist`);
    assert.ok(Math.abs(looks - want) < 0.02, `asked to look ${want}, it looks ${looks.toFixed(3)}`);
    if (Math.abs(want) < 0.2) assert.ok(Math.abs(r2.body.rotation.x) < 0.02, 'a small nod is its head alone');
  }
});

test('pulling away it leans into it, braking it leans back, and in a corner it banks inwards', () => {
  const { r2, moves } = robot([14.6, 11.4, 0], Math.PI), lean = (v, w, time) => { let least = Infinity, most = -Infinity, roll = 0; for (let t = 0; t < time; t += DT) { moves.act.v = v; moves.act.w = w; moves.tick(DT, t); moves.pose(DT); least = Math.min(least, r2.body.rotation.x); most = Math.max(most, r2.body.rotation.x); roll = r2.body.rotation.z; } return { least, most, roll }; };
  assert.ok(lean(0.9, 0, 0.5).most > 0.06, 'pulling away');
  assert.ok(lean(0, 0, 0.6).least < -0.06, 'braking');
  const left = lean(0.6, 1.5, 0.8).roll, right = lean(0.6, -1.5, 0.8).roll;
  assert.ok(left < -0.05 && right > 0.05, `banks ${left.toFixed(3)} and ${right.toFixed(3)}`);
});

test('dancing out on the floor its body really bobs, sways and drives, and it ends up where it began', () => {
  const { r2, moves } = robot([14.6, 11.4, 0], 0), at0 = { ...r2.pos }; let low = 0, left = 0, right = 0, far = 0;
  for (let t = 0; t < DANCE.time; t += DT) { moves.perform(dance, t); moves.tick(DT, t); moves.pose(DT); low = Math.min(low, r2.body.position.y); left = Math.min(left, r2.body.rotation.z); right = Math.max(right, r2.body.rotation.z); far = Math.max(far, Math.hypot(r2.pos.x - at0.x, r2.pos.z - at0.z)); }
  assert.ok(low < -0.02 && left < -0.08 && right > 0.08, `bobs ${low.toFixed(3)}, sways ${left.toFixed(2)} to ${right.toFixed(2)}`);
  assert.ok(far > 0.1 && Math.hypot(r2.pos.x - at0.x, r2.pos.z - at0.z) < 0.1, `${far.toFixed(2)} m, ends ${Math.hypot(r2.pos.x - at0.x, r2.pos.z - at0.z).toFixed(2)} m off`);
});

test('spoken to from the side its head turns to you first, and its wheels follow', () => {
  for (const side of [1, -1]) {
    const { r2, moves } = robot([14.6, 9.4, 0], 0), p = { x: r2.pos.x + side, z: r2.pos.z };
    for (let t = 0; t < 0.35; t += DT) { moves.face(p); moves.tick(DT, t); moves.pose(DT); }
    const head = r2.dome.rotation.y * side, body = r2.facing * side;
    assert.ok(head > 0.3 && head > body, `after a third of a second its head is ${head.toFixed(2)} round, its body ${body.toFixed(2)}`);
    for (let t = 0.35; t < 4; t += DT) { moves.face(p); moves.tick(DT, t); moves.pose(DT); }
    assert.ok(Math.abs(wrap(r2.facing + r2.dome.rotation.y - side * Math.PI / 2)) < 0.1, 'and at rest it looks at you');
  }
});

test('a jump on the spot comes back down where it left, once', () => {
  const { r2, moves } = robot([14.6, 9.4, 0], 0), from = { ...r2.pos };
  let top = 0, landed = 0;
  moves.tick(DT, 0); moves.pose(DT);
  moves.jump(0, 0.08, () => landed++);
  for (let t = DT; t < 2; t += DT) { moves.tick(DT, t); moves.pose(DT); top = Math.max(top, r2.pos.y); }
  assert.ok(top > 0.06 && top < 0.12 && landed === 1 && !moves.hopping, `${top.toFixed(3)}`);
  assert.ok(Math.hypot(r2.pos.x - from.x, r2.pos.z - from.z) < 0.002 && Math.abs(r2.pos.y - from.y) < 1e-6);
});

test('a pet in a narrow place: going round her it never cuts through what stands beside them', () => {
  // Past the glass case, round the tea bar, by the stairs and along the shelves, with her lying anywhere on its way.
  for (const [from, to] of [[[7, 7.2, 0], [1.5, 5.75, 0]], [[12, 9.8, 0], [3.5, 9, 0]], [[8, 6, 0], [14.6, 11.4, 0]], [[2.6, 2.4, 0], [8, 13.5, 0]]]) {
    const way = nav.path(from, to);
    for (let i = 0; i + 1 < way.length; i++) for (const k of [0.3, 0.6, 0.9]) for (const off of [-0.2, 0, 0.2]) {
      const [a, b] = [way[i], way[i + 1]], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const pet = at([a[0] + (b[0] - a[0]) * k - (b[1] - a[1]) / d * off, a[1] + (b[1] - a[1]) * k + (b[0] - a[0]) / d * off, a[2]]);
      const { r2, go } = robot(way[0], 0.3, [pet]);
      if (Math.hypot(r2.pos.x - pet.x, r2.pos.z - pet.z) < 0.5) continue;
      go(to, (r, m) => { const c = m.clearOf(r.pos.x, r.pos.z, r.pos.y, 0); assert.ok(m.hopping || c > 0.1, `${from} to ${to}, pet at ${pet.x.toFixed(2)}, ${(-pet.z).toFixed(2)}: ${c.toFixed(2)} m from a box at ${r.pos.x.toFixed(2)}, ${(-r.pos.z).toFixed(2)}`); }, 25);
    }
  }
});

test('me standing in its way: it slows, stops short of me and waits, and goes on when I have gone, on a slow screen or a quick one', () => {
  for (const me of [[13.3, 8.95, 0], [13.2, 9.3, 0], [14.6, 9.4, 0]].map(at)) for (const rate of [30, 60, 144, 240]) {
    const room = [me], { r2, moves, go } = robot([12, 8.5, 0], 1.2, [], room), name = `me at ${me.x}, ${-me.z}, ${rate} frames a second`, dt = 1 / rate;
    let near = Infinity, still = 0, brake = 0, was = 0, stop = null;
    const there = go([14.6, 9.4, 0], (r, m) => {
      near = Math.min(near, Math.hypot(r.pos.x - me.x, r.pos.z - me.z));
      if (m.stopped) { still += dt; stop ||= { x: r.pos.x, z: r.pos.z }; assert.ok(!r.moving && Math.abs(m.bot.v) < 0.03, `${name}: held up, but moving`); }
      if (stop) assert.ok(Math.hypot(r.pos.x - stop.x, r.pos.z - stop.z) < 0.02, `${name}: creeps on along me`);
      brake = Math.max(brake, was - m.bot.v); was = m.bot.v;
    }, 6, dt);
    assert.ok(there === null && still > 2 && r2.route.length, `${name}: waits ${still.toFixed(1)} s`);
    assert.ok(near > KEEP - 1e-6 && near < KEEP + 0.05, `${name}: ${near.toFixed(3)} m`);
    assert.ok(brake < 0.2, `${name}: brakes ${brake.toFixed(2)} m/s in a frame`);
    room[0] = at([20, 3, 0]);
    let done = null;
    r2.then = ok => { done = ok; };
    for (let t = 6; t < 14 && done === null; t += DT) { moves.tick(DT, t); moves.pose(DT); }
    assert.equal(done, true, `${name}: goes on afterwards`);
  }
});

test('up and down the stairs it keeps to the way, however it comes to them, and no wheel stands in a step or over an edge', () => {
  for (const [from, to] of [[[3, 6.6, 0], [5.6, 2.4, 3]], [[1.6, 11.6, 0], [1.4, 2, 3]], [[2.3, 7.4, 0], [1.4, 2, 3]], [[5.6, 2.4, 3], [12.8, 11.1, 0]], [[1.4, 2, 3], [1.6, 11.6, 0]]]) for (const rate of [30, 60, 144]) {
    const { go } = robot(from, 0);
    let x0 = Infinity, x1 = -Infinity, was = 0;
    const there = go(to, ({ pos }, { bot }) => {
      const still = pos.y === was; was = pos.y;
      if (pos.y < 0.1 || pos.y > 2.9 || !still) return;
      x0 = Math.min(x0, pos.x); x1 = Math.max(x1, pos.x);
      const sx = Math.sin(bot.yaw), sz = Math.cos(bot.yaw);
      for (const o of [TRACK, -TRACK]) {
        const x = pos.x + sz * o, z = pos.z - sx * o;
        assert.ok(groundAt(x + sx * 0.043, z + sz * 0.043, pos.y + 0.3) < pos.y + 0.03, `${from} to ${to}, ${rate}: a wheel in the step at ${x.toFixed(2)}, ${(-z).toFixed(2)}`);
        assert.ok(groundAt(x, z, pos.y) > pos.y - 0.03, `${from} to ${to}, ${rate}: a wheel over the edge at ${x.toFixed(2)}, ${(-z).toFixed(2)}`);
      }
    }, 60, 1 / rate);
    assert.ok(there && x1 - x0 < 0.15, `${from} to ${to}, ${rate}: ${(x1 - x0).toFixed(2)} m from side to side`);
  }
});

test('out of my way it backs off with its face to me, or drives off when that is the shorter turn, never through me', () => {
  for (const [facing, back] of [[0, true], [0.6, true], [-0.6, true], [Math.PI, false], [2.2, false]]) {
    // I stand right up against it, on its south side (three's +z).
    const from = [14, 9.5, 0], me = at([14, 9.5 - TOUCH - 0.01, 0]), { r2, moves } = robot(from, facing, [], [me]), name = `facing ${facing}`;
    let done = null, near = Infinity, turned = 0, time = 0;
    Object.assign(r2, { aside: true, route: [at([14, 10.3, 0])], then: ok => { done = ok; } });
    for (; time < 6 && done === null; time += DT) {
      moves.tick(DT, time); moves.pose(DT);
      near = Math.min(near, Math.hypot(r2.pos.x - me.x, r2.pos.z - me.z)); turned = Math.max(turned, Math.abs(wrap(r2.facing - facing)));
    }
    assert.ok(done, name);
    assert.ok(near > TOUCH - 1e-6, `${name}: ${near.toFixed(3)} m`);
    assert.ok(time < (back ? 2 : 2.6), `${name}: ${time.toFixed(1)} s`);
    if (back) assert.ok(turned < 0.9 && Math.abs(wrap(r2.facing)) < 0.9, `${name}: turns ${turned.toFixed(2)}`);
    assert.ok(Math.hypot(r2.pos.x - 14, r2.pos.z + 10.3) < 0.06, name);
  }
});

test('it never hops up to where I stand, and it waits for a new way when it has lost its own', () => {
  const start = [8.6, 10.4, -0.45], to = [12, 9.8, 0], way = nav.path(start, to).slice(1), up = way.find(p => p[2] > -0.02), room = [at(up)], { r2, moves, go } = robot(start, 1.6, [], room);
  let near = Infinity, hops = 0;
  go(to, (r, m) => { near = Math.min(near, Math.hypot(r.pos.x - room[0].x, r.pos.z - room[0].z)); hops += r.pos.y > -0.28 && Math.hypot(r.pos.x - room[0].x, r.pos.z - room[0].z) < KEEP; }, 8);
  assert.ok(near > KEEP - 1e-6 && !hops, `${near.toFixed(2)} m, ${hops} frames up there with me`);
  room.length = 0; r2.lost = [0, 0, 0];
  for (let t = 8; t < 9; t += DT) { moves.tick(DT, t); moves.pose(DT); }
  const was = r2.pos.x;
  for (let t = 9; t < 10; t += DT) { moves.tick(DT, t); moves.pose(DT); }
  assert.ok(r2.pos.x === was && moves.stopped && !r2.moving);
  r2.lost = null;
  for (let t = 10; t < 11; t += DT) { moves.tick(DT, t); moves.pose(DT); }
  assert.ok(r2.pos.x > was + 0.1 && r2.moving);
});

// Somewhere nobody can stand, I am pushed out of.
const free = p => { const q = { ...p }; pushOut(q, q.y); return Math.hypot(q.x - p.x, q.z - p.z) < 1e-3; };
const drives = (r2, moves, room, time) => {
  let done = null, near = Infinity, stood = 0, t = 0;
  r2.then = ok => { done = ok; };
  for (; t < time && done === null; t += DT) { moves.tick(DT, t); moves.pose(DT); near = Math.min(near, gap(room, r2.pos)); if (moves.stopped) stood += DT; }
  return { done, near, stood, t };
};

test('walked into from any side, dead on or not, facing anywhere, it rolls clear of my way, never deeper into me', () => {
  let tried = 0, longest = 0;
  for (const s of [[12.8, 11.1, 0], [9.3, 10.3, -0.3], [5.2, 10.4, -0.45], [6, 2.6, 3], [16, 8.9, 0], [10, 16.4, 0]]) for (let k = 0; k < 24; k++) for (const slide of [0, 0.04]) {
    const a = k * Math.PI / 12, dir = { x: Math.cos(a), z: Math.sin(a) }, bot = at(s), me = { x: bot.x - dir.x * TOUCH - dir.z * slide, y: bot.y, z: bot.z - dir.z * TOUCH + dir.x * slide };
    if (!free(me)) continue;
    const way = nav.path(s, null, { avoid: discs([me, ...ahead(me, dir)], undefined, true) }), name = `at ${s}, side ${k}, ${slide}`;
    assert.ok(way, `${name}: no way`);
    const { r2, moves } = robot(s, k * 2.4, [], [me]);
    Object.assign(r2, { aside: true, route: way.slice(1).map(at) });
    const r = drives(r2, moves, [me], 8);
    tried++; longest = Math.max(longest, r.t);
    assert.ok(r.done, `${name}: stuck at ${r2.pos.x.toFixed(2)}, ${(-r2.pos.z).toFixed(2)}`);
    assert.ok(r.near > TOUCH - 0.002, `${name}: ${r.near.toFixed(3)} m from me`);
    assert.ok(!inWay(me, { x: me.x + dir.x * 3, z: me.z + dir.z * 3 }, r2.pos), `${name}: still in my way`);
  }
  assert.ok(tried > 200, `${tried} tried`);
  assert.ok(longest < 4.5, `${longest.toFixed(1)} s to get out of my way`);
});

test('held up right beside me, the way round me that it plans from there never brings it to a stand again', () => {
  let tried = 0;
  for (const s of [[12.8, 11.1, 0], [15.9, 6.9, 0], [1.4, 9.2, 0], [6, 2.6, 3], [16, 8.9, 0], [10, 16.4, 0]]) for (let k = 0; k < 24; k++) for (const slide of [0, 0.2]) {
    const a = k * Math.PI / 12, dir = { x: Math.cos(a), z: Math.sin(a) }, me = at(s);
    const bot = { x: me.x - dir.x * KEEP, y: me.y, z: me.z - dir.z * KEEP }, goal = { x: me.x + dir.x * 1.2 - dir.z * slide, y: me.y, z: me.z + dir.z * 1.2 + dir.x * slide };
    if (!free(bot) || !free(goal)) continue;
    const way = nav.path([bot.x, -bot.z, bot.y], [goal.x, -goal.z, goal.y], { avoid: discs([me]) });
    if (!way) continue;
    tried++;
    const { r2, moves } = robot([bot.x, -bot.z, bot.y], Math.atan2(dir.x, dir.z), [], [me]), name = `me at ${s}, side ${k}, ${slide}`;
    Object.assign(r2, { detour: true, route: way.slice(1).map(at) });
    const r = drives(r2, moves, [me], 30);
    assert.ok(r.done && r.stood < 0.3, `${name}: stands ${r.stood.toFixed(1)} s, at ${r2.pos.x.toFixed(2)}, ${(-r2.pos.z).toFixed(2)}`);
    assert.ok(r.near > TOUCH, `${name}: ${r.near.toFixed(3)} m from me`);
  }
  assert.ok(tried > 80, `${tried} tried`);
});

// ---------- never over an edge ----------
const from = p => [p.x, -p.z, p.y], STOPS = [W.spots.lounge, W.spots.window, W.spots.desk, [14.6, 9.4, 0], [16, 8.9, 0], [9, 3.6, 0], [2.6, 2.4, 0], [12, 12, 0]];
// Floor under both its wheels whichever way they stand, and it on that floor.
const onFloor = ({ pos }, name) => {
  const y = groundAt(pos.x, pos.z, pos.y), where = `${name}: at ${pos.x.toFixed(2)}, ${(-pos.z).toFixed(2)}, height ${pos.y.toFixed(2)}`;
  assert.ok(pos.y - y < STEP, `${where}, the floor at ${y.toFixed(2)}`);
  assert.ok(!brink(pos.x, pos.z, pos.y, groundAt, TRACK), `${where}, a wheel over the edge`);
};
const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

test('to and from the window it keeps off the edge of the lounge pit, on a slow screen or a quick one', () => {
  const tea = [14.6, 9.4, 0], mid = [12, 12, 0], edge = [5.1, 13.6, 0];
  for (const rate of [20, 30, 60, 144]) for (const [a, b] of [[tea, W.spots.window], [mid, W.spots.window], [W.spots.window, W.spots.desk], [W.spots.window, mid], [edge, W.spots.desk], [edge, tea], [edge, mid], [edge, W.spots.lounge]]) for (const facing of [0.3, 2.9, -1.5]) {
    const { r2, go } = robot(a, facing), name = `${a} to ${b}, facing ${facing}, ${rate} frames a second`;
    // Put right on the edge, a wheel hangs over it till it has rolled away.
    const there = go(b, (r, m) => { if (m.hopping) return; if (a === edge && Math.hypot(r.pos.x - a[0], r.pos.z + a[1]) < 0.3) assert.ok(r.pos.y === 0, `${name}: sinks to ${r.pos.y.toFixed(2)}`); else onFloor(r, name); }, 60, 1 / rate);
    assert.equal(there, true, `${name}: ends at ${from(r2.pos).map(v => v.toFixed(2))}`);
  }
});

// Half an hour of its rounds, with a dance, a game or a fright at some of the stops. `me`: the visitor, who walks about the same
// floor and stands in its way. It asks for its way and for a way round as creatures.js does.
function halfAnHour(seed, rate, visitor = false) {
  const rnd = seeded(seed), dt = 1 / rate, me = at([12, 12, 0]), room = visitor ? [me] : [], { r2, moves } = robot([1.9, 5.75, 0], 1.6, [], room);
  let errand = false, wait = 0, held = 0, askAt = 0, reached = 0, still = 0, show = null, walk = [], pause = 0, met = 0, sx = 0, sz = 0;
  const plan = (goal, extra) => { const p = nav.path(from(r2.pos), goal, { rim: RIM, ...(visitor && { avoid: discs(room) }), ...extra }); return p && p.slice(1).map(at); };
  for (let t = 0; t < 1800; t += dt) {
    const name = `seed ${seed}, ${rate} frames a second, ${t.toFixed(1)} s`;
    if (visitor) {
      if (!walk.length && (pause -= dt) < 0) { walk = (nav.path(from(me), STOPS[Math.floor(rnd() * 8)]) || []).slice(1).map(at); pause = 2 + rnd() * 12; }
      const q = walk[0];
      if (q) {
        const d = Math.hypot(q.x - me.x, q.z - me.z), k = Math.min(1, 1.4 * dt / (d || 1)), next = { x: me.x + (q.x - me.x) * k, y: me.y, z: me.z + (q.z - me.z) * k };
        const g = gap([next], r2.pos);
        if (g > TOUCH || g > gap(room, r2.pos)) { Object.assign(me, next); me.y = groundAt(me.x, me.z, me.y); } else walk = [];
        if (d < 0.05) walk.shift();
      }
    }
    if (show) {
      const u = t - show.t;
      if (u > show.time) show = null;
      else { moves.face(at([14, 6, 0])); moves.perform(show.how, u); if (u > show.jumps[0]) { show.jumps.shift(); moves.jump(0, 0.07); } }
    } else if (!errand && (wait -= dt) < 0) {
      const goal = STOPS[Math.floor(rnd() * 8)], way = plan(goal);
      // I may stand where it means to go.
      assert.ok(way || (visitor && nav.path(from(r2.pos), goal, { rim: RIM })), `${name}: no way out of ${from(r2.pos).map(v => v.toFixed(2))}`);
      if (way?.length) {
        errand = goal; held = 0; Object.assign(r2, { route: way, detour: false });
        r2.then = ok => {
          errand = false; wait = 0.5 + rnd() * 2;
          if (ok) reached++; else assert.ok(gap(room, r2.pos) < 1.2, `${name}: gave up with nobody near`);
          const k = rnd();
          if (k < 0.2) show = { how: dance, t, time: DANCE.time, jumps: [...DANCE.jumps] };
          else if (k < 0.4) show = { how: joy, t, time: JOY.time, jumps: [...JOY.jumps] };
          else if (k < 0.6) { const x = r2.pos.x - Math.sin(r2.facing) * 0.18, z = r2.pos.z - Math.cos(r2.facing) * 0.18; moves.jump(moves.fits(x, z) ? -0.18 : 0, 0.07); }
        };
      } else wait = 1;
    }
    moves.tick(dt, t); moves.pose(dt);
    if (!moves.hopping) onFloor(r2, name);
    held = errand && moves.stopped ? held + dt : Math.max(0, held - dt);
    if (held > 8) { met++; const then = r2.then; r2.route = []; r2.then = null; held = 0; then(false); }
    else if (held > 0.6 && t > askAt) { askAt = t + 0.5; const way = plan(errand); if (way?.length) { met++; Object.assign(r2, { route: way, detour: true }); } }
    // On its way with nobody near, it never stands about.
    if (!errand || moves.hopping || gap(room, r2.pos) < 1.2 || Math.hypot(r2.pos.x - sx, r2.pos.z - sz) > 0.3) { still = 0; sx = r2.pos.x; sz = r2.pos.z; } else still += dt;
    assert.ok(still < 4, `${name}: stuck at ${from(r2.pos).map(v => v.toFixed(2))}`);
  }
  return { reached, met };
}

test('half an hour of its rounds, dancing, playing and jumping back at the stops: always on its floor, never stuck', () => {
  const { reached } = halfAnHour(7, 20);
  assert.ok(reached > 60, `${reached} stops`);
});

test('the same half hour with me walking about in its way', () => {
  const { reached, met } = halfAnHour(5, 20, true);
  assert.ok(reached > 50, `${reached} stops`);
  assert.ok(met > 5, `held up ${met} times`);
});

test('dancing or playing on a tread it stays on that tread; startled at an edge it stays on the floor', () => {
  // At the edges of the pit and the studio, and beside the console table in the pit: it stays up, and can drive off.
  for (const s of [[5.1, 13.8, 0], [8.94, 13.78, 0], [9.98, 9, 0], [11.6, 5.24, 0.45], [6.96, 11.8, -0.45]]) for (const [how, time, jumps] of [[dance, DANCE.time, DANCE.jumps], [joy, JOY.time, JOY.jumps]]) for (let k = 0; k < 8; k++) {
    const { r2, moves, go } = robot(s, k * Math.PI / 4), left = [...jumps], name = `${how.name} at ${s}, way ${k}`, room = () => moves.clearOf(r2.pos.x, r2.pos.z, r2.pos.y, 0.15), had = Math.min(0, room());
    let least = 9;
    for (let t = 0; t < time; t += DT) { moves.perform(how, t); if (t > left[0]) { left.shift(); moves.jump(0, 0.07); } moves.tick(DT, t); moves.pose(DT); least = Math.min(least, room()); if (!moves.hopping) onFloor(r2, name); }
    assert.ok(least > had - 0.002, `${name}: ${(0.15 + least).toFixed(3)} m to what is beside it`);
    assert.ok(Math.abs(r2.pos.y - s[2]) < 0.03, `${name}: at height ${r2.pos.y.toFixed(2)}`);
    assert.equal(go([14, 9, 0]), true, `${name}: does not get away`);
  }
  for (const s of [[0.75, 7.2, 1.125], [0.95, 5.9, 1.875], [9.35, 10, -0.3], [16.9, 9.9, 0.15]]) for (const [how, time, jumps] of [[dance, DANCE.time, DANCE.jumps], [joy, JOY.time, JOY.jumps]]) {
    const y = groundAt(s[0], -s[1], s[2]), start = [s[0], s[1], y], { r2, moves } = robot(start, 0.4), left = [...jumps], name = `${how.name} on ${start.map(v => v.toFixed(2))}`;
    let head = 0;
    for (let t = 0; t < time; t += DT) {
      moves.face(at([14, 6, y])); moves.perform(how, t); if (t > left[0]) { left.shift(); moves.jump(0, 0.07); }
      moves.tick(DT, t); moves.pose(DT); head = Math.max(head, Math.abs(r2.dome.rotation.y) + Math.abs(r2.dome.rotation.z));
      if (!moves.hopping) assert.ok(Math.abs(r2.pos.y - y) < 1e-6, `${name}: at height ${r2.pos.y.toFixed(3)}`);
    }
    assert.ok(Math.hypot(r2.pos.x - start[0], r2.pos.z + start[1]) < 0.03, `${name}: ends at ${from(r2.pos).map(v => v.toFixed(2))}`);
    assert.ok(head > 0.3, `${name}: its head stands still`);
  }
  for (const [x, y, facing] of [[8.94, 13.8, Math.PI], [5.1, 13.76, Math.PI], [11.5, 5.2, -Math.PI / 2], [1.9, 6.1, Math.PI / 2]]) for (const turn of [-0.6, 0, 0.6]) {
    const z = groundAt(x, -y, 0.5), { r2, moves } = robot([x, y, z], facing + turn), name = `startled at ${x}, ${y}, ${turn}`;
    const bx = r2.pos.x - Math.sin(r2.facing) * 0.18, bz = r2.pos.z - Math.cos(r2.facing) * 0.18;
    moves.jump(moves.fits(bx, bz) ? -0.18 : 0, 0.07);
    for (let t = 0; t < 2; t += DT) { moves.tick(DT, t); moves.pose(DT); if (!moves.hopping) onFloor(r2, name); }
    assert.ok(Math.abs(r2.pos.y - z) < 1e-6 && !moves.hopping, `${name}: at height ${r2.pos.y.toFixed(2)}`);
  }
});
