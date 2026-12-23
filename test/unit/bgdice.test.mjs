import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as B from '../../web/src/games/pure/backgammon.js';
import * as D from '../../web/src/games/pure/bgdice.js';
import * as L from '../../web/src/games/pure/bglayout.js';
import * as C from '../../web/src/games/pure/bgcup.js';

const { S } = L;
const flatUp = q => Math.max(...[[1, 0, 0], [0, 1, 0], [0, 0, 1]].map(a => Math.abs(D.qrot(q, a)[1])));
// The number on top once the die's picture is turned by `t` inside a die resting at `q`.
function shown(q, t) {
  let best = 0, by = -2;
  [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].forEach((a, i) => { const y = D.qrot(q, D.qrot(t, a))[1]; if (y > by) { by = y; best = i; } });
  return D.FACES[best];
}
// How far a die (its real rounded shape, sampled over its surface) reaches into the frame, a pile or the other die.
const ROUND = S.DS * 0.15, CORE = S.DS / 2 - ROUND, SKIN = [];
for (const u of [-1, -0.5, 0, 0.5, 1]) for (const v of [-1, -0.5, 0, 0.5, 1]) for (const s of [-1, 1]) for (const c of [[s, u, v], [u, s, v], [u, v, s]]) {
  const p = c.map(x => x * S.DS / 2), core = p.map(x => Math.max(-CORE, Math.min(CORE, x))), d = p.map((x, i) => x - core[i]), l = Math.hypot(...d);
  SKIN.push(core.map((x, i) => x + (d[i] / l) * ROUND));
}
function sunk(pose, { solids, stacks, other }) {
  let deep = 0;
  const near = stacks.filter(([x, z, top]) => Math.hypot(pose[0] - x, pose[2] - z) < S.CR + S.DS && pose[1] - S.DS < top);
  for (const c of SKIN) {
    const p = D.add(D.qrot(pose.slice(3), c), pose);
    for (const [mn, mx] of solids) deep = Math.max(deep, Math.min(...[0, 1, 2].flatMap(k => [p[k] - mn[k], mx[k] - p[k]])));
    for (const [x, z, top] of near) if (p[1] > S.FIELD) deep = Math.max(deep, Math.min(S.CR - Math.hypot(p[0] - x, p[2] - z), top - p[1]));
    if (other) {
      const q = D.qrot(D.qconj(other.slice(3)), D.sub(p, other)).map(x => Math.abs(x) - CORE);
      deep = Math.max(deep, ROUND - Math.hypot(...q.map(x => Math.max(0, x))) - Math.min(0, Math.max(...q)));
    }
  }
  return deep;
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
  const [x, , z] = L.CUP.rest, air = x - L.CUP.r - S.L / 2;
  assert.ok(Math.hypot(x - L.ASIDE, z) + L.CUP.r < 0.445, 'on the table top');
  assert.ok(Math.hypot(S.L / 2 + L.ASIDE, S.W / 2) < 0.445, 'and so is the board');
  assert.ok(air > 0.018, `${(air * 1000).toFixed(0)} mm between the two`);
  for (const side of [0, 1]) {
    const [x0, x1, z0, z1] = L.diceArea(side);
    assert.ok(x0 < x1 && z0 < z1 && Math.abs(z0) < S.FY && Math.abs(z1) < S.FY);
    assert.ok(side ? x1 < -S.FX0 && x0 > -S.FX1 : x0 > S.FX0 && x1 < S.FX1);
  }
});

