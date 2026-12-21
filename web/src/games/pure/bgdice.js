// The dice's throws, worked out before they are played: a small rigid body simulation of the two cubes against the
// board's solid parts and the checkers' piles, tried from fresh random starts until both dice settle flat on the open
// field of the roller's half, apart and clear of every checker. The die's picture is turned afterwards so the number
// rolled is the face that ends up on top. Plain arrays, so it runs in the game's worker and in a test.
//   A pose is [x, y, z, qx, qy, qz, qw]; a throw is a list of frames, one every 1/60 s, each a pose per die.

// ---------- vectors and quaternions ----------
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = a => Math.hypot(a[0], a[1], a[2]);
function addTo(a, b, k = 1) { a[0] += b[0] * k; a[1] += b[1] * k; a[2] += b[2] * k; }
const qmul = (a, b) => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const qconj = q => [-q[0], -q[1], -q[2], q[3]];
const qnorm = q => { const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1; return [q[0] / l, q[1] / l, q[2] / l, q[3] / l]; };
export function qrot(q, v) {
  const t = mul(cross(q, v), 2);
  return add(add(v, mul(t, q[3])), cross(q, t));
}
// The turn that takes unit vector u onto unit vector v.
export function qfromUnit(u, v) {
  let r = dot(u, v) + 1;
  let q;
  if (r < 1e-6) { r = 0; q = Math.abs(u[0]) > Math.abs(u[2]) ? [-u[1], u[0], 0, r] : [0, -u[2], u[1], r]; }
  else q = [...cross(u, v), r];
  return qnorm(q);
}
export function qslerp(a, b, t) {
  let c = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3], s = 1;
  if (c < 0) { c = -c; s = -1; }
  if (c > 0.9995) return qnorm(a.map((x, i) => x + (s * b[i] - x) * t));
  const th = Math.acos(c), sn = Math.sin(th), wa = Math.sin((1 - t) * th) / sn, wb = (s * Math.sin(t * th)) / sn;
  return a.map((x, i) => x * wa + b[i] * wb);
}
// A turn picked evenly among all turns.
function qrandom(r) {
  const u1 = r(), u2 = r() * 2 * Math.PI, u3 = r() * 2 * Math.PI, a = Math.sqrt(1 - u1), b = Math.sqrt(u1);
  return [a * Math.sin(u2), a * Math.cos(u2), b * Math.sin(u3), b * Math.cos(u3)];
}
export function rng(seed) { let s = (seed >>> 0) % 2147483647 || 1; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }

// ---------- the faces ----------
// Faces +x, -x, +y, -y, +z, -z carry 3, 4, 1, 6, 2, 5 (opposites sum to 7).
export const FACES = [3, 4, 1, 6, 2, 5];
const AXES = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
// The number a die at turn `q` shows on top.
export function topFace(q) {
  let best = 0, by = -2;
  AXES.forEach((a, i) => { const y = qrot(q, a)[1]; if (y > by) { by = y; best = i; } });
  return FACES[best];
}
// The turn of the die's picture inside it so that, the die resting at turn `q`, `value` is the face on top.
export function faceTurn(q, value) {
  const up = qrot(qconj(q), [0, 1, 0]);
  const axis = AXES.reduce((a, c) => (dot(c, up) > dot(a, up) ? c : a));
  return qfromUnit(AXES[FACES.indexOf(value)], axis);
}

