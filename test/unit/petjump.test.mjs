import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { planJump } from '../../web/src/pure/petjump.js';
import { BUILD } from '../../web/src/pure/petgait.js';
import { makeRoom } from '../../web/src/pure/petclear.js';
import { TREE, airBoxes, PIANO, SEATS, PEN } from '../../web/src/pure/residents.js';
import { makeMoves } from '../../web/src/petmoves.js';

const DT = 1 / 120, world = JSON.parse(readFileSync(new URL('../../web/assets/world.json', import.meta.url), 'utf8'));
const pet = (x, y, z, facing = 0) => ({ pos: { x, y, z }, facing, speed: 0.6, route: [], then: null, pending: null, hop: null, moving: false, onFloor: false, sitK: 0, sleepK: 0, pose: { bow: 0, beg: 0, paw: 0, roll: 0, groom: 0 } });

for (const kind of ['pishi', 'jessi']) test(`${kind}: every jump is a throw: she falls as things fall, off her hind paws and onto her front ones, with no jolt`, () => {
  for (const far of [0.2, 0.45, 0.8]) for (const rise of [-1.2, -0.45, 0, 0.3, 0.6, 1.2]) {
    const p = planJump(BUILD[kind], far, rise), a = {}, b = {}, c = {}, q = {}, name = `${far} along, ${rise} up`;
    p.at(0, a); assert.ok(Math.abs(a.s) + Math.abs(a.y) + Math.abs(a.pitch) + Math.abs(a.flex) < 1e-6, name);
    p.at(p.end, a); assert.ok(Math.abs(a.s - far) + Math.abs(a.y - rise) + Math.abs(a.pitch) + Math.abs(a.flex) < 1e-3, name);
    for (let t = p.off + DT; t < p.on - DT; t += DT) {
      p.at(t - DT, a); p.at(t, b); p.at(t + DT, c);
      assert.ok(Math.abs((a.y - 2 * b.y + c.y) / DT / DT + 9.8) < 0.05, `${name}: not falling freely at ${t}`);
    }
    let top = Math.max(...Object.values(p.speed).map(Math.abs)) * 1.6 + 1;
    for (let t = DT; t < p.end; t += DT) { p.at(t - DT, a); p.at(t, b); assert.ok(Math.hypot(b.s - a.s, b.y - a.y) / DT < top, `${name}: a jolt at ${t}`); assert.ok(Math.abs(b.pitch - a.pitch) / DT < 14, `${name}: tips over at ${t}`); }
    const first = [9, 9, 9, 9], left = [0, 0, 0, 0];
    for (let i = 0; i < 4; i++) for (let t = 0, up = false; t <= p.end; t += DT) { p.paw(i, t, q); if (!q.down && !up) { up = true; left[i] = t; } if (q.down && up) { first[i] = t; break; } }
    assert.ok(Math.max(left[0], left[1]) < Math.min(left[2], left[3]), `${name}: front paws leave first ${left}`);
    assert.ok(Math.max(first[0], first[1]) < Math.min(first[2], first[3]), `${name}: front paws land first ${first}`);
    assert.ok(Math.min(left[2], left[3]) >= p.off - DT, name);
  }
});

test('asked to jump, she gets up, squares to it, and stands where she was sent, told once', () => {
  const moves = makeMoves({ groundAt: () => 0 }), a = pet(0, 0, 0); moves.join(a, 'pishi'); a.sitK = 1;
  let told = 0; moves.jump(a, { x: 0.5, y: 0.45, z: -0.3 }, () => { told++; });
  let sat = 1;
  for (let i = 0; i < 400; i++) { moves.tick(a, 1 / 60); if (a.m.jump) sat = Math.min(sat, 0); else if (!told) assert.ok(a.pos.y < 0.01); if (a.m.jump) assert.ok(a.sitK < 0.25, 'leapt sitting'); }
  assert.equal(told, 1); assert.equal(sat, 0); assert.equal(a.hop, null);
  assert.ok(Math.hypot(a.pos.x - 0.5, a.pos.z + 0.3) < 1e-6 && Math.abs(a.pos.y - 0.45) < 1e-6);
});

// The house's own jumps, both ways: each has a way through the air that meets nothing.
test('no jump in the house goes through a shelf, a wall or a deck', () => {
  const shelves = world.catwalk.slice(1).map((p, i) => [...(TREE.shelves[i] || p).slice(0, 2), p[2]]), up = [TREE.foot, TREE.deck, ...shelves];
  const window = world.points.cat_window, pairs = up.slice(1).map((p, i) => [up[i], p]);
  pairs.push([[5.4, 13.9, 0], window], [SEATS.chair.reach, SEATS.chair.seat], [PIANO.reach, PIANO.bench], [PIANO.bench, [PIANO.keys.x1 - 0.12, PIANO.keys.y, PIANO.keys.z]], [PEN.reach, PEN.sit]);
  const open = n => n === 'slider_slide' || n === 'secret_door', air = makeRoom(airBoxes(world.colliders), open), tight = [];
  for (const [from, to] of [...pairs, ...pairs.map(([a, b]) => [b, a])]) {
    const moves = makeMoves({ groundAt: () => 0, air }), a = pet(from[0], from[2], -from[1]); moves.join(a, 'pishi');
    moves.jump(a, { x: to[0], y: to[2], z: -to[1] });
    for (let i = 0; i < 400 && !a.m.jump; i++) moves.tick(a, 1 / 60);
    if (!a.m.jump?.clear) tight.push(`${from} to ${to}`);
  }
  assert.deepEqual(tight, []);
});
