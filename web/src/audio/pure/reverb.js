import { makeRng } from './rng.js';

// The room's echo, made once: noise that darkens as it dies away, with a few early knocks off the walls.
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
