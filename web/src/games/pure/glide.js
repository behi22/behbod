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
// one for one. `keeperZ`: across the goal, where the keeper is in a goal it goes into or out of.
export function glidePath(a, b, keeperZ = 0) {
  const P = [a.pos], L = [a.look], into = inGoal(b.pos, 0.3), out = inGoal(a.pos, 0.3), d = dist(a.pos, b.pos);
  const fa = flat(a.pos, a.look), fb = flat(b.pos, b.look), opposite = fa.x * fb.x + fa.z * fb.z < -0.3;
  // In front of the goal line, low under the bar, a step to the side of the keeper.
  const mouth = p => ({ x: Math.sign(p.x) * (HALF - 1.1), y: clamp(p.y, 1.2, GOAL_H - 0.35), z: clamp(keeperZ + (keeperZ > 0 ? -1.3 : 1.3), -(GOAL_W / 2 - 0.5), GOAL_W / 2 - 0.5) });
  if (out) { P.push(mouth(a.pos)); L.push(lerp(a.look, b.look, 0.25)); }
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
  if (into) { P.push(mouth(b.pos)); L.push(lerp(a.look, b.look, 0.75)); }
  P.push(b.pos); L.push(b.look);
  return { P, L };
}
// How far a glide's points are along it, first to last.
export const pathLength = ({ P }) => P.slice(1).reduce((s, p, i) => s + dist(P[i], p), 0);

// Catmull-Rom through four points at t (0 to 1 between the middle two).
const cr = (p0, p1, p2, p3, t) => {
  const t2 = t * t, t3 = t2 * t, f = (a, b, c, d) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (3 * b - a - 3 * c + d) * t3);
  return { x: f(p0.x, p1.x, p2.x, p3.x), y: f(p0.y, p1.y, p2.y, p3.y), z: f(p0.z, p1.z, p2.z, p3.z) };
};
// Where the glide is at `e` (0 to 1, its share of the way along): its position and what it looks at, on curves through
// the points, at an even pace along the way (the curves are walked in small steps and measured).
const STEPS = 64;
export function glideAt({ P, L }, e) {
  const n = P.length - 1;
  if (n === 1) return { pos: lerp(P[0], P[1], e), look: lerp(L[0], L[1], e) };
  const at = (A, k) => A[clamp(k, 0, n)], curve = (A, f) => { const i = Math.min(n - 1, Math.floor(f * n)), t = f * n - i; return cr(at(A, i - 1), A[i], A[i + 1], at(A, i + 2), t); };
  const pts = Array.from({ length: STEPS + 1 }, (_, k) => curve(P, k / STEPS)), len = [0];
  for (let k = 1; k <= STEPS; k++) len.push(len[k - 1] + dist(pts[k - 1], pts[k]));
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
