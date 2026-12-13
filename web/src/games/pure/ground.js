// The ground round the pitch as a ball out of play meets it: the boards (their faces and their top), the dugouts on the
// near side and the stands, where a fan catches it, holds it up and throws it back when it is wanted. stadium.js builds
// them all to these numbers. Meters on the sim's axes (x goal to goal, y across with the near side negative, z up); the
// pitch's half length and half width are passed in. Plain numbers only, tested headless.
import { R, stepBall, launch } from './ball.js';

// The boards: set back from the goal lines (`end`) and the touchlines (`side`), 0.9 m high and 12 cm thick.
export const BOARD = { end: 2.2, side: 1.8, h: 0.9, t: 0.12 };
// The stands, from `gap` behind the boards: rows `rise` up and `deep` back, ten round three sides and four on the near
// side's open terrace. A standing fan's hands reach `reach` above his step.
export const STAND = { gap: 2.2, rise: 0.42, deep: 0.85, rows: 10, near: 4, reach: 2.0 };
// The dugouts on the near side, their middles along the touchline and how far out from it.
export const DUGOUT = { at: [-6.5, 6.5], out: 2.6 };
// How long a fan takes to lift the ball up over his head (a ball caught further back is passed down over the fans' heads
// to the front row, `DOWN` meters a second), and holds it there before he throws it back (HOLD, less the longer it took
// to reach him, HOLD_MIN at least); it is thrown to land `SHORT` before where it is wanted (it rolls on to it), or from
// further off `THROW` meters out toward it, never off the pitch (where the officials run, by the boards), and is in the
// air AIR seconds at most. One going along the top of the boards slower than TAKE meters a second is taken off them.
export const LIFT = 0.35, DOWN = 6, HOLD = 0.7, HOLD_MIN = 0.25, SHORT = 1, THROW = 20, AIR = 2, TAKE = 2.5;

