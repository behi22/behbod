// The kit pick, remembered in this browser, and the swatches on the games' start cards.
import { KITS, kitById } from './pure/kits.js';
import { h, injectStyles, ACCENT, DIM } from './ui.js';

const KEY = 'loft.kit';
const STYLE = { id: 'kit', css: `
.g-kit { margin: 0 0 14px; }
.g-kit-name { font-size: 11px; color: ${DIM}; letter-spacing: .06em; margin-bottom: 7px; }
.g-kit-row { display: flex; gap: 8px; justify-content: center; flex-wrap: wrap; }
.g-kit-sw { position: relative; width: 32px; height: 32px; padding: 0; border-radius: 50%; border: 1px solid rgba(255,255,255,.3); cursor: pointer; flex: none;
  transition: transform .12s; }
/* Lines, not a hard shadow, which is slow to its first showing (test/opens.js). */
.g-kit-sw::before { content: ''; position: absolute; inset: -3px; border: 2px solid transparent; border-radius: 50%; outline: 2px solid transparent; transition: border-color .12s, outline-color .12s; pointer-events: none; }
.g-kit-sw[aria-pressed="true"] { transform: scale(1.06); } .g-kit-sw[aria-pressed="true"]::before { border-color: #05070b; outline-color: ${ACCENT}; }
.g-kit-sw:focus-visible { outline: 2px solid ${ACCENT}; outline-offset: 4px; }
@media (hover: hover) { .g-kit-sw:hover { transform: scale(1.1); } }
@media (pointer: coarse) { .g-kit-sw { width: 38px; height: 38px; } }
` };

let current = null;
export function kitId() {
  if (current) return current;
  let saved = null;
  try { saved = localStorage.getItem(KEY); } catch (e) { saved = null; }
  return (current = kitById(saved).id);
}
export function setKit(id) {
  current = home = kitById(id).id;
  try { localStorage.setItem(KEY, current); } catch (e) { /* kept for this visit only */ }
  return current;
}

function show(row) {
  const id = kitId();
  row.querySelector('.g-kit-name').textContent = `Your kit: ${kitById(id).name}`;
  for (const s of row.querySelectorAll('.g-kit-sw')) s.setAttribute('aria-pressed', String(s.dataset.kit === id));
}

// Picking in one row updates every row on the page.
export function kitRow() {
  injectStyles(STYLE);
  const swatches = KITS.map(k => h('button', {
    class: 'g-kit-sw', type: 'button', title: k.name, 'aria-label': `${k.name} kit`, 'data-kit': k.id,
    style: `background: linear-gradient(135deg, ${k.shirt} 0 60%, ${k.trim} 60% 100%)`,
    onclick: () => { setKit(k.id); document.querySelectorAll('.g-kit').forEach(show); },
  }));
  const row = h('div', { class: 'g-kit' }, h('div', { class: 'g-kit-name' }), h('div', { class: 'g-kit-row', role: 'group', 'aria-label': 'BEHI FC kit' }, swatches));
  show(row);
  return row;
}

// The 3D match's picks: the bots' kit and the difficulty, beside BEHI FC's kit above.
const AWAY = 'loft.kitAway', LEVEL = 'loft.level';
const read = (k, d) => { try { return localStorage.getItem(k) || d; } catch (e) { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* kept for this visit only */ } };
let away = null, level = null;
export const awayKitId = () => (away ||= read(AWAY, 'night'));
export const setAwayKit = id => { away = id; write(AWAY, id); return id; };
export const LEVELS = ['easy', 'normal', 'hard'];
export const levelId = () => (level ||= LEVELS.includes(read(LEVEL, 'normal')) ? read(LEVEL, 'normal') : 'normal');
export const setLevel = id => { level = LEVELS.includes(id) ? id : 'normal'; write(LEVEL, level); return level; };
// BEHI FC's kit for the 3D match: the same pick as the games' (any of the eight; Striker 22 reads the first six).
let home = null;
export const homeKitId = () => (home ||= read(KEY, 'home'));
export const setHomeKit = id => { home = id; current = null; write(KEY, id); return id; };
