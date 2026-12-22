// Where a walking pet's paws go. Each paw is either down, held to one spot on the floor however the body moves over it,
// or on its way to where its shoulder or hip will be in the middle of its next step. One rule for the walk, the trot,
// the run, turning round where she stands, and the stairs.
import { wrap } from './petpath.js';

export const LEGS = ['front.L', 'front.R', 'rear.L', 'rear.R'];
// When in the stride each paw lands, per gait, in LEGS order; written so that each paw's moment slides the short way
// from one gait to the next.
export const LANDS = { walk: [0.25, 0.75, 0, 0.5], trot: [0.5, 1, 0, 0.5], run: [0.45, 0.56, 0, 0.1] };
const smooth = s => { s = Math.min(1, Math.max(0, s)); return s * s * (3 - 2 * s); };

// How far one stride carries her at a speed: longer as she speeds up, never past `most`, the longest her legs reach.
export const strideAt = (v, most, at) => most * Math.min(1, Math.max(0.45, Math.pow(Math.max(v, 0.01) / at, 0.55)));

// A paw's height on its way at s (0 to 1), `e` of the distance gone: quickly up and gently down. Between two levels it
// is up just before the stair's edge (`edge`, a share of the distance), or down only just past it.
export function swingHeight(s, e, from, to, edge, lift) {
  const climb = to - from, level = Math.abs(climb) < 0.02;
  const base = from + climb * (level ? e : climb > 0 ? smooth(e / Math.max(0.2, edge - 0.12)) : smooth((e - edge - 0.05) / Math.max(0.2, 0.95 - edge)));
  return base + lift * (level ? 1 : climb > 0 ? 0.6 : 0.3) * Math.sin(Math.PI * Math.pow(Math.min(1, Math.max(0, s)), 0.8));
}

