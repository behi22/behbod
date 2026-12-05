// The game cases' art, drawn in code: a spine for each case on the shelf and a cover for each in the games panel. One
// house style for the set (the art full bleed with depth, light and air; the title in a band along the foot; the sign
// and number at the top), and an original scene for each game in its own colours. No logos, characters, key art or
// real cover layouts. Each scene is two halves, far and near, so a cover can be painted in two quiet moments.
import { titleLines } from './pure/shelf.js';

const SANS = "system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
const MONO = "'JetBrains Mono', ui-monospace, Consolas, monospace";
const HEAVY = `Archivo, ${SANS}`;

function rng(seed) {
  let s = 0;
  for (const c of seed) s = (s * 31 + c.charCodeAt(0)) >>> 0;
  s = s % 2147483646 + 1;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => { const [x, y] = [hex(a), hex(b)]; return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * t)).join(',')})`; };
const rgba = (h, a) => `rgba(${hex(h).join(',')},${a})`;
const lum = h => { const [r, g, b] = hex(h); return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255; };
function vgrad(g, x, y, w, h, stops) {
  const gr = g.createLinearGradient(0, y, 0, y + h);
  stops.forEach((c, i) => gr.addColorStop(Array.isArray(c) ? c[0] : i / (stops.length - 1), Array.isArray(c) ? c[1] : c));
  g.fillStyle = gr; g.fillRect(x, y, w, h);
}
function glow(g, x, y, r, colour) {
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, colour); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); g.restore();
}
// A soft round patch in normal blending: smoke, shade, cloud.
function puff(g, x, y, r, colour) {
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, colour); gr.addColorStop(1, colour.replace(/[\d.]+\)$/, '0)'));
  g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
}
function poly(g, pts, colour) { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fillStyle = colour; g.fill(); }
// A city's silhouette along `base`, buildings `h0` to `h1` tall; lit windows when `lit` is a colour; snow on the roofs
// when `cap` is one. Every building and every window go in one fill each.
function skyline(g, r, w, base, h0, h1, colour, lit = null, { min = 0.05, max = 0.13, spires = 0, cap = null, odds = 0.32 } = {}) {
  const body = new Path2D(), win = new Path2D(), caps = new Path2D();
  let x = -r() * w * 0.05;
  while (x < w) {
    const bw = w * (min + r() * (max - min)), bh = h0 + r() * (h1 - h0);
    body.rect(x, base - bh, bw + 1, bh + 1);
    if (spires && r() < spires) { body.moveTo(x + bw * 0.3, base - bh); body.lineTo(x + bw * 0.5, base - bh - bh * 0.35); body.lineTo(x + bw * 0.7, base - bh); body.closePath(); }
    if (cap) caps.rect(x - w * 0.002, base - bh - w * 0.006, bw + w * 0.004, w * 0.008);
    if (lit) {
      const cw = Math.max(1, bw / 7), ch = Math.max(1, cw * 1.3);
      for (let yy = base - bh + ch * 1.4; yy < base - ch; yy += ch * 2) for (let xx = x + cw; xx < x + bw - cw; xx += cw * 2) if (r() < odds) win.rect(xx, yy, cw, ch);
    }
    x += bw + w * 0.004;
  }
  g.fillStyle = colour; g.fill(body);
  if (lit) { g.fillStyle = lit; g.fill(win); }
  if (cap) { g.fillStyle = cap; g.fill(caps); }
}
function hills(g, r, w, base, amp, colour, bottom, step = 0.04) {
  g.beginPath(); g.moveTo(0, bottom);
  for (let x = 0; x <= w + 1; x += w * step) g.lineTo(x, base - amp * (0.4 + 0.6 * Math.abs(Math.sin(x / w * 7 + r() * 0.8))));
  g.lineTo(w, bottom); g.closePath(); g.fillStyle = colour; g.fill();
}
function streaks(g, r, w, h, n, colour, angle, len, width = 1, y0 = 0, y1 = h) {
  g.strokeStyle = colour; g.lineWidth = width; g.beginPath();
  for (let i = 0; i < n; i++) { const x = r() * w * 1.2 - w * 0.1, y = y0 + r() * (y1 - y0), l = len * (0.6 + r() * 0.8); g.moveTo(x, y); g.lineTo(x + Math.sin(angle) * l, y + Math.cos(angle) * l); }
  g.stroke();
}
function dots(g, r, x0, y0, w, h, n, colour, size) {
  g.fillStyle = colour; g.beginPath();
  for (let i = 0; i < n; i++) { const s = size * (0.4 + r() * 0.9), x = x0 + r() * w, y = y0 + r() * h; g.moveTo(x + s, y); g.arc(x, y, s, 0, 7); }
  g.fill();
}
// Soft shafts of light fanning from x, y between angles a0 and a1, in one fill.
function rays(g, r, x, y, n, len, a0, a1, rgb, alpha) {
  g.save(); g.globalCompositeOperation = 'lighter';
  const gr = g.createRadialGradient(x, y, 0, x, y, len);
  gr.addColorStop(0, `rgba(${rgb},${alpha})`); gr.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = gr; g.beginPath();
  for (let i = 0; i < n; i++) {
    const a = a0 + (a1 - a0) * (i + r() * 0.8) / n, s = 0.012 + r() * 0.03;
    g.moveTo(x, y); g.lineTo(x + Math.cos(a - s) * len, y + Math.sin(a - s) * len); g.lineTo(x + Math.cos(a + s) * len, y + Math.sin(a + s) * len); g.closePath();
  }
  g.fill(); g.restore();
}
// A soft level band of haze centred on y.
function band(g, y, hh, w, rgb, a) {
  const gr = g.createLinearGradient(0, y - hh, 0, y + hh);
  gr.addColorStop(0, `rgba(${rgb},0)`); gr.addColorStop(0.5, `rgba(${rgb},${a})`); gr.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = gr; g.fillRect(0, y - hh, w, hh * 2);
}
// Specks that catch the light: a faint halo and a bright core each, two fills for the lot.
function motes(g, r, n, x0, y0, w, h, rgb, size, a = 0.8) {
  g.save(); g.globalCompositeOperation = 'lighter';
  const halo = new Path2D(), core = new Path2D();
  for (let i = 0; i < n; i++) {
    const x = x0 + r() * w, y = y0 + r() * h, s = size * (0.3 + r());
    halo.moveTo(x + s * 2.6, y); halo.arc(x, y, s * 2.6, 0, 7); core.moveTo(x + s, y); core.arc(x, y, s, 0, 7);
  }
  g.fillStyle = `rgba(${rgb},${a * 0.14})`; g.fill(halo); g.fillStyle = `rgba(${rgb},${a * 0.75})`; g.fill(core);
  g.restore();
}
// Cloud bands lit from below: a warm rim, then the dark body over it.
function litClouds(g, r, w, h, n, y0, y1, rim, body) {
  for (let i = 0; i < n; i++) {
    const y = h * (y0 + (y1 - y0) * i / n + r() * 0.02), cx = w * r(), rw = w * (0.3 + r() * 0.4), rh = h * (0.01 + r() * 0.015);
    g.fillStyle = rim; g.beginPath(); g.ellipse(cx, y + rh * 0.6, rw, rh, 0, 0, 7); g.fill();
    g.fillStyle = body; g.beginPath(); g.ellipse(cx, y, rw, rh, 0, 0, 7); g.fill();
  }
}
let grainTile = null;
function grain(g, r, w, h, alpha) {
  if (!grainTile) {
    const S = 128, q = rng('grain');
    grainTile = document.createElement('canvas');
    grainTile.width = grainTile.height = S;
    const t = grainTile.getContext('2d', { willReadFrequently: true });
    for (let i = 0; i < Math.round(S * S / 60); i++) { t.fillStyle = `rgba(${q() < 0.5 ? '255,255,255' : '0,0,0'},${0.4 + q() * 0.6})`; t.fillRect(q() * S, q() * S, 1 + q(), 1 + q()); }
  }
  const p = g.createPattern(grainTile, 'repeat');
  p.setTransform(new DOMMatrix([1, 0, 0, 1, -r() * 128, -r() * 128]));
  g.save(); g.globalAlpha = alpha; g.fillStyle = p; g.fillRect(0, 0, w, h); g.restore();
}
function vignette(g, w, h, k) {
  const gr = g.createRadialGradient(w / 2, h * 0.45, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.78);
  gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, `rgba(0,0,0,${k})`);
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
}
function palm(g, x, base, hgt, colour, lean = 0.12) {
  g.strokeStyle = colour; g.lineWidth = hgt * 0.035; g.lineCap = 'round';
  const tx = x + hgt * lean, ty = base - hgt;
  g.beginPath(); g.moveTo(x, base); g.quadraticCurveTo(x + hgt * lean * 0.2, base - hgt * 0.5, tx, ty); g.stroke();
  g.lineWidth = hgt * 0.022; g.beginPath();
  for (let i = 0; i < 7; i++) {
    const a = -Math.PI * 0.95 + i * Math.PI * 0.32, l = hgt * (0.32 + (i % 2) * 0.08);
    g.moveTo(tx, ty); g.quadraticCurveTo(tx + Math.cos(a) * l * 0.6, ty + Math.sin(a) * l * 0.6 - hgt * 0.06, tx + Math.cos(a) * l, ty + Math.sin(a) * l + hgt * 0.1);
  }
  g.stroke();
}
// A wooden crate: its front s across with the top left at x, y; `o` leans the top and side (+ shows the right side).
function crate(g, x, y, s, o, shadow) {
  const dy = s * 0.16, f = s * 0.11, lw = Math.max(0.6, s * 0.01);
  if (shadow) {
    poly(g, [[x + s, y + s * 0.35], [x + s * 1.75, y + s * 0.78], [x + s * 1.75, y + s * 1.03], [x + s * 0.2, y + s * 1.03], [x, y + s]], 'rgba(85,50,18,.34)');
    vgrad(g, x - s * 0.04, y + s * 0.96, s * 1.1, s * 0.07, ['rgba(60,35,12,.5)', 'rgba(60,35,12,0)']);
  }
  ['#b27c42', '#a7723b', '#bb8648', '#a26d38'].forEach((c, i) => { g.fillStyle = c; g.fillRect(x, y + s * i / 4, s, s / 4 + 0.5); });
  g.strokeStyle = 'rgba(95,58,24,.35)'; g.lineWidth = lw; g.beginPath();
  for (let i = 0; i < 9; i++) { const yy = y + s * (0.04 + i * 0.11); g.moveTo(x, yy); g.bezierCurveTo(x + s * 0.3, yy + s * 0.012, x + s * 0.6, yy - s * 0.012, x + s, yy); }
  g.stroke();
  g.fillStyle = 'rgba(58,32,12,.65)'; for (let i = 1; i < 4; i++) g.fillRect(x, y + s * i / 4 - s * 0.006, s, s * 0.012);
  g.save(); g.beginPath(); g.rect(x + f, y + f, s - 2 * f, s - 2 * f); g.clip();
  g.lineCap = 'butt';
  g.strokeStyle = '#5e3a18'; g.lineWidth = f * 1.3; g.beginPath(); g.moveTo(x, y + s); g.lineTo(x + s, y); g.stroke();
  g.strokeStyle = '#98622f'; g.lineWidth = f; g.stroke();
  g.restore();
  g.fillStyle = '#5e3a18'; g.fillRect(x, y, s, f); g.fillRect(x, y + s - f, s, f); g.fillRect(x, y, f, s); g.fillRect(x + s - f, y, f, s);
  g.fillStyle = '#93602e'; g.fillRect(x + lw, y + lw, s - 2 * lw, f - 2 * lw); g.fillRect(x + lw, y + s - f + lw, s - 2 * lw, f - 2 * lw); g.fillRect(x + lw, y + lw, f - 2 * lw, s - 2 * lw); g.fillRect(x + s - f + lw, y + lw, f - 2 * lw, s - 2 * lw);
  g.fillStyle = 'rgba(255,228,175,.35)'; g.fillRect(x, y, s, f * 0.22); g.fillRect(x, y, f * 0.22, s);
  g.fillStyle = '#2e2014'; g.beginPath();
  for (const [u, v] of [[0.055, 0.055], [0.945, 0.055], [0.055, 0.945], [0.945, 0.945], [0.5, 0.055], [0.5, 0.945]]) { g.moveTo(x + s * u + s * 0.017, y + s * v); g.arc(x + s * u, y + s * v, s * 0.017, 0, 7); }
  g.fill();
  poly(g, [[x, y], [x + s, y], [x + s + o, y - dy], [x + o, y - dy]], '#d7a86a');
  g.strokeStyle = 'rgba(120,80,35,.55)'; g.lineWidth = lw; g.beginPath();
  for (let i = 1; i < 4; i++) { const t = i / 4; g.moveTo(x + o * t, y - dy * t); g.lineTo(x + s + o * t, y - dy * t); }
  g.stroke();
  if (o > 0) poly(g, [[x + s, y], [x + s + o, y - dy], [x + s + o, y + s - dy], [x + s, y + s]], '#6c4420');
  else poly(g, [[x, y], [x + o, y - dy], [x + o, y + s - dy], [x, y + s]], '#c49058');
}
// A row of round arches on pillars, `broken` the one fallen; `rim` lights the edges that face the point `sx`.
function arcade(g, x0, base, pw, ph, gap, n, c, rim, broken, sx) {
  g.fillStyle = c; g.strokeStyle = c; g.lineWidth = pw * 0.85; g.lineCap = 'butt';
  for (let i = 0; i < n + 1; i++) { const k = i === broken ? 0.45 : 1; g.fillRect(x0 + i * gap, base - ph * k, pw, ph * k); }
  for (let i = 0; i < n; i++) { if (i === broken) continue; g.beginPath(); g.arc(x0 + i * gap + gap / 2 + pw / 2, base - ph, gap / 2, Math.PI, i === broken - 1 ? Math.PI * 1.45 : Math.PI * 2); g.stroke(); }
  if (!rim) return;
  g.fillStyle = rim;
  for (let i = 0; i < n + 1; i++) { const px = x0 + i * gap, k = i === broken ? 0.45 : 1, side = px + pw / 2 < sx ? px + pw - Math.max(1, pw * 0.12) : px; g.fillRect(side, base - ph * k, Math.max(1, pw * 0.12), ph * k); }
  g.strokeStyle = rim; g.lineWidth = Math.max(1, pw * 0.1); g.beginPath();
  for (let i = 0; i < n; i++) { if (i === broken || i === broken - 1) continue; const cx = x0 + i * gap + gap / 2 + pw / 2, R = gap / 2 - pw * 0.42; g.moveTo(cx + Math.cos(Math.PI * 1.1) * R, base - ph + Math.sin(Math.PI * 1.1) * R); g.arc(cx, base - ph, R, Math.PI * 1.1, Math.PI * 1.9); }
  g.stroke();
}

// A neon sign hung off a wall on a bracket (`side` -1 wall on the left, 1 on the right): a dark box, a tube round its
// edge and two short tubes inside, its glow, and its light spilt on the wet road below at `road`.
function neon(g, r, x, y, sw, sh, side, tube, light, road) {
  const lw = Math.max(1, sw * 0.04), wall = side < 0 ? x : x + sw;
  g.fillStyle = '#05070a'; g.fillRect(side < 0 ? wall - sw * 0.16 : wall, y + sh * 0.22, sw * 0.16, lw * 1.2);
  g.fillRect(side < 0 ? wall - sw * 0.16 : wall + sw * 0.16 - lw, y + sh * 0.1, lw, sh * 0.8);
  g.fillStyle = 'rgba(8,6,8,.92)'; g.fillRect(x, y, sw, sh);
  glow(g, x + sw / 2, y + sh / 2, sw * 0.9, light);
  g.lineWidth = lw; g.lineJoin = 'round'; g.strokeStyle = tube;
  g.beginPath(); g.roundRect(x + lw * 1.5, y + lw * 1.5, sw - lw * 3, sh - lw * 3, lw * 2); g.stroke();
  g.lineWidth = lw * 1.2; g.beginPath();
  g.moveTo(x + sw * 0.22, y + sh * 0.38); g.lineTo(x + sw * 0.78, y + sh * 0.38);
  g.moveTo(x + sw * 0.3, y + sh * 0.64); g.lineTo(x + sw * 0.7, y + sh * 0.64); g.stroke();
  g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = Math.max(1, lw * 0.35); g.beginPath();
  g.moveTo(x + sw * 0.22, y + sh * 0.38); g.lineTo(x + sw * 0.78, y + sh * 0.38); g.stroke();
  for (let i = 0; i < 12; i++) { g.fillStyle = light.replace(/[\d.]+\)$/, `${(0.32 - i * 0.025).toFixed(3)})`); g.fillRect(x + (r() - 0.5) * sw * 0.15, road + i * sh * 0.32, sw, Math.max(1, sh * 0.09)); }
}

// Each scene, far half then near half, in a w by h box. `r` is the game's own random stream (it runs on from the far
// half into the near), `P` its colours.
const ART = {
  ring: [
    (g, w, h, r) => {
      vgrad(g, 0, 0, w, h, ['#3d4c2b', '#2e3a21', '#242d1a']);
      for (let i = 0; i < 9; i++) puff(g, r() * w, r() * h, w * (0.12 + r() * 0.18), i % 2 ? 'rgba(200,210,150,.12)' : 'rgba(10,14,6,.26)');
      const sea = new Path2D(); sea.moveTo(w, h * 0.5); sea.bezierCurveTo(w * 0.8, h * 0.6, w * 0.7, h * 0.8, w * 0.76, h); sea.lineTo(w, h); sea.closePath();
      const sg = g.createLinearGradient(w * 0.75, h * 0.8, w, h * 0.6); sg.addColorStop(0, '#46707a'); sg.addColorStop(1, '#1b323c');
      g.fillStyle = sg; g.fill(sea);
      g.strokeStyle = 'rgba(230,240,230,.5)'; g.lineWidth = Math.max(1, w * 0.004); g.stroke(sea);
      const thin = new Path2D(), thick = new Path2D();
      for (let k = 0; k < 18; k++) { const p = k % 4 ? thin : thick; for (let i = 0; i <= 40; i++) { const t = i / 40, x = t * w, y = h * (0.04 + k * 0.054) + Math.sin(t * 9 + k * 0.7) * h * 0.02 + Math.sin(t * 3.3 + k) * h * 0.035; i ? p.lineTo(x, y) : p.moveTo(x, y); } }
      g.lineWidth = Math.max(1, w * 0.003); g.strokeStyle = 'rgba(200,210,150,.13)'; g.stroke(thin); g.strokeStyle = 'rgba(220,230,170,.3)'; g.stroke(thick);
      g.strokeStyle = '#38606a'; g.lineWidth = w * 0.012; g.beginPath(); g.moveTo(w * 0.02, h * 0.04); g.bezierCurveTo(w * 0.3, h * 0.3, w * 0.18, h * 0.56, w * 0.5, h * 0.72); g.quadraticCurveTo(w * 0.66, h * 0.8, w * 0.8, h * 0.78); g.stroke();
      const road = new Path2D(); road.moveTo(0, h * 0.7); road.quadraticCurveTo(w * 0.4, h * 0.55, w * 0.62, h * 0.18); road.moveTo(w * 0.1, h * 0.25); road.lineTo(w * 0.7, h * 0.5);
      g.strokeStyle = 'rgba(20,20,14,.5)'; g.lineWidth = w * 0.016; g.stroke(road); g.strokeStyle = 'rgba(196,186,152,.5)'; g.lineWidth = w * 0.006; g.stroke(road);
      const roofs = new Path2D(), shade = new Path2D();
      for (let i = 0; i < 34; i++) { const x = w * (0.3 + r() * 0.26), y = h * (0.32 + r() * 0.2), bw = w * (0.018 + r() * 0.014), bh = w * (0.014 + r() * 0.012); shade.rect(x + w * 0.006, y + w * 0.006, bw, bh); roofs.rect(x, y, bw, bh); }
      g.fillStyle = 'rgba(10,12,6,.45)'; g.fill(shade); g.fillStyle = 'rgba(218,210,180,.72)'; g.fill(roofs);
    },
    (g, w, h, r, P) => {
      const cx = w * 0.46, cy = h * 0.42, R = w * 0.36;
      g.save(); g.beginPath(); g.rect(0, 0, w, h); g.arc(cx, cy, R, 0, 7); g.clip('evenodd');
      g.fillStyle = rgba(P.accent, 0.16); g.fillRect(0, 0, w, h);
      g.strokeStyle = rgba(P.accent, 0.16); g.lineWidth = Math.max(1, w * 0.004); g.beginPath();
      for (let x = -h; x < w; x += w * 0.03) { g.moveTo(x, h); g.lineTo(x + h, 0); }
      g.stroke(); g.restore();
      g.strokeStyle = rgba(P.accent, 0.25); g.lineWidth = w * 0.045; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.stroke();
      g.strokeStyle = P.accent; g.lineWidth = w * 0.01; g.stroke();
      g.setLineDash([w * 0.02, w * 0.015]); g.strokeStyle = '#f4efe0'; g.lineWidth = w * 0.006; g.beginPath(); g.arc(cx + w * 0.05, cy - h * 0.03, R * 0.45, 0, 7); g.stroke();
      // The plane's line across the map, and the plane on it.
      g.setLineDash([w * 0.012, w * 0.012]); g.strokeStyle = 'rgba(244,239,224,.5)'; g.lineWidth = Math.max(1, w * 0.004); g.beginPath(); g.moveTo(-w * 0.05, h * 0.12); g.lineTo(w * 1.05, h * 0.5); g.stroke(); g.setLineDash([]);
      g.save(); g.translate(w * 0.808, h * 0.416); g.rotate(Math.atan2(h * 0.38, w * 1.1)); const s = w * 0.055;
      for (const [dx, c] of [[s * 0.25, 'rgba(0,0,0,.3)'], [0, '#ece6d0']]) {
        g.save(); g.translate(dx, dx); g.fillStyle = c; g.beginPath(); g.ellipse(0, 0, s * 0.75, s * 0.12, 0, 0, 7); g.fill();
        poly(g, [[-s * 0.05, 0], [s * 0.12, -s * 0.85], [s * 0.3, -s * 0.85], [s * 0.24, 0], [s * 0.3, s * 0.85], [s * 0.12, s * 0.85]], c);
        poly(g, [[-s * 0.55, 0], [-s * 0.72, -s * 0.32], [-s * 0.6, -s * 0.32], [-s * 0.42, 0], [-s * 0.6, s * 0.32], [-s * 0.72, s * 0.32]], c);
        g.restore();
      }
      g.restore();
      for (const [x, y] of [[0.3, 0.3], [0.58, 0.36], [0.5, 0.58]]) {
        glow(g, w * x, h * (y - 0.02), w * 0.07, rgba(P.accent, 0.55));
        g.strokeStyle = rgba(P.accent, 0.6); g.lineWidth = Math.max(1, w * 0.003); g.beginPath(); g.moveTo(w * x, h * (y - 0.04)); g.lineTo(w * x, h * (y - 0.14)); g.stroke();
        poly(g, [[w * x, h * y], [w * (x - 0.025), h * (y - 0.04)], [w * (x + 0.025), h * (y - 0.04)]], P.accent);
      }
      for (let i = 0; i < 4; i++) puff(g, r() * w, r() * h, w * (0.14 + r() * 0.1), 'rgba(0,0,0,.2)');
      g.strokeStyle = 'rgba(240,236,220,.1)'; g.lineWidth = 1; g.beginPath();
      for (let i = 1; i < 6; i++) { g.moveTo(w * i / 6, 0); g.lineTo(w * i / 6, h); g.moveTo(0, h * i / 6); g.lineTo(w, h * i / 6); }
      g.stroke();
      g.fillStyle = 'rgba(240,236,220,.5)'; g.font = `600 ${Math.round(w * 0.028)}px ${MONO}`; g.textAlign = 'center'; g.textBaseline = 'top';
      'ABCDEF'.split('').forEach((c, i) => g.fillText(c, w * (i + 0.5) / 6, h * 0.1));
    },
  ],
  rain: [
    (g, w, h, r) => {
      vgrad(g, 0, 0, w, h * 0.72, ['#1f2221', '#353834', '#575142', '#6c604a']);
      for (let i = 0; i < 14; i++) { g.fillStyle = `rgba(24,26,25,${0.2 + r() * 0.25})`; g.beginPath(); g.ellipse(r() * w, h * (0.04 + r() * 0.36), w * (0.2 + r() * 0.3), h * (0.01 + r() * 0.02), 0, 0, 7); g.fill(); }
      const flats = new Path2D(), lit = new Path2D(), unlit = new Path2D();
      for (let x = -w * 0.02; x < w;) {
        const bw = w * (0.1 + r() * 0.1), bh = h * (0.1 + r() * 0.12), base = h * 0.6;
        flats.rect(x, base - bh, bw, bh);
        for (let yy = base - bh + h * 0.012; yy < base - h * 0.01; yy += h * 0.018) for (let xx = x + w * 0.008; xx < x + bw - w * 0.012; xx += w * 0.02) (r() < 0.05 ? lit : unlit).rect(xx, yy, w * 0.01, h * 0.008);
        x += bw + w * 0.01;
      }
      g.fillStyle = '#4b4a43'; g.fill(flats); g.fillStyle = 'rgba(30,30,26,.25)'; g.fill(unlit); g.fillStyle = 'rgba(255,190,110,.75)'; g.fill(lit);
      band(g, h * 0.57, h * 0.06, w, '120,114,98', 0.55);
      const base = h * 0.73, dark = '#22221d', mid = '#2b2b25';
      g.fillStyle = mid; g.fillRect(w * 0.03, base - h * 0.1, w * 0.48, h * 0.1);
      for (let i = 0; i < 6; i++) { const tx = w * (0.03 + i * 0.08); poly(g, [[tx, base - h * 0.1], [tx, base - h * 0.15], [tx + w * 0.08, base - h * 0.1]], mid); }
      poly(g, [[w * 0.54, base], [w * 0.555, base - h * 0.46], [w * 0.59, base - h * 0.46], [w * 0.605, base]], dark);
      g.fillStyle = 'rgba(160,150,130,.25)'; for (let k = 0; k < 3; k++) g.fillRect(w * 0.55, base - h * (0.42 - k * 0.08), w * 0.045, h * 0.006);
      for (let i = 0; i < 9; i++) puff(g, w * (0.575 + i * 0.045 + (r() - 0.5) * 0.02), base - h * (0.48 + i * 0.03), w * (0.035 + i * 0.016), `rgba(78,76,68,${0.55 - i * 0.04})`);
    },
    (g, w, h, r) => {
      const base = h * 0.73, dark = '#22221d';
      g.fillStyle = dark; g.fillRect(w * 0.62, base - h * 0.17, w * 0.36, h * 0.17);
      g.fillRect(w * 0.76, base - h * 0.33, w * 0.012, h * 0.16); g.fillRect(w * 0.88, base - h * 0.33, w * 0.012, h * 0.16);
      g.beginPath(); g.ellipse(w * 0.826, base - h * 0.36, w * 0.08, h * 0.04, 0, 0, 7); g.fill();
      g.fillRect(w * 0.75, base - h * 0.4, w * 0.15, h * 0.04);
      g.fillStyle = 'rgba(138,75,42,.32)'; for (let i = 0; i < 10; i++) g.fillRect(w * (0.05 + r() * 0.9), base - h * 0.1, w * 0.005, h * (0.03 + r() * 0.06));
      g.fillStyle = '#151512'; for (const px of [0.12, 0.46]) { g.fillRect(w * px, base - h * 0.3, w * 0.008, h * 0.3); g.fillRect(w * (px - 0.02), base - h * 0.29, w * 0.048, h * 0.004); }
      g.strokeStyle = '#151512'; g.lineWidth = Math.max(1, w * 0.004);
      g.beginPath(); g.moveTo(0, base - h * 0.25); g.quadraticCurveTo(w * 0.06, base - h * 0.22, w * 0.124, base - h * 0.285); g.quadraticCurveTo(w * 0.29, base - h * 0.22, w * 0.464, base - h * 0.285); g.quadraticCurveTo(w * 0.7, base - h * 0.2, w, base - h * 0.26); g.stroke();
      g.fillStyle = '#0c0c0a'; g.fillRect(w * 0.7, base - h * 0.1, w * 0.06, h * 0.1);
      g.fillStyle = '#3dff7a'; g.fillRect(w * 0.695, base - h * 0.127, w * 0.07, h * 0.02);
      glow(g, w * 0.73, base - h * 0.117, w * 0.16, 'rgba(61,255,122,.6)');
      glow(g, w * 0.73, base - h * 0.117, w * 0.04, 'rgba(200,255,215,.9)');
      band(g, base - h * 0.02, h * 0.04, w, '140,135,118', 0.4);
      vgrad(g, 0, base, w, h - base, ['#2c2c27', '#191915']);
      g.fillStyle = 'rgba(150,140,118,.16)'; g.beginPath(); for (let i = 0; i < 9; i++) { const x = r() * w, y = base + h * (0.02 + r() * 0.2), pw = w * (0.08 + r() * 0.18); g.moveTo(x + pw, y); g.ellipse(x, y, pw, h * 0.008, 0, 0, 7); } g.fill();
      for (let i = 0; i < 14; i++) { g.fillStyle = `rgba(61,255,122,${0.32 - i * 0.02})`; g.fillRect(w * (0.705 + (r() - 0.5) * 0.02), base + h * 0.012 + i * h * 0.012, w * (0.05 + r() * 0.02), Math.max(1, h * 0.004)); }
      g.fillStyle = '#0e0e0c'; for (const px of [0.02, 0.2]) g.fillRect(w * px, h * 0.6, w * 0.014, h * 0.4);
      g.strokeStyle = 'rgba(14,14,12,.9)'; g.lineWidth = Math.max(1, w * 0.003); g.beginPath();
      for (const y0 of [0.62, 0.66, 0.7]) { g.moveTo(0, h * y0); g.quadraticCurveTo(w * 0.12, h * (y0 + 0.015), w * 0.27, h * (y0 - 0.005)); }
      g.stroke();
      streaks(g, r, w, h, 260, 'rgba(200,205,210,.16)', 0.12, h * 0.03, Math.max(0.5, w * 0.0015));
      streaks(g, r, w, h, 70, 'rgba(225,230,235,.24)', 0.12, h * 0.09, Math.max(1, w * 0.003));
      dots(g, r, 0, base, w, h - base, 40, 'rgba(210,215,220,.3)', w * 0.004);
    },
  ],
  storm: [
    (g, w, h, r) => {
      vgrad(g, 0, 0, w, h, [[0, '#0a1222'], [0.4, '#262838'], [0.58, '#8a3a1a'], [0.68, '#ff8a2a'], [0.71, '#3a2418'], [1, '#140e0b']]);
      litClouds(g, r, w, h, 7, 0.08, 0.5, 'rgba(255,120,50,.22)', 'rgba(14,14,22,.55)');
      glow(g, w * 0.5, h * 0.7, w * 0.9, 'rgba(255,120,40,.3)');
      for (let k = 0; k < 3; k++) { const x0 = w * (0.1 + k * 0.35 + r() * 0.05); g.fillStyle = 'rgba(60,40,40,.35)'; g.beginPath(); for (let i = 0; i < 10; i++) { const t = i / 10, x = x0 + t * w * 0.12, y = h * 0.68 - t * h * 0.5, R = w * (0.02 + t * 0.05); g.moveTo(x + R, y); g.arc(x, y, R, 0, 7); } g.fill(); }
      skyline(g, r, w, h * 0.705, h * 0.03, h * 0.09, '#2c1a12', 'rgba(255,150,60,.6)', { min: 0.03, max: 0.07, odds: 0.12 });
      skyline(g, r, w, h * 0.72, h * 0.02, h * 0.06, '#140d0a', null, { min: 0.03, max: 0.08 });
      for (let i = 0; i < 10; i++) glow(g, r() * w, h * (0.69 + r() * 0.03), w * 0.035, 'rgba(255,150,60,.6)');
    },
    (g, w, h, r) => {
      for (let k = 0; k < 4; k++) {
        const x0 = w * (0.15 + k * 0.24 + r() * 0.05);
        for (let i = 0; i < 12; i++) {
          const t = i / 12, x = x0 + t * w * 0.18, y = h * 0.72 - t * h * 0.55, R = w * (0.03 + t * 0.07);
          g.fillStyle = `rgba(255,120,50,${0.22 - t * 0.18})`; g.beginPath(); g.arc(x - R * 0.15, y + R * 0.2, R, 0, 7); g.fill();
          g.fillStyle = `rgba(${22 + i * 2},${20 + i * 2},${24 + i * 2},${0.6 - t * 0.35})`; g.beginPath(); g.arc(x, y, R, 0, 7); g.fill();
        }
      }
      g.strokeStyle = 'rgba(255,190,100,.55)'; g.lineWidth = Math.max(1, w * 0.003); g.beginPath();
      for (let i = 0; i < 7; i++) { const x = w * (0.1 + r() * 0.8), y = h * (0.35 + r() * 0.3), l = w * (0.06 + r() * 0.08); g.moveTo(x, y); g.lineTo(x + l, y - l * 0.6); }
      g.stroke();
      for (const [x, y, s] of [[0.62, 0.2, 1], [0.74, 0.29, 0.75]]) {
        const tr = g.createLinearGradient(w * (x - 0.45), 0, w * x, 0); tr.addColorStop(0, 'rgba(230,230,240,0)'); tr.addColorStop(1, 'rgba(230,230,240,.5)');
        g.strokeStyle = tr; g.lineWidth = w * 0.008 * s; g.beginPath(); g.moveTo(w * (x - 0.45), h * (y + 0.13)); g.lineTo(w * x, h * y); g.stroke();
        poly(g, [[w * (x + 0.045 * s), h * (y - 0.013 * s)], [w * (x - 0.02 * s), h * (y + 0.005 * s)], [w * (x - 0.01 * s), h * (y + 0.032 * s)], [w * (x - 0.03 * s), h * (y + 0.01 * s)]], '#0e1118');
        glow(g, w * (x - 0.025 * s), h * (y + 0.01 * s), w * 0.02 * s, 'rgba(255,170,90,.9)');
      }
      motes(g, r, 36, 0, h * 0.35, w, h * 0.4, '255,170,90', w * 0.003, 0.8);
      poly(g, [[0, h], [0, h * 0.84], [w * 0.08, h * 0.82], [w * 0.12, h * 0.86], [w * 0.2, h * 0.83], [w * 0.3, h * 0.88], [w * 0.42, h * 0.9], [w * 0.6, h * 0.89], [w * 0.72, h * 0.85], [w * 0.8, h * 0.87], [w * 0.9, h * 0.8], [w, h * 0.82], [w, h]], '#0c0908');
      g.strokeStyle = '#0c0908'; g.lineWidth = Math.max(1, w * 0.005); g.beginPath(); g.moveTo(w * 0.86, h * 0.82); g.lineTo(w * 0.83, h * 0.74); g.moveTo(w * 0.9, h * 0.8); g.lineTo(w * 0.94, h * 0.72); g.stroke();
      band(g, h * 0.7, h * 0.04, w, '255,150,80', 0.25);
    },
  ],
  nvg: [
    (g, w, h, r) => {
      vgrad(g, 0, 0, w, h, ['#0b1a0b', '#143014', '#0a170a']);
      const cx = w * 0.5, cy = h * 0.42, dw = w * 0.14, dh = h * 0.2;
      g.strokeStyle = 'rgba(140,230,120,.35)'; g.lineWidth = Math.max(1, w * 0.004); g.beginPath();
      for (const [x, y] of [[0, 0], [w, 0], [0, h], [w, h]]) { g.moveTo(x, y); g.lineTo(cx + (x ? dw : -dw), cy + (y ? dh : -dh)); }
      for (let i = 1; i < 6; i++) { const k = 1 - (i / 6) ** 2; g.rect(cx - (w / 2) * k - dw * (1 - k), cy - (h / 2) * k - dh * (1 - k), w * k + 2 * dw * (1 - k), h * k + 2 * dh * (1 - k)); }
      g.stroke();
      g.strokeStyle = 'rgba(140,230,120,.18)'; g.beginPath();
      for (let i = 0; i < 9; i++) { const t = i / 9, k = 1 - t * t * 0.9, x = cx - (w / 2) * k - dw * (1 - k); g.moveTo(x, cy - (h / 2) * k - dh * (1 - k)); g.lineTo(x, cy + (h / 2) * k + dh * (1 - k)); g.moveTo(w - x, cy - (h / 2) * k - dh * (1 - k)); g.lineTo(w - x, cy + (h / 2) * k + dh * (1 - k)); }
      g.stroke();
      g.strokeStyle = 'rgba(30,60,30,.9)'; g.lineWidth = w * 0.02; g.beginPath(); g.moveTo(w * 0.08, 0); g.lineTo(cx - dw * 0.6, cy - dh); g.moveTo(w * 0.22, 0); g.lineTo(cx - dw * 0.2, cy - dh); g.stroke();
      g.fillStyle = '#9dff8a'; g.fillRect(cx - dw * 0.55, cy - dh * 0.8, dw * 1.1, dh * 1.8);
      glow(g, cx, cy, w * 0.38, 'rgba(150,255,130,.45)');
    },
    (g, w, h, r) => {
      const cx = w * 0.5, cy = h * 0.42, dw = w * 0.14, dh = h * 0.2;
      rays(g, r, cx, cy, 14, h * 0.8, 0, Math.PI * 2, '170,255,150', 0.1);
      poly(g, [[cx - dw * 0.55, cy - dh * 0.8], [cx - dw * 0.05, cy - dh * 0.62], [cx - dw * 0.05, cy + dh * 0.82], [cx - dw * 0.55, cy + dh]], '#0f2a10');
      g.fillStyle = 'rgba(190,255,170,.6)'; g.fillRect(cx - dw * 0.07, cy - dh * 0.62, Math.max(1, dw * 0.04), dh * 1.44);
      poly(g, [[cx - dw * 0.55, cy + dh], [cx + dw * 0.55, cy + dh], [cx + dw * 2.2, h], [cx - dw * 1.4, h]], 'rgba(170,255,150,.1)');
      motes(g, r, 30, w * 0.2, h * 0.2, w * 0.6, h * 0.5, '190,255,170', w * 0.003, 0.6);
      g.strokeStyle = 'rgba(255,60,40,.3)'; g.lineWidth = w * 0.014; g.beginPath(); g.moveTo(w * 0.05, h * 0.9); g.lineTo(cx + dw * 0.3, cy + dh * 0.3); g.stroke();
      g.strokeStyle = 'rgba(255,90,70,.95)'; g.lineWidth = w * 0.004; g.stroke();
      glow(g, cx + dw * 0.3, cy + dh * 0.3, w * 0.03, 'rgba(255,80,60,1)');
      g.fillStyle = 'rgba(0,0,0,.18)'; for (let y = 0; y < h; y += Math.max(2, h / 160)) g.fillRect(0, y, w, Math.max(1, h / 400));
      dots(g, r, 0, 0, w, h, 220, 'rgba(180,255,170,.16)', w * 0.002);
      g.fillStyle = '#020502'; g.beginPath(); g.rect(0, 0, w, h); g.ellipse(w / 2, h * 0.45, w * 0.62, h * 0.5, 0, 0, Math.PI * 2, true); g.fill('evenodd');
      g.strokeStyle = 'rgba(150,255,130,.25)'; g.lineWidth = Math.max(1, w * 0.004); g.beginPath(); g.ellipse(w / 2, h * 0.45, w * 0.62, h * 0.5, 0, 0, 7); g.stroke();
    },
  ],
  dust: [
    (g, w, h, r) => {
      const gy = h * 0.69, wt = h * 0.15, ax = w * 0.58, aw = w * 0.16, ay = h * 0.4;
      vgrad(g, 0, 0, w, gy, ['#163f80', '#2f68b0', '#7fb0dc', '#b9d6ec']);
      g.fillStyle = 'rgba(255,255,255,.26)'; g.beginPath();
      for (let i = 0; i < 7; i++) { const x = w * (r() * 1.1 - 0.05), y = h * (0.025 + r() * 0.1), rx = w * (0.08 + r() * 0.16); g.moveTo(x + rx, y); g.ellipse(x, y, rx, h * 0.005, 0, 0, 7); }
      g.fill();
      g.fillStyle = '#8f6a3e'; g.fillRect(0, wt, w, gy - wt);
      const bh = h * 0.04, gap = Math.max(1, w * 0.004), tones = [0, 1, 2, 3].map(() => new Path2D());
      for (let row = 0, y = wt; y < gy; row++, y += bh) {
        let bx = row % 2 ? -w * 0.055 : 0;
        while (bx < w) { const bw = w * (0.09 + r() * 0.05); tones[(r() * 4) | 0].rect(bx + gap / 2, y + gap / 2, bw - gap, Math.min(bh, gy - y) - gap); bx += bw; }
      }
      ['#d4ac72', '#dbb47a', '#e1bb80', '#e8c387'].forEach((c, i) => { g.fillStyle = c; g.fill(tones[i]); });
      for (let x = 0; x < w;) { const bw = w * (0.07 + r() * 0.08); if (r() < 0.5) { g.fillStyle = '#8f6a3e'; g.fillRect(x, wt - h * 0.018, bw, h * 0.018); g.fillStyle = '#d8b37a'; g.fillRect(x + gap / 2, wt - h * 0.018 + gap / 2, bw - gap, h * 0.018); } x += bw; }
      g.fillStyle = 'rgba(110,75,40,.3)'; for (let i = 0; i < 46; i++) g.fillRect(r() * w, wt + r() * (gy - wt), w * (0.004 + r() * 0.012), h * (0.002 + r() * 0.004));
      g.save(); g.globalAlpha = 0.42;
      poly(g, [[w * 0.07, h * 0.33], [w * 0.22, h * 0.33], [w * 0.22, h * 0.31], [w * 0.28, h * 0.345], [w * 0.22, h * 0.38], [w * 0.22, h * 0.36], [w * 0.07, h * 0.36]], '#5a2414');
      g.font = `900 ${Math.round(h * 0.075)}px ${HEAVY}`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillText('A', w * 0.14, h * 0.295);
      g.restore();
      g.fillStyle = 'rgba(222,190,140,.55)'; for (let i = 0; i < 40; i++) g.fillRect(w * (0.06 + r() * 0.24), h * (0.22 + r() * 0.17), w * 0.008, h * 0.004);
      const lit = g.createLinearGradient(0, 0, w, 0); lit.addColorStop(0, 'rgba(255,238,200,.14)'); lit.addColorStop(0.55, 'rgba(255,238,200,0)'); lit.addColorStop(1, 'rgba(70,35,10,.22)');
      g.fillStyle = lit; g.fillRect(0, wt - h * 0.018, w, gy - wt + h * 0.018);
      vgrad(g, 0, gy - h * 0.09, w, h * 0.09, ['rgba(150,105,55,0)', 'rgba(150,105,55,.38)']);
      const ring = w * 0.05;
      g.fillStyle = '#e3c38c'; g.beginPath(); g.arc(ax, ay, aw + ring, Math.PI, 0); g.lineTo(ax + aw, ay); g.arc(ax, ay, aw, 0, Math.PI, true); g.closePath(); g.fill();
      g.strokeStyle = '#9a7445'; g.lineWidth = gap; g.beginPath();
      for (let k = 0; k <= 9; k++) { const a = Math.PI + k * Math.PI / 9; g.moveTo(ax + Math.cos(a) * aw, ay + Math.sin(a) * aw); g.lineTo(ax + Math.cos(a) * (aw + ring), ay + Math.sin(a) * (aw + ring)); }
      g.moveTo(ax - aw - ring, ay); g.arc(ax, ay, aw + ring, Math.PI, 0); g.stroke();
      g.fillStyle = '#ead0a0'; g.fillRect(ax - aw - ring, ay - h * 0.012, ring + 1, h * 0.022); g.fillRect(ax + aw - 1, ay - h * 0.012, ring + 1, h * 0.022);
    },
    (g, w, h, r, P) => {
      const gy = h * 0.69, ax = w * 0.58, aw = w * 0.16, ay = h * 0.4, d = w * 0.032;
      const arch = (cx, cy, R) => { const p = new Path2D(); p.moveTo(cx - R, gy); p.lineTo(cx - R, cy); p.arc(cx, cy, R, Math.PI, 0); p.lineTo(cx + R, gy); p.closePath(); return p; };
      const front = arch(ax, ay, aw);
      g.save(); g.clip(front);
      vgrad(g, ax - aw, ay - aw, aw * 2, gy - ay + aw, [[0, '#5d93cc'], [0.45, '#a9cbe6'], [1, '#b9d6ec']]);
      g.fillStyle = '#e3c895'; g.beginPath(); g.arc(ax - aw * 0.35, h * 0.43, aw * 0.42, Math.PI, 0); g.fill();
      vgrad(g, ax - aw, h * 0.43, aw * 2, gy - h * 0.43, ['#ead5a6', '#dcc08a']);
      g.fillStyle = 'rgba(150,110,60,.22)'; for (let y = h * 0.455; y < h * 0.6; y += h * 0.026) g.fillRect(ax - aw, y, aw * 2, 1);
      g.fillStyle = mix(P.accent, '#d9c49a', 0.3); g.fillRect(ax + aw * 0.05, h * 0.52, aw * 0.4, h * 0.08);
      g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(ax + aw * 0.05, h * 0.52, aw * 0.4, h * 0.007);
      vgrad(g, ax - aw, h * 0.6, aw * 2, gy - h * 0.6, ['#f7e8c4', '#efd8a8']);
      band(g, h * 0.58, h * 0.07, w, '255,244,218', 0.4);
      const both = new Path2D(); both.addPath(front); both.addPath(arch(ax - d, ay + d * 0.7, aw));
      const sh = g.createLinearGradient(0, ay - aw, 0, gy); sh.addColorStop(0, '#80592e'); sh.addColorStop(0.3, '#b2874f'); sh.addColorStop(0.42, '#f0d39e'); sh.addColorStop(1, '#e0bd83');
      g.fillStyle = sh; g.fill(both, 'evenodd');
      g.restore();
      vgrad(g, 0, gy, w, h - gy, ['#dab577', '#c79d60', '#ad8350']);
      g.fillStyle = 'rgba(255,240,205,.28)'; for (let i = 0; i < 70; i++) g.fillRect(r() * w, gy + (h - gy) * r(), w * (0.02 + r() * 0.05), 1);
      dots(g, r, 0, gy, w, h - gy, 60, 'rgba(105,70,38,.5)', w * 0.003);
      vgrad(g, 0, gy, w, h * 0.025, ['rgba(90,60,30,.4)', 'rgba(90,60,30,0)']);
      const s1 = w * 0.21, s2 = w * 0.16, s3 = w * 0.17, s4 = w * 0.2;
      crate(g, w * 0.03, h * 0.77 - s1, s1, s1 * 0.2, true);
      crate(g, w * 0.06, h * 0.77 - s1 - s3 - s1 * 0.01, s3, s3 * 0.2, false);
      crate(g, w * 0.25, h * 0.8 - s2, s2, s2 * 0.18, true);
      crate(g, w * 0.82, h * 0.79 - s4, s4, -s4 * 0.2, true);
      glow(g, w * 0.02, -h * 0.03, w * 0.75, 'rgba(255,236,190,.5)');
      rays(g, r, -w * 0.05, -h * 0.05, 7, h * 1.1, 0.35, 1.15, '255,235,190', 0.07);
      motes(g, r, 30, 0, h * 0.2, w, h * 0.5, '255,232,185', w * 0.0035, 0.6);
      band(g, gy, h * 0.03, w, '255,230,180', 0.16);
    },
  ],
  tactic: [
    (g, w, h, r) => {
      vgrad(g, 0, 0, w, h, ['#16263a', '#1b2a3a', '#101c2a']);
      const fine = new Path2D(), bold = new Path2D();
      for (let i = 0; i <= 32; i++) { const p = i % 4 ? fine : bold, x = w * i / 32; p.moveTo(x, 0); p.lineTo(x, h); }
      for (let y = 0, i = 0; y <= h; y += w / 32, i++) { const p = i % 4 ? fine : bold; p.moveTo(0, y); p.lineTo(w, y); }
      g.lineWidth = 1; g.strokeStyle = 'rgba(120,170,220,.07)'; g.stroke(fine); g.strokeStyle = 'rgba(120,170,220,.15)'; g.stroke(bold);
      g.fillStyle = 'rgba(70,110,150,.2)';
      for (const [x, y, rw, rh] of [[0.18, 0.06, 0.24, 0.2], [0.7, 0.24, 0.26, 0.22], [0.04, 0.55, 0.2, 0.18], [0.44, 0.7, 0.3, 0.2]]) g.fillRect(w * x, h * y, w * rw, h * rh);
      const halls = new Path2D();
      halls.moveTo(w * 0.15, h * 0.9); halls.lineTo(w * 0.15, h * 0.5); halls.lineTo(w * 0.3, h * 0.28); halls.lineTo(w * 0.3, h * 0.12);
      halls.moveTo(w * 0.15, h * 0.62); halls.lineTo(w * 0.62, h * 0.62); halls.lineTo(w * 0.62, h * 0.35); halls.lineTo(w * 0.85, h * 0.35);
      halls.moveTo(w * 0.62, h * 0.62); halls.lineTo(w * 0.85, h * 0.8);
      g.lineJoin = 'miter'; g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = w * 0.06; g.save(); g.translate(w * 0.008, w * 0.008); g.stroke(halls); g.restore();
      g.strokeStyle = 'rgba(190,215,240,.6)'; g.lineWidth = w * 0.05; g.stroke(halls);
      g.strokeStyle = '#1a2a3d'; g.lineWidth = w * 0.032; g.stroke(halls);
      g.fillStyle = 'rgba(190,215,240,.5)'; g.font = `600 ${Math.round(w * 0.026)}px ${MONO}`; g.textAlign = 'center'; g.textBaseline = 'middle';
      for (const [t, x, y] of [['MID', 0.4, 0.66], ['LONG', 0.74, 0.31], ['SHORT', 0.22, 0.42]]) g.fillText(t, w * x, h * y);
    },
    (g, w, h, r, P) => {
      // A coffee ring left on the plan, and smoke circles where the throws land.
      g.strokeStyle = 'rgba(160,120,70,.22)'; g.lineWidth = w * 0.012; g.beginPath(); g.arc(w * 0.74, h * 0.62, w * 0.11, 0.3, Math.PI * 1.85); g.stroke();
      g.strokeStyle = 'rgba(160,120,70,.12)'; g.lineWidth = w * 0.005; g.beginPath(); g.arc(w * 0.745, h * 0.625, w * 0.095, 0, 7); g.stroke();
      for (const [x, y] of [[0.3, 0.42], [0.55, 0.5]]) { puff(g, w * x, h * y, w * 0.07, 'rgba(220,228,236,.35)'); g.setLineDash([w * 0.008, w * 0.008]); g.strokeStyle = 'rgba(220,228,236,.5)'; g.lineWidth = Math.max(1, w * 0.003); g.beginPath(); g.arc(w * x, h * y, w * 0.055, 0, 7); g.stroke(); g.setLineDash([]); }
      for (const [x, y, l] of [[0.3, 0.16, 'A'], [0.84, 0.36, 'B']]) {
        glow(g, w * x, h * y, w * 0.16, rgba(P.accent, 0.25));
        g.fillStyle = rgba(P.accent, 0.18); g.beginPath(); g.arc(w * x, h * y, w * 0.1, 0, 7); g.fill();
        g.strokeStyle = P.accent; g.lineWidth = w * 0.008; g.stroke();
        g.strokeStyle = rgba(P.accent, 0.35); g.lineWidth = Math.max(1, w * 0.003); g.beginPath(); g.arc(w * x, h * y, w * 0.13, 0, 7); g.stroke();
        g.fillStyle = 'rgba(190,215,240,.55)'; for (const [dx, dy] of [[-0.05, 0.03], [0.03, -0.05]]) g.fillRect(w * (x + dx), h * y + w * dy, w * 0.03, w * 0.03);
        g.fillStyle = P.accent; g.font = `900 ${Math.round(w * 0.11)}px ${HEAVY}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(l, w * x, h * y + w * 0.005);
      }
      g.setLineDash([w * 0.025, w * 0.018]);
      g.strokeStyle = rgba(P.accent, 0.3); g.lineWidth = w * 0.022; g.beginPath(); g.moveTo(w * 0.15, h * 0.86); g.lineTo(w * 0.15, h * 0.52); g.lineTo(w * 0.28, h * 0.27); g.stroke();
      g.strokeStyle = P.accent; g.lineWidth = w * 0.009; g.stroke();
      g.strokeStyle = '#f1f3f6'; g.beginPath(); g.moveTo(w * 0.2, h * 0.62); g.lineTo(w * 0.6, h * 0.6); g.lineTo(w * 0.62, h * 0.38); g.lineTo(w * 0.76, h * 0.36); g.stroke(); g.setLineDash([]);
      for (const [x, y] of [[0.28, 0.27], [0.76, 0.36]]) poly(g, [[w * x, h * y], [w * (x - 0.03), h * (y - 0.02)], [w * (x - 0.02), h * (y + 0.03)]], x < 0.5 ? P.accent : '#f1f3f6');
      g.save(); g.translate(w * 0.86, h * 0.1); g.strokeStyle = 'rgba(190,215,240,.6)'; g.lineWidth = Math.max(1, w * 0.003); g.beginPath(); g.arc(0, 0, w * 0.045, 0, 7); g.stroke();
      poly(g, [[0, -w * 0.04], [w * 0.012, 0], [-w * 0.012, 0]], P.accent); poly(g, [[0, w * 0.04], [w * 0.012, 0], [-w * 0.012, 0]], 'rgba(190,215,240,.6)'); g.restore();
      glow(g, w * 0.1, 0, w * 0.6, 'rgba(120,170,220,.12)');
    },
  ],
  bayou: [
    (g, w, h, r) => {
      vgrad(g, 0, 0, w, h * 0.62, [[0, '#1c2620'], [0.5, '#4e4a30'], [0.82, '#8a5a2a'], [1, '#6a1e14']]);
      litClouds(g, r, w, h, 5, 0.08, 0.36, 'rgba(220,120,70,.25)', 'rgba(25,30,24,.55)');
      glow(g, w * 0.62, h * 0.5, w * 0.4, 'rgba(230,190,120,.55)');
      g.fillStyle = '#e6cf9a'; g.beginPath(); g.arc(w * 0.62, h * 0.5, w * 0.05, 0, 7); g.fill();
      rays(g, r, w * 0.62, h * 0.5, 9, h * 0.6, -Math.PI * 0.95, -Math.PI * 0.05, '240,200,140', 0.07);
      const far = (x, s, c) => { g.fillStyle = c; g.beginPath(); g.moveTo(w * x - w * 0.006 * s, h * 0.6); g.lineTo(w * x, h * (0.6 - 0.26 * s)); g.lineTo(w * x + w * 0.006 * s, h * 0.6); g.fill(); g.beginPath(); for (let k = 0; k < 8; k++) { const cx = w * x + (r() - 0.5) * w * 0.12 * s, cy = h * (0.6 - 0.24 * s) + r() * h * 0.06 * s, R = w * (0.02 + r() * 0.02) * s; g.moveTo(cx + R, cy); g.arc(cx, cy, R, 0, 7); } g.fill(); };
      for (let i = 0; i < 7; i++) far(0.05 + i * 0.15 + r() * 0.05, 0.5 + r() * 0.3, 'rgba(60,62,48,.75)');
      band(g, h * 0.58, h * 0.05, w, '200,190,160', 0.35);
      vgrad(g, 0, h * 0.62, w, h * 0.38, ['#3a2a18', '#141a12']);
      g.fillStyle = 'rgba(240,200,140,.3)'; for (let i = 0; i < 12; i++) { const y = h * (0.63 + i * 0.012), l = w * (0.18 - i * 0.012); g.fillRect(w * 0.62 - l / 2 + (r() - 0.5) * w * 0.02, y, l, Math.max(1, h * 0.003)); }
      for (let i = 0; i < 5; i++) { g.fillStyle = `rgba(200,190,160,${0.05 + i * 0.02})`; g.fillRect(0, h * (0.6 + i * 0.015), w, h * 0.02); }
    },
    (g, w, h, r) => {
      const tree = (x, s) => {
        const base = h * 0.66, top = h * (0.62 - 0.42 * s), tw = w * 0.022 * s;
        g.fillStyle = '#0e130d';
        g.beginPath(); g.moveTo(w * x - tw * 2.6, base); g.quadraticCurveTo(w * x - tw * 0.6, base - h * 0.06, w * x - tw * 0.5, top); g.lineTo(w * x + tw * 0.5, top); g.quadraticCurveTo(w * x + tw * 0.6, base - h * 0.06, w * x + tw * 2.6, base); g.fill();
        g.beginPath(); for (let k = 0; k < 16; k++) { const a = r() * Math.PI * 2, d = r(), cx = w * x + Math.cos(a) * w * 0.12 * s * d, cy = top + h * 0.02 + Math.sin(a) * h * 0.07 * s * d, R = w * (0.03 + r() * 0.035) * s; g.moveTo(cx + R, cy); g.arc(cx, cy, R, 0, 7); } g.fill();
        g.strokeStyle = 'rgba(70,82,52,.85)'; g.lineWidth = Math.max(1, w * 0.004); g.beginPath();
        for (let k = 0; k < 18; k++) { const mx = w * x + (r() - 0.5) * w * 0.26 * s, my = top + h * (0.03 + r() * 0.08) * s; g.moveTo(mx, my); g.quadraticCurveTo(mx + w * 0.004, my + h * 0.04 * s, mx + (r() - 0.5) * w * 0.012, my + h * (0.05 + r() * 0.1) * s); }
        g.stroke();
        g.fillStyle = 'rgba(14,19,13,.5)'; g.beginPath(); g.ellipse(w * x, base + h * 0.04 * s, tw * 3, h * 0.06 * s, 0, 0, 7); g.fill();
      };
      tree(0.36, 0.65); tree(0.14, 1.1); tree(0.88, 1);
      g.fillStyle = '#120e09'; g.fillRect(w * 0.5, h * 0.5, w * 0.22, h * 0.1); poly(g, [[w * 0.48, h * 0.5], [w * 0.61, h * 0.43], [w * 0.74, h * 0.5]], '#120e09');
      g.strokeStyle = 'rgba(80,60,40,.5)'; g.lineWidth = Math.max(1, w * 0.003); g.beginPath(); for (let i = 1; i < 5; i++) { g.moveTo(w * 0.5, h * (0.5 + i * 0.02)); g.lineTo(w * 0.72, h * (0.5 + i * 0.02)); } g.stroke();
      g.fillStyle = '#120e09'; for (const x of [0.52, 0.6, 0.69]) g.fillRect(w * x, h * 0.6, w * 0.01, h * 0.07);
      g.fillStyle = '#ffb347'; g.fillRect(w * 0.56, h * 0.53, w * 0.03, h * 0.03); glow(g, w * 0.575, h * 0.545, w * 0.12, 'rgba(255,170,70,.8)');
      g.fillStyle = 'rgba(255,170,70,.2)'; for (let i = 0; i < 8; i++) g.fillRect(w * (0.555 + (r() - 0.5) * 0.02), h * (0.68 + i * 0.013), w * 0.04, Math.max(1, h * 0.004));
      g.strokeStyle = '#0b0f0a'; g.lineWidth = Math.max(1, w * 0.004); g.beginPath();
      for (let i = 0; i < 40; i++) { const x = r() * w * 0.5 + (i % 2 ? w * 0.5 : 0), y = h * (0.78 + r() * 0.08), l = h * (0.04 + r() * 0.08); g.moveTo(x, y + l); g.quadraticCurveTo(x, y + l * 0.3, x + (r() - 0.5) * w * 0.04, y); }
      g.stroke();
      g.strokeStyle = '#0d0f0b'; g.lineWidth = Math.max(1, w * 0.005); g.beginPath();
      for (const [x, y, s] of [[0.3, 0.2, 1], [0.38, 0.17, 0.7]]) { const bx = w * x, by = h * y, b = w * 0.025 * s; g.moveTo(bx - b, by); g.quadraticCurveTo(bx - b / 2, by - b * 0.6, bx, by); g.quadraticCurveTo(bx + b / 2, by - b * 0.6, bx + b, by); }
      g.stroke();
      motes(g, r, 26, 0, h * 0.35, w, h * 0.4, '230,225,140', w * 0.003, 0.8);
      band(g, h * 0.7, h * 0.05, w, '190,180,150', 0.2);
    },
  ],
  pitch: [
    (g, w, h, r, P) => {
      vgrad(g, 0, 0, w, h * 0.3, ['#03060f', '#0a142a', '#142443']);
      const sTop = h * 0.1, sBot = h * 0.235;
      vgrad(g, 0, sTop, w, sBot - sTop, ['#0c1222', '#1c2438']);
      const crowd = ['#c9d3e6', '#e8c46a', P.accent, '#e45b5b', '#8fb0ff', '#ffffff'], heads = crowd.map(() => [new Path2D(), new Path2D()]);
      for (let i = 0; i < 700; i++) heads[(r() * crowd.length) | 0][r() < 0.6 ? 0 : 1].rect(r() * w, sTop + h * 0.012 + r() * (sBot - sTop - h * 0.02), w * 0.005, h * 0.004);
      crowd.forEach((c, i) => { g.fillStyle = c; g.globalAlpha = 0.2; g.fill(heads[i][0]); g.globalAlpha = 0.45; g.fill(heads[i][1]); });
      g.globalAlpha = 1;
      g.fillStyle = 'rgba(0,0,0,.4)'; for (let k = 1; k < 4; k++) g.fillRect(0, sTop + (sBot - sTop) * k / 4, w, Math.max(1, h * 0.003));
      poly(g, [[0, sTop + h * 0.008], [w, sTop + h * 0.008], [w, sTop - h * 0.018], [0, sTop - h * 0.03]], '#04070e');
      for (let i = 0; i < 8; i++) glow(g, r() * w, sTop + r() * (sBot - sTop), w * 0.016, 'rgba(255,255,255,.95)');
      const top = h * 0.25, bot = h * 1.02, tl = w * 0.18, tr = w * 0.82, bl = -w * 0.3, br = w * 1.3;
      const at = (u, v) => [tl + (bl - tl) * v + ((tr + (br - tr) * v) - (tl + (bl - tl) * v)) * u, top + (bot - top) * v];
      for (let i = 0; i < 12; i++) {
        const v0 = (i / 12) ** 1.25, v1 = ((i + 1) / 12) ** 1.25;
        for (let j = 0; j < 6; j++) poly(g, [at(j / 6, v0), at((j + 1) / 6, v0), at((j + 1) / 6, v1), at(j / 6, v1)], i % 2 ? (j % 2 ? '#1d8a45' : '#1b8542') : (j % 2 ? '#197d3d' : '#1a813f'));
      }
    },
    (g, w, h, r, P) => {
      const top = h * 0.25, bot = h * 1.02, tl = w * 0.18, tr = w * 0.82, bl = -w * 0.3, br = w * 1.3, sTop = h * 0.1;
      const at = (u, v) => [tl + (bl - tl) * v + ((tr + (br - tr) * v) - (tl + (bl - tl) * v)) * u, top + (bot - top) * v];
      const [bx, by] = at(0.5, 0.47);
      const pool = g.createRadialGradient(bx, by, 0, bx, by, w * 0.8); pool.addColorStop(0, 'rgba(230,255,220,.22)'); pool.addColorStop(1, 'rgba(0,0,0,0)');
      g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = pool; g.fillRect(0, top, w, h - top); g.restore();
      const lines = new Path2D(), path = pts => pts.forEach((p, i) => (i ? lines.lineTo(...p) : lines.moveTo(...p)));
      path([at(0.03, 0.02), at(0.97, 0.02), at(0.97, 0.98), at(0.03, 0.98), at(0.03, 0.02)]);
      path([at(0.03, 0.47), at(0.97, 0.47)]);
      path(Array.from({ length: 49 }, (_, i) => at(0.5 + Math.cos(i / 48 * Math.PI * 2) * 0.13, 0.47 + Math.sin(i / 48 * Math.PI * 2) * 0.1)));
      path([at(0.22, 0.02), at(0.22, 0.16), at(0.78, 0.16), at(0.78, 0.02)]);
      path([at(0.37, 0.02), at(0.37, 0.06), at(0.63, 0.06), at(0.63, 0.02)]);
      path(Array.from({ length: 21 }, (_, i) => { const a = 0.35 + i / 20 * (Math.PI - 0.7); return at(0.5 + Math.cos(a) * 0.09, 0.16 + Math.sin(a) * 0.05); }));
      g.strokeStyle = 'rgba(255,255,255,.14)'; g.lineWidth = Math.max(2, w * 0.016); g.stroke(lines);
      g.strokeStyle = 'rgba(255,255,255,.92)'; g.lineWidth = Math.max(1, w * 0.005); g.stroke(lines);
      const ly = at(0, 0)[1];
      g.fillStyle = '#05080c'; g.fillRect(0, ly - h * 0.022, w, h * 0.018);
      g.fillStyle = P.accent; for (let x = 0; x < w; x += w * 0.06) g.fillRect(x, ly - h * 0.019, w * 0.045, h * 0.012);
      glow(g, w * 0.5, ly - h * 0.013, w * 0.5, rgba(P.accent, 0.12));
      g.fillStyle = 'rgba(0,0,0,.4)'; g.beginPath(); g.ellipse(bx + w * 0.012, by + h * 0.004, w * 0.04, h * 0.011, 0, 0, 7); g.fill();
      const R = w * 0.032, bcy = by - h * 0.016, ball = g.createRadialGradient(bx - R * 0.35, bcy - R * 0.4, R * 0.1, bx, bcy, R);
      ball.addColorStop(0, '#ffffff'); ball.addColorStop(0.7, '#e6eaee'); ball.addColorStop(1, '#9aa3ad');
      g.fillStyle = ball; g.beginPath(); g.arc(bx, bcy, R, 0, 7); g.fill();
      poly(g, [0, 1, 2, 3, 4].map(k => [bx + Math.cos(k * 1.2566 - 1.57) * R * 0.36, bcy + Math.sin(k * 1.2566 - 1.57) * R * 0.36]), '#1b1d22');
      for (let k = 0; k < 5; k++) { const a = k * 1.2566 - 1.57 + 0.63; poly(g, [0, 1, 2].map(j => [bx + Math.cos(a + (j - 1) * 0.42) * R * (j === 1 ? 0.98 : 0.86), bcy + Math.sin(a + (j - 1) * 0.42) * R * (j === 1 ? 0.98 : 0.86)]), 'rgba(27,29,34,.85)'); }
      for (const [x, dir] of [[0.07, 1], [0.93, -1]]) {
        const lx = w * x, lyy = h * 0.045;
        g.strokeStyle = '#0a0f1a'; g.lineWidth = w * 0.008; g.beginPath(); g.moveTo(lx, lyy); g.lineTo(lx - dir * w * 0.02, sTop); g.stroke();
        rays(g, r, lx, lyy, 6, h * 0.95, Math.PI / 2 - dir * 0.75, Math.PI / 2 - dir * 0.15, '235,245,255', 0.07);
        g.fillStyle = '#0d121c'; g.fillRect(lx - w * 0.055, lyy - h * 0.022, w * 0.11, h * 0.036);
        g.fillStyle = '#fffbe8'; for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) g.fillRect(lx - w * 0.05 + i * w * 0.026, lyy - h * 0.018 + j * h * 0.016, w * 0.02, h * 0.012);
        glow(g, lx, lyy, w * 0.32, 'rgba(255,255,235,.55)');
        glow(g, lx, lyy, w * 0.08, 'rgba(255,255,255,.9)');
      }
      band(g, h * 0.29, h * 0.07, w, '200,225,255', 0.16);
      motes(g, r, 22, 0, h * 0.05, w, h * 0.35, '235,245,255', w * 0.002, 0.5);
    },
  ],
  sunset: [
    (g, w, h, r) => {
      vgrad(g, 0, 0, w, h * 0.7, ['#21103a', '#7a2a6a', '#ff5f8a', '#ffae42']);
      dots(g, r, 0, 0, w, h * 0.2, 30, 'rgba(255,240,255,.6)', w * 0.002);
      for (let i = 0; i < 7; i++) { const y = h * (0.12 + i * 0.05 + r() * 0.02), cx = r() * w, rw = w * (0.2 + r() * 0.3); g.fillStyle = 'rgba(255,170,150,.18)'; g.beginPath(); g.ellipse(cx, y + h * 0.004, rw, h * 0.006, 0, 0, 7); g.fill(); g.fillStyle = 'rgba(60,20,70,.35)'; g.beginPath(); g.ellipse(cx, y, rw, h * 0.006, 0, 0, 7); g.fill(); }
      const sx = w * 0.5, sy = h * 0.52, R = w * 0.27;
      glow(g, sx, sy, R * 2.2, 'rgba(255,150,90,.4)');
      g.save(); g.beginPath(); g.arc(sx, sy, R, 0, 7); g.clip();
      vgrad(g, sx - R, sy - R, R * 2, R * 2, ['#fff1a8', '#ffb347', '#ff5f8a']);
      g.fillStyle = '#ff7a8a'; for (let i = 0; i < 7; i++) g.fillRect(sx - R, sy + R * (0.05 + i * 0.13), R * 2, R * 0.025 * (i + 1));
      g.restore();
      skyline(g, r, w, h * 0.66, h * 0.05, h * 0.2, 'rgba(90,40,100,.75)', null, { min: 0.04, max: 0.09, spires: 0.2 });
      band(g, h * 0.64, h * 0.05, w, '255,140,150', 0.3);
    },
    (g, w, h, r) => {
      skyline(g, r, w, h * 0.7, h * 0.04, h * 0.2, '#1f1033', 'rgba(255,200,140,.7)', { spires: 0.15 });
      vgrad(g, 0, h * 0.7, w, h * 0.3, ['#1a0d2a', '#0c0616']);
      for (let k = 0; k < 6; k++) {
        const c = k % 2 ? '255,95,138' : '31,181,176';
        g.beginPath(); g.moveTo(-w * 0.1, h * (0.98 - k * 0.015)); g.bezierCurveTo(w * 0.3, h * (0.8 - k * 0.01), w * 0.7, h * (0.8 - k * 0.012), w * 1.1, h * (0.74 - k * 0.012));
        g.strokeStyle = `rgba(${c},.25)`; g.lineWidth = w * 0.02; g.stroke(); g.strokeStyle = `rgba(${c},.9)`; g.lineWidth = w * 0.005; g.stroke();
      }
      for (const [x, s, lean] of [[0.1, 0.62, 0.1], [0.86, 0.5, -0.12], [0.74, 0.36, -0.06]]) { palm(g, w * x + w * 0.004, h, h * s, 'rgba(255,120,140,.35)', lean); palm(g, w * x, h, h * s, '#12081e', lean); }
      g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = Math.max(1, w * 0.003); g.beginPath(); g.moveTo(w * 0.2, h * 0.12); g.lineTo(w * 0.32, h * 0.1); g.stroke();
      glow(g, w * 0.32, h * 0.1, w * 0.02, 'rgba(255,80,80,.9)');
    },
  ],
  snow: [
    (g, w, h, r) => {
      vgrad(g, 0, 0, w, h, ['#c9dae6', '#8fb0c8', '#203a55']);
      glow(g, w * 0.3, h * 0.1, w * 0.6, 'rgba(255,255,255,.35)');
      skyline(g, r, w, h * 0.76, h * 0.2, h * 0.44, 'rgba(110,140,170,.6)', null, { min: 0.06, max: 0.12 });
      band(g, h * 0.68, h * 0.08, w, '200,220,235', 0.45);
      skyline(g, r, w, h * 0.8, h * 0.18, h * 0.42, '#30506e', 'rgba(200,230,255,.35)', { min: 0.07, max: 0.14, cap: 'rgba(235,245,252,.85)', odds: 0.15 });
      band(g, h * 0.8, h * 0.05, w, '200,220,235', 0.35);
    },
    (g, w, h, r, P) => {
      skyline(g, r, w, h * 0.86, h * 0.08, h * 0.26, '#1a3048', rgba(P.accent, 0.75), { min: 0.06, max: 0.12, cap: '#e8f1f7' });
      vgrad(g, 0, h * 0.86, w, h * 0.14, ['#dfeaf2', '#b8ccdc']);
      g.fillStyle = 'rgba(120,150,175,.25)'; for (let i = 0; i < 9; i++) g.fillRect(w * (0.1 + i * 0.09), h * (0.88 + (i % 3) * 0.02), w * 0.012, h * 0.006);
      g.fillStyle = P.accent; g.fillRect(0, h * 0.858, w, Math.max(2, h * 0.006));
      glow(g, w * 0.5, h * 0.86, w * 0.6, rgba(P.accent, 0.35));
      g.fillStyle = rgba(P.accent, 0.18); g.fillRect(0, h * 0.866, w, h * 0.02);
      g.strokeStyle = '#0d1f33'; g.lineWidth = w * 0.01; g.beginPath(); g.moveTo(w * 0.8, h * 0.86); g.lineTo(w * 0.8, h * 0.55); g.lineTo(w * 0.72, h * 0.55); g.stroke();
      poly(g, [[w * 0.71, h * 0.565], [w * 0.6, h * 0.86], [w * 0.86, h * 0.86], [w * 0.735, h * 0.565]], 'rgba(220,245,255,.1)');
      glow(g, w * 0.72, h * 0.565, w * 0.13, 'rgba(220,245,255,.8)');
      dots(g, r, w * 0.6, h * 0.58, w * 0.26, h * 0.28, 40, 'rgba(255,255,255,.95)', w * 0.004);
      dots(g, r, 0, 0, w, h, 240, 'rgba(255,255,255,.8)', w * 0.005);
      g.save(); g.globalAlpha = 0.35; dots(g, r, 0, 0, w, h, 26, '#ffffff', w * 0.02); g.restore();
    },
  ],
  gold: [
    (g, w, h, r) => {
      vgrad(g, 0, 0, w, h, [[0, '#0a0908'], [0.3, '#2a1f12'], [0.56, '#86632c'], [0.64, '#3c2d18'], [1, '#0c0a07']]);
      const sx = w * 0.56, sy = h * 0.6;
      litClouds(g, r, w, h, 8, 0.1, 0.55, 'rgba(240,190,100,.22)', 'rgba(22,16,10,.45)');
      glow(g, sx, sy, w * 0.85, 'rgba(230,175,80,.62)');
      rays(g, r, sx, sy, 16, h * 0.75, -Math.PI * 0.97, -Math.PI * 0.03, '255,215,140', 0.11);
      glow(g, sx, sy, w * 0.26, 'rgba(255,232,165,.85)');
      arcade(g, w * 0.42, h * 0.63, w * 0.018, h * 0.1, w * 0.075, 6, 'rgba(98,74,42,.85)', null, 4, sx);
      band(g, h * 0.63, h * 0.05, w, '240,205,140', 0.38);
      hills(g, r, w, h * 0.67, h * 0.03, '#2a1f14', h);
    },
    (g, w, h, r) => {
      const sx = w * 0.56;
      arcade(g, w * 0.02, h * 0.71, w * 0.04, h * 0.25, w * 0.17, 3, '#150f09', 'rgba(255,205,120,.75)', 3, sx);
      g.fillStyle = '#150f09'; g.fillRect(w * 0.01, h * 0.71 - h * 0.25 - w * 0.12, w * 0.4, w * 0.02);
      for (let i = 0; i < 7; i++) g.fillRect(w * (0.5 + r() * 0.3), h * 0.71 - w * 0.04 * (0.4 + r() * 0.5), w * 0.04 * (0.6 + r() * 0.8), w * 0.022);
      vgrad(g, 0, h * 0.71, w, h * 0.29, ['#140f0a', '#090705']);
      band(g, h * 0.72, h * 0.035, w, '230,190,120', 0.22);
      const cx0 = w * 0.84, cw = w * 0.13;
      poly(g, [[cx0, h], [cx0, h * 0.42], [cx0 + cw * 0.3, h * 0.39], [cx0 + cw * 0.55, h * 0.43], [cx0 + cw * 0.8, h * 0.36], [cx0 + cw * 1.3, h * 0.4], [cx0 + cw * 1.3, h]], '#0d0a07');
      g.fillStyle = 'rgba(0,0,0,.5)'; for (let i = 1; i < 4; i++) g.fillRect(cx0 + cw * i / 4, h * 0.44, Math.max(1, w * 0.004), h * 0.56);
      g.fillStyle = 'rgba(255,200,115,.7)'; g.fillRect(cx0, h * 0.42, Math.max(1, w * 0.005), h * 0.58);
      g.lineWidth = Math.max(1, w * 0.004); g.lineCap = 'round';
      const blades = [new Path2D(), new Path2D()];
      for (let i = 0; i < 70; i++) { const x = r() * w, y = h * (0.74 + r() * 0.06), l = h * (0.02 + r() * 0.05), lean = (r() - 0.5) * w * 0.03, b = blades[r() < 0.3 ? 1 : 0]; b.moveTo(x, y + l); b.quadraticCurveTo(x, y + l * 0.4, x + lean, y); }
      g.strokeStyle = 'rgba(10,8,5,.9)'; g.stroke(blades[0]); g.strokeStyle = 'rgba(220,170,90,.5)'; g.stroke(blades[1]);
      const leaves = [new Path2D(), new Path2D()];
      for (let i = 0; i < 56; i++) { const x = r() * w, y = r() * h * 0.85, s = w * (0.004 + r() * 0.006), a = r() * 3, L = leaves[r() < 0.5 ? 0 : 1]; L.moveTo(x + Math.cos(a) * s * 1.8, y + Math.sin(a) * s * 1.8); L.ellipse(x, y, s * 1.8, s, a, 0, 7); }
      g.fillStyle = 'rgba(242,202,112,.5)'; g.fill(leaves[0]); g.fillStyle = 'rgba(248,212,125,.92)'; g.fill(leaves[1]);
      for (let i = 0; i < 5; i++) {
        const x = r() * w, y = h * (0.08 + r() * 0.55), s = w * (0.011 + r() * 0.007);
        g.save(); g.translate(x, y); g.rotate(r() * 3);
        g.fillStyle = 'rgba(250,212,128,.88)'; g.beginPath(); g.moveTo(-s * 2, 0); g.quadraticCurveTo(0, -s * 1.1, s * 2, 0); g.quadraticCurveTo(0, s * 1.1, -s * 2, 0); g.fill();
        g.strokeStyle = 'rgba(140,92,30,.75)'; g.lineWidth = Math.max(0.6, s * 0.12); g.beginPath(); g.moveTo(-s * 2.4, 0); g.lineTo(s * 1.8, 0); g.stroke();
        g.restore();
      }
      motes(g, r, 28, 0, h * 0.25, w, h * 0.5, '255,220,150', w * 0.003, 0.7);
    },
  ],
  rooftops: [
    (g, w, h, r) => {
      vgrad(g, 0, 0, w, h, [[0, '#14183a'], [0.45, '#5a1838'], [0.7, '#d7192f'], [1, '#2a0d1c']]);
      litClouds(g, r, w, h, 6, 0.06, 0.4, 'rgba(255,110,90,.25)', 'rgba(30,14,40,.5)');
      glow(g, w * 0.7, h * 0.66, w * 0.6, 'rgba(255,90,60,.4)');
      skyline(g, r, w, h * 0.7, h * 0.2, h * 0.5, 'rgba(70,24,60,.7)', null, { min: 0.05, max: 0.09, spires: 0.4 });
      band(g, h * 0.66, h * 0.07, w, '255,120,110', 0.25);
      skyline(g, r, w, h * 0.78, h * 0.25, h * 0.6, '#1a1030', 'rgba(255,215,160,.65)', { min: 0.06, max: 0.11, spires: 0.25 });
      for (let i = 0; i < 5; i++) glow(g, w * (0.1 + r() * 0.8), h * (0.2 + r() * 0.2), w * 0.012, 'rgba(255,60,60,.95)');
    },
    (g, w, h, r) => {
      skyline(g, r, w, h * 0.92, h * 0.12, h * 0.3, '#0c0818', 'rgba(255,215,160,.5)', { min: 0.1, max: 0.18 });
      g.fillStyle = '#05030a'; g.fillRect(0, h * 0.86, w * 0.55, h * 0.14);
      g.fillRect(w * 0.4, h * 0.82, w * 0.08, h * 0.05); g.fillRect(w * 0.42, h * 0.8, w * 0.02, h * 0.02);
      g.strokeStyle = '#05030a'; g.lineWidth = Math.max(1, w * 0.006); g.beginPath();
      for (const x of [0.12, 0.3]) { g.moveTo(w * x, h * 0.73); g.lineTo(w * x, h * 0.86); }
      g.moveTo(w * 0.12, h * 0.74); g.lineTo(w * 0.3, h * 0.85); g.moveTo(w * 0.3, h * 0.74); g.lineTo(w * 0.12, h * 0.85); g.stroke();
      g.fillStyle = '#0a0612'; g.fillRect(w * 0.08, h * 0.6, w * 0.26, h * 0.13); poly(g, [[w * 0.07, h * 0.6], [w * 0.21, h * 0.52], [w * 0.35, h * 0.6]], '#0a0612');
      g.fillStyle = 'rgba(60,30,50,.8)'; for (let i = 1; i < 9; i++) g.fillRect(w * (0.08 + i * 0.029), h * 0.6, Math.max(1, w * 0.003), h * 0.13);
      g.strokeStyle = 'rgba(30,14,30,1)'; g.lineWidth = w * 0.005; g.beginPath(); for (let i = 0; i < 3; i++) { g.moveTo(w * 0.08, h * (0.63 + i * 0.035)); g.lineTo(w * 0.34, h * (0.63 + i * 0.035)); } g.stroke();
      g.fillStyle = 'rgba(255,110,90,.55)'; g.fillRect(w * 0.335, h * 0.6, Math.max(1, w * 0.005), h * 0.13);
      poly(g, [[w * 0.21, h * 0.52], [w * 0.35, h * 0.6], [w * 0.34, h * 0.6], [w * 0.21, h * 0.53]], 'rgba(255,110,90,.5)');
      g.strokeStyle = 'rgba(230,230,240,.55)'; g.lineWidth = Math.max(1, w * 0.003); g.beginPath(); g.moveTo(w * 0.34, h * 0.6); g.quadraticCurveTo(w * 0.7, h * 0.5, w * 1.02, h * 0.3); g.stroke();
      g.strokeStyle = '#0b0712'; g.lineWidth = Math.max(1, w * 0.004); g.beginPath();
      for (let i = 0; i < 5; i++) { const bx = w * (0.55 + r() * 0.35), by = h * (0.1 + r() * 0.2), s = w * (0.01 + r() * 0.01); g.moveTo(bx - s, by); g.quadraticCurveTo(bx - s / 2, by - s * 0.6, bx, by); g.quadraticCurveTo(bx + s / 2, by - s * 0.6, bx + s, by); }
      g.stroke();
      dots(g, r, 0, 0, w, h * 0.3, 40, 'rgba(255,255,255,.6)', w * 0.003);
    },
  ],
  ember: [
    (g, w, h, r) => {
      vgrad(g, 0, 0, w, h, ['#1c1a18', '#2c2825', '#110f0d']);
      glow(g, w * 0.5, h * 0.64, w * 0.85, 'rgba(232,105,42,.5)');
      g.fillStyle = '#0f0d0c'; g.strokeStyle = '#0f0d0c';
      g.fillRect(w * 0.1, h * 0.28, w * 0.1, h * 0.72); g.fillRect(w * 0.76, h * 0.46, w * 0.1, h * 0.54);
      poly(g, [[w * 0.76, h * 0.46], [w * 0.81, h * 0.41], [w * 0.86, h * 0.48]], '#0f0d0c');
      g.lineWidth = w * 0.085; g.beginPath(); g.arc(w * 0.48, h * 0.3, w * 0.33, Math.PI, Math.PI * 1.55); g.stroke();
      const joints = new Path2D();
      for (let i = 0; i < 10; i++) { joints.rect(w * 0.1, h * (0.32 + i * 0.065), w * 0.1, Math.max(1, h * 0.003)); joints.rect(w * (0.13 + (i % 2) * 0.04), h * (0.32 + i * 0.065), Math.max(1, w * 0.003), h * 0.065); }
      for (let i = 0; i < 7; i++) joints.rect(w * 0.76, h * (0.5 + i * 0.07), w * 0.1, Math.max(1, h * 0.003));
      g.fillStyle = 'rgba(90,80,70,.45)'; g.fill(joints);
      g.fillStyle = 'rgba(255,140,60,.55)'; g.fillRect(w * 0.195, h * 0.3, Math.max(1, w * 0.006), h * 0.7); g.fillRect(w * 0.76, h * 0.48, Math.max(1, w * 0.006), h * 0.52);
      g.strokeStyle = 'rgba(255,140,60,.4)'; g.lineWidth = Math.max(1, w * 0.005); g.beginPath(); g.arc(w * 0.48, h * 0.3, w * 0.29, Math.PI * 1.02, Math.PI * 1.5); g.stroke();
      vgrad(g, 0, h * 0.72, w, h * 0.28, ['#1a1612', '#0d0b09']);
      g.fillStyle = '#0c0a08'; g.beginPath(); for (let i = 0; i < 14; i++) { const x = r() * w, y = h * (0.75 + r() * 0.2), s = w * (0.01 + r() * 0.025); g.moveTo(x + s, y); g.ellipse(x, y, s, s * 0.6, 0, 0, 7); } g.fill();
    },
    (g, w, h, r) => {
      for (let i = 0; i < 6; i++) puff(g, w * (0.5 + (r() - 0.5) * 0.1 + i * 0.02), h * (0.45 - i * 0.07), w * (0.07 + i * 0.02), `rgba(20,18,16,${0.5 - i * 0.06})`);
      g.fillStyle = 'rgba(255,150,70,.3)'; g.beginPath(); g.ellipse(w * 0.5, h * 0.73, w * 0.32, h * 0.04, 0, 0, 7); g.fill();
      g.strokeStyle = '#1a120c'; g.lineWidth = w * 0.028;
      g.beginPath(); g.moveTo(w * 0.39, h * 0.745); g.lineTo(w * 0.61, h * 0.71); g.moveTo(w * 0.39, h * 0.71); g.lineTo(w * 0.61, h * 0.745); g.stroke();
      g.strokeStyle = 'rgba(255,120,50,.6)'; g.lineWidth = Math.max(1, w * 0.005); g.stroke();
      glow(g, w * 0.5, h * 0.64, w * 0.3, 'rgba(255,190,90,.95)');
      for (let i = 0; i < 7; i++) { const x = w * (0.41 + i * 0.03), t = h * (0.47 + ((i * 37) % 5) * 0.03); poly(g, [[x - w * 0.03, h * 0.72], [x + w * 0.005, t], [x + w * 0.035, h * 0.72]], i % 2 ? '#ffb347' : '#e8692a'); }
      for (let i = 0; i < 4; i++) { const x = w * (0.44 + i * 0.04), t = h * (0.55 + (i % 2) * 0.04); poly(g, [[x - w * 0.018, h * 0.72], [x, t], [x + w * 0.018, h * 0.72]], '#ffd27a'); }
      poly(g, [[w * 0.47, h * 0.72], [w * 0.5, h * 0.58], [w * 0.53, h * 0.72]], '#fff2c8');
      const hot = new Path2D(), warm = new Path2D();
      for (let i = 0; i < 80; i++) { const t = r(), x = w * (0.5 + (r() - 0.5) * (0.1 + t * 0.6)), y = h * (0.6 - t * 0.55), s = w * 0.004 * (1.2 - t * 0.6); (t < 0.4 ? hot : warm).rect(x, y, s, s); }
      g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = 'rgba(255,190,90,.95)'; g.fill(hot); g.fillStyle = 'rgba(255,130,60,.6)'; g.fill(warm); g.restore();
      motes(g, r, 16, w * 0.3, h * 0.2, w * 0.4, h * 0.4, '255,150,70', w * 0.003, 0.7);
      dots(g, r, 0, 0, w, h, 120, 'rgba(190,185,175,.35)', w * 0.003);
    },
  ],
  noir: [
    (g, w, h, r) => {
      vgrad(g, 0, 0, w, h, ['#1a120c', '#3a2a1e', '#120c08']);
      skyline(g, r, w, h * 0.62, h * 0.2, h * 0.4, 'rgba(70,52,36,.6)', null, { min: 0.08, max: 0.14, spires: 0.5 });
      band(g, h * 0.6, h * 0.06, w, '200,160,110', 0.22);
      skyline(g, r, w, h * 0.66, h * 0.26, h * 0.52, '#140e0a', 'rgba(255,210,140,.55)', { min: 0.12, max: 0.2, spires: 0.6 });
      vgrad(g, 0, h * 0.66, w, h * 0.34, ['#3a2a1e', '#0e0a07']);
      g.fillStyle = 'rgba(255,210,150,.18)'; for (let i = 0; i < 18; i++) g.fillRect(r() * w, h * (0.7 + r() * 0.28), w * (0.004 + r() * 0.006), h * (0.02 + r() * 0.05));
      g.fillStyle = '#140e0a'; g.fillRect(0, h * 0.3, w * 0.06, h * 0.38);
    },
    (g, w, h, r) => {
      g.fillStyle = '#0c0806'; g.fillRect(w * 0.72, h * 0.3, w * 0.014, h * 0.42); g.fillRect(w * 0.66, h * 0.29, w * 0.1, h * 0.012);
      poly(g, [[w * 0.655, h * 0.3], [w * 0.685, h * 0.3], [w * 0.69, h * 0.33], [w * 0.65, h * 0.33]], '#1a120c');
      const cone = new Path2D(); cone.moveTo(w * 0.66, h * 0.32); cone.lineTo(w * 0.36, h * 0.76); cone.lineTo(w * 0.98, h * 0.76); cone.lineTo(w * 0.68, h * 0.32); cone.closePath();
      const cg = g.createLinearGradient(0, h * 0.32, 0, h * 0.76); cg.addColorStop(0, 'rgba(255,220,160,.28)'); cg.addColorStop(1, 'rgba(255,220,160,.06)');
      g.fillStyle = cg; g.fill(cone);
      g.save(); g.clip(cone); streaks(g, r, w, h, 90, 'rgba(255,235,200,.4)', 0.06, h * 0.04, Math.max(1, w * 0.003), h * 0.3, h * 0.76); g.restore();
      glow(g, w * 0.67, h * 0.315, w * 0.1, 'rgba(255,220,150,.95)');
      g.fillStyle = 'rgba(255,220,160,.4)'; g.beginPath(); g.ellipse(w * 0.66, h * 0.755, w * 0.36, h * 0.035, 0, 0, 7); g.fill();
      const cx = w * 0.56, cy = h * 0.745;
      g.fillStyle = 'rgba(0,0,0,.55)'; g.beginPath(); g.ellipse(cx, cy + h * 0.01, w * 0.32, h * 0.012, 0, 0, 7); g.fill();
      g.fillStyle = '#060403';
      g.beginPath(); g.moveTo(cx - w * 0.3, cy); g.lineTo(cx - w * 0.29, cy - h * 0.05); g.quadraticCurveTo(cx - w * 0.22, cy - h * 0.07, cx - w * 0.15, cy - h * 0.065);
      g.quadraticCurveTo(cx - w * 0.1, cy - h * 0.13, cx + w * 0.04, cy - h * 0.13); g.quadraticCurveTo(cx + w * 0.12, cy - h * 0.12, cx + w * 0.15, cy - h * 0.06);
      g.quadraticCurveTo(cx + w * 0.26, cy - h * 0.06, cx + w * 0.28, cy); g.closePath(); g.fill();
      poly(g, [[cx - w * 0.08, cy - h * 0.115], [cx + w * 0.03, cy - h * 0.118], [cx + w * 0.1, cy - h * 0.07], [cx - w * 0.1, cy - h * 0.068]], 'rgba(255,220,160,.1)');
      for (const x of [-0.2, 0.18]) { g.fillStyle = '#060403'; g.beginPath(); g.arc(cx + w * x, cy, w * 0.045, 0, 7); g.fill(); g.fillStyle = '#4a3a2a'; g.beginPath(); g.arc(cx + w * x, cy, w * 0.018, 0, 7); g.fill(); }
      g.strokeStyle = 'rgba(255,220,160,.5)'; g.lineWidth = Math.max(1, w * 0.004);
      g.beginPath(); g.moveTo(cx - w * 0.1, cy - h * 0.128); g.quadraticCurveTo(cx + w * 0.1, cy - h * 0.13, cx + w * 0.15, cy - h * 0.06); g.quadraticCurveTo(cx + w * 0.26, cy - h * 0.06, cx + w * 0.28, cy); g.stroke();
      g.fillStyle = 'rgba(255,220,160,.7)'; g.fillRect(cx + w * 0.255, cy - h * 0.04, w * 0.02, h * 0.012);
      glow(g, cx + w * 0.265, cy - h * 0.034, w * 0.05, 'rgba(255,220,150,.6)');
      neon(g, r, w * 0.08, h * 0.4, w * 0.15, h * 0.065, -1, '#ff4a3c', 'rgba(220,40,30,.55)', h * 0.78);
      streaks(g, r, w, h, 170, 'rgba(230,215,190,.16)', 0.06, h * 0.04, Math.max(1, w * 0.002));
      g.fillStyle = 'rgba(239,226,196,.06)'; g.fillRect(0, 0, w, h);
    },
  ],
  tower: [
    (g, w, h, r) => {
      vgrad(g, 0, 0, w, h, ['#f6eee0', '#efd9bc', '#d8c3a2']);
      glow(g, w * 0.72, h * 0.3, w * 0.5, 'rgba(255,236,200,.8)');
      rays(g, r, w * 0.72, h * 0.3, 12, h * 0.9, 0, Math.PI * 2, '255,240,210', 0.12);
      for (let i = 0; i < 5; i++) { g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.ellipse(r() * w, h * (0.06 + r() * 0.2), w * (0.12 + r() * 0.2), h * 0.008, 0, 0, 7); g.fill(); }
      hills(g, r, w, h * 0.6, h * 0.05, 'rgba(170,150,130,.5)', h, 0.06);
      skyline(g, r, w, h * 0.64, h * 0.03, h * 0.08, 'rgba(150,128,108,.55)', null, { min: 0.04, max: 0.08, spires: 0.3 });
      band(g, h * 0.62, h * 0.06, w, '250,236,215', 0.5);
    },
    (g, w, h, r, P) => {
      const tx = w * 0.42, tw = w * 0.14, ttop = h * 0.28;
      g.fillStyle = '#6a6258'; g.fillRect(tx, ttop, tw, h);
      g.fillStyle = 'rgba(255,230,190,.35)'; g.fillRect(tx + tw * 0.82, ttop, tw * 0.18, h);
      g.fillStyle = 'rgba(40,36,32,.3)'; for (let i = 0; i < 16; i++) g.fillRect(tx, ttop + i * h * 0.025, tw, Math.max(1, h * 0.002));
      g.fillStyle = '#7a7166'; g.fillRect(tx - w * 0.008, ttop - h * 0.004, tw + w * 0.016, h * 0.012); g.fillRect(tx - w * 0.006, h * 0.42, tw + w * 0.012, h * 0.01);
      poly(g, [[tx - w * 0.01, ttop], [tx + tw / 2, ttop - h * 0.12], [tx + tw + w * 0.01, ttop]], '#5a5249');
      poly(g, [[tx + tw / 2, ttop - h * 0.12], [tx + tw + w * 0.01, ttop], [tx + tw * 0.8, ttop]], 'rgba(255,230,190,.3)');
      g.fillStyle = '#2e2924';
      for (const y of [0.32, 0.44]) { g.beginPath(); g.moveTo(tx + tw * 0.3, h * (y + 0.06)); g.lineTo(tx + tw * 0.3, h * y + tw * 0.2); g.arc(tx + tw / 2, h * y + tw * 0.2, tw * 0.2, Math.PI, 0); g.lineTo(tx + tw * 0.7, h * (y + 0.06)); g.fill(); }
      g.fillStyle = '#8a6a30'; g.beginPath(); g.arc(tx + tw / 2, h * 0.36, tw * 0.1, 0, Math.PI); g.fill();
      g.strokeStyle = '#3a342e'; g.lineWidth = w * 0.006; g.beginPath(); g.moveTo(tx + tw / 2, ttop - h * 0.12); g.lineTo(tx + tw / 2, ttop - h * 0.2); g.stroke();
      const fx = tx + tw / 2, fy = ttop - h * 0.2;
      g.fillStyle = P.accent; g.beginPath(); g.moveTo(fx, fy); g.bezierCurveTo(fx + w * 0.05, fy - h * 0.01, fx + w * 0.08, fy + h * 0.012, fx + w * 0.13, fy + h * 0.004); g.lineTo(fx + w * 0.1, fy + h * 0.03); g.lineTo(fx + w * 0.125, fy + h * 0.05); g.bezierCurveTo(fx + w * 0.08, fy + h * 0.058, fx + w * 0.05, fy + h * 0.04, fx, fy + h * 0.06); g.closePath(); g.fill();
      g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.moveTo(fx + w * 0.05, fy + h * 0.002); g.bezierCurveTo(fx + w * 0.07, fy + h * 0.015, fx + w * 0.07, fy + h * 0.035, fx + w * 0.05, fy + h * 0.045); g.lineTo(fx + w * 0.04, fy + h * 0.045); g.lineTo(fx + w * 0.045, fy); g.fill();
      for (let k = 0; k < 3; k++) {
        const base = h * (0.66 + k * 0.12), shade = ['#b4643c', '#9a5434', '#7a4028'][k], walls = new Path2D(), roofs = new Path2D(), tiles = new Path2D();
        for (let x = -w * 0.05; x < w;) {
          const bw = w * (0.12 + r() * 0.1), bh = h * (0.08 + r() * 0.06);
          walls.rect(x, base - bh * 0.6, bw, bh + h);
          roofs.moveTo(x - w * 0.01, base - bh * 0.6); roofs.lineTo(x + bw / 2, base - bh); roofs.lineTo(x + bw + w * 0.01, base - bh * 0.6); roofs.closePath();
          for (let t = 1; t < 4; t++) { const yy = base - bh + bh * 0.4 * t / 4; tiles.moveTo(x + bw / 2 - (bw / 2 + w * 0.01) * t / 4, yy); tiles.lineTo(x + bw / 2 + (bw / 2 + w * 0.01) * t / 4, yy); }
          if (r() < 0.4) walls.rect(x + bw * 0.7, base - bh * 0.95, bw * 0.08, bh * 0.3);
          x += bw + w * 0.01;
        }
        g.fillStyle = ['#e2d6c0', '#d8ccb6', '#cbbea6'][k]; g.fill(walls); g.fillStyle = shade; g.fill(roofs);
        g.strokeStyle = 'rgba(60,25,10,.3)'; g.lineWidth = Math.max(1, w * 0.003); g.stroke(tiles);
        if (k < 2) band(g, base + h * 0.02, h * 0.03, w, '250,236,215', 0.35);
      }
      g.strokeStyle = '#2a2622'; g.lineWidth = Math.max(1, w * 0.004); g.beginPath();
      for (let i = 0; i < 11; i++) { const bx = w * (0.55 + r() * 0.38), by = h * (0.06 + r() * 0.26), s = w * (0.01 + r() * 0.014); g.moveTo(bx - s, by); g.quadraticCurveTo(bx - s / 2, by - s * 0.6, bx, by); g.quadraticCurveTo(bx + s / 2, by - s * 0.6, bx + s, by); }
      g.stroke();
    },
  ],
  blizzard: [
    (g, w, h, r) => {
      vgrad(g, 0, 0, w, h, ['#050b14', '#0c1826', '#1a2c42']);
      skyline(g, r, w, h * 0.68, h * 0.22, h * 0.48, 'rgba(30,50,75,.6)', null, { min: 0.06, max: 0.12 });
      band(g, h * 0.62, h * 0.08, w, '120,150,190', 0.25);
      skyline(g, r, w, h * 0.72, h * 0.3, h * 0.62, '#081220', 'rgba(200,220,255,.3)', { min: 0.08, max: 0.16, odds: 0.15 });
      vgrad(g, 0, h * 0.72, w, h * 0.28, ['#1a2a3c', '#0a121c']);
      g.fillStyle = 'rgba(200,225,255,.06)'; for (let i = 0; i < 6; i++) g.fillRect(0, h * (0.78 + i * 0.035), w, Math.max(1, h * 0.004));
    },
    (g, w, h, r) => {
      g.fillStyle = '#03060b'; g.fillRect(0, 0, w * 0.1, h);
      g.strokeStyle = '#03060b'; g.lineWidth = Math.max(1, w * 0.005); g.beginPath();
      for (let i = 0; i < 4; i++) { const y = h * (0.12 + i * 0.16); g.rect(w * 0.1, y, w * 0.08, h * 0.012); g.moveTo(w * 0.1, y); g.lineTo(w * 0.18, y + h * 0.16); for (let k = 1; k < 4; k++) { g.moveTo(w * (0.1 + k * 0.02), y); g.lineTo(w * (0.1 + k * 0.02), y - h * 0.04); } }
      g.stroke();
      g.fillStyle = '#04080e'; g.fillRect(w * 0.26, h * 0.36, w * 0.014, h * 0.4); g.fillRect(w * 0.26, h * 0.36, w * 0.08, h * 0.01);
      const cone = new Path2D(); cone.moveTo(w * 0.32, h * 0.38); cone.lineTo(w * 0.14, h * 0.75); cone.lineTo(w * 0.54, h * 0.75); cone.lineTo(w * 0.36, h * 0.38); cone.closePath();
      g.fillStyle = 'rgba(200,225,255,.12)'; g.fill(cone);
      g.save(); g.clip(cone); dots(g, r, w * 0.1, h * 0.38, w * 0.5, h * 0.37, 70, 'rgba(255,255,255,.95)', w * 0.005); g.restore();
      glow(g, w * 0.34, h * 0.375, w * 0.22, 'rgba(200,225,255,.7)');
      const bx = w * 0.83, win = new Path2D();
      g.fillStyle = '#060c16'; g.fillRect(bx, h * 0.2, w - bx, h * 0.56);
      g.fillStyle = 'rgba(200,225,255,.5)'; for (let i = 0; i < 6; i++) g.fillRect(bx - w * 0.006, h * (0.27 + i * 0.08), w - bx + w * 0.006, Math.max(1, h * 0.004));
      for (let i = 0; i < 6; i++) for (let k = 0; k < 2; k++) if (r() < 0.45) win.rect(bx + w * (0.035 + k * 0.06), h * (0.29 + i * 0.08), w * 0.03, h * 0.045);
      g.fillStyle = 'rgba(255,214,150,.42)'; g.fill(win);
      neon(g, r, w * 0.6, h * 0.47, w * 0.2, h * 0.07, 1, '#ff3b47', 'rgba(196,32,42,.6)', h * 0.77);
      g.fillStyle = 'rgba(200,225,255,.14)'; for (let i = 0; i < 10; i++) g.fillRect(w * (0.3 + (r() - 0.5) * 0.02), h * (0.76 + i * 0.02), w * 0.07, Math.max(1, h * 0.005));
      streaks(g, r, w, h, 60, 'rgba(255,255,255,.25)', 1.25, w * 0.08, Math.max(1, w * 0.004));
      dots(g, r, 0, 0, w, h, 300, 'rgba(255,255,255,.8)', w * 0.005);
      g.save(); g.globalAlpha = 0.3; dots(g, r, 0, 0, w, h, 24, '#ffffff', w * 0.02); g.restore();
      band(g, h * 0.74, h * 0.04, w, '170,200,235', 0.2);
    },
  ],
  breach: [
    (g, w, h, r) => {
      vgrad(g, 0, 0, w, h, ['#1d232b', '#232a33', '#161b21']);
      const fine = new Path2D();
      for (let x = 0; x < w; x += w / 24) { fine.moveTo(x, 0); fine.lineTo(x, h); }
      for (let y = 0; y < h; y += w / 24) { fine.moveTo(0, y); fine.lineTo(w, y); }
      g.strokeStyle = 'rgba(160,180,200,.08)'; g.lineWidth = 1; g.stroke(fine);
      const rooms = [[0.1, 0.1, 0.4, 0.4, '#2a3038'], [0.5, 0.1, 0.4, 0.5, '#262c34'], [0.1, 0.5, 0.4, 0.35, '#2c2a28'], [0.5, 0.6, 0.2, 0.25, '#252b33'], [0.7, 0.6, 0.2, 0.25, '#2a2e36']];
      for (const [x, y, rw, rh, c] of rooms) { g.fillStyle = c; g.fillRect(w * x, h * y, w * rw, h * rh); }
      g.strokeStyle = 'rgba(200,170,120,.08)'; g.lineWidth = Math.max(1, w * 0.003); g.beginPath();
      for (let y = h * 0.52; y < h * 0.85; y += h * 0.02) { g.moveTo(w * 0.1, y); g.lineTo(w * 0.5, y); }
      g.stroke();
      g.fillStyle = 'rgba(150,170,190,.25)';
      for (const [x, y, rw, rh] of [[0.16, 0.18, 0.12, 0.08], [0.6, 0.18, 0.08, 0.14], [0.74, 0.4, 0.12, 0.08], [0.18, 0.62, 0.16, 0.06], [0.76, 0.68, 0.08, 0.1]]) g.fillRect(w * x, h * y, w * rw, h * rh);
      g.strokeStyle = 'rgba(150,170,190,.35)'; g.lineWidth = Math.max(1, w * 0.003); g.beginPath();
      for (const [x, y, s] of [[0.36, 0.5, 1], [0.5, 0.32, -1], [0.7, 0.66, 1]]) { g.moveTo(w * x, h * y); g.arc(w * x, h * y, w * 0.06, s > 0 ? 0 : Math.PI / 2, s > 0 ? Math.PI / 2 : Math.PI); }
      g.stroke();
    },
    (g, w, h, r, P) => {
      const walls = new Path2D(), wall = (x0, y0, x1, y1) => { walls.moveTo(w * x0, h * y0); walls.lineTo(w * x1, h * y1); };
      wall(0.1, 0.1, 0.9, 0.1); wall(0.9, 0.1, 0.9, 0.85); wall(0.9, 0.85, 0.1, 0.85); wall(0.1, 0.85, 0.1, 0.1);
      wall(0.5, 0.1, 0.5, 0.32); wall(0.5, 0.42, 0.5, 0.6); wall(0.1, 0.5, 0.36, 0.5); wall(0.44, 0.5, 0.5, 0.5); wall(0.5, 0.6, 0.9, 0.6); wall(0.7, 0.6, 0.7, 0.85);
      g.lineCap = 'square'; g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = w * 0.02; g.save(); g.translate(w * 0.006, w * 0.006); g.stroke(walls); g.restore();
      g.strokeStyle = '#cfd6dd'; g.lineWidth = w * 0.014; g.stroke(walls);
      g.strokeStyle = '#7f9ab0'; g.lineWidth = w * 0.006; g.beginPath(); for (const [x0, x1] of [[0.6, 0.8], [0.2, 0.32]]) { g.moveTo(w * x0, h * 0.1); g.lineTo(w * x1, h * 0.1); } g.stroke();
      g.lineCap = 'butt'; g.strokeStyle = '#cfd6dd'; g.lineWidth = Math.max(1, w * 0.004); g.beginPath(); for (let i = 0; i < 7; i++) { g.moveTo(w * (0.56 + i * 0.045), h * 0.66); g.lineTo(w * (0.56 + i * 0.045), h * 0.8); } g.stroke();
      g.strokeStyle = '#8a6a40'; g.lineWidth = w * 0.01; g.beginPath(); for (let i = 0; i < 3; i++) { g.moveTo(w * (0.36 + i * 0.03), h * 0.47); g.lineTo(w * (0.38 + i * 0.03), h * 0.53); } g.stroke();
      for (const [x, y] of [[0.9, 0.36], [0.3, 0.1], [0.1, 0.7]]) {
        glow(g, w * x, h * y, w * 0.12, rgba(P.accent, 0.35));
        g.fillStyle = rgba(P.accent, 0.25); g.beginPath(); g.arc(w * x, h * y, w * 0.07, 0, 7); g.fill();
        g.strokeStyle = P.accent; g.lineWidth = w * 0.01; g.stroke();
        g.beginPath(); g.moveTo(w * (x - 0.03), h * y - w * 0.03); g.lineTo(w * (x + 0.03), h * y + w * 0.03); g.moveTo(w * (x + 0.03), h * y - w * 0.03); g.lineTo(w * (x - 0.03), h * y + w * 0.03); g.stroke();
        g.strokeStyle = rgba(P.accent, 0.5); g.lineWidth = Math.max(1, w * 0.003); g.beginPath();
        for (let k = 0; k < 7; k++) { const a = r() * Math.PI * 2, l = w * (0.08 + r() * 0.06); g.moveTo(w * x + Math.cos(a) * w * 0.07, h * y + Math.sin(a) * w * 0.07); g.lineTo(w * x + Math.cos(a + (r() - 0.5) * 0.3) * l, h * y + Math.sin(a) * l); }
        g.stroke();
      }
      g.setLineDash([w * 0.012, w * 0.014]); g.strokeStyle = 'rgba(233,237,241,.3)'; g.lineWidth = w * 0.016;
      g.beginPath(); g.moveTo(w * 0.2, h * 0.75); g.lineTo(w * 0.4, h * 0.56); g.lineTo(w * 0.5, h * 0.37); g.lineTo(w * 0.72, h * 0.25); g.stroke();
      g.strokeStyle = '#e9edf1'; g.lineWidth = w * 0.006; g.stroke(); g.setLineDash([]);
      g.save(); g.translate(w * 0.72, h * 0.25); g.fillStyle = '#e9edf1'; g.fillRect(-w * 0.022, -w * 0.012, w * 0.044, w * 0.024);
      g.beginPath(); for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { g.moveTo(dx * w * 0.022 + w * 0.012, dy * w * 0.016); g.arc(dx * w * 0.022, dy * w * 0.016, w * 0.012, 0, 7); } g.fill(); g.restore();
      glow(g, w * 0.72, h * 0.25, w * 0.08, 'rgba(233,237,241,.35)');
      glow(g, 0, 0, w * 0.7, 'rgba(160,190,220,.1)');
    },
  ],
  glitch: [
    (g, w, h, r) => {
      g.fillStyle = '#060707'; g.fillRect(0, 0, w, h);
      glow(g, w * 0.5, h * 0.62, w * 0.7, 'rgba(0,209,193,.14)');
      g.strokeStyle = 'rgba(0,209,193,.16)'; g.lineWidth = 1; g.beginPath();
      for (let i = 0; i < 18; i++) { const y = h * 0.62 + i * i * h * 0.0016; g.moveTo(0, y); g.lineTo(w, y); }
      for (let i = -10; i <= 10; i++) { g.moveTo(w / 2 + i * w * 0.02, h * 0.62); g.lineTo(w / 2 + i * w * 0.14, h); }
      g.stroke();
      g.strokeStyle = 'rgba(240,244,244,.18)'; g.lineWidth = Math.max(1, w * 0.002); g.beginPath();
      for (let x = 0; x < w;) { const bw = w * (0.04 + r() * 0.06), bh = h * (0.08 + r() * 0.2); g.rect(x, h * 0.6 - bh, bw, bh); x += bw + w * 0.008; }
      g.stroke();
      const rain = new Path2D();
      for (let k = 0; k < 14; k++) { const x = r() * w, y0 = r() * h * 0.4, n = 6 + ((r() * 10) | 0); for (let i = 0; i < n; i++) rain.rect(x, y0 + i * h * 0.014, w * 0.006, h * 0.006); }
      g.fillStyle = 'rgba(0,209,193,.35)'; g.fill(rain);
    },
    (g, w, h, r) => {
      const blocks = [];
      for (let x = 0; x < w;) { const bw = w * (0.06 + r() * 0.1), bh = h * (0.15 + r() * 0.4); blocks.push({ x, bw, bh, hot: r() < 0.2, lit: Array.from({ length: 5 }, () => (r() < 0.6 ? [r(), r()] : null)) }); x += bw + w * 0.01; }
      const city = dx => {
        const cold = new Path2D(), hot = new Path2D(), win = new Path2D();
        for (const b of blocks) { (b.hot ? hot : cold).rect(b.x + dx, h * 0.62 - b.bh, b.bw, b.bh); for (const l of b.lit) if (l) win.rect(b.x + dx + l[0] * b.bw * 0.8, h * 0.62 - l[1] * b.bh, w * 0.01, w * 0.006); }
        g.lineWidth = Math.max(1, w * 0.003); g.strokeStyle = 'rgba(240,244,244,.55)'; g.stroke(cold); g.strokeStyle = 'rgba(0,209,193,.9)'; g.stroke(hot);
        g.fillStyle = 'rgba(240,244,244,.5)'; g.fill(win);
      };
      g.fillStyle = 'rgba(6,7,7,.85)'; for (const b of blocks) g.fillRect(b.x, h * 0.62 - b.bh, b.bw, b.bh);
      city(0);
      const tops = blocks.filter(b => b.hot || r() < 0.3);
      g.strokeStyle = 'rgba(0,209,193,.45)'; g.lineWidth = Math.max(1, w * 0.002); g.beginPath();
      tops.forEach((b, i) => { if (i) { const a = tops[i - 1]; g.moveTo(a.x + a.bw / 2, h * 0.62 - a.bh); g.quadraticCurveTo((a.x + b.x) / 2 + w * 0.05, h * 0.62 - Math.max(a.bh, b.bh) - h * 0.08, b.x + b.bw / 2, h * 0.62 - b.bh); } });
      g.stroke();
      for (const b of tops) glow(g, b.x + b.bw / 2, h * 0.62 - b.bh, w * 0.02, 'rgba(0,240,220,.9)');
      for (let i = 0; i < 12; i++) {
        const y = h * (0.1 + r() * 0.55), bh = h * (0.006 + r() * 0.02), off = (r() - 0.5) * w * 0.12;
        g.save(); g.beginPath(); g.rect(0, y, w, bh); g.clip(); g.fillStyle = '#060707'; g.fillRect(0, y, w, bh); city(off); g.restore();
        g.fillStyle = r() < 0.5 ? 'rgba(0,209,193,.45)' : 'rgba(255,40,140,.3)'; g.fillRect(r() * w * 0.6, y, w * (0.1 + r() * 0.4), bh);
        if (r() < 0.4) { g.fillStyle = 'rgba(255,40,140,.25)'; g.fillRect(r() * w * 0.6 + w * 0.01, y - bh * 0.5, w * 0.2, bh * 0.4); }
      }
      g.fillStyle = 'rgba(0,0,0,.2)'; for (let y = 0; y < h; y += Math.max(2, h / 140)) g.fillRect(0, y, w, Math.max(1, h / 420));
      dots(g, r, 0, 0, w, h * 0.6, 50, 'rgba(0,209,193,.6)', w * 0.003);
    },
  ],
  waste: [
    (g, w, h, r) => {
      vgrad(g, 0, 0, w, h * 0.66, ['#3e4c20', '#8c9a42', '#d8c870']);
      litClouds(g, r, w, h, 5, 0.06, 0.3, 'rgba(240,240,170,.2)', 'rgba(60,70,30,.35)');
      glow(g, w * 0.7, h * 0.3, w * 0.45, 'rgba(240,240,170,.5)');
      rays(g, r, w * 0.7, h * 0.3, 10, h * 0.6, 0, Math.PI * 2, '245,245,190', 0.08);
      g.fillStyle = 'rgba(255,250,210,.9)'; g.beginPath(); g.arc(w * 0.7, h * 0.3, w * 0.06, 0, 7); g.fill();
      const ruins = new Path2D();
      for (let x = 0; x < w;) { const bw = w * (0.03 + r() * 0.06), bh = h * (0.02 + r() * 0.08), base = h * 0.6; ruins.moveTo(x, base); ruins.lineTo(x, base - bh); ruins.lineTo(x + bw * 0.4, base - bh * (0.7 + r() * 0.5)); ruins.lineTo(x + bw, base - bh * (0.5 + r() * 0.4)); ruins.lineTo(x + bw, base); ruins.closePath(); x += bw + w * (0.01 + r() * 0.04); }
      g.fillStyle = 'rgba(110,100,60,.6)'; g.fill(ruins);
      band(g, h * 0.6, h * 0.04, w, '230,220,160', 0.4);
      hills(g, r, w, h * 0.62, h * 0.06, '#7a6a3a', h, 0.06);
      vgrad(g, 0, h * 0.64, w, h * 0.36, ['#a08a54', '#5a4a2a']);
      dots(g, r, 0, h * 0.66, w, h * 0.34, 90, 'rgba(70,56,30,.5)', w * 0.004);
    },
    (g, w, h, r) => {
      poly(g, [[w * 0.47, h * 0.64], [w * 0.53, h * 0.64], [w * 0.9, h], [w * 0.1, h]], '#3a3428');
      g.strokeStyle = 'rgba(20,18,12,.6)'; g.lineWidth = Math.max(1, w * 0.003); g.beginPath();
      for (let i = 0; i < 9; i++) { let x = w * (0.4 + r() * 0.2), y = h * (0.7 + r() * 0.28); g.moveTo(x, y); for (let k = 0; k < 4; k++) { x += (r() - 0.5) * w * 0.06; y += r() * h * 0.02; g.lineTo(x, y); } }
      g.stroke();
      g.fillStyle = '#d8c870'; for (let i = 0; i < 7; i++) { const t = (i / 7) ** 1.6, y = h * (0.65 + t * 0.35); g.fillRect(w * 0.5 - w * 0.004 * (1 + t * 4), y, w * 0.008 * (1 + t * 4), h * 0.01 * (1 + t * 3)); }
      g.fillStyle = '#2a2418'; g.fillRect(w * 0.12, h * 0.42, w * 0.012, h * 0.24); g.fillRect(w * 0.28, h * 0.42, w * 0.012, h * 0.24);
      g.strokeStyle = '#2a2418'; g.lineWidth = Math.max(1, w * 0.004); g.beginPath(); g.moveTo(w * 0.126, h * 0.5); g.lineTo(w * 0.286, h * 0.6); g.moveTo(w * 0.286, h * 0.5); g.lineTo(w * 0.126, h * 0.6); g.stroke();
      poly(g, [[w * 0.06, h * 0.3], [w * 0.36, h * 0.32], [w * 0.35, h * 0.44], [w * 0.22, h * 0.43], [w * 0.2, h * 0.4], [w * 0.07, h * 0.42]], '#2a2418');
      g.fillStyle = 'rgba(159,209,79,.5)'; g.fillRect(w * 0.09, h * 0.33, w * 0.1, h * 0.06);
      g.fillStyle = 'rgba(220,200,150,.35)'; g.fillRect(w * 0.21, h * 0.335, w * 0.12, h * 0.02); g.fillRect(w * 0.21, h * 0.365, w * 0.08, h * 0.015);
      poly(g, [[w * 0.2, h * 0.4], [w * 0.22, h * 0.43], [w * 0.21, h * 0.5], [w * 0.19, h * 0.46]], '#2a2418');
      g.fillStyle = 'rgba(255,245,200,.5)'; g.fillRect(w * 0.355, h * 0.32, Math.max(1, w * 0.004), h * 0.12);
      g.strokeStyle = '#2a2418'; g.lineWidth = w * 0.01; g.beginPath(); g.moveTo(w * 0.82, h * 0.7); g.lineTo(w * 0.9, h * 0.36); g.moveTo(w * 0.85, h * 0.42); g.lineTo(w * 0.95, h * 0.45); g.stroke();
      g.lineWidth = Math.max(1, w * 0.003); g.beginPath(); g.moveTo(w * 0.94, h * 0.45); g.quadraticCurveTo(w * 1.0, h * 0.5, w * 1.05, h * 0.48); g.stroke();
      g.strokeStyle = '#231e14'; g.lineWidth = w * 0.012; g.lineCap = 'round'; g.beginPath(); g.moveTo(w * 0.66, h * 0.66); g.lineTo(w * 0.65, h * 0.56);
      g.lineWidth = w * 0.006; g.moveTo(w * 0.652, h * 0.59); g.lineTo(w * 0.62, h * 0.55); g.moveTo(w * 0.651, h * 0.575); g.lineTo(w * 0.68, h * 0.53); g.moveTo(w * 0.62, h * 0.55); g.lineTo(w * 0.6, h * 0.54); g.stroke();
      g.fillStyle = '#4a3f28'; g.beginPath(); for (const [x, y, s] of [[0.2, 0.8, 0.04], [0.78, 0.86, 0.05], [0.9, 0.76, 0.03]]) { g.moveTo(w * (x + s), h * y); g.ellipse(w * x, h * y, w * s, w * s * 0.5, 0, Math.PI, 0); } g.fill();
      motes(g, r, 40, 0, h * 0.4, w, h * 0.5, '240,220,160', w * 0.003, 0.5);
      band(g, h * 0.65, h * 0.03, w, '240,230,170', 0.25);
    },
  ],
  gotham: [
    (g, w, h, r) => {
      vgrad(g, 0, 0, w, h, ['#1c2030', '#2c3040', '#0b0c10']);
      for (const [x, a] of [[0.2, -0.32], [0.78, 0.38], [0.55, -0.12]]) {
        g.save(); g.translate(w * x, h); g.rotate(a);
        const gr = g.createLinearGradient(0, 0, 0, -h * 1.1); gr.addColorStop(0, 'rgba(245,197,24,.6)'); gr.addColorStop(0.7, 'rgba(245,197,24,.2)'); gr.addColorStop(1, 'rgba(245,197,24,0)');
        poly(g, [[-w * 0.025, 0], [w * 0.025, 0], [w * 0.14, -h * 1.1], [-w * 0.14, -h * 1.1]], gr); g.restore();
      }
      litClouds(g, r, w, h, 9, 0.03, 0.26, 'rgba(245,197,24,.12)', 'rgba(60,64,80,.55)');
      for (const [x, y] of [[0.02, 0.2], [0.98, 0.16], [0.5, 0.08]]) glow(g, w * x, h * y, w * 0.2, 'rgba(245,197,24,.35)');
      const far = new Path2D();
      for (let x = -w * 0.02; x < w;) { const bw = w * (0.05 + r() * 0.06), bh = h * (0.25 + r() * 0.3), base = h * 0.9; far.rect(x, base - bh, bw, bh); far.moveTo(x, base - bh); far.lineTo(x + bw / 2, base - bh - h * 0.08); far.lineTo(x + bw, base - bh); far.closePath(); x += bw + w * 0.01; }
      g.fillStyle = 'rgba(40,44,58,.75)'; g.fill(far);
      band(g, h * 0.7, h * 0.12, w, '90,96,120', 0.3);
    },
    (g, w, h, r) => {
      const body = new Path2D(), win = new Path2D();
      for (let x = -w * 0.02; x < w;) {
        const bw = w * (0.08 + r() * 0.1), bh = h * (0.3 + r() * 0.45), base = h * 0.98;
        body.rect(x, base - bh, bw, bh);
        body.moveTo(x, base - bh); body.lineTo(x + bw / 2, base - bh - h * (0.08 + r() * 0.1)); body.lineTo(x + bw, base - bh); body.closePath();
        for (const s of [0.15, 0.85]) { body.moveTo(x + bw * s - bw * 0.06, base - bh); body.lineTo(x + bw * s, base - bh - h * 0.05); body.lineTo(x + bw * s + bw * 0.06, base - bh); body.closePath(); }
        for (let k = 0; k < 5; k++) if (r() < 0.5) win.rect(x + bw * (0.3 + r() * 0.4), base - bh + h * (0.05 + r() * 0.3), w * 0.008, h * 0.014);
        x += bw + w * 0.008;
      }
      g.fillStyle = '#07080b'; g.fill(body); g.fillStyle = 'rgba(245,197,24,.6)'; g.fill(win);
      const lx = w * 0.62, ly = h * 0.8;
      g.fillStyle = '#040507'; g.fillRect(lx - w * 0.04, ly, w * 0.5, h * 0.03); g.fillRect(lx, ly + h * 0.03, w * 0.4, h * 0.2);
      g.beginPath(); g.moveTo(lx + w * 0.02, ly); g.quadraticCurveTo(lx + w * 0.03, ly - h * 0.05, lx + w * 0.07, ly - h * 0.065); g.lineTo(lx + w * 0.095, ly - h * 0.1); g.lineTo(lx + w * 0.1, ly - h * 0.07);
      g.quadraticCurveTo(lx + w * 0.14, ly - h * 0.06, lx + w * 0.13, ly - h * 0.03); g.lineTo(lx + w * 0.17, ly - h * 0.045); g.lineTo(lx + w * 0.15, ly); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(245,197,24,.4)'; g.lineWidth = Math.max(1, w * 0.003); g.beginPath(); g.moveTo(lx + w * 0.07, ly - h * 0.065); g.lineTo(lx + w * 0.095, ly - h * 0.1); g.moveTo(lx - w * 0.04, ly); g.lineTo(w, ly); g.stroke();
      streaks(g, r, w, h, 200, 'rgba(200,205,220,.18)', 0.1, h * 0.05, Math.max(1, w * 0.002));
      streaks(g, r, w, h, 40, 'rgba(220,225,240,.25)', 0.1, h * 0.1, Math.max(1, w * 0.003));
    },
  ],
};

