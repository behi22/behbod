// BH-22 charging, as numbers: `t` seconds since it settled on its dock, `level` 0 to 1, `night` when it is low on power.
export const SEGMENTS = 9;
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export function charging(t, level, night, out = {}) {
  // It catches with a quick double pulse, then runs slow and even; slower still at night.
  const start = smooth(0.1, 0.45, t) * (1 - smooth(0.9, 1.5, t)), pace = night ? 0.3 : 0.5;
  out.turn = 2 * Math.PI * (t * pace + 1.2 * (1 - Math.exp(-1.6 * t)));
  out.run = (night ? 0.55 : 0.8) * smooth(0, 0.7, t) + 0.3 * start;
  const every = night ? 5.2 : 3.4;
  out.bands = [0, 1].map(i => {
    const s = ((t - 0.5) / every + i / 2) % 1, up = Math.max(0, s * 1.7);
    return { up: Math.min(1, up), glow: t < 0.5 + (i ? every / 2 : 0) || up >= 1 ? 0 : (night ? 0.3 : 0.5) * Math.sin(Math.PI * up) ** 1.4 };
  });
  // Its light line rises and falls as it would breathe.
  out.breath = (night ? 0.45 : 0.82) + (night ? 0.22 : 0.24) * Math.sin(2 * Math.PI * t / (night ? 4.6 : 3.2)) + 0.5 * start * Math.sin(t * 7) ** 2;
  const full = Math.floor(level * SEGMENTS + 1e-6);
  out.low = level < 0.3;
  // The lights that are full stay lit, the next one blinks; on settling, all of them count up from nothing.
  out.lit = i => { const shown = Math.floor(smooth(0.2, 1.1, t) * full + 1e-6); return i < shown || (i === full && t > 1.1 && (t % 1.2) < 0.7); };
  return out;
}
