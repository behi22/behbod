// The players: my own character (behbod_v3.glb, the same body and rig) dressed in each side's kit. Each player is one
// skinned mesh with the colours in its vertices (one draw), the head kept apart where it has a screen, and a number on
// the back. The rig has no football moves, so the kicks, the tackle and the keeper's set and dive are keyed here on
// the same skeleton; the run cycles are mine and the slide comes from the animation library.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LOCO, blendWeights, cadence } from '../pure/blend.js';
import { DIVE_LIFTS, keeperFaces } from './pure/football.js';

const HEIGHT = 0.9, HEAD_SIZE = 0.9;
let source = null;
export function loadFootballers() {
  source ||= Promise.all([
    new GLTFLoader().loadAsync('assets/behbod_v3.glb'),
    fetch('assets/match_clips.json').then(r => r.json()),
  ]).then(([gltf, extra]) => {
    // The library's slide (its bones' turns and its hips' path, never its bone lengths, so my legs stay mine) starts its
    // hips 12 cm under my standing height: lifted 10 cm it starts from my run, and the hold to the grass brings it down.
    for (const c of extra) for (const t of c.tracks) if (t.name === 'pelvis.position') for (let i = 0; i < t.values.length; i += 3) t.values[i + 2] += 0.1;
    return { gltf, extra: extra.map(c => THREE.AnimationClip.parse(c)) };
  });
  return source;
}

// The heads, as the house shows them with the hood down: no hoods on the pitch. The hood head is its whole black head
// with the glowing eyes.
const HEADS = {
  hood: ['V3_head_void_full'],
  visor: ['V3_head_helmet', 'V3_head_visor', 'V3_head_visor_face', 'V3_socket'],
  tv: ['V3_head_tv', 'V3_head_tv_neck', 'V3_head_tv_antennas'],
  emoji: ['V3_head_emoji', 'V3_socket'],
  mosaic: ['V3_head_toy', 'V3_head_toy_neck'],
};
const SHOES = ['upper', 'sole', 'midline', 'laces', 'collar', 'swoosh'].flatMap(s => [`V3_${s}_l`, `V3_${s}_r`]);
// Parts with a picture on them stay their own mesh.
const GLOW = new Set(['M_Eye_Glow', 'M_Visor_Face', 'M_TV_Screen', 'M_Emoji_Screen']);

// `kit`: { shirt, trim, shorts, socks, boots, ink, skin? }, `cut`: 'shorts' (shirt, shorts and socks to the knee) or
// 'long' (my hoodie and cargos as they are, in the kit's colours: the keeper's look).
function colourFor(name, kit, base) {
  const c = {
    M_Hoodie: kit.shirt, M_Hoodie_Rib: kit.trim, M_Pants: kit.shorts, M_Pants_Pocket: kit.shorts, M_Sock: kit.socks,
    M_Shoe: kit.boots, M_Sole: kit.sole || '#e9e9e4', M_Shoe_Accent: kit.trim, M_Lace: kit.boots === '#f2f2f2' ? '#1a1a1e' : '#f2f2f2',
    M_Kit_Number: kit.ink, M_Kit_Edge: kit.trim, M_Leg: kit.skin, M_Sock_Top: kit.trim,
  }[name];
  return c ? new THREE.Color(c) : base.clone();
}

// The bones' rest positions in the model, for building the legs below the shorts.
function bindPoints(skel) {
  const at = {};
  skel.bones.forEach((b, i) => { at[b.name] = new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().copy(skel.boneInverses[i]).invert()); });
  return at;
}

// A tube along the leg from `from` to `to` (bind positions), skinned to the thigh above the knee and the calf below.
function legTube(at, side, y0, y1, r0, r1, material, idx) {
  const hip = at[`thigh_${side}`], knee = at[`calf_${side}`], ankle = at[`foot_${side}`];
  const seg = 10, rings = 12, pos = [], nor = [], si = [], sw = [], ind = [];
  const point = y => {
    // Along hip to knee to ankle by height.
    if (y >= knee.y) { const t = (y - knee.y) / (hip.y - knee.y); return knee.clone().lerp(hip, t); }
    const t = (y - ankle.y) / (knee.y - ankle.y); return ankle.clone().lerp(knee, t);
  };
  for (let i = 0; i <= rings; i++) {
    const y = y0 + ((y1 - y0) * i) / rings, c = point(y), r = r0 + (r1 - r0) * (i / rings);
    // A calf bulge just below the knee.
    const bulge = 1 + 0.18 * Math.exp(-(((y - (knee.y - 0.12)) / 0.07) ** 2));
    const k = THREE.MathUtils.clamp((y - (knee.y - 0.04)) / 0.08, 0, 1);
    for (let j = 0; j <= seg; j++) {
      const a = (j / seg) * Math.PI * 2, nx = Math.cos(a), nz = Math.sin(a);
      const back = nz < 0 ? bulge : 1;
      pos.push(c.x + nx * r * back, c.y, c.z + nz * r * back); nor.push(nx, 0, nz);
      si.push(idx[`thigh_${side}`], idx[`calf_${side}`], 0, 0); sw.push(k, 1 - k, 0, 0);
    }
  }
  for (let i = 0; i < rings; i++) for (let j = 0; j < seg; j++) {
    const a = i * (seg + 1) + j, b = a + seg + 1;
    ind.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('skinIndex', new THREE.Float32BufferAttribute(si, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  g.setIndex(ind);
  g.userData.material = material;
  return g;
}

// The shorts: my cargos cut off above the knee, the cut edge gathered into a hem that hangs from the thigh.
function shorts(geo, at, idx) {
  const g = geo.clone(), p = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
  const cut = (at.calf_l.y + at.thigh_l.y) / 2 - 0.02;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    if (y >= cut) continue;
    const side = p.getX(i) > 0 ? 'l' : 'r', c = at[`thigh_${side}`].clone().lerp(at[`calf_${side}`], (at[`thigh_${side}`].y - cut) / (at[`thigh_${side}`].y - at[`calf_${side}`].y));
    // Gathered in to the leg a little and lifted to the hem.
    p.setXYZ(i, c.x + (p.getX(i) - c.x) * 1.04, cut, c.z + (p.getZ(i) - c.z) * 1.04);
    si.setXYZW(i, idx[`thigh_${side}`], 0, 0, 0); sw.setXYZW(i, 1, 0, 0, 0);
  }
  return { g, cut };
}

// One kit's body as a single geometry: the parts worn, each painted its colour, with glow where it lights up.
function buildBody(gltf, kit, cut) {
  const meshes = {}, out = [];
  gltf.scene.traverse(o => { if (o.isSkinnedMesh) { const n = o.parent?.isGroup && o.parent.name.startsWith('V3_') ? o.parent.name : o.name; (meshes[n] ||= []).push(o); } });
  const any = Object.values(meshes)[0][0], skel = any.skeleton, at = bindPoints(skel), idx = Object.fromEntries(skel.bones.map((b, i) => [b.name, i]));
  const names = ['V3_body', 'V3_hoodie', 'V3_pants', 'V3_sock_l', 'V3_sock_r', ...SHOES];
  if (cut === 'long') names.push('V3_cargo_l', 'V3_cargo_r', 'V3_flap_l', 'V3_flap_r');
  if (kit.num === 22) names.push('V3_kit_22');
  let hem = 0;
  for (const n of names) for (const mesh of meshes[n] || []) {
    let g = mesh.geometry;
    if (n === 'V3_pants' && cut === 'shorts') { const s = shorts(g, at, idx); g = s.g; hem = s.cut; }
    const take = new THREE.BufferGeometry(), count = g.attributes.position.count;
    for (const a of ['position', 'normal']) take.setAttribute(a, g.attributes[a]);
    // The file stores bone numbers and weights in small integers; one common type lets the parts merge, and the graphics card draws them at once (joints.js).
    const si = g.attributes.skinIndex, sw = g.attributes.skinWeight, idx32 = new Float32Array(count * 4), w32 = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) for (let c = 0; c < 4; c++) { idx32[i * 4 + c] = si.getComponent(i, c); w32[i * 4 + c] = sw.getComponent(i, c); }
    take.setAttribute('skinIndex', new THREE.Float32BufferAttribute(idx32, 4)); take.setAttribute('skinWeight', new THREE.Float32BufferAttribute(w32, 4));
    take.setIndex(g.index);
    const col = colourFor(mesh.material.name, kit, mesh.material.color), glow = GLOW.has(mesh.material.name) ? 1 : 0;
    const cs = new Float32Array(count * 3), gs = new Float32Array(count).fill(glow);
    for (let i = 0; i < count; i++) { cs[i * 3] = col.r; cs[i * 3 + 1] = col.g; cs[i * 3 + 2] = col.b; }
    take.setAttribute('color', new THREE.BufferAttribute(cs, 3));
    take.setAttribute('glow', new THREE.BufferAttribute(gs, 1));
    out.push(take);
  }
  if (cut === 'shorts') {
    // Bare knees and football socks to just under them, on the same two leg bones.
    const sockTop = at.calf_l.y - 0.07;
    for (const side of ['l', 'r']) {
      out.push(paint(legTube(at, side, 0.1, sockTop, 0.047, 0.062, 'M_Sock', idx), colourFor('M_Sock', kit)));
      out.push(paint(legTube(at, side, sockTop - 0.005, sockTop + 0.035, 0.064, 0.064, 'M_Sock_Top', idx), colourFor('M_Sock_Top', kit)));
      out.push(paint(legTube(at, side, sockTop + 0.03, hem + 0.03, 0.058, 0.07, 'M_Leg', idx), colourFor('M_Leg', kit)));
    }
  }
  const geo = mergeGeometries(out.map(g => { const c = g.toNonIndexed ? g : g; return c; }), false);
  geo.computeBoundingSphere();
  return { geo, skel };
}
function paint(g, col) {
  const n = g.attributes.position.count, cs = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { cs[i * 3] = col.r; cs[i * 3 + 1] = col.g; cs[i * 3 + 2] = col.b; }
  g.setAttribute('color', new THREE.BufferAttribute(cs, 3));
  g.setAttribute('glow', new THREE.BufferAttribute(new Float32Array(n), 1));
  return g;
}

// One material for every player: vertex colours, cloth-rough, with the glow parts lit from within.
function kitMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0 });
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float glow;\nvarying float vGlow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = glow;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vGlow;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vGlow * 2.2;');
  };
  m.customProgramCacheKey = () => 'kit-glow';
  return m;
}

// The numbers on the backs, from one sheet a match (one kept across matches holds on to every closed match's renderer).
function makeNumbers() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 256;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const mat = new THREE.MeshStandardMaterial({ map: tex, transparent: true, alphaTest: 0.4, roughness: 0.7, side: THREE.FrontSide, polygonOffset: true, polygonOffsetFactor: -2 });
  return { canvas: c, tex, mat, slots: new Map() };
}
function numberSlot(s, num, ink, edge) {
  const key = `${num}${ink}${edge}`;
  if (s.slots.has(key)) return s.slots.get(key);
  const i = s.slots.size, col = i % 8, row = Math.floor(i / 8), g = s.canvas.getContext('2d');
  g.save(); g.translate(col * 128 + 64, row * 128 + 70);
  g.font = '800 92px "JetBrains Mono", ui-monospace, monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineJoin = 'round'; g.lineWidth = 10; g.strokeStyle = edge; g.strokeText(String(num), 0, 0);
  g.fillStyle = ink; g.fillText(String(num), 0, 0); g.restore();
  s.tex.needsUpdate = true;
  const slot = [col / 8, 1 - (row + 1) / 2];
  s.slots.set(key, slot);
  return slot;
}

