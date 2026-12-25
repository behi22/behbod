// The song's own pages, open and large, each note lit while it sounds; what you play yourself is written out note by note as it
// goes. The pages turn by themselves, or go where you go.
import { score, spreadOfBar, barAt, spreadAt } from './pure/sheet.js';
import { drawSide, PAGE } from './sheetdraw.js';
import { drawNotePage, placeNote, headAt, NOTEPAGE } from './notepage.js';
import { isBlack } from './pure/pianokeys.js';

const SPAN = 6;                             // seconds on one line of a page written as it goes

export function makePages() {
  const el = document.createElement('div'); el.className = 'ps-pages'; el.setAttribute('aria-hidden', 'true');
  const leaves = [0, 1].map(i => {
    const leaf = document.createElement('div'); leaf.className = `ps-leaf ${i ? 'ps-r' : 'ps-l'}`;
    const page = document.createElement('canvas'), over = document.createElement('canvas'); leaf.append(page, over); el.append(leaf);
    return { leaf, page, over, g: page.getContext('2d'), o: over.getContext('2d'), marks: [], key: '' };
  });
  let scale = 1, single = false, wide = 0;
  function fit() {
    const r = el.getBoundingClientRect(), printed = PAGE.w / PAGE.h;
    single = r.width < r.height * 1.05;
    const h = Math.min(r.height - 8, (r.width - 24) / (single ? printed : 2 * printed)), w = h * printed;
    scale = (h / PAGE.h) * Math.min(2, devicePixelRatio || 1); wide = w;
    el.classList.toggle('one', single);
    for (const l of leaves) { l.leaf.style.width = `${w}px`; l.leaf.style.height = `${h}px`; for (const c of [l.page, l.over]) { c.width = Math.round(PAGE.w * scale); c.height = Math.round(PAGE.h * scale); } l.key = ''; }
  }
  // When each written note sounds: by the bar and the beat it is on.
  const timed = (sc, marks) => marks.map(m => { if (m.end) return m; const a = sc.starts[m.bar], long = sc.starts[m.bar + 1] - a; return { ...m, t: a + (m.beat / sc.bpb) * long, end: a + ((m.beat + m.dur) / sc.bpb) * long }; });
  function printed(l, sc, n, side) {
    const key = `${sc.id}:${n}`;
    if (l.key === key) return;
    l.key = key; const marks = [];
    l.g.setTransform(scale, 0, 0, scale, 0, 0); drawSide(l.g, sc, n, side, 0, marks);
    l.marks = timed(sc, marks);
  }
  function written(l, notes, bars, from, key) {
    if (l.key === key) return;
    l.key = key; l.marks = [];
    const k = (scale * PAGE.w) / NOTEPAGE.w;
    l.g.setTransform(scale, 0, 0, scale, 0, 0); l.g.fillStyle = '#f4f1e8'; l.g.fillRect(0, 0, PAGE.w, PAGE.h);
    l.g.setTransform(k, 0, 0, k, 0, (l.page.height - NOTEPAGE.h * k) / 2);
    drawNotePage(l.g, { notes, bars, from, span: SPAN, paper: '#f4f1e8', ink: '#16140f' });
  }
  const lightAt = (l, x, y, colour, k) => { l.o.fillStyle = colour + '66'; l.o.beginPath(); l.o.arc(x, y, k * 13, 0, Math.PI * 2); l.o.fill(); l.o.fillStyle = colour; headAt(l.o, x, y, k * 1.7); };
  return {
    el, fit, get single() { return single; }, get wide() { return wide; },
    draw(v) {
      const sc = v.song ? score(v.song.data.id) : null, C = v.colours;
      for (const l of leaves) { l.o.setTransform(1, 0, 0, 1, 0, 0); l.o.clearRect(0, 0, l.over.width, l.over.height); }
      if (sc) {
        const s = v.live ? spreadAt(sc, v.at) : spreadOfBar(sc, barAt(sc, v.at)), { left, right } = sc.spreads[s];
        // One page at a time on a narrow screen: the one the music is on.
        const bar = barAt(sc, v.at), on = single && right !== null && bar >= sc.pages[right].from ? right : left;
        printed(leaves[0], sc, single ? on : left, single && on % 2 ? 'right' : 'left'); if (!single) printed(leaves[1], sc, right, 'right');
        for (const l of leaves.slice(0, single ? 1 : 2)) {
          l.o.setTransform(scale, 0, 0, scale, 0, 0);
          for (const m of l.marks) {
            const yours = v.wants && Math.abs(m.t - v.wants.t) < 0.09, sounds = !yours && v.at >= m.t && v.at < m.end;
            if (!yours && !sounds) continue;
            m.ys.forEach((y, i) => { if (yours ? v.wants.keys.has(m.midis[i]) : true) lightAt(l, m.x, y, yours ? C.you : (m.hand ? m.hand === 'L' : m.staff === 'bass') ? C.left : C.right, m.k); });
          }
        }
        return;
      }
      // Your own notes, two lines to a page.
      const page = SPAN * NOTEPAGE.lines, both = single ? 1 : 2, notes = v.song ? v.song.data.notes : v.own, at = v.song ? v.at : v.ownAt, from = Math.floor(at / (page * both)) * page * both;
      leaves.slice(0, both).forEach((l, i) => {
        const a = from + i * page;
        written(l, notes, v.song?.data.bars, a, v.song ? `${v.song.data.id}:${a}` : `own:${v.ownRun}:${a}:${notes.length}`);
        const k = (scale * PAGE.w) / NOTEPAGE.w;
        l.o.setTransform(k, 0, 0, k, 0, (l.over.height - NOTEPAGE.h * k) / 2);
        for (const n of notes) if (n.t >= a && n.t < a + page && at >= n.t && at < n.t + n.hold) { const p = placeNote(n.midi, n.t, SPAN, a); lightAt(l, p.x, p.y, n.midi < 60 ? C.left : C.right, isBlack(n.midi) ? 0.95 : 1); }
      });
    },
  };
}