// ---------- the simulation ----------
// `world`: { ds: die size, cr: checker radius, field: the field's height, solids: [[min xyz], [max xyz]] boxes,
// stacks: [x, z, top] for every checker pile }.
// A die's eight corners, then the middles of its six faces (a pile's round side can meet a face between corners).
function corners(h) {
  const out = [];
  for (const a of [-1, 1]) for (const b of [-1, 1]) for (const c of [-1, 1]) out.push([a * h * 0.93, b * h * 0.93, c * h * 0.93]);
  for (const a of AXES) out.push(mul(a, h));
  return out;
}
const SIDES = [[-1, 0, 0], [1, 0, 0], [0, -1, 0], [0, 1, 0], [0, 0, -1], [0, 0, 1]];
function contacts(b, others, world, corner, out) {
  out.length = 0;
  const { cr, field } = world, dh = world.ds / 2, reach = dh * 1.8, x = b.x;
  // Only what the die's reach could touch this step.
  const solids = world.solids.filter(([mn, mx]) => x[0] > mn[0] - reach && x[0] < mx[0] + reach && x[1] > mn[1] - reach && x[1] < mx[1] + reach && x[2] > mn[2] - reach && x[2] < mx[2] + reach);
  const stacks = world.stacks.filter(([sx, sz, top]) => Math.abs(x[0] - sx) < cr + reach && Math.abs(x[2] - sz) < cr + reach && x[1] - reach < top);
  corner.forEach((c, ci) => {
    const p = add(qrot(b.q, c), b.x), tip = ci < 8;
    if (tip) for (const [mn, mx] of solids) {
      if (p[0] <= mn[0] || p[0] >= mx[0] || p[1] <= mn[1] || p[1] >= mx[1] || p[2] <= mn[2] || p[2] >= mx[2]) continue;
      const pen = [p[0] - mn[0], mx[0] - p[0], p[1] - mn[1], mx[1] - p[1], p[2] - mn[2], mx[2] - p[2]];
      let k = 0;
      for (let j = 1; j < 6; j++) if (pen[j] < pen[k]) k = j;
      out.push({ p, n: SIDES[k], d: pen[k] });
    }
    for (const [sx, sz, top] of stacks) {
      const dx = p[0] - sx, dz = p[2] - sz;
      if (dx > cr || dx < -cr || dz > cr || dz < -cr) continue;
      const r = Math.hypot(dx, dz);
      if (r >= cr || p[1] >= top || p[1] < field) continue;
      const up = top - p[1], side = cr - r;
      out.push(up < side ? { p, n: [0, 1, 0], d: up } : { p, n: [dx / r, 0, dz / r], d: side });
    }
    if (tip) for (const o of others) {
      const q = qrot(qconj(o.q), sub(p, o.x)), h = dh * 0.99;
      if (Math.abs(q[0]) >= h || Math.abs(q[1]) >= h || Math.abs(q[2]) >= h) continue;
      const pen = [h - Math.abs(q[0]), h - Math.abs(q[1]), h - Math.abs(q[2])];
      const k = pen.indexOf(Math.min(...pen)), n = [0, 0, 0];
      n[k] = Math.sign(q[k]);
      out.push({ p, n: qrot(o.q, n), d: pen[k], other: o });
    }
  });
  return out;
}
function impulse(b, c, e, mu, invI) {
  const r = sub(c.p, b.x), o = c.other, ro = o ? sub(c.p, o.x) : null;
  const vel = (body, rr) => add(body.v, cross(body.w, rr));
  const vr = o ? sub(vel(b, r), vel(o, ro)) : vel(b, r);
  const vn = dot(vr, c.n);
  if (vn >= 0) return;
  const k = (rr, n) => dot(mul(cross(cross(rr, n), rr), invI), n);
  const kn = 1 + k(r, c.n) + (o ? 1 + k(ro, c.n) : 0);
  const j = (-(1 + (vn < -0.06 ? e : 0)) * vn) / kn;
  const apply = (body, rr, J, s) => { addTo(body.v, J, s); addTo(body.w, cross(rr, J), invI * s); };
  const J = mul(c.n, j);
  apply(b, r, J, 1);
  if (o) apply(o, ro, J, -1);
  const vt = sub(vr, mul(c.n, vn)), sp = len(vt);
  if (sp > 1e-6) {
    const t = mul(vt, 1 / sp), kt = 1 + k(r, t) + (o ? 1 + k(ro, t) : 0);
    const JT = mul(t, -Math.min(sp / kt, mu * j));
    apply(b, r, JT, 1);
    if (o) apply(o, ro, JT, -1);
  }
}
// The highest solid or checker top under a point, from below it.
function groundUnder(p, world) {
  let y = 0;
  for (const [mn, mx] of world.solids) if (p[0] > mn[0] && p[0] < mx[0] && p[2] > mn[2] && p[2] < mx[2] && mx[1] <= p[1] + 0.002) y = Math.max(y, mx[1]);
  for (const [sx, sz, top] of world.stacks) if (Math.hypot(p[0] - sx, p[2] - sz) < world.cr && top <= p[1] + 0.002) y = Math.max(y, top);
  return y;
}
// Runs a throw to rest; one pose per die every 1/60 s.
export function simulate(bodies, world, maxT = 3.2) {
  const dt = 1 / 1200, invI = 6 / (world.ds * world.ds), dh = world.ds / 2, corner = corners(dh), cs = [], frames = [];
  const quiet = bodies.map(() => 0);
  for (let s = 0, t = 0; t < maxT; s++, t += dt) {
    for (const b of bodies) if (!b.done) b.v[1] -= 9.81 * dt;
    for (let it = 0; it < 4; it++) for (const b of bodies) {
      if (b.done) continue;
      contacts(b, bodies.filter(o => o !== b), world, corner, cs);
      b.touch = cs.length > 0;
      for (const c of cs) impulse(b, c, 0.32, 0.38, invI);
      if (it === 3) for (const c of cs) {
        const d = Math.max(0, c.d - 0.00005) * 0.4;
        if (!c.other) addTo(b.x, c.n, d); else { addTo(b.x, c.n, d / 2); addTo(c.other.x, c.n, -d / 2); }
      }
    }
    bodies.forEach((b, i) => {
      if (b.done) return;
      // Rolling and sliding die down on the leather; slow and touching, they die down fast so a die never shivers.
      const slow = b.touch && len(b.v) < 0.06;
      b.w = mul(b.w, Math.exp(-dt * (b.touch ? (slow ? 22 : 5) : 0.4)));
      if (b.touch) { const k = Math.exp(-dt * (slow ? 9 : 1.2)); b.v[0] *= k; b.v[2] *= k; }
      addTo(b.x, b.v, dt);
      const wq = qmul([b.w[0], b.w[1], b.w[2], 0], b.q);
      b.q = qnorm(b.q.map((x, k) => x + 0.5 * dt * wq[k]));
      quiet[i] = b.touch && len(b.v) < 0.02 && len(b.w) < 2.5 ? quiet[i] + dt : 0;
      if (quiet[i] > 0.08) {
        // Settles flat: the face most nearly up turns the last few degrees, as a die rocking onto its face does.
        const up = AXES.map(a => qrot(b.q, a)).reduce((a, c) => (c[1] > a[1] ? c : a));
        b.from = b.q.slice(); b.fromY = b.x[1];
        b.to = qnorm(qmul(qfromUnit(up, [0, 1, 0]), b.q));
        b.done = t; b.rest = groundUnder(b.x, world) + dh;
      }
    });
    for (const b of bodies) if (b.done && t - b.done < 0.14) { const u = (t - b.done) / 0.14, e = u * u * (3 - 2 * u); b.q = qslerp(b.from, b.to, e); b.x[1] = b.fromY + (b.rest - b.fromY) * e; }
    if (s % 20 === 0) frames.push(bodies.map(b => [...b.x, ...b.q]));
    if (bodies.every(b => b.done && t - b.done > 0.16)) break;
  }
  return frames;
}

