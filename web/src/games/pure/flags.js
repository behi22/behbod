// The crowd's flags: how a fan holds one on its pole, how he waves it with the crowd's mood, and the cloth's shape as
// it flies from the pole (hanging when still, streaming out across the pole in the breeze and as it is swung, rippling
// toward its free end, never back over the fans behind). Plain numbers, tested headless; stadium.js draws them.
import { armJoints } from './crowd.js';

// A hand flag (many, through the stands) and a big flag (a few, from the front row, leaning out over the front): the
// pole below and above the hands, the cloth along it (`fly`) and down the pole (`hoist`), how far the pole leans out
// toward the pitch, how wide it is swung on a goal (radians each way) and how many swings a second it makes when calm
// (a big flag's the narrowest and the slowest), and whether the cloth may fly out over the front (only from the front
// row: further back, the row in front is there).
export const FLAGS = {
  hand: { below: 0.12, above: 1.45, fly: 0.75, hoist: 0.5, lean: 0.12, swing: 0.3, hz: 0.42, front: false },
  big: { below: 0.12, above: 2.65, fly: 1.5, hoist: 1, lean: 0.42, swing: 0.2, hz: 0.3, front: true },
};
// The pole in both fists: in front of the face sitting, raised over the head standing (arms as crowd.js ARMS).
export const POLE_ARMS = { low: [1.85, -0.5, 0.95, -0.25], high: [2.15, -0.4, 0.8, -0.2] };
// The breeze over the ground (m/s, the sim's x and y).
export const BREEZE = [1.3, 0.4];
// The air a cloth feels follows the breeze less its tip's own motion over FOLLOW seconds, so it trails the pole's swing
// smoothly and never whips round it.
export const FOLLOW = 0.7;
const AIR = [BREEZE[0], 0, -BREEZE[1]];

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// A holder's arms now, into `arm` from `o`: from the low grip to the high one as he gets up.
export function poleArms(up, arm, o = 0) {
  for (let i = 0; i < 4; i++) arm[o + i] = POLE_ARMS.low[i] + (POLE_ARMS.high[i] - POLE_ARMS.low[i]) * up;
}
// Where his fists meet on the pole, in the fan's own space (seated; the stadium lifts it as he stands): worked out at
// eleven steps of getting up, and between them in a line.
const GRIPS = Array.from({ length: 11 }, (_, n) => {
  const arm = [0, 0, 0, 0];
  poleArms(n / 10, arm);
  const l = armJoints(arm, 1).H, r = armJoints(arm, -1).H;
  return [(l[0] + r[0]) / 2, (l[1] + r[1]) / 2, (l[2] + r[2]) / 2];
});
export function gripAt(up, out = [0, 0, 0]) {
  const f = Math.min(10, Math.max(0, up * 10)), n = Math.min(9, Math.floor(f)), u = f - n, a = GRIPS[n], b = GRIPS[n + 1];
  for (let i = 0; i < 3; i++) out[i] = a[i] + (b[i] - a[i]) * u;
  return out;
}

// How a flag is waved for its side's mood (crowd.js): in slow, even swings, wider and quicker on a goal, a little as a
// chance comes, gently swaying when calm, and lowered, still, when the other side scores. `f` keeps its own swing
// between calls; it eases into a new mood over a second or so.
export function waveFlag(c, f, side, dt, kind) {
  const k = FLAGS[kind], joy = c.joy[side], hope = c.hope[side] * (1 - joy), clap = c.clap[side];
  const gloom = c.joy[1 - side] * smooth(0.45, 0.6, c.joy[1 - side]);
  const amp = (k.swing * Math.max(joy, hope * 0.45, clap * 0.35) + 0.05) * (1 - gloom), hz = k.hz * (1 + joy * 1.2 + hope * 0.5);
  f.amp = f.amp === undefined ? amp : f.amp + (amp - f.amp) * Math.min(1, dt * 1.5);
  f.hz = f.hz === undefined ? hz : f.hz + (hz - f.hz) * Math.min(1, dt * 1.5);
  f.phase = (f.phase || 0) + Math.PI * 2 * f.hz * dt;
  f.tilt = f.amp * Math.sin(f.phase);
  f.lower = gloom;
}

// The air on a cloth, `w` (three's axes, kept between calls), as its pole's tip goes from `was` to `tip` in `dt`.
export function followAir(w, tip, was, dt) {
  const k = Math.min(1, dt / FOLLOW);
  for (let i = 0; i < 3; i++) w[i] += (AIR[i] - (tip[i] - was[i]) / dt - w[i]) * k;
}

// The pole's way up and its ends, from where the fists hold it: leaning out toward the pitch (`away`, a unit vector
// away from it, horizontal) and swung side to side by `tilt` (along `along`, the row's way), lowered toward the pitch
// when the side is down.
export function poleOf(grip, away, along, tilt, lower, kind, p = { up: [0, 0, 0], base: [0, 0, 0], tip: [0, 0, 0] }) {
  const k = FLAGS[kind], lean = k.lean + lower * 0.35, s = Math.sin(tilt) * Math.cos(lean), c = Math.cos(tilt) * Math.cos(lean), l = Math.sin(lean);
  const ux = along[0] * s - away[0] * l, uz = along[2] * s - away[2] * l, n = Math.hypot(ux, c, uz);
  p.up[0] = ux / n; p.up[1] = c / n; p.up[2] = uz / n;
  for (let i = 0; i < 3; i++) { p.base[i] = grip[i] - p.up[i] * k.below; p.tip[i] = grip[i] + p.up[i] * k.above; }
  return p;
}

