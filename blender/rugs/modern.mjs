// The two with no village: a mountain as a map draws it, and the coconut mat at the front door.
import { loom, TAU } from './loom.mjs';
import { Path } from './brush.mjs';

const ease = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * t * (t * (t * 6 - 15) + 10); };
// Smooth noise, about -1 to 1, the same every time.
function hills(seed) {
  const at = (i, j) => { let h = (i * 374761393 + j * 668265263 + seed * 144665) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return (((h ^ (h >>> 16)) >>> 0) / 4294967295) * 2 - 1; };
  const one = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = ease(0, 1, x - i), v = ease(0, 1, y - j), l = (a, b, t) => a + (b - a) * t; return l(l(at(i, j), at(i + 1, j), u), l(at(i, j + 1), at(i + 1, j + 1), u), v); };
  return (x, y, n = 4) => { let s = 0, k = 1; for (let i = 0; i < n; i++) { s += one(x, y) * k; x = x * 2.03 + 11; y = y * 2.03 + 7; k *= 0.5; } return s / 1.9; };
}

const poly = (...pts) => { const p = new Path(); pts.forEach((q, i) => (i ? p.lineTo(...q) : p.moveTo(...q))); p.closePath(); return p; };

export function contour() {
  // Round, 2.10 m across, all of it, 2 mm a knot: a mountain as a map draws it, raised lines on carved charcoal.
  const N = 1050, S = N / 840, C = 420, L = loom(N, N, { d0: ['#1f2127', 0.55], d1: ['#25272e', 0.55], d2: ['#2b2e36', 0.55], d3: ['#32353e', 0.55], d4: ['#3a3d47', 0.55], cut: ['#1a1b20', 0.2], stone: '#8a857c', teal: '#3f8f8b', mint: '#8fbfae', plum: '#74558a', lilac: '#a68bb4', gold: '#c39a4c', pale: '#e2d2a4', bind: '#17181d', sew: '#a88546' }, 3);
  const { g, D } = L, h = hills(21), px = 470, py = 372;
  // One great cone with ribs down its sides, a lower shoulder, hills at its foot.
  const land = (x, y) => {
    const u = x - px, v = y - py, r = Math.hypot(u, v), a = Math.atan2(v, u);
    const ribs = 1 + 0.12 * Math.sin(a * 7 + 1.2 * h(x / 160, y / 160, 2)) * ease(10, 190, r), cone = 21 * Math.exp(-r * ribs / 205), side = 6.4 * Math.exp(-(((x - 255) / 120) ** 2) - (((y - 560) / 96) ** 2)), low = 2.7 * h(x / 170, y / 170, 4);
    return cone + side + low * ease(20, 240, r) + 3 - 1.7 * Math.exp(-((r / 17) ** 2));
  };
  // The land knot by knot, its slope with it; between knots it is read off as straight.
  const M = N + 2, Z = new Float32Array(M * M);
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) Z[j * M + i] = land((i - 0.5) / S, (j - 0.5) / S);
  const at = (x, y) => { const u = x * S + 0.5, v = y * S + 0.5, i = Math.min(M - 2, Math.floor(u)), j = Math.min(M - 2, Math.floor(v)), a = u - i, b = v - j, k = j * M + i, p = Z[k], q = Z[k + 1], r = Z[k + M], s = Z[k + M + 1]; return [p + (q - p) * a + (r - p) * b + (p - q - r + s) * a * b, Math.hypot((q - p) * (1 - b) + (s - r) * b, (r - p) * (1 - a) + (s - q) * a) * S]; };
  // How far from its nearest height line, in the drawing's own measure (2.5 mm), and which line that is.
  const near = (x, y) => { const [v, s] = at(x, y), k = Math.round(v); return [Math.abs(v - k) / Math.max(s, 1e-4), k, v]; };
  const FIFTH = { stone: 'stone', teal: 'mint', plum: 'lilac', gold: 'pale' }, ground = v => `d${Math.max(0, Math.min(4, Math.floor(v / 5)))}`;
  L.fine((x, y) => {
    x /= S; y /= S;
    const r = Math.hypot(x - C, y - C), a = Math.atan2(y - C, x - C);
    if (r > C - 13) return Math.abs(r - (C - 9.5)) < 1.05 && Math.floor((a * C) / 5) % 2 ? 'sew' : 'bind';
    if (r > C - 14.4) return 'cut';
    const [d, k, v] = near(x, y), fifth = ((k % 5) + 5) % 5 === 0, hue = k < 3 ? 'stone' : k < 9 ? 'teal' : k < 15 ? 'plum' : 'gold';
    if (d < (fifth ? 2.1 : 1)) return fifth ? FIFTH[hue] : hue;
    // Each fifth line up, the wool is a shade lighter: the mountain rises out of the dark without a patch on it.
    return ground(v);
  });
  g.save(); g.scale(S);
  // The small crosses a map is squared with, and its top, which points away from whoever comes in: the studio is entered from the west.
  for (let i = 1; i < 6; i++) for (let j = 1; j < 6; j++) { const x = i * 140, y = j * 140; if (Math.hypot(x - C, y - C) < C - 40 && Math.hypot(x - px, y - py) > 60) { g.fillStyle = D.stone; g.fillRect(x - 6, y - 0.6, 12, 1.2); g.fillRect(x - 0.6, y - 6, 1.2, 12); } }
  g.fillStyle = D.pale; g.fill(poly([px + 11, py], [px - 6, py + 9.5], [px - 6, py - 9.5])); g.fillStyle = D.d0; g.beginPath(); g.arc(px - 0.6, py, 2, 0, TAU); g.fill();
  g.restore();
  return L.finish({ cut: true });
}

