// How a checker travels: along its player's own way round the board, one point at a time. Yours go from the far right to
// the far left, down to the near left and back to the near right; the bot's go the other way round. Every step is a
// small lift, across to the next point, and down onto it (or onto whatever lies there). Plain numbers, so a test can
// follow every checker frame by frame; the view only plays them.
import { S, BAR, OFF, column, slot, solids, stacks } from './bglayout.js';

const { CR, CT, PW } = S;
// Seconds from one point to the next; longer ways take longer, though not by as much.
export const STEP = 0.17;
// The last one, onto its place, is slower, so it comes down softly.
export const DOWN = 1.5;
const UNDER = S.FIELD + 0.0003, REACH = 2 * CR - 0.0002, CLEAR = 0.0015, LOW = 0.007, HIGH = 0.03;
// How far from the board's middle line a checker is as it goes down (or up) the left edge from one half to the other:
// where the fifth checker of a pile lies.
const TURN = Math.abs(slot(0, 0, 4)[2]), DEEP = Math.abs(slot(0, 0, 0)[2]);
const clamp = u => Math.min(1, Math.max(0, u)), smooth = u => { const k = clamp(u); return k * k * (3 - 2 * k); }, mix = (a, b, u) => a + (b - a) * u;
// Up first, then across, then down.
const across = u => smooth((u - 0.14) / 0.72), lift = u => smooth(u / 0.3) * smooth((1 - u) / 0.3);
const walls = solids().slice(1);

// The highest thing a checker lying over [x, z] would touch. `things`: [x, z, top, reach] of every checker and die.
function groundAt(x, z, things, boxes) {
  let y = 0;
  if (boxes) for (const [mn, mx] of walls) if (x > mn[0] - CR && x < mx[0] + CR && z > mn[2] - CR && z < mx[2] + CR) y = Math.max(y, mx[1]);
  for (const [px, pz, top, reach = REACH] of things) if (Math.hypot(x - px, z - pz) < reach) y = Math.max(y, top);
  return y;
}

// Where the move `m` ({ from, to, hit }) of `side`'s ends. A checker that hits first lands beside the one it hits.
const endOf = (st, side, m) => (m.to === OFF ? slot(side, OFF, 15 - st.b[side].reduce((a, n) => a + n, 0)) : slot(side, m.to, st.b[side][m.to] + (m.hit ? 1 : 0)));
// Every place the checker sets down on for that move, where it lies now first: each point on the way, the place it ends
// on last. Coming in from the bar it goes straight to its point.
export function stops(st, side, m) {
  const start = slot(side, m.from, st.b[side][m.from] - 1), end = endOf(st, side, m);
  if (m.from === BAR) return [start, end];
  const last = Math.max(m.to, 0), things = stacks(without(st, side, m.from)), d0 = Math.abs(start[2]), d1 = Math.min(DEEP, Math.abs(end[2])), out = [start];
  const turns = m.from > 11 && last < 12;
  const depth = i => (!turns ? mix(d0, d1, (m.from - i) / (m.from - last || 1))
    : i > 11 ? mix(d0, TURN, (m.from - i) / (m.from - 12)) : mix(TURN, d1, (11 - i) / (11 - last)));
  for (let i = m.from - 1; i > (m.to === OFF ? -1 : m.to); i--) {
    const [x, e] = column(side === 0 ? i : 23 - i), z = e * depth(i);
    out.push([x, Math.max(UNDER, groundAt(x, z, things, false)), z]);
  }
  out.push(end);
  return out;
}
function without(st, side, from) {
  const b = [st.b[0].slice(), st.b[1].slice()];
  b[side][from]--;
  return { b };
}

// One lift across from `a` to `b` in `dur` seconds: u (0 to 1) => [x, y, z, turn], high enough to clear `things` and the
// board's walls, `least` at least. `turn` goes from 0 (flat) to 1 (stood on its edge, as in the tray).
function arc(a, b, things, { least = LOW, stand = false } = {}) {
  const at = s => [mix(a[0], b[0], s), mix(a[1], b[1], s), mix(a[2], b[2], s)], edge = u => (stand ? smooth((u - 0.1) / 0.7) : 0);
  let high = least;
  for (let k = 1; k < 60; k++) {
    const u = k / 60, up = lift(u), p = at(across(u)), need = groundAt(p[0], p[2], things, true) + CR * Math.sin(edge(u) * Math.PI / 2) - p[1];
    if (need > 1e-6 && up > 0.02) high = Math.max(high, need / up + CLEAR);
  }
  return u => { const p = at(across(u)); p[1] += high * lift(u); return [...p, edge(u)]; };
}
const lasts = (a, b) => STEP * Math.max(1, Math.hypot(b[0] - a[0], b[2] - a[2]) / PW) ** 0.6;

