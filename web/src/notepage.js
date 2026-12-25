// Notes written as they are played, for a song that has no printed pages and for what you play yourself: on the two staves,
// each head where it was struck in time, with a line after it as long as its key is held.
import { spell } from './pure/sheet.js';
import { trebleClef, bassClef, sharp } from './sheetdraw.js';

const TOP = { treble: 38, bass: 26 }, SPLIT = 60, GAP = 7;
export const NOTEPAGE = { w: 620, h: 560, lines: 2 };
const S = 7;                                // one staff space, as the printed pages have it

// Where a note stands on the page: `row`, the line it is on, `x` and `y`. `span`: the seconds a line holds.
export function placeNote(midi, t, span, from) {
  const { w } = NOTEPAGE, row = Math.floor((t - from) / span), staff = midi >= SPLIT ? 'treble' : 'bass', top = lineTop(row) + (staff === 'bass' ? (4 + GAP) * S : 0);
  return { row, staff, x: 86 + ((t - from) / span - row) * (w - 116), y: top + ((TOP[staff] - spell(midi).step) * S) / 2, top };
}
const lineTop = row => 78 + row * 252;

export function drawNotePage(g, { notes, bars = [], from, span, paper, ink }) {
  const { w, h, lines } = NOTEPAGE;
  g.fillStyle = paper; g.fillRect(0, 0, w, h);
  g.fillStyle = g.strokeStyle = ink; g.lineCap = 'round'; g.lineJoin = 'round';
  for (let r = 0; r < lines; r++) {
    const y = lineTop(r), low = y + (8 + GAP) * S;
    for (const top of [y, y + (4 + GAP) * S]) for (let l = 0; l < 5; l++) g.fillRect(30, top + l * S - 0.5, w - 50, 1);
    g.fillRect(29.4, y, 1.4, low - y);
    trebleClef(g, 46, y + 3 * S); bassClef(g, 41, y + (5 + GAP) * S);
    for (const t of bars) if (t > from + r * span && t < from + (r + 1) * span) g.fillRect(placeNote(60, t, span, from).x - 9, y, 1, low - y);
  }
  for (const n of notes) {
    if (n.t < from || n.t >= from + span * lines) continue;
    const p = placeNote(n.midi, n.t, span, from), { step, sharp: sharpened } = spell(n.midi), top = TOP[p.staff], low = top - 8;
    for (let k = low - 2; k >= step; k -= 2) g.fillRect(p.x - S, p.top + ((top - k) * S) / 2 - 0.5, 2 * S, 1);
    for (let k = top + 2; k <= step; k += 2) g.fillRect(p.x - S, p.top + ((top - k) * S) / 2 - 0.5, 2 * S, 1);
    // The line of a long note stops at the end of its row.
    const long = Math.min((n.hold / span) * (w - 116), w - 24 - p.x);
    if (long > S) { g.globalAlpha = 0.28; g.fillRect(p.x, p.y - 1.6, long, 3.2); g.globalAlpha = 1; }
    if (sharpened) sharp(g, p.x - 1.5 * S, p.y);
    headAt(g, p.x, p.y);
  }
}
export function headAt(g, x, y, k = 1) { g.save(); g.translate(x, y); g.rotate(-0.38); g.beginPath(); g.ellipse(0, 0, 0.62 * S * k, 0.43 * S * k, 0, 0, Math.PI * 2); g.fill(); g.restore(); }
