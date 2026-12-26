// The storybook: fourteen Shahnameh stories over the room. A shelf of their covers to pick from, then a story a part at
// a time, each part with its own painting standing large beside the words (above them on a tall screen), and a line of
// its parts with one row of buttons under it, like the films' player. The room holds still while it is open (main.js
// asks `still`). Two ways in: BH-22 by the fire, who remembers where you stopped, and the library's reading chair.
import { TALES } from './pure/tales.js';
import { TALE_PICS } from './pure/talepics.js';
import { readShelf, writeShelf, leftAt, finished, allHeard, nextTale, picOf, picFile } from './pure/storybook.js';
import { tallRoom } from './pure/storyframe.js';
import { bookFace } from './bookface.js';
import { makeStage, rgbOf, STAGE_CSS, FADE, STAY } from './storystage.js';

const KEY = 'home.story';
const I = {
  x: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  prev: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 5.5L8 12l6.5 6.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  next: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 5.5L16 12l-6.5 6.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  shelf: '<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><rect x="4" y="4" width="6.6" height="7" rx="1.4"/><rect x="13.4" y="4" width="6.6" height="7" rx="1.4"/><rect x="4" y="14" width="6.6" height="6" rx="1.4"/><rect x="13.4" y="14" width="6.6" height="6" rx="1.4"/></g></svg>',
  down: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9.5l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  parts: '<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M10 6.5h10M10 12h10M10 17.5h10"/><path d="M4.6 6.5h.9M4.6 12h.9M4.6 17.5h.9" stroke-width="2.6"/></g></svg>',
};
const CSS = `
/* Georgia at the width of Literata, so the lines break alike before it arrives. */
@font-face { font-family: 'Literata Wait'; src: local('Georgia'); size-adjust: 106.5%; }
@property --tone { syntax: '<color>'; inherits: true; initial-value: #14161c; }
.sbk { --tone: #14161c; --u: clamp(1px, calc(.03cqw + .06cqh), 1.9px); --c: clamp(1.1px, .15cqh, 2.3px); --side: max(20px, 4.4cqw, env(safe-area-inset-left, 0px)); --col: 33cqw; --ink: #f6f1e7; --soft: rgba(246, 241, 231, .74); --gold: #ecc98a; --fit: 1; --slip: calc(20 * var(--u)); --fade: ${FADE}ms cubic-bezier(.3, 0, .2, 1); --big: clamp(22px, calc(1.15cqw + 2.9cqh), 78px);
  position: fixed; inset: 0; z-index: 27; container-type: size; overflow: hidden; background: var(--tone); color: var(--ink); opacity: 0; transition: opacity .4s ease-out;
  font: 400 13px/1.4 'JetBrains Mono', ui-monospace, Menlo, Consolas, monospace; -webkit-tap-highlight-color: transparent; }
.sbk.in { opacity: 1; }
.sbk:focus { outline: none; }
.sbk *, .sbk *::before, .sbk *::after { box-sizing: border-box; }
:where(.sbk button) { font: inherit; color: inherit; background: none; border: 0; padding: 0; margin: 0; cursor: pointer; text-align: left; }
/* Moved by the keyboard (.keyed): Safari does not count a focus set from a script as visible. */
.sbk button:focus-visible, .sbk.keyed button:focus { outline: 2px solid #3ee6c4; outline-offset: 3px; }
.sbk .sbk-card:is(:focus-visible, .keyed :focus) { outline: none; }
.sbk .sbk-card:is(:focus-visible, .keyed :focus) .sbk-pic4 { outline: 3px solid #3ee6c4; }
.sbk .sbk-card:is(:focus-visible, .keyed :focus) .sbk-pic4::before { outline-color: var(--tone); }
.sbk h2, .sbk p { margin: 0; }
:where(.sbk svg) { display: block; overflow: visible; width: calc(24 * var(--u)); height: calc(24 * var(--u)); flex: none; }
/* A line of it takes 2.5 of its size: the tallest of the names stands 1.76 above its foot, their tails hang 0.63 under. */
.sbk .fa { font-family: 'Noto Nastaliq Urdu', serif; font-weight: 500; line-height: 2.5; color: var(--gold); white-space: nowrap; }
${STAGE_CSS}
.sbk-x { position: absolute; z-index: 5; top: calc(18 * var(--c) + env(safe-area-inset-top, 0px)); right: max(18px, 2.2cqw, env(safe-area-inset-right, 0px)); display: grid; place-items: center; width: calc(44 * var(--c)); height: calc(44 * var(--c)); border-radius: 50%; background: rgba(6, 7, 10, .74); border: 1px solid rgba(255, 255, 255, .28); box-shadow: 0 4px 18px rgba(0, 0, 0, .35); }
.sbk-x svg { width: 46%; height: 46%; }
.sbk-x:hover { background: rgba(6, 7, 10, .92); }

/* The words. */
.sbk-main, .sbk-stage, .sbk-words { touch-action: pan-y; }
.sbk-main { --read: max(15px, var(--fit) * clamp(15px, calc(8.6px + .42cqw + .42cqh), 34px)); position: absolute; z-index: 1; inset: 0; display: flex; flex-direction: column; }
.sbk-head { flex: none; display: flex; align-items: baseline; gap: 1.1em; font: 800 calc(17 * var(--u))/1.25 'Archivo', sans-serif; white-space: nowrap; }
.sbk-head .fa { margin: -.5em 0 0; font-size: 1.9em; }
.sbk-head small { display: block; margin-top: .15em; font: 400 .82em/1.4 'Literata', 'Literata Wait', Georgia, serif; color: var(--soft); }
.sbk-words { position: relative; }
.sbk-words h2 { font: 900 var(--big)/1.02 'Archivo', 'Arial Black', sans-serif; letter-spacing: .005em; text-transform: uppercase; text-wrap: balance; }
.sbk-words .one { white-space: nowrap; }
.sbk-words .txt { margin-top: calc(var(--read) * 1.05); font: 400 var(--read)/1.55 'Literata', 'Literata Wait', Georgia, serif; text-wrap: pretty; }
.sbk-words .txt p + p { margin-top: .8em; }

/* From one page to the next, all in one movement: what goes fades with a small drift the way I turn, and once it is all
   but gone the new comes from the other side, the heading first. */
.sbk .come { animation: sbk-in .36s cubic-bezier(.22, .61, .36, 1) calc(.13s + var(--i) * .05s) backwards; }
.sbk .away { animation: sbk-out .16s cubic-bezier(.3, 0, .7, 1) forwards; }
@keyframes sbk-in { from { opacity: 0; transform: translateX(calc(var(--dir) * var(--slip))); } }
@keyframes sbk-out { to { opacity: 0; transform: translateX(calc(var(--dir) * var(--slip) * -.7)); } }
.sbk-main.gone { z-index: 0; }
.sbk-row .at { --slip: calc(6 * var(--c)); }

/* The bottom: a line in as many pieces as the story has parts, and one row of buttons. */
.sbk-bar { position: absolute; z-index: 3; left: 0; right: 0; bottom: 0; padding: calc(8 * var(--c)) var(--side) calc(16 * var(--c) + env(safe-area-inset-bottom, 0px)); display: flex; flex-direction: column; gap: calc(10 * var(--c)); }
.sbk-line { display: flex; gap: calc(5 * var(--c)); }
.sbk-line button { position: relative; flex: 1; height: calc(24 * var(--c)); }
.sbk-line button::before, .sbk-line button::after { content: ''; position: absolute; left: 0; right: 0; top: calc(9.5 * var(--c)); height: calc(5 * var(--c)); border-radius: 99px; background: rgba(255, 255, 255, .26); transition: background-color .2s; }
.sbk-line button::after { background: var(--ink); transform: scaleX(0); transform-origin: 0 50%; transition: transform .5s cubic-bezier(.2, .7, .2, 1); }
.sbk-line button.read::after, .sbk-line button.now::after { transform: none; }
.sbk-line button:hover::before { background: rgba(255, 255, 255, .6); }
.sbk-row { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; }
.sbk-row .mid { position: relative; display: flex; align-items: center; gap: calc(18 * var(--c)); }
.sbk-row .at { min-width: 5.4em; text-align: center; font: 800 calc(14 * var(--c))/1 'Archivo', sans-serif; font-variant-numeric: tabular-nums; }
.sbk-row .pill { justify-self: start; display: inline-flex; align-items: center; gap: calc(10 * var(--c)); height: calc(52 * var(--c)); padding: 0 calc(22 * var(--c) - 1px) 0 calc(18 * var(--c) - 1px); border-radius: 999px; border: 1px solid rgba(246, 241, 231, .5); color: var(--ink); font: 800 calc(14 * var(--c))/1 'Archivo', sans-serif; white-space: nowrap; }
.sbk-row .pill:last-child { justify-self: end; }
.sbk-row .pill:hover, .sbk-row .pill[aria-expanded="true"] { background: rgba(255, 255, 255, .13); }
.sbk-row .rb { display: grid; place-items: center; width: calc(52 * var(--c)); height: calc(52 * var(--c)); border-radius: 50%; border: 1px solid rgba(246, 241, 231, .5); color: var(--ink); transition: background-color .15s, opacity .2s; }
.sbk-row svg { width: calc(24 * var(--c)); height: calc(24 * var(--c)); }
.sbk-row .rb:hover { background: rgba(255, 255, 255, .13); }
.sbk-row .rb.next { background: var(--ink); color: #14110b; }
.sbk-row .rb.next:hover { background: #fff; }
.sbk-row .rb:disabled { opacity: .35; cursor: default; background: none; }
.sbk-keys { display: flex; justify-content: center; gap: calc(24 * var(--c)); height: calc(21 * var(--c)); font-size: calc(11.5 * var(--c)); line-height: calc(21 * var(--c)); color: var(--soft); }
.sbk-keys kbd { font: 700 calc(11.5 * var(--c))/1 'JetBrains Mono', monospace; padding: .18em .56em; border-radius: .45em; border: 1px solid rgba(62, 230, 196, .5); background: rgba(62, 230, 196, .06); color: #3ee6c4; }
.sbk-tip { position: absolute; z-index: 4; bottom: 100%; left: 0; width: calc(168 * var(--u)); padding: 8px 8px 10px; border-radius: 12px; background: rgba(8, 9, 12, .94); box-shadow: 0 10px 30px rgba(0, 0, 0, .5); opacity: 0; transform: translateY(4px); transition: opacity .15s, transform .15s; pointer-events: none; }
.sbk-tip.on { opacity: 1; transform: none; }
.sbk-tip b { display: block; margin-top: 8px; font: 800 calc(14 * var(--u))/1.25 'Archivo', sans-serif; }

/* A painting as a card: the picture whole on top, its name under it, never over it. */
.sbk-pic4 { position: relative; display: block; width: 100%; aspect-ratio: 4 / 5; min-height: 0; border-radius: 8px; background: rgba(255, 255, 255, .06); }
.sbk-pic4 img { width: 100%; height: 100%; display: block; object-fit: cover; border-radius: inherit; }
.sbk-card { flex: none; display: flex; flex-direction: column; gap: 9px; }
.sbk-card b { font: 800 calc(14 * var(--u))/1.25 'Archivo', sans-serif; color: var(--soft); transition: color .15s; }
.sbk-card .sbk-pic4 { outline: 2px solid transparent; outline-offset: 2px; transition: outline-color .2s, transform .25s cubic-bezier(.2, .7, .2, 1); }
.sbk-card .sbk-pic4::before { content: ''; position: absolute; inset: 0; border-radius: inherit; outline: 2px solid transparent; transition: outline-color .2s; }
.sbk-card:hover b, .sbk-card.on b { color: var(--ink); }
.sbk-card.on .sbk-pic4 { outline-color: var(--ink); } .sbk-card.on .sbk-pic4::before { outline-color: var(--tone); }

/* The list of parts, over the painting. */
.sbk-words, .sbk-sheet { transition: opacity .28s ease-out .12s; }
.sbk.listing .sbk-words { opacity: 0; transition: opacity .16s; }
/* The name over the words stays, so on a wide screen they stand over the list. */
.sbk:not(.tall) .sbk-main:not(.gone) { z-index: 3; }
.sbk.listing:not(.tall) .sbk-main { pointer-events: none; }
.sbk-parts { position: absolute; z-index: 2; inset: 0; display: flex; flex-direction: column; justify-content: flex-end; padding: 80px var(--side) var(--bar); background: linear-gradient(0deg, rgb(var(--rgb) / .96) 40%, rgb(var(--rgb) / .4)); opacity: 0; visibility: hidden; transition: opacity .18s, visibility 0s .18s; }
.sbk-parts.on { opacity: 1; visibility: visible; transition: opacity .28s ease-out .06s; }
/* A row of cards from edge to edge, with a button at an end that has more past it. */
.sbk-strip { position: relative; }
.sbk-strip .list { display: flex; gap: 16px; margin: 0 calc(-1 * var(--side)); padding: 6px var(--side); overflow-x: auto; scrollbar-width: none; }
.sbk-strip .sbk-card { width: var(--tile); }
.sbk-strip .rb { position: absolute; z-index: 1; top: calc(var(--tile) * .625 - 18px); display: grid; place-items: center; width: calc(44 * var(--c)); height: calc(44 * var(--c)); border-radius: 50%; background: rgba(6, 7, 10, .8); border: 1px solid rgba(255, 255, 255, .28); box-shadow: 0 4px 18px rgba(0, 0, 0, .4); transition: opacity .2s, visibility .2s; }
.sbk-strip .rb:hover { background: #06070a; }
.sbk-strip .rb.prev { left: calc(var(--side) * -1 + 14px); }
.sbk-strip .rb.next { right: calc(var(--side) * -1 + 14px); }
.sbk-strip .rb:disabled { opacity: 0; visibility: hidden; }
.sbk-parts .sbk-strip { --tile: clamp(92px, min((100cqw - 2 * var(--side) + 16px) / var(--n) - 16px, 34cqh), 420px); margin-bottom: calc(24 * var(--u)); }

/* The shelf. */
.sbk-hero .fa { display: block; width: fit-content; margin: -.1em 0 .12em; font-size: calc(var(--big) * 1.08); }
.sbk-hero .by { display: block; margin-bottom: .3em; font: 800 calc(15 * var(--u))/1.4 'Archivo', sans-serif; color: #3ee6c4; }
.sbk-go { display: flex; align-items: center; height: calc(44 * var(--c)); margin-top: calc(var(--read) * 1.3); padding: 0 calc(24 * var(--c)); border-radius: 999px; font: 800 calc(14 * var(--c))/1 'Archivo', sans-serif; color: #06110e; background: #3ee6c4; white-space: nowrap; }
.sbk-go:hover { background: #6ff0d6; }
.sbk-shelf { --tile: clamp(96px, min(8.2cqw, 15.5cqh), 230px); }
.sbk-shelf .sbk-keys { margin-top: calc(12 * var(--c)); }

/* The end: the next story as an invitation, or the whole book closed. */
.sbk-end .both { display: flex; align-items: baseline; gap: calc(var(--big) * .5); }
.sbk-end .both .fa { margin: -.5em 0 0; font-size: calc(var(--big) * 1.15); }
.sbk-next { display: grid; grid-template: 'cover name' 'do do' / auto minmax(0, 1fr); align-items: center; gap: calc(var(--read) * 1.3); margin-top: calc(var(--read) * .8); }
.sbk-next .cover { grid-area: cover; border-radius: 10px; }
.sbk-next .sbk-pic4 { width: clamp(118px, min(calc(var(--col) * .42), 27cqh), 420px); border-radius: 10px; }
.sbk-next p { font: 400 calc(var(--read) * 1.05)/1.4 'Literata', 'Literata Wait', Georgia, serif; color: var(--soft); }
.sbk-next .fa { display: block; width: fit-content; margin: .16em 0 0; font-size: calc(var(--read) * 1.75); }
.sbk-next h3 { margin: .1em 0 0; font: 900 calc(var(--read) * 1.45)/1.08 'Archivo', 'Arial Black', sans-serif; text-transform: uppercase; text-wrap: balance; }
.sbk-do { grid-area: do; display: flex; gap: 12px; }
.sbk-do .sbk-go { margin: 0; }
.sbk-do .also { height: calc(44 * var(--c)); padding: 0 calc(22 * var(--c) - 1px); border-radius: 999px; border: 1px solid rgba(246, 241, 231, .5); font: 800 calc(14 * var(--c))/1 'Archivo', sans-serif; white-space: nowrap; }
.sbk-do .also:hover { background: rgba(255, 255, 255, .13); }
.sbk-all { display: grid; grid-template-columns: repeat(7, 1fr); margin: calc(var(--read) * 1.3) -4px 0; }
.sbk-all .cover { padding: 4px; }
.sbk-all .sbk-pic4 { border-radius: 5px; }

/* More of the words under the edge. */
.sbk-more { position: absolute; z-index: 3; left: calc(var(--side) + var(--col) / 2); bottom: calc(var(--bar) - 10px); transform: translateX(-50%); display: flex; align-items: center; gap: 6px; height: calc(38 * var(--c)); padding: 0 calc(16 * var(--c) - 1px) 0 calc(10 * var(--c) - 1px); border-radius: 999px; background: rgba(6, 7, 10, .86); border: 1px solid rgba(255, 255, 255, .28); box-shadow: 0 4px 18px rgba(0, 0, 0, .4); font: 800 calc(13 * var(--c))/1 'Archivo', sans-serif; transition: opacity .28s ease-out .2s, visibility 0s .2s; }
.sbk-more:not(.on), .sbk.listing .sbk-more { opacity: 0; visibility: hidden; transition: opacity .16s, visibility 0s .16s; }
.sbk-more svg { width: calc(20 * var(--c)); height: calc(20 * var(--c)); }

/* Wider than tall: the words stand on the left, the painting on the right. */
.sbk:not(.tall) .sbk-main { right: auto; width: calc(var(--side) + var(--col)); padding: calc(20px + env(safe-area-inset-top, 0px)) 0 var(--bar) var(--side); }
.sbk:not(.tall) .sbk-sheet { flex: 1; min-height: 0; display: flex; flex-direction: column; }
/* The words' box reaches past them on both sides by as far as they slip, or its edge would cut them on the way. */
.sbk:not(.tall) .sbk-words { margin: auto calc(-1 * var(--slip)); min-height: 0; padding: calc(10 * var(--u)) var(--slip) calc(14 * var(--u)); overflow: hidden auto; overscroll-behavior: contain; scrollbar-width: none; }
.sbk:not(.tall) .sbk-words.more { -webkit-mask-image: linear-gradient(0deg, transparent, #000 4em); mask-image: linear-gradient(0deg, transparent, #000 4em); }
/* .93, .9, .8, .46, .14 and nothing, in two layers: more than four colours in a gradient, or a colour-mix, are slow to their first showing (test/opens.js). */
.sbk:not(.tall) .sbk-wash { --edge: calc(var(--side) + var(--col)); background: linear-gradient(90deg, rgb(var(--rgb) / .46) calc(var(--edge) + 1.6cqw), rgb(var(--rgb) / .14) calc(var(--edge) + 3.6cqw), rgb(var(--rgb) / 0)) 0 0 / calc(var(--edge) + 5.4cqw) 100% no-repeat,
  linear-gradient(90deg, rgb(var(--rgb) / .8704), rgb(var(--rgb) / .8148) calc(var(--edge) - 5cqw), rgb(var(--rgb) / .6296) calc(var(--edge) - .5cqw), rgb(var(--rgb) / 0)) 0 0 / calc(var(--edge) + 1.6cqw) 100% no-repeat,
  linear-gradient(0deg, rgb(var(--rgb) / .96), rgb(var(--rgb) / .78) calc(var(--bar) * .7), rgb(var(--rgb) / .26) var(--bar), rgb(var(--rgb) / 0)) 0 100% / 100% calc(var(--bar) * 1.3) no-repeat; }
/* A phone on its side: hardly any height, so the least of everything but the words. */
.sbk.short { --c: 1px; --side: max(22px, 3cqw, env(safe-area-inset-left, 0px)); --col: 45cqw; --big: 22px; }
.sbk.short .sbk-main { --read: 15.5px; padding-top: calc(12px + env(safe-area-inset-top, 0px)); }
.sbk.short .sbk-head { font-size: 14px; }
.sbk.short .sbk-head .fa { margin-bottom: -.2em; font-size: 1.7em; }
.sbk.short .sbk-head[data-of="book"], .sbk.short .sbk-hero .txt { display: none; }
.sbk.short .sbk-words .txt { margin-top: 8px; line-height: 1.5; }
.sbk.short .sbk-bar { gap: 0; padding-top: 0; padding-bottom: calc(8px + env(safe-area-inset-bottom, 0px)); }
.sbk.short .sbk-row :is(.rb, .pill) { height: 46px; }
.sbk.short .sbk-row .rb { width: 46px; }
.sbk.short .sbk-shelf { --tile: 92px; }
.sbk.short .sbk-shelf .sbk-pic4 { aspect-ratio: 1; } .sbk.short .sbk-shelf .rb { top: calc(var(--tile) * .5 - 16px); }
.sbk.short .sbk-hero { display: flex; flex-wrap: wrap; align-items: center; gap: 0 18px; }
.sbk.short .sbk-hero h2 { width: 100%; }
.sbk.short .sbk-hero .by { order: -1; margin: 0; }
.sbk.short .sbk-hero:has(.by) .fa { margin-block: -.3em; }
.sbk.short .sbk-card { gap: 6px; }
.sbk.short .sbk-card b { font-size: 13px; }
.sbk.short .sbk-end .both:has(+ .sbk-next) { display: none; }
.sbk.short .sbk-next { grid-template: 'cover name' auto 'cover do' auto / auto minmax(0, 1fr); gap: 12px 18px; margin-top: 0; }
.sbk.short .sbk-next .sbk-pic4 { width: 112px; }
.sbk.short .sbk-next .fa { font-size: 23px; }
.sbk.short .sbk-next h3 { font-size: 18px; }
.sbk.short .sbk-do { align-self: start; gap: 8px; }
.sbk.short .sbk-do button { height: 44px; margin: 0; padding: 0 15px; font-size: 14px; } .sbk.short .sbk-do .also { padding: 0 14px; }
.sbk.short .sbk-all { margin-top: 6px; }
.sbk.short .sbk-sheet:has(.sbk-all) .sbk-head { display: none; }
.sbk.short .sbk-go { height: 44px; margin-top: 12px; }
@container (max-width: 660px) { .sbk.short .sbk-all { grid-template-columns: repeat(5, 1fr); } }
@container (max-height: 335px) {
  .sbk.short .sbk-main { --big: 19px; }
  .sbk.short .sbk-words { padding-block: 7px 8px; }
  .sbk.short .sbk-hero h2 { margin-top: 3px; }
  .sbk.short .sbk-go { margin-top: 8px; }
  .sbk.short .sbk-next .sbk-pic4 { width: 84px; }
  .sbk.short .sbk-shelf .sbk-pic4 { aspect-ratio: 4 / 3; } .sbk.short .sbk-shelf .rb { top: calc(var(--tile) * .375 - 16px); }
}
/* Taller than wide: the painting lies across the top, the words follow under it and scroll up over it. */
.sbk.tall { --u: clamp(1px, .15cqw, 1.5px); --c: clamp(1.06px, calc(.77px + .07cqw), 1.6px); --side: max(20px, 6cqw); --big: clamp(25px, 7.2cqw, 76px); }
.sbk.tall .sbk-main { --read: clamp(16.5px, calc(13.4px + .93cqw), 28px); overflow-y: auto; overflow-anchor: none; overscroll-behavior: contain; scrollbar-width: none; padding-top: var(--pic); }
.sbk.tall .sbk-sheet { position: relative; isolation: isolate; flex: 1 0 auto; padding: 0 var(--side) var(--bar); }
.sbk.tall .sbk-main.gone { overflow: visible; }
/* The ground under the words comes and goes with the painting it lies on. */
.sbk.tall .sbk-shade { position: absolute; z-index: -1; left: 0; right: 0; top: -70px; bottom: 0; background: linear-gradient(180deg, transparent, color-mix(in srgb, var(--tone) 14%, transparent) 18px, color-mix(in srgb, var(--tone) 50%, transparent) 42px, color-mix(in srgb, var(--tone) 82%, transparent) 66px, color-mix(in srgb, var(--tone) 95%, transparent) 100px); }
/* A name over its Persian one, so neither is squeezed. */
.sbk.tall .sbk-head { flex-direction: column; align-items: flex-start; gap: 0; font-size: calc(15 * var(--u)); }
.sbk.tall .sbk-head + .sbk-words { margin-top: 18px; }
.sbk-bar:empty { display: none; }
.sbk.tall .sbk-shade:is(.come, .away) { --slip: 0px; animation: var(--fade) both; }
.sbk.tall .sbk-shade.come { animation-name: sbk-in; }
.sbk.tall .sbk-shade.away { animation-name: sbk-out; }
.sbk.tall .sbk-bar { background: linear-gradient(0deg, var(--tone) calc(100% - 44px), color-mix(in srgb, var(--tone) 80%, transparent) calc(100% - 26px), transparent); padding-top: 40px; --slip: 0px; transition: --tone var(--fade); }
.sbk.tall .sbk-bar::before { content: ''; position: absolute; z-index: -1; left: 0; right: 0; top: -34px; height: 78px; background: linear-gradient(0deg, var(--tone) 30%, transparent); pointer-events: none; opacity: 0; transition: opacity .16s; }
.sbk.tall.more .sbk-bar::before { opacity: 1; transition: opacity .28s ease-out .2s; }
.sbk.tall .sbk-more { left: 50%; bottom: max(var(--bar) - 34px, 18px + env(safe-area-inset-bottom, 0px)); height: 44px; }
@container (max-height: 599px) { .sbk.tall .sbk-main { --big: 23px; } .sbk.tall:has(.sbk-shelf) .sbk-more { left: auto; right: var(--side); transform: none; } }
.sbk.tall .sbk-next .sbk-pic4 { width: clamp(118px, 34cqw, 260px); }
.sbk.tall .sbk-end .both h2 { font-size: calc(var(--big) * .9); white-space: nowrap; }
.sbk.tall .sbk-next h3 { font-size: calc(var(--read) * 1.25); }
@container (max-height: 720px) { .sbk.tall .sbk-head[data-kind="end"] { display: none; } }
.sbk.tall .sbk-row .pill { flex-direction: column; min-width: calc(52 * var(--c)); gap: 4px; padding: 0 7px; border-color: transparent; font-size: calc(12 * var(--c)); justify-content: center; }
.sbk.tall .sbk-row .mid { gap: calc(8 * var(--c)); }
.sbk.tall .sbk-row .at { min-width: 4.4em; }
.sbk.tall .sbk-shelf { margin: 40px 0 0; }
.sbk.tall .sbk-strip .list { margin: 0; }
.sbk.tall .sbk-shelf .list { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(40cqw, 200px), 1fr)); gap: 26px 16px; padding: 0; overflow: visible; }
.sbk.tall .sbk-shelf .sbk-card { width: auto; }
.sbk.tall .sbk-strip .rb { display: none; }
.sbk.tall .sbk-shelf .sbk-card b { font-size: calc(15 * var(--u)); color: var(--ink); }
.sbk-shelf h3 { display: none; }
.sbk.tall .sbk-shelf h3 { display: block; margin: 0 0 18px; font: 800 19px/1.25 'Archivo', sans-serif; }
.sbk.tall.listing .sbk-sheet { opacity: 0; transition: opacity .16s; }
.sbk-parts h3 { display: none; }
.sbk.tall .sbk-parts h3 { display: block; flex: none; margin: 0 60px 14px 0; font: 800 clamp(18px, 2.6cqw, 26px)/1.25 'Archivo', sans-serif; }
.sbk.tall .sbk-parts { padding-top: calc(26px + env(safe-area-inset-top, 0px)); justify-content: flex-start; background: color-mix(in srgb, var(--tone) 93%, transparent); }
.sbk.tall .sbk-parts .sbk-strip { min-height: 0; margin: 0; display: flex; }
.sbk.tall .sbk-parts .list { flex: 1; }
.sbk.tall .sbk-parts .list { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 300px), 1fr)); align-content: start; gap: 4px 24px; margin: 0 -6px; padding: 0 6px 16px; overflow: hidden auto; }
.sbk.tall .sbk-parts .sbk-card { width: auto; flex-direction: row; align-items: center; gap: 16px; padding: 8px 0; }
.sbk.tall .sbk-parts .sbk-pic4 { flex: none; width: clamp(64px, 11cqw, 110px); }
.sbk.tall .sbk-parts .sbk-card b { font-size: clamp(16px, 2.4cqw, 22px); }
@media (pointer: coarse) { .sbk .sbk-more { height: max(44px, 38 * var(--c)); } .sbk-keys { display: none; } .sbk-line { pointer-events: none; } }
@media (prefers-reduced-motion: reduce) { .sbk { --slip: 0px; --fade: .25s linear; } .sbk .come { --i: 0 !important; animation-duration: .2s; } .sbk-line button::after { transition: none; } }
`;

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const btn = (cls, label, icon, text, on) => {
  const b = el('button', cls);
  b.type = 'button';
  if (icon) b.innerHTML = icon;
  if (text) b.append(el('span', '', text));
  if (label) b.setAttribute('aria-label', label);
  b.addEventListener('click', on);
  return b;
};
// A title breaks between words only, never at a hyphen.
const title = text => { const h = el('h2'); text.split(' ').forEach((w, i) => { if (i) h.append(' '); h.append(w.includes('-') ? el('span', 'one', w) : w); }); return h; };
const fa = text => { const s = el('span', 'fa', text); s.lang = 'fa'; s.dir = 'rtl'; return s; };
const tale = id => TALES.find(t => t.id === id);
const pic = (id, part) => picOf(TALE_PICS, id, part);
// A painting whole in its card, its scene kept in the middle where the card's shape cuts it.
function thumb(p) {
  const box = el('span', 'sbk-pic4');
  if (p) {
    const img = el('img');
    img.alt = ''; img.draggable = false; img.decoding = 'async'; img.loading = 'lazy'; img.src = picFile(p, 0);
    img.style.objectPosition = `${((p.focus[0] + p.focus[2] / 2) * 100).toFixed(0)}% ${((p.focus[1] + p.focus[3] / 2) * 100).toFixed(0)}%`;
    img.addEventListener('error', () => img.remove());
    box.append(img);
  }
  return box;
}
const card = (p, name, on) => { const b = btn('sbk-card', null, null, null, on); b.append(thumb(p), el('b', '', name)); return b; };
const KEYS = {
  shelf: '<span><kbd>&larr;</kbd> <kbd>&rarr;</kbd> choose</span><span><kbd>ENTER</kbd> read</span><span><kbd>ESC</kbd> close</span>',
  page: '<span><kbd>&larr;</kbd> <kbd>&rarr;</kbd> turn</span><span><kbd>ESC</kbd> all stories</span>',
  parts: '<span><kbd>&larr;</kbd> <kbd>&rarr;</kbd> choose</span><span><kbd>ENTER</kbd> read</span><span><kbd>ESC</kbd> back</span>',
  end: '<span><kbd>&rarr;</kbd> next story</span><span><kbd>ESC</kbd> all stories</span>',
  whole: '<span><kbd>&rarr;</kbd> <kbd>ESC</kbd> all stories</span>',
};
const keysRow = kind => { const d = el('div', 'sbk-keys'); d.dataset.kind = kind; d.innerHTML = KEYS[kind]; return d; };

