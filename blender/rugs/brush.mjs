// A small painter for the looms: paths, lines and clips in flat colours, no blending, so it needs no browser. The names
// follow the canvas it stands in for.
const TAU = Math.PI * 2;

export class Path {
  constructor() { this.runs = []; this.run = null; }
  moveTo(x, y) { this.runs.push(this.run = [[x, y]]); }
  lineTo(x, y) { this.run ? this.run.push([x, y]) : this.moveTo(x, y); }
  curve(n, f) { for (let i = 1; i <= n; i++) this.lineTo(...f(i / n)); }
  quadraticCurveTo(a, b, x, y) { const [u, v] = this.run.at(-1); this.curve(10, t => { const s = 1 - t; return [s * s * u + 2 * s * t * a + t * t * x, s * s * v + 2 * s * t * b + t * t * y]; }); }
  bezierCurveTo(a, b, c, d, x, y) { const [u, v] = this.run.at(-1); this.curve(14, t => { const s = 1 - t; return [s ** 3 * u + 3 * s * s * t * a + 3 * s * t * t * c + t ** 3 * x, s ** 3 * v + 3 * s * s * t * b + 3 * s * t * t * d + t ** 3 * y]; }); }
  ellipse(x, y, rx, ry, turn, a0, a1) { const c = Math.cos(turn), s = Math.sin(turn), at = a => { const u = Math.cos(a) * rx, v = Math.sin(a) * ry; return [x + u * c - v * s, y + u * s + v * c]; }; if (!this.run) this.moveTo(...at(a0)); else this.lineTo(...at(a0)); this.curve(Math.max(8, Math.ceil((20 + Math.max(rx, ry) * 0.8) * Math.abs(a1 - a0) / TAU)), t => at(a0 + (a1 - a0) * t)); }
  arc(x, y, r, a0, a1) { this.ellipse(x, y, r, r, 0, a0, a1); }
  rect(x, y, w, h) { this.moveTo(x, y); this.lineTo(x + w, y); this.lineTo(x + w, y + h); this.lineTo(x, y + h); this.closePath(); }
  closePath() { if (this.run?.length) { this.run.push([...this.run[0]]); this.run = null; } }
}

export class Brush {
  constructor(w, h) {
    this.w = w; this.h = h;
    this.px = new Uint32Array(w * h);
    this.m = [1, 0, 0, 1, 0, 0]; this.mask = null; this.stack = []; this.path = new Path();
    this.fillStyle = this.strokeStyle = '#000000'; this.lineWidth = 1;
  }
  save() { this.stack.push([this.m, this.mask, this.fillStyle, this.strokeStyle, this.lineWidth]); }
  restore() { [this.m, this.mask, this.fillStyle, this.strokeStyle, this.lineWidth] = this.stack.pop(); }
  transform(a, b, c, d, e, f) { const [A, B, C, D, E, F] = this.m; this.m = [A * a + C * b, B * a + D * b, A * c + C * d, B * c + D * d, A * e + C * f + E, B * e + D * f + F]; }
  translate(x, y) { this.transform(1, 0, 0, 1, x, y); }
  rotate(r) { const c = Math.cos(r), s = Math.sin(r); this.transform(c, s, -s, c, 0, 0); }
  scale(x, y = x) { this.transform(x, 0, 0, y, 0, 0); }
  beginPath() { this.path = new Path(); }
  fillRect(x, y, w, h) { const p = new Path(); p.rect(x, y, w, h); this.fill(p); }
  out(p) { const [a, b, c, d, e, f] = this.m; return p.runs.map(r => r.map(([x, y]) => [a * x + c * y + e, b * x + d * y + f])); }
  // Every run of dots inside the shapes, a row at a time.
  spans(polys, paint) {
    let lo = Infinity, hi = -Infinity;
    const lines = [];
    for (const r of polys) for (let i = 0, n = r.length; i < n; i++) {
      const [x0, y0] = r[i], [x1, y1] = r[(i + 1) % n];
      if (y0 === y1) continue;
      lines.push(y0 < y1 ? [y0, y1, x0, (x1 - x0) / (y1 - y0), 1] : [y1, y0, x1, (x0 - x1) / (y0 - y1), -1]);
      lo = Math.min(lo, y0, y1); hi = Math.max(hi, y0, y1);
    }
    const from = Math.max(0, Math.ceil(lo - 0.5)), to = Math.min(this.h - 1, Math.floor(hi - 0.5));
    if (from > to) return;
    lines.sort((a, b) => a[0] - b[0]);
    let k = 0, live = [];
    for (let y = from; y <= to; y++) {
      const at = y + 0.5;
      while (k < lines.length && lines[k][0] <= at) live.push(lines[k++]);
      live = live.filter(l => l[1] > at);
      const cuts = live.map(l => [l[2] + (at - l[0]) * l[3], l[4]]).sort((a, b) => a[0] - b[0]);
      for (let i = 0, wind = 0; i < cuts.length - 1; i++) {
        wind += cuts[i][1];
        if (!wind) continue;
        const a = Math.max(0, Math.ceil(cuts[i][0] - 0.5)), b = Math.min(this.w - 1, Math.ceil(cuts[i + 1][0] - 0.5) - 1);
        if (a <= b) paint(y * this.w + a, y * this.w + b);
      }
    }
  }
  paint(polys, dye) {
    const v = parseInt(dye.slice(1), 16), { px, mask } = this;
    this.spans(polys, (a, b) => { if (!mask) px.fill(v, a, b + 1); else for (let i = a; i <= b; i++) if (mask[i]) px[i] = v; });
  }
  fill(p = this.path) { this.paint(this.out(p), this.fillStyle); }
  clip(p = this.path) {
    const m = new Uint8Array(this.w * this.h), was = this.mask;
    this.spans(this.out(p), (a, b) => { if (!was) m.fill(1, a, b + 1); else for (let i = a; i <= b; i++) m[i] = was[i]; });
    this.mask = m;
  }
  stroke(p = this.path) {
    const [a, b, c, d] = this.m, r = (this.lineWidth * Math.sqrt(Math.abs(a * d - b * c))) / 2;
    for (const run of this.out(p)) for (let i = 0; i < run.length; i++) {
      const [x, y] = run[i], dot = [];
      for (let k = 0; k < 10; k++) dot.push([x + Math.cos((k / 10) * TAU) * r, y + Math.sin((k / 10) * TAU) * r]);
      this.paint([dot], this.strokeStyle);
      if (i === run.length - 1) break;
      const [u, v] = run[i + 1], l = Math.hypot(u - x, v - y);
      if (l < 1e-6) continue;
      const nx = (-(v - y) / l) * r, ny = ((u - x) / l) * r;
      this.paint([[[x + nx, y + ny], [u + nx, v + ny], [u - nx, v - ny], [x - nx, y - ny]]], this.strokeStyle);
    }
  }
}
for (const k of ['moveTo', 'lineTo', 'quadraticCurveTo', 'bezierCurveTo', 'ellipse', 'arc', 'rect', 'closePath']) Brush.prototype[k] = function (...a) { this.path[k](...a); };
