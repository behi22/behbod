// Keeping the pets clear of the house: its solid boxes (world.json's colliders, Blender axes) read at a pet's size.
// `skip(name)`: boxes that are not in the way (the doors that open for them).
export function makeRoom(colliders, skip = () => false) {
  const boxes = colliders.filter(c => !skip(c.name)).map(c => ({ x0: c.min[0], x1: c.max[0], z0: -c.max[1], z1: -c.min[1], y0: c.min[2], y1: c.max[2] }));
  // Whether a circle of `r` on a floor at y is clear, for a body `tall` metres high; what is under 6 cm is stepped on.
  const clear = (x, z, y, r, tall = 0.4) => {
    for (const b of boxes) {
      if (b.y1 <= y + 0.06 || b.y0 >= y + tall) continue;
      const dx = x - Math.max(b.x0, Math.min(x, b.x1)), dz = z - Math.max(b.z0, Math.min(z, b.z1));
      if (dx * dx + dz * dz < r * r) return false;
    }
    return true;
  };
  // The boxes within r of a place, up and down too.
  clear.near = (x, y, z, r) => boxes.filter(b => b.x0 < x + r && b.x1 > x - r && b.y0 < y + r && b.y1 > y - r && b.z0 < z + r && b.z1 > z - r);
  return clear;
}

// How near someone at x, z is to her as she walks: to her hips, her middle, her chest and her nose, `s` along her path.
const at = { x: 0, z: 0, th: 0, k: 0 };
function near(path, s, build, x, z) {
  let d = Infinity;
  for (const off of [-build.hips, 0, build.chest, build.chest + 0.12]) { path.at(s + off, at); d = Math.min(d, Math.hypot(at.x - x, at.z - z)); }
  return d;
}
// How far on along her path (from `s`, at `v` metres a second) she comes within `gap` of someone who goes on as they do
// now ({ x, z, vx, vz }), and after how long: { d, t }; null if not within `secs`. Side by side already, both may go on:
// only coming closer counts.
export function meets(path, s, v, build, o, gap, secs = 1.4) {
  const now = near(path, s, build, o.x, o.z);
  for (let t = 0.1; t <= secs; t += 0.1) {
    const d = Math.min(path.length - s, v * t), q = near(path, s + d, build, o.x + o.vx * t, o.z + o.vz * t);
    if (q < gap && q < now - 0.02) return { d, t };
  }
  return null;
}
// How far on along her path the strip begins that someone on the move is about to walk through, `gap` to each side of
// them; 0 if she is in it, `most` if it is further than that.
export function lane(path, s, build, o, gap, most) {
  for (let d = 0; d < most; d += 0.05) for (let t = 0; t <= 1.6; t += 0.1) if (near(path, s + d, build, o.x + o.vx * t, o.z + o.vz * t) < gap) return d;
  return most;
}
// The way past someone who stands at o: two points beside them, `wide` off their middle, on the side given (1 to the left
// of `th`, the way she is going, -1 to the right).
export function past(o, th, wide, side) {
  const sin = Math.sin(th), cos = Math.cos(th), p = d => ({ x: o.x + cos * wide * side + sin * d, z: o.z - sin * wide * side + cos * d });
  return [p(-wide * 0.5), p(wide * 0.6)];
}
