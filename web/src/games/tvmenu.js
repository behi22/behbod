// The TV's menu: the match's setup (both sides' kits, side by side, and the difficulty) and the three things to do
// with it: play the whole of BEHI FC, play in goal, or watch the save of the week. A kit one side wears is not for the
// other, nor one the eye would mix up with it.
import { MATCH_KITS, matchKitById, clashes, pairKits } from './pure/kits.js';
import { homeKitId, awayKitId, setHomeKit, setAwayKit, levelId, setLevel, LEVELS } from './kit.js';
import { h, button, injectStyles, ACCENT, PURPLE, DIM, INK, MONO } from './ui.js';
import { looksFrom } from './pure/screens.js';

const STYLE = { id: 'tvmenu', css: `
.tv-menu { flex: 1; display: grid; grid-template-columns: minmax(0, 1.08fr) minmax(0, 1fr); gap: 18px; align-content: center; padding: 22px clamp(16px, 4vw, 48px); max-width: 1180px; width: 100%; margin: 0 auto; }
@media (max-width: 860px) { .tv-menu { grid-template-columns: 1fr; align-content: start; } }
.tv-card { position: relative; border-radius: 14px; background: rgba(8,12,18,.96); border: 1px solid rgba(62,230,196,.28); padding: 18px; animation: g-pop .28s cubic-bezier(.2,1.4,.4,1); }
.tv-eyebrow { font-size: 10.5px; letter-spacing: .16em; text-transform: uppercase; color: ${DIM}; }
.tv-card h2 { margin: 4px 0 4px; font-size: 17px; letter-spacing: .1em; color: ${INK}; }
.tv-card p { margin: 0; color: ${DIM}; font-size: 12px; }
.tv-vs { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: 8px; margin: 14px 0 10px; padding: 12px 10px 10px; border-radius: 12px;
  background: radial-gradient(120% 90% at 50% 100%, rgba(62,230,196,.09), rgba(0,0,0,0) 60%), linear-gradient(180deg, rgba(255,255,255,.02), rgba(255,255,255,0)); border: 1px solid rgba(255,255,255,.06); }
.tv-side { text-align: center; }
.tv-side svg { display: block; width: 92px; height: 112px; margin: 0 auto 6px; transition: transform .25s cubic-bezier(.2,1.4,.4,1); filter: drop-shadow(0 8px 14px rgba(0,0,0,.45)); }
.tv-side.bump svg { transform: scale(1.06) rotate(-2deg); }
.tv-side b { display: block; font-size: 13px; letter-spacing: .14em; }
.tv-side span { font-size: 11px; color: ${DIM}; }
.tv-vs .v { font-size: 12px; font-weight: 800; letter-spacing: .2em; color: ${PURPLE}; }
.tv-row { margin-top: 12px; }
.tv-row .lab { display: flex; justify-content: space-between; font-size: 10.5px; letter-spacing: .14em; color: ${DIM}; margin-bottom: 7px; }
.tv-row .lab em { font-style: normal; color: #cfd6e2; letter-spacing: .04em; }
.tv-kits { display: grid; grid-template-columns: repeat(8, minmax(0, 1fr)); gap: 6px; }
@media (max-width: 420px) { .tv-kits { grid-template-columns: repeat(4, minmax(0, 1fr)); } }
.tv-kit { position: relative; aspect-ratio: 5 / 6; padding: 4px 2px 2px; border-radius: 9px; border: 1px solid rgba(255,255,255,.1); background: rgba(255,255,255,.025); cursor: pointer; transition: border-color .15s, background .15s, transform .15s, opacity .15s; }
.tv-kit svg { display: block; width: 100%; height: 100%; }
.tv-kit[aria-checked="true"] { border-color: ${ACCENT}; background: rgba(62,230,196,.1); box-shadow: 0 0 0 1px ${ACCENT} inset, 0 0 16px rgba(62,230,196,.18); }
.tv-kit:disabled { cursor: not-allowed; opacity: .28; filter: grayscale(.6); }
.tv-kit:disabled::after { content: ''; position: absolute; right: 4px; top: 4px; width: 12px; height: 12px; border-radius: 50%; background: #05070b; border: 1px solid rgba(255,255,255,.35);
  box-shadow: inset 0 0 0 3px #05070b; }
.tv-kit:focus-visible { outline: 2px solid ${ACCENT}; outline-offset: 2px; }
@media (hover: hover) { .tv-kit:not(:disabled):hover { transform: translateY(-2px); border-color: rgba(62,230,196,.6); } }
.tv-level { position: relative; display: grid; grid-template-columns: repeat(3, 1fr); padding: 4px; border-radius: 999px; background: rgba(255,255,255,.04); border: 1px solid rgba(255,255,255,.1); }
.tv-level i { position: absolute; top: 4px; bottom: 4px; left: 4px; width: calc((100% - 8px) / 3); border-radius: 999px; background: ${ACCENT}; box-shadow: 0 0 18px rgba(62,230,196,.35);
  transition: transform .32s cubic-bezier(.3,1.3,.5,1); }
.tv-level button { position: relative; z-index: 1; font: 700 12px ${MONO}; letter-spacing: .1em; color: ${DIM}; background: none; border: 0; padding: 9px 0; border-radius: 999px; cursor: pointer; transition: color .2s; }
.tv-level button[aria-checked="true"] { color: #05070b; }
.tv-level button:focus-visible { outline: 2px solid ${ACCENT}; outline-offset: 2px; }
.tv-note { margin-top: 7px; font-size: 11px; color: ${DIM}; min-height: 16px; }
.tv-modes { display: grid; gap: 12px; align-content: center; }
.tv-mode { display: grid; grid-template-columns: auto 1fr auto; gap: 14px; align-items: center; padding: 16px; }
.tv-mode .ic { width: 44px; height: 44px; border-radius: 12px; display: grid; place-items: center; background: rgba(62,230,196,.08); border: 1px solid rgba(62,230,196,.35); color: ${ACCENT}; }
.tv-mode.k .ic { background: rgba(180,156,255,.08); border-color: rgba(180,156,255,.4); color: ${PURPLE}; }
@media (hover: hover) { .tv-mode:hover { border-color: ${ACCENT}; box-shadow: 0 0 40px rgba(62,230,196,.1); } }

.tva.tv-menu { align-items: stretch; }
.tva .tv-modes { align-content: stretch; grid-auto-rows: 1fr; }
.tva .tv-mode .ic { width: 52px; height: 52px; border-radius: 14px; }
.tva .tv-kit { background: radial-gradient(circle at 50% 46%, rgba(255,255,255,.2), rgba(255,255,255,.04) 64%); }
.tva .tv-kit:disabled { opacity: 1; filter: none; cursor: not-allowed; background: rgba(255,255,255,.02); border-style: dashed; }
.tva .tv-kit:disabled svg { opacity: .32; }
.tva .tv-kit:disabled::after { display: none; }
.tva .tv-kit .tk { position: absolute; left: 0; right: 0; bottom: 5px; display: flex; justify-content: center; align-items: center; gap: 3px; font: 700 8.5px ${MONO}; letter-spacing: .12em; color: #cfd6e2; }
.tva .tv-kit .tk svg { width: 9px; height: 9px; }
@media (max-width: 860px) { .tva.tv-menu { grid-template-columns: minmax(0, 1fr); } .tva .tv-card { min-width: 0; }
  .tva .tv-kits { display: flex; gap: 8px; overflow-x: auto; scroll-snap-type: x mandatory; padding: 2px 2px 8px; margin: 0 -2px; scrollbar-width: thin; }
  .tva .tv-kit { flex: 0 0 66px; scroll-snap-align: start; } .tva .tv-side svg { width: 72px; height: 88px; } .tva .tv-vs { margin: 10px 0 6px; padding: 10px 8px 8px; } .tva .tv-mode h2 { font-size: 15px; } }

.tvb.tv-menu { grid-template-columns: minmax(0, 1fr); max-width: 1000px; gap: 14px; }
.tvb .tv-card.set { padding: 16px 18px 18px; }
.tvb .top { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.tvb .tv-vs { margin: 10px 0 2px; padding: 12px 10px 12px; }
.tvb .team { display: grid; grid-template-columns: auto auto auto; grid-template-areas: "side side side" "prev dots next"; justify-content: center; align-items: center; gap: 10px 12px; }
.tvb .team .tv-side { grid-area: side; min-width: 0; } .tvb .arrow.p { grid-area: prev; } .tvb .arrow.n { grid-area: next; }
.tvb .team .tv-side svg { width: 104px; height: 127px; }
.tvb .arrow { width: 36px; height: 36px; border-radius: 50%; display: grid; place-items: center; border: 1px solid rgba(255,255,255,.16); background: rgba(255,255,255,.04); color: ${INK}; cursor: pointer; transition: border-color .15s, color .15s; }
.tvb .arrow:focus-visible { outline: 2px solid ${ACCENT}; outline-offset: 2px; }
@media (hover: hover) { .tvb .arrow:hover { border-color: ${ACCENT}; color: ${ACCENT}; } }
.tvb .dots { grid-area: dots; display: flex; justify-content: center; gap: 8px; }
.tvb .dot { position: relative; width: 18px; height: 18px; padding: 0; border-radius: 50%; border: 0; cursor: pointer; background: linear-gradient(135deg, var(--a) 0 58%, var(--b) 58% 100%); box-shadow: 0 0 0 1px rgba(255,255,255,.3); }
.tvb .dot[aria-checked="true"] { box-shadow: 0 0 0 2px #05070b, 0 0 0 4px ${ACCENT}; }
.tvb .dot:disabled { cursor: not-allowed; opacity: .3; }
.tvb .dot:disabled::after { content: ''; position: absolute; left: -2px; right: -2px; top: 50%; height: 2px; margin-top: -1px; background: #e8edf5; transform: rotate(-45deg); }
.tvb .dot:focus-visible { outline: 2px solid ${ACCENT}; outline-offset: 4px; }
.tvb .lvl { max-width: 460px; margin: 10px auto 0; }
.tvb .lvl .tv-note { text-align: center; }
.tvb .tv-modes { grid-template-columns: repeat(3, minmax(0, 1fr)); align-content: start; }
.tvb .tv-mode { grid-template-columns: auto minmax(0, 1fr); grid-template-rows: 1fr auto; align-items: start; }
.tvb .tv-mode .g-btn { grid-column: 1 / -1; width: 100%; }
@media (max-width: 860px) { .tvb .tv-modes { grid-template-columns: minmax(0, 1fr); gap: 10px; } .tvb .tv-mode { grid-template-columns: auto minmax(0, 1fr) auto; grid-template-rows: auto; align-items: center; padding: 12px 14px; } .tvb .tv-mode .g-btn { grid-column: auto; width: auto; }
  .tvb .tv-mode .ic { width: 38px; height: 38px; } .tvb .tv-mode .tv-eyebrow { display: none; } .tvb .tv-mode h2 { font-size: 15px; margin: 0 0 2px; } }
@media (max-width: 560px) { .tvb.tv-menu { padding: 12px 12px 18px; } .tvb .tv-card.set { padding: 14px 12px 14px; } .tvb .team .tv-side svg { width: 76px; height: 93px; }
  .tvb .team { grid-template-columns: auto minmax(0, 1fr) auto; grid-template-areas: "prev side next" "dots dots dots"; gap: 8px 2px; } .tvb .arrow { width: 28px; height: 28px; }
  .tvb .tv-vs { gap: 2px; padding: 10px 2px; } .tvb .dots { gap: 5px; } .tvb .dot { width: 14px; height: 14px; } .tvb .dot[aria-checked="true"] { box-shadow: 0 0 0 1.5px #05070b, 0 0 0 3px ${ACCENT}; }
  .tvb .tv-side b { font-size: 12px; } .tvb .tv-side span { font-size: 9.5px; white-space: nowrap; } }
` };

