import { HEADS, HEAD_NAMES, OUTFITS, hoodUp, DEFAULT_LOOK } from './pure/look.js';
import { QUICK, PARTS, nameOf, cleanHex, hexToHsv, hsvToHex, remember } from './pure/swatch.js';

const CSS = `
.wd { position: fixed; z-index: 7; right: calc(16px + env(safe-area-inset-right, 0px)); top: calc(64px + env(safe-area-inset-top, 0px));
  width: 456px; height: min(668px, calc(100dvh - 84px)); display: grid; grid-template-columns: 78px minmax(0, 1fr);
  color: #e8edf5; font: 12px/1.4 'JetBrains Mono', ui-monospace, monospace; background: linear-gradient(180deg, rgba(15,20,29,.97), rgba(8,11,17,.97));
  border: 1px solid rgba(255,255,255,.12); border-radius: 16px; overflow: hidden; box-shadow: 0 24px 60px rgba(0,0,0,.45); }
.wd button { font: inherit; color: inherit; cursor: pointer; }
.wd button:disabled { cursor: default; }
.wd :focus-visible { outline: 2px solid #3ee6c4; outline-offset: 2px; }
.wd-rail { display: flex; flex-direction: column; gap: 6px; padding: 12px 9px; background: rgba(255,255,255,.025); border-right: 1px solid rgba(255,255,255,.07); }
.wd .wd-tab { display: grid; justify-items: center; gap: 5px; padding: 11px 0 9px; border-radius: 12px; border: 1px solid transparent; background: none; color: #8a93a6; font-size: 10px; letter-spacing: .06em; }
.wd .wd-tab svg { width: 24px; height: 24px; }
.wd .wd-tab:hover { color: #cfd6e2; background: rgba(255,255,255,.04); }
.wd .wd-tab[aria-pressed="true"] { color: #3ee6c4; border-color: rgba(62,230,196,.4); background: rgba(62,230,196,.08); }
.wd-body { overflow-y: auto; overscroll-behavior: contain; padding: 16px 18px 18px; scrollbar-width: thin; }
.wd-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; margin-bottom: 6px; }
.wd-head b { display: block; font-size: 15px; letter-spacing: .16em; color: #3ee6c4; }
.wd-head small { display: block; color: #8a93a6; font-size: 11px; margin-top: 3px; }
.wd-x { display: inline-flex; align-items: center; gap: 6px; background: rgba(255,255,255,.05); border: 1px solid rgba(255,255,255,.15); border-radius: 9px; padding: 6px 10px; }
.wd-x svg { width: 12px; height: 12px; }
.wd-lbl { color: #8a93a6; font-size: 10.5px; letter-spacing: .14em; text-transform: uppercase; margin: 14px 0 8px; display: flex; justify-content: space-between; align-items: baseline; }
.wd-lbl span { text-transform: none; letter-spacing: 0; color: #cfd6e2; }
.wd-note { color: #8a93a6; margin: 8px 0 0; }
.wd-grid { display: grid; gap: 8px; }
.wd-g3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.wd-card { position: relative; display: grid; justify-items: center; gap: 6px; padding: 12px 6px 10px; border-radius: 12px; border: 1px solid rgba(255,255,255,.1); background: rgba(255,255,255,.035); text-align: center; }
.wd-card:hover:not(:disabled) { border-color: rgba(255,255,255,.22); }
.wd-card[aria-pressed="true"] { border-color: #3ee6c4; background: rgba(62,230,196,.09); color: #fff; }
.wd-card svg.pic { width: 40px; height: 40px; }
.wd-card small { color: #8a93a6; font-size: 10px; }
.wd-card:disabled { opacity: .5; }
.wd-lock { position: absolute; top: 7px; right: 7px; width: 12px; height: 12px; opacity: .8; }
.wd-seg { display: grid; grid-template-columns: 1fr 1fr; padding: 3px; gap: 3px; border-radius: 11px; background: rgba(255,255,255,.05); border: 1px solid rgba(255,255,255,.08); }
.wd-seg button { border: 0; border-radius: 8px; padding: 9px 0; background: none; color: #8a93a6; }
.wd-seg button[aria-pressed="true"] { background: rgba(62,230,196,.15); color: #3ee6c4; }
.wd-part { display: grid; justify-items: center; gap: 4px; padding: 8px 4px 8px; border-radius: 11px; border: 1px solid rgba(255,255,255,.1); background: rgba(255,255,255,.035); min-width: 0; }
.wd-part svg { width: 22px; height: 22px; color: #aeb7c6; }
.wd-part span { max-width: 100%; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.wd-part i { width: 30px; height: 8px; border-radius: 999px; border: 1px solid rgba(255,255,255,.3); }
.wd-part[aria-pressed="true"] { border-color: #3ee6c4; background: rgba(62,230,196,.09); }
.wd-part[aria-pressed="true"] svg { color: #3ee6c4; }
.wd-quick { display: grid; grid-template-columns: repeat(8, minmax(0, 1fr)); gap: 8px; }
.wd-sw { aspect-ratio: 1; border-radius: 10px; border: 1px solid rgba(255,255,255,.2); padding: 0; position: relative; box-shadow: inset 0 -6px 10px rgba(0,0,0,.18), inset 0 2px 3px rgba(255,255,255,.12); transition: transform .14s ease-out, box-shadow .14s ease-out, border-color .14s; }
/* A hovered swatch lifts a little and its name shows in the label above, in place of the browser's tooltip. */
.wd-sw:hover:not(:disabled), .wd-sw:focus-visible { transform: translateY(-2px); border-color: rgba(255,255,255,.55); box-shadow: inset 0 -6px 10px rgba(0,0,0,.18), inset 0 2px 3px rgba(255,255,255,.12), 0 6px 14px rgba(0,0,0,.4); }
.wd-lbl span.peek { color: #fff; }
.wd-sw[aria-pressed="true"] { outline: 2px solid #3ee6c4; outline-offset: 2px; }
.wd-sw[aria-pressed="true"]::after { content: ''; position: absolute; inset: 0; margin: auto; width: 34%; height: 34%; border-radius: 50%; background: #fff; box-shadow: 0 0 0 2px rgba(0,0,0,.35); }
.wd-gold { background: conic-gradient(from 200deg at 40% 35%, #6e4f0d, #f7e08f, #b98a1e, #fff3c2, #8b6513, #e8c158, #6e4f0d); }
.wd-sw:disabled { filter: grayscale(.85) brightness(.55); }
.wd-sw svg { position: absolute; inset: 0; margin: auto; width: 40%; height: 40%; }
.wd-custom { margin-top: 8px; padding: 12px; border-radius: 12px; border: 1px solid rgba(255,255,255,.1); background: rgba(255,255,255,.03); }
.wd-pad { position: relative; height: 92px; border-radius: 10px; touch-action: none; cursor: crosshair;
  background: linear-gradient(to top, #000, rgba(0,0,0,0)), linear-gradient(to right, #fff, rgba(255,255,255,0)), var(--hue, red); }
.wd-pad b { position: absolute; width: 18px; height: 18px; margin: -9px 0 0 -9px; border-radius: 50%; border: 2px solid #fff; box-shadow: 0 0 0 1px rgba(0,0,0,.5), 0 2px 6px rgba(0,0,0,.5); pointer-events: none; }
.wd-hue { -webkit-appearance: none; appearance: none; width: 100%; height: 14px; margin: 12px 0 2px; border-radius: 999px; outline-offset: 3px;
  background: linear-gradient(to right, #f00, #ff0 17%, #0f0 33%, #0ff 50%, #00f 67%, #f0f 83%, #f00); cursor: pointer; }
.wd-hue::-webkit-slider-thumb { -webkit-appearance: none; width: 20px; height: 20px; border-radius: 50%; background: var(--hue, red); border: 2px solid #fff; box-shadow: 0 0 0 1px rgba(0,0,0,.5), 0 2px 6px rgba(0,0,0,.5); }
.wd-hue::-moz-range-thumb { width: 18px; height: 18px; border-radius: 50%; background: var(--hue, red); border: 2px solid #fff; box-shadow: 0 0 0 1px rgba(0,0,0,.5); }
.wd-row { display: flex; align-items: center; gap: 10px; margin-top: 10px; }
.wd-now { width: 38px; height: 38px; border-radius: 10px; border: 1px solid rgba(255,255,255,.25); flex: none; }
.wd-hex { display: flex; align-items: center; flex: 1; min-width: 0; border-radius: 9px; border: 1px solid rgba(255,255,255,.15); background: rgba(0,0,0,.25); padding: 0 10px; }
.wd-hex span { color: #8a93a6; }
.wd-hex input { flex: 1; min-width: 0; font: inherit; font-size: 13px; color: #e8edf5; background: none; border: 0; padding: 9px 4px; outline: none; text-transform: uppercase; }
.wd-hex.bad { border-color: #ff6b6b; }
.wd-recent { display: flex; gap: 6px; align-items: center; margin-top: 10px; min-height: 26px; }
.wd-recent .wd-sw { width: 26px; flex: none; border-radius: 8px; }
.wd-recent small { color: #8a93a6; margin-right: 2px; }
.wd .wd-link { background: none; border: 0; padding: 0; color: #3ee6c4; text-decoration: underline; text-underline-offset: 3px; }
.wd-item { display: grid; grid-template-columns: 44px 1fr auto; gap: 12px; align-items: center; padding: 12px; border-radius: 12px; border: 1px solid rgba(255,255,255,.1); background: rgba(255,255,255,.035); }
.wd-item svg.pic { width: 40px; height: 40px; }
.wd-item div b { display: block; font-weight: 700; color: #e8edf5; }
.wd-item div small { display: block; color: #8a93a6; font-size: 11px; margin-top: 2px; }
.wd-item .acts { display: flex; align-items: center; gap: 8px; }
.wd-colbtn { display: inline-flex; align-items: center; gap: 7px; border-radius: 9px; border: 1px solid rgba(255,255,255,.18); background: rgba(255,255,255,.06); padding: 6px 10px; }
.wd-colbtn i { width: 14px; height: 14px; border-radius: 4px; border: 1px solid rgba(255,255,255,.3); }
.wd-tog { width: 44px; height: 26px; border-radius: 999px; border: 1px solid rgba(255,255,255,.2); background: rgba(255,255,255,.06); position: relative; padding: 0; flex: none; }
.wd-tog::after { content: ''; position: absolute; top: 3px; left: 3px; width: 18px; height: 18px; border-radius: 50%; background: #8a93a6; transition: left .15s, background .15s; }
.wd-tog[aria-pressed="true"] { background: rgba(62,230,196,.22); border-color: #3ee6c4; }
.wd-tog[aria-pressed="true"]::after { left: 21px; background: #3ee6c4; }
.wd-btn { border-radius: 9px; border: 1px solid rgba(255,255,255,.18); background: rgba(255,255,255,.06); padding: 7px 12px; }
.wd-btn[aria-pressed="true"] { border-color: #3ee6c4; color: #3ee6c4; background: rgba(62,230,196,.1); }
.wd-item.locked svg.pic { filter: grayscale(1) brightness(.6); }
.wd-ok { color: #3ee6c4 !important; }
@media (max-width: 640px) {
  .wd { left: 0; right: 0; bottom: 0; top: auto; width: auto; height: min(62dvh, 600px); grid-template-columns: 1fr; grid-template-rows: auto minmax(0, 1fr);
    border-radius: 20px 20px 0 0; border-bottom: 0; padding-bottom: env(safe-area-inset-bottom, 0px); }
  .wd-rail { flex-direction: row; padding: 8px 10px; border-right: 0; border-bottom: 1px solid rgba(255,255,255,.07); }
  .wd .wd-tab { flex: 1; grid-auto-flow: column; gap: 6px; padding: 9px 0; align-items: center; }
  .wd .wd-tab svg { width: 20px; height: 20px; }
  .wd-body { padding: 14px 16px 18px; }
  .wd-quick { gap: 7px; }
}
@media (max-height: 560px) and (min-width: 641px) {
  .wd { top: calc(8px + env(safe-area-inset-top, 0px)); height: calc(100dvh - 16px); width: min(440px, 62vw); }
  .wd .wd-tab { padding: 7px 0; }
}
@media (prefers-reduced-motion: reduce) { .wd-tog::after { transition: none; } }
`;

