import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeMoves } from '../../web/src/bh22moves.js';
import { TRACK, WHEEL, wrap } from '../../web/src/pure/drive.js';
import { TOUCH, KEEP, gap, ahead, discs, inWay } from '../../web/src/pure/giveway.js';
import { makeNav } from '../../web/src/pure/nav.js';
import { makeCollision } from '../../web/src/pure/collide.js';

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
    const path = nav.path([r2.pos.x, -r2.pos.z, r2.pos.y], to);
    let done = null;
    r2.route = path.slice(1).map(at); r2.then = ok => { done = ok; };
    for (const end = t + time; t < end && done === null; t += dt) { moves.tick(dt, t); moves.pose(dt); each(r2, moves); }
    return done;
  };
  return { r2, moves, go };
}

test('it gets where it is sent all over the house, clear of every box, its wheels rolling as far as it goes', () => {
  for (const [from, to] of [[[1.5, 5.75, 0], W.spots.window], [[11.5, 11, 0], [7.5, 10.4, -0.45]], [[7.5, 10.4, -0.45], [12, 9.8, 0]], [[12, 8.5, 0], W.spots.desk], [[8, 13.5, 0], [7.5, 15.8, 0]]]) {
    const start = nav.path(from, to)[0], { r2, go } = robot(start, 0.3), name = `${from} to ${to}`;
    let was = null, near = Infinity, spun = 0;
    const there = go(to, (r, m) => {
      near = Math.min(near, m.clearOf(r.pos.x, r.pos.z, r.pos.y, 0));
      const now = { x: r.pos.x, y: r.pos.y, z: r.pos.z, f: r.facing, l: r.wheels[0].rotation.x, r: r.wheels[1].rotation.x };
      if (m.hopping) { was = null; return; }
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
