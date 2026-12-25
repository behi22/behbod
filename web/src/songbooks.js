// The piano's songs as books of music: the chosen one large, its cover a little open and its pages coming out, the others
// closed beside it, and below them the whole shelf in two parts, Behbod's favorites and the rest. A swipe, the arrows, a
// wheel, or a click on any book goes to it; E, or a click on the open one, plays it.
import { bookList } from './audio/pure/songs.js';
import { placeOf, keyTo, clock } from './pure/songpick.js';
import { songData } from './audio/pure/songdata.js';
import { score } from './pure/sheet.js';
import { drawFront, drawSide, FRONT, PAGE } from './sheetdraw.js';
import { COVER, paintCover, clothOf } from './songcovers.js';
import { WORLDS } from './pure/pianolooks.js';
import { fontsListed } from './fonts.js';

const PAPER = '#f4f1e8', BIG = 560, SMALL = 132, SHEET = 460;
const HEART = '<path d="M12 21s-8.500-5.300-10.300-10.400C.4 6.900 2.800 3.500 6.300 3.500c2.300 0 4.300 1.300 5.700 3.400 1.400-2.100 3.400-3.400 5.700-3.400 3.500 0 5.900 3.400 4.600 7.100C20.500 15.700 12 21 12 21z"/>';
const PLAY = '<path d="M7 4.600v14.800a1 1 0 0 0 1.500.86l12-7.400a1 1 0 0 0 0-1.720l-12-7.400A1 1 0 0 0 7 4.600z"/>';
const KEYS = '<path fill-rule="evenodd" d="M4.500 4h15A1.500 1.500 0 0 1 21 5.500v13a1.500 1.500 0 0 1-1.500 1.500h-15A1.500 1.500 0 0 1 3 18.500v-13A1.500 1.500 0 0 1 4.500 4zM5 6v12h3.400v-5H7.300V6zm5.700 0v7H9.900v5h4.200v-5h-.8V6zm6 0v7h-1.100v5H19V6z"/>';

