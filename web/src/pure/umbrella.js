// The umbrella by the front door, out only on rainy days. Blender axes (x east along the south wall, y out from it, z
// up). It hangs by its crook from the brass hook at HOOK (blender/zones/entry.py UMBRELLA_HOOK), whose bar runs out
// from the wall at `bar` (its middle y, its top z) before turning up at its tip.
export const HOOK = { x: 1.72, z: 1.12, bar: { y: 0.05, top: 0.0018 } };
export const SIZE = { crook: 0.04, handle: 0.011, grip: 0.09, canopy: 0.036, length: 0.86, shaft: 0.0045 };

export const shown = (weather, known = true) => !!known && weather === 'rain';

// Where its parts sit, relative to the hook: the crook's arc rests on the bar's top, the shaft hangs on the door side.
export function layout(s = SIZE) {
  const top = HOOK.bar.top + s.handle + 0.0007;
  const centre = { x: 0, z: top - s.crook };
  return { y: HOOK.bar.y, top, centre, shaftX: s.crook, gripEnd: centre.z - s.grip, tip: top + s.handle - s.length };
}

// Its outline in the room, for the clearance checks.
export function bounds(s = SIZE) {
  // The strap stands 5 mm proud of the cloth and its snap 12 mm, toward the room.
  const l = layout(s);
  return {
    min: [HOOK.x - s.crook - s.handle, l.y - s.canopy - 0.005, HOOK.z + l.tip],
    max: [HOOK.x + l.shaftX + s.canopy + 0.005, l.y + s.canopy + 0.012, HOOK.z + l.top + s.handle],
  };
}
