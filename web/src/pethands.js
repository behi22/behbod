import * as THREE from 'three';
import { reach } from './pure/ik.js';
import { LAP } from './pure/pishi.js';
import { spring, springStep, critical } from './pure/springs.js';
import { bendTo, eased, leanFor, span, lifted, lift } from './pure/petted.js';

// Where my hands lie on the couch while she comes and treads herself a place on my lap: to the side and ahead of my
// hips. From the wrist to the middle of the palm, on to the fingers (they, not the palm, go over her head), and up from
// what it lies on (metres).
const ASIDE = [0.3, 0.06], PALM = 0.085, FINGERS = 0.045, THICK = 0.03;
// My hand on her fur: how far over it the skin of my palm and my fingers stays (metres); how much of their curl my fingers
// have in the air (lying on her as much as she lets them, up to all of it); how far down at most my hand goes to lie on
// her, how many seconds it sees what it comes to beforehand, and how nearly (metres) it keeps clear while it moves; how
// much my fingers point to her head as they stroke her. `WAYS`: seconds for my hand to come, and to go over to her;
// `DOWN`: how far down on my knees I am when it comes; how far round my side it goes, and how high off her it rises first
// (metres); how much of the way it has come before it goes down to her.
const OVER = 0.002, LOOSE = 0.35, SPLAY = [0.36, 0.18, 0.08], SINK = 0.03, SOON = 0.18, NEARLY = 0.002, ASLANT = 0.35, WAYS = [0.75, 0.8], DOWN = 0.5, ROUND = 0.4, RISES = 0.16, OVERHER = 0.99;
// A finger curls as one: what each of its joints bends (radians) at a whole curl, and at a whole turn back. My thumb lies
// beside them, `SPLAY` radians from them at each joint. `APART`: how much more a finger curls than the one beside it;
// `QUICK`: how soon it follows, on its way back from her and on its way down (a second), and how fast at most (curls a
// second); `AHEAD`: how many seconds it sees what my hand comes to; `BACK`: how far back my thumb goes before my whole
// hand rises for it.
const CURL = { index: [0.45, 0.6, 0.4], middle: [0.52, 0.66, 0.44], ring: [0.57, 0.7, 0.46], pinky: [0.6, 0.72, 0.48], thumb: [0.35, 0.35, 0.3] }, AWAY = { finger: [0.5, 0.12, 0.05], thumb: [0.3, 0.1, 0.05] }, APART = 0.2, QUICK = [28, 17, 7], AHEAD = { finger: 0.02, thumb: 0.04 }, BACK = -0.25;
// At how many places along her back my arm is tried; how flat my fingers lie (0 as the animation has them, curled); and
// how my back shares a bend, from its foot up.
const PLACES = 11, FLAT = 0.5, DIGIT = /^(index|middle|ring|pinky|thumb)_0[123]_/, SPINE = [['spine_01', 0.4], ['spine_02', 0.35], ['spine_03', 0.25]];
// My neck and my head share the look down at her, `NOD` radians at most. My right shoulder is turned to her by `TWIST`
// (further when she is up on something and I stand), and on my knees my back bends no more than `KNELT`; my left hand lies
// on my raised knee, so far to the left of its joint, over it and before it (metres; further back my chest comes down on
// it), its elbow out to my left.
const LOOK = [['neck_01', 0.35], ['Head', 0.65]], NOD = 0.8, TWIST = { down: 0.4, up: 0.7 }, KNELT = { Floor: 0.65, Seat: 0.9, Bend: 0.65 }, KNEE = [0.04, 0.04, 0.06], ELBOW = [1, -0.2, 0.3];
const UP = new THREE.Vector3(0, 1, 0), clamp = v => Math.min(1, Math.max(0, v)), smooth = k => k * k * (3 - 2 * k);

