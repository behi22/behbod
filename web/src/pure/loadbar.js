// How much of the files is here, 0 to 1, by their size: `got` bytes of `total` (0 until the server has said, then taken for
// as big as the others are on average).
export function arrived(files) {
  const known = files.filter(f => f.total), mean = known.reduce((n, f) => n + f.total, 0) / known.length || 1;
  const all = files.reduce((n, f) => n + (f.total || mean), 0);
  return all ? files.reduce((n, f) => n + Math.min(f.got, f.total || mean), 0) / all : 0;
}

// What BH-22 says while the house loads: the lines in a new order every visit, none twice before all have been, and "Almost home"
// once, when the last stretch has begun. That stretch can be long behind my story, so after it the lines go on.
export function makeLines(lines, random = Math.random) {
  const order = [...lines]; let next = 0, near = false;
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  return (shown, done) => { if (!near && shown > 0.9 && done >= 0.9) { near = true; return 'Almost home'; } return order[next++ % order.length]; };
}

// The bar's next step, `dt` seconds on: `shown` and `speed` where it is and how fast it goes, `done` how much of the loading
// really is. It keeps close to that at a pace that changes gently, and while nothing comes in creeps on, a per cent in under a
// second, but never far ahead. Once home is ready it rolls straight to the end. `soon`: where it is bound for in two seconds.
const AHEAD = 0.03, FAR = 0.16, CREEP = 0.013, FAST = 0.3, HOME = 2.5;
export function stepBar({ shown, speed }, done, ready, dt) {
  const cap = ready ? 1 : Math.max(shown, Math.min(0.99, done + FAR)), want = ready ? HOME : Math.max(CREEP, Math.min(FAST, 0.9 * (done + AHEAD - shown)));
  speed += (want - speed) * Math.min(1, dt * (ready ? 12 : 1.5));
  shown = Math.min(cap, shown + speed * dt);
  return { shown, speed, soon: Math.min(cap, shown + speed * 2, ready ? 1 : Math.max(done + AHEAD, shown + CREEP * 2)) };
}
