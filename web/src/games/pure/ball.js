// The match ball, a real size 5: 22 cm across, 430 g. Metres and seconds; x runs goal to goal, y across, z up.
// It flies with drag and spin (a curled ball bends), bounces and skids on the grass until it rolls, and meets the
// posts, the bar and the net. Everything here is plain numbers so it can be tested and replayed.
export const R = 0.11, G = 9.81;
const DRAG = 0.0125, MAGNUS = 0.0055, BOUNCE = 0.56, GRIP = 0.35, ROLL_A = 1.5, ROLL_B = 0.11, AIR_SPIN = 0.25;
// Five-a-side goals: 5 m wide, 2 m high, the net 1.2 m deep. Posts 12 cm thick.
export const GOAL_W = 5, GOAL_H = 2, NET_D = 1.2, POST = 0.06;

export function makeBall() {
  return { x: 0, y: 0, z: R, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, q: [0, 0, 0, 1], inNet: false, crowd: null };
}

const speed = b => Math.hypot(b.vx, b.vy, b.vz);

// Spin that rolls cleanly with the ball's ground speed.
function rollSpin(b) { b.wx = -b.vy / R; b.wy = b.vx / R; }

// Turns the ball's orientation by its spin, so the panels on the model turn as it rolls and flies.
function turn(b, dt) {
  const w = Math.hypot(b.wx, b.wy, b.wz);
  if (w < 1e-6) return;
  const a = (w * dt) / 2, s = Math.sin(a) / w, d = [b.wx * s, b.wy * s, b.wz * s, Math.cos(a)], q = b.q;
  b.q = [d[3] * q[0] + d[0] * q[3] + d[1] * q[2] - d[2] * q[1], d[3] * q[1] - d[0] * q[2] + d[1] * q[3] + d[2] * q[0],
    d[3] * q[2] + d[0] * q[1] - d[1] * q[0] + d[2] * q[3], d[3] * q[3] - d[0] * q[0] - d[1] * q[1] - d[2] * q[2]];
  const n = Math.hypot(...b.q);
  b.q = b.q.map(v => v / n);
}

// Pushes the ball off a round bar (a post or the crossbar) from a to b; true when it hit.
function bar(ball, ax, ay, az, bx, by, bz, e) {
  const dx = bx - ax, dy = by - ay, dz = bz - az, L = dx * dx + dy * dy + dz * dz;
  const t = Math.max(0, Math.min(1, ((ball.x - ax) * dx + (ball.y - ay) * dy + (ball.z - az) * dz) / L));
  const nx = ball.x - (ax + dx * t), ny = ball.y - (ay + dy * t), nz = ball.z - (az + dz * t), d = Math.hypot(nx, ny, nz), reach = R + POST;
  if (d >= reach || d < 1e-6) return false;
  const ux = nx / d, uy = ny / d, uz = nz / d, vn = ball.vx * ux + ball.vy * uy + ball.vz * uz;
  ball.x += ux * (reach - d); ball.y += uy * (reach - d); ball.z += uz * (reach - d);
  if (vn >= 0) return false;
  ball.vx -= (1 + e) * vn * ux; ball.vy -= (1 + e) * vn * uy; ball.vz -= (1 + e) * vn * uz;
  return true;
}