// What comes onto the page, `i` breaths after the first of it.
const come = (n, dir, i = 0) => { n.classList.add('come'); n.style.setProperty('--dir', dir); n.style.setProperty('--i', i); };
// A thing kept as it shows this moment, half way in or not, so it can leave from there; and how much it shows.
const held = n => { const { opacity, transform } = getComputedStyle(n); n.classList.remove('come'); Object.assign(n.style, { opacity, transform }); return +opacity; };
// On its way out it is nobody's to click or to read, and is taken off with the end of its own movement.
function away(box, dir, moving = [box]) {
  box.classList.add('gone'); box.inert = true;
  moving.forEach(n => { n.classList.add('away'); n.style.setProperty('--dir', dir); });
  Promise.allSettled(box.getAnimations({ subtree: true }).map(a => a.finished)).then(() => box.remove());
}
// One thing for another on the same spot.
function swap(old, fresh, dir) {
  const spot = { position: 'absolute', left: `${old.offsetLeft}px`, top: `${old.offsetTop}px`, width: `${old.offsetWidth}px`, height: `${old.offsetHeight}px` }, seen = held(old) > 0.05;
  old.replaceWith(fresh); come(fresh, dir);
  if (seen) { Object.assign(old.style, spot); fresh.parentElement.append(old); away(old, dir); }
}

