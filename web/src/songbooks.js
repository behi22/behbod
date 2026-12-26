// The song book: the chosen song's book large and open, its music coming out of it, and all the others closed on their shelves.
// Two ways of laying it out: one row from A to Z under the open book, or his favorites first and the others under them beside it.
// The arrows, a wheel, a swipe or a click on a small book opens it; Enter, the play button or a click on the open one plays it.
import { bookList } from './audio/pure/songs.js';
import { byName, keyTo, stepIn, clock } from './pure/songpick.js';
import { songData } from './audio/pure/songdata.js';
import { score } from './pure/sheet.js';
import { drawFront, drawSide, FRONT, PAGE } from './sheetdraw.js';
import { fontsListed } from './fonts.js';
import { ROUND } from './pure/bookform.js';
import { boundBook, boundSmall, boundFront, boundStyle, boundReady } from './boundbooks.js';

const PAPER = '#f4f1e8', SHEET = 520;
const HEART = '<path d="M12 21s-8.5-5.3-10.3-10.4C.4 6.9 2.8 3.5 6.3 3.5c2.3 0 4.3 1.3 5.7 3.4 1.4-2.1 3.4-3.4 5.7-3.4 3.5 0 5.9 3.4 4.6 7.1C20.5 15.7 12 21 12 21z"/>';
const PLAY = '<path d="M7 4.6v14.8a1 1 0 0 0 1.5.86l12-7.4a1 1 0 0 0 0-1.72l-12-7.4A1 1 0 0 0 7 4.6z"/>';
const KEYS = '<path fill-rule="evenodd" d="M4.5 4h15A1.5 1.5 0 0 1 21 5.5v13a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5v-13A1.5 1.5 0 0 1 4.5 4zM5 6v12h3.4v-5H7.3V6zm5.7 0v7H9.9v5h4.2v-5h-.8V6zm6 0v7h-1.1v5H19V6z"/>';
const RETURN = '<path fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" d="M20 5v6a3 3 0 0 1-3 3H5m5-5-5 5 5 5"/>';

