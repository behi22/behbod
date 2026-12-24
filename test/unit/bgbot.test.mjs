import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as B from '../../web/src/games/pure/backgammon.js';
import * as G from '../../web/src/games/pure/bgbot.js';
import { WEIGHTS } from '../../web/src/games/pure/bgnet.js';

const net = G.makeNet(WEIGHTS);
// A position from { point: count } maps in each side's own numbering (1 to 24, 25 is the bar).
function pos(you, them) {
  const side = m => { const a = new Array(25).fill(0); for (const [p, n] of Object.entries(m)) a[+p - 1] = n; return a; };
  return { b: [side(you), side(them)] };
}
function rng(seed) { return () => ((seed = (seed * 16807) % 2147483647) / 2147483647); }
const same = (a, b) => JSON.stringify(a.map(m => [m.from, m.to])) === JSON.stringify(b.map(m => [m.from, m.to]));
const legal = (st, side, d1, d2, seq) => B.legalSequences(st, side, d1, d2).some(s => same(s, seq));

// A seeded match between two players ('h1' is the network without its look ahead), sides swapped each game.
function match(a, b, games) {
  const won = { [a]: 0, [b]: 0 };
  const play = (lv, st, side, d1, d2, r) => (lv === 'h1' ? G.bestOf(net, side, G.plays(st, side, d1, d2), { deep: false })?.seq || [] : G.botPlay(lv, st, side, d1, d2, { net, rng: r }));
  for (let i = 0; i < games; i++) {
    const seed = 1000 + Math.floor(i / 2) * 7919, dice = rng(seed), pick = rng(seed * 7 + 3), lv = i % 2 ? [b, a] : [a, b];
    let st = B.newGame(), d1, d2;
    do { d1 = 1 + Math.floor(dice() * 6); d2 = 1 + Math.floor(dice() * 6); } while (d1 === d2);
    let side = d1 > d2 ? 0 : 1;
    for (;;) {
      const seq = play(lv[side], st, side, d1, d2, pick);
      assert.ok(legal(st, side, d1, d2, seq), `${lv[side]} played a legal sequence`);
      st = B.applySeq(st, side, seq);
      const w = B.winner(st);
      if (w) { won[lv[w.side]]++; break; }
      side = 1 - side; d1 = 1 + Math.floor(dice() * 6); d2 = 1 + Math.floor(dice() * 6);
    }
  }
  return won;
}

test('three levels; a win counts on Normal and Hard, and never once a hint was used', () => {
  assert.deepEqual(G.LEVEL_IDS, ['easy', 'normal', 'hard']);
  assert.deepEqual(G.LEVEL_IDS.map(l => [G.counts(l, false), G.counts(l, true)]), [[false, false], [true, false], [true, false]]);
  assert.equal(G.counts('nonsense', false), false);
  for (const l of G.LEVEL_IDS) assert.ok(G.LEVELS[l].name && G.LEVELS[l].line && !/\u2014/.test(G.LEVELS[l].line));
});

test('the network loads with exactly its 8001 weights, and refuses anything else', () => {
  assert.equal(net.w1.length, 40 * 198);
  assert.equal(net.b1.length, 40);
  assert.equal(net.w2.length, 40);
  assert.ok(Number.isFinite(net.b2));
  assert.throws(() => G.makeNet(WEIGHTS.slice(0, -8)), /weights/);
});

test('the network: a won game is certain, the start is close to even, a big lead is clearly ahead', () => {
  const done = pos({}, { 6: 15 });
  assert.equal(G.chance(net, done, 0, 1), 1);
  assert.equal(G.chance(net, done, 1, 1), 0);
  const start = G.chance(net, B.newGame(), 0, 0);
  assert.ok(start > 0.4 && start < 0.75, `start ${start}`);
  // Both racing, you with three checkers to bear off, the bot with fifteen.
  const race = pos({ 1: 1, 2: 1, 3: 1 }, { 6: 5, 5: 5, 4: 5 });
  assert.ok(G.chance(net, race, 0, 0) > 0.95);
  // The two sides' chances add up to one.
  const mid = pos({ 6: 5, 8: 3, 13: 5, 24: 2 }, { 6: 4, 8: 3, 13: 5, 23: 1, 24: 2 });
  assert.ok(Math.abs(G.chance(net, mid, 0, 1) + G.chance(net, mid, 1, 1) - 1) < 1e-9);
});

test('plays: one entry for every different resulting position', () => {
  const st = B.newGame(), ps = G.plays(st, 0, 3, 1), keys = ps.map(p => p.after.b.join('|'));
  assert.equal(new Set(keys).size, keys.length);
  const all = new Set(B.legalSequences(st, 0, 3, 1).map(s => B.applySeq(st, 0, s).b.join('|')));
  assert.equal(keys.length, all.size);
});

test('the network without its look ahead beats Normal (30 of 40 when measured)', () => {
  const won = match('h1', 'normal', 40);
  assert.ok(won.h1 > 24, JSON.stringify(won));
});

test('Easy loses to Normal most of the time (7 of 40 when measured), playing only legal moves', () => {
  const won = match('easy', 'normal', 40);
  assert.ok(won.easy <= 14, JSON.stringify(won));
});

