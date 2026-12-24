// The Shahnameh on the computer: a contents page of the fourteen stories and a page for each part, laid out once here
// for all three places that show it (the monitor's canvas, the seated desktop's window, the panel over the room), so
// they match. Sizes are in units of `u` pixels: the monitor and the window take one `u`, a phone and the panel others.
import { TALES } from './tales.js';
import { TALE_PICS } from './talepics.js';
import { picOf } from './storybook.js';

export const FACES = {
  ui: { family: "'JetBrains Mono', ui-monospace, Consolas, monospace", w: 0.6, b: 400 },
  title: { family: "'Archivo', 'Arial Black', sans-serif", w: 0.57, b: 800 },
  book: { family: "'Literata', Georgia, serif", w: 0.53, b: 400 },
  fa: { family: "'Noto Nastaliq Urdu', serif", w: 0.42, b: 500 },
};
export const INK = { head: '#f3f6fb', text: '#dfe4ec', soft: '#a7b1c2', dim: '#8793a8', gold: '#e9c987', accent: '#3ee6c4', dark: '#05110f', under: '#0c463c' };
export const ICONS = { back: 'M14.5 5.5L8 12l6.5 6.5', next: 'M9.5 5.5L16 12l-6.5 6.5', all: 'M4 5h6.5v6H4zM13.5 5H20v6h-6.5zM4 14h6.5v6H4zM13.5 14H20v6h-6.5z' };
// How big the monitor and the seated desktop draw it.
export const DESK_U = 1.2;

// Nastaliq sits low in its line: how far down it, in sizes, the middle of the letters is.
const MID = 1.14;

const tale = id => TALES.find(t => t.id === id) || null;
export const readerPic = (id, part) => picOf(TALE_PICS, id, part);
// `shelf` and `read` are how far down the contents and the part's words are scrolled, 0 to 1.
export const newReader = () => ({ story: null, part: 0, shelf: 0, read: 0 });

// `read:<id>` opens a story, `part:<n>`, `part:next` and `part:back` turn to a part (past the last one the next story
// starts, past the last story the contents come back), `contents` goes back to the fourteen.
export function readerGo(st, act) {
  const i = act.indexOf(':'), kind = i < 0 ? act : act.slice(0, i), arg = i < 0 ? '' : act.slice(i + 1), t = tale(st.story);
  const to = (story, part) => { const moved = st.story !== story || st.part !== part; st.story = story; st.part = part; st.read = 0; return moved; };
  if (kind === 'contents') return to(null, 0);
  if (kind === 'read' && tale(arg)) return to(arg, 0);
  if (kind !== 'part' || !t) return false;
  const n = arg === 'next' ? st.part + 1 : arg === 'back' ? st.part - 1 : /^\d+$/.test(arg) ? +arg : -1;
  if (n < 0 || (n >= t.parts.length && arg !== 'next')) return false;
  if (n < t.parts.length) return to(t.id, n);
  return to(TALES[TALES.indexOf(t) + 1]?.id ?? null, 0);
}

// Where a picture lies when it fills a w by h box: as much of it as fits, the slide along the side that does not chosen
// so that no head is cut at the box's edge, then so that the scene's biggest are in sight, then so that it is in the middle.
export function placePic(pic, w, h) {
  const k = Math.max(w / pic.w, h / pic.h), iw = pic.w * k, ih = pic.h * k;
  const most = Math.max(...pic.faces.map(f => f[2] * f[3]));
  const slide = (box, size, i) => {
    const seen = box / size, mid = pic.focus[i] + pic.focus[i + 2] / 2;
    let best = 0, least = Infinity;
    for (let n = 0; n <= 100; n++) {
      const a = (1 - seen) * n / 100, b = a + seen;
      let cost = Math.abs((a + b) / 2 - mid) * 0.8, worst = 0;
      for (const f of pic.faces) {
        const l = f[i], r = l + f[i + 2], own = Math.abs((l + r) / 2 - mid) <= pic.focus[i + 2] / 2;
        if (l >= a && r <= b) continue;
        if (r > a && l < b) { cost += 3; continue; }
        // Out of sight: the biggest head counts. Over the top it leaves a body without one, below the foot nothing of it.
        const lost = (own ? i && l >= b ? 0.7 : 1.1 : 0.2) * f[2] * f[3] / most;
        worst = Math.max(worst, lost); cost += lost * 0.05;
      }
      cost += worst;
      if (cost < least - 1e-9) { least = cost; best = a; }
    }
    return -best * size;
  };
  return { x: iw > w + 0.5 ? slide(w, iw, 0) : 0, y: ih > h + 0.5 ? slide(h, ih, 1) : 0, w: iw, h: ih };
}

