import { ease } from './tier.js';
// How I get down to a seat and up again, by the part of the way (blender/lib/sitposes.py has the poses): while I glide to the
// seat or from it, and by when I have turned my back to it. A seat with a way of its own waits until I have nearly turned, or my
// feet would swing through it.
export const SIT_BACK = { glide: [0, 0.45], turn: 0.5 }, SIT_WAY = { glide: [0.12, 0.55], turn: 0.45 }, STAND_UP = { glide: [0.6, 1], turn: 0.5 };
export function moved({ glide: [from, to], turn }, t) {
  const part = v => ease(Math.min(1, Math.max(0, v)));
  return { gone: part((t - from) / (to - from)), turned: part(t / turn) };
}
