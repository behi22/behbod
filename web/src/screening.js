import { FILMS, loopOf, stillOf, srcFor, clock, step, jump, along, side, cueText } from './pure/screening.js';
import { penOf, still, soften } from './pure/pen.js';

// The screening corner over the room: a picker like a streaming shelf (the chosen film plays big, the three play
// silently in a row of squares under it) and a player built on my story's (the picture on black, the title at the
// very top), with pause, 10 second jumps, a line to drag, sound, captions and full screen. Esc leaves full screen, then
// goes from the player back to the picker and from the picker out. The room holds still while either is open (main.js
// asks `open`).
const I = {
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.2v13.6L19 12z" fill="currentColor"/></svg>',
  pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h3.6v14H7zM13.4 5H17v14h-3.6z" fill="currentColor"/></svg>',
  back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4.5V1.8L7.6 5.6 12 9.4V6.6a6.4 6.4 0 1 1-6.4 6.4H3.5A8.5 8.5 0 1 0 12 4.5z" fill="currentColor"/><text x="12" y="16.3" font-size="6.6" font-weight="700" text-anchor="middle" fill="currentColor" font-family="JetBrains Mono,monospace">10</text></svg>',
  fwd: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4.5V1.8l4.4 3.8L12 9.4V6.6A6.4 6.4 0 1 0 18.4 13h2.1A8.5 8.5 0 1 1 12 4.5z" fill="currentColor"/><text x="12" y="16.3" font-size="6.6" font-weight="700" text-anchor="middle" fill="currentColor" font-family="JetBrains Mono,monospace">10</text></svg>',
  cc: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2.8" y="5.2" width="18.4" height="13.6" rx="2.6" fill="none" stroke="currentColor" stroke-width="1.8"/><text x="12" y="14.9" font-size="6.4" font-weight="700" text-anchor="middle" fill="currentColor" font-family="JetBrains Mono,monospace">CC</text></svg>',
  sound: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor"/><path d="M15.2 8.6a4.6 4.6 0 0 1 0 6.8M17.6 6.2a8 8 0 0 1 0 11.6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
  muted: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor"/><path d="M15.5 9.5l5 5M20.5 9.5l-5 5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
  x: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  full: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 9.5v-3a2 2 0 0 1 2-2h3M14.5 4.5h3a2 2 0 0 1 2 2v3M19.5 14.5v3a2 2 0 0 1-2 2h-3M9.5 19.5h-3a2 2 0 0 1-2-2v-3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  unfull: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 4.5v3a2 2 0 0 1-2 2h-3M19.5 9.5h-3a2 2 0 0 1-2-2v-3M14.5 19.5v-3a2 2 0 0 1 2-2h3M4.5 14.5h3a2 2 0 0 1 2 2v3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
};
const CSS = `
.scr { position: fixed; inset: 0; z-index: 40; font-family: 'JetBrains Mono', ui-monospace, Menlo, Consolas, monospace; color: #e8edf5; -webkit-tap-highlight-color: transparent; }
.scr:focus { outline: none; }
.scr button { font: inherit; color: inherit; cursor: pointer; }
.scr button:focus-visible, .scr a:focus-visible { outline: 2px solid #3ee6c4; outline-offset: 3px; }
.scr kbd { font: 700 10px 'JetBrains Mono', monospace; border: 1px solid currentColor; border-radius: 4px; padding: 1px 6px; opacity: .8; }
.scr video { display: block; }
.scr-x { flex: none; display: grid; place-items: center; width: 36px; height: 36px; padding: 0; border-radius: 50%; background: rgba(255,255,255,.06); border: 1px solid rgba(255,255,255,.14); }
.scr-x svg { width: 18px; height: 18px; }
.scr-x:hover { background: rgba(255,255,255,.12); }
.scr-kick { font-size: 10px; letter-spacing: .18em; text-transform: uppercase; color: #3ee6c4; }

.scr-pick { display: flex; flex-direction: column; gap: clamp(12px, 2.2vh, 22px); box-sizing: border-box; padding: calc(18px + env(safe-area-inset-top, 0px)) max(20px, 4vw) calc(16px + env(safe-area-inset-bottom, 0px));
  background: radial-gradient(120% 90% at 50% 0%, rgba(14,20,30,.8), rgba(5,7,11,.95)); overflow: auto; will-change: opacity; }
.scr-pick[hidden] { display: none; }
/* will-change: without the blur the picker would share a layer, and its letters' edges would turn coloured. */
.scr-room { position: fixed; inset: 0; z-index: 40; width: 100%; height: 100%; pointer-events: none; }
/* Corners cut by pictures, four rounds and two bars that lie over each other: a film or a shade under a border-radius is a
   kind Chrome builds first, 0.2 to 0.4 s each. In one picture of nine parts, their joints showed on the lifted tile. */
.scr-cut { --d: calc(2 * var(--r)); position: absolute; inset: 0; overflow: hidden;
  -webkit-mask: var(--scr-round) 0 0 / var(--d) var(--d) no-repeat, var(--scr-round) 100% 0 / var(--d) var(--d) no-repeat, var(--scr-round) 0 100% / var(--d) var(--d) no-repeat, var(--scr-round) 100% 100% / var(--d) var(--d) no-repeat,
    var(--scr-bar) 50% 0 / calc(100% - var(--d)) 100% no-repeat, var(--scr-bar) 0 50% / 100% calc(100% - var(--d)) no-repeat; }
.scr-head { display: flex; align-items: center; gap: 14px; }
.scr-head h2 { margin: 0; font: 700 12px/1.2 'JetBrains Mono', monospace; letter-spacing: .22em; text-transform: uppercase; color: #3ee6c4; white-space: nowrap; }
.scr-head .sub { font-size: 12px; color: #8a93a6; white-space: nowrap; }
.scr-head .scr-x { margin-left: auto; }
.scr-bill { --r: 16px; position: relative; flex: 1 1 auto; min-height: 240px; border-radius: var(--r); background: #000; box-shadow: 0 24px 60px rgba(0,0,0,.5); }
.scr-bill video { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; transition: opacity .35s; }
.scr-bill .scr-cut::after { content: ''; position: absolute; inset: 0; background: linear-gradient(90deg, rgba(5,7,11,.95) 0%, rgba(5,7,11,.8) 38%, rgba(5,7,11,0) 70%), linear-gradient(0deg, rgba(5,7,11,.6), rgba(5,7,11,0) 40%); pointer-events: none; }
.scr-info { position: absolute; z-index: 1; left: clamp(18px, 3vw, 44px); bottom: clamp(18px, 4vh, 40px); width: min(46%, 560px); display: flex; flex-direction: column; gap: 10px; }
.scr-info h3 { margin: 0; font: 900 clamp(30px, 4.4vw, 64px)/.95 'Archivo', 'Arial Black', sans-serif; letter-spacing: .02em; text-transform: uppercase; color: #fff; }
.scr-info p { margin: 0; font-size: clamp(12px, 1.05vw, 14px); line-height: 1.6; color: #c9d2df; }
.scr-meta { font-size: 11px; color: #8a93a6; letter-spacing: .06em; }
.scr-acts { display: flex; align-items: center; gap: 18px; margin-top: 6px; flex-wrap: wrap; }
.scr-go { display: inline-flex; align-items: center; gap: 8px; height: 40px; padding: 0 18px 0 14px; border-radius: 999px; font-size: 13px; font-weight: 700; color: #05070b !important; background: #3ee6c4; border: 0; }
.scr-go svg { width: 18px; height: 18px; }
.scr-go:hover { background: #6ff0d6; }
.scr-link { color: #b49cff; font-size: 12px; text-decoration: none; border-bottom: 1px solid rgba(180,156,255,.4); padding-bottom: 1px; }
.scr-link:hover { color: #d2c4ff; }
.scr-line-m { display: none; margin: 0; font-size: 13px; line-height: 1.6; color: #c9d2df; }
.scr-row { flex: none; display: flex; gap: clamp(10px, 1.4vw, 18px); justify-content: center; padding: 8px 4px; overflow-x: auto; scroll-snap-type: x mandatory; }
.scr-tile { position: relative; flex: none; width: clamp(120px, 14vw, 200px); aspect-ratio: 1; padding: 0; border: 0; --r: 12px; border-radius: var(--r); background: none; scroll-snap-align: center;
  transition: transform .25s, filter .25s; filter: brightness(.62) saturate(.8); }
.scr-tile video { width: 100%; height: 100%; object-fit: cover; }
.scr-tile.on, .scr-tile:hover { filter: none; transform: translateY(-4px) scale(1.04); }
.scr-tile .ring { position: absolute; inset: 0; box-sizing: border-box; border: 1px solid rgba(255,255,255,.12); border-radius: var(--r); pointer-events: none; }
.scr-tile.on .ring { border: 2px solid #3ee6c4; }
.scr-tile .cap { position: absolute; left: 0; right: 0; bottom: 0; padding: 22px 10px 9px; text-align: left; background: linear-gradient(0deg, rgba(0,0,0,.85), rgba(0,0,0,0)); font: 800 13px/1.2 'Archivo', sans-serif; letter-spacing: .04em; text-transform: uppercase; color: #fff; }
.scr-keys { flex: none; display: flex; justify-content: center; gap: 22px; font-size: 11px; color: #8a93a6; }
@media (max-width: 700px), (max-height: 520px) and (pointer: coarse) {
  .scr-bill { flex: none; aspect-ratio: 16 / 10; min-height: 0; }
  .scr-bill .scr-cut::after { background: linear-gradient(0deg, rgba(5,7,11,.95), rgba(5,7,11,.1) 70%); }
  .scr-info { left: 16px; right: 16px; bottom: 14px; width: auto; gap: 6px; }
  .scr-info p { display: none; }
  .scr-line-m { display: block; }
  .scr-row { justify-content: flex-start; margin: 0 calc(-1 * max(20px, 4vw)); padding: 6px max(20px, 4vw); }
  .scr-tile { width: 38vw; }
  .scr-keys { display: none; }
}
@media (max-width: 520px) { .scr-head { flex-wrap: wrap; row-gap: 6px; } .scr-head .scr-x { order: 2; } .scr-head .sub { order: 3; flex-basis: 100%; white-space: normal; } }

.scr-play { --top: calc(72px + env(safe-area-inset-top, 0px)); --bot: calc(112px + env(safe-area-inset-bottom, 0px)); --side: max(24px, 6vw); background: #000; color: #f2f7ff; cursor: default; }
.scr-play.idle { cursor: none; }
.scr-play > video { position: absolute; left: 0; right: 0; top: var(--top); width: 100%; height: calc(100% - var(--top) - var(--bot)); object-fit: contain; }
.scr-play .stage { position: absolute; inset: 0; }
.scr-play .top { position: absolute; left: 0; right: 0; top: 0; box-sizing: border-box; height: var(--top); padding: env(safe-area-inset-top, 0px) calc(var(--side) + 48px) 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 5px; text-align: center; pointer-events: none; }
.scr-play .top .k { font-size: 10px; letter-spacing: .3em; text-transform: uppercase; color: #3ee6c4; }
.scr-play .top h1 { margin: 0; font: 900 clamp(20px, 2.6vw, 34px)/1 'Archivo', 'Arial Black', sans-serif; letter-spacing: .08em; text-transform: uppercase; color: #f2f7ff; white-space: nowrap; }
.scr-play .top .scr-x { position: absolute; right: var(--side); top: calc(18px + env(safe-area-inset-top, 0px)); border-color: rgba(181,207,242,.3); pointer-events: auto; }
.scr-play .bot { position: absolute; left: 0; right: 0; bottom: 0; box-sizing: border-box; height: var(--bot); padding: 12px var(--side) calc(10px + env(safe-area-inset-bottom, 0px)); display: flex; flex-direction: column; justify-content: center; gap: 6px; transition: opacity .35s; }
.scr-play.idle .bot { opacity: 0; pointer-events: none; }
.scr-play .line { display: grid; grid-template-columns: auto 1fr auto; align-items: center; gap: 14px; width: 100%; max-width: 1100px; margin: 0 auto; }
.scr-play .time { min-width: 5ch; font-size: 12px; font-variant-numeric: tabular-nums; color: #c9d2df; text-align: center; }
.scr-play .track { position: relative; height: 18px; cursor: pointer; touch-action: none; }
.scr-play .track .rail, .scr-play .track .buf, .scr-play .track .fill { position: absolute; left: 0; top: 7px; height: 4px; border-radius: 2px; }
.scr-play .track .rail { right: 0; background: rgba(255,255,255,.2); }
.scr-play .track .buf { background: rgba(255,255,255,.28); }
.scr-play .track .fill { background: #f2f7ff; }
.scr-play .track .knob { position: absolute; top: 3px; width: 12px; height: 12px; margin-left: -6px; border-radius: 50%; background: #f2f7ff; transform: scale(0); transition: transform .15s; }
.scr-play .track:hover .knob, .scr-play .track.drag .knob, .scr-play .track:focus-visible .knob { transform: none; }
.scr-play .track:focus-visible { outline: none; }
.scr-play .track .tip { position: absolute; bottom: 22px; transform: translateX(-50%); padding: 4px 8px; border-radius: 6px; font-size: 11px; background: rgba(10,13,20,.92); border: 1px solid rgba(255,255,255,.14); opacity: 0; pointer-events: none; transition: opacity .15s; }
.scr-play .track:hover .tip, .scr-play .track.drag .tip { opacity: 1; }
.scr-play .btns { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; width: 100%; max-width: 1100px; margin: 0 auto; }
.scr-play .btns .mid { display: flex; align-items: center; gap: 14px; }
.scr-play .btns .end { justify-self: end; display: flex; align-items: center; gap: 12px; }
.scr-play .ib { color: rgba(242,247,255,.92); }
.scr-play .time { color: rgba(242,247,255,.82); }
.scr-play .ib { display: grid; place-items: center; width: 44px; height: 44px; padding: 0; border: 0; border-radius: 50%; background: transparent; }
.scr-play .ib svg { width: 26px; height: 26px; }
.scr-play .ib.big { width: 52px; height: 52px; border: 1px solid rgba(242,247,255,.35); }
.scr-play .ib.big svg { width: 28px; height: 28px; }
.scr-play .ib:hover { background: rgba(255,255,255,.1); }
.scr-play .ib[aria-pressed="false"] { opacity: .5; }
.scr-play .ib[aria-pressed="true"] { color: #3ee6c4; }
.scr-play .ib[hidden] { display: none; }
.scr-play .cap { position: absolute; left: 6%; right: 6%; bottom: calc(var(--bot) + 14px); text-align: center; pointer-events: none; }
.scr-play .cap span { white-space: pre-line; padding: 3px 10px; line-height: 1.75; font-size: clamp(14px, 1.6vw, 22px); color: #fff; background: rgba(0,0,0,.72); -webkit-box-decoration-break: clone; box-decoration-break: clone; border-radius: 4px; }
.scr-play .cap span:empty { display: none; }
.scr-play .wait { position: absolute; left: 50%; top: 50%; width: 44px; height: 44px; margin: -22px; box-sizing: border-box; border-radius: 50%; border: 3px solid rgba(255,255,255,.18); border-top-color: #fff; animation: scr-spin .9s linear infinite; display: none; pointer-events: none; }
.scr-play.waiting .wait { display: block; }
@keyframes scr-spin { to { transform: rotate(360deg); } }
.scr-play .bump { position: absolute; top: 50%; display: grid; place-items: center; width: 96px; height: 96px; margin-top: -48px; border-radius: 50%; background: rgba(0,0,0,.5); font-size: 13px; font-weight: 700; opacity: 0; pointer-events: none; }
.scr-play .bump.l { left: 14%; }
.scr-play .bump.r { right: 14%; }
.scr-play .bump.go { animation: scr-bump .6s ease-out; }
@keyframes scr-bump { 0% { opacity: 1; transform: scale(.85); } 100% { opacity: 0; transform: scale(1.1); } }
.scr-play .note { position: absolute; left: 0; right: 0; top: 46%; margin: 0; text-align: center; font-size: 13px; color: #c9d2df; }
.scr-play .note a { color: #b49cff; }
.scr-play.full > video { top: 0; height: 100%; }
.scr-play.full .top, .scr-play.full .bot { isolation: isolate; }
.scr-play.full .cap { z-index: 1; }
.scr-play.full .top { transition: opacity .35s; }
.scr-play.full .top::before, .scr-play.full .bot::before { content: ''; position: absolute; left: 0; right: 0; z-index: -1; pointer-events: none; }
.scr-play.full .top::before { top: 0; height: 160%; background: linear-gradient(rgba(0,0,0,.85), rgba(0,0,0,.68) 45%, rgba(0,0,0,0)); }
.scr-play.full .bot::before { bottom: 0; height: 170%; background: linear-gradient(0deg, rgba(0,0,0,.9), rgba(0,0,0,.8) 45%, rgba(0,0,0,.42) 72%, rgba(0,0,0,0)); }
.scr-play.full.idle .top { opacity: 0; }
.scr-play.full.idle .top .scr-x { pointer-events: none; }
@media (max-width: 700px) {
  .scr-play { --top: calc(64px + env(safe-area-inset-top, 0px)); --bot: calc(124px + env(safe-area-inset-bottom, 0px)); --side: 16px; }
  .scr-play .btns .mid { gap: 8px; }
  .scr-play .btns .end { gap: 0; }
  .scr-play .line { gap: 10px; }
  .scr-play .time { font-size: 11px; }
  .scr-play .cap span { font-size: 14px; }
}
@media (max-width: 359px) {
  .scr-play.has-cc { --b: calc((100vw - 56px) / 7); }
  .scr-play.has-cc .ib { width: var(--b); height: var(--b); }
  .scr-play.has-cc .ib svg { width: calc(var(--b) * .6); height: calc(var(--b) * .6); }
  .scr-play.has-cc .ib.big { width: calc(var(--b) + 8px); height: calc(var(--b) + 8px); }
  .scr-play.has-cc .ib.big svg { width: calc(var(--b) * .64); height: calc(var(--b) * .64); }
}
`;

