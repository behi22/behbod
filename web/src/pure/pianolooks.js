// The choices still open at the piano: the row on top, the row at the foot, a key that is down, the letters, and three pieces of
// wording. Everything else about its screen is settled.
export const LEAVE = [['Stop the music', 'Leave it playing'], ['Music off', 'Music on'], ['In silence', 'With the music']];
export const NAMES = ['Song book', 'The songs', 'Sheet music'];
export const HEART = 'Closest to my heart';
// Paper and ink. `right`, `left`, `you`, `bh22`: whose note it is, `ink` the same four on paper and on the keys; `accent` the
// buttons; `ground` and `cloths` what the books are drawn with, each cloth [cloth, ink, first colour, second, third].
export const WORLD = 'frost';
export const WORLDS = {
  frost: { right: '#a9e4ff', left: '#ff9c86', you: '#7fe3d6', bh22: '#c9f27b', accent: '#7fe3d6', ink: { right: '#1d86c4', left: '#df5b41', you: '#0c9a86', bh22: '#6f9a1c' }, ground: ['#1d2a38', '#080c12'],
    cloths: [['#e6eaec', '#16222e', '#2f6f8f', '#e2705a', '#c7d1d6'], ['#d3dee2', '#14242f', '#1f7f7a', '#e2705a', '#b2c4ca'], ['#1b2733', '#eef6fa', '#a9e4ff', '#ff9c86', '#101922'], ['#f1ece8', '#231f26', '#e2705a', '#2f6f8f', '#dcd2cb']] },
};
export const DEFAULTS = { top: 'line', foot: 'line', press: 'wash', letters: 'rail', leave: 0, name: 0, songs: 'books', shelf: 'playable' };
const ALLOWED = { top: ['line', 'glass', 'dial'], foot: ['line', 'islands', 'icons'], press: ['wash', 'under', 'touch'], letters: ['keys', 'rail', 'light'], leave: LEAVE.map((_, i) => i), name: NAMES.map((_, i) => i), songs: ['books', 'vinyl'], shelf: ['playable', 'all'] };

// What the page's address asks for (?top=dial&letters=rail), anything unknown left as it is.
export function choose(get, was = DEFAULTS) {
  const out = { ...was };
  for (const [k, list] of Object.entries(ALLOWED)) { const v = get(k), hit = list.find(x => String(x) === String(v)); if (hit !== undefined) out[k] = hit; }
  return out;
}
