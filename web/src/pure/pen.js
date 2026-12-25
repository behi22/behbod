// A pen for a picture painted once, or now and then. Painted on the graphics card, as a canvas is by default, the house's
// pictures held it up to 0.4 s at a time while my story played over the loading, and the story lost frames.
export const penOf = canvas => canvas.getContext('2d', { willReadFrequently: true });
// A piece of a live screen that never changes, painted once and laid down whole after that. The first gradient of each kind
// painted on the graphics card holds it up 60 to 300 ms, the first picture laid down there 20.
export function still(w, h, paint) {
  const c = document.createElement('canvas');
  c.width = Math.ceil(w); c.height = Math.ceil(h);
  paint(penOf(c), c.width, c.height);
  return c;
}
// A picture gone soft, as the browser's blur of that many dots would have it: across, then down, the edge's own dots beyond it.
export function soften(g, w, h, dots) {
  const img = g.getImageData(0, 0, w, h), from = img.data, mid = new Float32Array(w * h * 3), far = Math.ceil(dots * 3), k = [];
  let all = 0;
  for (let i = -far; i <= far; i++) { k.push(Math.exp(-i * i / (2 * dots * dots))); all += k.at(-1); }
  const at = (i, most) => Math.max(0, Math.min(most - 1, i));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) { let v = 0; for (let i = -far; i <= far; i++) v += from[(y * w + at(x + i, w)) * 4 + c] * k[i + far]; mid[(y * w + x) * 3 + c] = v / all; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) { let v = 0; for (let i = -far; i <= far; i++) v += mid[(at(y + i, h) * w + x) * 3 + c] * k[i + far]; from[(y * w + x) * 4 + c] = v / all; }
  g.putImageData(img, 0, 0);
}
// A painting taken down in place of done, stroke by stroke: the same picture once each step is run in turn, in as many sittings as
// need be. What it asks of the pen (how wide a word is) is answered at once. `first`: the first stroke of its kind, the costly ones.
export function stepsOf(g, paint) {
  const steps = [], kinds = new Set(), now = /^(measure|create|get|isPoint)/, stroke = /^(fill|stroke|draw)/;
  const pen = new Proxy(g, {
    get: (_, k) => (typeof g[k] !== 'function' ? g[k] : (...a) => { if (now.test(k)) return g[k](...a); if (k === 'save' || k === 'restore') g[k](); const kind = stroke.test(k) && k + (/Text/.test(k) ? g.font : ''); steps.push({ run: () => g[k](...a), first: !!kind && !kinds.has(kind) }); kinds.add(kind); }),
    set: (_, k, v) => { g[k] = v; steps.push({ run: () => { g[k] = v; }, first: false }); return true; },
  });
  g.save();
  try { paint(pen); } finally { g.restore(); }
  return steps;
}
