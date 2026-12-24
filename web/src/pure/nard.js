// The backgammon set on the balcony: how it is laid out, and the soft shade its pieces throw, worked out from their shape.
import { S, CUP, slot, OFF, BAR } from '../games/pure/bglayout.js';

// ---------- a thing standing on or hanging over the board, taken as an upright round block ----------
// How much of the open sky it hides from a point of a level surface `d` from its axis, both in its own radii: `near` for a
// block that stands on the surface and is `h` high, `far` for what lies under one that hangs `h` up, to be taken off again.
export function hides(d, h, steps = 24) {
  let near = 0, far = 0;
  const inside = d < 1, wide = inside ? Math.PI : Math.asin(1 / d), h2 = h * h;
  for (let i = 0; i < steps; i++) {
    const a = ((i + 0.5) / steps) * wide, along = d * Math.cos(a), half = Math.sqrt(Math.max(0, 1 - (d * Math.sin(a)) ** 2));
    const d1 = inside ? 0 : along - half, d2 = inside ? half - along : along + half;
    near += h2 / (h2 + d1 * d1 || 1); far += h2 / (h2 + d2 * d2 || 1);
  }
  const share = wide / Math.PI / steps;
  return [near * share, far * share];
}
// The same as a small picture for the graphics card: across it the distance, up it the height, both finer near nothing.
export const HIDES = { w: 96, h: 48, far: 7, high: 9 };
export function* hidesPicture() {
  const { w, h, far, high } = HIDES, out = new Float32Array(w * h * 2);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) out.set(hides(far * ((i + 0.5) / w) ** 2, high * ((j + 0.5) / h) ** 2), (j * w + i) * 2);
    yield;
  }
  return out;
}

// The part of the table its shade is drawn for, in the board's axes: [x0, z0, x1, z1], the board and the cup beside it.
export const SHADED = [-0.42, -0.31, 0.52, 0.31];
// The heights it is drawn for: the table, a playing field, and a hair (`HAIR`) over the first and the second checker on it
// (about the rails, too), so that nobody's top lies in the shade of the thing itself.
export const HAIR = 0.0006;
const top = k => slot(0, 0, 5 * k)[1] + S.CT + HAIR;
export const LEVELS = [0, S.FIELD, top(0), top(1)];

// What throws shade: [x, z, its foot, its top, its radius] of a thing at `p` ([x, y, z], its own middle or foot).
export const blocks = {
  // `flat`: how flat it lies (1) or how much it stands on its edge (0), as those borne off do in the tray.
  checker: ([x, y, z], flat) => (flat > 0.5 ? [x, z, y, y + S.CT, S.CR] : [x, z, y - S.CR, y + S.CR, S.CR * 0.6]),
  die: ([x, y, z]) => [x, z, y - S.DS / 2, y + S.DS / 2, S.DS * 0.56],
  // `up`: 1 as it stands, 0 on its side, less than that mouth down.
  cup: ([x, y, z], up) => { const lies = Math.sqrt(Math.max(0, 1 - up * up)), a = up * CUP.h, r = CUP.r * lies; return [x, z, Math.min(y, y + a) - r, Math.max(y, y + a) + r, CUP.r]; },
};

// How the set stands in the house: the opening position, [side, place, how many-th], thirty checkers.
export function opening(st) {
  const out = [];
  for (const side of [0, 1]) {
    let n = 0;
    for (let i = 0; i <= BAR; i++) for (let k = 0; k < st.b[side][i]; k++, n++) out.push([side, slot(side, i, k)]);
    for (let k = 0; n < 15; k++, n++) out.push([side, slot(side, OFF, k)]);
  }
  return out;
}

// By day the lanterns give a third of their evening glow. `k`: the daylight outside, 0 to 1.
export function lit(k) { const u = Math.min(1, Math.max(0, (k - 0.32) / 0.22)); return 1 - 0.67 * u * u * (3 - 2 * u); }
// A flame that stirs a little, slowly.
export const flicker = t => 1 + 0.05 * Math.sin(t * 1.7) + 0.035 * Math.sin(t * 4.3 + 1.3) + 0.02 * Math.sin(t * 7.9 + 0.4);