// The whole move: `tracks`, one per checker that moves ({ side, idx, k }: which one it is before the move), each with
// `at`: seconds => [x, y, z, turn]; and `dur`, the seconds it all takes. Nothing else on the board moves. `dice`: [x, z,
// top, reach] of the dice lying there, passed over. `hang`: where a checker let go by hand hangs: it goes down onto its
// place, or, if it goes further (`on`), stays up there while a checker it hit leaves.
export function travel(st, side, m, { dice = [], hang = null, on = false } = {}) {
  const stays = !!hang && on, way = !hang ? stops(st, side, m) : stays ? [hang] : [hang, endOf(st, side, m)], end = way[way.length - 1];
  const things = [...stacks(without(st, side, m.from)), ...dice], segs = [];
  let t = 0;
  const add = (list, dur, pose, wait = 0) => { list.push({ t0: t + wait, dur, pose }); return t + wait + dur; };
  way.slice(1).forEach((b, i) => {
    const a = way[i];
    if (m.to === OFF && b === end) {
      const above = [b[0], b[1] + 2 * CR + 0.002, b[2]];
      t = add(segs, lasts(a, above) * 2.4, arc(a, above, things, { stand: true }));
      t = add(segs, STEP * 1.5, u => [b[0], mix(above[1], b[1], smooth(u)), b[2], 1]);
    } else t = add(segs, lasts(a, b) * (b === end ? DOWN : 1), arc(a, b, things));
  });
  const tracks = [{ side, idx: m.from, k: st.b[side][m.from] - 1, at: play(segs, way[0]) }];
  if (m.hit) {
    // The one it hit is lifted to the bar, then it takes its place.
    const them = 1 - side, idx = 23 - m.to, home = slot(side, m.to, 0), from = slot(them, idx, 0), bar = slot(them, BAR, st.b[them][BAR]), gone = [];
    const others = [...things.filter(p => Math.hypot(p[0] - from[0], p[1] - from[2]) > 1e-4), [end[0], end[2], end[1] + CT]];
    const over = add(gone, lasts(from, bar) * 1.4, arc(from, bar, others, { least: HIGH }), 0.05);
    tracks.push({ side: them, idx, k: 0, at: play(gone, from) });
    if (!stays) add(segs, STEP * 1.5, u => [0, 1, 2].map(k => mix(end[k], home[k], smooth(u))).concat(0), over - t - STEP * 1.2);
    t = stays ? over : over + STEP * 0.3;
  }
  return { tracks, dur: t, stops: way };
}

// Seconds between one leg of a turn and the next.
const LEG = 0.14;
// A whole turn: `side`'s moves in a row, each a leg of its own, after the one before. `table`: { piles, off }, the checkers
// themselves as they lie ([side][place] and [side], the topmost last); they change places in it at once. One let go by
// hand (`hang`: where) is the only one that moves. Gives { legs, dur }, each leg { t0, dur, moved } and in `moved` each
// checker of it: { it, at: seconds => [x, y, z, turn], out: borne off }.
export function playOut(table, side, moves, { dice, hang = null } = {}) {
  const { piles, off } = table;
  let t = 0;
  const legs = moves.map((m, i) => {
    const last = i === moves.length - 1, { tracks, dur } = travel({ b: piles.map(p => p.map(q => q.length)) }, side, m, { dice, hang, on: !last });
    const moved = tracks.map(({ side: o, idx, at }) => {
      const it = piles[o][idx].pop(), out = o === side && m.to === OFF;
      (o !== side ? piles[o][BAR] : out ? off[side] : piles[side][m.to]).push(it);
      return { it, at, out };
    });
    const leg = { t0: t, dur, moved };
    t += dur + (last || hang ? 0 : LEG);
    return leg;
  });
  return { legs, dur: t };
}
function play(segs, start) {
  return t => {
    let s = null;
    for (const g of segs) if (g.t0 <= t) s = g;
    return s ? s.pose(clamp((t - s.t0) / s.dur)) : [...start, 0];
  };
}
