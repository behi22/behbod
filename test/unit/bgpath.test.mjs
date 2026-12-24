// How the checkers travel (web/src/games/pure/bgpath.js), followed frame by frame over whole games: every one goes its
// player's own way round the board, one point at a time, through nothing, and nothing else moves.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as B from '../../web/src/games/pure/backgammon.js';
import * as L from '../../web/src/games/pure/bglayout.js';
import * as D from '../../web/src/games/pure/bgdice.js';
import { botPlay } from '../../web/src/games/pure/bgbot.js';
import { travel, stops, playOut, STEP, DOWN } from '../../web/src/games/pure/bgpath.js';

const { S, BAR, OFF } = L, EPS = 1e-6;
const near = (a, b, d = 1e-6) => a.slice(0, 3).every((v, k) => Math.abs(v - b[k]) <= d);
// Your own way round, as the columns a checker passes: 23 (far right) down to 0 (near right); the bot's is its mirror.
const pointAt = (x, z) => { for (let i = 0; i < 24; i++) { const [cx, e] = L.column(i); if (Math.abs(cx - x) < 1e-6 && Math.sign(z) === e) return i; } return null; };

// Every move of some seeded games, both sides, each with the position it is played from.
function* moves(games, seed) {
  const r = D.rng(seed), roll = () => 1 + Math.floor(r() * 6);
  for (let g = 0; g < games; g++) {
    let st = B.newGame(), side = g % 2;
    for (let turn = 0; turn < 400 && !B.winner(st); turn++, side = 1 - side) {
      const seqs = B.legalSequences(st, side, roll(), roll());
      for (const m of seqs[Math.floor(r() * seqs.length)] || []) { yield { st, side, m }; st = B.applyMove(st, side, m); }
    }
  }
}

test('your checkers go from the far right to the far left, the near left and the near right; the bot its mirror', () => {
  const round = side => [23, 18, 17, 12, 11, 6, 5, 0].map(i => L.slot(side, i, 0));
  const words = p => `${p[2] < 0 ? 'far' : 'near'} ${p[0] < 0 ? 'left' : 'right'}`;
  assert.deepEqual(round(0).map(words), ['far right', 'far right', 'far left', 'far left', 'near left', 'near left', 'near right', 'near right']);
  assert.deepEqual(round(1).map(words), ['near right', 'near right', 'near left', 'near left', 'far left', 'far left', 'far right', 'far right']);
});

test('a checker sets down on every point between, in order, and ends in its place', () => {
  let n = 0, hits = 0, offs = 0, ins = 0;
  for (const { st, side, m } of moves(12, 41)) {
    const way = stops(st, side, m), end = L.slot(side, m.to, m.to === OFF ? 15 - st.b[side].reduce((a, c) => a + c, 0) : st.b[side][m.to] + (m.hit ? 1 : 0));
    assert.ok(near(way[0], L.slot(side, m.from, st.b[side][m.from] - 1)), 'starts where it lies');
    assert.ok(near(way.at(-1), end), 'ends in its place');
    const want = [];
    if (m.from !== BAR) for (let i = m.from - 1; i > (m.to === OFF ? -1 : m.to); i--) want.push(side === 0 ? i : 23 - i);
    assert.deepEqual(way.slice(1, -1).map(p => pointAt(p[0], p[2])), want, `${side} ${m.from} to ${m.to}`);
    n++; hits += !!m.hit; offs += m.to === OFF; ins += m.from === BAR;
  }
  assert.ok(n > 700 && hits > 30 && offs > 100 && ins > 30, `${n} moves, ${hits} hits, ${offs} off, ${ins} from the bar`);
});

