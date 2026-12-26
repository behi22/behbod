// The sheet music, drawn: an open book of two pages on a canvas, each page the song's own bars in a grand staff (the
// tune above, the left hand below) with clefs, the key, rests, beams, ties and page numbers. Drawn in code, no font.
import { accidentals, beams, spell, keyLetters, placeIn, score } from './pure/sheet.js';

export const PAGE = { w: 420, h: 560 };
const S = 7;                                // one staff space, in canvas pixels
const INK = '#16140f', PAPER = '#f4f1e8', SERIF = "Georgia, 'Times New Roman', serif";
const STAFF = { treble: { top: 38, mid: 34 }, bass: { top: 26, mid: 22 } };
const SMALL = 0.68;                         // a quick run's notes beside the others

// A smooth curve through the points (Catmull-Rom as Bezier segments), in staff spaces about (x, y).
function smooth(g, x, y, pts) {
  const P = pts.map(([u, v]) => [x + u * S, y + v * S]);
  g.moveTo(...P[0]);
  for (let i = 0; i < P.length - 1; i++) {
    const a = P[i - 1] || P[i], b = P[i], c = P[i + 1], d = P[i + 2] || c;
    g.bezierCurveTo(b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6, c[0] - (d[0] - b[0]) / 6, c[1] - (d[1] - b[1]) / 6, c[0], c[1]);
  }
}
function stroke(g, w, f) { g.beginPath(); f(); g.lineWidth = w * S; g.stroke(); }
function dot(g, x, y, r) { g.beginPath(); g.arc(x, y, r * S, 0, Math.PI * 2); g.fill(); }

