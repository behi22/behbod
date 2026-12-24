import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { cutOut, FLAMES, TABLETOP } from '../pure/persia.js';
import { breathe } from '../pure/slices.js';
import { sendInBands } from '../canvastex.js';
import { halfPicture } from '../halfpicture.js';
import { useAhead } from '../useahead.js';
import { look } from './feastlook.js';

// A set's file, asked for once and early. One that has not come in half a minute counts as missing: a line that hangs must
// not keep the table waiting for good.
const files = new Map();
async function fetchSet(id) {
  const file = await fetch(`assets/feasts/${id}.glb`, { signal: AbortSignal.timeout(30000) });
  if (!file.ok) throw new Error(`${id}.glb: ${file.status}`);
  return file.arrayBuffer();
}
export const askFor = id => files.get(id) ?? files.set(id, fetchSet(id)).get(id);

// One set for the coffee table (a cloth and everything on it, or what is kept on the low shelf), made and lit in Blender
// (blender/build_feasts.py), its candles alive. `small`: its pictures come in at half size and none wider than 768, as the
// room in the haft-sin's looking glass would be.
export async function loadFeast(id, center, { renderer, camera, scene, lamp, small }) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  if (small) loader.register(halfPictures);
  const file = await askFor(id);
  files.delete(id);
  const gltf = await loader.parseAsync(file, '');
  const group = new THREE.Group(), about = gltf.scene.userData;
  group.name = `feast_${id}`;
  group.position.set(center[0], center[2], -center[1]);
  const flames = about.flames.map(([x, y, z, k]) => ({ at: new THREE.Vector3(x, z, -y), k }));
  const U = {
    uRoom: { value: null }, uLamp: lamp, uDay: { value: new THREE.Vector3(1, 1, 1) }, uGlow: { value: 1 },
    uFlames: { value: Array.from({ length: FLAMES }, (_, i) => (flames[i] ? new THREE.Vector4(...flames[i].at.clone().add(group.position).add(new THREE.Vector3(0, 0.012 * flames[i].k, 0)), flames[i].k) : new THREE.Vector4(0, -100, 0, 0))) },
  };
  const pictures = [], meshes = [];
  let fish = null;
  gltf.scene.traverse(o => { if (o.isMesh) meshes.push(o); });
  for (const o of meshes) {
    const kind = o.name.replace('feast_', ''), was = o.material;
    const own = kind === 'glass' || !was.map ? {} : { uPaint: was.map, uLight: was.emissiveMap, uCandle: was.aoMap };
    if (kind === 'glass') U.uRoom.value = was.map;
    // The candles' picture holds light, coded as the other pictures are.
    if (own.uCandle) own.uCandle.colorSpace = THREE.SRGBColorSpace;
    if (kind === 'cloth') { own.uPaint.wrapS = own.uPaint.wrapT = THREE.MirroredRepeatWrapping; own.uPaint.anisotropy = 8; }
    if (kind === 'items') own.uPaint.anisotropy = 4;
    pictures.push(...[was.map, was.emissiveMap, was.aoMap].filter(Boolean));
    o.material = look(kind, U, own);
    was.dispose();
    o.renderOrder = { drink: 1, glass: 2 }[kind] || 0;
    if (kind === 'fish') fish = makeFish(o, about.fish, U);
  }
  group.add(gltf.scene);
  const candles = flames.length ? makeFlames(flames) : null;
  if (candles) group.add(candles.group);
  if (fish) group.add(fish.group);
  group.updateMatrixWorld(true);
  await readyAhead(group, pictures, { renderer, camera, scene });

  return {
    id, group,
    // The books and the bowl still baked into the lounge make room for a cloth, in the same frame it appears.
    lay(root) {
      if (gltf.scene.getObjectByName('feast_cloth')) {
        const lounge = scene.getObjectByName('lounge_baked'), index = lounge.geometry.index;
        for (const [from, n] of cutOut(lounge.geometry.attributes.position, index.array, TABLETOP)) { index.array.fill(index.array[from], from, from + n); index.addUpdateRange(from, n); }
        index.needsUpdate = true;
      }
      root.add(group);
    },
    // Off the table, and off the graphics card.
    clear() {
      group.removeFromParent();
      for (const t of pictures) t.dispose();
      group.traverse(o => { if (o.isMesh) o.geometry.dispose(); o.material?.map?.dispose(); o.material?.dispose(); });
    },
    day(k) { U.uDay.value.set(1 + 0.12 * k, 1 + 0.12 * k, 1 + 0.18 * k); },
    tick(dt, t) { if (candles) U.uGlow.value = candles.tick(t); fish?.tick(t); },
  };
}

// The loader's own way in for the pictures inside a file, before any is decoded.
function halfPictures(parser) {
  parser.textureLoader = { isImageBitmapLoader: true, load: (url, done, _, failed) => halfPicture(url, 768).then(done, failed) };
  return { name: 'half_pictures' };
}