// The cover's last touches over the near half: the foot band with the title, the sign and number at the top, grain.
function finish(g, game, n, w, h, r) {
  const band = h * 0.22;
  vignette(g, w, h, 0.5);
  const foot = g.createLinearGradient(0, h - band * 1.7, 0, h);
  foot.addColorStop(0, rgba(game.bg, 0)); foot.addColorStop(0.45, rgba(game.bg, 0.86)); foot.addColorStop(1, game.bg);
  g.fillStyle = foot; g.fillRect(0, h - band * 1.7, w, band * 1.7);
  const y0 = h - band * 0.98;
  g.fillStyle = rgba(game.ink, 0.22); g.fillRect(w * 0.08, y0, w * 0.84, Math.max(1, h * 0.002));
  g.fillStyle = game.accent; g.fillRect(w * 0.08, y0 - h * 0.002, w * 0.12, Math.max(2, h * 0.007));
  const lines = titleLines(game.title, 16), px0 = Math.round(h * (lines.length > 1 ? 0.06 : 0.078));
  g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  lines.forEach((l, i) => {
    let px = px0;
    g.font = `900 ${px}px ${HEAVY}`; g.letterSpacing = `${(px * 0.03).toFixed(1)}px`;
    const wd = g.measureText(l).width;
    if (wd > w * 0.84) { px = Math.floor(px * w * 0.84 / wd); g.font = `900 ${px}px ${HEAVY}`; g.letterSpacing = `${(px * 0.03).toFixed(1)}px`; }
    const y = y0 + px0 * (1.3 + i * 1.06);
    g.fillStyle = 'rgba(0,0,0,.4)'; g.fillText(l, w * 0.08, y + Math.max(1, px * 0.06));
    g.fillStyle = game.ink; g.fillText(l, w * 0.08, y);
  });
  g.letterSpacing = '0px';
  vgrad(g, 0, 0, w, h * 0.12, ['rgba(0,0,0,.42)', 'rgba(0,0,0,0)']);
  mark(g, game.mark, w * 0.105, h * 0.0575, h * 0.034, game.accent);
  g.font = `600 ${Math.round(h * 0.03)}px ${MONO}`; g.fillStyle = 'rgba(255,255,255,.85)'; g.textAlign = 'right'; g.textBaseline = 'middle';
  g.fillText(`No. ${String(n).padStart(2, '0')}`, w * 0.92, h * 0.059);
  grain(g, r, w, h, 0.06);
  g.strokeStyle = 'rgba(255,255,255,.12)'; g.lineWidth = Math.max(1, w * 0.004); g.strokeRect(w * 0.025, w * 0.025, w - w * 0.05, h - w * 0.05);
}

