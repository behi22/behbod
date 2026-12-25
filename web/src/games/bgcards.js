// The cards round a game of backgammon: the start screen, where you pick how well the bot plays, and How to play. Their
// pictures are of the board itself, drawn by the game's own view, with a few marks over them.
import { h, button, ACCENT, BAD, DIM, INK } from './ui.js';
import { S, BAR, slot } from './pure/bglayout.js';
import { LEVELS, LEVEL_IDS } from './pure/bgbot.js';

const mm = v => Math.round(v * 10000) / 10;
// A side's checkers from { point: how many }, counted as they lie on your board (1 is your home's last point), `bar` on
// the bar; what is left of the fifteen is off, in the tray.
const side = (o, m) => { const a = Array(25).fill(0); for (const [k, n] of Object.entries(m)) a[k === 'bar' ? BAR : o ? 24 - k : k - 1] = n; return a; };
const on = (you, bot = {}) => ({ b: [side(0, you), side(1, bot)] });
// The k-th checker on a point of your numbering, in the picture's millimetres.
const at = (point, k = 0) => { const [x, , z] = slot(0, point - 1, k); return [mm(x), mm(z)]; };

const mark = (x, y, text, tone = ACCENT, r = 13) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#081210" fill-opacity=".94" stroke="${tone}" stroke-width="2"/>`
  + `<text x="${x}" y="${y + r * 0.37}" font-size="${r * 1.05}" font-weight="700" text-anchor="middle" fill="#fff">${text}</text>`;
const tick = (x, y) => `<circle cx="${x}" cy="${y}" r="13" fill="#081210" fill-opacity=".94" stroke="${ACCENT}" stroke-width="2"/><path d="M${x - 5.5} ${y + 0.5}l4 4.2 7.2 -8.6" fill="none" stroke="${ACCENT}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`;
const cross = (x, y) => `<circle cx="${x}" cy="${y}" r="13" fill="#140809" fill-opacity=".94" stroke="${BAD}" stroke-width="2"/><path d="M${x - 5} ${y - 5}l10 10m0 -10l-10 10" stroke="${BAD}" stroke-width="3" stroke-linecap="round"/>`;
// A line with an arrow at its end, dark under it so it reads on bone and leather alike.
const arrow = (d, w = 5) => `<path d="${d}" fill="none" stroke="#06140f" stroke-opacity=".55" stroke-width="${w + 4}" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${ACCENT}" stroke-width="${w}" stroke-linecap="round" marker-end="url(#g-bgx-tip)"/>`;
const hop = ([x0, y0], [x1, y1], up = 34) => arrow(`M${x0} ${y0}Q${(x0 + x1) / 2} ${Math.min(y0, y1) - up} ${x1} ${y1}`, 4);

