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
  const moves = makeMoves({ groundAt: () => 0 }), a = pet(0, 0, 0); moves.join(a, 'pishi'); a.m.pose = 'sit'; a.sitK = 1;
  let told = 0; moves.jump(a, { x: 0.5, y: 0.45, z: -0.3 }, () => { told++; });
  let sat = 1;
  for (let i = 0; i < 400; i++) { moves.tick(a, 1 / 60); if (a.m.jump) sat = Math.min(sat, 0); else if (!told) assert.ok(a.pos.y < 0.01); if (a.m.jump) assert.ok(a.sitK < 0.25, 'leapt sitting'); }
  assert.equal(told, 1); assert.equal(sat, 0); assert.equal(a.hop, null);
  assert.ok(Math.hypot(a.pos.x - 0.5, a.pos.z + 0.3) < 1e-6 && Math.abs(a.pos.y - 0.45) < 1e-6);
});

for (const kind of ['pishi', 'jessi']) test(`${kind}: however hard she lands, she never sinks further than her legs fold, and her head is up before her paws touch`, () => {
  const b = BUILD[kind], o = {};
  for (const far of [0.4, 0.68, 0.95]) for (const rise of [-1.24, -0.9, -0.5, -0.2, 0, 0.6]) {
    const p = planJump(b, far, rise), name = `${far} along, ${rise} up`;
    for (let t = p.on; t <= p.end; t += DT) { p.at(t, o); assert.ok(o.y >= rise - b.crouch - 1e-6 && o.y + b.chest * Math.sin(o.pitch) >= rise - b.crouch - 0.025, `${name}: ${rise - o.y} m down at ${t}`); }
    const moves = makeMoves({ groundAt: (x, z) => (z < far / 2 ? -rise : 0) }), a = pet(0, -rise, 0); moves.join(a, kind); moves.jump(a, { x: 0, y: 0, z: far });
    for (let i = 0; i < 400 && !(a.m.jump?.t >= a.m.jump?.plan.on); i++) { moves.tick(a, 1 / 60); if (a.m.jump && a.m.jump.t < a.m.jump.plan.set) assert.ok(a.m.nod + a.m.pitch > -0.3, `${name}: her chin in the floor as she crouches`); }
    assert.ok(a.m.nod + a.m.pitch > -0.15, `${name}: nose down by ${a.m.nod + a.m.pitch} as she lands`);
  }
});

test('what she did last lets go of her before a leap is at its lowest: two crouches would press her into the floor', () => {
  const [moves, a] = cat([0, 0, 0]); moves.jump(a, { x: 0, y: 0, z: 0.45 });
  for (let i = 0; i < 100 && !a.m.jump; i++) moves.tick(a, 1 / 60);
  a.m.past = { name: 'ready', t: 4, w: 1 };
  for (let i = 0; i < 100 && a.m.jump.t < a.m.jump.plan.off; i++) { moves.tick(a, 1 / 60); assert.ok((a.m.past?.w ?? 0) - a.pos.y / 0.06 < 1.25, `${a.m.past?.w} of her crouch left, ${a.pos.y} m down at ${a.m.jump.t}`); }
  assert.equal(a.m.past, null);
});

const cat = (from, to = from) => {
  const moves = makeMoves({ groundAt: () => 0 }), a = pet(from[0], from[2], -from[1], Math.atan2(to[0] - from[0], from[1] - to[1]));
  moves.join(a, 'pishi'); return [moves, a];
};
const at3 = ([x, y, z]) => ({ x, y: z, z: -y });
const TREE_WAY = [TREE.foot, TREE.deck, ...world.catwalk.slice(1).map((p, i) => [...(TREE.shelves[i] || p).slice(0, 2), p[2]])];