// One part of a cover: 0 the far half of its scene, 1 the near half and the finish. `r` carries on between them.
export const PARTS = 2;
export function paintPart(g, game, n, w, h, r, part) {
  const scene = ART[game.art] || ART.ring;
  g.save(); g.beginPath(); g.rect(0, 0, w, h); g.clip();
  scene[part](g, w, h, r, game);
  if (part === PARTS - 1) finish(g, game, n, w, h, r);
  g.restore();
}
// A whole cover, w by h, `n` its place on the shelf (1 to 20).
export function paintCover(g, game, n, w, h) {
  const r = rng(game.id);
  for (let p = 0; p < PARTS; p++) paintPart(g, game, n, w, h, r, p);
}

// The titles are set in Archivo, which the page loads from its fonts: nothing is painted until it is in (or a few
// seconds have passed, so a blocked font never holds the covers back).
let fonts = 0;
export function fontsReady() {
  if (fonts === 2) return true;
  if (fonts === 0) {
    fonts = 1;
    const f = globalThis.document?.fonts, done = () => { fonts = 2; };
    if (!f?.load) { done(); return true; }
    Promise.all([f.load('900 40px Archivo'), f.load("600 20px 'JetBrains Mono'")]).then(done, done);
    setTimeout(done, 4000);
  }
  return false;
}

