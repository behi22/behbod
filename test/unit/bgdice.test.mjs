import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as B from '../../web/src/games/pure/backgammon.js';
import * as D from '../../web/src/games/pure/bgdice.js';
import * as L from '../../web/src/games/pure/bglayout.js';

const { S } = L;
const flatUp = q => Math.max(...[[1, 0, 0], [0, 1, 0], [0, 0, 1]].map(a => Math.abs(D.qrot(q, a)[1])));
// The number on top once the die's picture is turned by `t` inside a die resting at `q`.
function shown(q, t) {
  let best = 0, by = -2;
  [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].forEach((a, i) => { const y = D.qrot(q, D.qrot(t, a))[1]; if (y > by) { by = y; best = i; } });
  return D.FACES[best];
}
const apart = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);

test('the faces: opposite sides add to seven, and a die lying straight shows 1', () => {
  const F = D.FACES;
  assert.deepEqual([F[0] + F[1], F[2] + F[3], F[4] + F[5]], [7, 7, 7]);
  assert.deepEqual([...F].sort(), [1, 2, 3, 4, 5, 6]);
  assert.equal(D.topFace([0, 0, 0, 1]), 1);
});

test('whatever way up a die comes to rest, its picture turns so the rolled number is on top', () => {
  const r = D.rng(5), mul = ([ax, ay, az, aw], [bx, by, bz, bw]) => [aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx, aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz];
  // Each of the six faces down, then any spin about the vertical.
  const LIE = [[0, 0, 0, 1], [0.7071068, 0, 0, 0.7071068], [1, 0, 0, 0], [0, 0, 0.7071068, 0.7071068], [0, 0, -0.7071068, 0.7071068], [-0.7071068, 0, 0, 0.7071068]];
  for (let k = 0; k < 48; k++) {
    const yaw = r() * 6.28, q = mul([0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)], LIE[k % 6]);
    for (let v = 1; v <= 6; v++) assert.equal(shown(q, D.faceTurn(q, v)), v, `lie ${k % 6}, value ${v}`);
  }
});

test('the board: every pile sits on its point, inside the field, and fifteen fit on one point without touching', () => {
  for (const side of [0, 1]) for (let i = 0; i < 24; i++) {
    const p = [...Array(15)].map((_, k) => L.slot(side, i, k));
    for (const [x, y, z] of p) {
      assert.ok(Math.abs(x) > S.FX0 && Math.abs(x) < S.FX1, `x ${x}`);
      assert.ok(Math.abs(z) + S.CR < S.FY + 1e-9, `z ${z}`);
      assert.ok(y >= S.FIELD);
    }
    for (let a = 0; a < 15; a++) for (let b = a + 1; b < 15; b++) {
      const close = apart(p[a], p[b]) < 2 * S.CR - 1e-6, overlapY = Math.abs(p[a][1] - p[b][1]) < S.CT - 1e-6;
      assert.ok(!(close && overlapY), `point ${i}: ${a} and ${b}`);
    }
  }
  // Your 1 point is the near side's right end, the bot's 1 point the far side's, and its 24 point is your 1.
  assert.ok(L.slot(0, 0, 0)[0] > 0 && L.slot(0, 0, 0)[2] > 0);
  assert.ok(L.slot(1, 0, 0)[0] > 0 && L.slot(1, 0, 0)[2] < 0);
  assert.deepEqual(L.slot(1, 23, 0), L.slot(0, 0, 0));
});

test('the bar holds each side on its own half, the tray holds all fifteen on edge in each half', () => {
  for (const side of [0, 1]) {
    for (let k = 0; k < 8; k++) {
      const [x, y, z] = L.slot(side, L.BAR, k);
      assert.equal(x, 0);
      assert.ok(y >= S.TOP && Math.sign(z) === (side ? 1 : -1));
    }
    const off = [...Array(15)].map((_, k) => L.slot(side, L.OFF, k));
    for (const [x, , z] of off) {
      assert.ok(x - S.CR > S.FX1 + S.DIV - 1e-9 && x + S.CR < S.L / 2 - S.RAIL + 1e-9, `x ${x}`);
      assert.ok(Math.sign(z) === (side ? -1 : 1) && Math.abs(z) < S.FY, `z ${z}`);
    }
  }
});

