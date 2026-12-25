// Backgammon on the balcony's own table: a walnut and bone board in 3D, the room around it, against a bot at
// three levels. You play ivory from the near side, moving round to your home by the tray; you roll from the cup, the
// bot tosses its dice in. Wins on Normal and Hard count for the achievement, unless a hint was used.
import * as B from './pure/backgammon.js';
import { LEVELS, counts, botPlay, makeNet, hint as bestRest } from './pure/bgbot.js';
import { quickThrow, sameThrow } from './pure/bgdice.js';
import { HOLD } from './pure/bgcup.js';
import { diceWorld, diceArea } from './pure/bglayout.js';
import { makeView } from './bgview.js';
import { makeHelper } from './bghelper.js';
import { makeKeep } from './pure/bgkeep.js';
import { startCard, helpCard, CARDS } from './bgcards.js';
import { h, button, injectStyles, ACCENT, DIM, INK, PURPLE, BAD, reducedMotion } from './ui.js';
import { spare } from '../pure/slices.js';
import { still } from '../pure/pen.js';

const COUNT = ['No moves left', 'One move left', 'Two moves left', 'Three moves left', 'Four moves left'];
const KIND = { 1: 'SINGLE GAME, 1 POINT', 2: 'GAMMON, 2 POINTS', 3: 'BACKGAMMON, 3 POINTS' };
const LEVEL_KEY = 'backgammon.level';
const tally = { you: 0, them: 0 };
const savedLevel = () => { let v = null; try { v = localStorage.getItem(LEVEL_KEY); } catch (e) { v = null; } return Object.hasOwn(LEVELS, v) ? v : 'normal'; };
const rolled = ([a, b]) => (a === b ? `double ${a}` : `${Math.max(a, b)} and ${Math.min(a, b)}`);