// Each cover drawn once at the cover flow's size (256 by 317 css pixels, at the screen's pixel ratio up to 2), on the
// processor, a part at a time, each part finished to the last pixel in its own slice; kept for the visit.
export const COVER = { w: 256, h: 317 };
const kept = new Map();
function job(game, n) {
  let j = kept.get(game.id);
  if (!j) {
    const k = Math.min(2, globalThis.devicePixelRatio || 1), c = document.createElement('canvas');
    c.width = Math.round(COVER.w * k); c.height = Math.round(COVER.h * k);
    j = { c, g: c.getContext('2d', { willReadFrequently: true }), r: rng(game.id), n, part: 0 };
    kept.set(game.id, j);
  }
  return j;
}
function advance(j, game) {
  paintPart(j.g, game, j.n, j.c.width, j.c.height, j.r, j.part);
  j.g.getImageData(0, 0, 1, 1);
  j.part++;
}
// Paints the next part of a cover; true once the cover is whole.
export function coverStep(game, n) {
  const j = job(game, n);
  if (j.part < PARTS) advance(j, game);
  return j.part >= PARTS;
}
export function coverCanvas(game, n) {
  const j = job(game, n);
  while (j.part < PARTS) advance(j, game);
  return j.c;
}
export const coverReady = game => (kept.get(game.id)?.part ?? 0) >= PARTS;

