// The match's screens around the play: the loading screen, and a goal's replay (the wipe into it, REPLAY, the lower
// third and how to skip it).
import { h, injectStyles, reducedMotion, ACCENT, PURPLE, DIM, INK, MONO } from './ui.js';
import { kitSvg } from './tvmenu.js';
import { homeKitId, awayKitId, levelId } from './kit.js';
import { pairKits } from './pure/kits.js';
import { barPlan, barAt, loadStep } from './pure/screens.js';

const ORANGE = '#ff9a52', SIDE = ['BEHI FC', 'BOTS'], TEAM_C = [ACCENT, ORANGE];
// Everything on the loading screen moves by transform and opacity alone, which the compositor keeps running while the
// match is built on the main thread.
const STYLE = { id: 'matchscreens', css: `
.m3-load { position: absolute; inset: 0; z-index: 4; display: grid; place-items: center; overflow: hidden; text-align: center; color: ${DIM}; font-size: 12px; letter-spacing: .04em; transition: opacity .45s;
  background: radial-gradient(55% 75% at 0% 50%, rgba(62,230,196,.12), transparent 70%), radial-gradient(55% 75% at 100% 50%, rgba(255,154,82,.11), transparent 70%), #05070b; }
.m3-load.out { opacity: 0; }
.m3-load .card { width: min(660px, calc(100% - 32px)); display: grid; gap: 22px; }
.m3-load .head { display: grid; justify-items: center; gap: 12px; animation: m3in .8s .15s cubic-bezier(.2,.7,.2,1) both; }
.m3-load h3 { margin: 0; font: 900 38px/1 'Archivo', 'Arial Black', sans-serif; letter-spacing: .1em; padding-left: .1em; color: ${INK}; text-shadow: 0 0 30px rgba(180,156,255,.25); }
.m3-load .lvl { display: flex; align-items: center; gap: 12px; font: 700 11px ${MONO}; letter-spacing: .34em; color: ${PURPLE}; }
.m3-load .lvl b { font-weight: inherit; margin-right: -.34em; }
.m3-load .lvl::before, .m3-load .lvl::after { content: ''; width: 28px; height: 1px; background: linear-gradient(90deg, transparent, rgba(180,156,255,.65)); }
.m3-load .lvl::after { transform: scaleX(-1); }
.m3-load .vs { position: relative; display: grid; grid-template-columns: 1fr auto 1fr; align-items: start; gap: 8px; --ring: 196px; }
.m3-load .vs::before { content: ''; position: absolute; left: 50%; top: -10px; bottom: -10px; width: 1px; margin-left: -.5px; animation: m3fade 1s .3s both;
  background: linear-gradient(rgba(255,255,255,0), rgba(255,255,255,.08) 22%, rgba(255,255,255,.08) calc(50% - 24px), rgba(255,255,255,0) calc(50% - 23px) calc(50% + 23px), rgba(255,255,255,.08) calc(50% + 24px), rgba(255,255,255,.08) 78%, rgba(255,255,255,0)); }
.m3-load .side { position: relative; z-index: 1; display: grid; justify-items: center; gap: 4px; animation: m3kit .8s .3s cubic-bezier(.2,.7,.2,1) both; }
.m3-load .side + .v + .side { animation-delay: .38s; }
.m3-load .side svg { display: block; width: 150px; height: 183px; filter: drop-shadow(0 12px 18px rgba(0,0,0,.5)); }
.m3-load .side b { margin-top: 8px; font: 800 20px ${MONO}; letter-spacing: .18em; color: var(--c); }
.m3-load .side span { font-size: 12px; letter-spacing: .06em; color: ${DIM}; }
.m3-load .v { position: relative; align-self: center; font: 800 18px ${MONO}; letter-spacing: .2em; padding-left: .2em; color: ${PURPLE}; animation: m3fade .8s .46s both; }
.m3-load .v::before { content: ''; position: absolute; left: 50%; top: 50%; width: var(--ring); height: var(--ring); margin: calc(var(--ring) / -2) 0 0 calc(var(--ring) / -2); border-radius: 50%; border: 1px solid rgba(255,255,255,.07); }
.m3-load .meter { height: 4px; border-radius: 4px; background: rgba(255,255,255,.08); overflow: hidden; animation: m3in .8s .52s cubic-bezier(.2,.7,.2,1) both; }
.m3-load .meter i { display: block; height: 100%; background: linear-gradient(90deg, ${ACCENT}, ${ORANGE}); transform: scaleX(0); transform-origin: 0 50%; }
.m3-load .step { margin-top: -10px; font: 600 11px ${MONO}; letter-spacing: .16em; padding-left: .16em; color: #cfd6e2; text-transform: uppercase; animation: m3in .8s .58s cubic-bezier(.2,.7,.2,1) both; }
.m3-load kbd { font: 700 11px ${MONO}; padding: 2px 7px; border-radius: 6px; border: 1px solid rgba(62,230,196,.5); background: rgba(62,230,196,.06); color: ${ACCENT}; letter-spacing: .04em; }
.m3-load .tip { display: flex; flex-wrap: wrap; justify-content: center; align-items: center; gap: 8px 14px; font-size: 11.5px; letter-spacing: .04em; color: ${DIM}; animation: m3in .8s .64s cubic-bezier(.2,.7,.2,1) both; }
.m3-load .tip span { display: inline-flex; align-items: center; gap: 7px; white-space: nowrap; }
@keyframes m3in { from { opacity: 0; transform: translateY(10px); } }
@keyframes m3kit { from { opacity: 0; transform: translateY(8px) scale(.96); } }
@keyframes m3fade { from { opacity: 0; } }
@media (max-width: 640px) { .m3-load .card { gap: 18px; } .m3-load h3 { font-size: 26px; letter-spacing: .06em; padding-left: .06em; } .m3-load .vs { --ring: 106px; }
  .m3-load .side svg { width: 86px; height: 105px; } .m3-load .side b { font-size: 14px; } }
@media (prefers-reduced-motion: reduce) { .m3-load .head, .m3-load .side, .m3-load .meter, .m3-load .step, .m3-load .tip { animation-name: m3fade; } }

.m3-rlive.m3-grtag { display: none; }
.m3-goalrep .m3-grtag, .m3-goalrep .m3-skip { display: flex; }
.m3-third { position: absolute; left: 16px; bottom: 22px; z-index: 2; display: none; min-width: 330px; border-radius: 12px; overflow: hidden; box-shadow: 0 14px 34px rgba(0,0,0,.4);
  font: 700 12px ${MONO}; color: ${INK}; letter-spacing: .1em; }
.m3-third.on { display: block; animation: m3third .4s ease-out both; }
@keyframes m3third { from { opacity: 0; transform: translateX(-14px); } to { opacity: 1; transform: none; } }
.m3-third .top { display: flex; align-items: stretch; background: rgba(10,13,20,.92); }
.m3-third .kind { display: flex; align-items: center; padding: 0 14px; background: var(--c); color: #05070b; font: 800 13px ${MONO}; letter-spacing: .18em; }
.m3-third .no { display: flex; align-items: center; padding: 9px 0 9px 14px; font: 800 24px ${MONO}; color: var(--c); letter-spacing: .02em; }
.m3-third .side { display: flex; align-items: center; padding: 0 12px 0 10px; font: 800 15px ${MONO}; letter-spacing: .16em; }
.m3-third .min { display: flex; align-items: center; margin-left: auto; padding: 0 14px; border-left: 1px solid rgba(255,255,255,.1); color: #cfd6e2; font: 600 14px ${MONO}; }
.m3-third .stats { display: flex; background: rgba(16,20,30,.9); border-top: 1px solid rgba(255,255,255,.08); }
.m3-third .stats div { flex: 1; padding: 7px 14px 8px; display: grid; gap: 1px; } .m3-third .stats div + div { border-left: 1px solid rgba(255,255,255,.07); }
.m3-third .stats small { font: 600 9.5px ${MONO}; letter-spacing: .18em; color: ${DIM}; text-transform: uppercase; }
.m3-third .stats b { font: 700 13px ${MONO}; letter-spacing: .04em; color: ${INK}; white-space: nowrap; }

.m3-skip { position: absolute; right: 16px; bottom: 22px; z-index: 2; display: none; align-items: center; gap: 10px; padding: 6px 14px 6px 6px; border-radius: 999px; font: 600 12px ${MONO}; color: ${INK};
  background: rgba(10,13,20,.72); border: 1px solid rgba(255,255,255,.08); backdrop-filter: blur(8px); }
.m3-skip kbd { font: 700 11px ${MONO}; padding: 1px 6px; border-radius: 5px; border: 1px solid rgba(255,255,255,.2); color: ${INK}; margin: 0 2px; }
.m3-skip .ring { position: relative; width: 28px; height: 28px; flex: none; display: grid; place-items: center; color: ${ACCENT}; }
.m3-skip .ring::before { content: ''; position: absolute; inset: 0; border-radius: 50%; background: conic-gradient(${ACCENT} calc(var(--f, 0) * 360deg), rgba(255,255,255,.16) 0);
  -webkit-mask: radial-gradient(farthest-side, transparent calc(100% - 3px), #000 calc(100% - 2.5px)); mask: radial-gradient(farthest-side, transparent calc(100% - 3px), #000 calc(100% - 2.5px)); }

.m3-lead { position: absolute; inset: 0; z-index: 3; pointer-events: none; overflow: hidden; display: none; }
.m3-lead.show { display: block; }
.m3-lead i { position: absolute; top: -10%; bottom: -10%; left: -40%; width: 180%; transform: translateX(var(--x, -150%)) skewX(-14deg);
  background: linear-gradient(90deg, #05070b 0 12px, var(--c) 12px 30px, #0a0d14 30px calc(100% - 30px), var(--c) calc(100% - 30px) calc(100% - 12px), #05070b calc(100% - 12px)); }
.m3-lead i::before { content: ''; position: absolute; inset: 0 30px; background: radial-gradient(60% 50% at 50% 50%, var(--cb), transparent 75%), repeating-linear-gradient(90deg, rgba(255,255,255,.035) 0 2px, transparent 2px 24px); }
.m3-lead b { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%) skewX(14deg); font: 800 clamp(30px, 7vw, 76px) ${MONO}; letter-spacing: .3em; padding-left: .3em; color: var(--c); text-shadow: 0 0 34px var(--g); white-space: nowrap; }
.m3-lead.out b { display: none; }

@media (max-width: 640px) { .m3-third { left: 10px; right: 10px; bottom: 70px; min-width: 0; } .m3-third .no { font-size: 20px; padding-left: 12px; } .m3-third .side { font-size: 13px; } .m3-third .kind { padding: 0 10px; font-size: 12px; }
  .m3-third .stats div { padding: 6px 10px 7px; } .m3-skip { right: auto; left: 50%; transform: translateX(-50%); } .m3-rlive.m3-grtag { top: 56px; right: 10px; } }
` };