// A pen stroke whose width changes along it: points [x, y, width] in staff spaces about (x, y).
function pen(g, x, y, pts) {
  const n = 14, at = (i, t, k) => { const p = j => pts[Math.max(0, Math.min(pts.length - 1, j))][k], [a, b, c, d] = [p(i - 1), p(i), p(i + 1), p(i + 2)]; return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t); };
  const mid = [];
  for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < n; k++) mid.push([0, 1, 2].map(c => at(i, k / n, c)));
  mid.push(pts.at(-1));
  const side = d => mid.map(([u, v, w], i) => { const [a, b] = [mid[Math.max(0, i - 1)], mid[Math.min(mid.length - 1, i + 1)]], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [x + (u - (d * dy * w) / l / 2) * S, y + (v + (d * dx * w) / l / 2) * S]; });
  const L = side(1), R = side(-1).reverse();
  // In short pieces, so a stroke that crosses itself is filled all the way.
  for (let i = 0; i < L.length - 1; i++) { const j = R.length - 1 - i; g.beginPath(); g.moveTo(...L[i]); g.lineTo(...L[i + 1]); g.lineTo(...R[j - 1]); g.lineTo(...R[j]); g.fill(); g.lineWidth = 0.05 * S; g.stroke(); }
}
// The G clef about the G line (y), the F clef about the F line.
export function trebleClef(g, x, y) {
  pen(g, x, y, [[-0.3, 0.5, 0.04], [-0.55, 0.05, 0.13], [-0.25, -0.6, 0.24], [0.4, -0.78, 0.34], [1.0, -0.2, 0.36], [0.82, 0.68, 0.3], [0.05, 1.04, 0.17], [-0.92, 0.68, 0.26], [-1.32, -0.25, 0.4], [-1.02, -1.3, 0.4], [-0.3, -2.2, 0.34], [0.42, -3.0, 0.32], [0.76, -3.8, 0.27], [0.6, -4.5, 0.13]]);
  pen(g, x, y, [[0.6, -4.5, 0.13], [0.22, -4.32, 0.17], [-0.06, -3.7, 0.2], [-0.1, -2.9, 0.18], [0.08, -1.5, 0.15], [0.32, 0.2, 0.15], [0.5, 1.6, 0.16], [0.44, 2.3, 0.18], [0.02, 2.74, 0.17], [-0.48, 2.62, 0.12], [-0.72, 2.25, 0.08]]);
  dot(g, x - 0.4 * S, y + 2.2 * S, 0.37);
}
export function bassClef(g, x, y) {
  dot(g, x - 0.1 * S, y + 0.02 * S, 0.37);
  pen(g, x, y, [[-0.44, 0.0, 0.08], [-0.3, -0.62, 0.13], [0.3, -0.94, 0.2], [0.95, -0.68, 0.42], [1.2, 0.05, 0.52], [0.95, 0.95, 0.38], [0.3, 1.7, 0.2], [-0.62, 2.3, 0.05]]);
  dot(g, x + 1.95 * S, y - 0.5 * S, 0.19); dot(g, x + 1.95 * S, y + 0.5 * S, 0.19);
}
export function sharp(g, x, y) {
  stroke(g, 0.12, () => { g.moveTo(x - 0.22 * S, y - 1.25 * S); g.lineTo(x - 0.22 * S, y + 1.1 * S); g.moveTo(x + 0.22 * S, y - 1.1 * S); g.lineTo(x + 0.22 * S, y + 1.25 * S); });
  stroke(g, 0.3, () => { for (const k of [-0.45, 0.45]) { g.moveTo(x - 0.5 * S, y + (k + 0.15) * S); g.lineTo(x + 0.5 * S, y + (k - 0.15) * S); } });
}
function flat(g, x, y) {
  stroke(g, 0.13, () => { g.moveTo(x - 0.32 * S, y - 1.85 * S); g.lineTo(x - 0.32 * S, y + 0.55 * S); });
  pen(g, x, y, [[-0.32, -0.12, 0.06], [0.06, -0.46, 0.24], [0.36, -0.2, 0.26], [0.1, 0.28, 0.14], [-0.32, 0.56, 0.06]]);
}
function natural(g, x, y) {
  stroke(g, 0.12, () => { g.moveTo(x - 0.22 * S, y - 1.3 * S); g.lineTo(x - 0.22 * S, y + 0.5 * S); g.moveTo(x + 0.22 * S, y - 0.5 * S); g.lineTo(x + 0.22 * S, y + 1.3 * S); });
  stroke(g, 0.28, () => { for (const k of [-0.35, 0.45]) { g.moveTo(x - 0.22 * S, y + (k + 0.1) * S); g.lineTo(x + 0.22 * S, y + (k - 0.1) * S); } });
}
function head(g, x, y, open, k = 1) {
  g.save(); g.translate(x, y); g.rotate(-0.38);
  g.beginPath(); g.ellipse(0, 0, 0.62 * S * k, 0.43 * S * k, 0, 0, Math.PI * 2); g.fill();
  if (open) { g.fillStyle = PAPER; g.beginPath(); g.ellipse(0, 0, 0.42 * S, 0.2 * S, -0.25, 0, Math.PI * 2); g.fill(); }
  g.restore();
}
function rest(g, x, top, dur, whole) {
  const y = top + 2 * S;                    // the middle line
  if (whole || dur >= 4) { g.fillRect(x - 0.6 * S, top + S, 1.2 * S, 0.5 * S); return; }
  if (dur >= 2) { g.fillRect(x - 0.6 * S, y - 0.5 * S, 1.2 * S, 0.5 * S); if (dur === 3) dot(g, x + 1.2 * S, y - 0.5 * S, 0.14); return; }
  if (dur >= 1) {
    pen(g, x, y, [[-0.26, -1.5, 0.06], [0.05, -1.1, 0.2], [0.34, -0.72, 0.22]]);
    pen(g, x, y, [[0.36, -0.76, 0.1], [0.08, -0.42, 0.42], [-0.2, -0.06, 0.2]]);
    pen(g, x, y, [[-0.22, -0.1, 0.1], [0.06, 0.28, 0.26], [0.42, 0.7, 0.08]]);
    pen(g, x, y, [[0.42, 0.7, 0.08], [-0.1, 0.56, 0.24], [-0.32, 0.86, 0.26], [-0.1, 1.3, 0.12], [0.08, 1.48, 0.04]]);
    if (dur === 1.5) dot(g, x + 1.0 * S, y - 0.5 * S, 0.14);
    return;
  }
  dot(g, x - 0.22 * S, y - 0.52 * S, 0.23);
  pen(g, x, y, [[-0.3, -0.36, 0.05], [0.1, -0.32, 0.12], [0.5, -0.72, 0.08]]);
  pen(g, x, y, [[0.5, -0.72, 0.1], [0.26, 0.1, 0.12], [0.02, 1.0, 0.14]]);
}

