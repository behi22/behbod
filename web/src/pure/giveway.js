import { R } from './collide.js';

// BH-22 and I are solid to each other, and BH-22 is the one that gives way: it never rolls into me, and it keeps out of the
// spots I am about to be moved to (into a seat, and back out of it).
// My room is a list of points in three's axes, the first where I am, the rest along the way I will be moved.
const BOT_R = 0.14;
// Middle to middle, on the floor: TOUCH, the two against each other; KEEP, as near as it rolls to me.
export const TOUCH = R + BOT_R, KEEP = 0.5;
// How near its way may bring it: on an errand; on one planned round me from right beside me, whose corners cut a little; and
// rolling aside, out of my way, where only I count and it may brush by.
const NEAR = { errand: KEEP, round: TOUCH + 0.04, aside: TOUCH };
const TALL = 1.7;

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
