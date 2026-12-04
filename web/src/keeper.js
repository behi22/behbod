// The desk shelf's three figures, and the house's save of the week for the TV, worked out in spare moments once the house
// has been up a while.
import { makeFigures } from './figures.js';
import { weekSave } from './weeksave.js';

const SAVE_AFTER = 20;

export function makeKeeper(scene, meta, opts = {}) {
  const figures = makeFigures(scene, { creatures: opts.creatures, coarse: opts.coarse });
  let up = 0;
  return {
    figures, weekSave,
    // A click or tap in the room; true when it landed on the bobblehead.
    tap(ray, blockers) { return figures.hit(ray, blockers); },
    tick(dt) {
      figures.tick(dt);
      if (up < SAVE_AFTER && (up += dt) >= SAVE_AFTER) weekSave.start();
    },
  };
}
