// The storybook's painting: it stands large on one side of the screen (across the top on a tall one), drifts slowly in
// and out, and melts into its own blurred, darkened continuation under the words. A new one crossfades in.
import { frame } from './pure/storyframe.js';
import { picFile } from './pure/storybook.js';
import { penOf } from './pure/pen.js';

export const FADE = 720;
export const STAY = 350;
const LEG = 26000, LATE = 250, APART = 240;
export const STAGE_CSS = `
.sbk-stage, .sbk-pic, .sbk-pic canvas { position: absolute; inset: 0; }
.sbk-stage { overflow: hidden; background: var(--tone); }
.sbk-pic { opacity: 0; transition: opacity var(--fade); }
.sbk-pic.on { opacity: 1; }
.sbk-pic canvas { width: 100%; height: 100%; }
.sbk-wash { position: absolute; inset: 0; pointer-events: none; }
.sbk-pan { position: absolute; left: 0; top: 0; box-sizing: border-box; border: 0 solid transparent; transform-origin: 0 0; will-change: transform; }
.sbk-pan canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
.sbk-pan .sharp { opacity: 0; transition: opacity .45s ease-out; }
.sbk-pan .sharp.on { opacity: 1; }
`;
const el = (tag, cls) => { const e = document.createElement(tag); if (cls) e.className = cls; return e; };
const still = matchMedia('(prefers-reduced-motion: reduce)');

// A soft ramp from nothing to full, so the edge of the painting is never a line.
const RAMP = [[0, 0], [0.14, 0.04], [0.3, 0.18], [0.5, 0.5], [0.7, 0.82], [0.86, 0.96], [1, 1]];
// Along a side of `n`, `a` long at its start and `b` at its end, as a picture: a gradient there is slow to its first showing (test/opens.js).
const melts = new Map();
function melt(n, a, b, down) {
  const key = [n, a, b, down].join();
  if (!melts.has(key)) {
    const c = el('canvas'), g = penOf(c);
    c.width = down ? 1 : n; c.height = down ? n : 1;
    g.fillRect(0, 0, n, n);
    g.globalCompositeOperation = 'destination-in';
    for (const [from, to] of [a && [0, a], b && [n, n - b]].filter(Boolean)) {
      const ramp = down ? g.createLinearGradient(0, from, 0, to) : g.createLinearGradient(from, 0, to, 0);
      RAMP.forEach(([t, k]) => ramp.addColorStop(t, `rgba(0,0,0,${k})`));
      g.fillStyle = ramp; g.fillRect(0, 0, n, n);
    }
    if (melts.size > 24) melts.clear();
    melts.set(key, `url(${c.toDataURL()})`);
  }
  return melts.get(key);
}
export const rgbOf = tone => (tone || '#14161c').match(/\w\w/g).map(v => parseInt(v, 16)).join(' ');
function setMask(node, list) {
  node.style.webkitMaskImage = node.style.maskImage = list.join(', ') || 'none';
  node.style.webkitMaskSize = node.style.maskSize = '100% 100%';
  // Repeated, a mask's far end shows as a line along an edge that falls between two pixels.
  node.style.webkitMaskRepeat = node.style.maskRepeat = 'no-repeat';
  if (list.length > 1) { node.style.webkitMaskComposite = 'source-in'; node.style.maskComposite = 'intersect'; }
}
const SHADE = 0.76, NEAR = 0.3, DEEP = 0.95;

