// The backgammon set's drawn surfaces (glazed tile, printed cotton, the plaque's words) and its board, checkers, dice and cup
// as models, for blender/build_nard.py.
//   PLAYWRIGHT_CORE=<playwright-core> node blender/nard_pictures.mjs [name...]     writes blender/build/nard/<name>.png|glb
// Needs the internet once: three.js, and the Persian letters, both from where the site takes them.
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
import { PLAQUES } from '../web/src/pure/shahnameh.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), OUT = path.join(ROOT, 'blender/build/nard');
const pw = createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const HOST = 'http://nard.local', FONT = 'https://fonts.googleapis.com/css2?family=Noto+Nastaliq+Urdu:wght@500;700&display=swap';

async function draw({ name, title, text, fa }) {
  const TAU = Math.PI * 2, FA_FONT = "'Noto Nastaliq Urdu', serif", SERIF = "Georgia, 'Times New Roman', serif";
  let s = 7;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.round(w); c.height = Math.round(h); return [c, c.getContext('2d', { willReadFrequently: true })]; };
  function flower(g, x, y, r, n, petal, eye, ring) {
    g.fillStyle = petal;
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU; g.beginPath(); g.ellipse(x + Math.cos(a) * r * 0.58, y + Math.sin(a) * r * 0.58, r * 0.46, r * 0.3, a, 0, TAU); g.fill(); }
    if (ring) { g.strokeStyle = ring; g.lineWidth = Math.max(0.8, r * 0.09); for (let i = 0; i < n; i++) { const a = (i / n) * TAU; g.beginPath(); g.ellipse(x + Math.cos(a) * r * 0.58, y + Math.sin(a) * r * 0.58, r * 0.46, r * 0.3, a, 0, TAU); g.stroke(); } }
    g.fillStyle = eye; g.beginPath(); g.arc(x, y, r * 0.27, 0, TAU); g.fill();
  }
  const leaf = (g, x, y, l, a, col) => { g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(l * 0.45, -l * 0.34, l, 0); g.quadraticCurveTo(l * 0.45, l * 0.34, 0, 0); g.fillStyle = col; g.fill(); g.restore(); };

  // Glazed tile.
  const T = { lapis: '#17348a', deep: '#0b1b4e', turq: '#1f9aa3', sea: '#0f6d79', pale: '#8fd0cc', white: '#efe9d9', gold: '#d0a03c', red: '#a83a2c', leaf: '#3f8f63', grout: '#d8cfb8' };
  const starPath = (x, y, R, turn = 0) => { const p = new Path2D(), r = R * 0.7654; for (let i = 0; i < 16; i++) { const a = turn + (i / 16) * TAU, q = i % 2 ? r : R; i ? p.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q) : p.moveTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } p.closePath(); return p; };
  function glaze(g, w, h, n = 900) { for (let i = 0; i < n; i++) { g.fillStyle = rnd() < 0.5 ? 'rgba(255,255,255,.018)' : 'rgba(0,10,40,.03)'; g.beginPath(); g.arc(rnd() * w, rnd() * h, 6 + rnd() * 46, 0, TAU); g.fill(); } }
  function tileRing() {
    // One bay of the ring: an eight-pointed star between two half crosses, vines on lapis, a turquoise edge. 118 mm along the
    // ring by 66 mm across, 12 points to the mm; its outer edge at the top.
    const k = 12, W = 118 * k, H = 66 * k, [c, g] = canvas(W, H);
    g.fillStyle = T.lapis; g.fillRect(0, 0, W, H);
    const y0 = 8 * k, y1 = 58 * k, R = 25 * k, cy = (y0 + y1) / 2;
    const wrap = f => { for (const dx of [-W, 0, W]) { g.save(); g.translate(dx, 0); f(); g.restore(); } };
    // The ground between the stars: vines and small flowers.
    wrap(() => {
      for (const e of [-1, 1]) {
        g.strokeStyle = T.pale; g.lineWidth = 0.55 * k; g.beginPath(); g.moveTo(0, cy); g.bezierCurveTo(9 * k, cy + e * 6 * k, 3 * k, cy + e * 17 * k, 12 * k, cy + e * 19 * k); g.bezierCurveTo(21 * k, cy + e * 21 * k, 26 * k, cy + e * 24 * k, 33 * k, cy + e * 21.5 * k); g.stroke();
        g.beginPath(); g.moveTo(0, cy); g.bezierCurveTo(-9 * k, cy + e * 6 * k, -3 * k, cy + e * 17 * k, -12 * k, cy + e * 19 * k); g.bezierCurveTo(-21 * k, cy + e * 21 * k, -26 * k, cy + e * 24 * k, -33 * k, cy + e * 21.5 * k); g.stroke();
        for (const m of [-1, 1]) {
          for (const [u, v, a, l] of [[5, 6, 0.3, 5], [7, 13, 2.6, 5], [15, 19.5, -0.8, 5.5], [20, 21, 0.7, 5], [27, 23, -0.6, 4.6]]) { g.save(); g.translate(m * u * k, cy + e * v * k); g.scale(m, e); leaf(g, 0, 0, l * k, a, u % 2 ? T.turq : T.leaf); g.restore(); }
          flower(g, m * 12.5 * k, cy + e * 19 * k, 3.6 * k, 7, T.white, T.red, T.deep); flower(g, m * 32 * k, cy + e * 21.6 * k, 2.9 * k, 6, T.gold, T.red, T.deep);
        }
      }
      // Between two stars, a pointed medallion.
      for (const [q, col] of [[1, T.gold], [0.9, T.white], [0.8, T.turq]]) { g.fillStyle = col; g.beginPath(); g.moveTo(0, cy - 13 * k * q); g.bezierCurveTo(4 * k * q, cy - 7 * k * q, 10 * k * q, cy - 6 * k * q, 11 * k * q, cy); g.bezierCurveTo(10 * k * q, cy + 6 * k * q, 4 * k * q, cy + 7 * k * q, 0, cy + 13 * k * q); g.bezierCurveTo(-4 * k * q, cy + 7 * k * q, -10 * k * q, cy + 6 * k * q, -11 * k * q, cy); g.bezierCurveTo(-10 * k * q, cy - 6 * k * q, -4 * k * q, cy - 7 * k * q, 0, cy - 13 * k * q); g.fill(); }
      flower(g, 0, cy, 6.6 * k, 10, T.white, T.red, T.sea);
    });
    // The star.
    const x = W / 2;
    for (const [q, col] of [[1, T.deep], [0.965, T.gold], [0.925, T.white], [0.86, T.turq]]) { g.fillStyle = col; g.fill(starPath(x, cy, R * q)); }
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; leaf(g, x + Math.cos(a) * R * 0.5, cy + Math.sin(a) * R * 0.5, R * 0.27, a, T.white); flower(g, x + Math.cos(a + TAU / 16) * R * 0.55, cy + Math.sin(a + TAU / 16) * R * 0.55, R * 0.075, 6, T.gold, T.red); }
    for (const [q, col] of [[0.47, T.gold], [0.445, T.deep], [0.42, T.lapis]]) { g.fillStyle = col; g.fill(starPath(x, cy, R * q, TAU / 16)); }
    flower(g, x, cy, R * 0.36, 12, T.white, T.red, T.sea); flower(g, x, cy, R * 0.17, 8, T.red, T.gold, T.white);
    // The two edges: turquoise with white beads, a gold line, dark grout.
    for (const [a, b, bead] of [[0, y0, y0 * 0.48], [y1, H, y1 + (H - y1) * 0.52]]) {
      g.fillStyle = T.sea; g.fillRect(0, a, W, b - a); g.fillStyle = T.turq; g.fillRect(0, a + 0.9 * k, W, b - a - 1.8 * k);
      for (let i = 0; i < 18; i++) { g.fillStyle = T.white; g.beginPath(); g.arc((i + 0.5) * W / 18, bead, 1.35 * k, 0, TAU); g.fill(); g.fillStyle = T.lapis; g.beginPath(); g.arc(i * W / 18, bead, 0.75 * k, 0, TAU); g.fill(); if (!i) { g.beginPath(); g.arc(W, bead, 0.75 * k, 0, TAU); g.fill(); } }
    }
    g.fillStyle = T.gold; g.fillRect(0, y0 - 0.5 * k, W, k); g.fillRect(0, y1 - 0.5 * k, W, k);
    glaze(g, W, H);
    // Joints: a bay is two tiles.
    g.fillStyle = T.grout; g.fillRect(0, 0, 0.35 * k, H); g.fillRect(W - 0.35 * k, 0, 0.35 * k, H);
    return c;
  }
  function tileCorner() {
    const W = 792, k = 12, [c, g] = canvas(W, W), R = 25 * k, x = W / 2;
    g.fillStyle = T.sea; g.fillRect(0, 0, W, W); g.fillStyle = T.turq; g.fillRect(k, k, W - 2 * k, W - 2 * k); g.fillStyle = T.gold; g.fillRect(6.5 * k, 6.5 * k, W - 13 * k, W - 13 * k); g.fillStyle = T.lapis; g.fillRect(7.5 * k, 7.5 * k, W - 15 * k, W - 15 * k);
    for (const [q, col] of [[1, T.deep], [0.965, T.gold], [0.925, T.white], [0.86, T.turq]]) { g.fillStyle = col; g.fill(starPath(x, x, R * q)); }
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; leaf(g, x + Math.cos(a) * R * 0.5, x + Math.sin(a) * R * 0.5, R * 0.27, a, T.white); }
    for (const [q, col] of [[0.47, T.gold], [0.445, T.deep], [0.42, T.lapis]]) { g.fillStyle = col; g.fill(starPath(x, x, R * q, TAU / 16)); }
    flower(g, x, x, R * 0.36, 12, T.white, T.red, T.sea); flower(g, x, x, R * 0.17, 8, T.red, T.gold, T.white);
    for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) flower(g, x + a * 20.5 * k, x + b * 20.5 * k, 3.4 * k, 6, T.gold, T.red, T.deep);
    glaze(g, W, W, 400);
    g.strokeStyle = T.grout; g.lineWidth = 0.7 * k; g.strokeRect(0, 0, W, W);
    return c;
  }

  function cushion() {
    // A round seat: ivory cotton block-printed in indigo and turquoise, a star of cypresses round a sunflower.
    const W = 1536, R = W / 2, [c, g] = canvas(W, W), I = { ivory: '#e9e0c9', blue: '#1d3f86', turq: '#1c8d95', gold: '#c1933c', red: '#a2402f' };
    g.fillStyle = I.ivory; g.fillRect(0, 0, W, W); g.translate(R, R);
    const ring = (r0, r1, col) => { g.fillStyle = col; g.beginPath(); g.arc(0, 0, r1, 0, TAU); g.arc(0, 0, r0, 0, TAU, true); g.fill(); };
    ring(R * 0.86, R * 1.5, I.turq); ring(R * 0.84, R * 0.86, I.gold); ring(R * 0.70, R * 0.84, I.blue); ring(R * 0.685, R * 0.70, I.gold);
    for (let i = 0; i < 48; i++) { const a = (i / 48) * TAU; flower(g, Math.cos(a) * R * 0.93, Math.sin(a) * R * 0.93, 19, 6, i % 2 ? I.ivory : I.gold, I.blue); }
    for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU, b = a + TAU / 48; flower(g, Math.cos(a) * R * 0.77, Math.sin(a) * R * 0.77, 40, 8, I.ivory, I.red, I.turq); for (const e of [-1, 1]) leaf(g, Math.cos(b) * R * 0.77, Math.sin(b) * R * 0.77, 30, b + e * 1.57, I.turq); }
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU; g.save(); g.rotate(a);
      // A cypress, its tip leaning over as they do on Persian cloth.
      g.fillStyle = i % 2 ? I.blue : I.turq; g.beginPath(); g.moveTo(R * 0.36, 0); g.bezierCurveTo(R * 0.39, -R * 0.085, R * 0.52, -R * 0.075, R * 0.645, 0); g.bezierCurveTo(R * 0.52, R * 0.075, R * 0.39, R * 0.085, R * 0.36, 0); g.fill();
      g.strokeStyle = I.ivory; g.lineWidth = 4; for (let m = 0; m < 6; m++) { const x = R * (0.4 + m * 0.036), w = R * 0.045 * (1 - m / 8); g.beginPath(); g.moveTo(x - w * 0.6, -w); g.lineTo(x, 0); g.lineTo(x - w * 0.6, w); g.stroke(); }
      g.fillStyle = I.gold; g.fillRect(R * 0.335, -5, R * 0.03, 10); g.restore();
      const b = a + TAU / 32; flower(g, Math.cos(b) * R * 0.6, Math.sin(b) * R * 0.6, 27, 7, I.red, I.gold, I.ivory); flower(g, Math.cos(b) * R * 0.48, Math.sin(b) * R * 0.48, 15, 6, I.blue, I.gold);
    }
    ring(R * 0.30, R * 0.325, I.gold); ring(0, R * 0.30, I.blue);
    for (let i = 0; i < 16; i++) { const a = ((i + 0.5) / 16) * TAU; g.save(); g.rotate(a); leaf(g, R * 0.13, 0, R * 0.155, 0, I.ivory); g.restore(); }
    flower(g, 0, 0, R * 0.17, 16, I.gold, I.red, I.blue); flower(g, 0, 0, R * 0.09, 10, I.ivory, I.turq, I.red);
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 0.06; g.strokeStyle = '#000'; g.lineWidth = 1;
    for (let k = 0; k < W; k += 4) { g.beginPath(); g.moveTo(0, k); g.lineTo(W, k); g.moveTo(k, 0); g.lineTo(k, W); g.stroke(); }
    g.globalAlpha = 1;
    return c;
  }

  // The plate's face, cast in relief: each letter catches light on its upper edge and drops a small shade under it; the bronze
  // is dark in its corners and hollows. The words as large as the plate takes them.
  function words() {
    const K = 2.5, w = 1024, h = 640, W = w * K, H = h * K, [c, g] = canvas(W, H), [mc, m] = canvas(W, H);
    const metal = g.createLinearGradient(0, 0, W, H); metal.addColorStop(0, '#765428'); metal.addColorStop(0.5, '#926c35'); metal.addColorStop(1, '#684821');
    g.fillStyle = metal; g.fillRect(0, 0, W, H);
    // Patina: brown clouds, a breath of green low in the corners, brush marks along the plate.
    for (let i = 0; i < 900; i++) { const x = rnd() * W, y = rnd() * H, r = 20 + rnd() * 150, q = g.createRadialGradient(x, y, 0, x, y, r), dark = rnd() < 0.55; q.addColorStop(0, dark ? 'rgba(48,28,10,.10)' : 'rgba(196,150,82,.07)'); q.addColorStop(1, 'rgba(90,60,25,0)'); g.fillStyle = q; g.fillRect(x - r, y - r, 2 * r, 2 * r); }
    for (let i = 0; i < 2600; i++) { const y = rnd() * H, x = rnd() * W, l = 60 + rnd() * 520; g.strokeStyle = rnd() < 0.5 ? 'rgba(255,226,160,.035)' : 'rgba(30,16,4,.05)'; g.lineWidth = 0.7 + rnd() * 1.4; g.beginPath(); g.moveTo(x, y); g.lineTo(x + l, y + (rnd() - 0.5) * 3); g.stroke(); }
    for (const [x, y] of [[0, 0], [W, 0], [0, H], [W, H]]) { const q = g.createRadialGradient(x, y, 0, x, y, W * 0.24); q.addColorStop(0, 'rgba(28,30,16,.38)'); q.addColorStop(0.5, 'rgba(38,26,10,.16)'); q.addColorStop(1, 'rgba(40,24,8,0)'); g.fillStyle = q; g.fillRect(0, 0, W, H); }
    g.strokeStyle = 'rgba(24,13,4,.5)'; g.lineWidth = 16 * K; g.filter = `blur(${7 * K}px)`; g.strokeRect(0, 0, W, H); g.filter = 'none';
    // What stands proud of it, on a sheet of its own.
    m.scale(K, K);
    // The chess plate's own border: one broad gold line, a fine dark one inside it.
    g.strokeStyle = 'rgba(40,24,8,.6)'; g.lineWidth = 3 * K; g.strokeRect(35 * K, 35 * K, W - 70 * K, H - 70 * K);
    m.strokeStyle = m.fillStyle = '#fff'; m.lineWidth = 10; m.strokeRect(20, 20, w - 40, h - 40);
    // The words as large as the plate takes them: title, rule and story, as much room above them as below.
    const left = 70, wide = w - 2 * left, top = 78, foot = h - 78, cap = 0.69;
    const broken = px => { m.font = `400 ${px}px ${SERIF}`; const out = ['']; for (const q of text.split(' ')) { const t = out.at(-1) ? `${out.at(-1)} ${q}` : q; if (m.measureText(t).width > wide && out.at(-1)) out.push(q); else out[out.length - 1] = t; } return out; };
    let head = 80, body = 47;
    m.direction = 'ltr'; m.textAlign = 'left'; m.textBaseline = 'alphabetic';
    while (m.font = `700 ${head}px ${SERIF}`, m.measureText(title.toUpperCase()).width > wide - 128) head--;
    const rule = top + head * cap + 25, first = px => rule + 3 + px * 1.28;
    while (first(body) + (broken(body).length - 1) * body * 1.36 > foot) body -= 0.5;
    const lines = broken(body), lead = Math.min(body * 1.58, (foot - first(body)) / (lines.length - 1)), free = (foot - first(body) - (lines.length - 1) * lead) / 2;
    m.font = `700 ${head}px ${SERIF}`; m.fillText(title.toUpperCase(), left, free + top + head * cap);
    m.direction = 'rtl'; m.textAlign = 'right'; m.font = `500 ${Math.round(head * 1.02)}px ${FA_FONT}`; m.fillText(fa, w - left, free + top + head * cap);
    m.direction = 'ltr'; m.textAlign = 'left'; m.fillRect(left, free + rule, wide, 3); m.font = `400 ${body}px ${SERIF}`;
    lines.forEach((l, i) => m.fillText(l, left, free + first(body) + i * lead));
    const tone = fill => { const [q, t] = canvas(W, H); t.drawImage(mc, 0, 0); t.globalCompositeOperation = 'source-in'; t.fillStyle = fill; t.fillRect(0, 0, W, H); return q; };
    const gold = g.createLinearGradient(0, 0, W * 0.6, H); gold.addColorStop(0, '#f7e2aa'); gold.addColorStop(0.6, '#f0d494'); gold.addColorStop(1, '#dcb974');
    g.filter = `blur(${1.6 * K}px)`; g.globalAlpha = 0.85; g.drawImage(tone('#1a0d02'), 1.2 * K, 2.2 * K); g.filter = 'none'; g.globalAlpha = 0.9; g.drawImage(tone('#fff6d8'), -0.45 * K, -0.7 * K); g.globalAlpha = 1; g.drawImage(tone(gold), 0, 0);
    c.letters = body / w;
    return c;
  }

  if (name === 'board') {
    const { models } = await import('/blender/nard_board.mjs');
    const buf = new Uint8Array(await models());
    let t = '';
    for (let i = 0; i < buf.length; i += 32768) t += String.fromCharCode(...buf.subarray(i, i + 32768));
    return { data: btoa(t) };
  }
  const c = { tileRing, tileCorner, cushion, words }[name]();
  return { data: c.toDataURL('image/png').split(',')[1], letters: c.letters };
}

