// Khatam drawn on a canvas, for the pictures made for the backgammon board (blender/nard_board.mjs). The pattern itself is in
// pure/khatam.js.
import { khatamStrip, tileSide, UNITS, KHATAM } from './pure/khatam.js';
import { penOf } from './pure/pen.js';

// One repeat of a strip `h` across, drawn once at the canvas's own resolution (`k` pixels to the unit) and kept: every
// strip of that size is filled from it.
const tiles = new Map();
function tile(h, k) {
  const key = `${h}|${k}`;
  if (tiles.has(key)) return tiles.get(key);
  const s = tileSide(h, k), hh = UNITS * s, period = 6 * s, k3 = khatamStrip(period * 3, hh);
  const c = document.createElement('canvas');
  c.width = Math.round(period * k); c.height = Math.ceil(hh * k);
  const g = penOf(c);
  g.scale(k, k);
  // The glue between the pieces shows as fine dark lines.
  g.fillStyle = KHATAM.ebony; g.fillRect(0, 0, period, hh);
  // The middle repeat of three, its star in the middle of the tile; the neighbours' edges fill the tile's ends.
  g.translate(-period, 0);
  const paths = {};
  for (const { p, m } of k3.tris) {
    const path = paths[m] ||= new Path2D();
    path.moveTo(p[0], p[1]); path.lineTo(p[2], p[3]); path.lineTo(p[4], p[5]); path.closePath();
  }
  for (const [m, path] of Object.entries(paths)) { g.fillStyle = KHATAM[m]; g.fill(path); }
  const brass = g.createLinearGradient(0, 0, 0, hh);
  brass.addColorStop(0, '#e2c27a'); brass.addColorStop(1, '#a8803a');
  g.fillStyle = brass;
  for (const [y0, y1] of k3.bands) g.fillRect(0, y0, period * 3, y1 - y0);
  const t = { c, hh, period };
  tiles.set(key, t);
  return t;
}

// A strip from the current origin along +x, `len` long and `h` across (0 is its outer edge), its middle star halfway
// along. `mitre` cuts both ends at 45 degrees, as the four sides of a frame meet.
export function strip(g, len, h, mitre = false) {
  const m = g.getTransform(), k = Math.hypot(m.a, m.b) || 1, t = tile(h, k), y0 = (h - t.hh) / 2;
  g.save();
  g.beginPath();
  if (mitre) { g.moveTo(0, 0); g.lineTo(len, 0); g.lineTo(len - h, h); g.lineTo(h, h); } else g.rect(0, 0, len, h);
  g.closePath();
  g.clip();
  g.fillStyle = KHATAM.ebony; g.fillRect(0, 0, len, h);
  const pattern = g.createPattern(t.c, 'repeat-x');
  pattern.setTransform(new DOMMatrix([1 / k, 0, 0, 1 / k, len / 2 - t.period / 2, y0]));
  g.fillStyle = pattern; g.fillRect(0, y0, len, t.hh);
  // The lacquer over it: warm, a touch brighter along the middle.
  const sheen = g.createLinearGradient(0, 0, 0, h);
  sheen.addColorStop(0, 'rgba(255,214,150,0.02)'); sheen.addColorStop(0.5, 'rgba(255,224,170,0.10)'); sheen.addColorStop(1, 'rgba(255,214,150,0.02)');
  g.fillStyle = sheen; g.fillRect(0, 0, len, h);
  g.restore();
}