// The painting carried on past its own edges as in a mirror, far out of focus (drawn tiny and grown in steps) and
// shaded, so from the painting to the words it only ever gets darker. `gap`: where the words end, where a painting
// that stands clear of them begins, and how far apart those are: its light runs out from one to the other.
function extend(canvas, img, tone, W, H, p, w, h, gap) {
  const step = (src, cw, ch) => { const c = el('canvas'); c.width = cw; c.height = ch; const g = penOf(c); g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, cw, ch); return c; };
  const tw = 20, th = Math.max(8, Math.round(tw * H / W)), first = el('canvas'), k = tw / W;
  first.width = tw; first.height = th;
  const g = penOf(first);
  g.imageSmoothingQuality = 'high';
  const small = step(img, Math.max(4, Math.round(w * k)), Math.max(4, Math.round(h * k)));
  for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) {
    const x = (p.x + i * w) * k, y = (p.y + j * h) * k;
    if (x > tw || y > th || x + w * k < 0 || y + h * k < 0) continue;
    g.save(); g.translate(x + (i % 2 ? w * k : 0), y + (j % 2 ? h * k : 0)); g.scale(i % 2 ? -1 : 1, j % 2 ? -1 : 1); g.drawImage(small, 0, 0, w * k, h * k); g.restore();
  }
  // Four copies half a pixel apart at each doubling, so no step of it shows as a band.
  let c = first;
  for (let n = 0; n < 5; n++) {
    const d = el('canvas'), q = penOf(d);
    d.width = c.width * 2; d.height = c.height * 2; q.imageSmoothingQuality = 'high';
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([dx, dy], i) => { q.globalAlpha = 1 / (i + 1); q.drawImage(c, dx - 1, dy - 1, d.width + 2, d.height + 2); });
    c = d;
  }
  canvas.width = c.width; canvas.height = c.height;
  const o = penOf(canvas);
  o.drawImage(c, 0, 0);
  o.fillStyle = tone;
  if (gap) {
    const [from, to, far] = [gap[0] * c.width / W, gap[1] * c.width / W, Math.min(1, gap[2] / (W * 0.1))], near = SHADE + (NEAR - SHADE) * far, deep = SHADE + (DEEP - SHADE) * far;
    const hex = a => tone + Math.round(a * 255).toString(16).padStart(2, '0'), g = o.createLinearGradient(from, 0, to, 0);
    for (let i = 0; i <= 8; i++) { const t = i / 8; g.addColorStop(t, hex(deep + (near - deep) * t * t * (3 - 2 * t))); }
    o.fillStyle = g;
  } else o.globalAlpha = SHADE;
  o.fillRect(0, 0, c.width, c.height);
}

