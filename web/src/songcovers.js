// The covers of the piano's music books, drawn in code: one binding for all of them (cloth, a spine with an octave of keys
// on it, the title over a picture, who wrote it at the foot) and a picture of its own for each song.
import { makeRng } from './audio/pure/rng.js';
import { WORLDS } from './pure/pianolooks.js';

export const COVER = { w: 620, h: 877 };
const { w: W, h: H } = COVER, TAU = Math.PI * 2, X0 = 34, CX = 327;
const SANS = "'Archivo', 'Arial Black', sans-serif", MONO = "'JetBrains Mono', ui-monospace, monospace";
const rgba = (hex, a) => `rgba(${[1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)).join(', ')}, ${a})`;
const path = (g, pts, close) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); if (close) g.closePath(); };
const disc = (g, x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
const ring = (g, x, y, r, w) => { g.beginPath(); g.arc(x, y, r, 0, TAU); g.lineWidth = w; g.stroke(); };
function curve(g, P, close = false) {
  const at = i => (close ? P[(i + P.length) % P.length] : P[Math.max(0, Math.min(P.length - 1, i))]);
  g.beginPath(); g.moveTo(...P[0]);
  for (let i = 0; i < P.length - (close ? 0 : 1); i++) { const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)]; g.bezierCurveTo(b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6, c[0] - (d[0] - b[0]) / 6, c[1] - (d[1] - b[1]) / 6, c[0], c[1]); }
}
const sky = (g, P, y0, y1, to = P.a, k = 0.35) => { const l = g.createLinearGradient(0, y0, 0, y1); l.addColorStop(0, rgba(P.bg, 0)); l.addColorStop(1, rgba(to, k)); g.fillStyle = l; g.fillRect(X0, y0, W - X0, y1 - y0); };

