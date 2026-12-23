import { aboutView } from './about.js';
// A reading panel over the room: the story book, the about board, the 3D printer's screen, and the guestbook and mailbox, which keep
// what you write on this device only until their server is set up. Everything typed is shown with textContent, never as HTML.
const CSS = `
.pn { position: fixed; inset: 0; z-index: 30; display: grid; place-items: center; background: rgba(5, 7, 11, .55); padding: 16px; }
.pn-box { width: min(520px, 100%); max-height: calc(100dvh - 32px); overflow: auto; box-sizing: border-box; padding: 18px 20px; border-radius: 14px;
  background: rgba(12, 15, 22, .95); border: 1px solid rgba(255,255,255,.14); color: #dfe5ee; font: 400 14px/1.55 system-ui, sans-serif; }
.pn-box h2 { margin: 0 0 10px; font: 600 12px/1.3 ui-monospace, Menlo, Consolas, monospace; letter-spacing: .14em; color: #3ee6c4; display: flex; justify-content: space-between; align-items: center; gap: 10px; }
.pn-box p { margin: 8px 0; }
.pn-box .dim { color: #8a93a6; font-size: 12px; }
.pn-box a { color: #3ee6c4; }
.pn-box button { font: 500 12px/1.3 ui-monospace, Menlo, Consolas, monospace; color: #e8edf5; background: rgba(255,255,255,.06); border: 1px solid rgba(255,255,255,.16); border-radius: 999px; padding: 6px 12px; cursor: pointer; }
.pn-box input, .pn-box textarea { width: 100%; box-sizing: border-box; font: inherit; font-size: 16px; color: #e8edf5; background: rgba(255,255,255,.05); border: 1px solid rgba(255,255,255,.16); border-radius: 8px; padding: 8px 10px; margin: 4px 0; }
.pn-box textarea { min-height: 90px; resize: vertical; }
.pn-row { display: flex; gap: 8px; justify-content: flex-end; margin-top: 10px; flex-wrap: wrap; }
.pn-list { list-style: none; padding: 0; margin: 10px 0 0; }
.pn-list li { padding: 8px 0; border-top: 1px solid rgba(255,255,255,.08); overflow-wrap: anywhere; }
.pn-list b { color: #fff; font-weight: 600; }
.pn-box .pn-said { color: #3ee6c4; margin-bottom: 0; }
`;
const el = (tag, props = {}, ...kids) => { const e = document.createElement(tag); Object.assign(e, props); e.append(...kids); return e; };
const FOCUSABLE = 'button, input, textarea, select, a[href], [tabindex]:not([tabindex="-1"])';