const STYLE = { id: 'backgammon', css: `${CARDS}
.g-bgx-c { position: fixed; inset: 0; z-index: 0; touch-action: none; }
/* Edges in the brass of the table's own bands. */
.g-bgx { --brass: 214,174,104; }
.g-bgx, .g-bgx-nums { transition: opacity .35s; } .g-bgx.g-wait, .g-bgx-nums.g-wait { opacity: 0; visibility: hidden; } .g-wait .g-card { animation: none; }
.g-bgx { position: absolute; inset: 0; z-index: 1; pointer-events: none; display: flex; flex-direction: column; justify-content: space-between; padding: 12px 16px 14px; }
.g-bgx-top { display: grid; grid-template-columns: minmax(0, 330px) minmax(max-content, 1fr) minmax(0, 330px); grid-template-areas: "you turn bot"; gap: 12px; align-items: start; }
.g-bgx-top > *, .g-bgx-bottom > *, .g-bgx-tab, .g-bgx-drawer, .g-bgx .g-card-wrap { pointer-events: auto; }
.g-bgx-turn { grid-area: turn; justify-self: center; display: flex; flex-direction: column; justify-content: center; min-height: 50px; max-width: 100%;
  padding: 7px 16px 7px 30px; position: relative; border-radius: 12px; border: 1px solid rgba(62,230,196,.35); background: rgba(8,16,18,.86);
  color: ${ACCENT}; font-weight: 700; font-size: 13px; text-align: left; box-shadow: 0 6px 20px rgba(0,0,0,.35); }
.g-bgx-turn::before { content: ''; position: absolute; left: 12px; top: 50%; width: 8px; height: 8px; margin-top: -4px; border-radius: 50%; background: currentColor; box-shadow: 0 0 8px currentColor; }
/* Nothing behind a card repeats it: these two are back when it goes, in the space kept for them. */
.g-bgx-turn, .g-bgx-dock { transition: opacity .25s; } .g-covered :is(.g-bgx-turn, .g-bgx-dock) { visibility: hidden; opacity: 0; }
.g-bgx-turn.g-bot { border-color: rgba(180,156,255,.4); background: rgba(16,12,26,.86); color: ${PURPLE}; }
.g-bgx-turn.g-bot::before { animation: g-bgx-blink .7s infinite alternate; }
.g-bgx-turn small { display: block; font-weight: 400; color: ${DIM}; font-size: 11px; margin-top: 2px; }
.g-bgx-p { position: relative; }
.g-bgx-p.g-you { grid-area: you; --c: 62,230,196; } .g-bgx-p.g-them { grid-area: bot; --c: 180,156,255; }
.g-bgx-pb { width: 100%; display: grid; grid-template-columns: 46px minmax(0, 1fr) auto 12px; grid-template-rows: auto auto; column-gap: 10px; row-gap: 6px;
  align-items: center; padding: 10px 12px; text-align: left; font: inherit; color: inherit; cursor: pointer; border-radius: 12px;
  border: 1px solid rgba(var(--brass),.34); background: rgba(8,12,18,.86); box-shadow: 0 6px 20px rgba(0,0,0,.35); transition: border-color .2s, box-shadow .2s; }
.g-bgx-pb::after { content: ''; grid-column: 4; grid-row: 1 / span 2; width: 7px; height: 7px; border-right: 2px solid ${DIM}; border-bottom: 2px solid ${DIM};
  transform: rotate(45deg) translateY(-2px); transition: transform .2s; }
.g-bgx-pb[aria-expanded="true"]::after { transform: rotate(225deg) translateY(-2px); }
.g-bgx-pb:focus-visible { outline: 2px solid rgb(var(--c)); outline-offset: 2px; }
.g-bgx-p.g-on .g-bgx-pb { border-color: rgba(var(--c),.8); box-shadow: 0 0 22px rgba(var(--c),.2); }
.g-bgx-p.g-on .g-bgx-pb:not(:focus-visible) { outline: 1px solid rgba(var(--c),.35); outline-offset: -2px; }
.g-bgx-ck { grid-row: 1 / span 2; width: 46px; height: 46px; }
.g-bgx-who { grid-column: 2; display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 8px; min-width: 0; }
.g-bgx-who b { color: rgb(var(--c)); font-size: 14px; letter-spacing: .06em; }
.g-bgx-lv:not(:empty) { font-size: 10px; letter-spacing: .1em; text-transform: uppercase; color: ${INK}; padding: 1px 7px; border-radius: 99px; border: 1px solid rgba(var(--c),.4); }
.g-bgx-who:has(.g-bgx-tag:not(:empty)) .g-bgx-lv { display: none; }
.g-bgx-tag:not(:empty) { font-size: 10px; white-space: nowrap; color: ${BAD}; padding: 1px 6px; border-radius: 99px; border: 1px solid rgba(255,107,122,.5); }
.g-bgx-pb em { grid-column: 3; grid-row: 1; font-style: normal; font-weight: 700; font-size: 15px; color: rgb(var(--c)); text-align: right; white-space: nowrap; }
.g-bgx-pb em small { display: block; font-weight: 400; font-size: 10px; color: ${DIM}; letter-spacing: .1em; }
.g-bgx-pb em i { font-style: normal; font-size: 12px; margin-right: 6px; color: ${INK}; padding: 1px 6px; border-radius: 99px; background: rgba(var(--c),.18); }
.g-bgx-pb em i:empty { display: none; }
.g-bgx-off { grid-column: 2 / span 2; grid-row: 2; display: grid; grid-template-columns: repeat(15, 1fr); gap: 2px; height: 6px; }
.g-bgx-off i { border-radius: 1px; background: rgba(255,255,255,.1); }
.g-bgx-off i.g-f { background: rgb(var(--c)); box-shadow: 0 0 6px rgba(var(--c),.5); }
.g-bgx-pop { position: absolute; z-index: 3; left: 0; right: 0; top: calc(100% + 6px); padding: 12px 14px; border-radius: 10px; background: rgb(11,15,21);
  border: 1px solid rgba(var(--c),.55); box-shadow: 0 14px 34px rgba(0,0,0,.6); font-size: 12px; color: ${INK}; animation: g-fade .15s ease-out; }
.g-bgx-pop[hidden] { display: none; }
.g-bgx-pop h3 { margin: 0 0 8px; font-size: 10px; letter-spacing: .16em; color: rgb(var(--c)); }
.g-bgx-pop dl { margin: 0; display: grid; grid-template-columns: auto 1fr; gap: 4px 12px; }
.g-bgx-pop dt { color: ${DIM}; } .g-bgx-pop dd { margin: 0; }
.g-bgx-pop p { margin: 10px 0 0; padding-top: 8px; border-top: 1px solid rgba(255,255,255,.08); color: ${DIM}; }
.g-bgx-bottom { display: flex; flex-direction: column; align-items: center; gap: 8px; }
/* What to do next keeps its room whether it says anything or not, so the board never has to move for it. */
.g-bgx-say { width: 100%; min-height: 32px; display: flex; align-items: flex-end; justify-content: center; }
.g-bgx-chip { position: relative; max-width: 100%; min-height: 30px; padding: 6px 14px 6px 28px; border-radius: 99px; font-size: 12px; color: ${INK};
  background: rgba(8,12,18,.88); border: 1px solid rgba(62,230,196,.45); box-shadow: 0 6px 20px rgba(0,0,0,.5); text-align: center; }
.g-bgx-chip::before { content: ''; position: absolute; left: 12px; top: 50%; width: 7px; height: 7px; margin-top: -3.5px; border-radius: 50%; background: ${ACCENT}; box-shadow: 0 0 8px ${ACCENT}; }
.g-bgx-chip:empty { visibility: hidden; }
.g-bgx-chip.g-hint { border-color: rgba(180,156,255,.6); } .g-bgx-chip.g-hint::before { background: ${PURPLE}; box-shadow: 0 0 8px ${PURPLE}; }
.g-bgx-dock { display: flex; align-items: center; gap: 10px; height: 62px; padding: 0 10px; border-radius: 14px; max-width: 100%;
  background: rgba(8,12,18,.9); border: 1px solid rgba(var(--brass),.34); box-shadow: 0 10px 30px rgba(0,0,0,.45); }
.g-bgx-dice { display: flex; align-items: center; gap: 8px; min-width: 196px; }
.g-bgx-dl { min-width: 0; font-size: 11px; color: ${DIM}; white-space: nowrap; }
.g-bgx-dl b { display: block; color: ${INK}; font-size: 13px; }
.g-bgx-sep { width: 1px; align-self: stretch; margin: 12px 0; background: rgba(var(--brass),.3); }
.g-bgx-dock .g-btn { min-width: 70px; }
.g-bgx-dock .g-btn kbd { font: inherit; font-size: 10px; opacity: .6; margin-left: 6px; padding: 0 4px; border-radius: 4px; border: 1px solid currentColor; }
.g-bgx-dock .g-quiet { border-color: transparent; background: transparent; color: ${DIM}; min-width: 0; padding: 8px 8px; }
.g-bgx-dock .g-btn.g-sure { border-color: ${BAD}; color: ${BAD}; }
.g-bgx-die { flex: none; width: 34px; height: 34px; border-radius: 7px; background: #efe7d5 var(--face) 0 0 / 100% 100%; box-shadow: 0 3px 8px rgba(0,0,0,.5);
  display: grid; grid-template: repeat(3, 1fr) / repeat(3, 1fr); padding: 6px; position: relative; transition: opacity .2s; }
.g-bgx-die.g-blank { background: rgba(255,255,255,.05); border: 1px solid rgba(255,255,255,.12); padding: 5px; box-shadow: none; }
.g-bgx-die i { width: 6px; height: 6px; border-radius: 50%; background: #17110d; place-self: center; visibility: hidden; }
.g-bgx-die.g-used { opacity: .3; }
.g-bgx-die.g-used::after { content: ''; position: absolute; left: -3px; right: -3px; top: 50%; height: 2px; background: ${DIM}; transform: rotate(-35deg); }
.g-bgx-die.g-two { box-shadow: 0 3px 8px rgba(0,0,0,.5), 3px 3px 0 -1px #cfc3a6; }
${[[1, [5]], [2, [3, 7]], [3, [3, 5, 7]], [4, [1, 3, 7, 9]], [5, [1, 3, 5, 7, 9]], [6, [1, 3, 4, 6, 7, 9]]].map(([v, ks]) => ks.map(k => `.g-bgx-die[data-v="${v}"] i:nth-child(${k})`).join(', ') + ' { visibility: visible; }').join('\n')}
.g-bgx-tab { position: absolute; right: 0; top: 50%; transform: translateY(-50%); writing-mode: vertical-rl; padding: 14px 7px; font: inherit; font-size: 10px; letter-spacing: .22em;
  color: ${DIM}; background: rgba(8,12,18,.88); border: 1px solid rgba(var(--brass),.34); border-right: 0; border-radius: 8px 0 0 8px; cursor: pointer; }
.g-bgx-tab[aria-expanded="true"] { color: ${ACCENT}; border-color: rgba(62,230,196,.5); }
.g-bgx-tab:focus-visible { outline: 2px solid ${ACCENT}; outline-offset: 2px; }
.g-bgx-drawer { position: absolute; right: 30px; top: 50%; transform: translateY(-50%); width: min(340px, calc(100% - 46px)); max-height: 56%; display: flex; flex-direction: column;
  border-radius: 12px; background: rgba(8,12,18,.95); border: 1px solid rgba(var(--brass),.34); box-shadow: 0 14px 34px rgba(0,0,0,.6); animation: g-fade .15s ease-out; }
.g-bgx-drawer[hidden] { display: none; }
.g-bgx-drawer h3 { margin: 0; padding: 9px 12px; font-size: 10px; letter-spacing: .18em; color: ${DIM}; border-bottom: 1px solid rgba(var(--brass),.2); }
.g-bgx-drawer ol { margin: 0; padding: 4px 0; list-style: none; overflow-y: auto; font-size: 12px; }
.g-bgx-drawer li { padding: 4px 12px; color: ${INK}; }
.g-bgx-drawer li.g-b { color: ${PURPLE}; } .g-bgx-drawer li.g-o { color: ${DIM}; }
.g-bgx-drawer li.g-last { background: rgba(62,230,196,.1); }
@media (hover: hover) { .g-bgx-tab:hover { color: ${ACCENT}; } }
.g-bgx-nums span { position: fixed; z-index: 0; transform: translate(-50%, -50%); font-size: 10px; color: rgba(240,232,214,.62); text-shadow: 0 1px 3px #000, 0 0 6px #000; pointer-events: none; }
.g-bgx-end { width: min(400px, 100%); } .g-bgx-end .g-row { justify-content: center; }
.g-bgx-end .g-kind { display: inline-block; margin-bottom: 10px; padding: 3px 10px; border-radius: 99px; font-size: 11px; letter-spacing: .12em; color: #05070b; background: ${ACCENT}; font-weight: 700; }
.g-bgx-end.g-bad .g-kind { background: ${BAD}; }
.g-bgx-end .g-stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin: 0 0 16px; }
.g-bgx-end .g-stats div { padding: 8px 6px; border-radius: 8px; border: 1px solid rgba(255,255,255,.08); background: rgba(255,255,255,.02); }
.g-bgx-end .g-stats b { display: block; font-size: 16px; color: ${INK}; }
.g-bgx-end .g-stats small { font-size: 10px; color: ${DIM}; letter-spacing: .06em; }
@keyframes g-bgx-blink { from { opacity: .25; } }
@media (max-width: 640px) {
  .g-bgx { padding: 8px 8px 10px; }
  /* Rows of one height whatever they say, so the board below never has to move for them. */
  .g-bgx-top { grid-template: "turn turn" 44px "you bot" 68px / minmax(0, 1fr) minmax(0, 1fr); gap: 8px; align-items: stretch; }
  .g-bgx-turn { justify-self: stretch; min-height: 0; margin-right: 66px; padding: 0 12px 0 28px; }
  .g-bgx-turn small { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .g-bgx-tab { right: 8px; top: 8px; transform: none; width: 60px; height: 44px; padding: 0; writing-mode: horizontal-tb; letter-spacing: .1em; border-right: 1px solid rgba(var(--brass),.34); border-radius: 12px; }
  .g-bgx-tab[aria-expanded="true"] { border-color: rgba(62,230,196,.5); }
  .g-bgx-drawer { right: 8px; top: 58px; transform: none; z-index: 3; background: rgb(8,12,18); }
  .g-bgx-p, .g-bgx-pb { height: 100%; }
  .g-bgx-dock { width: 100%; height: auto; flex-wrap: wrap; justify-content: center; gap: 6px 8px; padding: 8px; }
  .g-bgx-dice { min-width: 0; flex: 1 1 100%; justify-content: center; }
  .g-bgx-sep { display: none; }
  .g-bgx-dock .g-btn { min-width: 0; flex: 1; padding: 8px 6px; }
  .g-bgx-dock .g-quiet { flex: 0 1 auto; }
  .g-bgx-chip { font-size: 11px; }
  .g-bgx-say { min-height: 44px; }
}
/* A phone on its side: the panel down both sides, the board between. */
@media (max-height: 520px) and (min-width: 641px) {
  .g-bgx { padding: 0; }
  .g-bgx-top, .g-bgx-bottom { position: absolute; top: 8px; bottom: 8px; width: 176px; }
  .g-bgx-top { left: 8px; grid-template: "turn" 44px "you" auto "bot" auto / minmax(0, 1fr); align-content: start; gap: 6px; }
  .g-bgx-bottom { right: 8px; justify-content: flex-end; }
  .g-bgx-turn { justify-self: stretch; height: 44px; min-height: 0; padding: 0 10px 0 26px; }
  .g-bgx-turn small { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .g-bgx-say { flex: 1; min-height: 0; } .g-bgx-chip { font-size: 11px; border-radius: 12px; text-align: left; }
  .g-bgx-dock { width: 100%; height: auto; display: grid; grid-template-columns: 1fr 1fr; gap: 5px; padding: 8px; }
  .g-bgx-dice, .g-bgx-dock .g-main, .g-bgx-dock .g-quiet { grid-column: 1 / -1; min-width: 0; }
  .g-bgx-sep { display: none; }
  .g-bgx-dock .g-btn { min-width: 0; min-height: 0; padding: 7px 6px; }
  .g-bgx-tab { left: 8px; right: auto; top: auto; bottom: 8px; transform: none; width: 176px; height: 36px; padding: 0; writing-mode: horizontal-tb; border: 1px solid rgba(var(--brass),.34); border-radius: 12px; }
  .g-bgx-drawer { left: 192px; right: auto; top: auto; bottom: 8px; transform: none; max-height: calc(100% - 16px); background: rgb(8,12,18); }
  .g-bgx-dl { font-size: 0; white-space: normal; } .g-bgx-dl b { font-size: 11px; line-height: 1.3; }
}
@media (max-width: 640px), (max-height: 520px) {
  .g-bgx-who { flex-direction: column; min-height: 38px; justify-content: center; } .g-bgx-tag span { display: none; } .g-bgx-tag:not(:empty) { padding: 1px 4px; }
  .g-bgx-pb { grid-template-columns: 32px minmax(0, 1fr) auto 10px; padding: 7px 9px; column-gap: 8px; row-gap: 5px; }
  .g-bgx-ck { width: 32px; height: 32px; }
  .g-bgx-pb em { font-size: 13px; } .g-bgx-pb em i { display: none; }
  .g-bgx-dock .g-btn kbd { display: none; }
}
@media (prefers-reduced-motion: reduce) { .g-bgx-turn.g-bot::before, .g-bgx-pop, .g-bgx-drawer { animation: none; } .g-bgx, .g-bgx-nums, .g-bgx-turn, .g-bgx-dock { transition: none; } }
` };