test('up the cat tree and down it she goes in one flow: gathered as she lands, on her feet only on the deck, no paw dragged', () => {
  for (const [way, most] of [[TREE_WAY, 8], [[...TREE_WAY].reverse(), 9]]) {
    const [moves, a] = cat(way[0], way[1]), [to, ...next] = way.slice(1).map(at3), end = way.at(-1);
    let told = 0, t = 0, stood = 0, was = null, on = null; moves.jump(a, to, () => { told++; }, next);
    for (; !told && t < 30; t += 1 / 60) {
      moves.tick(a, 1 / 60);
      const j = a.m.jump, paws = a.m.paws.paws.map(p => ({ ...p }));
      if (!j && on) stood++;
      if (j && was) paws.forEach((p, i) => { if (p.down && was[i].down) assert.ok(Math.hypot(p.x - was[i].x, p.z - was[i].z) < 0.001, `paw ${i} dragged`); });
      on = j; was = paws;
    }
    assert.equal(told, 1); assert.equal(stood, 2, 'she stood about on a shelf'); assert.ok(t < most, `${t} s`);
    assert.ok(Math.hypot(a.pos.x - end[0], a.pos.z + end[1], a.pos.y - end[2]) < 1e-6); assert.equal(a.hop, null);
  }
});

test('where she has to turn between two jumps her hind paws step up close behind her front ones, and stand as always once she is there', () => {
  const [moves, a] = cat([0, 0, 0], [0, 0.4, 0.6]), always = -BUILD.pishi.stance[2][1]; let told = 0, turned = false, close = 9;
  const behind = () => Math.max(...a.m.paws.paws.slice(2).map(p => (a.pos.x - p.x) * Math.sin(a.facing) + (a.pos.z - p.z) * Math.cos(a.facing)));
  moves.jump(a, at3([0, 0.4, 0.6]), () => { told++; }, [at3([-0.5, 0.2, 1])]);
  for (let i = 0; !told && i < 900; i++) { moves.tick(a, 1 / 60); turned ||= a.m.mode === 'turn'; if (turned && !a.m.jump && !told) close = Math.min(close, behind()); }
  assert.equal(told, 1); assert.ok(close < always - 0.05, `${close} m behind her`); assert.ok(Math.abs(behind() - always) < 1e-6);
});

test('sent somewhere else in the middle of a flow, she lands first and goes there, and the old way is forgotten', () => {
  const [moves, a] = cat(TREE_WAY[1], TREE_WAY[2]), [to, ...next] = TREE_WAY.slice(2).map(at3); let old = 0, told = 0;
  moves.jump(a, to, () => { old++; }, next);
  for (let i = 0; i < 300 && !(a.m.jump?.t > a.m.jump?.plan.off + 0.05); i++) moves.tick(a, 1 / 60);
  moves.jump(a, at3(TREE_WAY[1]), () => { told++; });
  for (let i = 0; i < 600 && !told; i++) { const y = a.pos.y; moves.tick(a, 1 / 60); assert.ok(Math.abs(a.pos.y - y) < 0.12, 'she fell or flew'); }
  assert.equal(told, 1); assert.equal(old, 0); assert.ok(Math.abs(a.pos.y - TREE_WAY[1][2]) < 1e-6);
});