// The net hangs from the stays: each runs from the crossbar's corner back and down to the floor frame, a curve given by
// its depth behind the line and its height (STAY, Bezier points). The netting over the top and down the back follows it.
const STAY = [[0.03, GOAL_H - 0.04], [0.55, GOAL_H - 0.08], [NET_D, 0.9], [NET_D, 0.03]];
export const stayAt = t => [0, 1].map(i => (1 - t) ** 3 * STAY[0][i] + 3 * (1 - t) ** 2 * t * STAY[1][i] + 3 * (1 - t) * t * t * STAY[2][i] + t ** 3 * STAY[3][i]);
const PROFILE = Array.from({ length: 33 }, (_, k) => stayAt(k / 32));
// How deep the net is at height z (the curve falls all the way, so each height has one depth).
export function netDepth(z) {
  if (z >= PROFILE[0][1]) return PROFILE[0][0];
  for (let k = 1; k < PROFILE.length; k++) if (z >= PROFILE[k][1]) { const [d0, z0] = PROFILE[k - 1], [d1, z1] = PROFILE[k]; return d1 + (d0 - d1) * ((z - z1) / (z0 - z1 || 1)); }
  return NET_D;
}
// The nearest point of the curve to (depth, height): where it is and how far.
function nearestNet(d, z) {
  let best = Infinity, pd = 0, pz = 0;
  for (let k = 0; k < PROFILE.length - 1; k++) {
    const [a0, b0] = PROFILE[k], [a1, b1] = PROFILE[k + 1], ex = a1 - a0, ez = b1 - b0, L = ex * ex + ez * ez || 1;
    const t = Math.max(0, Math.min(1, ((d - a0) * ex + (z - b0) * ez) / L)), qd = a0 + ex * t, qz = b0 + ez * t, q = (d - qd) ** 2 + (z - qz) ** 2;
    if (q < best) { best = q; pd = qd; pz = qz; }
  }
  return { dist: Math.sqrt(best), pd, pz };
}
const inside = (d, z) => z < PROFILE[0][1] && d < netDepth(z);
// Puts the ball `R` off the curve on the side it belongs (in the goal or out of it) and takes the pace out of it
// toward the net: `keep` of that speed comes back off it, `slide` of the rest carries on. `ey`: how far out past a side
// panel it is, so beside the goal it meets the curve's edge where it really is, never pushed off it from too far away.
function offNet(b, side, line, d, wantIn, keep, slide, ey = 0) {
  const g = nearestNet(d, b.z), was = inside(d, b.z), dist = Math.hypot(g.dist, ey);
  if (was === wantIn && dist >= R) return false;
  let nd = (d - g.pd) / (dist || 1), nz = (b.z - g.pz) / (dist || 1);
  const ny = ey / (dist || 1), sy = Math.sign(b.y) || 1;
  if (was !== wantIn) { nd = -nd; nz = -nz; }
  if (!dist) { nd = wantIn ? -0.7 : 0.7; nz = wantIn ? -0.7 : 0.7; }
  b.x = line + side * (g.pd + nd * R); b.z = Math.max(R, g.pz + nz * R);
  if (ey) b.y = sy * (GOAL_W / 2 + ny * R);
  // Toward the net is against (nd, ny, nz) seen from the side the ball belongs on.
  const vd = b.vx * side, vy = b.vy * sy, vn = vd * nd + vy * ny + b.vz * nz;
  if (vn < 0) {
    const td = vd - vn * nd, ty = vy - vn * ny, tz = b.vz - vn * nz;
    b.vx = side * (td * slide - vn * keep * nd); b.vy = sy * (ty * slide - vn * keep * ny); b.vz = tz * slide - vn * keep * nz;
  }
  return true;
}
// A ball in the goal stays in it (it drops and does not roll back out of the mouth); from outside, the netting over the
// top, down the back and on the sides turns it away.
function net(b, side, half) {
  const line = side * half, hw = GOAL_W / 2, d = (b.x - line) * side;
  if (b.inNet && Math.sign(b.x) === side) {
    let hit = false;
    if (d < R) { b.x = line + side * R; if (b.vx * side < 0) b.vx *= -0.1; }
    if (offNet(b, side, line, Math.max(R, d), true, 0.05, 0.55)) hit = true;
    if (Math.abs(b.y) > hw - R) { b.y = Math.sign(b.y) * (hw - R); if (b.vy * Math.sign(b.y) > 0) { b.vy *= -0.1; b.vx *= 0.6; hit = true; } }
    return hit;
  }
  if (d <= 0 || d > NET_D + 0.6 || b.z > GOAL_H + 0.6) return false;
  // Through the mouth, under the bar and inside the posts: in the goal once it is wholly over the line (as for a goal),
  // never pulled in before.
  if (Math.abs(b.y) < hw && inside(d, b.z)) { if (d < R) return false; b.inNet = true; return net(b, side, half); }
  // Against a side panel from outside: turned away sideways.
  if (Math.abs(b.y) >= hw && Math.abs(b.y) < hw + R && inside(d, b.z)) { b.y = Math.sign(b.y) * (hw + R); b.vy *= -0.25; b.vx *= 0.7; return true; }
  return Math.abs(b.y) < hw + R && offNet(b, side, line, d, false, 0.25, 0.7, Math.max(0, Math.abs(b.y) - hw));
}