// A rolled chord's wavy line, from its top note to its bottom one.
function roll(g, x, y0, y1) {
  const n = Math.max(2, Math.round((y1 - y0) / (0.9 * S))), d = (y1 - y0) / n;
  stroke(g, 0.2, () => { g.moveTo(x, y0); for (let i = 0; i < n; i++) g.quadraticCurveTo(x + (i % 2 ? 0.55 : -0.55) * S, y0 + (i + 0.5) * d, x, y0 + (i + 1) * d); });
}
// Bars written an octave down: 8va, a dashed line over them and a hook down where it ends.
function octaveLine(g, x0, x1, y, ends) {
  g.font = `italic 700 ${1.7 * S}px ${SERIF}`; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  g.fillText('8va', x0, y + 0.5 * S);
  for (let x = x0 + 3.4 * S; x < x1; x += 1.6 * S) g.fillRect(x, y - 0.5, Math.min(0.9 * S, x1 - x), 1);
  if (ends) g.fillRect(x1 - 1, y - 0.5, 1, 1.2 * S);
}

// One system: the two staves joined by a brace and bar lines, the bars spread across the width. `seen`, when given, is told
// where every note stands: { bar, beat, dur, midis, x, ys, k (its size), staff }.
function system(g, sc, x0, x1, y, from, to, first, seen) {
  const tops = { treble: y, bass: y + (4 + sc.gap) * S }, bottom = tops.bass + 4 * S;
  g.fillStyle = INK; g.strokeStyle = INK;
  for (const t of Object.values(tops)) for (let l = 0; l < 5; l++) g.fillRect(x0, t + l * S - 0.6, x1 - x0, 1.2);
  g.fillRect(x0 - 0.6, y, 1.4, bottom - y);
  // The brace.
  g.beginPath();
  const bx = x0 - 0.9 * S, mid = (y + bottom) / 2;
  g.moveTo(bx, y); g.bezierCurveTo(bx - 1.4 * S, y + 2 * S, bx + 0.4 * S, mid - 2 * S, bx - 1.1 * S, mid);
  g.bezierCurveTo(bx + 0.4 * S, mid + 2 * S, bx - 1.4 * S, bottom - 2 * S, bx, bottom);
  g.bezierCurveTo(bx - 1.0 * S, bottom - 2 * S, bx + 0.9 * S, mid + 2 * S, bx - 1.1 * S, mid);
  g.bezierCurveTo(bx + 0.9 * S, mid - 2 * S, bx - 1.0 * S, y + 2 * S, bx, y);
  g.fill();
  let x = x0 + 0.9 * S;
  trebleClef(g, x + 0.8 * S, tops.treble + 3 * S);
  bassClef(g, x + 0.1 * S, tops.bass + S);
  x += 3.3 * S;
  const signs = sc.played ? sc.bars[from].sharps : sc.sharps, keys = keyLetters(signs);
  keys.forEach((letter, i) => {
    // Each sign has its own place at the top of the staff, and the lower staff has it two octaves down. Sharps: F5 C5 G5 D5
    // A4 E5 B4. Flats: B4 E5 A4 D5 G4 C5 F4.
    const step = signs < 0 ? letter + (letter > 2 ? 28 : 35) : letter + (letter > 4 ? 28 : 35), draw = signs < 0 ? flat : sharp;
    draw(g, x + i * 1.1 * S, staffY(tops.treble, 'treble', step));
    draw(g, x + i * 1.1 * S, staffY(tops.bass, 'bass', step - 14));
  });
  x += keys.length * 1.1 * S + (keys.length ? 0.6 * S : 0);
  if (first && (sc.meter || sc.bpb)) {
    const [over, under] = sc.meter || [sc.bpb, 4];
    g.font = `700 ${2.6 * S}px ${SERIF}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const t of Object.values(tops)) { g.fillText(String(over), x + S, t + S); g.fillText(String(under), x + S, t + 3 * S); }
    x += 2.6 * S;
  } else if (from > 0) {
    g.font = `italic ${1.6 * S}px ${SERIF}`; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    if (!sc.open) g.fillText(String(from + 1 - (sc.lead || 0)), x0 + (sc.played ? -0.9 : 0.2) * S, y - (sc.played ? 2.6 : 1.4) * S);
  }
  if (sc.played) { asPlayed(g, sc, x, x1, y, tops, bottom, from, to, seen); return []; }
  // Bars share the width evenly, one with a quick run taking more.
  const quick = b => Object.values(sc.bars[b]).some(vs => vs.some(v => v.some(p => p.run && !p.run.triplet))), wide = b => (quick(b) ? 1.6 : 1);
  const all = Array.from({ length: to - from }, (_, i) => wide(from + i)), w = (x1 - x) / all.reduce((a, b) => a + b, 0), ties = [];
  const xOf = b => x + all.slice(0, b - from).reduce((a, k) => a + k, 0) * w;
  for (let b = from; b < to; b++) {
    const bx0 = xOf(b), bx1 = bx0 + wide(b) * w;
    // A sign or a rolled chord's line on the first beat needs room after the bar line.
    const firsts = Object.values(sc.bars[b]).flat().filter(v => v.length);
    const room = (firsts.some(v => accidentals(v, sc.sharps)[0].some(Boolean)) ? 0.8 * S : 0) + (firsts.some(v => v[0].roll) ? 1.8 * S : 0);
    const high = sc.high.find(([a, z]) => b >= a && b < z);
    for (const staff of ['treble', 'bass']) {
      const voices = sc.bars[b][staff], down = high && staff === 'treble' ? 12 : 0;
      voices.forEach((voice, v) => drawVoice(g, sc, voice, staff, tops[staff], bx0 + 1.6 * S + room, bx1 - 1.2 * S, voices.length > 1 ? (v ? 1 : -1) : 0, ties, x1, down, seen && (m => seen.push({ bar: b, staff, ...m }))));
    }
    if (high && (b === from || b === high[0])) {
      const z = Math.min(to, high[1]);
      octaveLine(g, bx0 + 0.6 * S, xOf(z) - 0.8 * S, tops.treble - 5.4 * S, z === high[1]);
    }
    const last = b === sc.bars.length - 1;
    g.fillRect(bx1 - (last ? 4 : 0.6), y, last ? 3 : 1.2, bottom - y);
    if (last) g.fillRect(bx1 - 6.5, y, 1.1, bottom - y);
  }
  return ties;
}

const staffY = (top, staff, step) => top + ((STAFF[staff].top - step) * S) / 2;

// One voice of one bar: `dir` is the stem direction (-1 up, 1 down, 0 by pitch), `down` how far under an 8va it is written.
function drawVoice(g, sc, voice, staff, top, xa, xb, dir, ties, sysEnd, down, tell) {
  const xAt = beat => xa + (beat / sc.bpb) * (xb - xa), stepOf = m => spell(m - down).step;
  const signs = accidentals(voice, sc.sharps), groups = beams(voice, sc.beam), inBeam = new Map();
  groups.forEach(gr => gr.forEach(i => inBeam.set(i, gr)));
  const stems = [];
  voice.forEach((p, i) => {
    if (p.silent) return;
    const x = xAt(p.beat), k0 = p.run && !p.run.triplet ? SMALL : 1;
    if (!p.midis.length) {
      const whole = voice.length === 1 && Math.abs(p.dur - sc.bpb) < 1e-6;
      rest(g, whole ? (xa + xb) / 2 : x + 0.3 * S, top + dir * 2 * S, p.dur, whole);
      return;
    }
    const steps = p.midis.map(stepOf), ys = steps.map(st => staffY(top, staff, st));
    tell?.({ beat: p.beat, held: !!p.held, midis: p.midis, x, ys, k: k0 });
    const lo = Math.min(...steps), hi = Math.max(...steps), mid = STAFF[staff].mid;
    const gr = inBeam.get(i);
    const around = gr ? gr.flatMap(k => voice[k].midis.map(stepOf)) : [lo, hi];
    const sDir = dir || (around.reduce((a, b) => a + b, 0) / around.length >= mid ? 1 : -1);
    // Ledger lines above and below the staff.
    const bottomStep = STAFF[staff].top - 8;
    for (let k = bottomStep - 2; k >= lo; k -= 2) g.fillRect(x - 1.0 * S, staffY(top, staff, k) - 0.6, 2.0 * S, 1.2);
    for (let k = STAFF[staff].top + 2; k <= hi; k += 2) g.fillRect(x - 1.0 * S, staffY(top, staff, k) - 0.6, 2.0 * S, 1.2);
    steps.forEach((st, k) => {
      head(g, x, ys[k], p.dur >= 2, k0);
      if (signs[i][k] === '#') sharp(g, x - 1.5 * S, ys[k]); else if (signs[i][k] === 'n') natural(g, x - 1.4 * S, ys[k]);
      if (p.dur === 3 || p.dur === 1.5) dot(g, x + 1.05 * S, ys[k] - ((st - bottomStep) % 2 === 0 ? 0.5 * S : 0), 0.15);
      // The tie coming in is taken before this note's own is added, or a note held over a system break finds its own.
      if (p.held) {
        const from = ties.findIndex(t => t.midi === p.midis[k] && t.top === top);
        const t = from >= 0 ? ties.splice(from, 1)[0] : { x: x - 3.2 * S, y: ys[k], dir: sDir };
        tie(g, t.x, x, ys[k], t.dir);
      }
      if (p.tie) ties.push({ x, y: ys[k], dir: sDir, midi: p.midis[k], end: sysEnd, top });
    });
    if (p.roll) roll(g, x - (signs[i].some(Boolean) ? 2.5 : 1.3) * S, Math.min(...ys) - 0.5 * S, Math.max(...ys) + 0.5 * S);
    if (p.dur >= 4) return;
    const sx = x + (sDir < 0 ? 0.56 * S : -0.56 * S) * k0, yFar = sDir < 0 ? Math.min(...ys) : Math.max(...ys), yNear = sDir < 0 ? Math.max(...ys) : Math.min(...ys);
    const end = yFar + sDir * 3.4 * S * k0;
    stems.push({ i, sx, yNear, end, dir: sDir });
    if (!gr) {
      g.fillRect(sx - 0.6, Math.min(yNear, end), 1.2, Math.abs(end - yNear));
      if (p.dur === 0.5) { const u = (sx - x) / S, v = (end - ys[0]) / S; pen(g, x, ys[0], [[u, v, 0.1], [u + 0.12, v - sDir * 0.75, 0.42], [u + 0.72, v - sDir * 1.35, 0.26], [u + 0.98, v - sDir * 2.05, 0.14], [u + 0.72, v - sDir * 2.95, 0.04]]); }
    }
  });
  // Notes under one beam share it, sloped at most a space, with no stem shorter than it would be alone.
  for (const gr of groups) {
    const on = gr.map(i => stems.find(s => s.i === i)), a = on[0], b = on.at(-1), d = a.dir, run = voice[gr[0]].run;
    const slope = Math.max(-S, Math.min(S, b.end - a.end)), line = s => a.end + (slope * (s.sx - a.sx)) / (b.sx - a.sx);
    const k = (d < 0 ? Math.min : Math.max)(...on.map(s => s.end - line(s))), ya = a.end + k, yb = ya + slope, thick = 0.5 * S * (run && !run.triplet ? SMALL : 1);
    for (const s of on) { const y = line(s) + k; g.fillRect(s.sx - 0.6, Math.min(s.yNear, y), 1.2, Math.abs(y - s.yNear)); }
    g.beginPath();
    g.moveTo(a.sx - 0.6, ya); g.lineTo(b.sx + 0.6, yb); g.lineTo(b.sx + 0.6, yb - d * thick); g.lineTo(a.sx - 0.6, ya - d * thick);
    g.fill();
    if (run?.triplet) { g.font = `italic 700 ${1.6 * S}px ${SERIF}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('3', (a.sx + b.sx) / 2, (ya + yb) / 2 + d * 1.2 * S); }
  }
}

