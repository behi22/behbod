// How far one drawn body is in another, and how near a hand is to the fur it lies on, where they are right now. Metres.
const CELL = 0.025, KEY = (x, y, z) => (x + 500) * 1e6 + (y + 500) * 1e3 + z + 500, cellOf = v => Math.floor(v / CELL);

// The points of these skinned meshes in the house, worked out as the graphics card does. `keep(bone name)`: only
// points moved most by such bones.
export function makeSkin(T, meshes, { keep = null } = {}) {
  const M = new T.Matrix4(), parts = meshes.map(mesh => {
    const { position: P, skinIndex: J, skinWeight: W } = mesh.geometry.attributes, bones = mesh.skeleton.bones, pick = [], bind = new Float64Array(P.count * 3), v = new T.Vector3();
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i).applyMatrix4(mesh.bindMatrix).toArray(bind, i * 3);
      let b = 0; for (let k = 1; k < 4; k++) if (W.getComponent(i, k) > W.getComponent(i, b)) b = k;
      if (!keep || keep(bones[J.getComponent(i, b)].name)) pick.push(i);
    }
    return { mesh, bones, bind, pick, J: Uint16Array.from({ length: P.count * 4 }, (_, i) => J.getComponent(i >> 2, i & 3)), W: Float32Array.from({ length: P.count * 4 }, (_, i) => W.getComponent(i >> 2, i & 3)), at: new Float64Array(P.count * 3), idx: mesh.geometry.index?.array };
  });
  return { parts, now() {
    for (const p of parts) {
      const m = p.bones.map((b, i) => M.multiplyMatrices(b.matrixWorld, p.mesh.skeleton.boneInverses[i]).elements.slice());
      for (const i of p.pick) { let x = 0, y = 0, z = 0; const a = p.bind[i * 3], b = p.bind[i * 3 + 1], c = p.bind[i * 3 + 2]; for (let k = i * 4; k < i * 4 + 4; k++) { const w = p.W[k]; if (!w) continue; const e = m[p.J[k]]; x += w * (e[0] * a + e[4] * b + e[8] * c + e[12]); y += w * (e[1] * a + e[5] * b + e[9] * c + e[13]); z += w * (e[2] * a + e[6] * b + e[10] * c + e[14]); } p.at[i * 3] = x; p.at[i * 3 + 1] = y; p.at[i * 3 + 2] = z; }
    }
    return this;
  } };
}

