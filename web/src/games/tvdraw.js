// The room TV's live match, drawn flat like a night broadcast of the 3D match: the floodlit ground behind (the sky,
// the masts and their beams, the far stand full of fans, the roof's lit fascia, the big screen), the boards, the mown
// pitch in perspective with its goals and nets, the players in their kits with the same heads as in 3D (TV heads,
// visors, mine), their shadows from the floodlights, the ball and its shadow, and the score bug, the clock and LIVE.
import { HALF, WIDE } from './pure/football.js';
import { GOAL_W, GOAL_H, NET_D } from './pure/ball.js';
import { officialKit } from './pure/kits.js';
import { penOf, still } from '../pure/pen.js';

const MONO = "'JetBrains Mono', ui-monospace, Consolas, monospace", VIEW = 24;
const ACCENT = '#3ee6c4', PURPLE = '#b49cff';

export function makeTvCamera() { return { x: 0, y: 0 }; }
export function followTv(cam, m, dt) {
  const tx = Math.max(-HALF + VIEW / 2 - 3, Math.min(HALF - VIEW / 2 + 3, m.ball.x)), k = Math.min(1, dt * 2);
  cam.x += (tx - cam.x) * k; cam.y += (m.ball.y * 0.25 - cam.y) * k;
}

// Pitch metres (and height) to the picture: the far touchline high and narrow, the near one low and wide.
function projector(w, h, cam) {
  const top = h * 0.36, bottom = h * 1.02, ppm = w / VIEW;
  return (x, y, z = 0) => {
    const t = (WIDE + 1.5 - (y - cam.y * 0.2)) / (2 * WIDE + 3), s = 0.56 + 0.44 * t;
    return { x: w / 2 + (x - cam.x) * ppm * s, y: top + t * (bottom - top) - z * ppm * s * 0.92, s: s * ppm };
  };
}

// A seeded random, so the ground looks the same every time.
const rng = seed => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

