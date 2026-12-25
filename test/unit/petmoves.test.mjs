import { test } from 'node:test';
import assert from 'node:assert/strict';
import { smoothPath, speedOn, wrap } from '../../web/src/pure/petpath.js';
import { makePaws, footing, swingHeight, LANDS } from '../../web/src/pure/petstep.js';
import { BUILD, TREAD, gaitAt } from '../../web/src/pure/petgait.js';
import { makeRoom } from '../../web/src/pure/petclear.js';
import { makeMoves } from '../../web/src/petmoves.js';

const DT = 1 / 60, P = () => ({ x: 0, z: 0, th: 0, k: 0 });
// A pet as creatures.js keeps one: only what the moves read and write.
const pet = (x = 0, z = 0, facing = 0) => ({ pos: { x, y: 0, z }, facing, speed: 0.6, route: [], then: null, pending: null, hop: null, moving: false, onFloor: true, sitK: 0, sleepK: 0, pose: { bow: 0, beg: 0, paw: 0, roll: 0, groom: 0 } });
const flat = () => 0, MOST = 0.13;
// Fourteen treads up along +z from z = 1, as the house's stairs are.
const stairs = (x, z, feet) => { const n = Math.max(0, Math.min(14, Math.floor((z - 1) / TREAD) + 1)), y = n * 0.1875; return y > feet + 0.32 ? Math.floor((feet + 0.32) / 0.1875) * 0.1875 : y; };

// Runs her until she is told she has arrived, watching every frame: a paw that is down does not move at all, nothing
// jumps, and she never turns faster than an animal.
function run(a, moves, most = 3000) {
  const seen = { frames: 0, turn: 0, step: 0, slid: 0, ups: 0, bad: [] }, last = { x: a.pos.x, y: a.pos.y, z: a.pos.z, f: a.facing };
  let there = false, paws = a.m.paws.paws.map(p => ({ ...p }));
  const then = a.then; a.then = ok => { there = true; then?.(ok); };
  while (!there && seen.frames < most) {
    moves.tick(a, DT); seen.frames++;
    a.m.paws.paws.forEach((p, i) => { if (p.down && paws[i].down) seen.slid = Math.max(seen.slid, Math.hypot(p.x - paws[i].x, p.y - paws[i].y, p.z - paws[i].z)); if (!p.down && paws[i].down) seen.ups++; });
    paws = a.m.paws.paws.map(p => ({ ...p }));
    seen.turn = Math.max(seen.turn, Math.abs(wrap(a.facing - last.f)) / DT); seen.step = Math.max(seen.step, Math.hypot(a.pos.x - last.x, a.pos.y - last.y, a.pos.z - last.z));
    Object.assign(last, { x: a.pos.x, y: a.pos.y, z: a.pos.z, f: a.facing });
  }
  return { ...seen, there };
}

test('a route becomes one smooth way: it sets off as she faces, ends where it was going, and never bends tighter than she can', () => {
  const pts = [{ x: 0, z: 1 }, { x: 1, z: 1 }, { x: 1, z: 2.5 }], path = smoothPath(pts, { x: 0, z: 0, th: 0, k: 0 }, 0.3), s = P(), q = P();
  path.at(0, s); assert.ok(Math.hypot(s.x, s.z) < 1e-6 && Math.abs(s.th) < 0.05, JSON.stringify(s));
  path.at(path.length, s); assert.ok(Math.hypot(s.x - 1, s.z - 2.5) < 0.01, JSON.stringify(s));
  for (let d = 0.01; d < path.length; d += 0.01) {
    path.at(d - 0.01, s); path.at(d, q);
    assert.ok(Math.abs(Math.hypot(q.x - s.x, q.z - s.z) - 0.01) < 0.002, `a gap at ${d}`);
    assert.ok(Math.abs(wrap(q.th - s.th)) < 0.01 / 0.12, `a kink at ${d}: ${wrap(q.th - s.th)}`);
  }
});

// Regression: called to my hand half a metre away, Pishi now and then walked a whole circle first, two metres of it: she
// had passed her place by a finger's breadth. That is rare, so the ways lie close together here.
test('on a short way she never walks a whole circle: a tighter turn, or a turn on the spot', () => {
  const a = P(), b = P();
  let none = 0, all = 0;
  for (const r of [0.28, 0.32, 0.36]) for (let d = 0.2; d < 0.6; d += 0.01) for (let th = 0; th <= 3.1; th += 0.02) {
    const path = [1, 0.7, 0.45, 0.3].map(f => () => smoothPath([{ x: 0, z: d }], { x: 0, z: 0, th, k: 0 }, Math.max(0.12, r * f))).reduce((got, make) => got || make(), null);
    all++;
    if (!path) { none++; continue; }
    let turned = 0;
    for (let s = 0.02; s <= path.length; s += 0.02) { path.at(s - 0.02, a); path.at(s, b); turned += Math.abs(b.th - a.th); }
    assert.ok(turned < th + Math.PI, `${d.toFixed(2)} m, turned ${th.toFixed(2)}: ${turned.toFixed(1)} rad on ${path.length.toFixed(2)} m`);
  }
  assert.ok(none < all * 0.03, `${none} of ${all} ways need a turn on the spot`);
});
test('speed falls into a bend and to nothing at the end, and climbs again no faster than it could brake', () => {
  const path = smoothPath([{ x: 0, z: 1 }, { x: 1, z: 1 }], { x: 0, z: 0, th: 0, k: 0 }, 0.2), v = speedOn(path, 2, 2, 1.5), s = {};
  let bend = 0, k = 0; for (let d = 0; d < path.length; d += 0.02) { path.at(d, s); if (Math.abs(s.k) > k) { k = Math.abs(s.k); bend = d; } }
  assert.ok(k > 3 && v(bend) <= Math.sqrt(2 / k) + 0.05, `${k} ${v(bend)}`);
  assert.ok(v(path.length) < 0.05);
});