// ---------- the loading screen ----------
const TIPS = {
  team: [['WASD', 'move'], ['J', 'pass'], ['K', 'shoot'], ['L', 'cross']],
  keeper: [['WASD', 'move'], ['SPACE', 'save and dive'], ['J', 'throw it out']],
};
const PHONE_TIPS = { team: 'The stick moves you. The buttons pass, shoot and cross.', keeper: 'The stick moves you. SAVE dives.', replay: 'Tap the line to jump to a moment.' };
const art = html => { const d = h('div'); d.innerHTML = html; return d.firstChild; };

function tip(mode, phone) {
  if (phone) return h('div', { class: 'tip', text: PHONE_TIPS[mode] });
  const keys = mode === 'replay' ? [h('span', {}, h('kbd', { text: 'SPACE' }), 'pause and play'), h('span', { text: 'Pick the speed and the angle at the bottom' })]
    : TIPS[mode].map(([k, w]) => h('span', {}, h('kbd', { text: k }), w));
  return h('div', { class: 'tip' }, ...keys);
}

// The loading screen for `mode` (team, keeper or replay), up from the moment the match is opened. `shown` resolves once
// it is drawn and moving, so the build waits for it; progress(v) as the match is built (0 to 1); done() once it is
// built, kept until the bar is full (the screen up at least MIN_UP seconds), when the screen fades; fail() when the
// match cannot load.
export function makeLoader(mode) {
  injectStyles(STYLE);
  const replay = mode === 'replay', kits = pairKits(homeKitId(), awayKitId()), born = performance.now();
  // Both sides in the kits picked, the one I am drawn as I play: our 22, or our keeper in goal and for his saves.
  const mine = mode === 'team' ? { num: '22' } : { num: '1', keeper: true };
  const side = (t, kit, o) => h('div', { class: 'side', style: `--c:${TEAM_C[t]}` }, art(kitSvg(kit, o)), h('b', { text: SIDE[t] }), h('span', { text: o.keeper ? 'Keeper kit' : kit.name }));
  const fill = h('i'), bar = h('div', { class: 'meter', role: 'progressbar', 'aria-label': 'Loading', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': '0' }, fill);
  const step = h('div', { class: 'step', text: loadStep(0, replay) });
  const el = h('div', { class: 'm3-load' }, h('div', { class: 'card' },
    h('div', { class: 'head' }, h('h3', { text: replay ? 'SAVE OF THE WEEK' : 'MATCH NIGHT' }), replay ? '' : h('div', { class: 'lvl' }, h('b', { text: levelId().toUpperCase() }))),
    h('div', { class: 'vs' }, side(0, kits.home, mine), h('span', { class: 'v', text: 'VS' }), side(1, kits.away, { num: '9' })),
    bar, step, tip(mode, matchMedia('(pointer: coarse)').matches)));

  // The bar runs on the compositor from a plan (pure/screens.js barPlan), planned again as the build moves on. Where it
  // is now is read from the plan at the real time: the page's own clock stands still through a long task.
  let built = 0, done = false, plan = null, anim = null, start = 0, raf = 0, pc = 0;
  const now = () => barAt(plan, (performance.now() - start) / 1000);
  function play() {
    const t = performance.now(), { v, s } = plan ? now() : { v: 0, s: 0 };
    plan = barPlan({ v, s, built, done, up: (t - born) / 1000 });
    const total = plan.at(-1)[0];
    anim?.cancel();
    anim = fill.animate(plan.map(([at, x]) => ({ transform: `scaleX(${x.toFixed(4)})`, offset: at / total })), { duration: total * 1000, fill: 'both' });
    // Started by the real clock: a plan made inside a long task reaches the compositor only after it, and then carries
    // on from where the bar is instead of from where it was.
    anim.startTime = start = t;
  }
  // The line says how far it has got, never ahead of the build or the bar.
  function tick() {
    if (!el.isConnected) return;
    const at = Math.min(now().v, built), say = loadStep(at >= 0.9995 ? 1 : at, replay), n = Math.round(at * 100);
    if (say !== step.textContent) { step.textContent = say; step.animate([{ opacity: 0.2 }, { opacity: 1 }], { duration: 300, easing: 'ease-out' }); }
    if (n !== pc) { pc = n; bar.setAttribute('aria-valuenow', n); }
    raf = requestAnimationFrame(tick);
  }
  play();
  raf = requestAnimationFrame(tick);
  return {
    el,
    shown: new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))),
    progress(v) { if (v > built && !done) { built = v; play(); } },
    done() {
      built = 1; done = true; play();
      return anim.finished.then(() => { cancelAnimationFrame(raf); el.classList.add('out'); setTimeout(() => el.remove(), 450); });
    },
    fail() { cancelAnimationFrame(raf); anim?.cancel(); el.replaceChildren(h('div', { text: 'The match could not load. Close it and try again.' })); },
  };
}