// Poses keyed on the skeleton, as turns in the body's own frame (degrees: x leans or swings forward and back, y turns,
// z tilts sideways), applied over a base pose and turned into clips the mixer plays like any other.
const D = THREE.MathUtils.DEG2RAD;
function poseClip(name, rig, base, keys) {
  const { bones, root } = rig, tracks = new Map(), times = keys.map(k => k.t);
  const qO = new THREE.Quaternion(), qP = new THREE.Quaternion(), e = new THREE.Euler();
  const hips = bones.pelvis, hipsRest = base.pelvisPos.clone();
  for (const key of keys) {
    for (const b of Object.values(bones)) b.quaternion.copy(base.q[b.name]);
    hips.position.copy(hipsRest);
    root.updateMatrixWorld(true);
    const rootInv = new THREE.Quaternion().copy(root.getWorldQuaternion(new THREE.Quaternion())).invert();
    for (const b of rig.order) {
      const turn = key.b[b.name];
      if (!turn) continue;
      b.parent.getWorldQuaternion(qP).premultiply(rootInv);
      qO.setFromEuler(e.set(turn[0] * D, (turn[1] || 0) * D, (turn[2] || 0) * D, 'YXZ'));
      // Turn the bone about the body's axes: local = parent^-1 * turn * parent * local.
      b.quaternion.premultiply(qP.clone().invert().multiply(qO).multiply(qP));
      b.updateMatrixWorld(true);
    }
    // Hips moved in the body's frame (metres, at full size), carried into the bone's parent frame.
    const moveHips = v3 => {
      const v = v3.clone().divideScalar(HEIGHT), pInv = new THREE.Quaternion(); hips.parent.getWorldQuaternion(pInv).premultiply(rootInv).invert();
      hips.position.add(v.applyQuaternion(pInv).divide(hips.parent.getWorldScale(new THREE.Vector3()).divideScalar(root.getWorldScale(new THREE.Vector3()).x)));
      root.updateMatrixWorld(true);
    };
    if (key.hips) moveHips(new THREE.Vector3(...key.hips));
    // A key that stands (not a jump, a flight or a body on the grass) stands on its lowest foot: its heel or toes put
    // back at the height they have in my idle, so the moves never sink or hop between their keys.
    if (key.stand !== false) {
      root.updateMatrixWorld(true);
      let low = Infinity;
      for (const [n, rest] of base.feet) low = Math.min(low, bones[n].getWorldPosition(new THREE.Vector3()).y / root.scale.y - rest);
      moveHips(new THREE.Vector3(0, -low * HEIGHT, 0));
    }
    for (const b of Object.values(bones)) {
      if (!tracks.has(b.name)) tracks.set(b.name, []);
      tracks.get(b.name).push(...b.quaternion.toArray());
    }
    if (!tracks.has('pelvis.position')) tracks.set('pelvis.position', []);
    tracks.get('pelvis.position').push(...hips.position.toArray());
  }
  const out = [];
  for (const [n, v] of tracks) {
    if (n === 'pelvis.position') { out.push(new THREE.VectorKeyframeTrack('pelvis.position', times, v)); continue; }
    // Every bone gets a track, moving or not: a bone left out would be filled from the bind pose (arms out in a T)
    // while the move plays at full weight.
    out.push(new THREE.QuaternionKeyframeTrack(`${n}.quaternion`, times, v));
  }
  for (const b of Object.values(bones)) b.quaternion.copy(base.q[b.name]);
  hips.position.copy(hipsRest);
  return new THREE.AnimationClip(name, times[times.length - 1], out);
}

