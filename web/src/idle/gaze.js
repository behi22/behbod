import { clamp } from './curve.js';

// Where he looks while he stands: at something near him, or off somewhere; there for a while, then elsewhere. The head
// goes first and the chest follows a little of the way; he blinks now and then and as he looks far round. Degrees.
const STAY = [1.6, 4.2], BLINK = [2.4, 6], SHUT = 0.17, FAR = 24, YAW = 52, UP = -16, DOWN = 24, CHEST = 0.28;
export function makeGaze(rand = Math.random) {
  const s = { yaw: 0, pitch: 0, chest: 0, lids: 0 }, v = { yaw: 0, pitch: 0, chest: 0 }, pick = ([a, b]) => a + (b - a) * rand();
  let at = -1, away = [0, 0], left = 1.2, shut = 9, blink = pick(BLINK);
  const pull = (k, to, w, dt) => { v[k] += ((to - s[k]) * w * w - 2 * w * v[k]) * dt; s[k] += v[k] * dt; };
  // `spots`: what there is to look at, each [yaw, pitch] from the way he faces; `still`: he looks straight ahead.
  function tick(dt, spots, still) {
    if ((left -= dt) <= 0) {
      const from = at >= 0 && spots[at] ? spots[at] : away; left = pick(STAY);
      at = spots.length && rand() < 0.65 ? Math.floor(rand() * spots.length) : -1; if (at < 0) away = [(rand() * 2 - 1) * 38, rand() * 12 - 5];
      if (Math.abs((at < 0 ? away : spots[at])[0] - from[0]) > FAR) shut = 0;
    }
    const [y, p] = still ? [0, 0] : at >= 0 && spots[at] ? spots[at] : away, h = Math.min(dt, 0.05);
    pull('yaw', clamp(y, -YAW, YAW) * (1 - CHEST), 8.5, h); pull('pitch', clamp(p, UP, DOWN), 8.5, h); pull('chest', clamp(y, -YAW, YAW) * CHEST, 4, h);
    if ((blink -= dt) <= 0) { blink = pick(BLINK); shut = 0; }
    shut += dt; s.lids = shut < SHUT ? Math.sin(Math.PI * shut / SHUT) : 0;
    return s;
  }
  return { tick };
}
