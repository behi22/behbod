// What a rug is made of, seen up close: one small tile for each kind of surface, repeated over the whole rug.
// Red and green lean (the way the surface tips), blue is its height, alpha its shade; `per` knots across a tile.
const TAU = Math.PI * 2;
export const TILES = { pile: { size: 512, per: 32 }, weave: { size: 256, per: 16 }, coir: { size: 512, per: 40 } };

const rand = seed => { let a = seed; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

// Soft bumps, the tallest showing: each { x, y, r, long, turn, up, tone } in knots.
function heap(size, per, bumps, strand) {
  const h = new Float32Array(size * size), tone = new Float32Array(size * size).fill(0.35), k = size / per;
  for (const b of bumps) {
    const c = Math.cos(b.turn), s = Math.sin(b.turn), reach = Math.ceil(Math.max(b.r, b.long) * k) + 1, cx = b.x * k, cy = b.y * k;
    for (let j = -reach; j <= reach; j++) for (let i = -reach; i <= reach; i++) {
      const px = Math.floor(cx) + i, py = Math.floor(cy) + j, dx = (px + 0.5 - cx) / k, dy = (py + 0.5 - cy) / k, u = (dx * c + dy * s) / b.long, v = (-dx * s + dy * c) / b.r, d = u * u + v * v;
      if (d >= 1) continue;
      const at = ((py % size) + size) % size * size + (((px % size) + size) % size), z = b.up * Math.sqrt(1 - d) + strand(u, v, b);
      if (z > h[at]) { h[at] = z; tone[at] = b.tone + strand(u, v, b) * 0.9; }
    }
  }
  return { h, tone };
}

function packed(size, per, { h, tone }, steep) {
  steep *= size / per / 8;
  const out = new Uint8Array(size * size * 4), at = (x, y) => h[((y + size) % size) * size + ((x + size) % size)], b = v => Math.max(0, Math.min(255, Math.round(v * 255)));
  let mean = 0; for (const v of tone) mean += v; mean /= tone.length;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x;
    out[i * 4] = b(0.5 + (at(x - 1, y) - at(x + 1, y)) * steep); out[i * 4 + 1] = b(0.5 + (at(x, y - 1) - at(x, y + 1)) * steep);
    out[i * 4 + 2] = b(h[i]); out[i * 4 + 3] = b(0.5 + (tone[i] - mean));
  }
  return out;
}

// `fine` 0.5: a tile of half the size, for a small screen.
function makeTile(kind, fine) {
  const { per } = TILES[kind], size = TILES[kind].size * fine, rnd = rand(kind.length * 977 + TILES[kind].size), bumps = [];
  if (kind === 'pile') {
    // One tuft a knot: a soft round of wool and the cut ends of its yarn standing out of it, all lying a little the same way.
    for (let y = 0; y < per; y++) for (let x = 0; x < per; x++) {
      const u = x + 0.5 + (rnd() - 0.5) * 0.26, v = y + 0.5 + (rnd() - 0.5) * 0.26, up = 0.94 + rnd() * 0.12, tone = 0.36 + rnd() * 0.12, turn = rnd() * TAU;
      bumps.push({ x: u, y: v, r: 0.56, long: 0.66, turn: Math.PI / 2, up: 0.5 * up, tone: tone - 0.06 });
      for (let i = 0; i < 9; i++) { const q = 0.4 * Math.sqrt(i / 8.5), a = turn + i * 2.4 + rnd() * 0.5; bumps.push({ x: u + Math.cos(a) * q, y: v + Math.sin(a) * q * 1.12 + 0.05, r: 0.15 + rnd() * 0.05, long: 0.2 + rnd() * 0.1, turn: Math.PI / 2 + (rnd() - 0.5) * 0.9, up: (0.92 - q * q * 1.5) * up, tone: tone + 0.02 + rnd() * 0.24 }); }
    }
    return packed(size, per, heap(size, per, bumps, () => 0), 0.8);
  }
  if (kind === 'weave') {
    // Weft packed over the warps: grains in rows, every other row half a step along.
    const rows = per * 3, cols = per * 2;
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) bumps.push({ x: (i + (j % 2 ? 0.5 : 0) + 0.25 + (rnd() - 0.5) * 0.08) * (per / cols), y: ((j + 0.5 + (rnd() - 0.5) * 0.16) * per) / rows, r: 0.2, long: 0.33, turn: (rnd() - 0.5) * 0.16, up: 0.62 + rnd() * 0.22, tone: 0.42 + rnd() * 0.16, p: rnd() * TAU });
    return packed(size, per, heap(size, per, bumps, (u, v, b) => 0.05 * Math.sin(v * 5 + u * 3 + b.p)), 0.5);
  }
  // Cut ends of coconut fibre, every height and thickness, bunches with dark between.
  for (let i = 0; i < per * per * 5; i++) bumps.push({ x: rnd() * per, y: rnd() * per, r: 0.16 + rnd() * 0.16, long: 0.2 + rnd() ** 3 * 0.9, turn: rnd() * TAU, up: 0.3 + rnd() * 0.65, tone: 0.2 + rnd() * 0.55 });
  return packed(size, per, heap(size, per, bumps, () => 0), 1.1);
}