// My hands and a pet: on the couch, out of Pishi's way until she has curled up on my lap and then one lying on her; and
// wherever I pet either of them, my right hand on her fur, every finger down to it, my back bent as far as that takes, my
// face turned to hers. Runs after my animation has posed me.
//   tick(dt, ask): what is asked of my hands, or null. `ask.pet`: who by; `ask.lap`: we are on the couch; `ask.on`: a hand
//   on her, at `ask.path` (petted.js: strokes, rubs); `ask.spot`: my hand held out there for her to come to.
export function makePetHands(me) {
  const B = me.bones, V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
  if (![...SPINE, ...LOOK].every(([n]) => B[n]) || !B.pelvis || !['l', 'r'].every(s => B['upperarm_' + s] && B['lowerarm_' + s] && B['hand_' + s] && B['middle_01_' + s] && B['index_01_' + s] && B['pinky_01_' + s])) return { tick() {} };
  const arm = s => ({ upper: B['upperarm_' + s], fore: B['lowerarm_' + s], hand: B['hand_' + s], mid: B['middle_01_' + s], index: B['index_01_' + s], pinky: B['pinky_01_' + s],
    side: s === 'l' ? 1 : -1, come: 0, w: 0, go: 0, on: 0, high: 0, lift: 0, up: lifted(), close: 0, out: V().copy(UP), lies: V().copy(UP), feel: 0, grip: 0, was: V(), rubs: false, resting: false, round: Q(), spot: V(), last: V(), sol: { mid: [0, 0, 0], end: [0, 0, 0], short: 0 } });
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
  const skin = feelers(arms[1]);
  // The mixer leaves a bone alone whose animated turn has not changed, so each frame starts from the animation's own.
  const held = [...[...SPINE, ...LOOK].map(([n]) => B[n]), ...arms.flatMap(a => [a.upper, a.fore, a.hand, ...a.digits.map(d => d.bone)])].map(o => ({ q: o.quaternion, anim: o.quaternion.clone(), out: o.quaternion.clone(), set: false }));
  const a = V(), k = V(), c = V(), to = V(), from = V(), goal = V(), ahead = V(), x = V(), y = V(), z = V(), p0 = V(), p1 = V(), hips = V(), onHer = V(), stood = V(), qp = Q(), qb = Q(), r = Q(), want = Q(), basis = new THREE.Matrix4(), A = [0, 0, 0], K = [0, 0, 0], C = [0, 0, 0], T = [0, 0, 0], across = [0, 0, 0], down = [0, -1, 0];
  const shorts = Array(PLACES).fill(0), face = new THREE.Vector3(0, 0, 1).transformDirection(bind(B.Head));
  // My back, my face and my shoulders go to her as a body does: slowly away, slowly there.
  const leaning = spring(49, critical(49)), nodding = spring(16, critical(16)), twisting = spring(20, critical(20));
  let cat = null, along = PALM, tried = 0, first = 0, last = 1, faced = 0;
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
  function put(o, spot, w, dt) {
    o.upper.updateWorldMatrix(true, true);
    o.upper.getWorldPosition(a); o.fore.getWorldPosition(k); o.hand.getWorldPosition(c);
    // There and back my hand goes round my side, not through it, and over her or my knee: up first, down last.
    const high = wrist(o, spot, goal).y; goal.lerpVectors(c, goal, w).addScaledVector(p0.set(Math.cos(me.root.rotation.y), 0, -Math.sin(me.root.rotation.y)), o.side * ROUND * w * (1 - w));
    goal.y = c.y + (high - c.y) * (high > c.y ? 1 - (1 - w) ** 2 : w * w) + RISES * w * (1 - w);
    if (o.resting) swing(w);
    // Never at full stretch, where an elbow locks and snaps: near that my hand falls a little short.
    const long = a.distanceTo(k) + k.distanceTo(c); goal.sub(a); const far = goal.length(); goal.setLength(far + (eased(far, long) - far) * w).add(a);
    a.toArray(A); k.toArray(K); c.toArray(C); goal.toArray(T);
    reach(A, K, C, T, down, o.sol);
    aim(o.upper, o.fore.getWorldPosition(k), goal.fromArray(o.sol.mid)); o.hand.getWorldPosition(c); aim(o.fore, c, goal.fromArray(o.sol.end));
    // The hand itself: its fingers away from me, its palm down (on her: flat on her fur).
    o.hand.getWorldPosition(c); o.mid.getWorldPosition(p0); o.index.getWorldPosition(p1); o.pinky.getWorldPosition(k);
    z.subVectors(p0, c).normalize(); x.subVectors(p1, k); y.crossVectors(z, x).multiplyScalar(-o.side).normalize(); x.crossVectors(y, z);
    basis.makeBasis(x, y, z); want.setFromRotationMatrix(basis).invert();
    y.copy(o.out); x.crossVectors(y, ahead).normalize();
    basis.makeBasis(x, y, ahead); qb.setFromRotationMatrix(basis).multiply(want);
    // The way round it first took, also when the other becomes the shorter one.
    if (qb.dot(o.round) < 0) qb.set(-qb.x, -qb.y, -qb.z, -qb.w);
    o.round.copy(qb); x.set(qb.x, qb.y, qb.z); const half = Math.atan2(x.length(), qb.w);
    if (half > 1e-4) turn(o.hand, r.setFromAxisAngle(x.normalize(), 2 * half * w));
    // Open beside me, the thumb beside the palm; to her my fingers go from that into the hand that strokes, and back.
    o.feel += ((o.touch ? 1 : 0) - o.feel) * Math.min(1, dt * 8); const open = w * (1 - o.feel);
    if (open > 0.002) {
      for (const d of o.digits) d.bone.quaternion.slerp(d.flat, open * FLAT);
      o.hand.updateWorldMatrix(false, true);
      o.thumb.getWorldPosition(p0); o.tip.getWorldPosition(p1);
      aim(o.thumb, p1.clone(), k.copy(p1).addScaledVector(y, -0.9 * open * z.subVectors(p1, p0).dot(y)));
    }
    if (o.touch || o.feel > 0.002) drape(o, w * o.feel, dt);
  }
  // The skin of my hand that touches her: of the palm, in the hand's own axes, and of each finger's joints, some points on
  // the side of the palm, before and beside it, in the joint's own, with the way it points; at the size I am.
  function feelers(o) {
    let mesh = null; me.root.traverse(m => { if (m.isSkinnedMesh && (m.name === 'V3_body' || m.parent.name === 'V3_body')) mesh ||= m; });
    const { position: P, skinIndex: J, skinWeight: W } = mesh.geometry.attributes, big = me.root.scale.x, by = new Map(), place = b => new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().copy(bind(b)).invert());
    for (let i = 0; i < P.count; i++) {
      let b = 0; for (let c = 1; c < 4; c++) if (W.getComponent(i, c) > W.getComponent(i, b)) b = c;
      const name = kit.bones[J.getComponent(i, b)].name, bone = B[name.replace('_04_leaf_', '_03_')];
      if (bone === o.hand || o.digits.some(d => d.bone === bone)) (by.get(bone) || by.set(bone, []).get(bone)).push(new THREE.Vector3().fromBufferAttribute(P, i).applyMatrix4(mesh.bindMatrix));
    }
    const wrist = place(o.hand), fore = place(o.mid).sub(wrist).normalize(), wide = place(o.index).sub(place(o.pinky)), down = new THREE.Vector3().crossVectors(fore, wide).multiplyScalar(o.side).normalize();
    const own = (b, v) => v.clone().transformDirection(bind(b)), local = (b, p) => p.clone().applyMatrix4(bind(b)).multiplyScalar(big);
    const palm = (by.get(o.hand) || []).filter(p => p.clone().sub(wrist).dot(down) > 0).map(p => local(o.hand, p)), fingers = [];
    for (const f of ['thumb', 'index', 'middle', 'ring', 'pinky']) {
      const chain = o.digits.filter(d => d.bone.name.startsWith(f)).sort((p, q) => (p.bone.name < q.bone.name ? -1 : 1));
      let way = null;
      chain.forEach((d, i) => {
        const next = chain[i + 1]?.bone, here = place(d.bone), pts = by.get(d.bone) || [];
        way = next ? place(next).sub(here).normalize() : way;
        const aside = new THREE.Vector3().crossVectors(way, down).normalize(), most = v => pts.reduce((p, q) => (q.dot(v) > p.dot(v) ? q : p), pts[0]);
        const ways = [[1, 0, 0], [1, 0.8, 0], [1, -0.8, 0], [1, 0, 0.8], [1, 0, -0.8], [0.3, 1, 0], [0.3, 1, 0.7], [0.3, 1, -0.7], ...(f === 'thumb' ? [[0, 0.7, 1], [0, 0.7, -1], [0.4, 0, 1], [0.4, 0, -1]] : [])].map(([g, a, s]) => down.clone().multiplyScalar(g).addScaledVector(way, a).addScaledVector(aside, s));
        Object.assign(d, { way: own(d.bone, way), axis: own(d.bone, new THREE.Vector3().crossVectors(way, down).normalize()), pads: pts.length ? [...new Set(ways.map(most))].map(p => local(d.bone, p)) : [] });
      });
      if (f === 'thumb') {
        const turned = b => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().copy(bind(b)).invert()), side = wide.clone().addScaledVector(fore, -wide.dot(fore)).normalize(); let under = turned(o.hand);
        chain.forEach((d, i) => { const it = turned(d.bone), to = fore.clone().multiplyScalar(Math.cos(SPLAY[i])).addScaledVector(side, Math.sin(SPLAY[i])); it.premultiply(new THREE.Quaternion().setFromUnitVectors(d.way.clone().applyQuaternion(it), to)); d.flat = under.invert().multiply(it); d.axis = to.clone().cross(down).normalize().applyQuaternion(it.clone().invert()); under = it; });
      }
      fingers.push({ chain, thumb: f === 'thumb', curl: CURL[f], away: AWAY[f === 'thumb' ? f : 'finger'], at: LOOSE, speed: 0 });
    }
    return { palm, fingers };
  }
  const flat = Q(), own = Q(), base = V(), pad = V(), tip = V(), pace = V();
  // A finger's joint `i` at a curl of `at`, less than 0 back from her, its parent turned as `out`.
  function curled(f, i, at, out) {
    out.multiply(f.chain[i].flat); return at ? out.multiply(r.setFromAxisAngle(f.chain[i].axis, at > 0 ? at * f.curl[i] : at * f.away[i])) : out;
  }
  // How far from her fur the skin of a finger is, my hand turned as `palm`, its first joint at `from`, curled by `at`; no more than `most` is asked.
  function clearance(f, at, palm, from, most) {
    const { fur } = cat.body.feel; let least = Infinity; tip.copy(from); own.copy(palm);
    for (let n = 0; n < f.chain.length && least >= most; n++) {
      if (n) tip.addScaledVector(pad.copy(f.chain[n].bone.position).applyQuaternion(own), me.root.scale.x);
      curled(f, n, at, own);
      for (const q of f.chain[n].pads) { pad.copy(q).applyQuaternion(own).add(tip); least = Math.min(least, fur.off(pad.x, pad.y, pad.z)); if (least < most) break; }
    }
    return least;
  }
  // My fingers down to her fur, each curling as one and no further than lies on her, near to the one beside it.
  function drape(o, w, dt) {
    o.hand.getWorldQuaternion(qp); o.hand.getWorldPosition(tip); if (o.was.lengthSq()) pace.lerp(p1.subVectors(tip, o.was).multiplyScalar(1 / Math.max(dt, 1e-3)).clampLength(0, 0.4), Math.min(1, dt * 20)); else pace.set(0, 0, 0); o.was.copy(tip);
    // Open till my palm is on her, then round her.
    o.grip += ((o.on > 0.98 ? o.close : 0) - o.grip) * Math.min(1, dt * 7);
    for (const f of skin.fingers) {
      f.to = LOOSE + (1 - LOOSE) * o.grip;
      for (const soon of [0, AHEAD[f.thumb ? 'thumb' : 'finger']]) {
        f.chain[0].bone.getWorldPosition(base).addScaledVector(pace, soon);
        let most = f.to, least = -1;
        if (clearance(f, most, qp, base, OVER) < OVER) {
          // All the way back only where that takes my thumb clear of her; where it does not, my hand rises for it.
          if (f.thumb) least = Math.min(most, BACK - (1 + BACK) * clamp(clearance(f, -1, qp, base, 0) / OVER));
          for (let n = 0; n < 7; n++) { const mid = (most + least) / 2; if (clearance(f, mid, qp, base, OVER) >= OVER) least = mid; else most = mid; }
          f.to = least;
        }
      }
    }
    const four = skin.fingers.filter(f => !f.thumb);
    for (let i = 1; i < 4; i++) four[i].to = Math.min(four[i].to, four[i - 1].to + APART);
    for (let i = 2; i >= 0; i--) four[i].to = Math.min(four[i].to, four[i + 1].to + APART);
    for (const f of skin.fingers) {
      for (let left = Math.min(dt, 0.1); left > 1e-5; left -= 1 / 120) {
        const h = Math.min(left, 1 / 120), k = f.to < f.at ? QUICK[0] : QUICK[1];
        f.speed = Math.max(-QUICK[2], Math.min(QUICK[2], f.speed + (k * k * (f.to - f.at) - 2 * k * f.speed) * h)); f.at += f.speed * h;
      }
      f.chain.forEach((d, i) => d.bone.quaternion.slerp(curled(f, i, f.at, own.identity()), w));
    }
    o.hand.updateWorldMatrix(false, true);
  }
  // How much further out (or, less than 0, in) my palm must be to lie on her, my hand turned as it will be, the wrist at `at`.
  function clears(o, at) {
    o.hand.getWorldQuaternion(qb).invert(); o.mid.getWorldPosition(p0); o.hand.getWorldPosition(c); o.index.getWorldPosition(p1); o.pinky.getWorldPosition(k);
    z.subVectors(p0, c).normalize(); x.subVectors(p1, k); y.crossVectors(z, x).multiplyScalar(-o.side).normalize(); x.crossVectors(y, z);
    for (const v of [x, y, z]) v.applyQuaternion(qb);
    basis.makeBasis(x, y, z); want.setFromRotationMatrix(basis).invert(); y.copy(o.out); x.crossVectors(y, ahead).normalize(); basis.makeBasis(x, y, ahead); qb.setFromRotationMatrix(basis).multiply(want);
    let least = Infinity; const { fur } = cat.body.feel;
    for (const q of skin.palm) { pad.copy(q).applyQuaternion(qb).add(at); least = Math.min(least, fur.off(pad.x, pad.y, pad.z)); }
    // The first joints of my fingers, held flat, lie on her too.
    for (const { chain: [d], thumb } of skin.fingers) if (!thumb) { flat.copy(qb).multiply(d.flat); base.copy(d.bone.position).multiplyScalar(me.root.scale.x).applyQuaternion(qb).add(at); for (const q of d.pads) { pad.copy(q).applyQuaternion(flat).add(base); least = Math.min(least, fur.off(pad.x, pad.y, pad.z)); } }
    // My thumb is moved aside by what is under it, but by no more than so much.
    const f = skin.fingers[0]; base.copy(f.chain[0].bone.position).multiplyScalar(me.root.scale.x).applyQuaternion(qb).add(at);
    return OVER - Math.min(least, clearance(f, BACK, qb, base, -1));
  }
  // Where the wrist goes for the palm to lie on `spot`; `ahead`: the way the fingers point. On her they point over to her
  // head a little, and the hand lies along her fur (`o.out`, the way out of it).
  function wrist(o, spot, out) {
    o.upper.getWorldPosition(a);
    ahead.subVectors(spot, a).setY(0).normalize();
    if (o.on > 0.004) {
      cat.body.bone('head').getWorldPosition(x).sub(cat.body.bone('hips').getWorldPosition(y)).setY(0).normalize();
      ahead.addScaledVector(x, ASLANT * o.on * (o.rubs ? 0 : 1)).normalize();
    }
    ahead.addScaledVector(o.out, -ahead.dot(o.out)).normalize();
    return out.copy(spot).addScaledVector(ahead, -(o.on > 0.004 ? along : PALM)).addScaledVector(o.out, THICK + o.lift);
  }
  // How far I bend for my wrist to get to `at`, and how much too short my arm is then. My arm and spine as animated.
  function bend(o, at, most) {
    const long = o.upper.getWorldPosition(a).distanceTo(o.fore.getWorldPosition(k)) + k.distanceTo(o.hand.getWorldPosition(c));
    return leanFor(a.toArray(A), at.toArray(T), long, SPINE.map(([n, share]) => [B[n].getWorldPosition(p0).toArray(), share]), across, most);
  }
  // As much of her back as my arm gets to is what my hand goes over: one place of it is tried each frame.
  function trySpan(o, dt, most, [start, end]) {
    tried = (tried + 1) % PLACES;
    cat.body.feel.back(start + (end - start) * tried / (PLACES - 1), x, true); o.upper.getWorldPosition(a);
    y.subVectors(x, a).setY(0).normalize();
    shorts[tried] = bend(o, x.addScaledVector(y, -PALM).setY(x.y + THICK), most).short;
    const [from, to] = span(shorts), go = v => Math.max(-0.4 * dt, Math.min(0.4 * dt, v * dt * 5));
    first += go(from - first); last += go(to - last);
  }
  // My face to hers.
  function lookAtHer(nod) {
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
    // My right hand is still by her: I do not get up yet.
    get out() { return arms[1].w > 0.35; },
    tick(dt, ask) {
      for (const h of held) { if (h.set && h.q.equals(h.out)) h.q.copy(h.anim); h.anim.copy(h.q); h.set = false; }
      // Never behind my back: once I have turned from her, or not yet to her, my hands are my own.
      if (ask && !ask.lap && ask.at) { x.subVectors(ask.at, me.root.position).setY(0); if (x.dot(y.set(Math.sin(me.root.rotation.y), 0, Math.cos(me.root.rotation.y))) < 0.45 * x.length()) ask = null; }
      // From one of them to the other my hands come back first.
      const [left, right] = arms; if (ask && cat !== ask.pet) { if (right.w || left.w) ask = null; else { if (cat) cat.handK = 0; cat = ask.pet; right.go = right.on = 0; } }
      if (!cat?.body) return;
      // Off her it goes up first, unless I walk away.
      const f = me.root.rotation.y, off = !ask && right.on > 0.5 && stood.distanceToSquared(me.root.position) < 1e-7 && Math.abs(f - faced) < 0.01;
      // Coming back from her my hands go with me, or walking off I would reach behind my back.
      if (!ask) for (const v of [onHer, left.spot, right.spot]) v.sub(stood).applyAxisAngle(UP, f - faced).add(me.root.position);
      stood.copy(me.root.position); faced = f;
      const on = !!ask?.on, { fur } = cat.body.feel;
      for (const o of arms) { o.come = clamp(o.come + (ask && (ask.lap || !ask.knees || me.kneltK > DOWN) && (ask.lap || (o === left ? ask.knees === 'Floor' : on || ask.spot)) ? dt : o === right && off ? 0 : -dt) / WAYS[0]); o.w = smooth(o.come); }
      const nod = springStep(nodding, ask && !ask.lap ? 1 : 0, dt);
      right.go = clamp(right.go + (on ? (right.come > OVERHER ? dt : 0) : -dt) / WAYS[1]); right.on = smooth(right.go);
      if (on || right.come) { fur.now(); cat.body.bone('spine2').getWorldPosition(x); fur.near(x, 0.5); }
      B.pelvis.getWorldPosition(hips);
      const most = KNELT[ask?.knees] ?? bendTo(cat.pos.y - me.root.position.y);
      across[0] = Math.cos(f); across[2] = -Math.sin(f);
      const twist = springStep(twisting, ask && !ask.lap ? TWIST[ask.knees ? 'down' : 'up'] : 0, dt);
      if (twist > 0.004) for (const [n, share] of SPINE) turn(B[n], r.setFromAxisAngle(UP, twist * share));
      if (on && !ask.lap) { right.upper.updateWorldMatrix(true, true); trySpan(right, dt, most, ask.span); } else if (right.on < 0.004) { shorts.fill(0); first = 0; last = 1; }
      const place = on && !right.rubs ? ask.span[0] + (ask.span[1] - ask.span[0]) * (first + (last - first) * ask.path.at) : ask?.path.at ?? 0;
      right.touch = !!(on || right.on || (right.w && !ask?.lap)); let close = 0; if (on) right.rubs = !ask.felt;
      for (const o of arms) {
        if (!o.w) { o.resting = false; o.feel = o.touch ? 1 : 0; o.high = o.lift = o.up.x = o.up.v = o.close = o.grip = 0; o.was.set(0, 0, 0); o.out.copy(o.lies.copy(UP)); o.round.identity(); o.last.set(0, 0, 0); continue; }
        o.upper.updateWorldMatrix(true, true);
        if (ask?.lap) aside(o, f); else if (o === right) { if (ask?.spot) o.spot.copy(ask.spot); } else if (o.resting ||= !!ask) B.calf_l.getWorldPosition(o.spot).add(p0.fromArray(KNEE).applyAxisAngle(UP, f));
        // Where she stays as she is, my hand comes over her first.
        const above = on && o === right && !ask.lap && !ask.spot;
        if (o.on > 0.004 || above) {
          // On its way to her back it goes in a bow, over her.
          if (on) {
            const side = ask.path.across || 0, high = cat.body.feel.back(place, onHer, true, Math.sin(ask.way ?? 0) * side, Math.cos(ask.way ?? 0) * side);
            // Over a fold of her neck my hand goes on evenly; `lift` lays it on her.
            o.high += (high - o.high) * (o.high ? Math.min(1, dt * 10) : 1); onHer.addScaledVector(cat.body.feel.up, o.high - high); fur.off(onHer.x, onHer.y, onHer.z, 0.04, false); tip.copy(fur.normal);
            onHer.y += ask.path.up; along = PALM + FINGERS * Math.max(0, 1 - place / 0.35); close = o.on * (1 - clamp(ask.path.up / 0.03));
          } else tip.copy(UP);
          // My wrist turns with her fur softly, from its first moment on.
          o.lies.lerp(tip, Math.min(1, dt * 14)).normalize(); o.out.lerp(o.lies, Math.min(1, dt * 14)).normalize();
          if (above) o.spot.copy(onHer).y += RISES;
          o.spot.lerp(x.copy(onHer).setY(onHer.y + 0.1 * Math.sin(Math.PI * o.on)), o.on);
        }
        // Lying on her or still over her, nothing of my hand is in her.
        if (o.touch) {
          o.close += (close - o.close) * Math.min(1, dt * 12);
          fur.near(o.spot, 0.2); o.lift = 0; wrist(o, o.spot, goal);
          let need = clears(o, goal), to = need > 0 ? need : Math.max(need, -SINK) * o.close;
          // It rises for what it is about to come to, not only for what is under it.
          if (o.last.lengthSq()) to = Math.max(to, Math.min(to + 0.002, clears(o, goal.add(x.subVectors(o.spot, o.last).multiplyScalar(SOON / Math.max(dt, 1e-3)).clampLength(0, 0.08))) - NEARLY));
          o.last.copy(o.spot); o.lift = lift(o.up, to, need - NEARLY, dt);
        }
      }
      // My back bends just far enough for the hand to get there.
      let need = 0;
      if (right.w) {
        wrist(right, right.spot, goal);
        need = right.w * bend(right, goal, most).lean;
      }
      const lean = springStep(leaning, need, dt);
      if (lean > 0.004) for (const [n, share] of SPINE) turn(B[n], r.setFromAxisAngle(x.fromArray(across), lean * share));
      for (const o of arms) if (o.w) put(o, o.spot, o.w, dt);
      if (nod > 0.004) lookAtHer(nod);
      // Where my palm really is: she answers that (petfeel.js).
      cat.handK = ask?.felt ? right.w * right.on * ask.path.live : 0;
      if (right.w) right.hand.getWorldPosition(cat.hand).addScaledVector(ahead, along).addScaledVector(right.out, -THICK - right.lift);
      for (const h of held) { h.out.copy(h.q); h.set = true; }
    },
  };
}