const CSS = `
.pn.pn-books { --a: #3ee6c4; padding: 0; place-items: stretch; background: radial-gradient(110% 80% at 50% 26%, color-mix(in srgb, var(--g0, #0f2a33) 97%, transparent), var(--g1, #060a11)); }
.pn.pn-books .pn-box { width: 100%; height: 100%; max-height: none; border: 0; border-radius: 0; background: none; display: flex; flex-direction: column; overflow: hidden; padding: calc(18px + env(safe-area-inset-top, 0px)) 0 calc(14px + env(safe-area-inset-bottom, 0px)); font-family: 'JetBrains Mono', ui-monospace, Menlo, Consolas, monospace; -webkit-tap-highlight-color: transparent; }
.pn.pn-books .pn-box > h2 { flex: none; align-self: flex-start; margin: 0 28px; font: 800 20px/1.2 'Archivo', 'Arial Black', sans-serif; letter-spacing: 0; color: #fff; } .pn.pn-books .pn-box > h2 > button { display: none; }
.pn.pn-books button:focus-visible { outline: 2px solid var(--a); outline-offset: 3px; }
.pn.pn-books .up { display: flex; position: fixed; top: calc(14px + env(safe-area-inset-top, 0px)); right: calc(16px + env(safe-area-inset-right, 0px)); left: auto; bottom: auto; transform: none; margin: 0; height: 44px; align-items: center; border: 1px solid var(--glass-line); font: 700 13px/1 'JetBrains Mono', ui-monospace, Menlo, Consolas, monospace; padding: 0 16px 0 10px; background: var(--glass); color: #f1f5fb; } .pn.pn-books .up:hover { background: rgba(5,7,11,.8); }
.bk { flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; align-items: center; user-select: none; -webkit-user-select: none; }
.bk-stage { position: relative; flex: 1 1 0; min-height: 0; align-self: stretch; container-type: size; overflow: hidden; touch-action: pan-y; cursor: grab; } .bk-stage.drag { cursor: grabbing; }
.bk-item, .bk .prompt, .pn .bk .pring { --w: min((100cqh - var(--head) - 26px) * .70696, var(--wide), 380px); --h: calc(var(--w) / .70696); --t: calc(var(--head) + (100cqh - var(--head) - 26px - var(--h)) / 2); --rx: calc(50% - var(--out) / 2 * var(--w)); --ry: var(--t); } .bk-stage { --head: 52px; --out: .5; --wide: 36cqw; }
.bk-item { position: absolute; left: calc(50% - var(--w) / 2); top: var(--t); width: var(--w); height: var(--h); z-index: calc(100 - var(--d)); cursor: pointer; transition: transform .55s cubic-bezier(.2,.75,.2,1), filter .4s, opacity .3s;
  transform: translateX(calc(var(--side) * (1.42 + (var(--d) - 1) * .56) * var(--w))) scale(calc(.8 - var(--d) * .04)); }
.bk-item:not(.on) { filter: brightness(.62) saturate(.9); } .bk-item.on.plays { transform: translateX(calc(var(--out) / -2 * var(--w))); } .bk-item.on { transform: none; } .bk-item.far { visibility: hidden; }
.bk-board, .bk-page, .bk-cover { position: absolute; inset: 0; }
.bk-board { border-radius: 2px 5px 5px 2px; background: var(--cloth); box-shadow: 0 30px 44px -18px rgba(0,0,0,.9), 0 10px 18px -6px rgba(0,0,0,.6); }
.bk-page { inset: 1.2% 1.6% 1.2% 1%; background: ${PAPER}; border-radius: 1px 3px 3px 1px; box-shadow: 0 0 0 .5px rgba(60,45,25,.4), 0 6px 14px rgba(0,0,0,.28); transition: transform .7s cubic-bezier(.3,.7,.2,1); transform-origin: 0 100%; overflow: hidden; } .bk-page canvas { display: block; width: 100%; height: 100%; }
.bk-item.on .bk-page:nth-child(2) { transform: translate(57%, 1.2%) rotate(3.4deg); transition-delay: .1s; } .bk-item.on .bk-page:nth-child(3) { transform: translate(50%, .2%) rotate(1.7deg); transition-delay: .06s; } .bk-item.on .bk-page:nth-child(4) { transform: translate(42%, -.6%); }
.bk-cover { transform-origin: 0 50%; transition: transform .6s cubic-bezier(.3,.7,.2,1); transform: perspective(1500px) rotateY(0deg); } .bk-cover canvas { display: block; width: 100%; height: 100%; border-radius: 2px 5px 5px 2px; box-shadow: 1px 0 0 rgba(255,255,255,.14), 9px 5px 18px -6px rgba(0,0,0,.7); }
.bk-item.on.plays .bk-cover { transform: perspective(1500px) rotateY(-17deg); }
.bk-rib { position: absolute; right: 9%; top: -1.5%; width: 11%; aspect-ratio: 30 / 62; background: linear-gradient(90deg, color-mix(in srgb, var(--a) 72%, #000), var(--a) 30%, var(--a) 70%, color-mix(in srgb, var(--a) 72%, #000)); clip-path: polygon(0 0, 100% 0, 100% 100%, 50% 80%, 0 100%); display: flex; justify-content: center; padding-top: 3.4%; color: #05100f; } .bk-rib svg { width: 58%; height: auto; align-self: flex-start; }
.bk .prompt { left: var(--rx); top: calc(var(--ry) - 24px); transform: translate(-50%, -100%); z-index: 210; } .pn .bk .pring { display: block; left: calc(var(--rx) - 6px); top: calc(var(--ry) - 6px); z-index: 210; } .pn .bk .pring:not(.on) { display: none; }
.bk-info { flex: none; min-height: 88px; padding: 0 20px; text-align: center; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 7px; }
.bk-info h3 { margin: 0; font: 900 clamp(26px, 3.2vw, 44px)/1.05 'Archivo', 'Arial Black', sans-serif; color: #fff; } .bk-info p { margin: 0; display: flex; flex-wrap: wrap; justify-content: center; column-gap: 20px; font-size: 14px; line-height: 1.5; color: #cfd8e4; } .bk-info p b { font-weight: 700; color: #fff; }
.bk-act { flex: none; display: flex; justify-content: center; gap: 12px; margin-top: 12px; min-height: 48px; align-items: center; color: #cfd8e4; font-size: 14px; }
.pn.pn-books .bk-act button { display: inline-flex; align-items: center; gap: 9px; height: 48px; padding: 0 22px; white-space: nowrap; border-radius: 12px; font: 700 14px/1 'JetBrains Mono', ui-monospace, monospace; background: rgba(255,255,255,.07); border: 1px solid rgba(255,255,255,.24); color: #fff; } .pn.pn-books .bk-act button:hover { background: rgba(255,255,255,.15); }
.pn.pn-books .bk-act .bk-main { background: var(--a); border-color: var(--a); color: #061014; } .pn.pn-books .bk-act .bk-main:hover { background: color-mix(in srgb, var(--a) 80%, #fff); } .bk-act svg { flex: none; }
.bk-shelf { flex: none; box-sizing: border-box; max-width: 100%; margin-top: 16px; padding: 0 28px 4px; display: flex; gap: 34px; overflow-x: auto; scrollbar-width: none; scroll-behavior: smooth; } .bk-shelf::-webkit-scrollbar { display: none; }
.bk-part { flex: none; } .bk-part h4 { margin: 0 0 7px 4px; display: flex; align-items: center; gap: 8px; font: 700 13px/1 'JetBrains Mono', ui-monospace, monospace; color: #e8eef6; white-space: nowrap; } .bk-part h4 svg { color: var(--a); }
.bk-row { display: flex; gap: 6px; border-bottom: 3px solid rgba(255,255,255,.2); }
.pn.pn-books .bk-row button { position: relative; flex: none; width: 60px; height: 82px; padding: 5px 5px 0; border: 0; border-radius: 6px 6px 0 0; background: none; } .bk-row canvas { display: block; width: 50px; height: 71px; margin-top: 6px; border-radius: 1px 3px 0 0; box-shadow: 2px 0 0 -1px #e9e5da, 3px 0 6px rgba(0,0,0,.5); transition: transform .25s; } .bk-row button:hover canvas { transform: translateY(-4px); } .bk-row button[aria-current="true"] canvas { transform: translateY(-5px); box-shadow: 0 0 0 2px var(--g1, #060a11), 0 0 0 4px var(--a); }
@media (max-width: 760px) {
  .bk-stage { --out: .4; --wide: 58cqw; } .pn.pn-books .pn-box > h2 { margin-left: 16px; } .bk-info { min-height: 96px; padding: 0 14px; } .bk-info p { font-size: 13px; column-gap: 14px; } .bk-act { gap: 8px; } .bk-shelf { padding: 0 14px 4px; gap: 22px; margin-top: 12px; }
}
@media (max-width: 360px) { .pn.pn-books .bk-act button { padding: 0 12px; font-size: 13px; } }
@media (max-height: 760px) and (min-width: 761px) { .bk-info { min-height: 72px; } .bk-shelf { margin-top: 10px; } .bk-act { margin-top: 8px; } }
@media (max-height: 520px) and (orientation: landscape) {
  .pn.pn-books .pn-box { padding-top: 8px; padding-bottom: calc(6px + env(safe-area-inset-bottom, 0px)); } .pn.pn-books .pn-box > h2 { position: absolute; left: 47.4%; top: 22px; margin-left: 20px; }
  .bk { display: grid; grid-template-columns: minmax(0, .9fr) minmax(0, 1fr); grid-template-rows: 1fr auto auto; } .bk-stage { grid-row: 1 / 4; justify-self: stretch; --wide: 56cqw; --out: .4; } .bk-info { align-self: end; min-height: 0; padding-top: 56px; } .bk-info h3 { font-size: 24px; } .bk-act { justify-self: center; } .bk-shelf { justify-self: stretch; margin-top: 8px; padding: 0 12px 2px 0; } .bk-part h4 { margin-bottom: 2px; }
  .pn.pn-books .bk-row button { width: 50px; height: 60px; } .bk-row canvas { width: 38px; height: 50px; object-fit: cover; object-position: top; }
}
@media (pointer: coarse) { .bk .bk-stage { --head: 20px; } .pn .bk .pring { display: none; } .pn.pn-books .up { padding: 0 20px; } .pn.pn-books .up b { display: none; } }
@media (prefers-reduced-motion: reduce) { .bk-item, .bk-page, .bk-cover, .bk-row canvas { transition: none !important; } .bk-shelf { scroll-behavior: auto; } }
`;
const el = (tag, cls = '', ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; };
const button = (cls, fn, ...kids) => { const b = el('button', cls, ...kids); b.type = 'button'; b.addEventListener('click', fn); return b; };
const icon = (d, s = 18) => { const i = el('i'); i.innerHTML = `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="currentColor" aria-hidden="true">${d}</svg>`; return i.firstChild; };

