// The choices at the piano: the screen, where one looks from, the colours and the words for leaving a song playing.
export const WAYS = ['fall', 'pages', 'keys'], VIEWS = ['over', 'shoulder', 'front'];
export const LEAVE = ['Leave it playing', 'Keep the music', 'Let it play on'];
export const HEARTS = ["Behbod's favorites", 'Closest to my heart', 'The ones I keep playing'];
// Each world: the right hand's colour and the left's, yours and BH-22's, the accent of the buttons, the ground behind the
// books, and the cloths the books are bound in, each [cloth, ink, first colour, second, third].
export const WORLDS = {
  tide: { right: '#3ee6c4', left: '#8fa4ff', you: '#f4fbff', bh22: '#ff9ac0', accent: '#3ee6c4', ground: ['#0f2a33', '#060a11'],
    cloths: [['#0d3038', '#eafaf4', '#3ee6c4', '#7fb7d6', '#0a1e27'], ['#161f45', '#eaf0ff', '#8fa4ff', '#5ce0cf', '#0c1230'], ['#dfeae6', '#10303a', '#1c7f78', '#5d79c9', '#b9d3cd'], ['#0b1017', '#dcf5ee', '#3ee6c4', '#64748f', '#1a2836']] },
  dusk: { right: '#ff9db4', left: '#6fd3e8', you: '#fff6f8', bh22: '#c3a2ff', accent: '#6fe3d2', ground: ['#331a38', '#0b0710'],
    cloths: [['#3a1836', '#ffe9ef', '#ff9db4', '#8f7fd8', '#240d24'], ['#1c1c46', '#f1ecff', '#a99bff', '#ff9db4', '#101030'], ['#f0e2e4', '#3a1836', '#b2446b', '#4b7f9c', '#dcc3c9'], ['#4a1a2c', '#ffeae6', '#ff8f8f', '#6fd3e8', '#2d0d1a']] },
  frost: { right: '#a9e4ff', left: '#ff9c86', you: '#ffffff', bh22: '#c9f27b', accent: '#7fe3d6', ground: ['#1d2a38', '#080c12'],
    cloths: [['#e6eaec', '#16222e', '#2f6f8f', '#e2705a', '#c7d1d6'], ['#d3dee2', '#14242f', '#1f7f7a', '#e2705a', '#b2c4ca'], ['#1b2733', '#eef6fa', '#a9e4ff', '#ff9c86', '#101922'], ['#f1ece8', '#231f26', '#e2705a', '#2f6f8f', '#dcd2cb']] },
};
export const DEFAULTS = { way: 'keys', view: 'over', world: 'tide', leave: 0, heart: 0, songs: 'books', shelf: 'playable' };
const ALLOWED = { way: WAYS, view: VIEWS, world: Object.keys(WORLDS), leave: LEAVE.map((_, i) => i), heart: HEARTS.map((_, i) => i), songs: ['books', 'vinyl'], shelf: ['playable', 'all'] };

// What the page's address asks for (?way=fall&view=front), anything unknown left as it is.
export function choose(get, was = DEFAULTS) {
  const out = { ...was };
  for (const [k, list] of Object.entries(ALLOWED)) { const v = get(k), hit = list.find(x => String(x) === String(v)); if (hit !== undefined) out[k] = hit; }
  return out;
}
