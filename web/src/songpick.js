// Picking a song at the piano, in one of two looks: records you swipe between, each half out of a sleeve drawn from its
// own notes, or the printed music standing on the piano's own desk. A swipe, the arrows, a click on one at the side or a
// dot goes to a song; each can be played for you or played by you. The house's panel gives it Tab and Esc.
import { SONGS, buildSong } from './audio/pure/songs.js';
import { score } from './pure/sheet.js';
import { placeOf, keyTo, clock } from './pure/songpick.js';
import { drawFront, FRONT } from './sheetdraw.js';
import { LOOK, paintSleeve, paintVinyl, paintLabel } from './sleeves.js';
import { fontsListed } from './fonts.js';

const CSS = `
.pn.pn-songs { padding: 0; place-items: stretch; backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px); background: radial-gradient(120% 90% at 50% 0%, rgba(14,20,30,.8), rgba(5,7,11,.95)); }
.pn.pn-songs .pn-box { width: 100%; height: 100%; max-height: none; border: 0; border-radius: 0; background: none; display: flex; flex-direction: column; overflow: hidden;
  padding: calc(18px + env(safe-area-inset-top, 0px)) 0 calc(70px + env(safe-area-inset-bottom, 0px)); font-family: 'JetBrains Mono', ui-monospace, Menlo, Consolas, monospace; -webkit-tap-highlight-color: transparent; }
.pn.pn-songs .pn-box > h2 { flex: none; margin: 0 28px; font: 700 12px/1.2 'JetBrains Mono', ui-monospace, monospace; letter-spacing: .22em; text-transform: uppercase; }
/* The way out is the couch's round Esc button. */
.pn.pn-songs .pn-box > h2 > button { display: none; }
.pn.pn-songs .up { display: flex; border: 1px solid var(--glass-line); font: 700 13px/1 'JetBrains Mono', ui-monospace, Menlo, Consolas, monospace; padding: 0 16px 0 10px; background: var(--glass); color: #f1f5fb; }
.pn.pn-songs .up:hover { background: rgba(5,7,11,.8); }
.pn.pn-songs button:focus-visible { outline: 2px solid var(--c, #3ee6c4); outline-offset: 3px; }
.sp { --c: #3ee6c4; flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; align-items: center; user-select: none; -webkit-user-select: none; }
.sp-stage { position: relative; flex: 1 1 0; min-height: 0; align-self: stretch; container-type: size; overflow: hidden; perspective: 1500px; touch-action: pan-y; cursor: grab; }
.sp-stage.drag { cursor: grabbing; }
.sp-item { position: absolute; cursor: pointer; transition: transform .55s cubic-bezier(.2,.75,.2,1), filter .4s, opacity .3s; }
.sp-item:not(.on) { filter: brightness(.55) saturate(.85); }
.sp-info { flex: none; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; padding: 0 20px; text-align: center; }
.sp-info h3 { margin: 0; display: flex; flex-wrap: wrap; align-items: center; justify-content: center; column-gap: 24px; color: #fff; }
.sp-info p { margin: 0; display: flex; flex-wrap: wrap; justify-content: center; column-gap: 22px; font-size: 14px; line-height: 1.5; color: #c9d2df; }
.sp-info p span { white-space: nowrap; }
.sp-fa { font-family: 'Noto Nastaliq Urdu', 'Times New Roman', serif; font-weight: 500; line-height: 1.9; white-space: nowrap; }
.sp-act { flex: none; display: flex; justify-content: center; gap: 12px; margin-top: 14px; }
.pn.pn-songs .sp-act button { display: inline-flex; align-items: center; gap: 9px; height: 46px; padding: 0 20px; white-space: nowrap; font: 700 14px/1 'JetBrains Mono', ui-monospace, monospace; background: rgba(255,255,255,.07); border: 1px solid rgba(255,255,255,.24); }
.pn.pn-songs .sp-act button:hover { background: rgba(255,255,255,.14); }
.pn.pn-songs .sp-act .sp-main { background: var(--c); border-color: var(--c); color: #0b0d10; }
.pn.pn-songs .sp-act .sp-main:hover { background: color-mix(in srgb, var(--c) 82%, #fff); }
.sp-act svg { flex: none; display: block; }
.sp-nav { flex: none; display: flex; align-items: center; gap: 14px; margin-top: 10px; }
.pn.pn-songs .sp-arrow { display: grid; place-items: center; width: 40px; height: 40px; padding: 0 0 2px; border-radius: 50%; font-size: 20px; line-height: 1; background: rgba(255,255,255,.06); border: 1px solid rgba(255,255,255,.14); }
.pn.pn-songs .sp-arrow:hover { background: rgba(255,255,255,.12); }
.pn.pn-songs .sp-dot { display: grid; place-items: center; width: 30px; height: 40px; padding: 0; border: 0; background: none; }
.sp-dots { display: flex; }
.sp-dot::before { content: ''; width: 12px; height: 12px; border-radius: 50%; background: var(--dot); box-shadow: inset 0 0 0 1px rgba(255,255,255,.28); opacity: .6; transition: opacity .2s; }
.sp-dot:hover::before { opacity: 1; }
.sp-dot[aria-current="true"]::before { opacity: 1; box-shadow: 0 0 0 3px #0a0c11, 0 0 0 5px var(--c); }
/* The house's prompt: the ring on the chosen one's top edge, the E and what it does just over it. */
.sp .prompt { left: var(--rx); top: calc(var(--ry) - 26px); transform: translate(-50%, -100%); z-index: 210; }
.pn .sp .pring { display: block; left: calc(var(--rx) - 6px); top: calc(var(--ry) - 6px); z-index: 210; }

.sp-disc { position: absolute; border-radius: 50%; }
.sp-disc canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
.sp-disc canvas + canvas { inset: 32.5%; width: 35%; height: 35%; }
.sp-disc.turning canvas + canvas { animation: sp-turn 1.8s linear infinite; }
@keyframes sp-turn { to { transform: rotate(1turn); } }
.sp-page { display: block; background: #f4f1e8; box-shadow: 0 0 0 .5px rgba(60,45,25,.35); }

.sp-vinyl .sp-stage { --out: .66; --near: 1.48; --far: .5; --wide: 27cqw; --head: 56px; --s: min(100cqh - var(--head) - 40px, var(--wide), 420px);
  --t: calc(var(--head) + (100cqh - var(--head) - 40px - var(--s)) / 2); --rx: calc(50% + var(--out) / 2 * var(--s)); --ry: calc(var(--t) + .02 * var(--s)); }
.sp-vinyl .sp-item { left: calc(50% - var(--s) / 2); top: var(--t); width: var(--s); height: var(--s); z-index: calc(100 - var(--a));
  transform: translateX(calc(var(--side) * (var(--near) + (var(--a) - 1) * var(--far)) * var(--s))) translateZ(calc(-120px - var(--a) * 50px)) rotateY(calc(var(--side) * -40deg)); }
.sp-vinyl .sp-item.on { transform: none; }
.sp-pair { position: absolute; inset: 0; transition: transform .65s cubic-bezier(.3,.7,.2,1); }
.sp-vinyl .on .sp-pair { transform: translateX(calc(var(--out) / -2 * 100%)); }
.sp-vinyl .sp-disc { inset: 2%; transition: transform .65s cubic-bezier(.3,.7,.2,1); box-shadow: 0 18px 26px -10px rgba(0,0,0,.8); }
.sp-vinyl .on .sp-disc { transform: translateX(calc(var(--out) / .96 * 100%)); }
.sp-sleeve { position: absolute; inset: 0; border-radius: 3px; background: var(--bg); box-shadow: 0 26px 40px -18px rgba(0,0,0,.95), 10px 0 14px -8px rgba(0,0,0,.65); }
.sp-sleeve canvas { display: block; width: 100%; height: 100%; border-radius: 3px; }
.sp-vinyl .sp-info { min-height: 96px; }
.sp-vinyl .sp-info h3 { font: 900 clamp(28px, 3.6vw, 50px)/1.05 'Archivo', 'Arial Black', sans-serif; text-transform: uppercase; letter-spacing: .01em; }
.sp-vinyl .sp-fa { font-size: .62em; color: #f3d389; text-transform: none; letter-spacing: 0; }

.pn.pn-songs:has(.sp-sheet) { background: radial-gradient(70% 60% at 50% 30%, rgba(122,84,40,.62), rgba(60,40,22,.35) 60%, transparent 80%), linear-gradient(rgba(24,18,15,.86), rgba(12,9,8,.96)); }
.pn.pn-songs:has(.sp-sheet) .pn-box > h2 { color: #e9c78a; }
.sp-sheet { --c: #e9c78a; }
.sp-sheet .sp-stage { --head: 56px; --near: 1.02; --far: .7; --w: min((100cqh - var(--head) - 17px) * .70696, 46cqw, 460px); --rx: 50%; --ry: calc(100cqh - 17px - var(--w) / .70696); }
.sp-sheet .sp-stage::after { content: ''; position: absolute; inset: auto 0 0; height: 18px; z-index: 200; pointer-events: none; background: linear-gradient(#d9b26a 0 2px, #6d5226 2px 3px, #2a201a 3px, #120d0b); box-shadow: 0 -3px 8px rgba(0,0,0,.35); }
.sp-sheet .sp-item { left: calc(50% - var(--w) / 2); bottom: 17px; width: var(--w); aspect-ratio: 620 / 877; transform-origin: 50% 100%; z-index: calc(100 - var(--a));
  transform: translateX(calc(var(--side) * (var(--near) + (var(--a) - 1) * var(--far)) * var(--w))) rotate(calc(var(--side) * (1deg + var(--a) * .8deg))) scale(calc(.88 - var(--a) * .03)); }
.sp-sheet .sp-item.on { transform: none; }
.sp-item .sp-page { position: relative; width: 100%; height: 100%; }
.sp-sheet .sp-item .sp-page { box-shadow: 0 0 0 .5px rgba(60,45,25,.35), 0 10px 26px rgba(0,0,0,.5); }
.sp-under { position: absolute; inset: 0; background: #ebe6d9; box-shadow: 0 0 0 .5px rgba(60,45,25,.45), 0 3px 8px rgba(0,0,0,.3); }
.sp-sheet .sp-info { min-height: 82px; padding-top: 12px; }
.sp-sheet .sp-info h3 { font: 700 28px/1.3 Georgia, 'Times New Roman', serif; }
.sp-sheet .sp-info p { font: italic 16px/1.5 Georgia, 'Times New Roman', serif; color: #d6cbbb; }
.sp-sheet .sp-fa { font-size: 20px; color: #f3d9a6; }

/* Where the record comes out less, its top is behind the sleeve, so the ring sits on the sleeve. */
@media (max-width: 700px) {
  .sp-info h3 { flex-direction: column; }
  .sp-vinyl .sp-stage { --out: .44; --near: 1.26; --wide: 58cqw; --rx: calc(50% - .22 * var(--s)); --ry: var(--t); }
  .sp-vinyl .sp-info { min-height: 118px; }
  .sp-vinyl .sp-info h3 { font-size: 28px; }
  .sp-sheet .sp-stage { --near: .9; }
  .sp-sheet .sp-info { min-height: 112px; }
  .sp-sheet .sp-info h3 { font-size: 24px; }
  .pn.pn-songs .sp-act { gap: 8px; }
  .pn.pn-songs .sp-act button { padding: 0 13px; gap: 7px; font-size: 13px; }
}
/* Under 350 wide the longest line takes two rows: room kept for it, so the pictures stay one size. */
@media (max-width: 349px) { .sp .sp-info.sp-info { min-height: 142px; } .sp-vinyl .sp-info h3 { font-size: 22px; } .pn.pn-songs .sp-act button { padding: 0 10px; font-size: 12px; } }
@media (max-height: 520px) and (orientation: landscape) {
  .pn.pn-songs .pn-box { padding-bottom: calc(62px + env(safe-area-inset-bottom, 0px)); }
  .sp { display: grid; grid-template-columns: minmax(0, 1fr) minmax(336px, .83fr); grid-template-rows: 1fr auto auto 1fr; justify-items: center; }
  .sp-stage { grid-row: 1 / 5; justify-self: stretch; -webkit-mask-image: linear-gradient(90deg, #000 86%, transparent); mask-image: linear-gradient(90deg, #000 86%, transparent); }
  .sp-info { grid-column: 2; grid-row: 1; align-self: end; } .sp-act { grid-column: 2; grid-row: 2; } .sp-nav { grid-column: 2; grid-row: 3; }
  .sp-vinyl .sp-stage { --out: .5; --near: 1.3; --wide: 52cqw; --rx: calc(50% - .25 * var(--s)); --ry: var(--t); }
  .sp-vinyl .sp-info h3 { font-size: 24px; } .sp-sheet .sp-info h3 { font-size: 22px; }
  .pn.pn-songs .sp-act { gap: 8px; } .pn.pn-songs .sp-act button { padding: 0 11px; gap: 7px; font-size: 13px; height: 42px; }
}
@media (pointer: coarse) { .sp .sp-stage.sp-stage { --head: 14px; } .pn .sp .pring { display: none; } .pn.pn-songs .up { padding: 0 20px; } .pn.pn-songs .up b { display: none; } }
@media (prefers-reduced-motion: reduce) { .sp-item, .sp-pair, .sp-disc { transition: none !important; } .sp-disc canvas + canvas { animation: none !important; } }
`;
const el = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; };
const button = (cls, fn, ...kids) => { const b = el('button', cls, ...kids); b.type = 'button'; b.addEventListener('click', fn); return b; };
const icon = d => { const s = el('i'); s.innerHTML = `<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">${d}</svg>`; return s.firstChild; };
const PLAY = '<path d="M7 4.6v14.8a1 1 0 0 0 1.5.86l12-7.4a1 1 0 0 0 0-1.72l-12-7.4A1 1 0 0 0 7 4.6z"/>';
const KEYS = '<path fill-rule="evenodd" d="M4.5 4h15A1.5 1.5 0 0 1 21 5.5v13a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5v-13A1.5 1.5 0 0 1 4.5 4zM5 6v12h3.4v-5H7.3V6zm5.7 0v7H9.9v5h4.2v-5h-.8V6zm6 0v7h-1.1v5H19V6z"/>';