// Everything its first frame needs is on the graphics card before the table is shown: its pictures a band at a time, and
// its shaders built both ways the house may draw them (into the effects' picture, and straight to the screen).
async function readyAhead(group, pictures, { renderer, camera, scene }) {
  for (const t of pictures) await sendInBands(renderer, t, breathe);
  const picture = new THREE.WebGLRenderTarget(1, 1), jobs = [], mats = new Set();
  group.traverse(o => { if (o.material) mats.add(o.material); });
  try {
    for (const target of [picture, null]) {
      const was = renderer.getRenderTarget();
      try { renderer.setRenderTarget(target); jobs.push(renderer.compileAsync(group, camera, scene)); } finally { renderer.setRenderTarget(was); }
      await breathe();
    }
    await Promise.all(jobs);
    await useAhead(renderer, mats, { rest: breathe });
  } finally { picture.dispose(); }
}

// Teardrops of light, whiter toward the wick's tip, each breathing in its own time, with a soft halo that phones,
// which draw no bloom, need to see them as lit.
function makeFlames(list) {
  const group = new THREE.Group();
  group.name = 'feast_flames';
  const shape = new THREE.LatheGeometry([[0, 0], [0.0026, 0.0025], [0.0040, 0.0068], [0.0037, 0.0115], [0.0024, 0.0180], [0.0010, 0.0245], [0, 0.0290]].map(([r, y]) => new THREE.Vector2(r, y)), 10);
  const y = shape.attributes.position, colour = new Float32Array(y.count * 3);
  for (let i = 0; i < y.count; i++) {
    const k = y.getY(i) / 0.029, c = k < 0.16 ? [0.35, 0.45, 1.3] : k < 0.62 ? [3.2, 2.3, 1.05] : [2.6, 1.25, 0.3];
    colour.set(c, i * 3);
  }
  shape.setAttribute('color', new THREE.BufferAttribute(colour, 3));
  const fire = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
  const halo = new THREE.SpriteMaterial({ map: softDot(), color: new THREE.Color(0.55, 0.26, 0.08), blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  fire.userData.lamp = halo.userData.lamp = 'glow';
  const lit = list.map(({ at, k }) => {
    const flame = new THREE.Mesh(shape, fire), glow = new THREE.Sprite(halo);
    flame.position.copy(at); flame.scale.setScalar(k);
    glow.position.copy(at).y += 0.013 * k; glow.scale.setScalar(0.15 * k); glow.renderOrder = 3;
    group.add(flame, glow);
    return { flame, k };
  });
  return {
    group,
    // Slow and small, two or three waves that never line up; returns how strongly the candles light the table.
    tick(t) {
      let sum = 0;
      lit.forEach(({ flame, k }, i) => {
        const b = Math.sin(t * 2.3 + i * 2.1) * 0.5 + Math.sin(t * 5.1 + i * 4.7) * 0.3 + Math.sin(t * 9.7 + i) * 0.2;
        flame.scale.y = k * (1 + 0.07 * b);
        flame.rotation.set(0.05 * Math.sin(t * 1.7 + i * 3.3), 0, 0.05 * Math.sin(t * 1.3 + i * 1.9));
        sum += b;
      });
      return 1 + (0.05 * sum) / Math.max(1, lit.length);
    },
  };
}

// Two goldfish going round the bowl, one over the other and on its other side, never out of the water or into the glass.
function makeFish(mesh, [x, y, z, reach], U) {
  // Its places travel packed into whole numbers; its tail needs them back in metres.
  mesh.updateWorldMatrix(true, false);
  const packed = mesh.geometry.attributes.position, at = new THREE.Vector3(), out = new Float32Array(packed.count * 3);
  for (let i = 0; i < packed.count; i++) at.fromBufferAttribute(packed, i).applyMatrix4(mesh.matrixWorld).toArray(out, i * 3);
  mesh.geometry.setAttribute('position', new THREE.BufferAttribute(out, 3));
  mesh.geometry.computeBoundingSphere();
  mesh.removeFromParent();
  const group = new THREE.Group();
  group.name = 'feast_fish';
  group.position.set(x, z, -y);
  U.uSwim = { value: 0 };
  const two = [0, 1].map(() => { const f = new THREE.Mesh(mesh.geometry, mesh.material); group.add(f); return f; });
  return {
    group,
    tick(t) {
      U.uSwim.value = t * 7;
      two.forEach((f, i) => {
        // Round and round, now quicker, now nearly still.
        const a = t * 0.42 + 0.5 * Math.sin(t * 0.31 + i * 2) + i * Math.PI, r = reach * (0.40 + 0.05 * Math.sin(t * 0.23 + i));
        f.position.set(Math.cos(a) * r, (i ? -0.026 : 0.005) + 0.0015 * Math.sin(t * 0.9 + i * 2), Math.sin(a) * r);
        f.rotation.set(0, -(a + Math.PI / 2), 0);
        f.scale.setScalar(i ? 0.92 : 1);
      });
    },
  };
}

function softDot() {
  const n = 64, data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const d = Math.min(1, Math.hypot(x + 0.5 - n / 2, y + 0.5 - n / 2) / (n / 2)), v = Math.round(255 * (1 - d) ** 2.6);
    data.set([v, v, v, 255], (y * n + x) * 4);
  }
  const t = new THREE.DataTexture(data, n, n);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}
