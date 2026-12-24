// The pets' treat jar: on the radiator at the end of Jessi's bed; where I stand to shake it, a little to one side so the
// camera behind me still sees the jar; where each pet eats, Jessi in front of her bed and Pishi a metre off (any nearer
// and she would hiss and run). Blender axes, metres.
export const JAR = { at: [14.08, 14.87, 0.7], stand: [14.65, 14.4, 0], spots: { pishi: [14.75, 13.55, 0], jessi: [13.65, 13.4, 0] } };

// The jar's glass as (radius, height) from its foot up the outside; inside, the treats lie on a floor INNER_FLOOR up and
// stay INNER_R from the middle. The lid sits from LID up.
export const GLASS = [[0, 0], [0.05, 0], [0.0565, 0.003], [0.0585, 0.011], [0.0585, 0.122], [0.0565, 0.138], [0.0505, 0.149], [0.0475, 0.155], [0.0475, 0.17]];
export const INNER_R = 0.0523, INNER_FLOOR = 0.0095, LID = 0.152, TOP = 0.2158;

// The heap's middle, never seen: one dark core this wide and this high over the floor, the treats packed round and over it.
export const CORE = { r: 0.026, h: 0.072 };

// Spots for a heap of treats: each tries random places, half of them against the glass, and goes to the lowest, onto what
// is already there, so the heap fills level up to `fill` over the floor. Returns { x, y, z, s, a }: centre, its bottom's
// height, size, turn.
export function pile(rnd, n, { radius = INNER_R, floor = INNER_FLOOR, sizes = [0.0068, 0.0112], fill = 0.083, cell = 0.002, tries = 14 } = {}) {
  const g = Math.floor(radius * 2 / cell) + 2, h = new Float64Array(g * g).fill(floor), out = [];
  for (let i = 0; i < g; i++) for (let j = 0; j < g; j++) if (Math.hypot(i * cell - radius, j * cell - radius) < CORE.r) h[i * g + j] = floor + CORE.h;
  const land = (x, y, k) => {
    const i0 = Math.floor((x + radius) / cell), j0 = Math.floor((y + radius) / cell), cells = [];
    let top = floor;
    for (let i = Math.max(0, i0 - k); i < Math.min(g, i0 + k + 1); i++) {
      for (let j = Math.max(0, j0 - k); j < Math.min(g, j0 + k + 1); j++) {
        if ((i - i0) ** 2 + (j - j0) ** 2 <= k * k) { top = Math.max(top, h[i * g + j]); cells.push(i * g + j); }
      }
    }
    return { top, cells };
  };
  for (let m = 0; m < n; m++) {
    // Each settles into the gaps between the ones under it: it rests on what lies within 70% of its size.
    const s = sizes[0] + (sizes[1] - sizes[0]) * rnd(), k = Math.floor(0.7 * s / cell) + 1;
    let best = null;
    for (let t = 0; t < tries; t++) {
      const r = (t % 2 ? Math.sqrt(rnd()) : 1 - 0.06 * rnd()) * (radius - s), a = rnd() * 2 * Math.PI, x = r * Math.cos(a), y = r * Math.sin(a), l = land(x, y, k);
      if (!best || l.top < best.top) best = { ...l, x, y };
    }
    if (best.top > floor + fill) break;
    out.push({ x: best.x, y: best.y, z: best.top, s, a: rnd() * 2 * Math.PI });
    const th = s * (0.55 + 0.25 * rnd());
    for (const c of best.cells) h[c] = Math.max(h[c], best.top + th);
  }
  return out;
}