// One step of `dt` (keep it at 1/120 s or less). `half` is half the pitch length (the goal lines). Returns what
// happened: 'bounce', 'post', 'bar', 'net'.
export function stepBall(b, dt, half) {
  const ev = [];
  const v = speed(b);
  if (b.z > R + 1e-3 || b.vz > 0.01) {
    // In the air: gravity, drag against the motion, and the spin bending it (Magnus).
    const ax = -DRAG * v * b.vx + MAGNUS * (b.wy * b.vz - b.wz * b.vy);
    const ay = -DRAG * v * b.vy + MAGNUS * (b.wz * b.vx - b.wx * b.vz);
    const az = -G - DRAG * v * b.vz + MAGNUS * (b.wx * b.vy - b.wy * b.vx);
    b.vx += ax * dt; b.vy += ay * dt; b.vz += az * dt;
    const k = 1 - AIR_SPIN * dt;
    b.wx *= k; b.wy *= k; b.wz *= k;
    b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
    if (b.z < R) {
      b.z = R;
      if (b.vz < -0.6) {
        // A bounce: it loses some height, and the grass grabs it, trading speed for spin toward a clean roll.
        b.vz = -b.vz * BOUNCE;
        const sx = b.vx - R * b.wy, sy = b.vy + R * b.wx;
        b.vx -= GRIP * 0.4 * sx; b.vy -= GRIP * 0.4 * sy;
        b.wx += GRIP * (-b.vy / R - b.wx); b.wy += GRIP * (b.vx / R - b.wy); b.wz *= 0.7;
        ev.push('bounce');
      } else b.vz = 0;
    }
  } else {
    // On the grass: rolling resistance, more of it the faster it goes, and the spin settles to a roll.
    b.z = R; b.vz = 0;
    const s = Math.hypot(b.vx, b.vy);
    if (s > 0) {
      const ns = Math.max(0, s - (ROLL_A + ROLL_B * s) * dt), f = ns / s;
      b.vx *= f; b.vy *= f;
    }
    b.x += b.vx * dt; b.y += b.vy * dt;
    rollSpin(b);
    b.wz *= 1 - 2 * dt;
  }
  ev.push(...goalFrames(b, half));
  turn(b, dt);
  return ev;
}

// The frames at each end: two posts and the bar, then the net behind them. What the ball met, for its sounds.
export function goalFrames(b, half) {
  const ev = goalPosts(b, half);
  for (const side of [1, -1]) if (Math.abs(b.x - side * half) <= 1.6 && net(b, side, half)) ev.push('net');
  return ev;
}
// The posts and the bar alone: what a ball carried out of the net still meets.
export function goalPosts(b, half) {
  const hw = GOAL_W / 2, ev = [];
  for (const side of [1, -1]) {
    const gx = side * half;
    if (Math.abs(b.x - gx) > 1.6) continue;
    if (bar(b, gx, -hw, 0, gx, -hw, GOAL_H, 0.62) | bar(b, gx, hw, 0, gx, hw, GOAL_H, 0.62)) ev.push('post');
    if (bar(b, gx, -hw, GOAL_H, gx, hw, GOAL_H, 0.6)) ev.push('bar');
  }
  return ev;
}

// Where the ball will be over the next `t` seconds, without touching it: a list of {t, x, y, z} every `every` s.
export function predict(b, t, half, every = 1 / 30) {
  const c = { ...b, q: [0, 0, 0, 1] }, out = [], dt = 1 / 120;
  let next = 0;
  for (let s = 0; s <= t + 1e-9; s += dt) {
    if (s >= next) { out.push({ t: s, x: c.x, y: c.y, z: c.z, vx: c.vx, vy: c.vy, vz: c.vz }); next += every; }
    stepBall(c, dt, half);
  }
  return out;
}

// Rolling speed that brings a ground pass `d` metres away to `arrive` m/s (inverts the rolling resistance above).
export function passSpeed(d, arrive = 3) {
  let v = arrive;
  for (let x = 0; x < d; ) { const dx = 0.05; v = Math.sqrt(v * v + 2 * (ROLL_A + ROLL_B * v) * dx); x += dx; }
  return v;
}

// Launch velocity for a ball from (x,y,z) to land at or pass through (tx,ty,tz) in `t` seconds, drag included by a
// couple of corrections against the real flight.
export function launch(b, tx, ty, tz, t, half) {
  let ax = tx, ay = ty, az = tz;
  let out = null;
  for (let i = 0; i < 4; i++) {
    const vx = (ax - b.x) / t, vy = (ay - b.y) / t, vz = (az - b.z + 0.5 * G * t * t) / t;
    out = { vx, vy, vz };
    const c = { ...makeBall(), x: b.x, y: b.y, z: Math.max(b.z, R + 0.002), vx, vy, vz };
    for (let s = 0; s < t; s += 1 / 120) stepBall(c, Math.min(1 / 120, t - s), half + 50);
    ax += tx - c.x; ay += ty - c.y; az += tz - c.z;
  }
  return out;
}