// The house's own jumps, both ways: each has a way through the air that meets nothing.
test('no jump in the house goes through a shelf, a wall or a deck', () => {
  const shelves = world.catwalk.slice(1).map((p, i) => [...(TREE.shelves[i] || p).slice(0, 2), p[2]]), up = [TREE.foot, TREE.deck, ...shelves];
  const window = world.points.cat_window, pairs = up.slice(1).map((p, i) => [up[i], p]);
  pairs.push([TREE.foot, TREE.seat], [[5.4, 13.9, 0], window], [SEATS.chair.step, SEATS.chair.seat], [SEATS.bench.reach, SEATS.bench.by], [SEATS.bench.by, SEATS.bench.seat], [PIANO.reach, PIANO.from], [PIANO.from, [PIANO.keys.x1 - 0.14, PIANO.keys.y, PIANO.keys.z]], [[PIANO.keys.x0 + 0.1, PIANO.keys.y, PIANO.keys.z], PIANO.to], [PIANO.to, PIANO.off], [PEN.from, PEN.sit], [PEN.brink, PEN.off]);
  const open = n => n === 'slider_slide' || n === 'secret_door', air = makeRoom(airBoxes(world.colliders), open), tight = [];
  for (const [from, to] of [...pairs, ...pairs.map(([a, b]) => [b, a])]) {
    const moves = makeMoves({ groundAt: () => 0, air }), a = pet(from[0], from[2], -from[1]); moves.join(a, 'pishi');
    moves.jump(a, { x: to[0], y: to[2], z: -to[1] });
    for (let i = 0; i < 400 && !a.m.jump; i++) moves.tick(a, 1 / 60);
    if (!a.m.jump?.clear) tight.push(`${from} to ${to}`);
  }
  assert.deepEqual(tight, []);
});

test('however hard she lands, her front legs bend and do not fold: her chest stays well over her paws', () => {
  for (const [kind, least] of [['pishi', 0.105], ['jessi', 0.09]]) {
    const build = BUILD[kind], o = { s: 0, y: 0, w: 0, pitch: 0, flex: 0 };
    for (const drop of [0, 0.3, 0.6, 1, 1.4]) {
      const plan = planJump(build, 0.8, -drop); let low = 9;
      for (let t = plan.on; t < plan.end; t += 1 / 120) { plan.at(t, o); low = Math.min(low, o.y + drop + build.high + build.chest * Math.sin(o.pitch)); }
      assert.ok(low > least, `${kind} from ${drop} m: her chest ${low.toFixed(3)} m over the floor`); assert.ok(low < build.high - 0.02, `${kind} from ${drop} m does not soak it up`);
    }
  }
});

test('her tail keeps above the floor she leaves until she stands on a higher one, and comes down with her to a lower one', () => {
  for (const [y0, y1] of [[0, 0.75], [0, 0], [0.87, 0]]) {
    const moves = makeMoves({ groundAt: () => 0 }), a = pet(0, y0, 0), at = `from ${y0} to ${y1}`; moves.join(a, 'pishi');
    let done = false, last = y0, jumped = 0;
    moves.jump(a, { x: 0, y: y1, z: 0.6 }, () => { done = true; });
    for (let i = 0; i < 400 && !done; i++) {
      moves.tick(a, DT); const j = a.m.jump; if (!j) continue;
      const floor = a.pos.y - a.m.below; jumped++;
      if (j.t < (y1 < y0 ? j.plan.off : j.plan.hind)) assert.ok(Math.abs(floor - y0) < 1e-9, at);
      if (y1 < y0 && j.t > j.plan.off && j.t < j.plan.on) assert.ok(floor <= a.pos.y + 1e-9 && floor <= last + 1e-9, at);
      assert.ok(floor > Math.min(y0, y1) - 1e-9 && floor < Math.max(y0, y1) + 1e-9, at); last = floor;
    }
    assert.ok(jumped > 60); for (let i = 0; i < 120; i++) moves.tick(a, DT); assert.ok(Math.abs(a.m.below) < 1e-3, at);
  }
});

test('down from an edge her front paws go over it, not through it', () => {
  for (const kind of ['pishi', 'jessi']) for (const [far, drop] of [[0.5, 0.45], [0.6, 0.45], [0.7, 0.87], [0.55, 1.24]]) {
    const build = BUILD[kind], plan = planJump(build, far, -drop), paw = { s: 0, y: 0 }; let low = 0;
    for (let t = 0; t < plan.on; t += 1 / 240) for (const i of [0, 1]) { plan.paw(i, t, paw); if (paw.s < build.stance[0][1] + 0.1) low = Math.min(low, paw.y); }
    assert.ok(low > -0.008, `${kind}, ${drop} m down: a front paw ${(low * -1000).toFixed(0)} mm under the edge she leaves`);
  }
});
