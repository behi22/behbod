// Backgammon at the balcony table in a real Chrome: the room around the board (drawn once from the game's camera and
// held, the house's own buttons out of the way, the camera put back on close), the level picker, the opening roll,
// moves by click, by drag and by keys, undo, the plain-words MOVES tab, TO GO and the lead, the hint and what it costs,
// the achievement (Normal and Hard only, never after a hint), a gammon, resigning, the bot winning, Hard answering in
// its worker without stalling the page, the phone's top-down board clear of the panel, and reduced motion.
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
    set(b) { cancel(); st = { b }; startSt = st; roll = null; seqs = []; played = []; sel = null; aim = null; hintMoves = []; said = ''; phase = 'roll'; view.place(st); view.clearDice(); refresh(); },
  };
`;
const AT = '  api.score(tally.you, tally.them);\n  pickLevel();';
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
  await p.waitForSelector('.g-bgx-veil.g-off', { timeout: 30000 });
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
const won = p => p.evaluate(() => __loft.progress.list().map(a => a.id).includes('backgammon'));
const endCard = async p => { await p.waitForSelector('.g-bgx-end', { timeout: 20000 }); return p.evaluate(() => { const c = document.querySelector('.g-bgx-end'); return { title: c.querySelector('h2').textContent, kind: c.querySelector('.g-kind')?.textContent || '', text: c.querySelector('p').textContent, score: document.querySelector('.g-score').textContent }; }); };

(async () => {
  const src = rig(await get(`${BASE}/src/games/backgammon.js`));
  const b = await launch(pw.chromium, { channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });

  {
    const { ctx, p } = await open(b, DESK, src, 'desk');
    const before = await p.evaluate(() => { const c = __loft.camera; return { p: c.position.toArray(), fov: c.fov, view: !!c.view?.enabled, hud: getComputedStyle(document.getElementById('ctl')).visibility }; });
    await p.evaluate(() => __loft.act('backgammon'));
    await p.waitForSelector('.g-bgx-veil.g-off', { timeout: 30000 });
    await p.waitForTimeout(500);
    const room = await p.evaluate(() => {
      const c = __loft.camera, o = document.querySelector('.g-overlay');
      return { at: Math.hypot(c.position.x - 15, c.position.z + 16.6), up: c.position.y, fov: c.fov, offset: !!c.view?.enabled, me: __loft.me.root.visible,
        clear: getComputedStyle(o).backgroundColor, hud: getComputedStyle(document.getElementById('ctl')).visibility, prompt: getComputedStyle(document.getElementById('prompt')).visibility };
    });
    check('the room shows round the board: the house camera sits over the balcony table, I am out of the picture, the overlay is clear', room.at < 1.6 && room.up > 1 && room.up < 2.6 && room.fov !== before.fov && room.offset && !room.me && room.clear === 'rgba(0, 0, 0, 0)', JSON.stringify(room));
    check('and the house\'s own buttons and prompt are out of the way', room.hud === 'hidden' && room.prompt === 'hidden', JSON.stringify(room));
    const f1 = await frames(p); await p.waitForTimeout(700); const f2 = await frames(p);
    check('the room holds still behind the game', f2 === f1, `frames ${f1}, ${f2}`);
    const levels = await p.evaluate(() => [...document.querySelectorAll('.g-bgx-levels label')].map(l => l.querySelector('b').textContent + (l.querySelector('input').checked ? '*' : '') + ':' + l.querySelector('small').textContent));
    check('three levels, Normal picked at first; Easy is practice, Normal and Hard count', levels.join('|') === 'Easy:PRACTICE|Normal*:COUNTS FOR THE ACHIEVEMENT|Hard:COUNTS FOR THE ACHIEVEMENT', levels.join('|'));
    check('the picker says a hint stops a game counting', /hint/.test(await text(p, '.g-bgx-pick .g-note')));
    await p.screenshot({ path: `${OUT}/picker.png` });

    await p.click('.g-bgx-pick .g-btn:text("How to play")');
    const help = await p.evaluate(() => [...document.querySelectorAll('.g-bgx-help h3')].map(e => e.textContent));
    check('How to play: the goal, rolling, moving, hitting, bearing off, winning, the hint and the keys', help.join('|') === 'THE GOAL|ROLLING|MOVING|HITTING AND THE BAR|BEARING OFF|WINNING|HINT, TO GO AND MOVES|KEYS', help.join('|'));
    await p.screenshot({ path: `${OUT}/help.png` });
    await p.getByText('Back to the game').click();

    // ---------- the opening roll: one die each, the higher starts with both ----------
    await p.evaluate(() => { window.__bgxOpen = [[4, 4], [5, 3]]; });
    check('Play starts on the opening roll', await start(p, 'normal'));
    check('the bot\'s card shows its level', (await text(p, '.g-them .g-bgx-lv')) === 'Normal');
    await p.keyboard.press('Space');
    await phaseIs(p, 'open');
    check('a tie on the opening roll asks for another', /both rolled 4/.test(await text(p, '.g-bgx-chip')), await text(p, '.g-bgx-chip'));
    await p.keyboard.press('Space');
    const opened = await phaseIs(p, 'move');
    await p.screenshot({ path: `${OUT}/opening.png` });
    const turn = await text(p, '.g-bgx-turn');
    check('5 against 3: you start with both dice', opened && /Your move/.test(turn) && /Opening roll: you 5, bot 3/.test(turn), turn);
    const dock = await p.evaluate(() => [[...document.querySelectorAll('.g-bgx-die')].map(d => d.dataset.v).join(','), document.querySelector('.g-bgx-dl').textContent]);
    check('the dock shows the dice and the moves left', dock[0] === '5,3' && /Two moves left/.test(dock[1]), dock.join(' | '));
    check('the instruction says what to do', /Pick a glowing checker/.test(await text(p, '.g-bgx-chip')), await text(p, '.g-bgx-chip'));

    // ---------- moving: a click, a drag, undo, the keys ----------
    await tapAt(p, await spot(p, 12));
    check('a picked checker shows where it can go', /^Pick where it goes: 3, 5 or both for 8$/.test(await text(p, '.g-bgx-chip')), await text(p, '.g-bgx-chip'));
    await tapAt(p, await spot(p, 7));
    let d = await ds(p);
    check('a click on a lit point moves it there: 13 to 8', d.board.played === 1 && d.board.b[0][12] === 4 && d.board.b[0][7] === 4, JSON.stringify(d.board.b[0]));
    await p.waitForTimeout(700);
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
    await p.keyboard.press('Space');
    check('Done (Space) hands over to the bot, which rolls and plays, then it is your roll', await phaseIs(p, 'roll'));
    await p.click('.g-bgx-tab');
    const list = await p.evaluate(() => [...document.querySelectorAll('.g-bgx-drawer li')].map(l => l.textContent));
    check('MOVES opens on every turn in plain words', list.length === 3 && list[0] === 'Opening roll: you 5, bot 3' && /^You rolled 5 and 3: \d+ to \d+/.test(list[1]) && /^Bot rolled /.test(list[2]) && !list.some(l => /[/*]/.test(l)), list.join(' | '));
    await p.screenshot({ path: `${OUT}/moves-open.png` });
    await p.click('.g-bgx-tab');
    check('and closes again', await p.evaluate(() => document.querySelector('.g-bgx-drawer').hidden));
    const cards = await p.evaluate(() => [document.querySelector('.g-you em').textContent, document.querySelector('.g-them em').textContent]);
    check('each card counts its pips TO GO', /^(\+\d+)?\d+TO GO$/.test(cards[0]) && /^(\+\d+)?\d+TO GO$/.test(cards[1]), cards.join(' | '));

    // ---------- the hint, on a level that counts: asked twice, then the game no longer counts ----------
    await setRoll(p, { 24: 2, 13: 5, 8: 3, 6: 5 }, { 24: 2, 13: 5, 8: 3, 6: 5 }, [3, 1]);
    await p.keyboard.press('h');
    check('the first Hint says the game would no longer count', /will not count/.test(await text(p, '.g-bgx-chip')) && (await ds(p)).hinted === 'false', await text(p, '.g-bgx-chip'));
    await p.keyboard.press('h');
    await p.waitForFunction(() => /^Hint: /.test(document.querySelector('.g-bgx-chip').textContent), null, { timeout: 8000 }).catch(() => {});
    check('the second shows the best play, in plain words', /^Hint: (8 to 5, 6 to 5|6 to 5, 8 to 5)$/.test(await text(p, '.g-bgx-chip')) && (await ds(p)).hinted === 'true', await text(p, '.g-bgx-chip'));
    await p.screenshot({ path: `${OUT}/hint.png` });

    // A gammon won after that hint: two points, and no achievement.
    await setRoll(p, { 1: 1 }, { 6: 15 }, [6, 5]);
    await move(p, 0, -1);
    let end = await endCard(p);
    check('the last checker off wins a gammon: 2 points', end.title === 'YOU WIN' && end.kind === 'GAMMON, 2 POINTS' && /2 : 0/.test(end.score), JSON.stringify(end));
    check('a win after a hint does not count, and says so', !(await won(p)) && /hint was used/.test(end.text), end.text);
    await p.screenshot({ path: `${OUT}/win.png` });
    await p.click('.g-bgx-end .g-main');
    await phaseIs(p, 'open');
    await setRoll(p, { 1: 1 }, { 6: 12 }, [6, 5]);
    await move(p, 0, -1);
    end = await endCard(p);
    check('a single game on Normal without a hint earns the achievement', end.kind === 'SINGLE GAME, 1 POINT' && await won(p) && /counts for the achievement/.test(end.text), JSON.stringify(end));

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
    await phaseIs(p, 'move');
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
    check('Hard starts with 6 and 2 and plays it', answered, `${Date.now() - t0} ms`);
    check('and the page never stalls meanwhile', longest < 120, `longest task ${Math.round(longest)} ms`);
    await p.screenshot({ path: `${OUT}/hard.png` });

    await p.keyboard.press('Escape');
    await p.waitForTimeout(600);
    const after = await p.evaluate(() => { const c = __loft.camera; return { p: c.position.toArray(), fov: c.fov, view: !!c.view?.enabled, me: __loft.me.root.visible, hud: getComputedStyle(document.getElementById('ctl')).visibility }; });
    check('Esc closes it: the camera back where it was, me back, the house\'s buttons back', Math.hypot(...after.p.map((v, i) => v - before.p[i])) < 0.3 && after.fov === before.fov && !after.view && after.me && after.hud === before.hud, JSON.stringify([before, after]));
    const g1 = await frames(p); await p.waitForTimeout(500);
    check('and the room moves again', (await frames(p)) > g1);
    await ctx.close();
  }

  {
    const { ctx, p } = await open(b, PHONE, src, 'phone');
    await p.evaluate(() => __loft.act('backgammon'));
    await p.waitForSelector('.g-bgx-veil.g-off', { timeout: 30000 });
    const fits = await p.evaluate(() => { const r = document.querySelector('.g-bgx-pick').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight && document.documentElement.scrollWidth <= innerWidth; });
    check('phone: the level picker fits the screen', fits);
    await p.tap('.g-bgx-levels label:nth-child(2)');
    await p.tap('.g-bgx-pick .g-main');
    await p.evaluate(() => { window.__bgxOpen = [[6, 1]]; });
    await p.tap('.g-bgx-dock .g-main');
    await phaseIs(p, 'move');
    await p.waitForTimeout(1000);
    const lay = await p.evaluate(() => {
      const s = JSON.parse(document.querySelector('.g-bgx').dataset.spots), top = document.querySelector('.g-bgx-top').getBoundingClientRect().bottom, chip = document.querySelector('.g-bgx-chip').getBoundingClientRect().top;
      const ys = s.points.map(q => q[1]), xs = s.points.map(q => q[0]);
      return { top, chip, y: [Math.min(...ys), Math.max(...ys)], x: [Math.min(...xs), Math.max(...xs)], w: innerWidth };
    });
    check('phone: the board, seen from above, sits between the cards and the buttons', lay.y[0] > lay.top && lay.y[1] < lay.chip && lay.x[0] > 0 && lay.x[1] < lay.w, JSON.stringify(lay));
    await move(p, 12, 6, true);
    check('phone: a tap and a tap move a checker: 13 to 7', (await ds(p)).board.b[0][6] === 1, JSON.stringify((await ds(p)).board.b[0]));
    await p.screenshot({ path: `${OUT}/phone.png` });
    await ctx.close();
  }

  {
    const { ctx, p } = await open(b, { ...DESK, reducedMotion: 'reduce' }, src, 'calm');
    await p.evaluate(() => __loft.act('backgammon'));
    await start(p, 'normal');
    await p.evaluate(() => { window.__bgxOpen = [[3, 1]]; });
    const t0 = Date.now();
    await p.keyboard.press('Space');
    await phaseIs(p, 'move');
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
