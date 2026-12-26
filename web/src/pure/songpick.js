// Picking a song without the page: where each one stands round the chosen one, where a key takes you, and the figures
// a record and its words are made from.

// How far song `i` of `n` stands from the chosen one, `cur`: they go round in a ring, the smaller half on the left.
export function placeOf(i, cur, n) {
  const left = Math.floor((n - 1) / 2);
  return ((i - cur + n + left) % n) - left;
}

// By name from A to Z, numbers in their own order: Idea 1, Idea 10, Idea 22.
export const byName = (a, b) => a.title.localeCompare(b.title, 'en', { numeric: true });

// The song a key moves to, or null for a key the choice leaves alone.
export function keyTo(cur, key, n) {
  const to = { ArrowLeft: cur + n - 1, ArrowRight: cur + 1, Home: 0, End: n - 1 }[key];
  return to === undefined ? null : to % n;
}

// The book over or under the chosen one where they stand in rows: `at` their middles, `way` -1 for up. The last row leads nowhere.
export function stepIn(at, cur, way) {
  const [x, y] = at[cur], on = at.map((p, i) => [i, p[0], (p[1] - y) * way]).filter(p => p[2] > 4);
  if (!on.length) return cur;
  const row = Math.min(...on.map(p => p[2]));
  return on.filter(p => p[2] < row + 4).reduce((a, b) => (Math.abs(b[1] - x) < Math.abs(a[1] - x) ? b : a))[0];
}

export const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// How loud each of `bins` equal parts of a song is, 0 to 1 with the loudest at 1: a record's grooves are cut by it.
export function loudness({ notes, duration }, bins) {
  const out = new Array(bins).fill(0);
  for (const n of notes) out[Math.min(bins - 1, Math.floor((n.t / duration) * bins))] += n.vel;
  const most = Math.max(...out);
  return out.map(v => v / most);
}
