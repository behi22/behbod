import * as THREE from 'three';
import { loadModel } from './model.js';
import { reach } from './pure/ik.js';
import { GAIT_MARKS, gaitMix, nlerp, rowTime, frameAt, bodyFit, pawFloor, support, postures } from './pure/petpose.js';
import { stepsInSlices } from './pure/slices.js';
import { lit, paintAhead } from './matcap.js';
import { softWhiskers } from './whiskers.js';

// A picture's pixels at a size that reads quickly, to take colours from: at(u, v, colour) in linear light.
function picture(tex, most = 256) {
  const img = tex?.image;
  if (!img) return null;
  const w = Math.min(most, img.width), h = Math.min(most, img.height), g = Object.assign(document.createElement('canvas'), { width: w, height: h }).getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0, w, h);
  const d = g.getImageData(0, 0, w, h).data, flip = tex.flipY, cell = (k, n) => Math.min(n - 1, Math.max(0, Math.floor((k - Math.floor(k)) * n)));
  return {
    at: (u, v, c) => { const y = cell(v, h), i = ((flip ? h - 1 - y : y) * w + cell(u, w)) * 4; return c.setRGB(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255, THREE.SRGBColorSpace); },
  };
}

async function halvePictures(model, rest) {
  const pics = new Set();
  model.traverse(o => { for (const k of ['map', 'normalMap']) if (o.material?.[k]?.image.width > 512) pics.add(o.material[k]); });
  for (const t of pics) {
    await rest();
    const { image } = t, half = { resizeWidth: image.width / 2, resizeHeight: image.height / 2, resizeQuality: 'high', colorSpaceConversion: 'none', premultiplyAlpha: 'none' };
    try { t.image = await createImageBitmap(image, half); image.close?.(); } catch (e) { /* a browser that cannot keeps it whole */ }
  }
}

// Jessi's and Pishi's bodies (built by blender/build_pets.py): the skinned model, its clips, and the pose layer that
// turns what her behaviour asks for (sitting, sleeping, walking at a speed, a play bow, a raised paw...) into a pose
// each frame, then puts her paws on the floor under them (the ground pass).
const FPS = 30;
const CHAIN = { front: ['arm', 'forearm', 'wrist', 'paw'], rear: ['thigh', 'shin', 'hock', 'foot'] };
const name3 = n => THREE.PropertyBinding.sanitizeNodeName(n);
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v = new THREE.Vector3(), _w = new THREE.Vector3();

// Built a piece at a time, waiting on `rest()` between: the visitor is already walking about. `small` halves her
// coat's pictures each way, a quarter of the memory: for phones and the lowest quality.
export async function loadPetBody(kind, rest, small = false) {
  const gltf = await loadModel(`assets/pets/${kind}.glb`);
  if (small) await halvePictures(gltf.scene, rest);
  await paintAhead(['coat', 'wet', 'flesh'], rest);
  await rest();
  return stepsInSlices(makePetBody(kind, gltf), { rest });
}