test('the bot\'s toss settles flat, apart, in its half and clear of every checker', () => {
  const st = B.newGame(), world = L.diceWorld(st), area = L.diceArea(1);
  assert.equal(world.stacks.length, 30);
  for (const n of [2, 1]) for (const seed of [1, 2, 3]) {
    const got = D.findThrow(world, L.tossSpec(n), area, { seed, budget: 20000 });
    assert.ok(got, `${n} dice, seed ${seed}`);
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
  const world = L.diceWorld(B.newGame()), spec = L.tossSpec(2), area = L.diceArea(1);
  const a = D.findThrow(world, spec, area, { seed: 9, budget: 20000 }), b = D.findThrow(world, spec, area, { seed: 9, budget: 20000 });
  assert.deepEqual(a.frames, b.frames);
  const body = { x: [0.1, 0.2, 0], q: [0, 0, 0, 1], v: [0, 0, 0], w: [0, 0, 0] };
  const fr = D.simulate([body], world, { until: 2 });
  assert.ok(body.done && Math.abs(fr[fr.length - 1][0][1] - (S.FIELD + S.DS / 2)) < 0.002);
});

// The dice were 21 mm, too small to read at a glance; now they are four fifths of a checker across.
test('the dice are big beside the checkers', () => {
  assert.ok(S.DS / (2 * S.CR) > 0.8, `${S.DS} against ${2 * S.CR}`);
});

test('a die dropped across the bar\'s edge, a pile\'s side or the other die never sinks into it', () => {
  const world = L.diceWorld({ b: [[1, ...Array(24).fill(0)], Array(25).fill(0)] }), h = S.DS / 2, up = S.TOP + h, [px, , pz] = L.slot(0, 0, 0);
  const lean = a => [0, 0, Math.sin(a / 2), Math.cos(a / 2)];
  const drop = (at, q, v = [0, 0, 0]) => ({ x: at, q, v, w: [0, 0, 0] });
  // Half over the bar and leaning, so the bar's edge meets its face between the corners; then the pile; then a die.
  const cases = { bar: [drop([S.FX0 + 0.004, up + 0.02, 0], lean(-0.6))], pile: [drop([px - 0.02, up + 0.02, pz], lean(0.6))],
    die: [drop([0.13, up + 0.05, 0.01], [0.27, 0.27, 0.1, 0.92]), drop([0.135, S.FIELD + h, 0], [0, 0, 0, 1])] };
  for (const [name, bodies] of Object.entries(cases)) {
    for (const f of D.simulate(bodies, world)) f.forEach((pose, i) => {
      const deep = sunk(pose, { ...world, other: f[1 - i] });
      assert.ok(deep < 0.0035, `${name}: ${(deep * 1000).toFixed(1)} mm`);
    });
  }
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

// Positions out of the middle of games played at random, `every` turns apart.
function positions(n, seed, every = 9) {
  const r = D.rng(seed), out = [], roll = () => 1 + Math.floor(r() * 6);
  for (let st = B.newGame(), side = 0, k = 1; out.length < n; side = 1 - side, k++) {
    const seqs = B.legalSequences(st, side, roll(), roll());
    st = B.applySeq(st, side, seqs[Math.floor(r() * seqs.length)] || []);
    if (B.winner(st)) st = B.newGame();
    if (k % every === 0) out.push(st);
  }
  return out;
}
const inCup = (cup, p) => D.qrot(D.qconj(cup.slice(3)), D.sub(p, cup));

test('the cup: the dice rest inside it, it starts where it is held and never touches the board or a pile', () => {
  for (const n of [1, 2]) for (const [x, y, z, ...q] of C.nest(n, S.DS)) for (const c of SKIN) {
    const p = D.add(D.qrot(q, c), [x, y, z]);
    assert.ok(Math.hypot(p[0], p[2]) < L.CUP.in0 + 0.001 && p[1] > L.CUP.floor - 1e-9, 'inside the wall, on the floor');
  }
  const tall = Math.max(...L.stacks({ b: [[15, ...Array(24).fill(0)], Array(25).fill(0)] }).map(s => s[2]));
  for (const hold of Object.values(C.HOLD)) for (const way of [1, -1]) for (const phase of [0, 2, 4]) for (const aim of [-0.04, 0.04]) for (const power of [0.6, 1]) {
    const at = C.cupPath({ hold, way, phase, aim, power });
    assert.deepEqual(at(0).map(v => +v.toFixed(9)), C.cupPath({ hold })(0).map(v => +v.toFixed(9)), 'every shake starts from the same place');
    for (let t = 0; t < 1.6; t += 1 / 60) {
      const cup = at(t);
      for (let a = 0; a < 6.28; a += 0.4) for (const y of [0, L.CUP.h]) assert.ok(D.add(D.qrot(cup.slice(3), [L.CUP.r * Math.cos(a), y, L.CUP.r * Math.sin(a)]), cup)[1] > tall + 0.007, `${t.toFixed(2)} s`);
    }
  }
});

test('the cup goes up and over the board\'s edge and comes back the same way, never touching it', () => {
  const rest = [...L.CUP.rest, 0, 0, 0, 1];
  for (const hold of Object.values(C.HOLD)) for (const aim of [-0.05, 0.05]) for (const high of [C.cupPath({ hold })(0), C.cupPath({ hold, aim })(1.6)]) for (let u = 0; u <= 1; u += 0.01) {
    const cup = C.carry(rest, high, u);
    for (let a = 0; a < 6.28; a += 0.2) for (const y of [0, L.CUP.h]) {
      const p = D.add(D.qrot(cup.slice(3), [L.CUP.r * Math.cos(a), y, L.CUP.r * Math.sin(a)]), cup);
      assert.ok(p[1] > S.TOP + 0.001 || p[0] > S.L / 2 + 0.001, `${u.toFixed(2)}: ${p.map(v => v.toFixed(3))}`);
      assert.ok(p[1] > -1e-9, 'never through the table');
    }
  }
  assert.deepEqual(C.carry(rest, C.cupPath()(0), 0).map(v => +v.toFixed(9)), rest);
});

test('a roll from the cup: the dice tumble inside it through the shake, pour out and land well, never through anything', () => {
  const area = L.diceArea(0);
  positions(8, 5).forEach((st, i) => {
    const hold = C.HOLD[i % 2 ? 'top' : 'seat'], n = i % 4 === 3 ? 1 : 2, world = L.diceWorld(st);
    const got = C.findPour(world, area, n, { hold, seed: 70 + i, budget: 30000 }), shaken = Math.round(C.TIME.shake * 60), last = got.frames.at(-1);
    assert.ok(got.frames.length < 2.7 * 60, `${got.frames.length} frames`);
    assert.ok(last.every(p => D.restsWell(p, world, area)));
    if (n === 2) assert.ok(apart(last[0], last[1]) >= S.DS * 1.6);
    let turned = 0;
    got.frames.forEach((f, k) => f.forEach((p, j) => {
      const deep = sunk(p, { ...world, other: f[1 - j] });
      assert.ok(deep < 0.0035, `${st.b} frame ${k}: ${(deep * 1000).toFixed(1)} mm`);
      if (k >= shaken) return;
      const q = inCup(got.cup[k], p);
      assert.ok(Math.hypot(q[0], q[2]) < L.CUP.in1 && q[1] > L.CUP.floor && q[1] < L.CUP.h, `frame ${k}: in the cup`);
      if (k) turned += 2 * Math.acos(Math.min(1, Math.abs(p.slice(3).reduce((a, v, m) => a + v * got.frames[k - 1][j][m + 3], 0))));
    }));
    assert.ok(turned / n > 2 * Math.PI, `each die turns over in the cup: ${turned.toFixed(1)}`);
  });
});

// The dice could not be seen in the old cup: it was shaken upright, its mouth turned away.
test('through the shake you look into the cup and see both dice, from your seat and from above', () => {
  // About where the eye is over the board, for each way of seeing it (bgtable.js VIEWS).
  const EYE = { seat: [0, 0.75, 0.75], top: [0.5, 1.5, 0] }, world = L.diceWorld(B.newGame());
  for (const [name, eye] of Object.entries(EYE)) for (const seed of [1, 2, 3]) {
    const { frames, cup } = C.findPour(world, L.diceArea(0), 2, { hold: C.HOLD[name], seed, budget: 30000 }), end = Math.round(C.TIME.shake * 60);
    let seen = 0;
    for (let k = 0; k < end; k++) for (const p of frames[k]) {
      const a = inCup(cup[k], p), b = inCup(cup[k], eye), u = (L.CUP.h - a[1]) / (b[1] - a[1]);
      if (b[1] > L.CUP.h && Math.hypot(a[0] + (b[0] - a[0]) * u, a[2] + (b[2] - a[2]) * u) < L.CUP.in1) seen++;
    }
    assert.ok(seen / (2 * end) > 0.95, `${name}, seed ${seed}: ${(50 * seen / end).toFixed(0)}% of the shake`);
  }
});

test('the same seed pours the same roll, and two seeds shake it differently', () => {
  const world = L.diceWorld(B.newGame()), pour = seed => C.findPour(world, L.diceArea(0), 2, { seed, budget: 30000 });
  const a = pour(3), b = pour(3), c = pour(4);
  assert.deepEqual([a.frames, a.cup], [b.frames, b.cup]);
  assert.notDeepEqual(a.frames[40], c.frames[40]);
});

test('no throw found in time says so, and the quick drop always has room', () => {
  const crowded = positions(40, 11);
  assert.equal(C.findPour(L.diceWorld(crowded[0]), L.diceArea(0), 2, { budget: 0 }), null);
  for (const st of crowded) for (const side of [0, 1]) {
    const world = L.diceWorld(st), last = D.quickThrow(world, L.diceArea(side), 2, 3).frames.at(-1);
    assert.ok(last.every(p => D.restsWell(p, world, L.diceArea(side))), JSON.stringify(st.b));
  }
});

// The hint's numbers and how far each move goes were all drawn on the one spot: 3, 2, 1 and 4 on top of each other.
test('the numbered badges never cover each other, whatever the roll, the picked checker or the hint', () => {
  const r = D.rng(21), pick = a => a[Math.floor(r() * a.length)], clear = list => {
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const [a, b] = [list[i].over, list[j].over], dx = a[0] - b[0], dz = a[2] - b[2];
      assert.ok(Math.hypot(dx, dz) > L.BADGE && Math.hypot(dx, dz * 0.62) > 0.026, `${list[i].text} and ${list[j].text}: ${a} ${b}`);
    }
  };
  let hints = 0, picks = 0;
  for (const st of [...positions(150, 31, 4), { b: [[5, 5, 5, ...Array(22).fill(0)], Array(25).fill(0)] }, { b: [[0, 0, 0, 7, 4, 4, ...Array(19).fill(0)], Array(25).fill(0)] }]) for (const [d1, d2] of [[3, 1], [6, 6], [1, 1], [5, 2]]) {
    const seqs = B.legalSequences(st, 0, d1, d2), seq = pick(seqs);
    if (!seq?.length) continue;
    const hint = L.badges(st, [{ to: seq[0].to, text: '9' }], seq);
    assert.deepEqual(hint.map(b => b.text), seq.map((_, i) => String(i + 1)), 'only the hint\'s own numbers, in order');
    clear(hint); hints++;
    for (const from of new Set(B.nextMoves(seqs, []).map(m => m.from))) {
      const t = [...B.targetsFrom(seqs, [], from)].map(([to, path]) => ({ to, hit: path.at(-1).hit, text: String(path.reduce((a, m) => a + m.die, 0)) }));
      clear(L.badges(st, t, [])); picks++;
    }
  }
  assert.ok(hints > 400 && picks > 1000, `${hints} hints, ${picks} picks`);
});

// The bot's toss is found during your turn, for the board as it stood before your moves.
test('a throw said to go the same after your moves really does, and one a pile now stands in the way of does not', () => {
  const rng = (s => () => ((s = Math.imul(s ^ (s >>> 15), s | 1) + 0x6d2b79f5) >>> 0) / 2 ** 32)(5);
  // Every throw starts from its own number, so it can be thrown again on another board.
  const turned = q => q.map(x => (x - 0.5) / Math.hypot(...q.map(y => y - 0.5)));
  const thrown = (seed, world) => { let r = seed; const next = () => ((r = (Math.imul(r, 1103515245) + 12345) >>> 0) / 2 ** 32); const spec = L.tossSpec(2);
    return D.simulate(spec.from.map(f => ({ x: f.slice(), q: turned([next(), next(), next(), next()]), v: spec.vel.map((v, k) => v + (next() - 0.5) * spec.spread[k]), w: [0, 1, 2].map(() => (next() - 0.5) * spec.spin) })), world); };
  let st = B.newGame(), same = 0, other = 0;
  for (let i = 0; i < 14; i++) {
    const before = L.diceWorld(st), after = B.applySeq(st, 0, B.botMove(st, 0, 1 + Math.floor(rng() * 6), 1 + Math.floor(rng() * 6))), now = L.diceWorld(after), frames = thrown(i * 7919 + 3, before);
    if (D.sameThrow(frames, before, now)) { same++; assert.deepEqual(thrown(i * 7919 + 3, now), frames, `throw ${i}`); } else other++;
    st = B.winner(after) ? B.newGame() : B.applySeq(after, 1, B.botMove(after, 1, 1 + Math.floor(rng() * 6), 1 + Math.floor(rng() * 6)));
    if (B.winner(st)) st = B.newGame();
  }
  assert.ok(same >= 4 && other >= 1, `${same} the same, ${other} not`);
  const w = L.diceWorld(B.newGame()), frames = thrown(3, w), [x, , z] = frames.at(-1)[0];
  assert.ok(D.sameThrow(frames, w, w));
  assert.ok(!D.sameThrow(frames, w, { ...w, stacks: [...w.stacks, [x, z, S.FIELD + S.CT]] }), 'a checker where a die comes to rest');
});