test('a paw is lifted before a stair\'s edge and let down only past it', () => {
  assert.ok(swingHeight(0.5, 0.4, 0, 0.19, 0.55, 0.03) > 0.185);
  assert.ok(swingHeight(0.4, 0.5, 0.19, 0, 0.5, 0.03) > 0.185);
  assert.ok(Math.abs(swingHeight(1, 1, 0, 0.19, 0.5, 0.03) - 0.19) < 1e-6 && Math.abs(swingHeight(1, 1, 0.19, 0, 0.5, 0.03)) < 1e-6);
});

test('a paw that would stand over a tread\'s edge is moved onto the tread, her toes clear of the next one up', () => {
  const floor = d => Math.floor(d / 0.24) * 0.19;
  for (let d = 0; d < 1; d += 0.013) { const t = footing(floor, d); assert.ok(floor(t - 0.035) === floor(t) && floor(t + 0.055) === floor(t), `${d} to ${t}`); assert.ok(Math.abs(t - d) < 0.065); }
});

test('going down, a paw is set where her heel clears the step behind it', () => {
  const down = d => -Math.floor(d / 0.24) * 0.19;
  for (let d = 0; d < 1; d += 0.013) { const t = footing(down, d, 0.09); assert.ok(down(t - 0.09) === down(t) && down(t + 0.035) === down(t), `${d} to ${t}`); assert.ok(Math.abs(t - d) <= 0.12 + 1e-9); }
});

test('a paw that passes two steps in one stride is over both of them in time', () => {
  for (const up of [1, -1]) {
    const floor = (x, z) => (z < 0.05 ? 0 : z < 0.3 ? 0.15 : 0.3), from = up > 0 ? 0 : 0.42, to = 0.42 - from, y = z => floor(0, z), paws = makePaws();
    let ahead = 0;
    const home = (i, t, h) => Object.assign(h, { x: 0, z: from + (to - from) * ahead, y: y(from + (to - from) * ahead), yaw: 0 });
    paws.set((i, h) => home(i, 0, h)); ahead = 1;
    for (let n = 0; n < 200; n++) {
      paws.step(1 / 240, { rate: 2, beta: 0.5, lands: [0.5, 1, 0, 0.5], lift: 0.03, reach: 1, eps: 0.012, lag: [1, 1], floor }, home);
      for (const p of paws.paws) assert.ok(p.y > y(p.z) - 1e-6, `${up > 0 ? 'up' : 'down'}: ${y(p.z) - p.y} m in the step at ${p.z}`);
    }
    for (const p of paws.paws) assert.ok(p.down && Math.abs(p.z - to) < 1e-6);
  }
});

test('sent back the way she came where there is no room for a bend, she stops and steps round before she goes', () => {
  for (const kind of ['pishi', 'jessi']) {
    const corridor = (x, z, y, r) => Math.abs(x) + r < 0.2, moves = makeMoves({ groundAt: flat, room: corridor }), a = pet(0, 0, 0); moves.join(a, kind);
    a.route = [{ x: 0, z: 3 }]; for (let i = 0; i < 150; i++) moves.tick(a, DT);
    assert.ok(a.m.v > 0.4 && a.pos.z > 0.8, `she is on her way: ${a.m.v}`);
    a.route = [{ x: 0, z: -1 }]; const seen = run(a, moves);
    assert.ok(seen.turn < 4, `${kind} turns at ${seen.turn.toFixed(1)} rad/s`); assert.ok(Math.abs(a.pos.z + 1) < 0.02 && Math.abs(a.pos.x) < 0.02);
  }
});
test('standing still, no paw moves; walking, each lands once a stride', () => {
  const paws = makePaws(), g = gaitAt(BUILD.pishi, 0.6, [0, 0, 0]);
  let x = 0; const home = (i, t, h) => { h.x = 0; h.z = x + 0.6 * t; h.y = 0; h.yaw = 0; return h; };
  paws.set((i, h) => home(i, 0, h));
  const landed = [0, 0, 0, 0], strides = 4;
  for (let t = 0; t < strides / g.rate; t += DT) { x += 0.6 * DT; paws.step(DT, g, home); paws.paws.forEach((p, i) => { landed[i] += p.landed; }); }
  assert.ok(landed.every(n => n >= strides - 1 && n <= strides + 2), String(landed));
  for (const n in LANDS) assert.equal(LANDS[n].length, 4);
});
test('two frames in the same moment leave a paw in the air where it is, and she walks on', () => {
  const paws = makePaws(), g = gaitAt(BUILD.pishi, 0.6, [0, 0, 0]);
  let x = 0; const home = (i, t, h) => { h.x = 0; h.z = x + 0.6 * t; h.y = 0; h.yaw = 0; return h; };
  paws.set((i, h) => home(i, 0, h));
  for (let n = 0; n < 200; n++) { x += 0.6 * DT; paws.step(DT, g, home); const was = paws.paws.map(p => p.z); paws.step(0, g, home); paws.paws.forEach((p, i) => assert.equal(p.z, was[i])); }
  assert.ok(paws.paws.every(p => Math.abs(p.z - x) < 0.3), String(paws.paws.map(p => p.z)));
});

