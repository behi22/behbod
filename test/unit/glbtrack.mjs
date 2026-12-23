import { readFileSync } from 'node:fs';
// Where a bone is through one clip of a GLB: x, y, z at `n` moments of the clip, in the model's own metres.
export function track(file, clip, bone, n = 100) {
  const d = readFileSync(file), jl = d.readUInt32LE(12), g = JSON.parse(d.subarray(20, 20 + jl)), B = d.subarray(28 + jl);
  const T = { 5120: ['readInt8', 1, 127], 5122: ['readInt16LE', 2, 32767], 5126: ['readFloatLE', 4, 0] }, W = { SCALAR: 1, VEC3: 3, VEC4: 4 };
  const read = i => {
    const a = g.accessors[i], v = g.bufferViews[a.bufferView], [f, size, top] = T[a.componentType], k = W[a.type], step = v.byteStride || size * k, o = (v.byteOffset || 0) + (a.byteOffset || 0);
    return Array.from({ length: a.count }, (_, q) => Array.from({ length: k }, (_, c) => { const x = B[f](o + q * step + c * size); return a.normalized && top ? Math.max(-1, x / top) : x; }));
  };
  const anim = g.animations.find(a => a.name === clip), moves = {};
  for (const c of anim.channels) { const s = anim.samplers[c.sampler]; (moves[c.target.node] ||= {})[c.target.path] = [read(s.input).flat(), read(s.output)]; }
  const end = Math.max(...Object.values(moves).flatMap(m => Object.values(m).map(([t]) => t.at(-1)))), up = {};
  g.nodes.forEach((q, i) => { for (const c of q.children || []) up[c] = i; });
  const at = ([t, v], s) => { let j = t.findIndex(x => x >= s); if (j < 0) j = t.length - 1; if (!j) return v[0]; const k = (s - t[j - 1]) / (t[j] - t[j - 1]), a = v[j - 1], b = v[j], w = a.length === 4 && a.reduce((q, x, i) => q + x * b[i], 0) < 0 ? -1 : 1; return a.map((x, i) => x + (b[i] * w - x) * k); };
  const turn = ([x, y, z, w], p) => { const m = Math.hypot(x, y, z, w), [a, b, c, e] = [x / m, y / m, z / m, w / m], t = [2 * (b * p[2] - c * p[1]), 2 * (c * p[0] - a * p[2]), 2 * (a * p[1] - b * p[0])]; return [p[0] + e * t[0] + b * t[2] - c * t[1], p[1] + e * t[1] + c * t[0] - a * t[2], p[2] + e * t[2] + a * t[1] - b * t[0]]; };
  return Array.from({ length: n }, (_, k) => {
    let p = [0, 0, 0];
    for (let i = g.nodes.findIndex(q => q.name === bone); i !== undefined; i = up[i]) {
      const q = g.nodes[i], m = moves[i] || {}, now = path => (m[path] ? at(m[path], (k / n) * end) : q[path]), s = now('scale') || [1, 1, 1], t = now('translation') || [0, 0, 0];
      p = turn(now('rotation') || [0, 0, 0, 1], p.map((v, c) => v * s[c])).map((v, c) => v + t[c]);
    }
    return p;
  });
}