// How much of a w by h box to give a painting, its height (`i` 1) or its width (0) anywhere from `least` to `most`: the
// largest that cuts the fewest heads.
export function roomFor(pic, w, h, i, least, most) {
  let best = most, fewest = Infinity;
  if (most <= 0) return 0;
  for (let size = most; pic && size >= least; size -= most / 100) {
    const [bw, bh] = i ? [w, size] : [size, h], p = placePic(pic, bw, bh);
    const cut = pic.faces.filter(([x, y, fw, fh]) => {
      const seen = Math.max(0, Math.min(bw, p.x + (x + fw) * p.w) - Math.max(0, p.x + x * p.w)) * Math.max(0, Math.min(bh, p.y + (y + fh) * p.h) - Math.max(0, p.y + y * p.h)) / (fw * fh * p.w * p.h);
      return seen > 0.05 && seen < 0.95;
    }).length;
    if (cut < fewest) { fewest = cut; best = size; }
  }
  return best;
}

// Text broken at spaces to a width; `even` makes the lines of a heading much the same length.
export function breakLines(s, width, wide, even = false) {
  const fill = room => {
    const out = [];
    for (const word of s.split(' ')) { const last = out.at(-1); if (last !== undefined && wide(`${last} ${word}`) <= room) out[out.length - 1] = `${last} ${word}`; else out.push(word); }
    return out;
  };
  const lines = fill(width);
  if (!even || lines.length < 2) return lines;
  let lo = width / lines.length, hi = width;
  for (let i = 0; i < 12; i++) { const mid = (lo + hi) / 2, t = fill(mid); if (t.length === lines.length && t.every(l => wide(l) <= mid)) hi = mid; else lo = mid; }
  return fill(hi);
}

// Without a page to measure in (the tests): every letter as wide as the face's average.
const guess = (s, face, px) => s.length * px * FACES[face].w;

// box: { x, y, w, h } in pixels. Gives { page, tone, view, height, fixed, flow }: what stands still, and what scrolls
// inside `view` over `height`. A text's `y` is the top of its first line; `x` its right edge when it is right-aligned.
export function readerLayout(box, st, { u = 1, measure = guess } = {}) {
  const W = box.w / u, H = box.h / u, t = tale(st.story);
  const width = (s, face, px, b = FACES[face].b) => measure(s, face, px * u, b) / u;
  const text = (s, face, px, lh, x, y, c, o = {}) => ({ k: 'text', lines: [].concat(s), face, px, lh, x, y, c, b: FACES[face].b, align: 'left', tag: 'div', ...o });
  const broken = (s, face, px, room, even) => breakLines(s, room, l => width(l, face, px), even);
  const L = (t ? partPage : contentsPage)({ W, H, st, t, text, width, broken });
  // From units at the page's corner to pixels where the box is.
  const put = n => {
    const m = { ...n, x: box.x + n.x * u, y: box.y + n.y * u };
    for (const key of ['w', 'h', 'r', 'px', 'lh', 'size', 'inset']) if (n[key] !== undefined) m[key] = n[key] * u;
    if (n.kids) m.kids = n.kids.map(put);
    return m;
  };
  return { page: t ? 'part' : 'contents', tone: L.tone || null, view: put(L.view), height: L.height * u, fixed: L.fixed.map(put), flow: L.flow.map(put) };
}

