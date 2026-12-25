// Backgammon at the balcony table in a real Chrome: the way in (the house in sight all along, the camera going to the
// table in one move, the board there before the levels are), the room held behind the game, the camera put back on
// close, the level picker, the opening roll, a home closed to a checker on the bar, moves by click, by drag and by keys,
// each checker followed on its way round the board, undo, the plain-words MOVES tab, TO GO and the lead, the hint and what it costs,
// the achievement (Normal and Hard only, never after a hint), a gammon, resigning, the bot winning, Hard answering in
// its worker without stalling the page, the board big and never under the panel on a laptop, a phone and a phone on its
// side, the cards' checkers matching the board's, closing or resizing in the middle of a roll, and reduced motion. And
// around the game: made ready while one walks up and given back after leaving, one board however often it is closed and
// opened, nothing worked out once it is closed, a second finger or the keys during a drag, the wrong button of the mouse,
// a lost graphics context, a network that cannot be fetched, one card at a time, and the achievement told once one is back
// in the house.
// PARTS: start, moves, rules, ends, hard, phone, side, calm, net, page, near, lost.
//   LOFT_URL=http://127.0.0.1:8870 node test/backgammon.js [outdir] [part,part]     (BROWSER=firefox or webkit: in that one)
const http = require('http');
const pw = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const { launch } = require('./quiet');
const OUT = process.argv[2] || 'test-output/backgammon', ONLY = process.argv[3] || 'all', WHICH = process.env.BROWSER || 'chrome';
const want = part => ONLY === 'all' || ONLY.split(',').includes(part);
require('fs').mkdirSync(OUT, { recursive: true });
const BASE = process.env.LOFT_URL || 'http://127.0.0.1:8810';
const results = [], errs = [];
const check = (name, ok, detail = '') => { results.push(ok); console.log(`${name}: ${detail} ${ok ? 'PASS' : 'FAIL'}`); };
const DESK = { viewport: { width: 1280, height: 800 } };
// Playwright's WebKit on Windows shows nothing of a canvas any more once it has a new size, and the board drawn finer is one.
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: WHICH === 'webkit' ? 1 : 2 };
const OUTSIDE = /youtube|google|gstatic|ytimg|ggpht|doubleclick|open-meteo/;
const get = url => new Promise((res, rej) => http.get(url, r => { let s = ''; r.on('data', d => { s += d; }); r.on('end', () => res(s)); }).on('error', rej));

// The game as served, with two hooks: the dice can be loaded (`__bgxDice`, `__bgxOpen`), and a position set up as
// your turn to roll. Everything else runs as it ships.
const HOOK = `
  window.__bgx = {
    set(b) { cancel(); st = { b }; startSt = st; roll = null; seqs = []; played = []; sel = null; aim = null; hintMoves = []; said = ''; view.place(st); view.clearDice(); yourTurn(); },
  };
`;
const AT = '\n\n  return {\n    key';
const shape = s => s.replaceAll('\r\n', '\n');
function rig(served) {
  const src = shape(served);
  if (!src.includes(AT) || !src.includes('B.rollDice()') || !src.includes('a = r6(), b = r6()')) throw new Error('backgammon.js has changed shape: the test hooks have no place to go');
  return src.replace(AT, HOOK + AT).replaceAll('B.rollDice()', '(window.__bgxDice?.shift() || B.rollDice())').replace('a = r6(), b = r6()', '[a, b] = window.__bgxOpen?.shift() || [r6(), r6()]');
}
// A side's points from { point: count } (its own numbering, 25 the bar).
const side = m => { const a = new Array(25).fill(0); for (const [k, n] of Object.entries(m)) a[+k - 1] = n; return a; };