// The keyed moves. Right-footed. +x swings a leg or an arm back (and bends a knee), -x forward; z tilts toward the
// player's left. Times in seconds, matching the actions' contact moments in pure/football.js.
// A move for the other side: each bone's turn on its twin, turned the other way.
const mirror = keys => keys.map(k => ({ t: k.t, stand: k.stand, hips: k.hips && [-k.hips[0], k.hips[1], k.hips[2]], b: Object.fromEntries(Object.entries(k.b).map(([n, v]) => {
  const other = n.endsWith('_l') ? n.slice(0, -2) + '_r' : n.endsWith('_r') ? n.slice(0, -2) + '_l' : n;
  return [other, [v[0], -(v[1] || 0), -(v[2] || 0)]];
})) }));
// The wrist bent back as the card or the flag goes up, so what sticks out of the fist above the thumb points up; and
// forward as the flag points out level, so it carries on along the arm.
const CARD_WRIST = -60, FLAG_WRIST = -60, FLAG_LEVEL = 70;
const READY = { thigh_l: [-28, 6], thigh_r: [-28, -6], calf_l: [52], calf_r: [52], foot_l: [-22], foot_r: [-22], spine_01: [18], spine_02: [8], upperarm_l: [-40, 0, 28], upperarm_r: [-40, 0, -28], lowerarm_l: [-38], lowerarm_r: [-38], hips: [0, -0.13, 0] };
const MOVES = {
  Pass: [
    { t: 0, b: {} },
    { t: 0.12, b: { thigh_r: [24, 0, 4], calf_r: [48], pelvis: [0, 14], spine_01: [6], upperarm_l: [-10, 0, 40], upperarm_r: [10, 0, -30], thigh_l: [-8], calf_l: [14] }, hips: [0, -0.04, 0] },
    { t: 0.17, b: { thigh_r: [-14, -42, 10], calf_r: [12], foot_r: [-6, -20], pelvis: [0, -18], spine_01: [8], upperarm_l: [-12, 0, 44], upperarm_r: [6, 0, -36], thigh_l: [-10], calf_l: [18] }, hips: [0, -0.05, 0] },
    { t: 0.28, b: { thigh_r: [-34, -36, 14], calf_r: [8], foot_r: [-4, -18], pelvis: [0, -22], spine_01: [4], upperarm_l: [-8, 0, 36], upperarm_r: [4, 0, -30] }, hips: [0, -0.03, 0] },
    { t: 0.42, b: {} },
  ],
  Shoot: [
    { t: 0, b: {} },
    { t: 0.14, b: { thigh_r: [38, 0, 6], calf_r: [100], foot_r: [30], pelvis: [0, 20], spine_01: [-4, 8], spine_02: [-4], upperarm_l: [-30, 0, 62], lowerarm_l: [-20], upperarm_r: [30, 0, -44], thigh_l: [-14], calf_l: [24], foot_l: [-10] }, hips: [0, -0.06, 0] },
    { t: 0.22, b: { thigh_r: [2, -2], calf_r: [74], foot_r: [26], pelvis: [0, 4], spine_01: [6, 4], spine_02: [2], upperarm_l: [-26, 0, 60], lowerarm_l: [-10], upperarm_r: [10, 0, -48], thigh_l: [-14], calf_l: [26], foot_l: [-12] }, hips: [0, -0.08, 0] },
    { t: 0.3, b: { thigh_r: [-36, -4], calf_r: [34], foot_r: [32], pelvis: [0, -14], spine_01: [12], spine_02: [6], upperarm_l: [-20, 0, 58], upperarm_r: [-10, 0, -50], thigh_l: [-12], calf_l: [26], foot_l: [-14] }, hips: [0, -0.09, 0] },
    { t: 0.42, b: { thigh_r: [-78, -6], calf_r: [8], foot_r: [30], pelvis: [0, -20], spine_01: [-6], spine_02: [-6], upperarm_l: [-10, 0, 46], upperarm_r: [-30, 0, -44], thigh_l: [-6], calf_l: [14], foot_l: [10] }, hips: [0, 0.02, 0] },
    { t: 0.62, b: {} },
  ],
  Cross: [
    { t: 0, b: {} },
    { t: 0.14, b: { thigh_r: [34, 10, 0], calf_r: [92], foot_r: [26], pelvis: [0, 28], spine_01: [-8, 10, -8], upperarm_l: [-20, 0, 70], upperarm_r: [30, 0, -50], thigh_l: [-12], calf_l: [24] }, hips: [0, -0.06, 0] },
    { t: 0.21, b: { thigh_r: [0, -12, 6], calf_r: [70], foot_r: [26, -8], pelvis: [0, 12], spine_01: [-10, 6, -10], upperarm_l: [-14, 0, 76], upperarm_r: [14, 0, -54], thigh_l: [-11], calf_l: [26] }, hips: [0, -0.07, 0] },
    { t: 0.27, b: { thigh_r: [-34, -26, 14], calf_r: [34], foot_r: [30, -16], pelvis: [0, -6], spine_01: [-14, 0, -12], upperarm_l: [-10, 0, 80], upperarm_r: [0, 0, -56], thigh_l: [-10], calf_l: [28] }, hips: [0, -0.08, 0] },
    { t: 0.42, b: { thigh_r: [-66, -30, 30], calf_r: [12], foot_r: [26, -16], pelvis: [0, -30], spine_01: [-16, -8, -14], upperarm_l: [-6, 0, 74], upperarm_r: [-20, 0, -50] }, hips: [0, -0.02, 0] },
    { t: 0.6, b: {} },
  ],
  Tackle: [
    { t: 0, b: {} },
    { t: 0.2, b: { thigh_r: [-58, -18, 8], calf_r: [6], foot_r: [-24, -20], thigh_l: [26], calf_l: [70], foot_l: [10], spine_01: [26], spine_02: [10], upperarm_l: [-30, 0, 50], upperarm_r: [10, 0, -40], pelvis: [0, -10] }, hips: [0, -0.24, 0.12] },
    { t: 0.32, b: { thigh_r: [-50, -10], calf_r: [10], foot_r: [-16], thigh_l: [22], calf_l: [64], spine_01: [22], upperarm_l: [-26, 0, 46], upperarm_r: [6, 0, -36] }, hips: [0, -0.2, 0.08] },
    { t: 0.48, b: {} },
  ],
  Header: [
    { t: 0, b: {} },
    { t: 0.08, stand: false, b: { thigh_l: [-34], thigh_r: [-20], calf_l: [70], calf_r: [60], spine_01: [-22], spine_02: [-12], neck_01: [-14], upperarm_l: [-40, 0, 40], upperarm_r: [-40, 0, -40], lowerarm_l: [-40], lowerarm_r: [-40] }, hips: [0, 0.22, 0] },
    { t: 0.16, stand: false, b: { thigh_l: [-20], thigh_r: [-10], calf_l: [50], calf_r: [40], spine_01: [24], spine_02: [12], neck_01: [18], upperarm_l: [-10, 0, 50], upperarm_r: [-10, 0, -50] }, hips: [0, 0.3, 0] },
    { t: 0.34, b: { thigh_l: [-10], calf_l: [20], spine_01: [10], upperarm_l: [0, 0, 30], upperarm_r: [0, 0, -30] }, hips: [0, 0.04, 0] },
    { t: 0.5, b: {} },
  ],
  Throw: [
    { t: 0, b: { upperarm_l: [-50, 0, 10], upperarm_r: [-50, 0, -10], lowerarm_l: [-60], lowerarm_r: [-60] } },
    { t: 0.25, b: { upperarm_r: [30, 0, -70], lowerarm_r: [-70], upperarm_l: [-80, 0, 10], lowerarm_l: [-10], thigh_l: [-28], calf_l: [14], thigh_r: [16], calf_r: [20], spine_01: [-14, 26], pelvis: [0, 20] }, hips: [0, -0.06, 0] },
    { t: 0.45, b: { upperarm_r: [-150, 0, -26], lowerarm_r: [-12], upperarm_l: [-30, 0, 30], thigh_l: [-30], calf_l: [20], thigh_r: [20], calf_r: [30], spine_01: [18, -10], pelvis: [0, -14] }, hips: [0, -0.1, 0.06] },
    { t: 0.65, b: { upperarm_r: [-80, 0, -10], lowerarm_r: [-10], upperarm_l: [-10, 0, 30], thigh_l: [-20], calf_l: [20], thigh_r: [10], calf_r: [40], spine_01: [26, -14] }, hips: [0, -0.08, 0.04] },
    { t: 0.9, b: {} },
  ],
  // Fouled: a stumble forward, down on the knees with the hands out to the grass, a moment there, then up again.
  Fall: [
    { t: 0, b: {} },
    { t: 0.18, b: { spine_01: [22], spine_02: [8], thigh_l: [-34], calf_l: [40], thigh_r: [18], calf_r: [34], upperarm_l: [-60, 0, 36], upperarm_r: [-60, 0, -36], lowerarm_l: [-20], lowerarm_r: [-20] }, hips: [0, -0.08, 0.06] },
    { t: 0.38, stand: false, b: { spine_01: [32], spine_02: [12], neck_01: [-12], thigh_l: [-22], thigh_r: [-12], calf_l: [76], calf_r: [72], foot_l: [16], foot_r: [16], upperarm_l: [-70, 0, 26], upperarm_r: [-70, 0, -26], lowerarm_l: [-14], lowerarm_r: [-14] }, hips: [0, -0.085, 0.08] },
    { t: 0.58, stand: false, b: { spine_01: [40], spine_02: [14], neck_01: [-20], thigh_l: [-6], thigh_r: [-6], calf_l: [104], calf_r: [104], foot_l: [30], foot_r: [30], upperarm_l: [-74, 0, 18], upperarm_r: [-74, 0, -18], lowerarm_l: [-8], lowerarm_r: [-8] }, hips: [0, -0.4, 0.08] },
    { t: 0.82, stand: false, b: { spine_01: [36], spine_02: [12], neck_01: [-14], thigh_l: [-8], thigh_r: [-8], calf_l: [104], calf_r: [104], foot_l: [30], foot_r: [30], upperarm_l: [-70, 0, 18], upperarm_r: [-70, 0, -18], lowerarm_l: [-10], lowerarm_r: [-10] }, hips: [0, -0.39, 0.06] },
    { t: 0.94, stand: false, b: { spine_01: [30], spine_02: [8], thigh_l: [-40], calf_l: [90], thigh_r: [-4], calf_r: [100], foot_r: [26], upperarm_l: [-40, 0, 20], upperarm_r: [-40, 0, -20] }, hips: [0, -0.21, 0.05] },
    { t: 1.06, b: { spine_01: [26], thigh_l: [-50], calf_l: [70], thigh_r: [10], calf_r: [40], upperarm_l: [-30, 0, 20], upperarm_r: [-30, 0, -20] }, hips: [0, -0.18, 0.04] },
    { t: 1.2, b: {} },
  ],
  // The scorer's celebration: arms thrown up, a bounce in the knees, the fists pumped, on the grass throughout.
  Cheer: [
    { t: 0, b: {} },
    { t: 0.25, b: { upperarm_l: [-30, 0, 150], upperarm_r: [-30, 0, -150], lowerarm_l: [-20], lowerarm_r: [-20], spine_01: [-12], spine_02: [-6], thigh_l: [-18], thigh_r: [-18], calf_l: [34], calf_r: [34], foot_l: [-14], foot_r: [-14], neck_01: [-14] } },
    { t: 0.5, b: { upperarm_l: [-20, 0, 160], upperarm_r: [-20, 0, -160], lowerarm_l: [-50], lowerarm_r: [-50], spine_01: [-16], spine_02: [-8], neck_01: [-18] } },
    { t: 0.75, b: { upperarm_l: [-30, 0, 150], upperarm_r: [-30, 0, -150], lowerarm_l: [-20], lowerarm_r: [-20], spine_01: [-10], thigh_l: [-18], thigh_r: [-18], calf_l: [34], calf_r: [34], foot_l: [-14], foot_r: [-14], neck_01: [-12] } },
    { t: 1.0, b: { upperarm_l: [-20, 0, 160], upperarm_r: [-20, 0, -160], lowerarm_l: [-50], lowerarm_r: [-50], spine_01: [-16], spine_02: [-8], neck_01: [-18] } },
    { t: 1.3, b: { upperarm_l: [-40, 0, 120], upperarm_r: [-60, 0, -20], lowerarm_l: [-70], lowerarm_r: [-20], spine_01: [-6] } },
    { t: 1.8, b: {} },
  ],
  Ready: [{ t: 0, b: READY, hips: READY.hips }, { t: 1, b: { ...READY, spine_01: [20] }, hips: [0, -0.14, 0] }, { t: 2, b: READY, hips: READY.hips }],
  // Booked: arms out, palms up, the protest.
  Booked: [
    { t: 0, b: {} },
    { t: 0.22, b: { upperarm_l: [-40, 0, 50], upperarm_r: [-40, 0, -50], lowerarm_l: [-45], lowerarm_r: [-45], spine_01: [-6], neck_01: [-8] } },
    { t: 0.8, b: { upperarm_l: [-46, 0, 44], upperarm_r: [-46, 0, -44], lowerarm_l: [-55], lowerarm_r: [-55], spine_01: [-4], neck_01: [-4] } },
    { t: 1.1, b: {} },
  ],
  // A teammate's word with the referee: a hand on the hip, the other arm out to him, palm up, twice.
  Protest: [
    { t: 0, b: {} },
    { t: 0.3, b: { upperarm_r: [-50, 0, -22], lowerarm_r: [-40], upperarm_l: [14, 0, 34], lowerarm_l: [-96], spine_01: [4], neck_01: [-6] } },
    { t: 0.62, b: { upperarm_r: [-34, 0, -30], lowerarm_r: [-58], upperarm_l: [14, 0, 34], lowerarm_l: [-96], spine_01: [2], neck_01: [-2] } },
    { t: 0.95, b: { upperarm_r: [-54, 0, -20], lowerarm_r: [-36], upperarm_l: [14, 0, 34], lowerarm_l: [-96], spine_01: [5], neck_01: [-7] } },
    { t: 1.3, b: { upperarm_r: [-30, 0, -24], lowerarm_r: [-50], upperarm_l: [12, 0, 30], lowerarm_l: [-90], spine_01: [2] } },
    { t: 1.6, b: {} },
  ],
  // The referee: the whistle to his mouth; advantage, both arms swept forward; the card held up high to the player.
  Whistle: [
    { t: 0, b: {} },
    { t: 0.15, b: { upperarm_r: [-100, 0, 12], lowerarm_r: [-62, 0, -85], neck_01: [6] } },
    { t: 0.6, b: { upperarm_r: [-100, 0, 12], lowerarm_r: [-62, 0, -85], neck_01: [6] } },
    { t: 0.9, b: {} },
  ],
  Advantage: [
    { t: 0, b: {} },
    { t: 0.25, b: { upperarm_l: [-108, 0, 2], upperarm_r: [-108, 0, -2], lowerarm_l: [8], lowerarm_r: [8], spine_01: [4] } },
    { t: 0.8, b: { upperarm_l: [-104, 0, 6], upperarm_r: [-104, 0, -6], lowerarm_l: [8], lowerarm_r: [8], spine_01: [4] } },
    { t: 1.1, b: {} },
  ],
  // The card: the hand to his back pocket, the card out, up high beside his head to the player, held, and back.
  Card: [
    { t: 0, b: {} },
    { t: 0.28, b: { upperarm_r: [36, 0, -16], lowerarm_r: [-44], spine_01: [0, -8] } },
    { t: 0.6, b: { upperarm_r: [-24, 0, -146], lowerarm_r: [-8], hand_r: [CARD_WRIST], upperarm_l: [-8, 0, 14], spine_01: [-4] } },
    { t: 1.3, b: { upperarm_r: [-24, 0, -146], lowerarm_r: [-8], hand_r: [CARD_WRIST], upperarm_l: [-8, 0, 14], spine_01: [-4] } },
    { t: 1.55, b: { upperarm_r: [36, 0, -16], lowerarm_r: [-44], spine_01: [0, -8] } },
    { t: 1.8, b: {} },
  ],
  // A kick watched, glad: the right fist pumped twice, the left arm out for balance.
  Fist: [
    { t: 0, b: {} },
    { t: 0.22, b: { upperarm_r: [-30, 0, -30], lowerarm_r: [-110], upperarm_l: [-10, 0, 26], spine_01: [8], neck_01: [-6] } },
    { t: 0.42, b: { upperarm_r: [-10, 0, -26], lowerarm_r: [-130], upperarm_l: [-8, 0, 24], spine_01: [12], neck_01: [-10] }, hips: [0, -0.04, 0] },
    { t: 0.66, b: { upperarm_r: [-34, 0, -30], lowerarm_r: [-104], upperarm_l: [-10, 0, 26], spine_01: [6], neck_01: [-6] } },
    { t: 0.88, b: { upperarm_r: [-8, 0, -26], lowerarm_r: [-130], upperarm_l: [-8, 0, 24], spine_01: [12], neck_01: [-10] }, hips: [0, -0.04, 0] },
    { t: 1.4, b: {} },
  ],
  // Applause: the hands meeting in front of the chest, four times.
  Clap: [
    { t: 0, b: {} },
    ...[0.25, 0.55, 0.85, 1.15].flatMap(t => [
      { t, b: { upperarm_l: [-44, 0, 14], upperarm_r: [-44, 0, -14], lowerarm_l: [-62, -34], lowerarm_r: [-62, 34], neck_01: [-4] } },
      { t: t + 0.13, b: { upperarm_l: [-44, 0, 24], upperarm_r: [-44, 0, -24], lowerarm_l: [-62, -20], lowerarm_r: [-62, 20], neck_01: [-4] } },
    ]),
    { t: 1.6, b: {} },
  ],
  // Hands to the hips, head dropping, a slow breath out.
  Hips: [
    { t: 0, b: {} },
    { t: 0.35, b: { upperarm_l: [16, 0, 36], upperarm_r: [16, 0, -36], lowerarm_l: [-98], lowerarm_r: [-98], spine_01: [10], neck_01: [20] } },
    { t: 1.6, b: { upperarm_l: [16, 0, 36], upperarm_r: [16, 0, -36], lowerarm_l: [-98], lowerarm_r: [-98], spine_01: [14], neck_01: [26] } },
    { t: 2.2, b: {} },
  ],
  // Hands on the head, fingers laced on top, the head back: so near.
  Hands: [
    { t: 0, b: {} },
    { t: 0.35, b: { upperarm_l: [-60, 0, 120], upperarm_r: [-60, 0, -120], lowerarm_l: [-128], lowerarm_r: [-128], spine_01: [-6], neck_01: [-10] } },
    { t: 1.5, b: { upperarm_l: [-60, 0, 118], upperarm_r: [-60, 0, -118], lowerarm_l: [-128], lowerarm_r: [-128], spine_01: [-2], neck_01: [-4] } },
    { t: 2, b: {} },
  ],
  // Won: the right arm up waving to the fans, side to side, the left hand on the hip.
  Wave: [
    { t: 0, b: {} },
    { t: 0.3, b: { upperarm_r: [-22, 0, -150], lowerarm_r: [-18], upperarm_l: [14, 0, 34], lowerarm_l: [-96], neck_01: [-12] } },
    { t: 0.6, b: { upperarm_r: [-22, 0, -132], lowerarm_r: [-30], upperarm_l: [14, 0, 34], lowerarm_l: [-96], neck_01: [-12] } },
    { t: 0.9, b: { upperarm_r: [-22, 0, -152], lowerarm_r: [-14], upperarm_l: [14, 0, 34], lowerarm_l: [-96], neck_01: [-12] } },
    { t: 1.2, b: { upperarm_r: [-22, 0, -132], lowerarm_r: [-30], upperarm_l: [14, 0, 34], lowerarm_l: [-96], neck_01: [-12] } },
    { t: 1.8, b: {} },
  ],
  // Lost: down onto the knees, sitting back on the heels, hands on the thighs, head down; a while there, then up.
  Kneel: [
    { t: 0, b: {} },
    { t: 0.35, stand: false, b: { spine_01: [26], spine_02: [8], neck_01: [-6], thigh_l: [-22], thigh_r: [-12], calf_l: [76], calf_r: [72], foot_l: [16], foot_r: [16], upperarm_l: [-30, 0, 18], upperarm_r: [-30, 0, -18], lowerarm_l: [-30], lowerarm_r: [-30] }, hips: [0, -0.1, 0.06] },
    { t: 0.7, stand: false, b: { spine_01: [30], spine_02: [10], neck_01: [28], thigh_l: [-8], thigh_r: [-8], calf_l: [104], calf_r: [104], foot_l: [30], foot_r: [30], upperarm_l: [-26, 0, 14], upperarm_r: [-26, 0, -14], lowerarm_l: [-36], lowerarm_r: [-36] }, hips: [0, -0.39, 0.06] },
    { t: 2.5, stand: false, b: { spine_01: [32], spine_02: [10], neck_01: [32], thigh_l: [-8], thigh_r: [-8], calf_l: [104], calf_r: [104], foot_l: [30], foot_r: [30], upperarm_l: [-26, 0, 14], upperarm_r: [-26, 0, -14], lowerarm_l: [-36], lowerarm_r: [-36] }, hips: [0, -0.39, 0.06] },
    { t: 2.85, stand: false, b: { spine_01: [30], spine_02: [8], thigh_l: [-40], calf_l: [90], thigh_r: [-4], calf_r: [100], foot_r: [26], upperarm_l: [-30, 0, 20], upperarm_r: [-30, 0, -20] }, hips: [0, -0.21, 0.05] },
    { t: 3.2, b: {} },
  ],
  // A shootout lost: bent over, hands on the knees, head down.
  Dejected: [
    { t: 0, b: {} },
    { t: 0.5, b: { spine_01: [34], spine_02: [12], neck_01: [22], thigh_l: [-26], thigh_r: [-26], calf_l: [38], calf_r: [38], upperarm_l: [-50, 0, 12], upperarm_r: [-50, 0, -12], lowerarm_l: [-8], lowerarm_r: [-8] }, hips: [0, -0.07, -0.06] },
    { t: 3, b: { spine_01: [36], spine_02: [12], neck_01: [24], thigh_l: [-26], thigh_r: [-26], calf_l: [38], calf_r: [38], upperarm_l: [-52, 0, 12], upperarm_r: [-52, 0, -12], lowerarm_l: [-8], lowerarm_r: [-8] }, hips: [0, -0.07, -0.06] },
    { t: 3.5, b: {} },
  ],
  // The assistant: the flag up, the arm straight beside his head (never over it), held, then out level to the pitch,
  // then down. This is the right hand's; the left's is it mirrored.
  Flag_R: [
    { t: 0, b: {} },
    { t: 0.25, b: { upperarm_r: [-14, 0, -148], lowerarm_r: [-4], hand_r: [FLAG_WRIST] } },
    { t: 1.3, b: { upperarm_r: [-14, 0, -148], lowerarm_r: [-4], hand_r: [FLAG_WRIST] } },
    { t: 1.6, b: { upperarm_r: [-86, 0, -8], lowerarm_r: [-4], hand_r: [FLAG_LEVEL] } },
    { t: 2.3, b: { upperarm_r: [-86, 0, -8], lowerarm_r: [-4], hand_r: [FLAG_LEVEL] } },
    { t: 2.6, b: {} },
  ],
  // The flag passed across to the other hand, in front of him at the waist.
  Swap: [
    { t: 0, b: {} },
    { t: 0.32, b: { upperarm_l: [-40, 0, -12], upperarm_r: [-40, 0, 12], lowerarm_l: [-50], lowerarm_r: [-50] } },
    { t: 0.38, b: { upperarm_l: [-40, 0, -12], upperarm_r: [-40, 0, 12], lowerarm_l: [-50], lowerarm_r: [-50] } },
    { t: 0.7, b: {} },
  ],
};
MOVES.Flag_L = mirror(MOVES.Flag_R);
// The referee's arm out level the way a ball out of play goes, held, and down. This is the right arm's; the left's is it
// mirrored.
MOVES.Point_R = [
  { t: 0, b: {} },
  { t: 0.3, b: { upperarm_r: [-24, 0, -74], lowerarm_r: [-6], spine_01: [2] } },
  { t: 1.15, b: { upperarm_r: [-24, 0, -74], lowerarm_r: [-6], spine_01: [2] } },
  { t: 1.5, b: {} },
];
MOVES.Point_L = mirror(MOVES.Point_R);
// The dive to the keeper's left (z+): pushed off, stretched out with the hands to the ball (the top arm swung forward
// and up past the face, never through the head or across the chest), down on the side, then up again. `lift` is how
// high it flies (DIVE_LIFTS): 0 skims the grass, 0.5 flies flat at the waist, 1 flies slanted up at the top corner.
// The right side is the same mirrored, its legs lying 12 degrees flatter and its leading arm raised 10 degrees more and
// turned 22 forward: my idle stands a little off square, and mirrored as it is the legs prop the hips up off the grass
// and the arm lies back by the head.
function diveKeys(lift, right = false) {
  const legs = right ? -12 : 0, lead = right ? 10 : 0, turn = right ? -22 : 0, mix = (a, b) => a + (b - a) * lift;
  const fly = { t: mix(0.28, 0.36), roll: mix(-88, -42), spine: mix(-4, -10), hips: [0.38, mix(-0.52, 0.46), 0], lead: [-36, 0, mix(166, 186)], fore: [-6, 0, mix(-16, 0)] };
  return [
    { t: 0, b: READY, hips: READY.hips },
    { t: 0.12, stand: false, b: { ...READY, pelvis: [0, 0, -18], thigh_r: [-10, 0, 10], calf_r: [40], spine_01: [10, 0, -8] }, hips: [0.08, -0.2, 0] },
    { t: fly.t, stand: false, b: { pelvis: [0, 0, fly.roll], spine_01: [0, 0, fly.spine], thigh_l: [-6, 0, 4], thigh_r: [-4, 0, -6], calf_l: [8], calf_r: [24], upperarm_l: fly.lead, upperarm_r: [-150, 0, 25], lowerarm_l: fly.fore, lowerarm_r: [-10], neck_01: [0, 0, -10] }, hips: fly.hips },
    { t: 0.62, stand: false, b: { pelvis: [0, 0, -90], spine_01: [0, 0, -4], thigh_l: [-14, 0, legs], thigh_r: [-24, 0, legs], calf_l: [20], calf_r: [40], foot_l: [-30], foot_r: [-30], upperarm_l: [-48, turn, 174 + lead], upperarm_r: [-168, 0, 35], lowerarm_l: [-12, 0, -12], lowerarm_r: [-15] }, hips: [0.4, -0.7, 0] },
    { t: 0.95, stand: false, b: { pelvis: [0, 0, -86], spine_01: [0, 0, -4], thigh_l: [-30, 0, legs], thigh_r: [-40, 0, legs], calf_l: [50], calf_r: [70], foot_l: [-26], foot_r: [-26], upperarm_l: [-42, turn, 172 + lead], upperarm_r: [-70, 0, 25], lowerarm_l: [-12, 0, -12], lowerarm_r: [-30] }, hips: [0.4, -0.72, 0] },
    { t: 1.08, stand: false, b: { pelvis: [0, 0, -62], spine_01: [10, 0, -6], thigh_l: [-50, 0, legs], thigh_r: [-30, 0, legs], calf_l: [90], calf_r: [100], upperarm_l: [-40, 0, 70], upperarm_r: [-60, 0, 10], lowerarm_r: [-50] }, hips: [0.3, -0.62, 0] },
    { t: 1.2, stand: false, b: { pelvis: [0, 0, -30], thigh_l: [-70, 0, legs / 2], thigh_r: [10, 0, legs / 2], calf_l: [100], calf_r: [110], spine_01: [30], upperarm_l: [-30, 0, 40], upperarm_r: [-30, 0, -20] }, hips: [0.2, -0.5, 0] },
    { t: 1.5, b: READY, hips: READY.hips },
  ];
}