const CSS = `
.pn.pn-books { --ink: #f4f1e8; --soft: #c4c0b8; --line: rgba(244,241,232,.24); --heart: #ff9c86; --full: #f4f1e8; --over: #1e1d20; --veil: 32,30,33; padding: 0; place-items: stretch; background: rgb(var(--veil)); }
.pn.pn-books[data-menu="b"] { --ink: #16222e; --soft: #4d5b66; --line: rgba(22,34,46,.26); --heart: #b23b34; --full: #16222e; --over: #f4f1e8; --veil: 239,235,225; }
.pn.pn-books .pn-box { position: relative; width: 100%; height: 100%; max-height: none; border: 0; border-radius: 0; background: none; padding: 0; overflow: hidden; color: var(--ink); font: 400 14px/1.4 'JetBrains Mono', ui-monospace, Menlo, Consolas, monospace; -webkit-tap-highlight-color: transparent; }
.pn.pn-books .pn-box > h2 { position: absolute; z-index: 5; left: calc(32px + env(safe-area-inset-left, 0px)); top: calc(24px + env(safe-area-inset-top, 0px)); margin: 0; font: 800 19px/1.2 'Archivo', 'Arial Black', sans-serif; letter-spacing: 0; color: var(--ink); } .pn.pn-books .pn-box > h2 > button { display: none; }
.pn.pn-books button { font: 700 14px/1 'JetBrains Mono', ui-monospace, Menlo, Consolas, monospace; color: var(--ink); touch-action: manipulation; } .pn.pn-books button:focus-visible { outline: 2px solid var(--ink); outline-offset: 3px; }
.pn.pn-books .up { display: flex; align-items: center; gap: 8px; position: absolute; z-index: 5; top: calc(18px + env(safe-area-inset-top, 0px)); right: calc(24px + env(safe-area-inset-right, 0px)); left: auto; bottom: auto; transform: none; margin: 0; height: 34px; padding: 0 12px 0 7px; border-radius: 9px; border: 1px solid var(--line); background: none; font-size: 13px; } .pn.pn-books .up:hover, .pn.pn-books .bk-act button + button:hover { background: color-mix(in srgb, var(--ink) 12%, transparent); }
.pn.pn-books .up b, .bk-act kbd { display: inline-flex; align-items: center; justify-content: center; min-width: 20px; height: 20px; box-sizing: border-box; padding: 0 5px; border: 1px solid; border-radius: 5px; font: 700 11px/1 'JetBrains Mono', ui-monospace, monospace; color: inherit; background: none; opacity: .8; }
.bk { position: absolute; inset: 0; display: grid; box-sizing: border-box; padding: calc(60px + env(safe-area-inset-top, 0px)) env(safe-area-inset-right, 0px) env(safe-area-inset-bottom, 0px) env(safe-area-inset-left, 0px); user-select: none; -webkit-user-select: none; }
.bk-room { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; } .bk-veil { position: absolute; inset: 0; background: radial-gradient(46% 52% at var(--at), var(--pool), transparent), linear-gradient(rgba(var(--veil),.80), rgba(var(--veil),var(--mid)) 24%, rgba(var(--veil),var(--mid)) 56%, rgba(var(--veil),.93) 84%); --mid: .62; --pool: rgba(244,241,232,.13); } .bk.b .bk-veil { background: radial-gradient(46% 52% at var(--at), var(--pool), transparent), linear-gradient(90deg, rgba(var(--veil),.90) 34%, rgba(var(--veil),var(--mid)) 60%); --mid: .80; --pool: rgba(255,255,255,.45); }
.bk-stage { grid-area: book; position: relative; z-index: 2; min-width: 0; min-height: 0; container-type: size; touch-action: pan-y; cursor: grab; } .bk-stage.drag { cursor: grabbing; }
.bk-item { --w: min(100cqh / 1.72, 100cqw / var(--span), 470px); position: absolute; left: 50%; top: 50%; width: 0; height: 0; visibility: hidden; } .bk-item.on, .bk-item.goes { visibility: visible; } .bk-item.on { z-index: 2; }
.bk-lean { position: absolute; transition: transform .8s cubic-bezier(.35,.05,.15,1); } .bk-item.open .bk-lean { transform: translateX(calc(var(--w) * var(--lean))); }
.bk { --span: 2.12; --fan: 1; --lean: -.41; }
.bk-info { grid-area: words; z-index: 3; min-width: 0; } .bk-info h3 { margin: 0; font: 900 var(--name)/1.04 'Archivo', 'Arial Black', sans-serif; color: var(--ink); text-wrap: balance; } .bk-info p { margin: 10px 0 0; font-size: 14px; line-height: 1.55; color: var(--soft); } .bk-info p span { display: block; } .bk-info p .bk-by { color: var(--ink); font-weight: 700; }
.bk-act { grid-area: do; z-index: 3; display: flex; align-items: center; gap: 10px; }
.pn.pn-books .bk-act button { display: inline-flex; align-items: center; gap: 9px; height: 40px; padding: 0 14px; white-space: nowrap; border-radius: 10px; border: 1px solid var(--line); background: none; } .pn.pn-books .bk-act .bk-main { padding: 0 10px 0 13px; background: var(--full); border-color: var(--full); color: var(--over); } .pn.pn-books .bk-act .bk-main:hover { background: color-mix(in srgb, var(--full) 86%, var(--heart)); } .bk-act svg { flex: none; } .bk-act kbd { padding: 0 4px; opacity: .72; }
.bk-shelf { grid-area: shelf; z-index: 1; min-width: 0; min-height: 0; scrollbar-width: none; } .bk-shelf::-webkit-scrollbar { display: none; }
.bk-part h4 { display: flex; align-items: center; gap: 8px; margin: 0; font: 700 14px/1 'JetBrains Mono', ui-monospace, monospace; color: var(--ink); white-space: nowrap; } .bk-part h4 svg { color: var(--heart); }
.pn.pn-books .bk-row button { flex: none; display: flex; flex-direction: column; align-items: center; gap: 9px; width: calc(var(--s) + 16px); padding: calc(var(--s) * .05 + 4px) 0 0; border: 0; border-radius: 6px; background: none; } .pn.pn-books .bk-row button:focus-visible { outline-offset: -1px; }
.bk-small { position: relative; flex: none; width: var(--s); height: calc(var(--s) * 1.4145); border-radius: 1px 3px 3px 1px; transition: transform .25s; } .bk-small canvas { position: absolute; left: -2%; top: calc(var(--s) * -.05); width: 104%; height: calc(var(--s) * 1.4845); }
.bk-small::before { content: ''; position: absolute; inset: 1.4% -2.5px 1.4% 4px; border-radius: 1px; background: repeating-linear-gradient(90deg, #efeadd 0 1px, #cfc8b8 1px 2px); box-shadow: 0 9px 14px -5px rgba(0,0,0,.55), 0 2px 4px rgba(0,0,0,.35); } .bk-small::after { content: ''; position: absolute; inset: -6px -8px -6px -6px; border: 2px solid var(--ink); border-radius: 6px; opacity: 0; transition: opacity .2s; }
.bk-row button:hover .bk-small { transform: translateY(-4px); } .bk-row button[aria-current="true"] .bk-small { transform: translateY(-5px); } .bk-row button[aria-current="true"] .bk-small::after { opacity: 1; }
.bk-tag { width: 100%; box-sizing: border-box; padding: 0 3px; font: 400 12px/1.25 'JetBrains Mono', ui-monospace, monospace; letter-spacing: -.02em; color: var(--soft); text-align: center; text-wrap: balance; } .bk-row button[aria-current="true"] .bk-tag { color: var(--ink); font-weight: 700; }
.bk.a { --at: 65% 42%; --s: clamp(84px, (100vw - 80px) / 17 - 16px, 104px); --name: clamp(34px, 3.6vw, 58px); grid-template: "words book" 1.3fr "do book" 1fr "shelf shelf" auto / minmax(0, 31%) minmax(0, 1fr); padding-left: 0; padding-right: 0; }
.bk.a .bk-info { align-self: end; padding: 0 0 0 64px; } .bk.a .bk-act { align-self: start; padding: 24px 0 0 64px; } .bk.a .bk-shelf { overflow: auto hidden; padding: 14px 36px 16px; margin-top: 6px; -webkit-mask-image: var(--ends); mask-image: var(--ends); --ends: linear-gradient(90deg, transparent, #000 36px, #000 calc(100% - 36px), transparent); } .bk.a .bk-row { position: relative; display: flex; width: max-content; margin: 0 auto; } .bk.a .bk-row::before { content: ''; position: absolute; left: -100vw; right: -100vw; top: calc(var(--s) * 1.4645 + 5px); height: 1px; background: var(--line); }
.bk.b { --at: 70% 42%; --s: clamp(76px, min((100vh - 360px) / 5.66, 46vw / 5 - 18px), 132px); --name: clamp(28px, 2.6vw, 42px); grid-template: "shelf book" minmax(0, 1fr) "shelf words" auto "shelf do" auto / auto minmax(0, 1fr); }
.bk.b .bk-shelf { overflow: hidden auto; padding: 6px 20px 20px 24px; display: flex; flex-direction: column; justify-content: safe center; gap: 16px; -webkit-mask-image: var(--ends); mask-image: var(--ends); --ends: linear-gradient(#000 calc(100% - 28px), transparent); } .bk.b .bk-part { flex: none; } .bk.b .bk-part h4 { padding: 0 0 8px 8px; } .bk.b .bk-row { display: grid; grid-template-columns: repeat(5, calc(var(--s) + 16px)); row-gap: 8px; } .bk.b .bk-row button { gap: 7px; }
.bk.b .bk-info { text-align: center; padding: 8px 24px 0; } .bk.b .bk-info p { display: flex; flex-wrap: wrap; justify-content: center; column-gap: 18px; margin-top: 8px; } .bk.b .bk-act { justify-content: center; padding: 16px 0 34px; }
@media (max-width: 860px) and (min-height: 521px) {
  .bk { --span: 1.62; --fan: .58; --lean: -.23; padding-top: calc(56px + env(safe-area-inset-top, 0px)); } .pn.pn-books .pn-box > h2 { left: 18px; top: calc(20px + env(safe-area-inset-top, 0px)); } .pn.pn-books .up { right: 12px; top: calc(8px + env(safe-area-inset-top, 0px)); }
  .bk.a, .bk.b { --name: 27px; grid-template: "book" minmax(0, 1fr) "words" auto "do" auto "shelf" auto / minmax(0, 1fr); } .bk.a .bk-info, .bk.b .bk-info { text-align: center; padding: 4px 18px 0; } .bk-info p, .bk.b .bk-info p { display: flex; flex-wrap: wrap; justify-content: center; column-gap: 14px; margin-top: 6px; font-size: 13px; } .bk.a .bk-act, .bk.b .bk-act { justify-content: center; padding: 12px 0 0; }
  .bk-tag { font-size: 11px; } .bk.a { --s: 78px; } .bk.a .bk-shelf { padding: 10px 10px 12px; margin-top: 8px; }
  .bk.b { --s: calc((100vw - 28px) / 4 - 14px); grid-template-rows: minmax(0, 1.15fr) auto auto minmax(0, 1fr); } .bk.b .bk-shelf { display: block; padding: 16px 14px 20px; margin-top: 14px; border-top: 1px solid var(--line); } .bk.b .bk-part + .bk-part { margin-top: 18px; } .bk.b .bk-row { grid-template-columns: repeat(4, 1fr); row-gap: 14px; padding-top: 5px; } .pn.pn-books .bk.b .bk-row button { width: auto; }
}
@media (min-width: 600px) and (max-width: 860px) and (min-height: 521px) { .bk { --fan: 1; --span: 2.12; --lean: -.41; } .bk.b { --s: 92px; } .bk.b .bk-row { grid-template-columns: repeat(auto-fill, minmax(108px, 1fr)); } }
@media (max-height: 520px) {
  .bk { padding-top: calc(8px + env(safe-area-inset-top, 0px)); } .pn.pn-books .pn-box > h2 { top: 14px; font-size: 15px; left: calc(20px + env(safe-area-inset-left, 0px)); } .pn.pn-books .up { top: 8px; right: calc(12px + env(safe-area-inset-right, 0px)); } .bk-info p { font-size: 12px; margin-top: 6px; } .bk-tag { display: none; }
  .bk.a { --s: 46px; --name: 22px; grid-template-columns: minmax(0, 40%) minmax(0, 1fr); } .bk.a .bk-info { padding: 36px 0 0 20px; } .bk.a .bk-act { padding: 12px 0 0 20px; } .bk.a .bk-shelf { padding: 6px 14px 8px; margin-top: 0; } .pn.pn-books .bk.a .bk-row button { width: 56px; }
  .bk.b { --s: 58px; --name: 19px; --span: 2.2; grid-template-columns: 300px minmax(0, 1fr); } .bk.b .bk-shelf { display: block; margin-top: 32px; padding: 8px 8px 12px 14px; } .bk.b .bk-part + .bk-part { margin-top: 12px; } .bk.b .bk-row { grid-template-columns: repeat(4, 1fr); row-gap: 4px; padding-top: 3px; } .pn.pn-books .bk.b .bk-row button { width: auto; } .bk.b .bk-info { padding: 2px 10px 0; } .bk.b .bk-info p { margin-top: 3px; } .bk.b .bk-act { padding: 6px 0 10px; }
}
@media (pointer: coarse) { .pn.pn-books .up { height: 44px; padding: 0 16px; } .pn.pn-books .up b, .bk-act kbd { display: none; } .pn.pn-books .bk-act button, .pn.pn-books .bk-act .bk-main { height: 44px; padding: 0 17px; } }
@media (prefers-reduced-motion: reduce) { .bk-lean, .bk-small, .bk-small::after { transition: none !important; } }
`;
const el = (tag, cls = '', ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; };
const button = (cls, fn, ...kids) => { const b = el('button', cls, ...kids); b.type = 'button'; b.addEventListener('click', fn); return b; };
const icon = (d, s = 16) => { const i = el('i'); i.innerHTML = `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="currentColor" aria-hidden="true">${d}</svg>`; return i.firstChild; };

