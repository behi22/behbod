// The song's own pages, open and large, each note lit while it sounds; what you play yourself is written out note by note as it
// goes. A page turns in the moment between the last note on it and the first one on the next.
import { score } from './pure/sheet.js';
import { follow } from './pure/follow.js';
import { drawSide, PAGE } from './sheetdraw.js';
import { drawNotePage, placeNotes, headAt, NOTEPAGE, SPAN } from './notepage.js';
import { WORLDS, WORLD } from './pure/pianolooks.js';

const INK = WORLDS[WORLD].ink, AHEAD = 6;     // pages kept drawn: two open, two under the turn, and one each way on a phone
const el = (cls, ...kids) => { const e = document.createElement('div'); e.className = cls; e.append(...kids); return e; };
const calm = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };

export function makePages() {
  const L = el('ps-slot'), R = el('ps-slot'), front = el('ps-slot'), back = el('ps-slot'), flip = el('ps-flip', front, back), book = el('ps-book', L, R, flip), root = el('ps-pages', book); root.setAttribute('aria-hidden', 'true');
  const followers = new WeakMap(), pages = [];
  let scale = 1, single = false, wide = 0, uses = 0, turned = -1, written = null, shown = null, prints = 0;
  function fit() {
    const r = root.getBoundingClientRect(), shape = PAGE.w / PAGE.h; if (!r.width) return;
    single = r.width < r.height * 1.05;
    const h = Math.min(r.height - 4, (r.width - 24) / (single ? shape : 2 * shape)), w = h * shape;
    scale = (h / PAGE.h) * Math.min(2, devicePixelRatio || 1); wide = w;
    book.style.width = `${single ? w : 2 * w}px`; book.style.height = `${h}px`; R.hidden = single;
    L.style.left = '0'; L.style.width = R.style.width = flip.style.width = `${w}px`; R.style.left = `${w}px`; flip.style.left = single ? '0' : `${w}px`;
    for (const p of pages) { for (const c of [p.page, p.over]) { c.width = Math.round(PAGE.w * scale); c.height = Math.round(PAGE.h * scale); } p.key = ''; p.lit = ''; }
    written = null;
  }
  // A page that is drawn already, or the one longest unused drawn anew.
  function sheet(key, draw, keep = []) {
    let p = pages.find(q => q.key === key);
    if (!p) {
      const spare = pages.filter(q => !keep.includes(q)).sort((a, b) => a.used - b.used)[0];
      if (pages.length < AHEAD) { const page = document.createElement('canvas'), over = document.createElement('canvas'), box = el('ps-sheet', page, over); for (const c of [page, over]) { c.width = Math.round(PAGE.w * scale); c.height = Math.round(PAGE.h * scale); } p = { box, page, over, g: page.getContext('2d'), o: over.getContext('2d'), heads: [], lit: '' }; pages.push(p); } else p = spare;
      prints++; p.key = key; p.lit = ''; p.o.setTransform(1, 0, 0, 1, 0, 0); p.o.clearRect(0, 0, p.over.width, p.over.height); draw(p);
    }
    p.used = ++uses; return p;
  }
  const printed = (sc, F, n) => { const m = n !== null && n < sc.pages.length ? n : null, side = n !== null && n % 2 ? 'right' : 'left'; return sheet(`${sc.id}:${m === null ? `none ${side}` : n}`, p => { const marks = []; p.shift = 0; p.g.setTransform(scale, 0, 0, scale, 0, 0); drawSide(p.g, sc, m, side, 0, marks); p.heads = F.heads(marks); }, inUse()); };
  const slots = [L, R, front, back], inUse = () => pages.filter(p => slots.some(s => s.firstChild === p.box)), put = (slot, p) => { if (slot.firstChild !== p.box) slot.replaceChildren(p.box); };
  // The light on a page: a soft round one behind each head that sounds and the head itself in its hand's colour.
  function light(p, list, id, k0 = 1) {
    if (p.lit === id) return; p.lit = id;
    p.o.setTransform(1, 0, 0, 1, 0, 0); p.o.clearRect(0, 0, p.over.width, p.over.height); p.o.setTransform(k0, 0, 0, k0, 0, p.shift);
    for (const { x, y, k, who } of list) { const r = 15 * k, c = INK[who], glow = p.o.createRadialGradient(x, y, 0, x, y, r); glow.addColorStop(0, `${c}99`); glow.addColorStop(0.45, `${c}55`); glow.addColorStop(1, `${c}00`); p.o.fillStyle = glow; p.o.beginPath(); p.o.arc(x, y, r, 0, Math.PI * 2); p.o.fill(); }
    for (const { x, y, k, who } of list) { p.o.fillStyle = INK[who]; headAt(p.o, x, y, k * 1.35); }
  }
  const lights = (p, v) => { const on = p.heads.filter(h => v.lit.has(h.i) && v.at >= h.from).map(h => ({ ...h, who: v.lit.get(h.i) })); p.on = on.map(h => h.i); light(p, on, on.map(h => h.i + h.who).join(), scale); };
  function turn(k) {
    if (k === turned) return; turned = k;
    if (!k) { flip.style.visibility = 'hidden'; return; }
    const e = k < 0.5 ? 2 * k * k : 1 - 2 * (1 - k) * (1 - k);
    flip.style.visibility = 'visible'; flip.style.transform = `rotateY(${-180 * e}deg)`; flip.style.opacity = single ? String(Math.max(0, 1 - Math.max(0, e - 0.35) * 3)) : '1'; flip.style.setProperty('--shade', (0.3 * Math.sin(Math.PI * e)).toFixed(3));
  }
  return {
    el: root, fit, get single() { return single; }, get wide() { return wide; },
    // For the tests: the pages in view (the leaf's last), the notes lit on them, and how far the next turn has come.
    get open() { const seen = [L, ...(single ? [] : [R]), ...(turned > 0 ? [front] : [])].map(s => pages.find(p => p.box === s.firstChild)); return { keys: seen.map(p => p?.key), lit: seen.flatMap(p => p?.on || []), turned: Math.max(0, turned) }; },
    // `song`: its data, or null for what you play yourself (`own`); `lit`: whose each sounding note is, by its place in the song.
    draw(v) {
      if (!wide || (!v.song && v.seen === written)) return;
      written = v.song ? null : v.seen; if (!v.song) shown = null;
      if (v.song) {
        const had = prints, sc = score(v.song.id), F = followers.get(v.song) || followers.set(v.song, follow(v.song, sc)).get(v.song), now = F.open(v.at, single), { n } = now, k = calm.matches ? 0 : now.turn;
        const many = single ? sc.pages.length : sc.spreads.length, two = m => (single ? [m, null] : [2 * m, 2 * m + 1]);
        const [a, b] = two(n), next = n + 1 < many ? two(n + 1) : null;
        if (k && next) {
          put(L, printed(sc, F, single ? next[0] : a)); if (!single) put(R, printed(sc, F, next[1])); put(front, printed(sc, F, single ? a : b)); if (!single) put(back, printed(sc, F, next[0]));
        } else {
          // A new song's two pages are printed one to a picture and come up together, also when its buttons move the book in between.
          if (shown !== sc.id && !single && !k && ![a, b].some(m => pages.some(p => p.key === `${sc.id}:${m}`))) { printed(sc, F, a); return; }
          shown = sc.id;
          put(L, printed(sc, F, a)); if (!single) put(R, printed(sc, F, b));
        }
        turn(k);
        for (const p of inUse()) lights(p, v);
        // The next pages are drawn before they are needed, one at a time, in a picture that printed nothing else.
        if (!k && next && prints === had) for (const m of next) if (m !== null && !pages.some(p => p.key === `${sc.id}:${m < sc.pages.length ? m : 'none right'}`)) { printed(sc, F, m); break; }
        return;
      }
      // Your own notes, two lines to a page: the pages the last one is on.
      const page = SPAN * NOTEPAGE.lines, both = single ? 1 : 2, notes = v.own, last = notes.length ? notes.at(-1).t : 0, from = Math.floor(last / (page * both)) * page * both, k = (scale * PAGE.w) / NOTEPAGE.w; turn(0);
      [L, R].slice(0, both).forEach((slot, i) => {
        const a = from + i * page, mine = notes.filter(n => n.t >= a && n.t < a + page), p = sheet(`own:${v.run}:${a}:${mine.length}:${mine.filter(n => n.open).length}`, q => {
          q.shift = (q.page.height - NOTEPAGE.h * k) / 2; q.g.setTransform(1, 0, 0, 1, 0, 0); q.g.fillStyle = '#f4f1e8'; q.g.fillRect(0, 0, q.page.width, q.page.height); q.g.setTransform(k, 0, 0, k, 0, q.shift);
          q.places = placeNotes(mine, a); drawNotePage(q.g, q.places, { paper: '#f4f1e8', ink: '#16140f' });
        }, inUse());
        put(slot, p);
        const on = p.places.filter(q => q.note.open).map(q => ({ ...q, k: 1, who: q.note.midi < 60 ? 'left' : 'right' })); p.on = on.map(q => q.note.midi); light(p, on, `own${on.map(q => `${q.note.midi}@${q.x}`).join()}`, k);
      });
    },
  };
}
