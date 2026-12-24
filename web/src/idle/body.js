import { add, len, mix, qaxis, qinv, qmul, qrot, qslerp, quat, set, sub, vec } from './rig.js';
import { makePoser, twoFeet } from './pose.js';
import { ARMS, FEET, SQUARE, standing } from './moves.js';
import { fade, makeCarry } from './ease.js';
import { clamp, smooth } from './curve.js';

// How long he takes from moving to standing, from a movement cut short to standing, and out of it all into a walk. A
// foot that is somewhere else than the walk has it stays where it is until it is its turn, then steps there: seconds a
// step, how high it lifts, how far off counts (metres).
const IN = 0.6, CUT = 0.55, OUT = 0.36, STEP = 0.22, LIFT = 0.07, OFF = 0.03;
// A jump of the whole of him in one frame (put somewhere else) carries no feet along.
const JUMP = 0.4, YAW = 13, UPWARD = [0, 1, 0];

export function makeBody(rig, open) {
  const poser = makePoser(rig, open), { HIPS, LEGS } = poser, all = rig.Q.map((_, i) => i), copy = l => l.map(q => Float64Array.from(q));
  poser.solve({ ...ARMS, ...SQUARE }, {}, 0, 0); poser.square(); poser.reset(); poser.solve({ ...ARMS, ...FEET }, {}, 0, 0);
  const stand = { p: Float64Array.from(rig.P[HIPS]), q: LEGS.concat(HIPS).map(i => [i, Float64Array.from(rig.Q[i])]) };
  let last = copy(rig.Q), before = copy(rig.Q), base = copy(rig.Q), was = copy(rig.Q), clock = 0, on = false, out = null;
  const lastP = vec(), beforeP = vec(), baseP = vec(), wasP = vec(), px = vec(), pv = vec(), carry = makeCarry(rig.n), c = {};
  let pt = 9, ps = 0;
  const feet = twoFeet(), held = twoFeet(), there = twoFeet(), root = { at: vec(), yaw: 0 }, q = quat(), q1 = quat(), v = vec();
  // From him to the house and back, for a foot that stays where it is.
  const toHouse = (o, f) => { qaxis(q, UPWARD, root.yaw); for (const k of ['at', 'ball']) add(o[k], qrot(o[k], q, f[k]), root.at); for (const k of ['q', 'bq']) qmul(o[k], q, f[k]); };
  const toHim = (o, f) => { qinv(q, qaxis(q, UPWARD, root.yaw)); for (const k of ['at', 'ball']) qrot(o[k], q, sub(o[k], f[k], root.at)); for (const k of ['q', 'bq']) qmul(o[k], q, f[k]); };
  function leave(dt, now, wasQ, nowP, wasAt, secs) {
    carry.from(all, last, before, dt, now, wasQ, secs); pt = 0; ps = secs;
    for (let i = 0; i < 3; i++) { px[i] = lastP[i] - nowP[i]; pv[i] = dt > 0 ? Math.max(-2, Math.min(2, (lastP[i] - beforeP[i] - nowP[i] + wasAt[i]) / dt)) : 0; }
  }
  // The rig comes with the pose the house gave him this frame; it goes with the one to show. `on`: he stands idle; `move`
  // and `t`: the movement he is in; `extra`: channels added to it; `at`, `yaw`: where he is in the house. False when
  // there was nothing to do.
  function over(dt, ask, at, yaw) {
    if (!ask.on && !on && !carry.on && !out) return false;
    const far = Math.hypot(at[0] - root.at[0], at[1] - root.at[1], at[2] - root.at[2]);
    [base, was] = [was, base]; for (const i of all) set(base[i], rig.Q[i]); set(wasP, baseP); set(baseP, rig.P[HIPS]);
    if (ask.on) {
      if (!on) { for (const i of all) { set(last[i], base[i]); set(before[i], base[i]); } set(lastP, baseP); set(beforeP, baseP); set(wasP, baseP); poser.stop(); }
      clock += dt; for (const k in c) delete c[k]; standing(clock, c);
      const add_ = m => { for (const k in m) c[k] = typeof m[k] === 'number' && !/^a[lr]\./.test(k) ? (c[k] || 0) + m[k] : m[k]; };
      if (ask.extra) add_(ask.extra); if (ask.move) add_(ask.move.at(ask.t));
      poser.solve(c, ask.move || {}, on ? dt : 0, YAW);
      if (!on || ask.cut) leave(dt, rig.Q, on ? before : rig.Q, rig.P[HIPS], on ? beforeP : rig.P[HIPS], on ? CUT : IN);
      on = true;
    } else if (on) {
      // The feet as he had them, in the house: where he has just walked to is not where they are.
      on = false; leave(dt, base, was, baseP, wasP, OUT);
      for (const i of all) set(rig.Q[i], last[i]); set(rig.P[HIPS], lastP); rig.fk(); poser.planted(feet); for (const s of 'lr') toHouse(held[s], feet[s]);
      for (const i of all) set(rig.Q[i], base[i]); set(rig.P[HIPS], baseP); rig.fk(); poser.planted(there);
      set(root.at, at); root.yaw = yaw; for (const s of 'lr') toHim(feet[s], held[s]);
      const off = s => len(sub(v, feet[s].at, there[s].at)), first = off('r') >= off('l') ? 'r' : 'l'; out = Math.max(off('l'), off('r')) > OFF ? { t: 0, first } : null;
    }
    if (carry.on) {
      carry.tick(dt); pt += dt; for (const i of all) carry.add(i, rig.Q[i]);
      for (let i = 0; i < 3; i++) rig.P[HIPS][i] += fade(px[i], pv[i], pt, ps);
    }
    if (out && !on) {
      out.t += dt; if (far > JUMP || out.t > 2 * STEP) out = null;
      else {
        // Where the walk has its feet, from the walk's own pose.
        const P = Float64Array.from(rig.P[HIPS]), Q = LEGS.concat(HIPS).map(i => Float64Array.from(rig.Q[i])); for (const i of LEGS.concat(HIPS)) set(rig.Q[i], base[i]); set(rig.P[HIPS], baseP); rig.fk(); poser.planted(there);
        LEGS.concat(HIPS).forEach((i, k) => set(rig.Q[i], Q[k])); set(rig.P[HIPS], P); rig.fk(); set(root.at, at); root.yaw = yaw;
        for (const s of 'lr') {
          const u = clamp((out.t - (s === out.first ? 0 : STEP)) / STEP), k = smooth(u), up = LIFT * Math.sin(Math.PI * u) ** 2, f = feet[s], g = there[s]; toHim(f, held[s]);
          mix(f.at, f.at, g.at, k); mix(f.ball, f.ball, g.ball, k); f.at[1] += up; f.ball[1] += up; set(f.q, qslerp(q1, f.q, g.q, k)); set(f.bq, qslerp(q1, f.bq, g.bq, k)); poser.legTo(s, f);
        }
      }
    }
    set(root.at, at); root.yaw = yaw; [before, last] = [last, before]; for (const i of all) set(last[i], rig.Q[i]); set(beforeP, lastP); set(lastP, rig.P[HIPS]);
    return true;
  }
  // He stands in the middle of a movement: for working something out ahead of it.
  function pose(move, t) { for (const [i, v] of stand.q) set(rig.Q[i], v); set(rig.P[HIPS], stand.p); for (const k in c) delete c[k]; standing(0, c); Object.assign(c, move.at(t)); poser.solve(c, move, 0, YAW); poser.stop(); }
  return { over, pose, stand, HIPS, strain: poser.strain, get busy() { return on || carry.on || !!out; }, stop() { on = false; out = null; carry.stop(); poser.stop(); } };
}
