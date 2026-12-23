// What each of the pets' and BH-22's materials looks like in the light, as a picture of a lit ball: its colour (linear
// light) where its surface faces x right, y up, z to the camera. A key light from above and a little to the left, with
// a soft fill, as in the studio their looks were picked in. matcap.js paints them.
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const KEY = [-0.35, 0.65, 0.68], HALO = [-0.27, 0.56, 0.78];
const dot = (a, x, y, z) => a[0] * x + a[1] * y + a[2] * z;
// How far the key wraps round, 0 on the far side to 1 facing it.
const wrap = (x, y, z, w) => clamp((dot(KEY, x, y, z) + w) / (1 + w));
// A window's reflection: a soft-edged square on the ball.
const pane = (x, y, cx, cy, half, soft) => smooth(half + soft, half, Math.abs(x - cx)) * smooth(half + soft, half, Math.abs(y - cy));
const bump = (x, at, wide) => Math.exp(-(((x - at) / wide) ** 2)), grey = v => [v, v, v];

export const LOOKS = {
  // Fur: a wide soft key, warm in the shade as the wooden floor throws back, a pale fuzz round the edge.
  coat: (x, y, z) => {
    const d = wrap(x, y, z, 0.55) ** 0.9, fuzz = (1 - z) ** 2.5 * 0.22 * smooth(-0.7, 0.3, y), v = 0.37 + 0.63 * d + fuzz * (1 - d);
    return [v, v * (0.965 + 0.03 * d), v * (0.915 + 0.075 * d + fuzz * 0.2)];
  },
  // The inside of a mouth: soft and moist, a small blurred glint from above.
  flesh: (x, y, z) => { const v = 0.42 + 0.5 * wrap(x, y, z, 0.6) + 0.35 * bump(x, -0.24, 0.17) * bump(y, 0.46, 0.15); return [v, v * 0.98, v * 0.97]; },
  // Only what glints on something wet or silky (added over the eyes, the nose and the bow).
  wet: (x, y, z) => grey(0.95 * pane(x, y, -0.3, 0.42, 0.075, 0.05) + 0.05 * pane(x, y, -0.2, 0.35, 0.2, 0.35) + 0.07 * smooth(-0.35, -0.8, y) * smooth(1, 0.8, Math.hypot(x, y)) + 0.05 * (1 - z) ** 2),
  // BH-22's satin black shell: near black where it faces you, a soft bright line over its shoulders, a cool rim.
  plastic: (x, y, z) => {
    const d = wrap(x, y, z, 0.3), sheen = 0.13 * bump(y, 0.66, 0.15) * bump(x, -0.12, 0.6) + 0.035 * bump(x, 0.66, 0.16) * smooth(-0.8, 0.2, y) + 0.02 * smooth(0.4, 0.9, y), rim = 0.05 * (1 - z) ** 4 * smooth(-0.6, 0.4, y + Math.abs(x) * 0.6), v = 0.0085 + 0.013 * d + sheen;
    return [v + rim * 0.85, v * 1.02 + rim * 0.95, v * 1.1 + rim * 1.1];
  },
  rubber: (x, y, z) => { const v = 0.005 + 0.013 * wrap(x, y, z, 0.3) + 0.035 * (1 - z) ** 2 * smooth(-0.5, 0.5, y); return [v, v, v * 1.05]; },
  metal: (x, y, z) => { const v = 0.03 + 0.05 * wrap(x, y, z, 0.3) + 0.24 * Math.max(0, dot(HALO, x, y, z)) ** 14 + 0.09 * (1 - z) ** 2; return [v * 0.95, v, v * 1.08]; },
  // Chrome sees a bright ceiling, a dark line at the horizon and the floor.
  chrome: (x, y, z) => { const v = 0.05 + 0.75 * smooth(0.08, 0.5, y) + 0.22 * smooth(-0.05, -0.7, y) + 0.4 * pane(x, y, -0.3, 0.5, 0.12, 0.1); return [v * 0.97, v, v * 1.03]; },
  // What it brings the tea in: glazed china, tea that glows at the glass's edge, where it gathers the light, and what
  // the clear glass mirrors (added over what is behind it).
  china: (x, y, z) => { const v = 0.34 + 0.6 * wrap(x, y, z, 0.5) + 0.3 * pane(x, y, -0.3, 0.5, 0.06, 0.08); return [v, v * 0.99, v * 0.97]; },
  tea: (x, y, z) => { const v = 0.6 + 0.25 * wrap(x, y, z, 0.8) + 0.4 * (1 - z) ** 2 + 0.25 * pane(x, y, 0.42, -0.1, 0.12, 0.25); return [v, v, v]; },
  clear: (x, y, z) => grey(0.012 + 0.75 * pane(x, y, -0.42, 0.12, 0.05, 0.05) * smooth(-0.6, -0.2, y) + 0.12 * pane(x, y, 0.55, 0.1, 0.04, 0.06) + 0.35 * (1 - z) ** 3),
  // The face's glass: what it mirrors, added over the dark behind it.
  glass: (x, y, z) => grey(0.002 + 0.05 * smooth(0.25, 0.8, y) + 0.12 * (1 - z) ** 2),
};