// How far along the line through the stops a place is, seen from above, and how far off it.
function along(way, p) {
  let best = { off: Infinity, s: 0 }, sum = 0;
  for (let i = 1; i < way.length; i++) {
    const a = way[i - 1], dx = way[i][0] - a[0], dz = way[i][2] - a[2], len = Math.hypot(dx, dz), u = Math.min(1, Math.max(0, ((p[0] - a[0]) * dx + (p[2] - a[2]) * dz) / (len * len)));
    const off = Math.hypot(p[0] - a[0] - u * dx, p[2] - a[2] - u * dz);
    if (off < best.off - 1e-9) best = { off, s: sum + u * len };
    sum += len;
  }
  return best;
}
// A checker is a flat round: two touch when they overlap from above and in height. In the tray it stands on its edge.
const HALF = S.CT, WIDE = 2 * S.CR;
function clear(p, lying, what) {
  const low = p[1] - S.CR * Math.sin(p[3] * Math.PI / 2);
  for (const q of lying) {
    const d = Math.hypot(p[0] - q[0], p[2] - q[2]);
    if (d < WIDE - 0.0004 && low < q[1] + HALF - 0.0004 && p[1] + HALF > q[1] + 0.0004) assert.fail(`${what}: ${p.map(v => v.toFixed(4))} goes through one at ${q.map(v => v.toFixed(4))}`);
  }
  assert.ok(low > S.FIELD - EPS, `${what}: never under the field`);
}

test('followed frame by frame: along its path, evenly, through nothing, down softly; nothing else moves', () => {
  let frames = 0;
  const r = D.rng(3), REACH = S.CR + S.DS * 0.72, top = S.FIELD + S.DS;
  for (const { st, side, m } of moves(8, 77)) {
    // Two dice, anywhere they may lie.
    const [x0, x1, z0, z1] = L.diceArea(side), h = S.DS / 2, dice = [0, 1].map(() => [x0 + h + r() * (x1 - x0 - 2 * h), z0 + h + r() * (z1 - z0 - 2 * h), top, REACH]);
    // `on` is for one let go by hand: a checker that goes the whole way always ends in its place.
    const { tracks, dur, stops: way } = travel(st, side, m, { dice, on: r() < 0.5 }), what = `${side ? 'bot' : 'you'} ${m.from} to ${m.to}${m.hit ? ' hitting' : ''}`;
    assert.equal(tracks.length, m.hit ? 2 : 1, what);
    assert.deepEqual([tracks[0].side, tracks[0].idx], [side, m.from]);
    // Everything that stays where it is, the tray's own row aside (nothing passes it).
    const still = [0, 1].flatMap(o => st.b[o].flatMap((n, i) => Array.from({ length: n }, (_, k) => ({ o, i, k }))))
      .filter(c => !tracks.some(t => t.side === c.o && t.idx === c.i && t.k === c.k)).map(c => L.slot(c.o, c.i, c.k));
    const N = Math.ceil(dur * 60);
    const line = m.hit ? [...way, L.slot(side, m.to, 0)] : way;
    let was = null, s0 = 0, fast = 0, high = 0;
    for (let f = 0; f <= N; f++, frames++) {
      const t = Math.min(dur, f / 60), p = tracks[0].at(t);
      // Over the straight lines from one stop to the next (or, after a hit, in from beside it), never back.
      const now = along(line, p);
      assert.ok(now.off < 1e-6, `${what}: ${(now.off * 1000).toFixed(1)} mm off its path at ${t.toFixed(3)} s`);
      assert.ok(now.s > s0 - 1e-6, `${what}: goes back at ${t.toFixed(3)} s`);
      s0 = now.s;
      clear(p, still, what);
      for (const [pose, who] of [[p, 'it'], ...(tracks[1] ? [[tracks[1].at(t), 'the one hit']] : [])]) for (const [x, z] of dice) assert.ok(Math.hypot(pose[0] - x, pose[2] - z) > REACH - 0.0004 || pose[1] > top - 0.0004, `${what}: ${who} touches a die at ${t.toFixed(3)} s`);
      if (was) { fast = Math.max(fast, Math.hypot(p[0] - was[0], p[1] - was[1], p[2] - was[2])); }
      was = p; high = Math.max(high, p[1]);
      if (tracks[1]) {
        const h = tracks[1].at(t), d = Math.hypot(h[0] - p[0], h[2] - p[2]);
        clear(h, still, `${what}, the one hit`);
        assert.ok(d > WIDE - 0.0004 || Math.abs(h[1] - p[1]) > S.CT - 0.0004, `${what}: the two touch at ${t.toFixed(3)} s`);
      }
    }
    // No frame jumps: at most a third of a point's width in one sixtieth of a second, or a long lift's steady share.
    const longest = Math.max(...way.slice(1).map((b, i) => Math.hypot(b[0] - way[i][0], b[2] - way[i][2])));
    assert.ok(fast < Math.max(0.02, longest * 0.16), `${what}: ${(fast * 1000).toFixed(1)} mm in one frame`);
    assert.ok(high < 0.1, `${what}: lifted to ${(high * 1000).toFixed(0)} mm`);
    const home = L.slot(side, m.to, m.to === OFF ? 15 - st.b[side].reduce((a, c) => a + c, 0) : st.b[side][m.to]);
    assert.ok(near(tracks[0].at(dur), home, 1e-6), `${what}: ends in its own place`);
    if (tracks[1]) assert.ok(near(tracks[1].at(dur), L.slot(1 - side, BAR, st.b[1 - side][BAR])), `${what}: the one hit ends on the bar`);
  }
  assert.ok(frames > 30000, `${frames} frames`);
});

