// The painting on the mezzanine seen up close: how far back the eye sits and how wide the lens is by the view's shape,
// where I stand meanwhile, and how the eye moves once it is there. Metres. No browser APIs, so the unit tests can run it.

// The most of the view's width and height that the frame, with its lamp over it, takes up.
export const FILL = { w: 0.93, h: 0.95 };
// How far off the wall the frame's foot and the lamp's top are, the two that reach furthest down and up the view.
export const DEEP = { frame: 0.05, lamp: 0.135 };
// How far off the wall the eye may sit; where the frame asks for another distance than that, the lens changes instead.
// The far end leaves me room to stand behind it, short of the side table.
export const BACK = { min: 1, max: 1.8 };
// I stand to my left of the eye and behind it, so the camera passes my right shoulder and never has me in view.
const STAND = { left: 0.45, behind: 0.2 };
// The pointer at the view's edge moves the eye this far aside and up, and what it looks at a part of that way, so the
// carving shows its depth and the frame never leaves the view.
export const LEAN = { x: 0.15, y: 0.07, look: 0.12 };

const rad = Math.PI / 180;

// `piece`: its width, and how far it reaches below and above its middle. `lens`: the usual field of view (degrees).
// `low`: the share of the view's height that the buttons at the bottom cover; an upright view keeps the piece above them,
// in one that is wider than tall they lie beside it.
// { back: the eye's distance from the wall, up: its height over the piece's middle, fov }.
export function gazeView({ w, foot, top }, aspect, lens, low = 0) {
  // Half of what the view shows at one metre, up and down (`t`), for the frame with its lamp and for the frame's sides,
  // each from its own distance; the wall is `back` away.
  const lift = aspect < 1 ? low : 0, tall = (foot + top) / 2 / (FILL.h - lift), wide = w / 2 / FILL.w / aspect, mid = (DEEP.frame + DEEP.lamp) / 2;
  const usual = Math.tan(lens * rad / 2), far = Math.max(tall / usual + mid, wide / usual + DEEP.frame);
  const back = Math.min(BACK.max, Math.max(BACK.min, far)), t = Math.max(tall / (back - mid), wide / (back - DEEP.frame));
  // The frame's foot and the lamp's top land as far from the view's middle as each other, then both go up by `lift`.
  const a = back - DEEP.frame, b = back - DEEP.lamp;
  return { back, up: (top * a - foot * b) / (a + b) - lift * t * b, fov: back === far ? lens : 2 * Math.atan(t) / rad };
}
// Where I stand, from the piece's middle: along the wall to my left, and off it.
export const standing = view => [STAND.left, view.back + STAND.behind];

// The sway of someone standing still, `t` seconds in: a few millimetres, slower across than up and down, so it never
// comes round the same way.
export const breath = t => ({ x: 0.006 * Math.sin(t * 0.76), y: 0.005 * Math.sin(t * 1.13) });
