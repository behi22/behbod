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

// A paw's height on its way at s (0 to 1), `e` of the distance gone: quickly up and gently down. Between two levels it is
// up before it comes over the stair's edge (`edge`, a share of the distance), or stays up until it is past it: no more
// steeply than that takes, so that her leg neither folds flat nor snaps out. `since`: when on its way it was sent to
// another level, at the height `from`; `sent`: how much of the distance was gone then. Down two steps in one stride it
// goes by the tread between them, `mid` high, whose own edge is at `first`.
const NOSE = 0.19, FALL = 0.45, CLIMB = 0.42;
const when = (e, lag) => Math.pow(0.5 - Math.sin(Math.asin(1 - 2 * e) / 3), 1 / lag), upBy = edge => Math.max(0.12, edge - NOSE);
const humpAt = s => Math.sin(Math.PI * Math.pow(Math.min(1, Math.max(0, s)), 0.8));
export function swingHeight(s, e, from, to, edge, lift, lag = 1, since = 0, sent = 0, mid = from, first = 0) {
  const climb = to - from, level = Math.abs(climb) < 0.02, hump = humpAt(s);
  if (level) return from + climb * e + lift * hump;
  if (climb > 0) return from + climb * smooth((s - since) / Math.max(0.3, when(upBy(edge), lag) - since)) + lift * 0.5 * hump;
  const fall = at => { const past = Math.max(sent, Math.min(at + NOSE, Math.max(0.8, at + 0.01))); return smooth((e - past) / Math.max(0.1, Math.min(FALL, 0.98 - past))); };
  return from + (mid - from) * fall(first) + (to - mid) * fall(edge) + lift * 0.5 * hump;
}
// A paw that starts close under a step goes up first and only then ahead, so that it has `CLIMB` of its way to rise in.
const lagUnder = (edge, lag) => Math.min(2, Math.max(lag, lag * Math.log(when(upBy(edge), lag)) / Math.log(CLIMB)));

// On to another level a paw takes at least AIR seconds and comes down no faster than DROP metres a second: in a quick
// stride it would be there from one frame to the next.
// Where her way winds along a round step's edge the mark leaps about: past LATE of its way a paw keeps to the tread it goes
// for, and its speed never changes by more than SNATCH metres a second in a second, as much as a run on level floor asks.
const FOLLOW = 3.4, DROP = 2.8, AIR = 0.2, LATE = 0.6, SNATCH = 200;

