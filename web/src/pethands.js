import * as THREE from 'three';
import { reach } from './pure/ik.js';
import { LAP } from './pure/pishi.js';
import { bendTo, leanFor, span } from './pure/petted.js';

// Where my hands lie on the couch while she comes and treads herself a place on my lap: to the side and ahead of my
// hips. From the wrist to the middle of the palm, on to the fingers (they, not the palm, go over her head), and up from
// what it lies on (metres).
const ASIDE = [0.3, 0.06], PALM = 0.085, FINGERS = 0.045, THICK = 0.03;
// At how many places along her back my arm is tried; how flat my fingers lie (0 as the animation has them, curled); and
// how my back shares a bend, from its foot up.
const PLACES = 11, FLAT = 0.5, DIGIT = /^(index|middle|ring|pinky|thumb)_0[123]_/, SPINE = [['spine_01', 0.4], ['spine_02', 0.35], ['spine_03', 0.25]];
// My neck and my head share the look down at her, `NOD` radians at most. My right shoulder is turned to her by `TWIST`
// (further when she is up on something and I stand), and on my knees my back bends no more than `KNELT`; my left hand lies on my raised thigh, so far from the knee (a share of
// its length) and so far over the bone (metres), its elbow out to my left, back and down.
const LOOK = [['neck_01', 0.35], ['Head', 0.65]], NOD = 0.8, TWIST = { down: 0.4, up: 0.7 }, KNELT = { Floor: 0.65, Seat: 0.9, Bend: 0.65 }, THIGH = [0.4, 0.09], ELBOW = [0.7, -0.5, -0.5];
const UP = new THREE.Vector3(0, 1, 0);

