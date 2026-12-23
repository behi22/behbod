// Panels over the room for things you look at: the Shahnameh (the computer's own reader, from the book on the
// mezzanine), the projects (the computer's Projects app, from the frames up the stairs) and my favorite games (the
// shelf's covers in a cover flow). Each opens through the house's own panel, so Esc and Close (and a click outside the
// reader or the projects) put you back where you stood.
import { PROJECTS, GITHUB } from './pure/desktop.js';
import { makeReaderView, whenFonts } from './readerview.js';
import { gameFlow } from './gameflow.js';

const CSS = `
.pn.pn-look .pn-box > h2 { position: sticky; top: -18px; z-index: 1; margin: -18px -20px 10px; padding: 18px 20px 10px; background: #0c0f16; }
.pn.pn-reader .pn-box { display: grid; grid-template-rows: auto minmax(0, 1fr); width: min(1440px, 100%); height: min(900px, calc(100dvh - 32px)); padding: 0; overflow: hidden; }
.pn.pn-reader .pn-box > h2 { margin: 0; padding: 10px 14px 10px 20px; }
.lp-reader { position: relative; min-height: 0; }
.lp-projects li { padding: 10px 12px; border-radius: 10px; border-top: 0; margin-top: 6px; background: rgba(255,255,255,.03); }
.lp-projects li.lp-on { background: rgba(62,230,196,.08); box-shadow: inset 3px 0 0 #3ee6c4; }
.lp-line { display: block; color: #aeb7c6; margin: 2px 0 8px; }
.lp-links { display: flex; gap: 8px; flex-wrap: wrap; }
.pn-box .lp-links a { font: 500 12px/1.3 ui-monospace, Menlo, Consolas, monospace; color: #e8edf5; text-decoration: none; background: rgba(255,255,255,.06); border: 1px solid rgba(255,255,255,.16); border-radius: 999px; padding: 6px 12px; }
.pn-box .lp-links a:hover, .pn-box .lp-links a:focus-visible { border-color: #3ee6c4; color: #3ee6c4; }
@media (max-width: 640px), (max-height: 480px) {
  .pn.pn-reader { padding: 0; }
  .pn.pn-reader .pn-box { width: 100%; height: 100dvh; max-height: none; border: 0; border-radius: 0; }
}
`;
const el = (tag, props = {}, ...kids) => { const e = document.createElement(tag); Object.assign(e, props); e.append(...kids); return e; };
function style() {
  if (document.getElementById('lp-css')) return;
  document.head.append(el('style', { id: 'lp-css', textContent: CSS }));
}

export function makeLookPanels(panels, { coarse = false } = {}) {
  let gameAt = 0;
  return {
    // The Shahnameh, at the same page as on the computer.
    reader(desktop) {
      style();
      const holder = el('div', { className: 'lp-reader' });
      const view = makeReaderView({ state: () => desktop.reader, go: a => { desktop.readerGo(a); show(); } });
      const show = () => { const w = holder.clientWidth, h = holder.clientHeight; if (w && h) { view.show({ w, h }, Math.min(1.15, Math.max(1, h / 740)), devicePixelRatio || 1); view.settle(); } };
      const sized = new ResizeObserver(show);
      holder.append(view.el);
      panels.show('SHAHNAMEH', () => [holder], 'reader', () => sized.disconnect(), view.key);
      sized.observe(holder);
      whenFonts(show);
    },
    // The projects: the computer's Projects app, the one you came from marked. Links open in a new tab.
    projects(names, focus = null) {
      style();
      panels.show('PROJECTS', () => {
        const link = (text, href, label) => { const a = el('a', { href, target: '_blank', rel: 'noopener noreferrer', textContent: text }); a.setAttribute('aria-label', label); return a; };
        const list = el('ul', { className: 'pn-list lp-projects' }, ...names.filter(n => Object.hasOwn(PROJECTS, n)).map(n => {
          const info = PROJECTS[n], label = info.siteLabel || 'Open';
          const links = [...(info.site ? [link(label, info.site, `${label} ${n}`)] : []), link('Code', `${GITHUB}/${n}`, `The code of ${n}, on GitHub`)];
          return el('li', { className: n === focus ? 'lp-on' : '' }, el('b', { textContent: n }), el('span', { className: 'lp-line', textContent: info.line }), el('div', { className: 'lp-links' }, ...links));
        }));
        requestAnimationFrame(() => {
          const on = list.querySelector('.lp-on');
          on?.scrollIntoView({ block: 'nearest' });
          if (on && !coarse) on.querySelector('a')?.focus({ preventScroll: true });
        });
        return [el('p', { className: 'dim', textContent: 'Each link opens in a new tab.' }), list];
      }, 'look');
    },
    // My favorite games, back at the game you left it on: the room holds still behind it, as behind every panel but the
    // printer's (main.js).
    games() {
      const flow = gameFlow({ start: gameAt });
      panels.show('My favorite games', () => flow.nodes, 'games', () => { gameAt = flow.at; flow.stop(); }, flow.key);
    },
  };
}
