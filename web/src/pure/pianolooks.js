import { SETS } from './bookform.js';

// The choices at the piano: the screen, where one looks from, the colours and the words for leaving a song playing.
export const WAYS = ['fall', 'pages', 'keys'], VIEWS = ['over', 'shoulder', 'front'];
// The song book: one shelf from A to Z under the open book, or his favorites first and the others under them, beside it.
export const MENUS = ['a', 'b'];
export const LEAVE = ['Leave it playing', 'Keep the music', 'Let it play on'];
export const HEARTS = ["Behbod's favorites", 'Closest to my heart', 'The ones I keep playing'];
// Each world: the right hand's colour and the left's, yours and BH-22's, the accent of the buttons.
export const WORLDS = {
  tide: { right: '#3ee6c4', left: '#8fa4ff', you: '#f4fbff', bh22: '#ff9ac0', accent: '#3ee6c4' },
  dusk: { right: '#ff9db4', left: '#6fd3e8', you: '#fff6f8', bh22: '#c3a2ff', accent: '#6fe3d2' },
  frost: { right: '#a9e4ff', left: '#ff9c86', you: '#ffffff', bh22: '#c9f27b', accent: '#7fe3d6' },
};
export const DEFAULTS = { way: 'keys', view: 'over', world: 'tide', leave: 0, heart: 1, songs: 'books', shelf: 'playable', books: 'cloth', menu: 'a' };
const ALLOWED = { way: WAYS, view: VIEWS, world: Object.keys(WORLDS), leave: LEAVE.map((_, i) => i), heart: HEARTS.map((_, i) => i), songs: ['books', 'vinyl'], shelf: ['playable', 'all'], books: SETS, menu: MENUS };

// What the page's address asks for (?way=fall&view=front), anything unknown left as it is.
export function choose(get, was = DEFAULTS) {
  const out = { ...was };
  for (const [k, list] of Object.entries(ALLOWED)) { const v = get(k), hit = list.find(x => String(x) === String(v)); if (hit !== undefined) out[k] = hit; }
  return out;
}
