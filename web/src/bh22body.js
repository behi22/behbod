import * as THREE from 'three';
import { loadModel } from './model.js';
import { JOINTS } from './pure/bh22.js';
import { reach } from './pure/ik.js';
import { lit, matcap, paintAhead } from './matcap.js';
import { fine } from './bh22fine.js';
import { dots, round, asLight, thinShape } from './bh22lights.js';
import { FACE, WAIST, ring } from './pure/bh22lines.js';
import { makeVacuum, makeHose } from './bh22tools.js';

// BH-22's body (built by blender/build_bh22.py), put into the parts the house already moves (see buildBH22 in
// creatures.js): the body, the dome, the eyes, the antenna's tip, the wheels and its glass of tea, plus its legs, whose hips and
// knees bend every frame so the wheels stay on the floor however the body tips, leans or reels.
const { hip: [HIP, HIP_Y], knee: KNEE, axle: AXLE } = JOINTS, WHEEL_OUT = JOINTS.wheel[0] - AXLE[0], TREAD = 0.0065, RING = 0.0007;

// One of its two files: each part by name, its shapes put into a group of the house's with the page's own looks.
async function open(r2, url, rest) {
  const gltf = await loadModel(url);
  await paintAhead(['plastic', 'rubber', 'metal', 'chrome', 'glass', 'china', 'tea', 'clear'], rest);
  await rest();
  const mats = (r2.looks ??= {
    ...Object.fromEntries(['china', 'tea'].map(k => ['bh_' + k, lit(k, { vertexColors: true })])), ...Object.fromEntries(['plastic', 'rubber', 'metal', 'chrome'].map(k => ['bh_' + k, fine(lit(k, { vertexColors: true }), k === 'chrome' ? matcap('plastic') : null)])),
    bh_glass: lit('glass', { shine: true }), bh_clear: lit('clear', { shine: true }),
    bh_eye: dots(r2.eyeMat),
  });
  gltf.scene.updateMatrixWorld(true);
  const part = name => gltf.scene.getObjectByName(name);
  // A part's shapes, moved into the house's group for it; `at` is where that group sits in the robot.
  function into(name, group, at = [0, 0, 0]) {
    const node = part(name), p = node.getWorldPosition(new THREE.Vector3());
    const holder = new THREE.Group();
    holder.position.set(p.x - at[0], p.y - at[1], p.z - at[2]);
    for (const m of node.isMesh ? [node] : [...node.children]) {
      m.position.set(0, 0, 0); m.rotation.set(0, 0, 0); m.scale.set(1, 1, 1);
      const kind = m.material.name, small = { bh_tip: r2.tipMat, bh_status: r2.statusMat, bh_line: r2.rgb }[kind];
      m.material = small ? round(small, m.geometry, kind === 'bh_tip' ? RING : 0) : mats[kind];
      if (small || kind === 'bh_eye') asLight(m);
      holder.add(m);
    }
    group.add(holder);
    return holder;
  }
  // A part on its own, turning about its own pivot.
  const loose = name => { const g = new THREE.Group(); into(name, g, part(name).getWorldPosition(new THREE.Vector3()).toArray()); return g; };
  return { part, into, loose };
}

// The tools it carries inside, some time after its body: until they are here it finds something else to do. Gives what there
// is to draw, to be made ready before it is first used.
export async function loadBH22Tools(r2, scene, rest) {
  const { loose } = await open(r2, 'assets/bh22tools.glb', rest), vacuum = makeVacuum(r2, loose), hose = makeHose(r2, loose, scene);
  return { groups: [...vacuum.groups, ...hose.groups], use() { r2.vacuum = vacuum; r2.hose = hose; } };
}

