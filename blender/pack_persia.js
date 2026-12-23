// Packs the two Persian wall pieces from blender/persia/pack.py into web/assets/persia: meshopt models, in full, lighter for
// phones and plain for far away, and webp pictures.
//   GLTF_TRANSFORM=<node_modules with @gltf-transform/core, extensions, functions 4.5.1, meshoptimizer 0.22.0 and sharp> node blender/pack_persia.js
const path = require('path'), fs = require('fs');
const M = process.env.GLTF_TRANSFORM;
if (!M) { console.error('Set GLTF_TRANSFORM to a node_modules folder holding @gltf-transform/*, meshoptimizer and sharp.'); process.exit(1); }
const need = name => require(path.join(M, name));
const { Document, NodeIO } = need('@gltf-transform/core');
const { ALL_EXTENSIONS } = need('@gltf-transform/extensions');
const { meshopt } = need('@gltf-transform/functions');
const { MeshoptEncoder, MeshoptSimplifier } = need('meshoptimizer');
const sharp = need('sharp');

const ROOT = path.join(__dirname, '..'), IN = path.join(ROOT, 'blender/build/persia'), OUT = path.join(ROOT, 'web/assets/persia');
const TYPES = { float32: Float32Array, uint8: Uint8Array, uint16: Uint16Array, uint32: Uint32Array };

async function model(name) {
  const about = JSON.parse(fs.readFileSync(path.join(IN, `${name}.json`), 'utf8')), bin = fs.readFileSync(path.join(IN, `${name}.bin`));
  const read = e => { const T = TYPES[e.type]; return new T(bin.buffer.slice(bin.byteOffset + e.at, bin.byteOffset + e.at + e.n * T.BYTES_PER_ELEMENT)); };
  const doc = new Document(), buf = doc.createBuffer(), scene = doc.createScene(name);
  scene.setExtras(about.extras);
  let faces = 0;
  for (const [part, e] of Object.entries(about.index)) {
    const index = read(e), [place, kept] = MeshoptSimplifier.compactMesh(index), prim = doc.createPrimitive();
    for (const [key, a] of Object.entries(about.arrays)) {
      const all = read(a), out = new TYPES[a.type](kept * a.width);
      place.forEach((to, i) => { if (to < kept) for (let j = 0; j < a.width; j++) out[to * a.width + j] = all[i * a.width + j]; });
      prim.setAttribute({ position: 'POSITION', normal: 'NORMAL' }[key] || `_${key.toUpperCase()}`, doc.createAccessor().setType(`VEC${a.width}`).setArray(out).setNormalized(a.type !== 'float32').setBuffer(buf));
    }
    prim.setIndices(doc.createAccessor().setType('SCALAR').setArray(kept > 65535 ? index : Uint16Array.from(index)).setBuffer(buf));
    scene.addChild(doc.createNode(part).setMesh(doc.createMesh(part).addPrimitive(prim)));
    faces += index.length / 3;
  }
  await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'high', quantizePosition: 16, quantizeNormal: 8, quantizeGeneric: 16 }));
  const file = path.join(OUT, `${name}.glb`);
  await new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder }).write(file, doc);
  console.log(name, faces, 'triangles,', fs.statSync(file).size, 'bytes');
}
async function picture(name, options) {
  const file = path.join(OUT, `${name}.webp`);
  await sharp(path.join(IN, `${name}.png`)).webp({ effort: 6, ...options }).toFile(file);
  console.log(name, fs.statSync(file).size, 'bytes');
}

(async () => {
  await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]);
  fs.mkdirSync(OUT, { recursive: true });
  for (const name of ['sun', 'sun-phone', 'sun-far', 'frame', 'frame-phone', 'frame-far']) await model(name);
  for (const side of ['sun', 'frame']) {
    await picture(`${side}-room`, { quality: 92 });
    // Left out by pack.py once the house's own walls hold the piece's shade.
    if (fs.existsSync(path.join(IN, `${side}-wall.png`))) await picture(`${side}-wall`, { lossless: true });
    else fs.rmSync(path.join(OUT, `${side}-wall.webp`), { force: true });
  }
  await picture('blossom', { lossless: true });
})().catch(e => { console.error(e); process.exit(1); });