const ICONS = {
  team: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7l4 3-1.5 4.5h-5L8 10z"/><path d="M12 3v4M21 10h-5M3 10h5M7 19l2.5-4.5M17 19l-2.5-4.5"/></svg>',
  keeper: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 21v-6.5L4.5 10a1.5 1.5 0 0 1 2.6-1.5L9 11V5a1.5 1.5 0 0 1 3 0v5V3.5a1.5 1.5 0 0 1 3 0V10V5a1.5 1.5 0 0 1 3 0v8a8 8 0 0 1-3 6.2V21"/></svg>',
  replay: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v4.5h4.5"/><path d="M10 9l5 3-5 3z"/></svg>',
};
const LOCK = '<svg viewBox="0 0 10 10" aria-hidden="true"><rect x="1.5" y="4.5" width="7" height="5" rx="1" fill="currentColor"/><path d="M3 4.5V3a2 2 0 0 1 4 0v1.5" fill="none" stroke="currentColor" stroke-width="1.2"/></svg>';
const ARROW = d => `<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="${d ? 'M5 2l5 5-5 5' : 'M9 2L4 7l5 5'}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const LEVEL_NOTE = { easy: 'The bots ease off and their keeper is slower.', normal: 'A fair match.', hard: 'The bots press hard and their keeper reads you.' };

// A whole kit, drawn: shirt with its collar and cuffs in the trim, the number, shorts, socks and boots.
export function kitSvg(k, { num = '', keeper = false } = {}) {
  const shirt = keeper ? k.keeper : k.shirt, trim = keeper ? k.keeperTrim : k.trim, shorts = keeper ? '#15161b' : k.shorts, socks = keeper ? k.keeper : k.socks, ink = keeper ? k.keeperTrim : k.ink;
  const id = `g${Math.random().toString(36).slice(2, 8)}`;
  return `<svg viewBox="0 0 100 122" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".16"/><stop offset=".55" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".22"/></linearGradient></defs>
