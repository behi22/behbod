// The penalties' line: five balls marked as the kicks are taken, what just happened, and what to press.
import { verdict, TO_WIN, KICKS } from './pure/penalties.js';

const MONO = "'JetBrains Mono', ui-monospace, Menlo, Consolas, monospace";
const WORD = { goal: 'GOAL', saved: 'SAVED', wide: 'WIDE', over: 'OVER THE BAR' };
const ICON = { g: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.8 8.6l2.7 2.7 5.7-6"/></svg>', m: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5 5l6 6M11 5l-6 6"/></svg>' };

export const CSS = `
.pen-hud { position: fixed; inset: 0; z-index: 25; pointer-events: none; font-family: ${MONO}; color: #e8edf5; }
/* Low in the middle, under the ball; where the window is too short for that, made compact, else low on the right, else at the top. */
.pen-hud .line { position: absolute; left: 50%; bottom: calc(12px + env(safe-area-inset-bottom, 0px)); transform: translateX(-50%); width: max-content; max-width: calc(100% - 24px); box-sizing: border-box;
  padding: 8px 16px 9px; border-radius: 14px; display: grid; gap: 7px; justify-items: center;
  background: rgba(10,13,20,.84); border: 1px solid rgba(255,255,255,.1); backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px); box-shadow: 0 10px 30px rgba(0,0,0,.35); }
.pen-hud.compact .line { display: flex; flex-wrap: wrap; justify-content: center; align-items: center; gap: 4px 16px; padding: 5px 12px 6px; }
.pen-hud.compact .leave { padding: 3px 12px; }
.pen-hud.side .line { left: auto; right: calc(12px + env(safe-area-inset-right, 0px)); transform: none; }
/* Under the house's name and links at the top left. */
.pen-hud.top .line { bottom: auto; top: calc(44px + env(safe-area-inset-top, 0px)); }
.pen-hud .row { display: flex; align-items: center; gap: 14px; }
.pen-hud .lab { font-size: 10px; letter-spacing: .18em; color: #8a93a6; }
.pen-hud.tap .lab { display: none; }
.pen-hud .pips { display: flex; gap: 8px; }
.pen-hud .pip { width: 22px; height: 22px; border-radius: 50%; box-sizing: border-box; border: 1.5px solid rgba(255,255,255,.28); display: grid; place-items: center; }
.pen-hud .pip svg { width: 14px; height: 14px; fill: none; stroke: #05070b; stroke-width: 2.6; stroke-linecap: round; stroke-linejoin: round; }
.pen-hud .pip.g { background: #3ee6c4; border-color: #3ee6c4; box-shadow: 0 0 10px rgba(62,230,196,.4); }
.pen-hud .pip.m { background: #ff4d5e; border-color: #ff4d5e; }
.pen-hud .pip.cur { border-color: #3ee6c4; animation: ph-ring 1.4s ease-in-out infinite; }
.pen-hud .pip.off { opacity: .3; border-style: dashed; }
.pen-hud .pip.new { animation: ph-pop .45s cubic-bezier(.2,1.4,.4,1); }
.pen-hud .msg { display: flex; align-items: baseline; gap: 12px; font-size: 15px; font-weight: 800; letter-spacing: .22em; animation: ph-up .25s ease-out; }
.pen-hud .msg span { letter-spacing: .14em; color: #e8edf5; text-shadow: none; }
.pen-hud .good { color: #3ee6c4; text-shadow: 0 0 14px rgba(62,230,196,.45); }
.pen-hud .bad { color: #ff8a3d; text-shadow: 0 0 14px rgba(255,138,61,.4); }
.pen-hud .hint { display: flex; align-items: center; justify-content: center; white-space: nowrap; font-size: 12px; color: #cfd6e2; }
.pen-hud .hint i { display: inline-block; width: 16px; }
.pen-hud .dim { color: #8a93a6; }
.pen-hud kbd { font: 700 11px/1 ${MONO}; padding: 3px 6px; border-radius: 5px; border: 1px solid rgba(62,230,196,.5); background: rgba(62,230,196,.06); color: #3ee6c4; margin-right: 7px; }
.pen-hud .leave { pointer-events: auto; font: 600 12px ${MONO}; color: #e8edf5; background: rgba(255,255,255,.06); border: 1px solid rgba(255,255,255,.22); border-radius: 999px; padding: 6px 14px; cursor: pointer; }
@keyframes ph-pop { 0% { transform: scale(.3); } 60% { transform: scale(1.3); } 100% { transform: scale(1); } }
@keyframes ph-ring { 50% { box-shadow: 0 0 0 4px rgba(62,230,196,.18); } }
@keyframes ph-up { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: none; } }
@media (prefers-reduced-motion: reduce) { .pen-hud * { animation: none !important; } }
`;

const k = t => `<kbd>${t}</kbd>`;
// Phones have no Esc, so there the line has its own Leave button, in every phase.
const leave = '<i></i><button class="leave" type="button">Leave</button>';
function hint(s) {
  if (s.phase === 'calling') return `<span class="dim">BH-22 is on its way to the goal</span>${s.touch ? leave : ''}`;
  if (s.phase === 'done') return s.touch ? `Tap to play again${leave}` : `${k('E')}play again<i></i>${k('Esc')}leave`;
  return s.touch ? `Tap where to shoot${leave}` : `<span class="dim">Aim: mouse or WASD</span><i></i>${k('Click')}${k('Space')}shoot<i></i>${k('Esc')}leave`;
}
// Whether two boxes on the screen ({ left, top, right, bottom }) are at least `gap` apart.
export const apart = (a, b, gap = 0) => a.left >= b.right + gap || a.right <= b.left - gap || a.top >= b.bottom + gap || a.bottom <= b.top - gap;
// Where the line may sit, tried in turn: low in the middle, there made compact (one row where it fits), low on the right,
// at the top.
export const SEATS = ['', 'compact', 'side', 'top'];

// `s`: { kicks: ['goal', 'saved', ...], phase: 'calling' | 'aim' | 'result' | 'done', touch }.
export function penLine(s) {
  const v = verdict(s.kicks), last = s.kicks.length - 1;
  const pips = Array.from({ length: KICKS }, (_, i) => {
    const r = s.kicks[i], c = r ? (r === 'goal' ? 'g' : 'm') : '';
    const cls = ['pip', c, !r && i === s.kicks.length && s.phase === 'aim' && 'cur', !r && s.phase === 'done' && 'off', r && i === last && s.phase === 'result' && 'new'].filter(Boolean).join(' ');
    return `<span class="${cls}">${c ? ICON[c] : ''}</span>`;
  }).join('');
  const word = s.phase === 'result' && `<div class="msg ${s.kicks[last] === 'goal' ? 'good' : 'bad'}">${WORD[s.kicks[last]]}</div>`;
  const msg = word ? (s.touch ? `<div class="hint">${word}${leave}</div>` : word)
    : s.phase === 'done' ? `<div class="msg ${v.over === 'win' ? 'good' : 'bad'}">${v.over === 'win' ? 'YOU WIN' : 'YOU LOSE'}<span>${v.goals} : ${v.missed}</span></div><div class="hint">${hint(s)}</div>`
      : `<div class="hint">${hint(s)}</div>`;
  return `<div class="line"><div class="row"><span class="lab">PENALTIES</span><span class="pips">${pips}</span><span class="lab">FIRST TO ${TO_WIN}</span></div>${msg}</div>`;
}
