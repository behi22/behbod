// Playing a song yourself: which notes are yours, struck together in steps, and the walk through them. It waits at each step
// until you have it, or keeps time and counts what you hit. Every note that is not yours, or that you cannot reach, is the
// house's: it is played at its own moment, never left out.
export const TOGETHER = 0.07;               // struck this close they are one step, in seconds
const LATE = 0.3, EARLY = 0.25;             // how far off still counts when it keeps time

const YOURS = { tune: n => n.lead, right: n => n.hand === 'R', left: n => n.hand === 'L', both: () => true };
export const PARTS = Object.keys(YOURS);

// The steps of `part`: { t, notes }, `notes` the indexes of yours in the song. BH-22's own notes are never yours.
export function stepsOf(notes, part) {
  const steps = [];
  notes.forEach((n, i) => {
    if (n.who === 'bh22' || !YOURS[part](n)) return;
    const s = steps.at(-1);
    if (s && n.t - s.t < TOGETHER && !s.notes.some(k => notes[k].midi === n.midi)) s.notes.push(i); else steps.push({ t: n.t, notes: [i] });
  });
  return steps;
}

// The parts a song has to learn: those with notes in them, and the tune only where it is not just the right hand.
export function partsOf(d) {
  const sizes = new Map(PARTS.map(p => [p, stepsOf(d.notes, p).reduce((n, s) => n + s.notes.length, 0)]));
  return PARTS.filter(p => sizes.get(p) && !(p === 'tune' && sizes.get('tune') === sizes.get('right')));
}

// `reach(midis, step)`: of the keys a step asks for, the ones you can get at (the letters or the keys on the screen may not go
// that far). `play(note)`: the house plays one of its own. `tell(kind, step)`: 'step' a new one waits, 'hit', 'miss', 'end', 'again'.
export function makeLesson(data, { part = 'tune', waits = true, rate = 1, loop = null, from = 0, reach = m => m, play = () => {}, tell = () => {} } = {}) {
  const { notes } = data, all = stepsOf(notes, part), mine = new Set(all.flatMap(s => s.notes));
  let i = 0, at = 0, since = 0, k = 0, need = new Set(), got = new Set(), given = [], hits = 0, misses = 0, ended = false, whole = false;
  const first = t => { const j = all.findIndex(s => s.t >= t - TOGETHER); return j < 0 ? all.length : j; };
  function open() {
    need = new Set(); got = new Set(); given = [];
    const s = all[i];
    if (!s) return;
    const keys = s.notes.map(n => notes[n].midi), can = new Set(reach(keys, s));
    for (const n of s.notes) if (can.has(notes[n].midi)) need.add(notes[n].midi); else given.push(n);
    tell('step', s);
  }
  function go(t) {
    const to = first(t);
    whole = to === 0 || (whole && to <= i);
    at = since = t; i = to; k = 0; ended = false;
    while (k < notes.length && notes[k].t < t - 1e-6) k++;
    open();
  }
  // The house's own notes up to `t`, in order.
  function house(t) { while (k < notes.length && notes[k].t <= t) { if (!mine.has(k)) play(notes[k]); k++; } }
  function pass(hit) {
    const s = all[i];
    for (const n of given) play(notes[n]);
    if (hit) hits += need.size; else { hits += got.size; misses += need.size - got.size; }
    tell(hit ? 'hit' : 'miss', s);
    i++;
    open();
  }
  const over = () => (loop ? loop[1] : data.duration);
  go(loop ? loop[0] : from);
  return {
    data, part,
    // `since`: where it was begun or last moved to; what was struck before that is not heard.
    get at() { return at; }, get since() { return since; }, get step() { return all[i] || null; }, get index() { return i; }, get count() { return all.length; },
    get need() { return [...need].filter(m => !got.has(m)); }, get given() { return given.map(n => notes[n].midi); },
    get hits() { return hits; }, get misses() { return misses; }, get ended() { return ended; },
    // You went through it from its first note, and jumped over none.
    get whole() { return whole && all.length > 0; },
    get waits() { return waits; }, set waits(v) { waits = v; }, get rate() { return rate; }, set rate(v) { rate = v; },
    get loop() { return loop; }, set loop(l) { loop = l; if (l && (at < l[0] || at >= l[1])) go(l[0]); },
    // It stands still, waiting for you.
    get waiting() { return waits && !!all[i] && need.size > got.size && at >= all[i].t - 1e-6; },
    mine: n => mine.has(n), seek: go,
    // You struck a key: true when it was one asked for.
    press(m) {
      if (ended || !need.has(m) || got.has(m) || (!waits && Math.abs(at - all[i].t) > (at < all[i].t ? EARLY : LATE))) return false;
      // Well before its time it is only practice.
      if (waits && all[i].t - at > 0.6) return false;
      got.add(m);
      if (got.size === need.size) { if (waits) at = Math.max(at, all[i].t); house(at); pass(true); }
      return true;
    },
    tick(dt) {
      if (ended) return;
      let to = at + dt * rate;
      const s = all[i];
      if (waits && s && need.size > got.size) to = Math.min(to, s.t);
      // What you were to play and cannot reach at all goes by on the house.
      house(waits && s && to >= s.t && need.size > got.size ? s.t - TOGETHER : to);
      at = to;
      while (all[i] && (need.size === 0 ? at >= all[i].t : !waits && at > all[i].t + LATE)) pass(need.size === 0);
      if (at < over()) return;
      if (loop) { tell('again'); go(loop[0]); } else { ended = true; tell('end'); }
    },
  };
}
