// My goal's view once their penalty has gone in (the camera in my goal under its roof, looking out to the spot): where it
// stands across the goal, and the camera itself, gliding in or standing there, kept out of everybody's way. In the
// match's metres (x along the pitch, y across it); the scene's z across is -y.
import { GOAL_W } from './ball.js';
import { HALF } from './football.js';

// The view a step to the side of me when I am this near its middle, so it never looks out over my back; never nearer me
// than KEEP_CLEAR across, nor nearer the ball in the net than BALL_CLEAR (whoever fetches it walks round it).
export const KEEP_SIDE = 0.9, KEEP_CLEAR = 0.45, BALL_CLEAR = 1;
// The camera keeps CLEAR across from anybody beside it, less the farther along the pitch he is or the higher over his
// head (a line up him TALL), none from REACH along: never nearer a line up him than 0.65 m.
export const CLEAR = 0.7, REACH = 1.2, TALL = 1.95;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// 1 at CLEAR along the pitch or nearer, 0 from REACH, smooth between: so a push grows and eases off without a jolt.
const fade = d => { const t = clamp((REACH - Math.abs(d)) / (REACH - CLEAR), 0, 1); return t * t * (3 - 2 * t); };
const clearance = (dx, h) => { const t = clamp(1 - Math.abs(dx) / REACH, 0, 1), r = CLEAR * t * t * (3 - 2 * t), up = Math.max(0, h - TALL); return Math.sqrt(Math.max(0, r * r - up * up)); };
// How far along the pitch from somebody the camera at height `h` must stand to be clear of him only `a` across.
const along = (a, h) => {
  const q = Math.min(1, Math.hypot(a, Math.max(0, h - TALL)) / CLEAR);
  let lo = 0, hi = 1;
  for (let k = 0; k < 24; k++) { const t = (lo + hi) / 2; if (t * t * (3 - 2 * t) <= q) lo = t; else hi = t; }
  return REACH * (1 - lo);
};
// In a goal the camera keeps SIDE_GAP from its sides and posts, and may step from OUT in front of its line to IN behind.
const SIDE_GAP = 0.25, OUT = 0.6, IN = 0.8;

// Where the view stands across the goal (in the match's y): a step to the side of me away from the ball in the net
// (whoever fetches it, me too, walks the other way; with it beside me, the side toward the middle), or my other side
// when the post pins it on me (or past me) or by the ball there; with no room either side, my side with more room across.
// Past the ball if it lies on that side, coming back as it is carried out. Kept as I cross the middle, and a step from
// anyone else at its depth, on the side of him the camera is on, less as he walks out: it moves smoothly, never jumping
// across anybody. `ball`: the goal's x, my y, the ball's (`bx`, `by`), the others (`near`); `state` the camera's.
export function keepAcross(ball, state) {
  const ky = ball.y, by = ball.by, at = Math.sign(ball.x) * (HALF + 0.4), now = -state.pos.z, most = GOAL_W / 2 - 0.4;
  const base = s => (s < 0 ? Math.min(0, ky - KEEP_SIDE) : Math.max(0, ky + KEEP_SIDE));
  const spot = s => {
    let y = base(s);
    if (by != null && (by - ky) * s > 0 && Math.abs(y - by) < BALL_CLEAR) y = by + s * BALL_CLEAR;
    return clamp(y, -most, most);
  };
  const room = s => { const y = spot(s); return (y - ky) * s >= KEEP_CLEAR && (by == null || ((y - ky) * (y - by) > 0 && Math.abs(y - by) >= BALL_CLEAR - 0.01)); };
  if (!state.keepSide) {
    const s = by != null && Math.abs(by - ky) > 0.3 ? -Math.sign(by - ky) : ky >= 0 ? -1 : 1;
    const pinned = (spot(s) - ky) * s < KEEP_CLEAR && (spot(-s) - ky) * -s > (spot(s) - ky) * s;
    state.keepSide = room(s) ? s : room(-s) || pinned ? -s : s;
    const y = base(state.keepSide);
    state.aside = new Map();
    state.ballSide = by == null ? 0 : (by - ky) * state.keepSide > 0 && Math.abs(y - by) < BALL_CLEAR ? state.keepSide : Math.sign(y - by) || state.keepSide;
  }
  let y = base(state.keepSide);
  if (by != null && state.ballSide) y += ((state.ballSide > 0 ? Math.max(y, by + BALL_CLEAR) : Math.min(y, by - BALL_CLEAR)) - y) * fade((ball.bx ?? at) - at);
  y = clamp(y, -most, most);
  for (const p of ball.near || []) {
    const f = fade(p.x - at);
    if (!f) { state.aside.delete(p); continue; }
    if (!state.aside.has(p)) state.aside.set(p, state.sides?.get(p) ?? (now >= p.y ? 1 : -1));
    const d = state.sides?.get(p) ?? state.aside.get(p);
    if ((y - p.y) * d < KEEP_SIDE - 0.01) y = clamp(y + (p.y + d * KEEP_SIDE - y) * f, -most, most);
  }
  return y;
}

// The camera at `pos` (the scene's metres, changed in place) put across, out of the way of everybody near it (`bodies`,
// in the match's x and y), each on the side of him it was on when it came that near (`sides`, his y side, kept from frame
// to frame), so it never passes through anybody. In a goal, where its side stops it short of that (one of them pressing
// it into a corner), it steps along the pitch away from him instead, to the end it took first (`sides.along`).
export function clearOf(pos, bodies, sides) {
  let y = -pos.z, pushed = false;
  for (let n = 0; n < 3; n++) {
    let moved = false;
    for (const p of bodies) {
      const r = clearance(pos.x - p.x, pos.y);
      if (!r) { sides.delete(p); sides.along?.delete(p); continue; }
      if (!sides.has(p) || Math.abs(y - p.y) >= r) sides.set(p, Math.sign(y - p.y) || sides.get(p) || 1);
      const s = sides.get(p);
      if ((y - p.y) * s < r) { y = p.y + s * r; moved = true; }
    }
    if (!moved) break;
    pushed = true;
  }
  if (!pushed) return pos;
  let x = pos.x;
  const g = Math.sign(x), most = GOAL_W / 2 - SIDE_GAP, xs = (sides.along ??= new Map());
  if (Math.abs(x) > HALF - OUT && Math.abs(y) > most) {
    const lo = g > 0 ? HALF - OUT : -(HALF + IN), hi = g > 0 ? HALF + IN : -(HALF - OUT);
    y = clamp(y, -most, most);
    for (const p of bodies) {
      const need = along(Math.abs(y - p.y), pos.y);
      if ((x - p.x) * (xs.get(p) ?? Math.sign(x - p.x)) >= need) continue;
      if (!xs.has(p)) xs.set(p, Math.sign(x - p.x) || -g);
      x = clamp(p.x + xs.get(p) * need, lo, hi);
    }
  }
  pos.x = x; pos.z = -y;
  return pos;
}

// A glide's camera at `pos` this frame (changed in place), clear of everybody as clearOf says, and smoothly: how far it
// was put aside last frame (`g.dx`, `g.dz`) eases off as they move away rather than snapping back.
export function clearGlide(g, pos, bodies, sides, dt) {
  const e = Math.exp(-dt * 3), q = clearOf({ x: pos.x + (g.dx || 0) * e, y: pos.y, z: pos.z + (g.dz || 0) * e }, bodies, sides);
  g.dx = q.x - pos.x; g.dz = q.z - pos.z;
  pos.x = q.x; pos.z = q.z;
  return pos;
}
