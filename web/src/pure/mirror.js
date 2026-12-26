// Whether a slab hides a mirror above it from an eye below: every line from the eye to a corner of the mirror goes in through
// the slab's underside. Places in Blender axes (x east, y north, z up). No browser APIs, so the unit tests can run it.
export function hiddenBy({ min, max }, [x, y, z], corners) {
  if (z >= min[2]) return false;
  for (const [cx, cy, cz] of corners) {
    if (cz <= min[2]) return false;
    const t = (min[2] - z) / (cz - z), u = x + (cx - x) * t, v = y + (cy - y) * t;
    if (u < min[0] || u > max[0] || v < min[1] || v > max[1]) return false;
  }
  return true;
}
