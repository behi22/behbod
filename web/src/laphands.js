import * as THREE from 'three';
import { reach } from './pure/ik.js';
import { LAP, stroking } from './pure/pishi.js';

// Along her back as she lies curled up, from the crown of her head to her hips: these bones, and how far her fur is
// over each (metres).
const BACK = [['head', 0.043], ['neck1', 0.066], ['chest', 0.062], ['spine2', 0.053], ['spine1', 0.054], ['hips', 0.061]];
// Where my hands lie on the couch while she comes and treads herself a place: to the side and ahead of my hips. From the
// wrist to the middle of the palm, and up from what it lies on (metres).
const ASIDE = [0.3, 0.06], PALM = 0.085, THICK = 0.03;
// How far my back leans over to her (radians), and how flat my fingers lie (0 as the sitting animation has them, curled).
const LEAN = 0.32, FLAT = 0.82, DIGIT = /^(index|middle|ring|pinky|thumb)_0[123]_/;

// My hands while Pishi is on my lap: out of her way until she has curled up, then one on her back, and when I pet her it
// strokes her. Runs after my animation has posed me.
//   tick(dt, lap): 'near', she is up on the couch with me; 'on', she lies on my lap; null, neither.
export function makeLapHands(me, cat) {
  const B = me.bones, V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
  if (!B.pelvis || !B.spine_02 || !['l', 'r'].every(s => B['upperarm_' + s] && B['lowerarm_' + s] && B['hand_' + s] && B['middle_01_' + s] && B['index_01_' + s] && B['pinky_01_' + s])) return { tick() {}, stroke() {} };
  const arm = s => ({ upper: B['upperarm_' + s], fore: B['lowerarm_' + s], hand: B['hand_' + s], mid: B['middle_01_' + s], index: B['index_01_' + s], pinky: B['pinky_01_' + s],
    side: s === 'l' ? 1 : -1, w: 0, on: 0, spot: V(), sol: { mid: [0, 0, 0], end: [0, 0, 0], short: 0 } });
  const arms = [arm('l'), arm('r')];
  // How each finger bone lies in the model at rest, the hand open and flat.
  let kit = null;
  me.root.traverse(o => { if (!kit && o.isSkinnedMesh && o.skeleton.bones.includes(B.hand_r)) kit = o.skeleton; });
  const bind = b => kit.boneInverses[kit.bones.indexOf(b)];
  for (const a of arms) {
    a.digits = kit.bones.filter(b => DIGIT.test(b.name) && b.name.endsWith(a.side > 0 ? '_l' : '_r'))
      .map(bone => ({ bone, flat: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().multiplyMatrices(bind(bone.parent), bind(bone).clone().invert())) }));
    a.thumb = a.digits.find(d => d.bone.name.startsWith('thumb_01')).bone; a.tip = a.digits.find(d => d.bone.name.startsWith('thumb_03')).bone;
  }
  // The mixer leaves a bone alone whose animated turn has not changed, so each frame starts from the animation's own.
  const held = [B.spine_02, ...arms.flatMap(a => [a.upper, a.fore, a.hand, ...a.digits.map(d => d.bone)])].map(o => ({ q: o.quaternion, anim: o.quaternion.clone(), out: o.quaternion.clone(), set: false }));
  const a = V(), k = V(), c = V(), to = V(), from = V(), goal = V(), ahead = V(), x = V(), y = V(), z = V(), p0 = V(), p1 = V(), hips = V(), qp = Q(), qb = Q(), r = Q(), want = Q(), basis = new THREE.Matrix4(), A = [0, 0, 0], K = [0, 0, 0], C = [0, 0, 0], T = [0, 0, 0], down = [0, -1, 0];
  let strokeT = 99;
  function aim(bone, now, at) {
    bone.getWorldPosition(p0);
    from.subVectors(now, p0).normalize(); to.subVectors(at, p0).normalize();
    turn(bone, r.setFromUnitVectors(from, to));
  }
  function turn(bone, by) {
    bone.parent.getWorldQuaternion(qp).invert();
    bone.quaternion.copy(qp.multiply(by.multiply(bone.getWorldQuaternion(qb))));
    bone.updateWorldMatrix(false, true);
  }
  // A place `t` of the way along her back, 0 at the crown of her head.
  function back(t, out) {
    const s = Math.min(0.9999, Math.max(0, t)) * (BACK.length - 1), i = Math.floor(s), [n, h] = BACK[i], [m, g] = BACK[i + 1];
    cat.body.bone(n).getWorldPosition(out); out.y += h;
    cat.body.bone(m).getWorldPosition(p1); p1.y += g;
    return out.lerp(p1, s - i);
  }
  // This hand, its palm down on `spot`, by `w`.
  function put(o, spot, w) {
    o.upper.updateWorldMatrix(true, true);
    o.upper.getWorldPosition(a); o.fore.getWorldPosition(k); o.hand.getWorldPosition(c);
    // On her it lies along the slope she lies on.
    ahead.subVectors(spot, a).setY(0).normalize(); ahead.y = Math.tan(LAP.bank) * ahead.x * o.on; ahead.normalize();
    goal.copy(spot).addScaledVector(ahead, -PALM); goal.y += THICK;
    goal.lerpVectors(c, goal, w);
    a.toArray(A); k.toArray(K); c.toArray(C); goal.toArray(T);
    reach(A, K, C, T, down, o.sol);
    aim(o.upper, k, goal.fromArray(o.sol.mid)); o.hand.getWorldPosition(c); aim(o.fore, c, goal.fromArray(o.sol.end));
    // The hand itself: its fingers away from me, its palm down.
    o.hand.getWorldPosition(c); o.mid.getWorldPosition(p0); o.index.getWorldPosition(p1); o.pinky.getWorldPosition(k);
    z.subVectors(p0, c).normalize(); x.subVectors(p1, k); y.crossVectors(z, x).multiplyScalar(-o.side).normalize(); x.crossVectors(y, z);
    basis.makeBasis(x, y, z); want.setFromRotationMatrix(basis).invert();
    x.set(0, 1, 0).cross(ahead); y.crossVectors(ahead, x.normalize());
    basis.makeBasis(x, y, ahead); qb.setFromRotationMatrix(basis).multiply(want);
    turn(o.hand, r.identity().slerp(qb, w).clone());
    // Her fur under an open hand, the thumb beside the palm and not down into her.
    for (const d of o.digits) d.bone.quaternion.slerp(d.flat, w * FLAT);
    o.hand.updateWorldMatrix(false, true);
    o.thumb.getWorldPosition(p0); o.tip.getWorldPosition(p1);
    aim(o.thumb, p1.clone(), k.copy(p1).addScaledVector(y, -0.9 * w * z.subVectors(p1, p0).dot(y)));
  }
  return {
    stroke() { strokeT = 0; },
    tick(dt, lap) {
      for (const h of held) { if (h.set && h.q.equals(h.out)) h.q.copy(h.anim); h.anim.copy(h.q); h.set = false; }
      const f = me.root.rotation.y;
      B.pelvis.getWorldPosition(hips);
      strokeT += dt;
      for (const o of arms) {
        o.w += ((lap ? 1 : 0) - o.w) * Math.min(1, dt * 4); o.on += ((o.side < 0 && lap === 'on' && cat.body ? 1 : 0) - o.on) * Math.min(1, dt * 2.5);
      }
      const over = Math.max(...arms.map(o => o.on * o.w));
      if (over > 0.004) { B.spine_02.updateWorldMatrix(true, true); turn(B.spine_02, new THREE.Quaternion().setFromAxisAngle(x.set(Math.cos(f), 0, -Math.sin(f)), LEAN * over)); }
      for (const o of arms) {
        if (o.w < 0.004) { o.w = 0; continue; }
        o.spot.set(hips.x + Math.cos(f) * ASIDE[0] * o.side + Math.sin(f) * ASIDE[1], LAP.cushion[2], hips.z - Math.sin(f) * ASIDE[0] * o.side + Math.cos(f) * ASIDE[1]);
        if (o.on > 0.004) {
          // Between the couch and her back it goes in a bow, over her.
          const { at, up } = stroking(strokeT);
          back(at, x).y += up + 0.1 * Math.sin(Math.PI * o.on);
          o.spot.lerp(x, o.on);
        }
        put(o, o.spot, o.w);
      }
      for (const h of held) { h.out.copy(h.q); h.set = true; }
    },
  };
}
