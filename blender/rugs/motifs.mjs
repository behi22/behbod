// What Persian rugs are drawn from: flowers seen from above and from the side (rosettes, palmettes), curved leaves, vines
// that curl into spirals, scalloped medallions, borders that turn their corners. Sizes are in knots.
import { TAU } from './loom.mjs';
import { Path } from './brush.mjs';

const lay = (g, p, fill, line, lw = 1.3) => { if (fill) { g.fillStyle = fill; g.fill(p); } if (line) { g.strokeStyle = line; g.lineWidth = lw; g.stroke(p); } };

// A scalloped round, a lobe on each axis so a mirrored quarter stays whole.
export function lobed(x, y, R, n, depth = 0.12, sy = 1) {
  const p = new Path();
  for (let i = 0; i <= 720; i++) {
    const a = (i / 720) * TAU, r = R * (1 - depth + depth * Math.abs(Math.cos((a * n) / 2)) ** 0.7), u = x + Math.sin(a) * r, v = y + Math.cos(a) * r * sy;
    i ? p.lineTo(u, v) : p.moveTo(u, v);
  }
  p.closePath();
  return p;
}

// rings: [size, dye] from the outside in, each a scalloped round outlined in `line`.
export function rosette(g, x, y, r, n, rings, line, lw = 1.2) {
  rings.forEach(([k, dye], i) => lay(g, lobed(x, y, r * k, n, i === rings.length - 1 && rings.length > 2 ? 0 : 0.2), dye, i ? null : line, lw));
}

// A leaf from (x, y), pointing along `rot`, bent sideways by `bend`, its rib in `rib`.
export function leaf(g, x, y, len, rot, dye, { fat = 0.3, bend = 0.25, line = null, rib = null } = {}) {
  g.save(); g.translate(x, y); g.rotate(rot);
  const p = new Path(), b = bend * len;
  p.moveTo(0, 0); p.quadraticCurveTo(len * 0.35, -fat * len + b * 0.4, len, b); p.quadraticCurveTo(len * 0.45, fat * len + b * 0.9, 0, 0); p.closePath();
  lay(g, p, dye, line, 1.1);
  if (rib) { g.strokeStyle = rib; g.lineWidth = 1; g.beginPath(); g.moveTo(len * 0.12, 0); g.quadraticCurveTo(len * 0.5, b * 0.35, len * 0.8, b * 0.8); g.stroke(); }
  g.restore();
}

// Shah Abbasi's palmette: a flower cut open, fans of petals one inside the other, on two curled leaves. `rot` 0 points up.
export function palmette(g, x, y, s, rot, { outer, mid, inner, heart, line, calyx, eye }) {
  g.save(); g.translate(x, y); g.rotate(rot); g.scale(s, s);
  const lw = 1.25 / s;
  const fan = (n, spread, len, wide, from, dye) => {
    // From the sides in, so the middle petal lies on top.
    const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => Math.abs(b - (n - 1) / 2) - Math.abs(a - (n - 1) / 2));
    for (const i of order) {
      const a = ((i / (n - 1)) * 2 - 1) * spread, l = len * (1 - 0.3 * (Math.abs(a) / spread) ** 1.5);
      g.save(); g.translate(0, from); g.rotate(a);
      const p = new Path(); p.moveTo(0, 0); p.bezierCurveTo(-wide, -l * 0.45, -wide * 0.95, -l * 0.82, 0, -l); p.bezierCurveTo(wide * 0.95, -l * 0.82, wide, -l * 0.45, 0, 0); p.closePath();
      lay(g, p, dye, line, lw); g.restore();
    }
  };
  if (calyx) for (const m of [-1, 1]) {
    g.save(); g.scale(m, 1);
    const p = new Path(); p.moveTo(0, 0.5); p.bezierCurveTo(0.5, 0.78, 1.02, 0.55, 0.98, 0.12); p.bezierCurveTo(0.84, 0.36, 0.55, 0.36, 0.2, 0.3); p.closePath();
    lay(g, p, calyx, line, lw); g.restore();
  }
  fan(9, 1.95, 1.18, 0.2, 0.26, outer);
  fan(7, 1.7, 0.86, 0.19, 0.24, mid);
  lay(g, lobed(0, 0.06, 0.46, 8, 0.14, 1.12), inner, line, lw);
  fan(5, 1.15, 0.5, 0.12, 0.3, heart);
  if (eye) { g.fillStyle = eye; g.beginPath(); g.arc(0, 0.12, 0.12, 0, TAU); g.fill(); }
  g.restore();
}

export function bud(g, x, y, r, rot, dye, green, line) {
  g.save(); g.translate(x, y); g.rotate(rot);
  for (const m of [-1, 1]) leaf(g, 0, 0, r * 0.95, m * 0.75, green, { fat: 0.26, bend: 0 });
  leaf(g, 0, 0, r * 1.35, 0, dye, { fat: 0.42, bend: 0, line });
  g.restore();
}

// A line through at(t), t 0 to 1; `beside` is called every `step` knots along it with the place, its direction and a side.
export function vine(g, at, dye, wide, step, beside) {
  const p = new Path(), pts = [];
  for (let i = 0; i <= 160; i++) { const q = at(i / 160); pts.push(q); i ? p.lineTo(...q) : p.moveTo(...q); }
  g.strokeStyle = dye; g.lineWidth = wide; g.stroke(p);
  if (!beside) return;
  let run = step / 2, side = 1;
  for (let i = 1; i < pts.length; i++) {
    run += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    if (run < step) continue;
    run -= step; side = -side;
    beside(pts[i][0], pts[i][1], Math.atan2(pts[i][1] - pts[i - 1][1], pts[i][0] - pts[i - 1][0]), side, i / 160);
  }
}

export const spiral = (x, y, r0, r1, a0, turns, way) => t => { const r = r0 + (r1 - r0) * t ** 0.85, a = a0 + way * turns * TAU * t; return [x + Math.cos(a) * r, y + Math.sin(a) * r]; };

// Bands round the edge, drawn once for the end and once for the side of the quarter, meeting on the corner's diagonal.
// draw(g, u, v): u runs from the middle toward the corner, v in from the edge; `reach` is where the corner is.
export function edges(L, wide, draw) {
  const { g, w, h } = L;
  for (const side of [0, 1]) {
    const reach = side ? h : w;
    g.save();
    if (side) g.transform(0, 1, -1, 0, w, 0); else g.transform(1, 0, 0, -1, 0, h);
    g.beginPath(); g.moveTo(-60, 0); g.lineTo(reach, 0); g.lineTo(reach - wide, wide); g.lineTo(-60, wide); g.closePath(); g.clip();
    draw(g, reach, side);
    g.restore();
  }
}
// Even steps from the middle to the corner's diagonal for a row that runs `v` in from the edge.
export const steps = (reach, v, pitch) => { const n = Math.max(1, Math.round((reach - v) / pitch)); return { n, d: (reach - v) / n }; };

export const stripe = (g, reach, v, wide, dye) => { g.fillStyle = dye; g.fillRect(-60, v, reach + 60, wide + 0.02); };
// A barber's pole line.
export function candy(g, reach, v, wide, a, b, len = 6) {
  stripe(g, reach, v, wide, a); g.fillStyle = b;
  for (let u = -60; u < reach; u += len * 2) { g.beginPath(); g.moveTo(u, v); g.lineTo(u + len, v); g.lineTo(u + len + wide, v + wide); g.lineTo(u + wide, v + wide); g.closePath(); g.fill(); }
}
