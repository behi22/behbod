// A rug's picture, one dot a knot. Shapes are drawn three dots to a knot in the rug's own dyes, then every knot takes the
// dye that covers most of it, so the picture holds nothing but pure dyes. A dye may be [colour, pile height 0 to 1].
import { Brush } from './brush.mjs';

export const TAU = Math.PI * 2;
const K = 3;

export function loom(w, h, dyes, seed = 7) {
  const g = new Brush(w * K, h * K);
  g.scale(K, K);
  let s = seed;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const D = {}, high = {};
  for (const [k, v] of Object.entries(dyes)) { [D[k], high[k]] = Array.isArray(v) ? v : [v, 1]; }
  const names = Object.keys(D), rgb = names.map(k => [1, 3, 5].map(i => parseInt(D[k].slice(i, i + 2), 16)));
  return {
    w, h, g, D, rnd,
    // Fills what is left of a ground with small things, never on anything.
    fill(ground, r, tries, draw, [x0, y0, x1, y1] = [0, 0, w, h]) {
      const shot = g.px.slice(), placed = [], want = parseInt(D[ground].slice(1), 16);
      const free = (x, y) => {
        if (placed.some(([px, py]) => Math.hypot(px - x, py - y) < 2 * r)) return false;
        for (let k = 0; k <= 2; k++) for (let i = 0; i < (k ? 10 : 1); i++) {
          const a = (i / 10) * TAU, q = (r * k) / 2, u = Math.abs(x + Math.cos(a) * q), v = Math.abs(y + Math.sin(a) * q);
          if (u >= w || v >= h || shot[(v * K | 0) * w * K + (u * K | 0)] !== want) return false;
        }
        return true;
      };
      for (let i = 0; i < tries; i++) {
        const x = x0 + rnd() * (x1 - x0), y = y0 + rnd() * (y1 - y0);
        if (free(x, y)) draw(x, y, placed.push([x, y]) - 1);
      }
    },
    // Crumbs of cut flowers, smaller than `knots` and touching nothing, go back to the ground (inside the clip, if one is set).
    tidy(ground, knots) {
      const { px, mask } = g, want = parseInt(D[ground].slice(1), 16), wide = w * K, seen = new Uint8Array(px.length), open = i => px[i] !== want && !seen[i] && (!mask || mask[i]);
      for (let from = 0; from < px.length; from++) {
        if (!open(from)) continue;
        const crumb = [from]; seen[from] = 1;
        for (let k = 0; k < crumb.length; k++) { const i = crumb[k], x = i % wide; for (const [j, ok] of [[i - 1, x > 0], [i + 1, x < wide - 1], [i - wide, i >= wide], [i + wide, i + wide < px.length]]) if (ok && open(j)) { seen[j] = 1; crumb.push(j); } }
        if (crumb.length < knots * K * K) for (const i of crumb) px[i] = want;
      }
    },
    // Knot by knot: f(x, y) names a dye, or nothing to leave the knot as it is.
    each(f) {
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const k = f(x + 0.5, y + 0.5);
        if (k) for (let v = 0; v < K; v++) g.px.fill(parseInt(D[k].slice(1), 16), (y * K + v) * w * K + x * K, (y * K + v) * w * K + x * K + K);
      }
    },
    // The same, dot by dot, for lines that curve.
    fine(f) {
      const v = Object.fromEntries(names.map(k => [k, parseInt(D[k].slice(1), 16)]));
      for (let y = 0; y < h * K; y++) for (let x = 0; x < w * K; x++) g.px[y * w * K + x] = v[f((x + 0.5) / K, (y + 0.5) / K)];
    },
    // `cut`: tufted by hand and cut along the drawing, so where two dyes meet inside a knot it holds some of each, in quarters.
    finish({ cut = false } = {}) {
      const src = g.px, out = new Uint8ClampedArray(w * h * 4), near = new Map(), vote = new Float32Array(names.length);
      const dye = v => {
        let k = near.get(v);
        if (k === undefined) {
          let best = 1e9;
          rgb.forEach((q, i) => { const d = ((v >> 16) - q[0]) ** 2 + (((v >> 8) & 255) - q[1]) ** 2 + ((v & 255) - q[2]) ** 2; if (d < best) { best = d; k = i; } });
          near.set(v, k);
        }
        return k;
      };
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        vote.fill(0);
        for (let v = 0; v < K; v++) for (let u = 0; u < K; u++) {
          vote[dye(src[(y * K + v) * w * K + x * K + u])] += u === 1 && v === 1 ? 1.6 : 1;
        }
        const k = vote.indexOf(Math.max(...vote)), o = (y * w + x) * 4;
        out.set(rgb[k], o); out[o + 3] = Math.round(255 * high[names[k]]);
        if (!cut) continue;
        const most = vote[k]; vote[k] = 0;
        const j = vote.indexOf(Math.max(...vote)), t = Math.round((4 * vote[j]) / (most + vote[j])) / 4;
        if (!t) continue;
        for (let c = 0; c < 3; c++) out[o + c] = Math.round(255 * ((1 - t) * (rgb[k][c] / 255) ** 2.2 + t * (rgb[j][c] / 255) ** 2.2) ** (1 / 2.2));
        out[o + 3] = Math.round(255 * ((1 - t) * high[names[k]] + t * high[names[j]]));
      }
      return { w, h, data: out };
    },
  };
}
