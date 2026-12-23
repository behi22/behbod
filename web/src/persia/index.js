import * as THREE from 'three';
import { PLACES, makeSayer } from '../pure/persia.js';
import { breathe } from '../pure/slices.js';
import { makeShelf } from './relics.js';
import { loadWallPieces } from './wallpieces.js';
export { addPersia, feastAt } from '../pure/persia.js';

// `day` is the daylight outside, 0 to 1, so these pieces brighten with the baked room; `lamps` gives the light switch's
// share of the room's light.
export function makePersia(scene, { feast = null, day = () => 0, lamps, renderer } = {}) {
  const group = new THREE.Group();
  group.name = 'persia';
  scene.add(group);
  const shelf = makeShelf(PLACES.shelf);
  group.add(shelf.group);
  let dayK = -1;
  // What the wall pieces' own light follows: the lamps, the day, and the slow glint over what is polished.
  const U = { uLamp: { value: new THREE.Vector3(1, 1, 1) }, uDay: { value: new THREE.Vector3(1, 1, 1) }, uTime: { value: 0 }, uShimmer: { value: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1 } };
  // The shell's model says so once the light baked into its walls has the two pieces in it (blender/lib/wallpieces.py).
  const held = scene.children.some(z => z.userData.holds?.includes('wall pieces'));
  const walls = loadWallPieces(U, { phone: matchMedia('(pointer: coarse)').matches, held });
  // Everything carrying its own light brightens a little by day, as the baked room does.
  const mats = new Set(), lit = g => g.traverse(o => { if (o.material?.vertexColors) mats.add(o.material); });
  lit(group);
  let table = null;
  const tableReady = feast
    ? import('./feasts.js').then(m => { table = m.makeFeast(feast, PLACES.table); if (table) { group.add(table.group); lit(table.group); dayK = -1; } return table; })
      .catch(e => { console.warn('[loft] the holiday table could not be set', e); return null; })
    : Promise.resolve(null);
  const say = makeSayer();
  return {
    group, feast, shelf, tableReady,
    get table() { return table; },
    // Up on their walls before the house's shaders are prepared.
    hangWalls: () => walls.hang(group, renderer, scene, breathe),
    poke: id => say(id),
    tick(dt, t) {
      U.uTime.value = t % 3600;
      U.uLamp.value = lamps().value;
      const k = day();
      if (Math.abs(k - dayK) >= 0.02) { dayK = k; U.uDay.value.set(1 + 0.12 * k, 1 + 0.12 * k, 1 + 0.18 * k); for (const m of mats) m.color.setRGB(1 + 0.12 * k, 1 + 0.12 * k, 1 + 0.18 * k); }
      table?.tick(dt, t);
    },
  };
}