test('Hard looks a roll ahead, plays legally, and with no time left plays the network\'s favourite', () => {
  const st = pos({ 6: 5, 8: 3, 13: 5, 24: 2 }, { 6: 5, 8: 3, 13: 4, 24: 2, 20: 1 });
  const hard = G.botPlay('hard', st, 1, 6, 4, { net });
  assert.ok(legal(st, 1, 6, 4, hard));
  const first = G.bestOf(net, 1, G.plays(st, 1, 6, 4), { deep: false }).seq;
  const rushed = G.botPlay('hard', st, 1, 6, 4, { net, now: () => 1, until: 0 });
  assert.ok(same(rushed, first));
  // Without the network it plays as Normal does.
  assert.ok(same(G.botPlay('hard', st, 1, 6, 4), B.botMove(st, 1, 6, 4)));
});

test('Hard takes a winning bear off and hits a lone checker sitting in its way', () => {
  const end = pos({ 1: 2 }, { 6: 5, 5: 5, 4: 5 });
  const off = G.botPlay('hard', end, 0, 2, 1, { net });
  assert.equal(B.winner(B.applySeq(end, 0, off))?.side, 0);
  // The bot's lone checker on your 7 point (its 18) is two away from your 9 point: a 2 hits it.
  const blot = pos({ 6: 5, 8: 3, 9: 1, 13: 4, 24: 2 }, { 6: 5, 8: 3, 13: 4, 24: 2, 18: 1 });
  const seq = G.botPlay('hard', blot, 0, 2, 1, { net });
  assert.ok(seq.some(m => m.hit), JSON.stringify(seq));
});

test('the hint at the start of a turn is Hard\'s play, and part way through it finishes the same play', () => {
  const st = pos({ 6: 5, 8: 3, 13: 5, 24: 2 }, { 6: 5, 8: 3, 13: 5, 24: 2 }), seqs = B.legalSequences(st, 0, 5, 2);
  const whole = G.hint(net, st, 0, seqs, []);
  assert.ok(same(whole, G.botPlay('hard', st, 0, 5, 2, { net })));
  const rest = G.hint(net, st, 0, seqs, whole.slice(0, 1));
  assert.ok(same(rest, whole.slice(1)), JSON.stringify([whole, rest]));
  // Nothing left to play: nothing to suggest.
  assert.deepEqual(G.hint(net, st, 0, seqs, whole), []);
});

test('without the network Hard plays as Normal does, and the hint finishes the turn by the same judgement', () => {
  const st = B.newGame(), seqs = B.legalSequences(st, 0, 3, 1), whole = G.hint(null, st, 0, seqs, []);
  assert.deepEqual(G.botPlay('hard', st, 1, 3, 1), B.botMove(st, 1, 3, 1));
  assert.equal(B.evaluate(B.applySeq(st, 0, whole), 0), B.evaluate(B.applySeq(st, 0, B.botMove(st, 0, 3, 1)), 0));
  assert.deepEqual(G.hint(null, st, 0, seqs, whole.slice(0, 1)), whole.slice(1));
  assert.deepEqual(G.hint(null, st, 0, seqs, whole), []);
});

test('the moves in plain words, never notation', () => {
  const m = (from, to, die, hit = false) => ({ from, to, die, hit });
  // Backgammon notation would write 13/7 or 13/10*; the words never use a slash or a star.
  for (const side of [0, 1]) for (const [a, b] of [[6, 3], [5, 5], [2, 1]]) for (const seq of B.legalSequences(B.newGame(), side, a, b)) assert.ok(!/[/*]/.test(B.turnWords(side, a, b, seq)));
  assert.equal(B.turnWords(0, 6, 3, [m(12, 6, 6), m(12, 9, 3)]), 'You rolled 6 and 3: 13 to 7, 13 to 10');
  assert.equal(B.turnWords(0, 3, 6, [m(12, 9, 3), m(12, 6, 6)]), 'You rolled 6 and 3: 13 to 10, 13 to 7');
  assert.equal(B.turnWords(0, 6, 5, [m(23, 17, 6), m(17, 12, 5)]), 'You rolled 6 and 5: 24 to 13');
  assert.equal(B.turnWords(0, 4, 4, [m(12, 8, 4), m(12, 8, 4), m(5, 1, 4), m(5, 1, 4)]), 'You rolled double 4: 13 to 9 twice, 6 to 2 twice');
  assert.equal(B.turnWords(0, 5, 1, [m(B.BAR, 19, 5, true), m(0, B.OFF, 1)]), 'You rolled 5 and 1: bar to 20 (hit), 1 off');
  // A hit on the way stops the chain, so both steps are told.
  assert.equal(B.turnWords(0, 3, 2, [m(12, 9, 3, true), m(9, 7, 2)]), 'You rolled 3 and 2: 13 to 10 (hit), 10 to 8');
  // The bot's moves are told in your numbers: its 24 point is your 1.
  assert.equal(B.turnWords(1, 6, 1, [m(23, 17, 6), m(7, 6, 1)]), 'Bot rolled 6 and 1: 1 to 7, 17 to 18');
  assert.equal(B.turnWords(1, 5, 5, []), 'Bot rolled double 5: no move');
});

test('TO GO and the lead: 122 against 131 is you ahead by 9', () => {
  const st = pos({ 24: 2, 8: 4, 6: 5, 3: 4 }, { 24: 2, 13: 5, 6: 3 });
  assert.equal(B.pipCount(st, 0), 122);
  assert.equal(B.pipCount(st, 1), 131);
  assert.equal(B.lead(st), 9);
  assert.equal(B.lead(B.newGame()), 0);
});
