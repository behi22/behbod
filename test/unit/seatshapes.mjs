// What he sits down into, in his own frame once he sits there (out to his left, up, ahead; metres): for each piece, how deep a
// point is in it. The pieces are those of blender/zones (lounge_props.py, mezz.py), placed by the seat and its collider in
// world.json; the floor under them is no way out.
const TAU = 2 * Math.PI;
// The distance from a point to a round surface: to the flat piece of it nearest the point.
function near(at, around, up) {
  const all = [], less = (p, q) => p.map((x, i) => x - q[i]);
  for (let j = 0; j < up; j++) for (let i = 0; i < around; i++) {
    const a = ((i + 0.5) / around) * TAU, v = (j + 0.5) / up, p = at(a, v), [x, y, z] = less(at(a + 1e-3, v), p), [u, w, t] = less(at(a, v + 1e-4), p), n = [y * t - z * w, z * u - x * t, x * w - y * u], l = Math.hypot(...n);
    all.push([...p, ...n.map(c => c / l)]);
  }
  return p => {
    let least = 9, best; for (const a of all) { const d = (p[0] - a[0]) ** 2 + (p[1] - a[1]) ** 2 + (p[2] - a[2]) ** 2; if (d < least) { least = d; best = a; } }
    return Math.abs((p[0] - best[0]) * best[3] + (p[1] - best[1]) * best[4] + (p[2] - best[2]) * best[5]);
  };
}
const block = (top, front, low) => p => (p[1] > low ? Math.max(0, Math.min(top - p[1], front - p[2])) : 0);
const drum = (ahead, r, top) => p => Math.max(0, Math.min(top - p[1], r - Math.hypot(p[0], p[2] - ahead)));
function ball(c, r) {
  const off = near((a, v) => [c[0] + r[0] * Math.sin(v * Math.PI) * Math.cos(a), c[1] + r[1] * Math.cos(v * Math.PI), c[2] + r[2] * Math.sin(v * Math.PI) * Math.sin(a)], 48, 30);
  return p => (p.reduce((sum, x, i) => sum + ((x - c[i]) / r[i]) ** 2, 0) < 1 ? off(p) : 0);
}
// The lounge's sewn bag (beanbag): a round side, wider at its foot, the seat pressed in toward its front, and a crown that
// closes at the height of its rim's middle.
const RIM = 0.95, CROWN = 0.351;
function bag(ahead, foot) {
  const side = v => 0.45 * Math.max(0, Math.cos((v - 0.5) * Math.PI)) ** 0.55 * (v < 0.35 ? 1 + 0.08 * (0.35 - v) / 0.35 : 1), press = (x, y, v) => (v > 0.5 ? 0.17 * Math.exp(-((x + 0.08) ** 2 + y * y) / 0.045) * Math.min(1, (v - 0.5) / 0.15) : 0);
  const skin = (a, v) => { const s = Math.sin((v - 0.5) * Math.PI), x = side(v) * Math.cos(a), y = side(v) * Math.sin(a) * 1.04; return [x, y, Math.max(0, 0.22 * (1 + Math.sign(s) * Math.abs(s) ** 0.8) - press(x, y, v))]; };
  const all = (a, v) => { if (v <= RIM) return skin(a, v); const k = (1 - v) / (1 - RIM), [x, y, z] = skin(a, RIM); return [x * k, y * k, CROWN + (z - CROWN) * k]; }, off = near((a, v) => { const [x, y, z] = all(a, v); return [y, z + foot, ahead - x]; }, 56, 40);
  return p => {
    const x = ahead - p[2], y = p[0], z = p[1] - foot, r = Math.hypot(x, y / 1.04); if (z <= 0 || z > 0.44 || r > 0.5) return 0;
    if (r < side(RIM)) return z < CROWN + (skin(Math.atan2(y / 1.04, x), RIM)[2] - CROWN) * (r / side(RIM)) ? off(p) : 0;
    let v = 0.7; for (let i = 0; i < 6; i++) { const q = Math.min(1, (z + press(x, y, v)) / 0.22 - 1); v = 0.5 + Math.asin(Math.sign(q) * Math.abs(q) ** 1.25) / Math.PI; }
    return r < side(v) ? off(p) : 0;
  };
}
// `hip`: where his hips are in that frame. `at`: where he stands before and after.
export function seatShapes(world, id, hip) {
  const it = world.interact.find(i => i.id === id), box = world.colliders.find(c => c.name === id), f = it.face * Math.PI / 180, fwd = [Math.cos(f), Math.sin(f)];
  const his = ([x, y, z]) => { const dx = x - it.seat[0], dy = y - it.seat[1]; return [hip[0] + dy * fwd[0] - dx * fwd[1], z - it.seat[2] + hip[1], hip[2] + dx * fwd[0] + dy * fwd[1]]; };
  const floor = his(it.at)[1], mid = box.min.map((v, i) => (v + box.max[i]) / 2), c = his([mid[0], mid[1], box.max[2]]), front = Math.max(his(box.min)[2], his(box.max)[2]), at = his(it.at);
  const solid = {
    nook: () => ({ bench: block(c[1] - 0.08, front + 0.01, floor), cushion: block(c[1], front - 0.035, c[1] - 0.08) }),
    low: () => (id === 'beanbag' ? { bag: bag(c[2], floor + 0.012) } : { bag: ball([c[0], floor + 0.19, c[2]], [0.4, 0.2, 0.42]), pad: ball([c[0] + 0.02, floor + 0.34, c[2] - 0.05], [0.26, 0.091, 0.26]) }),
    cross: () => ({ cushion: drum(c[2], 0.32, c[1]) }),
  }[it.kind];
  return { kind: it.kind, at, solid: solid() };
}
