// The framed keeper kit in the keeper's corner, drawn to match the kit you unlock: the black hoodie with a purple rib
// at the collar, cuffs and hem, BEHI over the block 22 on its back (slanted, off white edged in purple, the same shape
// build_char_v3.py cuts), on a linen mat, a brass plate under it with one line.
const KIT = '#111114', RIB = '#7b2ff7', NUM = '#e6e5df', EDGE = '#7c2ef8';
// The kit's block 2 (6 by 10 units, strokes 1.7, the same rounded corners), as [x, y, r] with y up.
const ST = 1.7;
const TWO = [[0, 0, 0.5], [6, 0, 0.3], [6, ST, 0.3], [ST, ST, 0], [ST, 5 - ST / 2, 0], [6, 5 - ST / 2, 1.0], [6, 10, 1.8], [0, 10, 0.6], [0, 10 - ST, 0.3], [6 - ST, 10 - ST, 0], [6 - ST, 5 + ST / 2, 0], [0, 5 + ST / 2, 0.4]];

function twoPath(g, ox, oy, u, grow = 0) {
  // Slanted like the kit's (x + 0.1 y), y flipped for the canvas; `grow` pushes the outline out for the purple edge.
  const P = TWO, cx = 3, cy = 5;
  const pt = ([x, y]) => { const gx = x + (x - cx) * grow / 3, gy = y + (y - cy) * grow / 5; return [ox + (gx + 0.1 * gy) * u, oy - gy * u]; };
  g.beginPath();
  const n = P.length, first = pt(P[0]);
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const s = mid(pt(P[n - 1]), first);
  g.moveTo(s[0], s[1]);
  for (let i = 0; i < n; i++) {
    const a = pt(P[i]), b = pt(P[(i + 1) % n]);
    g.arcTo(a[0], a[1], b[0], b[1], P[i][2] * u);
  }
  g.closePath();
}
function number22(g, cx, top, h) {
  const u = h / 10, gap = 2.6, w = (12 + gap) * u, ox = cx - w / 2 - 0.5 * u, oy = top + h;
  for (const dx of [0, 6 + gap]) { twoPath(g, ox + dx * u, oy, u, 0.6); g.fillStyle = EDGE; g.fill(); }
  for (const dx of [0, 6 + gap]) { twoPath(g, ox + dx * u, oy, u, 0); g.fillStyle = NUM; g.fill(); }
}
// The same grain and brushing on every visit.
let seed = 22;
const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
function grain(g, w, h, a = 0.05) {
  for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(255,255,255,${rand() * a})`; g.fillRect(rand() * w, rand() * h, 1.2, 1.2); }
}

export const PLATE = 'Clean sheets only';
function brass(g, x, y, w, h, line) {
  // A brushed brass plate: bevelled edge, fine horizontal brushing, two screws, the line engraved (dark with a light lip).
  const r = 6;
  const body = g.createLinearGradient(0, y, 0, y + h);
  body.addColorStop(0, '#e2c46f'); body.addColorStop(0.45, '#c9a24b'); body.addColorStop(1, '#9c7a30');
  g.save();
  g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 8; g.shadowOffsetY = 3;
  g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = body; g.fill();
  g.restore();
  g.save(); g.beginPath(); g.roundRect(x + 4, y + 4, w - 8, h - 8, r - 2); g.clip();
  const face = g.createLinearGradient(x, 0, x + w, 0);
  face.addColorStop(0, '#c8a149'); face.addColorStop(0.5, '#e6cb7c'); face.addColorStop(1, '#bf9841');
  g.fillStyle = face; g.fillRect(x, y, w, h);
  for (let k = 0; k < 140; k++) { g.fillStyle = `rgba(${rand() < 0.5 ? '255,245,210' : '90,64,20'},${0.04 + rand() * 0.05})`; g.fillRect(x, y + rand() * h, w, 1); }
  g.restore();
  g.strokeStyle = 'rgba(255,240,200,.55)'; g.lineWidth = 1.5; g.beginPath(); g.roundRect(x + 4.5, y + 4.5, w - 9, h - 9, r - 2); g.stroke();
  for (const sx of [x + 16, x + w - 16]) {
    const sg = g.createRadialGradient(sx - 1.5, y + h / 2 - 1.5, 0.5, sx, y + h / 2, 5.5);
    sg.addColorStop(0, '#f5e3a8'); sg.addColorStop(1, '#7d5f22');
    g.fillStyle = sg; g.beginPath(); g.arc(sx, y + h / 2, 5.5, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(60,40,10,.7)'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(sx - 3.5, y + h / 2 + 2); g.lineTo(sx + 3.5, y + h / 2 - 2); g.stroke();
  }
  g.font = "700 21px 'JetBrains Mono', monospace"; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = 'rgba(255,240,200,.6)'; g.fillText(line, x + w / 2 + 0.8, y + h / 2 + 1.4);
  g.fillStyle = '#3a2a12'; g.fillText(line, x + w / 2, y + h / 2);
}
export function drawFramedKit(g, W, H, line = PLATE) {
  seed = 22;
  g.fillStyle = '#d9d5cc'; g.fillRect(0, 0, W, H); grain(g, W, H, 0.08);
  const mg = g.createRadialGradient(W / 2, H * 0.4, 60, W / 2, H * 0.45, W * 0.8); mg.addColorStop(0, 'rgba(255,255,255,.10)'); mg.addColorStop(1, 'rgba(0,0,0,.10)');
  g.fillStyle = mg; g.fillRect(0, 0, W, H);
  const cx = W / 2;
  // Cut like a shirt: the shoulder seam runs straight from the collar out to the shoulder point, the sleeve sets in
  // there and runs down to its purple cuff, the body drops from the armpit to the hem.
  const NX = 70, NY = 108, SX = 176, SY = 150, AX = 154, AY = 345, HX = 172, HY = 660;
  for (const s of [-1, 1]) {
    // The sleeve: its top as wide as the armhole, easing to the cuff, its outer edge with a soft curve.
    g.fillStyle = KIT; g.beginPath();
    g.moveTo(cx + s * (SX - 8), SY - 3); g.quadraticCurveTo(cx + s * 258, 300, cx + s * 300, 500); g.lineTo(cx + s * 220, 530); g.quadraticCurveTo(cx + s * 182, 430, cx + s * (AX - 4), AY); g.closePath(); g.fill();
    g.fillStyle = RIB; g.beginPath(); g.moveTo(cx + s * 300, 500); g.lineTo(cx + s * 308, 546); g.lineTo(cx + s * 229, 577); g.lineTo(cx + s * 220, 530); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 1.5;
    for (let k = 0; k < 9; k++) { const t = (k + 0.5) / 9; g.beginPath(); g.moveTo(cx + s * (300 + (220 - 300) * t), 500 + 30 * t); g.lineTo(cx + s * (308 + (229 - 308) * t), 546 + 31 * t); g.stroke(); }
    // A soft fold down the sleeve.
    g.strokeStyle = 'rgba(255,255,255,.05)'; g.lineWidth = 8; g.beginPath(); g.moveTo(cx + s * 205, 260); g.quadraticCurveTo(cx + s * 238, 400, cx + s * 262, 505); g.stroke();
  }
  g.fillStyle = KIT; g.beginPath();
  g.moveTo(cx - NX, NY); g.lineTo(cx - SX, SY); g.lineTo(cx - AX, AY); g.lineTo(cx - HX, HY); g.lineTo(cx + HX, HY); g.lineTo(cx + AX, AY); g.lineTo(cx + SX, SY); g.lineTo(cx + NX, NY);
  g.quadraticCurveTo(cx, 150, cx - NX, NY); g.closePath(); g.fill();
  // The seams where each sleeve is set in, faint.
  g.strokeStyle = 'rgba(255,255,255,.07)'; g.lineWidth = 2;
  for (const s of [-1, 1]) { g.beginPath(); g.moveTo(cx + s * (SX - 2), SY + 2); g.quadraticCurveTo(cx + s * (SX + 6), (SY + AY) / 2, cx + s * (AX - 1), AY); g.stroke(); }
  // The collar: a purple rib round the neck, its knit drawn in.
  g.strokeStyle = RIB; g.lineWidth = 16; g.lineCap = 'round'; g.beginPath(); g.moveTo(cx - NX + 2, NY + 2); g.quadraticCurveTo(cx, 152, cx + NX - 2, NY + 2); g.stroke();
  g.strokeStyle = 'rgba(0,0,0,.28)'; g.lineWidth = 1.5;
  for (let k = -60; k <= 60; k += 8) { const t = (k + NX) / (2 * NX), y = (1 - t) * (1 - t) * NY + 2 * (1 - t) * t * 152 + t * t * NY + 2; g.beginPath(); g.moveTo(cx + k, y - 6); g.lineTo(cx + k, y + 6); g.stroke(); }
  g.fillStyle = RIB; g.fillRect(cx - 172, 660, 344, 40);
  g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 2; for (let x = cx - 168; x < cx + 172; x += 9) { g.beginPath(); g.moveTo(x, 662); g.lineTo(x, 698); g.stroke(); }
  g.strokeStyle = 'rgba(255,255,255,.04)'; g.lineWidth = 10;
  for (const [x0, x1] of [[-110, -95], [105, 120]]) { g.beginPath(); g.moveTo(cx + x0, 330); g.quadraticCurveTo(cx + x0 - 8, 480, cx + x1, 650); g.stroke(); }
  // BEHI over a smaller 22, both slanted like the kit's.
  g.fillStyle = NUM; g.font = "800 46px 'Archivo', 'Arial Black', sans-serif"; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  g.save(); g.translate(cx, 262); g.transform(1, 0, -0.1, 1, 0, 0); g.fillText('BEHI', 0, 0); g.restore();
  number22(g, cx, 292, 150);
  grain(g, W, H, 0.02);
  brass(g, cx - 175, H - 128, 350, 62, line);
}
