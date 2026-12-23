import * as THREE from 'three';
import { PLACES, makeSayer } from '../pure/persia.js';
import { makeSimorgh } from './simorgh.js';
import { makeShelf } from './relics.js';
import { makeMiniature } from './miniature.js';
import { soon } from '../pace.js';
export { addPersia, feastAt } from '../pure/persia.js';

const inTime = job => Promise.race([job, new Promise((_, no) => setTimeout(no, 30000, new Error('no answer in time')))]);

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
  let table = null, laid;
  const tableReady = new Promise(done => { laid = done; });
  if (!feast) laid(null);
  const say = makeSayer();
  return {
    group, feast, simorgh, shelf, mini, tableReady,
    get table() { return table; },
    // Fetched once the house is up, and only on its days.
    async setTable() {
      if (!feast) return;
      try {
        const m = await inTime(import('./feasts.js')), t = await m.loadFeast(feast, PLACES.table.center, { renderer, camera, scene, lamp: lamps() });
        t.day(day()); t.lay(group); table = t;
      } catch (e) { console.warn('[loft] the holiday table could not be set', e); }
      laid(table);
    },
    poke: id => say(id),
    tick(dt, t) {
      const k = day();
      if (Math.abs(k - dayK) >= 0.02) { dayK = k; for (const m of mats) m.color.setRGB(1 + 0.12 * k, 1 + 0.12 * k, 1 + 0.18 * k); table?.day(k); }
      table?.tick(dt, t);
    },
  };
}