const ART = {
  // A garden at night through a Persian arch, the song's own notes its stars; its name in Persian over the pool.
  'golden-dreams'(g, P, r, song) {
    const arch = (k, base = 772) => { const w = 214 - k, top = 262 + k * 0.9, sh = 446; g.beginPath(); g.moveTo(CX - w, base); g.lineTo(CX - w, sh); g.bezierCurveTo(CX - w, sh - 96, CX - w * 0.55, top + 70, CX, top); g.bezierCurveTo(CX + w * 0.55, top + 70, CX + w, sh - 96, CX + w, sh); g.lineTo(CX + w, base); g.closePath(); };
    g.strokeStyle = P.ink; arch(0); g.lineWidth = 3; g.stroke(); arch(9); g.lineWidth = 1; g.stroke(); arch(38); g.lineWidth = 1; g.stroke();
    // The border's stars, set round the arch between its two lines.
    g.fillStyle = P.a; const star = (x, y, s) => { for (const q of [0, 1]) { g.save(); g.translate(x, y); g.rotate(q * Math.PI / 4); g.fillRect(-s / 2, -s / 2, s, s); g.restore(); } };
    for (let i = 0; i < 12; i++) for (const s of [-1, 1]) { star(CX + s * 190.5, 762 - i * 27, 10); g.fillStyle = i % 2 ? P.a : P.b; }
    for (let i = 1; i < 11; i++) for (const s of [-1, 1]) { const t = i / 11, u = 1 - t, x = u * u * u * 190.5 + 3 * u * u * t * 190.5 + 3 * u * t * t * 105, y = u * u * u * 446 + 3 * u * u * t * 352 + 3 * u * t * t * 350 + t * t * t * 284; g.fillStyle = i % 2 ? P.b : P.a; star(CX + s * x, y, 10); }
    g.save(); arch(41); g.clip();
    const n = g.createLinearGradient(0, 290, 0, 780); n.addColorStop(0, P.c); n.addColorStop(0.62, P.bg); n.addColorStop(1, rgba(P.b, 0.85)); g.fillStyle = n; g.fillRect(0, 0, W, H);
    for (const k of song?.notes || []) { g.fillStyle = rgba(k[1] > 63 ? P.ink : P.a, 0.35 + k[2] * 0.6); disc(g, 158 + k[0] * 338, 640 - ((k[1] - 28) / 72) * 300, 0.7 + k[2] * 1.7); }
    g.fillStyle = P.ink; disc(g, CX + 74, 398, 27); g.fillStyle = P.c; disc(g, CX + 62, 391, 25);
    // Cypresses either side of a long pool.
    for (const [x, h] of [[182, 190], [214, 140], [440, 140], [472, 190]]) { g.fillStyle = P.c; curve(g, [[x, 690 - h], [x + 19, 690 - h * 0.42], [x + 13, 688], [x, 694], [x - 13, 688], [x - 19, 690 - h * 0.42]], true); g.fill(); g.strokeStyle = rgba(P.a, 0.55); g.lineWidth = 1; for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(x, 690 - h * 0.92 + i * h * 0.13); g.quadraticCurveTo(x + 9, 690 - h * 0.7 + i * h * 0.13, x + 5, 690 - h * 0.5 + i * h * 0.12); g.stroke(); } }
    g.fillStyle = rgba(P.c, 0.9); path(g, [[CX - 52, 690], [CX + 52, 690], [CX + 128, 780], [CX - 128, 780]], true); g.fill(); g.strokeStyle = P.a; g.lineWidth = 1.6;
    for (let i = 0; i < 8; i++) { const y = 698 + i * 9 + i * i * 0.3, w = 12 + r.next() * 20 + i * 6; g.beginPath(); g.moveTo(CX + 18 - w, y); g.lineTo(CX + 18 + w * 0.6, y); g.stroke(); }
    g.fillStyle = P.ink; g.textAlign = 'center'; g.direction = 'rtl'; g.font = "500 52px 'Noto Nastaliq Urdu', 'Times New Roman', serif"; g.fillText(song?.native || '', CX, 570); g.direction = 'ltr';
    g.restore();
  },
  // One drop, and everything that goes out from it.
  experience(g, P, r) {
    g.save(); g.beginPath(); g.rect(X0, 236, W - X0, 546); g.clip(); const y0 = 560;
    for (let i = 46; i > 0; i--) { const R = 9 + i * 9.4 + i * i * 0.09, k = i / 46; g.beginPath(); for (let a = 0; a <= 120; a++) { const t = (a / 120) * TAU, w = Math.sin(t * 3 + i * 0.32) * k * 9 + Math.sin(t * 5 - i * 0.2) * k * 5; g[a ? 'lineTo' : 'moveTo'](CX + Math.cos(t) * (R + w), y0 + Math.sin(t) * (R + w) * 0.52); } g.closePath(); g.lineWidth = i % 6 ? 1.1 : 3; g.strokeStyle = i % 6 ? rgba(P.ink, 0.75 - k * 0.45) : i % 12 ? P.a : P.b; g.stroke(); }
    g.restore(); g.strokeStyle = rgba(P.ink, 0.5); g.lineWidth = 1.2; g.beginPath(); g.moveTo(CX, 262); g.lineTo(CX, 414); g.stroke();
    g.fillStyle = P.a; g.beginPath(); g.moveTo(CX, 408); g.bezierCurveTo(CX + 6, 432, CX + 21, 446, CX + 21, 462); g.arc(CX, 462, 21, 0, Math.PI); g.bezierCurveTo(CX - 21, 446, CX - 6, 432, CX, 408); g.fill(); g.fillStyle = rgba(P.ink, 0.8); disc(g, CX - 7, 466, 4);
  },
  // A coin turning over a road through the hills.
  witcher(g, P, r) {
    const hills = [[610, 26, 0.35, P.b], [660, 34, 0.55, P.b], [716, 30, 1, P.c]];
    hills.forEach(([y, h, k, c], i) => { g.fillStyle = rgba(c, k); g.beginPath(); g.moveTo(X0, 790); for (let x = X0; x <= W; x += 8) g.lineTo(x, y - Math.sin(x / (72 - i * 12) + i * 1.9) * h - Math.sin(x / 31 + i) * h * 0.24); g.lineTo(W, 790); g.fill(); });
    g.fillStyle = P.ink; g.beginPath(); g.moveTo(250, 790); g.bezierCurveTo(330, 738, 470, 742, 440, 706); g.bezierCurveTo(424, 690, 390, 690, 398, 676); g.lineTo(403, 676); g.bezierCurveTo(398, 690, 446, 686, 462, 706); g.bezierCurveTo(500, 748, 400, 752, 366, 790); g.fill();
    for (let i = 0; i < 26; i++) { const x = 60 + r.next() * 540, y = 690 + r.next() * 60, s = 8 + r.next() * 12; if (x > 330 && x < 500) continue; g.fillStyle = rgba(P.bg, 0.8); path(g, [[x, y - s * 2], [x + s * 0.6, y], [x - s * 0.6, y]], true); g.fill(); }
    const at = t => [92 + t * 442, 600 - Math.sin(t * Math.PI * 0.92 + 0.1) * 318];
    g.setLineDash([2, 9]); g.lineCap = 'round'; g.strokeStyle = rgba(P.ink, 0.6); g.lineWidth = 2; g.beginPath(); for (let i = 0; i <= 60; i++) g[i ? 'lineTo' : 'moveTo'](...at(i / 60)); g.stroke(); g.setLineDash([]);
    for (let i = 0; i < 7; i++) { const [x, y] = at(0.05 + i * 0.155), s = [1, 0.62, 0.2, 0.5, 0.96, 0.6, 0.24][i], R = 43; g.save(); g.translate(x, y); g.rotate(-0.4 + i * 0.16); g.fillStyle = P.c; g.beginPath(); g.ellipse(5, 3, R * s, R, 0, 0, TAU); g.fill(); g.scale(s, 1); g.fillStyle = i === 4 ? P.a : P.ink; disc(g, 0, 0, R); g.strokeStyle = g.fillStyle = P.bg; ring(g, 0, 0, R - 5, 1.6);
      for (let k = 0; k < 24; k++) disc(g, Math.cos((k / 24) * TAU) * (R - 10), Math.sin((k / 24) * TAU) * (R - 10), 1.3);
      // On one side a lute, on the other a crossroads.
      if (i % 2) { g.lineWidth = 4; g.beginPath(); g.moveTo(-18, -18); g.lineTo(18, 18); g.moveTo(18, -18); g.lineTo(-18, 18); g.stroke(); } else { g.beginPath(); g.ellipse(0, 9, 12, 15, 0, 0, TAU); g.fill(); g.fillRect(-2.4, -26, 4.8, 24); g.fillRect(-6, -28, 12, 6); g.fillStyle = i === 4 ? P.a : P.ink; disc(g, 0, 8, 3.4); }
      g.restore(); }
  },
  // A dark sun with its light bent round it, and a dial that runs slower the nearer one is.
  interstellar(g, P, r) {
    const cy = 512; for (let i = 0; i < 260; i++) { g.fillStyle = rgba(P.ink, 0.2 + r.next() * 0.7); disc(g, X0 + r.next() * (W - X0), 244 + r.next() * 530, 0.5 + r.next() ** 6 * 2.4); }
    for (let i = 0; i < 60; i++) { const a = (i / 60) * TAU - Math.PI / 2, long = i % 5 ? 9 : 22; g.strokeStyle = rgba(P.ink, i % 5 ? 0.45 : 0.9); g.lineWidth = i % 5 ? 1.2 : 2.6; g.beginPath(); g.moveTo(CX + Math.cos(a) * 246, cy + Math.sin(a) * 246); g.lineTo(CX + Math.cos(a) * (246 - long), cy + Math.sin(a) * (246 - long)); g.stroke(); }
    const halo = g.createRadialGradient(CX, cy, 84, CX, cy, 190); halo.addColorStop(0, rgba(P.a, 0.85)); halo.addColorStop(0.35, rgba(P.a, 0.24)); halo.addColorStop(1, rgba(P.a, 0)); g.fillStyle = halo; disc(g, CX, cy, 190);
    const band = front => { for (let i = 0; i < 26; i++) { const R = 118 + i * 3.5; g.strokeStyle = rgba(i % 4 === 1 ? P.b : i % 3 ? P.ink : P.a, 0.95 - i * 0.026); g.lineWidth = 1.7; g.beginPath(); g.ellipse(CX, cy + 4, R, R * 0.13, -0.09, front ? 0 : Math.PI, front ? Math.PI : TAU); g.stroke(); } };
    band(false); g.fillStyle = P.c; disc(g, CX, cy, 92); g.strokeStyle = P.ink; for (let i = 0; i < 7; i++) { g.globalAlpha = 1 - i * 0.13; ring(g, CX, cy, 95 + i * 3.6, 1.8); } g.globalAlpha = 1; band(true);
    // Someone small, a long way out.
    g.strokeStyle = P.b; ring(g, 508, 330, 11, 3); g.fillStyle = P.b; for (let i = 0; i < 6; i++) disc(g, 508 + Math.cos(i * TAU / 6) * 11, 330 + Math.sin(i * TAU / 6) * 11, 3.2); g.lineWidth = 1.4; g.beginPath(); g.moveTo(497, 330); g.lineTo(519, 330); g.stroke();
  },
  // The steps of a slow dance, as the old lesson sheets drew them, until one pair of feet walks off.
  careless(g, P) {
    g.strokeStyle = rgba(P.ink, 0.16); g.lineWidth = 1; for (let i = -14; i < 30; i++) { g.beginPath(); g.moveTo(X0 + i * 44, 246); g.lineTo(X0 + i * 44 + 264, 774); g.stroke(); g.beginPath(); g.moveTo(X0 + i * 44 + 264, 246); g.lineTo(X0 + i * 44, 774); g.stroke(); }
    const shoe = (x, y, a, left, c, line) => { g.save(); g.translate(x, y); g.rotate(a); g.scale(left ? -1.12 : 1.12, 1.12); g.beginPath(); g.moveTo(-10, 6); g.bezierCurveTo(-19, -12, -19, -44, -3, -51); g.bezierCurveTo(15, -56, 20, -30, 13, -12); g.bezierCurveTo(11, -4, 10, 2, 9, 6); g.closePath(); g.moveTo(-10, 12); g.lineTo(9, 12); g.bezierCurveTo(12, 24, 9, 36, 0, 36); g.bezierCurveTo(-10, 36, -13, 24, -10, 12); g.closePath(); if (line) { g.lineWidth = 2.6; g.strokeStyle = c; g.fillStyle = P.bg; g.fill(); g.stroke(); } else { g.fillStyle = c; g.fill(); } g.restore(); };
    const arrow = (x0, y0, x1, y1, bow) => { const mx = (x0 + x1) / 2 + bow, my = (y0 + y1) / 2 - Math.abs(bow) * 0.4, a = Math.atan2(y1 - my, x1 - mx); g.setLineDash([8, 7]); g.lineWidth = 2; g.strokeStyle = g.fillStyle = rgba(P.ink, 0.7); g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(mx, my, x1, y1); g.stroke(); g.setLineDash([]); path(g, [[x1, y1], [x1 - Math.cos(a - 0.42) * 13, y1 - Math.sin(a - 0.42) * 13], [x1 - Math.cos(a + 0.42) * 13, y1 - Math.sin(a + 0.42) * 13]], true); g.fill(); };
    const num = (n, x, y) => { g.fillStyle = P.ink; g.font = `900 21px ${SANS}`; g.textAlign = 'center'; g.fillText(n, x, y); };
    shoe(120, 700, 0.1, true, P.a); shoe(168, 706, 0.04, false, P.a); shoe(132, 588, Math.PI, true, P.b, true); shoe(180, 584, Math.PI + 0.1, false, P.b, true); num('1', 84, 712);
    arrow(196, 660, 252, 606, 26); shoe(262, 570, 0.5, true, P.a); shoe(306, 604, 0.55, false, P.a); shoe(330, 494, Math.PI + 0.55, true, P.b, true); shoe(372, 526, Math.PI + 0.6, false, P.b, true); num('2', 226, 548);
    arrow(300, 486, 280, 420, -34); shoe(212, 382, -0.35, true, P.a); shoe(260, 368, -0.3, false, P.a); num('3', 170, 398);
    // The other pair has turned away.
    arrow(420, 520, 474, 452, 30); shoe(470, 410, 0.7, true, P.b, true); shoe(518, 436, 0.62, false, P.b, true); shoe(548, 318, 0.62, true, P.b, true); shoe(596, 346, 0.55, false, P.b, true); num('4', 428, 402);
  },
  // Rowing out at night with a lamp, looking.
  wheresmylove(g, P, r) {
    const y0 = 560; sky(g, P, 240, y0, P.b, 0.55);
    for (let x = X0; x < W; x += 9) { const h = 26 + 40 * Math.abs(Math.sin(x / 57)) + r.next() * 30; g.fillStyle = P.c; path(g, [[x - 9, y0], [x, y0 - h], [x + 9, y0]], true); g.fill(); g.fillStyle = rgba(P.c, 0.5); path(g, [[x - 8, y0], [x, y0 + h * 0.62], [x + 8, y0]], true); g.fill(); }
    g.fillStyle = P.ink; disc(g, 470, 352, 34); g.lineCap = 'round';
    for (let i = 0; i < 44; i++) { const y = y0 + 12 + i * 4.8, w = 6 + r.next() * (22 + i * 1.1); g.strokeStyle = rgba(P.ink, 0.65 - i * 0.012); g.lineWidth = 2; g.beginPath(); g.moveTo(470 - w + r.next() * 10, y); g.lineTo(470 + w, y); g.stroke(); }
    const l = g.createRadialGradient(252, 566, 4, 252, 566, 170); l.addColorStop(0, rgba(P.a, 0.95)); l.addColorStop(0.16, rgba(P.a, 0.4)); l.addColorStop(1, rgba(P.a, 0)); g.fillStyle = l; disc(g, 252, 566, 170);
    for (let i = 0; i < 22; i++) { const y = 676 + i * 4.6, w = 8 + r.next() * 40; g.strokeStyle = rgba(P.a, 0.8 - i * 0.03); g.lineWidth = 2.2; g.beginPath(); g.moveTo(250 - w, y); g.lineTo(250 + w * 0.8, y); g.stroke(); }
    // The boat, one figure in a hood, the lamp on its pole.
    g.fillStyle = P.bg; g.strokeStyle = P.ink; g.lineWidth = 2.4; g.beginPath(); g.moveTo(148, 634); g.quadraticCurveTo(230, 660, 346, 626); g.quadraticCurveTo(326, 674, 288, 678); g.lineTo(196, 678); g.quadraticCurveTo(164, 670, 148, 634); g.fill(); g.stroke(); g.lineWidth = 1.2; g.beginPath(); g.moveTo(160, 648); g.quadraticCurveTo(238, 674, 334, 642); g.stroke();
    g.fillStyle = P.ink; curve(g, [[214, 648], [204, 606], [216, 584], [232, 596], [240, 648]], true); g.fill(); g.lineWidth = 3; g.beginPath(); g.moveTo(252, 652); g.lineTo(252, 566); g.stroke(); g.fillStyle = P.a; g.fillRect(244, 556, 16, 22); g.lineWidth = 1.8; g.strokeRect(244, 556, 16, 22); g.beginPath(); g.moveTo(224, 622); g.lineTo(118, 668); g.stroke();
  },
  // A maze with no way to its middle, where a small fish goes round.
  mind(g, P, r) {
    const cy = 516, rings = 8, cells = 28, r0 = 66, d = 21.5, open = new Set(), seen = new Set(['0,0']), stack = [[0, 0]], key = (a, b) => [a.join(), b.join()].sort().join('|');
    while (stack.length) { const [i, j] = stack.at(-1), to = [[i + 1, j], [i - 1, j], [i, (j + 1) % cells], [i, (j + cells - 1) % cells]].filter(([a, b]) => a >= 0 && a < rings && !seen.has(`${a},${b}`)); if (!to.length) { stack.pop(); continue; } const n = to[Math.floor(r.next() * to.length)]; seen.add(n.join()); open.add(key([i, j], n)); stack.push(n); }
    g.lineCap = 'round'; g.lineWidth = 5; const ang = j => (j / cells) * TAU;
    for (let i = 0; i <= rings; i++) for (let j = 0; j < cells; j++) { if (i && i < rings && open.has(key([i - 1, j], [i, j]))) continue; if (i === rings && j === 20) continue; g.strokeStyle = i === rings ? P.ink : i % 3 === 1 ? P.a : rgba(P.ink, 0.9); g.beginPath(); g.arc(CX, cy, r0 + i * d, ang(j), ang(j + 1)); g.stroke(); }
    g.strokeStyle = P.ink; for (let i = 0; i < rings; i++) for (let j = 0; j < cells; j++) { if (open.has(key([i, j], [i, (j + 1) % cells]))) continue; const a = ang(j + 1); g.beginPath(); g.moveTo(CX + Math.cos(a) * (r0 + i * d), cy + Math.sin(a) * (r0 + i * d)); g.lineTo(CX + Math.cos(a) * (r0 + (i + 1) * d), cy + Math.sin(a) * (r0 + (i + 1) * d)); g.stroke(); }
    g.strokeStyle = rgba(P.b, 0.9); for (const [k, q] of [[46, 0.4], [36, 2.1]]) { g.lineWidth = 2; g.beginPath(); g.arc(CX, cy, k, q, q + 4.4); g.stroke(); }
    g.save(); g.translate(CX, cy); g.rotate(-0.5); g.fillStyle = P.b; g.beginPath(); g.moveTo(-15, 0); g.quadraticCurveTo(6, -19, 26, 0); g.quadraticCurveTo(6, 19, -15, 0); g.lineTo(-31, -13); g.quadraticCurveTo(-25, 0, -31, 13); g.closePath(); g.fill(); g.fillStyle = P.bg; disc(g, 14, -3, 2.6); g.strokeStyle = P.bg; g.lineWidth = 1.6; for (const x of [-4, 2, 8]) { g.beginPath(); g.arc(x - 7, 0, 9, -0.8, 0.8); g.stroke(); } g.restore();
  },
  // The moon on the water, poplars on the bank.
  'clair-de-lune'(g, P, r) {
    const y0 = 604; sky(g, P, 236, y0, P.b, 0.5); const l = g.createRadialGradient(CX + 40, 410, 60, CX + 40, 410, 250); l.addColorStop(0, rgba(P.ink, 0.4)); l.addColorStop(1, rgba(P.ink, 0)); g.fillStyle = l; g.fillRect(X0, 236, W - X0, 370); g.fillStyle = P.ink; disc(g, CX + 40, 410, 104);
    g.strokeStyle = rgba(P.b, 0.35); g.lineWidth = 1.4; for (const [x, y, q] of [[336, 386, 24], [402, 366, 15], [390, 438, 30], [330, 448, 12]]) for (let i = 1; i < 4; i++) ring(g, x, y, (q * i) / 3, 1.1);
    g.fillStyle = rgba(P.bg, 0.9); for (const [x, y, w, h] of [[250, 452, 260, 9], [204, 470, 210, 6], [330, 360, 230, 6], [390, 374, 170, 4]]) { g.beginPath(); g.roundRect(x, y, w, h, h / 2); g.fill(); }
    g.fillStyle = P.c; g.fillRect(X0, y0, W - X0, 180);
    for (let i = 0; i < 38; i++) { const y = y0 + 5 + i * 4.5, w = 8 + i * 2.6; for (let k = 0; k < 4; k++) { const x = CX + 40 + (r.next() - 0.5) * 2 * w, s = 5 + r.next() * w * 0.4; g.strokeStyle = rgba(k % 3 ? P.ink : P.a, 0.95 - i * 0.012); g.lineWidth = 2.1; g.beginPath(); g.moveTo(x - s, y); g.lineTo(x + s, y); g.stroke(); } }
    for (const [x, h, w] of [[86, 318, 22], [126, 256, 19], [160, 190, 15]]) { for (let s = 1; s >= -0.45; s -= 1.45) { g.fillStyle = s > 0 ? P.c : rgba(P.bg, 0.75); g.beginPath(); g.moveTo(x, y0 - h * s); for (let i = 0; i <= 14; i++) g.lineTo(x + Math.sin((i / 14) * Math.PI * 0.94) * w * (0.8 + r.next() * 0.4) + 1, y0 - h * s * (1 - i / 14)); for (let i = 14; i >= 0; i--) g.lineTo(x - Math.sin((i / 14) * Math.PI * 0.94) * w * (0.8 + r.next() * 0.4) - 1, y0 - h * s * (1 - i / 14)); g.closePath(); g.fill(); } }
    g.fillStyle = P.c; g.beginPath(); g.moveTo(X0, y0 - 14); g.quadraticCurveTo(150, y0 - 16, 226, y0 + 2); g.lineTo(X0, y0 + 6); g.fill();
  },
  // A letter, sealed, with a sprig laid under it.
  'fur-elise'(g, P, r) {
    const leaf = (x, y, a, s, c) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = c; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(s * 0.42, -s * 0.5, 0, -s); g.quadraticCurveTo(-s * 0.42, -s * 0.5, 0, 0); g.fill(); g.strokeStyle = rgba(P.bg, 0.6); g.lineWidth = 1.2; g.beginPath(); g.moveTo(0, -4); g.lineTo(0, -s + 6); g.stroke(); g.restore(); };
    g.strokeStyle = P.b; g.lineWidth = 4; g.lineCap = 'round'; const stem = t => [150 + t * 360, 700 - t * 400 - Math.sin(t * Math.PI) * 26]; curve(g, [0, 0.2, 0.4, 0.6, 0.8, 1].map(stem)); g.stroke();
    for (let i = 0; i < 9; i++) { const [x, y] = stem(0.02 + i * 0.118); leaf(x, y, i % 2 ? -0.55 : 1.9, 66 - i * 2.4, i % 3 ? P.b : rgba(P.b, 0.65)); }
    const [bx, by] = stem(1); for (let k = 0; k < 3; k++) for (let i = 0; i < 6 - k; i++) { const a = (i / (6 - k)) * TAU + k * 0.6, R = 23 - k * 8; g.fillStyle = k % 2 ? rgba(P.ink, 0.92) : P.a; g.beginPath(); g.ellipse(bx + Math.cos(a) * R, by + Math.sin(a) * R, 20 - k * 4, 15 - k * 3, a, 0, TAU); g.fill(); } g.fillStyle = P.c; disc(g, bx, by, 6);
    g.save(); g.translate(CX, 556); g.rotate(-0.1); g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 26; g.shadowOffsetY = 12; g.fillStyle = P.ink; g.fillRect(-212, -132, 424, 264); g.shadowColor = 'transparent';
    g.strokeStyle = rgba(P.bg, 0.32); g.lineWidth = 1.6; path(g, [[-212, 132], [-34, 12], [34, 12], [212, 132]]); g.stroke(); g.fillStyle = rgba(P.bg, 0.07); path(g, [[-212, -132], [0, 42], [212, -132]], true); g.fill(); g.stroke();
    g.fillStyle = P.bg; g.textAlign = 'center'; g.font = "76px 'Allura', 'Segoe Script', cursive"; g.fillText('Elise', 116, 104); g.fillRect(52, 116, 130, 1.4);
    g.fillStyle = P.a; g.beginPath(); for (let i = 0; i <= 40; i++) { const a = (i / 40) * TAU, R = 37 + Math.sin(a * 5) * 2.4 + Math.sin(a * 3 + 1) * 2.6; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * R, 40 + Math.sin(a) * R); } g.fill(); g.strokeStyle = rgba(P.bg, 0.55); ring(g, 0, 40, 26, 2); g.fillStyle = rgba(P.bg, 0.75); g.font = `700 32px Georgia, serif`; g.fillText('B', 0, 51); g.restore();
  },
  // A hat, stitch by stitch.
  beanie(g, P, r) {
    const cy = 690, hat = () => { g.beginPath(); g.moveTo(CX - 186, cy); g.bezierCurveTo(CX - 200, 470, CX - 110, 366, CX, 366); g.bezierCurveTo(CX + 110, 366, CX + 200, 470, CX + 186, cy); g.closePath(); };
    for (let i = 0; i < 190; i++) { const a = r.next() * TAU, R = 20 + r.next() * 40; g.strokeStyle = i % 3 ? P.a : P.ink; g.lineWidth = 2.4; g.lineCap = 'round'; g.beginPath(); g.moveTo(CX + Math.cos(a) * 8, 340 + Math.sin(a) * 8); g.lineTo(CX + Math.cos(a) * R, 340 + Math.sin(a) * R); g.stroke(); }
    g.save(); hat(); g.fillStyle = P.b; g.fill(); g.clip();
    for (let row = 0; row < 24; row++) { const y = cy - 74 - row * 15.5, k = row / 24, sq = Math.cos(k * 1.25), n = 19; for (let j = -n; j <= n; j++) { const x = CX + j * 11 * sq, c = row % 8 === 3 || row % 8 === 5 ? P.a : row % 8 === 4 ? (Math.abs(j) % 4 < 2 ? P.ink : P.a) : P.ink; g.strokeStyle = rgba(c, row % 8 > 2 && row % 8 < 6 ? 0.95 : 0.34); g.lineWidth = 3.4 * sq; g.beginPath(); g.moveTo(x - 4.6 * sq, y - 8); g.lineTo(x, y + 5); g.lineTo(x + 4.6 * sq, y - 8); g.stroke(); } }
    g.restore(); g.fillStyle = P.c; g.beginPath(); g.roundRect(CX - 200, cy - 74, 400, 88, 18); g.fill(); g.lineCap = 'butt'; for (let j = -18; j <= 18; j++) { g.strokeStyle = rgba(P.ink, 0.5); g.lineWidth = 4.6; g.beginPath(); g.moveTo(CX + j * 10.8, cy - 68); g.quadraticCurveTo(CX + j * 11.1, cy - 30, CX + j * 10.8, cy + 8); g.stroke(); }
    g.fillStyle = P.a; g.fillRect(CX + 92, cy - 52, 50, 42); g.strokeStyle = P.bg; g.lineWidth = 1.6; g.setLineDash([4, 3]); g.strokeRect(CX + 96, cy - 48, 42, 34); g.setLineDash([]); g.fillStyle = P.bg; for (const [x, y] of [[108, -36], [126, -36]]) disc(g, CX + x, cy + y, 2.6); g.lineWidth = 2; g.beginPath(); g.arc(CX + 117, cy - 32, 8, 0.3, Math.PI - 0.3); g.stroke();
  },
  // A rope pulled from both sides, down to its last threads.
  apologize(g, P, r) {
    g.save(); g.beginPath(); g.rect(X0, 236, W - X0, 550); g.clip(); g.translate(CX, 510); g.rotate(-1.22); g.translate(-CX, -492);
    const strand = (x0, y0, y1, w, tw) => { const n = Math.round((y1 - y0) / tw); g.fillStyle = P.ink; g.fillRect(x0 - w / 2 + 3, y0, w - 6, y1 - y0); for (let i = 0; i < n; i++) { const y = y0 + i * tw; g.fillStyle = i % 3 === 1 ? P.a : P.ink; g.beginPath(); g.moveTo(x0 - w / 2, y + tw * 0.9); g.bezierCurveTo(x0 - w / 2 - 5, y + tw * 0.2, x0 + w * 0.1, y + tw * 0.35, x0 + w / 2, y - tw * 0.55); g.bezierCurveTo(x0 + w / 2 + 6, y + tw * 0.2, x0, y + tw * 0.9, x0 - w / 2, y + tw * 0.9); g.fill(); g.strokeStyle = P.bg; g.lineWidth = 2.2; g.stroke(); g.lineWidth = 0.9; g.strokeStyle = rgba(P.bg, 0.5); for (const q of [0.3, 0.6]) { g.beginPath(); g.moveTo(x0 - w * 0.4, y + tw * (0.75 - q * 0.3)); g.quadraticCurveTo(x0, y + tw * (0.7 - q), x0 + w * 0.42, y - tw * (q - 0.15)); g.stroke(); } } };
    strand(CX, 28, 418, 58, 26); strand(CX, 566, 956, 58, 26);
    g.lineCap = 'round'; for (let i = 0; i < 40; i++) { const x = CX - 26 + r.next() * 52, up = i % 2, y = up ? 410 : 574, d = up ? 1 : -1, l = 26 + r.next() * 58, sw = (x - CX) * (1.1 + r.next()) + (r.next() - 0.5) * 34; g.strokeStyle = i % 4 ? P.ink : P.a; g.lineWidth = 2 + r.next() * 2; g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x, y + d * l * 0.5, x + sw * 0.5, y + d * l * 0.7, x + sw, y + d * l); g.stroke(); }
    for (const [x, c] of [[-6, P.a], [4, P.ink], [9, P.b]]) { g.strokeStyle = c; g.lineWidth = 2.6; g.beginPath(); g.moveTo(CX + x, 408); g.bezierCurveTo(CX + x * 2.4, 460, CX - x * 1.8, 520, CX + x, 580); g.stroke(); }
    g.restore();
  },
  // Morning through a tall window, crossing an empty room.
  daylight(g, P, r) {
    const floor = 640; g.fillStyle = rgba(P.b, 0.22); g.fillRect(X0, 236, W - X0, floor - 236); g.fillStyle = rgba(P.c, 0.95); g.fillRect(X0, floor, W - X0, 146); g.strokeStyle = rgba(P.ink, 0.28); g.lineWidth = 1; for (let i = -10; i < 26; i++) { g.beginPath(); g.moveTo(CX + (i - 8) * 26, floor); g.lineTo(CX + (i - 8) * 78, 786); g.stroke(); }
    // The window, and its light laid over the floor and up the far wall.
    const panes = (map, c, k) => { for (let i = 0; i < 3; i++) for (let j = 0; j < 5; j++) { const u0 = i / 3 + 0.018, u1 = (i + 1) / 3 - 0.018, v0 = j / 5 + 0.012, v1 = (j + 1) / 5 - 0.012; g.fillStyle = rgba(c, k * (1 - j * 0.05)); path(g, [map(u0, v0), map(u1, v0), map(u1, v1), map(u0, v1)], true); g.fill(); } };
    g.fillStyle = P.c; g.fillRect(70, 262, 156, 330); panes((u, v) => [78 + u * 140, 270 + v * 314], P.ink, 1);
    g.save(); g.globalCompositeOperation = 'screen'; for (let i = 0; i < 3; i++) { const l = g.createLinearGradient(200, 300, 560, 700); l.addColorStop(0, rgba(P.ink, 0.2)); l.addColorStop(1, rgba(P.a, 0.02)); g.fillStyle = l; path(g, [[82 + i * 46, 270], [120 + i * 46, 270], [476 + i * 52, 700], [404 + i * 52, 700]], true); g.fill(); } g.restore();
    panes((u, v) => [300 + u * 206 + v * 92, floor + 8 + v * 122], P.a, 0.92); panes((u, v) => [446 + u * 120, 372 + v * 268 + u * 34], P.a, 0.5);
    for (let i = 0; i < 90; i++) { const t = r.next(), x = 150 + t * 320 + r.next() * 90, y = 310 + t * 330 + (r.next() - 0.5) * 120; g.fillStyle = rgba(P.ink, 0.25 + r.next() * 0.6); disc(g, x, y, 0.7 + r.next() * 1.8); }
    // One chair, facing it.
    g.strokeStyle = P.ink; g.lineWidth = 5; g.lineCap = 'round'; for (const [a, b, c, d] of [[300, 566, 292, 674], [352, 572, 360, 684], [276, 600, 268, 690], [330, 606, 334, 704], [352, 572, 360, 466], [330, 606, 340, 490]]) { g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); } g.fillStyle = P.b; path(g, [[272, 598], [300, 566], [356, 572], [334, 608]], true); g.fill(); g.lineWidth = 3; g.stroke(); for (const q of [0, 1, 2]) { g.beginPath(); g.moveTo(341 - q, 498 + q * 26); g.lineTo(359 - q, 474 + q * 26); g.stroke(); }
  },
  // Ten stones, one on another.
  idea10(g, P, r) {
    let y = 752; g.fillStyle = rgba(P.c, 0.9); g.beginPath(); g.ellipse(CX + 26, 760, 196, 16, 0, 0, TAU); g.fill();
    for (let i = 0; i < 10; i++) { const w = 138 - i * 10.4 + (i % 2 ? -12 : 10), h = 33 - i * 1.5, x = CX + Math.sin(i * 1.9) * (15 - i), c = [P.ink, P.a, P.ink, P.b, P.ink, P.ink, P.a, P.ink, P.b, P.ink][i]; y -= h * 0.96; const pts = Array.from({ length: 12 }, (_, k) => { const a = (k / 12) * TAU, q = 1 + (r.next() - 0.5) * 0.07; return [x + Math.cos(a) * w * q, y + Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** 0.8 * h * 0.76 * q]; });
      curve(g, pts, true); g.fillStyle = c; g.fill(); g.save(); g.clip(); g.strokeStyle = rgba(P.bg, 0.5); g.lineWidth = 1.4; for (let k = 0; k < 26; k++) { const u = x + w * (0.1 + k * 0.035); g.beginPath(); g.moveTo(u, y + h); g.quadraticCurveTo(u + 12, y, u - 4 + k * 0.6, y - h * (0.1 + 0.5 * r.next())); g.stroke(); } if (i % 3 === 0) { g.strokeStyle = rgba(P.bg, 0.8); g.lineWidth = 3; g.beginPath(); g.moveTo(x - w, y - h * 0.1); g.quadraticCurveTo(x, y + h * 0.3, x + w, y - h * 0.2); g.stroke(); } g.restore(); y -= h * 0.5; }
  },
  // Twenty-two birds on five wires: a tune, for as long as they sit.
  idea22(g, P, r) {
    const wire = (l, x) => 372 + l * 58 + Math.sin(((x - X0) / (W - X0)) * Math.PI) * 26 - x * 0.05; sky(g, P, 236, 780, P.b, 0.3);
    g.strokeStyle = P.ink; g.lineWidth = 2; for (let l = 0; l < 5; l++) { g.beginPath(); for (let x = X0; x <= W; x += 12) g[x === X0 ? 'moveTo' : 'lineTo'](x, wire(l, x)); g.stroke(); }
    g.fillStyle = P.c; g.fillRect(70, 300, 15, 486); g.fillRect(40, 348, 78, 9); g.fillRect(40, 578, 78, 9); g.fillStyle = P.b; for (let l = 0; l < 5; l++) disc(g, 77, wire(l, 77), 7);
    const bird = (x, y, s, c, left) => { g.save(); g.translate(x, y); g.scale(left ? -s : s, s); g.fillStyle = c; g.beginPath(); g.moveTo(-13, 5); g.bezierCurveTo(-10, -9, 0, -17, 7, -17); g.bezierCurveTo(12, -21, 19, -17, 18, -11); g.lineTo(24, -9); g.lineTo(17, -7); g.bezierCurveTo(16, 0, 8, 4, 0, 4); g.lineTo(-27, 15); g.closePath(); g.fill(); g.strokeStyle = P.bg; g.lineWidth = 1.4; g.beginPath(); g.moveTo(-12, 3); g.quadraticCurveTo(-2, -2, 4, -9); g.stroke(); g.restore(); };
    const sat = [[0, 0.24], [2, 0.2], [4, 0.27], [1, 0.33], [3, 0.36], [0, 0.42], [2, 0.44], [4, 0.47], [1, 0.52], [3, 0.55], [0, 0.6], [2, 0.63], [4, 0.66], [1, 0.71], [3, 0.74], [2, 0.81], [4, 0.85], [0, 0.88]]; sat.forEach(([l, u], i) => { const x = X0 + u * (W - X0); bird(x, wire(l, x) - 5, 1.1, i % 5 === 2 ? P.a : P.ink, i % 3 === 0); });
    for (const [x, y, s] of [[430, 290, 1], [486, 268, 0.85], [530, 300, 0.7], [380, 316, 0.8]]) { g.strokeStyle = P.a; g.lineWidth = 4 * s; g.lineCap = 'round'; g.beginPath(); g.moveTo(x - 26 * s, y - 9 * s); g.quadraticCurveTo(x - 9 * s, y - 15 * s, x, y); g.quadraticCurveTo(x + 9 * s, y - 15 * s, x + 26 * s, y - 9 * s); g.stroke(); }
  },
  // One sheet of paper, folded and let go.
  idea1(g, P) {
    const at = [[X0 - 10, 706], [120, 712], [236, 672], [330, 590], [356, 478], [286, 420], [208, 470], [236, 566], [340, 584], [430, 500], [472, 420]]; g.strokeStyle = P.ink; g.lineWidth = 3; g.lineCap = 'round'; g.setLineDash([14, 11]); curve(g, at); g.stroke(); g.setLineDash([]);
    g.save(); g.translate(500, 368); g.rotate(-0.42); g.fillStyle = P.ink; path(g, [[92, -30], [-78, -52], [-34, -4]], true); g.fill(); g.fillStyle = P.a; path(g, [[92, -30], [-34, -4], [-44, 46]], true); g.fill(); g.fillStyle = P.b; path(g, [[92, -30], [-44, 46], [-14, 12]], true); g.fill(); g.fillStyle = rgba(P.ink, 0.82); path(g, [[92, -30], [-14, 12], [22, 52]], true); g.fill(); g.restore();
    g.strokeStyle = rgba(P.ink, 0.3); g.lineWidth = 1.2; for (let i = 0; i < 7; i++) { const y = 734 + i * 7; g.beginPath(); g.moveTo(X0 + 20 + i * 30, y); g.lineTo(W - 30 - i * 44, y); g.stroke(); }
    g.fillStyle = rgba(P.b, 0.9); for (const [x, y, w] of [[96, 372, 120], [150, 392, 150], [430, 618, 130], [398, 636, 110]]) { g.beginPath(); g.roundRect(x, y, w, 11, 6); g.fill(); }
  },
  // Seven flames, and the one light they make together.
  seven(g, P, r) {
    const cy = 440, N = 7, at = (i, R, q = 0) => [CX + Math.cos(-Math.PI / 2 + ((i + q) / N) * TAU) * R, cy + Math.sin(-Math.PI / 2 + ((i + q) / N) * TAU) * R];
    const l = g.createRadialGradient(CX, cy, 6, CX, cy, 300); l.addColorStop(0, rgba(P.ink, 0.95)); l.addColorStop(0.16, rgba(P.a, 0.55)); l.addColorStop(1, rgba(P.a, 0)); g.fillStyle = l; g.fillRect(X0, 236, W - X0, 540);
    for (let i = 0; i < N; i++) { g.fillStyle = rgba(P.ink, 0.13); path(g, [[CX, cy], at(i, 520, -0.12), at(i, 520, 0.12)], true); g.fill(); g.fillStyle = rgba(P.ink, 0.2); path(g, [[CX, cy], at(i, 430, -0.045), at(i, 430, 0.045)], true); g.fill(); }
    // The star the seven draw, in one line.
    g.strokeStyle = P.ink; g.lineWidth = 3; path(g, Array.from({ length: N }, (_, k) => at((k * 3) % N, 156)), true); g.stroke(); g.lineWidth = 1.2; ring(g, CX, cy, 156, 1.4); ring(g, CX, cy, 170, 3); for (let i = 0; i < 84; i++) { const a = (i / 84) * TAU; g.fillStyle = i % 12 ? rgba(P.ink, 0.6) : P.a; disc(g, CX + Math.cos(a - Math.PI / 2) * 180, cy + Math.sin(a - Math.PI / 2) * 180, i % 12 ? 1.4 : 4); }
    g.fillStyle = P.ink; disc(g, CX, cy, 25); g.fillStyle = P.bg; disc(g, CX, cy, 17); g.fillStyle = P.a; disc(g, CX, cy, 9);
    // The candles, the tallest in the middle.
    for (let i = 0; i < N; i++) { const x = CX + (i - 3) * 70, h = 104 - Math.abs(i - 3) * 19 + r.next() * 8, y = 776; g.fillStyle = P.ink; g.fillRect(x - 15, y - h, 30, h); g.fillStyle = rgba(P.bg, 0.24); g.fillRect(x + 4, y - h, 11, h); g.fillStyle = P.ink; g.beginPath(); g.ellipse(x, y - h, 15, 4.5, 0, 0, TAU); g.fill(); for (const [q, d] of [[-10, 24], [7, 38]]) { g.beginPath(); g.roundRect(x + q - 3.5, y - h, 7, d, 4); g.fill(); }
      g.strokeStyle = P.bg; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y - h); g.lineTo(x + 1, y - h - 11); g.stroke(); const f = g.createRadialGradient(x, y - h - 24, 2, x, y - h - 24, 42); f.addColorStop(0, rgba(P.b, 0.75)); f.addColorStop(1, rgba(P.b, 0)); g.fillStyle = f; disc(g, x, y - h - 24, 42);
      g.fillStyle = P.b; g.beginPath(); g.moveTo(x, y - h - 52); g.bezierCurveTo(x + 4, y - h - 36, x + 12, y - h - 28, x + 10, y - h - 16); g.arc(x, y - h - 16, 10, 0, Math.PI); g.bezierCurveTo(x - 12, y - h - 28, x - 4, y - h - 36, x, y - h - 52); g.fill(); g.fillStyle = P.ink; g.beginPath(); g.ellipse(x, y - h - 14, 4.4, 9, 0, 0, TAU); g.fill(); }
  },
  // A telephone off the hook, its cord all over the page.
  hotline(g, P) {
    const coil = [[182, 420], [96, 520], [120, 660], [240, 742], [420, 752], [560, 690], [576, 560], [500, 470], [446, 392]]; g.strokeStyle = P.b; g.lineWidth = 5; g.lineCap = 'round'; g.lineJoin = 'round'; const spine = []; for (let i = 0; i < coil.length - 1; i++) { const p = k => coil[Math.max(0, Math.min(coil.length - 1, k))], [a, b, c, d] = [p(i - 1), p(i), p(i + 1), p(i + 2)]; for (let k = 0; k < 60; k++) { const t = k / 60, q = j => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3); spine.push([q(0), q(1)]); } }
    let far = 0; g.beginPath(); spine.forEach(([x, y], i) => { const n = spine[Math.min(spine.length - 1, i + 1)], m = spine[Math.max(0, i - 1)], a = Math.atan2(n[1] - m[1], n[0] - m[0]); far += Math.hypot(x - m[0], y - m[1]); const w = (far / 15) * TAU, R = 13; g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * Math.cos(w) * R * 0.7 - Math.sin(a) * Math.sin(w) * R, y + Math.sin(a) * Math.cos(w) * R * 0.7 + Math.cos(a) * Math.sin(w) * R); }); g.stroke();
    // The telephone.
    g.fillStyle = P.c; g.beginPath(); g.roundRect(188, 640, 282, 18, 6); g.fill(); g.fillStyle = P.a; g.beginPath(); g.moveTo(194, 646); g.bezierCurveTo(212, 560, 246, 486, 262, 470); g.lineTo(396, 470); g.bezierCurveTo(412, 486, 446, 560, 464, 646); g.closePath(); g.fill(); g.fillRect(250, 444, 34, 34); g.fillRect(374, 444, 34, 34); g.fillStyle = P.c; g.fillRect(262, 452, 134, 12);
    g.fillStyle = P.ink; disc(g, CX + 2, 562, 66); g.strokeStyle = P.bg; ring(g, CX + 2, 562, 60, 1.6); g.fillStyle = P.bg; for (let i = 0; i < 10; i++) { const a = -0.9 - (i / 12) * TAU; disc(g, CX + 2 + Math.cos(a) * 43, 562 + Math.sin(a) * 43, 9.6); } g.fillStyle = P.b; disc(g, CX + 2, 562, 22);
    g.save(); g.translate(300, 356); g.rotate(-0.3); g.fillStyle = P.ink; g.beginPath(); g.moveTo(-150, 46); g.bezierCurveTo(-162, -20, -96, -50, 0, -50); g.bezierCurveTo(96, -50, 162, -20, 150, 46); g.bezierCurveTo(150, 62, 78, 62, 78, 42); g.bezierCurveTo(78, 8, 60, -6, 0, -6); g.bezierCurveTo(-60, -6, -78, 8, -78, 42); g.bezierCurveTo(-78, 62, -150, 62, -150, 46); g.fill(); g.strokeStyle = rgba(P.bg, 0.45); g.lineWidth = 2; g.beginPath(); g.moveTo(-116, -10); g.bezierCurveTo(-76, -38, 76, -38, 116, -10); g.stroke(); g.fillStyle = P.bg; for (const s of [-1, 1]) for (let i = 0; i < 4; i++) disc(g, s * (96 + i * 12), 45, 2.4); g.restore();
  },
};
// Which cloth of its world each book is bound in, and the title as it is set, line by line.
const BOOK = {
  'golden-dreams': [1, 'Golden', 'Dreams'], experience: [0, 'Experience'], witcher: [3, 'Toss a Coin', 'to Your', 'Witcher'], interstellar: [3, 'Interstellar'], careless: [2, 'Careless', 'Whisper'], wheresmylove: [0, "Where's", 'My Love'],
  mind: [2, 'Where Is', 'My Mind'], 'clair-de-lune': [1, 'Clair', 'de Lune'], 'fur-elise': [0, 'F\u00fcr Elise'], beanie: [2, 'Beanie'], apologize: [3, 'Apologize'], daylight: [1, 'On the Nature', 'of Daylight'], idea10: [2, 'Idea 10'], idea22: [0, 'Idea 22'], idea1: [1, 'Idea 1'], hotline: [3, 'Hotline', 'Bling'], seven: [1, 'Light of', 'the Seven'],
};

