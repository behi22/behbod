// Holochess: chess against a bot on a glowing hologram board, at one of five levels. You play teal and move first.
import * as C from './pure/chess.js';
import { LEVELS, LEVEL_IDS, think, hashOf } from './pure/chessbot.js';
import { h, button, fit, endCard, injectStyles, ACCENT, DIM, INK, PURPLE, BAD, MONO, reducedMotion } from './ui.js';

// Pieces drawn in a 100 by 100 box, used on the canvas, in the captured lists and in the promotion choice.
const SHAPES = {
  [C.P]: 'M38 30A12 12 0 1 1 62 30A12 12 0 1 1 38 30ZM39 42L61 42L59 47L41 47ZM43 47C43 56 37 64 33 74L67 74C63 64 57 56 57 47ZM24 74L76 74L78 84L22 84Z',
  [C.R]: 'M28 40L72 40L72 21L63 21L63 28L55 28L55 21L45 21L45 28L37 28L37 21L28 21ZM33 40L67 40L69 74L31 74ZM24 74L76 74L78 84L22 84ZM33 46L67 46',
  [C.N]: 'M36 74C35 62 42 56 46 49C39 52 31 55 25 52C19 49 19 43 23 39L37 25L39 14L45 22L52 15L54 25C67 29 73 44 71 60L69 74ZM40 33A2.6 2.6 0 1 1 40.1 33ZM26 74L74 74L76 84L24 84Z',
  [C.B]: 'M45 15A5 5 0 1 1 55 15A5 5 0 1 1 45 15ZM50 21C67 32 67 50 61 61L39 61C33 50 33 32 50 21ZM55 31L45 44ZM39 61L61 61L64 74L36 74ZM24 74L76 74L78 84L22 84Z',
  [C.Q]: 'M30 74L21 34L33 53L36 27L45 50L50 22L55 50L64 27L67 53L79 34L70 74ZM17 30A4 4 0 1 1 25 30A4 4 0 1 1 17 30ZM32 23A4 4 0 1 1 40 23A4 4 0 1 1 32 23ZM46 18A4 4 0 1 1 54 18A4 4 0 1 1 46 18ZM60 23A4 4 0 1 1 68 23A4 4 0 1 1 60 23ZM75 30A4 4 0 1 1 83 30A4 4 0 1 1 75 30ZM24 74L76 74L78 84L22 84ZM31 66L69 66',
  [C.K]: 'M46 10L54 10L54 18L62 18L62 25L54 25L54 36L46 36L46 25L38 25L38 18L46 18ZM30 74C25 60 21 47 31 41C40 36 46 41 50 48C54 41 60 36 69 41C79 47 75 60 70 74ZM24 74L76 74L78 84L22 84ZM32 66L68 66',
};
// A king drawn in a side's colour, for its card.
const glyph = (stroke, fill) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='23' height='23' viewBox='0 0 100 100'><path d='${SHAPES[C.K]}' fill='${fill}' stroke='${stroke}' stroke-width='5' stroke-linejoin='round'/></svg>`)}")`;