// Where each of the thirty checkers stands, against where the rules say one stands: every point, both bars, both trays.
function inPlace(where, st, what) {
  for (const side of [0, 1]) {
    const on = st.b[side].reduce((a, n) => a + n, 0), left = [...where].filter(([c]) => c[0] === 'yb'[side]);
    const places = [...st.b[side].flatMap((n, i) => Array.from({ length: n }, (_, k) => [`${i}`, L.slot(side, i, k)])), ...Array.from({ length: 15 - on }, (_, k) => ['off', L.slot(side, OFF, k)])];
    assert.equal(left.length, 15); assert.equal(places.length, 15);
    for (const [name, q] of places) {
      const k = left.findIndex(([, p]) => near(p, q, 1e-6));
      assert.ok(k >= 0, `${what}: no ${side ? 'bot' : 'your'} checker at ${name}, at ${q.map(v => v.toFixed(3))}`);
      left.splice(k, 1);
    }
  }
}

test('twenty whole games, the bot against a simple player on either side: after every single move all thirty checkers stand where the rules say', () => {
  const r = D.rng(20), roll = () => 1 + Math.floor(r() * 6), seen = { moves: 0, hits: 0, off: 0, onAfterHit: 0, otherAfterHit: 0, byHand: 0 };
  for (let g = 0; g < 20; g++) {
    const table = { piles: [0, 1].map(() => Array.from({ length: 25 }, () => [])), off: [[], []] }, where = new Map(), bot = g % 2;
    let st = B.newGame(), side = g >> 1 & 1;
    for (const s of [0, 1]) { let k = 0; st.b[s].forEach((n, i) => { for (let j = 0; j < n; j++) { const c = `${'yb'[s]}${k++}`; table.piles[s][i].push(c); where.set(c, L.slot(s, i, j)); } }); }
    inPlace(where, st, `game ${g}, the start`);
    for (let turn = 0; !B.winner(st); turn++, side = 1 - side) {
      assert.ok(turn < 600, 'the game ends');
      const d1 = roll(), d2 = roll(), all = B.legalSequences(st, side, d1, d2);
      const seq = (side === bot ? botPlay(g % 4 < 2 ? 'normal' : 'easy', st, side, d1, d2, { rng: r }) : all[Math.floor(r() * all.length)]) || [];
      const what = m => `game ${g}, turn ${turn}, ${side ? 'bot' : 'you'} ${d1}${d2}, ${m.from} to ${m.to}`;
      // One checker's own way, let go by hand over where it ends: the ones it hits leave meanwhile, then it comes down.
      const byHand = seq.length > 0 && side === 0 && r() < 0.3 && seq.every((m, i) => !i || m.from === seq[i - 1].to) && seq.at(-1).to !== OFF;
      const c = byHand && table.piles[side][seq[0].from].at(-1), hang = byHand ? [0.05, S.TOP + 0.012, 0.02] : null;
      if (byHand) { where.set(c, hang); seen.byHand++; }
      const { legs, dur } = playOut(table, side, seq, { dice: [], hang });
      assert.equal(legs.length, seq.length);
      legs.forEach((leg, i) => {
        const m = seq[i];
        assert.ok(!i || leg.t0 >= legs[i - 1].t0 + legs[i - 1].dur - 1e-9, `${what(m)}: starts before the last is over`);
        assert.equal(leg.moved.length, m.hit ? 2 : 1, what(m));
        for (const { it, at } of leg.moved) { assert.ok(near(at(0), where.get(it), 1e-6), `${what(m)}: ${it} jumps as it sets off`); where.set(it, at(leg.dur)); }
        st = B.applyMove(st, side, m);
        if (!byHand || i === seq.length - 1) inPlace(where, st, what(m));
        seen.moves++; seen.hits += !!m.hit; seen.off += m.to === OFF;
        if (m.hit && seq[i + 1]) seen[seq[i + 1].from === m.to ? 'onAfterHit' : 'otherAfterHit']++;
      });
      assert.ok(!legs.length || Math.abs(dur - legs.at(-1).t0 - legs.at(-1).dur) < 1e-9);
    }
    const w = B.winner(st);
    assert.equal(table.off[w.side].length, 15, 'the winner has all fifteen off');
  }
  assert.ok(seen.moves > 1500 && seen.hits > 80 && seen.off > 300 && seen.onAfterHit > 5 && seen.otherAfterHit > 5 && seen.byHand > 20, JSON.stringify(seen));
});