// The faces on the screen heads, drawn as the house draws mine: the TV's eyes that blink and its mouth on a dark
// screen with scan lines, the emoji's yellow smile. One picture per head and colour, shared by everyone wearing it,
// redrawn a few times a second. The model's screens read their picture the glTF way up (flipY off), or the face shows
// upside down.
function makeFaces() {
  const made = new Map();
  function draw(f, now) {
    const g = f.g, blink = ((now + f.phase) % 4200) < 140, beat = Math.floor((now + f.phase) / 2600) % 4;
    if (f.kind === 'tv') {
      g.fillStyle = f.dark; g.fillRect(0, 0, 256, 256); g.fillStyle = f.colour;
      const eh = blink ? 4 : 34;
      g.fillRect(70, 96 - eh / 2, 26, eh); g.fillRect(160, 96 - eh / 2, 26, eh);
      if (beat === 2) g.fillRect(84, 168, 88, 12); else { g.fillRect(74, 156, 16, 12); g.fillRect(90, 168, 76, 12); g.fillRect(166, 156, 16, 12); }
      g.fillStyle = 'rgba(0,0,0,.28)'; for (let y = 0; y < 256; y += 4) g.fillRect(0, y, 256, 2);
    } else {
      g.fillStyle = '#0d1117'; g.fillRect(0, 0, 256, 256);
      g.strokeStyle = f.colour; g.fillStyle = f.colour; g.lineWidth = 16; g.lineCap = 'round'; g.beginPath();
      if (f.mood === 'whistle') {
        // Blowing: eyes squeezed shut, cheeks out round the whistle.
        g.moveTo(70, 104); g.quadraticCurveTo(89, 120, 108, 104); g.moveTo(148, 104); g.quadraticCurveTo(167, 120, 186, 104); g.stroke();
        g.beginPath(); g.arc(128, 172, 16, 0, Math.PI * 2); g.stroke();
      } else if (f.mood === 'stern') {
        // A card: brows down to the middle, a flat mouth.
        g.moveTo(66, 84); g.lineTo(108, 98); g.moveTo(190, 84); g.lineTo(148, 98);
        g.moveTo(82, 122); g.lineTo(100, 122); g.moveTo(156, 122); g.lineTo(174, 122);
        g.moveTo(92, 172); g.lineTo(164, 172); g.stroke();
      } else if (f.mood === 'sharp') {
        // The flag up: wide eyes on the play, mouth set.
        g.stroke(); g.beginPath(); g.arc(89, 108, 15, 0, Math.PI * 2); g.arc(167, 108, 15, 0, Math.PI * 2); g.fill();
        g.beginPath(); g.moveTo(100, 172); g.lineTo(156, 172); g.stroke();
      } else {
        if (beat === 1) { g.moveTo(70, 104); g.lineTo(108, 104); } else { g.moveTo(70, 112); g.quadraticCurveTo(89, 84, 108, 112); }
        if (blink) { g.moveTo(148, 104); g.lineTo(186, 104); } else { g.moveTo(148, 112); g.quadraticCurveTo(167, 84, 186, 112); }
        g.moveTo(80, 160); g.quadraticCurveTo(128, beat === 3 ? 176 : 206, 176, 160); g.stroke();
      }
    }
    f.tex.needsUpdate = true;
  }
  return {
    // The screen material for a head: 'tv' or 'emoji', in a colour (the house's teal, or a side's own); `own` gives one
    // wearer a face of his own, whose look (`mood`) he sets.
    material(kind, colour, own = '') {
      const key = kind + colour + own;
      if (!made.has(key)) {
        const c = document.createElement('canvas'); c.width = c.height = 256;
        const tex = new THREE.CanvasTexture(c); tex.flipY = false; tex.colorSpace = THREE.SRGBColorSpace;
        const f = { kind, colour, mood: '', dark: kind === 'tv' ? '#061214' : '#0d1117', g: c.getContext('2d'), tex, last: -1, phase: made.size * 1700,
          mat: new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 1.4, roughness: 0.15, side: THREE.DoubleSide }) };
        f.mat.name = 'M_Screen_' + key;
        f.mat.userData.face = f;
        draw(f, 0); made.set(key, f);
      }
      return made.get(key).mat;
    },
    tick(now) { for (const f of made.values()) { const frame = Math.floor(now / 120); if (frame !== f.last) { f.last = frame; draw(f, now); } } },
  };
}

