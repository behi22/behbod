// Shows the Shahnameh reader as pure/reader.js lays it out: drawn on a canvas for the monitor, built in HTML for the
// seated desktop's window and for the panel over the room. The desktop's wallpapers are the same paintings.
import { FACES, INK, ICONS, readerLayout, readerPic, placePic } from './pure/reader.js';
import { WALLS } from './pure/desktop.js';
import { picFile } from './pure/storybook.js';
import { TALES } from './pure/tales.js';
import { bookFace } from './bookface.js';

const fontOf = (face, px, b) => `${b} ${px}px ${FACES[face].family}`;
let pen = null, fonts = 0, bookIn, pageIn = null;
const widths = new Map(), bookHere = new Promise(done => { bookIn = done; });
const again = () => { widths.clear(); fonts++; };
export function measure(s, face, px, b) {
  const font = fontOf(face, px, b), key = font + s;
  if (face === 'book' && bookIn) { bookFace().then(again).then(bookIn); bookIn = null; }
  if (!widths.has(key)) { pen ||= document.createElement('canvas').getContext('2d'); pen.font = font; widths.set(key, pen.measureText(s).width); }
  return widths.get(key);
}
// Laid out in the typefaces standing in, it is laid out again (`fn`) when the page's own are here, and once more when
// the stories' is, which is fetched with the first of their words measured.
export function whenFonts(fn) {
  pageIn ||= Promise.all([['title', TALES[0].title], ['fa', TALES[0].fa], ['ui', 'Next']].map(([f, s]) => document.fonts?.load(fontOf(f, 20, FACES[f].b), s))).then(again, () => {});
  pageIn.then(fn); bookHere.then(fn);
}

