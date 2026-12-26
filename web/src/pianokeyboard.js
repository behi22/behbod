// The piano's keyboard on the screen: the keys, going down as they sound; the letters that play them and the part they reach; and
// on a small screen the whole of it in little, to move along. Fingers, a pen and the mouse play it.
import { keyboard, keyAt, strength, rangeOf, windowFor, windowEnd, isBlack } from './pure/pianokeys.js';

// Keys go down by top and height and light up by --lit in plain colours: a new way of drawing (a layer of its own, a gradient of
// mixed or faded colours) costs the browser up to a quarter of a second the first time it is seen.
export const KEYS_CSS = `
@property --lit { syntax: '<number>'; inherits: false; initial-value: 0; }
.ps-board { position: relative; z-index: 2; flex: none; pointer-events: auto; }
.ps-keys { position: relative; height: clamp(76px, 11.5vh, 116px); touch-action: none; cursor: pointer; background: #0a0b0f; overflow: hidden; }
.ps-keys::after { content: ''; position: absolute; inset: 0 0 auto; height: 9px; z-index: 3; pointer-events: none; background: linear-gradient(#05070b, rgba(5, 7, 11, .75) 34%, rgba(5, 7, 11, 0)); }
.ps-k { position: absolute; top: 0; box-sizing: border-box; transition: top .16s cubic-bezier(.3, .9, .4, 1), height .16s cubic-bezier(.3, .9, .4, 1); }
.ps-k i { position: absolute; inset: 0; border-radius: inherit; pointer-events: none; transition: --lit .2s; }
.ps-w { height: calc(100% - 4px); border-radius: 0 0 4px 4px; background: linear-gradient(#d9d5ca, #f0ede4 14%, #f8f6f0 74%, #ece8dd 94%, #cfcabd); box-shadow: inset 1px 0 0 rgba(255, 255, 255, .5), inset -1px 0 0 rgba(60, 54, 40, .22); }
.ps-x { height: 62%; z-index: 1; border-radius: 0 0 4px 4px; background: linear-gradient(90deg, #07080a, #2b2e36 14%, #191b20 30%, #15171b 72%, #25282f 86%, #060709); box-shadow: 0 5px 5px -1px rgba(0, 0, 0, .55), 2px 3px 4px rgba(0, 0, 0, .35); }
.ps-x::after { content: ''; position: absolute; left: 0; right: 0; bottom: 0; height: 9px; border-radius: 0 0 4px 4px; background: linear-gradient(#3a3e48, #101216 45%, #050608); transition: height .16s cubic-bezier(.3, .9, .4, 1); }
.ps-k.on { transition-duration: .045s; } .ps-k.on i { --lit: 1; transition-duration: .04s; } .ps-k.on::after { transition-duration: .045s; }
.ps-w.on { height: calc(100% - .5px); box-shadow: inset 4px 0 6px -3px rgba(20, 18, 12, .55), inset -4px 0 6px -3px rgba(20, 18, 12, .55), inset 0 9px 10px -6px rgba(20, 18, 12, .5); }
.ps-x.on { top: 3px; box-shadow: 0 1px 2px rgba(0, 0, 0, .7); } .ps-x.on::after { height: 3px; }
.ps[data-press="wash"] .ps-w i { background: linear-gradient(transparent 8%, rgba(var(--rgb), calc(.34 * var(--lit))) 46%, rgba(var(--rgb), calc(.78 * var(--lit)))); }
.ps[data-press="wash"] .ps-x i { background: linear-gradient(transparent 26%, rgba(var(--rgb), calc(.45 * var(--lit))) 62%, rgba(var(--rgb), var(--lit)) 97%); }
.ps[data-press="under"] .ps-w i { box-shadow: inset 2.5px 0 0 -.5px rgba(var(--rgb), var(--lit)), inset -2.5px 0 0 -.5px rgba(var(--rgb), var(--lit)), inset 0 -6px 0 -1px rgba(var(--rgb), var(--lit)), inset 0 -26px 22px -18px rgba(var(--rgb), calc(.7 * var(--lit))); }
.ps[data-press="under"] .ps-x.on { box-shadow: 0 0 0 2px rgb(var(--rgb)), 0 3px 12px 2px rgba(var(--rgb), .8); }
.ps[data-press="touch"] .ps-k i { inset: auto auto 15px 50%; width: 8px; height: 8px; margin-left: -4px; border-radius: 50%; background: radial-gradient(circle, rgba(255, 255, 255, calc(.5 * var(--lit))), rgba(var(--rgb), var(--lit)) 40%, rgba(var(--rgb), var(--lit)) 58%, transparent 71%); transition: --lit .25s, width .25s, height .25s, margin .25s, bottom .25s; }
.ps[data-press="touch"] .ps-w.on i { bottom: 9px; width: 20px; height: 20px; margin-left: -10px; } .ps[data-press="touch"] .ps-x.on i { bottom: 11px; width: 15px; height: 15px; margin-left: -7.5px; } .ps[data-press="touch"] .ps-k.on i { transition: --lit .04s, width .13s, height .13s, margin .13s, bottom .13s; }
.ps-k.next i { --lit: 1; animation: ps-ask 1.2s ease-in-out infinite; } .ps-k.given i { --lit: .55; }
.ps .ps-w.next i, .ps .ps-w.given i { inset: 0; width: auto; height: auto; margin: 0; border-radius: inherit; background: linear-gradient(transparent 20%, rgba(var(--rgb), calc(.46 * var(--lit)))); box-shadow: inset 0 0 0 2.5px rgba(var(--rgb), var(--lit)); }
.ps .ps-x.next i, .ps .ps-x.given i { inset: 0; width: auto; height: auto; margin: 0; border-radius: inherit; background: linear-gradient(transparent 30%, rgba(var(--rgb), calc(.5 * var(--lit)))); box-shadow: inset 0 0 0 2px rgba(var(--rgb), var(--lit)); }
@keyframes ps-ask { 50% { --lit: .55; } }
.ps-k span { position: absolute; left: 0; right: 0; bottom: 8px; z-index: 1; text-align: center; font-weight: 700; font-size: 14px; line-height: 1; color: #1b222d; pointer-events: none; } .ps-x span { bottom: 14px; font-size: 12px; color: #fff; }
.ps-rail { position: relative; height: 43px; background: #0b0f16; border-top: 1px solid rgba(255, 255, 255, .07); overflow: hidden; }
.ps-part { position: absolute; top: 0; bottom: 0; box-sizing: border-box; transition: left .22s cubic-bezier(.2, .8, .3, 1), width .22s; touch-action: none; }
.ps-part > button { position: absolute; top: 0; bottom: 0; width: 30px; padding: 0; border: 0; background: none; color: #dfe6f0; font-size: 19px !important; line-height: 1; display: grid; place-items: center; z-index: 3; } .ps-part > button:hover { color: var(--a); } .ps-part > button:disabled { opacity: .25; cursor: default; }
.ps-part > button:first-of-type { right: 100%; } .ps-part > button:last-of-type { left: 100%; }
.ps[data-letters="rail"] .ps-part { background: rgba(255, 255, 255, .07); border-radius: 7px 7px 0 0; box-shadow: inset 0 2px 0 var(--c); cursor: grab; } .ps[data-letters="rail"] .ps-part.moving { cursor: grabbing; }
.ps-part b { position: absolute; top: 22px; width: 18px; margin-left: -9px; text-align: center; font-size: 13px; line-height: 18px; border-radius: 4px; color: #10151d; background: #ece8dd; pointer-events: none; } .ps-part b.k { top: 5px; color: #fff; background: #000; box-shadow: 0 0 0 1px rgba(255, 255, 255, .28); }
.ps[data-letters="keys"] .ps-rail { height: 26px; background: linear-gradient(rgba(6, 9, 14, 0), rgba(6, 9, 14, .8)); border: 0; } .ps[data-letters="keys"] .ps-part::before { content: ''; position: absolute; inset: 14px 1px 0; border: 2px solid var(--c); border-bottom: 0; border-radius: 5px 5px 0 0; }
.ps-part em { display: none; font-style: normal; font-weight: 700; font-size: 12px; white-space: nowrap; } .ps[data-letters="keys"] .ps-part em { display: grid; place-items: center; position: absolute; left: 50%; top: 2px; height: 24px; padding: 0 9px; transform: translateX(-50%); border-radius: 7px; background: #0b0f16; color: #eef3fa; cursor: grab; }
.ps[data-letters="light"] .ps-rail { position: absolute; inset: 0; height: auto; z-index: 4; background: none; border: 0; pointer-events: none; } .ps[data-letters="light"] .ps-part { box-shadow: inset 0 3px 0 var(--c); } .ps-veil { display: none; } .ps[data-letters="light"] .ps-veil { display: block; position: absolute; top: 0; bottom: 0; box-shadow: 0 0 0 4000px rgba(5, 7, 11, .56); transition: left .22s cubic-bezier(.2, .8, .3, 1), width .22s; } .ps[data-letters="light"] .ps-part > button { pointer-events: auto; top: 50%; bottom: auto; width: 32px; height: 32px; margin: -16px 6px 0; border-radius: 50%; background: #0b0f16; box-shadow: 0 0 0 1px rgba(255, 255, 255, .22); }
.ps[data-letters="light"] .ps-w span { font-size: 17px; bottom: 9px; } .ps[data-letters="light"] .ps-x span { font-size: 13px; }
.ps-map { position: relative; height: 40px; margin: 0 8px; } .ps-map canvas { position: absolute; left: 0; right: 0; top: 9px; width: 100%; height: 22px; border-radius: 3px; }
.ps-map input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: ew-resize; touch-action: none; } .ps-map:focus-within { outline: 2px solid var(--a); border-radius: 6px; }
@media (prefers-reduced-motion: reduce) { .ps-k.next i { animation: none; } .ps-k, .ps-k i, .ps-k::after, .ps-part { transition-duration: .01s !important; } }
@media (max-height: 520px) and (orientation: landscape) { .ps-keys { height: 88px; } .ps-map { height: 30px; } .ps-map canvas { top: 5px; height: 20px; } }
`;
const make = (tag, cls = '', ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; };

