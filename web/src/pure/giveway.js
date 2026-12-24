import { R } from './collide.js';

// BH-22 and I are solid to each other, and BH-22 is the one that gives way: my steps stop against it, it never rolls into
// me, and it keeps out of the spots I am about to be moved to (into a seat, and back out of it).
// My room is a list of points in three's axes, the first where I am, the rest along the way I will be moved.
export const BOT = { r: 0.14, h: 0.34 };
// Middle to middle, on the floor: TOUCH, the two against each other; KEEP, as near as it rolls to me; CLEAR, what its
// paths keep; PAST, what I just get past it with; BUMP, near enough for me to have walked into it.
export const TOUCH = R + BOT.r, KEEP = 0.5, CLEAR = 0.6, PAST = TOUCH + 0.06, BUMP = 0.55;
// How near its way may bring it: on an errand; on one planned round me from right beside me, whose corners cut a little; and
// rolling aside, out of my way, where only I count and it may brush by.
const NEAR = { errand: KEEP, round: TOUCH + 0.04, aside: TOUCH };
const TALL = 1.7;

// Where he is while his body is still on its way: in nobody's.
export const GONE = { x: 0, y: -100, z: 0 };

const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
// Up to a jump above it still counts, so it never rolls in under me.
const level = (me, bot) => me.y < bot.y + 1 && me.y > bot.y - TALL;

// How near BH-22 at `bot` is to my room (or only to where I am).
export function gap(room, bot, meOnly = false) {
  let g = Infinity;
  for (let i = 0; i < (meOnly ? Math.min(1, room.length) : room.length); i++) if (level(room[i], bot)) g = Math.min(g, flat(room[i], bot));
  return g;
}
// Whether it may roll from `a` to `b`: anywhere but closer to a point of my room it is already near.
export function mayRoll(room, a, b, how = 'errand') {
  const keep = NEAR[how];
  for (let i = 0; i < (how === 'aside' ? Math.min(1, room.length) : room.length); i++) {
    const p = room[i];
    if (!level(p, b)) continue;
    const d = flat(p, b);
    if (d < keep && d < flat(p, a) - 1e-7) return false;
  }
  return true;
}
// Whether a hop from `a` to `b` would bring it down where I am about to be, `way` (the first where I am), nearer to me than it was.
export const underMe = (way, a, b) => way.length > 0 && level(way[0], b) && flat(way[0], b) < flat(way[0], a) && gap(way, b) < KEEP;
// Points from a to b, both in, a hand's breadth apart; and the floor just ahead of me along `dir`.
export function along(a, b, step = 0.2) {
  const n = Math.max(1, Math.ceil(flat(a, b) / step));
  return Array.from({ length: n + 1 }, (_, i) => ({ x: a.x + (b.x - a.x) * i / n, y: a.y + (b.y - a.y) * i / n, z: a.z + (b.z - a.z) * i / n }));
}
export const ahead = (me, dir, far = 1.8) => along(me, { x: me.x + dir.x * far, y: me.y, z: me.z + dir.z * far });
// The same points for the walk grid (Blender axes), each with the distance to keep. `out`: for its way out of my room, which
// may cross any of it but where I am.
export const discs = (room, r = CLEAR, out = false) => room.map((p, i) => (out && i ? [p.x, -p.z, p.y, r, 0] : [p.x, -p.z, p.y, r]));
// Whether BH-22 stands in the next stretch of my way from `me` to `to`.
export function inWay(me, to, bot, far = 1.2) {
  if (!level(me, bot)) return false;
  const dx = to.x - me.x, dz = to.z - me.z, len = Math.hypot(dx, dz);
  if (len < 1e-6) return false;
  const t = Math.max(0, Math.min(1, far / len, ((bot.x - me.x) * dx + (bot.z - me.z) * dz) / (len * len)));
  return Math.hypot(bot.x - me.x - dx * t, bot.z - me.z - dz * t) < TOUCH + 0.04;
}
// Whether I am right at it and on my way, `dir`, into it or against its side.
export const pushing = (me, dir, bot) => level(me, bot) && flat(me, bot) < BUMP && dir.x * (bot.x - me.x) + dir.z * (bot.z - me.z) > 0 && inWay(me, { x: me.x + dir.x, z: me.z + dir.z }, bot);
// Whether it holds me there from beside or half behind me: right up against me as I want on, along `dir`, and get nowhere
// (`speed`, metres a second), a wall being at my other side.
export const pinning = (me, dir, speed, bot) => speed < 0.3 && (dir.x !== 0 || dir.z !== 0) && level(me, bot) && flat(me, bot) < TOUCH + 0.04;

// Whether my body (a capsule with its feet at `me`) is inside BH-22's, by more than a graze.
export function inside(me, bot) {
  if (me.y + TALL < bot.y) return false;
  return Math.hypot(Math.max(0, flat(me, bot) - BOT.r), Math.max(0, me.y + R - bot.y - BOT.h)) < R - 0.03;
}
// Jumped onto it: nothing but BH-22 under my feet (`floor` is the floor's height there). Gives the way off, or null.
export function wayOff(me, bot, floor, facing) {
  const d = flat(me, bot);
  if (d > TOUCH || me.y - bot.y < 0.06 || me.y - bot.y > BOT.h + 0.1 || me.y - floor < 0.06) return null;
  return d > 0.02 ? { x: (me.x - bot.x) / d, z: (me.z - bot.z) / d } : { x: Math.sin(facing), z: Math.cos(facing) };
}

// Without the physics engine. My step to `p` from `was`: round BH-22 and out of everything fixed (`walls`), and where the
// two leave no room, no step.
export function stepPast(p, was, bot, walls) {
  const solid = p.y < bot.y + BOT.h - 0.05 && p.y + TALL > bot.y && flat(was, bot) > TOUCH - 0.01;
  const d = flat(p, bot);
  if (solid && d < TOUCH && d > 1e-6) { p.x = bot.x + (p.x - bot.x) / d * TOUCH; p.z = bot.z + (p.z - bot.z) / d * TOUCH; }
  walls(p);
  if (solid && flat(p, bot) < TOUCH - 1e-3) { p.x = was.x; p.z = was.z; }
}
// Its top, when that is what my feet come down on.
export const topUnder = (me, bot) => (flat(me, bot) < TOUCH && bot.y + BOT.h <= me.y + 0.05 ? bot.y + BOT.h : -10);