for (const [kind, speed] of [['pishi', 2.8], ['jessi', 2.6], ['jessi', 1.4]]) for (const fps of [144, 60, 30, 20]) test(`${kind} at ${speed} m/s and ${fps} frames a second: from the first step to the last each paw is set down and picked up near its place`, () => {
  let back = 0, ahead = 0, leap = 0;
  for (let k = 0; k < 14; k++) {
    const moves = makeMoves({ groundAt: flat }), a = pet(), L = 2 + k * 0.21; moves.join(a, kind); a.speed = speed;
    a.route = [{ x: 0.3 * (k % 4), z: L / 2 }, { x: 0.7 * (k % 3), z: L }];
    let was = a.m.paws.paws.map(p => ({ ...p }));
    for (let i = 0; a.route.length && i < 9 * fps; i++) {
      moves.tick(a, 1 / fps);
      a.m.paws.paws.forEach((p, j) => {
        const d = (p.x - a.pos.x) * Math.sin(a.facing) + (p.z - a.pos.z) * Math.cos(a.facing) - BUILD[kind].stance[j][1];
        if (p.down) { back = Math.max(back, -d); ahead = Math.max(ahead, d); }
        leap = Math.max(leap, Math.hypot(p.x - was[j].x, p.z - was[j].z) * fps);
      });
      was = a.m.paws.paws.map(p => ({ ...p }));
    }
    assert.equal(a.route.length, 0, `never got there: ${k}`);
  }
  assert.ok(back < MOST && ahead < MOST, `${back} m behind, ${ahead} m ahead`); assert.ok(leap < speed * 4.5 + 2, `a paw at ${leap} m/s`);
});

for (const kind of ['pishi', 'jessi']) {
  const make = (groundAt, room, ...at) => { const moves = makeMoves({ groundAt, room }), a = pet(...at); moves.join(a, kind); return { a, moves }; };

  test(`${kind}: she walks a route in a curve, never spinning, her paws locked to the floor`, () => {
    const { a, moves } = make(flat);
    a.route = [{ x: 0, z: 1 }, { x: 1.2, z: 1 }, { x: 1.2, z: -0.5 }];
    const r = run(a, moves);
    assert.ok(r.there && Math.hypot(a.pos.x - 1.2, a.pos.z + 0.5) < 0.02, JSON.stringify([r, a.pos]));
    assert.equal(r.slid, 0); assert.ok(r.turn < 3.5, `${r.turn} rad/s`); assert.ok(r.step < 0.02, `${r.step} m in a frame`);
    for (let i = 0; i < 60; i++) moves.tick(a, DT);
    assert.equal(a.moving, false);
  });

  test(`${kind}: called back halfway up the stairs, she goes on her new way`, () => {
    const { a, moves } = make(stairs, undefined, 0, 0.3, 0);
    a.route = [{ x: 0, z: 5.2 }];
    for (let i = 0; i < 200; i++) moves.tick(a, DT);
    assert.ok(a.m.onStairs > 0.5 && a.pos.y > 0.1);
    a.pos.x = 0; a.pos.y = 0; a.pos.z = -3; a.route = [{ x: 0, z: -4 }];
    const r = run(a, moves);
    assert.ok(r.there && Math.abs(a.pos.z + 4) < 0.02);
  });

  test(`${kind}: told to go behind her, she steps round first`, () => {
    const { a, moves } = make(flat);
    a.route = [{ x: 0, z: -1.5 }];
    const r = run(a, moves);
    assert.ok(r.there && r.turn < 3.5 && r.slid === 0, JSON.stringify(r));
    assert.ok(r.frames > 60 && r.frames < 400);
  });

  test(`${kind}: turning where she stands is made of steps, and tells when it is done`, () => {
    const { a, moves } = make(flat);
    let faced = 0, ups = 0, turn = 0, f = a.facing, was = a.m.paws.paws.map(p => p.down);
    moves.face(a, 2.8, () => { faced++; });
    for (let i = 0; i < 240; i++) { moves.tick(a, DT); a.m.paws.paws.forEach((p, j) => { if (was[j] && !p.down) ups++; }); was = a.m.paws.paws.map(p => p.down); turn = Math.max(turn, Math.abs(wrap(a.facing - f)) / DT); f = a.facing; }
    assert.equal(faced, 1); assert.ok(Math.abs(wrap(a.facing - 2.8)) < 0.08, String(a.facing));
    assert.ok(ups >= 6, `${ups} steps`); assert.ok(turn < 3.5, `${turn} rad/s`);
    assert.ok(Math.hypot(a.pos.x, a.pos.z) < 0.15);
  });

  test(`${kind}: up and down the stairs every paw stands on a tread, clear of its edge`, () => {
    for (const [from, to, th, y] of [[0.3, 5.2, 0, 0], [5.2, 0.3, Math.PI, 14 * 0.1875]]) {
      const { a, moves } = make(stairs, undefined, 0, from, th);
      a.pos.y = y; moves.stand(a);
      a.route = [{ x: 0, z: to }];
      let near = 1, low = 0; const tick = moves.tick;
      const r = run(a, { tick(b, dt) { tick(b, dt); for (const p of b.m.paws.paws) if (p.landed && p.z > 1.1 && p.z < 4.1) { const d = (((p.z - 1) % TREAD) + TREAD) % TREAD; near = Math.min(near, d, TREAD - d); low = Math.max(low, Math.abs(p.y - stairs(0, p.z, p.y + 0.02))); } } });
      assert.ok(r.there && r.slid === 0, JSON.stringify(r)); assert.ok(Math.abs(a.pos.y - (th ? 0 : 14 * 0.1875)) < 0.02, String(a.pos.y));
      assert.ok(near > 0.02, `${near} m from an edge`); assert.ok(low < 1e-6);
    }
  });

  test(`${kind}: she sits only once she is done walking, and gets up before she goes`, () => {
    const { a, moves } = make(flat);
    moves.rest(a, 'sit'); a.route = [{ x: 0, z: 0.8 }];
    for (let i = 0; i < 40; i++) { moves.tick(a, DT); assert.ok(a.sitK < 0.05); }
    for (let i = 0; i < 400; i++) moves.tick(a, DT);
    assert.ok(a.sitK > 0.95);
    const z = a.pos.z; a.route = [{ x: 0, z: 2 }];
    for (let i = 0; i < 300; i++) { moves.tick(a, DT); if (a.sitK > 0.2 && a.route.length) assert.ok(Math.abs(a.pos.z - z) < 0.01, 'slid along sitting'); }
    assert.ok(a.pos.z > z + 0.5);
  });
}

