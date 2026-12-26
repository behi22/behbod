// The song's pages and its notes, held together: which page each note is written on, which head on it lights while the note
// sounds, and when the pages turn: after the last note struck on them, before the first one struck on the next.
import { score } from './sheet.js';

const TURN = 0.5, AFTER = 0.05, BEFORE = 0.02;  // seconds: a turn at its longest, clear of the note before it and of the one after

// Both hands may strike the one key together, each from its own staff.
const spot = (hand, midi, bar, beat) => `${hand}${midi}:${bar}:${Math.round(beat * 1000)}`, struck = (midi, t) => `${midi}@${t}`;

// One for all who show the song: the screen at the piano and the sheet on its desk turn at the same moment.
const made = new WeakMap();
export function following(data) { let F = made.get(data); if (!F) made.set(data, F = follow(data, score(data.id))); return F; }

export function follow(data, sc) {
  const { notes } = data, where = new Map(), page = new Int16Array(notes.length), pageOf = bar => sc.pages.findIndex(p => bar < p.to);
  if (sc.played) sc.bars.forEach((b, i) => { for (const c of [...b.treble, ...b.bass]) for (const n of c.notes) where.set(struck(n.midi, n.t), i); });
  // BH-22's notes are not written: they go with the tune, an octave under them.
  const index = new Map(), barAt = t => { let i = 0; while (i + 1 < sc.bars.length && t >= sc.starts[i + 1]) i++; return i; };
  notes.forEach((n, i) => {
    const bar = n.bar ?? where.get(struck(n.who === 'bh22' ? n.midi - 12 : n.midi, n.t)) ?? barAt(n.t); page[i] = pageOf(bar);
    if (n.who !== 'bh22') index.set(sc.played ? struck(n.midi, n.t) : spot(n.hand, n.midi, n.bar, n.beat), i);
  });
  // The turns into every part but the first, the parts being pages or pairs of them.
  function turns(part, many) {
    const first = new Array(many).fill(Infinity), last = new Array(many).fill(-Infinity), out = [];
    notes.forEach((n, i) => { const p = part(page[i]); first[p] = Math.min(first[p], n.t); last[p] = Math.max(last[p], n.t); });
    for (let p = 1; p < many; p++) {
      const a = Math.max(...last.slice(0, p)), b = Math.min(...first.slice(p));
      const to = b - a > AFTER + BEFORE ? b - BEFORE : b > a ? (a + b) / 2 : b;
      out.push({ from: Math.min(to, Math.max(a + AFTER, to - TURN)), to });
    }
    return out;
  }
  const pages = turns(p => p, sc.pages.length), pairs = turns(p => p >> 1, sc.spreads.length);
  return {
    page,
    // What lies open at `t`, and how far the turn to the next has come (0 none, up to 1).
    open(t, single) {
      const list = single ? pages : pairs; let n = 0;
      while (n < list.length && t >= list[n].to) n++;
      const next = list[n];
      return { n, turn: next && t > next.from ? (t - next.from) / (next.to - next.from) : 0 };
    },
    // The heads of a page as it was drawn (`marks`, sheetdraw.js), each with the note it stands for. One tied over from the bar
    // before stands for the note that was struck there, and lights when its own bar begins.
    heads(marks) {
      const out = [];
      for (const m of marks) m.midis.forEach((midi, k) => {
        let i = index.get(sc.played ? struck(midi, m.t) : spot(m.staff === 'bass' ? 'L' : 'R', midi, m.bar, m.beat)), from = -Infinity;
        if (i === undefined && m.held) {
          const a = sc.starts[m.bar]; from = a + (m.beat / sc.bpb) * (sc.starts[m.bar + 1] - a);
          for (let j = 0; j < notes.length && notes[j].t < from + 0.1; j++) if (notes[j].midi === midi) i = j;
        }
        if (i !== undefined) out.push({ i, from, x: m.x, y: m.ys[k], k: m.k });
      });
      return out;
    },
  };
}