// The mat's words in strokes, as a stencil or a weaver would make them: each letter in a box 5 wide and 9 high, its line at 7.
const LETTERS = {
  a: [[[4.4, 3], [4.4, 7]], 'o'], r: [[[0.8, 3], [0.8, 7]], [[0.8, 4.4], [1.7, 3.3], [3, 2.95], [4, 3.2]]], e: [[[0.7, 4.9], [4.3, 4.9], [4, 3.5], [2.5, 2.9], [1, 3.6], [0.6, 5], [1, 6.4], [2.5, 7.05], [4, 6.6]]],
  y: [[[0.6, 3], [2.5, 6.8]], [[4.4, 3], [2.2, 7.6], [1.4, 8.6], [0.6, 8.7]]], o: ['o'], u: [[[0.7, 3], [0.7, 5.7], [1.3, 6.8], [2.4, 7.05], [3.6, 6.6], [4.3, 5.5]], [[4.3, 3], [4.3, 7]]],
  1: [[[1, 2], [2.6, 0.9], [2.6, 7]], [[0.9, 7], [4.3, 7]]], 0: [[[2.5, 0.8], [1, 1.8], [0.6, 4], [1, 6.1], [2.5, 7.05], [4, 6.1], [4.4, 4], [4, 1.8], [2.5, 0.8]], [[2.5, 3.8], [2.5, 4.2]]], '?': [[[0.7, 2.2], [1.4, 1.1], [2.6, 0.75], [3.9, 1.3], [4.1, 2.5], [3.2, 3.6], [2.5, 4.3], [2.5, 5]], [[2.5, 6.8], [2.5, 7]]],
};
function words(g, text, x, y, size, dye, weight) {
  // `size` is one unit of the box; letters stand six units apart, as in the monospaced line it was.
  g.save(); g.translate(x - (text.length * 6 - 1) * size / 2, y - 5 * size); g.scale(size, size); g.strokeStyle = dye; g.lineWidth = weight;
  [...text].forEach((ch, i) => { for (const s of LETTERS[ch] || []) { const p = new Path(); if (s === 'o') { p.ellipse(i * 6 + 2.5, 5, 1.85, 2.05, 0, 0, TAU); } else s.forEach(([u, v], k) => (k ? p.lineTo(i * 6 + u, v) : p.moveTo(i * 6 + u, v))); g.stroke(p); } });
  g.restore();
}
const LINE = ['are you a', '1 or a 0?'];

export function coir() {
  // 1.00 by 0.58 m, all of it, 1.5 mm a tuft of coconut fibre, the line pressed on in black. Read from inside, facing the door.
  const W = 667, H = 387, L = loom(W, H, { c0: ['#654628', 0.8], c1: ['#765532', 0.9], c2: ['#87643d', 1], c3: ['#98744a', 1], c4: ['#a78358', 1], ink: ['#191512', 0.88], ink2: ['#241d18', 0.95] }, 31), { g, D, rnd } = L, h = hills(2);
  g.save(); g.translate(W, H); g.rotate(Math.PI);
  g.fillStyle = D.ink; for (const [k, w] of [[26, 7], [38, 2.4]]) { g.fillRect(k, k, W - 2 * k, w); g.fillRect(k, H - k - w, W - 2 * k, w); g.fillRect(k, k, w, H - 2 * k); g.fillRect(W - k - w, k, w, H - 2 * k); }
  words(g, LINE[0], W / 2, H / 2 - 50, 9.6, D.ink, 1.02); words(g, LINE[1], W / 2, H / 2 + 62, 9.6, D.ink, 1.02);
  g.restore();
  const ink = parseInt(D.ink.slice(1), 16), px = g.px, K = 3, was = px.slice();
  // The print never covers every fibre, and its edge follows the tufts.
  L.each((x, y) => { const u = Math.max(0, Math.min(W - 1, Math.round(x + (rnd() - 0.5) * 1.5))), v = Math.max(0, Math.min(H - 1, Math.round(y + (rnd() - 0.5) * 1.5))), on = was[(v * K + 1) * W * K + u * K + 1] === ink; if (on && rnd() > 0.045) return rnd() < 0.3 ? 'ink2' : 'ink'; return `c${Math.max(0, Math.min(4, Math.floor(2.1 + 0.9 * h(x / 60, y / 60, 3) + (rnd() - 0.5) * 3)))}`; });
  return L.finish();
}
