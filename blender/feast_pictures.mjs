// The holiday tables' drawn surfaces (termeh cloths, book pages, enamel, khatam), as pictures for blender/build_feasts.py.
//   PLAYWRIGHT_CORE=<playwright-core> node blender/feast_pictures.mjs [name...]     writes blender/build/feasts/<name>.png
// Needs the internet once for the Nastaliq letters, the same Google font the site uses.
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), OUT = path.join(ROOT, 'blender/build/feasts');
const pw = createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const HOST = 'http://feasts.local', FONT = 'https://fonts.googleapis.com/css2?family=Noto+Nastaliq+Urdu:wght@500;700&display=swap';

// Hafez, ghazals 231 and 232 (the one with Yalda in it), and Ferdowsi's lines on the first Nowruz, as on ganjoor.net.
const VERSE = {
  g231: ['گفتم غم تو دارم گفتا غمت سر آید', 'گفتم که ماه من شو گفتا اگر بر آید', 'گفتم ز مهرورزان رسم وفا بیاموز', 'گفتا ز خوب‌رویان این کار کمتر آید',
    'گفتم که بر خیالت راه نظر ببندم', 'گفتا که شب‌رو است او از راه دیگر آید', 'گفتم که بوی زلفت گمراه عالمم کرد', 'گفتا اگر بدانی هم اوت رهبر آید',
    'گفتم خوشا هوایی کز باد صبح خیزد', 'گفتا خنک نسیمی کز کوی دلبر آید', 'گفتم که نوش لعلت ما را به آرزو کشت', 'گفتا تو بندگی کن کو بنده‌پرور آید',
    'گفتم دل رحیمت کی عزم صلح دارد', 'گفتا مگوی با کس تا وقت آن در آید', 'گفتم زمان عشرت دیدی که چون سر آمد', 'گفتا خموش حافظ کاین غصه هم سر آید'],
  g232: ['بر سر آنم که گر ز دست بر آید', 'دست به کاری زنم که غصه سر آید', 'خلوت دل نیست جای صحبت اضداد', 'دیو چو بیرون رود فرشته در آید',
    'صحبت حکام ظلمت شب یلداست', 'نور ز خورشید جوی بو که بر آید', 'بر در ارباب بی‌مروت دنیا', 'چند نشینی که خواجه کی به در آید',
    'ترک گدایی مکن که گنج بیابی', 'از نظر رهروی که در گذر آید', 'صالح و طالح متاع خویش نمودند', 'تا که قبول افتد و که در نظر آید',
    'بلبل عاشق تو عمر خواه که آخر', 'باغ شود سبز و شاخ گل به بر آید', 'غفلت حافظ در این سراچه عجب نیست', 'هر که به میخانه رفت بی‌خبر آید'],
  jamshid: ['به فر کیانی یکی تخت ساخت', 'چه مایه بدو گوهر اندر نشاخت', 'که چون خواستی دیو برداشتی', 'ز هامون به گردون برافراشتی',
    'چو خورشید تابان میان هوا', 'نشسته بر او شاه فرمانروا', 'جهان انجمن شد بر آن تخت او', 'شگفتی فرومانده از بخت او',
    'به جمشید بر گوهر افشاندند', 'مر آن روز را روز نو خواندند', 'سر سال نو هرمز فرودین', 'برآسوده از رنج روی زمین',
    'بزرگان به شادی بیاراستند', 'می و جام و رامشگران خواستند', 'چنین جشن فرخ از آن روزگار', 'به ما ماند از آن خسروان یادگار'],
};

