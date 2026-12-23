// The kilim on the library's wall, over the reading nook.
import { loom } from './loom.mjs';

export function wallkilim() {
  // 1.90 by 1.255 m, all of it, 2.5 mm a thread: the kilim that hangs over the reading nook, the pattern it always had, in the
  // measure it was first drawn in: 1500 by 994.
  const W = 760, H = 502, wool = { red: '#7c271e', indigo: '#202b46', ivory: '#dbd0b9', ochre: '#ad7c2c', brown: '#341e16', teal: '#2f6b66' };
  const shade = (c, v) => `#${[1, 3, 5].map(i => Math.min(255, Math.round(parseInt(c.slice(i, i + 2), 16) * v)).toString(16).padStart(2, '0')).join('')}`;
  // Each dye in four lots, a row of weft from this one or that.
  const L = loom(W, H, Object.fromEntries(Object.entries(wool).flatMap(([k, c]) => [0.92, 0.97, 1.02, 1.07].map((v, i) => [`${k}${i}`, shade(c, v)]))), 31), { g, D, rnd } = L;
  const w = 1500, h = 994, BW = 70, GW = 18, X = x => Math.round(x * W / w), Y = y => Math.round(y * H / h), lot = () => Math.floor(rnd() * 4);
  const box = (x, y, a, b, k, n = 1) => { g.fillStyle = D[`${k}${n}`]; g.fillRect(X(x), Y(y), Math.max(1, X(x + a) - X(x)), Math.max(1, Y(y + b) - Y(y))); };
  for (let y = 0; y < h; y += 4) box(0, y, w, 4, 'red', Math.floor(y / 180) % 2 ? 1 + Math.floor(rnd() * 3) : Math.floor(rnd() * 3));
  for (const [x, y, a, b] of [[0, 0, w, BW], [0, h - BW, w, BW], [0, 0, BW, h], [w - BW, 0, BW, h]]) for (let v = 0; v < b; v += 10) box(x, y + v, a, Math.min(10, b - v), 'indigo', lot());
  // Zigzags in even steps of two threads, ten up and ten down, whole teeth from corner to corner, a stepped diamond in each.
  const B = X(BW), zig = (len, put) => { const n = Math.round((len - 2 * B) / 40) * 20, at = len / 2 - n; for (let t = 0; t < n; t++) { const k = t % 20; put(at + t * 2, (k < 10 ? k : 19 - k) * 2 + B / 2 - 12); } };
  g.fillStyle = D.ivory1;
  zig(W, (x, v) => { g.fillRect(x, v, 2, 6); g.fillRect(x, H - v - 6, 2, 6); });
  zig(H, (y, v) => { g.fillRect(v, y, 6, 2); g.fillRect(W - v - 6, y, 6, 2); });
  for (const x of [B / 2, W - B / 2]) for (const y of [B / 2, H - B / 2]) for (const [r, k] of [[10, 'ivory1'], [6, 'ochre1'], [2, 'brown1']]) { g.fillStyle = D[k]; for (let v = -r; v < r; v += 2) { const u = r - Math.abs(v + 1) + 1; g.fillRect(Math.round(x) - u, Math.round(y) + v, 2 * u, 2); } }
  for (const [x, y, a, b] of [[BW, BW, w - 2 * BW, GW], [BW, h - BW - GW, w - 2 * BW, GW], [BW, BW, GW, h - 2 * BW], [w - BW - GW, BW, GW, h - 2 * BW]]) box(x, y, a, b, 'ochre');
  const dots = (len, put) => { const n = Math.round(len / 34); for (let i = 0; i < n; i++) put((i + 0.5) * (len / n) - 4); };
  dots(w - 2 * BW - 2 * GW, x => { x += GW; box(BW + x, BW + 5, 8, 8, 'brown'); box(BW + x, h - BW - 13, 8, 8, 'brown'); }); dots(h - 2 * BW, y => { box(BW + 5, BW + y, 8, 8, 'brown'); box(w - BW - 13, BW + y, 8, 8, 'brown'); });
  // Three stepped medallions, diamonds inside diamonds.
  for (const cx of [w * 0.25, w * 0.5, w * 0.75]) {
    const k = cx === w * 0.5 ? 1 : 0.86;
    for (const [r0, c] of [[300, 'indigo'], [250, 'ivory'], [210, 'ochre'], [165, 'indigo'], [120, 'ivory'], [80, 'teal'], [40, 'ivory']]) { const R = Math.round((r0 * k) / 20) * 20; for (let y = -R; y < R; y += 20) { const a = (R - Math.abs(y + 10)) * 0.72; if (a > 0) box(cx - a, h / 2 + y, a * 2, 20, c, lot()); } }
    box(cx - 5, h / 2 - 25, 10, 50, 'brown'); box(cx - 25, h / 2 - 5, 50, 10, 'brown');
  }
  // Small hooked figures between them.
  for (const fx of [w * 0.375, w * 0.625]) for (const fy of [h * 0.27, h * 0.73]) { for (let k = -2; k <= 2; k++) box(fx - 6 + k * 22, fy - 6, 12, 12, k % 2 ? 'ivory' : 'ochre'); box(fx - 2.5, fy - 35, 5, 70, 'brown'); }
  return L.finish();
}