// ---------- a goal's replay ----------
const SKIP_ICON = '<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M1 1.5v9l5-4.5zM6 1.5v9l5-4.5z" fill="currentColor"/></svg>';
// The lower third from the goal's facts (pure/screens.js goalCard), in its side's color (`--c`): the kind on a tab, the
// number, the side and the minute, then each fact under its label.
function lowerThird(c) {
  const stats = [c.assist != null && ['Assist', String(c.assist)], ['Speed', `${c.kmh} km/h`], c.metres != null && ['Distance', `${c.metres} m`]].filter(Boolean);
  return [h('div', { class: 'top' }, h('span', { class: 'kind', text: c.kind }), ...(c.num != null ? [h('b', { class: 'no', text: String(c.num) }), h('span', { class: 'side', text: c.side })] : [h('span', { class: 'side', text: SIDE[c.team] })]), h('span', { class: 'min', text: `${c.minute}'` })),
    h('div', { class: 'stats' }, ...stats.map(([l, v]) => h('div', {}, h('small', { text: l }), h('b', { text: v }))))];
}
// The wipe in the scorer's color with REPLAY, lingering across the whole screen while the camera goes back in time:
// IN and OUT seconds, covering the screen from COVER of the way, drawn from `k` (0 to 1 of its time; `out` on the way
// back), the replay's own time so it keeps pace with the game.
const IN = 0.8, OUT = 0.6, COVER = 0.5;
function wipe(el, k, out) { const u = 2 * k - 1, p = 0.5 + 0.5 * Math.sign(u) * Math.abs(u) ** 1.6; el.style.setProperty('--x', `${((out ? 1 - p : p) * 3 - 1.5) * 100}%`); }

