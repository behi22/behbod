import { SETS } from './bookform.js';

// The choices still open at the piano: the row on top, the row at the foot, a key that is down, the letters, two pieces of
// wording, how the song book is laid out and how its books are bound. Everything else about its screen is settled.
export const LEAVE = [['Stop the music', 'Leave it playing'], ['Music off', 'Music on'], ['In silence', 'With the music']];
export const NAMES = ['Song book', 'The songs', 'Sheet music'];
// The song book: one shelf from A to Z under the open book, or his favorites first and the others under them, beside it.
export const MENUS = ['a', 'b'];
export const HEART = 'Closest to my heart';
// Paper and ink. `right`, `left`, `you`, `bh22`: whose note it is, `ink` the same four on paper and on the keys; `accent` the
// buttons.
export const WORLD = 'frost';
export const WORLDS = {
  frost: { right: '#a9e4ff', left: '#ff9c86', you: '#7fe3d6', bh22: '#c9f27b', accent: '#7fe3d6', ink: { right: '#1d86c4', left: '#df5b41', you: '#0c9a86', bh22: '#6f9a1c' } },
};
export const DEFAULTS = { top: 'line', foot: 'line', press: 'wash', letters: 'rail', leave: 0, name: 0, songs: 'books', books: 'cloth', menu: 'a' };
const ALLOWED = { top: ['line', 'glass', 'dial'], foot: ['line', 'islands', 'icons'], press: ['wash', 'under', 'touch'], letters: ['keys', 'rail', 'light'], leave: LEAVE.map((_, i) => i), name: NAMES.map((_, i) => i), songs: ['books', 'vinyl'], books: SETS, menu: MENUS };

// What the page's address asks for (?top=dial&letters=rail), anything unknown left as it is.
export function choose(get, was = DEFAULTS) {
  const out = { ...was };
  for (const [k, list] of Object.entries(ALLOWED)) { const v = get(k), hit = list.find(x => String(x) === String(v)); if (hit !== undefined) out[k] = hit; }
  return out;
}
