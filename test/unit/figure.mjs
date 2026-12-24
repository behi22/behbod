import { readFileSync } from 'node:fs';
import { makeRig, qslerp, quat } from '../../web/src/idle/rig.js';
import { matrices as boneMats } from '../../web/src/idle/cloth.js';
// The character out of his GLB, in plain numbers: his skeleton at his size in the house, his clips and his meshes.
export const SIZE = 0.9, HEAD = 0.9;
export function loadFigure(file) {
  const d = readFileSync(file), jl = d.readUInt32LE(12), g = JSON.parse(d.subarray(20, 20 + jl)), bin = d.subarray(28 + jl);
  const T = { 5120: [Int8Array, 127], 5121: [Uint8Array, 255], 5122: [Int16Array, 32767], 5123: [Uint16Array, 65535], 5125: [Uint32Array, 0], 5126: [Float32Array, 0] }, W = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
  const read = i => {
    const a = g.accessors[i], v = g.bufferViews[a.bufferView], [A, top] = T[a.componentType], k = W[a.type], step = v.byteStride || A.BYTES_PER_ELEMENT * k, o = (v.byteOffset || 0) + (a.byteOffset || 0);
    const src = bin.buffer.slice(bin.byteOffset + o, bin.byteOffset + o + (a.count - 1) * step + A.BYTES_PER_ELEMENT * k), out = new Float64Array(a.count * k), e = step / A.BYTES_PER_ELEMENT, t = new A(src);
    for (let q = 0; q < a.count; q++) for (let c = 0; c < k; c++) out[q * k + c] = a.normalized && top ? Math.max(-1, t[q * e + c] / top) : t[q * e + c];
    return out;
  };
  const skin = g.skins[0], parent = {}, order = [];
  g.nodes.forEach((q, i) => { for (const c of q.children || []) parent[c] = i; });
  const visit = i => { order.push(i); for (const c of g.nodes[i].children || []) if (skin.joints.includes(c)) visit(c); };
  visit(skin.joints.find(j => !skin.joints.includes(parent[j])));
  const place = new Map(order.map((j, i) => [j, i]));
  const bones = order.map(j => ({ name: g.nodes[j].name, up: place.get(parent[j]) ?? -1, p: (g.nodes[j].translation || [0, 0, 0]).map(x => x * SIZE), q: g.nodes[j].rotation || [0, 0, 0, 1] }));
  const inv = read(skin.inverseBindMatrices), bind = order.map(j => inv.subarray(skin.joints.indexOf(j) * 16, skin.joints.indexOf(j) * 16 + 16)), skinTo = skin.joints.map(j => place.get(j));
  const clips = {};
  for (const a of g.animations) {
    const tr = a.channels.filter(c => c.target.path !== 'scale' && place.has(c.target.node)).map(c => ({ i: place.get(c.target.node), pos: c.target.path === 'translation', t: read(a.samplers[c.sampler].input), v: read(a.samplers[c.sampler].output) }));
    const secs = Math.max(...tr.map(c => c.t.at(-1))), q = quat(), end = quat();
    // The pose of the clip at `t`, mixed by `w` into the one the rig is in.
    clips[a.name] = { secs, pose(rig, t, w = 1) {
      for (const c of tr) {
        let j = c.t.findIndex(x => x >= t); if (j < 0) j = c.t.length - 1;
        const i = Math.max(0, j - 1), k = j ? (t - c.t[i]) / (c.t[j] - c.t[i]) : 0;
        if (c.pos) for (let n = 0; n < 3; n++) { const x = (c.v[i * 3 + n] + (c.v[j * 3 + n] - c.v[i * 3 + n]) * k) * SIZE; rig.P[c.i][n] += (x - rig.P[c.i][n]) * w; }
        else { qslerp(q, c.v.subarray(i * 4, i * 4 + 4), c.v.subarray(j * 4, j * 4 + 4), k); qslerp(end, rig.Q[c.i], q, w); rig.Q[c.i].set(end); }
      }
    } };
  }
  const meshes = {};
  for (const n of g.nodes) if (n.mesh !== undefined) meshes[n.name] = g.meshes[n.mesh].primitives.map(p => ({ mat: g.materials[p.material].name, pos: read(p.attributes.POSITION), nor: read(p.attributes.NORMAL), idx: Uint32Array.from(read(p.indices)), joints: Uint8Array.from(read(p.attributes.JOINTS_0), x => skinTo[x]), weights: read(p.attributes.WEIGHTS_0) }));
  return { bones, bind, clips, meshes, rig: () => makeRig(bones) };
}

// Where a mesh's points are with the rig as it stands, into `out` (three numbers each); `only` a list of points; with
// `nor`, its normals there instead (not brought to length one). `shape`: other places for its points than the file's.
const m = new Float64Array(12);
export function skinned(fig, rig, prim, out, { only = null, nor = false, shape = null, mats = matrices(fig, rig) } = {}) {
  const src = shape || (nor ? prim.nor : prim.pos), n = only ? only.length : src.length / 3, one = nor ? 0 : 1;
  for (let a = 0; a < n; a++) {
    const i = only ? only[a] : a, x = src[i * 3], y = src[i * 3 + 1], z = src[i * 3 + 2];
    m.fill(0);
    for (let c = 0; c < 4; c++) { const w = prim.weights[i * 4 + c]; if (!w) continue; const k = mats[prim.joints[i * 4 + c]]; for (let e = 0; e < 12; e++) m[e] += k[e] * w; }
    out[i * 3] = m[0] * x + m[3] * y + m[6] * z + m[9] * one; out[i * 3 + 1] = m[1] * x + m[4] * y + m[7] * z + m[10] * one; out[i * 3 + 2] = m[2] * x + m[5] * y + m[8] * z + m[11] * one;
  }
  return out;
}
export const matrices = (fig, rig) => boneMats(fig.bind, rig, j => SIZE * (fig.bones[j].name === 'Head' ? HEAD : 1));
