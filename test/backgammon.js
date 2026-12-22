// Backgammon at the balcony table in a real Chrome: the way in (the house in sight all along, the camera going to the
// table in one move, the board there before the levels are), the room held behind the game, the camera put back on
// close, the level picker, the opening roll, a home closed to a checker on the bar, moves by click, by drag and by keys,
// each checker followed on its way round the board, undo, the plain-words MOVES tab, TO GO and the lead, the hint and what it costs,
// the achievement (Normal and Hard only, never after a hint), a gammon, resigning, the bot winning, Hard answering in
// its worker without stalling the page, the board big and never under the panel on a laptop, a phone and a phone on its
// side, the cards' checkers matching the board's, closing or resizing in the middle of a roll, and reduced motion.
//   LOFT_URL=http://127.0.0.1:8870 node test/backgammon.js [outdir]
const http = require('http');
const pw = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const { launch } = require('./quiet');
const OUT = process.argv[2] || 'test-output/backgammon';
require('fs').mkdirSync(OUT, { recursive: true });
const BASE = process.env.LOFT_URL || 'http://127.0.0.1:8810';
const results = [], errs = [];
const check = (name, ok, detail = '') => { results.push(ok); console.log(`${name}: ${detail} ${ok ? 'PASS' : 'FAIL'}`); };
const DESK = { viewport: { width: 1280, height: 800 } };
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
const OUTSIDE = /youtube|google|gstatic|ytimg|ggpht|doubleclick|open-meteo/;
const get = url => new Promise((res, rej) => http.get(url, r => { let s = ''; r.on('data', d => { s += d; }); r.on('end', () => res(s)); }).on('error', rej));

// The game as served, with two hooks: the dice can be loaded (`__bgxDice`, `__bgxOpen`), and a position set up as
// your turn to roll. Everything else runs as it ships.
const HOOK = `
  window.__bgx = {
    set(b) { cancel(); st = { b }; startSt = st; roll = null; seqs = []; played = []; sel = null; aim = null; hintMoves = []; said = ''; view.place(st); view.clearDice(); yourTurn(); },
  };
`;
const AT = '  api.score(tally.you, tally.them);\n\n  return {';
const shape = s => s.replaceAll('\r\n', '\n');
function rig(served) {
  const src = shape(served);
  if (!src.includes(AT) || !src.includes('B.rollDice()') || !src.includes('a = r6(), b = r6()')) throw new Error('backgammon.js has changed shape: the test hooks have no place to go');
  return src.replace(AT, HOOK + AT).replaceAll('B.rollDice()', '(window.__bgxDice?.shift() || B.rollDice())').replace('a = r6(), b = r6()', '[a, b] = window.__bgxOpen?.shift() || [r6(), r6()]');
}
// A side's points from { point: count } (its own numbering, 25 the bar).
const side = m => { const a = new Array(25).fill(0); for (const [k, n] of Object.entries(m)) a[+k - 1] = n; return a; };