const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const mute = v => { v.muted = true; v.loop = true; v.playsInline = true; v.autoplay = true; v.preload = 'auto'; v.setAttribute('playsinline', ''); v.setAttribute('aria-hidden', 'true'); v.disablePictureInPicture = true; return v; };
const SMALL = 16, READ = 220;
const ROUND = g => { g.arc(32, 32, 32, 0, 7); g.fill(); }, BAR = (g, w, h) => g.fillRect(0, 0, w, h);
const coarse = () => matchMedia('(pointer: coarse)').matches;

// onOpen and onClose bracket the whole visit (the room holds still); onPlay and onStop bracket a film (the house goes
// quiet). muted(): whether the house's sound is off, so a film starts muted too.
export function makeScreening({ store, muted = () => false, onOpen = () => {}, onClose = () => {}, onPlay = () => {}, onStop = () => {} } = {}) {
  if (!document.getElementById('scr-css')) { const s = el('style'); s.id = 'scr-css'; s.textContent = CSS + `.scr { --scr-round: url(${still(64, 64, ROUND).toDataURL()}); --scr-bar: url(${still(8, 8, BAR).toDataURL()}); }`; document.head.append(s); }
  let pick = null, player = null, sel = 0, fill = null, room = null, bare = false;
  const tiles = [];

  // One after the other, over their stills: four films begun at once hold the graphics card for a tenth of a second.
  // A loop starts at its still's own moment, which lies behind it till then: the film's first, dark frame is never seen.
  const lay = (v, f) => { v.style.visibility = 'hidden'; v.parentNode.style.background = `#0b0e14 url(${stillOf(f.id)}) center / cover`; v.src = loopOf(f.id); v.currentTime = f.still; };
  const film = () => { const v = mute(el('video')); for (const e of ['seeked', 'playing']) v.addEventListener(e, () => { if (!v.seeking) v.style.visibility = ''; }); return v; };
  const begin = (v, ms) => { v.autoplay = false; v.preload = 'none'; setTimeout(() => { if (v.isConnected && !player) v.play()?.catch(() => {}); }, ms); };

  const onKey = e => {
    e.stopPropagation();
    if (player) return player.key(e);
    const k = e.key;
    if (k === 'Escape') { e.preventDefault(); close(); }
    else if (k === 'ArrowRight' || k === 'ArrowLeft') { e.preventDefault(); select(step(sel, k === 'ArrowRight' ? 1 : -1, FILMS.length), true); }
    else if (k === 'Enter' && !(e.target instanceof HTMLAnchorElement) && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); play(sel); }
    else if (k === ' ' && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); play(sel); }
  };
  const onUp = e => e.stopPropagation();

  function open(i = sel) {
    if (pick) return;
    sel = i;
    addEventListener('keydown', onKey, true);
    addEventListener('keyup', onUp, true);
    room = el('canvas', 'scr-room'); bare = true;
    document.body.append(room);
    build();
    onOpen();
  }
  function close() {
    if (!pick) return;
    if (player) player.drop();
    for (const v of pick.querySelectorAll('video')) { v.pause(); v.removeAttribute('src'); v.load(); }
    pick.remove(); room.remove(); pick = room = null; bare = false; tiles.length = 0;
    removeEventListener('keydown', onKey, true);
    removeEventListener('keyup', onUp, true);
    onClose();
  }
  // The house behind, gone soft: one small picture of it instead of the browser's own blur (14 px), whose first time holds
  // the page 0.2 s. Taken now and read a moment later: read at once, the page stands until the card is through with the house
  // and the picker.
  function behind(view) {
    if (!room) return;
    const mine = room;
    bare = false;
    createImageBitmap(view).then(pic => setTimeout(() => { if (room === mine) paintRoom(pic); pic.close(); }, READ), () => {});
  }
  function paintRoom(pic) {
    room.width = Math.ceil(innerWidth / SMALL); room.height = Math.ceil(innerHeight / SMALL);
    const g = penOf(room);
    g.imageSmoothingQuality = 'high';
    g.drawImage(pic, 0, 0, room.width, room.height);
    // The page's own buttons lie over the house: soft dark spots under the picker.
    for (const b of document.querySelectorAll('.hud .corner, .hud .chip')) {
      const { x, y, width, height } = b.getBoundingClientRect(), { opacity, backgroundColor } = getComputedStyle(b);
      if (+opacity) { g.fillStyle = backgroundColor; g.fillRect(x / SMALL, y / SMALL, width / SMALL, height / SMALL); }
    }
    // Drawn large again it softens a little more by itself, so 12 here.
    soften(g, room.width, room.height, 12 / SMALL);
  }
  function build() {
    pick = el('div', 'scr scr-pick');
    pick.setAttribute('role', 'dialog'); pick.setAttribute('aria-modal', 'true'); pick.setAttribute('aria-label', 'Watch');
    pick.tabIndex = -1;
    const head = el('div', 'scr-head', '<h2>Watch</h2><span class="sub">Pick one to watch from the start</span>');
    const x = el('button', 'scr-x', I.x); x.type = 'button'; x.setAttribute('aria-label', 'Close'); x.addEventListener('click', close);
    head.append(x);
    const bill = el('div', 'scr-bill'), cut = el('div', 'scr-cut'), big = film(), info = el('div', 'scr-info'), lineM = el('p', 'scr-line-m');
    cut.append(big, info);
    bill.append(cut);
    const row = el('div', 'scr-row');
    row.setAttribute('role', 'list');
    FILMS.forEach((f, i) => {
      const t = el('button', 'scr-tile');
      t.type = 'button'; t.dataset.i = i; t.setAttribute('role', 'listitem'); t.setAttribute('aria-label', `${f.title}, ${f.len}. Play from the start`);
      const v = film(), c = el('span', 'scr-cut'), cap = el('span', 'cap');
      cap.textContent = f.title;
      c.append(v, el('span', 'ring'), cap);
      lay(v, f); begin(v, 320 + 140 * i);
      t.append(c);
      t.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') select(i); });
      t.addEventListener('focus', () => select(i));
      t.addEventListener('click', () => play(i));
      row.append(t); tiles.push(t);
    });
    const keys = el('div', 'scr-keys', '<span><kbd>&larr;</kbd> <kbd>&rarr;</kbd> choose</span><span><kbd>ENTER</kbd> play</span><span><kbd>ESC</kbd> close</span>');
    pick.append(head, bill, lineM, row, keys);
    begin(big, 100);
    fill = (f, first) => {
      info.replaceChildren();
      const k = el('span', 'scr-kick'), h = el('h3'), p = el('p'), m = el('span', 'scr-meta'), acts = el('div', 'scr-acts');
      k.textContent = f.kind; h.textContent = f.title; p.textContent = f.line;
      m.textContent = f.len + (f.captions ? '  ·  captions' : '');
      const go = el('button', 'scr-go', I.play + '<span>Play</span>'); go.type = 'button'; go.addEventListener('click', () => play(sel));
      acts.append(go);
      if (f.page) { const a = el('a', 'scr-link'); a.href = f.page; a.target = '_blank'; a.rel = 'noopener'; a.textContent = 'See its page'; acts.append(a); }
      info.append(k, h, p, m, acts);
      lineM.textContent = f.line;
      lay(big, f);
      if (!first) big.play()?.catch(() => {});
    };
    document.body.append(pick);
    select(sel, false, true);
    pick.focus({ preventScroll: true });
  }
  function select(i, fromKey = false, first = false) {
    if (!pick) return;
    const changed = first || i !== sel;
    sel = i;
    tiles.forEach((t, j) => { t.classList.toggle('on', j === i); t.setAttribute('aria-current', j === i ? 'true' : 'false'); });
    if (changed) fill(FILMS[i], first);
    if (fromKey) tiles[i].focus({ preventScroll: true });
  }
  function play(i) {
    if (!pick || player) return;
    sel = i;
    for (const v of pick.querySelectorAll('video')) v.pause();
    pick.hidden = true;
    player = makePlayer(FILMS[i], { store, muted: muted() }, how => {
      player = null;
      onStop();
      if (how === 'drop' || !pick) return;
      pick.hidden = false;
      for (const v of pick.querySelectorAll('video')) v.play()?.catch(() => {});
      select(how === 'next' ? step(i, 1, FILMS.length) : i);
      pick.focus({ preventScroll: true });
    });
    onPlay(FILMS[i]);
  }
  return {
    open, close, play, behind,
    // Opened, and the house behind it not painted yet.
    get bare() { return bare; },
    get isOpen() { return !!pick; },
    get view() { return player ? 'play' : pick ? 'pick' : null; },
    get chosen() { return sel; },
    get player() { return player; },
  };
}

