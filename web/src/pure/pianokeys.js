// The piano's keyboard laid flat: where every key lies, as fractions of the width, which key is under a finger, and which
// part of the keyboard fits a small screen.
export const LOW = 21, HIGH = 108;
const BLACK = new Set([1, 3, 6, 8, 10]);
export const isBlack = m => BLACK.has(m % 12);
// How far a black key sits from the middle of the gap it covers, in white keys: C sharp and F sharp to the left, D sharp and
// A sharp to the right, as on a real piano.
const LEAN = { 1: -0.1, 3: 0.1, 6: -0.13, 8: 0, 10: 0.13 }, WIDE = 0.58;
const SAID = ['C', 'C sharp', 'D', 'D sharp', 'E', 'F', 'F sharp', 'G', 'G sharp', 'A', 'A sharp', 'B'];
export const saidName = m => `${SAID[m % 12]} ${Math.floor(m / 12) - 1}`;

const made = new Map();
// Every key from `lo` to `hi` (both white): { m, black, x, w }, the white ones first.
export function keyboard(lo = LOW, hi = HIGH) {
  const id = lo * 200 + hi;
  if (made.has(id)) return made.get(id);
  const whites = [], blacks = [];
  for (let m = lo; m <= hi; m++) if (!isBlack(m)) whites.push(m);
  const w = 1 / whites.length;
  for (let m = lo; m <= hi; m++) if (isBlack(m)) blacks.push({ m, black: true, x: (whites.indexOf(m - 1) + 1 + LEAN[m % 12] - WIDE / 2) * w, w: WIDE * w });
  const keys = [...whites.map((m, i) => ({ m, black: false, x: i * w, w })), ...blacks], at = new Map(keys.map(k => [k.m, k]));
  const out = { lo, hi, whites: whites.length, keys, at: m => at.get(m) || null };
  made.set(id, out);
  return out;
}

// The key at (x, y), both 0 to 1 across the keyboard and down it: a black one down to `deep`, a white one below and between.
export function keyAt(board, x, y, deep = 0.62) {
  if (!(x >= 0 && x < 1)) return null;
  if (y <= deep) { const b = board.keys.find(k => k.black && x >= k.x && x < k.x + k.w); if (b) return b.m; }
  return board.keys[Math.floor(x * board.whites)].m;
}

// A key struck low on its length is struck harder: a finger or a mouse has nothing else to say how hard.
export const strength = y => 0.35 + 0.6 * Math.max(0, Math.min(1, y));

const step = (m, d) => { for (m += d; isBlack(m); m += d); return m; };
// The keyboard a song needs: whole octaves round its notes, four of them at least.
export function rangeOf(low, high) {
  let lo = Math.floor(low / 12) * 12, hi = Math.floor(high / 12) * 12 + 11;
  while (hi - lo < 47) { if (lo > 24) lo -= 12; else hi += 12; }
  return [Math.max(LOW, lo), Math.min(HIGH, hi)];
}

// A part of the keyboard `whites` white keys wide with `midis` in it as well as can be: where it is now if they are in it
// already, else moved so they stand in its middle, never past an end. Returns its lowest key.
export function windowFor(midis, whites, from) {
  const lowest = f => { let hi = f; for (let i = 1; i < whites; i++) hi = step(hi, 1); return hi; };
  const last = (() => { let m = HIGH; for (let i = 1; i < whites; i++) m = step(m, -1); return m; })();
  const fit = f => Math.max(LOW, Math.min(last, f));
  from = fit(from);
  if (!midis.length) return from;
  const a = Math.min(...midis), b = Math.max(...midis);
  if (a >= from && b <= lowest(from)) return from;
  let f = isBlack(a) ? a - 1 : a, room = whites;
  for (let m = f; m <= b && room > 0; m++) if (!isBlack(m)) room--;
  for (let i = 0; i < Math.floor(room / 2) && f > LOW; i++) f = step(f, -1);
  return fit(f);
}
export function windowEnd(from, whites) { let hi = from; for (let i = 1; i < whites && hi < HIGH; i++) hi = step(hi, 1); return hi; }

// The flat top of a key of the grand (blender/zones/grand.py), in metres from the middle of the keyboard's back end and the height the
// house counts its keys from: [left, right, back, front, up].
const ALL = keyboard(), WIDE_88 = 1.36;
export function topOf(m) {
  const { x, w, black } = ALL.at(m), in_ = black ? 0.0031 : 0.0008, l = (x - 0.5) * WIDE_88 + in_, r = (x + w - 0.5) * WIDE_88 - in_;
  return black ? [l, r, 0.003, 0.0735, 0.0185] : [l, r, 0.003, 0.159, -0.001];
}