test('each point takes the same time, and a low lift', () => {
  const st = B.newGame();
  const { tracks, stops: way, dur } = travel(st, 0, B.canMove(st, 0, 12, 5));
  const at = t => tracks[0].at(t);
  for (let i = 2; i < way.length - 1; i++) {
    const t = dur - STEP * DOWN - STEP * (way.length - 2 - i);
    assert.ok(Math.hypot(at(t)[0] - way[i][0], at(t)[2] - way[i][2]) < 0.003, `point ${i} on time: ${at(t).map(v => v.toFixed(3))} for ${way[i].map(v => v.toFixed(3))}`);
    const high = Math.max(...Array.from({ length: 10 }, (_, k) => at(t + STEP * k / 10)[1])) - Math.max(way[i][1], way[i + 1][1]);
    assert.ok(high < 0.02, `lifted ${(high * 1000).toFixed(1)} mm over point ${i}`);
  }
  // Down softly: the last frame covers about a millimetre.
  assert.ok(at(dur - 1 / 60)[1] - at(dur)[1] < 0.0015);
});

test('a checker let go by hand goes straight down onto its place; one it hit on the way leaves meanwhile', () => {
  const b = [Array(25).fill(0), Array(25).fill(0)];
  b[0][10] = 1; b[1][23 - 7] = 1; b[1][23] = 1;
  const st = { b }, hang = [0.1, 0.046, 0.1];
  const first = travel(st, 0, { from: 10, to: 7, hit: true }, { hang, on: true });
  for (let t = 0; t <= first.dur; t += 1 / 60) assert.deepEqual(first.tracks[0].at(t), [...hang, 0]);
  assert.ok(near(first.tracks[1].at(first.dur), L.slot(1, BAR, 0)));
  const next = B.applyMove(st, 0, { from: 10, to: 7, die: 3, hit: true }), last = travel(next, 0, { from: 7, to: 4 }, { hang });
  assert.equal(last.stops.length, 2);
  assert.ok(near(last.tracks[0].at(last.dur), L.slot(0, 4, 0)) && last.dur < 0.6);
});

test('a pile never reaches past its first row, so the dice have the middle of the field to themselves', () => {
  for (const side of [0, 1]) for (let i = 0; i < 24; i++) for (let k = 0; k < 15; k++) assert.ok(Math.abs(L.slot(side, i, k)[2]) >= Math.abs(L.slot(side, i, 4)[2]) - EPS);
  const five = Math.abs(L.slot(0, 0, 4)[2]) - S.CR;
  for (const side of [0, 1]) { const [, , z0, z1] = L.diceArea(side); assert.ok(Math.max(-z0, z1) < five, 'no die where a checker lands'); }
  // Every place in a pile is its own, and each layer rests on two of the one below.
  const all = Array.from({ length: 15 }, (_, k) => L.slot(0, 0, k));
  all.forEach((p, i) => all.slice(i + 1).forEach(q => assert.ok(Math.abs(p[1] - q[1]) > S.CT - EPS || Math.abs(p[2] - q[2]) > 2 * S.CR - EPS)));
});