// A small sign at the top of each spine and cover, one of a few plain shapes.
function mark(g, kind, x, y, s, colour) {
  g.save(); g.translate(x, y); g.fillStyle = colour; g.strokeStyle = colour; g.lineWidth = s * 0.14;
  const P = pts => poly(g, pts.map(([a, b]) => [a * s, b * s]), colour);
  if (kind === 'ring') { g.beginPath(); g.arc(0, 0, s * 0.4, 0, Math.PI * 2); g.stroke(); }
  else if (kind === 'hex') P([0, 1, 2, 3, 4, 5].map(k => [Math.cos(k * 1.047) * 0.45, Math.sin(k * 1.047) * 0.45]));
  else if (kind === 'chevron') { g.beginPath(); g.moveTo(-0.4 * s, 0.2 * s); g.lineTo(0, -0.2 * s); g.lineTo(0.4 * s, 0.2 * s); g.stroke(); }
  else if (kind === 'cross') { g.beginPath(); g.arc(0, 0, s * 0.3, 0, Math.PI * 2); g.moveTo(-s * 0.5, 0); g.lineTo(s * 0.5, 0); g.moveTo(0, -s * 0.5); g.lineTo(0, s * 0.5); g.stroke(); }
  else if (kind === 'square') g.fillRect(-s * 0.32, -s * 0.32, s * 0.64, s * 0.64);
  else if (kind === 'diamond') P([[0, -0.45], [0.38, 0], [0, 0.45], [-0.38, 0]]);
  else if (kind === 'drop') { g.beginPath(); g.moveTo(0, -s * 0.48); g.quadraticCurveTo(s * 0.4, s * 0.05, 0, s * 0.4); g.quadraticCurveTo(-s * 0.4, s * 0.05, 0, -s * 0.48); g.fill(); }
  else if (kind === 'ball') { g.beginPath(); g.arc(0, 0, s * 0.4, 0, Math.PI * 2); g.stroke(); P([0, 1, 2, 3, 4].map(k => [Math.cos(k * 1.2566 - 1.57) * 0.16, Math.sin(k * 1.2566 - 1.57) * 0.16])); }
  else if (kind === 'sun') { g.beginPath(); g.arc(0, 0, s * 0.4, Math.PI, 0); g.fill(); g.fillRect(-s * 0.45, s * 0.08, s * 0.9, s * 0.07); g.fillRect(-s * 0.4, s * 0.22, s * 0.8, s * 0.06); }
  else if (kind === 'tri') P([[0, -0.42], [0.42, 0.32], [-0.42, 0.32]]);
  else if (kind === 'star') P(Array.from({ length: 8 }, (_, k) => [Math.cos(k * 0.785 - 1.57) * (k % 2 ? 0.16 : 0.48), Math.sin(k * 0.785 - 1.57) * (k % 2 ? 0.16 : 0.48)]));
  else if (kind === 'bars') for (let i = 0; i < 3; i++) g.fillRect(-s * 0.4 + i * s * 0.3, -s * (0.1 + i * 0.12), s * 0.2, s * (0.4 + i * 0.12));
  else if (kind === 'flame') { g.beginPath(); g.moveTo(0, -s * 0.5); g.quadraticCurveTo(s * 0.45, 0, s * 0.2, s * 0.4); g.lineTo(-s * 0.2, s * 0.4); g.quadraticCurveTo(-s * 0.45, 0, 0, -s * 0.5); g.fill(); }
  else if (kind === 'flake') { g.beginPath(); for (let k = 0; k < 3; k++) { const a = k * 1.047; g.moveTo(Math.cos(a) * s * 0.45, Math.sin(a) * s * 0.45); g.lineTo(-Math.cos(a) * s * 0.45, -Math.sin(a) * s * 0.45); } g.stroke(); }
  else if (kind === 'disc') { g.beginPath(); g.arc(0, 0, s * 0.42, 0, Math.PI * 2); g.fill(); g.fillStyle = 'rgba(0,0,0,.45)'; g.beginPath(); g.arc(0, 0, s * 0.18, 0, Math.PI * 2); g.fill(); }
  else if (kind === 'spire') P([[0, -0.5], [0.22, 0.1], [0.4, 0.42], [-0.4, 0.42], [-0.22, 0.1]]);
  g.restore();
}