// The board's own small picture: every key as a line, the lit ones in their colour, and the part in view framed.
function drawMap(c, lit, lo, hi) {
  const w = c.clientWidth, h = c.clientHeight; if (!w) return;
  if (c.width !== w * 2) { c.width = w * 2; c.height = h * 2; }
  const g = c.getContext('2d'), all = keyboard(); g.setTransform(2, 0, 0, 2, 0, 0); g.clearRect(0, 0, w, h);
  for (const k of all.keys) { g.fillStyle = lit.get(k.m) || (k.black ? '#11141a' : '#c9ccd0'); g.fillRect(k.x * w + 0.3, 0, k.w * w - 0.6, k.black ? h * 0.6 : h); }
  const a = all.at(lo).x * w, b = (all.at(hi).x + all.at(hi).w) * w;
  g.fillStyle = 'rgba(5, 8, 12, .62)'; g.fillRect(0, 0, a, h); g.fillRect(b, 0, w - b, h); g.lineWidth = 2; g.strokeStyle = '#fff'; g.strokeRect(a + 1, 1, b - a - 2, h - 2);
}

// `on.down(key, how hard)`, `on.up(key)`, `on.shift(octaves, hand)`; `ink`: the colour of each hand's keys.
export function makeKeyboard({ on, ink, look, wide }) {
  const rgb = Object.fromEntries(Object.entries(ink).map(([who, hex]) => [who, [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)).join(', ')]));
  const keys = make('div', 'ps-keys'), little = make('canvas'), slide = make('input'), map = make('div', 'ps-map', little, slide), rail = make('div', 'ps-rail'), root = make('div', 'ps-board', map, rail, keys);
  keys.setAttribute('role', 'group'); keys.setAttribute('aria-label', 'Piano keys');
  Object.assign(slide, { type: 'range', min: 0, step: 1 }); slide.setAttribute('aria-label', 'Which part of the keyboard'); slide.addEventListener('input', () => { from = keyboard().keys[+slide.value].m; build(); });
  let board = keyboard(), dom = new Map(), from = 48, small = false, letters = new Map(), printed = '', state = {}, seen = '';
  // Which keys are on the screen: all 88, or on a small one the song's own while it plays, and keys a finger can hit when you play.
  function build() {
    const w = wide(), few = w / 52 < 15; small = few && state.mode !== 'listen';
    if (small) { const whites = Math.max(8, Math.floor(w / 44)); from = windowFor([], whites, from); board = keyboard(from, windowEnd(from, whites)); slide.max = 52 - whites; slide.value = keyboard().keys.findIndex(k => k.m === from); }
    else board = few && state.data ? keyboard(...rangeOf(state.data.low, state.data.high).map((m, i) => (isBlack(m) ? m + (i ? 1 : -1) : m))) : keyboard();
    map.hidden = !small;
    const id = `${board.lo}-${board.hi}`;
    if (keys.dataset.board !== id) {
      keys.dataset.board = id; dom = new Map(); seen = '';
      keys.replaceChildren(...board.keys.map(k => { const d = make('div', `ps-k ${k.black ? 'ps-x' : 'ps-w'}`, make('i')), gap = k.black ? 0 : 0.6; d.style.left = `calc(${k.x * 100}% + ${gap}px)`; d.style.width = `calc(${k.w * 100}% - ${2 * gap}px)`; d.dataset.m = k.m; d.setAttribute('aria-hidden', 'true'); dom.set(k.m, d); return d; }));
    }
    print(); if (small) drawMap(little, new Map(), board.lo, board.hi);
  }
  // The letters, on the keys or on the rail over them, and the part of the keyboard each hand's row reaches.
  const parts = [0, 1].map(row => {
    const move = (d, say) => { const b = make('button', '', d < 0 ? '\u2039' : '\u203a'); b.type = 'button'; b.setAttribute('aria-label', say); b.addEventListener('click', e => { on.shift(d, row); if (e.detail) b.blur(); }); return b; };
    const el = make('div', 'ps-part'), name = make('em'), lower = move(-1, 'Letters an octave lower'), higher = move(1, 'Letters an octave higher');
    // Drawn along by its middle it goes from octave to octave under the hand.
    let grip = null;
    el.addEventListener('pointerdown', e => { if (e.target.closest('button') || e.button > 0) return; e.preventDefault(); grip = e.clientX; el.setPointerCapture(e.pointerId); el.classList.add('moving'); });
    el.addEventListener('pointermove', e => { if (grip === null) return; const octave = (7 / board.whites) * keys.clientWidth, d = Math.round((e.clientX - grip) / octave); if (d) { grip += d * octave; on.shift(d, row); } });
    const drop = () => { grip = null; el.classList.remove('moving'); }; el.addEventListener('pointerup', drop); el.addEventListener('pointercancel', drop);
    return { el, name, lower, higher };
  });
  const veil = make('div', 'ps-veil');
  function print() {
    const room = wide() / board.whites, id = `${keys.dataset.board} ${room} ${[...letters].map(([m, l]) => m + l.letter + l.row).join()}`;
    rail.hidden = !letters.size; if (id === printed) return; printed = id;
    const onKeys = look.letters !== 'rail';
    for (const [m, d] of dom) { const l = onKeys && letters.get(m), was = d.querySelector('span'); if (l) { if (was) was.textContent = l.letter; else d.append(make('span', '', l.letter)); } else was?.remove(); }
    const two = [...letters.values()].some(l => !l.row);
    const reach = [...letters.keys()].map(m => board.at(m)).filter(Boolean), left = Math.min(...reach.map(k => k.x)), right = Math.max(...reach.map(k => k.x + k.w));
    veil.style.left = `${left * 100}%`; veil.style.width = `${(right - left) * 100}%`;
    rail.replaceChildren(veil, ...parts.flatMap((p, row) => {
      const mine = [...letters].filter(([m, l]) => l.row === row && board.at(m)); if (!mine.length) return [];
      const xs = mine.map(([m]) => board.at(m)), a = Math.min(...xs.map(k => k.x)), z = Math.max(...xs.map(k => k.x + k.w));
      p.el.style.left = `${a * 100}%`; p.el.style.width = `${(z - a) * 100}%`; p.el.style.setProperty('--c', two ? (row ? 'var(--r)' : 'var(--l)') : 'var(--a)');
      p.name.textContent = two ? (row ? 'Upper letters' : 'Lower letters') : 'Your letters';
      p.el.replaceChildren(p.lower, p.name, p.higher, ...(onKeys ? [] : mine.map(([m, l]) => { const k = board.at(m), b = make('b', k.black ? 'k' : '', l.letter); b.style.left = `${((k.x + k.w / 2 - a) / (z - a)) * 100}%`; return b; })));
      return [p.el];
    }));
  }
  // Fingers, a pen or the mouse on the keys: each its own note, and sliding along strikes every key it comes to.
  const held = new Map(), under = e => { const r = keys.getBoundingClientRect(), y = (e.clientY - r.top) / r.height; return { m: keyAt(board, (e.clientX - r.left) / r.width, y), y }; };
  keys.addEventListener('pointerdown', e => { if (e.button > 0) return; e.preventDefault(); const { m, y } = under(e); keys.setPointerCapture(e.pointerId); held.set(e.pointerId, m); if (m) on.down(m, e.pointerType === 'pen' && e.pressure ? 0.3 + 0.7 * e.pressure : strength(y)); });
  keys.addEventListener('pointermove', e => { if (!held.has(e.pointerId)) return; const { m, y } = under(e), was = held.get(e.pointerId); if (m === was) return; if (was) on.up(was); held.set(e.pointerId, m); if (m) on.down(m, strength(y)); });
  const end = e => { const m = held.get(e.pointerId); held.delete(e.pointerId); if (m) on.up(m); };
  keys.addEventListener('pointerup', end); keys.addEventListener('pointercancel', end);
  return {
    root, build, get board() { return board; },
    show(s) { const was = state; state = s; if (s.letters) letters = s.letters; if (was.mode !== s.mode || was.data !== s.data) build(); else print(); if (s.reach) for (const [row, p] of parts.entries()) { const o = s.reach[s.reach.length > 1 ? row : 0]; p.lower.disabled = o <= -4; p.higher.disabled = o >= 3; const beside = s.reach.length > 1 && s.reach[0] >= s.reach[1] - 1; (row ? p.lower : p.higher).hidden = beside; } },
    // Brings keys into the part in view, and says which of them are.
    reach(midis) { if (!small) return midis; const w = windowFor(midis, board.whites, from); if (w !== from) { from = w; build(); } return midis.filter(m => m >= board.lo && m <= board.hi); },
    // `now`: each key that is down and whose, `asked`: the keys wanted next, `given`: those the house takes.
    light(now, asked, given) {
      const id = `${[...now].join()} ${[...asked].join()} ${[...given].join()}`; if (id === seen) return; seen = id;
      for (const [m, d] of dom) {
        const c = now.get(m), n = !c && asked.get(m), q = !c && !n && given.get(m), who = c || n || q;
        d.classList.toggle('on', !!c); d.classList.toggle('next', !!n); d.classList.toggle('given', !!q); if (who) d.style.setProperty('--rgb', rgb[who]);
      }
      if (small) drawMap(little, new Map([...given, ...asked, ...now].map(([m, who]) => [m, ink[who]])), board.lo, board.hi);
    },
  };
}