test('room reads the house\'s boxes in the page\'s axes, and not what is under her feet or over her head', () => {
  const room = makeRoom([{ name: 'box', min: [1, 2, 0], max: [2, 3, 0.5] }, { name: 'rug', min: [0, 0, 0], max: [1, 1, 0.03] }, { name: 'shelf', min: [0, 0, 1], max: [1, 1, 1.1] }, { name: 'door', min: [4, 0, 0], max: [5, 1, 2] }], n => n === 'door');
  assert.equal(room(1.5, -2.5, 0, 0.1), false); assert.equal(room(0.95, -2.5, 0, 0.1), false); assert.equal(room(0.8, -2.5, 0, 0.1), true);
  assert.equal(room(1.5, -2.5, 0.5, 0.1), true); assert.equal(room(0.5, -0.5, 0, 0.1), true); assert.equal(room(4.5, -0.5, 0, 0.1), true);
});

test('a clip waits for her to stop and settle, runs on its own clock, passes its marks and tells when it ends', () => {
  const moves = makeMoves({ groundAt: flat }), a = pet(), log = [];
  moves.join(a, 'jessi'); a.m.clips = { beg: { frames: 60, at: 'sit' } };
  a.route = [{ x: 0, z: 0.5 }]; run(a, moves);
  moves.play(a, 'beg', { marks: { 1: () => log.push('mark') }, then: () => log.push('end') });
  let started = 0, t = 0;
  for (; t < 8 && log.length < 2; t += DT) { moves.tick(a, DT); if (!started && a.m.clip.t > 0) { started = t; assert.ok(a.sitK > 0.9, 'played before she sat'); } }
  assert.deepEqual(log, ['mark', 'end']); assert.ok(Math.abs(t - started - 2) < 0.06, String(t - started));
  moves.play(a, 'beg', { then: () => log.push('never') }); for (let i = 0; i < 30; i++) moves.tick(a, DT);
  a.route = [{ x: 0, z: 2 }]; const before = a.pos.z; for (let i = 0; i < 240; i++) moves.tick(a, DT);
  assert.equal(log.length, 2); assert.ok(a.pos.z > before + 0.3 && a.m.clip === null);
});

test('bent as far round as she goes when her chest has made its turn, her hips still come after it and she is done', () => {
  for (let k = 0; k < 20; k++) {
    const moves = makeMoves({ groundAt: flat }), a = pet(0, 0, -24); moves.join(a, 'jessi'); a.m.hips = -24.021 + k * 0.01; a.m.chest = a.m.hips - 0.6; a.facing = a.m.hips - 0.3;
    let done = false; moves.face(a, a.m.chest, () => { done = true; }); for (let i = 0; i < 180 && !done; i++) moves.tick(a, DT);
    assert.ok(done, `${k}: she stands at ${a.facing} for good`);
  }
});

for (const [kind, speed] of [['pishi', 2.8], ['jessi', 1.4], ['jessi', 2.6]]) for (const tread of [0.3, 9]) test(`${kind} at ${speed} m/s: up ${tread > 1 ? 'one step' : 'three steps'}, no paw is left on the step below once its leg has run out`, () => {
  const steps = (x, z) => (z < 1.5 ? 0 : Math.min(3, 1 + Math.floor((z - 1.5) / tread)) * 0.15), b = BUILD[kind]; let most = 0;
  for (let k = 0; k < 10; k++) {
    const moves = makeMoves({ groundAt: steps }), a = pet(0, 0.05 * k); moves.join(a, kind); a.speed = speed; a.route = [{ x: 0, z: 3.4 }];
    for (let i = 0; a.route.length && i < 900; i++) {
      moves.tick(a, 1 / 60);
      const m = a.m; if (m.mode !== 'walk' || !m.steep) continue;
      m.paws.paws.forEach((p, j) => {
        const back = a.pos.z - p.z + b.stance[j][1], high = b.high + (j < 2 ? m.chestY : m.hipsY) - p.y;
        if (p.down && back > 0) most = Math.max(most, Math.hypot(back, high) - b.reach[1][j < 2 ? 0 : 1]);
      });
    }
    assert.equal(a.route.length, 0);
  }
  assert.ok(most < 0.09, `a leg ${most} m longer than it is`);
});

