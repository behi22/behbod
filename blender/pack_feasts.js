// Packs a holiday table from blender/build_feasts.py into web/assets/feasts/<name>.glb: meshopt meshes and webp pictures.
//   GLTF_TRANSFORM=<node_modules with @gltf-transform/core, extensions, functions 4.5.1, meshoptimizer 0.22.0 and sharp> node blender/pack_feasts.js yalda haftsin
const path = require('path'), fs = require('fs');
const M = process.env.GLTF_TRANSFORM;
if (!M) { console.error('Set GLTF_TRANSFORM to a node_modules folder holding @gltf-transform/*, meshoptimizer and sharp.'); process.exit(1); }
const need = name => require(path.join(M, name));
const { Document, NodeIO } = need('@gltf-transform/core');
const { ALL_EXTENSIONS, EXTTextureWebP } = need('@gltf-transform/extensions');
const { meshopt } = need('@gltf-transform/functions');
const { MeshoptEncoder, MeshoptSimplifier } = need('meshoptimizer');
const sharp = need('sharp');

const ROOT = path.join(__dirname, '..'), IN = path.join(ROOT, 'blender/build/feasts'), OUT = path.join(ROOT, 'web/assets/feasts');
// How far a mesh may drift when it is thinned, as a share of the table's length, and what each number of a corner is worth
// against that (how it is lit and painted counts, so a shaded curve keeps its corners and a flat one gives them up).
const DRIFT = { cloth: 0.0001, items: 0.0003, small: 0.0005, glass: 0.0001, drink: 0.0001, fish: 0 };
const WARE = 0.0001;
const WORTH = { normal: 0.15, uv: 1, uv1: 1, shine: 0.3, paint: 0.25, light: 0.3 };
const byte = a => Uint8Array.from(a, v => Math.round(Math.min(1, Math.max(0, v)) * 255));