const STYLE = { id: 'holochess', css: `
.g-ch { flex: 1; min-height: 0; position: relative; display: grid; --ch-side: 300px; --ch-around: 0px;
  grid-template-columns: auto var(--ch-side); grid-template-rows: auto auto auto minmax(0, 1fr) auto;
  grid-template-areas: "board turn" "board them" "board you" "board moves" "board btns";
  column-gap: 28px; row-gap: 10px; padding: 20px; align-content: center; justify-content: center;
  background: radial-gradient(ellipse 60% 70% at 38% 50%, rgba(62,230,196,.07), transparent 70%), rgba(4,7,10,.88); }
.g-ch-board { grid-area: board; align-self: center; position: relative; }
.g-ch-board canvas { display: block; touch-action: none; cursor: pointer; }
.g-ch-turn { grid-area: turn; } .g-ch-moves { grid-area: moves; } .g-ch-btns { grid-area: btns; }
.g-ch-p { position: relative; }
.g-ch-p.g-them { grid-area: them; --c: 180,156,255; --glyph: ${glyph(PURPLE, 'rgba(180,156,255,.25)')}; }
.g-ch-p.g-you { grid-area: you; --c: 62,230,196; --glyph: ${glyph(ACCENT, 'rgba(62,230,196,.25)')}; }
.g-ch-pb { width: 100%; display: grid; grid-template-columns: 38px minmax(0, 1fr) auto 14px; grid-template-rows: auto auto; column-gap: 10px; row-gap: 3px;
  align-items: center; padding: 10px 12px; text-align: left; font: inherit; color: inherit; cursor: pointer; border-radius: 10px;
  border: 1px solid rgba(var(--c),.18); background: rgba(var(--c),.04); transition: border-color .2s, box-shadow .2s, background .2s; }
.g-ch-pb::before { content: var(--glyph); display: grid; place-items: center; padding-bottom: 1px; grid-row: 1 / span 2; width: 38px; height: 38px; border-radius: 50%; border: 1px solid rgba(var(--c),.55);
  background: radial-gradient(circle, rgba(var(--c),.2), rgba(var(--c),.03) 70%); box-shadow: 0 0 14px rgba(var(--c),.25); }
.g-ch-pb::after { content: ''; grid-column: 4; grid-row: 1 / span 2; width: 8px; height: 8px; margin-left: 2px; border-right: 2px solid ${DIM}; border-bottom: 2px solid ${DIM};
  transform: rotate(45deg) translateY(-2px); transition: transform .2s; }
.g-ch-pb[aria-expanded="true"]::after { transform: rotate(225deg) translateY(-2px); }
@media (hover: hover) { .g-ch-pb:hover { background: rgba(var(--c),.08); } }
.g-ch-pb:focus-visible { outline: 2px solid rgb(var(--c)); outline-offset: 2px; }
.g-ch-p.g-on .g-ch-pb { border-color: rgba(var(--c),.75); box-shadow: 0 0 22px rgba(var(--c),.18); }
.g-ch-p.g-on .g-ch-pb:not(:focus-visible) { outline: 1px solid rgba(var(--c),.35); outline-offset: -2px; }
.g-ch-who { grid-column: 2; display: flex; align-items: baseline; gap: 8px; min-width: 0; }
.g-ch-who b { color: rgb(var(--c)); font-size: 14px; letter-spacing: .06em; }
.g-ch-lv:not(:empty) { font-size: 10px; letter-spacing: .1em; text-transform: uppercase; color: ${INK}; padding: 2px 7px; border-radius: 99px; border: 1px solid rgba(var(--c),.4); }
.g-ch-took { grid-column: 2; grid-row: 2; display: flex; align-items: center; min-height: 22px; min-width: 0; overflow: hidden; }
.g-ch-took:empty::before { content: 'Nothing taken yet'; color: ${DIM}; font-size: 11px; }
.g-ch-took svg { flex: none; width: 22px; height: 22px; margin-right: -4px; overflow: visible; }
.g-ch-more { flex: none; margin-left: 10px; padding: 1px 6px; border-radius: 99px; font-size: 10px; color: ${INK}; background: rgba(var(--c),.18); }
.g-ch-pb em { grid-column: 3; grid-row: 1 / span 2; font-style: normal; font-weight: 700; font-size: 15px; color: rgb(var(--c)); }
.g-ch-pop { position: absolute; z-index: 3; left: 0; right: 0; top: calc(100% + 6px); padding: 12px 14px; border-radius: 10px; background: rgb(11,15,21);
  border: 1px solid rgba(var(--c),.55); box-shadow: 0 14px 34px rgba(0,0,0,.6); font-size: 12px; color: ${INK}; animation: g-fade .15s ease-out; }
.g-ch-pop[hidden] { display: none; }
.g-ch-pop.g-up { top: auto; bottom: calc(100% + 6px); }
.g-ch-pop h3 { margin: 0 0 8px; font-size: 10px; letter-spacing: .16em; color: rgb(var(--c)); }
.g-ch-pop ul { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: 1fr 1fr; gap: 4px 12px; }
.g-ch-pop li { display: flex; align-items: center; gap: 8px; }
.g-ch-pop li svg { flex: none; width: 24px; height: 24px; overflow: visible; }
.g-ch-pop p { margin: 10px 0 0; padding-top: 8px; border-top: 1px solid rgba(255,255,255,.08); color: ${DIM}; }
.g-ch-turn { display: flex; flex-direction: column; justify-content: center; min-height: 50px; padding: 8px 14px 8px 30px; position: relative; border-radius: 10px;
  border: 1px solid rgba(62,230,196,.3); background: rgba(62,230,196,.06); color: ${ACCENT}; font-weight: 700; font-size: 13px; }
.g-ch-turn::before { content: ''; position: absolute; left: 12px; top: 50%; width: 8px; height: 8px; margin-top: -4px; border-radius: 50%; background: currentColor; box-shadow: 0 0 8px currentColor; }
.g-ch-turn.g-bot { border-color: rgba(180,156,255,.35); background: rgba(180,156,255,.07); color: ${PURPLE}; }
.g-ch-turn.g-bot::before { animation: g-ch-blink .7s infinite alternate; }
.g-ch-turn.g-check { border-color: rgba(255,107,122,.6); background: rgba(255,107,122,.1); color: ${BAD}; animation: g-ch-warn 1.2s ease-in-out infinite; }
.g-ch-turn small { display: block; font-weight: 400; color: ${DIM}; font-size: 11px; margin-top: 2px; }
.g-ch-moves { min-height: 120px; overflow-y: auto; display: grid; grid-template-columns: 38px 1fr 1fr; align-content: start; font-size: 12.5px;
  border-radius: 10px; border: 1px solid rgba(255,255,255,.08); background: rgba(255,255,255,.02); color: ${INK}; }
.g-ch-moves::before { content: 'MOVES'; grid-column: 1 / -1; position: sticky; top: 0; z-index: 1; padding: 8px 12px; font-size: 10px; letter-spacing: .18em; color: ${DIM};
  background: rgb(9,13,18); border-bottom: 1px solid rgba(255,255,255,.06); }
.g-ch-moves span { padding: 4px 8px; }
.g-ch-moves .g-n { padding-left: 12px; color: ${DIM}; }
.g-ch-moves .g-b { color: ${PURPLE}; }
.g-ch-moves span:nth-child(6n+4), .g-ch-moves span:nth-child(6n+5), .g-ch-moves span:nth-child(6n+6) { background: rgba(255,255,255,.025); }
.g-ch-moves .g-last { background: rgba(62,230,196,.14) !important; color: #fff; border-radius: 4px; }
.g-ch-btns { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.g-ch-btns .g-ch-help-btn { grid-column: 1 / -1; border-color: transparent; background: transparent; color: ${DIM}; min-height: 30px; padding: 4px; text-decoration: underline; text-underline-offset: 3px; }
.g-ch-promo { position: absolute; z-index: 2; display: flex; flex-direction: column; background: rgba(8,12,18,.97); border: 1px solid ${ACCENT};
  border-radius: 8px; box-shadow: 0 0 0 4px rgba(62,230,196,.12), 0 12px 30px rgba(0,0,0,.6); overflow: hidden; }
.g-ch-promo button { display: grid; place-items: center; padding: 0; border: 0; background: transparent; cursor: pointer; }
.g-ch-promo button + button { border-top: 1px solid rgba(62,230,196,.15); }
.g-ch-promo button:hover, .g-ch-promo button:focus-visible { background: rgba(62,230,196,.18); outline: none; }
.g-ch-promo svg { width: 78%; height: 78%; overflow: visible; }
.g-ch-pick { width: min(760px, 100%); text-align: left; padding: 24px 22px 20px; }
.g-ch-pick h2 { text-align: center; margin-bottom: 4px; }
.g-ch-pick h2::after { content: 'You play teal and move first.'; display: block; margin-top: 6px; font-size: 12px; font-weight: 400; letter-spacing: 0; color: ${DIM}; }
.g-ch-levels { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 8px; margin: 18px 0; }
.g-ch-levels label { position: relative; display: flex; flex-direction: column; gap: 8px; padding: 14px 12px; border-radius: 10px; border: 1px solid rgba(255,255,255,.1);
  background: rgba(255,255,255,.02); cursor: pointer; transition: border-color .15s, background .15s; }
@media (hover: hover) { .g-ch-levels label:hover { border-color: rgba(62,230,196,.45); } }
.g-ch-levels label:has(input:checked) { border-color: ${ACCENT}; background: rgba(62,230,196,.09); box-shadow: 0 0 18px rgba(62,230,196,.15); }
.g-ch-levels label:has(input:focus-visible) { outline: 2px solid ${ACCENT}; outline-offset: 2px; }
.g-ch-levels input { position: absolute; opacity: 0; pointer-events: none; }
.g-ch-levels b { color: ${INK}; font-size: 13px; }
.g-ch-levels b::after { content: ''; display: block; margin-top: 8px; height: 6px; width: 100%;
  background: linear-gradient(90deg, ${ACCENT} calc(var(--n) * 20%), rgba(255,255,255,.12) 0);
  -webkit-mask: repeating-linear-gradient(90deg, #000 0 calc(20% - 3px), transparent 0 20%); mask: repeating-linear-gradient(90deg, #000 0 calc(20% - 3px), transparent 0 20%); }
.g-ch-levels label:nth-child(1) { --n: 1; } .g-ch-levels label:nth-child(2) { --n: 2; } .g-ch-levels label:nth-child(3) { --n: 3; }
.g-ch-levels label:nth-child(4) { --n: 4; } .g-ch-levels label:nth-child(5) { --n: 5; }
.g-ch-levels label:nth-child(5) b::after { background: linear-gradient(90deg, ${BAD}, ${PURPLE}); }
.g-ch-levels span { color: ${DIM}; font-size: 11px; line-height: 1.45; }
.g-ch-pick .g-row { justify-content: center; }
.g-ch-pick .g-main { min-width: 160px; }
.g-ch-help { width: min(520px, 100%); max-height: 100%; overflow-y: auto; text-align: left; padding: 22px 22px 18px; }
.g-ch-help h2 { text-align: center; }
.g-ch-help h3 { margin: 14px 0 4px; font-size: 11px; color: ${ACCENT}; letter-spacing: .12em; padding-top: 12px; border-top: 1px solid rgba(255,255,255,.06); }
.g-ch-help h2 + h3 { border-top: 0; padding-top: 0; }
.g-ch-help p { margin: 0; color: ${INK}; font-size: 12px; line-height: 1.55; }
.g-ch-help .g-row { margin-top: 18px; justify-content: center; }
@keyframes g-ch-blink { from { opacity: .25; } }
@keyframes g-ch-warn { 50% { box-shadow: 0 0 18px rgba(255,107,122,.35); } }
@media (max-width: 760px) {
  .g-ch { --ch-side: 0px; grid-template-columns: minmax(0, 520px); grid-template-rows: none; grid-template-areas: "turn" "board" "them" "you" "moves" "btns";
    row-gap: 8px; padding: 10px 8px 12px; background: rgba(4,7,10,.9); }
  .g-ch-board { justify-self: center; }
  .g-ch-pb { padding: 7px 10px; grid-template-columns: 30px minmax(0, 1fr) auto 14px; }
  .g-ch-pb::before { width: 30px; height: 30px; }
  .g-ch-turn { min-height: 0; padding: 7px 12px 7px 28px; }
  .g-ch-moves { min-height: 0; height: 30px; display: flex; align-items: center; overflow-x: auto; overflow-y: hidden; white-space: nowrap; padding: 0 4px; }
  .g-ch-moves::before { display: none; }
  .g-ch-moves span { padding: 3px; background: none !important; }
  .g-ch-btns { grid-template-columns: 1fr 1fr 1fr; }
  .g-ch-btns .g-ch-help-btn { grid-column: auto; text-decoration: none; border-color: rgba(255,255,255,.16); color: ${INK}; }
  .g-ch-levels { grid-template-columns: 1fr; gap: 6px; margin: 12px 0; }
  .g-ch-levels label { display: grid; grid-template-columns: 92px 1fr; gap: 2px 10px; padding: 9px 10px; }
  .g-ch-levels b::after { margin-top: 6px; }
  .g-ch-levels span { grid-column: 2; grid-row: 1; }
}
@media (prefers-reduced-motion: reduce) { .g-ch-turn.g-check, .g-ch-turn.g-bot::before, .g-ch-pop { animation: none; } }
` };