for (const kind of ['pishi', 'jessi']) test(`${kind}: coming up to a step, up or down and from any distance, her hind paws stay under her: she neither crouches nor stretches before it`, () => {
  const b = BUILD[kind];
  for (const [deep, high] of [[0.24, 0.1875], [0.3, 0.15], [0.25, 0.15]]) for (const dir of [1, -1]) for (let k = 0; k < 24; k++) {
    const steps = (x, z) => (z < 2 ? 1 : 1 + dir * Math.min(4, 1 + Math.floor((z - 2) / deep)) * high), moves = makeMoves({ groundAt: steps }), a = pet(0, 1.55 - 0.05 * k);
    a.pos.y = 1; moves.join(a, kind); a.speed = 0.6; a.route = [{ x: 0, z: 4.2 }];
    for (let i = 0; a.pos.z < 1.75; i++) {
      assert.ok(i < 400); moves.tick(a, DT);
      for (const j of [2, 3]) { const off = Math.abs(a.m.paws.paws[j].z - a.pos.z + b.hips); assert.ok(off < 0.142, `${dir > 0 ? 'up' : 'down'} ${high} m from ${(0.45 + 0.05 * k).toFixed(2)} m off: hind paw ${j} is ${off} m from its hip, ${(2 - a.pos.z).toFixed(2)} m before the step`); }
    }
  }
});

// The house's stairs, the pit's and the studio's: [how deep, how high, how many].
for (const kind of ['pishi', 'jessi']) for (const [deep, high, n] of [[0.24, 0.1875, 14], [0.3, 0.15, 3], [0.25, 0.15, 2]]) test(`${kind}: up and down ${n} steps of ${deep} by ${high} m no paw goes through one, each stands clear of the edges, none snaps up or drops, and no leg is left behind`, () => {
  const steps = (x, z) => Math.max(0, Math.min(n, Math.floor((z - 1.5) / deep) + 1)) * high, end = 1.5 + n * deep + 1.7, b = BUILD[kind];
  for (const speed of [0.62, 1.4]) for (const dir of [1, -1]) for (let k = 0; k < 16; k++) {
    const moves = makeMoves({ groundAt: steps }), z = dir > 0 ? 0.03 * k : end - 0.03 * k, a = pet(0, z, dir > 0 ? 0 : Math.PI), at = `${speed} m/s ${dir > 0 ? 'up' : 'down'} from ${z}`;
    a.pos.y = steps(0, z); moves.join(a, kind); a.speed = speed; a.route = [{ x: 0, z: dir > 0 ? end : 0 }];
    let was = a.m.paws.paws.map(p => p.y);
    for (let i = 0; a.route.length && i < 2400; i++) {
      moves.tick(a, DT);
      const now = a.m.paws.paws.map(p => p.y), quick = Math.max(...now.map((y, j) => Math.abs(y - was[j]))) / DT, y0 = was; was = now;
      assert.ok(quick < 6.5 && Math.max(...now.map((y, j) => y0[j] - y)) / DT < 2.81, `${at}: a paw goes up or down at ${quick} m/s`);
      a.m.paws.paws.forEach((p, j) => {
        assert.ok(p.y > steps(0, p.z) - 0.002, `${at}: paw ${j} is ${steps(0, p.z) - p.y} m in a step`);
        const back = (a.pos.z - p.z) * dir + (j < 2 ? b.chest : -b.hips);
        if (p.down && back > 0) { const long = Math.hypot(back, b.high + (j < 2 ? a.m.chestY : a.m.hipsY) - p.y) - b.reach[1][j < 2 ? 0 : 1]; assert.ok(long < 0.03, `${at}: leg ${j} is ${long} m longer than it is`); }
        if (p.landed && p.z > 1.45 && p.z < 1.55 + (n - 1) * deep) { const e = (((p.z - 1.5) % deep) + deep) % deep; assert.ok(Math.min(e, deep - e) > 0.03, `${at}: paw ${j} ${Math.min(e, deep - e)} m from an edge`); }
      });
    }
    assert.equal(a.route.length, 0);
  }
});

const player = clips => {
  const moves = makeMoves({ groundAt: flat }), a = pet(); moves.join(a, 'jessi'); a.m.clips = clips;
  return [moves, a, s => { for (let i = 0; i < Math.round(s * 60); i++) moves.tick(a, 1 / 60); }];
};

test('a held clip goes round in its middle for as long as it is asked to, or until it is let go, then plays on to its end', () => {
  const clips = { beg: { frames: 90, at: 'stand', to: 'stand', hold: [1, 2] } };
  for (const [last, letGo, ends] of [[4, 0, 6], [0, 0, 3], [99, 2.5, 3.5]]) {
    const [moves, a, run] = player(clips); let t = 0, told = 0, most = 0, marks = 0; run(0.2);
    moves.play(a, 'beg', { last, then: () => { told = t; }, marks: { 1.5: () => { marks++; } } });
    for (; !told && t < 20; t += 1 / 60) { if (letGo && t > letGo) moves.finish(a); run(1 / 60); if (a.m.clip && !letGo && t < 1 + last) most = Math.max(most, a.m.clip.t); }
    assert.ok(told && Math.abs(told - ends) < 1.05 && told >= ends - 0.1, `${last} s asked, over at ${told}`); assert.equal(marks, 1);
    if (last === 4) assert.ok(most < 2.02, `out of its middle at ${most}`);
  }
});