// The cloth: `nu` points along the fly by `nv` down the hoist, written as x, y, z (three's axes: y up) into `dst` from
// `o`, and its normals into `nrm` when given. `wind`: the air across it (breeze less the tip's own motion), smoothed;
// `away`: away from the pitch.
export function shapeCloth(dst, o, tip, up, wind, away, t, phase, kind, nu, nv, nrm = null) {
  const k = FLAGS[kind];
  let fx = wind[0], fy = wind[1], fz = wind[2];
  const along = fx * up[0] + fy * up[1] + fz * up[2];
  fx -= up[0] * along; fy -= up[1] * along; fz -= up[2] * along;
  // Never back over the fans behind (nor out over the row in front, but from the front row): what blows out of the
  // plane of the pole and the row, that way, only flattens it against the pole.
  const ax = -away[2], az = away[0];
  let bx = up[1] * az, by = up[2] * ax - up[0] * az, bz = -up[1] * ax;
  const bl = Math.hypot(bx, by, bz) || 1, bs = Math.sign(bx * away[0] + bz * away[2]) || 1; bx *= bs / bl; by *= bs / bl; bz *= bs / bl;
  const toward = fx * bx + fy * by + fz * bz, drop = k.front ? Math.max(0, toward) : toward;
  fx -= bx * drop; fy -= by * drop; fz -= bz * drop;
  let fl = Math.hypot(fx, fy, fz);
  if (fl < 1e-4) { fx = up[1] * away[2] - up[2] * away[1]; fy = up[2] * away[0] - up[0] * away[2]; fz = up[0] * away[1] - up[1] * away[0]; fl = Math.hypot(fx, fy, fz) || 1; }
  fx /= fl; fy /= fl; fz /= fl;
  const w = Math.min(1, Math.max(0.15, Math.hypot(wind[0], wind[1], wind[2]) / 4));
  // Its face: across the pole and the fly.
  const nx = up[1] * fz - up[2] * fy, ny = up[2] * fx - up[0] * fz, nz = up[0] * fy - up[1] * fx;
  // Ripples running out along it, slower along a longer cloth.
  const ripple = (0.03 + 0.05 * w) * k.fly, speed = (2.4 + 2.4 * w) / k.fly;
  for (let i = 0; i < nu; i++) {
    // Each line down the cloth droops alike, the more the further out it is.
    const u = i / (nu - 1), droop = (1 - w) * 1.15 * (0.55 + 0.45 * u), a = u * k.fly, cd = Math.cos(droop) * a, sd = Math.sin(droop) * a;
    const dx = fx * cd - up[0] * sd, dy = fy * cd - up[1] * sd, dz = fz * cd - up[2] * sd, wave = u * 5.2 - t * speed + phase;
    for (let j = 0; j < nv; j++) {
      const v = j / (nv - 1), r = ripple * u * Math.sin(wave + v * 1.1), p = o + (j * nu + i) * 3, h = v * k.hoist;
      dst[p] = tip[0] - up[0] * h + dx + nx * r;
      dst[p + 1] = tip[1] - up[1] * h + dy + ny * r;
      dst[p + 2] = tip[2] - up[2] * h + dz + nz * r;
    }
  }
  if (!nrm) return;
  // Each point's normal across its neighbors along and down the cloth.
  const at = (i, j) => o + (j * nu + i) * 3;
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = at(Math.min(nu - 1, i + 1), j), b = at(Math.max(0, i - 1), j), c = at(i, Math.min(nv - 1, j + 1)), d = at(i, Math.max(0, j - 1));
    const ux = dst[a] - dst[b], uy = dst[a + 1] - dst[b + 1], uz = dst[a + 2] - dst[b + 2], vx = dst[c] - dst[d], vy = dst[c + 1] - dst[d + 1], vz = dst[c + 2] - dst[d + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, n = Math.hypot(x, y, z) || 1, p = at(i, j);
    nrm[p] = x / n; nrm[p + 1] = y / n; nrm[p + 2] = z / n;
  }
}

// Who holds a flag: fans (as the stadium seats them: `v` their place, `row`, `low` on the near terrace, `side`, `seed`)
// picked with room round each. A big flag from the front row of a tall stand, by the fan nearest each of `bigAt` (x, z
// as the stadium has them); hand flags from the rows behind, among their own side only (a neighbor of the other side
// may stand while they sit), 3 m at least from any other flag.
export function pickHolders(fans, { bigAt = [], hand = 0, rand }) {
  const picked = [], far = (f, d) => picked.every(p => Math.hypot(p.fan.v.x - f.v.x, p.fan.v.z - f.v.z) >= d);
  let hands = 0;
  for (const at of bigAt) {
    const f = fans.filter(f => !f.low && f.row === 0 && !picked.some(p => p.fan === f)).sort((a, b) => Math.hypot(a.v.x - at.x, a.v.z - at.z) - Math.hypot(b.v.x - at.x, b.v.z - at.z))[0];
    if (f) picked.push({ fan: f, kind: 'big' });
  }
  const order = fans.map((f, i) => [rand(), i]).sort((a, b) => a[0] - b[0]).map(([, i]) => fans[i]);
  for (const f of order) {
    if (hands >= hand) break;
    if (f.low || f.row < 1 || f.row > 7 || !far(f, 3)) continue;
    if (fans.some(g => g !== f && g.side !== f.side && Math.abs(g.v.y - f.v.y) < 0.9 && Math.hypot(g.v.x - f.v.x, g.v.z - f.v.z) < 1.4)) continue;
    picked.push({ fan: f, kind: 'hand' }); hands++;
  }
  return picked;
}