// Where a resting die may be: inside `area` ([x0, x1, z0, z1]), flat on the field, and clear of every checker by a few
// millimetres (dice never lean on a pile).
export function restsWell(pose, world, area) {
  const [x, y, z] = pose, dh = world.ds / 2;
  if (x < area[0] + dh || x > area[1] - dh || z < area[2] + dh || z > area[3] - dh) return false;
  if (Math.abs(y - (world.field + dh)) > 0.0008) return false;
  if (Math.abs(topFaceY(pose) - 1) > 1e-3) return false;
  return world.stacks.every(([sx, sz]) => Math.hypot(x - sx, z - sz) >= world.cr + dh * Math.SQRT2 + 0.003);
}
const topFaceY = p => Math.max(...AXES.map(a => qrot(p.slice(3), a)[1]));

// The starting state of each die for a throw: `spec` { from: [x, y, z] per die, vel: [vx, vy, vz], spread: [sx, sy, sz]
// of that velocity, spin } in board metres and seconds.
function starts(spec, r) {
  return spec.from.map(f => ({
    x: f.slice(), q: qrandom(r),
    v: spec.vel.map((v, k) => v + (r() - 0.5) * spec.spread[k]),
    w: [0, 1, 2].map(() => (r() - 0.5) * spec.spin),
  }));
}
// A throw that lands well, tried from fresh starts (seeded) until one does or `budget` ms are spent; null if none did.
// `time`: the shortest and longest a throw may take, in seconds.
export function findThrow(world, spec, area, { seed = 1, time = [0.5, 2.4], budget = 1500, now = () => performance.now() } = {}) {
  const r = rng(seed), t0 = now(), n = spec.from.length;
  for (let tries = 1; now() - t0 < budget; tries++) {
    const bodies = starts(spec, r), frames = simulate(bodies, world), last = frames[frames.length - 1], T = frames.length / 60;
    if (!bodies.every(b => b.done) || T < time[0] || T > time[1]) continue;
    if (!last.every(p => restsWell(p, world, area))) continue;
    if (n === 2 && Math.hypot(last[0][0] - last[1][0], last[0][2] - last[1][2]) < world.ds * 1.5) continue;
    return { frames, tries };
  }
  return null;
}