// The fringe: twenty tassels in a tile, each a small knot and a dozen threads that fall as they like. Drawn in the full
// size's measure, whatever `fine` is.
export const THREADS = [1024, 256];
function makeThreads(fine) {
  const [W, H] = THREADS, w = W * fine, h = H * fine, count = 20, rnd = rand(17), lit = new Float32Array(w * h), cover = new Float32Array(w * h), pitch = W / count;
  const dab = (x, y, r, tone) => {
    x *= fine; y *= fine; r *= fine;
    for (let j = Math.floor(y - r - 1); j <= y + r + 1; j++) { if (j < 0 || j >= h) continue; for (let i = Math.floor(x - r - 1); i <= x + r + 1; i++) {
      const d = Math.hypot(i + 0.5 - x, j + 0.5 - y), a = Math.min(1, Math.max(0, r + 0.5 - d)); if (a <= 0) continue;
      const at = j * w + (((i % w) + w) % w), side = Math.max(-1, Math.min(1, (i + 0.5 - x) / Math.max(r, 0.5)));
      const c = tone * (0.72 + 0.34 * Math.sqrt(Math.max(0, 1 - side * side)) - 0.14 * side);
      lit[at] = lit[at] * (1 - a) + c * a; cover[at] = Math.max(cover[at], a);
    } }
  };
  const run = (f, r, tone, from = 0, to = 1) => { const n = Math.ceil(h * (to - from) * 1.4); for (let i = 0; i <= n; i++) { const t = from + ((to - from) * i) / n, [x, y] = f(t); dab(x, y, r(t), tone(t)); } };
  for (let c = 0; c < count; c++) {
    const x0 = (c + 0.5) * pitch, lean = (rnd() - 0.5) * pitch * 0.9, long = 0.86 + rnd() * 0.13;
    // Two bundles leave the weave, meet at the knot, and fall apart below it.
    const knot = 0.2 + rnd() * 0.05;
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const o = (i - 1.5) * 2.1, tn = 0.72 + rnd() * 0.26; run(t => [x0 + (s * pitch * 0.3 + o) * (1 - ease(t / knot)), t * H], () => 1.5, () => tn, 0, knot); }
    for (let i = 0; i < 17; i++) {
      const s = (rnd() - 0.5) * pitch * (0.7 + rnd() * 0.7), e = rnd() * TAU, f = 5 + rnd() * 7, amp = 1 + rnd() * 3.4, tn = 0.62 + rnd() * 0.4, to = long - rnd() * 0.12;
      run(t => { const q = (t - knot) / (1 - knot); return [x0 + lean * q * q + s * Math.min(1, q * 2.2) * (0.55 + 0.45 * q) + Math.sin(q * f + e) * amp * q, t * H]; }, t => 1.5 - 0.5 * t, () => tn, knot, to);
    }
    for (let k = 0; k < 7; k++) dab(x0 + (k % 2 ? 1 : -1) * 1.1, (knot + (k - 3) * 0.008) * H, 4.4 - Math.abs(k - 3) * 0.5, 0.94 - (k % 2) * 0.16);
  }
  const out = new Uint8Array(w * h * 4);
  // Paint runs out past the threads' edges, so a smaller copy of the picture never picks up black.
  for (let i = 0; i < w * h; i++) { const c = Math.round(Math.min(1, cover[i] ? lit[i] : 0.7) * 255); out[i * 4] = out[i * 4 + 1] = out[i * 4 + 2] = c; out[i * 4 + 3] = Math.round(cover[i] * 255); }
  return { kind: 'threads', data: out, w, h };
}
function ease(t) { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); }

// One surface, or the threads of a fringe, as a picture.
export function makeSurface(kind, fine = 1) {
  if (kind === 'threads') return makeThreads(fine);
  const size = TILES[kind].size * fine;
  return { kind, data: makeTile(kind, fine), w: size, h: size };
}