const LEFT = [-0.2645, -0.0215, 0.049, 0.2312], R = S.FX1;
// What each part of How to play shows and says.
export const HELP = [
  { title: 'Bring them home', text: 'Your ivory checkers go this way round, to your home: points 1 to 6.',
    st: on({ 24: 2, 13: 5, 8: 3, 6: 5 }, { 1: 2, 12: 5, 17: 3, 19: 5 }), area: [-0.344, 0.344, -0.258, 0.258],
    over: `<rect x="${mm(S.FX0) - 1}" y="50" width="${mm(R - S.FX0) + 2}" height="${mm(S.FY) - 50}" rx="6" fill="${ACCENT}" fill-opacity=".13" stroke="${ACCENT}" stroke-width="3" stroke-dasharray="9 7"/>`
      + arrow(`M250 -27H-222a27 27 0 0 0 0 54H232`, 8) },
  { title: 'Roll and move', text: 'Each number moves one checker that many points. A double plays four times.',
    st: on({ 12: 2 }), area: LEFT, faces: [[-0.165, 0.082, 4, 0.2], [-0.115, 0.086, 2, -0.35]],
    over: hop(at(12, 1), at(10), 30) + hop(at(12, 1), at(8), 62) + mark(...at(10), '2') + mark(...at(8), '4') },
  { title: 'Where you can land', text: 'Anywhere but a point where the bot has two or more.',
    st: on({ 12: 1, 10: 2 }, { 9: 1, 8: 2, 7: 3 }), area: LEFT,
    over: [11, 10, 9].map(p => tick(at(p)[0], 118)).join('') + [8, 7].map(p => cross(at(p)[0], 90)).join('') },
  { title: 'Hit a lone checker', text: 'It goes to the bar and must come back in before the bot moves anything else. The same goes for yours.',
    st: on({ 8: 1, 4: 2 }, { bar: 1, 11: 2, 1: 2 }), area: [-0.142, 0.142, 0.0195, 0.2325],
    over: arrow(`M${at(8)[0]} ${at(8)[1] - 30}Q${at(8)[0]} 74 -26 52`, 4) },
  { title: 'Take them off', text: 'With all 15 home, each number takes one off from its point.',
    st: on({ 6: 2, 5: 3, 4: 2, 3: 3, 2: 1 }), area: [0.0215, 0.344, 0.0025, 0.2445],
    over: arrow(`M${at(3, 2)[0]} ${at(3, 2)[1]}C${at(3, 2)[0]} 62 270 48 ${mm(S.TRAY_X)} 128`, 5) },
  { title: 'Win', text: 'Clear the board first: 1 point. 2 if the bot has none off, 3 if it also has one on the bar or in your home.',
    st: on({}, { 24: 3, 23: 2, 21: 1 }), area: [0.1205, 0.344, 0.0705, 0.2382], over: '' },
];
const KEYS = [['Space', 'roll, done'], ['U', 'undo'], ['H', 'hint'], ['Arrows, Enter', 'pick and move']];

// How the bot plays, seen in its home: checkers left alone, points made, a wall. The rest of its fifteen are out of the
// picture, on 12, so that none lies in the tray where a wide picture shows it.
const LOOKS = { easy: { 19: 1, 21: 1, 22: 1, 24: 1, 12: 11 }, normal: { 19: 3, 20: 2, 22: 1, 12: 9 }, hard: { 19: 3, 20: 2, 21: 2, 22: 2, 23: 2, 24: 2, 12: 2 } };
const THEIRS = [0.0215, 0.2645, -0.2312, -0.1097];

// A picture of the board: the space for it, and `draw`, called once it is on the page. In a space wider than `area` more
// of the board shows at both ends, the marks staying where they are.
function figure({ st, area, faces, over }) {
  const [x0, x1, z0, z1] = area, cv = h('canvas'), el = h('span', { class: 'g-bgx-fig', style: `--a: ${((x1 - x0) / (z1 - z0)).toFixed(4)}`, 'aria-hidden': 'true' }, cv);
  if (over) el.insertAdjacentHTML('beforeend', `<svg viewBox="${mm(x0)} ${mm(z0)} ${mm(x1 - x0)} ${mm(z1 - z0)}"><defs><marker id="g-bgx-tip" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="3.2" markerHeight="3.2" orient="auto"><path d="M1 0.6L9.4 5L1 9.4z" fill="${ACCENT}"/></marker></defs>${over}</svg>`);
  return { el, async draw(view) {
    const { width, height } = cv.getBoundingClientRect(), k = Math.min(2, devicePixelRatio || 1), more = Math.max(0, (z1 - z0) * width / height - (x1 - x0)) / 2;
    cv.width = Math.round(width * k); cv.height = Math.round(height * k);
    await view.picture(cv, st, [x0 - more, x1 + more, z0, z1], faces);
    el.classList.add('g-in');
  } };
}
// One picture a frame, so a card never holds the page.
async function drawAll(figs, view) {
  for (const f of figs) {
    if (!f.el.isConnected) return;
    f.draw(view());
    await new Promise(r => requestAnimationFrame(r));
  }
}

