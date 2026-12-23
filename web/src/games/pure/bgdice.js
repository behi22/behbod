// The dice's throws, worked out before they are played: a small rigid body simulation of the two cubes against the
// board's solid parts, the checkers' piles and the inside of the cup, tried from fresh random starts until both dice
// settle flat on the open field of the roller's half, apart and clear of every checker. The die's picture is turned
// afterwards so the number rolled is the face that ends up on top. Plain arrays, so it runs in the game's worker and in
// a test. The roll from the cup is in bgcup.js.
//   A pose is [x, y, z, qx, qy, qz, qw]; a throw is a list of frames, one every 1/60 s, each a pose per die.

// ---------- vectors and quaternions ----------
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = a => Math.hypot(a[0], a[1], a[2]);
function addTo(a, b, k = 1) { a[0] += b[0] * k; a[1] += b[1] * k; a[2] += b[2] * k; }
export const qmul = (a, b) => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
export const qconj = q => [-q[0], -q[1], -q[2], q[3]];
const qnorm = q => { const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1; return [q[0] / l, q[1] / l, q[2] / l, q[3] / l]; };
export function qrot(q, v) {
  const t = mul(cross(q, v), 2);
  return add(add(v, mul(t, q[3])), cross(q, t));
}
// The turn that takes unit vector u onto unit vector v.
function qfromUnit(u, v) {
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
// A die's eight corners, then the middles of its twelve edges and six faces (which meet the top of a pile smaller than
// the die).
const CORNERS = 8;
function corners(h) {
  const out = [], k = h * 0.93;
  for (const a of [-1, 1]) for (const b of [-1, 1]) for (const c of [-1, 1]) out.push([a * k, b * k, c * k]);
  for (const a of [-1, 1]) for (const b of [-1, 1]) out.push([0, a * k, b * k], [a * k, 0, b * k], [a * k, b * k, 0]);
  for (const a of AXES) out.push(mul(a, h));
  return out;
}
const SIDES = [[-1, 0, 0], [1, 0, 0], [0, -1, 0], [0, 1, 0], [0, 0, -1], [0, 0, 1]];
// The middle of the part of a line (from `a` to `c`, in a die's own space) inside the die, or null.
function cut(a, c, h) {
  let t0 = 0, t1 = 1;
  for (let k = 0; k < 3; k++) {
    const d = c[k] - a[k];
    if (Math.abs(d) < 1e-9) { if (Math.abs(a[k]) >= h) return null; continue; }
    const u = (-h - a[k]) / d, v = (h - a[k]) / d;
    t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v));
    if (t0 >= t1) return null;
  }
  const t = (t0 + t1) / 2;
  return [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t, a[2] + (c[2] - a[2]) * t];
}
// Die `b` pushed off a point inside it (`m`, in its own space) through its nearest face.
function pushOff(b, m, h, out, other) {
  const pen = m.map(x => h - Math.abs(x)), k = pen.indexOf(Math.min(...pen)), n = [0, 0, 0];
  n[k] = -Math.sign(m[k]);
  out.push({ p: add(qrot(b.q, m), b.x), n: qrot(b.q, n), d: pen[k], other });
}
// A die against a straight edge, and against the twelve edges of the other die (which gives no way once it lies still).
function againstEdge(b, [e0, e1], h, out) {
  const back = qconj(b.q), m = cut(qrot(back, sub(e0, b.x)), qrot(back, sub(e1, b.x)), h);
  if (m) pushOff(b, m, h, out);
}
const RIBS = [0, 1, 2, 3, 4, 5, 6, 7].flatMap(i => [1, 2, 4].filter(bit => !(i & bit)).map(bit => [i, i | bit]));
function againstDie(b, o, corner, h, out) {
  const back = qconj(b.q), turn = qmul(back, o.q), at = qrot(back, sub(o.x, b.x)), l = corner.slice(0, CORNERS).map(c => add(qrot(turn, c), at));
  for (const [i, j] of RIBS) { const m = cut(l[i], l[j], h); if (m) pushOff(b, m, h, out, o.done ? null : o); }
}
// The four edges round the top of a box.
function rim([mn, mx]) {
  const y = mx[1], c = [[mn[0], y, mn[2]], [mx[0], y, mn[2]], [mx[0], y, mx[2]], [mn[0], y, mx[2]]];
  return c.map((p, i) => [p, c[(i + 1) % 4]]);
}
// A die in the cup: its corners against the round wall, the floor and, while the hand is over it, the mouth. It is out
// once no corner is left inside.
function inCup(b, cup, corner, out) {
  const { x, q, v, w, axis, back, shape, lid } = cup.now;
  let inside = false;
  for (let i = 0; i < CORNERS; i++) {
    const p = add(qrot(b.q, corner[i]), b.x), l = qrot(back, sub(p, x));
    if (l[1] < shape.h) inside = true; else if (!lid) continue;
    const r = Math.hypot(l[0], l[2]), wall = shape.in0 + (shape.in1 - shape.in0) * Math.min(1, Math.max(0, l[1] / shape.h));
    const hit = (n, d) => out.push({ p, n, d, vel: add(v, cross(w, sub(p, x))) });
    if (r > wall) hit(qrot(q, [-l[0] / r, 0, -l[2] / r]), r - wall);
    if (l[1] < shape.floor) hit(axis, shape.floor - l[1]);
    if (lid && l[1] > shape.h) hit(mul(axis, -1), l[1] - shape.h);
  }
  if (!inside) b.cup = false;
}
function contacts(b, others, world, corner, out, cup) {
  out.length = 0;
  const { cr, field } = world, dh = world.ds / 2, reach = dh * 1.8, x = b.x;
  const near = others.filter(o => len(sub(o.x, x)) < dh * 3.5);
  if (b.cup) {
    inCup(b, cup, corner, out);
    for (const o of near) againstDie(b, o, corner, dh * 0.95, out);
    return out;
  }
  // Only what the die's reach could touch this step.
  const solids = world.solids.filter(([mn, mx]) => x[0] > mn[0] - reach && x[0] < mx[0] + reach && x[1] > mn[1] - reach && x[1] < mx[1] + reach && x[2] > mn[2] - reach && x[2] < mx[2] + reach);
  const stacks = world.stacks.filter(([sx, sz, top]) => Math.abs(x[0] - sx) < cr + reach && Math.abs(x[2] - sz) < cr + reach && x[1] - reach < top);
  if (!solids.length && !stacks.length && !near.length) return out;
  for (const o of near) againstDie(b, o, corner, dh * 0.95, out);
  for (const s of solids) if (s[1][1] > field) for (const e of rim(s)) againstEdge(b, e, dh, out);
  // A pile against a die's face: the upright line of its round side nearest the die.
  for (const [sx, sz, top] of stacks) {
    const dx = x[0] - sx, dz = x[2] - sz, k = cr / (Math.hypot(dx, dz) || 1), px = sx + dx * k, pz = sz + dz * k;
    againstEdge(b, [[px, field, pz], [px, top, pz]], dh, out);
  }
  corner.forEach((c, ci) => {
    const p = add(qrot(b.q, c), b.x);
    if (ci < CORNERS) for (const [mn, mx] of solids) {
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
  });
  return out;
}
function impulse(b, c, e, mu, invI) {
  const r = sub(c.p, b.x), o = c.other, ro = o ? sub(c.p, o.x) : null;
  const vel = (body, rr) => add(body.v, cross(body.w, rr));
  const vr = o ? sub(vel(b, r), vel(o, ro)) : c.vel ? sub(vel(b, r), c.vel) : vel(b, r);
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
// Runs a throw to rest, or from `from` to `until` seconds; one pose per die every 1/60 s. `cup`: the cup the dice
// marked `cup` start in ({ shape: its inside, at: t => its pose, lid: held shut until then }).
export function simulate(bodies, world, { from = 0, until = from + 3.2, cup = null } = {}) {
  const dt = 1 / 1200, invI = 6 / (world.ds * world.ds), dh = world.ds / 2, corner = corners(dh), cs = [], frames = [];
  const quiet = bodies.map(() => 0);
  let ahead = null;
  for (let s = 0, n = Math.round((until - from) / dt); s < n; s++) {
    const t = from + s * dt;
    if (cup && bodies.some(b => b.cup)) {
      const a = ahead || cup.at(t), z = ahead = cup.at(t + dt), q = a.slice(3), turn = qmul(z.slice(3), qconj(q)), k = (turn[3] < 0 ? -2 : 2) / dt;
      cup.now = { x: a.slice(0, 3), q, v: [0, 1, 2].map(i => (z[i] - a[i]) / dt), w: [turn[0] * k, turn[1] * k, turn[2] * k],
        axis: qrot(q, [0, 1, 0]), back: qconj(q), shape: cup.shape, lid: t < cup.lid };
    }
    for (const b of bodies) if (!b.done) { b.v[1] -= 9.81 * dt; if (b.touch && !b.cup) b.v[2] -= world.dish * b.x[2] * dt; }
    for (let it = 0; it < 4; it++) for (const b of bodies) {
      if (b.done) continue;
      contacts(b, bodies.filter(o => o !== b), world, corner, cs, cup);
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
      const slow = b.touch && !b.cup && len(b.v) < 0.06;
      b.w = mul(b.w, Math.exp(-dt * (b.touch ? (slow ? 22 : 5) : 0.4)));
      if (b.touch) { const k = Math.exp(-dt * (slow ? 9 : 1.2)); b.v[0] *= k; b.v[2] *= k; }
      addTo(b.x, b.v, dt);
      const wq = qmul([b.w[0], b.w[1], b.w[2], 0], b.q);
      b.q = qnorm(b.q.map((x, k) => x + 0.5 * dt * wq[k]));
      quiet[i] = b.touch && !b.cup && len(b.v) < 0.02 && len(b.w) < 2.5 ? quiet[i] + dt : 0;
      if (quiet[i] > 0.08) {
        // Settles flat: the face most nearly up turns the last few degrees, as a die rocking onto its face does.
        const up = AXES.map(a => qrot(b.q, a)).reduce((a, c) => (c[1] > a[1] ? c : a));
        b.from = b.q.slice(); b.fromY = b.x[1];
        b.to = qnorm(qmul(qfromUnit(up, [0, 1, 0]), b.q));
        const flat = groundUnder(b.x, world) + dh;
        // Held up by the other die or a pile's edge, it stays where it is.
        b.done = t; b.rest = b.x[1] - flat > dh / 2 ? b.x[1] : flat;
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
// Both dice came to rest, each well, and far enough apart to read.
export function landedWell(bodies, frames, world, area) {
  const last = frames[frames.length - 1];
  return bodies.every(b => b.done) && last.every(p => restsWell(p, world, area)) && (last.length < 2 || Math.hypot(last[0][0] - last[1][0], last[0][2] - last[1][2]) >= world.ds * 1.6);
}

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
  const r = rng(seed), t0 = now();
  for (let tries = 1; now() - t0 < budget; tries++) {
    const bodies = starts(spec, r), frames = simulate(bodies, world), T = frames.length / 60;
    if (T >= time[0] && T <= time[1] && landedWell(bodies, frames, world, area)) return { frames, tries };
  }
  return null;
}

// Whether a throw worked out for the piles of world `a` goes just the same with those of `b`: no pile that is in one of
// them alone ever comes within a die's reach.
export function sameThrow(frames, a, b) {
  const reach = a.cr + a.ds * 0.9 + 0.003, key = String, has = [a, b].map(w => new Set(w.stacks.map(key)));
  const changed = [...a.stacks.filter(s => !has[1].has(key(s))), ...b.stacks.filter(s => !has[0].has(key(s)))];
  return frames[0].every((_, k) => frames.every((f, i) => {
    const p = f[k], q = frames[Math.max(0, i - 1)][k], dx = p[0] - q[0], dz = p[2] - q[2], far = dx * dx + dz * dz;
    return changed.every(([x, z, top]) => {
      if (Math.min(p[1], q[1]) - a.ds * 0.9 - 0.003 > top) return true;
      const u = far ? Math.max(0, Math.min(1, ((x - q[0]) * dx + (z - q[2]) * dz) / far)) : 0;
      return Math.hypot(q[0] + dx * u - x, q[2] + dz * u - z) > reach;
    });
  }));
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
