// The records of the piano's songs, drawn in code. Every sleeve is made from its song's own notes: when each comes, how
// high it is, how hard it is struck. The grooves are cut by how loud the song is, from the rim in.
import { buildSong, tuneOf, SONGS, barStarts } from './audio/pure/songs.js';
import { loudness } from './pure/songpick.js';

export const LOOK = {
  'golden-dreams': { bg: '#141c42', ink: '#f3d389', label: '#d9a94a', labelInk: '#1a1430' },
  gymnopedie: { bg: '#e9e4d8', ink: '#2f4356', label: '#6f8da6', labelInk: '#f6f2e8' },
  'fur-elise': { bg: '#551929', ink: '#f4e0d2', label: '#f0d9c8', labelInk: '#551929' },
  'ode-to-joy': { bg: '#f0b031', ink: '#1c2748', label: '#d6402c', labelInk: '#fff3dc' },
};
const W = 640, TAU = Math.PI * 2, SERIF = "Georgia, 'Times New Roman', serif";
const rgba = (hex, a) => `rgba(${[1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)).join(', ')}, ${a})`;

function spaced(g, text, x, y, gap, align = 'left') {
  const ch = [...text], w = ch.map(c => g.measureText(c).width), all = w.reduce((a, b) => a + b, 0) + gap * (ch.length - 1), was = g.textAlign;
  let at = align === 'center' ? x - all / 2 : align === 'right' ? x - all : x;
  g.textAlign = 'left';
  ch.forEach((c, i) => { g.fillText(c, at, y); at += w[i] + gap; });
  g.textAlign = was;
}
function curve(g, P) {
  g.moveTo(...P[0]);
  for (let i = 0; i < P.length - 1; i++) {
    const a = P[i - 1] || P[i], b = P[i], c = P[i + 1], d = P[i + 2] || c;
    g.bezierCurveTo(b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6, c[0] - (d[0] - b[0]) / 6, c[1] - (d[1] - b[1]) / 6, c[0], c[1]);
  }
}

