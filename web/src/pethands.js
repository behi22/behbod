import * as THREE from 'three';
import { reach } from './pure/ik.js';
import { LAP } from './pure/pishi.js';
import { bendTo, leanFor, span } from './pure/petted.js';

// Where my hands lie on the couch while she comes and treads herself a place on my lap: to the side and ahead of my
// hips. From the wrist to the middle of the palm, on to the fingers (they, not the palm, go over her head), and up from
// what it lies on (metres).
const ASIDE = [0.3, 0.06], PALM = 0.085, FINGERS = 0.045, THICK = 0.03;
// My hand on her fur: how far over it the skin of my palm and my fingers stays (metres), so that it never goes in; how far
// each joint of a finger bends down to it (radians), in the air and lying on her, and how far back at most; the same for
// my thumb, which lies beside them, `SPLAY` radians from them at each joint, and how far that gives way (metres) before my
// whole hand does; how far down
// at most my hand goes to lie on her, how many seconds it sees what it comes to beforehand, and
// how nearly (metres) it keeps clear while it moves, and how briskly it rises and sinks; how much my fingers point to her head as they stroke her. `WAYS`: seconds for my hand to come, and to go over to her; `DOWN`: how far down on
// my knees I am when it comes; how far round my side it goes, and how high off her it rises first (metres); how
// much of the way it has come before it goes down to her.
const OVER = 0.002, BENT = { air: [0.12, 0.25, 0.22], on: [0.6, 0.7, 0.65], back: -0.6 }, THUMB = { air: [0, 0, 0], on: [0, 0, 0], back: -0.6 }, SPLAY = [0.55, 0.3, 0.2], GIVES = 0.004, SINK = 0.03, SOON = 0.18, NEARLY = 0.002, STIFF = 900, ASLANT = 0.35, WAYS = [0.75, 0.8], DOWN = 0.5, ROUND = 0.4, RISES = 0.16, OVERHER = 0.99;
// At how many places along her back my arm is tried; how flat my fingers lie (0 as the animation has them, curled); and
// how my back shares a bend, from its foot up.
const PLACES = 11, FLAT = 0.5, DIGIT = /^(index|middle|ring|pinky|thumb)_0[123]_/, SPINE = [['spine_01', 0.4], ['spine_02', 0.35], ['spine_03', 0.25]];
// My neck and my head share the look down at her, `NOD` radians at most. My right shoulder is turned to her by `TWIST`
// (further when she is up on something and I stand), and on my knees my back bends no more than `KNELT`; my left hand lies on my raised knee, so far to the left of its joint,
// over it and before it (metres; further back my chest comes down on it), its elbow out to my left.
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
    side: s === 'l' ? 1 : -1, come: 0, w: 0, go: 0, on: 0, high: 0, lift: 0, rise: 0, close: 0, out: V().copy(UP), rubs: false, resting: false, round: Q(), spot: V(), last: V(), sol: { mid: [0, 0, 0], end: [0, 0, 0], short: 0 } });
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
  let cat = null, lean = 0, nod = 0, twist = 0, along = PALM, tried = 0, first = 0, last = 1;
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
    // There and back my hand goes round my side, not through it, and over her or my knee: up first, down last.
    const high = wrist(o, spot, goal).y; goal.lerpVectors(c, goal, w).addScaledVector(p0.set(Math.cos(me.root.rotation.y), 0, -Math.sin(me.root.rotation.y)), o.side * ROUND * w * (1 - w));
    goal.y = c.y + (high - c.y) * (high > c.y ? 1 - (1 - w) ** 2 : w * w) + RISES * w * (1 - w);
    if (o.resting) swing(w);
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
    // Her fur under an open hand, the thumb beside the palm and not down into her.
    if (o.touch) { for (const f of skin.fingers) drape(f, o, w); return; }
    for (const d of o.digits) d.bone.quaternion.slerp(d.flat, w * FLAT);
    o.hand.updateWorldMatrix(false, true);
    o.thumb.getWorldPosition(p0); o.tip.getWorldPosition(p1);
    aim(o.thumb, p1.clone(), k.copy(p1).addScaledVector(y, -0.9 * w * z.subVectors(p1, p0).dot(y)));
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
        const ways = [[1, 0, 0], [1, 0.8, 0], [1, -0.8, 0], [1, 0, 0.8], [1, 0, -0.8], [0.3, 1, 0], [0.3, 1, 0.7], [0.3, 1, -0.7]].map(([g, a, s]) => down.clone().multiplyScalar(g).addScaledVector(way, a).addScaledVector(aside, s));
        Object.assign(d, { way: own(d.bone, way), pads: pts.length ? [...new Set(ways.map(most))].map(p => local(d.bone, p)) : [], bent: 0 });
      });
      if (f === 'thumb') {
        const turned = b => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().copy(bind(b)).invert()), side = wide.clone().addScaledVector(fore, -wide.dot(fore)).normalize(); let under = turned(o.hand);
        chain.forEach((d, i) => { const it = turned(d.bone), to = fore.clone().multiplyScalar(Math.cos(SPLAY[i])).addScaledVector(side, Math.sin(SPLAY[i])); it.premultiply(new THREE.Quaternion().setFromUnitVectors(d.way.clone().applyQuaternion(it), to)); d.flat = under.invert().multiply(it); under = it; });
      }
      fingers.push({ chain, how: f === 'thumb' ? THUMB : BENT });
    }
    return { palm, fingers };
  }
  const flat = Q(), own = Q(), axis = V(), base = V(), pad = V(), down2 = V(), tip = V();
  // How far from her fur the skin of a finger is from its joint `i` on, that joint at `from` turned as `own`, the ones
  // after it straight; no more than `most` is asked.
  function clearance(chain, i, from, most) {
    const { fur } = cat.body.feel; let least = Infinity; tip.copy(from);
    for (let n = i; n < chain.length && least >= most; n++) {
      if (n > i) { tip.addScaledVector(pad.copy(chain[n].bone.position).applyQuaternion(own), me.root.scale.x); own.multiply(chain[n].flat); }
      for (const q of chain[n].pads) { pad.copy(q).applyQuaternion(own).add(tip); least = Math.min(least, fur.off(pad.x, pad.y, pad.z)); if (least < most) break; }
    }
    return least;
  }
  // One finger down to her fur, joint by joint: each bends as far as it would, but no further than lies on her.
  function drape({ chain, how }, o, w) {
    down2.copy(o.out).negate();
    chain.forEach((d, i) => {
      d.bone.parent.getWorldQuaternion(qp); flat.copy(qp).multiply(d.flat); d.bone.getWorldPosition(base);
      axis.copy(d.way).applyQuaternion(flat).cross(down2).normalize();
      const free = angle => { own.setFromAxisAngle(axis, angle).multiply(flat); return clearance(chain, i, base, OVER) >= OVER; };
      const want = how.air[i] + (how.on[i] - how.air[i]) * o.close;
      let most = want, least = how.back;
      if (!free(want)) { for (let n = 0; n < 7; n++) { const mid = (most + least) / 2; if (free(mid)) least = mid; else most = mid; } most = least; }
      d.bent = most < d.bent ? Math.max(most, d.bent - o.back) : d.bent + (most - d.bent) * o.ease;
      own.setFromAxisAngle(axis, d.bent).multiply(flat); d.bone.quaternion.slerp(qp.invert().multiply(own), w);
      d.bone.updateWorldMatrix(false, true);
    });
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
    for (const { chain: [d], how } of skin.fingers) if (how === BENT) { flat.copy(qb).multiply(d.flat); base.copy(d.bone.position).multiplyScalar(me.root.scale.x).applyQuaternion(qb).add(at); for (const q of d.pads) { pad.copy(q).applyQuaternion(flat).add(base); least = Math.min(least, fur.off(pad.x, pad.y, pad.z)); } }
    // My thumb is moved aside by what is under it, but by no more than so much.
    const { chain } = skin.fingers[0]; base.copy(chain[0].bone.position).multiplyScalar(me.root.scale.x).applyQuaternion(qb).add(at); own.copy(qb).multiply(chain[0].flat);
    return OVER - Math.min(least, clearance(chain, 0, base, -1) + GIVES);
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
      // From one of them to the other my hands come back first.
      const [left, right] = arms; if (ask && cat !== ask.pet) { if (right.w || left.w) ask = null; else { if (cat) cat.handK = 0; cat = ask.pet; right.go = right.on = 0; } }
      if (!cat?.body) return;
      // Off her it goes up first, unless I walk away.
      const off = !ask && right.on > 0.5 && stood.distanceToSquared(me.root.position) < 1e-7; stood.copy(me.root.position);
      const f = me.root.rotation.y, on = !!ask?.on, { fur } = cat.body.feel;
      for (const o of arms) { o.come = clamp(o.come + (ask && (ask.lap || !ask.knees || me.kneltK > DOWN) && (ask.lap || (o === left ? ask.knees === 'Floor' : on || ask.spot)) ? dt : o === right && off ? 0 : -dt) / WAYS[0]); o.w = smooth(o.come); }
      nod += ((ask && !ask.lap ? 1 : 0) - nod) * Math.min(1, dt * 2.5);
      right.go = clamp(right.go + (on ? (right.come > OVERHER ? dt : 0) : -dt) / WAYS[1]); right.on = smooth(right.go);
      if (on || right.come) { fur.now(); cat.body.bone('spine2').getWorldPosition(x); fur.near(x, 0.5); }
      B.pelvis.getWorldPosition(hips);
      const most = KNELT[ask?.knees] ?? bendTo(cat.pos.y - me.root.position.y);
      across[0] = Math.cos(f); across[2] = -Math.sin(f);
      twist += ((ask && !ask.lap ? TWIST[ask.knees ? 'down' : 'up'] : 0) - twist) * Math.min(1, dt * 3);
      if (twist > 0.004) for (const [n, share] of SPINE) turn(B[n], r.setFromAxisAngle(UP, twist * share));
      if (on && !ask.lap) { right.upper.updateWorldMatrix(true, true); trySpan(right, dt, most, ask.span); } else if (right.on < 0.004) { shorts.fill(0); first = 0; last = 1; }
      const place = on && !right.rubs ? ask.span[0] + (ask.span[1] - ask.span[0]) * (first + (last - first) * ask.path.at) : ask?.path.at ?? 0;
      right.touch = !!(on || right.on || (right.w && !ask?.lap)); let close = 0; right.ease = Math.min(1, dt * 14); right.back = dt * 12; if (on) right.rubs = !ask.felt;
      for (const o of arms) {
        if (!o.w) { o.resting = false; o.high = o.lift = o.rise = o.close = 0; o.out.copy(UP); o.round.identity(); o.last.set(0, 0, 0); continue; }
        o.upper.updateWorldMatrix(true, true);
        if (ask?.lap) aside(o, f); else if (o === right) { if (ask?.spot) o.spot.copy(ask.spot); } else if (o.resting ||= !!ask) B.calf_l.getWorldPosition(o.spot).add(p0.fromArray(KNEE).applyAxisAngle(UP, f));
        // Where she stays as she is, my hand comes over her first.
        const above = on && o === right && !ask.lap && !ask.spot;
        if (o.on > 0.004 || above) {
          // On its way to her back it goes in a bow, over her.
          if (on) {
            const side = ask.path.across || 0, high = cat.body.feel.back(place, onHer, true, Math.sin(ask.way ?? 0) * side, Math.cos(ask.way ?? 0) * side);
            // Over a fold of her neck my hand goes on evenly; `lift` lays it on her.
            o.high += (high - o.high) * (o.high ? Math.min(1, dt * 10) : 1); onHer.addScaledVector(cat.body.feel.up, o.high - high); fur.off(onHer.x, onHer.y, onHer.z, 0.04, false); o.out.lerp(fur.normal, Math.min(1, dt * 9)).normalize();
            onHer.y += ask.path.up; along = PALM + FINGERS * Math.max(0, 1 - place / 0.35); close = o.on * (1 - clamp(ask.path.up / 0.03));
          } else o.out.lerp(UP, Math.min(1, dt * 5)).normalize();
          if (above) o.spot.copy(onHer).y += RISES;
          o.spot.lerp(x.copy(onHer).setY(onHer.y + (on ? 0.1 : RISES) * Math.sin(Math.PI * o.on)), o.on);
        }
        // Lying on her or still over her, nothing of my hand is in her.
        if (o.touch) {
          o.close += (close - o.close) * Math.min(1, dt * 12);
          const was = o.lift; fur.near(o.spot, 0.2); o.lift = 0; wrist(o, o.spot, goal);
          let need = clears(o, goal), to = need > 0 ? need : Math.max(need, -SINK) * o.close;
          // It rises for what it is about to come to, not only for what is under it.
          if (o.last.lengthSq()) to = Math.max(to, Math.min(to + 0.01, clears(o, goal.add(x.subVectors(o.spot, o.last).multiplyScalar(SOON / Math.max(dt, 1e-3)).clampLength(0, 0.08))) - NEARLY));
          o.last.copy(o.spot); o.rise += ((to - was) * STIFF - 2 * Math.sqrt(STIFF) * o.rise) * Math.min(dt, 0.03); o.lift = Math.max(need - NEARLY, was + o.rise * dt); if (dt) o.rise = (o.lift - was) / dt;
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
      cat.handK = ask?.felt ? right.w * right.on * ask.path.live : 0;
      if (right.w) right.hand.getWorldPosition(cat.hand).addScaledVector(ahead, along).addScaledVector(right.out, -THICK - right.lift);
      for (const h of held) { h.out.copy(h.q); h.set = true; }
    },
  };
}
