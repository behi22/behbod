// The loft's mini games as full-screen overlays. Each game loads only when it is first opened.
import { injectStyles, h, button, waiting } from './ui.js';
import { kitRow } from './kit.js';
import { tvMenu } from './tvmenu.js';
import { makeLoader } from './matchscreens.js';

// The 3D match opens on its own loading screen (`cover`), up while the game itself is fetched and built.
const match = (title, mode) => ({ title, sound: true, cover: () => makeLoader(mode), load: () => import('./match3d.js').then(m => ({ mount: (b, api, cover) => m.mount(b, api, mode, cover) })) });
// `inRoom`: played on its table in the house, which stays in sight behind it from the first moment.
const GAMES = {
  // The arcade cabinet's own menu: its two games side by side.
  arcade: { title: 'ARCADE', menu: [['skills', 'Skills Shooter', 'The Claude game. Shoot the skills, dodge the bugs, catch Claude.'], ['striker', 'Striker 22', 'Five penalties to take, five to save, then sudden death.', 'kit']] },
  // The TV's menu: the match's setup, then play the whole team, play in goal, or watch the save of the week (all 3D).
  tv: { title: 'MATCH NIGHT', custom: open => tvMenu({ open }) },
  'match-team': match('MATCH NIGHT', 'team'),
  'match-keeper': match('MATCH NIGHT', 'keeper'),
  replay: match('SAVE OF THE WEEK', 'replay'),
  skills: { title: 'SKILLS SHOOTER', load: () => import('./skills.js') },
  striker: { title: 'STRIKER 22', load: () => import('./striker.js') },
  holochess: { title: 'HOLOCHESS', load: () => import('./holochess.js') },
  backgammon: { title: 'BACKGAMMON', inRoom: true, cover: () => waiting('Setting up the board'), load: () => import('./backgammon.js') },
};

let current = null;
export const isGameOpen = () => !!(current && current.open);
// The match's modes play a stadium; every other game, and the TV's menu, keeps the house's sound.
export const hasOwnSound = name => !!GAMES[name]?.sound;

// `sound` and `toggleSound`: the house's Sound, for a game with a sound of its own, and its switch. `room`: the house
// drawn behind a game played on one of its tables (see main.js gameRoom).
export function openGame(name, opts = {}) {
  const { onClose, onEvent, sound, toggleSound, room } = opts, def = GAMES[name], own = hasOwnSound(name);
  if (!def) throw new Error(`Unknown game "${name}". Use ${Object.keys(GAMES).join(', ')}.`);
  if (current) current.close();
  injectStyles();

  const before = document.activeElement;
  const score = h('div', { class: 'g-score', 'aria-live': 'polite' });
  // The house's switch is under the overlay, so a game with its own sound carries a copy of it in its head.
  const mute = own && toggleSound ? h('button', { class: 'g-btn g-snd', type: 'button', onclick: () => { toggleSound(); showMute(); } }, [...document.querySelectorAll('#snd svg')].map(s => s.cloneNode(true))) : null;
  const showMute = () => { const on = !!sound?.on; mute.setAttribute('aria-pressed', String(on)); mute.setAttribute('aria-label', on ? 'Sound on' : 'Sound off'); };
  if (mute) showMute();
  const cover = def.cover?.();
  const body = h('div', { class: 'g-body' }, cover ? cover.el : h('div', { class: 'g-stage' }, h('p', { class: 'g-dim', style: 'text-align:center;margin-top:30vh', text: 'Loading' })));
  const root = h('div', { class: `g-overlay${def.inRoom ? ' g-room' : ''}`, role: 'dialog', 'aria-modal': 'true', 'aria-label': def.title, tabindex: '-1', oncontextmenu: e => e.preventDefault() },
    h('div', { class: 'g-head' }, h('div', { class: 'g-title', text: def.title }), score, mute, button('Close', () => handle.close())),
    body);

  let open = true, game = null, shown = '';
  const emit = (type, data = {}) => {
    if (!open || !onEvent) return;
    try { onEvent(type, { game: name, ...data }); } catch (err) { console.error(err); }
  };
  const api = {
    emit, sound: own ? sound : null, room: room || null,
    score(you, them) {
      if (shown === `${you}:${them}`) return;
      shown = `${you}:${them}`;
      score.replaceChildren('You', h('b', { text: `${you} : ${them}` }), 'Bot');
      emit('score', { you, them });
    },
    close: () => handle.close(),
  };
  // Capture phase on window runs before the loft's own key handlers, so stopping here keeps the loft still.
  const onKeyDown = e => {
    if (!open) return;
    e.stopPropagation();
    if (e.key === 'Escape') { e.preventDefault(); handle.close(); return; }
    if (game && game.key) game.key(e);
  };
  const onKeyUp = e => { if (open && game && game.keyup) game.keyup(e); };
  addEventListener('keydown', onKeyDown, true);
  addEventListener('keyup', onKeyUp, true);

  const handle = {
    close() {
      if (!open) return;
      open = false;
      removeEventListener('keydown', onKeyDown, true);
      removeEventListener('keyup', onKeyUp, true);
      try { game && game.destroy(); } catch (err) { console.error(err); }
      root.remove();
      if (current === handle) current = null;
      if (before && before.isConnected && typeof before.focus === 'function') before.focus({ preventScroll: true });
      if (onClose) try { onClose(); } catch (err) { console.error(err); }
    },
    get open() { return open; },
  };
  current = handle;

  document.body.append(root);
  root.focus({ preventScroll: true });
  requestAnimationFrame(() => root.classList.add('g-on'));
  if (def.custom) {
    body.replaceChildren(def.custom(id => openGame(id, opts)));
    body.querySelector('.g-main')?.focus({ preventScroll: true });
    return handle;
  }
  if (def.menu) {
    // A menu hands over to the game picked: that game opens in place of the menu, with the same hooks.
    body.replaceChildren(h('div', { class: 'g-menu' }, def.menu.map(([id, title, line, kit]) =>
      h('div', { class: 'g-card g-pick' }, h('h2', { text: title }), h('p', { text: line }), kit ? kitRow() : null,
        h('div', { class: 'g-row' }, button('Play', () => openGame(id, opts), 'g-main'))))));
    body.querySelector('.g-main')?.focus({ preventScroll: true });
    return handle;
  }
  def.load().then(m => {
    if (!open) return;
    if (!cover) body.replaceChildren();
    game = m.mount(body, api, cover);
  }).catch(err => {
    console.error(err);
    if (!open) return;
    if (cover) cover.fail();
    else body.replaceChildren(h('p', { class: 'g-dim', style: 'text-align:center;margin-top:30vh', text: 'This game could not load. Close it and try again.' }));
  });
  return handle;
}