// Every page is painted once, when its letters are in, and kept for the visit.
const FONTS = [["900 40px 'Archivo'", 'A'], ["700 15px 'JetBrains Mono'", 'A']];
let letters = null, line = Promise.resolve();
const lettersIn = () => letters ||= fontsListed().then(() => Promise.race([Promise.allSettled(FONTS.map(([f, t]) => document.fonts.load(f, t))), new Promise(r => setTimeout(r, 4000))]));
const kept = new Map(), rest = () => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); });
// A song's first pages: its title page, and the one after it.
function sheet(b, n) {
  const key = `${b.id}:${n}`; let c = kept.get(key);
  if (!c) {
    c = Object.assign(document.createElement('canvas'), { width: SHEET, height: Math.round((SHEET * FRONT.h) / FRONT.w) }); kept.set(key, c);
    line = line.then(lettersIn).then(rest).then(() => {
      const g = c.getContext('2d'), sc = score(b.id), k = c.width / PAGE.w;
      if (!n) { drawFront(g, sc, c.width); return; }
      g.fillStyle = PAPER; g.fillRect(0, 0, c.width, c.height);
      g.setTransform(k, 0, 0, k, 0, (c.height - PAGE.h * k) / 2); drawSide(g, sc, n, 'right', 0);
    });
  }
  return c;
}
const bookOf = (b, binding) => boundBook(binding, b.id, [null, sheet(b, 1), sheet(b, 0)]);
function style() { boundStyle(); if (!document.getElementById('bk-css')) { const s = el('style', '', CSS); s.id = 'bk-css'; document.head.append(s); } }

