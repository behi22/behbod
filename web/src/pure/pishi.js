// Pishi's own places and the small sums in what she does. Places are Blender axes (x east, y north, z up), in metres.

// The window sill beside my own seat there, and where she jumps up from.
export const SILL = { floor: [5.66, 13.9, 0], seat: [5.66, 14.7, 0.534] };
// The fish tank: from the hall's end up onto its lid, where she lies along the edge with one paw hanging over the glass.
export const TANK = { from: [1.75, 4.4, 0], lid: [2.95, 4.376, 1.54], off: [2.95, 3.7, 0] };
// My lap on the couch: the cushion beside me first. She lies across my thighs, facing `face`, banked the way they fall
// from my hips to my knees (`bank`, radians, her right side down).
export const LAP = { seat: 'couch_east', reach: [5.2, 11.25, -0.45], cushion: [5.85, 11.25, 0], lap: [5.6, 10.5, 0.165], face: 0, bank: 0.36, off: [5.2, 11.25, -0.45] };
// Her felt mouse's corner, between the fire and the egg chair, and how far it may be batted: x0, y0, x1, y1.
export const TOY = { home: [1.7, 12.05, 0], box: [1.2, 11.55, 2.2, 12.45], from: 1.45, freeze: 1.05, spring: 0.78 };

// What happens when in her clips, in seconds (the same marks are in the model; a test holds them together), and how far
// ahead of her middle her mouth or paws are then.
export const CLIP = {
  treat: { reach: 0.245, gone: 2.02 }, catch: { reach: 0.2, bat: 3.13 }, pick: { reach: 0.25, take: 0.75 },
  tap: { push: [1.6, 2.0, 3.72, 4.1, 5.62, 6.0] }, fish: { taps: [6.22, 6.57, 7.72] }, maow: { call: 1.1 }, stretch: { yawn: 3 },
};

const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
// Which way b lies from a, as she faces (three's axes: 0 is south, a quarter turn is east).
export const heading = (a, b) => Math.atan2(b[0] - a[0], -(b[1] - a[1]));
// `far` metres short of `to` on the straight way from `from`.
export function shortOf(from, to, far) {
  const dx = to[0] - from[0], dy = to[1] - from[1], d = Math.hypot(dx, dy) || 1;
  return [to[0] - dx / d * far, to[1] - dy / d * far, to[2]];
}

// How high a thing is `t` seconds after it is let go at height `y`, thrown up at speed `v` (metres a second): it falls,
// and keeps `e` of its speed at each bounce. `hits`: how many times it has touched down.
const G = 9.81;
export function bounce(t, y, v, e) {
  for (let hits = 0; ; hits++) {
    const top = Math.sqrt(v * v + 2 * G * y), T = (v + top) / G;
    if (t < T) return { y: y + v * t - G / 2 * t * t, hits };
    t -= T; v = top * e; y = 0;
    if (v < 0.12) return { y: 0, hits: hits + 1 };
  }
}
// How far along a thing is that slides to a stop in `secs`.
export const skid = (t, secs) => { const k = Math.min(1, Math.max(0, t / secs)); return k * (2 - k); };

// Where she starts her stalk of a toy at `toy`: on a ring round it, at the nearest place to her with a clear straight way in.
export function stalkFrom(toy, her, clear, far = TOY.from) {
  let best = null, near = Infinity;
  for (let i = 0; i < 24; i++) {
    const a = i / 24 * Math.PI * 2, p = [toy[0] + Math.cos(a) * far, toy[1] + Math.sin(a) * far, toy[2]], d = Math.hypot(p[0] - her[0], p[1] - her[1]);
    if (d < near && clear(p, toy)) { near = d; best = p; }
  }
  return best;
}
// Where her right paw sends the toy: across to her left (she looks along `way`, a heading), the other way only where
// there is no room, and never out of its corner.
export function batted(toy, way, rand, [x0, y0, x1, y1] = TOY.box) {
  const far = 0.42 + 0.08 * rand;
  let best = null, most = -1;
  for (const turn of [1.2, 1.5, 0.9, 1.8, 0.5, 0, -0.6, -1.2, -1.7]) {
    const a = way + turn, p = [Math.min(x1, Math.max(x0, toy[0] + Math.sin(a) * far)), Math.min(y1, Math.max(y0, toy[1] - Math.cos(a) * far)), toy[2]];
    const d = Math.hypot(p[0] - toy[0], p[1] - toy[1]);
    if (d > most + 0.02) { most = d; best = p; }
  }
  return best;
}
// How far she turns her head to look at `way` while she faces `facing`: never further than a cat can.
export const lookAt = (facing, way, most = 1.15) => Math.max(-most, Math.min(most, wrap(way - facing)));

// My hand on her back `t` seconds after I began to pet her: how far along it (0 the crown of her head, 1 her hips) and how
// far up off her. It lies on her shoulders, goes up to her head, strokes her `times` times and lies still again.
const REST = 0.4, HEAD = 0.06, HIPS = 0.86, DOWN = 0.9, BACK = 0.35;
export function stroking(t, times = 3) {
  const lift = (k, from, to) => ({ at: from + (to - from) * k * k * (3 - 2 * k), up: 0.05 * Math.sin(Math.PI * k) });
  if (t < 0 || t >= BACK + times * (DOWN + BACK)) return { at: REST, up: 0 };
  if (t < BACK) return lift(t / BACK, REST, HEAD);
  const n = Math.floor((t - BACK) / (DOWN + BACK)), s = t - BACK - n * (DOWN + BACK);
  if (s < DOWN) { const k = s / DOWN; return { at: HEAD + (HIPS - HEAD) * k * k * (3 - 2 * k), up: 0 }; }
  return lift((s - DOWN) / BACK, HIPS, n === times - 1 ? REST : HEAD);
}