const svg = (body, cls = '') => `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
const ICONS = {
  look: svg('<path d="M6 11a6 6 0 0 1 12 0v3.5a6 6 0 0 1-12 0z"/><path d="M4 12c0-5.5 3.6-9 8-9s8 3.5 8 9v2"/><circle cx="9.8" cy="12.5" r=".9" fill="currentColor"/><circle cx="14.2" cy="12.5" r=".9" fill="currentColor"/>'),
  colours: svg('<path d="M12 3a9 9 0 1 0 0 18c1.3 0 1.7-1.1 1.2-2-.6-1.1.2-2.3 1.4-2.3H17a4 4 0 0 0 4-4C21 7.4 17 3 12 3z"/><circle cx="7.5" cy="11.5" r="1.3"/><circle cx="10" cy="7.3" r="1.3"/><circle cx="15" cy="7.6" r="1.3"/>'),
  gear: svg('<path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect x="2.8" y="13.5" width="4.4" height="7" rx="1.8"/><rect x="16.8" y="13.5" width="4.4" height="7" rx="1.8"/>'),
  earned: svg('<path d="M8 3.5h8v5.5a4 4 0 0 1-8 0z"/><path d="M8 5.5H5a3 3 0 0 0 3 4M16 5.5h3a3 3 0 0 1-3 4"/><path d="M12 13v4M8.5 20.5h7"/>'),
  close: svg('<path d="M5 5l14 14M19 5L5 19"/>'),
  lock: svg('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>', 'wd-lock'),
  hoodie: svg('<path d="M8 4.5c1 1.6 2.4 2.5 4 2.5s3-.9 4-2.5l4 2.5-1.5 5-2.5-1V20H8v-9l-2.5 1L4 7z"/><path d="M10 15h4"/>'),
  pants: svg('<path d="M7 3.5h10l1 17h-4l-2-10-2 10H6z"/><path d="M7.2 8h3M13.8 8h3"/>'),
  shoes: svg('<path d="M3 15.5c0-2 .6-5 1.5-6.5 2 1 3.5 1.2 5 .8l2.5 3c2.5.4 6 1 8 2.4.8.6.6 2.3-.6 2.3H4.5c-.9 0-1.5-.6-1.5-2z"/><path d="M8 11l1 2M10.5 10.5l1 2"/>'),
  headphones: svg('<path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect x="2.8" y="13.5" width="4.4" height="7" rx="1.8"/><rect x="16.8" y="13.5" width="4.4" height="7" rx="1.8"/>'),
  watch: svg('<rect x="6.5" y="7" width="11" height="10" rx="3"/><path d="M8.5 7l1-4h5l1 4M8.5 17l1 4h5l1-4"/><path d="M12 9.8V12l1.6 1.2"/>'),
  backpack: svg('<path d="M7 8a5 5 0 0 1 10 0v12H7z"/><path d="M9.5 3.8h5"/><rect x="9" y="13" width="6" height="4" rx="1"/>'),
};
// Small pictures of the heads, drawn rather than rendered so the panel opens at once.
const HEAD_PIC = {
  hood: '<path d="M5.5 13c0-6 3-9.5 6.5-9.5s6.5 3.5 6.5 9.5v6.5h-13z" fill="#1f2a44" stroke="#5a6a8c" stroke-width=".8"/><ellipse cx="12" cy="13" rx="4.6" ry="5" fill="#05070a"/><ellipse cx="10.2" cy="13" rx="1" ry=".7" fill="#3ee6c4"/><ellipse cx="13.8" cy="13" rx="1" ry=".7" fill="#3ee6c4"/>',
  tv: '<rect x="3.5" y="5" width="17" height="14" rx="2.6" fill="#2b2f3a" stroke="#596276" stroke-width=".8"/><rect x="5.6" y="7.1" width="10.6" height="9.8" rx="1.4" fill="#0d3b36"/><rect x="6.4" y="7.9" width="9" height="8.2" rx="1" fill="#3ee6c4" opacity=".55"/><circle cx="18.3" cy="9" r=".9" fill="#8893a6"/><circle cx="18.3" cy="12" r=".9" fill="#8893a6"/>',
  visor: '<circle cx="12" cy="12" r="8.4" fill="#c9ccd4"/><path d="M4.8 10.6h14.4v2.6a3.2 3.2 0 0 1-3.2 3.2H8a3.2 3.2 0 0 1-3.2-3.2z" fill="#3ee6c4"/><circle cx="4.6" cy="12" r="1.4" fill="#8893a6"/><circle cx="19.4" cy="12" r="1.4" fill="#8893a6"/>',
  emoji: '<circle cx="12" cy="12" r="8.4" fill="#f5c518"/><ellipse cx="9.2" cy="10.2" rx="1" ry="1.3" fill="#2a2a2a"/><ellipse cx="14.8" cy="10.2" rx="1" ry="1.3" fill="#2a2a2a"/><path d="M8.4 13.8c2 2.4 5.2 2.4 7.2 0" stroke="#2a2a2a" stroke-width="1.3" fill="none" stroke-linecap="round"/>',
  mosaic: '<ellipse cx="12" cy="12.4" rx="7" ry="8.6" fill="#d4d1ca"/><path d="M5.4 10.6C6 5 18 5 18.6 10.6c-1.8-1.6-3.6-2-6.6-2s-4.8.4-6.6 2z" fill="#3a2a1d"/><g><rect x="8.6" y="10.4" width="2.3" height="2.3" fill="#a49f95"/><rect x="10.9" y="10.4" width="2.3" height="2.3" fill="#c4bfb5"/><rect x="13.2" y="10.4" width="2.3" height="2.3" fill="#8f8a81"/><rect x="8.6" y="12.7" width="2.3" height="2.3" fill="#bab5ab"/><rect x="10.9" y="12.7" width="2.3" height="2.3" fill="#7f7a72"/><rect x="13.2" y="12.7" width="2.3" height="2.3" fill="#aca79d"/><rect x="8.6" y="15" width="2.3" height="2.3" fill="#958f86"/><rect x="10.9" y="15" width="2.3" height="2.3" fill="#b2ada3"/><rect x="13.2" y="15" width="2.3" height="2.3" fill="#9c978d"/></g>',
};
const pic = body => `<svg class="pic" viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
const EARNED_PIC = {
  mosaic: pic(HEAD_PIC.mosaic),
  kit: pic('<path d="M7.5 4c1 1.6 2.6 2.4 4.5 2.4S15.5 5.6 16.5 4L21 6.6l-1.7 5-2.6-1V21H7.3V10.6l-2.6 1L3 6.6z" fill="#111114" stroke="#7b2ff7" stroke-width=".9"/><text x="12" y="17.6" text-anchor="middle" font-family="Archivo, sans-serif" font-weight="900" font-size="6.6" fill="#f2f2f2">22</text>'),
  visor: pic('<circle cx="12" cy="12" r="8.4" fill="#c9ccd4"/><path d="M4.8 10.6h14.4v2.6a3.2 3.2 0 0 1-3.2 3.2H8a3.2 3.2 0 0 1-3.2-3.2z" fill="#ff2a20"/>'),
  gold: pic('<defs><linearGradient id="wdg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#6e4f0d"/><stop offset=".4" stop-color="#f7e08f"/><stop offset=".6" stop-color="#b98a1e"/><stop offset=".8" stop-color="#fff3c2"/><stop offset="1" stop-color="#8b6513"/></linearGradient></defs><path d="M12 3a9 9 0 1 0 0 18c1.3 0 1.7-1.1 1.2-2-.6-1.1.2-2.3 1.4-2.3H17a4 4 0 0 0 4-4C21 7.4 17 3 12 3z" fill="url(#wdg)"/>'),
};
const CATS = [['look', 'Look', 'Head and hood'], ['colours', 'Colors', 'Pick a part, then its color'], ['gear', 'Gear', 'What you carry and wear'], ['earned', 'Earned', 'Looks you unlock around the house']];
const RECENT = 'loft.colours.recent';
const GOLD_HINT = 'Three stars on any range stage.';

