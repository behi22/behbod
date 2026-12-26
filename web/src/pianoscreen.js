// The screen at the piano: on top the song book, what to do and the ways to stand up; the song on its pages; the keyboard; and
// the few things that go with each. It says what was pressed (`on`) and shows what it is told; what happens is pianomode.js's.
import { clock, loudness } from './pure/songpick.js';
import { LEAVE, NAMES, WORLDS, WORLD } from './pure/pianolooks.js';
import { makeKeyboard, KEYS_CSS } from './pianokeyboard.js';

const CSS = `
body[data-piano] .tag, body[data-piano] #closet, body[data-piano] .touch, body[data-piano] .kpill { display: none; }
body[data-piano] .lane { top: calc(74px + env(safe-area-inset-top, 0px)); z-index: 32; }
body[data-piano] .corner { z-index: 33; top: calc(10px + env(safe-area-inset-top, 0px)); padding: 0; border: 0; background: none; } body[data-piano] .corner .ib { width: 44px; height: 44px; }
.ps { --edge: rgba(255, 255, 255, .13); --dim: #aeb9c9; position: fixed; inset: 0; z-index: 30; pointer-events: none; display: flex; flex-direction: column;
  padding: env(safe-area-inset-top, 0px) env(safe-area-inset-right, 0px) env(safe-area-inset-bottom, 0px) env(safe-area-inset-left, 0px); font: 500 13px/1.3 'JetBrains Mono', ui-monospace, Menlo, Consolas, monospace; color: #e8edf5; -webkit-tap-highlight-color: transparent; user-select: none; -webkit-user-select: none; }
.ps::before { content: ''; position: absolute; inset: 0; background: linear-gradient(rgba(5, 7, 11, .74), rgba(5, 7, 11, .22) 90px, rgba(5, 7, 11, .22) 62%, rgba(5, 7, 11, .7)); }
.ps button { font: inherit; color: inherit; cursor: pointer; touch-action: manipulation; }
.ps button:focus-visible, .ps input:focus-visible { outline: 2px solid var(--a); outline-offset: 2px; border-radius: 8px; }
.ps svg { flex: none; display: block; } .ps [hidden] { display: none !important; }
.ps kbd { font: 700 10.5px/1 'JetBrains Mono', ui-monospace, monospace; border: 1.5px solid currentColor; border-radius: 5px; padding: 3px 5px; opacity: .8; }
.ps-live { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }

.ps-top { position: relative; z-index: 3; box-sizing: border-box; height: 64px; display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); align-items: center; gap: 16px; padding: 0 66px 0 18px; } .ps-top > * { pointer-events: auto; }
.ps-song { justify-self: start; max-width: 100%; min-width: 0; display: flex; align-items: center; gap: 12px; height: 48px; padding: 0 12px 0 4px; border: 0; background: none; text-align: left; }
.ps-song .ps-art { flex: none; display: grid; place-items: center; color: var(--a); } .ps-song .ps-art canvas, .ps-song .ps-art img { display: block; width: 32px; height: 44px; border-radius: 2px 3px 3px 2px; box-shadow: 0 3px 9px rgba(0, 0, 0, .55); }
.ps-song span { min-width: 0; display: flex; flex-direction: column; gap: 2px; } .ps-song b { font: 800 17px/1.15 'Archivo', 'Arial Black', sans-serif; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .ps-song small { font-size: 12px; font-weight: 700; color: var(--a); white-space: nowrap; }
.ps-song:hover b { text-decoration: underline; text-decoration-thickness: 2px; text-underline-offset: 4px; }

/* In the middle of the screen, over the pages, whatever stands at the two sides. */
.ps-turn { position: relative; width: 372px; height: 44px; margin-right: -48px; }
.ps-turn button { position: absolute; left: 50%; top: 0; height: 44px; padding: 0 14px; border: 0; background: none; white-space: nowrap; font: 800 20px/44px 'Archivo', 'Arial Black', sans-serif; color: #fff; --x: calc(var(--at) * 128px); transform: translateX(-50%) translateX(var(--x)); transition: transform .34s cubic-bezier(.25, .9, .3, 1), font-size .34s cubic-bezier(.25, .9, .3, 1), opacity .34s; }
.ps-turn button:not([aria-checked="true"]) { font-size: 14.5px; padding: 0 8px; opacity: .58; } .ps-turn button:not([aria-checked="true"]):hover { opacity: 1; }
.ps-turn button.round { animation: ps-round .34s ease-in-out; } @keyframes ps-round { 50% { opacity: 0; } }
.ps-turn i { position: absolute; left: 50%; pointer-events: none; }
.ps[data-top="line"] .ps-turn i { bottom: 2px; width: 26px; height: 3px; margin-left: -13px; border-radius: 2px; background: var(--a); }
.ps[data-top="glass"] .ps-turn i { top: 1px; width: 154px; height: 42px; margin-left: -77px; box-sizing: border-box; border-radius: 21px; border: 1px solid rgba(255, 255, 255, .28); background: linear-gradient(rgba(255, 255, 255, .2), rgba(255, 255, 255, .06) 48%, rgba(255, 255, 255, .1)); box-shadow: inset 0 1px 0 rgba(255, 255, 255, .35), 0 5px 16px rgba(0, 0, 0, .4); }
.ps[data-top="glass"] .ps-turn button { font: 700 15px/44px 'JetBrains Mono', ui-monospace, monospace; --x: calc(var(--at) * 134px); } .ps[data-top="glass"] .ps-turn button:not([aria-checked="true"]) { font-size: 13px; }
.ps[data-top="dial"] .ps-turn { width: 400px; --deg: 16deg; } .ps[data-top="dial"] .ps-turn button { font-size: 18px; transform-origin: 50% 420px; transform: translateX(-50%) rotate(calc(var(--at) * var(--deg))); top: 5px; } .ps[data-top="dial"] .ps-turn button:not([aria-checked="true"]) { font-size: 14px; }
.ps[data-top="dial"] .ps-turn i { top: -4px; width: 0; height: 0; margin-left: -6px; border: 6px solid transparent; border-top: 8px solid var(--a); border-bottom: 0; }
.ps-turn canvas { display: none; } .ps[data-top="dial"] .ps-turn canvas { display: block; position: absolute; left: 0; top: 0; width: 100%; height: 44px; pointer-events: none; }

.ps-up { justify-self: end; display: flex; flex-direction: column; align-items: center; gap: 4px; } .ps-up > span { font-size: 12px; font-weight: 700; line-height: 14px; color: #fff; }
.ps-up > div { display: flex; gap: 6px; } .ps-up button { display: inline-flex; align-items: center; gap: 7px; height: 28px; padding: 0 10px; border: 1px solid var(--edge); border-radius: 8px; background: rgba(8, 11, 17, .66); font-size: 12px; font-weight: 700; white-space: nowrap; } .ps-up button:hover { border-color: var(--a); color: #fff; } .ps-up kbd { padding: 2px 4px; }
.ps-up:not(.two) button { height: 36px; font-size: 13px; padding: 0 13px; }
.ps[data-top="glass"] .ps-song { height: 42px; padding: 0 18px 0 14px; border-radius: 21px; border: 1px solid rgba(255, 255, 255, .2); background: rgba(255, 255, 255, .08); } .ps[data-top="glass"] .ps-song:hover { background: rgba(255, 255, 255, .16); } .ps[data-top="glass"] .ps-song b { font: 700 14px/1.2 'JetBrains Mono', ui-monospace, monospace; text-decoration: none; } .ps[data-top="glass"] .ps-song small { display: none; } .ps[data-top="glass"] .ps-art canvas, .ps[data-top="glass"] .ps-art img { width: 22px; height: 30px; }
.ps[data-top="glass"] .ps-up button { border-radius: 18px; border-color: rgba(255, 255, 255, .2); background: rgba(255, 255, 255, .08); } .ps[data-top="glass"] .ps-up button:hover { background: rgba(255, 255, 255, .18); }
.ps[data-top="dial"] .ps-top { align-items: start; } .ps[data-top="dial"] .ps-song { height: 50px; padding: 0 18px 0 12px; border-radius: 0 0 6px 6px; background: linear-gradient(90deg, rgba(0, 0, 0, .3), transparent 9px), #24435a; box-shadow: 0 6px 14px rgba(0, 0, 0, .4), inset 0 -1px 0 rgba(255, 255, 255, .16); } .ps[data-top="dial"] .ps-song:hover { background-color: #2d5470; } .ps[data-top="dial"] .ps-song b { text-decoration: none; } .ps[data-top="dial"] .ps-art { display: none; } .ps[data-top="dial"] .ps-song small { color: #bfe0ee; } .ps[data-top="dial"] .ps-up { margin-top: 8px; }

.ps-stage { position: relative; flex: 1 1 0; min-height: 0; }
.ps-pages { position: absolute; inset: 2px 16px 12px; display: flex; justify-content: center; align-items: center; perspective: 2400px; }
.ps-book { position: relative; flex: none; } .ps-slot { position: absolute; top: 0; bottom: 0; background: #f4f1e8; box-shadow: 0 16px 34px -16px rgba(0, 0, 0, .8); } .ps-sheet, .ps-slot canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
.ps-flip { position: absolute; top: 0; bottom: 0; transform-style: preserve-3d; transform-origin: 0 50%; visibility: hidden; } .ps-flip .ps-slot { left: 0; right: 0; backface-visibility: hidden; } .ps-flip .ps-slot + .ps-slot { transform: rotateY(180deg); } .ps-flip .ps-slot::after { content: ''; position: absolute; inset: 0; background: #1b1a16; opacity: var(--shade, 0); }
.ps-word { position: absolute; left: 50%; bottom: 20px; transform: translateX(-50%); z-index: 2; padding: 8px 15px; border-radius: 10px; background: rgba(8, 11, 17, .9); font-weight: 700; white-space: nowrap; text-align: center; } .ps-word b { color: var(--a); }

.ps-foot { position: relative; z-index: 4; pointer-events: auto; display: flex; flex-direction: column; gap: 4px; padding: 6px 18px 9px; background: #080b11; }
.ps-time { display: flex; align-items: center; gap: 10px; font-size: 12px; font-variant-numeric: tabular-nums; color: var(--dim); }
.ps-wave { position: relative; flex: 1 1 auto; min-width: 60px; height: 30px; margin-left: 2px; } .ps-wave canvas { position: absolute; inset: 0; width: 100%; height: 30px; } .ps-wave input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: pointer; } .ps-wave:focus-within { outline: 2px solid var(--a); border-radius: 6px; }
.ps[data-mode="learn"] .ps-row { display: flex; justify-content: space-between; } .ps-row { display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); align-items: center; gap: 14px; min-height: 44px; } .ps-g { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; min-width: 0; } .ps-g.m { grid-column: 2; } .ps-g.r { grid-column: 3; justify-content: flex-end; }
.ps-b, .ps-step, .ps-seg { height: 38px; } .ps-b { display: inline-flex; align-items: center; justify-content: center; gap: 8px; min-width: 38px; padding: 0 11px; border: 1px solid transparent; border-radius: 9px; background: none; font-weight: 700; white-space: nowrap; color: #dbe2ec !important; } .ps-b svg { color: var(--dim); } .ps-b:hover { background: rgba(255, 255, 255, .08); }
.ps-b[aria-pressed="true"]:not(.ps-ped), .ps-b[aria-expanded="true"] { color: var(--a) !important; } .ps-b[aria-pressed="true"] svg, .ps-b[aria-expanded="true"] svg { color: var(--a); }
.ps-main { background: #eef2f7; color: #0a0e14 !important; } .ps-main svg { color: #0a0e14; } .ps-main:hover { background: #fff; } .ps-main span { min-width: 5ch; text-align: left; }
.ps-ped { height: 40px; padding: 0 18px; border: 1px solid var(--edge); border-radius: 11px; background: rgba(8, 11, 17, .84); } .ps-ped.down { background: color-mix(in srgb, var(--a) 26%, #0a0e14); border-color: var(--a); color: #fff !important; } .ps-ped:disabled { cursor: default; opacity: .8; }
.ps-seg { display: inline-flex; align-items: center; } .ps-seg > span { padding: 0 6px 0 8px; color: var(--dim); font-weight: 700; display: inline-flex; align-items: center; gap: 8px; } .ps-seg button { height: 38px; padding: 0 9px; border: 0; background: none; font-weight: 700; white-space: nowrap; color: #aeb9c9; } .ps-seg button:hover { color: #fff; } .ps-seg button[aria-checked="true"] { color: #fff; box-shadow: inset 0 -2px 0 var(--a); }
.ps-step { display: inline-flex; align-items: center; } .ps-step button { width: 34px; height: 38px; padding: 0; border: 0; border-radius: 8px; background: none; font-size: 19px; line-height: 1; color: #dbe2ec; } .ps-step button:hover { background: rgba(255, 255, 255, .08); } .ps-step output { min-width: 96px; text-align: center; font-weight: 700; white-space: nowrap; }
.ps-pop { position: absolute; right: 18px; bottom: calc(100% + 8px); display: flex; align-items: center; gap: 12px; height: 48px; padding: 0 16px; border-radius: 12px; border: 1px solid var(--edge); background: #0b0f16; box-shadow: 0 10px 26px rgba(0, 0, 0, .5); } .ps-pop input { width: 190px; height: 44px; margin: 0; accent-color: var(--a); } .ps-pop output { min-width: 42px; text-align: right; font-weight: 700; }
.ps[data-foot="islands"] .ps-foot { background: none; padding: 8px 18px 12px; } .ps[data-foot="islands"] .ps-time { padding: 2px 18px 2px 3px; border: 1px solid rgba(255, 255, 255, .1); border-radius: 23px; background: rgba(9, 12, 18, .9); } .ps[data-foot="islands"] .ps-g { justify-self: start; padding: 3px 8px; border-radius: 23px; background: rgba(9, 12, 18, .9); border: 1px solid rgba(255, 255, 255, .1); } .ps[data-foot="islands"] .ps-g.r { justify-self: end; } .ps[data-foot="islands"] .ps-g.m:has(.ps-ped) { padding: 0; border: 0; background: none; } .ps[data-foot="islands"] .ps-b { border-radius: 19px; } .ps[data-foot="islands"] .ps-ped { height: 44px; border-radius: 22px; padding: 0 26px; }
.ps[data-foot="icons"] .ps-foot { background: linear-gradient(#1a1d23, #0d0f13 5px, #090b0f); } .ps[data-foot="icons"] .ps-row { display: flex; justify-content: center; gap: 6px; } .ps[data-foot="icons"] .ps-g { gap: 2px; } .ps[data-foot="icons"] .ps-g > .ps-b:not(.ps-ped), .ps[data-foot="icons"] .ps-seg.l { height: 44px; } .ps[data-foot="icons"] .ps-g > .ps-b:not(.ps-ped) { flex-direction: column; gap: 4px; padding: 0 12px; font-size: 11px; line-height: 1; } .ps[data-foot="icons"] .ps-main { width: 40px; height: 40px; padding: 0; border-radius: 50%; } .ps[data-foot="icons"] .ps-main > :not(svg) { display: none; } .ps[data-foot="icons"] .ps-time { width: min(1100px, 100%); margin: 0 auto; } .ps[data-foot="icons"] .ps-ped { margin: 0 14px; } .ps[data-foot="icons"] .ps-pop { right: 50%; transform: translateX(50%); }

@media (max-width: 1240px) { .ps-b kbd, .ps-song kbd { display: none; } .ps-turn { width: 330px; } .ps-turn button { --x: calc(var(--at) * 112px); } .ps-top { gap: 10px; } .ps-step .w { display: none; } .ps-step output { min-width: 50px; } .ps[data-top="glass"] .ps-turn button { --x: calc(var(--at) * 112px); } .ps[data-top="glass"] .ps-turn i { width: 132px; margin-left: -66px; } }
@media (max-width: 1290px) { .ps[data-mode="learn"] .ps-row { display: flex; flex-wrap: wrap; justify-content: center; gap: 2px 10px; } .ps[data-mode="learn"] .ps-g { justify-content: center; } }
@media (max-width: 1020px) { .ps-song small, .ps-up.two > span, .ps-up.two kbd { display: none; } .ps-up.two button { width: 76px; height: 42px; padding: 0 6px; justify-content: center; font-size: 11.5px; line-height: 1.2; white-space: normal; } }
@media (max-width: 760px) {
  .ps-top { height: auto; grid-template-columns: minmax(0, 1fr) auto; gap: 0 8px; padding: 6px 58px 2px 8px; } .ps-turn { grid-column: 1 / -1; grid-row: 2; justify-self: center; margin-right: -50px; } .ps-song { gap: 8px; } .ps-song b { font-size: 15px; } .ps-song:has(+ .ps-turn + .two) .ps-art { display: none; } .ps-song:has(+ .ps-turn + .two) b { font-size: 12.5px !important; line-height: 1.2; white-space: normal; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; } .ps[data-top="glass"] .ps-song:has(+ .ps-turn + .two), .ps[data-top="dial"] .ps-song:has(+ .ps-turn + .two) { padding: 0 8px; } .ps[data-top="dial"] .ps-top { padding-top: 0; }
  .ps-up { position: relative; gap: 0; } .ps-up.two > span { display: block; position: absolute; top: 1px; font-size: 11px; line-height: 12px; } .ps-up button, .ps[data-top="glass"] .ps-up button { height: 44px; padding: 0 3px; border: 0; background: none; font-size: 11.5px; text-decoration: underline; text-underline-offset: 4px; text-decoration-color: rgba(255, 255, 255, .4); } .ps-up.two button { width: auto; height: 44px; padding: 11px 3px 0 !important; white-space: nowrap; } .ps-up:not(.two) button { height: 44px; padding: 0 8px; }
  .ps-foot { padding: 4px 8px 8px; } .ps-row, .ps[data-foot="icons"] .ps-row { display: flex; flex-wrap: wrap; justify-content: center; gap: 2px 8px; } .ps-g, .ps-g.r { justify-content: center; } .ps-b, .ps-step, .ps-step button, .ps-seg, .ps-seg button { height: 44px; } .ps-step button { width: 44px; } .ps-b { min-width: 44px; padding: 0 9px; } .ps-seg button { padding: 0 9px; } .ps-seg > span { display: none; }
  .ps-pages { inset: 2px 6px 8px; } .ps-main { width: 44px; padding: 0; } .ps-main span { display: none; } .ps-pop, .ps[data-foot="icons"] .ps-pop { right: 50%; transform: translateX(50%); }
  body[data-piano] .corner { top: calc(6px + env(safe-area-inset-top, 0px)); right: 8px; } body[data-piano] .lane { top: calc(108px + env(safe-area-inset-top, 0px)); }
}
@media (max-height: 520px) and (orientation: landscape) {
  .ps-top { height: 50px; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); padding: 0 58px 0 8px; gap: 6px; } .ps-turn { grid-column: auto; grid-row: auto; margin: 0 -50px 0 0; width: 268px; } .ps-turn button { font-size: 16px; --x: calc(var(--at) * 86px); padding: 0 6px; } .ps-turn button:not([aria-checked="true"]) { font-size: 12px; } .ps[data-top="glass"] .ps-turn button { font-size: 13px; --x: calc(var(--at) * 96px); } .ps[data-top="glass"] .ps-turn i { width: 108px; margin-left: -54px; } .ps[data-top="dial"] .ps-turn { width: 268px; --deg: 11.5deg; } .ps[data-top="dial"] .ps-turn button:not([aria-checked="true"]) { font-size: 12px; } .ps-song b { font-size: 14px; }
  .ps-foot { flex-flow: row wrap; align-items: center; gap: 0 8px; padding: 2px 8px 4px; } .ps-time { flex: 1 1 320px; } .ps-main { width: 44px; padding: 0; } .ps-main span { display: none; } .ps-row, .ps[data-foot="icons"] .ps-row { flex: 0 1 auto; display: flex; flex-wrap: nowrap; gap: 2px; } .ps-g { flex-wrap: nowrap; } .ps[data-mode="learn"] .ps-row, .ps[data-mode="free"] .ps-row { flex-wrap: nowrap; margin: 0 auto; } .ps:not([data-foot="icons"]) .ps-b .w { display: none; } .ps[data-foot="islands"] .ps-foot { padding: 2px 8px 4px; } .ps[data-foot="islands"] .ps-time, .ps[data-foot="islands"] .ps-g { padding-block: 0; } .ps-b, .ps-step, .ps-step button, .ps-seg, .ps-seg button { height: 44px; } .ps-step button { width: 44px; } .ps-b { min-width: 44px; padding: 0 7px; } .ps-seg > span, .ps-step .w { display: none; } .ps-step output { min-width: 42px; }
  .ps-up.two > span { display: none; } .ps-up.two button { width: 72px; height: 42px; padding: 0 5px !important; white-space: normal; text-decoration: none; } .ps-up:not(.two) button { height: 42px; }
  body[data-piano] .corner { top: calc(3px + env(safe-area-inset-top, 0px)); right: 8px; } body[data-piano] .lane { top: calc(56px + env(safe-area-inset-top, 0px)); }
}
@media (max-width: 760px) and (orientation: landscape) { .ps[data-foot="icons"] .ps-b .w { display: none; } }
@media (max-width: 340px) { .ps-top { padding: 6px 52px 2px 2px; gap: 0; } .ps-up.two button { font-size: 11px; padding: 11px 1px 0 !important; } .ps-song:has(+ .ps-turn + .two) .ps-art { display: grid; } .ps-song:has(+ .ps-turn + .two) > span { display: none; } .ps .ps-song.ps-song:has(+ .ps-turn + .two) { padding: 0; min-width: 44px; justify-content: center; } }
@media (pointer: coarse) { .ps kbd { display: none; } }
@media (prefers-reduced-motion: reduce) { .ps-turn button { transition: none; animation: none !important; } }
${KEYS_CSS}
.pc-chip { position: absolute; right: calc(16px + env(safe-area-inset-right, 0px)); top: calc(66px + env(safe-area-inset-top, 0px)); display: flex; align-items: center; gap: 12px; height: 44px; padding: 0 6px 0 14px; border: 1px solid var(--glass-line); border-radius: 13px; background: var(--glass); color: #f1f5fb; font: 700 13px/1 'JetBrains Mono', ui-monospace, monospace; white-space: nowrap; pointer-events: auto; }
.pc-chip button { display: inline-flex; align-items: center; gap: 8px; height: 34px; padding: 0 12px; border: 0; border-radius: 9px; background: rgba(255, 255, 255, .1); color: inherit; font: inherit; cursor: pointer; position: relative; } .pc-chip button::after { content: ''; position: absolute; inset: -5px; } .pc-chip button:hover { background: rgba(255, 255, 255, .2); } .pc-chip button:focus-visible { outline: 2px solid var(--accent); }
.pc-chip svg { color: var(--accent); }
body:is([data-mode="range"], [data-mode="saber"], [data-mode="gaze"]) .pc-chip { display: none; }
`;
const el = (tag, cls = '', ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; };
const icon = (d, s = 18) => { const i = el('i'); i.innerHTML = `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="currentColor" aria-hidden="true">${d}</svg>`; return i.firstChild; };
const I = { play: '<path d="M7 4.6v14.8a1 1 0 0 0 1.5.86l12-7.4a1 1 0 0 0 0-1.72l-12-7.4A1 1 0 0 0 7 4.6z"/>', pause: '<path d="M6 4.5h4.2v15H6zM13.8 4.5H18v15h-4.2z"/>', stop: '<path d="M6 6h12v12H6z"/>', start: '<path d="M5 5h2.6v14H5zM19.5 5.6v12.8a.8.8 0 0 1-1.25.66L9 12.66a.8.8 0 0 1 0-1.32l9.25-6.4a.8.8 0 0 1 1.25.66z"/>',
  book: '<path d="M4 4.5A2.5 2.5 0 0 1 6.5 2H19a1 1 0 0 1 1 1v14.5H6.7a1.6 1.6 0 1 0 0 3H20V22H6.5A2.5 2.5 0 0 1 4 19.5zM8 6v1.8h8V6zm0 3.6v1.8h5.5V9.6z"/>', note: '<path d="M9 17.5V5.2l11-2.4v12.4a3.2 3.2 0 1 1-2-2.95V7.3l-7 1.5v8.9a3.2 3.2 0 1 1-2-2.95z"/>',
  loud: '<path d="M3 9.2v5.6h3.6L12 19.4V4.6L6.600 9.200zM14.600 8.100v1.900a2.400 2.400 0 0 1 0 4v1.900a4.200 4.200 0 0 0 0-7.800zM14.600 4.300v2a5.900 5.900 0 0 1 0 11.400v2a7.800 7.800 0 0 0 0-15.400z"/>', again: '<path d="M7 6h9.500V3.200L21.300 7.200l-4.800 4V8H7a3 3 0 0 0-3 3v1.500H2V11a5 5 0 0 1 5-5zM17 18H7.500v2.800l-4.800-4 4.800-4V16H17a3 3 0 0 0 3-3v-1.500h2V13a5 5 0 0 1-5 5z"/>',
  midi: '<path fill-rule="evenodd" d="M4.500 5h15A1.500 1.500 0 0 1 21 6.500v11a1.500 1.500 0 0 1-1.500 1.500h-15A1.500 1.500 0 0 1 3 17.500v-11A1.500 1.500 0 0 1 4.500 5zM5 7v10h3.300v-4H7.200V7zm4.800 0v6H9v4h6v-4h-.8V7zM16.800 7v6h-1.100v4H19V7z"/>', letters: '<path fill-rule="evenodd" d="M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zm5.700 4L7 17h2.400l.7-2.100h3.800l.7 2.100H17L13.300 7zM12 9.500l1.200 3.500h-2.400z"/>', robot: '<path fill-rule="evenodd" d="M12 3a6 6 0 0 1 6 6v1H6V9a6 6 0 0 1 6-6zm1.500 3a1.300 1.300 0 1 0 0 2.600 1.300 1.300 0 0 0 0-2.600zM12 11.200a5 5 0 1 1 0 10 5 5 0 0 1 0-10zm0 2.600a2.400 2.400 0 1 0 0 4.800 2.400 2.400 0 0 0 0-4.800z"/>' };
