// BH-22's thin lights as the page draws them (bh22lights.js): strips that always face the eye. Each point of one lies on
// the light's middle and says which way it runs there (`along`), half of what it sticks out of the shell by (`out`) and half
// its width (`up`), in metres and three's axes, about the part of the robot it is on.

// Where they are on its body (blender/build_bh22.py leaves the room for them): round the edge of its face, in the shell's
// recess round the glass; round its waist, half let into the collar there; along the nose of its floor tool.
export const FACE = { w: 0.155, h: 0.095, r: 0.0185, half: 0.0015, at: [0, 0.072, 0.079] };
export const WAIST = { w: 0.18925, h: 0.14925, r: 0.0086, half: 0.0012, out: 0.000625, at: [0, 0.1795, 0] };
export const NOSE = { w: 0.07, half: 0.0012, out: 0.0008, at: [0, -0.0114, 0.0252] };

const unit = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); }, sum = (...l) => [0, 1, 2].map(i => l.reduce((s, v) => s + v[i], 0)), by = (v, k) => v.map(x => x * k);

// The strip through these points as a shape's numbers, both sides of every point; `closed`: back round to the first.
export function strip(points, closed = false) {
  const n = points.length, g = { position: [], along: [], out: [], up: [], side: [], index: [] };
  points.forEach((p, i) => {
    const before = points[closed ? (i + n - 1) % n : Math.max(0, i - 1)], after = points[closed ? (i + 1) % n : Math.min(n - 1, i + 1)], along = unit(sum(after.at, by(before.at, -1)));
    for (const s of [-1, 1]) { g.position.push(...p.at); g.along.push(...along); g.out.push(...p.out); g.up.push(...p.up); g.side.push(s); }
  });
  for (let i = 0; i < (closed ? n : n - 1); i++) { const a = i * 2, b = (i + 1) % n * 2; g.index.push(a, b, a + 1, b, b + 1, a + 1); }
  return g;
}
// Round a rounded rectangle: standing, its width faces me (the face); lying, its width is its height (the waist).
export function ring({ w, h, r, half, out = 0, at }, lying) {
  const points = [], put = (x, y) => (lying ? [x, 0, y] : [x, y, 0]);
  for (let i = 0; i < 36; i++) {
    const a = (Math.floor(i / 9) + (i % 9) / 8) * Math.PI / 2, c = Math.cos(a), s = Math.sin(a), k = Math.floor(i / 9), n = put(c, s);
    points.push({ at: sum(at, put((k % 3 ? -1 : 1) * (w / 2 - r) + c * r, (k < 2 ? 1 : -1) * (h / 2 - r) + s * r)), out: by(n, out), up: lying ? [0, half, 0] : by(n, half) });
  }
  return strip(points, true);
}
export const bar = ({ w, half, out, at }) => strip([-1, 1].map(s => ({ at: sum(at, [s * w / 2, 0, 0]), out: [0, 0, out], up: [0, half, 0] })));
// A flat band from its outline, there along one edge and back along the other (the arcs and the x in its eyes).
export const band = outline => strip(outline.slice(0, outline.length / 2).map(([x, y], i) => { const [u, v] = outline[outline.length - 1 - i]; return { at: [(x + u) / 2, (y + v) / 2, 0], out: [0, 0, 0], up: [(x - u) / 2, (y - v) / 2, 0] }; }));
// A filled shape round its middle (the hearts): `up` runs from there to the rim, and it runs nowhere.
export function fill(outline) {
  const n = outline.length, mean = outline.reduce((s, p) => s + Math.hypot(...p), 0) / n, rows = [[mean, 0, 0], ...outline.map(([x, y]) => [x, y, 0])], none = rows.flatMap(() => [0, 0, 0]);
  return { position: none, along: none, out: none, up: rows.flat(), side: rows.map((_, i) => (i ? 1 : 0)), index: outline.flatMap((_, i) => [0, 1 + i, 1 + (i + 1) % n]) };
}