// Points to find the lowest part of a body from: one vertex in every 4 cm cube of it (1.5 cm round the soles, where
// the shoe meets the grass), so a pose on its back, its side or its toes is found to within a few millimetres.
function contactSamples(geo) {
  if (geo.userData.samples) return geo.userData.samples;
  const p = geo.attributes.position, cells = new Map();
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), size = y < 0.07 ? 0.015 : 0.04;
    const key = `${Math.floor(p.getX(i) / size)},${Math.floor(y / size)},${Math.floor(p.getZ(i) / size)},${size}`;
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(i);
  }
  // One vertex stands for each cell; the cell's others are kept to look at when it is near the lowest.
  const lists = [...cells.values()], reps = Uint32Array.from(lists.map(l => l[0])), start = new Uint32Array(lists.length + 1), all = new Uint32Array(p.count);
  let o = 0;
  lists.forEach((l, k) => { start[k] = o; for (const i of l) all[o++] = i; });
  start[lists.length] = o;
  return (geo.userData.samples = { reps, start, all });
}
const _v = new THREE.Vector3();
// A skinned mesh's vertices in bind space with their four bone weights and matrix offsets, read once for its geometry
// and bind matrix (shared by every player sharing those), so finding its lowest point each frame is plain arithmetic on
// arrays: the same numbers three.js reads, so the same heights. One player's meshes never share one: `hs` and the
// groups' floors are worked out afresh for each player.
function skinOf(mesh) {
  const g = mesh.geometry, had = (g.userData.skins ||= []).find(s => s.bind.equals(mesh.bindMatrix));
  if (had) return had;
  const pos = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, n = pos.count;
  const xyz = new Float64Array(n * 3), w = new Float64Array(n * 4), o = new Int32Array(n * 4);
  for (let i = 0; i < n; i++) {
    _v.fromBufferAttribute(pos, i).applyMatrix4(mesh.bindMatrix);
    xyz[i * 3] = _v.x; xyz[i * 3 + 1] = _v.y; xyz[i * 3 + 2] = _v.z;
    for (let c = 0; c < 4; c++) { w[i * 4 + c] = sw.getComponent(i, c); o[i * 4 + c] = si.getComponent(i, c) * 16; }
  }
  const sk = { bind: mesh.bindMatrix.clone(), xyz, w, o, hs: null, groups: null };
  g.userData.skins.push(sk);
  return sk;
}
// The cells' stand-ins in small groups, each of the same bones and within 12 cm (in bind space): a group's centre, its
// radius and its bones. A vertex whose weights add up to 1 is never lower than the lowest of its bones' moves of it,
// so a group is never lower than the lowest of its bones' moves of its centre, less its radius stretched by that
// bone's scale. Stand-ins whose weights do not add up to 1 are put in no group: they are always looked at.
function groupsOf(sk, reps) {
  if (sk.groups) return sk.groups;
  const { xyz, w, o } = sk, byKey = new Map(), loose = [];
  for (let k = 0; k < reps.length; k++) {
    const i = reps[k], bones = [];
    let sum = 0;
    for (let c = i * 4; c < i * 4 + 4; c++) if (w[c]) { bones.push(o[c]); sum += w[c]; }
    if (Math.abs(sum - 1) > 1e-6) { loose.push(k); continue; }
    const key = `${bones.sort((a, b) => a - b).join(',')}|${Math.floor(xyz[i * 3] / 0.12)},${Math.floor(xyz[i * 3 + 1] / 0.12)},${Math.floor(xyz[i * 3 + 2] / 0.12)}`;
    if (!byKey.has(key)) byKey.set(key, { bones, ks: [] });
    byKey.get(key).ks.push(k);
  }
  const list = [...byKey.values()].map(({ bones, ks }) => {
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (const k of ks) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], xyz[reps[k] * 3 + a]); hi[a] = Math.max(hi[a], xyz[reps[k] * 3 + a]); }
    const c = lo.map((v, a) => (v + hi[a]) / 2);
    let r = 0;
    for (const k of ks) r = Math.max(r, Math.hypot(xyz[reps[k] * 3] - c[0], xyz[reps[k] * 3 + 1] - c[1], xyz[reps[k] * 3 + 2] - c[2]));
    return { c, r, bones: Int32Array.from(bones), ks: Uint32Array.from(ks), floor: 0 };
  });
  return (sk.groups = { list, loose: Uint32Array.from(loose) });
}
// Round each cell: the farthest of its vertices from its stand-in (in bind space) and every bone any of them hangs on.
// A cell with a vertex whose weights do not add up to 1 is always looked into (-1).
function cellsOf(sk, s) {
  if (sk.cells) return sk.cells;
  const { xyz, w, o } = sk, n = s.reps.length, r = new Float64Array(n), first = new Uint32Array(n + 1), bones = [];
  for (let k = 0; k < n; k++) {
    const rep = s.reps[k], set = new Set();
    let far = 0, whole = true;
    for (let q = s.start[k]; q < s.start[k + 1]; q++) {
      const i = s.all[q];
      let sum = 0;
      for (let c = i * 4; c < i * 4 + 4; c++) if (w[c]) { set.add(o[c]); sum += w[c]; }
      if (Math.abs(sum - 1) > 1e-6) whole = false;
      far = Math.max(far, Math.hypot(xyz[i * 3] - xyz[rep * 3], xyz[i * 3 + 1] - xyz[rep * 3 + 1], xyz[i * 3 + 2] - xyz[rep * 3 + 2]));
    }
    r[k] = whole ? far : -1; first[k] = bones.length; bones.push(...set);
  }
  first[n] = bones.length;
  return (sk.cells = { r, first, bones: Int32Array.from(bones) });
}
// Each bone's stretch along the height (its matrix's second row's length), worked out once a call however many groups
// and cells hang on it: the same Math.hypot of the same numbers, so the same floors.
const _stretch = { v: new Float64Array(0), at: new Float64Array(0), call: 0, bm: null };
function stretch(bm, k) {
  const sc = _stretch, j = k >> 4;
  if (bm !== sc.bm) {
    sc.bm = bm; sc.call++;
    if (sc.v.length < bm.length >> 4) { sc.v = new Float64Array(bm.length >> 4); sc.at = new Float64Array(bm.length >> 4); }
  }
  if (sc.at[j] !== sc.call) { sc.at[j] = sc.call; sc.v[j] = Math.hypot(bm[k + 1], bm[k + 5], bm[k + 9]); }
  return sc.v[j];
}
function floorOf(g, bm) {
  let f = Infinity;
  for (const k of g.bones) f = Math.min(f, bm[k + 1] * g.c[0] + bm[k + 5] * g.c[1] + bm[k + 9] * g.c[2] + bm[k + 13] - g.r * stretch(bm, k));
  return f;
}
// The lowest point (world height) of skinned meshes as posed now: every vertex, or the sampled ones. The skeletons
// must be up to date (skeleton.update after the world matrices).
function heightOf(sk, bm, i) {
  const { xyz, w, o } = sk, x = xyz[i * 3], z = xyz[i * 3 + 2], y0 = xyz[i * 3 + 1];
  let y = 0;
  for (let c = i * 4, e = c + 4; c < e; c++) {
    const wc = w[c];
    if (!wc) continue;
    const k = o[c];
    // Only the height is needed: the second row of the bone's matrix.
    y += wc * (bm[k + 1] * x + bm[k + 5] * y0 + bm[k + 9] * z + bm[k + 13]);
  }
  return y;
}
// A cell's vertices lie within its diagonal of the one standing for it (7 cm at 4 cm cells).
const NEAR = 0.075;
function lowestPoint(meshes, every = false) {
  let low = Infinity;
  if (every) {
    for (const mesh of meshes) { const sk = skinOf(mesh), bm = mesh.skeleton.boneMatrices; for (let i = 0, n = mesh.geometry.attributes.position.count; i < n; i++) low = Math.min(low, heightOf(sk, bm, i)); }
    return low;
  }
  // Every cell's stand-in that could come within NEAR of the lowest (with a margin over the float32 rounding the heights
  // are kept in), the lowest-floored groups first so the lowest is known early; the others stay at Infinity, as none of
  // them could be the lowest or be looked at again below. The bones have moved since the last call: their stretch afresh.
  let bottom = Infinity;
  _stretch.bm = null;
  for (const mesh of meshes) {
    const s = contactSamples(mesh.geometry), sk = skinOf(mesh), gs = groupsOf(sk, s.reps), bm = mesh.skeleton.boneMatrices, out = (sk.hs ??= new Float32Array(s.reps.length));
    out.fill(Infinity);
    for (const k of gs.loose) { out[k] = heightOf(sk, bm, s.reps[k]); if (out[k] < low) low = out[k]; }
    for (const g of gs.list) { g.floor = floorOf(g, bm); if (g.floor < bottom) bottom = g.floor; }
  }
  for (const first of [true, false]) for (const mesh of meshes) {
    const s = contactSamples(mesh.geometry), sk = skinOf(mesh), bm = mesh.skeleton.boneMatrices, out = sk.hs;
    for (const g of sk.groups.list) {
      if (first ? g.floor >= bottom + 0.15 : g.floor >= low + NEAR + 1e-5 || out[g.ks[0]] !== Infinity) continue;
      for (const k of g.ks) { out[k] = heightOf(sk, bm, s.reps[k]); if (out[k] < low) low = out[k]; }
    }
  }
  // Then the other vertices of every cell whose stand-in came within NEAR of the lowest, the closest cells first; a cell
  // none of whose vertices could be lower than the lowest found so far (by its bones' moves of its stand-in, less its
  // reach stretched by each bone's scale) is passed over, as it could not change it.
  const coarse = low;
  for (const close of [true, false]) for (const mesh of meshes) {
    const s = contactSamples(mesh.geometry), sk = skinOf(mesh), cl = cellsOf(sk, s), bm = mesh.skeleton.boneMatrices, out = sk.hs, { xyz } = sk;
    for (let k = 0; k < s.reps.length; k++) {
      if (close ? out[k] >= coarse + 0.02 : out[k] < coarse + 0.02 || out[k] >= coarse + NEAR) continue;
      if (cl.r[k] >= 0) {
        const i = s.reps[k], x = xyz[i * 3], y = xyz[i * 3 + 1], z = xyz[i * 3 + 2];
        let floor = Infinity;
        for (let b = cl.first[k]; b < cl.first[k + 1]; b++) { const j = cl.bones[b]; floor = Math.min(floor, bm[j + 1] * x + bm[j + 5] * y + bm[j + 9] * z + bm[j + 13] - cl.r[k] * stretch(bm, j)); }
        if (floor >= low) continue;
      }
      for (let q = s.start[k] + 1; q < s.start[k + 1]; q++) low = Math.min(low, heightOf(sk, bm, s.all[q]));
    }
  }
  return low;
}
// When a move is meant to leave the ground: the header's jump (his feet coming up from its first frame) and a dive's
// flight. Everywhere else a player stands, lies or slides on the grass, never in it or above it.
export const airborne = act => !!act && ((act.kind === 'header' && act.t < 0.36) || (act.kind === 'dive' && act.t > 0.1 && act.t < 0.62));

