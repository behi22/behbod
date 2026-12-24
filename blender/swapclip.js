// Puts one clip or one mesh from a fresh character build into the shipped character, and nothing else: build_char_v3.py
// does not give the same file twice (vertex order, a few UVs and normals come out differently run to run), so after a
// change to the sitting poses only the SitPoses clip is taken from the new build (after one to lib/clearance.py the clips
// it names, one after the other), and after one to the hands only
// V3_body. Its channels, bones and materials are matched by name, the old data dropped and the binary packed again.
//   node blender/swapclip.js <shipped.glb> <fresh.glb> <a clip or V3_body> <out.glb>
const fs = require('fs');
const [oldF, newF, name, outF] = process.argv.slice(2);
function read(f) {
  const b = fs.readFileSync(f), jl = b.readUInt32LE(12);
  return { json: JSON.parse(b.slice(20, 20 + jl).toString()), bin: b.slice(20 + jl + 8, 20 + jl + 8 + b.readUInt32LE(20 + jl)) };
}
const O = read(oldF), N = read(newF);
const oj = O.json, nj = N.json;
const viewBytes = (G, i) => { const v = G.json.bufferViews[i]; return G.bin.slice(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength); };
// The new accessors, copied over with their bytes as new views.
const extra = [];
const accMap = new Map();
const copyAcc = i => {
  if (accMap.has(i)) return accMap.get(i);
  const a = { ...nj.accessors[i] }, v = nj.bufferViews[a.bufferView];
  extra.push(viewBytes(N, a.bufferView));
  const { byteOffset, ...rest } = v;
  oj.bufferViews.push({ ...rest, buffer: 0, byteOffset: -1 - (extra.length - 1) });
  a.bufferView = oj.bufferViews.length - 1;
  oj.accessors.push(a);
  accMap.set(i, oj.accessors.length - 1);
  return oj.accessors.length - 1;
};
const find = (list, n, what) => { const at = list.flatMap((x, i) => (x.name === n ? [i] : [])); if (at.length !== 1) throw new Error(`${at.length} times the ${what} ${n}`); return at[0]; };
if (oj.animations.some(a => a.name === name)) {
  const na = nj.animations[find(nj.animations, name, 'clip')];
  oj.animations[find(oj.animations, name, 'clip')] = { ...na, samplers: na.samplers.map(s => ({ ...s, input: copyAcc(s.input), output: copyAcc(s.output) })),
    channels: na.channels.map(c => ({ ...c, target: { ...c.target, node: find(oj.nodes, nj.nodes[c.target.node].name, 'bone') } })) };
} else {
  const on = oj.nodes[find(oj.nodes, name, 'mesh')], nn = nj.nodes[find(nj.nodes, name, 'mesh')], bones = G => skin => G.skins[skin].joints.map(i => G.nodes[i].name).join();
  if (bones(oj)(on.skin) !== bones(nj)(nn.skin)) throw new Error('the bones are numbered differently');
  const nm = nj.meshes[nn.mesh];
  oj.meshes[on.mesh] = { ...nm, primitives: nm.primitives.map(p => ({ ...p, attributes: Object.fromEntries(Object.entries(p.attributes).map(([k, i]) => [k, copyAcc(i)])), indices: copyAcc(p.indices),
    material: find(oj.materials, nj.materials[p.material].name, 'material') })) };
}
// Pack again: keep only the views something still uses, accessors and images renumbered to match.
const usedAcc = new Set();
const markAcc = i => { if (i !== undefined) usedAcc.add(i); };
for (const m of oj.meshes || []) for (const p of m.primitives) { Object.values(p.attributes).forEach(markAcc); markAcc(p.indices); (p.targets || []).forEach(t => Object.values(t).forEach(markAcc)); }
for (const s of oj.skins || []) markAcc(s.inverseBindMatrices);
for (const a of oj.animations || []) for (const s of a.samplers) { markAcc(s.input); markAcc(s.output); }
const accOrder = [...usedAcc].sort((x, y) => x - y), accNew = new Map(accOrder.map((o, k) => [o, k]));
const usedView = new Set([...accOrder.map(i => oj.accessors[i].bufferView).filter(v => v !== undefined), ...(oj.images || []).map(im => im.bufferView).filter(v => v !== undefined)]);
const viewOrder = [...usedView].sort((x, y) => x - y), viewNew = new Map(viewOrder.map((o, k) => [o, k]));
const chunks = [], views = [];
let off = 0;
for (const vi of viewOrder) {
  const v = oj.bufferViews[vi];
  const bytes = v.byteOffset < 0 ? extra[-1 - v.byteOffset] : O.bin.slice(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength);
  const pad = (4 - (off % 4)) % 4;
  if (pad) { chunks.push(Buffer.alloc(pad)); off += pad; }
  views.push({ ...v, byteOffset: off });
  chunks.push(bytes); off += bytes.length;
}
oj.bufferViews = views;
oj.accessors = accOrder.map(i => ({ ...oj.accessors[i], ...(oj.accessors[i].bufferView !== undefined ? { bufferView: viewNew.get(oj.accessors[i].bufferView) } : {}) }));
const ra = i => (i === undefined ? undefined : accNew.get(i));
for (const m of oj.meshes || []) for (const p of m.primitives) { for (const k of Object.keys(p.attributes)) p.attributes[k] = ra(p.attributes[k]); if (p.indices !== undefined) p.indices = ra(p.indices); (p.targets || []).forEach(t => { for (const k of Object.keys(t)) t[k] = ra(t[k]); }); }
for (const s of oj.skins || []) if (s.inverseBindMatrices !== undefined) s.inverseBindMatrices = ra(s.inverseBindMatrices);
for (const a of oj.animations) for (const s of a.samplers) { s.input = ra(s.input); s.output = ra(s.output); }
for (const im of oj.images || []) if (im.bufferView !== undefined) im.bufferView = viewNew.get(im.bufferView);
const pad4 = (b, c) => Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4, c)]);
const bin = pad4(Buffer.concat(chunks), 0);
oj.buffers = [{ byteLength: bin.length }];
const js = pad4(Buffer.from(JSON.stringify(oj)), 0x20);
const head = Buffer.alloc(12); head.write('glTF', 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + js.length + 8 + bin.length, 8);
const ch = (len, type) => { const h = Buffer.alloc(8); h.writeUInt32LE(len, 0); h.write(type, 4); return h; };
fs.writeFileSync(outF, Buffer.concat([head, ch(js.length, 'JSON'), js, ch(bin.length, 'BIN\0'), bin]));
console.log(JSON.stringify({ out: outF, bytes: 12 + 16 + js.length + bin.length, views: views.length, accessors: oj.accessors.length }));