// The ground behind the pitch never changes with play, so it is painted once per picture size and pan: sky, masts,
// stand and crowd. The crowd's rows are kept apart so they can bob a little when a goal goes in.
const grounds = new Map();
function ground(w, h, kits) {
  const key = `${w}x${h}${kits.home.shirt}${kits.away.shirt}`;
  if (grounds.has(key)) return grounds.get(key);
  // A plain canvas: Safari before 16.4 has no OffscreenCanvas.
  const W = w * 2.2, c = document.createElement('canvas'); c.width = Math.ceil(W); c.height = Math.ceil(h * 0.42);
  const g = penOf(c), r = rng(9), H = c.height;
  const sky = g.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#04060d'); sky.addColorStop(0.55, '#0b1024'); sky.addColorStop(1, '#26163d');
  g.fillStyle = sky; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(220,228,255,${0.25 + r() * 0.5})`; g.fillRect(r() * W, r() * H * 0.35, 1, 1); }
  // The far stand: tiers of seats rising, the crowd on them, the roof over them.
  const standTop = H * 0.28, standBottom = H * 0.86;
  g.fillStyle = '#151a24'; g.fillRect(0, standTop, W, standBottom - standTop);
  const rows = 9, rowH = (standBottom - standTop) / rows;
  for (let i = 0; i < rows; i++) {
    const y = standTop + i * rowH;
    g.fillStyle = i === 4 || i === 5 ? '#16584d' : i % 2 ? '#2d2263' : '#271d57'; g.fillRect(0, y + rowH * 0.62, W, rowH * 0.3);
    const shade = 0.55 + (i / rows) * 0.45;
    for (let x = r() * 4; x < W; x += 3.2 + r() * 1.6) {
      if (r() < 0.12) continue;
      const pal = x < W * 0.5 ? [kits.home.shirt, kits.home.trim, '#2b3140', '#3d4456', '#55505a'] : [kits.away.shirt, kits.away.trim, '#ff8a3d', '#2b3140', '#3d4456'];
      const col = pal[Math.floor(r() * pal.length)];
      g.globalAlpha = shade;
      g.fillStyle = col; g.fillRect(x, y + rowH * 0.3, 2.4, rowH * 0.4);
      g.fillStyle = ['#e9c8a8', '#c99a78', '#8d5a3c', '#5b3a28'][Math.floor(r() * 4)]; g.fillRect(x + 0.5, y + rowH * 0.12, 1.5, rowH * 0.22);
      g.globalAlpha = 1;
    }
  }
  // Roof and its lit fascia, with steel posts.
  g.fillStyle = '#0d1118'; g.fillRect(0, standTop - H * 0.07, W, H * 0.07);
  g.fillStyle = '#cfe9ff'; g.fillRect(0, standTop - 2, W, 1.5);
  g.fillStyle = ACCENT; g.fillRect(0, standTop - H * 0.07 + 2, W, 1.2);
  g.fillStyle = '#8f6cff'; g.fillRect(0, standTop - H * 0.07 + 4, W, 1);
  g.fillStyle = '#3a414d'; for (let x = 20; x < W; x += 90) g.fillRect(x, standTop, 2, standBottom - standTop);
  // Floodlight masts in the far corners and the middle, each a lamp bank with a halo.
  for (const fx of [0.08, 0.5, 0.92]) {
    const x = W * fx, top = H * 0.04;
    g.fillStyle = '#2b313b'; g.fillRect(x - 1.5, top, 3, standTop - top);
    g.fillStyle = '#e8f0ff'; g.fillRect(x - 12, top, 24, 7);
    const halo = g.createRadialGradient(x, top + 3, 0, x, top + 3, 70);
    halo.addColorStop(0, 'rgba(235,242,255,.7)'); halo.addColorStop(0.2, 'rgba(200,220,255,.18)'); halo.addColorStop(1, 'rgba(200,220,255,0)');
    g.fillStyle = halo; g.fillRect(x - 70, top - 70, 140, 140);
  }
  const out = { c, W, H };
  grounds.set(key, out);
  return out;
}

// What never changes over the ground and the pitch, painted once per picture size: a mast's beam, and the glow where the
// floodlights meet, the grass darker toward the camera.
const lights = new Map();
function light(w, h) {
  const key = `${w}x${h}`;
  if (!lights.has(key)) lights.set(key, {
    beam: still(w * 0.6, h, (g, bw) => {
      const mid = bw / 2, beam = g.createLinearGradient(0, h * 0.05, 0, h);
      beam.addColorStop(0, 'rgba(190,210,255,.10)'); beam.addColorStop(1, 'rgba(190,210,255,0)');
      g.fillStyle = beam; g.beginPath(); g.moveTo(mid - 8, h * 0.04); g.lineTo(mid + 8, h * 0.04); g.lineTo(mid + w * 0.3, h); g.lineTo(mid - w * 0.3, h); g.fill();
    }),
    glow: still(w, h, g => {
      const glow = g.createRadialGradient(w / 2, h * 0.62, 0, w / 2, h * 0.62, w * 0.6);
      glow.addColorStop(0, 'rgba(255,255,240,.08)'); glow.addColorStop(1, 'rgba(0,0,0,.18)');
      g.fillStyle = glow; g.fillRect(0, h * 0.36, w, h);
    }),
  });
  return lights.get(key);
}
// The ball's trail and the clock's bar, each a strip from one end's colour to the other's.
let strips = null;
const strip = (from, to) => still(256, 1, g => { const c = g.createLinearGradient(0, 0, 256, 0); c.addColorStop(0, from); c.addColorStop(1, to); g.fillStyle = c; g.fillRect(0, 0, 256, 1); });

// A player or an official: a shadow per floodlight, boots, socks, legs, shorts, shirt with its trim, arms, the head
// they wear, and an assistant's flag or the referee's card in the hand.
function player(g, at, p, kit, head, t, you) {
  const s = at.s * 0.92, x = at.x, y = at.y, a = p.act, run = Math.hypot(p.vx, p.vy);
  const face = Math.cos(p.face), away = Math.sin(p.face), stride = Math.sin(t * (6 + run * 1.6) + (p.num || (p.job === 'line' ? 1 : 0))) * Math.min(1, run / 3);
  g.save();
  // Shadows: two soft ovals cast away from the floodlights.
  g.fillStyle = 'rgba(0,0,0,.28)';
  for (const dx of [-0.5, 0.45]) { g.beginPath(); g.ellipse(x + dx * s, y + 0.05 * s, 0.55 * s, 0.13 * s, dx * 0.4, 0, Math.PI * 2); g.fill(); }
  if (you) { g.strokeStyle = ACCENT; g.lineWidth = Math.max(1.5, s * 0.06); g.beginPath(); g.ellipse(x, y, 0.5 * s, 0.17 * s, 0, 0, Math.PI * 2); g.stroke(); }
  const lying = a && ((a.kind === 'dive' && a.t > 0.2 && a.t < 1.1) || (a.kind === 'slide' && a.t < 1.1));
  if (lying) {
    // Flat out: a dive along the line, or a slide feet first.
    const dir = a.kind === 'dive' ? (a.side > 0 ? -1 : 1) : Math.sign(face) || 1, lift = a.kind === 'dive' && a.t < 0.6 ? Math.sin((a.t - 0.2) / 0.4 * Math.PI) * 0.5 : 0;
    g.translate(x, y - (0.32 + lift) * s); g.rotate(dir * Math.PI / 2 * (a.kind === 'dive' ? 1 : 0.72));
    g.fillStyle = kit.socks; g.fillRect(-0.12 * s, 0.35 * s, 0.24 * s, 0.4 * s);
    g.fillStyle = kit.shorts; g.fillRect(-0.2 * s, 0.1 * s, 0.4 * s, 0.28 * s);
    g.fillStyle = kit.shirt; g.fillRect(-0.22 * s, -0.42 * s, 0.44 * s, 0.55 * s);
    g.fillStyle = kit.trim; g.fillRect(-0.22 * s, 0.08 * s, 0.44 * s, 0.05 * s);
    drawHead(g, 0, -0.58 * s, s, head, kit);
    if (a.kind === 'dive') { g.fillStyle = kit.shirt; g.fillRect(-0.3 * s, -0.95 * s, 0.1 * s, 0.4 * s); g.fillRect(0.2 * s, -0.95 * s, 0.1 * s, 0.4 * s); g.fillStyle = '#e9ecf2'; g.fillRect(-0.32 * s, -1.02 * s, 0.14 * s, 0.1 * s); g.fillRect(0.18 * s, -1.02 * s, 0.14 * s, 0.1 * s); }
    g.restore();
    return;
  }
  const kick = a && ['pass', 'shoot', 'cross', 'punt', 'tackle'].includes(a.kind) ? Math.sin(Math.min(1, a.t / 0.42) * Math.PI) : 0, jump = a && a.kind === 'header' ? Math.sin(Math.min(1, a.t / 0.36) * Math.PI) * 0.35 : 0;
  const base = y - jump * s;
  // Legs: socks and boots, swinging with the stride or the kick.
  for (const side of [-1, 1]) {
    const swing = side * stride * 0.18 + (side > 0 ? kick * 0.35 * Math.sign(face || 1) : 0);
    const fx = x + (side * 0.09 + swing) * s, fy = base - (side > 0 ? kick * 0.18 : 0) * s;
    g.strokeStyle = kit.skin; g.lineWidth = 0.13 * s; g.beginPath(); g.moveTo(x + side * 0.09 * s, base - 0.72 * s); g.lineTo(fx, fy - 0.36 * s); g.stroke();
    g.strokeStyle = kit.socks; g.lineWidth = 0.14 * s; g.beginPath(); g.moveTo(fx, fy - 0.4 * s); g.lineTo(fx, fy - 0.07 * s); g.stroke();
    g.fillStyle = kit.boots; g.fillRect(fx - 0.09 * s + (face > 0 ? 0.02 : -0.04) * s, fy - 0.08 * s, 0.17 * s, 0.08 * s);
  }
  // Shorts, shirt (the trim at the hem and collar), arms.
  g.fillStyle = kit.shorts; g.fillRect(x - 0.21 * s, base - 0.9 * s, 0.42 * s, 0.26 * s);
  g.fillStyle = kit.shirt; g.beginPath(); g.roundRect(x - 0.24 * s, base - 1.42 * s, 0.48 * s, 0.56 * s, 0.08 * s); g.fill();
  g.fillStyle = kit.trim; g.fillRect(x - 0.24 * s, base - 0.92 * s, 0.48 * s, 0.05 * s); g.fillRect(x - 0.08 * s, base - 1.43 * s, 0.16 * s, 0.04 * s);
  // Arms: swinging with the stride; one up beside the head for the flag or the card, out level as the flag points, both
  // up for a throw. The assistant holds his flag in the hand toward the play (his right on screen with his back to us).
  const lineHand = p.job === 'line' ? ((p.hand || 'r') === 'r') === (away >= 0) ? 1 : -1 : 1;
  const raised = a && ((a.kind === 'flag' && a.t < 1.4) || (a.kind === 'card' && a.t > 0.3 && a.t < 1.5) || a.kind === 'throw'), level = a?.kind === 'flag' && a.t >= 1.4 && a.t < 2.4;
  const upSide = a?.kind === 'flag' ? lineHand : 1, arm = stride * 0.15;
  g.strokeStyle = kit.shirt; g.lineWidth = 0.1 * s; g.lineCap = 'round';
  const hands = {};
  for (const side of [-1, 1]) {
    const sx = x + side * 0.24 * s, sy = base - 1.36 * s;
    const lift = (raised && (side === upSide || a.kind === 'throw')) ? 'up' : level && side === upSide ? 'level' : '';
    const hx = lift === 'up' ? x + side * 0.36 * s : lift === 'level' ? x + side * 0.62 * s : x + (side * 0.33 - side * arm * 0.4) * s;
    const hy = lift === 'up' ? base - 1.95 * s : lift === 'level' ? base - 1.36 * s : base - 1.0 * s;
    g.beginPath(); g.moveTo(sx, sy); g.lineTo(hx, hy); g.stroke();
    hands[side] = { x: hx, y: hy, lift };
  }
  if (p.job === 'line') {
    // The pole from his fist, up when raised, out along his arm when level, down by his leg otherwise; the cloth at its end.
    const hd = hands[lineHand], q = 0.1 * s, dir = hd.lift === 'up' ? [0.15 * lineHand, -1] : hd.lift === 'level' ? [1 * lineHand, -0.25] : [0.35 * lineHand, 0.9];
    const len = 0.5 * s, tx = hd.x + dir[0] * len, ty = hd.y + dir[1] * len;
    g.strokeStyle = '#1a1a1e'; g.lineWidth = Math.max(1, 0.03 * s); g.beginPath(); g.moveTo(hd.x, hd.y); g.lineTo(tx, ty); g.stroke();
    const fx = tx - (lineHand > 0 ? 0 : 2 * q), fy = ty - (hd.lift === 'up' ? 0 : 0.8 * q);
    g.fillStyle = '#ffd400'; g.fillRect(fx, fy, 2 * q, 1.6 * q); g.fillStyle = '#e0182d'; g.fillRect(fx, fy, q, 0.8 * q); g.fillRect(fx + q, fy + 0.8 * q, q, 0.8 * q);
  }
  if (a?.kind === 'card' && a.t > 0.3 && a.t < 1.5) { const hd = hands[1]; g.fillStyle = a.card === 'red' ? '#ff3b4d' : '#ffd34d'; g.fillRect(hd.x - 0.06 * s, hd.y - 0.2 * s, 0.12 * s, 0.17 * s); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(hd.x - 0.06 * s, hd.y - 0.04 * s, 0.12 * s, 0.03 * s); }
  if (p.role === 'keeper') { g.fillStyle = '#e9ecf2'; for (const side of [-1, 1]) g.fillRect(hands[side].x - 0.05 * s, hands[side].y - 0.02 * s, 0.1 * s, 0.1 * s); }
  // The number on the back when they face away, up the pitch.
  if (p.num && away > 0.6 && s > 14) { g.fillStyle = kit.ink; g.font = `800 ${Math.round(0.26 * s)}px ${MONO}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(p.num), x, base - 1.15 * s); }
  drawHead(g, x, base - 1.62 * s, s, head, kit, away > 0.6);
  g.restore();
}
// The heads, small: a TV with its face, my visor helmet with its glowing face, the hood head's black with its eyes, the
// officials' emoji; from behind (`back`), only the back of each.
function drawHead(g, x, y, s, head, kit, back = false) {
  const r = 0.2 * s;
  if (back) {
    g.fillStyle = head === 'hood' ? '#05060a' : head === 'tv' ? '#c9c6be' : '#e2dfd8';
    if (head === 'tv') g.fillRect(x - r * 1.15, y - r, r * 2.3, r * 1.9); else { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); }
    if (head === 'emoji') { g.strokeStyle = '#9aa0ab'; g.lineWidth = Math.max(1, r * 0.08); g.beginPath(); g.arc(x, y, r * 0.86, 0, Math.PI * 2); g.stroke(); }
    if (head === 'tv') { g.strokeStyle = '#4c515c'; g.lineWidth = Math.max(1, r * 0.1); g.beginPath(); g.moveTo(x - r * 0.4, y - r); g.lineTo(x - r * 0.8, y - r * 1.6); g.moveTo(x + r * 0.4, y - r); g.lineTo(x + r * 0.8, y - r * 1.6); g.stroke(); }
    return;
  }
  if (head === 'tv') {
    g.fillStyle = '#d6d3cb'; g.fillRect(x - r * 1.15, y - r, r * 2.3, r * 1.9);
    g.fillStyle = '#061214'; g.fillRect(x - r * 0.9, y - r * 0.75, r * 1.8, r * 1.4);
    g.fillStyle = kit.face; g.fillRect(x - r * 0.5, y - r * 0.4, r * 0.25, r * 0.5); g.fillRect(x + r * 0.25, y - r * 0.4, r * 0.25, r * 0.5); g.fillRect(x - r * 0.4, y + r * 0.3, r * 0.8, r * 0.14);
    g.strokeStyle = '#4c515c'; g.lineWidth = Math.max(1, r * 0.1); g.beginPath(); g.moveTo(x - r * 0.4, y - r); g.lineTo(x - r * 0.8, y - r * 1.6); g.moveTo(x + r * 0.4, y - r); g.lineTo(x + r * 0.8, y - r * 1.6); g.stroke();
  } else if (head === 'hood') {
    g.fillStyle = '#05060a'; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    g.fillStyle = ACCENT; g.fillRect(x - r * 0.5, y - r * 0.15, r * 0.3, r * 0.18); g.fillRect(x + r * 0.2, y - r * 0.15, r * 0.3, r * 0.18);
  } else if (head === 'emoji') {
    // The officials' emoji head: its round shell and ring, the dark screen, the yellow smile.
    g.fillStyle = '#e7e4dd'; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#9aa0ab'; g.lineWidth = Math.max(1, r * 0.08); g.beginPath(); g.arc(x, y, r * 0.86, 0, Math.PI * 2); g.stroke();
    g.fillStyle = '#0d1117'; g.beginPath(); g.arc(x, y + r * 0.02, r * 0.76, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#ffd34d'; g.lineWidth = Math.max(1, r * 0.13); g.lineCap = 'round'; g.beginPath();
    g.moveTo(x - r * 0.42, y - r * 0.12); g.quadraticCurveTo(x - r * 0.28, y - r * 0.34, x - r * 0.14, y - r * 0.12);
    g.moveTo(x + r * 0.14, y - r * 0.12); g.quadraticCurveTo(x + r * 0.28, y - r * 0.34, x + r * 0.42, y - r * 0.12);
    g.moveTo(x - r * 0.34, y + r * 0.2); g.quadraticCurveTo(x, y + r * 0.56, x + r * 0.34, y + r * 0.2); g.stroke();
  } else {
    // The visor helmet (also standing in for the toy head at this size).
    g.fillStyle = '#e7e4dd'; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#05070b'; g.beginPath(); g.ellipse(x, y + r * 0.05, r * 0.78, r * 0.48, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = ACCENT; g.fillRect(x - r * 0.45, y - r * 0.05, r * 0.25, r * 0.12); g.fillRect(x + r * 0.2, y - r * 0.05, r * 0.25, r * 0.12);
  }
}