export async function loadBH22Body(r2, rest) {
  const { into, loose } = await open(r2, 'assets/bh22.glb', rest);
  into('body', r2.body);
  // Measured from where the dome and the eyes rest: it bobs and looks about, so where they are now is not where they belong.
  const domeAt = new THREE.Vector3(0, JOINTS.dome, 0);
  into('dome', r2.dome, domeAt.toArray());
  into('cup', r2.cup, r2.cup.position.clone().add(domeAt).toArray());
  const eyeAt = new THREE.Vector3(...JOINTS.eye).add(domeAt);
  for (const n of ['eye_L', 'eye_R']) {
    const h = into(n, r2.eye, eyeAt.toArray());
    r2.round.push(...h.children);
  }
  const tipAt = r2.tip.position.clone().add(domeAt);
  into('tip', r2.tip, tipAt.toArray());
  for (const [shape, group] of [[ring(FACE), r2.dome], [ring(WAIST, true), r2.body]]) group.add(asLight(new THREE.Mesh(thinShape(shape), r2.rgb)));
  // It spins about its own axle, then leans.
  r2.wheels.forEach((w, i) => { into(i ? 'wheel_R' : 'wheel_L', w, w.position.toArray()); w.rotation.order = 'ZYX'; });
  // The covers of its two tools: the flaps under its belly and the lid on its top.
  r2.flaps = [loose('flap_front'), loose('flap_back')]; r2.lid = loose('lid');
  r2.flaps[0].position.set(0, 0.1706, 0.056); r2.flaps[1].position.set(0, 0.1706, -0.016); r2.lid.position.set(0.008, 0.1492, -0.0415);
  r2.body.add(...r2.flaps); r2.dome.add(r2.lid);
  // Each leg: the thigh turns at the hip on the body, the shin at the knee on the thigh.
  const legs = [1, -1].map(s => {
    const thigh = new THREE.Group(), shin = new THREE.Group(), n = s > 0 ? 'L' : 'R';
    thigh.position.set(s * HIP, HIP_Y, 0);
    shin.position.set(s * (KNEE[0] - HIP), KNEE[1] - HIP_Y, KNEE[2]);
    r2.body.add(thigh); thigh.add(shin);
    into('thigh_' + n, thigh, [s * HIP, HIP_Y, 0]);
    into('shin_' + n, shin, [s * KNEE[0], KNEE[1], KNEE[2]]);
    shin.name = 'shin_' + n;
    const d0 = new THREE.Vector3(shin.position.x, shin.position.y, shin.position.z).normalize();
    const e0 = new THREE.Vector3(s * (AXLE[0] - KNEE[0]), AXLE[1] - KNEE[1], AXLE[2] - KNEE[2]).normalize();
    return { s, thigh, shin, d0, e0, wheel: r2.wheels[s > 0 ? 0 : 1], sol: { mid: [0, 0, 0], end: [0, 0, 0], short: 0 } };
  });

  const A = new THREE.Vector3(), K = new THREE.Vector3(), C = new THREE.Vector3(), q = new THREE.Quaternion(), qi = new THREE.Quaternion(), qt = new THREE.Quaternion(), v = new THREE.Vector3();
  const a = [0, 0, 0], k = [0, 0, 0], c = [0, 0, 0], t = [0, 0, 0], pole = [0, 0, -1];
  // The wheels stay where they stand on the floor (`lift`: each one's height over it, left then right); the hips go where the
  // body puts them; the knees bend to join them. As the body leans over, so do the wheels, each on the edge of its tread. Gives how far a leg fell short of its wheel's place.
  function stand(lift) {
    let short = 0;
    const lean = r2.body.rotation.z, sin = Math.sin(lean), cos = Math.cos(lean), up = AXLE[1] * cos + TREAD * Math.abs(sin);
    r2.body.updateMatrix();
    q.setFromRotationMatrix(r2.body.matrix);
    for (const L of legs) {
      A.set(L.s * HIP, HIP_Y, 0).applyMatrix4(r2.body.matrix);
      K.set(L.s * KNEE[0], KNEE[1], KNEE[2]).applyMatrix4(r2.body.matrix);
      C.set(L.s * AXLE[0], AXLE[1], AXLE[2]).applyMatrix4(r2.body.matrix);
      A.toArray(a); K.toArray(k); C.toArray(c);
      const out = L.s * WHEEL_OUT;
      t[0] = L.s * AXLE[0] + out * (1 - cos) - AXLE[1] * sin; t[1] = up - out * sin + lift[L.s > 0 ? 0 : 1]; t[2] = AXLE[2];
      reach(a, k, c, t, pole, L.sol);
      short = Math.max(short, L.sol.short);
      // The thigh's turn on the body, then the shin's on the thigh, from their rest directions.
      qi.copy(q).invert();
      v.fromArray(L.sol.mid).sub(A).applyQuaternion(qi).normalize();
      L.thigh.quaternion.setFromUnitVectors(L.d0, v);
      qi.premultiply(qt.copy(L.thigh.quaternion).invert());
      v.fromArray(L.sol.end).sub(K.fromArray(L.sol.mid)).applyQuaternion(qi).normalize();
      L.shin.quaternion.setFromUnitVectors(L.e0, v);
      // A leg that cannot reach (a dive tips the body far over) takes its wheel up with it.
      L.wheel.position.set(L.sol.end[0] + out * cos, L.sol.end[1] + out * sin, L.sol.end[2]); L.wheel.rotation.z = lean;
    }
    return short;
  }
  return { stand };
}