function tie(g, xa, xb, y, dir) {
  // A long tie bows a little more, so it never reads as a staff line.
  const off = -dir * 0.7 * S, ya = y + off, bow = -dir * Math.min(1.6 * S, 0.5 * S + (xb - xa) * 0.025);
  g.beginPath();
  g.moveTo(xa + 0.7 * S, ya);
  g.quadraticCurveTo((xa + xb) / 2, ya + bow * 1.6, xb - 0.7 * S, ya);
  g.quadraticCurveTo((xa + xb) / 2, ya + bow * 1.1, xa + 0.7 * S, ya);
  g.fill();
}

// The bars of a song that is only played: each strike where it falls in its bar, its notes on one stem, and after each head
// a line for as long as the key is held.
function asPlayed(g, sc, x0, x1, y, tops, bottom, from, to, seen) {
  const all = sc.bars.slice(from, to).map(b => b.many + 1.2), w = (x1 - x0) / all.reduce((a, b) => a + b, 0), slot = 0.62 * S;
  let bx = x0;
  for (let b = from; b < to; b++) {
    const bar = sc.bars[b], wide = all[b - from] * w, inner = bx + 1.6 * S, room = wide - 1.9 * S;
    const xOf = t => inner + placeIn(bar, t) * room;
    for (const staff of ['treble', 'bass']) for (const c of bar[staff]) {
      const x = xOf(c.t), ys = c.notes.map(n => staffY(tops[staff], staff, n.step)), top = tops[staff], low = top + 4 * S;
      const up = (ys[0] + ys.at(-1)) / 2 > top + 2 * S, stem = x + (up ? slot : -slot), signs = [];
      let shifted = false;
      c.notes.forEach((n, i) => {
        // Two heads next to each other stand on either side of the stem.
        shifted = i > 0 && !shifted && n.step - c.notes[i - 1].step === 1;
        const hx = x + (shifted ? (up ? 1.18 : -1.18) * S : 0), hy = ys[i];
        for (let l = low + S; l <= hy + 0.1; l += S) g.fillRect(hx - S, l - 0.5, 2 * S, 1);
        for (let l = top - S; l >= hy - 0.1; l -= S) g.fillRect(hx - S, l - 0.5, 2 * S, 1);
        // The line of a held note stops at the end of its line of music.
        const held = Math.min(x1 - 0.5 * S, xOf(Math.min(sc.starts[b + 1], n.t + n.hold)) + (n.t + n.hold > sc.starts[b + 1] ? 1.2 * S : 0)) - hx;
        if (held > 1.6 * S) { g.globalAlpha = 0.3; g.fillRect(hx + 0.6 * S, hy - 0.16 * S, held - 0.6 * S, 0.32 * S); g.globalAlpha = 1; }
        head(g, hx, hy, false);
        if (n.mark) {
          // Signs that would touch stand one before the other.
          const col = [0, 1, 2].find(k => !signs.some(([q, at]) => q === k && Math.abs(at - hy) < 2.4 * S)) ?? 2;
          signs.push([col, hy]);
          (n.mark === '#' ? sharp : n.mark === 'b' ? flat : natural)(g, hx - (1.35 + 0.85 * col) * S - (shifted && up ? 1.18 * S : 0), hy);
        }
        seen?.push({ bar: b, staff, midis: [n.midi], x: hx, ys: [hy], k: 1, t: n.t, end: n.t + n.hold, hand: n.hand });
      });
      const [hi, lo] = [Math.min(...ys), Math.max(...ys)];
      stroke(g, 0.13, () => { g.moveTo(stem, up ? lo : hi); g.lineTo(stem, up ? hi - 2.9 * S : lo + 2.9 * S); });
    }
    bx += wide;
    const last = b === sc.bars.length - 1;
    if (!sc.open || last || b === to - 1) g.fillRect(bx - (last ? 4 : 0.6), y, last ? 3 : 1.2, bottom - y);
    if (last) g.fillRect(bx - 6.5, y, 1.1, bottom - y);
  }
}