// The skin read at a few vertices, posed exactly as the graphics card poses them: for each bone, the furthest in
// 26 directions of the vertices it moves most. `at` holds each one's place (the skin's own space), `bone` its four
// bones and `weight` their shares, `owner` the bone that moves it most.
function* findProbes(meshes, bones) {
  const near = bones.map(() => []);
  for (const [m, { geometry: g }] of meshes.entries()) {
    const I = g.attributes.skinIndex, W = g.attributes.skinWeight;
    for (let v = 0; v < I.count; v++) {
      let best = 0, bw = 0;
      for (let k = 0; k < 4; k++) { const w = W.getComponent(v, k); if (w > bw) { bw = w; best = I.getComponent(v, k); } }
      near[best].push(m, v);
      if (v % 500 === 0) yield;
    }
  }
  const picked = [], local = new THREE.Matrix4();
  for (const [b, list] of near.entries()) {
    const xyz = new Float64Array(list.length / 2 * 3);
    for (let i = 0; i < list.length; i += 2) {
      const { geometry, skeleton, bindMatrix } = meshes[list[i]];
      if (!i || list[i] !== list[i - 2]) local.multiplyMatrices(skeleton.boneInverses[b], bindMatrix);
      _v.fromBufferAttribute(geometry.attributes.position, list[i + 1]).applyMatrix4(local).toArray(xyz, i / 2 * 3);
    }
    for (const i of support(xyz)) picked.push([meshes[list[i * 2]], list[i * 2 + 1], b]);
    yield;
  }
  const n = picked.length, out = { n, at: new Float32Array(n * 3), bone: new Uint8Array(n * 4), weight: new Float32Array(n * 4), owner: new Uint8Array(n) };
  picked.forEach(([mesh, v, b], j) => {
    const { position: P, skinIndex: I, skinWeight: W } = mesh.geometry.attributes;
    _v.fromBufferAttribute(P, v).applyMatrix4(mesh.bindMatrix).toArray(out.at, j * 3);
    for (let k = 0; k < 4; k++) { out.bone[j * 4 + k] = I.getComponent(v, k); out.weight[j * 4 + k] = W.getComponent(v, k); }
    out.owner[j] = b;
  });
  return out;
}

