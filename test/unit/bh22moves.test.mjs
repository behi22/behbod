import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeMoves } from '../../web/src/bh22moves.js';
import { TRACK, WHEEL, wrap } from '../../web/src/pure/drive.js';
import { makeNav } from '../../web/src/pure/nav.js';
import { makeCollision } from '../../web/src/pure/collide.js';

// BH-22 in the real house: its real floors, walk grid and boxes, with a stand-in for its body.
const DT = 1 / 60, W = JSON.parse(readFileSync(new URL('../../web/assets/world.json', import.meta.url)));
const shut = new Set(W.doors.map(d => d.collider)), nav = makeNav({ floors: W.floors, colliders: W.colliders }, { off: n => shut.has(n) && n !== 'secret_door' }), { groundAt } = makeCollision(W);
const xyz = () => ({ x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } }), part = () => ({ position: xyz(), rotation: xyz(), scale: xyz() });
const at = ([x, y, z]) => ({ x, y: z, z: -y });
function robot(from, facing, pets = []) {
  const r2 = { pos: at(from), facing, speed: 0.9, route: [], then: null, pending: null, moving: false, body: part(), dome: part(), eye: part(), wheels: [part(), part()] };
  const solid = W.colliders.filter(c => !shut.has(c.name)).map(c => ({ name: c.name, x0: c.min[0], x1: c.max[0], z0: -c.max[1], z1: -c.min[1], y0: c.min[2], y1: c.max[2] }));
  const moves = makeMoves(r2, { ground: (x, z, y) => groundAt(x, z, y), solid, others: () => pets });
  let t = 0;
  // Along the house's own way to `to`, a look at every frame.
  const go = (to, each = () => {}, time = 60) => {
    const path = nav.path([r2.pos.x, -r2.pos.z, r2.pos.y], to);
    let done = null;
    r2.route = path.slice(1).map(at); r2.then = ok => { done = ok; };
    for (const end = t + time; t < end && done === null; t += DT) { moves.tick(DT, t); moves.pose(DT); each(r2, moves); }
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