const facts = new Map();
// What is said about a song: its title as printed, in its own language too, who wrote it and how long it is.
export function songFacts(id) {
  let f = facts.get(id);
  if (!f) { const { heading, native, composer, pages } = score(id); f = { id, heading, native, composer, pages: pages.length, by: composer.split(',')[0], seconds: buildSong(id).duration }; facts.set(id, f); }
  return f;
}

// The art waits for its letters (a few seconds at most), then each picture is painted once and kept for the visit.
const FONTS = [["500 40px 'Noto Nastaliq Urdu'", '\u062e'], ["900 40px 'Archivo'", 'A'], ["700 15px 'JetBrains Mono'", 'A'], ["118px 'Allura'", 'A']];
let letters = null;
const lettersIn = () => letters ||= fontsListed().then(() => Promise.race([Promise.allSettled(FONTS.map(([f, t]) => document.fonts.load(f, t))), new Promise(r => setTimeout(r, 4000))]));
const kept = new Map(), jobs = [];
let working = false;
const idle = f => (typeof requestIdleCallback === 'function' ? requestIdleCallback(f, { timeout: 400 }) : setTimeout(f, 30));
function painted(key, paint) {
  let c = kept.get(key);
  if (!c) { c = document.createElement('canvas'); kept.set(key, c); jobs.push(() => paint(c)); work(); }
  return c;
}
function work() {
  if (working || !jobs.length) return;
  working = true;
  lettersIn().then(() => idle(() => { jobs.shift()(); working = false; work(); }));
}
const sleeve = id => painted(`sleeve:${id}`, c => paintSleeve(c, id, 760));
const disc = (id, size = '', px = 760) => el('div', 'sp-disc', painted(`vinyl:${id}${size}`, c => paintVinyl(c, id, px)), painted(`label:${id}${size}`, c => paintLabel(c, id, songFacts(id).heading, songFacts(id).by, Math.round(px * 0.4))));
function paintPage(c, id, wide) {
  c.width = Math.round(wide * Math.min(2, devicePixelRatio || 1)); c.height = Math.round((c.width * FRONT.h) / FRONT.w);
  drawFront(c.getContext('2d'), score(id), c.width);
}

