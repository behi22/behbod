// Packs the backgammon set from blender/build_nard.py into web/assets/nard/nard.glb: meshopt meshes and webp pictures.
//   GLTF_TRANSFORM=<node_modules with @gltf-transform/core, extensions, functions 4.5.1, meshoptimizer 0.22.0 and sharp> node blender/pack_nard.js
const path = require('path'), fs = require('fs');
const M = process.env.GLTF_TRANSFORM;
if (!M) { console.error('Set GLTF_TRANSFORM to a node_modules folder holding @gltf-transform/*, meshoptimizer and sharp.'); process.exit(1); }
const need = name => require(path.join(M, name));
const { Document, NodeIO } = need('@gltf-transform/core');
const { ALL_EXTENSIONS, EXTTextureWebP } = need('@gltf-transform/extensions');
const { meshopt } = need('@gltf-transform/functions');
const { MeshoptEncoder, MeshoptSimplifier } = need('meshoptimizer');
const sharp = need('sharp');

const ROOT = path.join(__dirname, '..'), IN = path.join(ROOT, 'blender/build/nard'), OUT = path.join(ROOT, 'web/assets/nard');
// How far a mesh may drift when it is thinned, in metres, and what each number of a corner is worth against that.
const DRIFT = { set: 0.00024, top: 0.00012, board: 0.0001, stand: 0.0002, words: 0, checker0: 0.00004, checker1: 0.00004, die: 0.00004, cup: 0.00006, lantern: 0.0002, lantern_stand: 0.0002, backs: 0.0002, panes: 0.0002 };
const WORTH = { normal: 0.15, uv: 1, words: 1, shine: 0.3, tint: 0.5, far: 1 };
const byte = a => Uint8Array.from(a, v => Math.round(Math.min(1, Math.max(0, v)) * 255));
// The pictures each mesh reads: its paint, the house's light on it, the lanterns' light on it.
const LOOKS = { set: ['set_paint', 'set_light', 'set_lantern'], board: ['board_paint', 'board_light'], stand: ['stand_paint', 'stand_light', 'stand_lantern'], words: ['words', 'stand_light', 'stand_lantern'], pieces: ['pieces_paint'] };
const LOOK_OF = { top: 'set', lantern: 'set', backs: 'set', panes: 'set', lantern_stand: 'stand', checker0: 'pieces', checker1: 'pieces', die: 'pieces', cup: 'pieces' };
// A light picture is packed as icons are: smoothed over its blocks as photographs are, its small islands ran into each other.
const QUALITY = { set_paint: 62, board_paint: 72, stand_paint: 64, pieces_paint: 82, words: 80, far: 84, shade: 84, room: 82 };

