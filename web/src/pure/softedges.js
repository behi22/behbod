// The edges of a model as strips that let each face fade out over one dot of the picture past its own rim, for a quality that
// smooths no edges by itself (web/src/grand.js draws them). A strip belongs to one face and one of its sides, and counts where that
// face is seen and the one over the edge is not, or where the two meet at an angle.

const same = 0.9998, round = 0.97;
// `at`: corners, three numbers each. `tris`: three corners a face, counterclockwise. Gives five numbers a strip: its two corners
// going round its face, that face, the one over the edge (-1 for none), and 1 where it also counts with both faces seen.
export function rims(at, tris) {
  const n = at.length / 3, S = tris.length, point = new Int32Array(n), normals = faceNormals(at, tris);
  let lx = Infinity, ly = Infinity, lz = Infinity, N = 0;
  for (let i = 0; i < at.length; i += 3) { if (at[i] < lx) lx = at[i]; if (at[i + 1] < ly) ly = at[i + 1]; if (at[i + 2] < lz) lz = at[i + 2]; }
  const points = table(n);
  for (let i = 0; i < n; i++) {
    const key = (Math.round((at[i * 3] - lx) * 50000) * 262144 + Math.round((at[i * 3 + 1] - ly) * 50000)) * 262144 + Math.round((at[i * 3 + 2] - lz) * 50000), k = points.find(key);
    if (points.worth[k] < 0) points.worth[k] = N++;
    point[i] = points.worth[k];
  }
  const open = table(S), out = new Int32Array(S * 5), alone = new Uint8Array(S);
  let to = 0;
  const put = (a, b, f, g, both) => { out[to++] = a; out[to++] = b; out[to++] = f; out[to++] = g; out[to++] = both; };
  for (let s = 0; s < S; s++) {
    const f = Math.floor(s / 3), a = tris[s], b = tris[f * 3 + (s + 1) % 3], p = point[a], q = point[b], x = normals[f * 3], y = normals[f * 3 + 1], z = normals[f * 3 + 2];
    if (p === q || !(x * x + y * y + z * z)) continue;
    const k = open.find(p < q ? p * N + q : q * N + p), was = open.worth[k];
    if (was < 0) { open.worth[k] = s; alone[s] = 1; continue; }
    open.worth[k] = -1; alone[was] = 0;
    const g = Math.floor(was / 3), over = tris[g * 3 + (was + 2) % 3], angle = x * normals[g * 3] + y * normals[g * 3 + 1] + z * normals[g * 3 + 2];
    // Flat on, or a corner that goes in: nothing ends there.
    if (angle > same || (at[over * 3] - at[a * 3]) * x + (at[over * 3 + 1] - at[a * 3 + 1]) * y + (at[over * 3 + 2] - at[a * 3 + 2]) * z > 0) continue;
    put(a, b, f, g, angle < round ? 1 : 0); put(tris[was], tris[g * 3 + (was + 1) % 3], g, f, 0);
  }
  for (let s = 0; s < S; s++) if (alone[s]) { const f = Math.floor(s / 3); put(tris[s], tris[f * 3 + (s + 1) % 3], f, -1, 0); }
  return { strips: out.slice(0, to), normals };
}
// Whole numbers and what each is worth, -1 as long as it is worth nothing: a Map took most of the time here.
function table(most) {
  const size = 2 * most + 1, keys = new Float64Array(size).fill(-1), worth = new Int32Array(size).fill(-1);
  const find = key => { let k = key % size; while (keys[k] !== key && keys[k] !== -1) k = k + 1 === size ? 0 : k + 1; keys[k] = key; return k; };
  return { worth, find };
}
function faceNormals(at, tris) {
  const out = new Float32Array(tris.length);
  for (let f = 0; f < tris.length; f += 3) {
    const a = tris[f] * 3, b = tris[f + 1] * 3, c = tris[f + 2] * 3, ax = at[a], ay = at[a + 1], az = at[a + 2];
    const ux = at[b] - ax, uy = at[b + 1] - ay, uz = at[b + 2] - az, vx = at[c] - ax, vy = at[c + 1] - ay, vz = at[c + 2] - az;
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z);
    if (l > 1e-12) { out[f] = x / l; out[f + 1] = y / l; out[f + 2] = z / l; }
  }
  return out;
}