function style() {
  if (document.getElementById('sp-css')) return;
  const s = el('style', '', CSS); s.id = 'sp-css'; document.head.append(s);
}
// Paints the look's pictures ahead, in quiet moments, once you sit at the piano.
export function warm(look) {
  style(); lettersIn();
  if (look === 'vinyl') for (const { id } of SONGS) { sleeve(id); disc(id); }
}
// The song's small picture beside the keys: its record, which turns while it plays, or its first page.
export function thumb(look, id) {
  style();
  if (look === 'vinyl') return disc(id, ':small', 144);
  const c = painted(`page:${id}`, p => paintPage(p, id, 96));
  c.className = 'sp-page';
  return c;
}

// `nodes` go into the panel, `key` takes its keys and says whether it used one, `stop` when it closes. `playing` is the
// song on now, whose record turns.
export function songPick({ look, start = 0, playing = null, onListen, onLearn, onBack }) {
  style();
  const songs = SONGS.map(s => songFacts(s.id)), n = songs.length, vinyl = look === 'vinyl';
  let cur = start;
  const root = el('div', `sp sp-${look}`), stage = el('div', 'sp-stage'), info = el('div', 'sp-info');
  root.setAttribute('role', 'region'); root.setAttribute('aria-roledescription', 'carousel'); root.setAttribute('aria-label', vinyl ? 'Records' : 'Sheet music');
  info.setAttribute('aria-live', 'polite');
  const items = songs.map((s, i) => {
    const it = el('div', 'sp-item');
    it.dataset.i = i; it.setAttribute('role', 'img'); it.setAttribute('aria-label', vinyl ? `The record of ${s.heading}` : `The first page of ${s.heading}`);
    if (vinyl) {
      const d = disc(s.id), cover = el('div', 'sp-sleeve', sleeve(s.id));
      cover.style.setProperty('--bg', LOOK[s.id].bg); d.classList.toggle('turning', s.id === playing);
      it.append(el('div', 'sp-pair', d, cover));
    } else {
      for (let k = Math.min(3, Math.floor(s.pages / 7)); k > 0; k--) { const u = el('i', 'sp-under'); u.style.transform = `translate(${k * 2.5}px, ${-k * 1.5}px) rotate(${k * 0.35}deg)`; it.append(u); }
      it.append(el('canvas', 'sp-page'));
    }
    return it;
  });
  const prompt = el('div', 'prompt on', el('b', '', 'E'), 'Play it for me'), ring = el('div', 'pring on');
  prompt.setAttribute('aria-hidden', 'true');
  stage.append(...items, prompt, ring);
  const act = el('div', 'sp-act', button('sp-main', () => onListen(songs[cur].id), icon(PLAY), 'Play it for me'), button('', () => onLearn(songs[cur].id), icon(KEYS), 'Play it myself'));
  const arrow = (glyph, label, d) => { const b = button('sp-arrow', () => go(cur + d), glyph); b.setAttribute('aria-label', label); return b; };
  const dots = songs.map((s, i) => { const b = button('sp-dot', () => go(i)); b.setAttribute('aria-label', s.heading); b.style.setProperty('--dot', LOOK[s.id].label); return b; });
  const nav = el('div', 'sp-nav', arrow('\u2039', 'Previous song', -1), el('div', 'sp-dots', ...dots), arrow('\u203a', 'Next song', 1));
  const back = button('up on', onBack, el('b', '', 'Esc'), 'Back');
  root.append(stage, info, act, nav, back);

  function layout() {
    items.forEach((it, i) => {
      const d = placeOf(i, cur, n), was = it.at;
      // The one that goes round the back fades in on the other side instead of flying across.
      const round = was !== undefined && Math.abs(d - was) > n / 2;
      if (round) { it.style.transition = 'none'; it.style.opacity = '0'; }
      it.at = d;
      it.style.setProperty('--a', Math.abs(d)); it.style.setProperty('--side', Math.sign(d));
      if (round) { it.getBoundingClientRect(); it.style.transition = ''; it.style.opacity = ''; }
      it.classList.toggle('on', !d); it.setAttribute('aria-hidden', String(!!d));
    });
    dots.forEach((b, i) => b.setAttribute('aria-current', String(i === cur)));
    const s = songs[cur], name = el('h3', '', el('span', '', s.heading));
    if (s.native) { const f = el('span', 'sp-fa', s.native); f.lang = 'fa'; f.dir = 'rtl'; name.append(f); }
    info.replaceChildren(name, el('p', '', el('span', '', s.composer), el('span', '', clock(s.seconds))));
  }
  function go(i) { const j = (i + n) % n; if (j !== cur) { cur = j; layout(); } }

  // The pages are drawn at the size they stand, so their lines stay sharp.
  let wide = 0, alive = true;
  const sized = vinyl ? null : new ResizeObserver(() => lettersIn().then(() => {
    const w = items[0].offsetWidth;
    if (!alive || !w || w === wide) return;
    wide = w;
    items.forEach((it, i) => paintPage(it.lastChild, songs[i].id, w));
  }));
  sized?.observe(stage);

  // A click on one at the side goes to it, on the chosen one plays it; a drag or swipe moves one for every 60 px and is
  // not also a click; a wheel moves one for every 50.
  let x0 = null, moved = false, ended = -1e9, wheel = 0;
  stage.addEventListener('click', e => {
    const it = e.target.closest?.('.sp-item');
    if (!it || performance.now() - ended < 250) return;
    if (+it.dataset.i === cur) onListen(songs[cur].id); else go(+it.dataset.i);
  });
  stage.addEventListener('pointerdown', e => { if (e.button > 0) return; x0 = e.clientX; moved = false; });
  stage.addEventListener('pointermove', e => {
    if (x0 === null) return;
    const dx = e.clientX - x0;
    if (!moved && Math.abs(dx) > 8) { moved = true; stage.classList.add('drag'); stage.setPointerCapture?.(e.pointerId); }
    if (Math.abs(dx) >= 60) { go(cur - Math.sign(dx)); x0 = e.clientX; }
  });
  const up = () => { if (moved) ended = performance.now(); x0 = null; moved = false; stage.classList.remove('drag'); };
  stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);
  stage.addEventListener('wheel', e => {
    e.preventDefault();
    wheel += Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (Math.abs(wheel) >= 50) { go(cur + Math.sign(wheel)); wheel = 0; }
  }, { passive: false });

  layout();
  return {
    nodes: [root],
    key(e) {
      if (e.altKey || e.ctrlKey || e.metaKey) return false;
      if (e.code === 'KeyE') { if (!e.repeat) onListen(songs[cur].id); return true; }
      const to = keyTo(cur, e.key, n);
      if (to === null) return false;
      go(to);
      return true;
    },
    stop() { alive = false; sized?.disconnect(); },
    get at() { return cur; },
  };
}