// `rough`: only shown to be got ready, so the small painting stands for the sharp one.
export function makeStage(rough = false) {
  const root = el('div', 'sbk-stage'), kept = new Map(), figs = new Set();
  let cur = null, view = null, token = 0, since = 0, asked = 0, frames = new Map();
  root.setAttribute('role', 'img');

  // A picture fetched once, the last few kept. A small one is drawn as it comes: on a busy machine a decode waits its turn
  // behind the sharp ones.
  const bring = src => new Promise((ok, no) => { const img = new Image(); img.onload = () => ok(img); img.onerror = no; img.decoding = 'sync'; img.src = src; });
  const fetched = src => fetch(src).then(r => { if (!r.ok) throw new Error(`${r.status} ${src}`); return r.blob(); });
  function load(src, small = false) {
    if (!kept.has(src)) {
      const ready = (small ? bring : fetched)(src);
      kept.set(src, ready);
      ready.catch(() => kept.delete(src));
      if (kept.size > 24) kept.delete(kept.keys().next().value);
    }
    return kept.get(src);
  }
  // Painted by the processor: a picture file on a thing that moves is slow to its first showing (test/opens.js).
  function paint(canvas, img, src) {
    canvas.width = img.naturalWidth || img.width; canvas.height = img.naturalHeight || img.height;
    penOf(canvas).drawImage(img, 0, 0);
    canvas.dataset.src = src;
  }
  // Taken off, its drift ends too: one without an end holds its painting for good.
  const off = fig => { fig.move?.cancel(); fig.node.remove(); figs.delete(fig); };
  const framed = pic => { if (!frames.has(pic)) frames.set(pic, frame(pic, view)); return frames.get(pic); };
  const sharpFor = pic => picFile(pic, rough ? 0 : Math.max(pic.w, pic.h) * framed(pic).to.k * Math.min(devicePixelRatio || 1, 2));

  function lay(fig) {
    const { pic } = fig, f = framed(pic), { W, full } = view;
    fig.node.style.setProperty('--bar', `${view.bar}px`);
    const w = Math.round(f.w), h = Math.round(f.h);
    fig.pan.style.width = `${w}px`; fig.pan.style.height = `${h}px`;
    // On an edge that melts away the painting stops just short of its box, whose last pixel two masks can leave showing.
    fig.pan.style.borderWidth = ['t', 'r', 'b', 'l'].map(e => (f.bare[e] ? '2px' : '0')).join(' ');
    const at = p => `translate3d(${p.x.toFixed(2)}px, ${p.y.toFixed(2)}px, 0) scale(${(p.k / f.to.k).toFixed(5)})`;
    const t = fig.move?.currentTime ?? 0;
    fig.move?.cancel();
    fig.pan.style.transform = at(f.from);
    if (!still.matches) {
      fig.move = fig.pan.animate([{ transform: at(f.from) }, { transform: at(f.to) }], { duration: LEG, direction: 'alternate', iterations: Infinity, easing: 'cubic-bezier(.45, 0, .55, 1)' });
      fig.move.currentTime = t;
    }
    const { l, r, t: top, b } = f.bare;
    setMask(fig.pan, [(l || r) && melt(w, l && view.meltX, r && view.meltX * (view.side ? 0.5 : 1), false), (top || b) && melt(h, top && view.meltY, b && view.meltY, true)].filter(Boolean));
    const start = f.from.x + view.meltX * 0.6, gap = view.side && start > view.clear[0] ? [view.clear[0] - view.meltX * 0.5, start, start - view.clear[0]] : null;
    if (fig.tile.dataset.src) extend(fig.ext, fig.tile, pic.tone, W, full, f.from, pic.w * f.from.k, pic.h * f.from.k, gap);
  }

  return {
    root,
    // view: storyframe.js's, and how long an edge takes to melt each way, made for `pic`: another painting still on the
    // screen is about to fade, and stays where it is.
    layout(pic, v) { view = v; frames = new Map(); if (cur?.pic === pic && pic) { lay(cur); if (cur.src !== sharpFor(pic)) sharpen(cur); } },
    show(pic) {
      // Asked for again, also while it is still on its way: nothing to do.
      if (cur && cur.pic === pic) return;
      const mine = ++token, old = [...figs], drop = () => setTimeout(() => old.forEach(off), FADE + 60), hide = () => old.forEach(o => o.node.classList.remove('on'));
      root.style.setProperty('--tone', pic?.tone || '#14161c');
      root.setAttribute('aria-label', pic?.what || '');
      cur = null;
      if (!pic) { hide(); drop(); return; }
      const fig = { pic, node: el('div', 'sbk-pic'), ext: el('canvas'), pan: el('div', 'sbk-pan'), tile: el('canvas'), move: null, src: '' };
      // Its colour and the shade under the words are its own, so all of it comes in one fade.
      fig.node.style.setProperty('--tone', pic.tone); fig.node.style.setProperty('--rgb', rgbOf(pic.tone));
      fig.pan.append(fig.tile); fig.node.append(fig.ext, fig.pan, el('div', 'sbk-wash'));
      cur = fig; figs.add(fig);
      const up = () => {
        if (mine !== token) return;
        // Turned faster than this, the paintings do not pile up: only the last one asked for comes.
        const wait = since + APART - performance.now();
        if (wait > 0) { setTimeout(up, wait); return; }
        since = performance.now();
        lay(fig); root.append(fig.node); void fig.node.offsetWidth; fig.node.classList.add('on'); drop();
      };
      // The small one is all but always here already; the sharp one takes its place the moment it is decoded.
      const small = picFile(pic, 0);
      load(small, true).then(img => paint(fig.tile, img, small)).then(up, () => { if (mine === token) { hide(); drop(); } });
      // Going by quickly, the sharp one is only fetched for where I stop.
      const quick = performance.now() - asked < STAY;
      asked = performance.now();
      if (quick) setTimeout(() => { if (cur === fig) sharpen(fig); }, STAY); else sharpen(fig);
      // Slow in coming, it leaves its own dark colour behind the new words, not the painting before it.
      setTimeout(() => { if (mine === token && !fig.node.isConnected) hide(); }, LATE);
    },
    // Fetches pictures ahead, so turning to one never waits: some small, one sharp.
    small(pics) { pics.forEach(p => load(picFile(p, 0), true).catch(() => {})); },
    sharp(pic) { load(sharpFor(pic)).catch(() => {}); },
    stop() { token++; cur = null; kept.clear(); figs.forEach(off); },
  };
  function sharpen(fig) {
    const src = fig.src = sharpFor(fig.pic);
    const wanted = () => cur === fig && fig.src === src;
    load(src).then(file => (wanted() ? createImageBitmap(file) : null)).then(img => {
      if (!img || !wanted()) { img?.close(); return; }
      const c = el('canvas', 'sharp'), was = [...fig.pan.querySelectorAll('.sharp')];
      paint(c, img, src); img.close();
      fig.pan.append(c); void c.offsetWidth; c.classList.add('on');
      setTimeout(() => was.forEach(w => w.remove()), 500);
    }).catch(() => {});
  }
}