// How the board itself is painted; the panel's look is the stylesheet above.
const LOOK = {
  glow: '62,230,196', base: 'rgba(3,9,12,.95)', light: 'rgba(62,230,196,.16)', dark: 'rgba(8,24,28,.72)', grid: 'rgba(62,230,196,.2)',
  frame: 'rgba(62,230,196,.9)', last: 'rgba(180,156,255,.24)', coords: 'rgba(62,230,196,.8)', coordSize: 0.2, coordsOutside: true, pad: 0.06,
  you: ACCENT, them: PURPLE, youRGB: '62,230,196', themRGB: '180,156,255', check: '255,107,122', dot: 'rgba(62,230,196,.7)', scan: true,
};
const NAMES = { [C.Q]: 'Queen', [C.R]: 'Rook', [C.B]: 'Bishop', [C.N]: 'Knight', [C.P]: 'Pawn' };
// Captured pieces shown in a closed card; more than this and the rest are a count.
const SHOWN = 8;
// The usual points for each piece kind, an empty square first.
const POINTS = [0, 1, 3, 3, 5, 9, 0];
const PATHS = typeof Path2D === 'function' ? Object.fromEntries(Object.entries(SHAPES).map(([k, d]) => [k, new Path2D(d)])) : {};
const RESULT_TEXT = { checkmate: 'Checkmate', stalemate: 'Stalemate', material: 'Not enough pieces left to mate', fifty: 'Fifty moves without a capture or a pawn move', repetition: 'The same position three times' };
const HELP = [
  ['Moving', 'Click or tap one of your teal pieces: dots show where it can go, rings show what it can take. Click a dot, or drag the piece there. The arrow keys and Enter work too, and U takes a move back.'],
  ['The board', 'Letters a to h run along the bottom and numbers 1 to 8 up the side, so every square has a name like e4. The two purple squares show the last move. A red glow on a king means it is in check.'],
  ['Special moves', 'To castle, move your king two squares toward a rook; the rook jumps over. A pawn that reaches the far end becomes a queen, rook, bishop or knight: you pick. En passant: a pawn that just stepped two squares past yours can be taken as if it had stepped one.'],
  ['How it ends', 'Checkmate wins. A draw comes from stalemate (no legal move but not in check), the same position three times, fifty moves each with no capture or pawn move, or too few pieces left to mate.'],
  ['The side panel', "Your move or the bot's, the pieces each side has taken with the lead in points (pawn 1, knight and bishop 3, rook 5, queen 9), and every move so far in chess notation: N knight, B bishop, R rook, Q queen, K king, x a capture, + check, # mate."],
];
const LEVEL_KEY = 'holochess.level';
const tally = { you: 0, them: 0 };
const ease = t => 1 - Math.pow(1 - t, 3);
const savedLevel = () => { let v = null; try { v = localStorage.getItem(LEVEL_KEY); } catch (e) { v = null; } return Object.hasOwn(LEVELS, v) ? v : 'medium'; };