// One page of the song at (ox, 0); `side` is which side its spine is on, for the paper's shading.
function drawPage(g, sc, n, ox, side, seen) {
  const { w, h } = PAGE;
  g.save();
  g.translate(ox, 0);
  const shade = g.createLinearGradient(side === 'left' ? w : 0, 0, side === 'left' ? 0 : w, 0);
  shade.addColorStop(0, '#d9d3c4'); shade.addColorStop(0.06, '#ebe6d9'); shade.addColorStop(0.2, PAPER); shade.addColorStop(1, '#f7f4ec');
  g.fillStyle = shade; g.fillRect(0, 0, w, h);
  const page = n === null ? null : sc.pages[n];
  if (page) {
    g.fillStyle = INK; g.strokeStyle = INK; g.lineCap = 'round'; g.lineJoin = 'round';
    let y = 104;
    if (n === 0) {
      g.textAlign = 'center'; g.textBaseline = 'alphabetic';
      g.font = `700 ${3.3 * S}px ${SERIF}`; g.fillText(sc.title, w / 2, 52);
      g.textAlign = 'right'; g.font = `italic ${1.75 * S}px ${SERIF}`; g.fillText(sc.credit, w - 22, 80);
      if (sc.marking) { g.textAlign = 'left'; g.font = `700 italic ${1.75 * S}px ${SERIF}`; g.fillText(sc.marking, 30, 110); }
      y = 150;
    }
    let bar = page.from;
    page.systems.forEach((count, k) => {
      const left = system(g, sc, 34, w - 20, y + k * 215, bar, bar + count, n === 0 && k === 0, seen);
      // A tie carried over a system break runs to the edge and starts again before the next system's first note.
      for (const t of left) tie(g, t.x, t.end + 0.7 * S, t.y, t.dir);
      bar += count;
    });
    if (n > 0) {
      g.font = `${1.7 * S}px ${SERIF}`; g.textBaseline = 'alphabetic'; g.textAlign = side === 'left' ? 'left' : 'right';
      g.fillText(String(n + 1), side === 'left' ? 24 : w - 24, h - 22);
    }
  }
  g.restore();
}

