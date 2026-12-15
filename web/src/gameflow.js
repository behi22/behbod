// The games panel: my favorite games in a cover flow, dressed like the video corner's Watch picker (the room hidden
// behind dark glass, the title small in the accent, the chosen game's name big with one line under it, a row of tiles
// and the keys). Arrows, Home and End, a swipe, a side cover or a tile move along; the house's panel gives it Esc, the
// Close button and Tab.
import { GAMES } from './pure/shelf.js';
import { coverCanvas, coverStep, coverReady, fontsReady } from './covers.js';
import { keyTo, slot, nearestFirst } from './pure/gameflow.js';

const X = "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M6.5 6.5l11 11M17.5 6.5l-11 11' stroke='%23e8edf5' stroke-width='2' stroke-linecap='round'/%3E%3C/svg%3E\")";
const CSS = `
.pn.pn-games { padding: 0; place-items: stretch; background: radial-gradient(120% 90% at 50% 0%, rgba(14,20,30,.8), rgba(5,7,11,.95)); backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px); }
.pn.pn-games .pn-box { width: 100%; height: 100%; max-height: none; border: 0; border-radius: 0; background: transparent; display: flex; flex-direction: column; gap: 12px;
  padding: calc(18px + env(safe-area-inset-top, 0px)) max(20px, 4vw) calc(16px + env(safe-area-inset-bottom, 0px)); font-family: 'JetBrains Mono', ui-monospace, Menlo, Consolas, monospace; -webkit-tap-highlight-color: transparent; }
.pn.pn-games .pn-box > h2 { flex: none; margin: 0; font: 700 12px/1.2 'JetBrains Mono', ui-monospace, monospace; letter-spacing: .22em; text-transform: uppercase; color: #3ee6c4; }
.pn.pn-games .pn-box > h2 > button { flex: none; width: 36px; height: 36px; padding: 0; border-radius: 50%; font-size: 0; background: rgba(255,255,255,.06) ${X} center / 18px no-repeat; border: 1px solid rgba(255,255,255,.14); }
.pn.pn-games .pn-box > h2 > button:hover { background-color: rgba(255,255,255,.12); }
.pn.pn-games button:focus-visible { outline: 2px solid #3ee6c4; outline-offset: 3px; }
.gf { --cw: max(120px, min(320px, 58vw)); --spread: 1; flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; justify-content: center; gap: clamp(10px, 2vh, 18px); user-select: none; -webkit-user-select: none; }
.gf-stage { position: relative; flex: 0 1 auto; height: calc(var(--cw) * 1.238 * 1.2); min-height: calc(120px * 1.238 * 1.2); container-type: size; margin: 0 calc(-1 * max(20px, 4vw)); perspective: 1200px; overflow: hidden; touch-action: pan-y; cursor: grab;
  -webkit-mask-image: linear-gradient(90deg, transparent 0, #000 8%, #000 92%, transparent 100%); mask-image: linear-gradient(90deg, transparent 0, #000 8%, #000 92%, transparent 100%); }
.gf-stage.drag { cursor: grabbing; }
.gf-item { position: absolute; left: 50%; top: 44%; width: var(--cw); width: min(var(--cw), 100cqh / 1.238 / 1.2); aspect-ratio: 256 / 317; border-radius: 4px; background: var(--bg); box-shadow: 0 18px 30px -12px rgba(0,0,0,.85);
  transition: transform .5s cubic-bezier(.2,.75,.2,1), opacity .35s, filter .35s; }
.gf-item canvas { display: block; width: 100%; height: 100%; border-radius: 4px; }
.gf-item:not(.on) { filter: brightness(.6) saturate(.85); cursor: pointer; }
.gf-item.on { box-shadow: 0 0 0 1px rgba(255,255,255,.14), 0 26px 44px -14px rgba(0,0,0,.9), 0 0 50px -12px var(--a); }
.gf-info { flex: none; min-height: 104px; display: flex; flex-direction: column; align-items: center; gap: 8px; text-align: center; }
.gf-kick { font-size: 10px; font-weight: 700; letter-spacing: .18em; text-transform: uppercase; color: #3ee6c4; }
.gf-info h3 { margin: 0; font: 900 clamp(26px, 3.6vw, 52px)/.95 'Archivo', 'Arial Black', sans-serif; letter-spacing: .02em; text-transform: uppercase; color: #fff; }
.gf-info p { margin: 0; font-size: 14px; line-height: 1.6; color: #c9d2df; }
.gf-nav { flex: none; display: flex; align-items: center; justify-content: center; gap: 12px; }
.pn.pn-games .gf-arrow { flex: none; display: grid; place-items: center; width: 40px; height: 40px; padding: 0; border-radius: 50%; font-size: 20px; line-height: 1; color: #e8edf5; background: rgba(255,255,255,.06); border: 1px solid rgba(255,255,255,.14); }
.pn.pn-games .gf-arrow:hover { background: rgba(255,255,255,.12); }
.pn.pn-games .gf-arrow[aria-disabled="true"] { opacity: .3; cursor: default; }
.gf-row { display: flex; align-items: flex-end; gap: 4px; height: 38px; min-width: 0; padding: 0 2px; }
.pn.pn-games .gf-tile { flex: 0 1 auto; width: 12px; height: 28px; padding: 0; border: 0; border-radius: 2px; cursor: pointer; background: linear-gradient(180deg, var(--a) 0 20%, var(--bg) 20%);
  box-shadow: inset 0 0 0 1px rgba(255,255,255,.14); filter: brightness(.7); transition: height .2s, filter .2s; }
.pn.pn-games .gf-tile:hover { filter: none; }
.pn.pn-games .gf-tile[aria-current="true"] { height: 38px; filter: none; box-shadow: 0 0 0 2px #3ee6c4, 0 0 12px rgba(62,230,196,.45); }
.gf-keys { flex: none; display: flex; justify-content: center; gap: 22px; font-size: 11px; color: #8a93a6; }
.gf-keys kbd { font: 700 10px 'JetBrains Mono', monospace; border: 1px solid currentColor; border-radius: 4px; padding: 1px 6px; opacity: .8; }
@media (max-width: 700px), (pointer: coarse) { .gf-keys { display: none; } }
@media (max-width: 700px) {
  .gf { --cw: max(120px, min(320px, 70vw)); --spread: .8; }
  .gf-info { min-height: 130px; justify-content: flex-start; }
  .gf-info h3 { font-size: 26px; }
  .gf-row { gap: 3px; } .pn.pn-games .gf-tile { width: 9px; }
}
/* Under 350 wide some names and lines take more rows: room kept for the tallest, so the cover stays one size. */
@media (max-width: 349px) {
  .gf-info { min-height: 148px; }
  .gf-stage { min-height: calc(100px * 1.238 * 1.2); }
}
@media (max-height: 520px) and (orientation: landscape) {
  .gf { --cw: max(110px, min(320px, (100dvh - 110px) / 1.49)); display: grid; grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr); grid-template-rows: auto auto; align-content: center; column-gap: 20px; row-gap: 12px; }
  .gf-stage { grid-row: 1 / 3; align-self: center; min-height: 0; margin-right: 0; }
  .gf-info { grid-row: 1; align-self: end; min-height: 146px; justify-content: flex-end; }
  .gf-info h3 { font-size: 24px; }
  .gf-nav { grid-row: 2; align-self: start; }
  .gf-row { gap: 3px; } .pn.pn-games .gf-tile { width: 8px; }
}
@media (prefers-reduced-motion: reduce) { .gf-item, .pn.pn-games .gf-tile { transition: none; } }
`;
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const num = i => String(i + 1).padStart(2, '0');