// Builds the shared pieces once: each kit's body, the clips.
export function makeSquadKit(src, { heads = { 0: 'visor', 1: 'tv' }, cut = 'shorts', keeperCut = 'long' } = {}) {
  const { gltf, extra } = src, material = kitMaterial();
  const bodies = new Map();
  const body = (kit, team, keeper) => {
    const key = `${kit.shirt}${kit.trim}${kit.shorts}${kit.socks}${kit.boots}${kit.ink}${keeper}${kit.num === 22}`;
    if (!bodies.has(key)) bodies.set(key, buildBody(gltf, kit, keeper ? keeperCut : cut));
    return bodies.get(key);
  };
  // A rig to key the poses on, posed as my idle stands.
  const rig = SkeletonUtils.clone(gltf.scene), bones = {}, order = [];
  rig.traverse(o => { if (o.isBone) { bones[o.name] = o; order.push(o); } });
  rig.scale.setScalar(HEIGHT);
  const mixer = new THREE.AnimationMixer(rig), idle = gltf.animations.find(c => c.name === 'Idle_Loop');
  mixer.clipAction(idle).play(); mixer.update(0); rig.updateMatrixWorld(true);
  const feet = ['foot_l', 'foot_r', 'ball_l', 'ball_r', 'ball_leaf_l', 'ball_leaf_r'].filter(n => bones[n]).map(n => [n, bones[n].getWorldPosition(new THREE.Vector3()).y / rig.scale.y]);
  const base = { q: Object.fromEntries(order.map(b => [b.name, b.quaternion.clone()])), pelvisPos: bones.pelvis.position.clone(), feet };
  const R = { bones, order, root: rig };
  const grips = { l: gripFrame(bones, 'l'), r: gripFrame(bones, 'r') };
  const clips = [...gltf.animations.filter(c => c.name !== 'SitPoses'), ...extra];
  // The run cycles' legs on their own, to go on under a move of the arms (UPPER).
  for (const [n] of LOCO) { const c = clips.find(c => c.name === n); clips.push(new THREE.AnimationClip(`${n}_Legs`, c.duration, c.tracks.filter(t => LEGS.test(t.name)))); }
  for (const [n, keys] of Object.entries(MOVES)) {
    const c = poseClip(n, R, base, keys.map(k => ({ ...k, hips: k.hips || k.b.hips })));
    if (UPPER.has(n)) c.tracks = c.tracks.filter(t => !LEGS.test(t.name));
    clips.push(c);
    if (n === 'Ready') clips.push(new THREE.AnimationClip('Ready_Legs', c.duration, c.tracks.filter(t => LEGS.test(t.name))));
    // His own cheer split for setting off from it: its arms go on fading, its legs give way as idle's do.
    if (n === 'Cheer') clips.push(new THREE.AnimationClip('Cheer_Arms', c.duration, c.tracks.filter(t => !LEGS.test(t.name))), new THREE.AnimationClip('Cheer_Legs', c.duration, c.tracks.filter(t => LEGS.test(t.name))));
  }
  for (const lift of DIVE_LIFTS) clips.push(poseClip(`Dive${lift}_L`, R, base, diveKeys(lift)), poseClip(`Dive${lift}_R`, R, base, mirror(diveKeys(lift, true))));
  const faces = makeFaces();
  // Where my 22 sits on my back, for the others' numbers.
  let numberAt = null;
  gltf.scene.traverse(o => { if (!numberAt && o.isSkinnedMesh && (o.name === 'V3_kit_22' || o.parent?.name === 'V3_kit_22')) { o.geometry.computeBoundingBox(); numberAt = o.geometry.boundingBox.getCenter(new THREE.Vector3()); numberAt.z = o.geometry.boundingBox.min.z - 0.004; } });
  // The head's materials and their pictures copied for this match: the model's own, kept across matches, would keep
  // every closed match's renderer.
  const owned = new Map();
  const own = mt => {
    if (!owned.has(mt)) { const c = mt.clone(); for (const [k, v] of Object.entries(c)) if (v?.isTexture) c[k] = v.clone(); owned.set(mt, c); }
    return owned.get(mt);
  };
  return { body, material, clips, gltf, heads, numberAt, faces, grips, numbers: makeNumbers(), own };
}

const ONCE = new Set(['Cheer', 'Cheer_Arms', 'Cheer_Legs', 'Fist', 'Clap', 'Hips', 'Hands', 'Wave', 'Kneel', 'Throw', 'Pass', 'Shoot', 'Cross', 'Tackle', 'Header', 'Slide_Start', 'Fall', 'Booked', 'Protest', 'Whistle', 'Advantage', 'Card', 'Flag_R', 'Flag_L', 'Point_R', 'Point_L', 'Swap', 'Dejected', ...DIVE_LIFTS.flatMap(l => [`Dive${l}_L`, `Dive${l}_R`])]);
// Moves of the arms and body only: the legs go on walking or running under them, or stay set in a keeper's crouch.
const UPPER = new Set(['Whistle', 'Advantage', 'Point_R', 'Point_L', 'Swap', 'Fist', 'Clap', 'Hips', 'Hands', 'Wave']);
const LEGS = /^(pelvis|thigh|calf|foot|ball)/;
// The sim's actions and the clip each plays (the slide is the library's own, start then out).
const ACT_CLIP = { pass: 'Pass', shoot: 'Shoot', cross: 'Cross', tackle: 'Tackle', header: 'Header', throw: 'Throw', punt: 'Shoot', slide: 'Slide_Start', fall: 'Fall',
  booked: 'Booked', protest: 'Protest', whistle: 'Whistle', advantage: 'Advantage', card: 'Card', swap: 'Swap', cheer: 'Cheer', dejected: 'Dejected',
  fist: 'Fist', clap: 'Clap', hips: 'Hips', hands: 'Hands', wave: 'Wave', kneel: 'Kneel' };
const SIDED = { flag: 'Flag', point: 'Point' };
const clipFor = act => (SIDED[act.kind] ? `${SIDED[act.kind]}_${(act.hand || 'r').toUpperCase()}` : ACT_CLIP[act.kind]);

// A hand's own frame, from its fingers as my idle holds them: kx toward the curled fingers, ky along the hand, kz out of
// the thumb side, in metres, as a matrix from that frame into the hand bone's.
function gripFrame(bones, side) {
  const hand = bones[`hand_${side}`], inv = hand.matrixWorld.clone().invert(), s = new THREE.Vector3().setFromMatrixScale(hand.matrixWorld).x;
  const at = n => bones[`${n}_${side}`].getWorldPosition(new THREE.Vector3()).applyMatrix4(inv).multiplyScalar(s);
  const i1 = at('index_01'), i3 = at('index_03'), p1 = at('pinky_01');
  const ky = i1.clone().add(p1).normalize(), kz = i1.clone().sub(p1);
  kz.addScaledVector(ky, -kz.dot(ky)).normalize();
  const kx = new THREE.Vector3().crossVectors(ky, kz);
  if (kx.dot(i3.sub(i1)) < 0) kx.negate();
  return new THREE.Matrix4().makeBasis(kx, ky, kz).premultiply(new THREE.Matrix4().makeScale(1 / s, 1 / s, 1 / s));
}
// What an official holds: the assistant's flag (red and yellow quarters on a pole), its pole through his fist and out
// above his thumb, or the referee's card (shown only while it is out of his pocket, yellow or red), its end held in his
// fist and the rest out of the thumb side. Both sit in the hand's frame (gripFrame), clear of the fingers; the flag's
// cloth is hung each frame (hangCloth).
const POLE_TILT = 30 * THREE.MathUtils.DEG2RAD;
function propFor(kind, frame) {
  const g = new THREE.Group();
  if (kind === 'flag') {
    // Its own each match: one kept across matches would keep each closed match's renderer state reachable.
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d'); x.fillStyle = '#ffd400'; x.fillRect(0, 0, 64, 64); x.fillStyle = '#e0182d'; x.fillRect(0, 0, 32, 32); x.fillRect(32, 32, 32, 32);
    const flagTex = new THREE.CanvasTexture(c); flagTex.colorSpace = THREE.SRGBColorSpace;
    // The staff's own y runs up the pole from where the fist holds it.
    const staff = new THREE.Group();
    staff.position.set(0.01, 0.085, 0); staff.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, Math.sin(POLE_TILT), Math.cos(POLE_TILT)));
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.0065, 0.0065, 0.56, 8), new THREE.MeshStandardMaterial({ color: '#1a1a1e', roughness: 0.5 }));
    pole.position.y = 0.2;
    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.26), new THREE.MeshStandardMaterial({ map: flagTex, side: THREE.DoubleSide, roughness: 0.8 }));
    cloth.name = 'cloth';
    staff.add(pole, cloth); g.add(staff);
  } else {
    const card = new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.08, 0.11), new THREE.MeshStandardMaterial({ color: '#ffd34d', emissive: '#ffd34d', emissiveIntensity: 0.35, roughness: 0.4 }));
    card.position.set(0.042, 0.09, 0.1); card.name = 'card';
    g.add(card);
  }
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  g.matrixAutoUpdate = false; g.matrix.copy(frame);
  return g;
}

