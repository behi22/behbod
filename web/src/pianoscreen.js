// The screen at the piano: the song on the stand, what to do with it, the keyboard and the few things that go with each.
// It says what was pressed (`on`) and shows what it is told; what happens is pianomode.js's.
import { keyboard, keyAt, strength, noteName, rangeOf, windowFor, windowEnd, isBlack, LOW, HIGH } from './pure/pianokeys.js';
import { clock, loudness } from './pure/songpick.js';
import { LEAVE, WORLDS } from './pure/pianolooks.js';

const CSS = `
body[data-piano] .tag, body[data-piano] #closet, body[data-piano] .touch, body[data-piano] .kpill { display: none; }
body[data-piano] .lane { top: calc(84px + env(safe-area-inset-top, 0px)); z-index: 32; }
body[data-piano] .corner { z-index: 33; top: calc(16px + env(safe-area-inset-top, 0px)); padding: 0; border-radius: 12px; } body[data-piano] .corner .ib { width: 44px; height: 44px; }
.ps { --a: #3ee6c4; --r: #3ee6c4; --l: #8fa4ff; --you: #fff; --bar: rgba(8, 11, 17, .84); --edge: rgba(255, 255, 255, .13); position: fixed; inset: 0; z-index: 30; pointer-events: none; display: flex; flex-direction: column;
  padding: env(safe-area-inset-top, 0px) env(safe-area-inset-right, 0px) env(safe-area-inset-bottom, 0px) env(safe-area-inset-left, 0px); font: 500 13px/1.3 'JetBrains Mono', ui-monospace, Menlo, Consolas, monospace; color: #e8edf5; -webkit-tap-highlight-color: transparent; user-select: none; -webkit-user-select: none; }
.ps button { font: inherit; color: inherit; cursor: pointer; touch-action: manipulation; }
.ps button:focus-visible, .ps input:focus-visible { outline: 2px solid var(--a); outline-offset: 2px; }
.ps svg { flex: none; display: block; }
.ps [hidden] { display: none !important; }
.ps-top, .ps-foot { position: relative; z-index: 3; pointer-events: auto; }
.ps-top { display: flex; align-items: center; gap: 12px; padding: 12px 74px 12px 14px; background: linear-gradient(rgba(6, 9, 14, .82), rgba(6, 9, 14, 0)); pointer-events: none; }
.ps-top > * { pointer-events: auto; }
.ps-song { flex: 0 1 auto; min-width: 0; display: flex; align-items: center; gap: 13px; height: 60px; padding: 5px 15px 5px 6px; text-align: left; border: 1px solid var(--edge); border-radius: 12px; background: var(--bar); }
.ps-song:hover { border-color: var(--a); }
.ps-cover { flex: none; width: 34px; height: 48px; border-radius: 2px 4px 4px 2px; background: #1a2836; box-shadow: 2px 0 0 -1px #f1ede2, 3px 1px 0 -1px #cfc9bb, 0 4px 10px rgba(0, 0, 0, .5); overflow: hidden; } .ps-cover canvas { display: block; width: 100%; height: 100%; }
.ps-say { min-width: 0; display: flex; flex-direction: column; gap: 3px; }
.ps-say b { font: 800 18px/1.1 'Archivo', 'Arial Black', sans-serif; letter-spacing: .01em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ps-say i { font-style: normal; font-size: 12px; color: #b6c0cf; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ps-pick { flex: none; display: inline-flex; align-items: center; gap: 8px; padding-left: 14px; border-left: 1px solid var(--edge); height: 34px; font-weight: 700; color: var(--a); white-space: nowrap; }
.ps kbd { font: 700 11px/1 'JetBrains Mono', ui-monospace, monospace; border: 1.5px solid currentColor; border-radius: 5px; padding: 3px 5px; }
.ps-modes { flex: none; margin: 0 auto; display: flex; padding: 4px; border: 1px solid var(--edge); border-radius: 12px; background: var(--bar); }
.ps-modes button { height: 44px; padding: 0 18px; border: 0; border-radius: 9px; background: none; font-weight: 700; white-space: nowrap; color: #c3ccda; } .ps-modes button:hover { color: #fff; }
.ps-modes button[aria-pressed="true"] { background: var(--a); color: #061014; }
.ps-out { flex: none; display: flex; gap: 8px; align-items: center; }
.ps-b { display: inline-flex; align-items: center; justify-content: center; gap: 9px; min-width: 44px; height: 44px; padding: 0 14px; border: 1px solid var(--edge); border-radius: 11px; background: var(--bar); font-weight: 700; white-space: nowrap; }
.ps-b:hover { background: rgba(28, 36, 48, .95); } .ps-b[aria-pressed="true"] { border-color: var(--a); color: var(--a); }
.ps-b:disabled { opacity: .45; cursor: default; }
.ps-leave { font-weight: 500; font-size: 12px; color: #c9d2df; background: none; padding: 0 10px; border-color: transparent; text-decoration: underline; text-underline-offset: 4px; text-decoration-color: rgba(255, 255, 255, .35); }
.ps-main { background: var(--a); border-color: var(--a); color: #061014; padding: 0 18px; } .ps-main:hover { background: color-mix(in srgb, var(--a) 80%, #fff); }
.ps-stage { position: relative; flex: 1 1 0; min-height: 0; }
.ps-fall { position: absolute; inset: 0; width: 100%; height: 100%; -webkit-mask-image: linear-gradient(transparent, #000 16%); mask-image: linear-gradient(transparent, #000 16%); }
.ps[data-way="fall"]::before { content: ''; position: absolute; inset: 0; background: linear-gradient(rgba(5, 7, 11, .5), rgba(5, 7, 11, .8) 45%, rgba(5, 7, 11, .94)); }
.ps[data-way="pages"]::before { content: ''; position: absolute; inset: 0; background: radial-gradient(90% 80% at 50% 44%, rgba(9, 13, 20, .62), rgba(5, 7, 11, .9)); }
.ps-pages { position: absolute; inset: 4px 16px 14px; display: flex; justify-content: center; align-items: center; }
.ps-leaf { position: relative; background: #f4f1e8; box-shadow: 0 18px 40px -14px rgba(0, 0, 0, .8); } .ps-l { border-radius: 4px 0 0 4px; } .ps-r { border-radius: 0 4px 4px 0; } .ps-pages.one .ps-leaf { border-radius: 4px; } .ps-pages.one .ps-r { display: none; }
.ps-leaf canvas { position: absolute; inset: 0; width: 100%; height: 100%; border-radius: inherit; } .ps-leaf canvas + canvas { mix-blend-mode: multiply; }
.ps-word { position: absolute; left: 50%; bottom: 18px; transform: translateX(-50%); z-index: 2; padding: 9px 16px; border-radius: 10px; background: var(--bar); border: 1px solid var(--edge); font-weight: 700; white-space: nowrap; text-align: center; }
.ps-word b { color: var(--a); }
.ps-map { position: relative; flex: none; height: 44px; margin: 0 8px; pointer-events: auto; }
.ps-map canvas { position: absolute; left: 0; right: 0; top: 10px; width: 100%; height: 24px; border-radius: 3px; }
.ps-map input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: ew-resize; touch-action: none; } .ps-map:focus-within { outline: 2px solid var(--a); border-radius: 6px; }
.ps-keys { position: relative; z-index: 2; flex: none; height: clamp(96px, 17vh, 168px); pointer-events: auto; touch-action: none; cursor: pointer; background: linear-gradient(#d9d7d0, #f3f1ea 12%, #f1efe8 86%, #cfccc3); border-top: 1px solid rgba(255, 255, 255, .16); overflow: hidden; }
.ps[data-way="pages"] .ps-keys { height: clamp(72px, 11vh, 104px); }
.ps-k { position: absolute; top: 0; box-sizing: border-box; }
.ps-w { height: 100%; border-left: 1px solid #5d6068; }
.ps-x { height: 62%; z-index: 1; background: #1a1c22; border-bottom: 5px solid #0a0b0e; border-radius: 0 0 3px 3px; box-shadow: 0 3px 5px rgba(0, 0, 0, .55), inset 2px 0 0 #2d3039, inset -2px 0 0 #0f1014; }
.ps-k.on { background: color-mix(in srgb, var(--k) 90%, #fff); box-shadow: 0 0 22px color-mix(in srgb, var(--k) 70%, transparent); } .ps-w.on { transform: translateY(2px); } .ps-x.on { border-bottom-width: 2px; }
.ps-k.next { background: repeating-linear-gradient(135deg, var(--k) 0 7px, color-mix(in srgb, var(--k) 62%, #fff) 7px 14px); animation: ps-ask 1.1s ease-in-out infinite; } .ps-k.given { box-shadow: inset 0 0 0 2px var(--k); }
@keyframes ps-ask { 50% { filter: brightness(1.28); } }
.ps-k span, .ps-k em { position: absolute; left: 0; right: 0; text-align: center; font-style: normal; font-weight: 700; pointer-events: none; }
.ps-w span { bottom: 8px; font-size: 14px; color: #1d2530; } .ps-x span { bottom: 5px; font-size: 12px; color: #fff; } .ps-w em { bottom: 27px; font-size: 11px; color: #4d5663; } .ps-x em { bottom: 21px; font-size: 9px; color: #c5cedb; } .ps-k.on span, .ps-k.on em, .ps-k.next span, .ps-k.next em { color: #05070b; }
.ps-foot { display: flex; flex-direction: column; gap: 8px; padding: 10px 14px 12px; background: rgba(7, 10, 15, .92); border-top: 1px solid rgba(255, 255, 255, .08); transition: opacity .35s, transform .35s; }
.ps-time { display: flex; align-items: center; gap: 12px; font-variant-numeric: tabular-nums; } .ps-time > span { flex: none; color: #c3ccda; }
.ps-wave { position: relative; flex: 1 1 auto; height: 44px; } .ps-wave canvas { position: absolute; inset: 6px 0; width: 100%; height: 32px; }
.ps-wave input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: pointer; } .ps-wave:focus-within { outline: 2px solid var(--a); outline-offset: 1px; border-radius: 6px; }
.ps-row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.ps-seg { display: inline-flex; border: 1px solid var(--edge); border-radius: 11px; overflow: hidden; } .ps-seg button { height: 44px; padding: 0 13px; border: 0; background: var(--bar); font-weight: 700; white-space: nowrap; color: #c3ccda; } .ps-seg button + button { border-left: 1px solid var(--edge); } .ps-seg button:hover { color: #fff; }
.ps-seg button[aria-pressed="true"] { background: color-mix(in srgb, var(--a) 22%, #0a0e14); color: #fff; box-shadow: inset 0 -3px 0 var(--a); } .ps-seg button:focus-visible { outline-offset: -3px; }
.ps-step { display: inline-flex; align-items: center; border: 1px solid var(--edge); border-radius: 11px; background: var(--bar); } .ps-step button { width: 44px; height: 42px; border: 0; background: none; font-size: 20px; line-height: 1; } .ps-step button:hover { color: var(--a); } .ps-step output { min-width: 104px; text-align: center; font-weight: 700; white-space: nowrap; }
.ps-loud { display: inline-flex; align-items: center; gap: 10px; height: 44px; padding: 0 13px; border: 1px solid var(--edge); border-radius: 11px; background: var(--bar); } .ps-loud input { width: 104px; height: 44px; margin: 0; accent-color: var(--a); }
.ps-end { margin-left: auto; display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.ps-ped { transition: none; } .ps-ped.down { background: color-mix(in srgb, var(--a) 26%, #0a0e14); border-color: var(--a); color: #fff; }
.ps-dot { width: 13px; height: 13px; border-radius: 50%; background: #ff5d6c; } [aria-pressed="true"] > .ps-dot { border-radius: 3px; }
.ps-more { display: none; }
.ps[data-way="keys"] .ps-stage { pointer-events: none; } .ps[data-way="keys"] .ps-word { bottom: auto; top: 14px; }
.ps[data-way="keys"] .ps-foot { align-self: center; width: min(1180px, calc(100% - 28px)); box-sizing: border-box; margin-bottom: 14px; border: 1px solid var(--edge); border-radius: 16px; background: rgba(7, 10, 15, .82); }
.ps.quiet .ps-foot, .ps.quiet .ps-top { opacity: 0; transform: none; }
.ps-top { transition: opacity .35s; }
.ps-live { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
@media (max-width: 1180px) { .ps-pick .w, .ps-say i { display: none; } }
@media (max-width: 1040px) { .ps-foot .ps-more { display: inline-flex; } .ps:not(.open) .ps-second { display: none !important; } .ps-end { margin-left: 0; } }
@media (max-width: 900px) { .ps-pick kbd { display: none; } }
@media (max-width: 760px) {
  .ps-top { flex-wrap: wrap; gap: 8px; padding: 8px 60px 8px 8px; } .ps-song { flex: 1 1 0; height: 50px; } .ps-cover { width: 27px; height: 38px; } .ps-say b { font-size: 15px; } .ps-pick { padding-left: 10px; }
  .ps-modes { order: 3; flex: 1 0 100%; margin: 0 -52px 0 0; box-sizing: border-box; } .ps-modes button { flex: 1 1 0; padding: 0 6px; }
  .ps-out { flex: none; } .ps-out .ps-b { padding: 0 12px; }
  .ps-b kbd { display: none; } .ps-foot { padding: 8px 8px 10px; } .ps-row { gap: 6px; } .ps-seg { flex: 1 1 100%; } .ps-seg button { flex: 1 1 0; padding: 0 4px; font-size: 12px; } .ps-step output { min-width: 58px; } .ps-step .w { display: none; }
  .ps[data-way="keys"] .ps-foot { width: 100%; margin: 0; border-radius: 0; border-width: 1px 0 0; } .ps-pages { inset: 4px 6px 8px; }
  body[data-piano] .corner { top: calc(9px + env(safe-area-inset-top, 0px)); right: 8px; } body[data-piano] .lane { top: calc(126px + env(safe-area-inset-top, 0px)); }
}
@media (max-height: 520px) and (orientation: landscape) {
  .ps-top { flex-wrap: nowrap; padding: 6px 64px 4px 8px; gap: 8px; } .ps-song { height: 48px; flex: 0 1 230px; } .ps-pick { display: none; } .ps-cover { width: 26px; height: 36px; } .ps-modes { order: 0; flex: none; margin: 0 auto; padding: 2px; } .ps-modes button { padding: 0 12px; }
  .ps-foot { padding: 5px 8px 6px; gap: 4px; } .ps-foot .ps-time { flex: 1 1 200px; } .ps-foot { flex-flow: row wrap; align-items: center; } .ps[data-mode="learn"] .ps-row { display: contents; } .ps-row > .ps-seg { order: 1; } .ps-map { height: 30px; } .ps-map canvas { top: 5px; height: 20px; } .ps-keys, .ps[data-way="pages"] .ps-keys { height: 92px; }
  .ps-seg { flex: none; } .ps-step output { min-width: 52px; } .ps-step .w { display: none; } .ps-b kbd { display: none; }
  body[data-piano] .corner { top: calc(8px + env(safe-area-inset-top, 0px)); right: 8px; } body[data-piano] .lane { top: calc(58px + env(safe-area-inset-top, 0px)); }
}
@media (pointer: coarse) { .ps kbd { display: none; } }
@media (prefers-reduced-motion: reduce) { .ps-k.next { animation: none; } .ps-foot, .ps-top { transition: none; } }
.pc-chip { position: absolute; right: calc(16px + env(safe-area-inset-right, 0px)); top: calc(66px + env(safe-area-inset-top, 0px)); display: flex; align-items: center; gap: 12px; height: 44px; padding: 0 6px 0 14px; border: 1px solid var(--glass-line); border-radius: 13px; background: var(--glass); color: #f1f5fb; font: 700 13px/1 'JetBrains Mono', ui-monospace, monospace; white-space: nowrap; pointer-events: auto; }
.pc-chip button { display: inline-flex; align-items: center; gap: 8px; height: 34px; padding: 0 12px; border: 0; border-radius: 9px; background: rgba(255, 255, 255, .1); color: inherit; font: inherit; cursor: pointer; position: relative; } .pc-chip button::after { content: ''; position: absolute; inset: -5px; } .pc-chip button:hover { background: rgba(255, 255, 255, .2); } .pc-chip button:focus-visible { outline: 2px solid var(--accent); }
.pc-chip svg { color: var(--accent); }
body:is([data-mode="range"], [data-mode="saber"], [data-mode="gaze"]) .pc-chip { display: none; }
`;
const el = (tag, cls = '', ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; };
const icon = (d, s = 18) => { const i = el('i'); i.innerHTML = `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="currentColor" aria-hidden="true">${d}</svg>`; return i.firstChild; };
const I = { play: '<path d="M7 4.6v14.8a1 1 0 0 0 1.5.86l12-7.4a1 1 0 0 0 0-1.72l-12-7.4A1 1 0 0 0 7 4.6z"/>', pause: '<path d="M6 4.5h4.2v15H6zM13.8 4.5H18v15h-4.2z"/>', stop: '<path d="M6 6h12v12H6z"/>', start: '<path d="M5 5h2.6v14H5zM19.5 5.6v12.8a.8.8 0 0 1-1.25.66L9 12.66a.8.8 0 0 1 0-1.32l9.25-6.4a.8.8 0 0 1 1.25.66z"/>',
  book: '<path d="M4 4.5A2.5 2.5 0 0 1 6.5 2H19a1 1 0 0 1 1 1v14.5H6.7a1.6 1.6 0 1 0 0 3H20V22H6.5A2.5 2.5 0 0 1 4 19.5zM8 6v1.8h8V6zm0 3.6v1.8h5.5V9.6z"/>', note: '<path d="M9 17.5V5.2l11-2.4v12.4a3.2 3.2 0 1 1-2-2.95V7.3l-7 1.5v8.9a3.2 3.2 0 1 1-2-2.95z"/>' };

