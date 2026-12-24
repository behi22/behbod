import * as THREE from 'three';
import { reach } from './pure/ik.js';
import { FAMILIES, kneelAt } from './pure/kneel.js';

const SPINE = [['spine_01', 0.4], ['spine_02', 0.35], ['spine_03', 0.25]], KEYS = 24;
// My soles are this much thicker than the pose allows for (metres); how far my arms hang out from my sides (radians).
const OFF = new THREE.Vector3(0, 0.004, 0), WIDE = 0.22;

// `Kneel_Floor` and `Kneel_Seat`, going down on my knees (pure/kneel.js), posed on my own bones from how I stand at the
// start of `Idle_Loop`. Backwards they are the getting up.
export function kneelClips(root, B, anims) {
  const idle = anims.find(c => c.name === 'Idle_Loop');
  if (!idle || !['pelvis', 'thigh_l', 'thigh_r', 'ball_l', 'ball_r', ...SPINE.map(([n]) => n)].every(n => B[n])) return [];
  const tracks = idle.tracks.map(tr => ({ tr, o: B[tr.name.split('.')[0]], prop: tr.name.split('.').pop(), at0: tr.createInterpolant().evaluate(0).slice() })).filter(t => t.o);
  const own = tracks.map(t => t.o[t.prop].toArray()), stood = {};
  const V = () => new THREE.Vector3(), p = V(), a = V(), from = V(), to = V(), X = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3(0, 0, 1), q = new THREE.Quaternion(), r = new THREE.Quaternion(), at = o => o.getWorldPosition(V());
  // In the house, not in my own bones: by a turn, or till a point of it at `now` lies toward `goal`.
  const turn = (bone, by) => { bone.parent.getWorldQuaternion(q).invert(); bone.quaternion.copy(q.multiply(by).multiply(bone.getWorldQuaternion(new THREE.Quaternion()))); bone.updateWorldMatrix(false, true); };
  const aim = (bone, now, goal) => { bone.getWorldPosition(p); turn(bone, r.setFromUnitVectors(from.subVectors(now, p).normalize(), to.subVectors(goal, p).normalize())); };
  function pose(k, family) {
    for (const t of tracks) t.o[t.prop].fromArray(t.at0);
    root.updateWorldMatrix(true, true);
    const P = kneelAt(k, family), arms = ['upperarm_l', 'upperarm_r'].map(n => ({ o: B[n], q: B[n].getWorldQuaternion(new THREE.Quaternion()) })), head = B.Head.getWorldQuaternion(new THREE.Quaternion());
    for (const n of ['foot_l', 'foot_r', 'ball_l', 'ball_r']) stood[n] = B[n].getWorldQuaternion(new THREE.Quaternion());
    B.pelvis.position.copy(B.pelvis.parent.worldToLocal(a.fromArray(P.hips).add(OFF))); B.pelvis.updateWorldMatrix(false, true);
    turn(B.pelvis, r.setFromAxisAngle(X, P.pelvis));
    for (const [n, share] of SPINE) turn(B[n], r.setFromAxisAngle(X, P.back * share));
    // My arms hang, whichever way my back leans, clear of my sides and my thighs, and my head stays up.
    arms.forEach(({ o, q: was }, i) => turn(o, r.setFromAxisAngle(Z, (i ? -WIDE : WIDE) * Math.min(1, k * 4)).multiply(was).multiply(o.getWorldQuaternion(q).invert()).clone()));
    turn(B.Head, head.multiply(B.Head.getWorldQuaternion(q).invert()));
    for (const s of ['l', 'r']) {
      const f = s === 'l' ? P.left : P.right, thigh = B['thigh_' + s], calf = B['calf_' + s], foot = B['foot_' + s], ball = B['ball_' + s];
      const hip = at(thigh), l1 = hip.distanceTo(at(calf)), l2 = at(calf).distanceTo(at(foot)), sol = reach(hip.toArray(), [hip.x, hip.y - l1, hip.z], [hip.x, hip.y - l1 - l2, hip.z], f.ankle.map((v, i) => v + OFF.getComponent(i)), f.knee);
      aim(thigh, at(calf), a.fromArray(sol.mid)); aim(calf, at(foot), a.fromArray(sol.end));
      // My foot flat as when I stand, but for its heel going up; its toes flat under that.
      const flat = (bone, n) => turn(bone, stood[n].clone().multiply(bone.getWorldQuaternion(q).invert()));
      flat(foot, 'foot_' + s); aim(foot, at(ball), a.fromArray(f.ball).add(OFF)); flat(ball, 'ball_' + s);
    }
    return tracks.map(t => t.o[t.prop].toArray());
  }
  const clips = Object.keys(FAMILIES).map(family => {
    const { secs } = FAMILIES[family], poses = Array.from({ length: KEYS + 1 }, (_, i) => pose(i / KEYS, family)), times = poses.map((_, i) => secs * i / KEYS);
    return new THREE.AnimationClip('Kneel_' + family, secs, tracks.map((t, i) => new t.tr.constructor(t.tr.name, times, poses.flatMap(x => x[i]))));
  });
  tracks.forEach((t, i) => t.o[t.prop].fromArray(own[i]));
  root.updateWorldMatrix(true, true);
  return clips;
}