export function mount(body, api) {
  injectStyles(STYLE);
  const calm = reducedMotion();
  const coarse = matchMedia('(pointer: coarse)').matches;
  const canvas = h('canvas', { 'aria-label': 'Chess board. Pick a piece, then a square. Arrow keys and Enter work too.' });
  const boardBox = h('div', { class: 'g-ch-board' }, canvas);
  const turn = h('div', { class: 'g-ch-turn', 'aria-live': 'polite' });
  // Each side's card: who it is, and the pieces it has taken with its lead in points. Pressed, it opens over what is
  // below it (so nothing moves) with every piece taken, counted by kind.
  const player = (cls, name, whose) => {
    const took = h('span', { class: 'g-ch-took' }), lead = h('em'), lv = h('span', { class: 'g-ch-lv' });
    const pop = h('div', { class: 'g-ch-pop', id: `g-ch-pop-${cls}`, role: 'region', 'aria-label': `Taken by ${whose}`, hidden: true, onclick: () => expand(null, false) });
    const btn = h('button', { type: 'button', class: 'g-ch-pb', 'aria-expanded': 'false', 'aria-controls': pop.id, onclick: () => expand(side, !side.open) },
      h('span', { class: 'g-ch-who' }, h('b', { text: name }), lv), took, lead);
    const side = { el: h('div', { class: `g-ch-p ${cls}` }, btn, pop), btn, pop, took, lead, lv, whose, open: false };
    return side;
  };
  const you = player('g-you', 'You', 'you'), them = player('g-them', 'Bot', 'the bot');
  function expand(side, open) {
    for (const s of [you, them]) {
      s.open = s === side && open;
      s.pop.hidden = !s.open;
      s.btn.setAttribute('aria-expanded', String(s.open));
    }
    refresh();
    // Opened upward when the screen ends below the card, as it can on a phone.
    if (side?.open) {
      const r = side.el.getBoundingClientRect(), tall = side.pop.offsetHeight + 6;
      side.pop.classList.toggle('g-up', r.bottom + tall > innerHeight - 8 && r.top - tall > 8);
    }
  }
  // A press anywhere outside an open card closes it.
  const outside = e => { if ((you.open || them.open) && !e.target.closest?.('.g-ch-p')) expand(null, false); };
  document.addEventListener('pointerdown', outside, true);
  const moveList = h('div', { class: 'g-ch-moves', 'aria-label': 'Moves so far' });
  const undoBtn = button('Undo', () => undo());
  const resignBtn = button('Resign', () => resign());
  const helpBtn = button('How to play', () => showHelp(), 'g-ch-help-btn');
  const wrap = h('div', { class: 'g-ch' }, boardBox, turn, you.el, them.el, moveList, h('div', { class: 'g-ch-btns' }, undoBtn, resignBtn, helpBtn));
  body.append(wrap);

  let g, size = 0, sq = 0, pad = 0;
  let state, keys, log, sel = -1, targets = [], cursor = -1, anim = null, thinking = false, over = null, card = null;
  let level = savedLevel(), playing = false, promo = null, drag = null, sure = -1e9;
  let gen = 0, timers = [], raf = 0, alive = true, bot = null, asked = 0;
  const later = (fn, ms) => { const id = setTimeout(() => { timers = timers.filter(t => t !== id); fn(); }, ms); timers.push(id); };

  function layout() {
    const r = body.getBoundingClientRect(), cs = getComputedStyle(wrap), px = n => parseFloat(n) || 0;
    const narrow = r.width <= 760;
    let w = r.width - px(cs.paddingLeft) - px(cs.paddingRight), ht = r.height - px(cs.paddingTop) - px(cs.paddingBottom);
    // The board gets what the panels leave: they stack under it on a narrow screen, and sit beside and around it otherwise.
    if (narrow) { for (const c of wrap.children) if (c !== boardBox && c.offsetParent && getComputedStyle(c).position !== 'absolute') ht -= c.offsetHeight + px(cs.rowGap); }
    else { w -= px(cs.getPropertyValue('--ch-side')) + px(cs.columnGap); ht -= px(cs.getPropertyValue('--ch-around')); }
    size = Math.max(200, Math.floor(Math.min(w, ht, narrow ? 560 : 720)));
    ({ g } = fit(canvas, size, size));
    pad = Math.round(size * LOOK.pad);
    sq = (size - pad * 2) / 8;
    if (promo) placePromo();
  }

  // ---------- the bot, in a worker ----------
  const fallback = msg => think(msg.s, { level: msg.level, history: msg.history.map(p => hashOf(p)[0]) });
  function ask(msg) {
    return new Promise(resolve => {
      if (!bot) {
        try { bot = new Worker(new URL('./chessworker.js', import.meta.url), { type: 'module' }); } catch (e) { bot = null; }
        // Without workers the bot thinks on the page, slower to answer but still answering.
        if (!bot) return resolve(fallback(msg));
      }
      const id = ++asked;
      bot.onmessage = e => { if (e.data.id === id) resolve(e.data.m); };
      bot.onerror = e => { e.preventDefault(); bot?.terminate(); bot = null; resolve(fallback(msg)); };
      bot.postMessage({ id, ...msg });
    });
  }
  // An answer nobody wants any more is stopped mid-thought, so it never holds up the next one.
  function cancel() {
    gen++; timers.forEach(clearTimeout); timers = [];
    if (bot && thinking) { bot.terminate(); bot = null; }
    thinking = false; promo?.el.remove(); promo = null; drag = null; sure = -1e9;
  }

  function reset() {
    cancel();
    state = C.newGame(); keys = [C.positionKey(state)]; log = [];
    for (const s of [you, them]) { s.open = false; s.pop.hidden = true; s.btn.setAttribute('aria-expanded', 'false'); }
    sel = -1; targets = []; anim = null; over = null;
    card?.remove(); card = null;
    api.score(tally.you, tally.them);
    refresh();
  }

  function pickLevel() {
    reset();
    playing = false;
    const rows = LEVEL_IDS.map(id => h('label', {}, h('input', { type: 'radio', name: 'g-ch-lv', value: id, checked: id === level }), h('b', { text: LEVELS[id].name }), h('span', { text: LEVELS[id].line })));
    const go = () => {
      level = card.querySelector('input:checked')?.value || level;
      try { localStorage.setItem(LEVEL_KEY, level); } catch (e) { /* remembered for this visit only */ }
      card.remove(); card = null; playing = true; refresh();
    };
    card = h('div', { class: 'g-card-wrap' }, h('div', { class: 'g-card g-ch-pick', role: 'dialog', 'aria-label': 'Pick a level' },
      h('h2', { text: 'PICK A LEVEL' }), h('div', { class: 'g-ch-levels' }, rows),
      h('div', { class: 'g-row' }, button('Play', go, 'g-main'), button('How to play', () => showHelp()))));
    wrap.append(card);
    card.querySelector('.g-main').focus({ preventScroll: true });
    refresh();
  }

  function showHelp() {
    const back = h('div', { class: 'g-card-wrap', style: 'z-index: 4' });
    back.append(h('div', { class: 'g-card g-ch-help', role: 'dialog', 'aria-label': 'How to play' },
      h('h2', { text: 'HOW TO PLAY' }), HELP.flatMap(([t, p]) => [h('h3', { text: t.toUpperCase() }), h('p', { text: p })]),
      h('div', { class: 'g-row' }, button('Back to the game', closeHelp, 'g-main'))));
    wrap.append(back);
    back.querySelector('.g-main').focus({ preventScroll: true });
  }

  function closeHelp() {
    const open = wrap.querySelector('.g-ch-help');
    if (!open) return false;
    open.parentElement.remove();
    (card?.querySelector('.g-main') || body.closest('.g-overlay')).focus({ preventScroll: true });
    return true;
  }

  const xy = i => ({ x: pad + C.fileOf(i) * sq, y: pad + (7 - C.rankOf(i)) * sq });
  const squareAt = (px, py) => {
    const f = Math.floor((px - pad) / sq), r = 7 - Math.floor((py - pad) / sq);
    return f >= 0 && f < 8 && r >= 0 && r < 8 ? r * 8 + f : -1;
  };
  const yourMove = () => playing && !over && !thinking && !promo && !card && state.turn === 1 && !wrap.querySelector('.g-ch-help');

  function play(m) {
    const prev = state;
    const san = C.toSAN(state, m);
    state = C.makeMove(state, m);
    keys.push(C.positionKey(state));
    log.push({ m, san, prev });
    anim = { m, t: 0, dur: calm ? 0.01 : 0.2 };
    sel = -1; targets = [];
    const s = C.status(state, keys);
    if (s.over) over = s;
    refresh();
    return s;
  }

  function playerMove(m) {
    const s = play(m);
    if (s.over) return later(finish, 450);
    thinking = true;
    refresh();
    const mine = gen, t0 = performance.now();
    // The positions since the last capture or pawn move, oldest first: with them the bot steers into or away from a repeat.
    const history = state.half ? log.slice(-state.half).map(l => l.prev) : [];
    ask({ s: state, level, history }).then(r => {
      if (mine !== gen || !r) return;
      // A quick answer still waits for my move to land, so the reply never snaps in on top of it.
      later(() => {
        if (mine !== gen) return;
        thinking = false;
        const reply = C.legalMoves(state).find(x => x.from === r.from && x.to === r.to && x.promo === r.promo);
        if (!reply) return refresh();
        const s2 = play(reply);
        if (s2.over) later(finish, 500);
      }, Math.max(0, 380 - (performance.now() - t0)));
    });
  }

  function choose(i) {
    sel = i;
    targets = i >= 0 ? C.legalMoves(state).filter(t => t.from === i) : [];
  }
  // The selected piece to square i: played, or the promotion choice opened. False when it cannot go there.
  function tryMove(i) {
    const to = targets.filter(t => t.to === i);
    if (!to.length) return false;
    if (to.length > 1) openPromo(to);
    else playerMove(to[0]);
    return true;
  }
  function press(i) {
    if (!yourMove()) return;
    if (sel >= 0 && i !== sel && tryMove(i)) return;
    choose(i >= 0 && state.b[i] > 0 && sel !== i ? i : -1);
  }

  // ---------- the promotion choice ----------
  function openPromo(moves) {
    // The choice opens under the finger that asked for it; the click a touch screen sends after that tap is not a pick.
    let pressed = false;
    const el = h('div', { class: 'g-ch-promo', role: 'dialog', 'aria-label': 'Promote to', onpointerdown: () => { pressed = true; } },
      [C.Q, C.R, C.B, C.N].map(t => h('button', { type: 'button', 'aria-label': NAMES[t], title: NAMES[t],
        onclick: e => { if (e.detail && !pressed) return; promo?.el.remove(); promo = null; playerMove(moves.find(x => x.promo === t)); } }, icon(t, LOOK.you, 0.3))));
    promo = { el, to: moves[0].to };
    boardBox.append(el);
    placePromo();
    el.querySelector('button').focus({ preventScroll: true });
  }
  function placePromo() {
    const { x, y } = xy(promo.to);
    Object.assign(promo.el.style, { left: x + 'px', top: y + 'px', width: sq + 'px' });
    for (const b of promo.el.children) b.style.height = sq + 'px';
  }

  function undo() {
    if (!log.length || card) return;
    cancel();
    over = null; anim = null; sel = -1; targets = [];
    // Back to the last position where it was your move.
    do { const last = log.pop(); keys.pop(); state = last.prev; } while (log.length && state.turn !== 1);
    refresh();
  }

  function resign() {
    if (over || card || !playing) return;
    // The first press asks; a second within three seconds resigns.
    if (performance.now() - sure > 3000) { sure = performance.now(); refresh(); later(refresh, 3050); return; }
    cancel();
    over = { over: true, result: 'resign', winner: -1 };
    finish();
  }

  function finish() {
    if (card || !over) return;
    const won = over.winner === 1, lost = over.winner === -1;
    if (won) tally.you++;
    if (lost) tally.them++;
    api.score(tally.you, tally.them);
    // Only a win from Medium up counts for the achievement.
    if (won && LEVELS[level].counts) api.emit('win', { level });
    if (lost) api.emit('lose', { level });
    const moves = Math.ceil(log.length / 2);
    const text = over.result === 'resign' ? 'You resigned. The bot takes this one.'
      : over.result === 'checkmate' ? `Checkmate in ${moves} move${moves === 1 ? '' : 's'}, on ${LEVELS[level].name}.${won && !LEVELS[level].counts ? ' Win on Medium or harder for the achievement.' : ''}`
        : `${RESULT_TEXT[over.result]}. It is a draw.`;
    card = endCard(wrap, { title: won ? 'YOU WIN' : lost ? 'YOU LOSE' : 'DRAW', good: !lost, text, again: pickLevel, close: api.close });
    refresh();
  }

  function refresh() {
    const check = C.inCheck(state);
    const botTurn = playing && !over && (thinking || state.turn !== 1);
    turn.classList.toggle('g-bot', botTurn);
    turn.classList.toggle('g-check', playing && !over && !botTurn && check);
    let main, sub = '';
    if (!playing) main = 'Pick a level to start';
    else if (over) main = over.result === 'checkmate' ? 'Checkmate' : over.result === 'resign' ? 'Resigned' : 'Draw';
    else if (botTurn) main = 'Bot is thinking';
    else main = check ? 'Check! Your move' : 'Your move';
    const lastBot = [...log].reverse().find(l => l.m.piece < 0);
    if (playing && !over && lastBot && state.turn === 1) sub = `Bot played ${lastBot.san}`;
    else if (playing && !log.length) sub = `${coarse ? 'Tap' : 'Click'} a piece to see its moves.`;
    turn.replaceChildren(main, sub ? h('small', { text: sub }) : '');
    them.lv.textContent = playing ? LEVELS[level].name : '';
    const took = side => log.filter(l => (l.m.piece > 0) === (side > 0) && l.m.cap).map(l => Math.abs(l.m.cap)).sort((a, b) => b - a);
    // Counted from the board in the usual points, so a promoted pawn counts as the piece it became.
    const lead = state.b.reduce((a, p) => a + Math.sign(p) * POINTS[Math.abs(p)], 0);
    const leadText = lead > 0 ? `You lead by ${lead}.` : lead < 0 ? `The bot leads by ${-lead}.` : 'Level on material.';
    for (const [s, list, col] of [[you, took(1), LOOK.them], [them, took(-1), LOOK.you]]) {
      const shown = list.length > SHOWN ? list.slice(0, SHOWN - 1) : list;
      s.took.replaceChildren(...shown.map(t => icon(t, col)), list.length > shown.length ? h('span', { class: 'g-ch-more', text: `+${list.length - shown.length}` }) : '');
      s.btn.setAttribute('aria-label', `${s === you ? 'You' : 'Bot'}: ${list.length ? `took ${list.length} piece${list.length === 1 ? '' : 's'}` : 'nothing taken yet'}. Show what was taken.`);
      if (!s.open) continue;
      const kinds = [C.Q, C.R, C.B, C.N, C.P].map(t => [t, list.filter(x => x === t).length]).filter(([, n]) => n);
      const points = list.reduce((a, t) => a + POINTS[t], 0);
      s.pop.replaceChildren(h('h3', { text: `TAKEN BY ${s.whose.toUpperCase()}` }),
        kinds.length ? h('ul', {}, kinds.map(([t, n]) => h('li', {}, icon(t, col), `${n > 1 ? n + ' ' : ''}${NAMES[t]}${n > 1 ? 's' : ''}`)))
          : h('p', { text: 'Nothing yet.', style: 'margin: 0; padding: 0; border: 0' }),
        h('p', { text: `${list.length} piece${list.length === 1 ? '' : 's'}, worth ${points} point${points === 1 ? '' : 's'}. ${leadText}` }));
    }
    you.lead.textContent = lead > 0 ? `+${lead}` : '';
    them.lead.textContent = lead < 0 ? `+${-lead}` : '';
    you.el.classList.toggle('g-on', playing && !over && !botTurn);
    them.el.classList.toggle('g-on', botTurn);
    const rows = [];
    for (let i = 0; i < log.length; i += 2) rows.push(h('span', { class: 'g-n', text: `${i / 2 + 1}.` }), h('span', { text: log[i].san }), h('span', { class: 'g-b', text: log[i + 1]?.san || '' }));
    rows[log.length % 2 ? rows.length - 2 : rows.length - 1]?.classList.add('g-last');
    moveList.replaceChildren(...rows);
    moveList.scrollTop = moveList.scrollHeight;
    moveList.scrollLeft = moveList.scrollWidth;
    undoBtn.disabled = !log.length || !!card;
    resignBtn.disabled = !!over || !playing;
    resignBtn.textContent = !over && performance.now() - sure < 3000 ? 'Really resign?' : 'Resign';
  }

  function icon(t, col, fill = 0.25) {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 100 100');
    s.setAttribute('aria-hidden', 'true');
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', SHAPES[t]);
    p.setAttribute('fill', col); p.setAttribute('fill-opacity', String(fill)); p.setAttribute('stroke', col); p.setAttribute('stroke-width', '5'); p.setAttribute('stroke-linejoin', 'round');
    s.style.filter = `drop-shadow(0 0 3px ${col})`;
    s.append(p);
    return s;
  }

  // ---------- drawing ----------
  let sweep = 0, scan = null;
  function draw(time) {
    if (!g) return;
    g.clearRect(0, 0, size, size);
    // From the middle on: one that begins at a circle is slow to its first showing (test/opens.js).
    const glow = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size * 0.7);
    glow.addColorStop(0, `rgba(${LOOK.glow},.10)`); glow.addColorStop(1 / 7, `rgba(${LOOK.glow},.10)`); glow.addColorStop(1, `rgba(${LOOK.glow},0)`);
    g.fillStyle = glow; g.fillRect(0, 0, size, size);
    g.fillStyle = LOOK.base; g.fillRect(pad, pad, sq * 8, sq * 8);
    for (let i = 0; i < 64; i++) {
      const { x, y } = xy(i);
      g.fillStyle = (C.fileOf(i) + C.rankOf(i)) % 2 === 1 ? LOOK.light : LOOK.dark;
      g.fillRect(x, y, sq, sq);
    }
    const lastMove = log[log.length - 1]?.m;
    if (lastMove) for (const i of [lastMove.from, lastMove.to]) { const { x, y } = xy(i); g.fillStyle = LOOK.last; g.fillRect(x, y, sq, sq); }
    g.strokeStyle = LOOK.grid; g.lineWidth = 1;
    g.beginPath();
    for (let k = 1; k < 8; k++) { const v = pad + k * sq; g.moveTo(v, pad); g.lineTo(v, size - pad); g.moveTo(pad, v); g.lineTo(size - pad, v); }
    g.stroke();
    g.save(); g.shadowColor = LOOK.you; g.shadowBlur = 14; g.strokeStyle = LOOK.frame; g.lineWidth = 2;
    g.strokeRect(pad - 1, pad - 1, sq * 8 + 2, sq * 8 + 2); g.restore();
    coords();
    if (C.inCheck(state)) {
      const k = state.kings[state.turn > 0 ? 0 : 1], { x, y } = xy(k);
      const rg = g.createRadialGradient(x + sq / 2, y + sq / 2, 0, x + sq / 2, y + sq / 2, sq * 0.7);
      rg.addColorStop(0, `rgba(${LOOK.check},.65)`); rg.addColorStop(1, `rgba(${LOOK.check},0)`);
      g.fillStyle = rg; g.fillRect(x - sq * 0.2, y - sq * 0.2, sq * 1.4, sq * 1.4);
    }
    if (sel >= 0) { const { x, y } = xy(sel); g.save(); g.strokeStyle = LOOK.you; g.shadowColor = LOOK.you; g.shadowBlur = 12; g.lineWidth = 2; g.strokeRect(x + 2, y + 2, sq - 4, sq - 4); g.restore(); }
    for (const m of targets) {
      if (m.promo && m.promo !== C.Q) continue;
      const { x, y } = xy(m.to);
      g.save(); g.fillStyle = LOOK.dot; g.strokeStyle = LOOK.dot; g.shadowColor = LOOK.you; g.shadowBlur = 8;
      if (m.cap) { g.lineWidth = Math.max(2, sq * 0.06); g.beginPath(); g.arc(x + sq / 2, y + sq / 2, sq * 0.43, 0, 7); g.stroke(); }
      else { g.beginPath(); g.arc(x + sq / 2, y + sq / 2, sq * 0.13, 0, 7); g.fill(); }
      g.restore();
    }
    if (cursor >= 0) { const { x, y } = xy(cursor); g.save(); g.setLineDash([5, 4]); g.strokeStyle = INK; g.lineWidth = 1.5; g.strokeRect(x + 3, y + 3, sq - 6, sq - 6); g.restore(); }
    // Pieces, with the moving or dragged one drawn last so it passes over the others.
    const moving = anim ? anim.m : null, u = anim ? ease(Math.min(1, anim.t / anim.dur)) : 1;
    const rookMove = moving && (moving.flag === 3 || moving.flag === 4) ? (moving.flag === 3 ? [moving.to + 1, moving.to - 1] : [moving.to - 2, moving.to + 1]) : null;
    const held = drag && drag.moved ? drag.from : -1;
    for (let i = 0; i < 64; i++) {
      const p = state.b[i];
      if (!p || i === held) continue;
      if (moving && (i === moving.to || (rookMove && i === rookMove[1]))) continue;
      piece(p, xy(i), time, i);
    }
    if (moving) {
      const a = xy(moving.from), b = xy(moving.to);
      if (rookMove) { const ra = xy(rookMove[0]), rb = xy(rookMove[1]); piece(state.b[rookMove[1]], { x: ra.x + (rb.x - ra.x) * u, y: ra.y + (rb.y - ra.y) * u }, time, rookMove[1]); }
      piece(state.b[moving.to], { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u }, time, moving.to, 1 + 0.08 * Math.sin(u * Math.PI));
    }
    if (held >= 0) piece(state.b[held], { x: drag.x - sq / 2, y: drag.y - sq / 2 }, time, held, 1.12);
    // Scanlines and a slow bright sweep sell the hologram.
    if (LOOK.scan) {
      if (!scan || scan.width !== canvas.width) scan = scanlines();
      g.drawImage(scan, 0, 0, size, size);
    }
    if (!calm) {
      sweep = (time / 5200) % 1;
      const sy = -size * 0.2 + sweep * size * 1.4;
      const band = g.createLinearGradient(0, sy - 30, 0, sy + 30);
      band.addColorStop(0, `rgba(${LOOK.glow},0)`); band.addColorStop(0.5, `rgba(${LOOK.glow},.07)`); band.addColorStop(1, `rgba(${LOOK.glow},0)`);
      const y0 = Math.max(pad, sy - 30), y1 = Math.min(pad + sq * 8, sy + 30);
      if (y1 > y0) { g.fillStyle = band; g.fillRect(pad, y0, sq * 8, y1 - y0); }
    }
  }

  function coords() {
    g.font = `400 ${Math.max(8, sq * LOOK.coordSize)}px ${MONO}`; g.fillStyle = LOOK.coords;
    if (LOOK.coordsOutside) {
      g.textAlign = 'center'; g.textBaseline = 'middle';
      for (let f = 0; f < 8; f++) g.fillText('abcdefgh'[f], pad + (f + 0.5) * sq, size - pad / 2);
      for (let r = 0; r < 8; r++) g.fillText(String(8 - r), pad / 2, pad + (r + 0.5) * sq);
      return;
    }
    g.textBaseline = 'alphabetic'; g.textAlign = 'left';
    for (let f = 0; f < 8; f++) g.fillText('abcdefgh'[f], pad + f * sq + sq * 0.06, size - pad - sq * 0.06);
    g.textBaseline = 'top'; g.textAlign = 'right';
    for (let r = 0; r < 8; r++) g.fillText(String(8 - r), pad + 8 * sq - sq * 0.06, pad + r * sq + sq * 0.05);
  }

  function scanlines() {
    const c = document.createElement('canvas');
    const { g: s } = fit(c, size, size);
    s.fillStyle = 'rgba(0,0,0,.16)';
    for (let y = 0; y < size; y += 3) s.fillRect(0, y, size, 1);
    return c;
  }

  function piece(p, { x, y }, time, i, scale = 1) {
    const path = PATHS[Math.abs(p)];
    if (!path) return;
    const mine = p > 0, col = mine ? LOOK.you : LOOK.them, rgb = mine ? LOOK.youRGB : LOOK.themRGB;
    const flicker = calm ? 1 : 0.92 + 0.08 * Math.sin(time / 170 + i * 1.7) * Math.sin(time / 530 + i);
    const k = (sq / 100) * 0.86 * scale;
    g.save();
    g.translate(x + sq / 2, y + sq / 2);
    g.fillStyle = `rgba(${rgb},.12)`;
    g.beginPath(); g.ellipse(0, sq * 0.33, sq * 0.3, sq * 0.07, 0, 0, 7); g.fill();
    g.scale(k, k);
    g.translate(-50, -52);
    g.globalAlpha = flicker;
    const grad = g.createLinearGradient(0, 10, 0, 86);
    grad.addColorStop(0, `rgba(${rgb},.42)`); grad.addColorStop(1, `rgba(${rgb},.10)`);
    g.fillStyle = grad; g.fill(path);
    g.shadowColor = col; g.shadowBlur = 10;
    g.strokeStyle = col; g.lineWidth = 3.2; g.lineJoin = 'round'; g.lineCap = 'round';
    g.stroke(path);
    g.restore();
  }

  // ---------- input: click a piece then a square, or drag it ----------
  const local = e => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  canvas.addEventListener('pointerdown', e => {
    const [px, py] = local(e), i = squareAt(px, py);
    cursor = -1;
    if (promo) { promo.el.remove(); promo = null; return; }
    if (!yourMove()) return;
    if (sel >= 0 && i !== sel && tryMove(i)) return;
    if (i >= 0 && state.b[i] > 0) {
      const was = sel === i;
      choose(i);
      drag = { from: i, x: px, y: py, x0: px, y0: py, moved: false, was };
      canvas.setPointerCapture(e.pointerId);
    } else choose(-1);
  });
  canvas.addEventListener('pointermove', e => {
    if (!drag) return;
    [drag.x, drag.y] = local(e);
    if (!drag.moved && Math.hypot(drag.x - drag.x0, drag.y - drag.y0) > Math.max(6, sq * 0.15)) drag.moved = true;
  });
  canvas.addEventListener('pointerup', e => {
    if (!drag) return;
    const d = drag;
    drag = null;
    if (d.moved) { const i = squareAt(...local(e)); if (i !== d.from && yourMove()) tryMove(i); }
    else if (d.was) choose(-1);
  });
  canvas.addEventListener('pointercancel', () => { drag = null; });

  function key(e) {
    if (card || promo || e.target.closest?.('button, input')) return;
    const dirs = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
    if (dirs[e.key]) {
      e.preventDefault();
      // The first press only shows the cursor, on the selected piece or on e2.
      if (cursor < 0) { cursor = sel >= 0 ? sel : 12; return; }
      const f = Math.max(0, Math.min(7, C.fileOf(cursor) + dirs[e.key][0])), r = Math.max(0, Math.min(7, C.rankOf(cursor) + dirs[e.key][1]));
      cursor = r * 8 + f;
    } else if ((e.key === 'Enter' || e.key === ' ') && cursor >= 0) { e.preventDefault(); press(cursor); }
    else if (e.key === 'u' || e.key === 'U') undo();
  }

  const ro = new ResizeObserver(() => { layout(); scan = null; });
  ro.observe(body);
  layout();
  pickLevel();
  let last = 0;
  const frame = time => {
    if (!alive) return;
    const dt = last ? Math.min(0.05, (time - last) / 1000) : 0;
    last = time;
    if (anim) { anim.t += dt; if (anim.t >= anim.dur) anim = null; }
    draw(time);
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);

  return {
    key, back: closeHelp,
    destroy() { alive = false; cancel(); bot?.terminate(); bot = null; cancelAnimationFrame(raf); ro.disconnect(); document.removeEventListener('pointerdown', outside, true); },
  };
}