function* makePetBody(kind, gltf) {
  const model = gltf.scene, meshes = [], small = [];
  // One skin in five parts (coat, eyes, Jessi's bow or Pishi's whiskers, the inside of her mouth, and what shines: a thin
  // wet layer over the eyes, the nose and the bow), all on the same bones; and a light copy of it, never drawn, for the
  // desk shelf's little figure of her.
  model.traverse(o => { if (o.isSkinnedMesh) (/_figure/.test(o.name + o.parent.name) ? small : meshes).push(o); });
  for (const o of small) o.visible = false;
  for (const o of [...meshes, ...small]) {
    const { name, map, normalMap, normalScale, color } = o.material;
    o.material.dispose();
    o.material = name === 'wet' ? lit('wet', { name, shine: true }) : name === 'mouth' ? lit('flesh', { name, vertexColors: true }) : lit('coat', { name, map, normalMap, normalScale, color });
  }
  model.updateMatrixWorld(true);
  const bones = meshes[0].skeleton.bones, nb = bones.length, at = {};
  bones.forEach((b, i) => { at[b.name] = i; });
  const bone = n => bones[at[name3(n)]];
  // The two that also move out of their place: the hips, and the tongue out of her mouth.
  const movers = ['hips', 'tongue1'].filter(n => n in at), restPlace = movers.flatMap(n => bone(n).position.toArray());
  const rest = new Float32Array(nb * 4);
  bones.forEach((b, i) => b.quaternion.toArray(rest, i * 4));
  // Each bone's rest turn in the model, to read the model's axes (left, up, forward) in the bone's own.
  const restWorld = bones.map(b => new THREE.Quaternion().setFromRotationMatrix(b.matrixWorld));
  const axisIn = (b, axis) => axis.clone().applyQuaternion(restWorld[at[name3(b)]].clone().invert());

  const legs = gltf.parser.json.extras.legs.map(l => {
    const [k, s] = l.split('.'), c = CHAIN[k].map(n => bone(n + '.' + s));
    const meta = at[c[2].name], toe = at[c[3].name];
    return { name: l, front: k === 'front', upper: c[0], lower: c[1], meta: c[2], toe: c[3], chain: new Set([at[c[0].name], at[c[1].name], meta, toe]), paw: b => b === meta || b === toe };
  });
  const legBone = new Uint8Array(nb);
  for (const l of legs) for (const b of l.chain) legBone[b] = 1;
  for (const s of ['L', 'R']) legBone[at[name3('shoulder.' + s)]] = 1;

  // The clips, read once into a table per bone: frame by frame, the turn of each bone that moves (others rest), and the
  // place of the hips and the tongue. A loop's table ends with its first frame again.
  const clips = {};
  for (const clip of gltf.animations) {
    const ex = gltf.parser.json.animations.find(a => a.name === clip.name)?.extras || {};
    const frames = ex.planted.length, loop = !!ex.loop, n = frames + (loop ? 1 : 0);
    const c = { name: clip.name, frames, loop, stride: ex.stride || 0, planted: ex.planted, q: new Array(nb).fill(null), place: movers.map(() => null), partial: clip.name === 'blink' };
    for (const tr of clip.tracks) {
      const [node, prop] = tr.name.split('.'), b = at[node];
      if (b === undefined) continue;
      const size = prop === 'quaternion' ? 4 : 3, out = new Float32Array(n * size), interp = tr.createInterpolant();
      for (let k = 0; k < n; k++) out.set(interp.evaluate(rowTime(k, tr.times, FPS)), k * size);
      if (prop === 'quaternion') c.q[b] = out;
      else if (movers.includes(node)) c.place[movers.indexOf(node)] = out;
    }
    clips[clip.name] = c;
    yield;
  }

  const probes = yield* findProbes(meshes, bones);
  // Each bone's skinning matrix this frame (as the graphics card has it), filled before the probes are read.
  const skinM = new Float32Array(nb * 16), boneInv = meshes[0].skeleton.boneInverses, _sm = new THREE.Matrix4();
  function skinning() { for (let b = 0; b < nb; b++) _sm.multiplyMatrices(bones[b].matrixWorld, boneInv[b]).toArray(skinM, b * 16); }
  // Where probe j is now: its height into out[1], its place across into out[0] and out[2].
  const _pp = [0, 0, 0];
  function probe(j, out = _pp) {
    const x = probes.at[j * 3], y = probes.at[j * 3 + 1], z = probes.at[j * 3 + 2];
    out[0] = out[1] = out[2] = 0;
    for (let k = 0; k < 4; k++) {
      const w = probes.weight[j * 4 + k];
      if (!w) continue;
      const e = probes.bone[j * 4 + k] * 16;
      out[0] += w * (skinM[e] * x + skinM[e + 4] * y + skinM[e + 8] * z + skinM[e + 12]);
      out[1] += w * (skinM[e + 1] * x + skinM[e + 5] * y + skinM[e + 9] * z + skinM[e + 13]);
      out[2] += w * (skinM[e + 2] * x + skinM[e + 6] * y + skinM[e + 10] * z + skinM[e + 14]);
    }
    return out;
  }

  // Seen whole however she is posed, every part of her: they share one bound, the whole coat's at rest, grown.
  const whole = meshes.find(m => m.material.name.endsWith('_coat')).geometry.boundingSphere;
  for (const mesh of [...meshes, ...small]) { mesh.boundingSphere = whole.clone(); mesh.boundingSphere.radius *= 1.6; }

  const Q = new Float32Array(nb * 4), T = new Float32Array(4), H = new Float32Array(restPlace.length), F = [0, 0, 0], P = new Float32Array(legs.length);
  const plantedOf = (c, f, l) => (c.planted[Math.min(f, c.frames - 1)] >> l) & 1;
  // Lays clip c at time t over the pose so far, by weight w; `legs` false leaves the legs to what is under.
  function layer(c, t, w, withLegs = true) {
    if (!c || w <= 0.002) return;
    frameAt(t, c.frames, FPS, c.loop, F);
    const [i0, i1, f] = F;
    for (let b = 0; b < nb; b++) {
      if (!withLegs && legBone[b]) continue;
      const tr = c.q[b];
      if (!tr) { if (!c.partial) nlerp(Q, b * 4, Q, b * 4, rest, b * 4, w); continue; }
      nlerp(T, 0, tr, i0 * 4, tr, i1 * 4, f);
      nlerp(Q, b * 4, Q, b * 4, T, 0, w);
    }
    if (!c.partial) {
      for (let k = 0; k < H.length; k++) {
        const tr = c.place[(k / 3) | 0], e = k % 3, src = tr ? tr[i0 * 3 + e] + (tr[i1 * 3 + e] - tr[i0 * 3 + e]) * f : restPlace[k];
        H[k] += (src - H[k]) * w;
      }
    }
    if (withLegs && !c.partial) { const fr = f < 0.5 ? i0 : i1; for (let l = 0; l < legs.length; l++) P[l] += (plantedOf(c, fr, l) - P[l]) * w; }
  }

  // Small turns laid on top, each about one of the model's axes as the bone saw it at rest.
  const turns = [];
  const turnOn = (b, axis) => { const t = { b: bone(b), axis: axisIn(b, axis), q: new THREE.Quaternion() }; turns.push(t); return t; };
  const tails = Object.keys(at).filter(n => /^tail\d+$/.test(n)).sort((a, b) => +a.slice(4) - +b.slice(4));
  const add = {
    neckYaw: turnOn('neck2', Y), headYaw: turnOn('head', Y), headRoll: turnOn('head', Z),
    neckUp: turnOn('neck1', X), headUp: turnOn('head', X), hipsYaw: turnOn('hips', Y),
    tailYaw: tails.map(n => turnOn(n, Y)), tailUp: turnOn(tails[0], X),
  };
  const spin = (t, angle) => { t.q.setFromAxisAngle(t.axis, angle); t.b.quaternion.multiply(t.q); };
  const tail0 = bone(tails[0]);

  const lean = new THREE.Group();
  lean.add(model);
  const mouth = bone('mouth');
  const hairs = meshes.find(m => m.material.name === 'whisker'), inner = meshes.find(m => m.material.name === 'mouth');
  if (hairs) softWhiskers(hairs);
  const marks = GAIT_MARKS[kind], mix = [0, 0, 0], gaits = ['walk', 'trot', 'run'].map(n => clips[n]), layers = [];
  const fit = { lift: 0, pitch: 0 }, along = new Float32Array(legs.length), under = new Float32Array(legs.length), fitG = new Float32Array(legs.length);
  const S = { gp: 0, moveK: 0, hopK: 0, lastFacing: null, spinK: 0 };

  // One frame: the pose from the behaviour's numbers (a is the resident), then the ground pass;
  // groundAt(x, z, feet) reads the floor plan.
  function pose(a, dt, now, groundAt) {
    // Turning on the spot is stepping round: the walk, at a rate from how fast she turns.
    const turnRate = S.lastFacing === null || dt <= 0 ? 0 : Math.abs(Math.atan2(Math.sin(a.facing - S.lastFacing), Math.cos(a.facing - S.lastFacing))) / dt;
    S.lastFacing = a.facing;
    const hopping = !!a.hop && !a.hop.walk;
    const spinning = !a.moving && !hopping && turnRate > 0.6;
    S.spinK += ((spinning ? 1 : 0) - S.spinK) * Math.min(1, dt * 10);
    S.moveK += ((a.moving ? 1 : 0) - S.moveK) * Math.min(1, dt * 8);
    gaitMix(a.moving ? a.speed : 0, marks, mix);
    const [w0, w1, w2] = mix;
    const stride = a.moving ? mix[0] * gaits[0].stride + mix[1] * gaits[1].stride + mix[2] * gaits[2].stride : gaits[0].stride;
    const rate = a.moving ? a.speed / stride : spinning ? Math.min(turnRate * 0.12 / stride, 2.5) : 0;
    S.gp = (S.gp + dt * rate) % 1;
    const m = Math.max(S.moveK, S.spinK);

    Q.set(rest); H.set(restPlace); P.fill(0);
    layer(clips.stand, 0, 1);
    const A = w2 > 0 ? 1 : 0, B = A + 1, k = A ? w2 : w1;
    // Two gaits at the same point in the stride: the first by m(1-k)/(1-mk), then the second by mk, makes
    // stand(1-m) + first m(1-k) + second mk.
    const wb = m * k, wa = wb < 0.999 ? (m * (1 - k)) / (1 - wb) : 0;
    layer(gaits[A], S.gp * gaits[A].frames / FPS, wa); layer(gaits[B], S.gp * gaits[B].frames / FPS, wb);
    postures(a, kind, layers);
    for (let i = 0; i < layers.length; i += 2) {
      const c = clips[layers[i]];
      layer(c, now, layers[i + 1], !(a.moving && layers[i] === 'bow'));
    }
    S.hopK += ((hopping ? 1 : 0) - S.hopK) * Math.min(1, dt * 14);
    if (S.hopK > 0.01) layer(clips.jump, a.hop ? a.hop.k * (clips.jump.frames - 1) / FPS : (clips.jump.frames - 1) / FPS, S.hopK);
    // A happy blink (0.65 and up) shuts them too: a lid stopped halfway shows its line across the eye.
    layer(clips.blink, 0, Math.min(1, a.pose.blink / 0.65), false);

    for (let b = 0; b < nb; b++) bones[b].quaternion.fromArray(Q, b * 4);
    movers.forEach((n, i) => bones[at[n]].position.fromArray(H, i * 3));

    // On top: where she looks, a head tilt, the head up (a howl, a stretch), the chatter, the wiggle before a pounce,
    // and the tail.
    const q = a.pose, awake = 1 - a.sleepK;
    const look = (a.moving ? 0 : Math.sin(now * 0.33 + (kind === 'jessi' ? 2 : 1.8)) * 0.4 * awake) + (a.turnHead || 0);
    spin(add.neckYaw, look * 0.4); spin(add.headYaw, look * 0.6);
    spin(add.headRoll, q.lean * 0.35);
    const chatter = a.state === 'chatter' ? Math.sin(now * 34) * 0.04 + 0.15 : 0;
    spin(add.neckUp, -q.up * 0.35); spin(add.headUp, -q.up * 0.25 - chatter);
    spin(add.hipsYaw, a.wiggle || 0);
    // Jessi's plume, over her back, wags whole (asleep, not at all). Pishi's tail sways; laid round her (sitting,
    // asleep) only its end moves, a twitch at the window.
    const n = add.tailYaw.length;
    if (kind === 'jessi') {
      const wag = Math.sin(now * (a.wag > 1 ? 24 : 14)) * 0.5 * Math.min(a.wag || 0, 1.7) * awake;
      add.tailYaw.forEach((t, i) => spin(t, wag * (i < 3 ? 0.4 : 0.25)));
    } else {
      const chat = a.state === 'chatter', sway = chat ? Math.sin(now * 17) * 0.3 : Math.sin(now * (a.sleepK > 0.5 ? 0.6 : 2.2)) * 0.35;
      const free = Math.max(0, 1 - a.sitK - a.sleepK), end = chat ? 0.6 : 0.25;
      add.tailYaw.forEach((t, i) => spin(t, sway * (free * (i < 3 ? 0.4 : 0.25) + (1 - free) * (i >= n - 2 ? end : 0))));
    }
    const puff = a.puffK || 0;
    spin(add.tailUp, -puff * 0.7);
    tail0.scale.set(1 + puff * 0.35, 1, 1 + puff * 0.35);
    lips(a);

    ground(a, groundAt, hopping);
  }

  // What follows from how far her jaw is open. Shut, the inside of her mouth is not drawn (until she is here it is, so
  // that its shader is ready). A cat's lips part in front first; the corners go along only when she opens wide.
  const jaw = bones[at.jaw], corners = bones[at.corners], shut = jaw && new THREE.Quaternion().fromArray(rest, at.jaw * 4);
  function lips(a) {
    if (!inner) return;
    let open = jaw.quaternion.angleTo(shut);
    // Open by about a degree or less, the gap is finer than a pixel and breaks into dark dashes: then it is shut.
    if (open < 0.02) { jaw.quaternion.copy(shut); open = 0; }
    inner.visible = !a.here || open > 0;
    corners?.quaternion.slerpQuaternions(shut, jaw.quaternion, THREE.MathUtils.smootherstep(open, 0.38, 0.52));
  }

  const _pa = [0, 0, 0], _pb = [0, 0, 0], _pc = [0, 0, 0], _pt = [0, 0, 0], _pole = [0, 0, 0], sol = { mid: [0, 0, 0], end: [0, 0, 0], short: 0 };
  const qUp = new THREE.Quaternion(), qLo = new THREE.Quaternion(), qMeta = new THREE.Quaternion(), qPar = new THREE.Quaternion();
  const vA = new THREE.Vector3(), vK = new THREE.Vector3(), vC = new THREE.Vector3(), vK2 = new THREE.Vector3(), vC2 = new THREE.Vector3();
  // The lowest of the probes `keep(owner)` lets through, in world height less the floor's rise ahead (slope, along
  // the facing fx, fz from the middle at root).
  function lowest(keep, root, fx, fz, slope) {
    let lo = Infinity;
    for (let j = 0; j < probes.n; j++) {
      if (!keep(probes.owner[j])) continue;
      const p = probe(j), h = slope ? p[1] - slope * ((p[0] - root.x) * fx + (p[2] - root.z) * fz) : p[1];
      if (h < lo) lo = h;
    }
    return lo;
  }
  const every = () => true;
  let held = null;
  const free = b => !held(b);
  function ground(a, groundAt, hopping) {
    const root = a.root.position, base = a.pos.y, fx = Math.sin(a.facing), fz = Math.cos(a.facing);
    lean.position.set(0, 0, 0); lean.rotation.set(0, 0, 0);
    a.root.updateMatrixWorld(true);
    // The body follows the floor under the paws it stands on: on a stair or a slope it tips and rises to them.
    let n = 0;
    for (let l = 0; l < legs.length; l++) {
      _v.setFromMatrixPosition(legs[l].toe.matrixWorld);
      under[l] = hopping ? 0 : pawFloor(groundAt(_v.x, _v.z, base + 0.06), base) - base;
      if (P[l] > 0.5) { along[n] = (_v.x - root.x) * fx + (_v.z - root.z) * fz; fitG[n++] = under[l]; }
    }
    if (n >= 2) bodyFit(along, fitG, n, 0.6, fit); else { fit.lift = 0; fit.pitch = 0; }
    lean.position.y = fit.lift; lean.rotation.x = -fit.pitch;
    a.root.updateMatrixWorld(true);
    // Nothing of her goes under the floor: what is lowest (planted paws apart, which the floor holds) lifts her. In a
    // hop the floor is the one under her.
    const slope = Math.tan(fit.pitch), floor = hopping ? groundAt(root.x, root.z, base + 0.05) : base + fit.lift;
    held = b => { for (let l = 0; l < legs.length; l++) if (P[l] > 0.5 && legs[l].paw(b)) return true; return false; };
    skinning();
    const lo = lowest(free, root, fx, fz, slope);
    if (lo < floor) { lean.position.y += floor - lo; a.root.updateMatrixWorld(true); skinning(); }
    // Each planted paw on the floor under it: the leg reaches (two bones), the paw keeps its own turn. A paw half
    // planted (between two clips) comes down only partway, but never stays under the floor.
    for (let l = 0; l < legs.length; l++) {
      if (P[l] < 0.02) continue;
      const L = legs[l];
      const gap = base + under[l] - lowest(L.paw, root, 0, 0, 0), d = gap > 0 && P[l] > 0.5 ? gap : gap * P[l];
      if (Math.abs(d) < 0.0005) continue;
      vA.setFromMatrixPosition(L.upper.matrixWorld); vK.setFromMatrixPosition(L.lower.matrixWorld); vC.setFromMatrixPosition(L.meta.matrixWorld);
      vA.toArray(_pa); vK.toArray(_pb); vC.toArray(_pc);
      _pt[0] = vC.x; _pt[1] = vC.y + d; _pt[2] = vC.z;
      _pole[0] = vK.x - vA.x; _pole[1] = vK.y - vA.y; _pole[2] = vK.z - vA.z;
      reach(_pa, _pb, _pc, _pt, _pole, sol);
      vK2.fromArray(sol.mid); vC2.fromArray(sol.end);
      qPar.setFromRotationMatrix(L.upper.parent.matrixWorld);
      qUp.setFromRotationMatrix(L.upper.matrixWorld); qLo.setFromRotationMatrix(L.lower.matrixWorld); qMeta.setFromRotationMatrix(L.meta.matrixWorld);
      _q.setFromUnitVectors(_v.subVectors(vK, vA).normalize(), _w.subVectors(vK2, vA).normalize());
      qUp.premultiply(_q); qLo.premultiply(_q);
      _v.subVectors(vC, vK).applyQuaternion(_q).normalize();
      _q2.setFromUnitVectors(_v, _w.subVectors(vC2, vK2).normalize());
      qLo.premultiply(_q2);
      L.upper.quaternion.copy(qPar.invert()).multiply(qUp);
      L.lower.quaternion.copy(qUp.invert()).multiply(qLo);
      L.meta.quaternion.copy(qLo.invert()).multiply(qMeta);
      L.upper.updateMatrixWorld(true);
    }
  }

  // One held pose (a clip's first frame) as a plain shape in the model's own space, coloured from her pictures and
  // shaded as the house's painted pieces are: for the desk shelf's little figures.
  function still(name) {
    Q.set(rest); H.set(restPlace);
    layer(clips[name], 0, 1);
    for (let b = 0; b < nb; b++) bones[b].quaternion.fromArray(Q, b * 4);
    movers.forEach((n, i) => bones[at[n]].position.fromArray(H, i * 3));
    model.updateMatrixWorld(true);
    const into = new THREE.Matrix4().copy(model.matrixWorld).invert(), parts = [], c = new THREE.Color(), n = new THREE.Vector3();
    for (const mesh of small) {
      const g = mesh.geometry, Pa = g.attributes.position, N = g.attributes.normal, UV = g.attributes.uv, I = g.attributes.skinIndex, W = g.attributes.skinWeight;
      const M = bones.map((b, i) => new THREE.Matrix4().multiplyMatrices(into, b.matrixWorld).multiply(mesh.skeleton.boneInverses[i]).multiply(mesh.bindMatrix));
      const mat = mesh.material, pic = picture(mat.map);
      const pos = new Float32Array(Pa.count * 3), nor = new Float32Array(Pa.count * 3), col = new Float32Array(Pa.count * 3), acc = new THREE.Matrix4();
      for (let v = 0; v < Pa.count; v++) {
        acc.multiplyScalar(0);
        for (let k = 0; k < 4; k++) { const w = W.getComponent(v, k); if (w) for (let e = 0; e < 16; e++) acc.elements[e] += M[I.getComponent(v, k)].elements[e] * w; }
        _v.fromBufferAttribute(Pa, v).applyMatrix4(acc).toArray(pos, v * 3);
        n.fromBufferAttribute(N, v).transformDirection(acc).toArray(nor, v * 3);
        if (pic) pic.at(UV.getX(v), UV.getY(v), c); else c.copy(mat.color);
        const shade = 0.5 + 0.35 * (0.5 + 0.5 * n.y);
        col[v * 3] = c.r * shade; col[v * 3 + 1] = c.g * shade * 0.98; col[v * 3 + 2] = c.b * shade * 0.95;
      }
      const out = new THREE.BufferGeometry();
      out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      out.setAttribute('color', new THREE.BufferAttribute(col, 3));
      out.setIndex(g.index);
      parts.push(out);
    }
    return parts;
  }

  // The lowest point of her skin as she is drawn now, in world height: for the tests.
  const lowestNow = () => { skinning(); return lowest(every, null, 0, 0, 0); };
  // Whether a tap lands on her: asked of the light copy, posed on the same bones and seven times quicker to go through.
  const touched = ray => ray.intersectObjects(small, false).length > 0;
  return { group: lean, meshes, mouth, pose, lips, still, touched, bones, bone, lowest: lowestNow };
}