// Every picture is painted once, when its letters are in, and kept for the visit.
const FONTS = [["500 40px 'Noto Nastaliq Urdu'", '\u062e'], ["900 40px 'Archivo'", 'A'], ["700 15px 'JetBrains Mono'", 'A'], ["76px 'Allura'", 'E']];
let letters = null, line = Promise.resolve();
const lettersIn = () => letters ||= fontsListed().then(() => Promise.race([Promise.allSettled(FONTS.map(([f, t]) => document.fonts.load(f, t))), new Promise(r => setTimeout(r, 4000))]));
const kept = new Map(), rest = () => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); });
function painted(key, w, h, paint) {
  let c = kept.get(key);
  if (!c) { c = Object.assign(document.createElement('canvas'), { width: w, height: h }); kept.set(key, c); line = line.then(lettersIn).then(rest).then(() => paint(c)); }
  return c;
}
const tall = (w, of = COVER) => Math.round((w * of.h) / of.w);
const details = b => { const d = b.id === 'golden-dreams' ? songData(b.id) : null; return { ...b, notes: d?.notes.map(n => [n.t / d.duration, n.midi, n.vel]) }; };
const cover = (b, world) => painted(`${world}:${b.id}`, BIG, tall(BIG), c => paintCover(c, b.id, world, details(b), BIG));
const small = (b, world, as) => { const big = cover(b, world); return painted(`${world}:${b.id}:${as}`, SMALL, tall(SMALL), c => { const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(big, 0, 0, c.width, c.height); }); };
// A song's first pages: its title page, and the one after it.
const sheet = (b, n) => painted(`page:${b.id}:${n}`, SHEET, tall(SHEET, FRONT), c => {
  const g = c.getContext('2d'), sc = score(b.id), k = c.width / PAGE.w;
  if (!n) { drawFront(g, sc, c.width); return; }
  g.fillStyle = PAPER; g.fillRect(0, 0, c.width, c.height);
  g.setTransform(k, 0, 0, k, 0, (c.height - PAGE.h * k) / 2); drawSide(g, sc, n, 'right', 0);
});
// With no song chosen the piano shows a plain book, a note on its cloth.
const plain = world => painted(`${world}:plain`, SMALL, tall(SMALL), c => {
  const g = c.getContext('2d'), P = clothOf('fur-elise', world), W = c.width, H = c.height; g.fillStyle = P.bg; g.fillRect(0, 0, W, H); g.fillStyle = P.c; g.fillRect(0, 0, 10, H);
  g.strokeStyle = P.ink; g.lineWidth = 1.5; g.strokeRect(20, 12, W - 32, H - 24); g.fillStyle = P.a; g.beginPath(); g.ellipse(58, 118, 17, 12, -0.4, 0, Math.PI * 2); g.fill(); g.fillRect(70, 56, 5, 62); g.beginPath(); g.moveTo(72, 56); g.quadraticCurveTo(78, 76, 100, 84); g.quadraticCurveTo(92, 70, 75, 66); g.fill();
});