// One picture of the match. `kits` the two sides' kits as worn ({ home, away } with shirt, trim, shorts, socks, boots,
// ink, keeper, keeperTrim), `heads` per player index, `minute`, `banner` for a goal, `bad` when the bots scored it.
export function drawTvMatch(g, w, h, m, cam, { kits, heads = [], minute = 0, banner = '', bad = false, t = performance.now() / 1000, you = null }) {
  strips ||= { trail: strip('rgba(255,255,255,.35)', 'rgba(255,255,255,0)'), bar: strip(ACCENT, PURPLE) };
  const P = projector(w, h, cam), { beam, glow } = light(w, h), gr = ground(w, h, kits), pan = ((cam.x + HALF) / (2 * HALF)) * (gr.W - w);
  g.fillStyle = '#0c1410'; g.fillRect(0, 0, w, h);
  g.drawImage(gr.c, -pan, 0);
  // The beams of light falling on the pitch from the masts.
  g.save(); g.globalCompositeOperation = 'lighter';
  for (const fx of [0.08, 0.5, 0.92]) g.drawImage(beam, fx * gr.W - pan - beam.width / 2, 0);
  g.restore();
  // The pitch: the run-off, then the mown stripes, each a band of grass in perspective.
  const corner = (x, y) => P(x, y);
  const poly = pts => { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.closePath(); };
  g.fillStyle = '#163f20'; poly([corner(-HALF - 4, WIDE + 1.5), corner(HALF + 4, WIDE + 1.5), corner(HALF + 4, -WIDE - 3), corner(-HALF - 4, -WIDE - 3)]); g.fill();
  for (let x = -HALF, i = 0; x < HALF; x += 4, i++) {
    g.fillStyle = i % 2 ? '#2a7436' : '#24692f';
    poly([corner(x, WIDE), corner(x + 4, WIDE), corner(x + 4, -WIDE), corner(x, -WIDE)]); g.fill();
  }
  // A glow where the floodlights meet, and the grass darker toward the camera.
  g.drawImage(glow, 0, 0);
  // The boards along the far touchline, their words sliding.
  const b0 = P(-HALF - 4, WIDE + 1.4), b1 = P(HALF + 4, WIDE + 1.4), bh = 0.9 * b0.s;
  g.fillStyle = '#070a10'; g.fillRect(b0.x, b0.y - bh, b1.x - b0.x, bh);
  g.font = `800 ${Math.round(bh * 0.58)}px ${MONO}`; g.textBaseline = 'middle'; g.textAlign = 'left';
  const words = ['BEHI FC', 'MATCH NIGHT', 'NUMBER 22', 'FIVE A SIDE'], gap = bh * 9;
  for (let i = 0, x0 = b0.x - ((t * 30) % (gap * words.length)); x0 < b1.x; i++, x0 += gap) {
    g.fillStyle = [ACCENT, '#e8edf5', PURPLE, '#e8edf5'][i % 4]; g.fillText(words[i % 4], x0, b0.y - bh / 2);
  }
  g.fillStyle = 'rgba(0,0,0,.3)'; for (let x = b0.x; x < b1.x; x += 3) g.fillRect(x, b0.y - bh, 1, bh);
  // The lines.
  g.strokeStyle = 'rgba(245,248,240,.9)'; g.lineWidth = Math.max(1, w / 700);
  const line = pts => { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.stroke(); };
  poly([corner(-HALF, WIDE), corner(HALF, WIDE), corner(HALF, -WIDE), corner(-HALF, -WIDE)]); g.stroke();
  line([corner(0, WIDE), corner(0, -WIDE)]);
  const arc = (cx, cy, r, a0, a1) => line(Array.from({ length: 33 }, (_, i) => { const a = a0 + (a1 - a0) * (i / 32); return corner(cx + Math.cos(a) * r, cy + Math.sin(a) * r); }));
  arc(0, 0, 3, 0, Math.PI * 2);
  for (const sgn of [-1, 1]) {
    const gx = sgn * HALF, hw = GOAL_W / 2;
    arc(gx, hw, 6, sgn > 0 ? Math.PI / 2 : Math.PI / 2, sgn > 0 ? Math.PI : 0);
    line([corner(gx - sgn * 6, hw), corner(gx - sgn * 6, -hw)]);
    arc(gx, -hw, 6, sgn > 0 ? Math.PI : 0, sgn > 0 ? Math.PI * 1.5 : -Math.PI / 2);
    const spot = corner(gx - sgn * 6, 0); g.fillStyle = '#f5f8f0'; g.fillRect(spot.x - 1.5, spot.y - 1, 3, 2);
  }
  // Goals: the net (a hatch of cords) behind, then the posts and bar in front.
  const drawGoal = sgn => {
    const gx = sgn * HALF, hw = GOAL_W / 2, back = gx + sgn * NET_D;
    g.strokeStyle = 'rgba(235,238,245,.35)'; g.lineWidth = 1;
    for (let i = 0; i <= 10; i++) { const yy = -hw + (i / 10) * GOAL_W; line([P(back, yy, 0), P(back, yy, GOAL_H * 0.9)]); line([P(gx, yy, GOAL_H), P(back, yy, GOAL_H * 0.9)]); }
    for (let i = 0; i <= 5; i++) { const zz = (i / 5) * GOAL_H * 0.9; line([P(back, -hw, zz), P(back, hw, zz)]); }
    g.strokeStyle = '#f5f6f8'; g.lineWidth = Math.max(2, P(gx, 0).s * 0.12);
    line([P(gx, -hw, 0), P(gx, -hw, GOAL_H), P(gx, hw, GOAL_H), P(gx, hw, 0)]);
  };
  // Everything on the pitch, far to near.
  const items = [];
  m.squad.forEach((p, i) => items.push({ y: p.y, draw: () => {
    const kit = (p.team ? kits.away : kits.home), keeper = p.role === 'keeper';
    const worn = keeper ? { shirt: kit.keeper, trim: kit.keeperTrim, shorts: '#15161b', socks: kit.keeper, boots: kit.boots, ink: kit.keeperTrim } : kit;
    player(g, P(p.x, p.y), p, { ...worn, skin: '#d4d1c9', face: p.team ? '#ff9a52' : ACCENT }, heads[i] || (p.team ? 'tv' : 'visor'), t, p === you);
  } }));
  const ofk = { ...officialKit(kits), skin: '#d4d1c9' };
  for (const o of m.officials) items.push({ y: o.y, draw: () => player(g, P(o.x, o.y), o, ofk, 'emoji', t, false) });
  const b = m.ball;
  items.push({ y: b.y, draw: () => {
    const sh = P(b.x, b.y, 0), at = P(b.x, b.y, b.z), r = Math.max(2, 0.13 * at.s);
    g.fillStyle = `rgba(0,0,0,${0.35 / (1 + b.z)})`; g.beginPath(); g.ellipse(sh.x, sh.y, r * 1.3, r * 0.45, 0, 0, Math.PI * 2); g.fill();
    const sp = Math.hypot(b.vx, b.vy);
    if (sp > 8) {
      // It fades out over (-0.6 vx, 0.3 vy); the line itself is (lx, ly), so it may end before that.
      const lx = -b.vx * 0.6 * at.s / 20, ly = b.vy * 0.25 * at.s / 20, len = Math.hypot(lx, ly);
      const k = (lx * -b.vx * 0.6 + ly * b.vy * 0.3) / ((b.vx * 0.6) ** 2 + (b.vy * 0.3) ** 2), seen = Math.min(1, k);
      g.save(); g.translate(at.x, at.y); g.rotate(Math.atan2(ly, lx));
      g.drawImage(strips.trail, 0, 0, 256 * seen, 1, 0, -r * 0.7, len * seen / k, r * 1.4);
      g.restore();
    }
    g.fillStyle = '#f4f5f8'; g.beginPath(); g.arc(at.x, at.y, r, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#6b45d8'; g.beginPath(); g.arc(at.x - r * 0.3, at.y - r * 0.2, r * 0.38, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#1fb79a'; g.beginPath(); g.arc(at.x + r * 0.35, at.y + r * 0.25, r * 0.3, 0, Math.PI * 2); g.fill();
  } });
  items.sort((u, v) => v.y - u.y);
  drawGoal(-1); drawGoal(1);
  for (const it of items) it.draw();
  // The broadcast's graphics: the score bug top left with both sides' colours and the clock on its right, LIVE.
  const fs = Math.max(10, Math.round(h * 0.045)), pad = fs * 0.7, x0 = pad, y0 = pad;
  g.font = `700 ${fs}px ${MONO}`; g.textBaseline = 'middle';
  const parts = [['chip', kits.home], ['BEHI'], ['score', `${m.score[0]} : ${m.score[1]}`], ['BOTS'], ['chip', kits.away], ['clock', `${minute}'`]];
  const widths = parts.map(([k, v]) => (k === 'chip' ? fs * 0.9 : g.measureText(k === 'score' || k === 'clock' ? v : k).width + fs * (k === 'score' ? 1.3 : 0.9)));
  const total = widths.reduce((a, c) => a + c, 0) + fs * 0.6, bh2 = fs * 2;
  g.fillStyle = 'rgba(10,13,20,.86)'; g.beginPath(); g.roundRect(x0, y0, total, bh2, bh2 / 2); g.fill();
  g.strokeStyle = 'rgba(255,255,255,.12)'; g.lineWidth = 1; g.stroke();
  let cx = x0 + fs * 0.4;
  parts.forEach(([k, v], i) => {
    const wd = widths[i], mid = y0 + bh2 / 2;
    if (k === 'chip') { g.fillStyle = v.shirt; g.fillRect(cx + fs * 0.1, mid - fs * 0.35, fs * 0.7, fs * 0.7); g.fillStyle = v.trim; g.beginPath(); g.moveTo(cx + fs * 0.8, mid - fs * 0.35); g.lineTo(cx + fs * 0.8, mid + fs * 0.35); g.lineTo(cx + fs * 0.35, mid + fs * 0.35); g.fill(); }
    else if (k === 'score') { g.fillStyle = 'rgba(62,230,196,.16)'; g.beginPath(); g.roundRect(cx, y0 + fs * 0.25, wd, bh2 - fs * 0.5, fs); g.fill(); g.fillStyle = ACCENT; g.textAlign = 'center'; g.fillText(v, cx + wd / 2, mid + 1); }
    else if (k === 'clock') { g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(cx, y0 + fs * 0.4, 1, bh2 - fs * 0.8); g.fillStyle = '#cfd6e2'; g.textAlign = 'center'; g.fillText(v, cx + wd / 2, mid + 1); }
    else { g.fillStyle = '#e8edf5'; g.textAlign = 'center'; g.fillText(k, cx + wd / 2, mid + 1); }
    cx += wd;
  });
  g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(x0 + fs, y0 + bh2 + fs * 0.3, total - fs * 2, fs * 0.16);
  const gone = (total - fs * 2) * Math.min(1, minute / 90);
  if (gone > 0) g.drawImage(strips.bar, 256 * fs / total, 0, 256 * gone / total, 1, x0 + fs, y0 + bh2 + fs * 0.3, gone, fs * 0.16);
  g.textAlign = 'right'; g.font = `700 ${Math.round(fs * 0.8)}px ${MONO}`;
  const lw = g.measureText('LIVE').width + fs * 1.6;
  g.fillStyle = 'rgba(10,13,20,.86)'; g.beginPath(); g.roundRect(w - pad - lw, y0, lw, bh2 * 0.8, bh2 * 0.4); g.fill();
  g.fillStyle = PURPLE; g.beginPath(); g.arc(w - pad - lw + fs * 0.6, y0 + bh2 * 0.4, fs * 0.22, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#e8edf5'; g.fillText('LIVE', w - pad - fs * 0.5, y0 + bh2 * 0.42);
  if (banner) {
    // A goal across the bottom, lower-third style, in orange when the bots scored, as in the full-screen game.
    const bh3 = fs * 2.4, by = h - bh3 - pad * 1.5, bw = Math.min(w * 0.6, g.measureText(banner).width * 2.2 + fs * 4);
    g.fillStyle = 'rgba(10,13,20,.88)'; g.beginPath(); g.roundRect(w / 2 - bw / 2, by, bw, bh3, 8); g.fill();
    g.fillStyle = ACCENT; g.fillRect(w / 2 - bw / 2, by, 5, bh3);
    g.font = `800 ${Math.round(fs * 1.4)}px ${MONO}`; g.textAlign = 'center'; g.fillStyle = bad ? '#ff8a3d' : ACCENT; g.fillText(banner, w / 2, by + bh3 / 2 + 1);
  }
}