async function pack(name) {
  const about = JSON.parse(fs.readFileSync(path.join(IN, `${name}.json`), 'utf8')), bin = fs.readFileSync(path.join(IN, `${name}.bin`));
  const doc = new Document(), buf = doc.createBuffer(), scene = doc.createScene();
  doc.createExtension(EXTTextureWebP).setRequired(true);
  const read = (mesh, key) => { const e = about.meshes[mesh][key], K = key === 'index' ? Uint32Array : Float32Array; return new K(bin.buffer.slice(bin.byteOffset + e.at, bin.byteOffset + e.at + e.n * 4)); };
  const thinned = mesh => {
    const index = read(mesh, 'index'), at = read(mesh, 'position'), n = at.length / 3, worth = [];
    const cols = Object.keys(about.meshes[mesh]).filter(k => WORTH[k]).map(k => { const { width } = about.meshes[mesh][k]; worth.push(...Array(width).fill(WORTH[k])); return [read(mesh, k), width]; });
    const all = new Float32Array(n * worth.length);
    for (let i = 0, o = 0; i < n; i++) for (const [a, w] of cols) for (let j = 0; j < w; j++) all[o++] = a[i * w + j];
    const less = (tris, drift) => (drift ? MeshoptSimplifier.simplifyWithAttributes(tris, at, 3, all, worth.length, worth, null, 0, drift)[0] : tris);
    // Dishes apart from what lies in them: a round rim shows every side it loses.
    const ware = about.meshes[mesh].ware && read(mesh, 'ware'), of = k => (ware ? index.filter((_, i) => ware[index[i - i % 3]] === k) : index);
    const thin = ware ? Uint32Array.from([...less(of(0), DRIFT[mesh]), ...less(of(1), WARE)]) : less(index, DRIFT[mesh]);
    const [place, kept] = MeshoptSimplifier.compactMesh(thin);
    const get = key => { const { width } = about.meshes[mesh][key], a = read(mesh, key), out = new Float32Array(kept * width); place.forEach((to, i) => { if (to < kept) for (let j = 0; j < width; j++) out[to * width + j] = a[i * width + j]; }); return out; };
    return { index: thin, get, n: kept };
  };
  const sizes = {};
  const picture = async (file, quality, { px, soft } = {}) => {
    let s = sharp(path.join(IN, `${file}.png`)).removeAlpha();
    if (px) s = s.resize(px);
    if (soft) s = s.blur(soft);
    const image = await s.webp({ quality, effort: 6 }).toBuffer();
    sizes[file] = image.length;
    return doc.createTexture(file).setImage(new Uint8Array(image)).setMimeType('image/webp');
  };
  const acc = (type, array, normalized = false) => doc.createAccessor().setType(type).setArray(array).setNormalized(normalized).setBuffer(buf);
  const flip = a => a.map((v, i) => (i % 2 ? 1 - v : v));
  // Blender's z up to the page's y up.
  const up = a => { const b = new Float32Array(a.length); for (let i = 0; i < a.length; i += 3) { b[i] = a[i]; b[i + 1] = a[i + 2]; b[i + 2] = -a[i + 1]; } return b; };
  const dots = (p, get) => p.setAttribute('_PAINT', acc('VEC4', byte(get('paint')), true)).setAttribute('_LIGHT', acc('VEC4', byte(get('light')), true));
  const tint = (p, get) => p.setAttribute('_PAINT', acc('VEC4', byte(get('paint')), true));
  const SHAPES = {
    // The design's places run to 7 either way, so they travel as eighths.
    cloth: (p, get) => p.setAttribute('TEXCOORD_0', acc('VEC2', flip(get('uv1')))).setAttribute('_DESIGN', acc('VEC2', Int16Array.from(get('uv'), v => Math.round(v / 8 * 32767)), true)),
    items: (p, get) => p.setAttribute('TEXCOORD_0', acc('VEC2', flip(get('uv')))).setAttribute('_SHINE', acc('SCALAR', byte(get('shine')), true)),
    small: dots,
    fish: dots,
    glass: tint,
    drink: tint,
  };
  const material = async (part, colours) => doc.createMaterial(part).setBaseColorTexture(colours)
    .setEmissiveTexture(await picture(`${name}_${part}_light`, 92, { soft: 1.2 })).setOcclusionTexture(about.flames.length ? await picture(`${name}_${part}_candle`, 92) : null);
  const looks = { items: await material('items', await picture(`${name}_items`, 60, { px: 1536 })) };
  if (about.cloth) looks.cloth = await material('cloth', await picture(about.cloth, 50, { px: 768 }));
  // What polished things reflect travels with the glass.
  if (about.meshes.glass) looks.glass = doc.createMaterial('glass').setBaseColorTexture(await picture(`${name}_room`, 80));
  let faces = 0;
  for (const part of Object.keys(about.meshes)) {
    const { index, get, n } = thinned(part);
    const prim = doc.createPrimitive().setAttribute('POSITION', acc('VEC3', up(get('position')))).setAttribute('NORMAL', acc('VEC3', up(get('normal'))))
      .setIndices(acc('SCALAR', n > 65535 ? index : Uint16Array.from(index)));
    SHAPES[part](prim, get);
    if (looks[part]) prim.setMaterial(looks[part]);
    scene.addChild(doc.createNode(`feast_${part}`).setMesh(doc.createMesh(part).addPrimitive(prim)));
    faces += index.length / 3;
  }
  delete about.meshes;
  delete about.cloth;
  scene.setExtras(about);
  await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'high', quantizeGeneric: 16 }));
  fs.mkdirSync(OUT, { recursive: true });
  const file = path.join(OUT, `${name}.glb`);
  await new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder }).write(file, doc);
  console.log(name, faces, 'triangles,', fs.statSync(file).size, 'bytes; pictures:', JSON.stringify(sizes));
}

(async () => { await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]); MeshoptSimplifier.useExperimentalFeatures = true; for (const name of process.argv.slice(2)) await pack(name); })().catch(e => { console.error(e); process.exit(1); });