const _pole = new THREE.Vector3(), _out = new THREE.Vector3(), _n = new THREE.Vector3(), _pq = new THREE.Quaternion(), _turn = new THREE.Quaternion(), _basis = new THREE.Matrix4(), _inv = new THREE.Matrix4();
const FLAG_DOWN = 50 * THREE.MathUtils.DEG2RAD, FLAG_OUT_L = 30 * THREE.MathUtils.DEG2RAD;
// The flag's cloth hangs off the pole to his right, so it shows from in front and behind (the broadcast's views) with
// the pole down by his side, straight up or held out level.
function hangCloth(cloth, root) {
  cloth.parent.getWorldQuaternion(_pq);
  _pole.set(0, 1, 0).applyQuaternion(_pq);
  _out.set(-1, 0, 0).transformDirection(root.matrixWorld);
  _out.addScaledVector(_pole, -_out.dot(_pole));
  if (_out.lengthSq() < 1e-6) _out.set(0, 0, 1).transformDirection(root.matrixWorld);
  _out.normalize();
  _basis.makeBasis(_out, _pole, _n.crossVectors(_out, _pole));
  cloth.quaternion.setFromRotationMatrix(_basis).premultiply(_pq.invert());
  cloth.position.set(0, 0.36, 0).addScaledVector(_out.applyQuaternion(_pq), 0.15);
}

// Feet that stay where they are put down. In a move made standing (a booking, a protest, a cheer) the sim may still be
// turning him round or bringing him to a stop: a foot down on the grass stays on its spot (the leg bent to reach it, the
// foot turning on its ball) and steps over to where the move has it once it is left 8 cm out. Setting off from standing,
// a foot down stays on its spot until his stride lifts it. Standing still again, one left out of place steps back under
// him.
const STOOD = new Set(['Booked', 'Protest', 'Cheer']);
// The ball of the foot's height down and lifted (a gap between, so it is never both); how far out a held foot steps,
// and how far once he stands still; a step's time, most height and the part of it spent putting the foot down; how fast
// a foot let go in the air comes back to his stride; for how long after setting off a foot coming down is held.
const DOWN = 0.025, UP = 0.035, FAR = 0.08, SETTLE = 0.005, STEP_T = 0.2, STEP_UP = 0.06, PUT_DOWN = 0.25, LET_GO = 0.1, SET_OFF = 0.4;
// Where in the stride a start from standing begins, off either foot: the places from which every start (to a walk, a
// jog, a sprint, or off his cheer) steps off with no foot slipping.
const START = [0.06, 0.56], START_SPREAD = 0.14;
const _hip = new THREE.Vector3(), _knee = new THREE.Vector3(), _ank = new THREE.Vector3(), _u = new THREE.Vector3(), _w = new THREE.Vector3(), _ax = new THREE.Vector3();
const _fq = new THREE.Quaternion(), _bq = new THREE.Quaternion(), _rq = new THREE.Quaternion();
function turnBone(bone, axis, angle) {
  bone.parent.getWorldQuaternion(_bq);
  _rq.setFromAxisAngle(axis, angle).multiply(_bq);
  bone.quaternion.premultiply(_bq.invert().multiply(_rq));
  bone.updateMatrixWorld(true);
}
// The leg bent at the knee and swung at the hip so its ankle comes to `to`, the foot left turned as it was.
function reachLeg(thigh, calf, foot, to) {
  foot.getWorldQuaternion(_fq);
  thigh.getWorldPosition(_hip); calf.getWorldPosition(_knee); foot.getWorldPosition(_ank);
  const lab = _hip.distanceTo(_knee), lcb = _knee.distanceTo(_ank), lat = THREE.MathUtils.clamp(_hip.distanceTo(to), Math.abs(lab - lcb) + 1e-4, lab + lcb - 1e-4);
  const knee = Math.acos(THREE.MathUtils.clamp((lab * lab + lcb * lcb - lat * lat) / (2 * lab * lcb), -1, 1));
  const now = _u.subVectors(_hip, _knee).angleTo(_w.subVectors(_ank, _knee));
  _ax.subVectors(_ank, _hip).cross(_u.subVectors(_knee, _hip));
  if (_ax.lengthSq() > 1e-12) turnBone(calf, _ax.normalize(), knee - now);
  foot.getWorldPosition(_ank);
  _u.subVectors(_ank, _hip); _w.subVectors(to, _hip); _ax.crossVectors(_u, _w);
  if (_ax.lengthSq() > 1e-12) turnBone(thigh, _ax.normalize(), _u.angleTo(_w));
  calf.getWorldQuaternion(_bq);
  foot.quaternion.copy(_bq.invert().multiply(_fq));
  foot.updateMatrixWorld(true);
}
function feetOf(bones) {
  const legs = ['l', 'r'].map(s => ({ thigh: bones[`thigh_${s}`], calf: bones[`calf_${s}`], foot: bones[`foot_${s}`], ball: bones[`ball_${s}`],
    at: null, step: null, off: null, a: new THREE.Vector3(), b: new THREE.Vector3(), to: new THREE.Vector3(), d: 0, aim: false,
    pose: [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion()], bent: false }));
  let lastX = NaN, lastZ = NaN;
  return {
    // The mixer only writes a bone whose value it changes: last frame's bend of the legs is undone first.
    undo() { for (const L of legs) if (L.bent) { L.thigh.quaternion.copy(L.pose[0]); L.calf.quaternion.copy(L.pose[1]); L.foot.quaternion.copy(L.pose[2]); L.bent = false; } },
    // `mode`: 'stood' in a move made standing, 'held' just after setting off, 'free' while another move has his legs,
    // else null; `still`: he is not moving; `lift`: how far the body was last put up to the grass. World matrices current.
    hold(root, mode, still, lift, dt) {
      const x = root.position.x, z = root.position.z, keep = mode === 'stood' || mode === 'held';
      // Put in place (a kickoff, a replay's cut): every foot let go where it is.
      if (!(Math.hypot(x - lastX, z - lastZ) < 0.5)) for (const L of legs) L.at = L.step = L.off = null;
      lastX = x; lastZ = z;
      for (const L of legs) {
        L.ball.getWorldPosition(L.b); L.foot.getWorldPosition(L.a);
        const B = L.b;
        L.aim = false;
        if (L.step) {
          // Over to where his legs have the foot, then straight down there.
          const st = L.step, k = (st.t = Math.min(1, st.t + dt / STEP_T)), g = Math.min(1, k / (1 - PUT_DOWN)), e = g * g * (3 - 2 * g);
          if (g < 1) { st.ex = B.x; st.ez = B.z; }
          L.to.set(st.x + (st.ex - st.x) * e, B.y + st.h * Math.sin(Math.PI * k), st.z + (st.ez - st.z) * e);
          L.aim = true;
          if (k === 1) { L.step = null; L.at = { x: st.ex, z: st.ez }; }
        } else if (L.at) { L.to.set(L.at.x, B.y, L.at.z); L.aim = true; }
        if (L.aim && (mode === 'free' || (L.at && B.y + lift > UP))) {
          // Lifted by his stride, or taken by another move: let go, and brought back to his stride while it is up.
          L.off = { x: L.to.x - B.x, z: L.to.z - B.z }; L.at = L.step = null; L.aim = false;
        } else if (!L.aim && keep && B.y + lift < DOWN) {
          L.at = { x: B.x + (L.off?.x || 0), z: B.z + (L.off?.z || 0) }; L.off = null;
          L.to.set(L.at.x, B.y, L.at.z); L.aim = true;
        }
        if (!L.aim && L.off) {
          const k = Math.exp(-dt / LET_GO);
          L.off.x *= k; L.off.z *= k;
          if (Math.hypot(L.off.x, L.off.z) < 1e-3) L.off = null;
          else { L.to.set(B.x + L.off.x, B.y, B.z + L.off.z); L.aim = true; }
        }
        L.d = L.at ? Math.hypot(L.to.x - B.x, L.to.z - B.z) : 0;
      }
      // In a move made standing the one left furthest out steps, one foot at a time; standing still again, so does one
      // out of place, and one hardly out is just put back. Setting off, his stride lifts them.
      const p = legs[0].d >= legs[1].d ? legs[0] : legs[1], q = p === legs[0] ? legs[1] : legs[0];
      const settle = !mode && still;
      if (p.at && !q.step && ((mode === 'stood' && p.d > FAR) || (settle && p.d > SETTLE))) { p.step = { t: 0, x: p.to.x, z: p.to.z, ex: p.to.x, ez: p.to.z, h: Math.min(STEP_UP, 0.02 + p.d / 2) }; p.at = null; }
      for (const L of legs) {
        if (settle && L.at && L.d <= SETTLE) { L.at = null; L.aim = false; }
        if (!L.aim) continue;
        L.pose[0].copy(L.thigh.quaternion); L.pose[1].copy(L.calf.quaternion); L.pose[2].copy(L.foot.quaternion); L.bent = true;
        reachLeg(L.thigh, L.calf, L.foot, L.to.sub(L.b).add(L.a));
      }
    },
  };
}