// A closed skin as it stands now, to ask how far a point is outside it (less than 0: inside), up to `far`.
export function makeSolid(skin) {
  const P = [], tris = [], ring = [];
  { let base = 0; for (const p of skin.parts) { for (let i = 0; i < p.idx.length; i++) tris.push(p.idx[i] + base); base += p.at.length / 3; } for (let i = 0; i < base; i++) ring.push([]); for (let t = 0; t < tris.length; t += 3) for (let c = 0; c < 3; c++) ring[tris[t + c]].push(t); }
  const names = skin.parts.flatMap(p => Array.from({ length: p.at.length / 3 }, (_, i) => { let b = 0; for (let k = 1; k < 4; k++) if (p.W[i * 4 + k] > p.W[i * 4 + b]) b = k; return p.bones[p.J[i * 4 + b]].name; }));
  let all = null, grid = null, lo = null, hi = null;
  return {
    of: '',
    now() {
      skin.now(); all = Float64Array.from({ length: ring.length * 3 }); let o = 0; for (const p of skin.parts) { all.set(p.at, o); o += p.at.length; }
      grid = new Map(); lo = [9e9, 9e9, 9e9]; hi = [-9e9, -9e9, -9e9];
      for (let i = 0; i < ring.length; i++) { const k = i * 3; for (let c = 0; c < 3; c++) { lo[c] = Math.min(lo[c], all[k + c]); hi[c] = Math.max(hi[c], all[k + c]); } const key = KEY(cellOf(all[k]), cellOf(all[k + 1]), cellOf(all[k + 2])), g = grid.get(key); if (g) g.push(i); else grid.set(key, [i]); }
      return this;
    },
    near: (x, y, z, far) => x > lo[0] - far && x < hi[0] + far && y > lo[1] - far && y < hi[1] + far && z > lo[2] - far && z < hi[2] + far,
    // Whether it is in her at all: how much of the sky round it is her skin. Sure at every edge, but slow.
    inside(x, y, z) {
      let sum = 0;
      for (let t = 0; t < tris.length; t += 3) {
        const [a, b, c] = [tris[t] * 3, tris[t + 1] * 3, tris[t + 2] * 3], ax = all[a] - x, ay = all[a + 1] - y, az = all[a + 2] - z, bx = all[b] - x, by = all[b + 1] - y, bz = all[b + 2] - z, cx = all[c] - x, cy = all[c + 1] - y, cz = all[c + 2] - z;
        const A = Math.hypot(ax, ay, az), B = Math.hypot(bx, by, bz), C = Math.hypot(cx, cy, cz);
        sum += 2 * Math.atan2(ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx), A * B * C + (ax * bx + ay * by + az * bz) * C + (bx * cx + by * cy + bz * cz) * A + (cx * ax + cy * ay + cz * az) * B);
      }
      return Math.abs(sum) > 2 * Math.PI;
    },
    off(x, y, z, far = 0.05) {
      if (!this.near(x, y, z, far)) return far;
      const n = Math.ceil(far / CELL), cx = cellOf(x), cy = cellOf(y), cz = cellOf(z), some = []; let best = far * far;
      for (let r = 0; r <= n; r++) { if (some.length && (r - 1) * CELL > Math.sqrt(best)) break; for (let u = -r; u <= r; u++) for (let v = -r; v <= r; v++) for (let w = -r; w <= r; w++) { if (Math.max(Math.abs(u), Math.abs(v), Math.abs(w)) !== r) continue; const g = grid.get(KEY(cx + u, cy + v, cz + w)); if (g) for (const i of g) { const d = (all[i * 3] - x) ** 2 + (all[i * 3 + 1] - y) ** 2 + (all[i * 3 + 2] - z) ** 2; if (d < best * 1.6) { some.push([d, i]); best = Math.min(best, d); } } } }
      if (!some.length) return far;
      some.sort((a, b) => a[0] - b[0]); let d = Infinity, side = 0; const seen = new Set();
      // On an edge or a corner several triangles are as near: the one that sees the point most squarely says which side it is on.
      for (const [, i] of some.slice(0, 6)) for (const t of ring[i]) if (!seen.has(t)) { seen.add(t); const q = triangle(all, tris[t] * 3, tris[t + 1] * 3, tris[t + 2] * 3, x, y, z); if (q.d < d - 1e-7 || (q.d < d + 1e-7 && Math.abs(q.s) > Math.abs(side))) { d = Math.min(d, q.d); side = q.s; this.of = names[i]; } }
      return side < 0 ? -d : d;
    },
  };
}
// How far a point is from a triangle, and how squarely it is before (or, less than 0, behind) it.
function triangle(P, a, b, c, x, y, z) {
  const abx = P[b] - P[a], aby = P[b + 1] - P[a + 1], abz = P[b + 2] - P[a + 2], acx = P[c] - P[a], acy = P[c + 1] - P[a + 1], acz = P[c + 2] - P[a + 2], apx = x - P[a], apy = y - P[a + 1], apz = z - P[a + 2];
  const d00 = abx * abx + aby * aby + abz * abz, d01 = abx * acx + aby * acy + abz * acz, d11 = acx * acx + acy * acy + acz * acz, d20 = apx * abx + apy * aby + apz * abz, d21 = apx * acx + apy * acy + apz * acz, den = d00 * d11 - d01 * d01;
  if (den < 1e-18) return { d: Infinity, s: 0 };
  let v = (d11 * d20 - d01 * d21) / den, w = (d00 * d21 - d01 * d20) / den;
  if (v < 0 || w < 0 || v + w > 1) {
    const cut = k => Math.min(1, Math.max(0, k)), ab = cut(d20 / d00), ac = cut(d21 / d11), bc = cut((d21 - d20 + d00 - d01) / (d00 + d11 - 2 * d01)), far = (p, q) => Math.hypot(apx - abx * p - acx * q, apy - aby * p - acy * q, apz - abz * p - acz * q);
    [v, w] = [[ab, 0], [0, ac], [1 - bc, bc]].reduce((p, q) => (far(...q) < far(...p) ? q : p));
  }
  const dx = apx - abx * v - acx * w, dy = apy - aby * v - acy * w, dz = apz - abz * v - acz * w, d = Math.hypot(dx, dy, dz), nx = aby * acz - abz * acy, ny = abz * acx - abx * acz, nz = abx * acy - aby * acx;
  return { d, s: d ? (dx * nx + dy * ny + dz * nz) / d / Math.hypot(nx, ny, nz) : 0 };
}
// The deepest any point of `skin` is in `solid`, whose point and by which of its bones; `gap`: the nearest one's distance to it.
export function deepest(skin, solid, far = 0.03) {
  let deep = 0, gap = far, at = null, name = '', of = '', by = '';
  for (const p of skin.parts) for (const i of p.pick) { const x = p.at[i * 3], y = p.at[i * 3 + 1], z = p.at[i * 3 + 2]; if (!solid.near(x, y, z, far)) continue; let d = solid.off(x, y, z, far); if (d < -0.002 && -d > deep && !solid.inside(x, y, z)) d = -d; if (-d > deep) { deep = -d; at = [x, y, z]; name = p.mesh.name; of = solid.of; let b = 0; for (let k = 1; k < 4; k++) if (p.W[i * 4 + k] > p.W[i * 4 + b]) b = k; by = p.bones[p.J[i * 4 + b]].name; } gap = Math.min(gap, d); }
  return { deep, gap, at, name, of, by };
}