test('the cup stands on the table beside the board, and the dice land only in the open field', () => {
  const [x, , z] = L.CUP.rest;
  assert.ok(Math.hypot(x, z) + L.CUP.r < 0.45, 'on the table top');
  assert.ok(x - L.CUP.r > S.L / 2, 'clear of the board');
  for (const side of [0, 1]) {
    const [x0, x1, z0, z1] = L.diceArea(side);
    assert.ok(x0 < x1 && z0 < z1 && Math.abs(z0) < S.FY && Math.abs(z1) < S.FY);
    assert.ok(side ? x1 < -S.FX0 && x0 > -S.FX1 : x0 > S.FX0 && x1 < S.FX1);
  }
});

test('a throw from the cup and a toss from the bot settle flat, apart, in the right half and clear of every checker', () => {
  const st = B.newGame(), world = L.diceWorld(st);
  assert.equal(world.stacks.length, 30);
  for (const [style, side] of [['cup', 0], ['toss', 1]]) for (const n of [2, 1]) for (const seed of [1, 2, 3]) {
    const area = L.diceArea(side), got = D.findThrow(world, L.throwSpec(style, n), area, { seed, budget: 4000 });
    assert.ok(got, `${style} ${n} seed ${seed}`);
    const { frames } = got, last = frames[frames.length - 1];
    assert.ok(frames.length >= 30 && frames.length <= 2.4 * 60 + 1, `${frames.length} frames`);
    assert.equal(last.length, n);
    for (const p of last) {
      assert.ok(D.restsWell(p, world, area));
      assert.ok(flatUp(p.slice(3)) > 0.995, 'a face straight up');
      assert.ok(p[0] > area[0] && p[0] < area[1] && p[2] > area[2] && p[2] < area[3]);
      for (const [sx, sz] of world.stacks) assert.ok(Math.hypot(p[0] - sx, p[2] - sz) > S.CR + S.DS / 2, 'clear of a checker');
    }
    if (n === 2) assert.ok(apart(last[0], last[1]) > S.DS * 1.5);
    // Every frame of the flight keeps the dice above the table.
    for (const f of frames) for (const p of f) assert.ok(p[1] > S.DS * 0.4);
  }
});

test('the same seed throws the same way; the simulation is plain sums', () => {
  const world = L.diceWorld(B.newGame()), spec = L.throwSpec('cup', 2), area = L.diceArea(0);
  const a = D.findThrow(world, spec, area, { seed: 9 }), b = D.findThrow(world, spec, area, { seed: 9 });
  assert.deepEqual(a.frames, b.frames);
  const body = { x: [0.1, 0.2, 0], q: [0, 0, 0, 1], v: [0, 0, 0], w: [0, 0, 0] };
  const fr = D.simulate([body], world, 2);
  assert.ok(body.done && Math.abs(fr[fr.length - 1][0][1] - (S.FIELD + S.DS / 2)) < 0.002);
});

test('the quick drop: 31 frames, a fall and a small hop, landing flat and apart in the field', () => {
  const st = B.newGame(), world = L.diceWorld(st);
  for (const side of [0, 1]) for (const seed of [1, 7, 42]) {
    const { frames } = D.quickThrow(world, L.diceArea(side), 2, seed), last = frames[frames.length - 1];
    assert.equal(frames.length, 31);
    for (const p of last) assert.ok(D.restsWell(p, world, L.diceArea(side)));
    assert.ok(apart(last[0], last[1]) > S.DS * 1.8);
    assert.ok(frames[0][0][1] > last[0][1] + 0.03);
  }
});
