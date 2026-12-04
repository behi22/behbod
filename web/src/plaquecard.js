// A plaque read up close: its title, the word in Persian, the story and where it comes from, on a brass card in the
// middle of the screen, with the game it stands by one press away.
import { PLAQUES } from './pure/shahnameh.js';
import { FA_FONT } from './shah/art.js';

const SERIF = "Georgia, 'Times New Roman', serif";
const SOURCE = 'Shahnameh, the reign of Khosrow';
const CSS = `
.plq-back { position: fixed; inset: 0; z-index: 60; display: grid; place-items: center; padding: 16px; background: rgba(5,7,11,.72);
  overflow-y: auto; overscroll-behavior: contain; animation: plq-fade .18s ease-out; }
.plq { width: min(620px, 100%); padding: 30px 34px 24px; border-radius: 6px; color: #f3dca0; font-family: ${SERIF}; text-align: left;
  background: linear-gradient(135deg, #6a4a22, #8a6530 50%, #5a3d1a); box-shadow: inset 0 0 0 5px #d9b46a, inset 0 0 0 11px rgba(40,24,8,.55), 0 24px 60px rgba(0,0,0,.6);
  animation: plq-pop .24s cubic-bezier(.2,1.3,.4,1); }
.plq-back, .plq-back * { box-sizing: border-box; }
.plq:focus { outline: none; }
.plq-top { display: flex; align-items: baseline; justify-content: space-between; gap: 16px; }
.plq h2 { margin: 0; font-size: 22px; font-weight: 700; letter-spacing: .08em; }
.plq-fa { font-family: ${FA_FONT}; font-size: 26px; line-height: 1.2; white-space: nowrap; }
.plq hr { border: 0; height: 2px; background: #f3dca0; opacity: .8; margin: 12px 0 16px; }
.plq p { margin: 0 0 14px; font-size: 17px; line-height: 1.6; }
.plq small { display: block; font-style: italic; opacity: .85; font-size: 13px; }
.plq-row { display: flex; flex-wrap: wrap; gap: 10px; justify-content: flex-end; margin-top: 20px; }
.plq-row button { font: 600 13px ${SERIF}; min-height: 38px; padding: 9px 16px; border-radius: 4px; border: 1px solid #f3dca0; background: rgba(0,0,0,.18); color: #f3dca0; cursor: pointer; }
.plq-row .plq-main { background: #f3dca0; color: #3a2610; }
.plq-row button:focus-visible { outline: 2px solid #fff3cf; outline-offset: 2px; }
@media (hover: hover) { .plq-row button:hover { background: rgba(0,0,0,.32); } .plq-row .plq-main:hover { background: #fff3cf; } }
@media (max-width: 560px) { .plq { padding: 24px 22px 20px; } .plq h2 { font-size: 18px; } .plq-fa { font-size: 22px; } .plq p { font-size: 16px; } .plq-row button { flex: 1; } }
@keyframes plq-fade { from { opacity: 0; } }
@keyframes plq-pop { from { transform: scale(.94); opacity: 0; } }
@media (prefers-reduced-motion: reduce) { .plq-back, .plq { animation: none; } }
`;

let styled = false, current = null;

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };

// Opens plaque `id`; `play` (with its `label`) is the game beside it. Returns false for an id that is not a plaque.
export function openPlaque(id, { play, label, onClose } = {}) {
  const P = Object.hasOwn(PLAQUES, id) ? PLAQUES[id] : null;
  if (!P) return false;
  current?.close();
  if (!styled) { const st = el('style'); st.dataset.plaque = ''; st.textContent = CSS; document.head.append(st); styled = true; }
  const before = document.activeElement;
  const title = el('h2', '', P.title.toUpperCase());
  title.id = 'plq-title';
  const fa = el('span', 'plq-fa', P.fa);
  fa.lang = 'fa'; fa.dir = 'rtl';
  const buttons = [];
  if (play) { const b = el('button', 'plq-main', label); b.type = 'button'; b.onclick = () => { close(); play(); }; buttons.push(b); }
  const shut = el('button', play ? '' : 'plq-main', 'Close');
  shut.type = 'button'; shut.onclick = () => close();
  buttons.push(shut);
  const row = el('div', 'plq-row'); row.append(...buttons);
  const top = el('div', 'plq-top'); top.append(title, fa);
  const card = el('div', 'plq');
  card.setAttribute('role', 'dialog'); card.setAttribute('aria-modal', 'true'); card.setAttribute('aria-labelledby', 'plq-title'); card.tabIndex = -1;
  card.append(top, el('hr'), el('p', '', P.text), el('small', '', SOURCE), row);
  const back = el('div', 'plq-back');
  back.append(card);
  back.addEventListener('pointerdown', e => { if (e.target === back) close(); });
  // Keys go to the card alone while it is open: Esc closes it and Tab stays on its buttons.
  const onKey = e => {
    e.stopPropagation();
    if (e.key === 'Escape') { e.preventDefault(); close(); }
    else if (e.key === 'Tab') {
      const i = buttons.indexOf(document.activeElement), next = (i + (e.shiftKey ? -1 : 1) + buttons.length) % buttons.length;
      e.preventDefault(); buttons[i < 0 ? 0 : next].focus();
    }
  };
  addEventListener('keydown', onKey, true);
  document.body.append(back);
  buttons[0].focus({ preventScroll: true });
  let open = true;
  function close() {
    if (!open) return;
    open = false;
    removeEventListener('keydown', onKey, true);
    back.remove();
    if (current === handle) current = null;
    if (before && before.isConnected && typeof before.focus === 'function') before.focus({ preventScroll: true });
    onClose?.();
  }
  const handle = { close };
  current = handle;
  return true;
}