const DO = [['free', 'Free play'], ['listen', 'Listen'], ['learn', 'Learn']];

export function pianoStyle() { if (!document.getElementById('ps-css')) { const s = el('style', '', CSS); s.id = 'ps-css'; document.head.append(s); } }

// `look`: the choices (pure/pianolooks.js); `stage`: the pages; `on`: what each press does.
export function makePianoScreen({ look, stage, on, coarse, midi, host = null }) {
  pianoStyle();
  const W = WORLDS[WORLD], root = el('section', 'ps'); root.setAttribute('aria-label', 'The piano');
  for (const k of ['top', 'foot', 'press', 'letters']) root.dataset[k] = look[k];
  for (const [k, v] of [['--a', W.accent], ['--r', W.right], ['--l', W.left]]) root.style.setProperty(k, v);
  const btn = (cls, fn, ...kids) => { const b = el('button', cls, ...kids); b.type = 'button'; b.addEventListener('click', e => { fn(); if (e.detail) b.blur(); }); return b; };
  // A button's words may not fit a small screen: its name stays.
  const say = (b, label) => { b.setAttribute('aria-label', label); return b; }, name_ = (b, text) => { const w = b.querySelector('.w'); if (w.textContent !== text) { w.textContent = text; say(b, text); } }, press = (b, v) => b.setAttribute('aria-pressed', String(!!v)), kbd = t => el('kbd', '', t);
  // One of a few, as radio buttons are: one stop for Tab, the arrows go from one to the next.
  function pick(box, label, list, fn) {
    box.setAttribute('role', 'radiogroup'); box.setAttribute('aria-label', label);
    const all = new Map(list.map(([k, text, said]) => { const b = btn('', () => fn(k), text); b.setAttribute('role', 'radio'); if (said) say(b, said); box.append(b); return [k, b]; }));
    box.addEventListener('keydown', e => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return; e.preventDefault(); e.stopPropagation(); const ks = [...all.keys()].filter(k => !all.get(k).hidden), i = ks.findIndex(k => all.get(k) === document.activeElement), k = ks[(i + d + ks.length) % ks.length]; fn(k); all.get(k).focus({ preventScroll: true }); });
    return { el: box, all, set: v => all.forEach((b, k) => { b.setAttribute('aria-checked', String(k === v)); b.tabIndex = k === v ? 0 : -1; }), show: ks => all.forEach((b, k) => { b.hidden = !ks.includes(k); }) };
  }

  // On top: the song book, the three things to do turning round the one picked, the ways to stand up.
  const art = el('i', 'ps-art'), title = el('b'), small = el('small'), song = btn('ps-song', () => on.songs(), art, el('span', '', small, title), kbd('Enter'));
  const turn = el('div', 'ps-turn'), modes = pick(turn, 'What to do', DO, k => on.mode(k)), ticks = el('canvas'); turn.prepend(ticks, el('i'));
  modes.all.forEach((b, k) => { b.dataset.do = k; });
  const [stopWord, keepWord] = LEAVE[look.leave], stopText = el('span'), stop = btn('ps-stand', () => on.stand(false), kbd('Esc'), stopText), keep = btn('ps-leave', () => on.stand(true), keepWord), upName = el('span', '', 'Stand up'), up = el('div', 'ps-up', upName, el('div', '', stop, keep));
  up.setAttribute('role', 'group'); up.setAttribute('aria-label', 'Stand up');
  const top = el('header', 'ps-top', song, turn, up);

  const place = el('div', 'ps-stage', stage.el), word = el('div', 'ps-word'), live = el('div', 'ps-live'); live.setAttribute('aria-live', 'polite'); word.hidden = true; place.append(word, live);
  const wide = () => root.clientWidth || innerWidth, keys = makeKeyboard({ on, ink: W.ink, look, wide });

  // At the foot: where one is in the song, and what goes with each thing to do, the pedal in the middle under the keys.
  const t0 = el('span'), t1 = el('span'), wave = el('canvas'), seek = el('input'); Object.assign(seek, { type: 'range', min: 0, max: 1000, step: 1 }); seek.setAttribute('aria-label', 'Where in the song');
  let holding = false; seek.addEventListener('input', () => { holding = true; on.seek((+seek.value / 1000) * long); }); seek.addEventListener('change', () => { holding = false; });
    const playWord = el('span'), play = btn('ps-b ps-main', () => on.play(), playWord, kbd('Space')), start = say(btn('ps-b', () => on.seek(0), icon(I.start)), 'From the start'), time = el('div', 'ps-time', play, start, t0, el('div', 'ps-wave', wave, seek), t1);
  const slower = say(btn('', () => on.speed(-1), '\u2212'), 'Slower'), faster = say(btn('', () => on.speed(1), '+'), 'Faster'), speed = el('output'), pace = el('div', 'ps-step', slower, speed, faster);
  const again = btn('ps-b', () => on.loop(), icon(I.again), el('span', 'w')), duet = btn('ps-b', () => on.duet(), icon(I.robot), el('span', 'w')), pedal = btn('ps-b ps-ped', () => on.pedal(), 'Pedal'); pedal.setAttribute('aria-keyshortcuts', 'Space');
  const parts = pick(el('div', 'ps-seg'), 'Which notes are yours', [['tune', 'Tune', 'The tune'], ['right', 'Right', 'Right hand'], ['left', 'Left', 'Left hand'], ['both', 'Both', 'Both hands']], on.part), waits = btn('ps-b', () => on.waits(), 'Waits for me');
  const rows = pick(el('div', 'ps-seg l', el('span', '', icon(I.letters), 'Letters')), 'The letters on the keys', [[0, 'Off', 'Letters not shown'], [1, 'One hand', 'Letters for one hand'], [2, 'Two hands', 'Letters for two hands']], on.rows);
  const plug = btn('ps-b', () => on.midi(), icon(I.midi), el('span', 'w')), loudBtn = btn('ps-b', () => pop(!!loudBox.hidden), icon(I.loud), el('span', 'w')), loud = el('input'), loudSays = el('output'), loudBox = el('div', 'ps-pop', loud, loudSays);
  Object.assign(loud, { type: 'range', min: 0, max: 150, step: 5 }); loud.setAttribute('aria-label', 'How loud'); loud.addEventListener('input', () => on.loud(+loud.value / 100)); loudBox.hidden = true; loudBtn.setAttribute('aria-expanded', 'false');
  function pop(open) { loudBox.hidden = !open; loudBtn.setAttribute('aria-expanded', String(open)); if (open) loud.focus({ preventScroll: true }); }
  // Pressed anywhere else, or Esc, and it is shut again.
  const away = e => { if (!loudBox.hidden && !loudBox.contains(e.target) && !loudBtn.contains(e.target)) pop(false); }; addEventListener('pointerdown', away, true);
  const FOOT = { free: [[rows.el], [pedal], [plug, loudBtn]], listen: [[pace, again], [pedal], [duet, loudBtn]], learn: [[parts.el, waits], [rows.el], [pace, again, plug, loudBtn]] };
  const groups = ['ps-g', 'ps-g m', 'ps-g r'].map(c => el('div', c)), foot = el('footer', 'ps-foot', time, el('div', 'ps-row', ...groups), loudBox);
  foot.addEventListener('keydown', e => { if (e.key === 'Escape' && !loudBox.hidden) { e.stopPropagation(); pop(false); loudBtn.focus({ preventScroll: true }); } });
  root.append(top, place, keys.root, foot);

  name_(duet, 'BH-22 joins in'); name_(loudBtn, 'Loudness');
  let long = 1, state = {}, waveOf = '';
  const ORDER = DO.map(([k]) => k);
  // The picked one in the middle, the one after it on its right and the one before on its left; which one goes round behind is unseen halfway.
  function seat(mode) {
    const n = ORDER.length, i = ORDER.indexOf(mode);
    modes.all.forEach((b, k) => { const d = (ORDER.indexOf(k) - i + n) % n, at = d === n - 1 ? -1 : d, was = b.style.getPropertyValue('--at'); if (was !== '' && Math.abs(at - was) === 2) { b.classList.remove('round'); void b.offsetWidth; b.classList.add('round'); } b.style.setProperty('--at', at); });
    modes.set(mode);
  }
  function drawTicks() {
    if (look.top !== 'dial') return; const w = ticks.clientWidth, deg = parseFloat(getComputedStyle(turn).getPropertyValue('--deg')); if (!w) return; ticks.width = w * 2; ticks.height = 88; const g = ticks.getContext('2d'); g.scale(2, 2); g.lineCap = 'round';
    for (let i = -9; i <= 9; i++) { const a = (i * deg) / 6, r = (a * Math.PI) / 180, long_ = i % 6 ? 4 : 7, x = Math.sin(r), y = Math.cos(r); g.strokeStyle = `rgba(255,255,255,${0.62 - Math.abs(i) / 18})`; g.lineWidth = i % 6 ? 1.2 : 2; g.beginPath(); g.moveTo(w / 2 + x * 424, 426 - y * 424); g.lineTo(w / 2 + x * (424 - long_), 426 - y * (424 - long_)); g.stroke(); }
  }
  const fits = new ResizeObserver(() => { keys.build(); stage.fit(); waveOf = ''; drawTicks(); if (state.mode) show({}); }); fits.observe(root); fits.observe(place);
  (host || document.body).append(root); if (!host) document.body.dataset.piano = '';

  function drawWave(data, loop) {
    const w = wave.clientWidth; if (!w) return;
    const n = Math.floor(w / 5), key = `${data.id}:${n}:${loop}`; if (key === waveOf) return; waveOf = key;
    wave.width = w * 2; wave.height = 60; const g = wave.getContext('2d'); g.scale(2, 2);
    loudness(data, n).forEach((v, i) => { const h = 2 + v * 22, t = (i / n) * data.duration; g.fillStyle = loop && (t < loop[0] || t > loop[1]) ? 'rgba(255,255,255,.14)' : 'rgba(255,255,255,.4)'; g.fillRect(i * 5, 15 - h / 2, 3, h); });
    if (loop) { g.fillStyle = W.accent; for (const t of loop) g.fillRect((t / data.duration) * w - 1, 0, 2, 30); }
    shade.width = wave.width; shade.height = 60; shade.getContext('2d').drawImage(wave, 0, 0); seenAt = -1;
  }
  const shade = el('canvas'); let seenAt = -1;
  // What changes while a song goes: the time, and the part already heard in the accent.
  function clockTo(at, data) {
    const now = clock(Math.max(0, at)); if (t0.textContent !== now) t0.textContent = now; if (!holding) seek.value = Math.round((at / data.duration) * 1000);
    const x = Math.round((at / data.duration) * wave.width); if (x === seenAt || !waveOf) return; seenAt = x;
    seek.setAttribute('aria-valuetext', `${now} of ${clock(data.duration)}`);
    const g = wave.getContext('2d'); g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, wave.width, 60); g.drawImage(shade, 0, 0); g.globalCompositeOperation = 'source-atop'; g.fillStyle = W.accent; g.fillRect(0, 0, x, 60); g.globalCompositeOperation = 'source-over'; g.fillStyle = '#fff'; g.fillRect(Math.max(0, Math.min(wave.width - 4, x - 2)), 0, 4, 60); g.restore();
  }
  // Everything that changes when something is pressed.
  function show(change) {
    const was = state; state = { ...state, ...change };
    const s = state, d = s.data, free = s.mode === 'free', name = NAMES[look.name];
    root.dataset.mode = s.mode; if (was.mode !== s.mode) { seat(s.mode); FOOT[s.mode].forEach((list, i) => groups[i].replaceChildren(...list)); }
    title.textContent = d && !free ? d.title : name; small.textContent = d && !free ? name : ''; small.hidden = !small.textContent; song.setAttribute('aria-label', d && !free ? `${name}. Now ${d.title}, ${d.credit}` : name);
    const pic = d && !free ? s.cover?.(d.id) : null; if (pic ? art.firstChild !== pic : !art.querySelector('svg')) art.replaceChildren(pic || icon(I.book, 22));
    // With nothing playing there is one way to stand up, and it says so itself.
    up.classList.toggle('two', !!s.music); upName.hidden = keep.hidden = !s.music; stopText.textContent = s.music ? stopWord : 'Stand up';
    time.hidden = free || !d; duet.hidden = !d?.duet; pedal.disabled = !free; rows.el.hidden = coarse; plug.hidden = !midi; for (const g of groups) g.hidden = [...g.children].every(c => c.hidden);
    if (d) { long = d.duration; t1.textContent = clock(long); if (!time.hidden) drawWave(d, s.loop); parts.show(s.parts || []); }
    playWord.textContent = s.playing ? 'Pause' : 'Play'; say(play, playWord.textContent); if (play.dataset.is !== playWord.textContent) { play.dataset.is = playWord.textContent; play.querySelector('svg')?.remove(); play.prepend(icon(s.playing ? I.pause : I.play)); }
    parts.set(s.part); press(waits, s.waits); rows.set(s.rows); press(duet, s.duet);
    speed.replaceChildren(el('span', 'w', 'Speed '), `${Math.round(s.rate * 100)}%`); name_(again, s.loop ? 'Stop repeating' : s.loopFrom !== null ? 'Repeat to here' : 'Repeat a part'); press(again, s.loop || s.loopFrom !== null);
    loud.value = Math.round(s.level * 100); loudSays.textContent = `${Math.round(s.level * 100)}%`; name_(plug, s.plugged ? 'MIDI keyboard on' : 'MIDI keyboard'); press(plug, s.plugged);
    keys.show(s); if (was.mode !== s.mode) stage.fit();
  }
  return {
    root, show, clockTo, get board() { return keys.board; }, get state() { return state; }, reach: keys.reach, light: keys.light,
    pedal(down) { pedal.classList.toggle('down', down); press(pedal, down); },
    word(...text) { word.hidden = !text.length; word.replaceChildren(...text); },
    tell(text) { live.textContent = text; },
    stop() { fits.disconnect(); removeEventListener('pointerdown', away, true); root.remove(); if (!host) delete document.body.dataset.piano; },
  };
}

// What says that a song was left playing, and stops it, wherever in the house one is.
export function makeSongChip({ host, stop }) {
  pianoStyle();
  const name = el('span'), b = el('button', '', icon(I.stop, 14), 'Stop'), chip = el('div', 'pc-chip', icon(I.note, 16), name, b); chip.setAttribute('role', 'status');
  b.type = 'button'; b.addEventListener('click', stop);
  return { show(title) { if (title) { name.textContent = title; b.setAttribute('aria-label', `Stop ${title}`); if (!chip.isConnected) host.append(chip); } else chip.remove(); }, get on() { return chip.isConnected; } };
}
