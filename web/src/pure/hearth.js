// How the lounge's fire moves: each flame's height, width and sway, and the coals' glow, as smooth functions of time.
// Pure, so the same moment always gives the same fire and the bounds can be checked.

// Flame k at time t (seconds): h and w scale its height and width about 1, sway shifts it sideways in metres.
export function flame(t, k) {
  const p = k * 1.7;
  const h = 1 + 0.18 * Math.sin(t * 7.3 + p) * Math.sin(t * 2.9 + p * 0.6) + 0.08 * Math.sin(t * 17.1 + p * 2.3);
  const w = 1 + 0.08 * Math.sin(t * 5.1 + p * 1.3);
  const sway = 0.012 * Math.sin(t * 3.7 + p) + 0.006 * Math.sin(t * 11.3 + p * 0.7);
  return { h, w, sway };
}

// The coals' glow, 0 to 1: a slow breath with a little unrest in it.
export function embers(t) {
  return 0.82 + 0.1 * Math.sin(t * 1.3) + 0.06 * Math.sin(t * 4.7 + 1.1) * Math.sin(t * 0.9);
}