// My hands and Pishi: on the couch, out of her way until she has curled up on my lap and then one lying on her; and
// wherever I pet her, my right hand on her fur, my back bent as far as that takes, my face turned to hers. Runs after my
// animation has posed me.
//   tick(dt, ask): what she asks of my hands, or null. `ask.lap`: we are on the couch; `ask.on`: a hand on her back, at
//   `ask.path` (petted.js: strokes); `ask.spot`: my hand held out there for her to come to.
export function makePetHands(me, cat) {
  const B = me.bones, V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
  if (![...SPINE, ...LOOK].every(([n]) => B[n]) || !B.pelvis || !['l', 'r'].every(s => B['upperarm_' + s] && B['lowerarm_' + s] && B['hand_' + s] && B['middle_01_' + s] && B['index_01_' + s] && B['pinky_01_' + s])) return { tick() {} };
  const arm = s => ({ upper: B['upperarm_' + s], fore: B['lowerarm_' + s], hand: B['hand_' + s], mid: B['middle_01_' + s], index: B['index_01_' + s], pinky: B['pinky_01_' + s],
    side: s === 'l' ? 1 : -1, w: 0, on: 0, resting: false, spot: V(), sol: { mid: [0, 0, 0], end: [0, 0, 0], short: 0 } });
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
  const held = [...[...SPINE, ...LOOK].map(([n]) => B[n]), ...arms.flatMap(a => [a.upper, a.fore, a.hand, ...a.digits.map(d => d.bone)])].map(o => ({ q: o.quaternion, anim: o.quaternion.clone(), out: o.quaternion.clone(), set: false }));
  const a = V(), k = V(), c = V(), to = V(), from = V(), goal = V(), ahead = V(), x = V(), y = V(), z = V(), p0 = V(), p1 = V(), hips = V(), onHer = V(), qp = Q(), qb = Q(), r = Q(), want = Q(), basis = new THREE.Matrix4(), A = [0, 0, 0], K = [0, 0, 0], C = [0, 0, 0], T = [0, 0, 0], across = [0, 0, 0], down = [0, -1, 0];
  const shorts = Array(PLACES).fill(0), face = new THREE.Vector3(0, 0, 1).transformDirection(bind(B.Head));
  let lean = 0, nod = 0, twist = 0, along = PALM, tried = 0, first = 0, last = 1;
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
  // This elbow (a to k to c) swung toward ELBOW, both bones as long as they are.
  function swing(w) {
    const upper = a.distanceTo(k), fore = k.distanceTo(c);
    z.subVectors(c, k).setLength(fore);
    k.sub(a).addScaledVector(x.fromArray(ELBOW).applyAxisAngle(UP, me.root.rotation.y), 2 * upper * w).setLength(upper).add(a);
    c.addVectors(k, z);
  }
  // This hand, its palm down on `spot`, by `w`.
  function put(o, spot, w) {
    o.upper.updateWorldMatrix(true, true);
    o.upper.getWorldPosition(a); o.fore.getWorldPosition(k); o.hand.getWorldPosition(c);
    wrist(o, spot, goal).lerpVectors(c, goal, w);
    if (o.resting) swing(w);
    a.toArray(A); k.toArray(K); c.toArray(C); goal.toArray(T);
    reach(A, K, C, T, down, o.sol);
    aim(o.upper, o.fore.getWorldPosition(k), goal.fromArray(o.sol.mid)); o.hand.getWorldPosition(c); aim(o.fore, c, goal.fromArray(o.sol.end));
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
  // Where the wrist goes for the palm to lie on `spot`; `ahead`: the way the fingers point. On her they point over to her
  // head a little, and lie along the slope of her back and the way she leans.
  function wrist(o, spot, out) {
    o.upper.getWorldPosition(a);
    ahead.subVectors(spot, a).setY(0).normalize();
    if (o.on > 0.004) {
      cat.body.feel.back(0, x); cat.body.feel.back(1, y); x.sub(y);
      const long = Math.hypot(x.x, x.z), th = cat.facing;
      ahead.addScaledVector(y.set(x.x / long, 0, x.z / long), 0.35 * o.on).normalize();
      ahead.y = o.on * (Math.tan(cat.bank || 0) * (ahead.x * Math.cos(th) - ahead.z * Math.sin(th)) + (cat.bank ? 0 : x.y / long * ahead.dot(y)));
      ahead.normalize();
    }
    out.copy(spot).addScaledVector(ahead, -(o.on > 0.004 ? along : PALM)); out.y += THICK;
    return out;
  }
  // How far I bend for my wrist to get to `at`, and how much too short my arm is then. My arm and spine as animated.
  function bend(o, at, most) {
    const long = o.upper.getWorldPosition(a).distanceTo(o.fore.getWorldPosition(k)) + k.distanceTo(o.hand.getWorldPosition(c));
    return leanFor(a.toArray(A), at.toArray(T), long, SPINE.map(([n, share]) => [B[n].getWorldPosition(p0).toArray(), share]), across, most);
  }
  // As much of her back as my arm gets to is what my hand goes over: one place of it is tried each frame.
  function trySpan(o, dt, most) {
    tried = (tried + 1) % PLACES;
    cat.body.feel.back(tried / (PLACES - 1), x); o.upper.getWorldPosition(a);
    y.subVectors(x, a).setY(0).normalize();
    shorts[tried] = bend(o, x.addScaledVector(y, -PALM).setY(x.y + THICK), most).short;
    const [from, to] = span(shorts), k = Math.min(1, dt * 5);
    first += (from - first) * k; last += (to - last) * k;
  }
  // My face to hers.
  function lookAtHer() {
    cat.body.bone('head').getWorldPosition(k); B.Head.getWorldPosition(p0);
    from.copy(face).applyQuaternion(B.Head.getWorldQuaternion(qb)); to.subVectors(k, p0).normalize();
    const angle = Math.min(NOD, from.angleTo(to)) * nod;
    a.crossVectors(from, to).normalize();
    for (const [n, share] of LOOK) turn(B[n], r.setFromAxisAngle(a, angle * share));
  }
  // Beside me on the couch, while she comes.
  function aside(o, f) {
    o.spot.set(hips.x + Math.cos(f) * ASIDE[0] * o.side + Math.sin(f) * ASIDE[1], LAP.cushion[2], hips.z - Math.sin(f) * ASIDE[0] * o.side + Math.cos(f) * ASIDE[1]);
  }
  return {
    tick(dt, ask) {
      for (const h of held) { if (h.set && h.q.equals(h.out)) h.q.copy(h.anim); h.anim.copy(h.q); h.set = false; }
      const f = me.root.rotation.y, on = !!(ask?.on && cat.body), [left, right] = arms;
      for (const o of arms) o.w += ((ask && (ask.lap || (o === left ? ask.knees === 'Floor' : on || ask.spot)) ? 1 : 0) - o.w) * Math.min(1, dt * 4);
      nod += ((ask && cat.body && !ask.lap ? 1 : 0) - nod) * Math.min(1, dt * 2.5);
      right.on += ((on ? 1 : 0) - right.on) * Math.min(1, dt * 3);
      B.pelvis.getWorldPosition(hips);
      const most = KNELT[ask?.knees] ?? bendTo(cat.pos.y - me.root.position.y);
      across[0] = Math.cos(f); across[2] = -Math.sin(f);
      twist += ((ask && !ask.lap ? TWIST[ask.knees ? 'down' : 'up'] : 0) - twist) * Math.min(1, dt * 3);
      if (twist > 0.004) for (const [n, share] of SPINE) turn(B[n], r.setFromAxisAngle(UP, twist * share));
      if (on && !ask.lap) { right.upper.updateWorldMatrix(true, true); trySpan(right, dt, most); } else if (right.on < 0.004) { shorts.fill(0); first = 0; last = 1; }
      const place = on ? first + (last - first) * ask.path.at : 0;
      for (const o of arms) {
        if (o.w < 0.004) { o.w = 0; o.resting = false; continue; }
        o.upper.updateWorldMatrix(true, true);
        if (ask?.lap) aside(o, f); else if (o === right) { if (ask?.spot) o.spot.copy(ask.spot); } else if (o.resting ||= !!ask) B.calf_l.getWorldPosition(o.spot).lerp(B.thigh_l.getWorldPosition(p0), THIGH[0]).y += THIGH[1];
        if (o.on > 0.004) {
          // On its way to her back it goes in a bow, over her.
          if (on) { cat.body.feel.back(place, onHer); const head = Math.max(0, 1 - place / 0.35); onHer.y += ask.path.up + 0.012 * head; along = PALM + FINGERS * head; }
          o.spot.lerp(x.copy(onHer).setY(onHer.y + 0.1 * Math.sin(Math.PI * o.on)), o.on);
        }
      }
      // My back bends just far enough for the hand to get there.
      let need = 0;
      if (right.w) {
        wrist(right, right.spot, goal);
        need = right.w * bend(right, goal, most).lean;
      }
      lean += (need - lean) * Math.min(1, dt * 5);
      if (lean > 0.004) for (const [n, share] of SPINE) turn(B[n], r.setFromAxisAngle(x.fromArray(across), lean * share));
      for (const o of arms) if (o.w) put(o, o.spot, o.w);
      if (nod > 0.004) lookAtHer();
      // Where my palm really is: she answers that (petfeel.js).
      cat.handK = right.w * (ask?.path?.live || 0);
      if (right.w) { right.hand.getWorldPosition(cat.hand).addScaledVector(ahead, along); cat.hand.y -= THICK; }
      for (const h of held) { h.out.copy(h.q); h.set = true; }
    },
  };
}
