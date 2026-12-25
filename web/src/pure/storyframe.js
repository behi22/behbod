// How a story's painting stands on the screen, with no page: its size and place at the two ends of the slow pan and zoom.
// On a wide screen (`side`) the words are on the left, so the painting keeps to the right and may run out on the left;
// on a tall one it fills a room across the top, and the words come under it.
// It starts with most of itself in view: a painting too tall for its room shows at least TALL of its height, one too wide
// comes down to WIDE of the room's height, and as far again as it takes to show SPAN of its width. A small painting is
// not grown past its real size unless the screen would stand half empty, and no face ever goes under a button: with one
// in the close button's corner the painting stands a little in from that edge. The edges left bare melt away
// (storystage.js).
const TALL = 0.68, WIDE = 0.88, SPAN = 0.58, ZOOM = 1.3, ZOOM_CALM = 1.14, ZOOM_LEAST = 1.06, RIM = 0.25, SMALL = 1400;
const clamp = (v, [lo, hi]) => Math.max(lo, Math.min(hi, v));
const span = boxes => boxes.reduce((s, [x, y, w, h]) => [Math.min(s[0], x), Math.min(s[1], y), Math.max(s[2], x + w), Math.max(s[3], y + h)], [1, 1, 0, 0]);

// How much of a tall screen's height it takes, its fade into the words included; `free` is what they leave over.
export const tallRoom = (W, H, pic, free) => Math.min(free + 84, Math.max(H * 0.38, W * pic.h / pic.w / 0.66));

// Where its corner may be at scale k: flush with the screen wherever it reaches (`loose`: in from the right by up to the
// close button's own room, if it is narrower), and those heads clear of the words, a little in from the edges where
// there is room for that, or if they do not all fit, the middle of them.
// view: { W, H: the painting's room, full: the screen's height, clear: [x, y, w, h] left free by the words, side, pad,
// over: the buttons on it, each [left, top, right, bottom] }
export function range(pic, view, k, heads = pic.faces, loose = false) {
  const { W, H, clear: [cx, cy, cw, ch], side, pad, over = [] } = view, w = k * pic.w, h = k * pic.h;
  const edge = side ? cx : 0, free = W - w, flush = side ? free : free / 2, nook = loose ? Math.max(0, ...over.filter(o => o[3] < H / 2).map(o => W - o[0])) : 0;
  let x = free < edge ? [free, edge] : [Math.min(flush, Math.max(edge, free - nook)), flush];
  let y = h < H ? [0, 0] : [H - h, 0];
  if (heads.length) {
    const [l, t, r, b] = span(heads);
    const keep = (lim, a, b, ...rooms) => {
      for (const [from, to] of rooms) { const lo = Math.max(lim[0], from - a), hi = Math.min(lim[1], to - b); if (lo <= hi) return [lo, hi]; }
      const [from, to] = rooms[rooms.length - 1], mid = clamp((from - a + to - b) / 2, lim);
      return [mid, mid];
    };
    x = keep(x, l * w, r * w, [cx + pad, cx + cw - pad], [cx, cx + cw]);
    y = keep(y, t * h, b * h, [cy + pad, cy + ch - pad], [cy, cy + ch], [0, H]);
  }
  return { x, y };
}

const place = ([x, y, w, h], pic, p) => { const W = p.k * pic.w, H = p.k * pic.h; return [p.x + x * W, p.y + y * H, p.x + (x + w) * W, p.y + (y + h) * H]; };
// A corner of a hat may go under a button, the face in the middle of the box may not.
const under = ([l, t, r, b], view) => { const w = (r - l) * RIM, h = (b - t) * RIM; return view.over?.some(o => l + w < o[2] && r - w > o[0] && t + h < o[3] && b - h > o[1]); };
// How much of a head shows between the words and the far edges: 1 whole, 0 none of it, anything between is a cut one.
// One gone past the top counts as cut, for its body would stand there without it.
function shown(face, pic, view, p) {
  const box = place(face, pic, p), x0 = view.side ? view.clear[0] : 0;
  if (under(box, view) || (box[3] <= 0.5 && box[2] > x0 && box[0] < view.W)) return 0.5;
  const across = (a, b, lo, hi) => (a >= lo - 0.5 && b <= hi + 0.5 ? 1 : b <= lo + 0.5 || a >= hi - 0.5 ? 0 : 0.5);
  return across(box[0], box[2], x0, view.W) * across(box[1], box[3], 0, view.H);
}
const headsIn = (pic, view, p) => pic.faces.every(f => shown(f, pic, view, p) === 1);
export const headsCut = (pic, view, p) => pic.faces.some(f => { const v = shown(f, pic, view, p); return v > 0 && v < 1; });
// Whether every head keeps clear of the buttons all the way from one place to the other.
const WAY = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9];
const headsClear = (pic, view, a, b) => !view.over || WAY.every(t => !pic.faces.some(f => { const A = place(f, pic, a), B = place(f, pic, b); return under(A.map((v, i) => v + (B[i] - v) * t), view); }));