// `nodes` go into the panel; `key` takes the panel's keys and says whether it used one; `stop` when the panel closes.
export function gameFlow({ games = GAMES, start = 0 } = {}) {
  if (!document.getElementById('gf-css')) { const s = el('style'); s.id = 'gf-css'; s.textContent = CSS; document.head.append(s); }
  const n = games.length;
  let cur = Math.max(0, Math.min(n - 1, start)), alive = true, painting = false;
  const root = el('div', 'gf'), stage = el('div', 'gf-stage');
  root.setAttribute('role', 'region'); root.setAttribute('aria-roledescription', 'carousel'); root.setAttribute('aria-label', 'My favorite games');
  const items = games.map((g, i) => {
    const it = el('div', 'gf-item');
    it.style.setProperty('--bg', g.bg); it.style.setProperty('--a', g.accent); it.dataset.i = i;
    it.setAttribute('role', 'img'); it.setAttribute('aria-label', `The ${g.title} cover: ${g.pic}`);
    stage.append(it);
    return it;
  });
  const info = el('div', 'gf-info');
  info.setAttribute('aria-live', 'polite');
  const arrow = (text, label, d) => {
    const b = el('button', 'gf-arrow', text);
    b.type = 'button'; b.setAttribute('aria-label', label);
    b.addEventListener('click', () => go(cur + d));
    return b;
  };
  const prev = arrow('\u2039', 'Previous game', -1), next = arrow('\u203a', 'Next game', 1);
  const row = el('div', 'gf-row');
  row.setAttribute('role', 'group'); row.setAttribute('aria-label', 'All my games');
  const tiles = games.map((g, i) => {
    const b = el('button', 'gf-tile');
    b.type = 'button'; b.style.setProperty('--bg', g.bg); b.style.setProperty('--a', g.accent);
    b.setAttribute('aria-label', `No. ${num(i)}, ${g.title}`);
    b.addEventListener('click', () => go(i, true));
    row.append(b);
    return b;
  });
  const keys = el('div', 'gf-keys');
  keys.innerHTML = '<span><kbd>&larr;</kbd> <kbd>&rarr;</kbd> choose</span><span><kbd>ESC</kbd> close</span>';
  const nav = el('div', 'gf-nav');
  nav.append(prev, row, next);
  root.append(stage, info, nav, keys);

  function layout() {
    items.forEach((it, i) => {
      const s = slot(i - cur);
      it.style.transform = `translate(-50%, -50%) translateX(calc(${s.x}% * var(--spread))) translateZ(${s.z}px) rotateY(${s.turn}deg)`;
      it.style.zIndex = String(s.layer); it.style.opacity = s.shown ? '1' : '0'; it.style.visibility = s.shown ? '' : 'hidden';
      it.classList.toggle('on', i === cur); it.setAttribute('aria-hidden', String(i !== cur));
    });
    tiles.forEach((b, i) => { b.setAttribute('aria-current', String(i === cur)); b.tabIndex = i === cur ? 0 : -1; });
    prev.setAttribute('aria-disabled', String(cur === 0)); next.setAttribute('aria-disabled', String(cur === n - 1));
    const g = games[cur];
    info.replaceChildren(el('span', 'gf-kick', `No. ${num(cur)} / ${n}`), el('h3', null, g.title), el('p', null, g.line));
  }
  function go(i, focusTile = false) {
    const j = Math.max(0, Math.min(n - 1, i));
    if (focusTile) tiles[j].focus({ preventScroll: true });
    if (j === cur) return;
    cur = j; layout(); paint();
  }
  // The covers not drawn yet (the shelf usually draws them ahead), nearest first, a part at a time in 6 ms a frame.
  function paint() {
    if (painting) return;
    painting = true;
    const tick = () => {
      if (!alive) { painting = false; return; }
      if (fontsReady()) {
        const until = performance.now() + 6;
        for (const i of nearestFirst(cur, n)) {
          if (items[i].firstChild) continue;
          while (!coverReady(games[i]) && performance.now() < until) coverStep(games[i], i + 1);
          if (!coverReady(games[i])) break;
          items[i].append(coverCanvas(games[i], i + 1));
        }
      }
      if (items.some(it => !it.firstChild)) requestAnimationFrame(tick); else painting = false;
    };
    requestAnimationFrame(tick);
  }

  // A click or tap on a side cover goes to it; a drag or swipe moves a game for every 60 px (and is not also a click); a
  // sideways wheel (or any wheel when the panel has nothing to scroll) moves one for every 50.
  let x0 = null, moved = false, dragEnd = -1e9, wheel = 0;
  stage.addEventListener('click', e => { const it = e.target.closest?.('.gf-item'); if (it && performance.now() - dragEnd > 250) go(Number(it.dataset.i)); });
  stage.addEventListener('pointerdown', e => { if (e.button > 0) return; x0 = e.clientX; moved = false; });
  stage.addEventListener('pointermove', e => {
    if (x0 === null) return;
    const dx = e.clientX - x0;
    if (!moved && Math.abs(dx) > 8) { moved = true; stage.classList.add('drag'); stage.setPointerCapture?.(e.pointerId); }
    if (Math.abs(dx) >= 60) { go(cur - Math.sign(dx)); x0 = e.clientX; }
  });
  const up = () => {
    if (moved) dragEnd = performance.now();
    x0 = null; moved = false; stage.classList.remove('drag');
  };
  stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);
  stage.addEventListener('wheel', e => {
    const box = root.parentElement, still = !box || box.scrollHeight <= box.clientHeight + 1;
    const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : (e.shiftKey || still) ? e.deltaY : 0;
    if (!d) return;
    e.preventDefault();
    wheel += d;
    if (Math.abs(wheel) >= 50) { go(cur + Math.sign(wheel)); wheel = 0; }
  }, { passive: false });

  layout(); paint();
  return {
    nodes: [root],
    key(e) {
      if (e.altKey || e.ctrlKey || e.metaKey) return false;
      const to = keyTo(cur, e.key, n);
      if (to === null) return false;
      go(to, tiles.includes(document.activeElement));
      return true;
    },
    stop() { alive = false; },
    get at() { return cur; },
  };
}
