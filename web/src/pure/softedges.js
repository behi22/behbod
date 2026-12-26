// The edges of a model as strips that let each face fade out over one dot of the picture past its own rim, for a quality that
// smooths no edges by itself (web/src/grand.js draws them). A strip belongs to one face and one of its sides, and counts where that
// face is seen and the one over the edge is not, or where the two meet at an angle.

const same = 0.9998, round = 0.97;
// `at`: corners, three numbers each. `tris`: three corners a face, counterclockwise. Gives five numbers a strip: its two corners
// going round its face, that face, the one over the edge (-1 for none), and 1 where it also counts with both faces seen.
export function rims(at, tris) {
  const n = at.length / 3, low = [Infinity, Infinity, Infinity], point = new Int32Array(n), points = new Map();
  for (let i = 0; i < at.length; i++) low[i % 3] = Math.min(low[i % 3], at[i]);
  const step = (i, k) => Math.round((at[i * 3 + k] - low[k]) * 50000);
  for (let i = 0; i < n; i++) { const key = (step(i, 0) * 262144 + step(i, 1)) * 262144 + step(i, 2); let p = points.get(key); if (p === undefined) points.set(key, p = points.size); point[i] = p; }
  const normals = faceNormals(at, tris), open = new Map(), out = [], N = points.size;
  const dot = (f, g) => normals[f * 3] * normals[g * 3] + normals[f * 3 + 1] * normals[g * 3 + 1] + normals[f * 3 + 2] * normals[g * 3 + 2];
  for (let s = 0; s < tris.length; s++) {
    const f = Math.floor(s / 3), a = tris[s], b = tris[f * 3 + (s + 1) % 3], p = point[a], q = point[b];
    if (p === q || !dot(f, f)) continue;
    const key = Math.min(p, q) * N + Math.max(p, q), was = open.get(key);
    if (was === undefined) { open.set(key, s); continue; }
    open.delete(key);
    const g = Math.floor(was / 3), over = tris[g * 3 + (was + 2) % 3], angle = dot(f, g);
    // Flat on, or a corner that goes in: nothing ends there.
    if (angle > same || [0, 1, 2].reduce((v, k) => v + (at[over * 3 + k] - at[a * 3 + k]) * normals[f * 3 + k], 0) > 0) continue;
    out.push(a, b, f, g, angle < round ? 1 : 0, tris[was], tris[g * 3 + (was + 1) % 3], g, f, 0);
  }
  for (const s of open.values()) { const f = Math.floor(s / 3); out.push(tris[s], tris[f * 3 + (s + 1) % 3], f, -1, 0); }
  return { strips: Int32Array.from(out), normals };
}
function faceNormals(at, tris) {
  const out = new Float32Array(tris.length);
  for (let f = 0; f < tris.length; f += 3) {
    const [a, b, c] = [tris[f] * 3, tris[f + 1] * 3, tris[f + 2] * 3], u = [0, 1, 2].map(k => at[b + k] - at[a + k]), v = [0, 1, 2].map(k => at[c + k] - at[a + k]);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n);
    if (l > 1e-12) for (let k = 0; k < 3; k++) out[f + k] = n[k] / l;
  }
  return out;
}