function contentsPage({ W, H, text, width, broken }) {
  const short = H < 260, narrow = W < 560, rows = short || narrow, pad = narrow ? 16 : 26, gap = rows ? 14 : 20, flow = [];
  let y = short ? 10 : narrow ? 14 : 18;
  const big = short ? 16 : narrow ? 22 : 25, fa = short ? 17 : narrow ? 25 : 30, spare = W - 2 * pad - width('شاهنامه', 'fa', fa) - 20;
  const name = 'Stories from the Book of Kings', what = 'Fourteen of them, in the order they happen.', head = broken(name, 'title', big, spare, true), lh = big * 1.2;
  flow.push(text(head, 'title', big, lh, pad, y, INK.head, { tag: 'h2' }));
  flow.push(text('شاهنامه', 'fa', fa, fa * 2, W - pad, y + lh / 2 - fa * MID, INK.gold, { align: 'right' }));
  y += head.length * lh;
  // What they are goes beside the name where there is room for it, so the paintings start higher; else under it.
  const beside = width(name, 'title', big) + 18, on = beside + width(what, 'book', 14.5) <= spare;
  if (on) flow.push(text(what, 'book', 14.5, lh, pad + beside, y - lh + 1, INK.soft, { tag: 'p' }));
  else if (!short) { flow.push(text(what, 'book', 14.5, 20, pad, y + 3, INK.soft, { tag: 'p' })); y += 23; }
  y += short ? 10 : 18;
  const least = rows ? 330 : 205, cols = Math.max(1, Math.floor((W - 2 * pad + gap) / (least + gap))), cw = (W - 2 * pad - (cols - 1) * gap) / cols;
  const cards = TALES.map(t => (rows ? rowCard : posterCard)(t, cw, { short, text, width, broken }));
  for (let i = 0; i < cards.length; i += cols) {
    const line = cards.slice(i, i + cols), h = Math.max(...line.map(c => c.h));
    line.forEach((c, j) => {
      const x = pad + j * (cw + gap);
      flow.push({ ...c, x, y, w: cw, h, kids: c.kids.map(n => ({ ...n, x: n.x + x, y: n.y + y })) });
    });
    y += h + (rows ? 12 : 24);
  }
  return { view: { x: 0, y: 0, w: W, h: H }, height: y + (short ? 0 : 6), fixed: [], flow };
}
const card = (t, h, kids) => ({ k: 'button', look: 'card', act: `read:${t.id}`, say: `${t.tab}. ${t.line}`, r: 8, h, kids });

// A story on the contents page: its painting with its Persian name written over the foot of it, its short name, what it is about.
function posterCard(t, w, { text, width, broken }) {
  const ph = Math.round(w * 0.82), px = Math.min(24, 24 * (w - 24) / width(t.fa, 'fa', 24));
  const name = broken(t.tab, 'title', 16, w), line = broken(t.line, 'book', 14, w), y = ph + 10, ly = y + name.length * 19.5 + 4;
  return card(t, ly + line.length * 19, [
    { k: 'pic', x: 0, y: 0, w, h: ph, r: 8, pic: readerPic(t.id, 'cover'), foot: true },
    text(t.fa, 'fa', px, px * 2, w - 12, ph - px * 2 - 2, INK.head, { align: 'right', shade: true }),
    text(name, 'title', 16, 19.5, 0, y, INK.head, { tag: 'b' }),
    text(line, 'book', 14, 19, 0, ly, INK.soft),
  ]);
}
// The same on a phone: the painting on the left, the words beside it.
function rowCard(t, w, { short, text, width, broken }) {
  const pw = short ? 92 : 118, tx = pw + 14, room = w - tx, npx = short ? 14 : 16.5, nh = short ? 17 : 20, lpx = short ? 12.5 : 14, lh = short ? 16 : 19;
  const fa = short ? 15 : 19, px = Math.min(fa, fa * room / width(t.fa, 'fa', fa));
  const name = broken(t.tab, 'title', npx, room), line = broken(t.line, 'book', lpx, room);
  const words = name.length * nh + px * 2 + 2 + line.length * lh, h = Math.max(short ? 92 : 140, words), y = (h - words) / 2, fy = y + name.length * nh;
  return card(t, h, [
    { k: 'pic', x: 0, y: 0, w: pw, h, r: 8, pic: readerPic(t.id, 'cover') },
    text(name, 'title', npx, nh, tx, y, INK.head, { tag: 'b' }),
    text(t.fa, 'fa', px, px * 2, tx, fy, INK.gold),
    text(line, 'book', lpx, lh, tx, fy + px * 2 + 2, INK.soft),
  ]);
}