// `memory`: what the browser says of the machine's, in GB.
async function open(b, { memory, ...opts }, src, tag, net = null) {
  const ctx = await b.newContext(WHICH === 'firefox' ? { ...opts, isMobile: undefined } : opts), p = await ctx.newPage();
  if (memory) await p.addInitScript(v => Object.defineProperty(navigator, 'deviceMemory', { value: v }), memory);
  p.on('pageerror', e => errs.push(`${tag}: ${e.message}`));
  p.on('console', m => { if (m.type() === 'error' && !/favicon/.test(m.text()) && !OUTSIDE.test(m.location()?.url || '')) errs.push(`${tag}: ${m.text().slice(0, 160)}`); });
  p.files = new Set();
  p.on('request', r => { if (/\/games\/(backgammon|bg(view|cards|helper|worker)|pure\/bg(bot|path|net|keep))\.js$/.test(new URL(r.url()).pathname)) p.files.add(r.url()); });
  await p.route(u => new URL(u).pathname.endsWith('/games/backgammon.js'), r => r.fulfill({ body: src, contentType: 'text/javascript; charset=utf-8' }));
  // Counts the dice's paths the page works out itself; those belong in the helper.
  await p.route(u => /\/pure\/bg(cup|dice)\.js$/.test(new URL(u).pathname), async r => r.fulfill({ body: shape(await get(r.request().url())).replace(/export function (findPour|findThrow)\(.*\{\n/, '$&  if (globalThis.document) window.__sums = (window.__sums || 0) + 1;\n'), contentType: 'text/javascript; charset=utf-8' }));
  if (net) await p.route(u => new URL(u).pathname.endsWith('/pure/bgnet.js'), net);
  await p.goto(`${BASE}/?auto&q=${WHICH !== 'chrome' ? 'low' : opts.isMobile ? 'medium' : 'high'}`);
  await p.waitForFunction(() => window.__loft && __loft.renderer.info.render.calls > 0, null, { timeout: 120000 });
  await p.evaluate(() => { const g = document.getElementById('gate'); if (g) g.style.display = 'none'; });
  await p.waitForTimeout(800);
  await p.evaluate(() => { window.__long = []; new PerformanceObserver(l => { for (const e of l.getEntries()) __long.push(e.duration); }).observe({ type: 'longtask', buffered: false }); });
  return { ctx, p };
}
const ds = p => p.evaluate(() => { const w = document.querySelector('.g-bgx'); return { phase: w.dataset.phase, hinted: w.dataset.hinted, level: w.dataset.level, board: JSON.parse(w.dataset.board || 'null'), spots: JSON.parse(w.dataset.spots || 'null') }; });
const phaseIs = (p, ...ph) => p.waitForFunction(ph => ph.includes(document.querySelector('.g-bgx')?.dataset.phase), ph, { timeout: 20000 }).then(() => true, () => false);
const text = (p, q) => p.evaluate(q => document.querySelector(q)?.textContent || '', q);
// How often the house itself has been drawn.
const frames = p => p.evaluate(() => {
  const s = __loft.scene;
  if (window.__drawn === undefined) { window.__drawn = 0; const was = s.onBeforeRender; s.onBeforeRender = function (...a) { __drawn++; return was.apply(this, a); }; }
  return __drawn;
});
// Where a point (your numbering, 0 to 23), the bar (24) or the tray (-1) is on the screen.
async function spot(p, i) { const { spots } = await ds(p); return i === 24 ? spots.bar : i === -1 ? spots.off : spots.points[i]; }
async function tapAt(p, [x, y], touch) { if (touch) await p.touchscreen.tap(x, y); else await p.mouse.click(x, y); await p.waitForTimeout(140); }
async function move(p, from, to, touch = false) { await tapAt(p, await spot(p, from), touch); await tapAt(p, await spot(p, to), touch); }
const played = async p => (await ds(p)).board.played;

async function start(p, level) {
  await p.waitForSelector('.g-bgx-pick', { timeout: 30000 });
  await p.click(`.g-bgx-levels label:has(input[value="${level}"])`);
  await p.click('.g-bgx-pick .g-main');
  return phaseIs(p, 'open');
}
// Whether what is going on and the buttons show; whether the achievement's card can be seen.
const shown = p => p.evaluate(() => ['.g-bgx-turn', '.g-bgx-dock'].map(q => getComputedStyle(document.querySelector(q)).visibility).join());
const lane = p => p.evaluate(() => { const c = document.querySelector('#lane .nt-ach'); return c ? (c.checkVisibility({ visibilityProperty: true, opacityProperty: true }) ? 'seen' : 'hidden') : 'none'; });
// Where the camera is, and me and the house's buttons.
const house = p => p.evaluate(() => { const c = __loft.camera; return { p: c.position.toArray(), fov: c.fov, view: !!c.view?.enabled, me: __loft.me.root.visible, hud: getComputedStyle(document.getElementById('ctl')).visibility }; });
// Sets up a position and rolls the loaded dice: your turn to move.
async function setRoll(p, you, them, dice) {
  await p.evaluate(([y, t, d]) => { window.__bgxDice = [d]; __bgx.set([y, t]); }, [side(you), side(them), dice]);
  await p.click('.g-bgx-dock .g-main');
  return phaseIs(p, 'move', 'stuck');
}
// A page of its own at the opening roll.
async function begin(b, src, tag, level = 'normal', net = null) {
  const { ctx, p } = await open(b, DESK, src, tag, net);
  await p.evaluate(() => { __loft.pos.set(14.5, 0.1, -15.6); __loft.yaw = -1.1; });
  await p.waitForTimeout(1200);
  const was = await house(p);
  await p.evaluate(() => __loft.act('backgammon'));
  await start(p, level);
  return { ctx, p, was };
}
// The board against everything drawn over it: how much of the free width or height it fills, and what covers any of it,
// its numbers included.
const space = p => p.evaluate(() => {
  const [l, t, r, b] = JSON.parse(document.querySelector('.g-bgx').dataset.spots).frame, box = q => document.querySelector(q).getBoundingClientRect();
  const over = ['.g-head', '.g-bgx-turn', '.g-you', '.g-them', '.g-bgx-chip', '.g-bgx-dock', '.g-bgx-tab'].filter(q => { const e = box(q); return [[l, t, r, b], ...[...document.querySelectorAll('.g-bgx-nums span')].map(n => { const c = n.getBoundingClientRect(); return [c.left, c.top + 2, c.right, c.bottom - 2]; })].some(([x0, y0, x1, y1]) => e.left < x1 && e.right > x0 && e.top < y1 && e.bottom > y0); });
  const inside = l >= 0 && r <= innerWidth && t >= 0 && b <= innerHeight, side = box('.g-bgx-top').right < box('.g-bgx-say').left;
  const w = side ? box('.g-bgx-say').left - box('.g-bgx-top').right : innerWidth, h = (side ? innerHeight : box('.g-bgx-say').top) - (side ? box('.g-head') : box('.g-bgx-top')).bottom;
  return { over, inside, fills: +Math.max((r - l) / w, (b - t) / h).toFixed(2) };
});
// A card's pictures of the board, once `n` of them are drawn: none left empty.
async function drawn(p, n, card) {
  const ok = await p.waitForFunction(([n, card]) => { const f = [...document.querySelectorAll(`${card} .g-bgx-fig`)]; return f.length === n && f.every(e => e.classList.contains('g-in')); }, [n, card], { timeout: 8000 }).then(() => true, () => false);
  const full = ok && await p.evaluate(card => [...document.querySelectorAll(`${card} .g-bgx-fig canvas`)].every(c => { const px = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let lo = 255, hi = 0; for (let i = 0; i < px.length; i += 404) { lo = Math.min(lo, px[i]); hi = Math.max(hi, px[i]); if (px[i + 3] < 255) return false; } return hi - lo > 60; }), card);
  check(`the ${n} pictures of the board are drawn`, full);
}
// Every line of a card, once it has begun to fade in, and those of them that can be read behind it as well. A number on its
// own is not one.
async function said2(p, q) {
  await p.waitForFunction(q => document.querySelector(q).checkVisibility({ opacityProperty: true }), q);
  return p.evaluate(q => {
    const card = document.querySelector(q), lines = { in: new Set(), out: new Set() }, all = document.createTreeWalker(document.querySelector('.g-overlay'), NodeFilter.SHOW_TEXT);
    while (all.nextNode()) {
      const n = all.currentNode, text = n.data.trim().toLowerCase();
      if (/[a-z]/.test(text) && n.parentElement.checkVisibility({ visibilityProperty: true, opacityProperty: true })) lines[card.contains(n) ? 'in' : 'out'].add(text);
    }
    return { card: [...lines.in], both: [...lines.in].filter(t => lines.out.has(t)) };
  }, q);
}
// The hint's numbered badges once they show: how many, and the closest two's distance over a badge's width.
async function hintApart(p) {
  await p.waitForFunction(() => /^Hint: /.test(document.querySelector('.g-bgx-chip').textContent), null, { timeout: 8000 }).catch(() => {});
  const { badges } = (await ds(p)).spots, gaps = badges.flatMap(([x, y, w], i) => badges.slice(i + 1).map(([u, v]) => Math.hypot(x - u, y - v) / w));
  return { n: badges.length, gap: +Math.min(...gaps).toFixed(2) };
}
const big = r => !r.over.length && r.inside && r.fills > 0.8;
// The mean colour of an oval on the screen, `d` wide round [x, y]: a checker's whole top.
async function colour(p, [x, y], d) {
  const png = (await p.screenshot({ clip: { x: x - d / 2, y: y - d / 2, width: d, height: d } })).toString('base64');
  return p.evaluate(async src => {
    const i = new Image(); i.src = 'data:image/png;base64,' + src; await i.decode();
    const c = document.createElement('canvas'), w = c.width = i.width, h = c.height = i.height, g = c.getContext('2d'); g.drawImage(i, 0, 0);
    const px = g.getImageData(0, 0, w, h).data, sum = [0, 0, 0]; let n = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (Math.hypot(x - w / 2, (y - h / 2) / 0.7) < w * 0.47) { n++; for (let k = 0; k < 3; k++) sum[k] += px[(y * w + x) * 4 + k]; }
    return sum.map(v => Math.round(v / n));
  }, png);
}
// Each card's checker beside the same side's on the board: the largest difference of any colour channel.
async function swatches(p) {
  const { spots } = await ds(p), out = [];
  for (const [card, i] of [['.g-you', 5], ['.g-them', 18]]) {
    const e = await p.evaluate(q => { const r = document.querySelector(`${q} .g-bgx-ck`).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height * 0.41, r.width]; }, card);
    // The points run across the screen, or down it on a phone; the other way is how far up its point each spot is.
    const [q, r] = [spots.points[i], spots.points[i === 5 ? 4 : 19]], step = Math.min(Math.abs(q[0] - r[0]), Math.abs(q[1] - r[1]));
    const a = await colour(p, spots.points[i], step * 0.8), b = await colour(p, e, e[2] * 0.86);
    out.push({ board: a, card: b, off: Math.max(...a.map((v, k) => Math.abs(v - b[k]))) });
  }
  return out;
}
// Follows every checker from now on: where each is, [x, y, z] in board metres, on every frame drawn; and whether the cup
// stands in its place.
const follow = p => p.evaluate(async () => {
  const { Vector3 } = await import('three'), { CUP } = await import('/src/games/pure/bglayout.js'), home = new Vector3(...CUP.rest), r = __loft.renderer, was = r.render, { near, pieces, checkers, dice, cup } = __nard.set;
  window.__paths = []; window.__dice = []; window.__sides = checkers.map(o => o.userData.side);
  r.render = function (scene, camera) {
    if (scene === near) { __paths.push(checkers.map(o => o.position.toArray())); __dice.push(dice.filter(d => d.visible && d.parent === pieces).map(d => d.position.toArray())); window.__cupHome = cup.position.distanceTo(home) < 0.001; }
    return was.call(this, scene, camera);
  };
  window.__unfollow = () => { r.render = was; return __paths; };
});
// Every checker that moved meanwhile, one side's alone if given, as the points it came to in order (your numbering, 0 to 23).
async function travelled(p, side) {
  const [seen, sides] = await p.evaluate(() => [__unfollow(), __sides]), { column } = await import('../web/src/games/pure/bglayout.js'), cols = Array.from({ length: 24 }, (_, i) => column(i));
  return seen[0].map((from, c) => {
    const way = [];
    for (const { [c]: [x, , z] } of seen) { const at = cols.findIndex(([cx, e]) => Math.abs(cx - x) < 0.0015 && Math.sign(z) === e); if (at >= 0 && way.at(-1) !== at) way.push(at); }
    return { way, moved: (side ?? sides[c]) === sides[c] && seen.some(f => f[c].some((v, k) => Math.abs(v - from[k]) > 0.0005)) };
  }).filter(m => m.moved).map(m => m.way);
}
// How far the worst checker lies from the place the board says it should be in, in millimetres, after `follow`.
async function astray(p) {
  const { board } = await ds(p), L = await import('../web/src/games/pure/bglayout.js'), last = await p.evaluate(() => __paths.at(-1)), left = [...last];
  const places = [0, 1].flatMap(s => [...board.b[s].flatMap((n, i) => Array.from({ length: n }, (_, k) => L.slot(s, i, k))), ...Array.from({ length: 15 - board.b[s].reduce((a, n) => a + n, 0) }, (_, k) => L.slot(s, L.OFF, k))]);
  return Math.max(...places.map(q => {
    const far = left.map(c => Math.hypot(...c.map((v, k) => v - q[k]))), at = far.indexOf(Math.min(...far));
    left.splice(at, 1);
    return far[at] * 1000;
  }));
}
const won = p => p.evaluate(() => __loft.progress.list().map(a => a.id).includes('backgammon'));
const endCard = async p => { await p.waitForSelector('.g-bgx-end', { timeout: 20000 }); return p.evaluate(() => { const c = document.querySelector('.g-bgx-end'); return { title: c.querySelector('h2').textContent, kind: c.querySelector('.g-kind')?.textContent || '', text: c.querySelector('p').textContent, score: document.querySelector('.g-score').textContent }; }); };

(async () => {
  const src = rig(await get(`${BASE}/src/games/backgammon.js`));
  const b = await (WHICH === 'chrome' ? launch(pw.chromium, { channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] }) : launch(pw[WHICH]));

  if (want('start')) {
    const { ctx, p } = await open(b, DESK, src, 'start');
    // Coming along the balcony from the west: the longest way round, past the glass wall.
    await p.evaluate(() => { __loft.pos.set(14.5, 0.1, -15.6); __loft.yaw = -1.1; });
    await p.waitForTimeout(1500);
    const before = await house(p);
    // Every frame from the press of E: the overlay's own colour, how far the camera still has to go, the board, the levels.
    await p.evaluate(() => {
      window.__way = [];
      // The house's own picture (0), then the one held, from sharp (1) to soft (2) with the game over it.
      const r = __loft.renderer, draw = r.render; let board = 0;
      r.render = function (scene, camera) { const u = scene.children[0]?.material?.uniforms; if (scene === __loft.scene) board = 0; if (u?.much && !r.getRenderTarget()) board = 1 + u.much.value; return draw.call(this, scene, camera); };
      const watch = () => { const o = document.querySelector('.g-overlay');
        if (o) __way.push({ t: performance.now(), dark: getComputedStyle(o).backgroundColor !== 'rgba(0, 0, 0, 0)', at: __loft.camera.position.toArray(), board, card: !!document.querySelector('.g-bgx:not(.g-wait) .g-card') });
        if (__way.length < 3000 && !__way.at(-1)?.card) requestAnimationFrame(watch); };
      watch();
      __loft.act('backgammon');
    });
    await p.waitForSelector('.g-bgx-pick', { timeout: 30000 });
    const way = await p.evaluate(() => __way), stop = way.at(-1).at, off = way.map(w => Math.hypot(...w.at.map((v, k) => v - stop[k])));
    check('the house stays in sight from the first moment, never a black screen', way.every(w => !w.dark), `${way.length} frames`);
    const [back, whence] = off.reduce(([b, w], d, i) => (i && d - off[i - 1] > b ? [d - off[i - 1], i] : [b, w]), [0, 0]);
    check('the camera goes to the table in one move, never back', back < 1e-6 && off[0] > 0.8 && off.filter((d, i) => i && d < off[i - 1]).length > 8, `${off[0].toFixed(2)} m, ${(back * 1000).toFixed(2)} mm back at frame ${whence}, ${off.length - whence} before the end`);
    check('and stays on the balcony, in front of the glass wall', way.every(w => w.at[2] < -15.15), `z ${Math.max(...way.map(w => w.at[2])).toFixed(2)}`);
    const half = way.filter(w => w.board > 1 && w.board < 2).map(w => w.t);
    check('the room behind goes soft in a moment', !half.length || half.at(-1) - half[0] < 600, `${half.length} frames, ${half.length ? Math.round(half.at(-1) - half[0]) : 0} ms`);
    check('the game is on the table before the levels come up', way.every(w => !w.card || w.board >= 1) && way.at(-2).board >= 1);
    await p.waitForTimeout(700);
    const room = await p.evaluate(() => {
      const c = __loft.camera, o = document.querySelector('.g-overlay');
      return { at: Math.hypot(c.position.x - 15, c.position.z + 16.6), up: c.position.y, fov: c.fov, offset: !!c.view?.enabled, me: __loft.me.root.visible,
        clear: getComputedStyle(o).backgroundColor, hud: getComputedStyle(document.getElementById('ctl')).visibility, prompt: getComputedStyle(document.getElementById('prompt')).visibility };
    });
    check('the room shows round the board: the house camera sits over the balcony table, I am out of the picture, the overlay is clear', room.at < 1.6 && room.up > 1 && room.up < 2.6 && room.fov !== before.fov && room.offset && !room.me && room.clear === 'rgba(0, 0, 0, 0)', JSON.stringify(room));
    check('and the house\'s own buttons and prompt are out of the way', room.hud === 'hidden' && room.prompt === 'hidden', JSON.stringify(room));
    const f1 = await frames(p); await p.waitForTimeout(700); const f2 = await frames(p);
    check('the room holds still behind the game', f2 === f1, `drawn ${f1}, then ${f2} times`);
    const start0 = await p.evaluate(() => { const c = document.querySelector('.g-bgx-pick'), [a, z] = [...c.querySelectorAll('.g-btn')].map(e => e.getBoundingClientRect()); return { levels: [...c.querySelectorAll('label')].map(l => l.querySelector('b').textContent + (l.querySelector('input').checked ? '*' : '')).join('|'), words: c.innerText.split(/\s+/).length, says: /achievement|hint/i.test(c.innerText), even: a.width === z.width && a.height === z.height && a.top === z.top }; });
    check('three levels, Normal picked at first, in few words and none about the achievement; Play and How to play one size', start0.levels === 'Easy|Normal*|Hard' && start0.words < 36 && !start0.says && start0.even, JSON.stringify(start0));
    await drawn(p, 3, '.g-bgx-pick');
    const twice = await said2(p, '.g-bgx-pick');
    check('nothing the start screen says is on the board behind it as well', twice.card.length > 8 && !twice.both.length, JSON.stringify(twice));
    check('and neither what is going on nor the buttons of the game show yet', await shown(p) === 'hidden,hidden', await shown(p));
    const reached = new Set();
    // From the first of them on: Firefox and WebKit leave the page after the last.
    await p.locator('.g-head').getByText('Close').focus();
    for (let i = 0; i < 12; i++) { reached.add(await p.evaluate(() => { const e = document.activeElement; return e.closest('.g-bgx-pick') ? e.value || e.textContent : e.closest('.g-head') ? e.textContent : e.className || e.tagName; })); await p.keyboard.press('Tab'); }
    check('Tab goes round the start screen and Close, nothing else', ['normal', 'Play', 'How to play', 'Close'].every(k => reached.delete(k)) && [...reached].every(k => k === 'BODY'), [...reached].join('|'));
    await p.screenshot({ path: `${OUT}/picker.png` });

    await p.click('.g-bgx-pick .g-btn:text("How to play")');
    await drawn(p, 6, '.g-bgx-help');
    const help = await p.evaluate(() => [...document.querySelectorAll('.g-bgx-help h3')].map(e => e.textContent));
    check('How to play: bringing them home, rolling, landing, hitting, taking them off, winning, each with its picture', help.join('|') === 'Bring them home|Roll and move|Where you can land|Hit a lone checker|Take them off|Win', help.join('|'));
    await p.screenshot({ path: `${OUT}/help.png` });
    // Regression: Escape in How to play closed the whole game.
    await p.keyboard.press('Escape');
    check('Escape in How to play goes back one step, to the start screen', await p.evaluate(() => !document.querySelector('.g-bgx-help') && !!document.querySelector('.g-bgx-pick')));
    check('back from How to play the keys are on Play again', await p.evaluate(() => document.activeElement.textContent) === 'Play');
    await p.waitForTimeout(300);

    // ---------- the opening roll: the higher number goes first, and rolls again ----------
    await p.evaluate(() => { window.__bgxOpen = [[4, 4], [5, 3]]; });
    const laid0 = JSON.stringify((await ds(p)).spots.frame);
    check('Play starts on the opening roll', await start(p, 'normal'));
    await p.waitForTimeout(600);
    check('what is going on and the buttons come in with it, and the board does not move for them', await shown(p) === 'visible,visible' && await text(p, '.g-bgx-turn') === 'Opening roll' && JSON.stringify((await ds(p)).spots.frame) === laid0, `${await shown(p)}, ${laid0}`);
    const sw = await swatches(p);
    check('the cards\' checkers are the board\'s own colours', sw.every(s => s.off <= 16), JSON.stringify(sw));
    check('the bot\'s card shows its level', (await text(p, '.g-them .g-bgx-lv')) === 'Normal');
    await p.keyboard.press('Space');
    await phaseIs(p, 'open');
    check('a tie on the opening roll asks for another', /both rolled 4/.test(await text(p, '.g-bgx-chip')), await text(p, '.g-bgx-chip'));
    await p.keyboard.press('Space');
    const opened = await phaseIs(p, 'roll');
    await p.screenshot({ path: `${OUT}/opening.png` });
    check('5 against 3: you go first, and roll again for your move', opened && (await text(p, '.g-bgx-chip')) === 'You rolled 5, the bot 3. You go first: roll again.', await text(p, '.g-bgx-chip'));
    await p.evaluate(() => { window.__bgxDice = [[5, 3]]; });
    await p.keyboard.press('Space');
    check('the new roll is the one you play', await phaseIs(p, 'move') && /Your moveYou rolled 5 and 3/.test(await text(p, '.g-bgx-turn')), await text(p, '.g-bgx-turn'));
    const dock = await p.evaluate(() => [[...document.querySelectorAll('.g-bgx-die')].map(d => d.dataset.v).join(','), document.querySelector('.g-bgx-dl').textContent]);
    check('the dock shows the dice and the moves left', dock[0] === '5,3' && /Two moves left/.test(dock[1]), dock.join(' | '));
    check('the instruction says what to do', /Pick a glowing checker/.test(await text(p, '.g-bgx-chip')), await text(p, '.g-bgx-chip'));
    await p.click('.g-bgx-dock .g-btn:text("How to play")');
    const twice1 = await said2(p, '.g-bgx-help'), away1 = await shown(p);
    await p.getByText('Back to the game').click();
    check('How to play in the middle of a game: nothing it says is behind it as well, and the game goes on where it was', twice1.card.length > 12 && !twice1.both.length && away1 === 'hidden,hidden' && await shown(p) === 'visible,visible' && (await ds(p)).phase === 'move', JSON.stringify(twice1.both));

    // Last here, for WebKit's sake (see PHONE).
    await p.click('.g-bgx-dock .g-btn:text("How to play")');
    for (const [width, height] of [[1920, 855], [1536, 730]]) {
      await p.setViewportSize({ width, height });
      await p.waitForTimeout(500);
      const laid = await p.evaluate(() => { const c = document.querySelector('.g-bgx-help'), t = [...c.querySelectorAll('section')].map(e => e.getBoundingClientRect()), at = k => new Set(t.map(r => Math.round(r[k]))).size; return { across: at('left'), down: at('top'), below: c.scrollHeight - c.clientHeight }; });
      check(`How to play in a window of ${width} by ${height}: three across, two down, nothing to scroll for`, laid.across === 3 && laid.down === 2 && laid.below <= 0, JSON.stringify(laid));
    }
    await ctx.close();
  }

  // ---------- moving: a click, a drag, undo, the keys ----------
  if (want('moves')) {
    const { ctx, p } = await begin(b, src, 'moves');
    await p.evaluate(() => { window.__bgxOpen = [[5, 3]]; window.__bgxDice = [[5, 3]]; });
    await p.keyboard.press('Space'); await phaseIs(p, 'roll');
    await p.keyboard.press('Space'); await phaseIs(p, 'move');
    const fit = await space(p);
    check('the board fills the space, nothing drawn over it or its numbers', big(fit), JSON.stringify(fit));
    await tapAt(p, await spot(p, 12));
    check('a picked checker shows where it can go', /^From 13, pick where it goes: 3, 5 or both for 8$/.test(await text(p, '.g-bgx-chip')), await text(p, '.g-bgx-chip'));
    await follow(p);
    await tapAt(p, await spot(p, 7));
    let d = await ds(p);
    check('a click on a lit point moves it there: 13 to 8', d.board.played === 1 && d.board.b[0][12] === 4 && d.board.b[0][7] === 4, JSON.stringify(d.board.b[0]));
    await p.waitForTimeout(1600);
    let ways = await travelled(p);
    check('it goes point by point, down the left edge and along your side, and no other checker moves', JSON.stringify(ways) === '[[12,11,10,9,8,7]]', JSON.stringify(ways));
    const from = await spot(p, 12), to = await spot(p, 9);
    await p.mouse.move(...from); await p.mouse.down(); await p.mouse.move(from[0] + 10, from[1] - 20, { steps: 4 }); await p.mouse.move(...to, { steps: 8 }); await p.mouse.up();
    await p.waitForTimeout(200);
    d = await ds(p);
    check('a checker dragged to a lit point goes there: 13 to 10', d.board.played === 2 && d.board.b[0][9] === 1, JSON.stringify(d.board.b[0]));
    check('with both dice played the instruction says Done', /Press Done/.test(await text(p, '.g-bgx-chip')) && !(await p.evaluate(() => document.querySelector('.g-bgx-dock .g-main').disabled)));
    await p.keyboard.press('u');
    d = await ds(p);
    check('U takes the last move back', d.board.played === 1 && d.board.b[0][9] === 0 && d.board.b[0][12] === 4, JSON.stringify(d.board.b[0]));
    // Regression: from point to point the line kept the very same words, nothing new for a screen reader to say.
    const lines = [];
    for (const k of ['ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowDown']) { await p.keyboard.press(k); lines.push(await text(p, '.g-bgx-chip')); }
    check('with the arrows the line names each point as it comes up, and the place', new Set(lines.slice(0, 3)).size === 3 && lines.every(l => /^From \d+( to \d+(, a hit)?\. Enter plays it\.|, pick where it goes: )/.test(l)), lines.join(' | '));
    await p.keyboard.press('Enter');
    await p.waitForTimeout(150);
    check('the arrows pick a checker and a place, Enter moves it', (await played(p)) === 2);
    // Regression: a button pressed with the mouse kept the keys, so Enter pressed it again.
    await p.click('.g-bgx-dock .g-btn:text("Undo")');
    await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowDown'); await p.keyboard.press('Enter');
    await p.waitForTimeout(150);
    check('and just the same after Undo with the mouse', (await played(p)) === 2, `${await played(p)} played`);
    await p.waitForTimeout(1200);
    await follow(p);
    // Regression: the bot's toss was only looked for in its own turn, and a slow machine saw a plain drop instead.
    await p.evaluate(() => { const post = Worker.prototype.postMessage; Worker.prototype.postMessage = function (q) { if (q.kind !== 'toss' || document.querySelector('.g-bgx').dataset.phase !== 'bot') post.call(this, q); }; window.__freely = () => { Worker.prototype.postMessage = post; }; });
    await p.waitForTimeout(2500);
    // Its 4 and 2 hit your checker on 21 with one of its own and bring another beside it.
    await p.evaluate(() => { window.__bgxDice = [[4, 2]]; });
    await p.keyboard.press('Space');
    check('Done (Space) hands over to the bot, which rolls and plays, then it is your roll', await phaseIs(p, 'roll'));
    const thrown = await p.evaluate(() => { __freely(); return Math.min(...__dice.flat().map(d => d[2])); });
    check('the bot\'s dice come in over its rail, worked out during your turn', thrown < -0.35, `from ${thrown.toFixed(2)} m`);
    ways = await travelled(p, 1);
    const hit = (await travelled(p, 0)).length;
    d = await ds(p);
    let stray = await astray(p);
    check('and every checker on the board lies in its place', stray < 0.5, `${stray.toFixed(2)} mm`);
    check('the bot\'s checkers go point by point the other way round', ways.length > 0 && ways.every(w => w.length > 1 && w.every((at, k) => !k || at === w[k - 1] + 1)), JSON.stringify(ways));
    check('and of yours only the ones it hit move, to the bar', hit === d.board.b[0][24], `${hit} moved, ${d.board.b[0][24]} on the bar`);
    await p.click('.g-bgx-tab');
    const list = await p.evaluate(() => [...document.querySelectorAll('.g-bgx-drawer li')].map(l => l.textContent));
    check('MOVES opens on every turn in plain words', list.length === 3 && list[0] === 'Opening roll: you 5, bot 3' && /^You rolled 5 and 3: \d+ to \d+/.test(list[1]) && /^Bot rolled /.test(list[2]) && !list.some(l => /[/*]/.test(l)), list.join(' | '));
    await p.screenshot({ path: `${OUT}/moves-open.png` });
    await p.click('.g-bgx-tab');
    check('and closes again', await p.evaluate(() => document.querySelector('.g-bgx-drawer').hidden));
    const cards = await p.evaluate(() => [document.querySelector('.g-you em').textContent, document.querySelector('.g-them em').textContent]);
    check('each card counts its pips TO GO', /^(\+\d+)?\d+TO GO$/.test(cards[0]) && /^(\+\d+)?\d+TO GO$/.test(cards[1]), cards.join(' | '));

    // ---------- two hits in one go: to the point one by one, each checker hit to the bar, nothing else ----------
    await setRoll(p, { 13: 5, 8: 3, 6: 7 }, { 21: 1, 18: 1, 6: 13 }, [3, 1]);
    await follow(p);
    await move(p, 7, 3);
    await p.waitForTimeout(3200);
    ways = await travelled(p);
    d = await ds(p);
    // Those hit are carried over to the bar, across whatever points lie between: only where each lay counts.
    ways = [ways.find(w => w[0] === 7), ...ways.filter(w => w[0] !== 7).map(w => w[0]).sort()];
    stray = await astray(p);
    check('and every checker is in its place again', stray < 0.5, `${stray.toFixed(2)} mm`);
    check('8 to 7 to 4 hits twice: each checker hit goes to the bar, yours goes on point by point, no other moves', d.board.b[1][24] === 2 && JSON.stringify(ways) === '[[7,6,5,4,3],3,6]', JSON.stringify(ways));

    // ---------- the keys in the middle of a drag ----------
    // Regression: the drag still went on, and letting go sent the checker back to where it had been before the move.
    await setRoll(p, { 13: 5, 8: 3, 6: 7 }, { 24: 2, 13: 5, 8: 3, 6: 5 }, [3, 1]);
    await follow(p);
    const lift = await spot(p, 5);
    await p.mouse.move(...lift); await p.mouse.down(); await p.mouse.move(lift[0] + 40, lift[1] - 60, { steps: 5 });
    await p.keyboard.press('ArrowDown'); await p.keyboard.press('Enter');
    await p.waitForTimeout(1500);
    await p.mouse.up();
    await p.waitForTimeout(600);
    stray = await astray(p);
    check('a move played with the keys while a checker is dragged: it lies where it was moved to', (await played(p)) === 1 && stray < 0.5, `${await played(p)} played, ${stray.toFixed(2)} mm`);
    await p.evaluate(() => __unfollow());

    await ctx.close();
  }

  // ---------- on the bar against a closed home: no roll is asked for, on either side ----------
  if (want('rules')) {
    const { ctx, p, was } = await begin(b, src, 'rules');
    const home = { 1: 2, 2: 2, 3: 2, 4: 2, 5: 2, 6: 2 };
    await p.evaluate(([y, t]) => { window.__bgxDice = [[2, 1]]; __bgx.set([y, t]); }, [side({ 25: 1, 13: 14 }), side({ ...home, 24: 3 })]);
    let d = await ds(p);
    check('with you on the bar and the bot\'s home closed, no roll is asked for and it says why', d.phase === 'pass' && /home is closed, so you cannot come in/.test(await text(p, '.g-bgx-chip')) && await p.evaluate(() => document.querySelector('.g-bgx-dock .g-main').disabled), await text(p, '.g-bgx-chip'));
    check('and the bot plays by itself', await phaseIs(p, 'bot', 'botmove'));
    await setRoll(p, { ...home, 13: 3 }, { 25: 1, 13: 14 }, [2, 1]);
    await move(p, 12, 10); await move(p, 10, 9);
    await p.keyboard.press('Space');
    await p.waitForTimeout(200);
    d = await ds(p);
    check('with the bot on the bar and your home closed, it is your roll again at once', d.phase === 'roll' && /Your home is closed, so the bot cannot come in/.test(await text(p, '.g-bgx-chip')), await text(p, '.g-bgx-chip'));

    // ---------- the hint, on a level that counts: asked twice, then the game no longer counts ----------
    await setRoll(p, { 24: 2, 13: 5, 8: 3, 6: 5 }, { 24: 2, 13: 5, 8: 3, 6: 5 }, [3, 1]);
    await p.keyboard.press('h');
    check('the first Hint says the game would no longer count', /will not count/.test(await text(p, '.g-bgx-chip')) && (await ds(p)).hinted === 'false', await text(p, '.g-bgx-chip'));
    await p.keyboard.press('h');
    await p.waitForFunction(() => /^Hint: /.test(document.querySelector('.g-bgx-chip').textContent), null, { timeout: 8000 }).catch(() => {});
    check('the second shows the best play, in plain words', /^Hint: (8 to 5, 6 to 5|6 to 5, 8 to 5)$/.test(await text(p, '.g-bgx-chip')) && (await ds(p)).hinted === 'true', await text(p, '.g-bgx-chip'));
    await p.screenshot({ path: `${OUT}/hint.png` });
    await p.click('.g-bgx-dock .g-btn:text("Hint")');
    await p.waitForTimeout(900);
    await p.keyboard.press('Enter');
    await p.waitForTimeout(150);
    check('after Hint with the mouse Enter plays the move picked, not Hint again', (await played(p)) === 1, `${await played(p)} played`);
    // Regression: any button of the mouse picked checkers up and put them down.
    await setRoll(p, { 24: 2, 13: 5, 8: 3, 6: 5 }, { 24: 2, 13: 5, 8: 3, 6: 5 }, [3, 1]);
    for (const i of [7, 4]) { await p.mouse.click(...await spot(p, i), { button: 'right' }); await p.waitForTimeout(140); }
    check('the right button of the mouse moves nothing', (await played(p)) === 0, `${await played(p)} played`);
    await setRoll(p, { 24: 2, 13: 5, 8: 3, 6: 5 }, { 24: 2, 13: 5, 8: 3, 6: 5 }, [3, 3]);
    await p.keyboard.press('h');
    const apart = await hintApart(p);
    check('a double\'s four numbers stand apart, none over another', apart.n === 4 && apart.gap >= 1, JSON.stringify(apart));
    await p.screenshot({ path: `${OUT}/hint-double.png` });

    // A gammon won after that hint: two points, and no achievement.
    await setRoll(p, { 1: 1 }, { 6: 15 }, [6, 5]);
    await move(p, 0, -1);
    let end = await endCard(p);
    check('the last checker off wins a gammon: 2 points', end.title === 'YOU WIN' && end.kind === 'GAMMON, 2 POINTS' && /2 : 0/.test(end.score), JSON.stringify(end));
    check('a win after a hint does not count', !(await won(p)), end.text);
    const twice2 = await said2(p, '.g-bgx-end'), away2 = await shown(p);
    check('nothing the end of the game says is on the board behind it as well; only Close, always in the heading, is there too', twice2.card.length > 8 && twice2.both.join() === 'close' && away2 === 'hidden,hidden', JSON.stringify(twice2));
    await p.screenshot({ path: `${OUT}/win.png` });
    await p.click('.g-bgx-end .g-main');
    await phaseIs(p, 'open');
    check('what is going on and the buttons are back with the next opening roll', await shown(p) === 'visible,visible' && await text(p, '.g-bgx-turn') === 'Opening roll');
    await setRoll(p, { 1: 1 }, { 6: 12 }, [6, 5]);
    await move(p, 0, -1);
    end = await endCard(p);
    check('a single game on Normal without a hint earns the achievement', end.kind === 'SINGLE GAME, 1 POINT' && await won(p), JSON.stringify(end));
    await p.waitForTimeout(900);
    const told = await lane(p);

    // Easy never counts.
    await p.click('.g-bgx-end .g-btn:text("Change level")');
    await start(p, 'easy');
    await setRoll(p, { 1: 1 }, { 6: 12 }, [2, 1]);
    await move(p, 0, -1);
    end = await endCard(p);
    check('a win on Easy says to win on Normal or Hard', /Win on Normal or Hard/.test(end.text), end.text);

    // ---------- the bot bears off its last checker and wins ----------
    await p.click('.g-bgx-end .g-main');
    await phaseIs(p, 'open');
    await setRoll(p, { 13: 15 }, { 1: 1 }, [2, 1]);
    await move(p, 12, 9);
    await p.evaluate(() => { window.__bgxDice = [[6, 5]]; });
    await p.keyboard.press('Space');
    end = await endCard(p);
    check('the bot bearing off its last checker wins; with none of yours off, a gammon', end.title === 'YOU LOSE' && end.kind === 'GAMMON, 2 POINTS', JSON.stringify(end));

    await p.keyboard.press('Escape');
    await p.waitForTimeout(600);
    const after = await house(p);
    // Regression: the card came up at once, under the game, and was gone long before the game was closed.
    await p.waitForTimeout(700);
    check('the achievement\'s card waits until one is back in the house', told === 'none' && await lane(p) === 'seen', `${told}, then ${await lane(p)}`);
    check('Esc closes it: the camera back where it was, me back, the house\'s buttons back', Math.hypot(...after.p.map((v, i) => v - was.p[i])) < 0.3 && after.fov === was.fov && !after.view && after.me && after.hud === was.hud, JSON.stringify([was, after]));
    const g1 = await frames(p); await p.waitForTimeout(500);
    check('and the room moves again', (await frames(p)) > g1);
    await ctx.close();
  }

  // ---------- one card at a time ----------
  if (want('ends')) {
    const { ctx, p } = await begin(b, src, 'ends');
    // Regression: the end card came up under How to play and took the keys, on a "Play again" nobody could see.
    await setRoll(p, { 13: 15 }, { 1: 1 }, [2, 1]);
    await move(p, 12, 9);
    await p.evaluate(() => { window.__bgxDice = [[6, 5]]; });
    await p.keyboard.press('Space');
    await p.click('.g-bgx-dock .g-btn:text("How to play")');
    await phaseIs(p, 'over');
    await p.waitForTimeout(2600);
    const over2 = await p.evaluate(() => ({ end: !!document.querySelector('.g-bgx-end'), keys: !!document.activeElement.closest('.g-bgx-help') }));
    await p.keyboard.press('Escape');
    await endCard(p);
    check('the game ending under How to play: its card waits, the keys stay on the help', !over2.end && over2.keys && await p.evaluate(() => document.activeElement.textContent) === 'Play again', JSON.stringify(over2));

    // ---------- resigned with the dice still in the cup ----------
    // Regression: the cup stayed in the air over the board of the next game.
    await p.click('.g-bgx-end .g-main');
    await phaseIs(p, 'open');
    await setRoll(p, { 24: 2, 13: 5, 8: 3, 6: 5 }, { 24: 2, 13: 5, 8: 3, 6: 5 }, [3, 1]);
    await p.evaluate(() => { const post = Worker.prototype.postMessage; Worker.prototype.postMessage = function (q) { if (q.kind !== 'pour') post.call(this, q); }; window.__freely = () => { Worker.prototype.postMessage = post; }; });
    await p.evaluate(b => __bgx.set(b), [side({ 24: 2, 13: 5, 8: 3, 6: 5 }), side({ 24: 2, 13: 5, 8: 3, 6: 5 })]);
    await follow(p);
    await p.keyboard.press('Space');
    await p.click('.g-bgx-dock .g-btn:text("Resign")'); await p.click('.g-bgx-dock .g-btn:text("Really resign?")');
    await p.waitForTimeout(700);
    const up = await p.evaluate(() => !__cupHome);
    await p.click('.g-bgx-end .g-main'); await p.waitForTimeout(900);
    const home = await p.evaluate(() => { __unfollow(); __freely(); return __cupHome; });
    check('resigned right after Roll, then Play again: the cup is back in its place', up && home, `in the air ${up}, then home ${home}`);

    // ---------- resigning asks first ----------
    await p.evaluate(() => { window.__bgxOpen = [[6, 1]]; });
    await p.keyboard.press('Space');
    await phaseIs(p, 'roll');
    await p.click('.g-bgx-dock .g-btn:text("Resign")');
    check('Resign asks first', (await text(p, '.g-bgx-dock')).includes('Really resign?') && !(await p.evaluate(() => document.querySelector('.g-bgx-end'))));
    await p.click('.g-bgx-dock .g-btn:text("Really resign?")');
    const end = await endCard(p);
    check('then the bot takes the game', end.title === 'YOU LOSE' && /resigned/.test(end.text), JSON.stringify(end));

    await ctx.close();
  }

  // ---------- Hard thinks in its worker: the page never stalls ----------
  if (want('hard')) {
    const { ctx, p } = await begin(b, src, 'hard', 'hard');
    await p.evaluate(() => { window.__bgxOpen = [[2, 6]]; __long.length = 0; });
    const t0 = Date.now();
    await p.keyboard.press('Space');
    const answered = await phaseIs(p, 'roll');
    const longest = await p.evaluate(() => Math.max(0, ...__long));
    check('Hard goes first on 6 against 2, rolls again and plays', answered, `${Date.now() - t0} ms`);
    check('and the page never stalls meanwhile', longest < 120, `longest task ${Math.round(longest)} ms`);
    await p.screenshot({ path: `${OUT}/hard.png` });

    // Closed with the dice still in the cup, then opened again.
    await p.evaluate(() => __loft.act('backgammon'));
    await start(p, 'normal');
    await p.keyboard.press('Space'); await p.waitForTimeout(700);
    await p.keyboard.press('Escape'); await p.waitForTimeout(1500);
    await p.evaluate(() => __loft.act('backgammon'));
    const fresh = await start(p, 'normal');
    await p.waitForTimeout(600);
    const sw = await swatches(p);
    check('another game later the cards still have their checkers', sw.every(s => s.off <= 16), JSON.stringify(sw));
    await p.evaluate(() => { window.__bgxOpen = [[6, 1]]; });
    await p.keyboard.press('Space'); await p.waitForTimeout(700);
    await p.setViewportSize({ width: 1100, height: 700 });
    const on = await phaseIs(p, 'roll');
    await p.waitForTimeout(300);
    const small = await space(p);
    check('closed in the middle of a roll it opens fresh, and a window resized in one keeps the board in view', fresh && on && big(small), JSON.stringify({ fresh, on, ...small }));
    await p.keyboard.press('Escape');
    await ctx.close();
  }

  if (want('phone')) {
    const { ctx, p } = await open(b, PHONE, src, 'phone');
    await p.evaluate(() => __loft.act('backgammon'));
    await p.waitForSelector('.g-bgx-pick', { timeout: 30000 });
    const fits = await p.evaluate(() => { const r = document.querySelector('.g-bgx-pick').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight && document.documentElement.scrollWidth <= innerWidth; });
    check('phone: the level picker fits the screen', fits);
    await p.tap('.g-bgx-levels label:nth-child(2)');
    await p.tap('.g-bgx-pick .g-main');
    await p.waitForTimeout(600);
    const sw = await swatches(p);
    check('phone: the cards\' checkers are the board\'s own colours', sw.every(s => s.off <= 16), JSON.stringify(sw));
    await p.evaluate(() => { window.__bgxOpen = [[6, 1]]; });
    await p.tap('.g-bgx-dock .g-main');
    await phaseIs(p, 'roll');
    await p.waitForTimeout(1000);
    let fit = await space(p);
    check('phone: the board, seen from above, fills the space between the cards and the buttons, nothing over it', big(fit), JSON.stringify(fit));
    await setRoll(p, { 25: 1, 24: 1, 13: 5, 8: 3, 6: 5 }, { 25: 1, 24: 1, 13: 5, 8: 3, 6: 5 }, [3, 1]);
    fit = await space(p);
    check('phone: nor with a checker on each side\'s bar and more to say', big(fit), JSON.stringify(fit));
    await setRoll(p, { 24: 2, 13: 5, 8: 3, 6: 5 }, { 24: 2, 13: 5, 8: 3, 6: 5 }, [6, 1]);
    await move(p, 12, 6, true);
    check('phone: a tap and a tap move a checker: 13 to 7', (await ds(p)).board.b[0][6] === 1, JSON.stringify((await ds(p)).board.b[0]));
    await p.screenshot({ path: `${OUT}/phone.png` });

    // Only Chrome can be sent two fingers.
    if (WHICH === 'chrome') {
      // Regression: a second finger took over the drag, and the first checker stayed hanging over the board.
      await setRoll(p, { 24: 2, 13: 5, 8: 3, 6: 5 }, { 24: 2, 13: 5, 8: 3, 6: 5 }, [6, 1]);
      await p.waitForTimeout(400);
      await follow(p);
      const cdp = await ctx.newCDPSession(p), [a, z] = [await spot(p, 12), await spot(p, 7)], at = ([x, y], id) => ({ x: Math.round(x), y: Math.round(y), id });
      const touch = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
      const lifted = [a[0] + 60, a[1] + 40];
      await touch('touchStart', at(a, 1)); await touch('touchMove', at([a[0] + 20, a[1] + 15], 1)); await touch('touchMove', at(lifted, 1));
      await touch('touchStart', at(lifted, 1), at(z, 2)); await p.waitForTimeout(120);
      await touch('touchEnd', at(lifted, 1)); await touch('touchEnd');
      await p.waitForTimeout(900);
      const stray = await astray(p);
      check('phone: a second finger while a checker is dragged: every checker is back in its place', stray < 0.5, `${stray.toFixed(2)} mm`);
    }
    await ctx.close();
  }

  if (want('side')) {
    const { ctx, p } = await open(b, { ...PHONE, viewport: { width: 844, height: 390 } }, src, 'side');
    await p.evaluate(() => __loft.act('backgammon'));
    await p.waitForSelector('.g-bgx-pick', { timeout: 30000 });
    const play = await p.evaluate(() => { const r = document.querySelector('.g-bgx-pick .g-main').getBoundingClientRect(); return r.bottom <= innerHeight; });
    await start(p, 'normal');
    await setRoll(p, { 25: 1, 24: 1, 13: 5, 8: 3, 6: 5 }, { 25: 1, 24: 1, 13: 5, 8: 3, 6: 5 }, [3, 1]);
    const fit = await space(p);
    check('a phone on its side: the panel down both sides, the board as big as the height allows between them', play && big(fit), JSON.stringify(fit));
    await p.screenshot({ path: `${OUT}/phone-side.png` });
    await ctx.close();
  }

  if (want('calm')) {
    const { ctx, p } = await open(b, { ...DESK, reducedMotion: 'reduce' }, src, 'calm');
    await p.evaluate(() => __loft.act('backgammon'));
    await start(p, 'normal');
    await p.evaluate(() => { window.__bgxOpen = [[3, 1]]; });
    const t0 = Date.now();
    await p.keyboard.press('Space');
    await phaseIs(p, 'roll');
    const took = Date.now() - t0;
    check('reduced motion: the dice simply drop, the roll is done within a second and a half', took < 1500, `${took} ms`);
    await ctx.close();
  }

  // ---------- the bot's network cannot be fetched ----------
  if (want('net')) {
    const { ctx, p } = await begin(b, src, 'no network', 'hard', r => r.abort());
    await p.evaluate(() => { window.__bgxOpen = [[2, 6]]; });
    await p.keyboard.press('Space');
    // Regression: the helper failed without a word, and "Bot is rolling" stayed for good; the hint the same.
    check('without the bot\'s network Hard still plays, as well as Normal does', await phaseIs(p, 'roll'), (await ds(p)).phase);
    await setRoll(p, { 24: 2, 13: 5, 8: 3, 6: 5 }, { 24: 2, 13: 5, 8: 3, 6: 5 }, [3, 1]);
    await p.keyboard.press('h'); await p.keyboard.press('h');
    await p.waitForFunction(() => /^Hint: /.test(document.querySelector('.g-bgx-chip').textContent), null, { timeout: 12000 }).catch(() => {});
    check('and Hint still shows a play', /^Hint: \d+ to \d+/.test(await text(p, '.g-bgx-chip')), await text(p, '.g-bgx-chip'));
    errs.splice(0, errs.length, ...errs.filter(e => !e.startsWith('no network') || !/bgnet|ERR_FAILED|Failed to (load|fetch)/.test(e)));
    await ctx.close();
  }

  // ---------- the games' own test page ----------
  if (want('page')) {
    const p = await b.newPage(), games = [];
    await p.goto(`${BASE}/dev/games.html`);
    for (const n of await p.evaluate(() => [...document.querySelectorAll('[data-game]')].map(e => e.dataset.game))) {
      await p.click(`[data-game="${n}"]`);
      await p.waitForTimeout(2500);
      games.push([n, await p.evaluate(() => /could not load|Setting up/.test(document.querySelector('.g-overlay').textContent))]);
      await p.keyboard.press('Escape');
    }
    // Regression: it offered backgammon, which has no house to be played in there.
    check('every game the test page offers opens there', games.length >= 2 && games.every(([, bad]) => !bad), JSON.stringify(games));
    await p.close();
  }

  // ---------- around the game: ready before the press, one board, given back, closed means closed ----------
  if (want('near')) {
    const { ctx, p } = await open(b, DESK, src, 'walk up');
    // What the page has: the game's files, the house's shaders, its pictures, and the pictures painted so far.
    const count = p => p.evaluate(() => { window.__painted = 0; const make = document.createElement; document.createElement = function (n, ...r) { if (n === 'canvas') __painted++; return make.call(this, n, ...r); }; });
    await count(p);
    const has = async (q = p) => ({ files: q.files.size, ...await q.evaluate(() => ({ shaders: __loft.renderer.info.programs.length, pictures: __loft.renderer.info.memory.textures, shapes: __loft.renderer.info.memory.geometries, painted: __painted })) });
    const go = (x, z, q = p) => q.evaluate(([x, z]) => __loft.pos.set(x, 0.1, z), [x, z]);
    // Until nothing more is added for a second and a half.
    const settled = async (q = p) => { let was = '', same = 0; for (let i = 0; i < 80 && same < 3; i++) { await q.waitForTimeout(500); const now = JSON.stringify(await has(q)); same = now === was ? same + 1 : 0; was = now; } return JSON.parse(was); };
    const later = ms => p.evaluate(ms => { const now = performance.now.bind(performance); performance.now = () => now() + ms; }, ms);
    check('far from the balcony nothing of the game is fetched', !p.files.size, `${p.files.size} files`);

    // Regression: the range, which is built behind the scenes, went on being built into the opening of the game.
    await p.evaluate(() => __loft.act('backgammon'));
    await p.waitForSelector('.g-bgx-pick', { timeout: 30000 });
    await p.waitForTimeout(1500);
    const alone = await has();
    await p.evaluate(() => { window.__range = __loft.range.load(); __range.catch(() => {}); });
    await p.waitForTimeout(3000);
    const still = await has();
    check('while the game is open nothing else is built', still.shaders === alone.shaders && still.shapes === alone.shapes && still.pictures <= alone.pictures + 1, JSON.stringify([alone, still]));
    await p.keyboard.press('Escape');
    await p.evaluate(() => __range.then(() => 1));
    await go(0, 0); await p.waitForTimeout(100); await later(31000);
    const far = await settled();
    await go(14.5, -15.6);
    const near = await settled();
    await p.evaluate(() => { __long.length = 0; __loft.act('backgammon'); });
    await p.waitForSelector('.g-bgx-pick', { timeout: 30000 });
    const pressed = await has(), held = await p.evaluate(() => Math.round(Math.max(0, ...__long)));
    // Regression: all of it was fetched, built and compiled after the press, and the house stood still meanwhile.
    // The press draws only the start card's own small things: two faces, a die, its three pictures.
    check('on the balcony the game is made ready, and the press has nothing left to fetch or build', near.files > 6 && pressed.files === near.files && pressed.shaders === near.shaders && pressed.painted - near.painted <= 6, `${JSON.stringify([near, pressed])}, longest task ${held} ms`);

    // Regression: a closed game had the page work out its next roll, 200 ms of it, after it was gone.
    await p.evaluate(() => { __sums = 0; });
    await p.click('.g-bgx-pick .g-main');
    await p.keyboard.press('Escape');
    await p.waitForTimeout(900);
    check('closed right after Play the page works nothing out any more', await p.evaluate(() => __sums === 0), `${await p.evaluate(() => __sums)} sums`);

    await go(0, 0);
    await p.waitForTimeout(300);
    const kept = await has();
    await later(31000);
    await p.waitForTimeout(600);
    const back = await has();
    check('half a minute away from it, it is given back', kept.shapes > back.shapes && kept.pictures > back.pictures + 2 && kept.shaders > back.shaders + 3, JSON.stringify([far, kept, back]));

    // Off again while it is being made: it stops there.
    await go(14.5, -15.6);
    await p.waitForFunction(n => __loft.renderer.info.programs.length > n, back.shaders, { timeout: 30000, polling: 5 });
    await go(0, 0); await p.waitForTimeout(60); await later(31000);
    const half = await settled();
    check('left while it is being made, nothing stays behind', half.shaders <= back.shaders && half.shapes <= back.shapes + 2 && half.pictures <= back.pictures + 2, JSON.stringify([back, half]));

    // Pressed from afar, closed at once, pressed again. Regression: the first board was built to its end behind the second.
    await p.evaluate(() => { __painted = 0; __loft.act('backgammon'); });
    await p.waitForFunction(() => document.querySelector('.g-bgx-c'), null, { timeout: 20000 });
    await p.waitForTimeout(150);
    await p.keyboard.press('Escape');
    await p.evaluate(() => __loft.act('backgammon'));
    await p.waitForSelector('.g-bgx-pick', { timeout: 30000 });
    await p.waitForTimeout(2500);
    const twice = await p.evaluate(() => __painted), one = near.painted - far.painted;
    check('closed while it is being made and opened again: one board is made, not two', twice < one + 16, `${twice} pictures painted, ${one} for one board`);

    await p.keyboard.press('Escape');
    await ctx.close();

    // 85 MB more for walking past the table is too much for a phone with little memory: there only the files are fetched.
    for (const memory of [8, 4]) {
      const { ctx, p } = await open(b, { ...PHONE, memory }, src, `a phone of ${memory} GB`);
      await count(p);
      // The range, built in spare moments, is counted before, not in between.
      await p.evaluate(() => __loft.range.load().then(() => 1, () => 1));
      const far = await settled(p);
      await go(14.5, -15.6, p);
      const near = await settled(p), made = near.shaders > far.shaders;
      await p.evaluate(() => { __long.length = 0; __loft.act('backgammon'); });
      const opens = await p.waitForSelector('.g-bgx-pick', { timeout: 30000 }).then(() => true, () => false);
      check(`beside the table a phone of ${memory} GB ${memory > 4 ? 'makes the board' : 'only fetches the files'}, and the press opens the game`, near.files > 6 && made === memory > 4 && opens,
        `${JSON.stringify([far, near, await has(p)])}, longest task ${await p.evaluate(() => Math.round(Math.max(0, ...__long)))} ms`);
      await ctx.close();
    }
  }

  // ---------- a lost graphics context ----------
  if (want('lost')) {
    const looks = async p => { const { points } = (await ds(p)).spots, out = []; for (const i of [5, 18, 12]) out.push(await colour(p, points[i], 16)); return [...out, await colour(p, [40, 400], 40)].flat(); };
    const lose = p => p.evaluate(async () => {
      const gl = document.querySelector('canvas.g-bgx-c')?.getContext('webgl2') || __loft.renderer.getContext(), ext = gl.getExtension('WEBGL_lose_context');
      ext.loseContext(); await new Promise(r => setTimeout(r, 400)); const lost = gl.isContextLost(); ext.restoreContext(); return lost;
    });
    const { ctx, p } = await begin(b, src, 'lost');
    await p.waitForTimeout(900);
    const lit = await looks(p);
    // The board is as it was there, three seconds running, so not the old picture. Its light is made again a little at a
    // time, which takes WebKit 8 s here.
    const asLit = async p => { let apart = 255, right = 0; for (let i = 0; i < 20 && right < 3; i++) { await p.waitForTimeout(1000); const again = await looks(p); apart = Math.max(...lit.map((v, k) => Math.abs(v - again[k]))); right = apart <= 16 ? right + 1 : 0; } return [right === 3, apart]; };
    // Regression: it came back without the reflections, the board almost black.
    const gone = await lose(p), [right, apart] = await asLit(p);
    await p.screenshot({ path: `${OUT}/restored.png` });
    check('a lost graphics context: the board and the room behind it come back as they were', gone && right, `lost ${gone}, ${apart} of 255`);
    await p.keyboard.press('Escape');
    await p.waitForTimeout(300);
    await ctx.close();

    // Regression: lost while the board was being made, it was dark for the rest of the visit.
    const walkUp = async costs => {
      const { ctx, p } = await open(b, DESK, src, 'lost');
      await p.route(u => /\/games\/bg(lamp|view)\.js$/.test(new URL(u).pathname), async r => r.fulfill({ body: shape(await get(r.request().url())).replace('await stage.ready(rest);', 'window.__making = (window.__making || 0) + 1; window.__costs?.(); $& window.__built = true;'), contentType: 'text/javascript; charset=utf-8' }));
      await p.evaluate(costs => {
        const ext = __loft.renderer.getContext().getExtension('WEBGL_lose_context');
        if (costs) window.__costs = () => { ext.loseContext(); setTimeout(() => ext.restoreContext(), 300); };
        __loft.pos.set(14.5, 0.1, -15.6); __loft.yaw = -1.1;
      }, costs);
      return { ctx, p };
    };
    for (const [when, there] of [['its shaders being built', () => window.__making], ['its first pictures being drawn', () => window.__built]]) {
      const { ctx, p } = await walkUp(false);
      await p.waitForFunction(there, null, { timeout: 60000, polling: 5 });
      const made = await p.evaluate(() => __making), gone = await lose(p);
      await p.waitForTimeout(6000);
      await p.evaluate(() => __loft.act('backgammon'));
      await start(p, 'normal');
      const [right, apart] = await asLit(p);
      await p.screenshot({ path: `${OUT}/lost-making.png` });
      check(`a graphics context lost while the board is made, ${when}: it is made again and looks as ever`, gone && right, `lost ${gone}, ${apart} of 255, made ${made}, then ${await p.evaluate(() => __making)} times`);
      await ctx.close();
    }
    // Regression: where the making itself costs the context it was begun again without end, the house black each time.
    {
      const { ctx, p } = await walkUp(true);
      await p.waitForFunction(() => window.__making > 1, null, { timeout: 60000 }).catch(() => {});
      await p.waitForTimeout(8000);
      const tries = await p.evaluate(() => { __costs = null; const n = __making; __loft.act('backgammon'); return n; });
      await start(p, 'normal');
      const [right, apart] = await asLit(p);
      check('a graphics context lost at every making: tried twice, then left to the press, which gets the board', tries === 2 && right, `made ${tries} times before the press, ${apart} of 255`);
      await ctx.close();
    }
    // The loss itself; and WebKit says so when three gives back what went with it.
    errs.splice(0, errs.length, ...errs.filter(e => !/CONTEXT_LOST_WEBGL|Context Lost|does not belong to this context/i.test(e)));
  }

  await b.close();
  check('no error on the page', errs.length === 0, errs.slice(0, 4).join(' | '));
  const failed = results.filter(r => !r).length;
  console.log(failed ? `${failed} FAILED` : `ALL ${results.length} PASS`);
  process.exit(failed ? 1 : 0);
})();
