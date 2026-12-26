// What you play yourself, written as it is played: on the two staves, each head where it was struck in time, with a line after
// it as long as its key was held.
import { spell } from './pure/sheet.js';
import { trebleClef, bassClef, sharp } from './sheetdraw.js';

const TOP = { treble: 38, bass: 26 }, SPLIT = 60, GAP = 7;
export const NOTEPAGE = { w: 420, h: 560, lines: 2 }, SPAN = 4;  // SPAN: seconds on one line
const S = 7, LEFT = 82;                     // one staff space, as the printed pages have it; where the notes begin
const lineTop = row => 96 + row * 248;

// Where each note stands on the page that begins at `from`, the notes in the order they were struck. One that would lie on
// another (D and D sharp stand on one line) goes beside it, a sharp one with room for its sign.
export function placeNotes(notes, from) {
  const { w } = NOTEPAGE, out = [];
  for (const note of notes) {
    const row = Math.floor((note.t - from) / SPAN), staff = note.midi >= SPLIT ? 'treble' : 'bass', { step, sharp: sharpened } = spell(note.midi), top = lineTop(row) + (staff === 'bass' ? (4 + GAP) * S : 0);
    const y = top + ((TOP[staff] - step) * S) / 2, room = (sharpened ? 2.5 : 1.25) * S; let x = LEFT + ((note.t - from) / SPAN - row) * (w - LEFT - 40);
    // Struck together, or on one line of the staff: the ones before it, from the left.
    for (const o of out.filter(o => o.row === row && o.staff === staff && Math.abs(o.step - step) < 2 && (o.step === step || note.t - o.note.t < 0.08)).sort((a, b) => a.x - b.x)) if (x < o.x + room && x > o.x - 1.25 * S - (o.sharpened ? 1.25 * S : 0)) x = o.x + room;
    out.push({ note, row, staff, step, sharpened, top, x: Math.min(x, w - 26), y });
  }
  return out;
}

export function drawNotePage(g, places, { paper, ink }) {
  const { w, h, lines } = NOTEPAGE;
  g.fillStyle = paper; g.fillRect(0, 0, w, h);
  g.fillStyle = g.strokeStyle = ink; g.lineCap = 'round'; g.lineJoin = 'round';
  for (let r = 0; r < lines; r++) {
    const y = lineTop(r), low = y + (8 + GAP) * S;
    for (const top of [y, y + (4 + GAP) * S]) for (let l = 0; l < 5; l++) g.fillRect(24, top + l * S - 0.5, w - 44, 1);
    g.fillRect(23.4, y, 1.4, low - y);
    trebleClef(g, 40, y + 3 * S); bassClef(g, 35, y + (5 + GAP) * S);
  }
  for (const { note, staff, step, sharpened, top, x, y } of places) {
    const high = TOP[staff], low = high - 8;
    for (let k = low - 2; k >= step; k -= 2) g.fillRect(x - S, top + ((high - k) * S) / 2 - 0.5, 2 * S, 1);
    for (let k = high + 2; k <= step; k += 2) g.fillRect(x - S, top + ((high - k) * S) / 2 - 0.5, 2 * S, 1);
    // The line of a long note stops at the end of its row.
    const long = note.open ? 0 : Math.min((note.hold / SPAN) * (w - LEFT - 40), w - 24 - x);
    if (long > S) { g.globalAlpha = 0.28; g.fillRect(x, y - 1.6, long, 3.2); g.globalAlpha = 1; }
    if (sharpened) sharp(g, x - 1.5 * S, y);
    headAt(g, x, y);
  }
}
export function headAt(g, x, y, k = 1) { g.save(); g.translate(x, y); g.rotate(-0.38); g.beginPath(); g.ellipse(0, 0, 0.62 * S * k, 0.43 * S * k, 0, 0, Math.PI * 2); g.fill(); g.restore(); }