test('a clip laid over what she does ends nothing, keeps its own time in the air too, and two of them do not cut each other off', () => {
  const [moves, a, run] = player({ bark: { frames: 45, over: true }, tilt: { frames: 60, over: true } }); let barked = 0, tilted = 0;
  a.route = [{ x: 0, z: 3 }]; run(0.5); moves.play(a, 'tilt', { then: () => { tilted++; } }); run(0.3); moves.play(a, 'bark', { then: () => { barked++; } }); run(0.3);
  assert.equal(a.m.mode, 'walk'); assert.equal(a.m.clip, null); assert.deepEqual(a.m.overs.map(o => [o.name, o.w]), [['tilt', 1], ['bark', 1]]);
  moves.jump(a, { x: a.pos.x, y: 0.4, z: a.pos.z + 0.6 }); run(2); assert.equal(barked, 1); assert.equal(tilted, 1); assert.equal(a.m.overs.length, 0);
});

test('a clip that takes her from standing to sitting, and one that leaves her beside where she began', () => {
  const [moves, a, run] = player({ down: { frames: 45, at: 'stand', to: 'sit' }, roll: { frames: 45, at: 'stand', to: 'stand', ends: [0.3, 0.1] } });
  a.facing = Math.PI / 2; moves.stand(a); run(0.2); moves.play(a, 'roll'); run(1.4); assert.ok(Math.hypot(a.pos.x, a.pos.z) < 1e-6); run(0.4);
  assert.ok(Math.hypot(a.pos.x - 0.1, a.pos.z + 0.3) < 1e-6, `at ${a.pos.x}, ${a.pos.z}`); assert.ok(a.m.paws.paws.every(p => Math.hypot(p.x - a.pos.x, p.z - a.pos.z) < 0.2));
  let sat = 0; moves.play(a, 'down', { then: () => { sat = a.sitK; moves.rest(a, 'sit'); } }); run(0.1); assert.ok(a.sitK < 0.01); run(1.6); assert.ok(sat > 0.95, `sat only ${sat}`); run(1); assert.ok(a.sitK > 0.95);
});

test('a clip that ends with her curled up has her awake until just before its end, and asleep as it ends', () => {
  const [moves, a, run] = player({ nest: { frames: 162, at: 'stand', to: 'curl' } }), slept = []; let end = 0;
  run(0.2); moves.play(a, 'nest', { then: () => { end = a.sleepK; moves.rest(a, 'curl'); } });
  for (let i = 0; i < 55; i++) { run(0.1); if (a.m.clip) slept.push(a.sleepK); }
  assert.ok(slept.length > 45 && slept.slice(0, -5).every(k => k === 0), slept.join()); assert.ok(end > 0.99, `asleep only ${end}`); assert.equal(a.sleepK, 1);
});

test('a jump out of a crouch has her paws from its first moment, and off her back she rolls up first', () => {
  const go = pose => {
    const moves = makeMoves({ groundAt: flat }), a = pet(); moves.join(a, 'pishi'); a.want = { roll: 1 }; Object.assign(a.pose, pose); a.m.stepping = false;
    moves.jump(a, { x: 0, y: 0.3, z: 0.6 }); let t = 0;
    for (; !a.m.jump && t < 3; t += 1 / 60) { a.pose.roll = Math.max(0, a.pose.roll - (a.want.roll ? 0 : 3) / 60); moves.tick(a, 1 / 60); }
    return [a, t];
  };
  const [bow, t0] = go({ bow: 1 }), [back, t1] = go({ roll: 1 });
  assert.ok(bow.m.jump && t0 < 0.1 && bow.m.stepping); assert.ok(back.m.jump && back.pose.roll < 0.1 && t1 > 0.25, `off her back at ${t1.toFixed(2)} s`);
});

test('to sleep she lies down and then curls up, to go she gets up the same way, and each way runs from one held pose to the next', () => {
  const clips = { stand_lie: { frames: 39 }, lie_curl: { frames: 67 }, curl_lie: { frames: 58 }, lie_stand: { frames: 31 } };
  const [moves, a, run] = player(clips), seen = []; let down = 0;
  const watch = s => { for (let i = 0; i < Math.round(s * 60); i++) { moves.tick(a, 1 / 60); const n = a.m.way?.name; if (n && seen[seen.length - 1] !== n) seen.push(n); assert.ok(Math.abs(a.m.down - down) < 0.2); down = a.m.down; } };
  run(0.1); moves.rest(a, 'curl'); watch(4); assert.deepEqual(seen, ['stand_lie', 'lie_curl']); assert.equal(a.m.pose, 'curl'); assert.equal(a.sleepK, 1); assert.equal(a.m.stepping, false);
  moves.rest(a, 'stand'); a.route = [{ x: 0, z: 1 }]; let z = 0;
  for (let i = 0; i < 600 && a.route.length; i++) { moves.tick(a, 1 / 60); const w = a.m.way; if (w) { assert.equal(a.pos.z, 0, 'off before she was up'); z = Math.max(z, w.t / w.len); } }
  assert.ok(Math.abs(a.pos.z - 1) < 0.02); assert.ok(z > 0.7);
});

