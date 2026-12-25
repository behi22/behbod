import * as THREE from 'three';
import { loadModel } from './model.js';
import { reach } from './pure/ik.js';
import { clearTail, makeTail } from './pure/pettail.js';
import { nlerp, frameAt, lacking, bodyFit, pawFloor, support, postures } from './pure/petpose.js';
import { wrap } from './pure/petpath.js';
import { stepsInSlices } from './pure/slices.js';
import { lit, paintAhead } from './matcap.js';
import { softWhiskers } from './whiskers.js';
import { makeFeel } from './petfeel.js';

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
const soft = x => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const name3 = n => THREE.PropertyBinding.sanitizeNodeName(n);
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v = new THREE.Vector3(), _w = new THREE.Vector3(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3();

// Built a piece at a time, waiting on `rest()` between: the visitor is already walking about. `small` halves her
// coat's pictures each way, a quarter of the memory: for phones and the lowest quality.
export async function loadPetBody(kind, rest, small = false) {
  const gltf = await loadModel(`assets/pets/${kind}.glb`);
  if (small) await halvePictures(gltf.scene, rest);
  await paintAhead(['coat', 'wet', 'flesh'], rest);
  await rest();
  const { extras } = gltf.parser.json, [turns, places] = await Promise.all([extras.turns, extras.places].map(i => gltf.parser.getDependency('accessor', i)));
  // A plain loop: written with from(), it held a frame for 45 ms.
  const poses = new Float32Array(turns.array.length);
  for (let i = 0; i < poses.length; i++) poses[i] = turns.array[i] / 32767;
  return stepsInSlices(makePetBody(kind, gltf, { ...extras, turns: poses, places: places.array }), { rest });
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
  // And her underside every 2 cm from her throat to her rump, where a stair's edge may touch her between two of those, and
  // her soles and her tail's underside every centimetre: bent, their lowest point is another one.
  const under = new Map();
  for (const [b, list] of near.entries()) if (/^(hips|spine|chest|neck|paw|foot|tail)/.test(bones[b].name)) for (let i = 0; i < list.length; i += 2) {
    const m = meshes[list[i]], v = list[i + 1], { x, y, z } = _v.fromBufferAttribute(m.geometry.attributes.position, v).applyMatrix4(m.bindMatrix), slice = /^[pf]/.test(bones[b].name) ? `${b} ${Math.round(x / 0.01)} ${Math.round(z / 0.01)}` : /^t/.test(bones[b].name) ? `${b} ${Math.round(z / 0.01)}` : Math.round(z / 0.02);
    if (!(under.get(slice)?.y <= y)) under.set(slice, { y, pick: [m, v, b] });
  }
  for (const { pick } of under.values()) picked.push(pick);
  const n = picked.length, out = { n, at: new Float32Array(n * 3), bone: new Uint8Array(n * 4), weight: new Float32Array(n * 4), owner: new Uint8Array(n) };
  picked.forEach(([mesh, v, b], j) => {
    const { position: P, skinIndex: I, skinWeight: W } = mesh.geometry.attributes;
    _v.fromBufferAttribute(P, v).applyMatrix4(mesh.bindMatrix).toArray(out.at, j * 3);
    for (let k = 0; k < 4; k++) { out.bone[j * 4 + k] = I.getComponent(v, k); out.weight[j * 4 + k] = W.getComponent(v, k); }
    out.owner[j] = b;
  });
  return out;
}

function* makePetBody(kind, gltf, book) {
  // Refused here she only stays away, as with a missing file; found out in a frame it would stop the house.
  const none = lacking(book.clips);
  if (none.length) throw new Error(`${kind}.glb has no clip ${none.join(', ')}`);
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

  const legs = book.legs.map(l => {
    const [k, s] = l.split('.'), c = CHAIN[k].map(n => bone(n + '.' + s));
    const meta = at[c[2].name], toe = at[c[3].name];
    return { name: l, front: k === 'front', upper: c[0], lower: c[1], meta: c[2], toe: c[3], chain: new Set([at[c[0].name], at[c[1].name], meta, toe]), paw: b => b === meta || b === toe,
      // The height of the paw's ball over the floor she stands on.
      ball: _v.setFromMatrixPosition(c[3].matrixWorld).y };
  });
  const legBone = new Uint8Array(nb);
  for (const l of legs) for (const b of l.chain) legBone[b] = 1;
  for (const s of ['L', 'R']) legBone[at[name3('shoulder.' + s)]] = 1;

  // The clips, from the file's two tables (build_pets.py, packed): frame by frame, the turn of each bone that moves
  // (others rest), and the places of those that leave theirs.
  const clips = {}, numbers = book.names.map(n => at[name3(n)]);
  for (const [name, ex] of Object.entries(book.clips)) {
    const frames = ex.planted.length, c = { name, frames, loop: ex.loop, at: ex.at, to: ex.to, planted: ex.planted, q: new Array(nb).fill(null), place: movers.map(() => null), partial: name === 'blink', over: !!ex.over, hold: ex.hold, ends: ex.ends, hang: legs.findIndex(l => l.name === ex.hang) };
    ex.bones.forEach((k, i) => { const o = (ex.turns + i * frames) * 4; c.q[numbers[k]] = book.turns.subarray(o, o + frames * 4); });
    ex.movers.forEach((k, i) => { const o = (ex.places + i * frames) * 3; c.place[movers.indexOf(book.names[k])] = book.places.subarray(o, o + frames * 3); });
    clips[name] = c;
  }

  // What rests on the floor is her coat (and Jessi's bow): whiskers give way, and the rest lies inside.
  const probes = yield* findProbes(meshes.filter(m => /_coat$|^bow$/.test(m.material.name)), bones);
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
  // Clip c's place of one of the movers (k counts x, y, z, mover after mover) between two of its frames.
  const placeOf = (c, k, i0, i1, f) => { const tr = c.place[(k / 3) | 0], e = k % 3; return tr ? tr[i0 * 3 + e] + (tr[i1 * 3 + e] - tr[i0 * 3 + e]) * f : restPlace[k]; };
  // Lays clip c at time t over the pose so far, by weight w; `legs` false leaves the legs to what is under.
  function layer(c, t, w, withLegs = true, from = null) {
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
      for (let k = 0; k < H.length; k++) H[k] += (placeOf(c, k, i0, i1, f) - (from && k < 3 ? from[k] : 0) - H[k]) * w;
    }
    if (withLegs && !c.partial) { const fr = f < 0.5 ? i0 : i1; for (let l = 0; l < legs.length; l++) P[l] += (plantedOf(c, fr, l) - P[l]) * w; }
  }

  // A clip that only adds to what she is doing (a head tilt, a bark): the turn of each bone it moves, from rest, on top,
  // and how far her tongue comes out.
  function over(c, t, w) {
    if (!c || w <= 0.002) return;
    frameAt(t, c.frames, FPS, c.loop, F);
    for (let b = 0; b < nb; b++) {
      const tr = c.q[b];
      if (!tr) continue;
      nlerp(T, 0, tr, F[0] * 4, tr, F[1] * 4, F[2]);
      _q.fromArray(rest, b * 4).invert().multiply(_q2.fromArray(T));
      if (_q.w < 0) _q.set(-_q.x, -_q.y, -_q.z, -_q.w);
      _q2.identity().slerp(_q, w); _q.fromArray(Q, b * 4).multiply(_q2).toArray(Q, b * 4);
    }
    for (let k = 3; k < H.length; k++) H[k] += (placeOf(c, k, F[0], F[1], F[2]) - restPlace[k]) * w;
  }

  // Small turns laid on top, each about one of the model's axes as the bone saw it at rest.
  const turns = [];
  const turnOn = (b, axis) => { const t = { b: bone(b), axis: axisIn(b, axis), q: new THREE.Quaternion() }; turns.push(t); return t; };
  const tails = Object.keys(at).filter(n => /^tail\d+$/.test(n)).sort((a, b) => +a.slice(4) - +b.slice(4));
  const add = {
    // Bent round a turn: the hips one way, the chest the other, the back between them sharing it out.
    hipsBend: turnOn('hips', Y), bend: ['spine1', 'spine2', 'chest'].map(n => turnOn(n, Y)),
    neckYaw: turnOn('neck2', Y), headYaw: turnOn('head', Y), headRoll: turnOn('head', Z),
    curl: ['spine1', 'spine2', 'chest'].map(n => turnOn(n, X)), neckUp: turnOn('neck1', X), headUp: turnOn('head', X), hipsYaw: turnOn('hips', Y), hipsUp: turnOn('hips', X),
    tailYaw: tails.map(n => turnOn(n, Y)), tailUp: turnOn(tails[0], X), jaw: turnOn('jaw', X),
  };
  // What she never stops doing: breathing (slower asleep, quicker for a while after a run; only the coat over her ribs
  // swells, by its share of the skin), an ear that flicks, a paw that twitches in her sleep.
  const ribs = [['chest', 1], ['spine2', 1], ['spine1', 0.7]].map(([n, k]) => ({ inv: meshes[0].skeleton.boneInverses[at[n]], own: meshes[0].skeleton.boneInverses[at[n]].clone(), k }));
  const ears = ['ear1.L', 'ear1.R'].map(n => turnOn(n, kind === 'jessi' ? Z : Y)), wrists = legs.map(l => turnOn(l.meta.name, X));
  const alive = { breath: 0, puffed: 0, ear: 0, earT: 9, earIn: 2, paw: 0, pawT: 9, pawIn: 6 }, some = (a, b) => a + (b - a) * Math.random(), ease01 = k => { k = Math.min(1, Math.max(0, k)); return k * k * (3 - 2 * k); };
  function live(a, dt, own) {
    const L = alive, asleep = a.sleepK;
    L.puffed = Math.min(1, Math.max(0, L.puffed + dt * (a.m.v > 1.2 ? 0.25 : -0.06)));
    L.breath = (L.breath + dt * (0.42 - 0.14 * asleep + 1.1 * L.puffed) * (a.calm || 1)) % 1;
    const p = L.breath, full = p < 0.4 ? ease01(p / 0.4) : 1 - ease01((p - 0.4) / 0.42), s = full * (0.04 + 0.09 * asleep + 0.03 * L.puffed);
    for (const r of ribs) r.inv.makeScale(1 + s * r.k, 1, 1 + s * r.k).multiply(r.own);
    L.earT += dt; L.pawT += dt;
    if ((L.earIn -= dt) < 0) { L.earIn = some(3, 11); L.earT = 0; L.ear = some(0, 2) | 0; }
    if (L.earT < 0.36) spin(ears[L.ear], (L.ear ? -1 : 1) * (kind === 'jessi' ? 0.16 : 0.5) * Math.abs(Math.sin(L.earT / 0.18 * Math.PI)) * own);
    if ((L.pawIn -= dt) < 0) { L.pawIn = some(7, 20); L.pawT = 0; L.paw = some(0, 4) | 0; }
    if (L.pawT < 0.6 && asleep === 1) spin(wrists[L.paw], 0.22 * Math.sin(L.pawT * 38) * Math.sin(L.pawT / 0.6 * Math.PI) * own);
  }
  const spin = (t, angle) => { t.q.setFromAxisAngle(t.axis, angle); t.b.quaternion.multiply(t.q); };
  const tail0 = bone(tails[0]), feel = makeFeel(kind, bone, meshes.find(m => m.material.name.endsWith('_coat')), turnOn, spin);

  const lean = new THREE.Group();
  lean.add(model);
  const mouth = bone('mouth');
  const hairs = meshes.find(m => m.material.name === 'whisker'), inner = meshes.find(m => m.material.name === 'mouth');
  if (hairs) softWhiskers(hairs);
  const gaits = ['walk', 'trot', 'run'].map(n => clips[n]), layers = [];
  const fit = { lift: 0, pitch: 0 }, along = new Float32Array(legs.length), under = new Float32Array(legs.length), fitG = new Float32Array(legs.length);
  const S = { sinkHips: 0, sinkChest: 0, over: [0, 0], onEdges: 0, going: 0 }, clear = [0, 0];
  // Each paw's way off the clip's own place, across the floor and round: held while the paw is down, let go in the air.
  const off = legs.map(() => ({ x: 0, z: 0, yaw: 0, held: false, hx: 0, hz: 0 }));
  // After a time without a pose she may be somewhere else: her paws are set down anew where she is.
  const pawsAnew = () => { for (const o of off) { o.held = false; o.x = o.z = o.yaw = 0; } };

  // One frame: the pose from the behaviour's numbers (a is the resident), then the ground pass;
  // groundAt(x, z, feet) reads the floor plan.
  function pose(a, dt, now, groundAt) {
    const g = a.m, [, w1, w2] = g.mix, gp = g.paws.phase;
    g.clips = clips;
    Q.set(rest); H.set(restPlace); P.fill(0);
    layer(clips.stand, 0, 1);
    const A = w2 > 0 ? 1 : 0, B = A + 1, k = A ? w2 : w1;
    // Two gaits at the same point in the stride: the first by m(1-k)/(1-mk), then the second by mk, makes
    // stand(1-m) + first m(1-k) + second mk.
    const wb = g.k * k, wa = wb < 0.999 ? (g.k * (1 - k)) / (1 - wb) : 0;
    layer(gaits[A], gp * gaits[A].frames / FPS, wa); layer(gaits[B], gp * gaits[B].frames / FPS, wb);
    // Creeping (`a.sneak`, 0 to 1): her own low walk over the common one, in step with it, and as low when she stops.
    if (a.sneak && clips.creep) { layer(clips.creep, gp * clips.creep.frames / FPS, g.k * a.sneak); layer(clips.crouch, 0, (1 - g.k) * a.sneak); }
    // How she stays, or the way she is going from one such pose to the next.
    if (g.way) layer(clips[g.way.name], g.way.t, 1); else if (g.pose !== 'stand') layer(clips[g.pose], 0, 1);
    if (g.perched) layer(clips.sit, 0, g.perched);
    postures(a, kind, layers);
    for (let i = 0; i < layers.length; i += 2) {
      const c = clips[layers[i]];
      layer(c, now, layers[i + 1], !(a.moving && layers[i] === 'bow'));
    }
    if (g.past) layer(clips[g.past.name], g.past.t, g.past.w, true, g.past.from);
    if (g.clip) layer(clips[g.clip.name], g.clip.t, g.clip.w);
    for (const o of g.overs) over(clips[o.name], o.t, o.w);
    // A happy blink (0.65 and up) shuts them too: a lid stopped halfway shows its line across the eye.
    layer(clips.blink, 0, Math.min(1, Math.max(a.pose.blink / 0.65, feel.lids)), false);

    for (let b = 0; b < nb; b++) bones[b].quaternion.fromArray(Q, b * 4);
    movers.forEach((n, i) => bones[at[n]].position.fromArray(H, i * 3));

    // On top: where she looks, a head tilt, the head up (a howl, a stretch), the wiggle before a pounce, and
    // the tail.
    // A clip has its own head and tail: no looking about and no wagging on top of it.
    const q = a.pose, own = 1 - Math.max(g.clip ? g.clip.w : 0, g.past ? g.past.w : 0), awake = (1 - a.sleepK) * own;
    const bent = wrap(g.chest - g.hips);
    spin(add.hipsBend, -bent / 2);
    for (const t of add.bend) spin(t, bent / 3);
    // Curling, her hips give back half of it: hips and chest stay on the line the jump goes by.
    if (g.flex) { spin(add.hipsUp, -g.flex / 2); for (const t of add.curl) spin(t, g.flex / 3); }
    const look = g.ahead * own + (a.moving || g.look !== null ? 0 : Math.sin(now * 0.33 + (kind === 'jessi' ? 2 : 1.8)) * 0.4 * awake) + (a.turnHead || 0);
    spin(add.neckYaw, look * 0.4); spin(add.headYaw, look * 0.6);
    spin(add.headRoll, q.lean * 0.35);
    spin(add.neckUp, -q.up * 0.35 - g.nod * 0.5); spin(add.headUp, -q.up * 0.25 - g.nod * 0.4);
    spin(add.hipsYaw, a.wiggle || 0);
    live(a, dt, own);
    // Jessi's plume, over her back, wags whole (asleep, not at all). Pishi's tail sways; laid round her (sitting,
    // asleep) only its end moves. Off a wall behind her it swings to the free side.
    const n = add.tailYaw.length;
    if (kind === 'jessi') {
      const wag = Math.sin(now * (a.wag > 1 ? 24 : 14)) * 0.5 * Math.min(a.wag || 0, 1.7) * awake;
      add.tailYaw.forEach((t, i) => spin(t, wag * (i < 3 ? 0.4 : 0.25)));
    } else {
      const sway = Math.sin(now * (a.sleepK > 0.5 ? 0.6 : 2.2)) * 0.35 * own;
      // Laid down, its end flicks now and then, not all the time.
      const free = 1 - g.down, end = 0.3 * Math.max(0.12, Math.sin(now * 0.37 + Math.sin(now * 0.11) * 2));
      add.tailYaw.forEach((t, i) => spin(t, sway * (free * (i < 3 ? 0.4 : 0.25) + (1 - free) * (i >= n - 2 ? end : 0)) + (i < 3 ? g.tail * free * own / 3 : 0)));
    }
    const puff = a.puffK || 0;
    // Up a little as her back rounds, or its end would go into the floor.
    spin(add.tailUp, Math.max(0, g.flex) * 0.6 - puff * 0.7);
    // With something in her mouth (`want.open`, degrees) her jaw stands open at least so far, whatever else it does.
    const holds = q.open / 57.3 - jaw.quaternion.angleTo(shut);
    if (holds > 0) spin(add.jaw, holds);
    tail0.scale.set(1 + puff * 0.35, 1, 1 + puff * 0.35);
    feel.lay(a, dt, now, 1 - g.down);
    lips(a);

    ground(a, dt, groundAt);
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
  const qToe = new THREE.Quaternion(), qSwing = new THREE.Quaternion(), qRoll = new THREE.Quaternion(), qFull = new THREE.Quaternion();
  const qTurn = new THREE.Quaternion(), vT = new THREE.Vector3();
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
  // Her tail lies on the floor (its height `floor` under the middle, rising ahead by `slope`), never in it: each bone
  // that would go under tips up just enough, and the rest of the tail keeps its line. On stairs `rim(along)` is that floor;
  // `lies(x, z)`: what is higher there, a rug she stands beside or astride.
  const _root = [0, 0, 0], lines = tails.map(() => [0, 0, 0]), lens = tails.map(() => 0.03), tailDid = makeTail(tails.length);
  const tailBones = tails.map((n, k) => ({ b: bone(n), i: at[n], own: [...probes.owner.keys()].filter(j => probes.owner[j] === at[n] || probes.owner[j] === at[tails[k + 1]]) }));
  function tailOn(floor, root, fx, fz, slope, rim = null, lies = null) {
    for (let k = 0; k < tailBones.length; k++) {
      const { b, i, own } = tailBones[k], next = tailBones[k + 1]?.b;
      _v.setFromMatrixPosition(b.matrixWorld);
      if (next) _y.setFromMatrixPosition(next.matrixWorld).sub(_v); else _y.setFromMatrixColumn(b.matrixWorld, 1).setLength(0.03);
      const len = _y.length(), flat = Math.hypot(_y.x, _y.z); if (flat < 1e-4) continue;
      let up = 0;
      const bed = lies ? Math.max(lies(_v.x, _v.z), lies(_v.x + _y.x, _v.z + _y.z)) : -Infinity;
      for (const j of own) {
        const p = probe(j), t = ((p[0] - _v.x) * _y.x + (p[1] - _v.y) * _y.y + (p[2] - _v.z) * _y.z) / (len * len);
        // What is just past the end of this bone goes with it, the rest of that bone by itself.
        if (t <= 0.3 || (t > 1.6 && probes.owner[j] !== i)) continue;
        const along = (p[0] - root.x) * fx + (p[2] - root.z) * fz;
        up = Math.max(up, (Math.max(bed, rim ? rim(along) : floor + slope * along) - p[1]) / Math.min(1, t));
      }
      if (up < 1e-4) continue;
      _x.set(-_y.z / flat, 0, _y.x / flat);
      qSwing.setFromAxisAngle(_x, Math.asin(Math.min(1, (_y.y + up) / len)) - Math.asin(_y.y / len));
      swing(k);
    }
  }
  // Bone k of her tail turned by qSwing in the world, the rest of it keeping its line.
  function swing(k) {
    const { b } = tailBones[k], next = tailBones[k + 1]?.b;
    b.parent.getWorldQuaternion(_q); _q2.copy(_q).invert();
    b.quaternion.premultiply(_q).premultiply(qSwing).premultiply(_q2);
    if (next) { b.updateWorldMatrix(false, false); b.getWorldQuaternion(_q); _q2.copy(_q).invert(); next.quaternion.premultiply(_q).premultiply(qSwing.invert()).premultiply(_q2); }
    b.updateMatrixWorld(true);
    for (let n = k; n < tailBones.length; n++) { const { i } = tailBones[n]; _sm.multiplyMatrices(bones[i].matrixWorld, boneInv[i]).toArray(skinM, i * 16); }
  }
  // Up on something small (`w` of the way) it hangs down behind her instead, its end `aside` to her left. HANG: how far each
  // bone of it points down.
  const HANG = [0.15, 0.55, 0.95, 1.25, 1.3, 1.05, 0.5, -0.1];
  function tailDown(th, aside, w) {
    for (let k = 0; k < tailBones.length; k++) {
      const { b } = tailBones[k], next = tailBones[k + 1]?.b, way = th + Math.PI - aside * (k + 1) / tailBones.length, dn = HANG[k];
      if (next) _y.setFromMatrixPosition(next.matrixWorld).sub(_v.setFromMatrixPosition(b.matrixWorld)); else _y.setFromMatrixColumn(b.matrixWorld, 1);
      _x.set(Math.sin(way) * Math.cos(dn), -Math.sin(dn), Math.cos(way) * Math.cos(dn));
      qSwing.setFromUnitVectors(_y.normalize(), _x).slerp(qFull.identity(), 1 - w);
      swing(k);
    }
  }
  // And out of what stands round her (`solid`).
  function tailPast(solid, dt) {
    _v.setFromMatrixPosition(tail0.matrixWorld).toArray(_root);
    tailBones.forEach(({ b }, k) => {
      const next = tailBones[k + 1]?.b;
      if (next) { _y.setFromMatrixPosition(next.matrixWorld).sub(_v.setFromMatrixPosition(b.matrixWorld)); lens[k] = _y.length(); } else _y.setFromMatrixColumn(b.matrixWorld, 1);
      _y.normalize().toArray(lines[k]);
    });
    if (!clearTail(_root, lines, lens, solid, tailDid, dt)) return;
    for (let k = 0; k < tailBones.length; k++) {
      const { b } = tailBones[k], next = tailBones[k + 1]?.b;
      if (next) _y.setFromMatrixPosition(next.matrixWorld).sub(_v.setFromMatrixPosition(b.matrixWorld)); else _y.setFromMatrixColumn(b.matrixWorld, 1);
      qSwing.setFromUnitVectors(_y.normalize(), _x.fromArray(lines[k]));
      if (Math.abs(qSwing.w) < 1 - 1e-9) swing(k);
    }
  }
  // The body's lift and pitch with the hips and the chest at these heights.
  function ride(hipsY, chestY, b, base) {
    const rise = (chestY - hipsY) / (b.chest + b.hips);
    fit.pitch = Math.atan(rise); fit.lift = hipsY + rise * b.hips - base;
  }
  // At the end of a long step the heel comes up and the leg reaches further, the paw still flat: `v`, from the ball of
  // the paw to the heel, swung towards the top of the leg (`top`, from the ball) until the leg (of `len`) is long enough.
  const ROLL = 0.85;
  let heel = 0;
  function roll(v, top, len) {
    if (_x.subVectors(top, v).length() <= len) return false;
    const h = v.length(); _y.copy(v).divideScalar(h); _z.copy(top).normalize();
    qFull.setFromUnitVectors(_y, _z);
    let a = 0, b = 1;
    for (let i = 0; i < 7; i++) { const t = (a + b) / 2; qRoll.identity().slerp(qFull, t); if (_x.copy(_y).applyQuaternion(qRoll).multiplyScalar(h).sub(top).length() > len) a = t; else b = t; }
    qRoll.identity().slerp(qFull, Math.min(b, ROLL)); v.applyQuaternion(qRoll);
    heel = Math.min(1, b / ROLL);
    return true;
  }
  // The body set at its lift and pitch, turned about a point h up, so the tops of her legs stay over her paws on a slope.
  function tilt(h) {
    lean.rotation.x = -fit.pitch;
    lean.position.y = fit.lift + h * (1 - Math.cos(fit.pitch)); lean.position.z = h * Math.sin(fit.pitch);
  }
  // How far the top of leg l must come down for its paw to be in reach, the leg just short of straight. As she sets off on
  // the flat, a paw on its way asks for it only as it comes down: it would pull her chest down with a jerk.
  function sink(l, g) {
    const L = legs[l], p = g.paws.paws[l];
    vA.setFromMatrixPosition(L.upper.matrixWorld); vK.setFromMatrixPosition(L.lower.matrixWorld); vC.setFromMatrixPosition(L.meta.matrixWorld); vT.setFromMatrixPosition(L.toe.matrixWorld);
    const R = (vA.distanceTo(vK) + vK.distanceTo(vC)) * 0.99;
    _v.subVectors(vC, vT).applyAxisAngle(Y, wrap(p.yaw - (L.front ? g.chest : g.hips)));
    const h = Math.hypot(p.x + _v.x - vA.x, p.z + _v.z - vA.z), top = p.y + L.ball + _v.y + Math.sqrt(Math.max(0, R * R - h * h));
    return Math.max(0, Math.min(g.build.crouch, vA.y - top)) * (p.down ? 1 : Math.max(g.onStairs, soft(S.going), 0.6 * soft(2 * p.s - 1)));
  }
  // How far her hips and her chest must come up, [hips, chest], for the stairs' edges to stay out of her: whatever part of
  // her trunk is under one lifts the end it is nearer to more.
  function clearOf(rim, root, fx, fz, { hips, chest }, out) {
    out[0] = out[1] = 0;
    for (let n = 0; n < 3; n++) for (let j = 0; j < probes.n; j++) {
      if (!free(probes.owner[j])) continue;
      const p = probe(j), along = (p[0] - root.x) * fx + (p[2] - root.z) * fz, u = Math.min(1, Math.max(0, (along + hips) / (hips + chest)));
      const short = rim(along) + 0.004 - p[1] - out[0] * (1 - u) - out[1] * u;
      if (short > 0) { const w = short / ((1 - u) ** 2 + u * u); out[0] += w * (1 - u); out[1] += w * u; }
    }
    return out;
  }
  const every = () => true;
  let held = null;
  const isTail = new Uint8Array(nb); for (const n of tails) isTail[at[n]] = 1;
  const free = b => !isTail[b] && !held(b);
  function ground(a, dt, groundAt) {
    const letGo = Math.exp(-dt * 12), root = a.root.position, base = a.pos.y, fx = Math.sin(a.facing), fz = Math.cos(a.facing);
    lean.position.set(0, 0, 0); lean.rotation.set(0, 0, 0);
    a.root.updateMatrixWorld(true);
    // Walking, her hips and her chest ride over the floor each at its own height (the stairs smoothed into a slope)
    // and she leans into a bend. Still, the body follows the floor under the paws it stands on.
    const g = a.m, walks = g.stepping, flies = g.jump || a.riding;
    let slope = 0, floor = base;
    if (walks) {
      const b = g.build;
      if (flies) { fit.pitch = g.pitch; fit.lift = 0; } else ride(g.hipsY, g.chestY, b, base);
      slope = Math.tan(fit.pitch); floor = base + fit.lift;
      for (let l = 0; l < legs.length; l++) under[l] = g.paws.paws[l].y - base;
      // She sinks over a paw her leg would not reach, hips and chest each as far as they must, and comes up slower.
      tilt(b.high); lean.rotation.z = g.roll;
      a.root.updateMatrixWorld(true);
      // Two seconds until she is well on her way.
      S.going = g.mode === 'walk' ? Math.min(1, S.going + dt / 2) : 0;
      const hips = Math.max(sink(2, g), sink(3, g)), chest = Math.max(sink(0, g), sink(1, g));
      if (flies) S.sinkHips = S.sinkChest = 0;
      S.sinkHips += (hips - S.sinkHips) * (hips > S.sinkHips ? 1 - Math.exp(-dt * 30) : 1 - Math.exp(-dt * 5));
      S.sinkChest += (chest - S.sinkChest) * (chest > S.sinkChest ? 1 - Math.exp(-dt * 30) : 1 - Math.exp(-dt * 5));
      if (!flies) ride(g.hipsY - S.sinkHips, g.chestY - S.sinkChest, b, base);
    } else {
      S.sinkHips = S.sinkChest = S.going = 0;
      let n = 0;
      for (let l = 0; l < legs.length; l++) {
        _v.setFromMatrixPosition(legs[l].toe.matrixWorld);
        under[l] = pawFloor(groundAt(_v.x, _v.z, base + 0.06), base) - base;
        if (P[l] > 0.5) { along[n] = (_v.x - root.x) * fx + (_v.z - root.z) * fz; fitG[n++] = under[l]; }
      }
      if (n >= 2) bodyFit(along, fitG, n, 0.6, fit); else { fit.lift = 0; fit.pitch = 0; }
      slope = Math.tan(fit.pitch); floor = base + fit.lift;
    }
    tilt(walks ? g.build.high : 0); lean.rotation.z = walks ? g.roll : a.bank || 0;
    a.root.updateMatrixWorld(true);
    // Nothing of her goes under the floor: what is lowest (planted paws apart, which the floor holds, walking the legs,
    // which are about to be set, the leg a clip hangs over an edge, and her tail, which bends) lifts her.
    const over = clips[g.clip?.name]?.hang ?? -1;
    held = b => { for (let l = 0; l < legs.length; l++) if (walks ? legBone[b] : P[l] > 0.5 && legs[l].paw(b)) return true; return !walks && over >= 0 && legs[over].chain.has(b); };
    skinning();
    // On a way with stairs she rides over their edges, and springs from tread to tread; setting off or stopping astride one
    // she comes up to that, and down from it, bit by bit.
    const rim = walks && g.steep && g.mode === 'walk' ? along => g.rimAt(g.s + along) : null;
    S.onEdges = rim ? S.onEdges + (1 - S.onEdges) * (1 - Math.exp(-dt * 10)) : 0;
    if (rim) clearOf(rim, root, fx, fz, g.build, clear);
    for (const k of [0, 1]) S.over[k] = rim ? clear[k] * S.onEdges + g.hop[k] : walks && !flies ? S.over[k] * letGo : 0;
    if (rim || S.over[0] + S.over[1] > 1e-4) {
      ride(g.hipsY - S.sinkHips + S.over[0], g.chestY - S.sinkChest + S.over[1], g.build, base);
      if (rim) { slope = Math.tan(fit.pitch); floor = base + fit.lift; }
      tilt(g.build.high); a.root.updateMatrixWorld(true); skinning();
    }
    // Banked on something soft and sloping (my lap), she sinks into it instead.
    const banked = a.bank > 0.01, lo = flies || banked || rim ? Infinity : lowest(free, root, fx, fz, slope);
    if (lo < floor) { lean.position.y += floor - lo; a.root.updateMatrixWorld(true); skinning(); }
    // Twice: what one bone's tip leaves in the floor (half over on her side, in the air) the second look finds.
    if (g.perched) tailDown(g.hips, g.aside, g.perched);
    if (!banked) for (let n = 2; n--;) tailOn(floor - g.below, root, fx, fz, flies ? 0 : slope, rim, flies || rim ? null : (x, z) => groundAt(x, z, base + 0.03));
    if (!banked) tailPast(g.solid, dt);
    // Each planted paw on the floor under it: the leg reaches (two bones), the paw keeps its own turn. A paw half
    // planted (between two clips) comes down only partway, but never stays under the floor.
    for (let l = 0; l < legs.length; l++) {
      const L = legs[l], o = off[l], p = g.paws.paws[l];
      vT.setFromMatrixPosition(L.toe.matrixWorld);
      if (walks) { o.x = p.x - vT.x; o.z = p.z - vT.z; o.yaw = wrap(p.yaw - (L.front ? g.chest : g.hips)); o.held = false; }
      else if (P[l] > 0.5) {
        // Put down elsewhere by hand (the tests do), she does not leave her paws behind.
        if (o.held && Math.hypot(o.hx - vT.x, o.hz - vT.z) > 0.3) { o.held = false; o.x = o.z = 0; }
        if (!o.held) { o.held = true; o.hx = vT.x + o.x; o.hz = vT.z + o.z; }
        o.x = o.hx - vT.x; o.z = o.hz - vT.z;
      } else { o.held = false; o.x *= letGo; o.z *= letGo; o.yaw *= letGo; }
      if (!walks) { p.x = vT.x + o.x; p.z = vT.z + o.z; p.y = base + under[l]; p.down = true; p.full = 0; }
      const share = walks ? 1 : P[l];
      // Not planted over a level floor, the body's own height keeps a paw out of it; over a rug's edge its own floor does.
      const uneven = !walks && under[l] > fit.lift + slope * ((vT.x - root.x) * fx + (vT.z - root.z) * fz) + 0.001;
      if (share < 0.02 && !uneven && Math.abs(o.x) + Math.abs(o.z) < 0.0005) continue;
      // On something small, her chest and her hips tipped up as she sits there, her paws lie level all the same.
      const flat = walks ? g.perched : 0, gap = base + under[l] - (flat ? (vT.y - L.ball) * flat : 0) - (flat < 1 ? lowest(L.paw, root, 0, 0, 0) * (1 - flat) : 0), d = gap > 0 && (share > 0.5 || uneven) ? gap : gap * share;
      vA.setFromMatrixPosition(L.upper.matrixWorld); vK.setFromMatrixPosition(L.lower.matrixWorld); vC.setFromMatrixPosition(L.meta.matrixWorld);
      // The paw turned to lie as it was set down, the wrist going round over it.
      qTurn.setFromAxisAngle(Y, o.yaw);
      if (flat) qTurn.multiply(_q.setFromAxisAngle(_v.set(fz, 0, -fx), (g.pitch + (L.front ? -0.5 : 0.5) * g.flex) * flat));
      _v.subVectors(vC, vT).applyQuaternion(qTurn);
      const rolled = walks && roll(_v, _w.set(vA.x - vT.x - o.x, vA.y - vT.y - d, vA.z - vT.z - o.z), (vA.distanceTo(vK) + vK.distanceTo(vC)) * 0.995);
      if (walks) p.full = rolled ? heel : 0;
      if (rolled) qToe.setFromRotationMatrix(L.toe.matrixWorld).premultiply(qTurn);
      vC2.set(vT.x + o.x + _v.x, vT.y + d + _v.y, vT.z + o.z + _v.z);
      // Passing close under her on the stairs, a paw in the air hangs from its wrist, a hind one from its hock behind it, so
      // the leg need not fold flat.
      const hangs = walks && !p.down && !rolled ? g.onStairs * soft(Math.min(p.s / 0.2, (1 - p.s) / 0.3, (0.8 - vC2.distanceTo(vA) / (vA.distanceTo(vK) + vK.distanceTo(vC))) / 0.25)) : 0;
      if (hangs > 0.001) {
        const th = L.front ? g.chest : g.hips, sx = Math.sin(th), sz = Math.cos(th);
        qRoll.setFromAxisAngle(_w.set(sz, 0, -sx), (Math.atan2(_v.y, _v.x * sx + _v.z * sz) - (L.front ? 0.9 : 2.3)) * hangs);
        vC2.sub(_v).add(_v.applyQuaternion(qRoll));
      }
      vC2.toArray(_pt);
      // The whole leg swung to its new line first, so the elbow and the knee keep to their own side of it.
      qSwing.setFromUnitVectors(_x.subVectors(vC, vA).normalize(), _y.subVectors(vC2, vA).normalize());
      vK.sub(vA).applyQuaternion(qSwing).add(vA); vC.sub(vA).applyQuaternion(qSwing).add(vA);
      vA.toArray(_pa); vK.toArray(_pb); vC.toArray(_pc);
      _pole[0] = vK.x - vA.x; _pole[1] = vK.y - vA.y; _pole[2] = vK.z - vA.z;
      reach(_pa, _pb, _pc, _pt, _pole, sol);
      vK2.fromArray(sol.mid); vC2.fromArray(sol.end);
      qPar.setFromRotationMatrix(L.upper.parent.matrixWorld);
      qUp.setFromRotationMatrix(L.upper.matrixWorld); qLo.setFromRotationMatrix(L.lower.matrixWorld); qMeta.setFromRotationMatrix(L.meta.matrixWorld).premultiply(qTurn);
      if (rolled || hangs > 0.001) qMeta.premultiply(qRoll);
      _q.setFromUnitVectors(_v.subVectors(vK, vA).normalize(), _w.subVectors(vK2, vA).normalize());
      _q.multiply(qSwing); qUp.premultiply(_q); qLo.premultiply(_q); _q.multiply(qSwing.invert());
      _v.subVectors(vC, vK).applyQuaternion(_q).normalize();
      _q2.setFromUnitVectors(_v, _w.subVectors(vC2, vK2).normalize());
      qLo.premultiply(_q2);
      L.upper.quaternion.copy(qPar.invert()).multiply(qUp);
      L.lower.quaternion.copy(qUp.invert()).multiply(qLo);
      L.meta.quaternion.copy(qLo.invert()).multiply(qMeta);
      if (rolled) L.toe.quaternion.copy(qMeta.invert()).multiply(qToe);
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
  return { group: lean, meshes, mouth, pose, pawsAnew, lips, still, touched, bones, bone, feel, lowest: lowestNow, get breath() { return alive.breath; } };
}
