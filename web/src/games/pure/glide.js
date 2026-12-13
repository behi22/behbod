// A camera's glide from one view to the next, in the scene's metres (x along the pitch, y up, z across the pitch, the
// near touchline at +z). It passes through points chosen so that it goes into or out of a goal only through its mouth,
// beside the keeper; turns round the far way on a big turn, looking across the pitch rather than at the stands; and
// rises a little over a long move, over the players' heads. What it looks at moves between the two views' own points.
import { GOAL_W, GOAL_H, NET_D, netDepth } from './ball.js';
import { HALF } from './football.js';

const lerp = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t });
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const flat = (from, to) => { const x = to.x - from.x, z = to.z - from.z, d = Math.hypot(x, z) || 1; return { x: x / d, z: z / d }; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// Inside a goal: past its line, in front of its net, between its posts and under its bar (with `m` metres to spare).
export function inGoal(p, m = 0) {
  const d = Math.abs(p.x) - HALF;
  return d > -m && d < netDepth(clamp(p.y, 0, GOAL_H)) + m && Math.abs(p.z) < GOAL_W / 2 + m && p.y < GOAL_H + m;
}

// Behind a goal's net, low (between it and the boards).
const behind = p => Math.abs(p.x) > HALF + NET_D - 0.1 && Math.abs(p.z) < GOAL_W / 2 + 1.5 && p.y < GOAL_H + 1.5;
// The points a glide from view `a` to view `b` passes through ({ pos, look } each): positions P and what it looks at L,
// one for one, and `side`, the side of the keeper (+1 or -1 across) it goes into a goal by. `keeperZ`: across the goal,
// where the keeper is in a goal it goes into or out of; `side`, given, is kept as he moves, held to the room there is
// on it, never swapped for his other side (that would take the way in across him).
export function glidePath(a, b, keeperZ = 0, side = 0) {
  const P = [a.pos], L = [a.look], into = inGoal(b.pos, 0.3), out = inGoal(a.pos, 0.3), d = dist(a.pos, b.pos);
  const fa = flat(a.pos, a.look), fb = flat(b.pos, b.look), opposite = fa.x * fb.x + fa.z * fb.z < -0.3;
  // Into or out of a goal: a step to the side of the keeper (the side the view in the goal is on, if there is room),
  // just behind the line, then out in front of it, low under the bar, so it passes him square across the line.
  const most = GOAL_W / 2 - 0.5, across = (p, s = Math.sign(p.z - keeperZ) || 1) => clamp(keeperZ + (Math.abs(keeperZ + s * 1.3) <= most ? s : -s) * 1.3, -most, most);
  const inner = (p, z) => ({ x: Math.sign(p.x) * (HALF + 0.3), y: clamp(p.y, 1.2, 1.5), z }), mouth = (p, z) => ({ x: Math.sign(p.x) * (HALF - 1.1), y: clamp(p.y, 1.2, GOAL_H - 0.35), z });
  if (out) { const z = across(a.pos); P.push(inner(a.pos, z), mouth(a.pos, z)); L.push(lerp(a.look, b.look, 0.1), lerp(a.look, b.look, 0.25)); }
  if (behind(a.pos) && !behind(b.pos)) { P.push({ x: Math.sign(a.pos.x) * (HALF + 0.3), y: GOAL_H + 1.2, z: a.pos.z }); L.push(lerp(a.look, b.look, 0.2)); }
  if (opposite) {
    // Round by the near side, high, looking at what lies between the two views.
    const c = lerp(a.look, b.look, 0.5);
    P.push({ x: c.x, y: Math.max(a.pos.y, b.pos.y, 3), z: Math.min(c.z + Math.max(5, d / 2), 12) }); L.push(c);
  } else if (!into && !out && d > 6) {
    const mid = lerp(a.pos, b.pos, 0.5);
    mid.y += Math.min(2.5, d * 0.1);
    P.push(mid); L.push(lerp(a.look, b.look, 0.5));
  }
  // Over the bar to or from behind the net.
  const over = p => ({ x: Math.sign(p.x) * (HALF + 0.3), y: GOAL_H + 1.2, z: p.z });
  if (behind(b.pos) && !behind(a.pos)) { P.push(over(b.pos)); L.push(lerp(a.look, b.look, 0.8)); }
  if (into) {
    if (!side) { side = Math.sign(b.pos.z - keeperZ) || 1; if (Math.abs(keeperZ + side * 1.3) > most) side = -side; }
    const z = clamp(keeperZ + side * 1.3, -most, most);
    P.push(mouth(b.pos, z), inner(b.pos, z)); L.push(lerp(a.look, b.look, 0.75), lerp(a.look, b.look, 0.9));
  } else side ||= Math.sign(b.pos.z - keeperZ) || 1;
  P.push(b.pos); L.push(b.look);
  return { P, L, side };
}
// How far a glide's points are along it, first to last.
export const pathLength = ({ P }) => P.slice(1).reduce((s, p, i) => s + dist(P[i], p), 0);

// The curve through points A between A[i] and A[i + 1], at t (0 to 1): Catmull-Rom, each end's lean scaled to the share
// of its two stretches this one is, so a short stretch beside a long one never swings wide (evenly spaced, the same).
const cr = (A, i, t) => {
  const n = A.length - 1, p1 = A[i], p2 = A[i + 1], d = dist(p1, p2);
  const p0 = A[Math.max(0, i - 1)], p3 = A[Math.min(n, i + 2)], w1 = d / ((i > 0 ? dist(p0, p1) : d) + d || 1), w2 = d / (d + (i + 2 <= n ? dist(p2, p3) : d) || 1);
  const t2 = t * t, t3 = t2 * t, h00 = 2 * t3 - 3 * t2 + 1, h10 = t3 - 2 * t2 + t, h01 = 3 * t2 - 2 * t3, h11 = t3 - t2;
  const f = k => h00 * p1[k] + h10 * (p2[k] - p0[k]) * w1 + h01 * p2[k] + h11 * (p3[k] - p1[k]) * w2;
  return { x: f('x'), y: f('y'), z: f('z') };
};
// Where the glide is at `e` (0 to 1, its share of the way along): its position and what it looks at, on curves through
// the points, at an even pace along the way and round its turn (the curves are walked in small steps and measured, a
// radian turned counting as TURN_M metres gone), so a big turn over a short way is never crammed into a few frames.
const STEPS = 64, TURN_M = 4;
export function glideAt({ P, L }, e) {
  const n = P.length - 1;
  if (n === 1) return { pos: lerp(P[0], P[1], e), look: lerp(L[0], L[1], e) };
  const curve = (A, f) => { const i = Math.min(n - 1, Math.floor(f * n)); return cr(A, i, f * n - i); };
  const pts = Array.from({ length: STEPS + 1 }, (_, k) => curve(P, k / STEPS)), lks = Array.from({ length: STEPS + 1 }, (_, k) => curve(L, k / STEPS)), len = [0];
  const way = k => { const x = lks[k].x - pts[k].x, y = lks[k].y - pts[k].y, z = lks[k].z - pts[k].z, d = Math.hypot(x, y, z) || 1; return { x: x / d, y: y / d, z: z / d }; };
  for (let k = 1; k <= STEPS; k++) { const u = way(k - 1), w = way(k); len.push(len[k - 1] + dist(pts[k - 1], pts[k]) + TURN_M * Math.acos(clamp(u.x * w.x + u.y * w.y + u.z * w.z, -1, 1))); }
  const goal = clamp(e, 0, 1) * len[STEPS];
  let k = 1;
  while (k < STEPS && len[k] < goal) k++;
  const f = (k - 1 + (len[k] > len[k - 1] ? (goal - len[k - 1]) / (len[k] - len[k - 1]) : 1)) / STEPS;
  return { pos: curve(P, f), look: curve(L, f) };
}
// Eased in and out, at most half again its average pace.
export const ease = u => u * u * (3 - 2 * u);
// A glide's seconds: longer for a longer way and a bigger turn (in degrees), short while the ball is in play.
export const glideTime = (len, turn = 0, live = false) => clamp(0.6 + len / 45 + (0.6 * turn) / 180, 0.6, live ? 0.9 : 1.8);
// How far round a glide turns, in degrees: from where the first view looks across the pitch to where the last does.
export function pathTurn({ P, L }) {
  const a = flat(P[0], L[0]), b = flat(P.at(-1), L.at(-1));
  return (Math.acos(clamp(a.x * b.x + a.z * b.z, -1, 1)) * 180) / Math.PI;
}
