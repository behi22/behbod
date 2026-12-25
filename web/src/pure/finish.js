// The shell's finishes (step 3B, his picks): oak boards on the floors, fine plaster on the walls, real brick on the east
// wall, wood slats on the ceilings and walnut grain on the beams. Each is a small repeating map, one byte a pixel, laid
// over the baked light: 128 leaves the light as it is, lower shades it, higher lifts it. Every map repeats without a
// seam, in both directions.

const hash = (x, y, s) => { let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 982451653)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const mod = (a, p) => ((a % p) + p) % p;
// Smooth value noise on a lattice that wraps every (px, py) cells.
function vnoise(x, y, px, py, s) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(mod(xi, px), mod(yi, py), s), b = hash(mod(xi + 1, px), mod(yi, py), s), c = hash(mod(xi, px), mod(yi + 1, py), s), d = hash(mod(xi + 1, px), mod(yi + 1, py), s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
// Fractal noise over a tile of (tx, ty) metres, about `freq` cells a metre, that repeats with the tile.
function fbm(u, v, tx, ty, freq, s, oct = 4) {
  let t = 0, amp = 0.5, n = 0, f = freq;
  for (let o = 0; o < oct; o++) { const px = Math.max(1, Math.round(tx * f)), py = Math.max(1, Math.round(ty * f)); t += amp * vnoise(u / tx * px, v / ty * py, px, py, s + o * 17); n += amp; amp *= 0.5; f *= 2; }
  return t / n;
}
// Wood grain: long streaks along a board that repeat every `len` metres along it, so a board running over the edge of
// a tile carries on into the next without a break.
// `wide`, when given, makes it repeat across the grain too, every `wide` metres.
function grain(along, across, len, s, wide = 0) {
  const p1 = Math.max(1, Math.round(len * 2.2)), p2 = Math.max(1, Math.round(len * 0.7));
  const q1 = wide ? Math.max(1, Math.round(wide * 70)) : 1e6, q2 = wide ? Math.max(1, Math.round(wide * 22)) : 1e6;
  const a1 = wide ? across / wide * q1 : across * 70, a2 = wide ? across / wide * q2 : across * 22;
  return 1 + 0.14 * (vnoise(along / len * p1, a1, p1, q1, s) - 0.5) + 0.1 * (vnoise(along / len * p2, a2, p2, q2, s + 3) - 0.5);
}

// Each map: its tile in metres (u, v), its size in pixels at full detail, where in the pattern the tile starts (so its
// edge falls mid-board, mid-brick or mid-slat), and how a point shades.
export const MAPS = {
  // Oak boards 20 cm wide along the room's length, two to a row in a 2.4 m tile, the joints staggered row to row.
  oak: { T: [2.4, 2.4], px: [1024, 1024], o: [0.3, 0.1], shade: (() => {
    const T = 2.4, W = 0.2, rows = 12;
    const joints = Array.from({ length: rows }, (_, r) => { const a = hash(r, 1, 7) * T, b = a + 0.8 + hash(r, 2, 7) * 0.8; return [a, b % T]; });
    return (u, v) => {
      u = mod(u, T); v = mod(v, T);
      const r = Math.floor(v / W), fy = (v - r * W) / W, [a, b] = joints[r], lo = Math.min(a, b), hi = Math.max(a, b);
      const id = r * 3 + (u >= lo && u < hi ? 0 : 1);
      const da = Math.min(Math.abs(u - a), T - Math.abs(u - a)), db = Math.min(Math.abs(u - b), T - Math.abs(u - b));
      let m = (0.92 + hash(id, 3, 9) * 0.16) * grain(u, fy * W + id * 0.37, T, id);
      if (fy < 0.012 || fy > 0.988 || da < 0.0035 || db < 0.0035) m *= 0.55;
      return m;
    };
  })() },
  // Fine plaster: a soft cloud and long, low trowel sweeps.
  plaster: { T: [2, 2], px: [512, 512], shade: (u, v) => 1 + 0.06 * (fbm(u, v, 2, 2, 2, 31) - 0.5) * 2 + 0.015 * Math.sin((u / 1.5 + fbm(u, v, 2, 2, 1, 37) * 2.5) * 3 * Math.PI) + 0.025 * (fbm(u, v, 2, 2, 24, 41, 2) - 0.5) * 2 },
  // Brick in running bond: 21.5 by 6.5 cm, 1 cm joints, every brick its own shade, the mortar lighter. Nine bricks across
  // and an even 28 courses up, so the bond still alternates where one copy meets the next.
  brick: { T: [2.025, 2.1], px: [1024, 1024], o: [0.056, 0.041], shade: (u, v) => {
    const L = 0.225, H = 0.075, T = 9 * L, TV = 28 * H, row = Math.floor(v / H), off = mod(row, 2) * L / 2;
    const col = Math.floor(mod(u + off, T) / L), fu = mod(u + off, L) / L, fv = (v - row * H) / H;
    if (fu < 0.044 || fv < 0.133) return 1.45 + 0.1 * (fbm(u, v, T, TV, 30, 51, 2) - 0.5);
    const id = mod(col, 9) * 31 + mod(row, 28);
    const m = (0.72 + hash(id, 9, 4) * 0.42) * (1 + 0.18 * (fbm(u, v, T, TV, 40, 61 + (id % 5), 3) - 0.5) * 2);
    return m * (0.86 + 0.14 * Math.min(1, Math.min(fu - 0.044, 1 - fu, fv - 0.133, 1 - fv) * 24));
  } },
  // Wood slats across the ceiling: 4.5 cm slats with 1.5 cm dark gaps.
  slats: { T: [1.2, 1.2], px: [1024, 1024], o: [0.0225, 0], shade: (u, v) => {
    const P = 0.06, k = Math.floor(mod(u, 1.2) / P), f = (mod(u, 1.2) - k * P) / P;
    if (f > 0.75) return 0.3;
    return (0.9 + hash(k % 20, 21, 6) * 0.2) * grain(v, f * 0.045 + k * 0.29, 1.2, k % 20) * (0.9 + 0.1 * Math.sin(f / 0.75 * Math.PI));
  } },
  // Walnut grain along the beams.
  walnut: { T: [2.4, 0.6], px: [1024, 256], shade: (u, v) => grain(u, v, 2.4, 77, 0.6) * (1 + 0.08 * (fbm(u, v, 2.4, 0.6, 2, 81) - 0.5) * 2) },
};

// A map as bytes, `scale` of its full size (a phone takes half).
export function makeMap(name, scale = 1) {
  const m = MAPS[name], w = Math.round(m.px[0] * scale), h = Math.round(m.px[1] * scale), data = new Uint8Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const o = m.o || [0, 0], s = m.shade((i + 0.5) / w * m.T[0] + o[0], (j + 0.5) / h * m.T[1] + o[1]);
    data[j * w + i] = Math.max(0, Math.min(255, Math.round(s * 128)));
  }
  return { name, w, h, T: m.T, data };
}

