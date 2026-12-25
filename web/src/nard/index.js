import { pause } from '../pace.js';
import { inTime } from '../pure/intime.js';

// The backgammon set in the house (set.js), fetched once the house is up. `house`: { renderer, camera, scene, day, calm }, `day`
// the daylight outside, 0 to 1. `fetchSet` and `wait` are other ones in the tests only.
export function makeNard(house, { fetchSet = o => import('./set.js').then(m => m.loadSet(o)), wait } = {}) {
  let set = null, coming = null;
  return {
    get set() { return set; },
    // The set, fetched by whoever asks first; one that could not be fetched is asked for again by the next, and one that takes
    // too long comes later all the same. `small`: with pictures of half the size. What it fails with says so (`away`).
    load({ small }) {
      coming ||= fetchSet({ ...house, small, rest: pause }).then(s => { set = s; return s; }).catch(e => { coming = null; throw e; });
      return inTime(coming, wait).catch(e => { throw Object.assign(e, { away: true }); });
    },
    // Its file only, while the house is still being built.
    ask({ small }) { import('./set.js').then(m => m.askFor(small)).catch(() => {}); },
    tick(t) { set?.tick(house.day(), t); },
  };
}