// The page behind the words: the window's own colour, leaning to the painting's.
const PLAIN = '#0b111a';
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const paper = tone => { if (!tone) return PLAIN; const a = rgb(PLAIN), b = rgb(tone); return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * 0.5)).join(',')})`; };
const FOOT = [[0, 'rgba(4,7,12,0)'], [0.45, 'rgba(4,7,12,.55)'], [1, 'rgba(4,7,12,.9)']];

// A wallpaper's painting laid over a w by h desktop, dimmed so the windows and the dock stand out: { pic, at }, or null.
export const WALL_SHADE = [[0, 'rgba(5,8,14,.42)'], [0.55, 'rgba(5,8,14,.3)'], [1, 'rgba(5,8,14,.55)']];
export function wallOf(id, w, h) {
  const pic = Object.hasOwn(WALLS, id) && readerPic(...WALLS[id]);
  return pic ? { pic, at: placePic(pic, w, h) } : null;
}

// ---------- the monitor ----------
function rounded(g, { x, y, w, h, r = 0 }) {
  g.beginPath();
  if (!r) g.rect(x, y, w, h);
  else { g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
}
function drawNode(g, n, picture) {
  g.save();
  if (n.k === 'pic') {
    rounded(g, n); g.clip();
    g.fillStyle = n.pic?.tone || PLAIN; g.fillRect(n.x, n.y, n.w, n.h);
    const p = n.pic && placePic(n.pic, n.w, n.h), im = p && picture(picFile(n.pic, Math.max(p.w, p.h)));
    if (im) g.drawImage(im, n.x + p.x, n.y + p.y, p.w, p.h);
    if (n.foot) { const s = g.createLinearGradient(0, n.y + n.h * 0.62, 0, n.y + n.h); for (const [at, c] of FOOT) s.addColorStop(at, c); g.fillStyle = s; g.fillRect(n.x, n.y, n.w, n.h); }
  } else if (n.k === 'text') {
    g.font = fontOf(n.face, n.px, n.b); g.fillStyle = n.c; g.textAlign = n.align; g.textBaseline = 'alphabetic'; g.direction = n.face === 'fa' ? 'rtl' : 'ltr';
    if (n.shade) { g.shadowColor = 'rgba(0,0,0,.8)'; g.shadowBlur = n.px * 0.5; }
    const m = g.measureText('x'), up = n.lh / 2 + (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2;
    n.lines.forEach((l, i) => g.fillText(l, n.x, n.y + up + i * n.lh));
  } else if (n.k === 'icon') {
    g.translate(n.x, n.y); g.scale(n.size / 24, n.size / 24);
    g.strokeStyle = n.c; g.lineWidth = 2.2; g.lineCap = 'round'; g.lineJoin = 'round'; g.stroke(new Path2D(ICONS[n.d]));
  } else {
    if (n.look === 'go') { rounded(g, n); g.fillStyle = INK.accent; g.fill(); }
    if (n.look === 'line') { rounded(g, n); g.fillStyle = 'rgba(255,255,255,.06)'; g.fill(); g.strokeStyle = 'rgba(255,255,255,.2)'; g.lineWidth = 1; g.stroke(); }
    if (n.look === 'piece') { const h = n.h * 0.2, x = n.x + n.inset, w = n.w - 2 * n.inset; g.fillStyle = n.on ? INK.accent : n.past ? 'rgba(62,230,196,.45)' : 'rgba(255,255,255,.2)'; rounded(g, { x, y: n.y + (n.h - h) / 2, w, h, r: h / 2 }); g.fill(); }
    for (const c of n.kids) drawNode(g, c, picture);
  }
  g.restore();
}
// `picture(src)`: the picture once it has arrived, or null.
export function drawReader(g, box, L, st, picture) {
  const V = L.view, down = Math.max(0, L.height - V.h) * (st.story ? st.read : st.shelf), bg = paper(L.tone);
  g.save();
  g.fillStyle = bg; g.fillRect(box.x, box.y, box.w, box.h);
  for (const n of L.fixed) drawNode(g, n, picture);
  g.beginPath(); g.rect(V.x, V.y, V.w, V.h); g.clip();
  g.translate(0, -down);
  for (const n of L.flow) if (n.y - down < V.y + V.h && n.y + (n.h ?? n.lh * n.lines.length) - down > V.y) drawNode(g, n, picture);
  g.restore();
}

// ---------- the page ----------
const CSS = `
.rd { position: absolute; overflow: hidden; transition: background-color .5s; touch-action: pan-y pinch-zoom; -webkit-tap-highlight-color: transparent; }
.rd *, .rd *::before { box-sizing: border-box; margin: 0; }
.rd-flow { position: absolute; overflow: hidden auto; overscroll-behavior: contain; scrollbar-width: thin; scrollbar-color: rgba(255,255,255,.22) transparent; }
.rd-flow:focus { outline: none; }
.rd-flow.more { -webkit-mask-image: linear-gradient(#000 calc(100% - 44px), transparent); mask-image: linear-gradient(#000 calc(100% - 44px), transparent); }
.rd .rd-t { position: absolute; z-index: 1; display: block; margin: 0; white-space: pre; text-align: left; font-style: normal; letter-spacing: 0; }
.rd-pic { position: absolute; overflow: hidden; z-index: 0; }
.rd-pic img { position: absolute; max-width: none; opacity: 0; transition: opacity .45s; -webkit-user-drag: none; }
.rd-pic img.here { opacity: 1; }
.rd-pic.foot::before { content: ''; position: absolute; inset: 0; z-index: 1; background: linear-gradient(transparent 62%, rgba(4,7,12,.55) 79%, rgba(4,7,12,.9)); }
.rd button { position: absolute; padding: 0; border: 0; border-radius: 0; background: none; color: inherit; font: inherit; line-height: 1; text-align: left; cursor: pointer; }
.rd button svg { position: absolute; fill: none; stroke-width: 2.2; stroke-linecap: round; stroke-linejoin: round; }
.rd .rd-line { background: rgba(255,255,255,.06); box-shadow: inset 0 0 0 1px rgba(255,255,255,.2); }
.rd .rd-line:hover { background: rgba(255,255,255,.12); box-shadow: inset 0 0 0 1px rgba(255,255,255,.4); }
.rd .rd-go { background: ${INK.accent}; } .rd .rd-go:hover { background: #6ff0d6; }
.rd .rd-piece::before { content: ''; position: absolute; left: var(--in); right: var(--in); top: 40%; height: 20%; border-radius: 9px; background: rgba(255,255,255,.2); }
.rd .rd-piece.past::before { background: rgba(62,230,196,.45); } .rd .rd-piece.on::before { background: ${INK.accent}; }
.rd .rd-piece:hover::before { background: #fff; }
.rd-card .rd-pic { transition: box-shadow .2s; } .rd-card .rd-pic img { transition: opacity .45s, scale .5s cubic-bezier(.2,.8,.2,1); }
.rd-card:hover .rd-pic, .rd-card:focus-visible .rd-pic, .rd.keys .rd-card.pick .rd-pic { box-shadow: 0 0 0 2px ${INK.accent}; }
.rd-card:hover .rd-pic img { scale: 1.035; }
.rd button:focus-visible { outline: 2px solid ${INK.accent}; outline-offset: 3px; } .rd .rd-card:focus-visible { outline: none; }
.rd-turn .rd-flow > .rd-t { animation: rd-in .4s ease-out both; }
@keyframes rd-in { from { opacity: 0; transform: translateY(6px); } }
.rd-said { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
@media (prefers-reduced-motion: reduce) { .rd *, .rd *::before { transition: none !important; animation: none !important; } }
`;
const el = (tag, cls) => { const e = document.createElement(tag); if (cls) e.className = cls; return e; };
const SVG = 'http://www.w3.org/2000/svg';
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// `state`: the reader's own (pure/reader.js newReader). `go(act)` does what a button says, then the owner calls show().
// The one element is kept for good, so its pictures stay while the desktop is rebuilt around it. `live`: the line a
// screen reader hears, where the owner keeps one of its own.
export function makeReaderView({ state, go, tabs = true, live = null }) {
  if (!document.getElementById('rd-css')) { const s = el('style'); s.id = 'rd-css'; s.textContent = CSS; document.head.append(s); }
  const root = el('div', 'rd'), flow = el('div', 'rd-flow'), said = live || el('div', 'rd-said');
  if (!live) { said.setAttribute('aria-live', 'polite'); root.append(said); }
  flow.tabIndex = -1;
  let key = '', at = '', k = 1, pick = 0, swipe = null, reload = [];
  const act = a => { const was = state().story; if (was) pick = TALES.findIndex(t => t.id === was); go(a); };

  function pan(img, p, w, h) {
    const over = p.w > w + 1 ? 'X' : 'Y', far = over === 'X' ? p.w - w : p.h - h, from = over === 'X' ? p.x : p.y;
    if (calm() || far < 0.06 * (over === 'X' ? w : h) || !img.animate) return;
    // From where the scene is, along the painting to its far end, back past the start to the other, and home again.
    const to = [0, -far - from, -from, 0], run = [Math.abs(to[1]), Math.abs(to[2] - to[1]), Math.abs(to[2])], all = run.reduce((a, b) => a + b) || 1;
    const offset = [0, run[0] / all, (run[0] + run[1]) / all, 1];
    img.animate(to.map((v, i) => ({ translate: over === 'X' ? `${v}px 0` : `0 ${v}px`, offset: offset[i], easing: 'ease-in-out' })), { duration: Math.max(24000, all / Math.max(w, h) * 60000), delay: 2500, iterations: Infinity });
  }
  function build(n, o) {
    if (n.k === 'text') {
      const e = el(o.button && n.tag === 'div' ? 'span' : n.tag, 'rd-t');
      e.textContent = n.lines.join('\n');
      Object.assign(e.style, { top: `${n.y - o.y}px`, font: fontOf(n.face, n.px, n.b), lineHeight: `${n.lh}px`, color: n.c });
      if (n.align === 'right') { e.style.right = `${o.x + o.w - n.x}px`; e.style.textAlign = 'right'; } else e.style.left = `${n.x - o.x}px`;
      if (n.face === 'fa') { e.lang = 'fa'; e.dir = 'rtl'; }
      if (n.shade) e.style.textShadow = `0 0 ${n.px * 0.5}px rgba(0,0,0,.8)`;
      if (n.id) e.dataset.id = n.id;
      return e;
    }
    if (n.k === 'icon') {
      const s = document.createElementNS(SVG, 'svg'), p = document.createElementNS(SVG, 'path');
      s.setAttribute('viewBox', '0 0 24 24'); p.setAttribute('d', ICONS[n.d]); s.append(p);
      Object.assign(s.style, { left: `${n.x - o.x}px`, top: `${n.y - o.y}px`, width: `${n.size}px`, height: `${n.size}px`, stroke: n.c });
      return s;
    }
    const e = el(n.k === 'button' ? 'button' : 'div', n.k === 'button' ? `rd-${n.look}` : 'rd-pic');
    Object.assign(e.style, { left: `${n.x - o.x}px`, top: `${n.y - o.y}px`, width: `${n.w}px`, height: `${n.h}px`, borderRadius: `${n.r || 0}px` });
    if (n.k === 'pic') {
      e.classList.toggle('foot', !!n.foot);
      e.style.backgroundColor = n.pic?.tone || PLAIN;
      if (!n.pic) return e;
      const p = placePic(n.pic, n.w, n.h), im = el('img');
      Object.assign(im.style, { left: `${p.x}px`, top: `${p.y}px`, width: `${p.w}px`, height: `${p.h}px` });
      im.alt = n.main ? n.pic.what : '';
      im.decoding = 'async'; im.draggable = false;
      if (!n.main) im.loading = 'lazy';
      im.addEventListener('load', () => im.classList.add('here'), { once: true });
      im.addEventListener('error', () => im.remove(), { once: true });
      const file = () => picFile(n.pic, Math.max(p.w, p.h) * k);
      im.src = file();
      reload.push(() => {
        const src = file(), next = im.classList.contains('here') ? new Image() : im;
        if (src === im.getAttribute('src')) return;
        if (next !== im) next.addEventListener('load', () => { im.src = src; }, { once: true });
        next.src = src;
      });
      if (n.pan) pan(im, p, n.w, n.h);
      if (n.main) e.dataset.main = '';
      e.append(im);
      return e;
    }
    e.type = 'button'; e.dataset.act = n.act; e.setAttribute('aria-label', n.say);
    if (!tabs) e.tabIndex = -1;
    if (n.look === 'piece') {
      e.style.setProperty('--in', `${n.inset}px`);
      e.classList.toggle('on', n.on); e.classList.toggle('past', n.past);
      if (n.on) e.setAttribute('aria-current', 'step');
      const where = () => root.querySelector('[data-id="where"]');
      // Its name in place of the count, a second line of it growing upwards.
      const write = (w, lines) => { w.textContent = lines.join('\n'); w.style.transform = `translateY(${100 / lines.length - 100}%)`; };
      e.addEventListener('pointerenter', ev => { const w = n.tip && where(); if (w && ev.pointerType === 'mouse') { w.dataset.was ||= w.textContent; write(w, n.tip); } });
      e.addEventListener('pointerleave', () => { const w = where(); if (w?.dataset.was) write(w, [w.dataset.was]); });
    }
    e.addEventListener('click', () => act(n.act));
    e.append(...n.kids.map(c => build(c, { ...n, button: true })));
    return e;
  }
  const most = () => Math.max(0, flow.scrollHeight - flow.clientHeight);
  function more() { flow.classList.toggle('more', !!state().story && flow.scrollTop < most() - 2); }
  flow.addEventListener('scroll', () => { const m = most(); if (flow.isConnected && m) state()[state().story ? 'read' : 'shelf'] = flow.scrollTop / m; more(); }, { passive: true });
  root.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') root.classList.remove('keys'); }, { passive: true });
  // On a touch screen a part is turned by a swipe too.
  root.addEventListener('pointerdown', e => { swipe = e.pointerType === 'touch' && e.isPrimary ? [e.clientX, e.clientY] : null; });
  root.addEventListener('pointerup', e => {
    if (!swipe || !state().story) return;
    const dx = e.clientX - swipe[0], dy = e.clientY - swipe[1];
    swipe = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > 2 * Math.abs(dy)) act(dx < 0 ? 'part:next' : 'part:back');
  });
  const cards = () => [...flow.querySelectorAll('.rd-card')];
  function mark() { cards().forEach((c, i) => c.classList.toggle('pick', i === pick)); }

  return {
    el: root,
    // `size`: { w, h } in the page's own pixels, `u` the layout's unit, `sharp` how many real pixels one of its pixels covers.
    show(size, u, sharp) {
      const st = state(), now = `${st.story} ${st.part}`, next = `${now} ${size.w} ${size.h} ${u} ${fonts}`;
      // Nothing new: only put back on the page, where the words must not come in a second time. Drawn larger than before,
      // the paintings are fetched sharper; each stays until its sharper one is here.
      if (next === key) { root.classList.remove('rd-turn'); if (sharp > k) { k = sharp; for (const f of reload) f(); } return; }
      const turned = at && at !== now, focused = root.contains(document.activeElement) && document.activeElement.dataset?.act, main = root.querySelector('[data-main]');
      // The painting that is up now: the page's own, or, while that one is on its way, the one it is to come in over.
      const before = main?.querySelector('.here') ? main : root.querySelector('.rd-was');
      key = next; at = now; k = sharp; reload = [];
      const L = readerLayout({ x: 0, y: 0, ...size }, st, { u, measure });
      Object.assign(root.style, { width: `${size.w}px`, height: `${size.h}px`, backgroundColor: paper(L.tone) });
      const V = L.view, end = el('div');
      Object.assign(flow.style, { left: `${V.x}px`, top: `${V.y}px`, width: `${V.w}px`, height: `${V.h}px` });
      Object.assign(end.style, { position: 'absolute', left: 0, top: 0, width: '1px', height: `${L.height}px` });
      flow.replaceChildren(end, ...L.flow.map(n => build(n, V)));
      const page = { x: 0, y: 0, w: size.w }, fixed = L.fixed.map(n => build(n, page));
      for (const c of [...root.children]) if (c !== said) c.remove();
      root.prepend(...fixed.filter(e => 'main' in e.dataset), flow, ...fixed.filter(e => !('main' in e.dataset)));
      root.classList.remove('rd-turn');
      // The painting before stays under the new one until that has arrived and come all the way in. By then it may
      // stand under a later page's, which still needs it.
      const pic = root.querySelector('[data-main]'), im = pic?.querySelector('img');
      if (before && im) {
        const { left, top, width, height, backgroundColor: tone } = pic.style, over = () => { pic.style.backgroundColor = tone; if (before.nextSibling === pic) before.remove(); };
        before.className = 'rd-pic rd-was'; delete before.dataset.main; Object.assign(before.style, { left, top, width, height });
        pic.before(before); pic.style.backgroundColor = 'transparent';
        im.addEventListener('load', () => setTimeout(over, calm() ? 0 : 600), { once: true });
        im.addEventListener('error', over, { once: true });
      }
      if (turned && st.story && !calm()) { void root.offsetWidth; root.classList.add('rd-turn'); }
      const t = TALES.find(x => x.id === st.story);
      if (turned) said.textContent = t ? `${t.title}. Part ${st.part + 1} of ${t.parts.length}: ${t.parts[st.part].h}` : 'All stories';
      if (!t) mark();
      if (focused) (root.querySelector(`[data-act="${focused}"]`) || (t ? root.querySelector('button') : cards()[pick])).focus({ preventScroll: true });
      // The next part's painting, fetched while this one is read.
      const coming = t && readerPic(t.id, st.part + 1);
      if (coming) im?.addEventListener('load', () => { const p = placePic(coming, pic.clientWidth, pic.clientHeight); new Image().src = picFile(coming, Math.max(p.w, p.h) * k); }, { once: true });
    },
    // Back where it was scrolled to, once it is on the page: a list taken off the page forgets.
    settle() { const st = state(); flow.scrollTop = most() * (st.story ? st.read : st.shelf); more(); },
    // The arrow keys, Enter, Space, Home, End, Backspace and Escape; true for one it used. Escape leaves a story for the
    // list of them, and is its owner's from there. A key held down scrolls on, but turns only one page.
    key(e) {
      const st = state(), c = e.code, button = document.activeElement?.closest?.('button'), on = button && (tabs || root.contains(button));
      const turn = a => { if (!e.repeat) act(a); };
      if (e.ctrlKey || e.metaKey || e.altKey) return false;
      // A button with the focus is pressed once, however long the key is held, and at the desk the terminal never gets
      // the key. In the panel Space is the browser's, which presses when it comes up.
      if (on && (e.key === 'Enter' || c === 'Space')) {
        if (tabs && c === 'Space') return false;
        if (!e.repeat) button.click();
        return true;
      }
      if (c === 'Escape' && (st.story || e.repeat)) { act('contents'); return true; }
      if (st.story) {
        const page = flow.clientHeight * 0.85, left = most() - flow.scrollTop, by = top => flow.scrollBy({ top, behavior: calm() ? 'auto' : 'smooth' });
        if (c === 'ArrowRight' || c === 'Enter') turn('part:next');
        else if (c === 'ArrowLeft') turn('part:back');
        else if (c === 'Backspace') turn('contents');
        else if (c === 'PageUp' || (c === 'Space' && e.shiftKey)) flow.scrollTop > 2 ? by(-page) : turn('part:back');
        else if (c === 'PageDown' || c === 'Space') left > 2 ? by(page) : turn('part:next');
        else if (c === 'ArrowDown' || c === 'ArrowUp') by(c === 'ArrowDown' ? 60 : -60);
        else if (c === 'Home') act('part:0');
        else if (c === 'End') act(`part:${TALES.find(t => t.id === st.story).parts.length - 1}`);
        else return false;
        return true;
      }
      const all = cards(), cols = all.filter(x => x.offsetTop === all[0].offsetTop).length, marked = root.classList.contains('keys'), opens = c === 'Enter' || c === 'Space';
      const by = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols, Home: -99, End: 99, PageDown: 2 * cols, PageUp: -2 * cols }[c];
      if (!opens && by === undefined) return false;
      if (on && all.includes(document.activeElement)) pick = all.indexOf(document.activeElement);
      // The first key shows which story is picked; the ones after it move, or open it.
      if (marked && opens) { turn(`read:${TALES[pick].id}`); return true; }
      if (marked) { const to = pick + by; if (to >= 0 && to < all.length) pick = to; else if (Math.abs(by) !== 1) pick = by > 0 ? all.length - 1 : 0; }
      root.classList.add('keys'); mark();
      const to = all[pick], top = pick < cols ? 0 : to.offsetTop - 16, foot = to.offsetTop + to.offsetHeight + 16;
      if (tabs) to.focus({ preventScroll: true });
      if (top < flow.scrollTop) flow.scrollTo({ top }); else if (foot > flow.scrollTop + flow.clientHeight) flow.scrollTo({ top: foot - flow.clientHeight });
      return true;
    },
  };
}
