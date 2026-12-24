import { breathe } from '../pure/slices.js';

// The backgammon set in the house (set.js), fetched once the house is up. `house`: { renderer, camera, scene, day, calm }, `day`
// the daylight outside, 0 to 1.
export function makeNard(house) {
  let set = null, coming = null;
  return {
    get set() { return set; },
    // The set, fetched by whoever asks first; one that could not be fetched is asked for again by the next. `small`: with
    // pictures of half the size. What it fails with says so (`away`).
    load: ({ small }) => coming ||= import('./set.js').then(m => m.loadSet({ ...house, small, rest: breathe })).then(s => { set = s; return s; }).catch(e => { coming = null; throw Object.assign(e, { away: true }); }),
    tick(t) { set?.tick(house.day(), t); },
  };
}