// REPLAY, the lower third, how to skip it and the wipe in and out: start(card) as a replay starts, reveal() once its first
// frame is up under the wipe, fill(f) as the skip is held (0 to 1), tick(dt) every frame, leave() as it ends, off() once
// back to the match, clear() at a new match.
export function makeReplayHud({ phone }) {
  injectStyles(STYLE);
  const tag = h('div', { class: 'm3-rlive m3-grtag' }, h('i'), 'REPLAY');
  const third = h('div', { class: 'm3-third', role: 'status' });
  const skip = h('div', { class: 'm3-skip', role: 'status' }, h('span', { class: 'ring' }, art(SKIP_ICON)), h('span', {}, ...(phone ? ['Hold to skip'] : ['Hold ', h('kbd', { text: 'SPACE' }), ' to skip'])));
  const way = h('div', { class: 'm3-lead', 'aria-hidden': 'true' }, h('i', {}, h('b', { text: 'REPLAY' })));
  let phase = '', t = 0;
  const draw = () => {
    const k = Math.min(1, t / (phase === 'out' ? OUT : IN));
    way.classList.toggle('show', phase === 'in' || phase === 'out');
    way.classList.toggle('out', phase === 'out');
    if (phase) wipe(way, phase === 'on' ? 1 : k, phase === 'out');
    if (k >= 1 && phase === 'in') phase = 'on';
    else if (k >= 1 && phase === 'out') { phase = ''; way.classList.remove('show'); }
  };
  return {
    els: [tag, third, skip, way],
    // The seconds until the wipe covers the screen (0 when it never does): the replay waits for it.
    start(card) {
      for (const e of [third, way]) { e.style.setProperty('--c', TEAM_C[card.team]); e.style.setProperty('--g', card.team ? 'rgba(255,154,82,.5)' : 'rgba(62,230,196,.5)'); e.style.setProperty('--cb', card.team ? 'rgba(255,154,82,.2)' : 'rgba(62,230,196,.2)'); }
      third.replaceChildren(...lowerThird(card));
      this.fill(0);
      const calm = reducedMotion();
      third.classList.toggle('on', calm);
      phase = calm ? 'on' : 'in'; t = 0; draw();
      return calm ? 0 : IN * COVER;
    },
    fill(f) { skip.style.setProperty('--f', f.toFixed(3)); },
    tick(dt) { if (!phase || phase === 'on') return; t += dt; draw(); },
    // The replay's first frame is up under the wipe: the lower third with it.
    reveal() { third.classList.add('on'); },
    // The way out begun; the seconds until it covers the screen (0: straight back).
    leave() { if (!phase || reducedMotion()) return 0; phase = 'out'; t = 0; draw(); return OUT * COVER; },
    off() { third.classList.remove('on'); if (phase !== 'out') { phase = ''; draw(); } },
    clear() { third.classList.remove('on'); phase = ''; draw(); },
  };
}