const ALL = { tileRing: 'png', tileCorner: 'png', cushion: 'png', words: 'png', board: 'glb' };
const names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(ALL);
const THREE = 'https://cdn.jsdelivr.net/npm/three@0.170.0';
const PAGE = `<link rel="stylesheet" href="${FONT}"><script type="importmap">{"imports":{"three":"${THREE}/build/three.module.js","three/addons/":"${THREE}/examples/jsm/"}}</script><body>`;
fs.mkdirSync(OUT, { recursive: true });
const b = await pw.chromium.launch({ channel: 'chrome', args: ['--mute-audio'] });
try {
  const p = await b.newPage();
  await p.route(`${HOST}/**`, r => {
    const f = new URL(r.request().url()).pathname;
    if (f === '/') return r.fulfill({ contentType: 'text/html', body: PAGE });
    return r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(path.join(ROOT, f.startsWith('/blender/') ? '' : 'web', f), 'utf8') });
  });
  await p.goto(HOST + '/');
  const { title, text, fa } = PLAQUES.plaque_nard;
  if (!await p.evaluate(async fa => (await document.fonts.load("500 40px 'Noto Nastaliq Urdu'", fa)).length > 0, fa)) throw new Error('the Persian letters did not load');
  for (const name of names) {
    const { data, letters } = await p.evaluate(`(${draw})(${JSON.stringify({ name, title, text, fa })})`);
    fs.writeFileSync(path.join(OUT, `${name}.${ALL[name]}`), Buffer.from(data, 'base64'));
    // What the words picture says and how large (the letters' size as a share of the plate's width) travels with it, for
    // test/unit/nard.test.mjs.
    if (name === 'words') fs.writeFileSync(path.join(OUT, 'words.json'), JSON.stringify({ title, text, fa, letters }));
    console.log('drew', name);
  }
} finally { await b.close(); }
