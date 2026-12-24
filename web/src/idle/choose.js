// What he does next when he is left alone, and when. `rand` gives 0 to 1. Times are seconds.
const FIRST = [10, 14], EVERY = [20, 40];
// Of his turns in a special place about every second one is that place's own.
const AFTER_PLAIN = 0.8, AFTER_SPECIAL = 0.2;
const between = ([a, b], k) => a + (b - a) * k;

// What fits where he is: `watch` and `pocket` whether he wears them, `record` one turning beside him, `hour` 0 to 23,
// `outside` the bay before him, `pet` whether one of them is beside him to be stroked.
export function whatFits({ watch, pocket, record, hour, outside, pet }) {
  return {
    plain: ['stretch', 'neck', ...(watch ? ['watch'] : []), ...(pocket ? ['pocket'] : [])],
    special: [...(record ? ['nod'] : []), ...(hour >= 23 || hour < 5 ? ['yawn'] : []), ...(outside ? ['view'] : []), ...(pet ? ['stroke'] : [])],
  };
}

export function makeChooser(rand = Math.random) {
  let wait = between(FIRST, rand()), last = '', special = false;
  return {
    // He was left alone just now.
    alone() { wait = between(FIRST, rand()); },
    // Time passes; true when it is time for the next one.
    due(dt) { return (wait -= dt) <= 0; },
    // Never the same one twice in a row.
    next(here) {
      const fits = whatFits(here), some = l => l.filter(id => id !== last), own = some(fits.special), plain = some(fits.plain);
      special = own.length > 0 && (rand() < (special ? AFTER_SPECIAL : AFTER_PLAIN) || !plain.length);
      const from = special ? own : plain; last = from[Math.min(from.length - 1, Math.floor(rand() * from.length))];
      return last;
    },
    // It has ended (or could not start).
    done() { wait = between(EVERY, rand()); },
  };
}