// One board for every game of a visit, made ready before anybody presses and given back (games/index.js). Its pieces are
// made in the page's spare time, one a frame once somebody waits for it.
const nextFrame = () => new Promise(r => requestAnimationFrame(() => r()));
const keep = makeKeep({ help: makeHelper, make: (room, mine) => makeView({ room, calm: reducedMotion(),
  rest: () => (mine.waited ? nextFrame() : spare()), gone: () => mine.gone, waited: () => mine.waited }) });

// A die's face with its foot, as a picture: a gradient under round corners is slow to its first showing (test/opens.js).
function dieFace() {
  const k = Math.ceil(devicePixelRatio || 1), n = 34, [dx, dy] = [0.342, 0.94], r = n * (dx + dy) / 2, m = n / 2;
  return still(n * k, n * k, g => {
    g.scale(k, k);
    const body = g.createLinearGradient(m - dx * r, m - dy * r, m + dx * r, m + dy * r);
    body.addColorStop(0, '#fbf6ea'); body.addColorStop(1, '#e3d8bf');
    g.fillStyle = body; g.fillRect(0, 0, n, n);
    g.beginPath(); g.rect(0, 0, n, n); g.roundRect(0, -2, n, n, 7);
    g.fillStyle = 'rgba(120,95,60,.35)'; g.fill('evenodd');
  }).toDataURL();
}

export const ready = room => keep.ready(room).view;
export const giveBack = () => keep.giveBack();