export function makePaws() {
  const paws = LEGS.map(name => ({ name, x: 0, y: 0, z: 0, yaw: 0, down: true, s: 0, land: 0, dur: 1, skip: true, lift: false, fx: 0, fy: 0, fz: 0, fyaw: 0, tx: 0, ty: 0, tz: 0, tyaw: 0, landed: false, full: 0, late: 0, again: false, edge: 0.5, base: 0, since: 0, sent: 0, mid: 0, first: 0, vx: 0, vy: 0, vz: 0 }));
  let phase = 0, fresh = false;
  const round = v => ((v % 1) + 1) % 1;

  // All four set down where they belong, `home(i, out)`: { x, y, z, yaw }.
  function set(home) {
    const h = {};
    paws.forEach((p, i) => { home(i, h); Object.assign(p, { x: h.x, y: h.y, z: h.z, yaw: h.yaw, down: true, s: 0, skip: true, landed: false, full: 0, late: 0, again: false }); });
    phase = 0;
  }
  // Whether the leg of paw p is at the end of its reach. `full`, 0 to 1: how far its heel had to come up for it as her
  // body was last drawn (petbody.js); without a body it stays 0.
  const out = p => p.full > 0.25;
  // Where on a paw's way the stair's edge is, as a share of it: going up the first one it comes to, going down the last.
  // Risen for it, or come past it, it has that edge behind it (`had`), however her way winds along a round one.
  function edgeAt(p, floor, had) {
    if (!floor) return 0.5;
    const up = p.ty > p.fy, low = Math.min(p.fy, p.ty), over = k => floor(p.fx + (p.tx - p.fx) * k, p.fz + (p.tz - p.fz) * k, Math.max(p.fy, p.ty)) > low + 0.02;
    let a = up ? 0 : 1, b = 1 - a;
    for (let k = 1; k < 8; k++) if (over(up ? k / 8 : 1 - k / 8)) { b = up ? k / 8 : 1 - k / 8; break; } else a = up ? k / 8 : 1 - k / 8;
    for (let k = 0; k < 3; k++) { const m = (a + b) / 2; if (over(m)) b = m; else a = m; }
    const now = (a + b) / 2;
    return up || floor(p.x, p.z, Math.max(p.fy, p.ty)) < p.ty + 0.02 ? Math.min(had, now) : now;
  }
  // Going down over two steps: how high the tread between them is, and where on the way the first of the two edges is.
  function between(p, floor) {
    const at = k => floor(p.fx + (p.tx - p.fx) * k, p.fz + (p.tz - p.fz) * k, Math.max(p.fy, p.ty)), mid = floor ? at(p.edge - 0.05) : p.fy;
    p.mid = p.base; p.first = 0;
    if (mid > p.fy - 0.02 || mid < p.ty + 0.02) return;
    p.mid = mid;
    while (p.first < p.edge && at(p.first) > mid + 0.02) p.first += 0.04;
  }
  // Off from where it is.
  function leave(p) { p.down = false; p.s = p.late = p.vx = p.vy = p.vz = 0; p.fx = p.x; p.fy = p.base = p.y; p.fz = p.z; p.fyaw = p.yaw; p.since = p.sent = 0; }
  // How long a paw is in the air, as a share of the stride: so that it lands at its moment, `land`, as near as an even
  // step allows. A new gait, whose paws land at other moments, is so taken up paw by paw, each in its own next step.
  function flight(land, swing) {
    const left = round(land - phase), even = v => Math.min(1.35 * swing, Math.max(0.65 * swing, v));
    return Math.abs(even(left) - left) <= Math.abs(even(left - 1) - left + 1) ? even(left) : even(left - 1);
  }
  const off = (p, h) => Math.hypot(p.x - h.x, p.z - h.z);
  const H = { x: 0, y: 0, z: 0, yaw: 0 };

  // Where paw p is to land, `ahead` seconds from now. Once it is half way there its mark moves no faster than a paw
  // could follow it, but from one tread to another.
  function aim(p, i, ahead, dt, home) {
    home(i, ahead, H);
    if (p.s > LATE && Math.abs(H.y - p.ty) > 0.02) return;
    const k = p.s < 0.5 || Math.abs(H.y - p.ty) > 0.02 ? 1 : Math.min(1, FOLLOW * dt / (off({ x: p.tx, z: p.tz }, H) || 1));
    p.tx += (H.x - p.tx) * k; p.tz += (H.z - p.tz) * k; p.ty = H.y; p.tyaw = H.yaw;
  }

  // On to x, y, z, or as far that way as its speed may change, and not into either floor; whether it is there.
  function move(p, x, y, z, dt) {
    if (!(dt > 0)) return false;
    const ax = (x - p.x) / dt - p.vx, ay = (y - p.y) / dt - p.vy, az = (z - p.z) / dt - p.vz, k = Math.min(1, SNATCH * dt / (Math.hypot(ax, ay, az) || 1));
    p.vx += ax * k; p.vy += ay * k; p.vz += az * k;
    p.x += p.vx * dt; p.z += p.vz * dt;
    const y0 = p.y; p.y = Math.max(p.y + p.vy * dt, Math.min(p.fy, p.ty)); p.vy = (p.y - y0) / dt;
    return k === 1;
  }

  // One moment. `g`: { rate (strides a second), beta (the share a paw is down), lands (LEGS order), lift, reach (how
  // far behind its place a paw may be left), eps (how far out of place one may stay when she is stopping), lag (a front
  // and a hind paw's way through the air: under 1 it is quicker off, over 1 it lingers), floor(x, z, from), short(i, paw):
  // whether its leg no longer reaches it }; `home(i, ahead, out)`: where paw i belongs `ahead` seconds from now. Returns
  // whether any paw is still on its way.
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
      p.lift = back > g.reach + 0.01 || !!g.short?.(i, p) || out(p);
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
        leave(p); p.ty = H.y;
      }
      // On its way: aimed again each time, on a stair only until it comes down over the tread.
      busy = true;
      const air = Math.max(p.dur / rate, Math.abs(p.ty - p.fy) > 0.05 ? AIR : 0), s = p.s + dt / air, high = p.ty;
      if (p.s === 0 || s < (Math.abs(p.ty - p.fy) < 0.02 ? 0.95 : 0.75)) { aim(p, i, air * Math.max(0, 1 - s) + g.beta / 2 / rate, dt, home); p.edge = Math.abs(p.ty - p.fy) < 0.02 ? 0.5 : edgeAt(p, g.floor, p.s > 0 && Math.abs(p.ty - high) < 0.02 ? p.edge : 1); }
      const lift = g.lift * Math.min(1, 0.35 + off({ x: p.fx, z: p.fz }, { x: p.tx, z: p.tz }) / 0.12);
      if (p.s > 0 && Math.abs(p.ty - high) > 0.02) { p.base = p.y - lift * 0.5 * humpAt(p.s); p.since = p.s; p.sent = smooth(Math.pow(p.s, g.lag[i >> 1])); }
      if (p.ty < p.fy - 0.02) between(p, g.floor);
      const lag = p.ty > p.fy + 0.02 ? lagUnder(p.edge, g.lag[i >> 1]) : g.lag[i >> 1], e = smooth(Math.pow(s, lag)), gone = smooth(Math.pow(p.s, lag));
      p.s = s;
      const low = p.y - DROP * dt;
      if (s >= 1) {
        const y = Math.max(p.ty, low), there = move(p, p.tx, y, p.tz, dt); p.yaw = p.tyaw; p.late = p.late ? p.late + on : (s - 1) * air * rate;
        if (!there || y > p.ty) { p.s = 1; return; }
        p.x = p.tx; p.y = p.ty; p.z = p.tz;
        // Over its place before her leg reaches there, it comes down once her body is near enough. That late that it would
        // be lifted again by now, it goes straight on to its next place, once.
        if (out(p) && p.late < g.beta) { p.s = 1; return; }
        if (out(p) && !p.again) { leave(p); p.again = true; p.dur = swing; return; }
        p.down = true; p.land = round(phase - p.late); p.s = p.late = 0; p.again = false; p.landed = true; return;
      }
      // Always from where it is, so a new aim never makes it jump.
      const share = (e - gone) / (1 - gone);
      move(p, p.x + (p.tx - p.x) * share, Math.max(low, swingHeight(s, e, p.base, p.ty, p.edge, lift, lag, p.since, p.sent, p.ty < p.fy - 0.02 ? p.mid : p.base, p.first)), p.z + (p.tz - p.z) * share, dt);
      p.yaw = p.fyaw + wrap(p.tyaw - p.fyaw) * e;
    });
    return busy;
  }
  return { paws, set, step, get phase() { return phase; }, set phase(v) { phase = v; fresh = true; } };
}

// A landing spot moved along her way so the paw stands flat on one tread, not over its edge: the nearest spot whose
// floor is level `r` ahead and behind, and no higher as far as her toes reach ahead and her `heel` behind. `floor(d)`: the
// floor's height d metres along.
const TOES = 0.055;
export function footing(floor, d, heel = 0, r = 0.035) {
  for (let k = 0; k <= 6; k++) for (const e of k ? [k * 0.02, -k * 0.02] : [0]) {
    const y = floor(d + e);
    if (Math.abs(floor(d + e - r) - y) < 0.02 && Math.abs(floor(d + e + r) - y) < 0.02 && floor(d + e + TOES) < y + 0.02 && !(heel && floor(d + e - heel) > y + 0.02)) return d + e;
  }
  return d;
}