async function open(b, opts, src, tag) {
  const ctx = await b.newContext(opts), p = await ctx.newPage();
  p.on('pageerror', e => errs.push(`${tag}: ${e.message}`));
  p.on('console', m => { if (m.type() === 'error' && !/favicon/.test(m.text()) && !OUTSIDE.test(m.location()?.url || '')) errs.push(`${tag}: ${m.text().slice(0, 160)}`); });
  await p.route(u => new URL(u).pathname.endsWith('/games/backgammon.js'), r => r.fulfill({ body: src, contentType: 'text/javascript; charset=utf-8' }));
  await p.goto(`${BASE}/?auto&q=${opts.isMobile ? 'medium' : 'high'}`);
  await p.waitForFunction(() => window.__loft && __loft.renderer.info.render.calls > 0, null, { timeout: 120000 });
  await p.evaluate(() => { const g = document.getElementById('gate'); if (g) g.style.display = 'none'; });
  await p.waitForTimeout(800);
  await p.evaluate(() => { window.__long = []; new PerformanceObserver(l => { for (const e of l.getEntries()) __long.push(e.duration); }).observe({ type: 'longtask', buffered: false }); });
  return { ctx, p };
}
const ds = p => p.evaluate(() => { const w = document.querySelector('.g-bgx'); return { phase: w.dataset.phase, hinted: w.dataset.hinted, level: w.dataset.level, board: JSON.parse(w.dataset.board || 'null'), spots: JSON.parse(w.dataset.spots || 'null') }; });
const phaseIs = (p, ...ph) => p.waitForFunction(ph => ph.includes(document.querySelector('.g-bgx')?.dataset.phase), ph, { timeout: 20000 }).then(() => true, () => false);
const text = (p, q) => p.evaluate(q => document.querySelector(q)?.textContent || '', q);
const frames = p => p.evaluate(() => __loft.renderer.info.render.frame);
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
// Sets up a position and rolls the loaded dice: your turn to move.
async function setRoll(p, you, them, dice) {
  await p.evaluate(([y, t, d]) => { window.__bgxDice = [d]; __bgx.set([y, t]); }, [side(you), side(them), dice]);
  await p.click('.g-bgx-dock .g-main');
  return phaseIs(p, 'move', 'stuck');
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
// Every line of a card, and those of them that can be read behind it as well. A number on its own is not one.
const said2 = (p, q) => p.evaluate(q => {
  const card = document.querySelector(q), lines = { in: new Set(), out: new Set() }, all = document.createTreeWalker(document.querySelector('.g-overlay'), NodeFilter.SHOW_TEXT);
  while (all.nextNode()) {
    const n = all.currentNode, text = n.data.trim().toLowerCase();
    if (/[a-z]/.test(text) && n.parentElement.checkVisibility({ visibilityProperty: true, opacityProperty: true })) lines[card.contains(n) ? 'in' : 'out'].add(text);
  }
  return { card: [...lines.in], both: [...lines.in].filter(t => lines.out.has(t)) };
}, q);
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
// Follows every checker from now on: where each is, [x, y, z] in board metres, on every frame drawn.
const follow = p => p.evaluate(async () => {
  const { Object3D } = await import('three'), was = Object3D.prototype.updateMatrixWorld;
  window.__paths = [];
  Object3D.prototype.updateMatrixWorld = function (f) {
    if (this.isScene) { const c = this.children.filter(o => o.userData.side !== undefined); if (c.length === 30) { window.__paths.push(c.map(o => o.position.toArray())); window.__sides = c.map(o => o.userData.side); } }
    return was.call(this, f);
  };
  window.__unfollow = () => { Object3D.prototype.updateMatrixWorld = was; return window.__paths; };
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
  const b = await launch(pw.chromium, { channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });

  {
    const { ctx, p } = await open(b, DESK, src, 'desk');
    // Coming along the balcony from the west: the longest way round, past the glass wall.
    await p.evaluate(() => { __loft.pos.set(14.5, 0.1, -15.6); __loft.yaw = -1.1; });
    await p.waitForTimeout(1500);
    const before = await p.evaluate(() => { const c = __loft.camera; return { p: c.position.toArray(), fov: c.fov, view: !!c.view?.enabled, hud: getComputedStyle(document.getElementById('ctl')).visibility }; });
    // Every frame from the press of E: the overlay's own colour, how far the camera still has to go, the board, the levels.
    await p.evaluate(() => {
      window.__way = [];
      const watch = () => { const o = document.querySelector('.g-overlay'), c = document.querySelector('.g-bgx-c');
        if (o) __way.push({ t: performance.now(), dark: getComputedStyle(o).backgroundColor !== 'rgba(0, 0, 0, 0)', at: __loft.camera.position.toArray(), board: c ? +getComputedStyle(c).opacity : 0, card: !!document.querySelector('.g-card') });
        if (__way.length < 3000 && !__way.at(-1)?.card) requestAnimationFrame(watch); };
      watch();
      __loft.act('backgammon');
    });
    await p.waitForSelector('.g-bgx-pick', { timeout: 30000 });
    const way = await p.evaluate(() => __way), stop = way.at(-1).at, off = way.map(w => Math.hypot(...w.at.map((v, k) => v - stop[k])));
    check('the house stays in sight from the first moment, never a black screen', way.every(w => !w.dark), `${way.length} frames`);
    check('the camera goes to the table in one move, never back', off.every((d, i) => !i || d <= off[i - 1] + 1e-6) && off[0] > 0.8 && off.filter((d, i) => i && d < off[i - 1]).length > 8, `${off[0].toFixed(2)} m`);
    check('and stays on the balcony, in front of the glass wall', way.every(w => w.at[2] < -15.15), `z ${Math.max(...way.map(w => w.at[2])).toFixed(2)}`);
    const half = way.filter(w => w.board > 0 && w.board < 1).map(w => w.t);
    check('the board takes the place of the house\'s own in a blink, never one long seen through the other', !half.length || half.at(-1) - half[0] < 200, `${half.length} frames, ${half.length ? Math.round(half.at(-1) - half[0]) : 0} ms`);
    check('the board is there before the levels come up', way.every(w => !w.card || w.board === 1) && way.at(-2).board === 1);
    await p.waitForTimeout(700);
    const room = await p.evaluate(() => {
      const c = __loft.camera, o = document.querySelector('.g-overlay');
      return { at: Math.hypot(c.position.x - 15, c.position.z + 16.6), up: c.position.y, fov: c.fov, offset: !!c.view?.enabled, me: __loft.me.root.visible,
        clear: getComputedStyle(o).backgroundColor, hud: getComputedStyle(document.getElementById('ctl')).visibility, prompt: getComputedStyle(document.getElementById('prompt')).visibility };
    });
    check('the room shows round the board: the house camera sits over the balcony table, I am out of the picture, the overlay is clear', room.at < 1.6 && room.up > 1 && room.up < 2.6 && room.fov !== before.fov && room.offset && !room.me && room.clear === 'rgba(0, 0, 0, 0)', JSON.stringify(room));
    check('and the house\'s own buttons and prompt are out of the way', room.hud === 'hidden' && room.prompt === 'hidden', JSON.stringify(room));
    const f1 = await frames(p); await p.waitForTimeout(700); const f2 = await frames(p);
    check('the room holds still behind the game', f2 === f1, `frames ${f1}, ${f2}`);
    const start0 = await p.evaluate(() => { const c = document.querySelector('.g-bgx-pick'), [a, z] = [...c.querySelectorAll('.g-btn')].map(e => e.getBoundingClientRect()); return { levels: [...c.querySelectorAll('label')].map(l => l.querySelector('b').textContent + (l.querySelector('input').checked ? '*' : '')).join('|'), words: c.innerText.split(/\s+/).length, says: /achievement|hint/i.test(c.innerText), even: a.width === z.width && a.height === z.height && a.top === z.top }; });
    check('three levels, Normal picked at first, in few words and none about the achievement; Play and How to play one size', start0.levels === 'Easy|Normal*|Hard' && start0.words < 36 && !start0.says && start0.even, JSON.stringify(start0));
    await drawn(p, 3, '.g-bgx-pick');
    const twice = await said2(p, '.g-bgx-pick');
    check('nothing the start screen says is on the board behind it as well', twice.card.length > 8 && !twice.both.length, JSON.stringify(twice));
    const shown = () => p.evaluate(() => ['.g-bgx-turn', '.g-bgx-dock'].map(q => getComputedStyle(document.querySelector(q)).visibility).join());
    check('and neither what is going on nor the buttons of the game show yet', await shown() === 'hidden,hidden', await shown());
    const reached = new Set();
    for (let i = 0; i < 12; i++) { await p.keyboard.press('Tab'); reached.add(await p.evaluate(() => { const e = document.activeElement; return e.closest('.g-bgx-pick') ? e.value || e.textContent : e.closest('.g-head') ? e.textContent : e.className || e.tagName; })); }
    check('Tab goes round the start screen and Close, nothing else', ['normal', 'Play', 'How to play', 'Close'].every(k => reached.delete(k)) && [...reached].every(k => k === 'BODY'), [...reached].join('|'));
    await p.screenshot({ path: `${OUT}/picker.png` });

    await p.click('.g-bgx-pick .g-btn:text("How to play")');
    await drawn(p, 6, '.g-bgx-help');
    const help = await p.evaluate(() => [...document.querySelectorAll('.g-bgx-help h3')].map(e => e.textContent));
    check('How to play: bringing them home, rolling, landing, hitting, taking them off, winning, each with its picture', help.join('|') === 'Bring them home|Roll and move|Where you can land|Hit a lone checker|Take them off|Win', help.join('|'));
    await p.screenshot({ path: `${OUT}/help.png` });
    for (const [width, height] of [[1920, 855], [1536, 730]]) {
      await p.setViewportSize({ width, height });
      await p.waitForTimeout(500);
      const laid = await p.evaluate(() => { const c = document.querySelector('.g-bgx-help'), t = [...c.querySelectorAll('section')].map(e => e.getBoundingClientRect()), at = k => new Set(t.map(r => Math.round(r[k]))).size; return { across: at('left'), down: at('top'), below: c.scrollHeight - c.clientHeight }; });
      check(`How to play in a window of ${width} by ${height}: three across, two down, nothing to scroll for`, laid.across === 3 && laid.down === 2 && laid.below <= 0, JSON.stringify(laid));
    }
    await p.setViewportSize(DESK.viewport);
    await p.getByText('Back to the game').click();
    check('back from How to play the keys are on Play again', await p.evaluate(() => document.activeElement.textContent) === 'Play');
    await p.waitForTimeout(300);

    // ---------- the opening roll: the higher number goes first, and rolls again ----------
    await p.evaluate(() => { window.__bgxOpen = [[4, 4], [5, 3]]; });
    const laid0 = JSON.stringify((await ds(p)).spots.frame);
    check('Play starts on the opening roll', await start(p, 'normal'));
    await p.waitForTimeout(600);
    check('what is going on and the buttons come in with it, and the board does not move for them', await shown() === 'visible,visible' && await text(p, '.g-bgx-turn') === 'Opening roll' && JSON.stringify((await ds(p)).spots.frame) === laid0, `${await shown()}, ${laid0}`);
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
    const twice1 = await said2(p, '.g-bgx-help'), away1 = await shown();
    await p.getByText('Back to the game').click();
    check('How to play in the middle of a game: nothing it says is behind it as well, and the game goes on where it was', twice1.card.length > 12 && !twice1.both.length && away1 === 'hidden,hidden' && await shown() === 'visible,visible' && (await ds(p)).phase === 'move', JSON.stringify(twice1.both));

    // ---------- moving: a click, a drag, undo, the keys ----------
    const fit = await space(p);
    check('the board fills the space, nothing drawn over it or its numbers', big(fit), JSON.stringify(fit));
    await tapAt(p, await spot(p, 12));
    check('a picked checker shows where it can go', /^Pick where it goes: 3, 5 or both for 8$/.test(await text(p, '.g-bgx-chip')), await text(p, '.g-bgx-chip'));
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
    await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowDown'); await p.keyboard.press('Enter');
    await p.waitForTimeout(150);
    check('the arrows pick a checker and a place, Enter moves it', (await played(p)) === 2);
    await p.waitForTimeout(1200);
    await follow(p);
    // Its 4 and 2 hit your checker on 21 with one of its own and bring another beside it.
    await p.evaluate(() => { window.__bgxDice = [[4, 2]]; });
    await p.keyboard.press('Space');
    check('Done (Space) hands over to the bot, which rolls and plays, then it is your roll', await phaseIs(p, 'roll'));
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

    // ---------- on the bar against a closed home: no roll is asked for, on either side ----------
    const home = { 1: 2, 2: 2, 3: 2, 4: 2, 5: 2, 6: 2 };
    await p.evaluate(([y, t]) => { window.__bgxDice = [[2, 1]]; __bgx.set([y, t]); }, [side({ 25: 1, 13: 14 }), side({ ...home, 24: 3 })]);
    d = await ds(p);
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
    const twice2 = await said2(p, '.g-bgx-end'), away2 = await shown();
    check('nothing the end of the game says is on the board behind it as well; only Close, always in the heading, is there too', twice2.card.length > 8 && twice2.both.join() === 'close' && away2 === 'hidden,hidden', JSON.stringify(twice2));
    await p.screenshot({ path: `${OUT}/win.png` });
    await p.click('.g-bgx-end .g-main');
    await phaseIs(p, 'open');
    check('what is going on and the buttons are back with the next opening roll', await shown() === 'visible,visible' && await text(p, '.g-bgx-turn') === 'Opening roll');
    await setRoll(p, { 1: 1 }, { 6: 12 }, [6, 5]);
    await move(p, 0, -1);
    end = await endCard(p);
    check('a single game on Normal without a hint earns the achievement', end.kind === 'SINGLE GAME, 1 POINT' && await won(p), JSON.stringify(end));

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

    // ---------- resigning asks first ----------
    await p.click('.g-bgx-end .g-main');
    await phaseIs(p, 'open');
    await p.evaluate(() => { window.__bgxOpen = [[6, 1]]; });
    await p.keyboard.press('Space');
    await phaseIs(p, 'roll');
    await p.click('.g-bgx-dock .g-btn:text("Resign")');
    check('Resign asks first', (await text(p, '.g-bgx-dock')).includes('Really resign?') && !(await p.evaluate(() => document.querySelector('.g-bgx-end'))));
    await p.click('.g-bgx-dock .g-btn:text("Really resign?")');
    end = await endCard(p);
    check('then the bot takes the game', end.title === 'YOU LOSE' && /resigned/.test(end.text), JSON.stringify(end));

    // ---------- Hard thinks in its worker: the page never stalls ----------
    await p.click('.g-bgx-end .g-btn:text("Change level")');
    await start(p, 'hard');
    await p.evaluate(() => { window.__bgxOpen = [[2, 6]]; __long.length = 0; });
    const t0 = Date.now();
    await p.keyboard.press('Space');
    const answered = await phaseIs(p, 'roll');
    const longest = await p.evaluate(() => Math.max(0, ...__long));
    check('Hard goes first on 6 against 2, rolls again and plays', answered, `${Date.now() - t0} ms`);
    check('and the page never stalls meanwhile', longest < 120, `longest task ${Math.round(longest)} ms`);
    await p.screenshot({ path: `${OUT}/hard.png` });

    await p.keyboard.press('Escape');
    await p.waitForTimeout(600);
    const after = await p.evaluate(() => { const c = __loft.camera; return { p: c.position.toArray(), fov: c.fov, view: !!c.view?.enabled, me: __loft.me.root.visible, hud: getComputedStyle(document.getElementById('ctl')).visibility }; });
    check('Esc closes it: the camera back where it was, me back, the house\'s buttons back', Math.hypot(...after.p.map((v, i) => v - before.p[i])) < 0.3 && after.fov === before.fov && !after.view && after.me && after.hud === before.hud, JSON.stringify([before, after]));
    const g1 = await frames(p); await p.waitForTimeout(500);
    check('and the room moves again', (await frames(p)) > g1);

    // Closed with the dice still in the cup, then opened again.
    await p.evaluate(() => __loft.act('backgammon'));
    await start(p, 'normal');
    await p.keyboard.press('Space'); await p.waitForTimeout(700);
    await p.keyboard.press('Escape'); await p.waitForTimeout(1500);
    await p.evaluate(() => __loft.act('backgammon'));
    const fresh = await start(p, 'normal');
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

  {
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
    await ctx.close();
  }

  {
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

  {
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

  await b.close();
  check('no error on the page', errs.length === 0, errs.slice(0, 4).join(' | '));
  const failed = results.filter(r => !r).length;
  console.log(failed ? `${failed} FAILED` : `ALL ${results.length} PASS`);
  process.exit(failed ? 1 : 0);
})();