export function makePaws() {
  const paws = LEGS.map(name => ({ name, x: 0, y: 0, z: 0, yaw: 0, down: true, s: 0, land: 0, dur: 1, skip: true, lift: false, fx: 0, fy: 0, fz: 0, fyaw: 0, tx: 0, ty: 0, tz: 0, tyaw: 0, landed: false, edge: 0.5 }));
  let phase = 0, fresh = false;
  const round = v => ((v % 1) + 1) % 1;

  // All four set down where they belong, `home(i, out)`: { x, y, z, yaw }.
  function set(home) {
    const h = {};
    paws.forEach((p, i) => { home(i, h); Object.assign(p, { x: h.x, y: h.y, z: h.z, yaw: h.yaw, down: true, s: 0, skip: true, landed: false }); });
    phase = 0;
  }
  // Where on a paw's way the stair's edge is, as a share of it.
  function edgeAt(p, floor) {
    if (!floor) return 0.5;
    let a = 0, b = 1;
    for (let k = 0; k < 5; k++) { const m = (a + b) / 2, y = floor(p.fx + (p.tx - p.fx) * m, p.fz + (p.tz - p.fz) * m, Math.max(p.fy, p.ty)); if (Math.abs(y - p.fy) < Math.abs(y - p.ty)) a = m; else b = m; }
    return (a + b) / 2;
  }
  // How long a paw is in the air, as a share of the stride: so that it lands at its moment, `land`, as near as an even
  // step allows. A new gait, whose paws land at other moments, is so taken up paw by paw, each in its own next step.
  function flight(land, swing) {
    const left = round(land - phase), even = v => Math.min(1.35 * swing, Math.max(0.65 * swing, v));
    return Math.abs(even(left) - left) <= Math.abs(even(left - 1) - left + 1) ? even(left) : even(left - 1);
  }
  const off = (p, h) => Math.hypot(p.x - h.x, p.z - h.z);
  const H = { x: 0, y: 0, z: 0, yaw: 0 };

  // One moment. `g`: { rate (strides a second), beta (the share a paw is down), lands (LEGS order), lift, reach (how
  // far behind its place a paw may be left), eps (how far out of place one may stay when she is stopping),
  // floor(x, z, from), short(i, paw, back): whether its leg no longer reaches it, that far behind and as far below as it
  // is }; `home(i, ahead, out)`: where paw i belongs `ahead` seconds from now. Returns whether any paw is
  // still on its way.
  function step(dt, g, home) {
    const swing = 1 - g.beta;
    // Set off from a chosen point of the stride: a paw whose step should be half over by now waits for its next.
    if (fresh) { fresh = false; paws.forEach((p, i) => { if (p.down) { p.land = g.lands[i]; p.skip = round(phase - p.land) > g.beta + swing / 2; } }); }
    // A paw left too far behind before its turn comes (setting off, or in a tight turn) hurries the stride along; one
    // that her leg no longer reaches (pulling up out of a run) is lifted at once.
    let hurry = 1;
    if (g.rate > 0) paws.forEach((p, i) => {
      p.lift = false;
      if (!p.down) return;
      const w = round(phase - p.land);
      home(i, 0, H); const x = H.x, z = H.z;
      home(i, 0.05, H); const v = Math.hypot(H.x - x, H.z - z) / 0.05, back = Math.hypot(p.x - x, p.z - z) * Math.sign((x - p.x) * (H.x - x) + (z - p.z) * (H.z - z));
      p.lift = back > g.reach + 0.01 || (back > 0 && !!g.short?.(i, p, back));
      if (w < g.beta) hurry = Math.max(hurry, Math.min(2.2, (g.beta - w) * v / Math.max(0.01, g.reach - back) / g.rate));
    });
    const rate = g.rate * hurry, on = dt * rate;
    phase = round(phase + on);
    let busy = false;
    paws.forEach((p, i) => {
      p.landed = false;
      if (p.down) {
        // A paw that sat a step out joins in again at its moment.
        if (p.skip && round(phase - g.lands[i]) < g.beta) { p.skip = false; p.land = g.lands[i]; }
        if (rate <= 0 || (!p.lift && (p.skip || round(phase - p.land) < g.beta))) return;
        p.dur = flight(g.lands[i], swing);
        // Already where it is going: it sits this one out.
        home(i, (p.dur + g.beta / 2) / rate, H);
        if (off(p, H) < g.eps && Math.abs(wrap(H.yaw - p.yaw)) < 0.2 && Math.abs(H.y - p.y) < 0.01) { p.skip = true; return; }
        p.down = false; p.s = 0; p.fx = p.x; p.fy = p.y; p.fz = p.z; p.fyaw = p.yaw;
      }
      // On its way: aimed again each time, on a stair only until it comes down over the tread.
      busy = true;
      const s = p.s + on / p.dur, e = smooth(s), gone = smooth(p.s);
      if (p.s === 0 || s < (Math.abs(p.ty - p.fy) < 0.02 ? 0.95 : 0.75)) { home(i, (p.dur * Math.max(0, 1 - s) + g.beta / 2) / rate, H); p.tx = H.x; p.ty = H.y; p.tz = H.z; p.tyaw = H.yaw; p.edge = Math.abs(p.ty - p.fy) < 0.02 ? 0.5 : edgeAt(p, g.floor); }
      p.s = s;
      if (s >= 1) { p.x = p.tx; p.y = p.ty; p.z = p.tz; p.yaw = p.tyaw; p.down = true; p.land = round(phase - (s - 1) * p.dur); p.s = 0; p.landed = true; return; }
      // Always from where it is, so a new aim never makes it jump.
      const share = (e - gone) / (1 - gone);
      p.x += (p.tx - p.x) * share; p.z += (p.tz - p.z) * share;
      p.y = swingHeight(s, e, p.fy, p.ty, p.edge, g.lift * Math.min(1, 0.35 + off({ x: p.fx, z: p.fz }, { x: p.tx, z: p.tz }) / 0.12));
      p.yaw = p.fyaw + wrap(p.tyaw - p.fyaw) * e;
    });
    return busy;
  }
  return { paws, set, step, get phase() { return phase; }, set phase(v) { phase = v; fresh = true; } };
}

// A landing spot moved along her way so the paw stands flat on one tread, not over its edge: the nearest spot whose
// floor is level `r` ahead and behind. `floor(d)`: the floor's height d metres along.
export function footing(floor, d, r = 0.035) {
  for (let k = 0; k <= 6; k++) for (const e of k ? [k * 0.02, -k * 0.02] : [0]) {
    const y = floor(d + e);
    if (Math.abs(floor(d + e - r) - y) < 0.02 && Math.abs(floor(d + e + r) - y) < 0.02) return d + e;
  }
  return d;
}