// The board's own small picture: every key as a line, the lit ones in their colour, and the part in view framed.
function drawMap(c, lit, lo, hi) {
  const w = c.clientWidth, h = 24; if (!w) return;
  if (c.width !== w * 2) { c.width = w * 2; c.height = h * 2; }
  const g = c.getContext('2d'), all = keyboard(); g.setTransform(2, 0, 0, 2, 0, 0); g.clearRect(0, 0, w, h);
  for (const k of all.keys) { g.fillStyle = lit.get(k.m) || (k.black ? '#11141a' : '#c9ccd0'); g.fillRect(k.x * w + 0.3, 0, k.w * w - 0.6, k.black ? h * 0.6 : h); }
  const a = all.at(lo).x * w, b = (all.at(hi).x + all.at(hi).w) * w;
  g.fillStyle = 'rgba(5, 8, 12, .62)'; g.fillRect(0, 0, a, h); g.fillRect(b, 0, w - b, h); g.lineWidth = 2; g.strokeStyle = '#fff'; g.strokeRect(a + 1, 1, b - a - 2, h - 2);
}

export function pianoStyle() { if (!document.getElementById('ps-css')) { const s = el('style', '', CSS); s.id = 'ps-css'; document.head.append(s); } }

// `look`: the choices (pure/pianolooks.js); `stage`: what draws the notes, or null; `on`: what each press does.
export function makePianoScreen({ look, stage, on, coarse, midi, host = null }) {
  pianoStyle();
  const W = WORLDS[look.world], root = el('section', 'ps'); root.setAttribute('aria-label', 'The piano'); root.dataset.way = look.way;
  for (const [k, v] of [['--a', W.accent], ['--r', W.right], ['--l', W.left], ['--you', W.you]]) root.style.setProperty(k, v);
  const btn = (cls, fn, ...kids) => { const b = el('button', cls, ...kids); b.type = 'button'; b.addEventListener('click', e => { fn(); if (e.detail) b.blur(); }); return b; };
  const say = (b, label) => { b.setAttribute('aria-label', label); return b; }, press = (b, v) => b.setAttribute('aria-pressed', String(!!v)), kbd = t => el('kbd', '', t);
  const seg = (label, list, fn) => { const s = el('div', 'ps-seg'); s.setAttribute('role', 'group'); s.setAttribute('aria-label', label); const all = new Map(list.map(([k, t]) => { const b = btn('', () => fn(k), t); s.append(b); return [k, b]; })); return { el: s, set: v => all.forEach((b, k) => press(b, k === v)), show: ks => all.forEach((b, k) => { b.hidden = !ks.includes(k); }) }; };

  // On top: the book on the stand, the three things to do, the ways out.
  const cover = el('span', 'ps-cover'), title = el('b'), by = el('i'), song = btn('ps-song', () => on.songs(), cover, el('span', 'ps-say', title, by), el('span', 'ps-pick', icon(I.book), el('span', 'w', 'Songs'), kbd('Enter')));
  const modes = el('div', 'ps-modes'); modes.setAttribute('role', 'group'); modes.setAttribute('aria-label', 'What to do');
  const mode = new Map([['free', 'Free play'], ['listen', 'Listen'], ['learn', 'Learn']].map(([k, t]) => { const b = btn('', () => on.mode(k), t); b.dataset.do = k; modes.append(b); return [k, b]; }));
  const leave = btn('ps-b ps-leave', () => on.stand(true), LEAVE[look.leave]), up = btn('ps-b ps-stand', () => on.stand(false), kbd('Esc'), 'Stand up'); leave.title = 'Stand up and leave the song playing';
  const out = el('div', 'ps-out', leave, up), top = el('header', 'ps-top', song, modes, out);

  const place = el('div', 'ps-stage'), word = el('div', 'ps-word'), live = el('div', 'ps-live'); live.setAttribute('aria-live', 'polite'); word.hidden = true;
  if (stage) place.append(stage.el);
  place.append(word, live);

  // The keyboard, and on a small screen the whole of it in little over it, to move along.
  const keys = el('div', 'ps-keys'), map = el('div', 'ps-map'), little = el('canvas'), slide = el('input'); keys.setAttribute('role', 'group'); keys.setAttribute('aria-label', 'Piano keys');
  Object.assign(slide, { type: 'range', min: 0, step: 1 }); slide.setAttribute('aria-label', 'Which part of the keyboard'); slide.addEventListener('input', () => { from = keyboard().keys[+slide.value].m; moved = true; build(); });
  map.append(little, slide);

  // Below: where one is in the song, and what goes with each thing to do.
  const t0 = el('span'), t1 = el('span'), wave = el('canvas'), seek = el('input'); Object.assign(seek, { type: 'range', min: 0, max: 1000, step: 1 }); seek.setAttribute('aria-label', 'Where in the song');
  let holding = false; seek.addEventListener('input', () => { holding = true; on.seek((+seek.value / 1000) * long); }); seek.addEventListener('change', () => { holding = false; });
  const time = el('div', 'ps-time', t0, el('div', 'ps-wave', wave, seek), t1);
  const play = btn('ps-b ps-main', () => on.play()), start = say(btn('ps-b', () => on.seek(0), icon(I.start)), 'From the start');
  const slower = say(btn('', () => on.speed(-1), '\u2212'), 'Slower'), faster = say(btn('', () => on.speed(1), '+'), 'Faster'), speed = el('output'), pace = el('div', 'ps-step', slower, speed, faster);
  const loud = el('input'), loudBox = el('label', 'ps-loud ps-second', 'Loud', loud); Object.assign(loud, { type: 'range', min: 0, max: 150, step: 5 }); loud.setAttribute('aria-label', 'How loud'); loud.addEventListener('input', () => on.loud(+loud.value / 100));
  const again = btn('ps-b ps-second', () => on.loop()), names = btn('ps-b ps-second', () => on.names(), 'Note names'), duet = btn('ps-b ps-second', () => on.duet(), 'BH-22 joins in'), pedal = btn('ps-b ps-ped', () => on.pedal(), 'Pedal');
  const parts = seg('Which notes are yours', [['tune', 'The tune'], ['right', 'Right hand'], ['left', 'Left hand'], ['both', 'Both hands']], on.part), waits = seg('How it goes on', [['wait', 'Waits for me'], ['time', 'Keeps time']], k => on.waits(k === 'wait'));
  const rec = btn('ps-b', () => on.record(), el('span', 'ps-dot'), el('span', '', 'Record')), hear = btn('ps-b', () => on.hear(), icon(I.play), el('span'));
  const lower = say(btn('', () => on.shift(-1), '\u2039'), 'Letters an octave lower'), higher = say(btn('', () => on.shift(1), '\u203a'), 'Letters an octave higher'), octave = el('output'), octaves = el('div', 'ps-step ps-letters', lower, octave, higher);
  const rows = btn('ps-b ps-letters ps-second', () => on.rows()), plug = btn('ps-b ps-second', () => on.midi(), 'MIDI keyboard'), more = btn('ps-b ps-more', () => { const o = root.classList.toggle('open'); more.setAttribute('aria-expanded', String(o)); more.textContent = o ? 'Less' : 'More'; on.fit(); }, 'More'); more.setAttribute('aria-expanded', 'false');
  names.setAttribute('aria-keyshortcuts', 'N'); names.title = 'Show the note names on the keys (N)'; pedal.setAttribute('aria-keyshortcuts', 'Space');
  const row = el('div', 'ps-row', play, start, rec, hear, parts.el, waits.el, pace, octaves, pedal, more, el('div', 'ps-end', again, duet, rows, names, plug, loudBox)), foot = el('footer', 'ps-foot', time, row);
  root.append(top, place, map, keys, foot);

  let board = keyboard(), dom = new Map(), from = 48, moved = false, small = false, long = 1, state = {}, letters = new Map(), lit = new Map(), next = new Map(), waveOf = '', wide = 0, printed = '';
  // Which keys are on the screen: all 88, or on a small one the song's own while it plays, and keys a finger can hit when you play.
  function build() {
    wide = root.clientWidth || innerWidth; const few = wide / 52 < 15, yours = state.mode !== 'listen';
    small = few && yours;
    if (small) { const whites = Math.max(8, Math.floor(wide / 44)); from = windowFor([], whites, from); board = keyboard(from, windowEnd(from, whites)); slide.max = 52 - whites; slide.value = keyboard().keys.findIndex(k => k.m === from); }
    else board = few && state.data ? keyboard(...rangeOf(state.data.low, state.data.high).map((m, i) => (isBlack(m) ? m + (i ? 1 : -1) : m))) : keyboard();
    map.hidden = !small || keys.hidden;
    const id = `${board.lo}-${board.hi}`;
    if (keys.dataset.board !== id) {
      keys.dataset.board = id; dom = new Map(); lit = new Map(); next = new Map();
      keys.replaceChildren(...board.keys.map(k => { const d = el('div', `ps-k ${k.black ? 'ps-x' : 'ps-w'}`); d.style.left = `${k.x * 100}%`; d.style.width = `${k.w * 100}%`; d.dataset.m = k.m; d.setAttribute('aria-hidden', 'true'); dom.set(k.m, d); return d; }));
    }
    print();
    if (small) drawMap(little, lit, board.lo, board.hi);
  }
  function print() {
    const room = wide / board.whites, id = `${keys.dataset.board} ${room} ${!!state.names} ${[...letters].join()}`;
    if (keys.hidden || id === printed) return; printed = id;
    for (const [m, d] of dom) {
      const kids = [], black = isBlack(m);
      if (state.names && room > (black ? 30 : 17)) kids.push(el('em', '', noteName(m)));
      if (letters.has(m) && room > 13) kids.push(el('span', '', letters.get(m)));
      d.replaceChildren(...kids);
    }
  }
  // Fingers, a pen or the mouse on the keys: each its own note, and sliding along strikes every key it comes to.
  const held = new Map();
  const under = e => { const r = keys.getBoundingClientRect(), y = (e.clientY - r.top) / r.height; return { m: keyAt(board, (e.clientX - r.left) / r.width, y), y }; };
  keys.addEventListener('pointerdown', e => { if (e.button > 0) return; e.preventDefault(); const { m, y } = under(e); keys.setPointerCapture(e.pointerId); held.set(e.pointerId, m); if (m) on.down(m, e.pointerType === 'pen' && e.pressure ? 0.3 + 0.7 * e.pressure : strength(y)); });
  keys.addEventListener('pointermove', e => { if (!held.has(e.pointerId)) return; const { m, y } = under(e), was = held.get(e.pointerId); if (m === was) return; if (was) on.up(was); held.set(e.pointerId, m); if (m) on.down(m, strength(y)); });
  const end = e => { const m = held.get(e.pointerId); held.delete(e.pointerId); if (m) on.up(m); };
  keys.addEventListener('pointerup', end); keys.addEventListener('pointercancel', end);
  // On a narrow screen the top has no room for the second way out: it stands with the buttons below.
  const narrow = matchMedia('(max-width: 900px)');
  function seat() { const to = narrow.matches ? row : out; if (leave.parentNode !== to) to.insertBefore(leave, narrow.matches ? more : up); }
  let floor = 1;
  const fits = new ResizeObserver(() => { seat(); build(); stage?.fit(); waveOf = ''; if (state.mode) show({}); floor = Math.max(0.1, (place.getBoundingClientRect().bottom - 12) / (root.clientHeight || 1)); }); fits.observe(root); fits.observe(place);
  (host || document.body).append(root); if (!host) document.body.dataset.piano = look.way;

  function drawWave(data, loop) {
    const w = wave.clientWidth; if (!w) return;
    const n = Math.floor(w / 5), key = `${data.id}:${n}:${loop}`; if (key === waveOf) return; waveOf = key;
    wave.width = w * 2; wave.height = 64; const g = wave.getContext('2d'); g.scale(2, 2);
    loudness(data, n).forEach((v, i) => { const h = 3 + v * 26, t = (i / n) * data.duration; g.fillStyle = loop && (t < loop[0] || t > loop[1]) ? 'rgba(255,255,255,.16)' : 'rgba(255,255,255,.42)'; g.fillRect(i * 5, 16 - h / 2, 3, h); });
    if (loop) { g.fillStyle = W.accent; for (const t of loop) g.fillRect((t / data.duration) * w - 1, 0, 2, 32); }
    shade.width = wave.width; shade.height = 64; shade.getContext('2d').drawImage(wave, 0, 0); seenAt = -1;
  }
  const shade = el('canvas'); let seenAt = -1;
  // What changes while a song goes: the time, and the part already heard in the accent.
  function clockTo(at, data) {
    t0.textContent = clock(Math.max(0, at)); if (!holding) seek.value = Math.round((at / data.duration) * 1000);
    const x = Math.round((at / data.duration) * wave.width); if (x === seenAt || !waveOf) return; seenAt = x;
    seek.setAttribute('aria-valuetext', `${clock(Math.max(0, at))} of ${clock(data.duration)}`);
    const g = wave.getContext('2d'); g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, wave.width, 64); g.drawImage(shade, 0, 0); g.globalCompositeOperation = 'source-atop'; g.fillStyle = W.accent; g.fillRect(0, 0, x, 64); g.restore(); g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#fff'; g.fillRect(Math.max(0, Math.min(wave.width - 4, x - 2)), 0, 4, 64); g.restore();
  }
  // Everything that changes when something is pressed.
  function show(change) {
    const was = state; state = { ...state, ...change };
    const s = state, d = s.data, free = s.mode === 'free', learn = s.mode === 'learn', listen = s.mode === 'listen';
    root.dataset.mode = s.mode; mode.forEach((b, k) => press(b, k === s.mode));
    title.textContent = d && !free ? d.title : 'Choose a song'; by.textContent = d && !free ? d.credit : 'Play anything, or open a book'; song.setAttribute('aria-label', d && !free ? `${d.title}, ${d.credit}. Choose another song` : 'Choose a song');
    const pic = s.cover?.(d && !free ? d.id : null); if (pic && cover.firstChild !== pic) cover.replaceChildren(pic);
    time.hidden = free || !d; play.hidden = start.hidden = pace.hidden = again.hidden = free; parts.el.hidden = waits.el.hidden = !learn; duet.hidden = !listen || !d?.duet; rec.hidden = !free; hear.hidden = !free || !s.mine; pedal.disabled = !free; octaves.hidden = coarse || listen; rows.hidden = coarse || listen; plug.hidden = !midi || listen; leave.hidden = !(listen && s.playing);
    if (d) { long = d.duration; t1.textContent = clock(long); if (!time.hidden) drawWave(d, s.loop); parts.show(s.parts || []); }
    play.replaceChildren(icon(s.playing ? I.pause : I.play), s.playing ? 'Pause' : 'Play', kbd('Space')); parts.set(s.part); waits.set(s.waits ? 'wait' : 'time');
    speed.replaceChildren(el('span', 'w', 'Speed '), `${Math.round(s.rate * 100)}%`); again.textContent = s.loop ? 'Stop repeating' : s.loopFrom !== null ? 'Repeat to here' : 'Repeat a part'; press(again, s.loop || s.loopFrom !== null);
    press(names, s.names); press(duet, s.duet); press(rec, s.recording); rec.lastChild.textContent = s.recording ? 'Stop' : 'Record'; hear.lastChild.textContent = s.mine ? `Hear yours, ${clock(s.mine)}` : ''; loud.value = Math.round(s.level * 100);
    octave.textContent = s.range || ''; rows.textContent = s.rows === 2 ? 'Letters: two hands' : 'Letters: one hand'; press(plug, s.plugged);
    if (change.letters) letters = change.letters;
    keys.hidden = look.way === 'keys' && !(coarse && !listen);
    if (was.mode !== s.mode || was.data !== s.data || keys.hidden === !map.hidden) build();
    if (change.letters || was.names !== s.names) print();
    if (was.mode !== s.mode) stage?.fit();
  }
  return {
    root, show, clockTo, midiButton: plug, get board() { return board; }, get small() { return small; }, get floor() { return floor; }, get state() { return state; },
    // Brings keys into the part in view, and says which of them are.
    reach(midis) { if (!small) return midis; const w = windowFor(midis, board.whites, from); if (w !== from) { from = w; build(); } return midis.filter(m => m >= board.lo && m <= board.hi); },
    // `now`: Map of key to colour, `asked`: the keys wanted next, `given`: those the house takes.
    light(now, asked, given) {
      for (const [m, d] of dom) {
        const c = now.get(m), n = asked.get(m), q = given.get(m), k = c || n || q || '';
        if (d.kind === k + (c ? 1 : n ? 2 : q ? 3 : 0)) continue; d.kind = k + (c ? 1 : n ? 2 : q ? 3 : 0);
        d.classList.toggle('on', !!c); d.classList.toggle('next', !c && !!n); d.classList.toggle('given', !c && !n && !!q); d.style.setProperty('--k', k);
      }
      if (small) { const all = new Map([...given, ...asked, ...now]); const id = [...all].join(); if (id !== lit.id) { lit = all; lit.id = id; drawMap(little, all, board.lo, board.hi); } }
    },
    pedal(down) { pedal.classList.toggle('down', down); press(pedal, down); },
    word(...text) { word.hidden = !text.length; word.replaceChildren(...text); },
    tell(text) { live.textContent = text; },
    quiet(on) { root.classList.toggle('quiet', on); },
    focus() { mode.get('free').focus({ preventScroll: true }); },
    stop() { fits.disconnect(); root.remove(); if (!host) delete document.body.dataset.piano; },
  };
}

// What says that a song was left playing, and stops it, wherever in the house one is.
export function makeSongChip({ host, stop }) {
  pianoStyle();
  const name = el('span'), b = el('button', '', icon(I.stop, 14), 'Stop'), chip = el('div', 'pc-chip', icon(I.note, 16), name, b); chip.setAttribute('role', 'status');
  b.type = 'button'; b.addEventListener('click', stop);
  return { show(title) { if (title) { name.textContent = title; b.setAttribute('aria-label', `Stop ${title}`); if (!chip.isConnected) host.append(chip); } else chip.remove(); }, get on() { return chip.isConnected; } };
}
