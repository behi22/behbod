import { DEG, add, cross, dot, flat, len, mix, qaxis, qbasis, qinv, qmul, qrot, qslerp, quat, set, sub, unit, vec } from './rig.js';
import { FINGERS, clamp } from './curve.js';

// How he holds himself: where the hips go, how the back turns, where a palm lies and which way it faces, how far each
// finger curls. Arms and legs are worked out from that, so a planted foot stays planted.
// Places are metres on him as he stands square, [to his left, up, ahead]; angles are degrees: yaw to his left, pitch
// forward, roll to his left. Small letters say how an arm hangs, capitals what the hand is busy with, `b` how far it is
// there (0 to 1), `h` the same for the fingers; `out`: metres an arm hangs further out; `Flat`: degrees the thumb
// turns out beside the palm, for a hand that lies on something.
const UP = [0, 1, 0], AHEAD = [0, 0, 1], BENDS = [1, 0, 0];
// The palm's middle from the wrist, along the hand and out of it; how far a hanging hand keeps from the middle of his
// hips, and how softly; how far round his shoulder a hand goes on its way up or down.
const PALM = 0.075, THICK = 0.014, WIDE = { l: 0.278, r: 0.298 }, SOFT = 0.012, AROUND = 0.36;
// Past the first angle a joint gives less and less, and it never reaches the second.
const ROLL = [58, 78], WRIST = [40, 60], FOREARM = 0.6;
// Each joint's bend at a curl of 1, and how a spread shares out over the fingers.
const BEND = [0, 78, 92, 60], FAN = { index: 1, middle: 0.25, ring: -0.45, pinky: -1.1 };
// The hanging hands lag behind the body and settle: stiffness and damping, per second.
const SWING = [95, 13];
const soft = (x, [from, most]) => { const a = Math.abs(x) / DEG; return a <= from ? x : Math.sign(x) * DEG * (most - (most - from) * Math.exp(-(a - from) / (most - from))); };