<path d="M33 8 L16 16 L7 36 L19 42 L24 32 L25 62 L75 62 L76 32 L81 42 L93 36 L84 16 L67 8 C63 14 57 17 50 17 C43 17 37 14 33 8 Z" fill="${shirt}" stroke="rgba(0,0,0,.35)" stroke-width="1"/>
<path d="M7 36 L19 42 L20.5 39 L8.6 33 Z M93 36 L81 42 L79.5 39 L91.4 33 Z" fill="${trim}"/>
<path d="M33 8 C37 14 43 17 50 17 C57 17 63 14 67 8 L64 7 C60 12 56 14 50 14 C44 14 40 12 36 7 Z" fill="${trim}"/>
<path d="M33 8 L16 16 L7 36 L19 42 L24 32 L25 62 L75 62 L76 32 L81 42 L93 36 L84 16 L67 8 C63 14 57 17 50 17 C43 17 37 14 33 8 Z" fill="url(#${id})"/>
${num ? `<text x="50" y="47" text-anchor="middle" font-family="JetBrains Mono, monospace" font-weight="800" font-size="20" fill="${ink}" stroke="${trim}" stroke-width=".8">${num}</text>` : ''}
<path d="M25 62 L75 62 L77 84 L54 86 L50 76 L46 86 L23 84 Z" fill="${shorts}" stroke="rgba(0,0,0,.35)" stroke-width="1"/>
<path d="M25 62 L75 62 L75.3 65 L24.7 65 Z" fill="${trim}" opacity=".9"/>
<path d="M30 86 L44 86 L43 110 L31 110 Z M56 86 L70 86 L69 110 L57 110 Z" fill="${socks}" stroke="rgba(0,0,0,.3)" stroke-width="1"/>
<path d="M30.3 90 L43.8 90 L43.6 93 L30.5 93 Z M56.2 90 L69.8 90 L69.6 93 L56.4 93 Z" fill="${trim}" opacity=".85"/>
<path d="M29 110 L44 110 L45 117 L27 117 Q26 113 29 110 Z M56 110 L71 110 Q74 113 73 117 L55 117 Z" fill="${k.boots}" stroke="rgba(255,255,255,.25)" stroke-width=".8"/></svg>`;
}

// Today's menu, or one of the options on his picks page (`?menu=a`: the same layout tidied; `?menu=b`: the matchup on
// one card with a kit picked by arrows or dots, the three ways to play under it).
export function tvMenu({ open }) {
  injectStyles(STYLE);
  const look = looksFrom(location.search).menu;
  let home = matchKitById(homeKitId()) ? homeKitId() : 'home', away = matchKitById(awayKitId()) ? awayKitId() : 'night';
  ({ home: { id: home }, away: { id: away } } = pairKits(home, away));
  const sides = [0, 1].map(i => h('div', { class: 'tv-side' }));
  const rows = ['BEHI FC kit', 'BOTS kit'].map(l => h('div', { class: 'tv-kits', role: 'radiogroup', 'aria-label': l }));
  const names = [0, 1].map(() => h('em'));
  const note = h('div', { class: 'tv-note' });
  const knob = h('i');
  const levels = h('div', { class: 'tv-level', role: 'radiogroup', 'aria-label': 'Difficulty' }, knob,
    LEVELS.map(l => h('button', { type: 'button', role: 'radio', 'data-l': l, text: l[0].toUpperCase() + l.slice(1), onclick: () => { setLevel(l); draw(); } })));
  function pick(side, id, refocus = true) {
    if (side === 0) { home = setHomeKit(id); } else { away = setAwayKit(id); }
    sides[side].classList.remove('bump'); void sides[side].offsetWidth; sides[side].classList.add('bump');
    draw();
    // The row is drawn afresh, so the focus goes back to the kit just picked.
    if (refocus) rows[side].querySelector('[aria-checked="true"]')?.focus({ preventScroll: true });
  }
  // The next kit along (`dir` 1 or -1) that the other side's does not rule out.
  function step(side, dir) {
    const kits = [matchKitById(home), matchKitById(away)], at = MATCH_KITS.indexOf(kits[side]), n = MATCH_KITS.length;
    for (let i = 1; i < n; i++) { const k = MATCH_KITS[(at + dir * i + n * 2) % n]; if (!clashes(kits[1 - side], k)) { pick(side, k.id, false); return; } }
  }
  function draw() {
    const kits = [matchKitById(home), matchKitById(away)];
    [['BEHI FC', '22'], ['BOTS', '9']].forEach(([n, num], i) => {
      sides[i].innerHTML = kitSvg(kits[i], { num });
      sides[i].append(h('b', { text: n }), h('span', { text: kits[i].name }));
      names[i].textContent = kits[i].name;
      rows[i].replaceChildren(...MATCH_KITS.map(k => {
        const taken = clashes(kits[1 - i], k) && k.id !== kits[i].id;
        const b = h('button', { class: look === 'b' ? 'dot' : 'tv-kit', type: 'button', role: 'radio', 'aria-checked': String(k.id === kits[i].id), 'aria-label': `${k.name}${taken ? `, taken by ${i ? 'BEHI FC' : 'the bots'}` : ''}`, title: taken ? `${k.name}: too close to ${i ? "BEHI FC's" : "the bots'"} kit` : k.name, disabled: taken, onclick: () => pick(i, k.id) });
        if (look === 'b') b.style.cssText = `--a:${k.shirt};--b:${k.trim}`;
        else b.innerHTML = kitSvg(k) + (taken && look === 'a' ? `<span class="tk">${LOCK}TAKEN</span>` : '');
        return b;
      }));
    });
    const lv = levelId();
    levels.querySelectorAll('button').forEach((b, i) => { b.setAttribute('aria-checked', String(b.dataset.l === lv)); if (b.dataset.l === lv) knob.style.transform = `translateX(${i * 100}%)`; });
    note.textContent = LEVEL_NOTE[lv];
  }
  const lines = [['Play the match', 'You play the whole of BEHI FC against the bots.'], ['Play in goal', "You are BEHI FC's keeper."], ['Save of the week', "This week's best save, in slow motion."]];
  const mode = (id, icon, [title, line], cls = '') => {
    const c = h('div', { class: `tv-card tv-mode ${cls}` });
    const ic = h('div', { class: 'ic' }); ic.innerHTML = ICONS[icon];
    c.append(ic, h('div', {}, h('div', { class: 'tv-eyebrow', text: icon === 'replay' ? 'BEHI FC · this week' : 'BEHI FC · BOTS' }), h('h2', { text: title }), h('p', { text: line })),
      button(icon === 'replay' ? 'Watch' : 'Play', () => open(id), 'g-main'));
    return c;
  };
  const modes = h('div', { class: 'tv-modes' }, mode('match-team', 'team', lines[0]), mode('match-keeper', 'keeper', lines[1], 'k'), mode('replay', 'replay', lines[2]));
  const level = h('div', { class: 'tv-row lvl' }, h('div', { class: 'lab' }, 'DIFFICULTY'), levels, note);
  if (look === 'b') {
    // Each side's kit big, stepped through with the arrows or picked from its dots; the difficulty under the matchup.
    const team = i => {
      const arrow = d => { const b = h('button', { class: `arrow ${d > 0 ? 'n' : 'p'}`, type: 'button', 'aria-label': `${d > 0 ? 'Next' : 'Previous'} ${i ? 'BOTS' : 'BEHI FC'} kit`, onclick: () => step(i, d) }); b.innerHTML = ARROW(d > 0); return b; };
      return h('div', { class: 'team' }, arrow(-1), sides[i], arrow(1), rows[i]);
    };
    rows.forEach(r => r.classList.replace('tv-kits', 'dots'));
    const set = h('div', { class: 'tv-card set' },
      h('div', { class: 'top' }, h('div', {}, h('div', { class: 'tv-eyebrow', text: 'Match setup' }), h('h2', { text: 'BEHI FC · BOTS' })), h('p', { text: 'Five a side, three minutes, the clock running to ninety.' })),
      h('div', { class: 'tv-vs' }, team(0), h('span', { class: 'v', text: 'VS' }), team(1)), level);
    draw();
    return h('div', { class: 'tv-menu tvb' }, set, modes);
  }
  const setup = h('div', { class: 'tv-card' },
    h('div', { class: 'tv-eyebrow', text: 'Match setup' }), h('h2', { text: 'BEHI FC · BOTS' }), h('p', { text: 'Five a side, three minutes, the clock running to ninety.' }),
    h('div', { class: 'tv-vs' }, sides[0], h('span', { class: 'v', text: 'VS' }), sides[1]),
    h('div', { class: 'tv-row' }, h('div', { class: 'lab' }, 'BEHI FC', names[0]), rows[0]),
    h('div', { class: 'tv-row' }, h('div', { class: 'lab' }, 'BOTS', names[1]), rows[1]),
    level);
  draw();
  return h('div', { class: `tv-menu${look === 'a' ? ' tva' : ''}` }, setup, modes);
}