// `way`: the camera's way to the table, begun with the press (bgtable.js).
export function mount(body, api, cover, way) {
  injectStyles(STYLE);
  const calm = reducedMotion(), coarse = matchMedia('(pointer: coarse)').matches;
  const { room } = api, overlay = body.closest('.g-overlay');
  // The board itself is drawn by the house, under the page; this is where it is pressed.
  const canvas = h('div', { class: 'g-bgx-c', role: 'img', 'aria-label': 'The backgammon board. Pick a glowing checker, then where it goes. Arrow keys and Enter work too.' });
  const nums = h('div', { class: 'g-bgx-nums g-wait', 'aria-hidden': 'true' });

  // ---------- the panel ----------
  const turn = h('div', { class: 'g-bgx-turn', 'aria-live': 'polite' });
  const player = (cls, name, whose) => {
    const ck = h('canvas', { class: 'g-bgx-ck', width: '160', height: '160' }), lv = h('span', { class: 'g-bgx-lv' }), tag = h('span', { class: 'g-bgx-tag' });
    const lead = h('i'), togo = h('span'), em = h('em', {}, lead, togo, h('small', { text: 'TO GO' }));
    const off = h('span', { class: 'g-bgx-off', 'aria-hidden': 'true' }, Array.from({ length: 15 }, () => h('i')));
    const pop = h('div', { class: 'g-bgx-pop', id: `g-bgx-pop-${cls}`, role: 'region', 'aria-label': `About ${whose}`, hidden: true, onclick: () => expand(null, false) });
    const btn = h('button', { type: 'button', class: 'g-bgx-pb', 'aria-expanded': 'false', 'aria-controls': pop.id, onclick: () => expand(side, !side.open) },
      ck, h('span', { class: 'g-bgx-who' }, h('b', { text: name }), lv, tag), em, off);
    const side = { el: h('div', { class: `g-bgx-p ${cls}` }, btn, pop), btn, pop, ck, lv, tag, lead, togo, off, open: false };
    return side;
  };
  const you = player('g-you', 'You', 'you'), them = player('g-them', 'Bot', 'the bot');
  function expand(side, open) {
    for (const s of [you, them]) { s.open = s === side && open; s.pop.hidden = !s.open; s.btn.setAttribute('aria-expanded', String(s.open)); }
    refresh();
  }
  const outside = e => { if ((you.open || them.open) && !e.target.closest?.('.g-bgx-p')) expand(null, false); };
  document.addEventListener('pointerdown', outside, true);

  const face = dieFace(), die = () => h('span', { class: 'g-bgx-die g-blank', style: `--face: url(${face})` }, Array.from({ length: 9 }, () => h('i')));
  const dieA = die(), dieB = die(), diceText = h('span', { class: 'g-bgx-dl' });
  const label = (text, k) => [text, coarse ? '' : h('kbd', { text: k })];
  const undoBtn = h('button', { class: 'g-btn', type: 'button', onclick: () => undo() }, label('Undo', 'U'));
  const hintBtn = h('button', { class: 'g-btn', type: 'button', onclick: () => showHint() }, label('Hint', 'H'));
  const mainBtn = h('button', { class: 'g-btn g-main', type: 'button', onclick: () => main() });
  const helpBtn = button('How to play', () => showHelp(), 'g-quiet');
  const resignBtn = button('Resign', () => resign(), 'g-quiet');
  const chip = h('div', { class: 'g-bgx-chip', 'aria-live': 'polite' });
  const dock = h('div', { class: 'g-bgx-dock' }, h('div', { class: 'g-bgx-dice' }, dieA, dieB, diceText), h('span', { class: 'g-bgx-sep' }),
    undoBtn, hintBtn, mainBtn, h('span', { class: 'g-bgx-sep' }), helpBtn, resignBtn);
  const list = h('ol');
  const drawer = h('div', { class: 'g-bgx-drawer', id: 'g-bgx-moves', role: 'region', 'aria-label': 'Moves so far', hidden: true }, h('h3', { text: 'MOVES' }), list);
  const tab = h('button', { class: 'g-bgx-tab', type: 'button', 'aria-expanded': 'false', 'aria-controls': drawer.id, text: 'MOVES', onclick: () => showMoves(drawer.hidden) });
  const top = h('div', { class: 'g-bgx-top' }, you.el, turn, them.el), say = h('div', { class: 'g-bgx-say' }, chip), bottom = h('div', { class: 'g-bgx-bottom' }, say, dock);
  const wrap = h('div', { class: 'g-bgx g-wait' }, top, bottom, tab, drawer);
  body.append(canvas, nums, wrap);
  function showMoves(open) {
    drawer.hidden = !open;
    tab.setAttribute('aria-expanded', String(open));
    if (open) list.lastElementChild?.scrollIntoView({ block: 'nearest' });
  }

  // ---------- the game's state ----------
  let level = savedLevel(), phase = 'pick', fresh = B.newGame(), st = fresh, view = null, card = null, start = null, help = null, alive = true;
  // The roll in play ({ side, d: [d1, d2] }), the ways to play it, the moves made so far this turn and where it began;
  // the checker picked, the landing picked with the keys, the hint's moves.
  let roll = null, seqs = [], played = [], startSt = st, sel = null, aim = null, byKeys = false, hintMoves = [], hinted = false;
  let log = [], stats = { turns: 0, hits: [0, 0] }, over = null, sure = -1e9, hintSure = -1e9, said = '', saidHint = false, drag = null;
  let gen = 0, timers = [];
  const later = (fn, ms) => { const id = setTimeout(() => { timers = timers.filter(t => t !== id); fn(); }, ms); timers.push(id); };
  const kept = keep.ready(room, true), { helper } = kept;
  // The network for a browser the helper cannot answer in; null when it cannot be had in 3 s, and Hard and the hint then
  // judge as Normal does.
  const pageNet = () => Promise.race([import('./pure/bgnet.js').then(m => makeNet(m.WEIGHTS), () => null), new Promise(r => setTimeout(() => r(null), 3000))]);

  // The dice's paths, worked out by the helper: your roll from the cup, and the bot's toss. Without one (none found in
  // time, no helper in this browser, reduced motion) the quick drop plays instead.
  const seed = () => (Math.random() * 2 ** 31) >>> 0;
  const pathOf = q => (calm ? Promise.resolve(null) : helper.ask({ ...q, seed: seed() }).then(found => found || null));
  const pourOf = (at, n) => pathOf({ kind: 'pour', st: at, n, hold: HOLD[view.shape], budget: 1500 });
  const tossOf = (at, n, budget = 900) => pathOf({ kind: 'toss', st: at, n, budget });
  // The next roll is worked out while you wait for your turn to press Roll, so the cup never has to wait for it; for the
  // opening, the bot's one die with it.
  let ahead = null;
  const readyRoll = n => { ahead = { n, at: st, shape: view.shape, pour: pourOf(st, n), toss: n === 1 ? tossOf(st, 1) : null }; };
  const takeRoll = n => { if (ahead?.n !== n || ahead.at !== st || ahead.shape !== view.shape) readyRoll(n); const r = ahead; ahead = null; return r; };
  // The bot's toss too: found during your turn for the board as it stands, it serves after your moves as long as none of
  // them crosses its way; if one does, another is looked for at once.
  let tosses = [], tossing = null;
  const tossFor = at => tosses.find(t => sameThrow(t.frames, diceWorld(t.at), diceWorld(at)))?.frames;
  function readyToss(tries = 5) {
    if (tossing || !tries || tossFor(st)) return;
    const mine = tossing = { at: st, found: tossOf(st, 2) };
    mine.found.then(frames => { if (tossing !== mine) return; tossing = null; if (frames) tosses.push({ at: mine.at, frames }); readyToss(tries - 1); });
  }
  function takeToss() {
    const at = st, out = Promise.resolve(tossFor(at) || (tossing?.at === at ? tossing.found : null)).then(found => found || tossOf(at, 2, 2500));
    tosses = []; tossing = null;
    return out;
  }
  const quick = (at, side, n) => () => quickThrow(diceWorld(at), diceArea(side), n, seed()).frames;
  async function botChoice(at, d1, d2) {
    if (level !== 'hard') return botPlay(level, at, 1, d1, d2);
    const r = await helper.ask({ kind: 'bot', st: at, side: 1, d1, d2, cap: 600 });
    if (r !== undefined) return r || [];
    return botPlay('hard', at, 1, d1, d2, { net: await pageNet(), until: performance.now() + 30 });
  }

  // ---------- the board in 3D ----------
  // It was made ready on the way here, or is being finished while the camera comes to the table; the levels come up once
  // both are there.
  kept.view.then(async v => {
    if (!alive) return;
    if (!v) throw new Error('the board was given back before it was used');
    view = v;
    view.place(st); view.clearDice(1);
    layout();
    readyRoll(1);
    start.draw();
    refresh();
    await way.join(view);
    if (!alive) return;
    cover.el.remove();
    for (const e of [wrap, nums]) e.classList.remove('g-wait');
    card.querySelector('.g-main').focus({ preventScroll: true });
  }).catch(err => {
    console.error(err);
    if (alive) cover.fail(err.away ? 'The board could not be fetched. Check your connection, close this and try again.' : 'This game needs 3D graphics, which this browser could not start. Close it and try again.');
  });

  // The camera fits the board into the space the panel leaves free, and the room is drawn behind from there; each
  // card's checker is drawn as it looks from that side.
  let drawnFrom = null;
  function layout() {
    const head = overlay?.querySelector('.g-head')?.getBoundingClientRect().bottom || 0;
    const above = top.getBoundingClientRect(), below = say.getBoundingClientRect(), side = tab.getBoundingClientRect(), sides = above.right < below.left;
    const place = way.to(sides ? { left: above.right + 4, right: below.left - 4, top: head + 4, bottom: innerHeight - 4 }
      : { left: 3, right: (side.top > above.bottom ? side.left : innerWidth) - 3, top: Math.max(head, above.bottom) + 6, bottom: below.top - 4 });
    if (!view) return;
    view.sit(place);
    if (view.shape !== drawnFrom) { drawnFrom = view.shape; [you, them].forEach((s, side) => view.swatch(side, s.ck)); }
    showSpots();
  }
  // The points' numbers just outside the board, and (for the tests) where each point, the badges and the board are on the
  // screen.
  function showSpots() {
    if (!view) return;
    const sp = view.spots();
    if (nums.children.length !== 24) nums.replaceChildren(...sp.labels.map((_, i) => h('span', { text: String(i + 1) })));
    sp.labels.forEach(([x, y], i) => { const s = nums.children[i].style; s.left = x + 'px'; s.top = y + 'px'; });
    wrap.dataset.spots = JSON.stringify({ points: sp.points, bar: sp.bar, off: sp.off, frame: sp.frame, badges: sp.badges });
  }
  const onResize = () => { layout(); start?.draw(); help?.draw(); };
  addEventListener('resize', onResize);

  // ---------- turns ----------
  function newGame() {
    cancel();
    // The first time the board already lies like this, its roll worked out.
    if (st !== fresh) st = fresh = B.newGame();
    startSt = st; roll = null; seqs = []; played = []; sel = null; aim = null; hintMoves = []; hinted = false;
    log = []; stats = { turns: 0, hits: [0, 0] }; over = null; said = ''; saidHint = false;
    view?.place(st); view?.clearDice(1);
    phase = 'open';
    if (ahead?.at !== st) readyRoll(1);
    api.score(tally.you, tally.them);
    refresh();
  }
  function cancel() {
    gen++; timers.forEach(clearTimeout); timers = [];
    tosses = []; tossing = null;
    putBack();
    sure = hintSure = -1e9;
  }
  // A checker still in the hand goes back to its place before the game goes on by other means.
  function putBack() { if (drag) { drag = null; view?.letBack(); } }
  const r6 = () => 1 + Math.floor(Math.random() * 6);

  async function opening() {
    if (phase !== 'open' || !view) return;
    phase = 'rolling'; said = '';
    refresh();
    const mine = gen, a = r6(), b = r6(), ready = takeRoll(1);
    await view.opening(a, b, ready.pour, ready.toss, quick(st, 0, 1), quick(st, 1, 1));
    if (mine !== gen) return;
    if (a === b) { phase = 'open'; readyRoll(1); said = `You both rolled ${a}. Roll again.`; return refresh(); }
    log.push({ open: true, a, b });
    if (b > a) return pass(`The bot rolled ${b}, you ${a}. The bot goes first.`, botTurn);
    said = `You rolled ${a}, the bot ${b}. You go first: roll again.`;
    yourTurn();
  }
  // A short wait on a line that says why there is nothing to do.
  function pass(line, next) {
    const mine = gen;
    phase = 'pass'; said = line;
    readyToss();
    refresh();
    later(() => { if (mine === gen) next(); }, 2200);
  }
  // On the bar against a closed home no roll could bring a checker in, so none is asked for.
  function yourTurn() {
    if (B.shutOut(st, 0)) {
      log.push({ side: 0, shut: true });
      return pass("The bot's home is closed, so you cannot come in. The bot plays again.", botTurn);
    }
    phase = 'roll';
    readyRoll(2); readyToss();
    refresh();
  }
  async function yourRoll() {
    if (phase !== 'roll' || !view) return;
    phase = 'rolling'; said = '';
    refresh();
    const mine = gen, d = B.rollDice().sort((x, y) => y - x);
    await view.rollCup(d, takeRoll(2).pour, quick(st, 0, 2));
    if (mine === gen) startMoves(d);
  }
  function startMoves(d) {
    roll = { side: 0, d };
    startSt = st; played = []; sel = null; aim = null; hintMoves = []; saidHint = false;
    seqs = B.legalSequences(st, 0, d[0], d[1]);
    view.used([false, false]);
    if (!seqs.some(s => s.length)) {
      phase = 'stuck';
      said = `No move with ${rolled(d)}. The bot plays next.`;
      view.shrug();
      refresh();
      const mine = gen;
      return later(() => { if (mine === gen) endYours(); }, 1800);
    }
    phase = 'move'; said = '';
    autoPick();
    refresh();
  }
  const maxLen = () => Math.max(0, ...seqs.map(s => s.length));
  const movable = () => (phase === 'move' ? [...new Set(B.nextMoves(seqs, played).map(m => m.from))].sort((a, b) => b - a) : []);
  const targets = () => (sel === null ? new Map() : B.targetsFrom(seqs, played, sel));
  function choose(i) {
    sel = i; aim = null;
    if (i !== null) { const t = [...targets().keys()]; aim = t.length === 1 ? t[0] : null; }
  }
  // With only one checker able to move, it is picked for you.
  function autoPick() {
    const from = movable();
    if (from.length === 1 && !B.turnDone(seqs, played)) choose(from[0]);
  }
  function moveTo(to) {
    const path = targets().get(to);
    if (!path) return false;
    for (const m of path) {
      played.push(m);
      st = B.applyMove(st, 0, m);
      if (m.hit) stats.hits[0]++;
    }
    view.play(0, path);
    sel = null; aim = null; hintMoves = hintMoves.length && hintMoves[0].from === path[0].from && hintMoves[0].to === path[0].to ? hintMoves.slice(path.length) : [];
    saidHint = hintMoves.length > 0; said = saidHint ? `Hint: ${B.moveWords(0, hintMoves)}` : '';
    usedDice();
    if (B.winner(st)) { done(true); return true; }
    readyToss();
    autoPick();
    refresh();
    return true;
  }
  function usedDice() {
    const [a, b] = roll.d, n = played.length;
    if (a === b) return view.used([n >= 2, n >= 4]);
    view.used([played.some(m => m.die === a), played.some(m => m.die === b)]);
  }
  function undo() {
    if (phase !== 'move' || !played.length || card) return;
    putBack();
    const m = played.pop();
    if (m.hit) stats.hits[0]--;
    st = B.applySeq(startSt, 0, played);
    sel = null; aim = null; hintMoves = []; saidHint = false; said = '';
    view.place(st);
    readyToss();
    usedDice();
    autoPick();
    refresh();
  }
  function done(force = false) {
    if (phase !== 'move' || (!force && !B.turnDone(seqs, played))) return;
    log.push({ side: 0, d: roll.d, moves: played.slice() });
    stats.turns++;
    endYours();
  }
  function endYours() {
    if (phase === 'stuck') { log.push({ side: 0, d: roll.d, moves: [] }); stats.turns++; }
    sel = null; aim = null; hintMoves = []; said = ''; saidHint = false;
    const w = B.winner(st);
    if (w) return finish(w);
    botTurn();
  }
  async function botTurn() {
    if (B.shutOut(st, 1)) {
      log.push({ side: 1, shut: true });
      said = 'Your home is closed, so the bot cannot come in. You roll again.';
      return yourTurn();
    }
    phase = 'bot'; said = ''; roll = { side: 1, d: B.rollDice().sort((x, y) => y - x) };
    refresh();
    const mine = gen, [d1, d2] = roll.d, at = st;
    view.used([false, false]);
    const plan = botChoice(at, d1, d2);
    await view.toss(roll.d, takeToss(), quick(at, 1, 2));
    if (mine !== gen) return;
    const seq = await plan;
    if (mine !== gen) return;
    phase = 'botmove';
    refresh();
    for (const m of seq) { st = B.applyMove(st, 1, m); if (m.hit) stats.hits[1]++; }
    const there = view.play(1, seq, calm ? 0.1 : 0.35);
    refresh();
    if (seq.length) await there; else await new Promise(r => later(r, 1400));
    if (mine !== gen) return;
    log.push({ side: 1, d: roll.d, moves: seq });
    const w = B.winner(st);
    if (w) return finish(w);
    yourTurn();
  }

  // ---------- the hint ----------
  async function showHint() {
    if (phase !== 'move' || B.turnDone(seqs, played) || card) return;
    putBack();
    // On a level that counts, the first press says what a hint costs; the second shows it.
    if (counts(level, hinted) && performance.now() - hintSure > 4000) {
      hintSure = performance.now(); saidHint = false;
      said = 'A hint means this game will not count for the achievement. Press Hint again to see it.';
      refresh();
      return later(() => { if (said.startsWith('A hint')) { said = ''; refresh(); } }, 4050);
    }
    hinted = true; hintSure = -1e9; said = 'Working out the best play.'; saidHint = true;
    refresh();
    const mine = gen, were = played.slice();
    let moves = await helper.ask({ kind: 'hint', start: startSt, side: 0, seqs, played, cap: 700 });
    if (moves === undefined) moves = bestRest(await pageNet(), startSt, 0, seqs, played, { until: performance.now() + 30 });
    if (mine !== gen || phase !== 'move' || played.length !== were.length || played.some((m, i) => m !== were[i])) return;
    hintMoves = moves;
    said = moves.length ? `Hint: ${B.moveWords(0, moves)}` : '';
    if (moves.length) { choose(moves[0].from); aim = moves[0].to; }
    refresh();
  }

  // ---------- the end ----------
  function resign() {
    if (over || card || phase === 'pick' || phase === 'open') return;
    if (performance.now() - sure > 3000) { sure = performance.now(); refresh(); later(refresh, 3050); return; }
    cancel();
    finish({ side: 1, points: 1, resigned: true });
  }
  async function finish(w) {
    over = w; phase = 'over'; sel = null; aim = null; hintMoves = [];
    const won = w.side === 0;
    if (won) tally.you += w.points; else tally.them += w.points;
    api.score(tally.you, tally.them);
    if (won && counts(level, hinted)) api.emit('win', { level, points: w.points });
    if (!won) api.emit('lose', { level, points: w.points });
    refresh();
    const mine = gen;
    if (!w.resigned) await view.cheer(w.side);
    if (mine !== gen || !alive) return;
    endCard(w);
  }
  function endCard(w) {
    // One card at a time: under How to play it waits until that is closed.
    if (help) { afterHelp = () => endCard(w); return; }
    const won = w.side === 0;
    const note = won && !LEVELS[level].counts ? ' Win on Normal or Hard for the achievement.' : '';
    const text = w.resigned ? 'You resigned. The bot takes this one.' : `${won ? 'You won' : 'The bot won'} on ${LEVELS[level].name}.${note}`;
    const close = () => { card?.remove(); card = null; };
    const again = button('Play again', () => { close(); newGame(); }, 'g-main');
    card = h('div', { class: 'g-card-wrap' }, h('div', { class: `g-card g-bgx-end${won ? '' : ' g-bad'}`, role: 'alertdialog', 'aria-label': won ? 'You win' : 'You lose' },
      w.resigned ? null : h('span', { class: 'g-kind', text: KIND[w.points] }),
      h('h2', { text: won ? 'YOU WIN' : 'YOU LOSE' }), h('p', { text }),
      h('div', { class: 'g-stats' },
        h('div', {}, h('b', { text: String(stats.turns) }), h('small', { text: 'YOUR TURNS' })),
        h('div', {}, h('b', { text: String(stats.hits[0]) }), h('small', { text: 'YOUR HITS' })),
        h('div', {}, h('b', { text: String(B.pipCount(st, won ? 1 : 0)) }), h('small', { text: won ? 'BOT TO GO' : 'YOU TO GO' }))),
      h('div', { class: 'g-row' }, again, button('Change level', () => { close(); pickLevel(); }), button('Close', api.close))));
    wrap.append(card);
    again.focus({ preventScroll: true });
    refresh();
  }

  // ---------- cards: the level, how to play ----------
  function pickLevel() {
    cancel();
    phase = 'pick';
    start = startCard({ level, view: () => view, help: showHelp, play(picked) {
      level = picked;
      try { localStorage.setItem(LEVEL_KEY, level); } catch (e) { /* remembered for this visit only */ }
      card.remove(); card = null;
      newGame();
    } });
    card?.remove();
    card = start.el;
    wrap.append(card);
    card.querySelector('.g-main').focus({ preventScroll: true });
    refresh();
    if (view) start.draw();
  }
  let afterHelp = null;
  function closeHelp() {
    if (!help) return false;
    help.el.remove(); help = null;
    const next = afterHelp;
    afterHelp = null;
    if (next) next(); else (card?.querySelector('.g-main') || overlay).focus({ preventScroll: true });
    refresh();
    return true;
  }
  function showHelp() {
    if (help) return;
    help = helpCard({ coarse, view: () => view, close: closeHelp });
    wrap.append(help.el);
    help.el.querySelector('.g-main').focus({ preventScroll: true });
    refresh();
    help.draw();
  }
  // One line of the game so far, in plain words.
  const words = l => (l.open ? `Opening roll: you ${l.a}, bot ${l.b}` : l.shut ? `${l.side ? 'Bot' : 'You'} could not come in: no roll` : B.turnWords(l.side, ...l.d, l.moves));

  // ---------- what the panel and the board show ----------
  function instruction() {
    if (said) return said;
    if (phase === 'open') return 'Both sides roll, and the higher number goes first.';
    if (phase === 'roll') return coarse ? 'Tap Roll to throw the dice from the cup.' : 'Press Roll, or Space, to throw the dice from the cup.';
    if (phase !== 'move') return '';
    if (B.turnDone(seqs, played)) return 'All played. Press Done, or Undo to change it.';
    if (sel === null) return st.b[0][B.BAR] ? 'You are on the bar: bring that checker in first.' : `Pick a glowing checker${coarse ? '' : ', or drag it'}.`;
    const far = path => path.reduce((a, m) => a + m.die, 0);
    const words = [...new Set([...targets()].sort(([a, p], [b, q]) => (a === B.OFF) - (b === B.OFF) || far(p) - far(q)).map(([to, path]) => (to === B.OFF ? 'off'
      : path.length > 1 ? `${path.length === 2 && roll.d[0] !== roll.d[1] ? 'both' : `${path.length} moves`} for ${far(path)}` : String(path[0].die))))];
    const from = sel === B.BAR ? 'From the bar' : `From ${sel + 1}`, hits = to => (targets().get(to).at(-1).hit ? ', a hit' : '');
    // With the arrows each place is named as it comes up.
    if (byKeys && aim !== null) return `${from} ${aim === B.OFF ? 'off the board' : `to ${aim + 1}${hits(aim)}`}. Enter plays it.`;
    return `${from}, pick where it goes: ${words.length > 1 ? `${words.slice(0, -1).join(', ')} or ${words[words.length - 1]}` : words[0]}`;
  }
  function refresh() {
    if (!alive) return;
    // A card covers the rest, for the keys as for the pointer.
    const covered = !!(card || help);
    wrap.classList.toggle('g-covered', covered);
    for (const e of [top, bottom, tab, drawer]) e.inert = covered;
    const botNow = phase === 'bot' || phase === 'botmove';
    turn.classList.toggle('g-bot', botNow);
    let head = '', sub = '';
    const lastBot = [...log].reverse().find(l => l.side === 1);
    if (phase === 'open') head = 'Opening roll';
    else if (phase === 'rolling') head = log.length ? 'Rolling' : 'Opening roll';
    else if (phase === 'roll') { head = 'Your roll'; if (lastBot) sub = words(lastBot); }
    else if (phase === 'pass') head = log.at(-1).open ? 'The bot goes first' : 'No roll this time';
    else if (phase === 'move' || phase === 'stuck') { head = 'Your move'; sub = `You rolled ${rolled(roll.d)}`; }
    else if (phase === 'bot') head = 'Bot is rolling';
    else if (phase === 'botmove') { head = 'Bot is moving'; sub = `Bot rolled ${rolled(roll.d)}`; }
    else if (phase === 'over') head = over.side === 0 ? 'You win' : 'The bot wins';
    if (log.length === 1 && (phase === 'roll' || phase === 'pass')) sub = `Opening roll: you ${log[0].a}, bot ${log[0].b}`;
    turn.replaceChildren(head, sub ? h('small', { text: sub }) : '');

    // The cards: how far each side has to go, the lead, the borne off meter, anyone on the bar.
    const pips = [B.pipCount(st, 0), B.pipCount(st, 1)], lead = B.lead(st);
    them.lv.textContent = phase === 'pick' ? '' : LEVELS[level].name;
    for (const [s, side] of [[you, 0], [them, 1]]) {
      const off = B.borneOff(st, side), bar = st.b[side][B.BAR], ahead = side === 0 ? lead : -lead;
      s.togo.textContent = String(pips[side]);
      s.lead.textContent = ahead > 0 ? `+${ahead}` : '';
      s.tag.replaceChildren(...(bar ? [`${bar} on `, h('span', { text: 'the ' }), 'bar'] : []));
      [...s.off.children].forEach((i, k) => i.classList.toggle('g-f', k < off));
      s.btn.setAttribute('aria-label', `${side ? 'Bot' : 'You'}: ${pips[side]} to go${ahead > 0 ? `, ahead by ${ahead}` : ''}, ${off} borne off${bar ? `, ${bar} on the bar` : ''}. Show more.`);
      if (s.open) {
        s.pop.replaceChildren(h('h3', { text: side ? `THE BOT, ${LEVELS[level].name.toUpperCase()}` : 'YOU, IVORY' }),
          h('dl', {}, h('dt', { text: 'To go' }), h('dd', { text: `${pips[side]} pips` }), h('dt', { text: 'Borne off' }), h('dd', { text: `${off} of 15` }),
            h('dt', { text: 'On the bar' }), h('dd', { text: String(bar) }), h('dt', { text: 'Hits' }), h('dd', { text: String(stats.hits[side]) })),
          h('p', { text: lead === 0 ? 'The race is level.' : `${lead > 0 ? 'You lead' : 'The bot leads'} the race by ${Math.abs(lead)}: fewer pips to go is ahead.` }));
      }
    }
    you.el.classList.toggle('g-on', phase === 'move' || phase === 'roll' || phase === 'stuck');
    them.el.classList.toggle('g-on', botNow);

    // The dock: the dice in play (used ones crossed out), the moves left, the buttons.
    const show = !!roll && (phase === 'move' || phase === 'stuck' || phase === 'botmove' || (phase === 'roll' && roll.side === 1));
    for (const [el, k] of [[dieA, 0], [dieB, 1]]) {
      el.classList.toggle('g-blank', !show);
      if (show) el.dataset.v = String(roll.d[k]); else delete el.dataset.v;
      const dbl = show && roll.d[0] === roll.d[1];
      el.classList.toggle('g-two', dbl);
      let used = phase === 'roll';
      if (phase === 'move') used = dbl ? played.length >= (k ? 4 : 2) : played.some(m => m.die === roll.d[k]);
      el.classList.toggle('g-used', show && used);
    }
    const left = phase === 'move' ? maxLen() - played.length : 0;
    diceText.replaceChildren(...(phase === 'move' ? [h('b', { text: COUNT[left] }), rolled(roll.d)]
      : phase === 'roll' && roll?.side === 1 ? [h('b', { text: 'Your roll' }), `the bot had ${rolled(roll.d)}`]
        : phase === 'botmove' ? [h('b', { text: "The bot's roll" }), rolled(roll.d)]
          : phase === 'stuck' ? [h('b', { text: 'No move' }), rolled(roll.d)]
            : [h('b', { text: phase === 'open' ? 'Opening roll' : phase === 'over' ? 'Game over' : phase === 'roll' ? 'Your roll' : phase === 'pass' ? 'No roll' : 'Rolling' }), phase === 'open' ? 'the higher goes first' : '']));
    const rollNow = ['open', 'roll', 'rolling', 'pass'].includes(phase);
    mainBtn.replaceChildren(...label(rollNow ? 'Roll' : 'Done', 'Space'));
    mainBtn.disabled = !view || !(phase === 'open' || phase === 'roll' || (phase === 'move' && B.turnDone(seqs, played)));
    undoBtn.disabled = phase !== 'move' || !played.length;
    hintBtn.disabled = phase !== 'move' || B.turnDone(seqs, played);
    hintBtn.firstChild.textContent = performance.now() - hintSure < 4000 ? 'Show hint' : 'Hint';
    resignBtn.disabled = !!over || phase === 'open';
    const sureNow = !over && performance.now() - sure < 3000;
    resignBtn.textContent = sureNow ? 'Really resign?' : 'Resign';
    resignBtn.classList.toggle('g-sure', sureNow);
    chip.textContent = covered ? '' : instruction();
    chip.classList.toggle('g-hint', saidHint && !!said);

    // The moves so far, in plain words.
    list.replaceChildren(...(log.length ? log.map((l, i) => h('li', { class: `${l.open ? 'g-o' : l.side ? 'g-b' : ''}${i === log.length - 1 ? ' g-last' : ''}`,
      text: words(l) })) : [h('li', { class: 'g-o', text: 'No moves yet.' })]));
    if (!drawer.hidden) list.lastElementChild?.scrollIntoView({ block: 'nearest' });

    // The board: what can move, what is picked, where it can go, the hint.
    if (view) {
      const t = phase === 'move' ? [...targets()].map(([to, path]) => ({ to, hit: path[path.length - 1].hit, on: to === aim, text: to === B.OFF ? 'OFF' : String(path.reduce((a, m) => a + m.die, 0)) })) : [];
      // The hint steps back while another checker is picked, so that one's places can be read.
      const hint = phase === 'move' && (sel === null || sel === hintMoves[0]?.from) ? hintMoves : [];
      view.light({ st, movable: movable(), sel, targets: t, hint });
      showSpots();
    }
    wrap.dataset.phase = phase;
    wrap.dataset.level = level;
    wrap.dataset.hinted = String(hinted);
    wrap.dataset.board = JSON.stringify({ b: st.b, roll: roll && roll.side === 0 && phase === 'move' ? roll.d : null, played: played.length, next: phase === 'move' ? B.nextMoves(seqs, played).map(m => [m.from, m.to]) : [] });
  }

  // ---------- input ----------
  function main() {
    if (phase === 'open') opening();
    else if (phase === 'roll') yourRoll();
    else if (phase === 'move') done();
  }
  const pickAt = (x, y) => { const id = view?.pick(x, y); return id === 'bar' ? B.BAR : id === 'off' ? B.OFF : id ?? null; };
  const busy = () => phase !== 'move' || !!card || !!help;
  canvas.addEventListener('pointerdown', e => {
    // One checker at a time: another finger meanwhile does nothing.
    if (!view || busy() || drag || e.button) return;
    byKeys = false;
    const i = pickAt(e.clientX, e.clientY), was = sel;
    if (sel !== null && i !== sel && targets().has(i)) { moveTo(i); return; }
    if (i !== null && movable().includes(i)) {
      choose(i);
      refresh();
      view.lift(i);
      // A second press on the picked checker lets it go, unless it is the only one that can move.
      drag = { id: e.pointerId, from: i, x0: e.clientX, y0: e.clientY, moved: false, was: was === i && movable().length > 1 };
      canvas.setPointerCapture(e.pointerId);
    } else { choose(null); refresh(); }
  });
  canvas.addEventListener('pointermove', e => {
    if (!view) return;
    if (!drag) {
      if (busy() || coarse) return;
      const i = pickAt(e.clientX, e.clientY);
      canvas.style.cursor = i !== null && (movable().includes(i) || (sel !== null && targets().has(i))) ? 'pointer' : '';
      return;
    }
    if (e.pointerId !== drag.id) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) > 8) drag.moved = true;
    if (drag.moved) view.follow(e.clientX, e.clientY);
  });
  canvas.addEventListener('pointerup', e => {
    if (e.pointerId !== drag?.id) return;
    const d = drag;
    drag = null;
    if (d.moved) {
      const i = pickAt(e.clientX, e.clientY), ok = !busy() && i !== d.from && targets().has(i);
      view.letGo(ok);
      if (ok) moveTo(i);
    } else {
      view.letGo(false);
      if (d.was) { choose(null); refresh(); }
    }
  });
  canvas.addEventListener('pointercancel', e => { if (e.pointerId === drag?.id) { drag = null; view?.letGo(false); } });
  // Pressed with the pointer a button does not keep the keys, or Enter would press it again.
  const toBoard = () => overlay.focus({ preventScroll: true });
  wrap.addEventListener('click', e => { if (e.detail && !card && !help) toBoard(); });

  function key(e) {
    const k = e.key;
    if (card || help) return;
    // A focused button takes Space and Enter itself.
    if (k === ' ' || k === 'Enter') {
      if (e.target.closest?.('button, input')) return;
      e.preventDefault();
      putBack();
      if (phase === 'move' && sel !== null && aim !== null) return moveTo(aim);
      return main();
    }
    if (k === 'u' || k === 'U') return undo();
    if (k === 'h' || k === 'H') return showHint();
    if (phase !== 'move' || !k.startsWith('Arrow')) return;
    e.preventDefault();
    putBack(); toBoard();
    byKeys = true; said = ''; saidHint = false;
    if (k === 'ArrowLeft' || k === 'ArrowRight') {
      const from = movable();
      if (!from.length) return;
      const at = from.indexOf(sel), step = k === 'ArrowRight' ? 1 : -1;
      choose(from[(at + step + from.length) % from.length]);
    } else if (sel !== null) {
      const t = [...targets().keys()].sort((a, b) => b - a);
      if (!t.length) return;
      aim = t[(t.indexOf(aim) + (k === 'ArrowDown' ? 1 : -1) + t.length) % t.length];
    }
    refresh();
  }

  // The panel filled in first: the board is fitted to what it leaves.
  pickLevel();
  api.score(tally.you, tally.them);
  layout();

  return {
    key, back: closeHelp,
    destroy() {
      alive = false;
      cancel();
      helper.forget();
      kept.waited = false;
      removeEventListener('resize', onResize);
      document.removeEventListener('pointerdown', outside, true);
      view?.idle();
      view = null;
      way.leave();
    },
  };
}
