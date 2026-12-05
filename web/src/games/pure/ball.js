// The match ball, a real size 5: 22 cm across, 430 g. Metres and seconds; x runs goal to goal, y across, z up.
// It flies with drag and spin (a curled ball bends), bounces and skids on the grass until it rolls, and meets the
// posts, the bar and the net. Everything here is plain numbers so it can be tested and replayed.
export const R = 0.11, G = 9.81;
const DRAG = 0.0125, MAGNUS = 0.0055, BOUNCE = 0.56, GRIP = 0.35, ROLL_A = 1.5, ROLL_B = 0.11, AIR_SPIN = 0.25;
// Five-a-side goals: 5 m wide, 2 m high, the net 1.2 m deep. Posts 12 cm thick.
export const GOAL_W = 5, GOAL_H = 2, NET_D = 1.2, POST = 0.06;

export function makeBall() {
  return { x: 0, y: 0, z: R, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, q: [0, 0, 0, 1], inNet: false };
}

export const speed = b => Math.hypot(b.vx, b.vy, b.vz);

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

// The net: soft walls behind each goal line that take the pace out of the ball. A ball in the goal stays in it (it
// drops and does not roll back out of the mouth); the outside of the side netting and the roof turn a ball away.
function net(b, side, half) {
  const line = side * half, back = side * (half + NET_D), hw = GOAL_W / 2;
  if (b.inNet && Math.sign(b.x) === side) {
    let hit = false;
    if (side > 0 ? b.x < line + R : b.x > line - R) { b.x = line + side * R; if (b.vx * side < 0) b.vx *= -0.1; }
    if (side > 0 ? b.x > back - R : b.x < back + R) { b.x = back - side * R; if (b.vx * side > 0) { b.vx *= -0.05; b.vy *= 0.5; b.vz *= 0.5; hit = true; } }
    if (Math.abs(b.y) > hw - R) { b.y = Math.sign(b.y) * (hw - R); if (b.vy * Math.sign(b.y) > 0) { b.vy *= -0.1; b.vx *= 0.6; hit = true; } }
    if (b.z > GOAL_H - R) { b.z = GOAL_H - R; if (b.vz > 0) { b.vz *= -0.1; hit = true; } }
    return hit;
  }
  const behind = side > 0 ? b.x > line : b.x < line;
  if (!behind || Math.abs(b.x) > half + NET_D + 0.6) return false;
  if (Math.abs(b.y) < hw && b.z < GOAL_H) { b.inNet = true; return net(b, side, half); }
  if (Math.abs(b.x) < half + NET_D + R && Math.abs(b.y) < hw + R && b.z < GOAL_H + R) {
    if (b.z > GOAL_H) { b.z = GOAL_H + R; if (b.vz < 0) b.vz *= -0.25; } else { b.y = Math.sign(b.y) * (hw + R); b.vy *= -0.25; }
    b.vx *= 0.7;
    return true;
  }
  return false;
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
  // The frames at each end: two posts and the bar, then the net behind them.
  const hw = GOAL_W / 2;
  for (const side of [1, -1]) {
    const gx = side * half;
    if (Math.abs(b.x - gx) > 1.6) continue;
    if (bar(b, gx, -hw, 0, gx, -hw, GOAL_H, 0.62) | bar(b, gx, hw, 0, gx, hw, GOAL_H, 0.62)) ev.push('post');
    if (bar(b, gx, -hw, GOAL_H, gx, hw, GOAL_H, 0.6)) ev.push('bar');
    if (net(b, side, half)) ev.push('net');
  }
  turn(b, dt);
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
