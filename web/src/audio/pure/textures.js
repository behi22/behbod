import { makeRng } from './rng.js';

// Loop textures are rendered once in plain JS, so a loop costs one buffer source at run time.

function biquad(type, sr) {
  let b0 = 1, b1 = 0, b2 = 0, a1 = 0, a2 = 0, x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  const f = {
    set(freq, q) {
      const w = 2 * Math.PI * Math.min(freq, sr * 0.45) / sr, cs = Math.cos(w), al = Math.sin(w) / (2 * q), a0 = 1 + al;
      if (type === 'lp') { b0 = (1 - cs) / 2 / a0; b1 = (1 - cs) / a0; b2 = b0; }
      else if (type === 'hp') { b0 = (1 + cs) / 2 / a0; b1 = -(1 + cs) / a0; b2 = b0; }
      else { b0 = al / a0; b1 = 0; b2 = -al / a0; }
      a1 = -2 * cs / a0; a2 = (1 - al) / a0;
      return f;
    },
    run(x) {
      const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
      x2 = x1; x1 = x; y2 = y1; y1 = y;
      return y;
    },
  };
  return f;
}

// Render F extra samples and fold them over the head, so the last sample flows into the first.
export function seamLoop(src, L, F) {
  const out = new Float32Array(L);
  out.set(src.subarray(0, L));
  for (let i = 0; i < F; i++) {
    const w = i / F;
    out[i] = src[i] * Math.sqrt(w) + src[L + i] * Math.sqrt(1 - w);
  }
  return out;
}

function normalize(a, peak) {
  let m = 0;
  for (let i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i]));
  if (m > 0) for (let i = 0; i < a.length; i++) a[i] *= peak / m;
  return a;
}

const frame = (sr, secs, fade) => { const L = Math.round(sr * secs), F = Math.round(sr * fade); return { L, F, N: L + F }; };

function ring(s, i, sr, f, amp, dec, ph = 0) {
  const len = Math.min(s.length - i, Math.floor(dec * 5));
  for (let k = 0; k < len; k++) s[i + k] += amp * Math.exp(-k / dec) * Math.sin(ph + 2 * Math.PI * f * k / sr);
}

function crackle(sr, seed = 'crackle') {
  const r = makeRng(seed), { L, F, N } = frame(sr, 5, 0.05), s = new Float32Array(N);
  const hp = biquad('hp', sr).set(1500, 0.7);
  for (let i = 0; i < N; i++) s[i] = hp.run(r.next() * 2 - 1) * 0.01;
  for (let i = 0; ;) {
    i += Math.floor(sr * (r.chance(0.2) ? r.range(0.002, 0.02) : r.range(0.03, 0.3)));
    if (i >= N) break;
    const big = r.chance(0.06), amp = big ? r.range(0.35, 0.7) : 0.03 + 0.25 * Math.pow(r.next(), 2);
    const len = Math.floor(sr * (big ? r.range(0.002, 0.004) : r.range(0.0003, 0.0012)));
    const sign = r.chance(0.5) ? 1 : -1;
    for (let k = 0; k < len && i + k < N; k++) s[i + k] += sign * amp * Math.exp(-k / (len * 0.3)) * (k % 2 ? -0.6 : 1);
  }
  return [seamLoop(s, L, F)];
}

// The printer's fan: soft air, a little brighter than the room's own hum, with the blades' faint low note.
function printerFan(sr, seed = 'printer-fan') {
  const r = makeRng(seed), { L, F, N } = frame(sr, 4, 0.1), s = new Float32Array(N);
  const lp = biquad('lp', sr).set(1100, 0.6), hp = biquad('hp', sr).set(160, 0.7), bp = biquad('bp', sr).set(420, 1.2);
  for (let i = 0; i < N; i++) {
    const x = r.next() * 2 - 1, blade = Math.sin((2 * Math.PI * 182 * i) / sr) * (0.5 + 0.5 * Math.sin((2 * Math.PI * 0.75 * i) / sr));
    s[i] = hp.run(lp.run(x)) * 0.8 + bp.run(x) * 0.25 + blade * 0.025;
  }
  return [normalize(seamLoop(s, L, F), 0.6)];
}

export function reverbIR(sr, secs = 2.2, seed = 'room') {
  const r = makeRng(seed), N = Math.round(sr * secs), pre = Math.round(sr * 0.012), chans = [];
  for (let c = 0; c < 2; c++) {
    const s = new Float32Array(N);
    let y = 0;
    for (let i = pre; i < N; i++) {
      const t = (i - pre) / sr, fc = 9000 - 6500 * Math.min(1, t / secs), a = 1 - Math.exp(-2 * Math.PI * fc / sr);
      y += a * ((r.next() * 2 - 1) - y);
      s[i] = y * Math.exp(-6.9 * t / (secs * 0.85));
    }
    for (let k = 0; k < 6; k++) { const i = pre + Math.floor(sr * r.range(0.008, 0.06)); if (i < N) s[i] += r.range(0.3, 0.6) * (r.chance(0.5) ? 1 : -1); }
    chans.push(s);
  }
  return chans;
}

export const TEXTURES = { crackle, printerFan };