// One player on the pitch: their body, head screen, number, and the moves blended from what the sim says they do.
// `prop`: what an official holds ('flag' or 'card').
export function makeFootballer(squad, kit, { team, keeper, num, head = squad.heads[team], visor = 'teal', prop = null }) {
  const { gltf } = squad, root = SkeletonUtils.clone(gltf.scene);
  const bones = {};
  root.traverse(o => { if (o.isBone) bones[o.name] = o; });
  const keep = [];
  root.traverse(o => { if (o.isSkinnedMesh) keep.push(o); });
  const { geo, skel } = squad.body({ ...kit, num }, team, keeper);
  const skeleton = new THREE.Skeleton(skel.bones.map(b => bones[b.name]), skel.boneInverses);
  const mesh = new THREE.SkinnedMesh(geo, squad.material);
  mesh.name = 'player'; mesh.castShadow = true; mesh.frustumCulled = false;
  const host = root.getObjectByName('Behbod');
  // The head keeps its own parts and materials, as in the house (the visor's glowing face, the screens' faces); the
  // rest of me is the one body.
  const parts = HEADS[head] || HEADS.visor, heads = [];
  for (const o of keep) {
    const n = o.parent?.isGroup && o.parent.name.startsWith('V3_') ? o.parent.name : o.name;
    if (!parts.includes(n)) { o.removeFromParent(); continue; }
    o.castShadow = true; o.frustumCulled = false; o.bind(skeleton, o.bindMatrix); heads.push(o);
    const mn = o.material.name;
    if (/Screen/.test(mn)) o.material = squad.faces.material(/TV/.test(mn) ? 'tv' : 'emoji', /TV/.test(mn) ? kit.face || '#3ee6c4' : '#ffd34d', prop || '');
    else if (visor === 'red' && /^M_Visor/.test(mn)) { o.material = squad.own(o.material).clone(); if (mn === 'M_Visor') o.material.color.set('#ff2a20'); o.material.emissive?.set('#ff2a20'); }
    else o.material = squad.own(o.material);
  }
  for (const g of [...host.children]) if (g.isGroup && !g.children.length) g.removeFromParent();
  host.add(mesh);
  mesh.bind(skeleton, keep[0].bindMatrix);
  root.scale.setScalar(HEIGHT);
  // The number on the back, on the upper spine (officials wear none).
  if (num && num !== 22) {
    const [u, v] = numberSlot(squad.numbers, num, kit.ink, kit.trim), pg = new THREE.PlaneGeometry(0.2, 0.2), uv = pg.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, u + uv.getX(i) / 8, v + uv.getY(i) / 2);
    const plate = new THREE.Mesh(pg, squad.numbers.mat);
    const spine = bones.spine_03, idx = skel.bones.findIndex(b => b.name === 'spine_03');
    const inv = new THREE.Matrix4().copy(skel.boneInverses[idx]);
    const at = new THREE.Matrix4().compose(squad.numberAt, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), squad.numberAt.z < 0 ? Math.PI : 0), new THREE.Vector3(1, 1, 1));
    plate.matrixAutoUpdate = false; plate.matrix.multiplyMatrices(inv, at);
    spine.add(plate);
  }
  // The prop in the right hand, the flag going to whichever hand the assistant holds it in.
  const held = prop && propFor(prop, squad.grips.r), card = held?.getObjectByName('card'), cloth = held?.getObjectByName('cloth');
  // An official's face of his own shows what he is doing: blowing the whistle, stern with a card, sharp with the flag.
  const face = prop && heads.map(o => o.material.userData.face).find(Boolean);
  let heldIn = 'r';
  const turned = { bone: null, q: new THREE.Quaternion() };
  if (held) bones.hand_r.add(held);
  const mixer = new THREE.AnimationMixer(root), acts = {};
  for (const c of squad.clips) { const a = mixer.clipAction(c); acts[c.name] = a; a.play(); a.setEffectiveWeight(0); if (ONCE.has(c.name)) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; } }
  for (const [n] of LOCO) { acts[n].timeScale = 0; acts[`${n}_Legs`].timeScale = 0; }
  let phase = Math.random(), oneShot = null, shotLeft = 0, lastAct = null, layer = 1, lastKind = null, hold = 0, exiting = false, stood = null;
  const weight = new Map(Object.values(acts).map(a => [a, 0]));
  const headRest = bones.Head.scale.clone(), contact = [mesh, ...heads], feet = feetOf(bones);
  let lift = 0, gw = 1, wasStill = false, setOff = 0, idleAt = 0;

  function play(name, speed = 1, at = 0) {
    const a = acts[name];
    if (!a) return;
    a.reset(); a.timeScale = speed; a.time = at; a.play();
    oneShot = a; shotLeft = (a.getClip().duration - at) / speed; exiting = false; stood = null;
  }
  return {
    root, mesh, bones,
    // `p`: the sim's player; `ctx`: { celebrate }.
    update(p, dt, ctx = {}) {
      const s = Math.hypot(p.vx, p.vy), act = p.act;
      if (act && act !== lastAct) {
        lastAct = act;
        // A dive to +y is to his left facing +x, to his right facing back the other way.
        if (act.kind === 'dive') play(`Dive${act.lift}_${(act.side > 0) === (keeperFaces(p) > 0) ? 'L' : 'R'}`);
        else if (clipFor(act)) {
          const clip = acts[clipFor(act)].getClip();
          // The library's throw is slower than the sim's: played faster to match.
          play(clipFor(act), act.kind === 'throw' ? clip.duration / act.dur : 1);
          // The slide holds its low moment (sitting on the hip, leg out) until the slide is over.
          if (act.kind === 'slide') hold = 0.3;
        }
        lastKind = act.kind;
      }
      // The slide is held at its low moment while it lasts; then the player gets up off the grass at an easy pace.
      if (hold && oneShot && oneShot.time >= hold) oneShot.paused = true;
      if (!act && lastAct) { if (hold && oneShot) exiting = true; hold = 0; lastAct = null; }
      // A move left playing past the match's (his own cheer after a goal) gives way to his run once he sets off, or he
      // would slide over the grass standing in it. His cheer's arms go on fading while its legs give way as idle's do.
      if (!act && oneShot && !exiting && !hold && s > 0.8) {
        exiting = true;
        const clip = oneShot.getClip().name, arms = acts[`${clip}_Arms`];
        if (arms) {
          stood = acts[`${clip}_Legs`];
          for (const a of [arms, stood]) { a.reset(); a.time = oneShot.time; a.play(); weight.set(a, weight.get(oneShot)); }
          weight.set(oneShot, 0); oneShot = arms;
        }
      }
      if (ctx.celebrate && !oneShot && s < 0.5) play('Cheer');
      // The card is out of his pocket between his hand getting there and going back.
      if (card) { card.visible = act?.kind === 'card' && act.t > 0.28 && act.t < 1.55; card.material.color.set(act?.card === 'red' ? '#ff3b4d' : '#ffd34d'); card.material.emissive.copy(card.material.color); }
      if (face) face.mood = act?.kind === 'whistle' ? 'whistle' : act?.kind === 'card' ? 'stern' : act?.kind === 'flag' ? 'sharp' : '';
      if (cloth && (p.hand || 'r') !== heldIn) { heldIn = p.hand || 'r'; bones[`hand_${heldIn}`].add(held); held.matrix.copy(squad.grips[heldIn]); }
      shotLeft -= dt;
      if (oneShot && !exiting && !hold && shotLeft <= 0) oneShot = null;
      layer += ((!oneShot || exiting ? 1 : 0) - layer) * Math.min(1, dt * (exiting ? 3.2 : 14));
      if (exiting && layer > 0.98) { oneShot = null; exiting = false; stood = null; }
      const upper = !!oneShot && (UPPER.has(oneShot.getClip().name) || !!stood);
      const target = new Map();
      const loco = blendWeights(LOCO, Math.min(s, 5.6));
      const ready = keeper && !p.down && s < 2.2 && !ctx.celebrate;
      // A keeper standing keeps his crouch under a move of the arms (his feet stay where they are).
      const crouched = upper && keeper && !p.down && s < 1;
      for (const [n, w] of loco) {
        target.set(acts[n], w * layer * (ready ? Math.max(0, (s - 1) / 1.2) : 1));
        if (upper && !crouched) target.set(acts[`${n}_Legs`], w * (1 - layer));
      }
      if (crouched) target.set(acts.Ready_Legs, 1 - layer);
      if (stood) { target.set(stood, target.get(acts.Idle_Loop_Legs) || 0); target.set(acts.Idle_Loop_Legs, 0); }
      if (ready) target.set(acts.Ready, layer * (1 - Math.max(0, (s - 1) / 1.2)));
      if (oneShot) target.set(oneShot, 1 - layer + (target.get(oneShot) || 0));
      const striding = LOCO.some(([n], i) => i > 0 && weight.get(acts[n]) + weight.get(acts[`${n}_Legs`]) > 0.02);
      let sum = 0;
      for (const [a, w] of weight) {
        const goal = target.get(a) || 0, v = a === oneShot ? Math.max(goal, 1 - layer) : w + (goal - w) * Math.min(1, dt * 12);
        weight.set(a, v); sum += v;
      }
      // The stride holds still while a move takes over, or the leg still swinging under it dips into the grass; under a
      // move of the arms the legs go on with it, at the pace the run's blend needs to keep a planted foot still (his
      // cheer's legs, like idle's, carrying the foot nowhere).
      const legs = LOCO.map(([n]) => [n, weight.get(acts[n]) + weight.get(acts[`${n}_Legs`])]);
      if (stood) legs.push(['Cheer_Legs', weight.get(stood)]);
      // Setting off from standing (not from a keeper's crouch) the stride starts where it steps off cleanly, off the foot
      // and at the place in its window that idle's loop picks (the match's own draws left alone), idle going on from where
      // it was; for a moment then his feet are held where they are (feetOf). Still in a stride, it goes on as it was.
      const name = oneShot?.getClip().name, standing = !oneShot || STOOD.has(name) || !!stood, off = wasStill && s > 0.05 && standing && !ready && !crouched;
      if (off && !striding) {
        const u = (phase + idleAt) % 1, at = START[u < 0.5 ? 0 : 1] + ((u * 2) % 1) * START_SPREAD;
        idleAt += phase - at; phase = at;
      }
      setOff = off ? SET_OFF : Math.max(0, setOff - dt);
      wasStill = s <= 0.05;
      if (!oneShot || exiting || upper) phase += dt * cadence(Math.min(s, 6), legs);
      for (const [n] of LOCO) acts[n].time = acts[`${n}_Legs`].time = ((phase + (n === 'Idle_Loop' ? idleAt : 0)) % 1) * acts[n].getClip().duration;
      const k = sum > 1e-6 && sum < 1 ? 1 / sum : 1;
      for (const [a, v] of weight) a.setEffectiveWeight(v * k);
      // The mixer writes a bone only when its value changes: last frame's turn of the wrist is undone first.
      if (turned.bone) { turned.bone.quaternion.copy(turned.q); turned.bone = null; }
      feet.undo();
      mixer.update(dt);
      bones.Head.scale.copy(headRest).multiplyScalar(HEAD_SIZE);
      // The flag carried down by his side: the wrist turned so the pole points down and ahead, not out like a lance
      // (eased out as a move takes the arm).
      if (cloth && layer > 0.01) {
        const hand = bones[`hand_${heldIn}`];
        root.position.y = 0; root.updateMatrixWorld(true);
        _n.set(1, 0, 0).transformDirection(root.matrixWorld).transformDirection(_inv.copy(hand.parent.matrixWorld).invert());
        turned.bone = hand; turned.q.copy(hand.quaternion);
        hand.quaternion.premultiply(_turn.setFromAxisAngle(_n, FLAG_DOWN * layer));
        // My idle holds the left hand turned in: that pole is swung out to his side as well.
        if (heldIn === 'l') hand.quaternion.premultiply(_turn.setFromAxisAngle(_n.set(0, 1, 0).transformDirection(_inv), FLAG_OUT_L * layer));
      }
      // Feet held where they were put down (feetOf): in a move made standing, and as he sets off, while another move
      // does not have his legs.
      const mode = oneShot && !standing && !upper ? 'free' : oneShot && !exiting && STOOD.has(name) ? 'stood' : setOff > 0 ? 'held' : null;
      root.position.y = 0; root.updateMatrixWorld(true);
      feet.hold(root, mode, wasStill, lift, dt);
      // On the grass: the lowest point of the body as posed now is put on the ground (lifted out of it or brought down
      // to it), except while a jump or a dive is in the air, when it may only be lifted out.
      skeleton.update();
      if (cloth) hangCloth(cloth, root);
      const low = lowestPoint(contact);
      const goal = p.act && !upper ? (airborne(p.act) ? 0 : 1) : 1 - THREE.MathUtils.smoothstep(Math.hypot(p.vx, p.vy), 1.8, 3);
      // A header lets go of the grass at once: eased, it held him down as his feet came up.
      gw = p.act?.kind === 'header' && airborne(p.act) ? 0 : gw + Math.sign(goal - gw) * Math.min(Math.abs(goal - gw), dt * 8);
      lift = Math.max(0, -low) + gw * Math.min(0, -low);
      root.position.y = lift;
    },
    // For the ground check: the lowest point now, from every vertex.
    lowest(every = true) { root.updateMatrixWorld(true); skeleton.update(); return lowestPoint(contact, every); },
    get lift() { return lift; },
    // How fully this player is being held to the grass now (1 standing or in a grounded move, 0 in flight).
    get grounded() { return gw; },
    // The hips' height, for checking the body moves smoothly.
    hipHeight() { return bones.pelvis.getWorldPosition(_v).y; },
    heads,
  };
}