let weave = null;
function cloth(g) {
  if (!weave) {
    weave = Object.assign(document.createElement('canvas'), { width: 128, height: 128 }); const c = weave.getContext('2d'), d = c.createImageData(128, 128), r = makeRng('cloth');
    for (let i = 0; i < 128 * 128; i++) { const x = i % 128, y = i >> 7, over = ((x >> 1) + (y >> 1)) % 2, v = over ? 255 : 0; d.data.set([v, v, v, 6 + r.next() * 11], i * 4); }
    c.putImageData(d, 0, 0);
  }
  g.fillStyle = g.createPattern(weave, 'repeat'); g.fillRect(0, 0, W, H);
}

// The colours of a book's cloth: { bg, ink, a, b, c }.
export function clothOf(id, world) { const [bg, ink, a, b, c] = WORLDS[world].cloths[BOOK[id][0]]; return { bg, ink, a, b, c }; }

// Paints a cover on `canvas`, `px` wide. `song`: { by, year, arranged, native, notes: [[when 0 to 1, key, strength]...] }.
export function paintCover(canvas, id, world, song, px) {
  canvas.width = px; canvas.height = Math.round((px * H) / W);
  const g = canvas.getContext('2d'), P = clothOf(id, world), [, ...lines] = BOOK[id];
  g.scale(px / W, px / W); g.fillStyle = P.bg; g.fillRect(0, 0, W, H); g.textBaseline = 'alphabetic'; g.lineJoin = 'round';
  g.save(); ART[id](g, P, makeRng(id), song); g.restore();
  // The title, as large as its lines allow.
  let size = 92; const wide = W - X0 - 60, fits = z => { g.font = `900 ${z}px ${SANS}`; return lines.every(l => g.measureText(l.toUpperCase()).width <= wide); }, tall = 184;
  while (size > 30 && (!fits(size) || size * 0.94 * lines.length > tall)) size -= 2;
  fits(size); g.fillStyle = P.ink; g.textAlign = 'left'; lines.forEach((l, i) => g.fillText(l.toUpperCase(), X0 + 28, 52 + size * 0.74 + i * size * 0.94));
  // Who wrote it.
  g.fillStyle = P.ink; g.fillRect(X0 + 28, 794, W - X0 - 58, 2); let z = 21; do g.font = `700 ${z}px ${MONO}`; while (g.measureText(song.by).width > W - X0 - 58 && --z > 12); g.fillText(song.by, X0 + 28, song.arranged ? 822 : 832);
  if (song.arranged) { g.font = `400 18px ${MONO}`; g.fillText(`arranged by ${song.arranged}`, X0 + 28, 847); }
  if (song.year) { g.font = `400 18px ${MONO}`; g.textAlign = 'right'; g.fillText(String(song.year), W - 30, 832); }
  // The spine: an octave and a half of keys, and the fold where the cover opens.
  g.fillStyle = P.c; g.fillRect(0, 0, X0, H); g.fillStyle = rgba(P.ink, 0.9); g.fillRect(9, 52, 16, 214); g.fillStyle = P.c; for (let i = 1; i < 11; i++) g.fillRect(9, 52 + i * 19.45, 16, 1.4); for (const i of [1, 2, 4, 5, 6, 8, 9]) g.fillRect(9, 52 + i * 19.45 - 5, 9.5, 11);
  cloth(g); const l = g.createLinearGradient(X0 - 6, 0, X0 + 16, 0); l.addColorStop(0, 'rgba(0,0,0,.34)'); l.addColorStop(0.35, 'rgba(255,255,255,.14)'); l.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = l; g.fillRect(X0 - 6, 0, 22, H);
  const s = g.createLinearGradient(0, 0, W, H); s.addColorStop(0, 'rgba(255,255,255,.10)'); s.addColorStop(0.4, 'rgba(255,255,255,0)'); s.addColorStop(1, 'rgba(0,0,0,.16)'); g.fillStyle = s; g.fillRect(0, 0, W, H);
}
