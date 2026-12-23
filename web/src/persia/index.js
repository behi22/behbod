import * as THREE from 'three';
import { PLACES, makeSayer } from '../pure/persia.js';
import { makeSimorgh } from './simorgh.js';
import { makeShelf } from './relics.js';
import { makeMiniature } from './miniature.js';
import { makeLaying } from '../pure/laying.js';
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
  // The coffee table's files are asked for as soon as the house's own are in.
  const kit = inTime(import('./feasts.js')).then(m => { for (const id of [feast || 'everyday', 'shelf']) m.askFor(id).catch(() => {}); return m; });
  kit.catch(() => {});
  const [x, y, z] = PLACES.table.center, view = new THREE.Frustum(), both = new THREE.Matrix4(), round = new THREE.Sphere(new THREE.Vector3(x, z - 0.1, -y), 0.9);
  let small = false;
  const laying = makeLaying({
    feast,
    bring: async id => (await kit).loadFeast(id, PLACES.table.center, { renderer, camera, scene, lamp: lamps(), small }),
    lay: s => { s.day(day()); s.lay(group); },
    clear: s => s.clear(),
    seen: () => view.setFromProjectionMatrix(both.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)).intersectsSphere(round),
    say: (what, e) => console.warn(`[loft] ${what}`, e),
  });
  const say = makeSayer();
  return {
    group, feast, simorgh, shelf, mini, tableReady: laying.tableReady, feastReady: laying.feastReady,
    get table() { return laying.table; },
    // Laid behind the loading bar: a holiday's table on its days, an ordinary day's on the others, and the low shelf's things,
    // the same under all of them. `small`: with pictures of half the size.
    setTable(how = {}) { small = !!how.small; return laying.behindTheBar(); },
    poke: id => say(id),
    tick(dt, t) {
      const k = day();
      if (Math.abs(k - dayK) >= 0.02) { dayK = k; for (const m of mats) m.color.setRGB(1 + 0.12 * k, 1 + 0.12 * k, 1 + 0.18 * k); for (const s of laying.sets) s.day(k); }
      laying.tick();
      for (const s of laying.sets) s.tick(dt, t);
    },
  };
}
