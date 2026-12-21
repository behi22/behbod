// The backgammon bot's three levels and the hint. Easy and Normal judge a position by the rules file's hand tuned score;
// Hard and the hint by a small network that learned by playing itself, looking one roll ahead.
import * as B from './backgammon.js';

export const LEVELS = {
  easy: { name: 'Easy', line: 'Learning the game. Leaves checkers open and rarely builds a wall.', counts: false },
  normal: { name: 'Normal', line: 'Plays sensibly: hits, makes points, runs when it is ahead.', counts: true },
  hard: { name: 'Hard', line: 'Learned from 80,000 games against itself and looks a roll ahead. Punishes loose checkers.', counts: true },
};
export const LEVEL_IDS = Object.keys(LEVELS);
// A win counts for the achievement on Normal or Hard, in a game played without the hint.
export const counts = (level, hinted) => !!LEVELS[level]?.counts && !hinted;

const posKey = st => st.b[0].join(',') + '|' + st.b[1].join(',');
// Every different way a list of plays can end up: one play per resulting position.
function unique(st, side, seqs) {
  const seen = new Map();
  for (const seq of seqs) {
    const after = B.applySeq(st, side, seq), k = posKey(after);
    if (!seen.has(k)) seen.set(k, { seq, after });
  }
  return [...seen.values()];
}
export const plays = (st, side, d1, d2) => unique(st, side, B.legalSequences(st, side, d1, d2));

// Easy: Normal's judgement, blurred. Better plays are likelier but far from certain, and now and then any play at all.
export function easyMove(st, side, d1, d2, rng = Math.random) {
  const ps = plays(st, side, d1, d2);
  if (rng() < 0.12) return ps[Math.floor(rng() * ps.length)].seq;
  const vs = ps.map(p => B.evaluate(p.after, side)), top = Math.max(...vs);
  const w = vs.map(v => Math.exp((v - top) / 2)), sum = w.reduce((a, c) => a + c, 0);
  let r = rng() * sum;
  for (let i = 0; i < ps.length; i++) { r -= w[i]; if (r <= 0) return ps[i].seq; }
  return ps[0].seq;
}

// ---------- the network: 198 inputs, 40 hidden, one output, the chance that side 0 wins ----------
const NI = 198, NH = 40;
export function makeNet(base64) {
  const bin = atob(base64), n = NH * NI + NH + NH + 1;
  if (bin.length !== 4 * n) throw new Error(`the network has ${bin.length / 4} weights, not ${n}`);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const f = new Float32Array(bytes.buffer);
  return { w1: f.subarray(0, NH * NI), b1: f.subarray(NH * NI, NH * NI + NH), w2: f.subarray(NH * NI + NH, NH * NI + 2 * NH), b2: f[NH * NI + 2 * NH] };
}
// Each side's checkers from its own numbering, 4 units a point, then its bar and its borne off; then whose turn it is.
const X = new Float64Array(NI);
function encode(st, toMove) {
  let k = 0;
  for (const side of [0, 1]) {
    const own = st.b[side];
    for (let i = 0; i < 24; i++) {
      const c = own[i];
      X[k++] = c >= 1 ? 1 : 0; X[k++] = c >= 2 ? 1 : 0; X[k++] = c >= 3 ? 1 : 0; X[k++] = c > 3 ? (c - 3) / 2 : 0;
    }
    X[k++] = own[B.BAR] / 2;
    X[k++] = B.borneOff(st, side) / 15;
  }
  X[k++] = toMove === 0 ? 1 : 0; X[k] = toMove === 1 ? 1 : 0;
  return X;
}
const sig = z => 1 / (1 + Math.exp(-z));
// The chance that `side` wins from here, with `toMove` to roll next.
export function chance(net, st, side, toMove) {
  const w = B.winner(st);
  if (w) return w.side === side ? 1 : 0;
  const x = encode(st, toMove);
  let o = net.b2;
  for (let j = 0; j < NH; j++) {
    let z = net.b1[j];
    const row = j * NI;
    for (let i = 0; i < NI; i++) if (x[i]) z += net.w1[row + i] * x[i];
    o += net.w2[j] * sig(z);
  }
  const v = sig(o);
  return side === 0 ? v : 1 - v;
}

// The 21 different rolls and how likely each is: a double 1 in 36, the others 2 in 36.
const ROLLS = [];
for (let a = 1; a <= 6; a++) for (let b = a; b <= 6; b++) ROLLS.push([a, b, a === b ? 1 / 36 : 2 / 36]);

// The best of `cands` ({ seq, after }) for `side`: the network's five favourites each looked at one roll further, every
// roll the other side could throw answered by its best reply. With `until` (a time from `now`), the best looked at so
// far when the time is up; the network's favourite at once with `deep` off.
export function bestOf(net, side, cands, { deep = true, now = () => performance.now(), until = Infinity } = {}) {
  if (!cands.length) return null;
  const ranked = cands.map(p => ({ ...p, v: chance(net, p.after, side, 1 - side) })).sort((a, c) => c.v - a.v);
  if (!deep || ranked.length === 1 || ranked[0].v === 1) return ranked[0];
  let best = ranked[0], bv = -1;
  for (const p of ranked.slice(0, 5)) {
    if (p.v === 1) return p;
    let v = 0;
    for (const [a, b, w] of ROLLS) {
      let worst = 2;
      for (const r of plays(p.after, 1 - side, a, b)) worst = Math.min(worst, chance(net, r.after, side, side));
      v += w * (worst === 2 ? chance(net, p.after, side, side) : worst);
      if (now() > until) return bv < 0 ? p : best;
    }
    if (v > bv) { bv = v; best = p; }
  }
  return best;
}

// The bot's play for a roll at a level (Hard needs the network).
export function botPlay(level, st, side, d1, d2, { net = null, rng = Math.random, now, until } = {}) {
  if (level === 'easy') return easyMove(st, side, d1, d2, rng);
  if (level === 'hard' && net) return bestOf(net, side, plays(st, side, d1, d2), { now, until })?.seq || [];
  return B.botMove(st, side, d1, d2);
}

// The hint: the best way to finish the turn from where it stands (`played` already made from `start`), as the moves still
// to make, by Hard's judgement.
export function hint(net, start, side, seqs, played, opts) {
  const now = B.applySeq(start, side, played);
  const rest = seqs.filter(s => played.every((m, i) => s[i] && s[i].from === m.from && s[i].to === m.to && s[i].die === m.die)).map(s => s.slice(played.length));
  return bestOf(net, side, unique(now, side, rest), opts)?.seq || [];
}
