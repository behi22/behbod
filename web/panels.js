// The loft's other screens and prints, each a canvas: the boards, frames, labels and little displays around the world.
import { drawGirih, drawPoster, drawProject, vanTime, seeded } from './room2.js';
import { holidayAt, nextHoliday, dayWords } from './src/pure/calendar.js';
import { BUILDING } from './src/about.js';
import { drawSheet } from './src/sheetdraw.js';

const MONO = "'JetBrains Mono', ui-monospace, Consolas, monospace";
const PROJECTS = {
  'meet-bex': ['a voice AI host you just talk to', 'voice'],
  'profile-art': ['my GitHub profile, redrawn every hour', 'grid'],
  'aic-voice-microsite': ['a voice agent for restaurants, shown off', 'voice'],
  'visitor-classifier': ['reads a site, sorts its visitors by interest', 'grid'],
  behbod: ['this home, built from scratch', 'grid'],
};

function text(g, s, x, y, px, col, weight = 400, font = MONO, align = 'left') {
  g.font = `${weight} ${px}px ${font}`; g.fillStyle = col; g.textAlign = align; g.fillText(s, x, y);
}

// A woven kilim, 1 px to a millimetre: a madder field with three stepped medallions, an indigo border of zigzags, an
// ochre guard stripe, rows that shift a little in shade like hand-dyed wool, and a fringe along the bottom.
function drawKilim(g, c) {
  const W = c.width, H = c.height, F = 46, r = seeded(31);
  const RED = [142, 43, 32], INDIGO = [35, 48, 79], IVORY = [233, 223, 201], OCHRE = [196, 138, 44], BROWN = [52, 30, 22], TEAL = [47, 107, 102];
  const rgb = (k, v = 1) => `rgb(${k.map(x => Math.round(Math.min(255, x * v))).join(',')})`;
  g.clearRect(0, 0, W, H);
  const B = H - F;
  // The field, a weft row at a time, each row a touch lighter or darker.
  for (let y = 0; y < B; y += 5) { g.fillStyle = rgb(RED, 0.92 + r() * 0.14 + (Math.floor(y / 180) % 2) * 0.04); g.fillRect(0, y, W, 5); }
  const box = (x, y, w, h, k, v = 1) => { g.fillStyle = rgb(k, v); g.fillRect(x, y, w, h); };
  // Border: indigo with ivory zigzags, then an ochre stripe with small brown squares.
  const BW = 70;
  for (const [x, y, w, h] of [[0, 0, W, BW], [0, B - BW, W, BW], [0, 0, BW, B], [W - BW, 0, BW, B]]) box(x, y, w, h, INDIGO);
  g.fillStyle = rgb(IVORY);
  const zig = (x0, y0, len, horiz) => {
    g.beginPath();
    for (let t = 0; t <= len; t += 40) {
      const a = (t / 40) % 2 ? 18 : -18;
      if (horiz) g.lineTo(x0 + t, y0 + a); else g.lineTo(x0 + a, y0 + t);
    }
    g.lineWidth = 9; g.strokeStyle = rgb(IVORY); g.stroke();
  };
  zig(BW, BW / 2, W - 2 * BW, true); zig(BW, B - BW / 2, W - 2 * BW, true); zig(BW / 2, BW, B - 2 * BW, false); zig(W - BW / 2, BW, B - 2 * BW, false);
  const GW = 18, gx = BW, gy = BW;
  for (const [x, y, w, h] of [[gx, gy, W - 2 * gx, GW], [gx, B - gy - GW, W - 2 * gx, GW], [gx, gy, GW, B - 2 * gy], [W - gx - GW, gy, GW, B - 2 * gy]]) box(x, y, w, h, OCHRE);
  for (let x = gx + 10; x < W - gx - 10; x += 34) { box(x, gy + 5, 8, 8, BROWN); box(x, B - gy - GW + 5, 8, 8, BROWN); }
  for (let y = gy + 10; y < B - gy - 10; y += 34) { box(gx + 5, y, 8, 8, BROWN); box(W - gx - GW + 5, y, 8, 8, BROWN); }
  // Three stepped medallions: diamonds inside diamonds, a weft row at a time, so the edges step like real weaving.
  const cy = B / 2, step = 20, rings = [[300, INDIGO], [250, IVORY], [210, OCHRE], [165, INDIGO], [120, IVORY], [80, TEAL], [40, IVORY]];
  for (const cx of [W * 0.25, W * 0.5, W * 0.75]) {
    const scale = cx === W * 0.5 ? 1 : 0.86;
    for (const [R0, col] of rings) {
      const R = Math.round(R0 * scale / step) * step;
      for (let y = -R; y < R; y += step) {
        const hw = (R - Math.abs(y + step / 2)) * 0.72;
        if (hw > 0) box(cx - hw, cy + y, hw * 2, step, col, 0.95 + r() * 0.1);
      }
    }
    box(cx - 5, cy - 26, 10, 52, BROWN); box(cx - 26, cy - 5, 52, 10, BROWN);
  }
  // Small hooked motifs in the field between the medallions, top and bottom.
  for (const fx of [W * 0.375, W * 0.625]) for (const fy of [B * 0.27, B * 0.73]) {
    for (let k = -2; k <= 2; k++) box(fx - 6 + k * 22, fy - 6, 12, 12, k % 2 ? IVORY : OCHRE);
    box(fx - 2, fy - 34, 4, 68, BROWN);
  }
  // Wool: fine speckle and the faint lines of the warp.
  for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '255,245,230' : '20,10,6'},${0.03 + r() * 0.05})`; g.fillRect(r() * W, r() * B, 2 + r() * 3, 1 + r() * 2); }
  g.fillStyle = 'rgba(0,0,0,0.035)';
  for (let x = 0; x < W; x += 6) g.fillRect(x, 0, 1, B);
  // The fringe: knotted warp ends hanging below.
  for (let x = 8; x < W - 6; x += 7) {
    const len = F * (0.72 + r() * 0.26), w = (r() - 0.5) * 4;
    g.strokeStyle = rgb(IVORY, 0.86 + r() * 0.12); g.lineWidth = 2.4;
    g.beginPath(); g.moveTo(x, B - 2); g.quadraticCurveTo(x + w, B + len / 2, x + w * 1.6, B + len); g.stroke();
  }
  for (let x = 14; x < W - 10; x += 28) box(x - 6, B - 4, 12, 7, IVORY, 0.82);
}

// A small framed photo on the studio shelf: the North Shore mountains over the water at dusk, in a white mat.
function drawShelfPhoto(g, c) {
  const W = c.width, H = c.height, m = 26, r = seeded(9);
  g.fillStyle = '#f1eee8'; g.fillRect(0, 0, W, H);
  const x0 = m, y0 = m, w = W - 2 * m, h = H - 2 * m;
  const sky = g.createLinearGradient(0, y0, 0, y0 + h * 0.62);
  sky.addColorStop(0, '#3b3a66'); sky.addColorStop(0.55, '#c86a5a'); sky.addColorStop(1, '#f2b46a');
  g.fillStyle = sky; g.fillRect(x0, y0, w, h * 0.62);
  g.fillStyle = '#2c2f45';
  g.beginPath(); g.moveTo(x0, y0 + h * 0.58);
  for (let i = 0; i <= 12; i++) g.lineTo(x0 + (w * i) / 12, y0 + h * (0.44 + 0.12 * Math.abs(Math.sin(i * 1.3 + 0.4)) + r() * 0.03));
  g.lineTo(x0 + w, y0 + h * 0.62); g.lineTo(x0, y0 + h * 0.62); g.fill();
  const sea = g.createLinearGradient(0, y0 + h * 0.62, 0, y0 + h);
  sea.addColorStop(0, '#d9946a'); sea.addColorStop(0.3, '#55607e'); sea.addColorStop(1, '#232a3e');
  g.fillStyle = sea; g.fillRect(x0, y0 + h * 0.62, w, h * 0.38);
  g.fillStyle = 'rgba(255,220,170,0.55)';
  for (let i = 0; i < 14; i++) g.fillRect(x0 + w * 0.42 + (r() - 0.5) * 40, y0 + h * (0.64 + i * 0.02), 20 + r() * 30, 2);
  g.fillStyle = '#1d2133';
  g.beginPath(); g.moveTo(x0 + w * 0.7, y0 + h * 0.76); g.lineTo(x0 + w * 0.7, y0 + h * 0.66); g.lineTo(x0 + w * 0.76, y0 + h * 0.75); g.fill();
}

// A tribute poster to Claude: a hand-drawn spark over the house's own floor plan, as if it lit the idea up.
function drawClaude(g, c) {
  const W = c.width, H = c.height, cx = W / 2, cy = H * 0.37, r = seeded(22);
  const bg = g.createRadialGradient(cx, cy, 10, cx, cy, H * 0.75);
  bg.addColorStop(0, '#3a2219'); bg.addColorStop(0.45, '#1d1512'); bg.addColorStop(1, '#100c0b');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  // The plan: the house in thin lines, the studio, the stairs, the piano's round dais.
  g.save();
  g.translate(cx, cy); g.rotate(-0.08);
  g.strokeStyle = 'rgba(240, 226, 210, 0.14)'; g.lineWidth = 1.5;
  const u = W / 26;
  g.strokeRect(-11 * u, -7.5 * u, 22 * u, 15 * u);
  g.beginPath();
  g.moveTo(-11 * u, -1 * u); g.lineTo(-4 * u, -1 * u); g.lineTo(-4 * u, -7.5 * u);
  g.moveTo(4 * u, 7.5 * u); g.lineTo(4 * u, 2 * u); g.lineTo(11 * u, 2 * u);
  for (let k = 0; k < 9; k++) { g.moveTo(-10.6 * u, (1 + k * 0.7) * u); g.lineTo(-8.8 * u, (1 + k * 0.7) * u); }
  g.stroke();
  g.beginPath(); g.arc(6.5 * u, -4 * u, 2.2 * u, 0, Math.PI * 2); g.stroke();
  g.setLineDash([4, 6]); g.beginPath(); g.moveTo(-8 * u, 5 * u); g.bezierCurveTo(-3 * u, 3 * u, 0, 6 * u, 5 * u, 4 * u); g.stroke();
  g.restore();
  // Little points of light drifting out of the spark.
  for (let i = 0; i < 70; i++) {
    const a = r() * Math.PI * 2, d = W * (0.22 + r() * 0.5);
    g.fillStyle = `rgba(242, 170, 130, ${0.15 + r() * 0.45})`;
    g.beginPath(); g.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.9, 0.8 + r() * 2.2, 0, Math.PI * 2); g.fill();
  }
  // The spark: twelve tapered rays of uneven length, drawn by hand rather than traced.
  const glow = g.createRadialGradient(cx, cy, 0, cx, cy, W * 0.36);
  glow.addColorStop(0, 'rgba(217, 119, 87, 0.55)'); glow.addColorStop(1, 'rgba(217, 119, 87, 0)');
  g.fillStyle = glow; g.fillRect(0, 0, W, H * 0.8);
  g.fillStyle = '#d97757';
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + 0.13 + (r() - 0.5) * 0.12, len = W * (0.19 + r() * 0.08), wid = W * (0.026 + r() * 0.01);
    const ca = Math.cos(a), sa = Math.sin(a), px = -sa, py = ca;
    g.beginPath();
    g.moveTo(cx + px * wid * 0.55, cy + py * wid * 0.55);
    g.quadraticCurveTo(cx + ca * len * 0.55 + px * wid * 0.62, cy + sa * len * 0.55 + py * wid * 0.62, cx + ca * len, cy + sa * len);
    g.quadraticCurveTo(cx + ca * len * 0.55 - px * wid * 0.62, cy + sa * len * 0.55 - py * wid * 0.62, cx - px * wid * 0.55, cy - py * wid * 0.55);
    g.closePath(); g.fill();
    g.beginPath(); g.arc(cx + ca * len, cy + sa * len, wid * 0.2, 0, Math.PI * 2); g.fill();
  }
  g.beginPath(); g.arc(cx, cy, W * 0.045, 0, Math.PI * 2); g.fill();
  // The words.
  g.textAlign = 'center';
  g.fillStyle = '#f3e9dc';
  g.font = `600 ${Math.round(W * 0.15)}px Georgia, 'Times New Roman', serif`;
  g.fillText('Claude', cx, H * 0.72);
  g.fillStyle = '#d97757'; g.fillRect(cx - W * 0.09, H * 0.755, W * 0.18, 3);
  g.fillStyle = '#e6d8c8';
  g.font = `italic ${Math.round(W * 0.042)}px Georgia, 'Times New Roman', serif`;
  g.fillText('A tribute to Claude,', cx, H * 0.815);
  g.fillText('who helped me bring this idea to life.', cx, H * 0.86);
  g.fillStyle = '#8f8176';
  g.font = `${Math.round(W * 0.026)}px ${MONO}`;
  g.fillText('WITH THANKS  ·  BEHBOD  ·  2026', cx, H * 0.93);
  g.fillStyle = '#6c6159';
  g.font = `${Math.round(W * 0.021)}px ${MONO}`;
  g.fillText('Fan art. Not affiliated with Anthropic.', cx, H * 0.965);
}

export function makePanels(surface, ctx) {
  const S = {}, live = [], draws = {};
  const add = (key, w, h, draw, every = 0) => {
    S[key] = surface(w, h);
    const f = draws[key] = now => { draw(S[key].g, S[key].c, now); S[key].t.needsUpdate = true; };
    f(Date.now());
    if (every) live.push({ f, every, last: 0 });
  };

  // The 27 inch over the ultrawide: Vancouver time, the weather and the next holiday.
  add('top', 640, 360, (g, c) => {
    const v = vanTime(new Date()), w = ctx.weather();
    g.fillStyle = '#07090d'; g.fillRect(0, 0, c.width, c.height);
    text(g, 'VANCOUVER', 32, 52, 20, '#7f8aa0', 700);
    text(g, `${String(v.h).padStart(2, '0')}:${String(v.min).padStart(2, '0')}`, 32, 150, 96, '#e8edf5', 700);
    text(g, w, 34, 200, 26, '#3ee6c4');
    const n = nextHoliday(new Date());
    text(g, n ? `next: ${n.text}, in ${n.days} day${n.days > 1 ? 's' : ''}` : '', 34, 300, 22, '#a3acbd');
    for (let i = 0; i < 24; i++) { const hgt = 30 + 40 * Math.abs(Math.sin(i * 0.7 + Date.now() / 4000)); g.fillStyle = i % 3 ? '#1b2533' : '#3ee6c4'; g.fillRect(400 + i * 9, 230 - hgt, 6, hgt); }
  }, 1000);

  add('phone', 132, 270, (g, c) => {
    const v = vanTime(new Date());
    const gr = g.createLinearGradient(0, 0, 0, c.height); gr.addColorStop(0, '#1a1340'); gr.addColorStop(1, '#0a2a3a');
    g.fillStyle = gr; g.fillRect(0, 0, c.width, c.height);
    text(g, `${String(v.h).padStart(2, '0')}:${String(v.min).padStart(2, '0')}`, 66, 80, 34, '#fff', 300, MONO, 'center');
    g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(12, 150, 108, 40);
    text(g, 'build passed', 66, 175, 12, '#d8e0ee', 400, MONO, 'center');
  }, 1000);

  // The arcade cabinet's attract screen, taking turns between its two games.
  add('arcade', 500, 400, (g, c, now) => {
    g.fillStyle = '#05030f'; g.fillRect(0, 0, c.width, c.height);
    for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(120,80,255,${0.2 + (i % 5) * 0.1})`; g.fillRect((i * 97 + now / 20) % 500, (i * 53) % 400, 3, 3); }
    const skills = Math.floor(now / 6000) % 2 === 0;
    text(g, skills ? 'SKILLS SHOOTER' : 'STRIKER 22', 250, 140, skills ? 38 : 48, skills ? '#d97757' : '#3ee6c4', 700, MONO, 'center');
    text(g, skills ? 'the Claude game' : 'a penalty shootout', 250, 185, 20, '#b197fc', 400, MONO, 'center');
    text(g, '2 GAMES', 250, 230, 16, '#8a93a6', 400, MONO, 'center');
    if (Math.floor(now / 600) % 2) text(g, 'INSERT COIN', 250, 300, 28, '#ffd34d', 700, MONO, 'center');
  }, 600);

  // The glass board: what I am planning, in marker.
  add('board', 1300, 600, (g, c) => {
    g.fillStyle = '#e9eef0'; g.fillRect(0, 0, c.width, c.height);
    text(g, 'home', 60, 90, 56, '#1c3d8f', 700);
    [['the whole world', true], ['the character, refined', false], ['piano, records, Spotify', false], ['the range, five guns', false], ['guestbook + mailbox', false], ['launch: behbod.dev', false]]
      .forEach(([l, done], i) => { text(g, (done ? '✓ ' : '□ ') + l, 70, 170 + i * 66, 40, done ? '#1f8a4c' : '#2b2b2b', 600); });
    g.strokeStyle = '#c0392b'; g.lineWidth = 6; g.beginPath(); g.moveTo(760, 140); g.bezierCurveTo(900, 120, 1000, 260, 1100, 220); g.stroke();
    text(g, 'stay curious', 860, 470, 54, '#c0392b', 700, "'Pacifico', cursive");
  });

  add('poster', 560, 800, () => drawPoster(S.poster));
  add('claude', 600, 860, drawClaude);
  add('girih', 640, 640, () => drawGirih(S.girih));

  // YouTube's thumbnails (served with open CORS, so the canvas stays usable as a texture), redrawn when they arrive.
  const thumbs = {};
  const thumb = (id, redraw) => {
    if (!thumbs[id]) {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => { thumbs[id].ok = true; thumbs[id].waiting.forEach(f => f()); };
      img.src = `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
      thumbs[id] = { img, ok: false, waiting: [] };
    }
    if (!thumbs[id].ok) thumbs[id].waiting.push(redraw);
    return thumbs[id].ok ? thumbs[id].img : null;
  };
  // hqdefault is 4:3 with black bars; draw its 16:9 middle.
  const drawThumb = (g, img, x, y, w, h) => g.drawImage(img, 0, img.height * 0.125, img.width, img.height * 0.75, x, y, w, h);
  const play = (g, cx, cy, s) => { g.fillStyle = 'rgba(0,0,0,.45)'; g.beginPath(); g.arc(cx, cy, s, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(cx - s * 0.35, cy - s * 0.5); g.lineTo(cx - s * 0.35, cy + s * 0.5); g.lineTo(cx + s * 0.55, cy); g.fill(); };

  // The lounge TV: a channel of the videos, flipped one at a time with E.
  // The TV: a title card until the live match (src/tvmatch.js) paints over it.
  add('tv', 1280, 720, (g, c) => {
    g.fillStyle = '#0a1120'; g.fillRect(0, 0, c.width, c.height);
    text(g, 'MATCH NIGHT', 640, 330, 84, '#e8edf5', 800, MONO, 'center');
    text(g, 'BEHI FC  v  BOTS  \u00b7  live', 640, 400, 30, '#3ee6c4', 600, MONO, 'center');
  });

  // The BEHI 22 keeper jersey in its frame (the black kit).
  add('jersey', 720, 920, g => {
    g.fillStyle = '#d8d4cc'; g.fillRect(0, 0, 720, 920);
    g.fillStyle = '#121214'; g.beginPath();
    g.moveTo(230, 120); g.lineTo(300, 90); g.quadraticCurveTo(360, 140, 420, 90); g.lineTo(490, 120); g.lineTo(640, 260); g.lineTo(570, 340); g.lineTo(520, 300);
    g.lineTo(520, 800); g.lineTo(200, 800); g.lineTo(200, 300); g.lineTo(150, 340); g.lineTo(80, 260); g.closePath(); g.fill();
    g.strokeStyle = '#7b2ff7'; g.lineWidth = 10; g.stroke();
    text(g, 'BEHI', 360, 360, 80, '#e8e3d8', 700, MONO, 'center');
    text(g, '22', 360, 600, 220, '#e8e3d8', 700, MONO, 'center');
  });

  // The welcome mat: a line from Mr. Robot, turned to read for a visitor inside, looking back at the door.
  add('doormat', 960, 540, g => {
    // Coir in a basket weave: blocks of fibres running one way, then the other, each fibre its own shade.
    g.fillStyle = '#2f2216'; g.fillRect(0, 0, 960, 540);
    const C = 24, tone = (i, k) => 52 + ((i * 7919 + k * 104729) % 23);
    for (let cy = 0; cy < 540; cy += C) for (let cx = 0; cx < 960; cx += C) {
      const across = ((cx + cy) / C) % 2 === 0;
      for (let f = 0; f < 6; f++) {
        const t = tone(cx + f * 13, cy + f * 31);
        g.fillStyle = `rgb(${t + 26},${t},${Math.round(t * 0.62)})`;
        if (across) g.fillRect(cx + 1, cy + 1 + f * 4, C - 2, 3); else g.fillRect(cx + 1 + f * 4, cy + 1, 3, C - 2);
      }
    }
    g.strokeStyle = 'rgba(12,8,4,0.85)'; g.lineWidth = 22; g.strokeRect(11, 11, 938, 518);
    g.save(); g.translate(960, 540); g.rotate(Math.PI);
    text(g, 'are you a 1 or a 0?', 480, 300, 72, '#d9c7a3', 700, MONO, 'center');
    g.restore();
  });

  // The mailbox's brass plate.
  add('mailbox', 680, 224, g => {
    const grd = g.createLinearGradient(0, 0, 0, 224);
    grd.addColorStop(0, '#e2c27c'); grd.addColorStop(0.5, '#c9a35a'); grd.addColorStop(1, '#b38c45');
    g.fillStyle = grd; g.fillRect(0, 0, 680, 224);
    g.strokeStyle = '#6e5222'; g.lineWidth = 5; g.strokeRect(14, 14, 652, 196);
    g.letterSpacing = '18px';
    text(g, 'MAIL', 349, 112, 84, '#2a1f0e', 700, MONO, 'center');
    g.letterSpacing = '2px';
    text(g, 'leave me a message', 340, 180, 40, '#3a2c14', 500, MONO, 'center');
    g.letterSpacing = '0px';
  });

  // The holiday corner: the day and date in Vancouver, then today's holiday from the README's calendar, or the next one.
  // It is drawn again when the day changes, checked once a minute.
  let holidayDay = '';
  add('holiday', 1020, 620, g => {
    const now = new Date(), d = dayWords(now), h = holidayAt(now, ctx.force), n = h ? null : nextHoliday(now);
    holidayDay = d.key;
    g.fillStyle = h ? h.c.hot : '#14161c'; g.fillRect(0, 0, 1020, 620);
    g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, 0, 1020, 620);
    g.letterSpacing = '8px';
    text(g, `${d.weekday} · ${d.date}`.toUpperCase(), 514, 176, 32, 'rgba(255,255,255,.86)', 700, MONO, 'center');
    g.letterSpacing = '0px';
    g.fillStyle = 'rgba(255,255,255,.4)'; g.fillRect(470, 214, 80, 3);
    text(g, h ? h.text : 'no holiday today', 510, 330, 74, '#fff', 700, MONO, 'center');
    text(g, h ? 'from the calendar on my GitHub profile' : n ? `next: ${n.text}, in ${n.days} day${n.days > 1 ? 's' : ''}` : '', 510, 428, 30, '#e8edf5', 400, MONO, 'center');
  });
  live.push({ f: () => { if (dayWords(new Date()).key !== holidayDay) redraw('holiday'); }, every: 60000, last: 0 });

  // The about board, made like an airport departure board.
  // The about board: a split-flap departures board. NAME and BASED stay put; BUILDS, LOVES and STATUS take turns flipping
  // to their next line, one flap after another, and the board is only redrawn while flaps are turning.
  const BOARD = [['NAME', ['BEHBOD BABAI']], ['BASED', ['VANCOUVER']], ['BUILDS', BUILDING],
    ['LOVES', ['REAL MADRID', 'FPS GAMES', 'DESIGN', 'MOVIES + TV', 'MUSIC', 'POM JUICE', 'HARDWARE']], ['STATUS', ['ON TIME', 'SHIPPING', 'BUILDING']]];
  const WIDE = 14, FW = 40, FH = 56, FG = 6, FX = 270, FY = 116, ROW = 86, TURN = 180, STAGGER = 45;
  const board = BOARD.map(([k, list]) => ({ k, list, at: 0, from: list[0].padEnd(WIDE), to: list[0].padEnd(WIDE), t0: -1e9 }));
  let nextFlip = Date.now() + 2600, whose = 2, turning = false, drawn = 0;
  // One flap: its two halves, the hinge and pins, and, mid-turn, the leaf folding over the hinge.
  const flap = (g, x, y, a, b, p) => {
    const half = (top, ch) => {
      g.save(); g.beginPath(); g.rect(x, top ? y : y + FH / 2, FW, FH / 2); g.clip();
      const gr = g.createLinearGradient(0, y, 0, y + FH); gr.addColorStop(0, '#242424'); gr.addColorStop(.5, '#1b1b1b'); gr.addColorStop(.5, '#151515'); gr.addColorStop(1, '#0f0f0f');
      g.fillStyle = gr; g.beginPath(); g.roundRect(x, y, FW, FH, 4); g.fill();
      if (ch.trim()) text(g, ch, x + FW / 2, y + FH / 2 + 13, 36, '#ffcc33', 700, MONO, 'center');
      g.restore();
    };
    if (p >= 1) { half(true, b); half(false, b); } else {
      // Behind, the new top and the old bottom; over them the leaf: the old top folding down to the hinge, then the new
      // bottom falling into place.
      half(true, b); half(false, a);
      const upper = p < 0.5, k = upper ? 1 - p * 2 : (p - 0.5) * 2;
      g.save(); g.translate(0, y + FH / 2); g.scale(1, Math.max(0.02, k)); g.translate(0, -(y + FH / 2));
      half(upper, upper ? a : b);
      g.fillStyle = `rgba(0,0,0,${0.45 * (1 - k)})`; g.fillRect(x, upper ? y : y + FH / 2, FW, FH / 2);
      g.restore();
    }
    g.fillStyle = '#000'; g.fillRect(x, y + FH / 2 - 1, FW, 2);
    g.fillStyle = '#2c2c2c'; g.fillRect(x, y + FH / 2 + 1, FW, 1);
    g.fillStyle = '#3a3a3a'; g.fillRect(x - 3, y + FH / 2 - 3, 3, 6); g.fillRect(x + FW, y + FH / 2 - 3, 3, 6);
  };
  const drawBoard = (g, now) => {
    const bg = g.createLinearGradient(0, 0, 0, 580); bg.addColorStop(0, '#141414'); bg.addColorStop(1, '#070707');
    g.fillStyle = bg; g.fillRect(0, 0, 1020, 580);
    g.strokeStyle = '#2b2b2b'; g.lineWidth = 10; g.strokeRect(5, 5, 1010, 570);
    text(g, 'ABOUT', 40, 74, 34, '#ffcc33', 700);
    text(g, 'VANCOUVER, BC', 980, 72, 18, '#6d6d6d', 700, MONO, 'right');
    turning = false;
    board.forEach((r, i) => {
      const y = FY + i * ROW;
      g.fillStyle = '#1d1d1d'; g.fillRect(40, y - 14, 940, 1);
      text(g, r.k, 40, y + FH / 2 + 10, 26, '#8a8a8a', 700);
      for (let j = 0; j < WIDE; j++) {
        const a = r.from[j], b = r.to[j], p = a === b ? 1 : Math.min(1, Math.max(0, (now - r.t0 - j * STAGGER) / TURN));
        if (p < 1) turning = true;
        flap(g, FX + j * (FW + FG), y, a, b, p);
      }
    });
  };
  add('about', 1020, 580, g => drawBoard(g, Date.now()));
  live.push({ every: 0, last: 0, f(now) {
    if (now >= nextFlip && !ctx.awake('about')) nextFlip = now + 2600;
    if (now >= nextFlip) {
      const r = board[whose];
      r.from = r.to; r.at = (r.at + 1) % r.list.length; r.to = r.list[r.at].padEnd(WIDE); r.t0 = now;
      whose = whose === 4 ? 2 : whose + 1; nextFlip = now + 2600; turning = true;
    }
    // About 25 pictures a second while flaps turn, the last one when they have all landed.
    if (turning && now - drawn >= 40) { drawn = now; draws.about(now); }
  } });

  add('resume', 400, 540, g => {
    g.fillStyle = '#f2efe6'; g.fillRect(0, 0, 400, 540);
    text(g, 'BEHBOD BABAI', 200, 58, 34, '#1d1d1f', 700, MONO, 'center');
    text(g, 'software engineer \u00b7 voice AI', 200, 90, 17, '#555', 400, MONO, 'center');
    g.fillStyle = '#c9b48a'; g.fillRect(40, 108, 320, 3);
    let y = 146;
    for (const [head, lines] of [['EXPERIENCE', 4], ['PROJECTS', 3], ['SKILLS', 2], ['EDUCATION', 2]]) {
      text(g, head, 40, y, 19, '#2a2a2c', 700, MONO);
      y += 16;
      for (let i = 0; i < lines; i++) { g.fillStyle = '#cdc8bc'; g.fillRect(40, y + i * 15, i % 3 === 2 ? 190 : 300, 6); }
      y += lines * 15 + 30;
    }
  });

  // The guestbook, open and already signed: a few visitors' names and hellos in ink, a line or two left free.
  add('guestbook', 760, 520, g => {
    g.fillStyle = '#efe7d6'; g.fillRect(0, 0, 760, 520);
    g.fillStyle = '#d8ccb4'; g.fillRect(376, 0, 8, 520);
    text(g, 'guestbook', 190, 80, 40, '#3a2a1c', 700, "'Pacifico', cursive", 'center');
    for (let i = 0; i < 5; i++) { g.fillStyle = '#d6cab0'; g.fillRect(36, 166 + i * 64, 300, 2); }
    for (let i = 0; i < 7; i++) { g.fillStyle = '#cfc2a8'; g.fillRect(420, 90 + i * 56, 300, 3); }
    const hand = "'Pacifico', 'Segoe Script', cursive";
    const sign = (x, y, name, note, ink, tilt) => {
      g.save(); g.translate(x, y); g.rotate(tilt);
      text(g, name, 0, 0, 24, ink, 400, hand);
      g.globalAlpha = 0.85; text(g, note, 0, 26, 17, ink, 400, hand);
      g.restore();
    };
    [[44, 152, 'Mira', 'love the fish!', '#24345a', -0.03], [70, 216, 'Jonah K.', 'hello from Montreal', '#1f1f24', 0.02],
     [40, 280, 'Sam & Leo', 'the coats are a vibe', '#5a2a22', -0.015], [62, 344, 'Aya', 'say hi to BH-22 for me', '#24345a', 0.025]]
      .forEach(a => sign(...a));
    // Right of the ribbon, which crosses this page from x 400 at the top to 465 at the foot.
    [[478, 82, 'T. Ortiz', 'great view up here', '#1f1f24', 0.02], [498, 138, 'Noor', 'cosy little hall', '#24345a', -0.025],
     [476, 194, 'Ellis', 'one or zero? zero.', '#5a2a22', 0.015], [494, 250, 'Rafa', 'hello from Lisbon', '#24345a', -0.02],
     [480, 306, 'Kit', 'this place is wild', '#1f1f24', 0.03]]
      .forEach(([x, y, n, t, c, r]) => sign(x, y - 10, n, t, c, r));
  });

  add('book', 760, 520, g => {
    g.fillStyle = '#f1ead8'; g.fillRect(0, 0, 760, 520);
    g.fillStyle = '#d9ceb4'; g.fillRect(376, 0, 8, 520);
    text(g, 'home', 190, 90, 44, '#3a1e12', 700, "'Pacifico', cursive", 'center');
    text(g, 'chapter one', 190, 150, 26, '#5a3a2a', 400, MONO, 'center');
    for (let i = 0; i < 12; i++) { g.fillStyle = '#c8bca2'; g.fillRect(410, 60 + i * 34, i % 4 === 3 ? 180 : 300, 4); }
  });

  // The kilim behind the mezzanine's reading nook, and the photo on the studio's floating shelf.
  add('kilim', 1500, 1040, drawKilim);
  add('shelf_photo', 320, 440, drawShelfPhoto);

  // The sheet music on the piano: the song it is open at, two pages, and the leaf src/sheetmusic.js turns as it plays.
  add('sheet', 840, 560, drawSheet);
  S.sheet_leaf = surface(840, 560);

  // Spotify's record and the recently played list.
  add('nowplaying', 256, 256, g => {
    g.fillStyle = '#1db954'; g.beginPath(); g.arc(128, 128, 120, 0, 7); g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.12)'; g.lineWidth = 1.5;
    for (let r = 34; r < 118; r += 7) { g.beginPath(); g.arc(128, 128, r, 0, 7); g.stroke(); }
    g.fillStyle = '#111'; g.beginPath(); g.arc(128, 128, 10, 0, 7); g.fill();
    text(g, 'NOW PLAYING', 128, 90, 18, '#111', 700, MONO, 'center');
  });
  add('recent', 480, 320, g => {
    g.fillStyle = '#0d0f12'; g.fillRect(0, 0, 480, 320);
    text(g, 'recently played', 24, 44, 24, '#1db954', 700);
    for (let i = 0; i < 4; i++) { g.fillStyle = '#1b1f26'; g.fillRect(24, 70 + i * 56, 44, 44); g.fillStyle = '#2a303a'; g.fillRect(84, 80 + i * 56, 220, 10); g.fillRect(84, 100 + i * 56, 140, 8); }
  });
  add('albums', 1140, 744, g => {
    g.fillStyle = '#0b0b0d'; g.fillRect(0, 0, 1140, 744);
    const hues = [280, 170, 20, 330, 200, 45];
    for (let i = 0; i < 6; i++) {
      const x = (i % 3) * 396, y = Math.floor(i / 3) * 396, gr = g.createLinearGradient(x, y, x + 336, y + 336);
      gr.addColorStop(0, `hsl(${hues[i]},70%,45%)`); gr.addColorStop(1, `hsl(${hues[i] + 40},60%,18%)`);
      g.fillStyle = gr; g.fillRect(x, y, 336, 336);
      text(g, `top track ${i + 1}`, x + 20, y + 310, 24, 'rgba(255,255,255,.85)', 700);
    }
  });

  // The wall screen: the weather now and this month's calendar with today and the holidays marked.
  add('wall', 1360, 760, g => {
    const now = new Date(), v = vanTime(now);
    g.fillStyle = '#07090d'; g.fillRect(0, 0, 1360, 760);
    text(g, ctx.weather(), 60, 140, 80, '#e8edf5', 700);
    text(g, 'Vancouver', 60, 200, 30, '#7f8aa0');
    const first = new Date(Date.UTC(v.y, v.m - 1, 1)).getUTCDay(), days = new Date(Date.UTC(v.y, v.m, 0)).getUTCDate();
    text(g, new Date(Date.UTC(v.y, v.m - 1, 15)).toLocaleString('en-GB', { month: 'long', timeZone: 'UTC' }), 640, 90, 40, '#3ee6c4', 700);
    'SMTWTFS'.split('').forEach((d, i) => text(g, d, 660 + i * 92, 150, 26, '#7f8aa0', 700, MONO, 'center'));
    for (let d = 1; d <= days; d++) {
      const cell = first + d - 1, x = 660 + (cell % 7) * 92, y = 210 + Math.floor(cell / 7) * 90;
      const hol = holidayAt(new Date(Date.UTC(v.y, v.m - 1, d, 19)));
      if (d === v.d) { g.fillStyle = '#3ee6c4'; g.beginPath(); g.arc(x, y - 10, 34, 0, 7); g.fill(); }
      else if (hol) { g.strokeStyle = hol.c.hot; g.lineWidth = 3; g.beginPath(); g.arc(x, y - 10, 34, 0, 7); g.stroke(); }
      text(g, String(d), x, y, 30, d === v.d ? '#05070b' : '#e8edf5', 700, MONO, 'center');
    }
  }, 60000);

  let won = [];
  const SIGNS = [['unlock_kit', 'kit', 'keeper kit'], ['unlock_gold', 'gold', 'gold'], ['unlock_visor', 'visor', 'red visor']];
  for (const [k, id, label] of SIGNS) {
    add(k, 260, 80, g => {
      const got = won.includes(id);
      g.fillStyle = got ? '#0c0904' : '#05080c'; g.fillRect(0, 0, 260, 80);
      text(g, got ? 'UNLOCKED' : 'LOCKED', 130, 34, 22, got ? '#ffd34d' : '#5fd0ff', 700, MONO, 'center');
      text(g, label, 130, 64, 18, got ? '#ffe9a8' : '#9be3ff', 400, MONO, 'center');
    });
  }
  // The board on the balcony table, 2 px to the mm: plain at first, then inlaid in khatam a few steps at a time in the
  // page's quiet moments once the house has been up a few seconds, and put on the table in one go when it is whole.
  let inlaid = false, khatamAt = 0;
  add('backgammon', 920, 640, g => {
    if (inlaid) return;
    g.save(); g.scale(2, 2);
    g.fillStyle = '#5a3a1e'; g.fillRect(0, 0, 460, 320);
    for (let i = 0; i < 12; i++) {
      const x = 14 + i * 36 + (i >= 6 ? 12 : 0);
      for (const top of [true, false]) { g.fillStyle = (i + (top ? 0 : 1)) % 2 ? '#e8dcc0' : '#8b1e1e'; g.beginPath(); g.moveTo(x, top ? 8 : 312); g.lineTo(x + 32, top ? 8 : 312); g.lineTo(x + 16, top ? 140 : 180); g.fill(); }
    }
    g.fillStyle = '#3a2412'; g.fillRect(224, 0, 12, 320);
    g.restore();
  });
  const later = typeof requestIdleCallback === 'function' ? f => requestIdleCallback(f, { timeout: 2500 }) : f => setTimeout(f, 1200);
  live.push({ every: 0, last: 0, f(now) {
    if (khatamAt === Infinity) return;
    khatamAt ||= now + 3000;
    if (now < khatamAt) return;
    khatamAt = Infinity;
    later(() => import('./src/khatam.js').then(m => {
      // On the processor, so each step's drawing is done in its own quiet moment, not saved up for the upload.
      const c = document.createElement('canvas');
      c.width = 920; c.height = 640;
      const g = c.getContext('2d', { willReadFrequently: true }), steps = m.nardSteps(g, 2);
      let done = false, read = true;
      // Steps for what a quiet moment has left, 4 to 8 ms, for 4 ms when none has come for a second, and for 4 ms every
      // quarter of a second in a browser with no quiet moments to offer (Safari): a slow phone gets the board in good time.
      const next = () => (typeof requestIdleCallback === 'function' ? requestIdleCallback(step, { timeout: 1000 }) : setTimeout(step, 250));
      const step = deadline => {
        const until = performance.now() + (deadline && !deadline.didTimeout ? Math.min(8, Math.max(4, deadline.timeRemaining())) : 4);
        do {
          done = steps.next().done;
          // A canvas keeps its drawing to do until it is read: one pixel read after each step makes its drawing land now.
          // A read over 10 ms is waiting for drawing done in another process (WebKit), where reading buys nothing: stop.
          if (read) { const t = performance.now(); g.getImageData(0, 0, 1, 1); read = performance.now() - t < 10; }
        } while (!done && performance.now() < until);
        if (!done || performance.now() >= until) { next(); return; }
        // Copied into the table's own canvas, the one its picture is sent from, so the scratch canvas can go.
        inlaid = true;
        S.backgammon.g.drawImage(c, 0, 0);
        S.backgammon.t.needsUpdate = true;
      };
      next();
    }).catch(e => console.warn('[loft] the khatam board could not be drawn', e)));
  } });

  // The project frames up the stairs.
  (ctx.projects || []).forEach((name, i) => { const [line, kind] = PROJECTS[name] || ['', 'grid']; add(`proj${i}`, 600, 450, () => drawProject(S[`proj${i}`], name, line, kind)); });
  // The screening wall: the big frame's thumbnail, shown while the live player is not running.
  for (let i = 0; i < 1; i++) {
    add(`video${i}`, 800, 450, g => {
      const v = ctx.videos()[i], img = v && thumb(v.id, () => draws[`video${i}`](Date.now()));
      g.fillStyle = '#0b0e14'; g.fillRect(0, 0, 800, 450);
      if (img) drawThumb(g, img, 0, 0, 800, 450);
      g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(0, 360, 800, 90);
      play(g, 400, 190, 56);
      if (v) text(g, v.title, 24, 400, 26, '#ffffff', 700);
      if (v?.by) text(g, 'by ' + v.by + ' on YouTube', 24, 432, 18, '#c8d0dc');
    });
  }

  function redraw(key) { draws[key]?.(Date.now()); }
  return {
    S,
    tick(now) { for (const l of live) if (now - l.last > l.every) { l.last = now; l.f(now); } },
    // Once the web fonts arrive, draw everything again so the text uses them.
    redrawAll() { for (const f of Object.values(draws)) f(Date.now()); },
    showUnlocks(ids) { won = ids; for (const [k] of SIGNS) redraw(k); },
  };
}