const STEPS = Array.from({ length: 13 }, (_, i) => i / 12);
export function frame(pic, view) {
  const { W, H, full, clear: [cx, cy, cw, ch], side } = view, [fx, fy, fw, fh] = pic.focus;
  const kH = H / pic.h, kW = (side ? W - cx : W) / pic.w, real = Math.max(pic.w, pic.h) < SMALL ? Math.max(1, Math.min(kW, kH * WIDE)) : Infinity;
  // The scale at which the lowest head stands clear of the buttons under the painting.
  const least = Math.min(kH, kW, ...pic.faces.map(([, y, , h]) => (cy + ch) / ((y + h) * pic.h)));
  const middle = (k, heads) => { const r = range(pic, view, k, heads); return { x: clamp(cx + cw / 2 - (fx + fw / 2) * k * pic.w, r.x), y: clamp(cy + ch / 2 - (fy + fh / 2) * k * pic.h, r.y), k }; };
  const spots = (k, heads, loose) => { const r = range(pic, view, k, heads, loose); return STEPS.flatMap(i => STEPS.map(j => ({ x: r.x[1] + (r.x[0] - r.x[1]) * i, y: r.y[0] + (r.y[1] - r.y[0]) * j, k }))); };
  const off = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  // It starts with every head on the screen, over at the far side of whatever does not fit, so all of it goes by, or
  // where one sits in the corner under the close button, as little in from there as clears it...
  const whole = (all, to) => all.find(p => headsIn(pic, view, p) && (!to || headsClear(pic, view, p, to)));
  const far = (k, to) => { const mid = middle(k); return whole(spots(k).sort((a, b) => off(b, mid) - off(a, mid)), to); };
  const usual = Math.min(real, kW >= kH ? Math.min(kW, kH / TALL) : Math.max(kW, Math.min(kH * WIDE, kW / SPAN)));
  let k0 = usual, from = far(k0);
  while (!from && k0 > least) { k0 = Math.max(least, k0 * 0.97); from = far(k0); }
  for (let k = usual; !from && k > least / 3; k *= 0.97) { from = whole(spots(k, pic.faces, true)); if (from) k0 = k; }
  from ||= middle(k0);
  // ...and ends close on its scene: that scene's heads all whole, and no other one cut by an edge, for which it stands a
  // little to a side or back.
  const own = pic.faces.filter(([x, y, w, h]) => x + w / 2 > fx && x + w / 2 < fx + fw && y + h / 2 > fy && y + h / 2 < fy + fh);
  const fits = Math.min(cw / (fw * k0 * pic.w), ch / (fh * k0 * pic.h)), fill = Math.max(kW, kH) / k0;
  const close = k => { const mid = middle(k, own); return [mid, ...spots(k, own).sort((a, b) => off(a, mid) - off(b, mid))].find(p => own.every(f => shown(f, pic, view, p) === 1) && !headsCut(pic, view, p) && headsClear(pic, view, from, p)); };
  let to = null;
  for (let z = Math.min(ZOOM, real / k0, Math.max(ZOOM_CALM, fill, fits)); !to && z >= ZOOM_LEAST; z -= 0.02) to = close(k0 * z);
  // A crowd with heads along every edge, or a small painting, leaves nowhere closer to go, so it starts a little further
  // back instead.
  if (!to) { to = from; from = null; for (let z = ZOOM_LEAST; !from && z < ZOOM; z += 0.03) from = far(k0 / z, to) || whole(spots(k0 / z, pic.faces, true), to); from ||= to; }
  // `bare`: the painting's edges that come inside the screen at either end, which melt away.
  const either = f => [from, to].some(p => f(p, p.x + p.k * pic.w, p.y + p.k * pic.h));
  const bare = { l: either(p => p.x > 0.5), t: either(p => p.y > 0.5), r: either((p, x1) => x1 < W - 0.5), b: either((p, x1, y1) => y1 < full - 0.5) };
  return { from, to, bare, w: to.k * pic.w, h: to.k * pic.h };
}
