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
  const paws = LEGS.map(name => ({ name, x: 0, y: 0, z: 0, yaw: 0, down: true, s: 0, late: false, fx: 0, fy: 0, fz: 0, fyaw: 0, tx: 0, ty: 0, tz: 0, tyaw: 0, landed: false, lift: false, edge: 0.5 }));
  let phase = 0;

  // All four set down where they belong, `home(i, out)`: { x, y, z, yaw }.
  function set(home) {
    const h = {};
    paws.forEach((p, i) => { home(i, h); Object.assign(p, { x: h.x, y: h.y, z: h.z, yaw: h.yaw, down: true, s: 0, landed: false }); });
    phase = 0;
  }
  // Where on a paw's way the stair's edge is, as a share of it.
  function edgeAt(p, floor) {
    if (!floor) return 0.5;
    let a = 0, b = 1;
    for (let k = 0; k < 5; k++) { const m = (a + b) / 2, y = floor(p.fx + (p.tx - p.fx) * m, p.fz + (p.tz - p.fz) * m, Math.max(p.fy, p.ty)); if (Math.abs(y - p.fy) < Math.abs(y - p.ty)) a = m; else b = m; }
    return (a + b) / 2;
  }
  const off = (p, h) => Math.hypot(p.x - h.x, p.z - h.z);
  const H = { x: 0, y: 0, z: 0, yaw: 0 };

  // One frame. `g`: { rate (strides a second), beta (the share a paw is down), lands (LEGS order), lift, reach (how
  // far behind its place a paw may be left), eps (how far out of place one may stay when she is stopping),
  // floor(x, z, from) }; `home(i, ahead, out)`: where paw i belongs `ahead` seconds from now. Returns whether any paw is
  // still on its way.
  function step(dt, g, home) {
    // A paw left too far behind before its turn comes (setting off, or in a tight turn) hurries the stride along; one
    // that her leg no longer reaches (pulling up out of a run) is lifted at once.
    let hurry = 1;
    if (g.rate > 0) paws.forEach((p, i) => {
      p.lift = false;
      if (!p.down) return;
      const w = (((phase - g.lands[i]) % 1) + 1) % 1;
      home(i, 0, H); const x = H.x, z = H.z;
      home(i, 0.05, H); const v = Math.hypot(H.x - x, H.z - z) / 0.05, back = Math.hypot(p.x - x, p.z - z) * Math.sign((x - p.x) * (H.x - x) + (z - p.z) * (H.z - z));
      p.lift = back > g.reach + 0.04;
      if (w < g.beta) hurry = Math.max(hurry, Math.min(2.2, (g.beta - w) * v / Math.max(0.01, g.reach - back) / g.rate));
    });
    const rate = g.rate * hurry;
    phase = (phase + dt * rate) % 1;
    let busy = false;
    paws.forEach((p, i) => {
      p.landed = false;
      const w = (((phase - g.lands[i]) % 1) + 1) % 1, swing = 1 - g.beta;
      if (p.down) {
        const s = p.lift ? 0 : (w - g.beta) / swing;
        // Time to lift: unless it is already where it is going, or its moment has mostly gone (then the next one).
        if (s < 0) { p.late = false; return; }
        if (!p.lift && p.late || rate <= 0) return;
        if (s > 0.5) { p.late = true; return; }
        home(i, (swing * (1 - s) + g.beta / 2) / rate, H);
        if (off(p, H) < g.eps && Math.abs(wrap(H.yaw - p.yaw)) < 0.2 && Math.abs(H.y - p.y) < 0.01) { p.late = true; return; }
        p.down = false; p.s = 0; p.s0 = s; p.fx = p.x; p.fy = p.y; p.fz = p.z; p.fyaw = p.yaw;
      }
      // On its way: aimed again each frame, less and less freely as it comes down.
      busy = true;
      // A change of gait may call it down at once, or put its landing off: it hurries there or comes down first.
      const even = dt * Math.max(rate, 1) / (swing * (1 - p.s0)), at = w < g.beta ? 1 : ((w - g.beta) / swing - p.s0) / (1 - p.s0);
      const s = Math.min(p.s + even * 1.6, Math.max(p.s + even * 0.6, at));
      home(i, rate > 0 ? (swing * (1 - s) * (1 - p.s0) + g.beta / 2) / rate : 0, H);
      if (s < 0.75 || p.s === 0) { p.tx = H.x; p.ty = H.y; p.tz = H.z; p.tyaw = H.yaw; p.edge = Math.abs(p.ty - p.fy) < 0.02 ? 0.5 : edgeAt(p, g.floor); }
      const e = smooth(s), gone = smooth(p.s);
      p.s = s;
      if (s >= 1) { p.x = p.tx; p.y = p.ty; p.z = p.tz; p.yaw = p.tyaw; p.down = true; p.s = 0; p.late = w >= g.beta; p.landed = true; return; }
      // Always from where it is, so a new aim never makes it jump.
      const share = (e - gone) / (1 - gone);
      p.x += (p.tx - p.x) * share; p.z += (p.tz - p.z) * share;
      p.y = swingHeight(s, e, p.fy, p.ty, p.edge, g.lift * Math.min(1, 0.35 + off({ x: p.fx, z: p.fz }, { x: p.tx, z: p.tz }) / 0.12));
      p.yaw = p.fyaw + wrap(p.tyaw - p.fyaw) * e;
    });
    return busy;
  }
  return { paws, set, step, get phase() { return phase; }, set phase(v) { phase = v; } };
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