// `store` keeps what BH-22 remembers. onOpen and onClose(from) bracket the whole visit; onAll() comes right after
// onClose, once all fourteen are read.
export function makeStorybook({ store, onOpen = () => {}, onClose = () => {}, onAll = () => {} }) {
  if (!document.getElementById('sbk-css')) { const s = el('style'); s.id = 'sbk-css'; s.textContent = CSS; document.head.append(s); }
  bookFace().then(() => fit());
  let shelf = readShelf(store.get(KEY), TALES), root = null, from = null, closing = false, back = null, tall = false;
  // What is on: { kind: 'shelf', id }, { kind: 'page', id, part } or { kind: 'end', id }.
  let at = null, stage, main, sheet, words, bar, parts, tip, moreBtn, hoverT = 0, aheadT = 0, closed = '';
  const mouse = { x: -1, y: -1 };
  const save = s => { shelf = s; store.set(KEY, writeShelf(s)); };

  const keyed = b => b.matches(':focus-visible') || root.classList.contains('keyed');

  function mount() {
    root = el('div', 'sbk');
    root.tabIndex = -1;
    root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', 'Stories from the Shahnameh');
    stage = makeStage(!!rehearsing); main = el('div', 'sbk-main'); sheet = el('div', 'sbk-sheet'); words = el('div', 'sbk-words'); bar = el('div', 'sbk-bar');
    moreBtn = btn('sbk-more', null, I.down, 'More', () => { const s = tall ? main : words; s.scrollBy({ top: s.clientHeight * (tall ? 0.45 : 0.8), behavior: 'smooth' }); });
    words.setAttribute('aria-live', 'polite');
    for (const s of [main, words]) s.addEventListener('scroll', more, { passive: true });
    main.append(sheet); sheet.append(words);
    root.append(stage.root, main, bar, moreBtn, btn('sbk-x', 'Close', I.x, null, () => api.close()));
    root.addEventListener('pointermove', e => { mouse.x = e.clientX; mouse.y = e.clientY; }); root.addEventListener('pointerdown', down); root.addEventListener('pointerup', up); root.addEventListener('pointercancel', () => { swipe = null; });
    shape();
    document.body.append(root);
  }

  function shape() { tall = innerHeight > innerWidth; root.classList.toggle('tall', tall); root.classList.toggle('short', !tall && innerHeight < 480); }

  // ---------- the room the painting has ----------
  // On a wide screen it is what the words leave free on the right, down into the buttons' shade; on a tall one the
  // painting takes what a short part leaves over, and never less than a third of the screen, on the smallest a quarter.
  function fit() {
    if (!root || !at) return;
    const W = root.clientWidth, H = root.clientHeight, barH = bar.offsetHeight, p = shown();
    const over = [root.querySelector('.sbk-x'), ...bar.querySelectorAll('.sbk-row button, .sbk-shelf')].map(e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; });
    root.style.setProperty('--bar', `${barH}px`);
    // The longest Persian names come down a little where their room is narrow; over a page it has the English one beside it.
    sheet.querySelectorAll('.fa').forEach(f => {
      f.style.fontSize = '';
      const box = f.parentElement, beside = !tall && box.classList.contains('sbk-head') ? box.scrollWidth - f.offsetWidth : 0, k = (box.clientWidth - beside) / f.offsetWidth;
      if (k < 1) f.style.fontSize = `${parseFloat(getComputedStyle(f).fontSize) * k * 0.98}px`;
    });
    if (tall) {
      const least = H < 600, list = sheet.querySelector('.sbk-shelf'), need = (list ? list.offsetTop - 40 : words.offsetTop + words.offsetHeight) + (at.kind === 'shelf' ? 90 : barH);
      const top = Math.round(Math.min(H * 0.6, Math.max(H * { end: 0.24, shelf: least ? 0.24 : 0.28, page: least ? 0.28 : 0.36 }[at.kind], H - need))), room = p ? tallRoom(W, H, p, top) : top;
      root.style.setProperty('--pic', `${Math.min(top, Math.round(room - 40))}px`);
      stage.layout(p, { W, H: room, full: H, bar: barH, clear: [0, 0, W, room - 60], side: false, pad: 14, over, meltX: W * 0.12, meltY: 90 });
    } else {
      // A long part in a low window comes down a size or two before it has to scroll.
      for (const k of [1, 0.94, 0.88]) { root.style.setProperty('--fit', k); if (words.scrollHeight <= words.clientHeight + 1) break; }
      const x = main.offsetWidth - W * 0.004;
      stage.layout(p, { W, H: H - barH * (at.kind === 'shelf' ? 0.2 : 0.5), full: H, bar: barH, clear: [x, 0, W - x, H - barH], side: true, pad: Math.min(24, H * 0.03), over, meltX: W * 0.075, meltY: Math.min(H * 0.16, barH) });
    }
    more();
  }
  // Words that go on past the edge fade there, with a button that says so. The tall shelf needs it only where the
  // heading over its covers does not show.
  function more() {
    if (!words) return;
    const s = tall ? main : words, list = tall && sheet.querySelector('.sbk-shelf h3');
    const on = s.scrollTop < s.scrollHeight - s.clientHeight - 12 && (!list || (s.scrollTop < 20 && list.getBoundingClientRect().bottom > innerHeight));
    words.classList.toggle('more', on && !tall); root.classList.toggle('more', on && at.kind !== 'shelf');
    moreBtn.classList.toggle('on', on);
    moreBtn.lastChild.textContent = list ? 'All stories' : 'More';
  }
  const shown = () => (at.kind === 'page' ? pic(at.id, at.part) : pic(at.id, 'cover'));
  function paint() {
    const p = shown();
    root.style.setProperty('--tone', p?.tone || '#14161c'); root.style.setProperty('--rgb', rgbOf(p?.tone));
    fit();
    stage.show(p);
  }
  function onResize() {
    if (!root || closing) return;
    const was = tall;
    shape();
    if (was !== tall) { shutParts(true); draw(0); } else fit();
    root.querySelectorAll('.gone').forEach(n => n.remove());
  }

  // ---------- from one page to the next ----------
  function headOf(kind, t) {
    const h = el('div', 'sbk-head');
    h.dataset.of = t ? t.id : 'book'; h.dataset.kind = kind;
    if (t) h.append(fa(t.fa), el('span', '', t.tab));
    else { const s = el('span', '', 'The Shahnameh'); s.append(el('small', '', 'Fourteen stories from the Persian Book of Kings')); h.append(s); }
    return h;
  }
  // The page as it stands, moved to a box of its own with the same rules and the same numbers: so it leaves from the
  // very spot it was on, whatever the new one needs. `covers`: the tall shelf's stay, under another story's words.
  function lift(covers) {
    const page = main.cloneNode(false), ground = el('div', 'sbk-sheet'), box = el('div', words.className), down = words.scrollTop;
    const turn = words.firstElementChild, head = sheet.querySelector('.sbk-head'), shade = sheet.querySelector('.sbk-shade'), place = head?.getBoundingClientRect();
    const all = [shade, head, box, !covers && sheet.querySelector('.sbk-shelf')].filter(Boolean);
    for (const v of ['--tone', '--bar', '--pic', '--fit']) page.style.setProperty(v, root.style.getPropertyValue(v));
    page.style.top = `${-main.scrollTop}px`;
    if (shade) held(shade);
    // Under the list of parts the words do not show, nor on a tall screen the name.
    const over = ground.style.opacity = getComputedStyle(sheet).opacity, told = box.style.opacity = getComputedStyle(words).opacity;
    const seen = !!turn && [...turn.children].map(held).some(o => o * over * told > 0.05), named = head ? held(head) : 0;
    ground.append(...all); if (turn) box.append(turn); page.append(ground);
    return { head, place, seen, named, shown: named * over > 0.05, leave(dir) { main.after(page); box.scrollTop = down; away(page, dir, all); } };
  }
  function say(dir, t, kids, cls, list = null) {
    const covers = tall && at.kind === 'shelf' && !list, old = lift(covers), head = headOf(at.kind, t), shade = tall ? el('div', 'sbk-shade') : null, fresh = el('div', `turn ${cls}`);
    fresh.append(...kids); words.append(fresh);
    sheet.prepend(...[shade, head].filter(Boolean)); if (list) sheet.append(list);
    // Said again a frame on: a smooth scroll still running adds what it had already moved.
    const top = () => { for (const s of [main, words]) s?.scrollTo({ top: 0, behavior: 'instant' }); };
    if (!covers) { top(); requestAnimationFrame(() => { top(); requestAnimationFrame(top); }); }
    paint();
    const { x, y } = head.getBoundingClientRect(), stays = old.named === 1 && old.head.dataset.of === head.dataset.of && Math.abs(x - old.place.x) < 0.5 && Math.abs(y - old.place.y) < 0.5;
    if (stays) old.head.style.visibility = 'hidden'; else come(head, dir);
    kids.forEach((k, i) => come(k, dir, Math.min(i, 3)));
    if (list) come(list, dir, 3);
    if (shade) come(shade, 0);
    if (old.seen || (old.shown && !stays)) old.leave(dir);
  }

  // ---------- the shelf ----------
  function hero(dir, list) {
    const t = tale(at.id), h = title(t.title), p = el('p', 'txt', t.line);
    const by = from === 'fire' && at.id === nextTale(shelf, TALES) ? [el('span', 'by', 'BH-22 recommends')] : [];
    say(dir, null, [...by, fa(t.fa), h, p, btn('sbk-go', null, null, 'Read this story', () => read(at.id))], 'sbk-hero', list);
  }
  // The cards in a row that slides: by wheel, by finger, or by the buttons at its ends.
  function strip(cards) {
    const box = el('div', 'sbk-strip'), list = el('div', 'list');
    const slide = d => list.scrollBy({ left: d * list.clientWidth * 0.7, behavior: 'smooth' }), prev = btn('rb prev', 'Back', I.prev, null, () => slide(-1)), next = btn('rb next', 'More', I.next, null, () => slide(1));
    const ends = () => { prev.disabled = list.scrollLeft < 4; next.disabled = list.scrollLeft > list.scrollWidth - list.clientWidth - 4; if ([prev, next].some(b => b.disabled && b === document.activeElement)) refocus(); };
    list.append(...cards);
    list.addEventListener('wheel', e => { if (!tall && !e.deltaX && list.scrollWidth > list.clientWidth) { list.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });
    list.addEventListener('scroll', ends, { passive: true });
    new ResizeObserver(ends).observe(list);
    box.append(list, prev, next);
    return box;
  }
  function drawShelf(dir) {
    const cards = TALES.map(t => {
      const c = card(pic(rehearsing ? TALES[0].id : t.id, 'cover'), t.tab, () => read(t.id));
      c.dataset.id = t.id;
      if (t.tab !== t.title) c.setAttribute('aria-label', t.title);
      // Only a mouse that moved: the row sliding under a still one picks nothing.
      c.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse' && !tall && (e.clientX !== mouse.x || e.clientY !== mouse.y)) { clearTimeout(hoverT); hoverT = setTimeout(() => choose(t.id), 90); } });
      c.addEventListener('pointerleave', () => clearTimeout(hoverT));
      c.addEventListener('focus', () => { if (keyed(c)) choose(t.id); });
      return c;
    });
    const box = strip(cards);
    box.classList.add('sbk-shelf');
    box.prepend(el('h3', '', 'All fourteen stories'));
    newBar('shelf', dir);
    if (!tall) { box.append(keysRow('shelf')); bar.append(box); }
    hero(dir, tall ? box : null);
    mark();
  }
  function mark() {
    (tall ? sheet : bar).querySelectorAll('.sbk-shelf .sbk-card').forEach(c => { const on = c.dataset.id === at.id; c.classList.toggle('on', on && !tall); if (on) c.setAttribute('aria-current', 'true'); else c.removeAttribute('aria-current'); });
    const list = bar.querySelector('.list'), on = list?.querySelector('.on');
    if (on) { const x = on.offsetLeft - (list.clientWidth - on.offsetWidth) / 2; if (on.offsetLeft < list.scrollLeft + 20 || on.offsetLeft + on.offsetWidth > list.scrollLeft + list.clientWidth - 20) list.scrollTo({ left: x, behavior: 'smooth' }); }
  }
  function choose(id) {
    if (at?.kind !== 'shelf' || at.id === id || closing) return;
    const order = TALES.findIndex(t => t.id === id) - TALES.findIndex(t => t.id === at.id);
    at = { kind: 'shelf', id };
    hero(Math.sign(order)); mark(); ahead();
  }

  // ---------- a part, and the end ----------
  function drawPage(dir) {
    const t = tale(at.id), part = t.parts[at.part], txt = el('div', 'txt');
    txt.append(...part.p.map(s => el('p', '', s)));
    controls(dir, t, at.part, `${at.part + 1} of ${t.parts.length}`, at.part === t.parts.length - 1 ? 'The end' : 'Next part');
    say(dir, t, [title(part.h), txt], 'page');
  }
  function drawEnd(dir) {
    const t = tale(at.id), n = tale(nextTale(shelf, TALES, t.id)), both = el('div', 'both'), last = closed === t.id;
    controls(dir, t, t.parts.length, 'The end', last ? 'All stories' : 'Next story');
    both.append(title(last ? 'The whole book' : 'The end'), fa('پایان'));
    if (last) {
      const all = el('div', 'sbk-all');
      TALES.forEach(s => { const b = btn('cover', s.title, null, null, () => read(s.id)); b.append(thumb(pic(s.id, 'cover'))); all.append(b); });
      say(dir, t, [both, el('p', 'txt', 'You have read all fourteen stories. They stay on the shelf for whenever you want one again.'), all], 'sbk-end');
    } else {
      const next = el('div', 'sbk-next'), says = el('div'), acts = el('div', 'sbk-do'), cover = btn('cover', null, null, null, () => read(n.id));
      cover.append(thumb(pic(n.id, 'cover'))); cover.tabIndex = -1; cover.setAttribute('aria-hidden', 'true');
      acts.append(btn('sbk-go', null, null, 'Read this story', () => read(n.id)), btn('also', null, null, 'All stories', () => toShelf()));
      says.append(el('p', '', 'Next story'), fa(n.fa), el('h3', '', n.title));
      next.append(cover, says, acts);
      say(dir, t, [both, next], 'sbk-end');
    }
  }
  // The shelf's covers or a story's controls: another bar comes as the last one goes.
  function newBar(kind, dir) {
    const old = bar;
    bar = el('div', 'sbk-bar'); bar.dataset.of = `${kind}${tall}`;
    old.replaceWith(bar);
    if (!old.hasChildNodes()) return;
    old.style.setProperty('--tone', root.style.getPropertyValue('--tone'));
    held(old); bar.after(old); away(old, dir);
  }
  // The buttons stay in place from part to part and from story to story, so a held focus is kept, and the line from
  // part to part, so it is seen to grow.
  function controls(dir, t, n, where, nextSays) {
    const fresh = bar.dataset.of !== `page${tall}`;
    if (fresh) {
      newBar('page', dir);
      const row = el('div', 'sbk-row'), mid = el('div', 'mid');
      tip = el('div', 'sbk-tip');
      mid.append(btn('rb prev', 'Previous part', I.prev, null, () => turn(-1)), el('span', 'at', where), btn('rb next', '', I.next, null, () => turn(1)));
      const list = btn('pill list', null, I.parts, 'Parts', () => (parts.classList.contains('on') ? shutParts() : openParts()));
      list.setAttribute('aria-expanded', 'false');
      row.append(btn('pill', 'All stories', I.shelf, tall ? 'Stories' : 'All stories', () => toShelf()), mid, list);
      bar.append(el('div', 'sbk-line'), row, keysRow('page'), tip);
    }
    if (!parts) {
      const line = el('div', 'sbk-line');
      t.parts.forEach((p, i) => {
        const s = btn('', `Part ${i + 1}, ${p.h}`, null, null, () => go(i));
        s.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') point(s, t, i); });
        s.addEventListener('pointerleave', () => tip.classList.remove('on'));
        s.addEventListener('focus', () => { if (keyed(s)) point(s, t, i); });
        s.addEventListener('blur', () => tip.classList.remove('on'));
        line.append(s);
      });
      const old = bar.querySelector('.sbk-line');
      if (fresh) old.replaceWith(line); else swap(old, line, dir);
      parts = el('div', 'sbk-parts');
      parts.setAttribute('aria-hidden', 'true');
      const row = strip(t.parts.map((p, i) => { const c = card(pic(t.id, i), p.h, () => { go(i); shutParts(); }); c.setAttribute('aria-label', `Part ${i + 1}, ${p.h}`); return c; }));
      row.style.setProperty('--n', t.parts.length);
      parts.append(el('h3', '', t.title), row);
      parts.addEventListener('click', e => { if (e.target === parts) shutParts(); });
      root.insertBefore(parts, bar);
    }
    [...bar.querySelector('.sbk-line').children].forEach((s, i) => { s.classList.toggle('read', i < n); s.classList.toggle('now', i === n); if (i === n) s.setAttribute('aria-current', 'true'); else s.removeAttribute('aria-current'); });
    parts.querySelectorAll('.sbk-card').forEach((c, i) => c.classList.toggle('on', i === n));
    const count = bar.querySelector('.at');
    if (count.textContent !== where) swap(count, el('span', 'at', where), dir);
    bar.querySelector('.prev').disabled = n === 0;
    const next = bar.querySelector('.next');
    next.setAttribute('aria-label', nextSays);
    hint(dir);
  }
  function hint(dir) {
    const kind = parts.classList.contains('on') ? 'parts' : at.kind === 'end' && closed === at.id ? 'whole' : at.kind, old = bar.querySelector('.sbk-keys');
    if (old.dataset.kind !== kind) swap(old, keysRow(kind), dir);
  }
  function point(s, t, i) {
    tip.replaceChildren(thumb(pic(t.id, i)), el('b', '', t.parts[i].h));
    const w = tip.offsetWidth, line = bar.getBoundingClientRect(), r = s.getBoundingClientRect();
    tip.style.left = `${Math.min(line.width - w - 12, Math.max(12, r.left - line.left + r.width / 2 - w / 2))}px`;
    tip.classList.add('on');
  }
  function openParts() {
    // Its ground is the colour it opened on, also while it fades from over another part's.
    parts.style.setProperty('--tone', root.style.getPropertyValue('--tone'));
    toggle(true);
    const c = parts.querySelector('.on') || parts.querySelector('.sbk-card');
    c.scrollIntoView({ block: 'center', inline: 'center' }); c.focus({ preventScroll: true });
  }
  // The one way out of the list, whatever ends it; `off`, with the controls it belongs to.
  function shutParts(off = false) {
    if (!parts) return;
    if (parts.classList.contains('on')) {
      toggle(false);
      if (parts.contains(document.activeElement)) bar.querySelector('.list').focus({ preventScroll: true });
    }
    if (off) { away(parts, 0, []); parts = null; }
  }
  function toggle(on) {
    parts.classList.toggle('on', on); root.classList.toggle('listing', on); parts.setAttribute('aria-hidden', String(!on));
    bar.querySelector('.list').setAttribute('aria-expanded', String(on));
    hint(0);
    tip.classList.remove('on');
  }

  // ---------- getting about ----------
  // The focus stays in the book, also when the button that had it goes or is switched off.
  const refocus = () => root.focus({ preventScroll: true });
  function draw(dir) {
    const was = bar;
    if (at.kind === 'page') drawPage(dir);
    else if (at.kind === 'end') drawEnd(dir);
    else drawShelf(dir);
    if (bar !== was) come(bar, dir);
    const on = document.activeElement;
    if (!root.contains(on) || on.disabled) refocus();
    ahead();
  }
  // What comes next is fetched while this is looked at: the small paintings at once, its sharp one when I have stayed a
  // moment, so nothing big comes along for what I only pass. How large a sharp one must be is only known where it will
  // stand in the same room as this: not a first part from the stories, nor on a tall screen anything from there or an end.
  function ahead() {
    if (rehearsing) return;
    const t = tale(at.id), parts = t.parts.map((p, n) => pic(t.id, n)), page = at.kind === 'page';
    const next = page ? parts[at.part + 1] || pic(t.id, 'cover') : at.kind === 'end' ? pic(nextTale(shelf, TALES, t.id), 0) : pic(TALES[(TALES.indexOf(t) + 1) % TALES.length].id, 'cover');
    stage.small([next, ...(page ? parts.slice(at.part + 2) : at.kind === 'shelf' ? parts.slice(0, 2) : [])]);
    clearTimeout(aheadT);
    if (!tall || (page && at.part + 1 < parts.length)) aheadT = setTimeout(() => stage.sharp(next), STAY);
  }
  function show(next, dir) {
    if (closing) return;
    // The list stays from part to part of its own story, and no further.
    const same = next.kind !== 'shelf' && next.id === at.id;
    if (!same || next.kind !== at.kind) shutParts(!same);
    at = next; draw(dir);
  }
  function read(id, part = 0, dir = 1) {
    if (from === 'fire') save(leftAt(shelf, id, part));
    show({ kind: 'page', id, part }, dir);
  }
  const go = i => { if (at.kind === 'end' || i !== at.part) read(at.id, i, at.kind === 'end' ? -1 : Math.sign(i - at.part)); };
  function toShelf() { show({ kind: 'shelf', id: at.id }, -1); root.querySelector('.sbk-shelf [aria-current]')?.focus({ preventScroll: true }); }
  function turn(dir) {
    const n = tale(at.id).parts.length;
    if (at.kind === 'end') return dir < 0 ? read(at.id, n - 1, -1) : closed === at.id ? toShelf() : read(nextTale(shelf, TALES, at.id));
    if (at.kind !== 'page') return undefined;
    if (dir < 0) return at.part ? read(at.id, at.part - 1, -1) : undefined;
    if (at.part < n - 1) return read(at.id, at.part + 1);
    const had = allHeard(shelf, TALES);
    save(finished(shelf, at.id));
    if (!had && allHeard(shelf, TALES)) closed = at.id;
    return show({ kind: 'end', id: at.id }, 1);
  }

  const onButton = () => document.activeElement instanceof HTMLButtonElement && root.contains(document.activeElement);
  function key(e) {
    e.stopPropagation();
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    root.classList.add('keyed');
    // The browser presses a focused button again at every repeat of a held Enter.
    if (e.key === 'Enter' && e.repeat) { e.preventDefault(); return; }
    const k = e.key, listing = parts?.classList.contains('on'), side = k === 'ArrowRight' ? 1 : k === 'ArrowLeft' ? -1 : 0, tallStep = k === 'ArrowDown' ? 1 : k === 'ArrowUp' ? -1 : 0;
    if (k === 'Escape') { e.preventDefault(); if (e.repeat) return; if (listing) shutParts(); else if (at.kind !== 'shelf') toShelf(); else api.close(); return; }
    if (k === 'Tab') {
      e.preventDefault();
      const all = [...root.querySelectorAll('button')].filter(b => !b.disabled && b.getClientRects().length && getComputedStyle(b).visibility !== 'hidden' && !b.closest('.gone') && (listing ? parts.contains(b) || bar.contains(b) : !parts?.contains(b)));
      const i = all.indexOf(document.activeElement);
      all[i < 0 ? (e.shiftKey ? all.length - 1 : 0) : (i + (e.shiftKey ? -1 : 1) + all.length) % all.length]?.focus();
      return;
    }
    if (listing) {
      const d = side || tallStep;
      if (d) { e.preventDefault(); const all = [...parts.querySelectorAll('.sbk-card')], i = all.indexOf(document.activeElement); all[Math.max(0, Math.min(all.length - 1, i + d))].focus(); }
      return;
    }
    if (at.kind === 'shelf') {
      if (side) { e.preventDefault(); const i = TALES.findIndex(t => t.id === at.id), id = TALES[(i + side + TALES.length) % TALES.length].id; choose(id); root.querySelector(`.sbk-shelf [data-id="${id}"]`).focus({ preventScroll: !tall }); }
      else if ((k === 'Enter' || k === ' ') && !onButton() && !e.repeat) { e.preventDefault(); read(at.id); }
      return;
    }
    if (tallStep) { const s = tall ? main : words; e.preventDefault(); s.scrollBy({ top: tallStep * 90, behavior: 'smooth' }); return; }
    if (e.repeat) return;
    if (side || k === 'PageDown' || k === 'PageUp') { e.preventDefault(); turn(side || (k === 'PageDown' ? 1 : -1)); }
    else if ((k === ' ' || k === 'Enter') && !onButton()) { e.preventDefault(); turn(1); }
  }
  const keyup = e => e.stopPropagation();
  // A swipe across the page turns it.
  let swipe = null;
  function down(e) { root.classList.remove('keyed'); swipe = e.pointerType !== 'mouse' && at.kind !== 'shelf' && !parts?.classList.contains('on') && !bar.contains(e.target) ? { x: e.clientX, y: e.clientY, id: e.pointerId } : null; }
  function up(e) {
    if (!swipe || e.pointerId !== swipe.id) return;
    const dx = e.clientX - swipe.x, dy = e.clientY - swipe.y;
    swipe = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > 1.6 * Math.abs(dy)) turn(dx < 0 ? 1 : -1);
  }

  const gone = () => { clearTimeout(hoverT); clearTimeout(aheadT); stage.stop(); root.remove(); root = null; at = null; parts = null; words = null; closing = false; rehearsing = null; };
  let rehearsing = null;
  const api = {
    get isOpen() { return !!root && !rehearsing; },
    // Covered whole by the storybook, the room can hold still; it wakes as the storybook starts to fade.
    get still() { return !!root && !closing && !rehearsing; },
    get at() { return rehearsing ? null : at; },
    // The story read with BH-22 that was left part way, by name, or null.
    get left() { return shelf.at ? tale(shelf.at.id).tab : null; },
    // Shown once behind the film (`under`: the layer it lies in), with one small painting for all, and taken away: what a browser paints for the first time it
    // builds first, and the page stands still for it (test/opens.js).
    async rehearse(under) {
      if (root) return;
      const mine = rehearsing = {}, until = performance.now() + 3000, rest = ms => new Promise(r => setTimeout(r, ms));
      from = 'chair'; mount(); root.inert = true; Object.assign(root.style, { zIndex: under - 1, transition: 'none' });
      at = { kind: 'shelf', id: TALES[0].id };
      draw(0); root.classList.add('in');
      while (rehearsing === mine && !root.querySelector('.sbk-pic .sharp.on') && performance.now() < until) await rest(60);
      await rest(600);
      if (rehearsing === mine) gone();
    },
    rehearsed() { if (rehearsing) gone(); },
    // 'chair': the shelf from its start. 'fire': where I stopped with BH-22, or the shelf at the one it recommends.
    open(way) {
      api.rehearsed();
      if (root) return;
      from = way; closing = false; closed = ''; back = document.activeElement;
      mount();
      at = from === 'fire' && shelf.at ? { kind: 'page', ...shelf.at } : { kind: 'shelf', id: from === 'fire' ? nextTale(shelf, TALES) : TALES[0].id };
      draw(0);
      void root.offsetWidth; root.classList.add('in');
      addEventListener('keydown', key, true); addEventListener('keyup', keyup, true); addEventListener('resize', onResize);
      root.focus({ preventScroll: true });
      onOpen(from);
    },
    close() {
      if (!root || closing) return;
      closing = true;
      clearTimeout(hoverT); clearTimeout(aheadT);
      removeEventListener('keydown', key, true); removeEventListener('keyup', keyup, true); removeEventListener('resize', onResize);
      const r = root;
      r.style.pointerEvents = 'none'; r.classList.remove('in');
      onClose(from);
      if (allHeard(shelf, TALES)) onAll();
      setTimeout(() => {
        gone();
        if (back?.isConnected && back !== document.body) back.focus({ preventScroll: true });
      }, 420);
    },
  };
  return api;
}