export function makePanels(store) {
  if (!document.getElementById('pn-css')) { const s = document.createElement('style'); s.id = 'pn-css'; s.textContent = CSS; document.head.append(s); }
  let open = null, sized = 0, asked = 0;
  const NONE = Object.freeze({ right: 0, bottom: 0 });
  addEventListener('resize', () => { sized++; });
  // `keys`, when given, sees each key first and returns true for one it used (the games' arrows).
  function show(title, build, variant = '', onClose = null, keys = null) {
    close();
    const back = document.activeElement, box = el('div', { className: 'pn-box' });
    const shut = el('button', { type: 'button', textContent: 'Close' });
    shut.addEventListener('click', close);
    const root = el('div', { className: variant ? `pn pn-${variant}` : 'pn' }, box);
    root.setAttribute('role', 'dialog'); root.ariaLabel = title;
    root.addEventListener('pointerdown', e => { if (e.target === root) close(); });
    const render = () => { box.replaceChildren(el('h2', {}, title, shut), ...build(render)); };
    render();
    // Keys typed into the panel stay in it, Tab and Shift+Tab go round its own controls only, and Esc closes it.
    const onKey = e => {
      e.stopPropagation();
      if (keys?.(e)) e.preventDefault();
      else if (e.key === 'Escape') close();
      else if (e.key === 'Tab') { e.preventDefault(); cycle(box, e.shiftKey ? -1 : 1); }
    };
    addEventListener('keydown', onKey, true);
    document.body.append(root);
    open = { root, box, onKey, onClose, variant, back };
  }
  function cycle(box, dir) {
    const all = [...box.querySelectorAll(FOCUSABLE)].filter(n => !n.disabled && n.tabIndex >= 0 && n.getClientRects().length);
    if (!all.length) return;
    const i = all.indexOf(document.activeElement);
    all[i < 0 ? (dir > 0 ? 0 : all.length - 1) : (i + dir + all.length) % all.length].focus();
  }
  function close() {
    asked++;
    if (!open) return;
    const was = open;
    removeEventListener('keydown', was.onKey, true);
    was.root.remove();
    open = null;
    was.onClose?.();
    if (was.back?.isConnected && was.back !== document.body) was.back.focus({ preventScroll: true });
  }
  const load = key => { try { const v = JSON.parse(store.get(key) || '[]'); return Array.isArray(v) ? v.filter(x => x && typeof x.text === 'string').slice(-30) : []; } catch (e) { return []; } };
  const save = (key, list) => store.set(key, JSON.stringify(list.slice(-30)));

  const STORY = [
    ['Home', 'A home that only exists here: a desk that faces the water, a piano, tea always on, and a cat who owns the window sill.'],
    ['The residents', 'BH-22 patrols, docks under the stairs and tells a story by the fire. Pishi keeps watch from the window or the perch over the fire. Jessi naps by the glass and will fetch for anyone.'],
    ['Look around', 'Most things here do something. Sit down by the fire and BH-22 comes over with a story from the Shahnameh, or pick from all fourteen in the reading chair in the library. Try the bookcase there, the telescope on the balcony, and the terminal at the desk. The range behind it holds the last door.'],
  ];
  return {
    get open() { return !!open; },
    get variant() { return open?.variant ?? null; },
    close,
    show,
    book() {
      let page = 0;
      show('THE STORY', render => {
        const [h, text] = STORY[page];
        const prev = el('button', { type: 'button', textContent: 'Back', disabled: page === 0 });
        const next = el('button', { type: 'button', textContent: page === STORY.length - 1 ? 'The end' : 'Next', disabled: page === STORY.length - 1 });
        prev.addEventListener('click', () => { page--; render(); });
        next.addEventListener('click', () => { page++; render(); });
        return [el('p', {}, el('b', { textContent: h })), el('p', { textContent: text }), el('p', { className: 'dim', textContent: `Page ${page + 1} of ${STORY.length}` }), el('div', { className: 'pn-row' }, prev, next)];
      });
    },
    // The about page: its own sheet (src/about.js), its flaps and signature stopped when it closes.
    about() {
      let view = null;
      show('ABOUT', () => { view?.stop(); view = aboutView({ message: () => this.mailbox() }); return view.nodes; }, 'about', () => view?.stop());
    },
    // The guestbook keeps signatures on this device; the shared one comes with its server.
    guestbook() {
      const KEY = 'loft.guestbook';
      show('GUESTBOOK', render => {
        const list = load(KEY);
        const name = el('input', { maxLength: 40, placeholder: 'Your name (optional)', ariaLabel: 'Your name' });
        const text = el('textarea', { maxLength: 200, placeholder: 'Say hello', ariaLabel: 'Your message' });
        const sign = el('button', { type: 'button', textContent: 'Sign' });
        sign.addEventListener('click', () => {
          const t = text.value.trim();
          if (!t) return;
          save(KEY, [...list, { name: name.value.trim().slice(0, 40), text: t.slice(0, 200), at: Date.now() }]);
          render();
        });
        return [
          name, text, el('div', { className: 'pn-row' }, sign),
          el('ul', { className: 'pn-list' }, ...list.slice().reverse().map(g => el('li', {}, el('b', { textContent: g.name || 'Someone' }), ' ', g.text))),
        ];
      });
    },
    // The screen's code is usually here already (the printer fetches it as you come near); a later open or close wins.
    printer(pr, { onClose } = {}) {
      const ask = ++asked;
      import('./printscreen.js').then(({ printScreen }) => {
        if (ask !== asked) return;
        const screen = printScreen(pr, { touch: matchMedia('(pointer: coarse)').matches });
        show('3D PRINTER', () => screen.nodes, 'printer', () => { screen.stop(); onClose?.(); });
      }, e => { if (ask === asked) { console.warn('[loft] printer screen:', e.message); onClose?.(); } });
    },
    // Measured once and again only on a resize: it is asked every frame, and measuring forces the page's layout.
    cover() {
      if (!open || open.variant !== 'printer') return NONE;
      if (open.cover && open.coverAt === sized) return open.cover;
      const r = open.box.getBoundingClientRect(), W = innerWidth || 1, H = innerHeight || 1;
      open.coverAt = sized;
      return (open.cover = r.top > H * 0.3 ? { right: 0, bottom: Math.min(0.8, (H - r.top) / H) } : { right: Math.min(0.8, (W - r.left) / W), bottom: 0 });
    },
    // The mailbox cannot send yet, and says so; a note written here waits on this device.
    mailbox() {
      const KEY = 'loft.mail';
      show('MAILBOX', render => {
        const kept = load(KEY);
        const text = el('textarea', { maxLength: 600, placeholder: 'Write me a note', ariaLabel: 'Your note' });
        const keep = el('button', { type: 'button', textContent: 'Keep it for later' });
        keep.addEventListener('click', () => { const t = text.value.trim(); if (!t) return; save(KEY, [...kept, { text: t.slice(0, 600), at: Date.now() }]); render(); });
        return [
          text, el('div', { className: 'pn-row' }, keep),
          el('ul', { className: 'pn-list' }, ...kept.slice().reverse().map(m => el('li', { textContent: m.text }))),
        ];
      });
    },
  };
}