// One side of the open book (page `n`, or null for a blank page), with its half of the fold, at `ox` (by default where
// that side sits on a canvas of both pages).
export function drawSide(g, sc, n, side, ox = side === 'left' ? 0 : PAGE.w, seen = null) {
  drawPage(g, sc, n, ox, side, seen);
  g.fillStyle = 'rgba(60, 50, 35, 0.35)';
  g.fillRect(side === 'left' ? ox + PAGE.w - 1 : ox, 0, 1, PAGE.h);
}
export function drawSpread(g, sc, left, right) {
  drawSide(g, sc, left, 'left');
  drawSide(g, sc, right, 'right');
}

// A song's first page as it was printed, tall and whole, `width` pixels across, for picking the song: each line holds
// what a page of the open book holds. Up to seven lines fit on one page, a longer song starts with five.
export const FRONT = { w: 620, h: 877 };
export function drawFront(g, sc, width) {
  const { w, h } = FRONT, n = sc.pages.length, lines = sc.pages.slice(0, n > 7 ? 5 : n), side = 46, top = 168;
  // A longer song is set smaller. A staff space is a whole number of pixels and every staff line falls on one row of
  // them, so the lines are all as dark as each other (not on a page the size of a stamp, whose lines are finer than that).
  const px = width / w, set = Math.max(4.6, 6.4 - 0.2 * n) * px, whole = v => (set < 2 ? v : Math.round(v));
  // Never so large that the lines come within four spaces of each other.
  const most = ((h - 64 - top) * px) / (8 + sc.gap + (lines.length - 1) * (12 + sc.gap)), space = whole(set) > most ? Math.floor(most) : whole(set), k = space / px / S, snug = { ...sc, gap: whole(sc.gap * space) / space };
  const tall = (8 + sc.gap) * S * k, step = lines.length > 1 ? Math.min((h - 64 - top - tall) / (lines.length - 1), tall + 17 * S * k) : 0;
  g.save();
  g.scale(px, px);
  g.fillStyle = PAPER; g.fillRect(0, 0, w, h);
  g.fillStyle = INK; g.strokeStyle = INK; g.lineCap = 'round'; g.lineJoin = 'round'; g.textBaseline = 'alphabetic';
  g.textAlign = 'center'; g.font = `700 31px ${SERIF}`; g.fillText(sc.title, w / 2, 70);
  g.textAlign = 'right'; g.font = `15px ${SERIF}`; g.fillText([sc.by, sc.year].filter(Boolean).join(', '), w - side, sc.arranged ? 114 : 122);
  if (sc.arranged) { g.font = `italic 13.5px ${SERIF}`; g.fillText(`arranged by ${sc.arranged}`, w - side, 134); }
  g.textAlign = 'left'; g.font = `700 italic 13.5px ${SERIF}`; g.fillText(sc.marking, side + 14, 138);
  g.scale(k, k);
  lines.forEach(({ from, to }, i) => {
    const y = (Math.round((top + i * step) * px) + 0.5) / px / k;
    for (const t of system(g, snug, (side + 8) / k, (w - side) / k, y, from, to, !i)) tie(g, t.x, t.end + 0.7 * S, t.y, t.dir);
  });
  g.restore();
}

// What the desk shows now (the piano changes it as songs play); panels.js draws the desk's canvas from it.
export const sheetState = { song: 'golden-dreams', left: 0, right: 1 };
export function drawSheet(g) {
  const sc = score(sheetState.song);
  drawSpread(g, sc, sheetState.left, sheetState.right);
}