export const twoFeet = () => ({ l: { at: vec(), q: quat(), ball: vec(), bq: quat() }, r: { at: vec(), q: quat(), ball: vec(), bq: quat() } });
// rig: standing as the first frame of his standing clip; open: each finger bone's turn with the hand held flat.
export function makePoser(rig, open) {
  const { at, P, Q, WP, WQ } = rig, B = n => at[n], leftWay = vec(), ahead = vec();
  rig.fk();
  const rest = Q.map(q => Float64Array.from(q)), restP = P.map(p => Float64Array.from(p)), fist = rest;
  const sqP = WP.map(vec), sqQ = WQ.map(quat);
  const digits = {};
  for (const s of 'lr') digits[s] = ['thumb', ...FINGERS].flatMap(d => [1, 2, 3].map(j => ({ d, j, i: B(`${d}_0${j}_${s}`) })));
  const LEGS = ['thigh_l', 'calf_l', 'foot_l', 'ball_l', 'thigh_r', 'calf_r', 'foot_r', 'ball_r'].map(B), HIPS = B('pelvis');
  const upper = rest.map((_, i) => i).filter(i => i !== HIPS && !LEGS.includes(i));

  // ---- what the last pose asked of the joints, for the tests
  const strain = {};
  const v0 = vec(), v1 = vec(), v2 = vec(), bx = vec(), by = vec(), bz = vec(), q0 = quat(), q1 = quat(), q2 = quat(), qa = quat(), qb = quat(), qc = quat();
  // yaw, pitch and roll of a bone, about the way that part of him faces.
  function bend(i, yaw, pitch, roll, about) {
    qaxis(q2, UP, about * DEG);
    qaxis(q0, UP, yaw * DEG); qmul(q0, qaxis(q1, qrot(v0, q2, BENDS), pitch * DEG), q0); qmul(q0, qaxis(q1, qrot(v0, q2, AHEAD), -roll * DEG), q0);
    rig.face(i, qmul(q0, q0, WQ[i]));
  }
  // A bone's turn from the way it points and the way its joint bends (its own y and z).
  function along(o, dir, way) { unit(by, dir); unit(bz, flat(bz, way, by)); cross(bx, by, bz); return qbasis(o, bx, by, bz); }
  // The same from the way it points and the axis its joint turns about, which it is never in line with.
  function hinged(o, dir, axle) { unit(by, dir); unit(bx, flat(bx, axle, by)); cross(bz, bx, by); return qbasis(o, bx, by, bz); }
  // The middle joint of a limb from `a` to `to` (drawn in to what it can reach); `pole` is the side it points to.
  const u = vec(), w = vec();
  function joint(o, a, to, l1, l2, pole) {
    const far = len(sub(u, to, a)), d = clamp(far, Math.abs(l1 - l2) + 1e-3, (l1 + l2) * 0.9985);
    unit(u); unit(w, flat(w, pole, u)); add(to, a, u, d);
    const e = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
    add(o, add(o, a, u, e), w, Math.sqrt(Math.max(0, l1 * l1 - e * e)));
    return far - d;
  }
  // A place or a way given as he stands square, carried along by one of his bones ('body': by none).
  const carryP = (o, bone, p) => { if (bone === 'body') return set(o, p); const i = B(bone); qmul(q0, WQ[i], qinv(q1, sqQ[i])); return add(o, qrot(o, q0, sub(o, p, sqP[i])), WP[i]); };
  const carryV = (o, bone, n) => { if (bone === 'body') return set(o, n); const i = B(bone); qmul(q0, WQ[i], qinv(q1, sqQ[i])); return qrot(o, q0, unit(o, n)); };

  // ---- arms
  const goal = () => ({ p: vec(), f: vec(), n: vec(), pole: vec() }), G0 = goal(), G1 = goal(), swing = { l: null, r: null };
  function aim(o, bone, p, f, n, pole) { carryP(o.p, bone, p); carryV(o.f, bone, f); carryV(o.n, bone, n); unit(o.pole, pole); }
  // A hanging hand stays beside his thigh however his hips go.
  function beside(p, s, sg) {
    const i = HIPS; qmul(q0, WQ[i], qinv(q1, sqQ[i])); qrot(v0, qinv(q1, q0), sub(v0, p, WP[i])); add(v0, v0, sqP[i]);
    const d = (sg * v0[0] - WIDE[s]) / SOFT; v0[0] = sg * (WIDE[s] + SOFT * (d > 30 ? d : Math.log(1 + Math.exp(d))));
    add(p, qrot(p, q0, sub(v0, v0, sqP[i])), WP[i]);
  }
  function lag(s, p, dt) {
    const g = swing[s] ||= { x: Float64Array.from(p), v: vec() };
    if (!dt) { set(g.x, p); g.v.fill(0); return; }
    for (let n = Math.ceil(dt / 0.008), h = dt / n, i = 0; i < n; i++) for (let c = 0; c < 3; c++) { g.v[c] += ((p[c] - g.x[c]) * SWING[0] - g.v[c] * SWING[1]) * h; g.x[c] += g.v[c] * h; }
    set(p, g.x);
  }
  const wrist = vec(), sh = vec(), el = vec(), du = vec(), dl = vec(), hinge = vec(), way = vec(), palm = vec(), qu = quat(), ql = quat(), qh = quat(), rel = quat();
  function arm(s, c, move, dt) {
    const g = `a${s}.`, sg = s === 'l' ? 1 : -1, b = clamp(c[g + 'b'] || 0), up = B('upperarm_' + s), lo = B('lowerarm_' + s), hd = B('hand_' + s);
    aim(G0, 'spine_03', c[g + 'p'], c[g + 'f'], c[g + 'n'], c[g + 'pole']); G0.p[0] += sg * (c[g + 'out'] || 0); lag(s, G0.p, dt); beside(G0.p, s, sg);
    if (b > 0) { aim(G1, move.frames?.[s] || 'spine_03', c[g + 'P'], c[g + 'F'], c[g + 'N'], c[g + 'Pole']); for (const k in G0) mix(G0[k], G0[k], G1[k], b); }
    unit(way, G0.f); unit(palm, flat(palm, G0.n, way));
    add(wrist, add(wrist, G0.p, way, -PALM), palm, -THICK); set(sh, WP[up]);
    // On its way up or down the hand goes round his shoulder and head on the outside, never through them.
    if (b > 0 && b < 1) { sub(v1, wrist, sh); const L = v1[0] * sg, need = AROUND * AROUND - dot(v1, v1); if (need > 0) wrist[0] += sg * (Math.sqrt(L * L + need) - L) * 4 * b * (1 - b); }
    strain['reach_' + s] = joint(el, sh, wrist, len(P[lo]), len(P[hd]), G0.pole);
    sub(du, el, sh); sub(dl, wrist, el);
    along(qu, du, set(v1, [-G0.pole[0], -G0.pole[1], -G0.pole[2]])); cross(hinge, by, bz);
    unit(by, dl); unit(bz, cross(bz, hinge, by)); cross(bx, by, bz); qbasis(ql, bx, by, bz);
    set(by, way); bx[0] = palm[0] * sg; bx[1] = palm[1] * sg; bx[2] = palm[2] * sg; cross(bz, bx, by); qbasis(qh, bx, by, bz);
    // The hand's roll is shared with the forearm, as it is in an arm, and neither it nor the wrist goes past a person's.
    qmul(rel, qinv(rel, ql), qh); if (rel[3] < 0) for (let i = 0; i < 4; i++) rel[i] *= -1;
    let roll = 2 * Math.atan2(rel[1], rel[3]); roll = Math.atan2(Math.sin(roll), Math.cos(roll));
    const r = soft(roll, ROLL), bent = qmul(qa, rel, qaxis(qb, UP, -roll)); if (bent[3] < 0) for (let i = 0; i < 4; i++) bent[i] *= -1;
    const a = 2 * Math.acos(Math.min(1, bent[3])), k = soft(a, WRIST); if (a > 1e-4) qslerp(bent, bent, [0, 0, 0, 1], 1 - k / a);
    qmul(qh, qmul(qh, ql, bent), qaxis(qb, UP, r)); qmul(ql, ql, qaxis(qb, UP, r * FOREARM));
    strain['roll_' + s] = Math.abs(r) / DEG; strain['wrist_' + s] = k / DEG; strain['past_' + s] = Math.max(Math.abs(roll) - Math.abs(r), a - k) / DEG;
    strain['elbow_' + s] = Math.acos(clamp(dot(du, dl) / len(du) / len(dl), -1, 1)) / DEG;
    rig.face(up, qu); rig.face(lo, ql); rig.face(hd, qh);
    // The fingers.
    const h = clamp(c[g + 'h'] ?? b), val = (lo, hi) => { const x = c[g + lo] ?? 0; return x + ((c[g + hi] ?? x) - x) * h; };
    const spread = val('spread', 'Spread');
    for (const o of digits[s]) {
      if (o.d === 'thumb') {
        qslerp(Q[o.i], open[o.i], fist[o.i], val('thumb', 'Thumb'));
        if (o.j === 1) { const f = val('flat', 'Flat'); if (f) qmul(Q[o.i], qaxis(qa, UP, -sg * f * DEG), Q[o.i]); }
        continue;
      }
      const curl = val('curl', `Curl.${o.d}`) + (c[`${g}${o.d}`] || 0) * (1 - h) + (c[`${g}+${o.d}`] || 0) * h;
      qmul(Q[o.i], open[o.i], qaxis(qa, BENDS, curl * BEND[o.j] * DEG));
      if (o.j === 1 && spread) qmul(Q[o.i], qaxis(qa, BENDS, -spread * FAN[o.d] * sg * DEG), Q[o.i]);
    }
    rig.fk(hd);
  }

  // ---- legs. A foot: { at (the ankle), q, ball, bq }, where it is planted; the keys move and turn it from there.
  const hip = vec(), kn = vec(), an = vec(), k0 = vec(), pole = vec(), dir = vec(), axis = vec(), piv = vec(), yawed = quat(), tilt = quat(), fq = quat(), rq = quat(), calf = quat(), had = vec(), has = vec(), ankle = vec();
  function leg(s, c, foot) {
    const g = `f${s}.`, th = B('thigh_' + s), ca = B('calf_' + s), ft = B('foot_' + s), bl = B('ball_' + s), n = x => c[g + x] || 0;
    set(calf, WQ[ca]); set(ankle, WP[ft]); set(hip, WP[th]); set(kn, WP[ca]); set(an, WP[ft]);
    // The side the knee is on now, which it keeps.
    unit(dir, sub(dir, an, hip)); flat(pole, sub(pole, kn, hip), dir); if (len(pole) < 0.004) set(pole, AHEAD); unit(pole);
    cross(had, pole, dir);
    const l1 = len(P[ca]), l2 = len(P[ft]), heel = n('heel'), toe = n('toe');
    qaxis(yawed, UP, n('yaw') * DEG); sub(dir, foot.ball, foot.at); dir[1] = 0; unit(dir); set(axis, [dir[2], 0, -dir[0]]); qaxis(tilt, axis, (heel - toe) * DEG);
    // The heel comes up over the ball of the foot, the toes over the heel.
    if (heel >= toe) set(piv, foot.ball); else { add(piv, foot.at, dir, -0.045); piv[1] = foot.at[1] - 0.075; }
    const to = add(an, qrot(an, tilt, sub(an, foot.at, piv)), piv);
    add(to, qrot(to, yawed, sub(to, to, foot.ball)), foot.ball); to[0] += n('x'); to[1] += n('y'); to[2] += n('z');
    strain['leg_' + s] = joint(k0, hip, to, l1, l2, pole);
    // Turned from where they are by as much as their own line and the knee's hinge turned.
    cross(has, pole, sub(v1, to, hip));
    hinged(qa, sub(v1, kn, hip), had); hinged(qb, sub(v2, k0, hip), has); rig.face(th, qmul(rq, qmul(rq, qb, qinv(qa, qa)), WQ[th]));
    hinged(qa, sub(v1, ankle, kn), had); hinged(qb, sub(v2, to, k0), has); rig.face(ca, qmul(rq, qmul(rq, qb, qinv(qa, qa)), calf));
    rig.face(ft, qmul(fq, yawed, qmul(fq, tilt, foot.q)));
    // The toes stay flat on the floor under a lifted heel.
    if (heel >= toe) rig.face(bl, qmul(fq, yawed, foot.bq)); else rig.face(bl, qmul(fq, yawed, qmul(fq, tilt, foot.bq)));
  }

  const feet = twoFeet();
  // Where the feet are as the rig stands.
  function planted(o = feet) { for (const s of 'lr') { const f = B('foot_' + s), b = B('ball_' + s); set(o[s].at, WP[f]); set(o[s].q, WQ[f]); set(o[s].ball, WP[b]); set(o[s].bq, WQ[b]); } return o; }
  // The rig comes with his hips and legs as they stand (P and Q of the hips, Q of the legs); everything above them is
  // set here from the channels `c`, and the legs follow the hips and the keys. `yaw0`: how far his hips are turned
  // already. dt 0: nothing swings.
  function solve(c, move, dt, yaw0) {
    const n = x => c[x] || 0;
    for (const i of upper) set(Q[i], rest[i]);
    rig.fk(0, false); planted();
    const p = P[HIPS], par = rig.up[HIPS];
    if (n('hip.x') || n('hip.y') || n('hip.z')) { qrot(v1, qinv(q0, WQ[par]), [n('hip.x'), n('hip.y'), n('hip.z')]); add(p, p, v1); rig.fk(HIPS, false); }
    let yaw = yaw0; bend(HIPS, n('hip.yaw'), n('hip.pitch'), n('hip.roll'), 0); yaw += n('hip.yaw');
    for (const [b, k] of [['spine_01', 0.25], ['spine_02', 0.35], ['spine_03', 0.4]]) { bend(B(b), n('chest.yaw') * k, n('chest.pitch') * k, n('chest.roll') * k, yaw); yaw += n('chest.yaw') * k; }
    const chest = yaw;
    bend(B('neck_01'), n('head.yaw') * 0.35 + n('neck.yaw'), n('head.pitch') * 0.35 + n('neck.pitch'), n('head.roll') * 0.4 + n('neck.roll'), yaw); yaw += n('head.yaw') * 0.35 + n('neck.yaw');
    bend(B('Head'), n('head.yaw') * 0.65, n('head.pitch') * 0.65, n('head.roll') * 0.6, yaw);
    leg('l', c, feet.l); leg('r', c, feet.r);
    qrot(ahead, qaxis(q2, UP, chest * DEG), AHEAD);
    for (const [s, sg] of [['l', 1], ['r', -1]]) { const i = B('clavicle_' + s); rig.turn(i, ahead, sg * n(`s${s}.up`) * DEG); rig.turn(i, UP, -sg * n(`s${s}.fwd`) * DEG); }
    qrot(leftWay, qaxis(q2, UP, chest * DEG), BENDS);
    for (const s of 'lr') arm(s, c, move, dt);
  }
  // One leg taken to a foot that is somewhere else than the pose has it.
  const NONE = {};
  const legTo = (s, foot) => leg(s, NONE, foot);
  // From here on places are given on him as he stands now: square, so that left and right mirror each other.
  function square() { for (let i = 0; i < rig.n; i++) { set(sqP[i], WP[i]); set(sqQ[i], WQ[i]); } }
  function reset() { for (let i = 0; i < rig.n; i++) { set(Q[i], rest[i]); set(P[i], restP[i]); } rig.fk(); }
  return { solve, square, reset, planted, legTo, strain, LEGS, HIPS, stop() { swing.l = swing.r = null; } };
}