function style() { if (!document.getElementById('bk-css')) { const s = el('style', '', CSS); s.id = 'bk-css'; document.head.append(s); } }

// The small book on the piano's screen: the song's, or a plain one.
export function bookThumb(id, world) { const b = bookList(true).find(x => x.id === id); return b ? small(b, world, 'desk') : plain(world); }
// Paints every book ahead, behind the film: those that open, or the whole shelf. Done when it resolves.
export function warmBooks(world, whole) {
  style(); plain(world);
  for (const b of bookList(whole)) { small(b, world, 'desk'); small(b, world, 'shelf'); if (b.plays) for (const n of [0, 1]) sheet(b, n); }
  return line;
}

// `nodes` go into the panel, `key` takes its keys and says whether it used one. `heart` is the name of the favorites'
// shelf, `all` whether books that do not open are shown too, `start` the song it opens at.
export function songBooks({ world, heart, all = false, start = null, onListen, onLearn, onBack }) {
  style();
  const books = bookList(all), n = books.length, W = WORLDS[world];
  let cur = Math.max(0, books.findIndex(b => b.id === start));
  const root = el('div', 'bk'), stage = el('div', 'bk-stage'), info = el('div', 'bk-info'), act = el('div', 'bk-act'), shelf = el('div', 'bk-shelf');
  root.setAttribute('role', 'region'); root.setAttribute('aria-label', 'Books of songs'); info.setAttribute('aria-live', 'polite');
  const items = books.map((b, i) => {
    const it = el('div', `bk-item${b.plays ? ' plays' : ''}`), front = el('div', 'bk-cover', cover(b, world)), P = clothOf(b.id, world);
    it.dataset.i = i; it.style.setProperty('--cloth', P.c); it.setAttribute('role', 'img'); it.setAttribute('aria-label', `The book of ${b.title}, ${b.by}`);
    it.append(el('div', 'bk-board')); if (b.plays) it.append(el('div', 'bk-page'), el('div', 'bk-page', sheet(b, 1)), el('div', 'bk-page', sheet(b, 0)));
    if (b.favorite) front.append(el('span', 'bk-rib', icon(HEART)));
    it.append(front);
    return it;
  });
  const prompt = el('div', 'prompt on', el('b', '', 'E'), 'Listen'), ring = el('div', 'pring on'); prompt.setAttribute('aria-hidden', 'true');
  stage.append(...items, prompt, ring);
  const thumbs = books.map((b, i) => { const t = button('', () => go(i), small(b, world, 'shelf')); t.setAttribute('aria-label', b.title); return t; });
  const part = (name, mark, list) => el('div', 'bk-part', el('h4', '', ...(mark ? [icon(HEART, 14)] : []), name), el('div', 'bk-row', ...list));
  const hearts = thumbs.filter((_, i) => books[i].favorite), others = thumbs.filter((_, i) => !books[i].favorite);
  if (hearts.length) shelf.append(part(heart, true, hearts)); if (others.length) shelf.append(part('All the others', false, others));
  const back = button('up on', onBack, el('b', '', 'Esc'), 'Back');
  root.append(stage, info, act, shelf, back);
  const listen = () => { if (books[cur].plays) onListen(books[cur].id); };

  function layout() {
    items.forEach((it, i) => {
      const d = placeOf(i, cur, n), was = it.at, round = was !== undefined && Math.abs(d - was) > n / 2;
      // The one that goes round the back fades in on the other side instead of flying across.
      if (round) { it.style.transition = 'none'; it.style.opacity = '0'; }
      it.at = d; it.style.setProperty('--d', Math.abs(d)); it.style.setProperty('--side', Math.sign(d)); it.classList.toggle('far', Math.abs(d) > 3);
      if (round) { it.getBoundingClientRect(); it.style.transition = ''; it.style.opacity = ''; }
      it.classList.toggle('on', !d); it.setAttribute('aria-hidden', String(!!d));
    });
    thumbs.forEach((t, i) => t.setAttribute('aria-current', String(i === cur)));
    const t = thumbs[cur], b = books[cur], d = b.plays ? songData(b.id) : null, m = t.offsetLeft - shelf.offsetLeft;
    if (m < shelf.scrollLeft + 20 || m + t.offsetWidth > shelf.scrollLeft + shelf.clientWidth - 20) shelf.scrollLeft = m - shelf.clientWidth / 2 + t.offsetWidth / 2;
    prompt.classList.toggle('on', b.plays); ring.classList.toggle('on', b.plays);
    info.replaceChildren(el('h3', '', b.title), el('p', '', el('b', '', `By ${b.by}`), ...(b.arranged ? [el('span', '', `Arranged by ${b.arranged}`)] : []), ...(d ? [el('span', '', clock(d.duration))] : [])));
    act.replaceChildren(...(b.plays ? [button('bk-main', listen, icon(PLAY), 'Listen'), button('', () => onLearn(books[cur].id), icon(KEYS), 'Learn to play it')] : [el('span', '', 'Only the cover for now')]));
  }
  function go(i) { const j = (i + n) % n; if (j !== cur) { cur = j; layout(); } }

  let x0 = null, moved = false, ended = -1e9, wheel = 0;
  stage.addEventListener('click', e => { const it = e.target.closest?.('.bk-item'); if (!it || performance.now() - ended < 250) return; if (+it.dataset.i === cur) listen(); else go(+it.dataset.i); });
  stage.addEventListener('pointerdown', e => { if (e.button > 0) return; x0 = e.clientX; moved = false; });
  stage.addEventListener('pointermove', e => { if (x0 === null) return; const dx = e.clientX - x0; if (!moved && Math.abs(dx) > 8) { moved = true; stage.classList.add('drag'); stage.setPointerCapture?.(e.pointerId); } if (Math.abs(dx) >= 60) { go(cur - Math.sign(dx)); x0 = e.clientX; } });
  const up = () => { if (moved) ended = performance.now(); x0 = null; moved = false; stage.classList.remove('drag'); };
  stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);
  stage.addEventListener('wheel', e => { e.preventDefault(); wheel += Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY; if (Math.abs(wheel) >= 50) { go(cur + Math.sign(wheel)); wheel = 0; } }, { passive: false });

  layout();
  queueMicrotask(() => { const p = root.closest('.pn'); if (p) for (const [k, v] of [['--a', W.accent], ['--g0', W.ground[0]], ['--g1', W.ground[1]]]) p.style.setProperty(k, v); });
  return {
    nodes: [root],
    key(e) {
      if (e.altKey || e.ctrlKey || e.metaKey) return false;
      if (e.code === 'KeyE') { if (!e.repeat) listen(); return true; }
      const to = keyTo(cur, e.key, n); if (to === null) return false;
      go(to); return true;
    },
  };
}