function draw({ name, VERSE }) {
  const TAU = Math.PI * 2;
  let s = 7;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
  const PAL = {
    yalda: { ground: '#7c0d1b', deep: '#3f0610', cream: '#ead6a8', gold: '#c8953a', a: '#1f7d7c', b: '#1b2a55', c: '#c4452b', leaf: '#5c7f3a', pale: '#e7b9a0' },
    nowruz: { ground: '#17757f', deep: '#0b3b4a', cream: '#f0e3c0', gold: '#cf9f45', a: '#a51f2c', b: '#16264f', c: '#d9733a', leaf: '#6f9a45', pale: '#e8a9a0' },
  };

  function flower(g, x, y, r, n, petal, eye, ring) {
    g.fillStyle = petal;
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU; g.beginPath(); g.ellipse(x + Math.cos(a) * r * 0.58, y + Math.sin(a) * r * 0.58, r * 0.46, r * 0.3, a, 0, TAU); g.fill(); }
    if (ring) { g.strokeStyle = ring; g.lineWidth = Math.max(0.8, r * 0.09); for (let i = 0; i < n; i++) { const a = (i / n) * TAU; g.beginPath(); g.ellipse(x + Math.cos(a) * r * 0.58, y + Math.sin(a) * r * 0.58, r * 0.46, r * 0.3, a, 0, TAU); g.stroke(); } }
    g.fillStyle = eye; g.beginPath(); g.arc(x, y, r * 0.27, 0, TAU); g.fill();
  }
  const BOTEH = new Path2D('M0,1 C-0.82,1 -0.92,0.12 -0.38,-0.34 C-0.08,-0.6 0.02,-0.98 0.44,-1.08 C0.8,-1.14 0.86,-0.74 0.56,-0.7 C0.34,-0.66 0.42,-0.36 0.58,-0.04 C0.92,0.56 0.6,1 0,1 Z');
  function boteh(g, x, y, size, rot, flip, P, rich = true) {
    g.save(); g.translate(x, y); g.rotate(rot); g.scale(size * (flip ? -1 : 1), size);
    g.fillStyle = P.deep; g.fill(BOTEH);
    const ring = (k, c) => { g.save(); g.translate(0, 0.34 * (1 - k)); g.scale(k, k); g.fillStyle = c; g.fill(BOTEH); g.restore(); };
    ring(0.93, P.gold); ring(0.84, P.b);
    if (rich) {
      // Beads between the outer rims.
      g.fillStyle = P.cream;
      for (let i = 0; i < 20; i++) { const a = (i / 20) * TAU; g.beginPath(); g.arc(Math.cos(a) * 0.6, 0.36 + Math.sin(a) * 0.55, 0.032, 0, TAU); if (Math.sin(a) > -0.6) g.fill(); }
    }
    ring(0.68, P.cream); ring(0.6, P.c);
    if (rich) {
      g.strokeStyle = P.gold; g.lineWidth = 0.045; g.beginPath(); g.moveTo(0.02, 0.82); g.bezierCurveTo(-0.28, 0.3, -0.05, -0.15, 0.26, -0.52); g.stroke();
      g.fillStyle = P.leaf;
      for (const [u, v, r] of [[-0.24, 0.62, 2.4], [0.2, 0.58, 0.6], [-0.2, 0.18, 2.6], [0.2, 0.1, 0.4], [0.06, -0.22, 2.8]]) { g.beginPath(); g.ellipse(u, v, 0.11, 0.05, r, 0, TAU); g.fill(); }
      flower(g, 0, 0.42, 0.26, 7, P.cream, P.b); flower(g, 0.04, 0.02, 0.13, 6, P.pale, P.b); flower(g, 0.42, -0.86, 0.12, 5, P.cream, P.c);
    } else flower(g, 0, 0.4, 0.28, 6, P.cream, P.b);
    g.restore();
  }
  function sprig(g, x, y, r, a, P, n = 5) {
    // A curled stem with leaves along it and a bud at its end.
    g.strokeStyle = P.gold; g.lineWidth = Math.max(0.9, r * 0.07); g.beginPath();
    const at = t => { const k = r * (1 - 0.62 * t), b = a + t * 4.2; return [x + Math.cos(b) * k, y + Math.sin(b) * k]; };
    for (let i = 0; i <= 16; i++) { const [px, py] = at(i / 16); i ? g.lineTo(px, py) : g.moveTo(px, py); }
    g.stroke();
    for (let i = 1; i < n; i++) { const [px, py] = at(i / n), b = a + (i / n) * 4.2; g.fillStyle = i % 2 ? P.leaf : P.a; g.beginPath(); g.ellipse(px + Math.cos(b) * r * 0.13, py + Math.sin(b) * r * 0.13, r * 0.19, r * 0.075, b + 0.7, 0, TAU); g.fill(); }
    const [ex, ey] = at(1); flower(g, ex, ey, r * 0.27, 5, P.pale, P.c);
  }
  const field = (g, w, h, step, P, seed = 0) => {
    // A full weave of small things: scrolls, little boteh leaning alternately, flowers.
    // Under them a damask of curled leaves, tone on tone.
    g.save(); g.globalAlpha = 0.5; g.fillStyle = P.deep;
    for (let y = 0, r = 0; y < h + step; y += step * 0.43, r++) for (let x = (r % 2) * step * 0.25; x < w + step; x += step * 0.5) for (const a of [0.6, 2.5, 4.4]) { g.beginPath(); g.ellipse(x + Math.cos(a) * step * 0.13, y + Math.sin(a) * step * 0.13, step * 0.115, step * 0.04, a + 0.5, 0, TAU); g.fill(); }
    g.restore();
    let row = 0;
    for (let y = -step * 0.2; y < h + step; y += step * 0.86, row++) for (let x = (row % 2) * step * 0.5 - step * 0.1, col = 0; x < w + step; x += step, col++) {
      const k = (row * 2 + col * 3 + seed) % 4;
      if (k === 0) boteh(g, x, y, step * 0.36, row % 2 ? 0.35 : -0.35, row % 2, P, false);
      else if (k === 2) flower(g, x, y, step * 0.27, 8, col % 2 ? P.cream : P.pale, P.b, P.deep);
      else sprig(g, x, y, step * 0.36, rnd() * TAU, P);
      g.fillStyle = P.gold;
      for (const [u, v] of [[0.5, 0], [0.25, 0.43], [0.75, 0.43]]) { g.beginPath(); g.arc(x + u * step, y + v * step, step * 0.035, 0, TAU); g.fill(); }
    }
  };
  const lobes = (R, n, depth, sy) => { const p = new Path2D(); for (let i = 0; i <= 480; i++) { const a = (i / 480) * TAU, c = Math.abs(Math.sin((a * n) / 2)), r = R * (1 - depth + depth * c ** 0.7); const x = Math.sin(a) * r, y = Math.cos(a) * r * sy; i ? p.lineTo(x, y) : p.moveTo(x, y); } p.closePath(); return p; };

  function termeh(P) {
    // One quarter, the cloth's middle at the top left; from row 1572 the quilt's hem.
    const W = 1024, H = 1560, [c, g] = canvas(W, 1792);
    g.fillStyle = P.ground; g.fillRect(0, 0, W, 1792);
    const edge = 26, main = 128, guard = 16, small = 44, B = edge + 10 + main + guard + small + 8, FW = W - B, FH = H - B;
    g.save(); g.beginPath(); g.rect(0, 0, FW, FH); g.clip();
    field(g, FW, FH, 45, P);
    // The corner: a big scalloped quarter with a great boteh leaning to the middle.
    for (const [R, col] of [[430, P.gold], [420, P.deep], [410, P.cream], [398, P.b]]) { g.save(); g.translate(FW, FH); g.fillStyle = col; g.fill(lobes(R, 16, 0.1, 1.12)); g.restore(); }
    g.save(); g.translate(FW, FH); g.clip(lobes(392, 16, 0.1, 1.12)); g.translate(-FW, -FH);
    g.globalAlpha = 0.95; g.save(); g.translate(FW - 440, FH - 480); field(g, 460, 500, 42, { ...P, deep: P.b, b: P.ground }, 1); g.restore(); g.globalAlpha = 1;
    boteh(g, FW - 150, FH - 168, 128, -0.66, true, P);
    g.restore();
    // The middle medallion, nested, with a pendant above it.
    for (const [R, col] of [[470, P.gold], [459, P.deep], [446, P.cream], [420, P.gold], [414, P.a]]) { g.fillStyle = col; g.fill(lobes(R, 16, 0.12, 1.3)); }
    g.fillStyle = P.b;
    for (let i = 0; i < 64; i++) { const a = (i / 64) * TAU; g.beginPath(); g.arc(Math.sin(a) * 419, Math.cos(a) * 419 * 1.3, 4, 0, TAU); g.fill(); }
    g.save(); g.clip(lobes(408, 16, 0.12, 1.3)); field(g, 420, 540, 43, { ...P, deep: P.b, a: P.ground }, 2); g.restore();
    for (const [R, col] of [[214, P.gold], [206, P.cream], [192, P.ground], [120, P.gold], [114, P.b]]) { g.fillStyle = col; g.fill(lobes(R, 12, 0.14, 1.25)); }
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU + Math.PI / 12; flower(g, Math.sin(a) * 152, Math.cos(a) * 190, 24, 8, P.cream, P.c, P.deep); }
    flower(g, 0, 0, 104, 16, P.cream, P.c, P.gold); flower(g, 0, 0, 56, 12, P.gold, P.b, P.deep);
    for (const [R, col] of [[104, P.gold], [96, P.cream], [84, P.b]]) { g.save(); g.translate(0, 700); g.fillStyle = col; g.fill(lobes(R, 10, 0.16, 1.3)); g.restore(); }
    flower(g, 0, 700, 60, 10, P.cream, P.c, P.gold);
    g.restore();
    // The borders, from the field out: a thin line, a flowered stripe, a beaded guard, the great band of boteh, a gold galloon.
    const band = (side) => {
      const L = side ? W : H, F = side ? FW : FH;       // the bottom band runs along x, the right band along y
      g.save();
      if (side) { g.translate(0, H); g.scale(1, -1); } else { g.translate(W, 0); g.transform(0, 1, -1, 0, 0, 0); }
      // Now x runs along the border, y in from the cloth's edge.
      g.beginPath(); g.moveTo(0, 0); g.lineTo(L, 0); g.lineTo(L - B, B); g.lineTo(0, B); g.closePath(); g.clip();
      let y = 0;
      const fill = (h, col) => { g.fillStyle = col; g.fillRect(0, y, L, h + 0.5); y += h; };
      fill(edge, P.gold);
      g.strokeStyle = P.deep; g.lineWidth = 1.6; g.globalAlpha = 0.55;
      for (let x = 0; x < L; x += 9) { g.beginPath(); g.moveTo(x, 3); g.lineTo(x + 9, edge - 3); g.moveTo(x + 9, 3); g.lineTo(x, edge - 3); g.stroke(); }
      g.globalAlpha = 1; fill(10, P.deep);
      const y0 = y; fill(main, P.cream);
      const pitch = F / Math.round(F / 118);
      for (let x = pitch / 2, i = 0; x < L; x += pitch, i++) {
        // Boteh head to tail, a sprig and flowers between.
        const up = i % 2;
        boteh(g, x, y0 + main / 2, main * 0.4, up ? Math.PI : 0, false, { ...P, deep: P.b, b: up ? P.a : P.ground }, true);
        flower(g, x + pitch / 2, y0 + main * 0.24, 13, 7, P.c, P.gold, P.b); flower(g, x + pitch / 2, y0 + main * 0.76, 13, 7, P.a, P.gold, P.b);
        sprig(g, x + pitch / 2, y0 + main / 2, 21, up ? 0.5 : 3.4, P, 5);
      }
      const y1 = y; fill(guard, P.deep);
      g.fillStyle = P.gold; for (let x = 7; x < L; x += 14) { g.beginPath(); g.arc(x, y1 + guard / 2, 3.6, 0, TAU); g.fill(); }
      const y2 = y; fill(small, P.a);
      const q = F / Math.round(F / 46);
      for (let x = q / 2, i = 0; x < L; x += q, i++) { flower(g, x, y2 + small / 2, 15, 8, i % 2 ? P.cream : P.pale, P.b, P.deep); g.strokeStyle = P.gold; g.lineWidth = 2; g.beginPath(); g.moveTo(x + 13, y2 + small / 2); g.quadraticCurveTo(x + q / 2, y2 + (i % 2 ? 6 : small - 6), x + q - 13, y2 + small / 2); g.stroke(); }
      fill(8, P.gold);
      g.restore();
    };
    band(false); band(true);
    // The corner's block.
    g.fillStyle = P.b; g.fillRect(W - edge - 10 - main, H - edge - 10 - main, main, main);
    g.strokeStyle = P.gold; g.lineWidth = 5; g.strokeRect(W - edge - 8 - main, H - edge - 8 - main, main - 5, main - 5);
    flower(g, W - edge - 10 - main / 2, H - edge - 10 - main / 2, 58, 12, P.cream, P.c, P.gold); flower(g, W - edge - 10 - main / 2, H - edge - 10 - main / 2, 30, 8, P.a, P.gold, P.b);
    // The weave: a fine twill.
    g.globalAlpha = 0.07; g.strokeStyle = '#000'; g.lineWidth = 1;
    for (let k = -H; k < W; k += 4) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k + H, H); g.stroke(); }
    g.globalAlpha = 1;
    // The quilt's hem: printed cotton stitched in diamonds, bound in gold.
    g.save(); g.translate(0, 1572); g.beginPath(); g.rect(0, -12, W, 232); g.clip();
    const Q = { ...P, ground: P.deep };
    g.fillStyle = P.ground; g.fillRect(0, -12, W, 232);
    const d = W / 9;
    for (let i = 0; i <= 9; i++) for (let j = 0; j < 4; j++) {
      const x = i * d + (j % 2 ? d / 2 : 0), yy = 26 + j * 52;
      // Each puff catches the light on its middle.
      const sh = g.createRadialGradient(x, yy - 6, 4, x, yy, d * 0.52); sh.addColorStop(0, 'rgba(255,190,150,0.20)'); sh.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = sh; g.beginPath(); g.moveTo(x, yy - 52); g.lineTo(x + d / 2, yy); g.lineTo(x, yy + 52); g.lineTo(x - d / 2, yy); g.closePath(); g.fill();
      flower(g, x, yy, 17, 8, P.cream, P.c, Q.ground);
      for (const a of [0.8, 2.34, 3.94, 5.48]) { g.fillStyle = P.leaf; g.beginPath(); g.ellipse(x + Math.cos(a) * 25, yy + Math.sin(a) * 22, 9, 3.6, a, 0, TAU); g.fill(); }
    }
    g.lineWidth = 3.4; g.strokeStyle = 'rgba(30,2,8,0.8)';
    for (let k = -4; k <= 13; k++) for (const way of [1, -1]) { g.beginPath(); g.moveTo(k * d, -26); g.lineTo(k * d + way * (d / 2) * 4.7, 219); g.stroke(); }
    g.fillStyle = P.b; g.fillRect(0, 184, W, 36); g.fillStyle = P.gold; g.fillRect(0, 180, W, 5); g.fillRect(0, 210, W, 10);
    for (let i = 0; i < 18; i++) flower(g, (i + 0.5) * (W / 18), 197, 11, 7, i % 2 ? P.cream : P.pale, P.c);
    // Above the hem: plain ground, out of sight under the termeh.
    g.fillStyle = P.ground; g.fillRect(0, -12, W, 17);
    g.restore();
    return c;
  }

  const nas = (g, text, x, y, px, w = 500) => { g.font = `${w} ${px}px 'Noto Nastaliq Urdu'`; g.direction = 'rtl'; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillText(text, x, y); };
  // Fitted: the longest line sets the letters' size for the whole page.
  const fit = (g, lines, max, px) => { g.font = `500 ${px}px 'Noto Nastaliq Urdu'`; const w = Math.max(...lines.map(t => g.measureText(t).width)); return Math.min(px, px * max / w); };

  function heading(g, x, y, w, h, text, P) {
    // An illuminated head: lapis and gold, a cartouche with the title.
    g.save(); g.fillStyle = P.lapis; g.fillRect(x, y, w, h); g.beginPath(); g.rect(x, y, w, h); g.clip();
    for (let i = -1; i < 9; i++) for (const s2 of [0, 1]) { const cx = x + (i + 0.5 * s2) * (w / 7), cy = y + (s2 ? h * 0.18 : h * 0.84); g.strokeStyle = P.gold; g.lineWidth = 2; g.beginPath(); g.arc(cx, cy, h * 0.16, 0, TAU * 0.8); g.stroke(); flower(g, cx, cy, h * 0.1, 6, i % 2 ? '#e9a7a0' : '#f3e6c4', P.red); }
    g.restore();
    const cx = x + w / 2, cy = y + h / 2, a = w * 0.3, b = h * 0.34;
    const cart = k => { g.beginPath(); g.moveTo(cx - a * k - b * 0.8, cy); g.quadraticCurveTo(cx - a * k - b * 0.2, cy - b * 0.25, cx - a * k, cy - b * k); g.lineTo(cx + a * k, cy - b * k); g.quadraticCurveTo(cx + a * k + b * 0.2, cy - b * 0.25, cx + a * k + b * 0.8, cy); g.quadraticCurveTo(cx + a * k + b * 0.2, cy + b * 0.25, cx + a * k, cy + b * k); g.lineTo(cx - a * k, cy + b * k); g.quadraticCurveTo(cx - a * k - b * 0.2, cy + b * 0.25, cx - a * k - b * 0.8, cy); g.closePath(); };
    cart(1.08); g.fillStyle = P.red; g.fill(); cart(1); g.fillStyle = P.gold; g.fill(); cart(0.9); g.fillStyle = '#f6ecd0'; g.fill();
    g.fillStyle = P.ink; nas(g, text, cx, cy + h * 0.13, h * 0.29, 700);
    g.strokeStyle = P.gold; g.lineWidth = 5; g.strokeRect(x, y, w, h);
  }

  function pages(right, left, title, title2) {
    // An open spread, right page first. 16 half lines a page, in pairs: the first half on the right.
    const W = 1840, H = 1300, [c, g] = canvas(W, H);
    const P = { paper: '#f0e4c6', ink: '#1d130c', gold: '#c2902f', lapis: '#1c3a86', red: '#9d1f22' };
    g.fillStyle = P.paper; g.fillRect(0, 0, W, H);
    // Age: a warmer edge, a faint mottle.
    for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(150,105,45,${0.02 + rnd() * 0.025})`; g.beginPath(); g.arc(rnd() * W, rnd() * H, 20 + rnd() * 90, 0, TAU); g.fill(); }
    for (const [page, lines, head] of [[1, right, title], [0, left, title2]]) {
      const x0 = page * W / 2, m = 48, x = x0 + (page ? m * 1.1 : m), w = W / 2 - m * 2.1, y = 46, h = H - 92;
      for (const [d, col, lw] of [[0, P.lapis, 5], [7, P.gold, 7], [14, P.red, 2.5]]) { g.strokeStyle = col; g.lineWidth = lw; g.strokeRect(x + d, y + d, w - 2 * d, h - 2 * d); }
      const ix = x + 22, iw = w - 44, hh = page ? 190 : 112;
      heading(g, ix, y + 22, iw, hh, head, P);
      const top = y + 22 + hh, area = y + h - 20 - top, step = area / (lines.length / 2), col = iw / 2, px = fit(g, lines, col - 26, 60);
      g.fillStyle = P.ink;
      for (let i = 0; i < lines.length; i++) nas(g, lines[i], ix + iw * (i % 2 ? 0.25 : 0.75), top + step * (Math.floor(i / 2) + 0.5) + px * 0.36, px);
      g.strokeStyle = P.gold; g.lineWidth = 2;
      g.beginPath(); g.moveTo(ix + iw / 2, top + 10); g.lineTo(ix + iw / 2, y + h - 26); g.stroke();
      for (let i = 0; i < lines.length / 2; i++) flower(g, ix + iw / 2, top + step * (i + 0.5), 9, 8, P.gold, P.red);
    }
    const gut = g.createLinearGradient(W / 2 - 90, 0, W / 2 + 90, 0);
    gut.addColorStop(0, 'rgba(70,40,15,0)'); gut.addColorStop(0.5, 'rgba(60,34,12,0.55)'); gut.addColorStop(1, 'rgba(70,40,15,0)');
    g.fillStyle = gut; g.fillRect(W / 2 - 90, 0, 180, H);
    return c;
  }

  // Isfahan enamel (minakari): one repeat round a bowl, its rim at the top. White ground lines, blues, small red flowers.
  function enamel() {
    const S = 640, [c, g] = canvas(S, S), P = { blue: '#123f96', deep: '#0a2360', sky: '#2f93c4', white: '#f2efe2', gold: '#cf9e3e', red: '#b3252b', leaf: '#4f8b57' };
    g.fillStyle = P.blue; g.fillRect(0, 0, S, S);
    const wrap = f => { for (const dx of [-S, 0, S]) { g.save(); g.translate(dx, 0); f(); g.restore(); } };
    // Rim: gold, white, a scalloped sky border.
    g.fillStyle = P.gold; g.fillRect(0, 0, S, 26); g.fillStyle = P.white; g.fillRect(0, 26, S, 10); g.fillStyle = P.sky; g.fillRect(0, 36, S, 58);
    for (let i = 0; i < 8; i++) { const x = (i + 0.5) * S / 8; g.fillStyle = P.white; g.beginPath(); g.arc(x, 94, 38, Math.PI, 0); g.fill(); g.fillStyle = P.deep; g.beginPath(); g.arc(x, 94, 29, Math.PI, 0); g.fill(); flower(g, x, 82, 15, 6, P.white, P.red); }
    g.fillStyle = P.gold; g.fillRect(0, 92, S, 9);
    g.fillStyle = P.sky;
    for (let y = 118, r = 0; y < 540; y += 26, r++) for (let i = 0; i < 24; i++) { g.beginPath(); g.arc((i + (r % 2) / 2) * S / 24, y, 3, 0, TAU); g.fill(); }
    // The body: a pointed medallion with a flower, scrolls and birds' wings of leaves round it.
    wrap(() => {
      for (const [k, col] of [[1, P.gold], [0.95, P.white], [0.88, P.sky], [0.8, P.white], [0.75, P.deep]]) {
        g.fillStyle = col; g.beginPath(); g.moveTo(S / 2, 330 - 200 * k);
        for (const [sx, sy] of [[1, -1], [1, 1], [-1, 1], [-1, -1]]) { const x1 = S / 2 + sx * 150 * k, y1 = 330; if (sx * sy < 0) g.bezierCurveTo(S / 2 + sx * 40 * k, 330 + sy * 120 * k, S / 2 + sx * 130 * k, 330 + sy * 110 * k, x1, y1); else g.bezierCurveTo(S / 2 + sx * 130 * k, 330 + sy * 110 * k, S / 2 + sx * 40 * k, 330 + sy * 120 * k, S / 2, 330 + sy * 200 * k); }
        g.closePath(); g.fill();
      }
      flower(g, S / 2, 330, 92, 12, P.white, P.red, P.sky); flower(g, S / 2, 330, 48, 8, P.red, P.gold, P.white);
      for (const [dx, dy] of [[0, -118], [0, 118], [98, 0], [-98, 0]]) flower(g, S / 2 + dx, 330 + dy, 20, 6, P.sky, P.gold, P.white);
    });
    wrap(() => {
      for (const sy of [-1, 1]) for (const sx of [-1, 1]) {
        g.strokeStyle = P.white; g.lineWidth = 6; g.beginPath(); g.moveTo(0, 330 + sy * 30); g.bezierCurveTo(sx * 50, 330 + sy * 70, sx * 130, 330 + sy * 90, sx * 90, 330 + sy * 160); g.bezierCurveTo(sx * 60, 330 + sy * 205, sx * 20, 330 + sy * 170, sx * 40, 330 + sy * 140); g.stroke();
        for (const [u, v, a] of [[60, 62, 0.8], [106, 96, 1.4], [96, 160, 2.4], [40, 190, 3.2]]) { g.fillStyle = u > 90 ? P.sky : P.leaf; g.beginPath(); g.ellipse(sx * u, 330 + sy * v, 24, 9, sx * sy * a, 0, TAU); g.fill(); }
        flower(g, sx * 42, 330 + sy * 138, 22, 7, P.white, P.red);
      }
      flower(g, 0, 330, 44, 10, P.white, P.gold, P.red); flower(g, 0, 330, 20, 6, P.red, P.gold);
    });
    // The foot: bands.
    let y = 548; for (const [h, col] of [[8, P.gold], [30, P.sky], [6, P.white], [28, P.deep], [20, P.gold]]) { g.fillStyle = col; g.fillRect(0, y, S, h); y += h; }
    for (let i = 0; i < 16; i++) { g.fillStyle = P.white; g.beginPath(); g.arc((i + 0.5) * S / 16, 571, 8, 0, TAU); g.fill(); }
    return c;
  }

  // Gol-e sorkh, the red rose china every Persian home has: one repeat round a pot, its rim at the top.
  function roses() {
    const S = 640, [c, g] = canvas(S, S), white = '#f4efe6', gold = '#c8963c';
    g.fillStyle = white; g.fillRect(0, 0, S, S);
    const wrap = f => { for (const dx of [-S, 0, S]) { g.save(); g.translate(dx, 0); f(); g.restore(); } };
    const rose = (x, y, r) => {
      for (const [a, k] of [[0.5, 1.25], [2.5, 1.3], [4.3, 1.2], [5.6, 1.15]]) { g.fillStyle = '#3f7a45'; g.beginPath(); g.ellipse(x + Math.cos(a) * r * k, y + Math.sin(a) * r * k, r * 0.52, r * 0.22, a, 0, TAU); g.fill(); g.strokeStyle = '#24522c'; g.lineWidth = r * 0.04; g.beginPath(); g.moveTo(x + Math.cos(a) * r * 0.8, y + Math.sin(a) * r * 0.8); g.lineTo(x + Math.cos(a) * r * (k + 0.45), y + Math.sin(a) * r * (k + 0.45)); g.stroke(); }
      for (const [n, k, q, col] of [[7, 0.62, 0.5, '#8f1220'], [6, 0.45, 0.42, '#b81f30'], [5, 0.27, 0.32, '#d2404a'], [3, 0.12, 0.2, '#8f1220']]) for (let i = 0; i < n; i++) { const a = (i / n) * TAU + k * 4; g.fillStyle = col; g.beginPath(); g.ellipse(x + Math.cos(a) * r * k, y + Math.sin(a) * r * k, r * q, r * q * 0.78, a + 1.57, 0, TAU); g.fill(); g.strokeStyle = 'rgba(255,190,190,0.45)'; g.lineWidth = r * 0.035; g.beginPath(); g.ellipse(x + Math.cos(a) * r * k, y + Math.sin(a) * r * k, r * q * 0.9, r * q * 0.68, a + 1.57, -0.9, 0.9); g.stroke(); }
    };
    wrap(() => { rose(S / 2, 330, 118); for (const [x, y, r] of [[90, 210, 36], [S - 90, 450, 36], [S - 84, 190, 26], [84, 470, 26]]) rose(x, y, r); });
    wrap(() => { g.strokeStyle = '#3f7a45'; g.lineWidth = 6; for (const s2 of [1, -1]) { g.beginPath(); g.moveTo(S / 2 + s2 * 140, 330 + s2 * 40); g.bezierCurveTo(S / 2 + s2 * 200, 330 + s2 * 90, S / 2 + s2 * 210, 330 - s2 * 20, S / 2 + s2 * 320, 330); g.stroke(); } });
    g.fillStyle = '#a01c2a'; g.fillRect(0, 0, S, 58); g.fillStyle = gold; g.fillRect(0, 0, S, 16); g.fillRect(0, 58, S, 9);
    for (let i = 0; i < 12; i++) flower(g, (i + 0.5) * S / 12, 37, 13, 6, white, gold);
    g.fillStyle = gold; g.fillRect(0, 590, S, 9); g.fillStyle = '#a01c2a'; g.fillRect(0, 599, S, 41);
    return c;
  }

  if (name === 'roses') return roses();
  if (name === 'termeh_yalda') return termeh(PAL.yalda);
  if (name === 'termeh_nowruz') return termeh(PAL.nowruz);
  if (name === 'hafez') return pages(VERSE.g231, VERSE.g232, 'دیوان حافظ', 'غزلیات');
  if (name === 'shahnameh') return pages(VERSE.jamshid.slice(0, 8), VERSE.jamshid.slice(8), 'شاهنامه', 'نوروز جمشید');
  if (name === 'enamel') return enamel();
  if (name === 'khatam') { const [c, g] = canvas(1200, 100); g.scale(10, 10); window.strip(g, 120, 10); return c; }
  throw new Error(name);
}

const ALL = ['termeh_yalda', 'termeh_nowruz', 'hafez', 'shahnameh', 'enamel', 'roses', 'khatam'];
const names = process.argv.slice(2).length ? process.argv.slice(2) : ALL;
fs.mkdirSync(OUT, { recursive: true });
const b = await pw.chromium.launch({ channel: 'chrome', args: ['--mute-audio'] });
try {
  const p = await b.newPage();
  await p.route(`${HOST}/**`, r => { const f = new URL(r.request().url()).pathname; return f === '/' ? r.fulfill({ contentType: 'text/html', body: `<link rel="stylesheet" href="${FONT}"><body>` }) : r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(path.join(ROOT, 'web', f), 'utf8') }); });
  await p.goto(HOST + '/');
  const letters = await p.evaluate(async () => { window.strip = (await import('/src/khatam.js')).strip; for (const w of [500, 700]) await document.fonts.load(`${w} 40px 'Noto Nastaliq Urdu'`, 'دیوان حافظ'); return document.fonts.check("500 40px 'Noto Nastaliq Urdu'", 'دیوان'); });
  if (!letters) throw new Error('the Nastaliq letters did not load');
  for (const name of names) {
    const url = await p.evaluate(`(${draw})(${JSON.stringify({ name, VERSE })}).toDataURL('image/png')`);
    fs.writeFileSync(path.join(OUT, `${name}.png`), Buffer.from(url.split(',')[1], 'base64'));
    console.log('drew', name);
  }
} finally { await b.close(); }