// Each card gives its element and `draw`, called once it is on the page; `view()` is the board's view.
// The start screen: `play(level)` starts the game, `help()` opens How to play.
export function startCard({ level, play, help, view }) {
  const figs = LEVEL_IDS.map(id => figure({ st: on({}, LOOKS[id]), area: THEIRS }));
  const rows = LEVEL_IDS.map((id, i) => h('label', {}, h('input', { type: 'radio', name: 'g-bgx-lv', value: id, checked: id === level }), figs[i].el,
    h('b', { text: LEVELS[id].name }), h('span', { text: LEVELS[id].line })));
  const card = h('div', { class: 'g-card-wrap' }, h('div', { class: 'g-card g-bgx-pick', role: 'dialog', 'aria-label': 'Pick a level' },
    h('h2', { text: 'PICK A LEVEL' }), h('p', { class: 'g-sub', text: 'You play ivory.' }), h('div', { class: 'g-bgx-levels' }, rows),
    h('div', { class: 'g-bgx-two' }, button('Play', () => play(card.querySelector('input:checked').value), 'g-main'), button('How to play', help))));
  return { el: card, draw: () => drawAll(figs, view) };
}
// How to play.
export function helpCard({ coarse, close, view }) {
  const figs = HELP.map(figure);
  const card = h('div', { class: 'g-card-wrap', style: 'z-index: 4' }, h('div', { class: 'g-card g-bgx-help', role: 'dialog', 'aria-label': 'How to play' },
    h('h2', { text: 'HOW TO PLAY' }), h('div', { class: 'g-bgx-tiles' }, HELP.map((t, i) => h('section', {}, figs[i].el, h('h3', { text: t.title }), h('p', { text: t.text })))),
    coarse ? null : h('div', { class: 'g-keys' }, KEYS.map(([k, w]) => h('span', {}, h('kbd', { text: k }), w))),
    h('div', { class: 'g-row' }, button('Back to the game', close, 'g-main'))));
  return { el: card, draw: () => drawAll(figs, view) };
}