// The small book on the piano's screen: the song's, or a plain one.
export const bookThumb = (id, binding) => boundFront(binding, id);
// Paints every book ahead, behind the film. Done when it resolves.
export function warmBooks(binding) {
  style(); boundFront(binding, null);
  for (const b of bookList()) { boundFront(binding, b.id); boundSmall(binding, b.id); bookOf(b, binding); }
  return Promise.all([line, boundReady()]);
}

// The room as it stands behind the books: one still, soft with distance, so it costs nothing while they move.
function stillOf(view) {
  const k = view.height / view.width, on = w => { const c = el('canvas'); c.width = w; c.height = Math.max(1, Math.round(w * k)); return c; };
  // Halved down to a thumbnail and doubled up again, each step smooth: a wide, even blur every browser has.
  let was = view, c = null;
  for (const w of [640, 320, 160, 80, 40, 80, 160, 320, 640]) { c = on(w); const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(was, 0, 0, c.width, c.height); was = c; }
  c.className = 'bk-room'; return c;
}

// `nodes` go into the panel, `key` takes its keys and says whether it used one. `heart` is the name of the favorites' shelf,
// `start` the song it opens at, `room` gives the picture of the house to stand in front of.
export function songBooks({ binding, menu = 'a', heart, start = null, room = null, onListen, onLearn, onBack }) {
  style();
  const az = bookList().sort(byName), books = menu === 'b' ? [...az.filter(b => b.favorite), ...az.filter(b => !b.favorite)] : az, n = books.length, still = matchMedia('(prefers-reduced-motion: reduce)');
  let cur = Math.max(0, books.findIndex(b => b.id === (start || 'golden-dreams'))), opens = 0, went = -1e9;
  const root = el('div', `bk ${menu}`), stage = el('div', 'bk-stage'), info = el('div', 'bk-info'), act = el('div', 'bk-act'), shelf = el('div', 'bk-shelf');
  root.setAttribute('role', 'region'); root.setAttribute('aria-label', 'Books of songs'); info.setAttribute('aria-live', 'polite');
  const items = books.map((b, i) => { const it = el('div', 'bk-item', el('div', 'bk-lean', bookOf(b, binding))); it.dataset.i = i; it.setAttribute('role', 'img'); it.setAttribute('aria-label', `The book of ${b.title}, ${b.by}`); return it; });
  stage.append(...items);
  const thumbs = books.map((b, i) => { const t = button('', () => go(i), el('span', 'bk-small', boundSmall(binding, b.id)), el('span', 'bk-tag', b.title)); t.setAttribute('aria-label', b.favorite ? `${b.title}, a favorite` : b.title); return t; });
  const part = (name, mark, list) => el('div', 'bk-part', ...(name ? [el('h4', '', ...(mark ? [icon(HEART, 14)] : []), name)] : []), el('div', 'bk-row', ...list));
  if (menu === 'b') shelf.append(part(heart, true, thumbs.filter((_, i) => books[i].favorite)), part('All the others', false, thumbs.filter((_, i) => !books[i].favorite))); else shelf.append(part('', false, thumbs));
  const listen = () => onListen(books[cur].id), main = button('bk-main', listen, icon(PLAY, 15), 'Play', el('kbd', '', icon(RETURN, 12)));
  root.append(...(room ? [stillOf(room())] : []), el('div', 'bk-veil'), stage, info, act, shelf, button('up on', onBack, el('b', '', 'Esc'), 'Back')); act.append(main, button('', () => onLearn(books[cur].id), icon(KEYS), 'Learn it'));

  // Where the shelf has to stand for the chosen book to be seen on it.
  function reach() {
    const t = thumbs[cur], box = shelf.getBoundingClientRect(), r = t.getBoundingClientRect(), x = r.left - box.left, y = r.top - box.top, by = { left: 0, top: 0 };
    if (x < 60 || x + r.width > box.width - 60) by.left = x + r.width / 2 - box.width / 2; if (y < 40 || y + r.height > box.height - 16) by.top = y + r.height / 2 - box.height / 2;
    return by;
  }
  // From its place on the shelf to the table, or back.
  function fly(i, home) {
    const s = stage.getBoundingClientRect(), t = thumbs[i].firstChild.getBoundingClientRect(), w = items[i].querySelector('.bd-floor').offsetWidth / ROUND.floor, far = `translate(${(t.left + t.width / 2 - s.left - s.width / 2).toFixed(1)}px, ${(t.top + t.height / 2 - s.top - s.height / 2).toFixed(1)}px) scale(${(t.width / w).toFixed(4)})`;
    const steps = [{ transform: far, opacity: 0 }, { opacity: 1, offset: 0.22 }, { transform: 'none', opacity: 1 }];
    return items[i].animate(home ? steps.map(k => ({ ...k, ...(k.offset ? { offset: 1 - k.offset } : {}) })).reverse() : steps, { duration: home ? 380 : 480, easing: home ? 'cubic-bezier(.5,0,.8,.6)' : 'cubic-bezier(.2,.7,.2,1)' });
  }
  function show() {
    const b = books[cur], d = songData(b.id);
    thumbs.forEach((t, i) => { t.setAttribute('aria-current', String(i === cur)); t.tabIndex = i === cur ? 0 : -1; }); items.forEach((it, i) => { it.classList.toggle('on', i === cur); it.setAttribute('aria-hidden', String(i !== cur)); if (i !== cur) it.classList.remove('open'); });
    info.replaceChildren(el('h3', '', b.title), el('p', '', el('span', 'bk-by', `By ${b.by}`), ...(b.arranged ? [el('span', '', `Arranged by ${b.arranged}`)] : []), el('span', '', clock(d.duration))));
  }
  const openUp = ms => { clearTimeout(opens); opens = setTimeout(() => items[cur].classList.add('open'), ms); };
  function go(i) {
    if (i === null || i === cur) return;
    const was = cur, now = performance.now(), quick = still.matches || now - went < 170; went = now; for (const it of items) for (const a of it.getAnimations()) a.cancel();
    items.forEach(it => it.classList.remove('goes')); cur = i; shelf.scrollBy({ ...reach(), behavior: 'instant' }); show();
    if (!quick) { items[was].classList.add('goes'); fly(was, true).onfinish = () => items[was].classList.remove('goes'); }
    if (!still.matches) fly(cur, false); openUp(still.matches ? 0 : 360);
    if (thumbs.includes(document.activeElement)) thumbs[cur].focus({ preventScroll: true });
  }

  let x0 = null, moved = false, ended = -1e9, wheel = 0;
  stage.addEventListener('click', e => { if (e.target.closest?.('.bk-item') && performance.now() - ended > 250) listen(); });
  stage.addEventListener('pointerdown', e => { if (e.button > 0) return; x0 = e.clientX; moved = false; });
  stage.addEventListener('pointermove', e => { if (x0 === null) return; const dx = e.clientX - x0; if (!moved && Math.abs(dx) > 8) { moved = true; stage.classList.add('drag'); stage.setPointerCapture?.(e.pointerId); } if (Math.abs(dx) >= 60) { go((cur - Math.sign(dx) + n) % n); x0 = e.clientX; } });
  const up = () => { if (moved) ended = performance.now(); x0 = null; moved = false; stage.classList.remove('drag'); };
  stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);
  stage.addEventListener('wheel', e => { e.preventDefault(); wheel += Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY; if (Math.abs(wheel) >= 50) { go((cur + Math.sign(wheel) + n) % n); wheel = 0; } }, { passive: false });
  if (menu === 'a') shelf.addEventListener('wheel', e => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { e.preventDefault(); shelf.scrollLeft += e.deltaY; } }, { passive: false });

  show();
  // It is seen closed first, then opens.
  requestAnimationFrame(() => { shelf.scrollBy({ ...reach(), behavior: 'instant' }); requestAnimationFrame(() => openUp(still.matches ? 0 : 160)); });
  queueMicrotask(() => { const p = root.closest('.pn'); if (p) p.dataset.menu = menu; });
  return {
    nodes: [root],
    key(e) {
      if (e.altKey || e.ctrlKey || e.metaKey) return false;
      if (e.key === 'Enter') {
        const f = document.activeElement, i = thumbs.indexOf(f); if (i < 0 && f !== main && root.contains(f)) return false;
        // Still held from opening the menu, it says nothing here.
        if (!e.repeat) { if (i >= 0 && i !== cur) go(i); else listen(); } return true;
      }
      const to = menu === 'b' && /^Arrow(Up|Down)$/.test(e.key) ? stepIn(thumbs.map(t => { const r = t.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }), cur, e.key === 'ArrowUp' ? -1 : 1) : keyTo(cur, e.key, n);
      if (to === null) return false;
      go(to); return true;
    },
  };
}