// Golden Dreams as a shamsa, the sunburst of an old Persian book: the song runs once round it, low notes inside.
function golden(g) {
  const { notes } = buildSong('golden-dreams'), song = SONGS.find(s => s.id === 'golden-dreams'), starts = barStarts(song), D = starts.at(-1), cx = 320, cy = 258;
  const bg = g.createRadialGradient(cx, cy, 20, cx, cy, 470);
  bg.addColorStop(0, '#2b3a78'); bg.addColorStop(0.45, '#182150'); bg.addColorStop(1, '#0a0f27');
  g.fillStyle = bg; g.fillRect(0, 0, W, W);
  const ang = t => -Math.PI / 2 + (TAU * t) / D, rad = m => 80 + ((m - 28) / 72) * 122, at = (a, r) => [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
  const ring = (r, w, a) => { g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.lineWidth = w; g.strokeStyle = rgba('#e7bf6a', a); g.stroke(); };
  ring(70, 1.6, 0.9); ring(65, 0.7, 0.6); ring(212, 0.7, 0.6); ring(220, 1.6, 0.9);
  // A tick for every bar between the outer rings, a drop outside every eighth.
  starts.slice(0, -1).forEach((t, i) => {
    const a = ang(t); g.beginPath(); g.moveTo(...at(a, 212)); g.lineTo(...at(a, 220)); g.lineWidth = 0.9; g.strokeStyle = rgba('#e7bf6a', 0.7); g.stroke();
    if (i % 4 === 0) { g.beginPath(); if (i % 8) g.arc(...at(a, 228), 2.2, 0, TAU); else { g.moveTo(...at(a, 224)); g.bezierCurveTo(...at(a - 0.045, 229), ...at(a - 0.02, 236), ...at(a, 246)); g.bezierCurveTo(...at(a + 0.02, 236), ...at(a + 0.045, 229), ...at(a, 224)); } g.fillStyle = rgba('#e7bf6a', 0.85); g.fill(); }
  });
  for (const n of notes) {
    const a = ang(n.t), r = rad(n.midi), len = Math.min(15, 3 + n.dur * 3.4), high = n.midi >= 64;
    g.beginPath(); g.moveTo(...at(a, r - len / 2)); g.lineTo(...at(a, r + len / 2));
    g.lineWidth = 0.9 + n.vel * 2.6; g.lineCap = 'round'; g.strokeStyle = rgba(high ? '#fbe3a4' : '#c8953f', Math.min(1, 0.35 + n.vel)); g.stroke();
  }
  // The tune, one thin line all the way round.
  const tune = tuneOf('golden-dreams');
  g.beginPath(); curve(g, tune.map(n => at(ang(n.t), rad(n.midi)))); g.lineWidth = 1.1; g.strokeStyle = rgba('#fff2cf', 0.55); g.stroke();
  // The middle: an eight-pointed star.
  for (const [r, w] of [[50, 1.8], [42, 0.8]]) for (const k of [0, 1]) { g.beginPath(); for (let i = 0; i < 4; i++) g[i ? 'lineTo' : 'moveTo'](...at((i * Math.PI) / 2 + (k * Math.PI) / 4, r)); g.closePath(); g.lineWidth = w; g.lineJoin = 'miter'; g.strokeStyle = rgba('#f3d389', 0.95); g.stroke(); }
  for (let i = 0; i < 8; i++) { const a = (i * TAU) / 8 + Math.PI / 8; g.beginPath(); g.moveTo(cx, cy); g.quadraticCurveTo(...at(a - 0.42, 15), ...at(a, 26)); g.quadraticCurveTo(...at(a + 0.42, 15), cx, cy); g.fillStyle = rgba('#e7bf6a', 0.9); g.fill(); }
  g.fillStyle = '#f3d389'; g.textBaseline = 'alphabetic'; g.textAlign = 'center'; g.direction = 'rtl';
  g.font = "500 46px 'Noto Nastaliq Urdu', 'Times New Roman', serif"; g.fillText(song.native, cx, 556); g.direction = 'ltr';
  g.font = `17px ${SERIF}`; spaced(g, 'GOLDEN DREAMS', cx, 608, 7, 'center');
}

// Satie, slow and bare: every note a round of thin colour, the tune in ink.
function satie(g) {
  const { notes, duration: D } = buildSong('gymnopedie'), X = t => 64 + (512 * t) / D, Y = m => 452 - ((m - 38) / 43) * 356;
  const bg = g.createLinearGradient(0, 0, 0, W); bg.addColorStop(0, '#f1ede2'); bg.addColorStop(1, '#e2dccd');
  g.fillStyle = bg; g.fillRect(0, 0, W, W);
  g.globalCompositeOperation = 'multiply';
  for (const n of notes) {
    const r = n.part === 'bass' ? 33 : n.part === 'chords' ? 13 : 9 + Math.min(15, n.dur * 2.6);
    g.beginPath(); g.arc(X(n.t), Y(n.midi), r, 0, TAU); g.fillStyle = rgba(n.part === 'bass' ? '#7fa0b8' : n.part === 'chords' ? '#d9b78e' : '#4d6f8c', n.part === 'bass' ? 0.3 : n.part === 'chords' ? 0.36 : 0.5); g.fill();
  }
  g.globalCompositeOperation = 'source-over';
  const lead = notes.filter(n => n.part === 'lead');
  for (const half of [lead.slice(0, lead.length / 2), lead.slice(lead.length / 2)]) { g.beginPath(); curve(g, half.map(n => [X(n.t), Y(n.midi)])); g.lineWidth = 1.5; g.strokeStyle = '#2f4356'; g.stroke(); }
  for (const n of lead) { g.beginPath(); g.arc(X(n.t), Y(n.midi), 3.4, 0, TAU); g.fillStyle = '#2f4356'; g.fill(); }
  g.fillStyle = '#2f4356'; g.textAlign = 'left'; g.font = `italic 50px ${SERIF}`; g.fillText('Gymnopédie No. 1', 48, 560);
  g.font = `15px ${SERIF}`; spaced(g, 'ERIK SATIE', 50, 596, 5);
}

// A letter to Elise: the tune written across the page in one hand, line under line.
function elise(g) {
  const tune = tuneOf('fur-elise'), D = tune.at(-1).t + 0.6, rows = 5, top = 104, step = 74;
  const bg = g.createLinearGradient(0, 0, W, W); bg.addColorStop(0, '#6a2135'); bg.addColorStop(1, '#40111d');
  g.fillStyle = bg; g.fillRect(0, 0, W, W);
  for (let r = 0; r < rows; r++) {
    const y = top + r * step; g.fillStyle = rgba('#f4e0d2', 0.16); g.fillRect(56, y + 26, 528, 1);
    const row = tune.filter(n => n.t >= (D * r) / rows - 0.3 && n.t < (D * (r + 1)) / rows + 0.02), P = row.map(n => [56 + 528 * Math.max(0, Math.min(1, (n.t * rows) / D - r)), y - (n.midi - 69) * 3.1 + 14]);
    // Written with a broad nib held at an angle: thin going up, full coming down.
    const pts = [];
    for (let i = 0; i < P.length - 1; i++) for (let k = 0; k < 18; k++) { const [a, b] = [P[i], P[i + 1]], u = k / 18, e = u * u * (3 - 2 * u); pts.push([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * e]); }
    pts.push(P.at(-1));
    const nib = [4.4, 4.4]; g.fillStyle = g.strokeStyle = '#f4e0d2'; g.lineWidth = 0.9; g.lineJoin = 'round';
    for (let i = 0; i < pts.length - 1; i++) { const [a, b] = [pts[i], pts[i + 1]]; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.lineTo(b[0] - nib[0], b[1] + nib[1]); g.lineTo(a[0] - nib[0], a[1] + nib[1]); g.closePath(); g.fill(); g.stroke(); }
  }
  g.fillStyle = '#f4e0d2'; g.textAlign = 'center'; g.font = "118px 'Allura', 'Segoe Script', cursive"; g.fillText('Für Elise', 320, 556);
  g.font = `15px ${SERIF}`; spaced(g, 'LUDWIG VAN BEETHOVEN', 320, 604, 5, 'center');
}

// A choir on its feet: a column for each note of the tune, as tall as it is high, as wide as it is long.
function ode(g) {
  g.fillStyle = '#f0b031'; g.fillRect(0, 0, W, W);
  const tune = tuneOf('ode-to-joy'), D = buildSong('ode-to-joy').duration, x0 = 48, w = 544, base = 440, tones = { 67: '#1c2748', 72: '#1c2748', 74: '#d6402c', 76: '#fff3dc', 77: '#e9742a', 79: '#1c2748' };
  tune.forEach((n, i) => {
    const a = x0 + (w * n.t) / D, b = x0 + (w * (tune[i + 1]?.t ?? D)) / D - 2.4, h = 70 + (n.midi - 67) * 24, r = (b - a) / 2;
    g.fillStyle = tones[n.midi] || '#d6402c'; g.beginPath(); g.moveTo(a, base); g.lineTo(a, base - h + r); g.arc(a + r, base - h + r, r, Math.PI, 0); g.lineTo(b, base); g.fill();
    g.beginPath(); g.arc(a + r, base - h - Math.min(r, 6) - 5, Math.min(r, 6), 0, TAU); g.fill();
  });
  g.fillStyle = '#1c2748'; g.fillRect(x0, base + 6, w, 5);
  g.textAlign = 'left'; g.font = "900 88px 'Archivo', 'Arial Black', sans-serif"; const s = Math.min(1, w / g.measureText('ODE TO JOY').width); g.save(); g.translate(x0 - 4 * s, 544); g.scale(s, 1); g.fillText('ODE TO JOY', 0, 0); g.restore();
  g.font = "700 15px 'JetBrains Mono', ui-monospace, monospace"; g.fillText('Ludwig van Beethoven', x0, 588);
}
const ART = { 'golden-dreams': golden, gymnopedie: satie, 'fur-elise': elise, 'ode-to-joy': ode };

let grain = null;
function paper(g) {
  if (!grain) {
    grain = document.createElement('canvas'); grain.width = grain.height = 220;
    const c = grain.getContext('2d'), d = c.createImageData(220, 220); let s = 7;
    for (let i = 0; i < d.data.length; i += 4) { s = (s * 16807) % 2147483647; const v = s % 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 11; }
    c.putImageData(d, 0, 0);
  }
  g.fillStyle = g.createPattern(grain, 'repeat'); g.fillRect(0, 0, W, W);
  const l = g.createLinearGradient(0, 0, W, W); l.addColorStop(0, 'rgba(255,255,255,.10)'); l.addColorStop(0.35, 'rgba(255,255,255,0)'); l.addColorStop(1, 'rgba(0,0,0,.12)');
  g.fillStyle = l; g.fillRect(0, 0, W, W);
  // The open side, where the record goes in, and the fold on the other.
  g.fillStyle = 'rgba(255,255,255,.16)'; g.fillRect(0, 0, 2, W); g.fillStyle = 'rgba(0,0,0,.10)'; g.fillRect(8, 0, 1.5, W); g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(W - 2, 0, 2, W);
}
export function paintSleeve(c, id, px) {
  c.width = c.height = px; const g = c.getContext('2d'); g.scale(px / W, px / W);
  g.textBaseline = 'alphabetic'; ART[id](g); paper(g);
}

// The record: the vinyl and the light on it stand still, the label turns.
export function paintVinyl(c, id, px) {
  c.width = c.height = px;
  const g = c.getContext('2d');
  g.scale(px / W, px / W); g.translate(320, 320);
  g.beginPath(); g.arc(0, 0, 316, 0, TAU); g.fillStyle = '#0b0b0d'; g.fill();
  // Bands of groove wide enough not to shimmer when the record is drawn small, from the rim in; a loud part catches more light.
  const OUT = 304, IN = 128, STEP = 4.4, bands = Math.floor((OUT - IN) / STEP), loud = loudness(buildSong(id), bands);
  loud.forEach((v, i) => {
    g.beginPath(); g.arc(0, 0, OUT - i * STEP, 0, TAU);
    g.lineWidth = 2.6; g.strokeStyle = `rgba(255,255,255,${(0.012 + v * v * 0.1).toFixed(3)})`; g.stroke();
  });
  if (g.createConicGradient) {
    const k = g.createConicGradient(-0.5, 0, 0), stops = [[0, 0], [0.05, 0.02], [0.11, 0.24], [0.15, 0.1], [0.2, 0.02], [0.3, 0], [0.5, 0], [0.55, 0.02], [0.61, 0.2], [0.65, 0.08], [0.7, 0.02], [0.8, 0], [1, 0]];
    for (const [at, a] of stops) k.addColorStop(at, `rgba(214,226,255,${a})`);
    g.beginPath(); g.arc(0, 0, 309, 0, TAU); g.arc(0, 0, 112, 0, TAU, true); g.fillStyle = k; g.fill();
  }
  g.beginPath(); g.arc(0, 0, 313, 0, TAU); g.lineWidth = 3; g.strokeStyle = 'rgba(255,255,255,.12)'; g.stroke();
}
// The round label, the title over the hole and who wrote it under it.
export function paintLabel(c, id, title, by, px) {
  const L = LOOK[id];
  c.width = c.height = px;
  const g = c.getContext('2d');
  g.scale(px / 220, px / 220); g.translate(110, 110);
  g.beginPath(); g.arc(0, 0, 108, 0, TAU); g.fillStyle = L.label; g.fill();
  g.strokeStyle = rgba(L.labelInk, 0.45); g.lineWidth = 1;
  for (const r of [102, 34]) { g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke(); }
  g.fillStyle = L.labelInk; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  const fit = (text, y, wide, size, font) => { do g.font = font(size); while (g.measureText(text).width > wide && --size > 9); g.fillText(text, 0, y); };
  fit(title, -48, 148, 19, z => `700 ${z}px ${SERIF}`);
  fit(by, 60, 150, 12, z => `italic ${z}px ${SERIF}`);
  g.font = "700 9.5px 'JetBrains Mono', ui-monospace, monospace";
  g.fillText('SIDE A', -66, 4); g.fillText('33\u2153', 66, 4); g.fillText('PIANO', 0, 80);
  g.beginPath(); g.arc(0, 0, 7, 0, TAU); g.fillStyle = '#08090c'; g.fill();
  g.lineWidth = 1.6; g.strokeStyle = 'rgba(0,0,0,.35)'; g.stroke();
}
