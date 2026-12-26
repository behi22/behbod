import { ease } from './tier.js';
// How I get down to a seat and up again, by the part of the way (blender/lib/sitposes.py has the poses): while I glide to the
// seat or from it, and by when I have turned my back to it. A seat with a way of its own waits until I have nearly turned, or my
// feet would swing through it.
export const SIT_BACK = { glide: [0, 0.45], turn: 0.5 }, SIT_WAY = { glide: [0.12, 0.55], turn: 0.45 }, STAND_UP = { glide: [0.6, 1], turn: 0.5 };
// The piano's bench is come to from its end (blender/lib/benchway.py). Up again I am quicker, and asked twice I do either in no time.
export const UP_IN = 0.9, HURRY = 8;
// Where I am `k` of that way down (0 to 1): out to my left and ahead of where I end up, in metres, and how far the bench is in.
export function onPath(path, k) {
  const i = Math.max(1, path.findIndex(p => p[0] >= k)), a = path[i - 1], b = path[i], u = Math.min(1, Math.max(0, (k - a[0]) / (b[0] - a[0])));
  return [1, 2, 3].map(c => a[c] + (b[c] - a[c]) * u);
}
export function moved({ glide: [from, to], turn }, t) {
  const part = v => ease(Math.min(1, Math.max(0, v)));
  return { gone: part((t - from) / (to - from)), turned: part(t / turn) };
}
