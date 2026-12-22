import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { reach } from './pure/ik.js';
import { lit } from './matcap.js';
import { makeVacuum, makeHose } from './bh22tools.js';

// BH-22's body (built by blender/build_bh22.py), put into the parts the house already moves (see buildBH22 in
// creatures.js): the body, the dome, the eyes, the antenna's tip and the wheels, plus its legs, whose hips and knees
// bend every frame so the wheels stay on the floor however the body tips, leans or reels.
const HIP = 0.062, KNEE = [0.064, 0.1025, -0.014], AXLE = [0.064, 0.045, 0.004], HIP_Y = 0.158, WHEEL_OUT = 0.019, TREAD = 0.0065;

// One of its two files: each part by name, its shapes put into a group of the house's with the page's own looks.
async function open(r2, url) {
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url);
  const mats = (r2.looks ??= {
    ...Object.fromEntries(['plastic', 'rubber', 'metal', 'chrome'].map(k => ['bh_' + k, lit(k, { vertexColors: true })])), bh_glass: lit('glass', { shine: true }),
    bh_eye: r2.eyeMat, bh_line: r2.rgb, bh_tip: r2.tipMat, bh_status: r2.statusMat,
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
      m.material = mats[m.material.name];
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
export async function loadBH22Tools(r2, scene) {
  const { loose } = await open(r2, 'assets/bh22tools.glb'), vacuum = makeVacuum(r2, loose), hose = makeHose(r2, loose, scene);
  return { groups: [...vacuum.groups, ...hose.groups], use() { r2.vacuum = vacuum; r2.hose = hose; } };
}

export async function loadBH22Body(r2) {
  const { part, into, loose } = await open(r2, 'assets/bh22.glb');
  into('body', r2.body);
  into('dome', r2.dome, [0, 0.17, 0]);
  const eyeAt = r2.eye.position.clone(); eyeAt.y += 0.17;
  for (const n of ['eye_L', 'eye_R']) {
    const h = into(n, r2.eye, eyeAt.toArray());
    r2.round.push(...h.children);
  }
  const tipAt = r2.tip.position.clone(); tipAt.y += 0.17;
  into('tip', r2.tip, tipAt.toArray());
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