// A part: its painting down the left as wide as it needs, its words beside it, and the way on along the bottom. On a
// phone, and in any box taller than it is wide, the painting lies across the top and scrolls away with the words, the
// first few lines of them in sight under it. `tight`: where a phone has no room for a row along the top as well.
function partPage({ W, H, st, t, text, width, broken }) {
  const p = t.parts[st.part], pic = readerPic(t.id, st.part), low = H < 260, side = W >= 520 && (low || (W >= 620 && W > H * 1.2)), short = side && low, tight = !side && H < 540, roomy = W >= 620, fixed = [], flow = [];
  const gap = tight ? 14 : 18, shape = pic ? pic.w / pic.h : 0.75, bar = short ? 44 : tight ? 90 : roomy ? 84 : 108, top = short || tight ? 0 : roomy ? 64 : 58;
  const pad = short ? 18 : roomy ? 30 : 16, right = W - (roomy && !short ? 28 : 16), hpx = short ? 19 : tight ? 21 : roomy ? 27 : 24, most = short ? 15 : roomy && H > 560 ? 20 : 16;
  // Along the top: back to all the stories, and the name of the one being read, as a book has it over its pages. In a
  // column too narrow for both its names the English one goes over the heading.
  const allw = width('All stories', 'ui', 14.5) + 62;
  const names = room => { const spare = room - allw - 16, px = Math.min(20, 20 * spare / width(t.fa, 'fa', 20)), fw = width(t.fa, 'fa', px); return { px, fw, both: roomy && !short && width(t.title, 'book', 14.5) <= spare - fw - 18 }; };
  // The heading and the words in a column this wide.
  const words = (room, px) => ({ px, over: names(room).both ? [] : [width(t.title, 'book', 14.5) <= room - (tight ? width(t.fa, 'fa', 17) + 16 : 0) ? t.title : t.tab], head: broken(p.h, 'title', hpx, room, true), body: p.p.map(s => broken(s, 'book', px, room)) });
  const over = o => o.over.length && o.over.length * (tight ? 28 : 20) + 4;
  const fits = o => 26 + over(o) + o.head.length * hpx * 1.14 + o.body.reduce((n, l) => n + l.length * o.px * 1.56, 0) + (o.body.length - 1) * 10 <= H - top - bar;
  let pane, say = words(right - pad, most);
  if (!side) {
    const room = H - top - bar, tall = Math.min(W / shape, 0.6 * room, Math.max(W * 0.3, room - gap - (tight ? 8 : 12) - over(say) - say.head.length * hpx * 1.14 - 4 * most * 1.56));
    pane = { x: 0, y: top, w: W, h: roomFor(pic, W, H, 1, tall * 0.86, tall) };
  } else {
    pane = { x: 0, y: 0, w: Math.min(Math.max(H * shape, Math.min(W * 0.34, H * shape / 0.84)), W * 0.54, short ? W - 380 : Math.max(W * 0.34, W - 560)), h: H };
    say = words(right - pane.w - pad, most);
    // The words stay one size from part to part: a long one takes room from a wide painting, and only the longest few
    // are set a little smaller, so none has to be scrolled.
    while (!short && !fits(say) && (pane.w > W * 0.34 || say.px > 14)) {
      if (pane.w > W * 0.34) { pane.w = Math.max(W * 0.34, pane.w - W * 0.02); say = words(right - pane.w - pad, most); } else say = words(right - pane.w - pad, say.px - 0.5);
    }
    pane.w = roomFor(pic, W, H, 0, pane.w * 0.9, pane.w);
    say = words(right - pane.w - pad, say.px);
  }
  const x0 = side ? pane.w + pad : pad, room = right - x0;
  (side ? fixed : flow).push({ k: 'pic', ...pane, r: 0, pic, pan: true, main: true });

  if (top) {
    const h = 44, ty = roomy ? 14 : 8, up = names(room);
    fixed.push({ k: 'button', look: 'line', act: 'contents', say: 'All stories', x: x0, y: ty, w: allw, h, r: h / 2, kids: [
      { k: 'icon', d: 'all', x: x0 + 17, y: ty + h / 2 - 8.5, size: 17, c: INK.text }, text('All stories', 'ui', 14.5, h, x0 + 42, ty, INK.text)] });
    fixed.push(text(t.fa, 'fa', up.px, up.px * 2, right, ty + h / 2 - up.px * MID, INK.gold, { align: 'right' }));
    if (up.both) fixed.push(text(t.title, 'book', 14.5, h, right - up.fw - 16, ty, INK.soft, { align: 'right' }));
  }
  const view = { x: side ? pane.w : 0, y: top, w: side ? W - pane.w : W, h: H - top - bar };
  let y = side ? top + (short ? 8 : 12) : top + pane.h + gap;
  if (short && say.head.length === 1 && width(p.h, 'title', hpx) + width(t.title, 'book', 14.5) + 24 <= room) flow.push(text(t.title, 'book', 14.5, hpx * 1.14, right, y, INK.soft, { align: 'right' }));
  else if (say.over.length) {
    flow.push(text(say.over, 'book', 14.5, 20, x0, y, INK.soft));
    if (tight && width(say.over[0], 'book', 14.5) + width(t.fa, 'fa', 17) + 12 <= room) flow.push(text(t.fa, 'fa', 17, 34, right, y + 10 - 17 * MID, INK.gold, { align: 'right' }));
    y += over(say) - (short ? 3 : 0);
  }
  flow.push(text(say.head, 'title', hpx, hpx * 1.14, x0, y, INK.head, { tag: 'h3' }));
  y += say.head.length * hpx * 1.14 + (short ? 5 : tight ? 8 : 12);
  for (const lines of say.body) { flow.push(text(lines, 'book', say.px, say.px * 1.56, x0, y, INK.text, { tag: 'p' })); y += lines.length * say.px * 1.56 + 10; }

  fixed.push(...wayOn({ t, st, text, width, broken, roomy, short, tight, x0, right, H }));
  return { tone: pic?.tone, view, height: y - 10 - view.y + (side ? 2 : 22), fixed, flow };
}

