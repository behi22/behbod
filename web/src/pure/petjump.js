// The one jump, for every place and height: she gathers herself, springs off her hind legs, flies as a thrown body
// does, takes the landing on her front paws, brings the hind ones in under her and sinks to soak it up.
// planJump() works the whole of it out before she leaves the floor; at(t, out) is where she is t seconds in.
// Everything runs along the line she jumps: s metres on from where she stands, y the height of the floor under a
// standing pet, so standing still is y = the floor's own height and pitch 0.
const G = 9.8, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mix = (a, b, k) => a + (b - a) * k;
const smooth = k => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
// From p to q in `T` seconds, leaving at speed u and arriving at speed v.
const hermite = (p, u, q, v, T, t) => {
  const k = clamp(t / T, 0, 1), a = k * k, b = a * k;
  return (2 * b - 3 * a + 1) * p + (b - 2 * a + k) * T * u + (3 * a - 2 * b) * q + (b - a) * T * v;
};

// `far`: how far along the floor, `rise`: how much higher (below nought: lower) the landing is; `over`: how much higher
// than both the top of her way must be, at least; `side`: how far to her left (below nought: right) she swings out on
// the way, round a corner; `from`: how she is as she gathers herself ({ s, y, w, pitch, flex }), when that is the bottom
// of the landing before (its `load` moment) and not standing.
export function planJump(build, far, rise, over = 0, side = 0, from = null) {
  const { stance, hips, chest, high, legs } = build, front = stance[0][1], rear = stance[2][1];
  const slope = Math.atan2(rise, Math.max(far, 0.05)), effort = clamp((Math.hypot(far, Math.max(0, rise)) + 0.1) / 0.9, 0.25, 1);
  // Leaving: hind legs out straight behind her, her body along the way she goes. Landing: front legs reaching.
  const up = clamp(slope + 0.35, -0.28, 1.15), down = clamp(rise > 0.15 ? 0.35 * slope : -0.12 + 0.45 * Math.min(0, slope), -0.55, 0.45);
  const push = clamp(1.05 + slope * (slope < 0 ? 0.1 : 0.35), 0.75, 1.45), take = clamp(1.35 - Math.max(0, -slope) * 0.12, 0.9, 1.4);
  const s0 = rear + legs[1] * Math.cos(push) + hips * Math.cos(up), y0 = legs[1] * Math.sin(push) + hips * Math.sin(up) - high;
  const s1 = far + front - legs[0] * Math.cos(take) - chest * Math.cos(down), y1 = rise + legs[0] * Math.sin(take) - chest * Math.sin(down) - high;
  const top = Math.max(y0, y1) + Math.max(0.015 + 0.05 * effort * Math.min(1, far), over);
  const vy = Math.sqrt(2 * G * (top - y0)), air = vy / G + Math.sqrt(2 * (top - y1) / G), vs = (s1 - s0) / air, vl = vy - G * air;
  // Gathering: down and back over her hind legs.
  const low = build.crouch * (0.6 + 0.4 * effort) * (1 + 0.45 * Math.max(-0.8, Math.min(0, slope))), cs = -0.035 * effort, cy = -low, gather = from ? 0.14 + 0.08 * effort : 0.24 + 0.16 * effort, hold = from ? 0.03 : 0.06;
  const f = from || { s: 0, y: 0, w: 0, pitch: 0, flex: 0 }, tilt = slope > 0 ? 0.16 : -0.05;
  const spring = clamp(1.9 * Math.hypot(s0 - cs, y0 - cy) / Math.hypot(vs, vy), 0.12, 0.22);
  const tOff = gather + hold + spring, tOn = tOff + air;
  // Soaking it up: the way down goes on, slower, onto four bent legs (bent, never folded), and she comes up out of it.
  const sink = clamp(0.03 + 0.02 * Math.abs(vl), 0.03, Math.min(build.crouch, 0.055)), soak = clamp(0.12 + 0.035 * Math.abs(vl), 0.14, 0.26), up2 = 0.34, end = tOn + soak + up2;
  const hind = tOn + Math.min(0.1, soak * 0.6);
  // She stops falling within the length her legs give, however hard she lands, her chest off the floor for as long as she
  // is nose down, and stays low while her hind end comes in.
  const brake = Math.min(soak, 2.8 * (y1 - rise + sink) / Math.abs(vl));

  // Her middle, how far she tips (up is above nought), how her back curls (above nought) or stretches.
  function at(t, out) {
    out.w = side * Math.sin(Math.PI * clamp((t - tOff) / air, 0, 1)) ** 2;
    if (t < gather + hold) {
      const k = smooth(t / gather);
      out.s = mix(f.s, cs, k); out.y = mix(f.y, cy, k); out.w = mix(f.w, 0, k); out.pitch = mix(f.pitch, tilt, k); out.flex = mix(f.flex, 0.45 * effort, k);
    } else if (t < tOff) {
      const u = t - gather - hold, k = smooth(u / spring);
      out.s = hermite(cs, 0, s0, vs, spring, u); out.y = hermite(cy, 0, y0, vy, spring, u); out.pitch = mix(tilt, up, k); out.flex = mix(0.45, -0.3, k) * effort;
    } else if (t < tOn) {
      const u = t - tOff, k = u / air;
      out.s = s0 + vs * u; out.y = y0 + vy * u - G * u * u / 2; out.pitch = mix(up, down, smooth(k)); out.flex = mix(-0.3, 0.25, smooth((k - 0.45) / 0.55)) * effort;
    } else {
      const u = t - tOn, k = smooth(u / soak);
      if (u < soak) { out.s = hermite(s1, vs, far - 0.01, 0, soak, u); out.y = hermite(y1, vl, rise - sink, 0, brake, u); } else { const j = smooth((u - soak) / up2); out.s = mix(far - 0.01, far, j); out.y = mix(rise - sink, rise, j); }
      out.pitch = mix(down, 0, k); out.y += Math.max(0, chest * Math.sin(-out.pitch)) * smooth(u / brake); out.flex = mix(0.25 * effort, 0.3 * effort, Math.min(1, u / soak)) * (1 - smooth((u - soak) / up2));
    }
    return out;
  }
  const B = { s: 0, y: 0, pitch: 0, flex: 0, w: 0 };
  // Paw i's ball, and whether it bears on the floor: out = { s, y, w, down }; `off` and `on`, 0 to 1: how far it has left
  // the place it stood in, and come into the one it lands in.
  function paw(i, t, out) {
    const isFront = i < 2, z = stance[i][1], lift = isFront ? gather + hold + spring * 0.25 : tOff, land = (isFront ? tOn : hind) + (i % 2) * 0.02;
    out.w = 0;
    out.off = t <= lift ? 0 : 1; out.on = t >= land ? 1 : 0;
    if (t <= lift) { out.s = z; out.y = 0; out.down = true; return out; }
    if (t >= land) { out.s = far + z; out.y = rise; out.down = true; return out; }
    at(t, B);
    const k = (t - lift) / (land - lift), c = Math.cos(B.pitch), n = Math.sin(B.pitch), j = isFront ? chest : -hips, L = isFront ? legs[0] : legs[1];
    // Folded under her at first in front and stretched out behind her at the back, then both reaching for the landing.
    const [a, b] = isFront ? [mix(0.3, 0.75, smooth(k * 1.4)) * L, -mix(0.6, 0.55, k) * L] : [mix(-0.8, 0.15, smooth((k - 0.15) / 0.6)) * L, -mix(0.6, 0.5, smooth(k * 1.6)) * L];
    const x = B.s + (j + a) * c - b * n, y = B.y + high + (j + a) * n + b * c;
    const off = smooth(k / 0.3), on = smooth((k - (isFront ? 0.6 : 0.55)) / (isFront ? 0.4 : 0.45));
    out.s = mix(mix(z, x, off), far + z, on); out.y = mix(mix(0, y, isFront && y < 0 ? smooth((k - 0.12) / 0.3) : off), rise, on); out.w = B.w * off * (1 - on); out.down = false; out.off = off; out.on = on;
    return out;
  }
  return { end, set: gather + hold, load: tOn + soak, off: tOff, on: tOn, hind, at, paw, top, speed: [vs, vy, vl], air, slope };
}
