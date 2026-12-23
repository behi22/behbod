import * as THREE from 'three';
import { loadModel } from './model.js';
import { JOINTS } from './pure/bh22.js';
import { reach } from './pure/ik.js';
import { lit, paintAhead } from './matcap.js';
import { dots, watchThin } from './bh22lights.js';

// BH-22's body (built by blender/build_bh22.py), put into the parts the house already moves (see buildBH22 in
// creatures.js): the body, the dome, the eyes, the antenna's tip, the wheels and its glass of tea, plus its legs, whose hips and knees
// bend every frame so the wheels stay on the floor however the body tips, leans or reels.
const { hip: [HIP, HIP_Y], knee: KNEE, axle: AXLE } = JOINTS, WHEEL_OUT = JOINTS.wheel[0] - AXLE[0];

export async function loadBH22Body(r2, rest) {
  const gltf = await loadModel('assets/bh22.glb');
  await paintAhead(['plastic', 'rubber', 'metal', 'chrome', 'glass', 'china', 'tea', 'clear'], rest);
  await rest();
  const mats = {
    ...Object.fromEntries(['plastic', 'rubber', 'metal', 'chrome', 'china', 'tea'].map(k => ['bh_' + k, lit(k, { vertexColors: true })])), bh_glass: lit('glass', { shine: true }), bh_clear: lit('clear', { shine: true }),
    bh_eye: dots(r2.eyeMat), bh_line: r2.rgb, bh_tip: r2.tipMat, bh_status: r2.statusMat,
  };
  const part = name => gltf.scene.getObjectByName(name);
  // A part's shapes, moved into the house's group for it; `at` is where that group sits in the robot.
  function into(name, group, at = [0, 0, 0]) {
    const node = part(name), p = node.getWorldPosition(new THREE.Vector3());
    const holder = new THREE.Group();
    holder.position.set(p.x - at[0], p.y - at[1], p.z - at[2]);
    for (const m of node.isMesh ? [node] : [...node.children]) {
      m.position.set(0, 0, 0); m.rotation.set(0, 0, 0); m.scale.set(1, 1, 1);
      m.material = mats[m.material.name];
      holder.add(m);
    }
    group.add(holder);
    return holder;
  }
  gltf.scene.updateMatrixWorld(true);
  into('body', r2.body);
  watchThin(into('waistline', r2.body));
  // Measured from where the dome rests: it bobs, so where it is now is not where it belongs.
  const domeAt = new THREE.Vector3(0, JOINTS.dome, 0);
  into('dome', r2.dome, domeAt.toArray());
  watchThin(into('faceline', r2.dome, domeAt.toArray()));
  into('cup', r2.cup, r2.cup.position.clone().add(domeAt).toArray());
  const eyeAt = r2.eye.position.clone().add(domeAt);
  for (const n of ['eye_L', 'eye_R']) {
    const h = into(n, r2.eye, eyeAt.toArray());
    r2.round.push(...h.children);
  }
  const tipAt = r2.tip.position.clone().add(domeAt);
  into('tip', r2.tip, tipAt.toArray());
  r2.wheels.forEach((w, i) => into(i ? 'wheel_R' : 'wheel_L', w, w.position.toArray()));
  // Each leg: the thigh turns at the hip on the body, the shin at the knee on the thigh.
  const legs = [1, -1].map(s => {
    const thigh = new THREE.Group(), shin = new THREE.Group(), n = s > 0 ? 'L' : 'R';
    thigh.position.set(s * HIP, HIP_Y, 0);
    shin.position.set(s * (KNEE[0] - HIP), KNEE[1] - HIP_Y, KNEE[2]);
    r2.body.add(thigh); thigh.add(shin);
    into('thigh_' + n, thigh, [s * HIP, HIP_Y, 0]);
    into('shin_' + n, shin, [s * KNEE[0], KNEE[1], KNEE[2]]);
    const d0 = new THREE.Vector3(shin.position.x, shin.position.y, shin.position.z).normalize();
    const e0 = new THREE.Vector3(s * (AXLE[0] - KNEE[0]), AXLE[1] - KNEE[1], AXLE[2] - KNEE[2]).normalize();
    return { s, thigh, shin, d0, e0, wheel: r2.wheels[s > 0 ? 0 : 1], sol: { mid: [0, 0, 0], end: [0, 0, 0], short: 0 } };
  });

  const A = new THREE.Vector3(), K = new THREE.Vector3(), C = new THREE.Vector3(), q = new THREE.Quaternion(), qi = new THREE.Quaternion(), qt = new THREE.Quaternion(), v = new THREE.Vector3();
  const a = [0, 0, 0], k = [0, 0, 0], c = [0, 0, 0], t = [0, 0, 0], pole = [0, 0, -1];
  // The wheels stay where they stand on the floor; the hips go where the body puts them; the knees bend to join them.
  function stand() {
    r2.body.updateMatrix();
    q.setFromRotationMatrix(r2.body.matrix);
    for (const L of legs) {
      A.set(L.s * HIP, HIP_Y, 0).applyMatrix4(r2.body.matrix);
      K.set(L.s * KNEE[0], KNEE[1], KNEE[2]).applyMatrix4(r2.body.matrix);
      C.set(L.s * AXLE[0], AXLE[1], AXLE[2]).applyMatrix4(r2.body.matrix);
      A.toArray(a); K.toArray(k); C.toArray(c);
      t[0] = L.s * AXLE[0]; t[1] = AXLE[1]; t[2] = AXLE[2];
      reach(a, k, c, t, pole, L.sol);
      // The thigh's turn on the body, then the shin's on the thigh, from their rest directions.
      qi.copy(q).invert();
      v.fromArray(L.sol.mid).sub(A).applyQuaternion(qi).normalize();
      L.thigh.quaternion.setFromUnitVectors(L.d0, v);
      qi.premultiply(qt.copy(L.thigh.quaternion).invert());
      v.fromArray(L.sol.end).sub(K.fromArray(L.sol.mid)).applyQuaternion(qi).normalize();
      L.shin.quaternion.setFromUnitVectors(L.e0, v);
      // A leg that cannot reach (a dive tips the body far over) takes its wheel up with it.
      L.wheel.position.set(L.sol.end[0] + L.s * WHEEL_OUT, L.sol.end[1], L.sol.end[2]);
    }
  }
  return { stand };
}
