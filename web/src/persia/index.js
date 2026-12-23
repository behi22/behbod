import * as THREE from 'three';
import { PLACES, makeSayer } from '../pure/persia.js';
import { makeSimorgh } from './simorgh.js';
import { makeShelf } from './relics.js';
import { makeMiniature } from './miniature.js';
import { soon } from '../pace.js';
export { addPersia, feastAt } from '../pure/persia.js';

// `day` is the daylight outside, 0 to 1, so these pieces brighten with the baked room; `lamps` gives the light switch's
// share of the room's light.
export function makePersia(scene, { feast = null, day = () => 0, lamps, renderer, camera } = {}) {
  const group = new THREE.Group();
  group.name = 'persia';
  scene.add(group);
  const simorgh = makeSimorgh(PLACES.simorgh), shelf = makeShelf(PLACES.shelf), mini = makeMiniature(PLACES.miniature);
  group.add(simorgh.group, shelf.group, mini.group);
  let dayK = -1;
  // The painting is drawn when the page has a quiet moment, soon after the house is up (at my story's closing card if
  // it is playing).
  const later = typeof requestIdleCallback === 'function' ? f => requestIdleCallback(f, { timeout: 2500 }) : f => setTimeout(f, 1200);
  later(() => soon(mini.picture, () => mini.paint(), { atCard: true }));
  // Everything carrying its own light brightens a little by day, as the baked room does.
  const mats = new Set(), lit = g => g.traverse(o => { if (o.material?.vertexColors) mats.add(o.material); });
  lit(group);
  const sets = [];
  let laid;
  const tableReady = new Promise(done => { laid = done; });
  const say = makeSayer();
  return {
    group, feast, simorgh, shelf, mini, tableReady,
    get table() { return sets[0] ?? null; },
    // Fetched once the house is up: a holiday's table on its days, an ordinary day's on the others or when the holiday's
    // does not arrive, and the low shelf's things, the same under all of them. `small`: with pictures of half the size.
    async setTable({ small = false } = {}) {
      try {
        const { loadFeast } = await import('./feasts.js'), house = { renderer, camera, scene, lamp: lamps(), small };
        const lay = async id => { const s = await loadFeast(id, PLACES.table.center, house); s.day(day()); s.lay(group); sets.push(s); };
        if (feast) await lay(feast).catch(e => console.warn(`[loft] no ${feast} table, an ordinary day's instead`, e));
        if (!sets.length) await lay('everyday');
        await lay('shelf');
      } catch (e) { console.warn('[loft] the coffee table could not be set', e); }
      laid(sets[0] ?? null);
    },
    poke: id => say(id),
    tick(dt, t) {
      const k = day();
      if (Math.abs(k - dayK) >= 0.02) { dayK = k; for (const m of mats) m.color.setRGB(1 + 0.12 * k, 1 + 0.12 * k, 1 + 0.18 * k); for (const s of sets) s.day(k); }
      for (const s of sets) s.tick(dt, t);
    },
  };
}