// The wardrobe: a locker with four sections down its side (across the top on a phone). Changes apply as you click.
export function makeWardrobe(me, { unlocked, onOpen, onClose }) {
  if (!document.getElementById('wd-css')) { const st = document.createElement('style'); st.id = 'wd-css'; st.textContent = CSS; document.head.append(st); }
  let el = null, cat = 'look', part = 'hoodie', ups = [], dragging = false, recent = [];
  const hsv = { h: 0, s: 0, v: 0 };
  try { recent = remember(JSON.parse(localStorage.getItem(RECENT) || '[]'), null); } catch (e) { recent = []; }
  const keepRecent = hex => { recent = remember(recent, hex); try { localStorage.setItem(RECENT, JSON.stringify(recent)); } catch (e) { /* storage may be blocked */ } };
  const has = id => unlocked().includes(id);
  const defaultOf = p => DEFAULT_LOOK.colours[p] ?? '#2b2f3a', colourOf = p => me.look.colours[p] ?? defaultOf(p);
  const label = (p, c) => (nameOf(c) === 'Custom' && c === defaultOf(p) ? 'Default' : nameOf(c));
  const paint = (node, c) => { if (c === 'gold') { node.style.background = ''; node.classList.add('wd-gold'); } else { node.classList.remove('wd-gold'); node.style.background = c; } };

  const h = (tag, attrs = {}, kids = []) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'html') n.innerHTML = v; else if (k === 'on') for (const [ev, f] of Object.entries(v)) n.addEventListener(ev, f); else if (v != null) n.setAttribute(k, v);
    }
    for (const c of [].concat(kids)) if (c != null) n.append(c);
    return n;
  };
  const button = (cls, html, onClick, extra = {}) => h('button', { type: 'button', class: cls, html, on: { click: onClick }, ...extra });
  const pressed = (n, f) => ups.push(() => n.setAttribute('aria-pressed', String(!!f())));
  const set = patch => me.setLook(patch);

  function lookSection() {
    const heads = h('div', { class: 'wd-grid wd-g3' }, HEADS.map(id => {
      const b = button('wd-card', `${pic(HEAD_PIC[id])}<span>${HEAD_NAMES[id]}</span>`, () => set({ head: id, hood: null }), { 'aria-label': HEAD_NAMES[id] });
      pressed(b, () => me.look.head === id);
      if (id === 'mosaic') ups.push(() => {
        b.disabled = !me.mosaicUnlocked;
        b.title = me.mosaicUnlocked ? '' : 'Earned: see the Earned tab';
        b.querySelector('.wd-lock')?.remove();
        if (!me.mosaicUnlocked) b.insertAdjacentHTML('beforeend', ICONS.lock);
      });
      return b;
    }));
    const up = button('', 'Up', () => set({ hood: true })), down = button('', 'Down', () => set({ hood: false }));
    pressed(up, () => hoodUp(me.look)); pressed(down, () => !hoodUp(me.look));
    return [h('div', { class: 'wd-lbl' }, 'Head'), heads, h('div', { class: 'wd-lbl' }, 'Hood'), h('div', { class: 'wd-seg' }, [up, down]), h('p', { class: 'wd-note' }, 'G flips the hood any time.')];
  }

  function coloursSection() {
    const parts = h('div', { class: 'wd-grid wd-g3' }, PARTS.map(([id, name]) => {
      const dot = h('i');
      const b = button('wd-part', ICONS[id], () => { part = id; pull(); sync(); }, { 'aria-label': name });
      b.append(h('span', {}, name), dot);
      pressed(b, () => part === id);
      ups.push(() => { const c = colourOf(id); paint(dot, c); b.title = `${name}: ${label(id, c)}`; });
      return b;
    }));
    const which = h('span');
    const showWhich = name => { which.textContent = `${PARTS.find(p => p[0] === part)[1]}: ${name ?? label(part, colourOf(part))}`; which.classList.toggle('peek', !!name); };
    const peek = (b, name) => { for (const [on, off] of [['pointerenter', 'pointerleave'], ['focus', 'blur']]) { b.addEventListener(on, () => showWhich(typeof name === 'function' ? name() : name)); b.addEventListener(off, () => showWhich()); } };
    ups.push(() => showWhich());
    const quick = h('div', { class: 'wd-quick' }, [
      ...QUICK.map(([hex, name]) => {
        const b = button('wd-sw', '', () => { set({ colours: { [part]: hex }, outfit: null }); pull(); }, { 'aria-label': name, style: `background:${hex}` });
        pressed(b, () => colourOf(part) === hex);
        peek(b, name);
        return b;
      }),
      (() => {
        const b = button('wd-sw wd-gold', '', () => set({ colours: { [part]: 'gold' }, outfit: null }), { 'aria-label': 'Gold' });
        pressed(b, () => colourOf(part) === 'gold');
        peek(b, () => (has('gold') ? 'Gold' : 'Gold, locked'));
        ups.push(() => { const ok = has('gold'); b.disabled = !ok; b.querySelector('svg')?.remove(); if (!ok) b.insertAdjacentHTML('beforeend', ICONS.lock.replace('wd-lock', '')); });
        return b;
      })(),
    ]);
    // The custom colour: a shade square, a hue strip and a typed code, applied as you drag.
    const knob = h('b'), pad = h('div', { class: 'wd-pad', tabindex: '0', role: 'slider', 'aria-label': 'Shade: left is pale, up is bright' }, knob);
    const hue = h('input', { class: 'wd-hue', type: 'range', min: '0', max: '359', step: '1', 'aria-label': 'Hue' });
    const now = h('div', { class: 'wd-now' }), hexIn = h('input', { maxlength: '7', spellcheck: 'false', autocomplete: 'off', 'aria-label': 'Color code' }), hexBox = h('label', { class: 'wd-hex' }, [h('span', {}, '#'), hexIn]);
    const rec = h('div', { class: 'wd-recent' });
    let pending = null;
    const apply = (keep = false) => {
      const hex = hsvToHex(hsv);
      if (!pending) pending = requestAnimationFrame(() => { pending = null; set({ colours: { [part]: hsvToHex(hsv) }, outfit: null }); });
      if (keep) keepRecent(hex);
      draw(hex);
    };
    // A drag or slide that ends sends its last colour at once, before the panel reads the worn colour back.
    const flush = () => { if (pending) { cancelAnimationFrame(pending); pending = null; set({ colours: { [part]: hsvToHex(hsv) }, outfit: null }); } };
    const draw = hex => {
      pad.style.setProperty('--hue', `hsl(${hsv.h} 100% 50%)`); hue.style.setProperty('--hue', `hsl(${hsv.h} 100% 50%)`);
      knob.style.left = `${hsv.s * 100}%`; knob.style.top = `${(1 - hsv.v) * 100}%`; knob.style.background = hex;
      hue.value = String(Math.round(hsv.h)); now.style.background = hex;
      if (document.activeElement !== hexIn) hexIn.value = hex.slice(1).toUpperCase();
      pad.setAttribute('aria-valuetext', hex);
    };
    const fromPointer = e => { const r = pad.getBoundingClientRect(); hsv.s = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)); hsv.v = 1 - Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)); apply(); };
    pad.addEventListener('pointerdown', e => { dragging = true; pad.setPointerCapture(e.pointerId); fromPointer(e); });
    pad.addEventListener('pointermove', e => { if (dragging) fromPointer(e); });
    const end = () => { if (!dragging) return; flush(); dragging = false; keepRecent(hsvToHex(hsv)); sync(); };
    pad.addEventListener('pointerup', end); pad.addEventListener('pointercancel', end);
    pad.addEventListener('keydown', e => {
      const k = e.shiftKey ? 0.1 : 0.02, moves = { ArrowLeft: [-k, 0], ArrowRight: [k, 0], ArrowUp: [0, k], ArrowDown: [0, -k] }[e.key];
      if (!moves) return;
      e.preventDefault(); hsv.s = Math.min(1, Math.max(0, hsv.s + moves[0])); hsv.v = Math.min(1, Math.max(0, hsv.v + moves[1])); apply();
    });
    pad.addEventListener('keyup', e => { if (e.key.startsWith('Arrow')) { flush(); keepRecent(hsvToHex(hsv)); sync(); } });
    hue.addEventListener('input', () => { dragging = true; hsv.h = Number(hue.value); if (hsv.s < 0.05) hsv.s = 0.6; if (hsv.v < 0.05) hsv.v = 0.7; apply(); });
    hue.addEventListener('change', () => { flush(); dragging = false; keepRecent(hsvToHex(hsv)); sync(); });
    hexIn.addEventListener('input', () => { const c = cleanHex(hexIn.value); hexBox.classList.toggle('bad', !c && hexIn.value.length > 0); if (c && hexIn.value.replace('#', '').length === 6) { Object.assign(hsv, hexToHsv(c)); apply(); } });
    hexIn.addEventListener('change', () => { const c = cleanHex(hexIn.value); if (c) { Object.assign(hsv, hexToHsv(c)); apply(true); hexBox.classList.remove('bad'); } });
    hexIn.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === 'Escape') hexIn.blur(); });
    hexIn.addEventListener('blur', () => { if (!cleanHex(hexIn.value)) { hexBox.classList.remove('bad'); draw(hsvToHex(hsv)); } });
    // Read the worn colour into the picker (not while it is being dragged, so it never jumps under the finger).
    function pull() {
      const c = colourOf(part);
      if (c !== 'gold') Object.assign(hsv, hexToHsv(c));
      draw(c === 'gold' ? '#c9a227' : hsvToHex(hsv));
    }
    ups.push(() => { if (!dragging) pull(); });
    ups.push(() => {
      rec.replaceChildren(h('small', {}, recent.length ? 'Recent' : 'Your custom colors show up here.'));
      for (const c of recent) {
        const b = button('wd-sw', '', () => { set({ colours: { [part]: c }, outfit: null }); }, { 'aria-label': `Recent ${c}`, style: `background:${c}` });
        peek(b, c.toUpperCase());
        b.setAttribute('aria-pressed', String(colourOf(part) === c));
        rec.append(b);
      }
    });
    const reset = button('wd-link', 'Back to the default', () => { set({ colours: { [part]: defaultOf(part) }, outfit: null }); pull(); });
    const goldNote = h('p', { class: 'wd-note' });
    ups.push(() => { goldNote.textContent = has('gold') ? 'Gold is yours: it works on every part.' : `Gold unlocks with ${GOLD_HINT.toLowerCase()}`; });
    return [
      h('div', { class: 'wd-lbl' }, 'Part'), parts,
      h('div', { class: 'wd-lbl' }, ['Quick picks', which]), quick, goldNote,
      h('div', { class: 'wd-lbl' }, ['Custom', reset]),
      h('div', { class: 'wd-custom' }, [pad, hue, h('div', { class: 'wd-row' }, [now, hexBox]), rec]),
    ];
  }

  function gearSection() {
    const items = PARTS.slice(3).map(([id, name]) => {
      const sub = h('small'), chip = h('i'), dot = button('wd-colbtn', '', () => { part = id; openSection('colours'); }, { 'aria-label': `${name} color` });
      dot.append(chip, 'Color');
      const tog = button('wd-tog', '', () => { const acc = me.look.acc; set({ acc: acc.includes(id) ? acc.filter(x => x !== id) : [...acc, id] }); }, { 'aria-label': `Wear the ${name.toLowerCase()}` });
      pressed(tog, () => me.look.acc.includes(id));
      ups.push(() => { const on = me.look.acc.includes(id); sub.textContent = on ? 'Wearing' : 'Off'; sub.classList.toggle('wd-ok', on); paint(chip, colourOf(id)); });
      return h('div', { class: 'wd-item' }, [h('span', { html: ICONS[id].replace('<svg class=""', '<svg class="pic"') }), h('div', {}, [h('b', {}, name), sub]), h('div', { class: 'acts' }, [dot, tog])]);
    });
    return [h('div', { class: 'wd-lbl' }, 'Accessories'), h('div', { class: 'wd-grid' }, items)];
  }

  function earnedSection() {
    // Worn only while the visor head is on: another head over a red visor is that head, not the visor.
    const redVisor = () => me.look.visor === 'red' && me.look.head === 'visor';
    const rows = [
      ['mosaic', 'Mosaic head', () => me.mosaicUnlocked, 'Ask the computer at the desk who you are.', 'Your own head, behind a soft blur.', () => me.look.head === 'mosaic', () => set({ head: me.look.head === 'mosaic' ? 'hood' : 'mosaic', hood: null })],
      ['kit', OUTFITS.kit?.label ?? 'BEHI 22 keeper kit', () => has('kit'), "One star on the walkers' stage at the range.", 'A black hoodie with 22 on the back.', () => me.look.outfit === 'kit', () => set({ outfit: me.look.outfit === 'kit' ? null : 'kit' })],
      ['visor', 'Red visor', () => has('visor'), 'Ten blocks in a row in the saber training.', 'The visor head, glowing red.', redVisor, () => set(redVisor() ? { visor: 'teal' } : { visor: 'red', head: 'visor', hood: null })],
      ['gold', 'Gold', () => has('gold'), GOLD_HINT, 'A color for any part, in Colors.', null, () => openSection('colours')],
    ];
    const items = rows.map(([id, name, got, how, what, worn, act]) => {
      const sub = h('small'), b = button('wd-btn', '', act), row = h('div', { class: 'wd-item' }, [h('span', { html: EARNED_PIC[id] }), h('div', {}, [h('b', {}, name), sub]), b]);
      ups.push(() => {
        const ok = got();
        row.classList.toggle('locked', !ok); sub.textContent = ok ? what : how;
        b.hidden = !ok; b.textContent = worn ? (worn() ? 'Take off' : 'Wear') : 'Use it'; b.setAttribute('aria-pressed', String(!!worn?.()));
      });
      return row;
    });
    return [h('div', { class: 'wd-lbl' }, 'Earned looks'), h('div', { class: 'wd-grid' }, items)];
  }

  let tabs = [], secs = {}, title = null, subtitle = null;
  function openSection(c) { cat = c; for (const [id] of CATS) secs[id].hidden = id !== cat; el.querySelector('.wd-body').scrollTop = 0; sync(); }
  function build() {
    ups = [];
    title = h('b', {}, 'WARDROBE'); subtitle = h('small');
    const close = button('wd-x', `${ICONS.close}<span>Close</span>`, hide, { 'aria-label': 'Close the wardrobe' });
    secs = { look: h('section', {}, lookSection()), colours: h('section', {}, coloursSection()), gear: h('section', {}, gearSection()), earned: h('section', {}, earnedSection()) };
    tabs = CATS.map(([id, name]) => { const t = button('wd-tab', `${ICONS[id]}<span>${name}</span>`, () => openSection(id)); pressed(t, () => cat === id); return t; });
    ups.push(() => { subtitle.textContent = CATS.find(c => c[0] === cat)[2]; });
    el.replaceChildren(h('nav', { class: 'wd-rail', 'aria-label': 'Wardrobe sections' }, tabs),
      h('div', { class: 'wd-body' }, [h('header', { class: 'wd-head' }, [h('div', {}, [title, subtitle]), close]), ...CATS.map(([id]) => secs[id])]));
    for (const [id] of CATS) secs[id].hidden = id !== cat;
  }
  function sync() { if (el) for (const f of ups) f(); }
  function show() {
    if (el) return;
    el = h('div', { class: 'wd', role: 'dialog', 'aria-label': 'Wardrobe' });
    document.body.append(el);
    build(); sync();
    onOpen?.();
  }
  function hide() { if (!el) return; el.remove(); el = null; dragging = false; onClose?.(); }
  return { show, hide, toggle() { el ? hide() : show(); }, get open() { return !!el; }, render: sync };
}