// The way on: back a part, where you are in the story (each piece of the line opens its part), and what comes next, by
// name. With no row along the top, all the stories are a button down here. `tip`: the part's name, written over the line
// while the mouse is on its piece. A piece is hit over its whole height and half the gap on each side (`inset`).
function wayOn({ t, st, text, width, broken, roomy, short, tight, x0, right, H }) {
  const out = [], n = t.parts.length, last = st.part === n - 1, after = TALES[TALES.indexOf(t) + 1], beside = roomy || short;
  const h = short ? 36 : tight ? 44 : 54, y = H - h - (short ? 4 : tight ? 8 : 16), step = h + (short || tight ? 10 : 14), icon = short ? 18 : tight ? 20 : 22;
  const round = (d, act, say, x) => out.push({ k: 'button', look: 'line', act, say, x, y, w: h, h, r: h / 2, kids: [{ k: 'icon', d, x: x + (h - icon) / 2 - (d === 'back' ? 1 : 0), y: y + (h - icon) / 2, size: icon, c: INK.text }] });
  let x = x0;
  if (short || tight) { round('all', 'contents', 'All stories', x); x += step; }
  if (st.part > 0) { round('back', 'part:back', `Back: ${t.parts[st.part - 1].h}`, x); x += step; }
  // The line stands between the two on a wide page, its count over it; over them on a phone, its count beside it. Between
  // them it keeps room for every piece to be hit.
  const gap = beside ? 6 : 4, least = Math.max(short ? 0 : 200, n * 18 + (n - 1) * gap), aside = beside ? least + (x > x0 ? 34 : 26) : 0;
  const [kind, names] = !last ? ['Next part', [t.parts[st.part + 1].h]] : after ? ['Next story', [after.title, after.tab]] : ['The end', ['Back to all stories', 'All stories']];
  // What it opens, by name: under what it is, in two lines if need be, or in two words when that cannot fit.
  const small = short ? 10 : tight ? 11 : 12, edge = short ? 20 : roomy ? 26 : 22, room = right - x - aside - 2 * edge - 28, fits = l => l.every(s => width(s, 'title', px) <= room);
  const brief = last && !after ? 'All stories' : kind;
  let px = short ? 13.5 : 16, name;
  while (!(name = names.find(s => fits([s]))) && px > 13.5) px -= 0.5;
  let lines = name ? [name] : [];
  if (!name && !short) { name = names.find(s => { const l = broken(s, 'title', px, room, true); if (l.length === 2 && fits(l)) lines = l; return lines.length; }); }
  const kinds = lines.length < 2 || !tight, lh = lines.length > 1 ? px + 2 : px + 3, words = (kinds ? small + 3 : 0) + (lines.length ? 1 + lines.length * lh : 0);
  const nw = beside ? Math.max(...lines.map(s => width(s, 'title', px)), width(name ? kind : brief, name ? 'ui' : 'title', name ? small : px)) + 2 * edge + 28 : right - x, tx = right - nw + edge, ty = y + (h - words) / 2;
  const kids = name ? [...(kinds ? [text(kind, 'ui', small, small + 3, tx, ty, INK.under)] : []), text(lines, 'title', px, lh, tx, ty + words - lines.length * lh, INK.dark)] : [text(brief, 'title', px, h, tx, y, INK.dark)];
  out.push({ k: 'button', look: 'go', act: 'part:next', say: name ? `${kind}: ${name}` : brief, x: right - nw, y, w: nw, h, r: h / 2, kids: [...kids, { k: 'icon', d: 'next', x: right - edge - icon * 0.75, y: y + (h - icon) / 2, size: icon, c: INK.dark }] });
  const count = `Part ${st.part + 1} of ${n}`, lx = beside ? x + (x > x0 ? 8 : 0) : x0 + width(count, 'ui', 14) + 14, lr = beside ? right - nw - 26 : right, ly = short ? y + h / 2 : roomy ? y + h / 2 + 14 : y - 19, sw = (lr - lx - (n - 1) * gap) / n;
  if (beside && sw < 10) return [...out, text(short ? `${st.part + 1} of ${n}` : count, 'ui', 14, h, lx, y, INK.dim)];
  if (!short) out.push(roomy ? text(count, 'ui', 14, 18, lx, ly - 36, INK.dim, { id: 'where' }) : text(count, 'ui', 14, 18, x0, ly - 9, INK.dim));
  t.parts.forEach((p, i) => { const say = `Part ${i + 1}: ${p.h}`; out.push({ k: 'button', look: 'piece', act: `part:${i}`, say, tip: roomy && !short && lr - lx > 190 ? broken(say, 'ui', 14, lr - lx, true) : null, on: i === st.part, past: i < st.part, x: lx + i * (sw + gap) - gap / 2, y: ly - 18, w: sw + gap, h: 36, inset: gap / 2, r: 3, kids: [] }); });
  return out;
}
