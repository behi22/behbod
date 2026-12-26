// A piece on a south wall seen up close, the painting on the mezzanine or one on the library's shelves: how far back the
// eye sits and how wide the lens is by the view's shape, and where I stand meanwhile. Metres. No browser APIs, so the unit
// tests can run it.
import { PLACES, SPOTS, LIBRARY, SIDE } from './persia.js';

// The most of the view's width and height that the frame, with its lamp over it, takes up.
export const FILL = { w: 0.93, h: 0.94 };
// How far off the wall the frame's foot and the lamp's top are, the two that reach furthest down and up the view.
export const DEEP = { frame: 0.05, lamp: 0.135 };
// How far off the wall the eye may sit; where the frame asks for another distance than that, the lens changes instead.
// The far end leaves me room to stand behind it, short of the side table.
export const BACK = { min: 1, max: 1.8 };
// I stand to my left of the eye and behind it, so the camera passes my right shoulder and never has me in view.
const STAND = { left: 0.45, behind: 0.2 };
// A piece on a shelf keeps some of the shelf round it, a small one more (`SMALL`, half of what is shown at least), and is
// looked at from nearer.
const ROUND = 1.3, SMALL = 0.13, NEAR = { min: 0.9, max: 1.6 };
const rad = Math.PI / 180;

// `piece`: its width, and how far it reaches below and above its middle. `lens`: the usual field of view (degrees).
// `low`: the share of the view's height that the buttons at the bottom cover; the piece stays above them. `deep` and
// `reach`: a piece's own DEEP and BACK.
// { back: the eye's distance from the wall, up: its height over the piece's middle, fov }.
export function gazeView({ w, foot, top, deep = DEEP, reach = BACK }, aspect, lens, low = 0) {
  // Half of what the view shows at one metre, up and down (`t`), for the frame with its lamp and for the frame's sides,
  // each from its own distance; the wall is `back` away.
  const tall = (foot + top) / 2 / (FILL.h - low), wide = w / 2 / FILL.w / aspect, mid = (deep.frame + deep.lamp) / 2;
  const usual = Math.tan(lens * rad / 2), far = Math.max(tall / usual + mid, wide / usual + deep.frame);
  const back = Math.min(reach.max, Math.max(reach.min, far)), t = Math.max(tall / (back - mid), wide / (back - deep.frame));
  // The frame's foot and the lamp's top land as far from the view's middle as each other, then both go up by `low`.
  const a = back - deep.frame, b = back - deep.lamp;
  return { back, up: (top * a - foot * b) / (a + b) - low * t * b, fov: back === far ? lens : 2 * Math.atan(t) / rad };
}
// Where I stand, from the piece's middle: along the wall to my left (or to my right, `side` -1), and off it.
export const standing = (view, side = 1) => [STAND.left * side, view.back + STAND.behind];

// Everything that can be looked at up close, by its id: { center, w, foot, top, side, floor } with `center` on the wall for
// the painting and in the middle of the piece for one on a shelf. The library's say in the world file how big they are.
export function closeUps(meta) {
  const { center, w, h, lamp } = PLACES.miniature, all = { miniature: { center, w, foot: h / 2, top: lamp, side: 1, floor: SPOTS.find(s => s.id === 'miniature').at[2] } };
  for (const [id, { min, max }] of Object.entries(meta.pieces || {})) {
    if (!Object.hasOwn(LIBRARY, id)) continue;
    const half = [0, 1, 2].map(a => (max[a] - min[a]) / 2), out = half[1], shown = a => Math.max(half[a] * ROUND, SMALL);
    all[id] = { center: min.map((v, a) => v + half[a]), w: 2 * shown(0), foot: shown(2), top: shown(2), deep: { frame: out, lamp: out }, reach: NEAR, side: SIDE[id] || 1, floor: 0 };
  }
  return all;
}