test('halfway down she changes her mind: back up the way she came, never a jump in it', () => {
  const [moves, a, run] = player({ stand_sit: { frames: 31 }, sit_stand: { frames: 31 } }); run(0.1);
  moves.rest(a, 'sit'); run(0.5); const t = a.m.way.t; assert.ok(t > 0.3 && a.sitK > 0.1 && a.sitK < 0.9);
  moves.rest(a, 'stand'); let last = a.sitK;
  for (let i = 0; i < 90; i++) { moves.tick(a, 1 / 60); assert.ok(Math.abs(a.sitK - last) < 0.04); assert.ok(!a.m.way || a.m.way.name === 'stand_sit'); last = a.sitK; }
  assert.equal(a.m.pose, 'stand'); assert.equal(a.sitK, 0); assert.equal(a.m.stepping, true);
});

// Whoever else is about, and how near anyone's side came to hers.
const among = (kind, speed, others, room) => {
  const moves = makeMoves({ groundAt: flat, room, others: () => others }), a = pet(); moves.join(a, kind); a.speed = speed;
  const b = a.m.build, seen = { near: 9 };
  const go = (secs, stop = () => false) => {
    for (let i = 0; i < secs * 60 && !stop(); i++) {
      for (const o of others) { o.x += o.vx / 60; o.z += o.vz / 60; }
      moves.tick(a, 1 / 60);
      for (const o of others) for (const d of [-b.hips, 0, b.chest]) seen.near = Math.min(seen.near, Math.hypot(a.pos.x + Math.sin(a.facing) * d - o.x, a.pos.z + Math.cos(a.facing) * d - o.z) - b.wide - o.r);
    }
    return seen.near;
  };
  return { a, moves, go };
};
const me = (x, z, vx, vz) => ({ x, y: 0, z, vx, vz, r: 0.2 });

for (const kind of ['pishi', 'jessi']) for (const speed of [0.65, 1.4, 2.4]) test(`${kind} at ${speed} m/s goes round me standing, lets me cross and keeps off me head on, and gets where she was going`, () => {
  for (const o of [me(0.05, 2, 0, 0), me(-2.8 / speed, 2, 1.4, 0), me(0, 5, 0, -1.4)]) {
    const { a, go } = among(kind, speed, [o]); let there = null;
    a.route = [{ x: 0, z: 4 }]; a.then = ok => { there = ok; };
    assert.ok(go(12, () => there !== null) > 0.03, `${JSON.stringify(o)}: nearest ${go(0)} m`);
    assert.equal(there, true); assert.ok(Math.hypot(a.pos.x, a.pos.z - 4) < 0.03);
  }
});

test('gone round me on a way that winds back, she keeps to the rest of it and never cuts through the furniture it winds round', () => {
  for (const kind of ['pishi', 'jessi']) {
    const sofa = (x, z, y, r) => x + r < 2.25 || z - r > 3.2 || z + r < 0.8, { a, go } = among(kind, 0.7, [me(0.05, 2, 0, 0)], sofa); let there = null, inside = 0;
    a.route = [{ x: 0, z: 3.6 }, { x: 2, z: 3.6 }, { x: 2, z: 1 }, { x: 3, z: -1 }]; a.then = ok => { there = ok; };
    assert.ok(go(40, () => { inside += !sofa(a.pos.x, a.pos.z, 0, 0); return there !== null; }) > 0.03); assert.equal(there, true); assert.equal(inside, 0);
  }
});

test('where there is no way round she waits short of me and goes on when I do; if I never do, she says she could not', () => {
  const hall = (x, z, y, r) => Math.abs(x) + r < 0.45;
  const first = me(0, 2, 0, 0), { a, go } = among('pishi', 0.7, [first], hall); let there = null;
  a.route = [{ x: 0, z: 4 }]; a.then = ok => { there = ok; };
  go(4); assert.ok(a.m.wait && a.pos.z > 1.2 && a.pos.z < 1.6, String(a.pos.z)); assert.equal(a.m.stepping, true);
  first.vz = 1; assert.ok(go(9) > 0.03); assert.equal(there, true);
  const b = among('jessi', 0.7, [me(0, 2, 0, 0)], hall); let told = null; b.a.route = [{ x: 0, z: 4 }]; b.a.then = ok => { told = ok; };
  b.go(13); assert.equal(told, false); assert.equal(b.a.route.length, 0); assert.ok(b.a.pos.z < 1.7);
});

test('about to be walked into she steps out of the way; walked up to and stopped by, she stays', () => {
  const on = me(0, -2, 0, 1.4), { a, go } = among('pishi', 0.6, [on]); a.facing = 1.2; go(4); assert.ok(Math.abs(a.pos.x) > 0.3, String(a.pos.x));
  const kind = me(0, -2, 0, 1.2), b = among('pishi', 0.6, [kind]); b.go(0.8); kind.vz = 0; b.go(2); assert.ok(Math.hypot(b.a.pos.x, b.a.pos.z) < 0.01);
  const up = among('pishi', 0.6, [me(0, -2, 0, 1.4)]); up.a.m.wait = null; up.a.touch = true; up.go(3); assert.ok(Math.hypot(up.a.pos.x, up.a.pos.z) < 0.01);
});

