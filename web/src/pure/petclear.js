// Keeping the pets clear of the house: its solid boxes (world.json's colliders, Blender axes) read at a pet's size.
// `skip(name)`: boxes that are not in the way (the doors that open for them).
export function makeRoom(colliders, skip = () => false) {
  const boxes = colliders.filter(c => !skip(c.name)).map(c => ({ x0: c.min[0], x1: c.max[0], z0: -c.max[1], z1: -c.min[1], y0: c.min[2], y1: c.max[2] }));
  // Whether a circle of `r` on a floor at y is clear, for a body `tall` metres high; what is under 6 cm is stepped on.
  return (x, z, y, r, tall = 0.4) => {
    for (const b of boxes) {
      if (b.y1 <= y + 0.06 || b.y0 >= y + tall) continue;
      const dx = x - Math.max(b.x0, Math.min(x, b.x1)), dz = z - Math.max(b.z0, Math.min(z, b.z1));
      if (dx * dx + dz * dz < r * r) return false;
    }
    return true;
  };
}