function makePlayer(f, { store, muted }, done) {
  const box = el('div', 'scr scr-play');
  box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', f.title);
  box.tabIndex = -1;
  const vid = el('video');
  vid.playsInline = true; vid.preload = 'auto'; vid.muted = muted; vid.disablePictureInPicture = true; vid.setAttribute('playsinline', '');
  // The captions come from the demos' own pages, which allow it; the picture then has to be asked for the same way.
  if (f.captions) {
    vid.crossOrigin = 'anonymous';
    const tr = el('track'); tr.kind = 'captions'; tr.srclang = 'en'; tr.label = 'English'; tr.src = f.captions;
    vid.append(tr);
  }
  vid.src = srcFor(f, innerHeight > innerWidth);
  if (f.poster) vid.poster = f.poster;
  const stage = el('div', 'stage');
  const top = el('div', 'top'), k = el('span', 'k'), h = el('h1');
  k.textContent = `${f.kind}  ·  ${f.len}`; h.textContent = f.title;
  const x = el('button', 'scr-x', I.x); x.type = 'button'; x.setAttribute('aria-label', 'Back to the films');
  top.append(k, h, x);
  const cap = el('div', 'cap', '<span></span>'), capSpan = cap.firstChild;
  const track = el('div', 'track', '<div class="rail"></div><div class="buf"></div><div class="fill"></div><div class="knob"></div><div class="tip"></div>');
  track.setAttribute('role', 'slider'); track.setAttribute('aria-label', 'Seek'); track.setAttribute('aria-valuemin', '0'); track.tabIndex = 0;
  const [, buf, fillBar, knob, tip] = track.children;
  const btn = (cls, svg, label) => { const b = el('button', 'ib ' + cls, svg); b.type = 'button'; b.setAttribute('aria-label', label); return b; };
  const bBack = btn('back', I.back, 'Back 10 seconds'), bPlay = btn('big', I.pause, 'Pause'), bFwd = btn('fwd', I.fwd, 'Forward 10 seconds');
  const bSound = btn('snd', muted ? I.muted : I.sound, muted ? 'Sound on' : 'Sound off'), bCC = btn('cc', I.cc, 'Captions'), bFull = btn('fs', I.full, 'Full screen');
  bCC.hidden = !f.captions;
  box.classList.toggle('has-cc', !!f.captions);
  const now = el('span', 'time', '0:00'), end = el('span', 'time', '0:00');
  const line = el('div', 'line'); line.append(now, track, end);
  const mid = el('div', 'mid'); mid.append(bBack, bPlay, bFwd);
  const endCell = el('div', 'end'); endCell.append(bCC, bFull);
  const btns = el('div', 'btns'); btns.append(bSound, mid, endCell);
  const bot = el('div', 'bot'); bot.append(line, btns);
  const wait = el('div', 'wait'), bl = el('div', 'bump l'), br = el('div', 'bump r');
  box.append(vid, stage, cap, top, bot, wait, bl, br);
  document.body.append(box);

  let alive = true, idleTimer = 0, dragging = false, lastTap = 0, lastSide = 0, tapTimer = 0;
  const key = 'screening.cc.' + f.id;
  let ccOn = !!f.captions && store?.get(key) === '1';
  const tt = vid.textTracks[0];
  const showCue = () => { capSpan.textContent = ccOn && tt?.activeCues ? cueText(Array.from(tt.activeCues, c => c.text)) : ''; };
  const setCC = on => { ccOn = on; bCC.setAttribute('aria-pressed', String(on)); bCC.setAttribute('aria-label', on ? 'Captions off' : 'Captions on'); showCue(); };
  if (tt) { tt.mode = 'hidden'; tt.addEventListener('cuechange', showCue); }
  setCC(ccOn);
  const paintSound = () => { bSound.innerHTML = vid.muted ? I.muted : I.sound; bSound.setAttribute('aria-label', vid.muted ? 'Sound on' : 'Sound off'); };
  // Full screen is this player alone. Where the page cannot have it (an iPhone) the player takes the same look inside the
  // page, as the phone's own video view would drop these captions.
  let full = false;
  const real = () => document.fullscreenElement === box;
  const setFull = on => {
    if (!alive) return;
    full = on;
    box.classList.toggle('full', on);
    bFull.innerHTML = on ? I.unfull : I.full; bFull.setAttribute('aria-label', on ? 'Exit full screen' : 'Full screen');
    wake();
  };
  const onFull = () => setFull(real());
  document.addEventListener('fullscreenchange', onFull);
  // The page's own state, not `full`: it changes a frame before its event comes.
  function toggleFull() {
    if (real()) document.exitFullscreen().catch(() => {});
    else if (full) setFull(false);
    else if (document.fullscreenEnabled && box.requestFullscreen) box.requestFullscreen().catch(() => setFull(true));
    else setFull(true);
  }

  const wake = () => {
    box.classList.remove('idle');
    clearTimeout(idleTimer);
    if (!vid.paused) idleTimer = setTimeout(() => { if (!dragging && alive) box.classList.add('idle'); }, 2600);
  };
  const toggle = () => { if (vid.paused || vid.ended) vid.play()?.catch(() => {}); else vid.pause(); wake(); };
  const seekBy = by => { vid.currentTime = jump(vid.currentTime, by, vid.duration); paint(); wake(); };
  const bump = (s, txt) => { const b = s < 0 ? bl : br; b.textContent = txt; b.classList.remove('go'); void b.offsetWidth; b.classList.add('go'); };
  function paint() {
    const d = vid.duration, t = vid.currentTime || 0, p = Number.isFinite(d) && d > 0 ? Math.min(1, t / d) : 0;
    fillBar.style.width = (p * 100) + '%'; knob.style.left = (p * 100) + '%';
    let b = 0;
    for (let i = 0; i < vid.buffered.length; i++) if (vid.buffered.start(i) <= t + 0.5) b = Math.max(b, vid.buffered.end(i));
    buf.style.width = (Number.isFinite(d) && d > 0 ? Math.min(1, b / d) * 100 : 0) + '%';
    now.textContent = clock(t); end.textContent = clock(d);
    track.setAttribute('aria-valuenow', String(Math.round(t))); track.setAttribute('aria-valuemax', String(Math.round(Number.isFinite(d) ? d : 0)));
    track.setAttribute('aria-valuetext', `${clock(t)} of ${clock(d)}`);
  }
  ['loadedmetadata', 'timeupdate', 'progress', 'seeked'].forEach(n => vid.addEventListener(n, paint));
  vid.addEventListener('play', () => { bPlay.innerHTML = I.pause; bPlay.setAttribute('aria-label', 'Pause'); wake(); });
  vid.addEventListener('pause', () => { bPlay.innerHTML = I.play; bPlay.setAttribute('aria-label', 'Play'); box.classList.remove('idle'); clearTimeout(idleTimer); });
  vid.addEventListener('volumechange', paintSound);
  vid.addEventListener('waiting', () => box.classList.add('waiting'));
  ['playing', 'canplay', 'seeked'].forEach(n => vid.addEventListener(n, () => box.classList.remove('waiting')));
  vid.addEventListener('ended', () => shut('next'));
  vid.addEventListener('error', () => {
    if (!alive || box.querySelector('.note')) return;
    box.classList.remove('waiting');
    const n = el('p', 'note'); n.textContent = 'This film could not be played here. ';
    if (f.page) { const a = el('a'); a.href = f.page; a.target = '_blank'; a.rel = 'noopener'; a.textContent = 'Watch it on its page'; n.append(a); }
    box.append(n);
  });

  const seekAt = e => { const r = track.getBoundingClientRect(); if (Number.isFinite(vid.duration)) { vid.currentTime = along(e.clientX, r.left, r.width) * vid.duration; paint(); } };
  const showTip = e => { const r = track.getBoundingClientRect(), p = along(e.clientX, r.left, r.width); tip.textContent = clock(p * (vid.duration || 0)); tip.style.left = Math.max(24, Math.min(r.width - 24, p * r.width)) + 'px'; };
  track.addEventListener('pointerdown', e => { e.stopPropagation(); dragging = true; track.classList.add('drag'); track.setPointerCapture(e.pointerId); seekAt(e); showTip(e); wake(); });
  track.addEventListener('pointermove', e => { showTip(e); if (dragging) seekAt(e); });
  const endDrag = () => { dragging = false; track.classList.remove('drag'); wake(); };
  track.addEventListener('pointerup', endDrag);
  track.addEventListener('pointercancel', endDrag);
  bPlay.addEventListener('click', toggle);
  bBack.addEventListener('click', () => seekBy(-10));
  bFwd.addEventListener('click', () => seekBy(10));
  bCC.addEventListener('click', () => { setCC(!ccOn); store?.set(key, ccOn ? '1' : '0'); wake(); });
  bSound.addEventListener('click', () => { vid.muted = !vid.muted; wake(); });
  // After a click (not a key) the focus leaves the button, so Space then pauses instead of leaving full screen.
  bFull.addEventListener('click', e => { toggleFull(); if (e.detail) box.focus({ preventScroll: true }); });
  x.addEventListener('click', () => shut('back'));
  box.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') wake(); });
  // On the picture a click pauses; on a phone a tap shows or hides the controls and two quick taps on a side jump 10 s.
  stage.addEventListener('click', e => {
    const s = side(e.clientX, innerWidth), t = performance.now(), touch = coarse();
    if (touch && s && t - lastTap < 320 && s === lastSide) { clearTimeout(tapTimer); lastTap = 0; seekBy(s * 10); bump(s, (s < 0 ? '-' : '+') + '10 s'); return; }
    lastTap = t; lastSide = s;
    clearTimeout(tapTimer);
    if (!touch) return toggle();
    tapTimer = setTimeout(() => { if (box.classList.contains('idle') || vid.paused) wake(); else box.classList.add('idle'); }, s ? 320 : 0);
  });

  function shut(how) {
    if (!alive) return;
    alive = false;
    clearTimeout(idleTimer); clearTimeout(tapTimer);
    document.removeEventListener('fullscreenchange', onFull);
    if (real()) document.exitFullscreen().catch(() => {});
    vid.pause(); vid.removeAttribute('src'); vid.load(); box.remove();
    done(how);
  }
  // Picked with a key or a tap, so it may play with its sound.
  vid.play()?.catch(() => box.classList.remove('idle'));
  box.focus({ preventScroll: true });
  paintSound();
  wake();
  return {
    video: vid, box,
    key(e) {
      const kk = e.key;
      // Ctrl, Cmd and Alt keys stay the browser's (Ctrl+F finds, Ctrl+L the address bar, Alt+Left back).
      if (e.ctrlKey || e.metaKey || e.altKey) { wake(); return; }
      if (kk === 'Escape') { e.preventDefault(); if (full || real()) toggleFull(); else shut('back'); }
      else if (kk === ' ' || kk === 'k' || kk === 'K') { if (e.target instanceof HTMLButtonElement && kk === ' ') return; e.preventDefault(); if (!e.repeat) toggle(); }
      else if (kk === 'ArrowLeft' || kk === 'j' || kk === 'J') { e.preventDefault(); seekBy(-10); bump(-1, '-10 s'); }
      else if (kk === 'ArrowRight' || kk === 'l' || kk === 'L') { e.preventDefault(); seekBy(10); bump(1, '+10 s'); }
      else if ((kk === 'c' || kk === 'C') && f.captions) { setCC(!ccOn); store?.set(key, ccOn ? '1' : '0'); wake(); }
      else if (kk === 'm' || kk === 'M') { vid.muted = !vid.muted; wake(); }
      else if (kk === 'f' || kk === 'F') { e.preventDefault(); if (!e.repeat) toggleFull(); }
      else wake();
    },
    drop() { shut('drop'); },
    state: () => ({ id: f.id, t: vid.currentTime, d: vid.duration, paused: vid.paused, muted: vid.muted, cc: ccOn, cap: capSpan.textContent, src: vid.currentSrc, cues: tt?.cues?.length ?? 0, idle: box.classList.contains('idle'), full, fs: real() }),
  };
}