// A spine, w across and h tall: the case's plastic edges, a ring round the sign at the top, foil bands, the title
// pressed in and reading down inside an accent frame, the shelf number on a foil tab at the foot.
export function paintSpine(g, game, n, w, h) {
  const r = rng(game.id + 'spine');
  g.save(); g.beginPath(); g.rect(0, 0, w, h); g.clip();
  const side = g.createLinearGradient(0, 0, w, 0);
  side.addColorStop(0, mix(game.bg, '#000000', 0.45)); side.addColorStop(0.1, mix(game.bg, '#000000', 0.15)); side.addColorStop(0.3, game.bg);
  side.addColorStop(0.62, mix(game.bg, '#ffffff', 0.1)); side.addColorStop(0.9, mix(game.bg, '#000000', 0.2)); side.addColorStop(1, mix(game.bg, '#000000', 0.5));
  g.fillStyle = side; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(255,255,255,.14)'; g.fillRect(w * 0.08, 0, 1, h); g.fillRect(w * 0.9, 0, 1, h);
  const top = w * 1.5, foil = c => { const f = g.createLinearGradient(0, 0, w, 0); f.addColorStop(0, mix(c, '#000000', 0.3)); f.addColorStop(0.45, mix(c, '#ffffff', 0.35)); f.addColorStop(1, mix(c, '#000000', 0.25)); return f; };
  g.fillStyle = mix(game.bg, '#000000', 0.4); g.fillRect(0, 0, w, top);
  g.strokeStyle = rgba(game.accent, 0.7); g.lineWidth = Math.max(1, w * 0.05); g.beginPath(); g.arc(w / 2, top / 2, w * 0.36, 0, 7); g.stroke();
  mark(g, game.mark, w / 2, top / 2, w * 0.42, game.accent);
  g.fillStyle = foil(game.accent); g.fillRect(0, top, w, Math.max(2, w * 0.07)); g.fillRect(0, h - w * 1.25, w, Math.max(2, w * 0.07));
  const lines = titleLines(game.title, 18), room = h - top - w * 1.8, across = w * (lines.length > 1 ? 0.34 : 0.52);
  g.save(); g.translate(w / 2, top + w * 0.25 + room / 2); g.rotate(Math.PI / 2);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  lines.forEach((l, i) => {
    const px = across / 0.72;
    g.font = `900 ${px}px ${HEAVY}`; g.letterSpacing = `${(px * 0.08).toFixed(1)}px`;
    const wd = g.measureText(l).width, squeeze = Math.min(1, room * 0.92 / wd);
    g.save(); g.translate(0, lines.length > 1 ? (i - 0.5) * px * 1.05 : 0); g.scale(squeeze, 1);
    g.fillStyle = 'rgba(0,0,0,.45)'; g.fillText(l, 0, 1.5);
    g.fillStyle = game.ink; g.fillText(l, 0, 0);
    g.restore();
  });
  g.letterSpacing = '0px';
  g.restore();
  g.strokeStyle = rgba(game.accent, 0.4); g.lineWidth = Math.max(1, w * 0.035); g.strokeRect(w * 0.2, top + w * 0.25, w * 0.6, h - top - w * 1.65);
  g.fillStyle = foil(game.accent); g.fillRect(w * 0.14, h - w * 0.98, w * 0.72, w * 0.62);
  g.font = `800 ${Math.round(w * 0.38)}px ${HEAVY}`; g.fillStyle = lum(game.accent) > 0.45 ? mix(game.bg, '#000000', 0.3) : '#f6f2e8'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(String(n).padStart(2, '0'), w / 2, h - w * 0.66);
  grain(g, r, w, h, 0.05);
  g.restore();
}