export const CARDS = `
.g-bgx-fig { position: relative; display: block; width: 100%; aspect-ratio: var(--a); border-radius: 8px; overflow: hidden; background: #2c1d14; outline: 1px solid rgba(255,255,255,.06); outline-offset: -1px; transition: outline-color .25s; }
.g-bgx-fig.g-in { outline-color: transparent; }
.g-bgx-fig canvas, .g-bgx-fig svg { position: absolute; left: 0; top: 0; width: 100%; height: 100%; display: block; opacity: 0; transition: opacity .25s; }
.g-bgx-fig.g-in canvas, .g-bgx-fig.g-in svg { opacity: 1; }
.g-bgx-fig text { font-family: inherit; }
.g-bgx-pick { width: min(760px, 100%); padding: 26px 24px 24px; }
/* The ring inside the button: Play has it from the start, and is no bigger for it than the one beside it. */
.g-bgx-pick .g-btn:focus-visible { outline-offset: -5px; } .g-bgx-pick .g-main:focus-visible { outline-color: #06231c; }
.g-bgx-pick h2 { margin: 0; }
.g-bgx-pick .g-sub { margin: 6px 0 0; font-size: 12px; color: ${DIM}; }
.g-bgx-levels { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; margin: 20px 0; text-align: left; }
.g-bgx-levels label { position: relative; padding: 8px 8px 14px; border-radius: 12px; border: 1px solid rgba(255,255,255,.1); background: rgba(255,255,255,.02); cursor: pointer; transition: border-color .15s, background .15s; }
@media (hover: hover) { .g-bgx-levels label:hover { border-color: rgba(62,230,196,.45); } }
.g-bgx-levels label:has(input:checked) { border-color: ${ACCENT}; background: rgba(62,230,196,.09); box-shadow: 0 0 18px rgba(62,230,196,.15); }
.g-bgx-levels label:has(input:focus-visible) { outline: 2px solid ${ACCENT}; outline-offset: 2px; }
.g-bgx-levels input { position: absolute; opacity: 0; pointer-events: none; }
.g-bgx-levels b { display: block; margin: 12px 6px 4px; color: ${INK}; font-size: 14px; }
.g-bgx-levels b + span { display: block; margin: 0 6px; color: ${DIM}; font-size: 12px; line-height: 1.5; }
.g-bgx-two { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; width: min(360px, 100%); margin: 0 auto; }
.g-bgx-two .g-btn { min-height: 40px; }
.g-card-wrap:has(+ .g-card-wrap .g-bgx-help) { visibility: hidden; }
.g-bgx-help { width: min(980px, 100%); max-height: 100%; overflow-y: auto; padding: 20px 24px; }
.g-bgx-tiles { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 22px 20px; margin: 18px 0 20px; text-align: left; }
/* Lower pictures in a lower window, so all six and the button stay in sight. */
.g-bgx-tiles .g-bgx-fig { max-height: max(100px, calc(50vh - 226px)); }
.g-bgx-tiles h3 { margin: 12px 0 4px; font-size: 13px; color: ${ACCENT}; }
.g-bgx-tiles p { margin: 0; font-size: 12px; line-height: 1.55; color: rgba(232,237,245,.86); }
.g-bgx-help .g-keys { display: flex; flex-wrap: wrap; justify-content: center; gap: 6px 20px; margin: 0 0 18px; font-size: 11px; color: ${DIM}; }
.g-bgx-help kbd { font-family: inherit; font-weight: 700; font-size: 10px; padding: 2px 6px; margin-right: 6px; border-radius: 5px; border: 1px solid rgba(62,230,196,.5); background: rgba(62,230,196,.06); color: ${ACCENT}; }
/* A phone on its side: the pictures beside their words, two and two. */
@media (max-height: 560px) and (min-width: 641px) {
  .g-bgx-help { padding: 18px 22px; }
  .g-bgx-tiles { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px 26px; margin: 14px 0 16px; }
  .g-bgx-tiles section { display: grid; grid-template-columns: 128px 1fr; grid-template-rows: 1fr auto auto 1fr; column-gap: 14px; }
  .g-bgx-tiles .g-bgx-fig { grid-row: 1 / -1; align-self: center; } .g-bgx-tiles h3 { grid-area: 2 / 2; margin: 0 0 3px; } .g-bgx-tiles p { grid-area: 3 / 2; font-size: 11px; line-height: 1.45; }
  .g-bgx-help .g-keys { margin-bottom: 14px; }
}
@media (max-width: 640px) {
  .g-bgx-pick { padding: 18px 14px 16px; }
  .g-bgx-levels { grid-template-columns: 1fr; gap: 8px; margin: 14px 0; }
  .g-bgx-levels label { display: grid; grid-template-columns: 116px 1fr; grid-template-rows: 1fr auto auto 1fr; column-gap: 12px; padding: 7px; }
  .g-bgx-levels .g-bgx-fig { grid-row: 1 / -1; } .g-bgx-levels b { grid-area: 2 / 2; margin: 0 0 2px; } .g-bgx-levels b + span { grid-area: 3 / 2; margin: 0; font-size: 11px; }
  .g-bgx-help { padding: 12px 14px 10px; }
  .g-bgx-tiles { grid-template-columns: 1fr; gap: 10px; margin: 12px 0; }
  .g-bgx-tiles section { display: grid; grid-template-columns: 132px 1fr; grid-template-rows: 1fr auto auto 1fr; column-gap: 12px; }
  .g-bgx-tiles .g-bgx-fig { grid-row: 1 / -1; align-self: center; } .g-bgx-tiles h3 { grid-area: 2 / 2; margin: 0 0 3px; } .g-bgx-tiles p { grid-area: 3 / 2; font-size: 11px; line-height: 1.45; }
}
@media (max-height: 520px) and (min-width: 641px) {
  .g-bgx-pick { padding: 12px 16px; } .g-bgx-levels { margin: 10px 0; } .g-bgx-levels b { margin: 8px 4px 2px; } .g-bgx-levels b + span { font-size: 11px; line-height: 1.35; margin: 0 4px; }
  .g-bgx-levels .g-bgx-fig { aspect-ratio: 2.7; }
}`;