// Everything solid a dead ball meets, as boxes [x0, x1, y0, y1, z0, z1], made once for a pitch.
const solids = new Map();
function solidsFor(half, wide) {
  const key = `${half},${wide}`;
  if (solids.has(key)) return solids.get(key);
  const bx = half + BOARD.end, by = wide + BOARD.side, t = BOARD.t / 2, h = BOARD.h, out = [];
  out.push([-bx, bx, by - t, by + t, 0, h], [-bx, bx, -by - t, -by + t, 0, h], [bx - t, bx + t, -by, by, 0, h], [-bx - t, -bx + t, -by, by, 0, h]);
  // A dugout: its back wall, the glass roof and sides, the bench and its back (as stadium.js builds them).
  for (const x of DUGOUT.at) {
    const y = -(wide + DUGOUT.out);
    out.push([x - 3, x + 3, y - 0.96, y - 0.84, 0, 1.9], [x - 3.1, x + 3.1, y - 0.95, y + 0.95, 1.88, 1.96],
      [x - 3.04, x - 2.96, y - 0.95, y + 0.95, 0, 1.9], [x + 2.96, x + 3.04, y - 0.95, y + 0.95, 0, 1.9],
      [x - 2.8, x + 2.8, y - 0.8, y - 0.3, 0, 0.445], [x - 2.8, x + 2.8, y - 0.84, y - 0.76, 0.445, 0.95]);
  }
  solids.set(key, out);
  return out;
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// The ball off one box: out of it along the nearest way, its pace toward it turned back at `e` and the rest kept at
// `slide`. A center already inside (a ball fast enough to pass the face between two steps) goes back out the face it
// came in through.
function offBox(b, [x0, x1, y0, y1, z0, z1], e = 0.45, slide = 0.8) {
  if (b.x < x0 - R || b.x > x1 + R || b.y < y0 - R || b.y > y1 + R || b.z < z0 - R || b.z > z1 + R) return false;
  let nx = b.x - clamp(b.x, x0, x1), ny = b.y - clamp(b.y, y0, y1), nz = b.z - clamp(b.z, z0, z1), d = Math.hypot(nx, ny, nz);
  if (d >= R) return false;
  if (d < 1e-9) {
    const depth = [[b.vx > 0 ? b.x - x0 : x1 - b.x, 0], [b.vy > 0 ? b.y - y0 : y1 - b.y, 1], [b.vz > 0 ? b.z - z0 : z1 - b.z, 2]].sort((u, v) => u[0] - v[0])[0];
    const k = depth[1], s = -Math.sign([b.vx, b.vy, b.vz][k] || 1);
    nx = k === 0 ? s : 0; ny = k === 1 ? s : 0; nz = k === 2 ? s : 0;
    if (k === 0) b.x = s > 0 ? x1 + R : x0 - R; else if (k === 1) b.y = s > 0 ? y1 + R : y0 - R; else b.z = s > 0 ? z1 + R : z0 - R;
  } else {
    nx /= d; ny /= d; nz /= d;
    b.x += nx * (R - d); b.y += ny * (R - d); b.z += nz * (R - d);
  }
  const vn = b.vx * nx + b.vy * ny + b.vz * nz;
  if (vn < 0) {
    const tx = b.vx - vn * nx, ty = b.vy - vn * ny, tz = b.vz - vn * nz;
    b.vx = tx * slide - vn * e * nx; b.vy = ty * slide - vn * e * ny; b.vz = tz * slide - vn * e * nz;
    b.wx *= 0.5; b.wy *= 0.5; b.wz *= 0.5;
  }
  return true;
}

// The ball off the boards and the dugouts (what it met, for its sound).
export function offGround(b, half, wide) {
  if (Math.abs(b.x) < half + BOARD.end - 1 && Math.abs(b.y) < wide + BOARD.side - 1) return false;
  let hit = false;
  for (const s of solidsFor(half, wide)) if (offBox(b, s)) hit = true;
  return hit;
}

// The stand a point is in front of or over, if any: how far into it from its front (negative in front), its row and its
// step's top, how many rows it has (ten round three sides with a back wall, four on the near side), and the way out
// from the pitch.
export function standAt(x, y, half, wide) {
  const sideFront = wide + BOARD.side + STAND.gap, endFront = half + BOARD.end + STAND.gap;
  let into, rows, ux = 0, uy = 0;
  if (Math.abs(y) >= sideFront - 0.6 && Math.abs(x) <= endFront + 4) { into = Math.abs(y) - sideFront; rows = y < 0 ? STAND.near : STAND.rows; uy = Math.sign(y); }
  else if (Math.abs(x) >= endFront - 0.6 && Math.abs(y) <= sideFront) { into = Math.abs(x) - endFront; rows = STAND.rows; ux = Math.sign(x); }
  else return null;
  const row = Math.floor(into / STAND.deep);
  return { into, row, rows, top: row < 0 ? 0 : row >= rows ? Infinity : STAND.rise * (row + 1), ux, uy };
}

// Where a fan in the front row nearest (x, y) holds a ball up.
function frontRow(x, y, half, wide) {
  const sideFront = wide + BOARD.side + STAND.gap, endFront = half + BOARD.end + STAND.gap, z = STAND.rise + STAND.reach - 0.1;
  return sideFront - Math.abs(y) < endFront - Math.abs(x)
    ? { x: clamp(x, -endFront - 3, endFront + 3), y: Math.sign(y || 1) * (sideFront + 0.5), z }
    : { x: Math.sign(x || 1) * (endFront + 0.5), y: clamp(y, -sideFront + 0.5, sideFront - 0.5), z };
}
// A ball lost out of the ground: a fan in the front row nearest `near` has one and holds it up to throw it back.
export function fromCrowd(b, near, half, wide) {
  const at = frontRow(near.x, near.y, half, wide);
  Object.assign(b, at, { vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, inNet: false, crowd: { t: LIFT, lift: LIFT, thrown: false, from: at, at } });
}

// A dead ball beyond the boards that comes within a fan's reach (over a step at most `reach` above it, in front of the
// front row low enough to lean down for, or at a back wall under the roof) is caught; it is held up in the front row.
function catchAt(b, half, wide) {
  if (Math.abs(b.x) < half + BOARD.end + BOARD.t / 2 + R && Math.abs(b.y) < wide + BOARD.side + BOARD.t / 2 + R) return null;
  const s = standAt(b.x, b.y, half, wide);
  if (!s) return null;
  const past = s.row >= s.rows;
  if (past && (s.rows === STAND.near || b.z > STAND.rise * STAND.rows + 5.5)) return null;
  if (!(past || (s.into < 0 ? s.into > -0.6 && b.z < 1.4 : b.z <= s.top + STAND.reach))) return null;
  return frontRow(b.x, b.y, half, wide);
}

// A step of a ball out of play: in flight or rolling (off the goals, the boards, the dugouts and anyone in the way, as
// the caller sees to), or in a fan's hands. Caught, it is lifted (or passed down) to where he holds it up and stays there
// until `back` says where to throw it (a point on the pitch), held up a while first (see HOLD). Returns its sounds.
export function stepDead(b, dt, half, wide, back = null) {
  const c = b.crowd;
  if (c && !c.thrown) {
    c.t += dt;
    const k = Math.min(1, c.t / c.lift), e = k * k * (3 - 2 * k);
    Object.assign(b, { x: c.from.x + (c.at.x - c.from.x) * e, y: c.from.y + (c.at.y - c.from.y) * e, z: c.from.z + (c.at.z - c.from.z) * e, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0 });
    if (back && c.t >= Math.max(c.lift + HOLD_MIN, LIFT + HOLD)) {
      const dx = back.x - b.x, dy = back.y - b.y, d = Math.hypot(dx, dy) || 1, short = SHORT + Math.max(0, d - SHORT - THROW);
      Object.assign(b, launch(b, clamp(back.x - (dx / d) * short, -half, half), clamp(back.y - (dy / d) * short, -wide, wide), R, Math.min(AIR, 0.8 + d / 10), half + 50));
      c.thrown = true;
    }
    return [];
  }
  const ev = stepBall(b, dt, half), on = offGround(b, half, wide);
  if (on) ev.push('board');
  // Come to rest behind the boards, or slow on top of them (or of a dugout), it is picked up by the nearest fan in the
  // front row.
  const speed = Math.hypot(b.vx, b.vy, b.vz), still = (speed < 0.05 && (b.z < R + 0.01 || on)) || (on && b.z > BOARD.h && speed < TAKE);
  if (!c) {
    const at = catchAt(b, half, wide) || (still && !reachable(b, half, wide) && inGround(b, half, wide) ? frontRow(b.x, b.y, half, wide) : null);
    if (at) b.crowd = { t: 0, lift: Math.max(LIFT, Math.hypot(at.x - b.x, at.y - b.y, at.z - b.z) / DOWN), thrown: false, from: { x: b.x, y: b.y, z: b.z }, at };
  } else if (reachable(b, half, wide)) b.crowd = null;
  return ev;
}
// Whether a point is inside the ground (the stands' backs, the near terrace's back row), not out of it.
export const inGround = (b, half, wide) => Math.abs(b.x) < half + BOARD.end + STAND.gap + STAND.rows * STAND.deep && b.y < wide + BOARD.side + STAND.gap + STAND.rows * STAND.deep && b.y > -(wide + BOARD.side + STAND.gap + STAND.near * STAND.deep);

// Whether a ball out of play can be reached from the pitch side of the boards (else it is behind them).
export const reachable = (b, half, wide) => Math.abs(b.x) < half + BOARD.end - BOARD.t / 2 && Math.abs(b.y) < wide + BOARD.side - BOARD.t / 2;