// The quick throw: dropped a few centimetres with a spin, one bounce, flat. Used for reduced motion and whenever a
// worked out throw is not to hand. The spots are picked from the open field of `area`, clear of checkers and apart.
export function quickThrow(world, area, n, seed = 1) {
  const r = rng(seed), dh = world.ds / 2, spots = [];
  const ok = (x, z) => restsWell([x, world.field + dh, z, 0, 0, 0, 1], world, area) && spots.every(s => Math.hypot(s[0] - x, s[1] - z) > world.ds * 1.8);
  for (let i = 0; i < 400 && spots.length < n; i++) {
    const x = area[0] + dh + r() * (area[1] - area[0] - 2 * dh), z = area[2] + dh + r() * (area[3] - area[2] - 2 * dh);
    if (ok(x, z)) spots.push([x, z]);
  }
  // A board with no room left (it cannot happen with 30 checkers on a full size field) still gets its dice.
  while (spots.length < n) spots.push([(area[0] + area[1]) / 2 + spots.length * world.ds * 2, (area[2] + area[3]) / 2]);
  const dice = spots.map(([x, z]) => {
    const yaw = (r() - 0.5) * 1.2, end = [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)], start = qnorm(qmul(end, qrandom(r).map((v, k) => (k === 3 ? v + 2.5 : v))));
    return { x, z, start, end };
  });
  const frames = [], N = 30, rest = world.field + dh, h0 = 0.045;
  for (let f = 0; f <= N; f++) {
    const u = f / N;
    // A fall to the felt at 0.45, a small hop, then still.
    const y = u < 0.45 ? rest + h0 * (1 - (u / 0.45) ** 2) : u < 0.8 ? rest + 0.006 * Math.sin(Math.PI * (u - 0.45) / 0.35) : rest;
    const e = Math.min(1, u / 0.8), s = e * e * (3 - 2 * e);
    frames.push(dice.map(d => [d.x, y, d.z, ...qslerp(d.start, d.end, s)]));
  }
  return { frames, tries: 0 };
}
