// The notes coming down onto the keyboard as the song nears them, and what you play yourself rising from it.
import { isBlack, noteName } from './pure/pianokeys.js';

const AHEAD = 3.4;                          // seconds from the top edge to the keys
// How far a note's end is held back, so the same key struck again is seen to be let go first.
const APART = 0.04;

export function makeFall() {
  const el = document.createElement('canvas'); el.className = 'ps-fall'; el.setAttribute('aria-hidden', 'true');
  const g = el.getContext('2d'), glows = new Map();
  let W = 0, H = 0, px = 1;
  function fit() {
    const r = el.getBoundingClientRect(); px = Math.min(1.75, devicePixelRatio || 1);
    W = r.width; H = r.height; el.width = Math.max(1, Math.round(W * px)); el.height = Math.max(1, Math.round(H * px));
  }
  // The light over a key as it sounds, one picture for each colour.
  function glow(hex) {
    let c = glows.get(hex);
    if (!c) {
      c = Object.assign(document.createElement('canvas'), { width: 128, height: 160 });
      const k = c.getContext('2d'), l = k.createRadialGradient(64, 160, 4, 64, 160, 150);
      l.addColorStop(0, hex); l.addColorStop(0.35, hex + '66'); l.addColorStop(1, hex + '00');
      k.fillStyle = l; k.scale(1, 1); k.fillRect(0, 0, 128, 160); glows.set(hex, c);
    }
    return c;
  }
  function bar(x, y, w, h, colour, style) {
    const r = Math.min(w / 2, h / 2, 6);
    g.beginPath(); g.roundRect(x, y, w, h, r);
    if (style === 'house') { g.globalAlpha = 0.34; g.fillStyle = colour; g.fill(); g.globalAlpha = 1; return; }
    if (style === 'given') { g.globalAlpha = 0.2; g.fillStyle = colour; g.fill(); g.globalAlpha = 0.95; g.setLineDash([5, 4]); g.lineWidth = 1.5; g.strokeStyle = colour; g.stroke(); g.setLineDash([]); g.globalAlpha = 1; return; }
    g.fillStyle = colour; g.fill();
    if (w > 7 && h > 9) { g.beginPath(); g.roundRect(x + 1.5, y + 1.5, Math.max(1, w * 0.22), h - 3, 1.5); g.fillStyle = 'rgba(255,255,255,.34)'; g.fill(); }
  }
  // Left hand notes carry an edge as well as another colour, so the hands are told apart without it.
  function mark(x, y, w, h, hand) { if (hand === 'L' && w > 5 && h > 8) { g.beginPath(); g.roundRect(x + 0.75, y + 0.75, w - 1.5, h - 1.5, Math.min(w / 2, 5)); g.lineWidth = 1.5; g.strokeStyle = 'rgba(255,255,255,.55)'; g.stroke(); } }
  return {
    el, fit,
    draw(v) {
      if (!W) return;
      g.setTransform(px, 0, 0, px, 0, 0); g.clearRect(0, 0, W, H);
      const { board, colours: C } = v, speed = H / AHEAD;
      for (const k of board.keys) if (!k.black && (k.m % 12 === 0 || k.m % 12 === 5)) { g.fillStyle = k.m % 12 ? 'rgba(255,255,255,.05)' : 'rgba(255,255,255,.11)'; g.fillRect(Math.round(k.x * W), 0, 1, H); }
      if (v.song) {
        const { data, find } = v.song, at = v.at, y = t => H - (t - at) * speed;
        if (v.loop) { g.fillStyle = C.right + '14'; const a = Math.min(H, y(v.loop[0])), b = Math.max(0, y(v.loop[1])); if (a > b) g.fillRect(0, b, W, a - b); }
        g.font = "700 11px 'JetBrains Mono', ui-monospace, monospace"; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
        for (let i = 0; i < data.bars.length - 1; i++) { const t = data.bars[i]; if (t < at || t > at + AHEAD) continue; g.fillStyle = 'rgba(255,255,255,.13)'; g.fillRect(0, Math.round(y(t)), W, 1); g.fillStyle = 'rgba(214,224,238,.62)'; g.fillText(String(i + 1), 8, Math.round(y(t)) - 5); }
        const now = find.at(at), first = find.from(at), seen = [];
        for (const i of now) seen.push(i);
        for (let i = first; i < data.notes.length && data.notes[i].t < at + AHEAD; i++) seen.push(i);
        g.textAlign = 'center';
        // The white keys' notes first: a black key's lies over its neighbours.
        for (const black of [false, true]) for (const i of seen) {
          const n = data.notes[i], k = board.at(n.midi);
          if (!k || k.black !== black) continue;
          const pad = Math.min(1.5, k.w * W * 0.08), x = k.x * W + pad, w = k.w * W - 2 * pad, y1 = Math.min(H, y(n.t)), y0 = y(n.t + Math.max(0.07, n.hold - APART)), style = v.style(i), colour = n.who === 'bh22' ? C.bh22 : n.hand === 'L' ? C.left : C.right;
          bar(x, y0, w, Math.max(4, y1 - y0), colour, style); if (style === 'yours') mark(x, y0, w, Math.max(4, y1 - y0), n.hand);
          if (v.names && w > 13 && y1 - y0 > 16 && y1 < H) { g.fillStyle = style === 'yours' ? '#05070b' : '#e8edf5'; g.font = `700 ${Math.min(13, w * 0.62)}px 'JetBrains Mono', ui-monospace, monospace`; g.fillText(noteName(n.midi).replace(/\d/, ''), x + w / 2, y1 - 6); }
        }
      }
      for (const n of v.trail) {
        const k = board.at(n.m), y1 = H - (n.t1 === null ? 0 : (v.now - n.t1) * speed), y0 = H - (v.now - n.t0) * speed;
        if (!k || y1 < 0) continue;
        const pad = isBlack(n.m) ? 0 : 1.5; g.globalAlpha = 0.45 + 0.55 * n.vel; bar(k.x * W + pad, y0, k.w * W - 2 * pad, Math.max(4, y1 - y0), v.song ? C.you : n.m < 60 ? C.left : C.right, 'yours'); g.globalAlpha = 1;
      }
      g.globalCompositeOperation = 'lighter';
      for (const [m, l] of v.lit) { const k = board.at(m); if (!k) continue; const w = Math.max(34, k.w * W * 3.2); g.globalAlpha = 0.75; g.drawImage(glow(l), (k.x + k.w / 2) * W - w / 2, H - w * 1.2, w, w * 1.2); }
      g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
      g.fillStyle = C.right; g.globalAlpha = 0.5; g.fillRect(0, H - 1.5, W, 1.5); g.globalAlpha = 1;
    },
  };
}