// The shell's own measures (blender/zones/layout.py and shell.py), in three's axes (x east, y up, z = -north): the
// loft, the ceiling and the mezzanine's floor and underside, the two partitions under it, the three beams, and the sunken
// lounge (west, south, east, north, its floor, and the hall floor's plate over its walls).
export const SHELL = { W: 22, D: 15, H: 6.5, MEZZ_Z: 3.0, MEZZ_UNDER: 2.75, ENTRY_WALL_X: 5.0, PARTITION_X: 11.2, BEAMS: [6.5, 9.0, 13.0], BEAM_DEPTH: 0.32, BEAM_HALF: 0.1, PIT: [2.4, 7, 9.8, 13.6], PIT_Z: -0.45, PLATE: 0.03 };
// The lounge's wall boards: how wide each stands, and how dark the 3 mm gap between two of them is.
export const BOARD = { W: 0.1, GAP: 0.003, DARK: 0.45 };
// How each finish tints the baked colour it lies on, so the light stays as baked: oak a touch warmer than the floor
// was, the ceiling's slats warm wood over what was a dark grey.
export const TINT = { oak: [1.05, 1.0, 0.92], plaster: [1, 1, 1], brick: [1, 1, 1], slats: [3.1, 2.15, 1.45], walnut: [1, 1, 1] };