async function pack() {
  const about = JSON.parse(fs.readFileSync(path.join(IN, 'nard.json'), 'utf8')), bin = fs.readFileSync(path.join(IN, 'nard.bin'));
  const says = JSON.parse(fs.readFileSync(path.join(IN, 'words.json'), 'utf8'));
  const doc = new Document(), buf = doc.createBuffer(), scene = doc.createScene();
  doc.createExtension(EXTTextureWebP).setRequired(true);
  const read = (mesh, key) => { const e = about.meshes[mesh][key], K = key === 'index' ? Uint32Array : Float32Array; return new K(bin.buffer.slice(bin.byteOffset + e.at, bin.byteOffset + e.at + e.n * 4)); };
  const thinned = mesh => {
    const index = read(mesh, 'index'), at = read(mesh, 'position'), n = at.length / 3, worth = [];
    const cols = Object.keys(about.meshes[mesh]).filter(k => WORTH[k]).map(k => { const { width } = about.meshes[mesh][k]; worth.push(...Array(width).fill(WORTH[k])); return [read(mesh, k), width]; });
    const all = new Float32Array(n * worth.length);
    for (let i = 0, o = 0; i < n; i++) for (const [a, w] of cols) for (let j = 0; j < w; j++) all[o++] = a[i * w + j];
    const drift = DRIFT[mesh] / MeshoptSimplifier.getScale(at, 3), thin = drift ? MeshoptSimplifier.simplifyWithAttributes(index, at, 3, all, worth.length, worth, null, 0, drift)[0] : index;
    const [place, kept] = MeshoptSimplifier.compactMesh(thin);
    const get = key => { const { width } = about.meshes[mesh][key], a = read(mesh, key), out = new Float32Array(kept * width); place.forEach((to, i) => { if (to < kept) for (let j = 0; j < width; j++) out[to * width + j] = a[i * width + j]; }); return out; };
    return { index: thin, get, has: key => !!about.meshes[mesh][key], n: kept };
  };
  const sizes = {}, made = {};
  const picture = file => made[file] ||= (async () => {
    const image = await sharp(path.join(IN, `${file}.png`)).removeAlpha().webp({ effort: 6, ...(QUALITY[file] ? { quality: QUALITY[file] } : { quality: 80, preset: 'icon' }) }).toBuffer();
    sizes[file] = image.length;
    return doc.createTexture(file).setImage(new Uint8Array(image)).setMimeType('image/webp');
  })();
  const acc = (type, array, normalized = false) => doc.createAccessor().setType(type).setArray(array).setNormalized(normalized).setBuffer(buf);
  // A hair past the picture's edge counts as the edge: a place outside it could not be packed small.
  const flip = a => a.map((v, i) => Math.min(1, Math.max(0, i % 2 ? 1 - v : v)));
  // Blender's z up to the page's y up.
  const up = a => { const b = new Float32Array(a.length); for (let i = 0; i < a.length; i += 3) { b[i] = a[i]; b[i + 1] = a[i + 2]; b[i + 2] = -a[i + 1]; } return b; };
  const looks = {};
  for (const [k, [paint, light, lantern]] of Object.entries(LOOKS)) {
    looks[k] = doc.createMaterial(k).setBaseColorTexture(await picture(paint)).setEmissiveTexture(light ? await picture(light) : null).setOcclusionTexture(lantern ? await picture(lantern) : null);
  }
  looks.extra = doc.createMaterial('extra').setBaseColorTexture(await picture('shade')).setEmissiveTexture(await picture('room')).setOcclusionTexture(await picture('far')).setNormalTexture(await picture('deck_glow'));
  let faces = 0;
  for (const part of Object.keys(about.meshes)) {
    const { index, get, has, n } = thinned(part);
    const prim = doc.createPrimitive().setAttribute('POSITION', acc('VEC3', up(get('position')))).setAttribute('NORMAL', acc('VEC3', up(get('normal'))))
      .setIndices(acc('SCALAR', n > 65535 ? index : Uint16Array.from(index))).setMaterial(looks[LOOK_OF[part] || part]);
    if (has('uv')) prim.setAttribute('TEXCOORD_0', acc('VEC2', flip(get('uv'))));
    if (has('shine')) prim.setAttribute('_SHINE', acc('SCALAR', byte(get('shine')), true));
    if (has('tint')) prim.setAttribute('_TINT', acc('VEC3', byte(get('tint')), true));
    // Its second place in a picture: the plate's words, or the look from afar.
    for (const key of ['words', 'far']) if (has(key)) prim.setAttribute('TEXCOORD_1', acc('VEC2', flip(get(key))));
    scene.addChild(doc.createNode(`nard_${part}`).setMesh(doc.createMesh(part).addPrimitive(prim)));
    faces += index.length / 3;
    console.log(part, index.length / 3);
  }
  // What the set takes from the deck's light and what the lanterns give it: two pictures laid over the boards, a millimetre up.
  const [x0, y0, x1, y1] = about.deck.map((v, i) => v - about.at[i % 2]);
  scene.addChild(doc.createNode('nard_deck').setMesh(doc.createMesh('deck').addPrimitive(doc.createPrimitive().setMaterial(looks.extra).setIndices(acc('SCALAR', Uint16Array.of(0, 1, 2, 0, 2, 3)))
    .setAttribute('POSITION', acc('VEC3', up(Float32Array.of(x0, y0, 0.001, x1, y0, 0.001, x1, y1, 0.001, x0, y1, 0.001)))).setAttribute('TEXCOORD_0', acc('VEC2', Float32Array.of(0, 1, 1, 1, 1, 0, 0, 0))))));
  // Where the plate's written face is, as read: top left, top right, bottom left, bottom right, in Blender's axes.
  const face = read('words', 'position'), uv = read('words', 'words');
  says.corners = [[0, 1], [1, 1], [0, 0], [1, 0]].map(([u, v]) => { const i = [...uv.keys()].find(i => i % 2 === 0 && Math.abs(uv[i] - u) + Math.abs(uv[i + 1] - v) < 0.01) / 2; return [0, 1, 2].map(k => Math.round((face[3 * i + k] + about.at[k]) * 1e4) / 1e4); });
  scene.setExtras({ at: about.at, glow: about.glow, light: about.light, string: about.string, boards: about.boards, brighter: about.brighter, says });
  await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'high', quantizePosition: 16, quantizeTexcoord: 16, quantizeGeneric: 16 }));
  fs.mkdirSync(OUT, { recursive: true });
  const file = path.join(OUT, 'nard.glb');
  await new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder }).write(file, doc);
  console.log(faces, 'triangles,', fs.statSync(file).size, 'bytes; pictures:', JSON.stringify(sizes));
}

(async () => { await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]); MeshoptSimplifier.useExperimentalFeatures = true; await pack(); })().catch(e => { console.error(e); process.exit(1); });