// Failed while her way round me, or her waiting for me, was no longer taken for her way out of mine.
test('up from where she sat and out of my way, a clip or a turn still to do, and I step before her again: she does it all the same', () => {
  const lost = [];
  for (const kind of ['pishi', 'jessi']) for (const what of ['clip', 'turn']) for (const [ahead, v] of [[0, 0], [0.5, 0.5], [0.8, 1], [1.2, 1.4]]) {
    const o = me(0, -9, 0, 0), { a, moves, go } = among(kind, 0.6, [o]), told = { then: () => { done = true; } }; let done = false; a.facing = 0.4; a.m.clips = { stretch: { frames: 30, at: 'stand' } };
    moves.rest(a, 'sit'); go(2); Object.assign(o, { z: -1.6, vz: 1.4 });
    go(3, () => a.route.length); if (what === 'clip') moves.play(a, 'stretch', told); else moves.face(a, a.facing + 1.2, told.then);
    go(3, () => a.m.mode === 'walk' && a.m.v > 0.15); assert.equal(a.route.length, 1);
    const [to] = a.route, l = Math.hypot(to.x - a.pos.x, to.z - a.pos.z), ux = (to.x - a.pos.x) / l, uz = (to.z - a.pos.z) / l;
    Object.assign(o, { x: to.x + ux * ahead, z: to.z + uz * ahead, vx: -ux * v, vz: -uz * v });
    go(1.5, () => done); o.vx = o.vz = 0; o.x += 9; go(12, () => done);
    if (!done) lost.push(`${kind} ${what} ${ahead} ${v}`);
  }
  assert.deepEqual(lost, []);
});

test('Pishi and Jessi pass each other, head on and across', () => {
  for (const [from, to] of [[[0, 4, Math.PI], [0, 0]], [[-2, 2, Math.PI / 2], [2, 2]]]) {
    const moves = makeMoves({ groundAt: flat }), a = pet(), b = pet(...from); moves.join(a, 'pishi'); moves.join(b, 'jessi'); a.speed = b.speed = 0.7;
    let there = 0, near = 9; a.route = [{ x: 0, z: 4 }]; b.route = [{ x: to[0], z: to[1] }]; a.then = b.then = ok => { there += ok; };
    for (let i = 0; i < 1000 && there < 2; i++) { moves.tick(a, 1 / 60); moves.tick(b, 1 / 60); for (const p of [-0.13, 0, 0.09]) for (const q of [-0.12, 0, 0.08]) near = Math.min(near, Math.hypot(a.pos.x + Math.sin(a.facing) * p - b.pos.x - Math.sin(b.facing) * q, a.pos.z + Math.cos(a.facing) * p - b.pos.z - Math.cos(b.facing) * q) - 0.18); }
    assert.equal(there, 2); assert.ok(near > 0.03, String(near));
  }
});

test('with a wall behind her Pishi swings her tail to the free side; in the open it trails', () => {
  const moves = makeMoves({ groundAt: flat, room: (x, z, y, r) => z - r > -0.34 }), a = pet(); moves.join(a, 'pishi');
  for (let i = 0; i < 90; i++) moves.tick(a, 1 / 60);
  assert.ok(Math.abs(a.m.tail) > 0.7, String(a.m.tail)); a.pos.z = 1; for (let i = 0; i < 90; i++) moves.tick(a, 1 / 60); assert.ok(Math.abs(a.m.tail) < 0.05);
});

test('up on something that carries her each paw comes down on its place there; she rides along, and springs off only once it stands still', () => {
  const moves = makeMoves({ groundAt: flat }), a = pet(), top = { x: 0, y: 0.3, z: 0.5, still: false };
  moves.join(a, 'pishi');
  const at = [[0.03, 0.05], [-0.03, 0.05], [0.03, -0.04], [-0.03, -0.04]], mount = { still: () => top.still, paws(i, h) { h.x = top.x + at[i][0]; h.y = top.y; h.z = top.z + at[i][1]; h.yaw = 0; } };
  let up = 0, down = 0, step = 0, was = { ...a.pos }, paws = a.m.paws.paws.map(p => ({ ...p }));
  const go = n => { for (let i = 0; i < n; i++) {
    moves.tick(a, DT);
    step = Math.max(step, Math.hypot(a.pos.x - was.x, a.pos.y - was.y, a.pos.z - was.z)); was = { ...a.pos };
    a.m.paws.paws.forEach((p, k) => { if (p.down && paws[k].down) assert.ok(Math.hypot(p.x - paws[k].x, p.y - paws[k].y, p.z - paws[k].z) < 1e-6, `paw ${k} slid`); });
    paws = a.m.paws.paws.map(p => ({ ...p }));
  } };
  moves.jump(a, Object.assign({ x: 0, y: 0.3, z: 0.5 }, { mount }), () => up++);
  assert.equal(a.hop.mount, mount);
  go(120);
  assert.ok(up === 1 && a.riding === mount && !a.hop && !a.m.jump, 'it has her');
  a.m.paws.paws.forEach((p, i) => assert.ok(Math.hypot(p.x - at[i][0], p.y - 0.3, p.z - 0.5 - at[i][1]) < 1e-9, `paw ${i} on its place`));
  // On its way she does nothing of her own, not even when told to jump off.
  moves.jump(a, { x: 0.4, y: 0, z: 0.9 }, () => down++);
  assert.equal(a.hop.mount, mount);
  go(60);
  assert.ok(a.riding === mount && !a.m.jump && down === 0, 'she waits for it to stop');
  top.still = true;
  go(1); assert.ok(a.m.jump && a.riding === mount, 'she gathers herself on it');
  go(100);
  assert.ok(down === 1 && a.riding === null && !a.hop, 'she is off');
  assert.ok(Math.hypot(a.pos.x - 0.4, a.pos.y, a.pos.z - 0.9) < 1e-6 && step < 0.08, `${step}`);
});
