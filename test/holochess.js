// Holochess in a real Chrome: the level picker, moves by click and by drag, the legal-move marks, check, promotion with a
// choice of piece, undo, resign, help, the bot answering without stalling the page, and the room holding still behind it.
//   LOFT_URL=http://127.0.0.1:8823 node test/holochess.js [outdir]
const http = require('http');
const pw = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const { launch } = require('./quiet');
const OUT = process.argv[2] || 'test-output/holochess';
require('fs').mkdirSync(OUT, { recursive: true });
const BASE = process.env.LOFT_URL || 'http://127.0.0.1:8810';
const results = [], errs = [];
const check = (name, ok, detail = '') => { results.push(ok); console.log(`${name}: ${detail} ${ok ? 'PASS' : 'FAIL'}`); };
const DESK = { viewport: { width: 1280, height: 800 } };
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
const OUTSIDE = /youtube|google|gstatic|ytimg|ggpht|doubleclick|open-meteo/;
const get = url => new Promise((res, rej) => http.get(url, r => { let s = ''; r.on('data', d => { s += d; }); r.on('end', () => res(s)); }).on('error', rej));

// The game as served, with a hook for setting up positions; everything else in it runs as it ships.
const HOOK = `
  window.__ch = {
    fen(f) { state = C.parseFEN(f); keys = [C.positionKey(state)]; log = []; over = null; choose(-1); refresh(); },
    play(...us) {
      for (const u of us) { const m = C.legalMoves(state).find(x => C.sqName(x.from) + C.sqName(x.to) === u && (!x.promo || x.promo === C.Q)); play(m); }
      anim = null; refresh();
    },
    get fenNow() { return C.toFEN(state); },
    get geom() { return { pad, sq }; },
  };
`;
const AT = '  const ro = new ResizeObserver';
// A legal line where I take ten pieces and the bot one: more than a closed card shows.
const CAPS = { fen: 'rnbqkbnr/pppppppp/8/8/8/8/8/RQ2K1QR w - - 0 1', line: 'a1a7 b7b6 a7a8 b6b5 a8b8 b5b4 b8c8 b4b3 c8d8 e8d8 b1b3 d8e8 g1g7 e8d8 g7h8 d8e8 h8g8 e8d8 h1h7 d8e8'.split(' ') };
const MATE_IN_ONE = '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1';
const rect = (p, sel) => p.evaluate(q => { const r = document.querySelector(q)?.getBoundingClientRect(); return r && { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right) }; }, sel);
const column = p => p.evaluate(() => ['.g-ch-turn', '.g-them', '.g-you', '.g-ch-moves', '.g-ch-btns', '.g-ch-board'].map(q => { const r = document.querySelector(q).getBoundingClientRect(); return { q, top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right) }; }));

async function open(b, opts, src, tag) {
  const ctx = await b.newContext(opts), p = await ctx.newPage();
  p.on('pageerror', e => errs.push(`${tag}: ${e.message}`));
  p.on('console', m => { if (m.type() === 'error' && !/favicon/.test(m.text()) && !OUTSIDE.test(m.location()?.url || '')) errs.push(`${tag}: ${m.text().slice(0, 160)}`); });
  await p.route(u => new URL(u).pathname.endsWith('/games/holochess.js'), r => r.fulfill({ body: src, contentType: 'text/javascript; charset=utf-8' }));
  await p.goto(`${BASE}/?auto&q=${opts.isMobile ? 'medium' : 'high'}`);
  await p.waitForFunction(() => window.__loft && __loft.renderer.info.render.calls > 0, null, { timeout: 120000 });
  await p.evaluate(() => { const g = document.getElementById('gate'); if (g) g.style.display = 'none'; });
  await p.waitForTimeout(600);
  // Long tasks on the page, from here on.
  await p.evaluate(() => { window.__long = []; new PerformanceObserver(l => { for (const e of l.getEntries()) __long.push(e.duration); }).observe({ type: 'longtask', buffered: false }); });
  return { ctx, p };
}
// A square's middle in page pixels, and the colour the board canvas has there.
const square = (p, name) => p.evaluate(n => {
  const c = document.querySelector('.g-ch-board canvas'), r = c.getBoundingClientRect(), { pad, sq } = __ch.geom;
  const f = n.charCodeAt(0) - 97, rk = +n[1] - 1;
  return { x: r.left + pad + (f + 0.5) * sq, y: r.top + pad + (7 - rk + 0.5) * sq, sq };
}, name);
const pixel = (p, name, dx = 0, dy = 0) => p.evaluate(([n, dx, dy]) => {
  const c = document.querySelector('.g-ch-board canvas'), k = c.width / c.getBoundingClientRect().width, { pad, sq } = __ch.geom;
  const f = n.charCodeAt(0) - 97, rk = +n[1] - 1;
  const d = c.getContext('2d').getImageData(Math.round((pad + (f + 0.5 + dx) * sq) * k), Math.round((pad + (7 - rk + 0.5 + dy) * sq) * k), 1, 1).data;
  return [d[0], d[1], d[2]];
}, [name, dx, dy]);
// Until the board is drawn anew, however busy the machine.
const click = async (p, name) => { const s = await square(p, name); await p.mouse.click(s.x, s.y); await p.waitForTimeout(120); await p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))); };
const turnText = p => p.evaluate(() => document.querySelector('.g-ch-turn').firstChild?.nodeValue || '');
const moves = p => p.evaluate(() => [...document.querySelectorAll('.g-ch-moves span')].map(s => s.textContent).filter(Boolean).join(' '));
const yourMove = p => p.waitForFunction(() => document.querySelector('.g-ch-turn').firstChild?.nodeValue?.includes('Your move'), null, { timeout: 8000 }).then(() => true, () => false);
const frames = p => p.evaluate(() => __loft.renderer.info.render.frame);

(async () => {
  const served = await get(`${BASE}/src/games/holochess.js`);
  if (!served.includes(AT)) throw new Error('holochess.js has changed shape: the test hook has no place to go');
  const src = served.replace(AT, HOOK + AT);
  const b = await launch(pw.chromium, { channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });

  {
    const { ctx, p } = await open(b, DESK, src, 'desk');
    const f0 = await frames(p);
    await p.evaluate(() => __loft.act('holochess'));
    await p.waitForFunction(() => window.__ch && document.querySelector('.g-ch-pick'), null, { timeout: 20000 });
    const levels = await p.evaluate(() => [...document.querySelectorAll('.g-ch-levels label')].map(l => l.querySelector('b').textContent + (l.querySelector('input').checked ? '*' : '')));
    check('the game opens on the level picker, five levels in order, Medium picked at first', levels.join(',') === 'Easy,Medium*,Hard,Expert,Impossible', levels.join(','));
    await p.waitForTimeout(400);
    const f1 = await frames(p); await p.waitForTimeout(600); const f2 = await frames(p);
    check('the room holds still behind the game', f2 === f1 && f1 >= f0, `frames ${f0}, ${f1}, ${f2}`);
    await p.screenshot({ path: `${OUT}/picker.png` });

    await p.click('.g-ch-pick .g-btn:text("How to play")');
    const help = await p.evaluate(() => [...document.querySelectorAll('.g-ch-help h3')].map(e => e.textContent));
    check('How to play explains moving, the board, special moves, the endings and the panel', help.length === 5, help.join(' | '));
    await p.getByText('Back to the game').click();
    check('and closes again', await p.evaluate(() => !document.querySelector('.g-ch-help')));
    // Regression: Escape in How to play closed the whole game.
    await p.click('.g-ch-pick .g-btn:text("How to play")');
    await p.keyboard.press('Escape');
    check('Escape in How to play goes one step back, to the levels, and the game stays', await p.evaluate(() => !document.querySelector('.g-ch-help') && document.activeElement === document.querySelector('.g-ch-pick .g-main')));

    await p.click('.g-ch-levels label:nth-child(5)');
    await p.click('.g-ch-pick .g-main');
    check('Play starts at the level picked', (await p.evaluate(() => document.querySelector('.g-them .g-ch-lv').textContent)) === 'Impossible' && (await turnText(p)) === 'Your move');
    {
      const c = await column(p), board = c.pop();
      check('beside the board, top to bottom: whose move, the two captures cards together, the moves, the buttons',
        c.every((x, i) => x.left >= board.right && (!i || x.top >= c[i - 1].bottom)) && c[2].top - c[1].bottom <= 12, c.map(x => `${x.q} ${x.top}`).join(', '));
    }

    await click(p, 'e2');
    const dot = await pixel(p, 'e4'), none = await pixel(p, 'e5'), own = await pixel(p, 'd3');
    check('a picked pawn shows dots on e3 and e4 and nothing on e5', dot[1] > none[1] + 50 && Math.abs(none[1] - own[1]) < 40, `e4 ${dot} e5 ${none} d3 ${own}`);
    await click(p, 'e4');
    await yourMove(p);
    const after = await moves(p);
    check('the move list shows both moves', /^1\. e4 \S+$/.test(after), after);

    const g1 = await square(p, 'g1'), f3 = await square(p, 'f3');
    await p.mouse.move(g1.x, g1.y); await p.mouse.down(); await p.mouse.move(g1.x + 20, g1.y - 30, { steps: 4 }); await p.mouse.move(f3.x, f3.y, { steps: 6 }); await p.mouse.up();
    await p.waitForTimeout(150);
    check('a knight dragged to f3 goes there', (await moves(p)).includes('2. Nf3'), await moves(p));
    await yourMove(p);
    await p.click('.g-ch-btns .g-btn:text("Undo")');
    check('Undo takes back my move and the reply', /^1\. e4 \S+$/.test(await moves(p)), await moves(p));

    // A busy middle game, where Impossible thinks for its full time: in its worker, so the page carries on meanwhile.
    await p.evaluate(() => __ch.fen('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1'));
    await click(p, 'a2'); await click(p, 'a3');
    const t0 = Date.now();
    await p.evaluate(() => { __long.length = 0; });
    const answered = await yourMove(p);
    const longest = await p.evaluate(() => Math.max(0, ...__long));
    check('Impossible answers a busy middle game', answered && /^1\. a3 \S+$/.test(await moves(p)), `${Date.now() - t0} ms, ${await moves(p)}`);
    check('and the page never stalls while it thinks', longest < 120, `longest task ${Math.round(longest)} ms`);

    await p.evaluate(() => { __ch.fen('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'); __ch.play('e2e4', 'e7e5', 'f2f4', 'd8h4'); });
    await p.waitForTimeout(150);
    const glow = await pixel(p, 'e1', 0.33, 0);
    const said = [await turnText(p), await p.evaluate(() => document.querySelector('.g-ch-turn').classList.contains('g-check'))];
    await p.screenshot({ path: `${OUT}/check.png` });
    await p.evaluate(() => __ch.fen('rnb1kbnr/pppp1ppp/8/4p3/4PP2/8/PPPP2PP/RNBQKBNR w KQkq - 0 3'));
    await p.waitForTimeout(100);
    const calm = await pixel(p, 'e1', 0.33, 0);
    check('in check: the panel says so and the king glows red', said[0] === 'Check! Your move' && said[1] && glow[0] > calm[0] + 30, `${said} glow ${glow} without ${calm}`);

    await p.evaluate(() => __ch.fen('4k3/1P6/8/8/8/8/P7/4K3 w - - 0 1'));
    await click(p, 'b7');
    await click(p, 'b8');
    const choice = await p.evaluate(() => [...document.querySelectorAll('.g-ch-promo button')].map(b => b.getAttribute('aria-label')));
    check('a pawn reaching the end asks which piece', choice.join(',') === 'Queen,Rook,Bishop,Knight', choice.join(','));
    await p.screenshot({ path: `${OUT}/promotion.png` });
    await p.click('.g-ch-promo button[aria-label="Knight"]');
    await p.waitForTimeout(150);
    check('and the knight picked is the piece that lands', (await p.evaluate(() => __ch.fenNow)).startsWith('1N2k3/') && (await moves(p)).startsWith('1. b8=N'), await moves(p));

    await yourMove(p);
    await p.evaluate(c => { __ch.fen(c.fen); __ch.play(...c.line); }, CAPS);
    await p.waitForTimeout(150);
    const closed = await p.evaluate(() => ['.g-you', '.g-them'].map(q => [document.querySelectorAll(`${q} .g-ch-took svg`).length, document.querySelector(`${q} .g-ch-more`)?.textContent || '']));
    check('a closed captures card shows seven pieces and counts the rest', closed[0][0] === 7 && closed[0][1] === '+3' && closed[1][0] === 1 && !closed[1][1], JSON.stringify(closed));
    const board0 = await rect(p, '.g-ch-board'), col0 = await column(p);
    await p.click('.g-you .g-ch-pb');
    const pop = await p.evaluate(() => { const e = document.querySelector('.g-you .g-ch-pop'); return e.hidden ? null : { items: [...e.querySelectorAll('li')].map(l => l.textContent), foot: e.querySelector('p').textContent, lead: document.querySelector('.g-you em').textContent, expanded: document.querySelector('.g-you .g-ch-pb').getAttribute('aria-expanded') }; });
    check('pressed, it opens with every piece taken, counted by kind', pop && pop.items.join() === 'Queen,2 Rooks,Bishop,2 Knights,4 Pawns' && pop.foot === '10 pieces, worth 32 points. You lead by 16.' && pop.lead === '+16' && pop.expanded === 'true', JSON.stringify(pop));
    check('and nothing moves: the board and the column stay where they were', JSON.stringify(await rect(p, '.g-ch-board')) === JSON.stringify(board0) && JSON.stringify(await column(p)) === JSON.stringify(col0));
    await p.screenshot({ path: `${OUT}/captures-open.png` });
    await p.focus('.g-them .g-ch-pb'); await p.keyboard.press('Enter'); await p.waitForTimeout(100);
    const swap = await p.evaluate(() => [document.querySelector('.g-you .g-ch-pop').hidden, document.querySelector('.g-them .g-ch-pop').hidden, document.querySelector('.g-them .g-ch-pop li')?.textContent]);
    check("Enter on the bot's card opens it and closes mine", swap[0] && !swap[1] && swap[2] === 'Rook', JSON.stringify(swap));
    const b5 = await square(p, 'b5'); await p.mouse.click(b5.x, b5.y); await p.waitForTimeout(100);
    check('a press anywhere else closes it', await p.evaluate(() => document.querySelector('.g-them .g-ch-pop').hidden));
    await p.click('.g-ch-btns .g-btn:text("Resign")');
    check('Resign asks first', (await p.evaluate(() => [...document.querySelectorAll('.g-ch-btns .g-btn')].some(b => b.textContent === 'Really resign?'))) && !(await p.evaluate(() => document.querySelector('.g-card-wrap'))));
    await p.click('.g-ch-btns .g-btn:text("Really resign?")');
    await p.waitForSelector('.g-card h2');
    const end = await p.evaluate(() => [document.querySelector('.g-card h2').textContent, document.querySelector('.g-score').textContent]);
    check('then the bot takes the game and the score', end[0] === 'YOU LOSE' && /0 : 1/.test(end[1]), end.join(' | '));
    await p.getByText('Play again').click();
    const again = await p.evaluate(() => document.querySelector('.g-ch-levels input:checked')?.value);
    check('Play again goes back to the levels, the last one still picked', again === 'impossible', again);
    // A win on Easy is a win, but the achievement waits for Medium or harder.
    const mateAt = async lv => {
      await p.click(`.g-ch-levels label:nth-child(${lv})`); await p.click('.g-ch-pick .g-main');
      await p.evaluate(f => __ch.fen(f), MATE_IN_ONE);
      await click(p, 'a1'); await click(p, 'a8');
      await p.waitForSelector('.g-card h2', { timeout: 5000 });
      return p.evaluate(() => [document.querySelector('.g-card h2').textContent, document.querySelector('.g-card p').textContent, __loft.progress.list().map(a => a.id).includes('chess')]);
    };
    const easy = await mateAt(1);
    check('a win on Easy does not earn the chess achievement, and says so', easy[0] === 'YOU WIN' && !easy[2] && /Medium or harder/.test(easy[1]), easy.join(' | '));
    await p.getByText('Play again').click();
    const medium = await mateAt(2);
    check('a win on Medium does', medium[0] === 'YOU WIN' && medium[2] && !/Medium or harder/.test(medium[1]), medium.join(' | '));
    await p.keyboard.press('Escape');
    await p.waitForTimeout(500);
    const back = await frames(p); await p.waitForTimeout(500);
    check('Esc closes it and the room moves again', !(await p.evaluate(() => document.querySelector('.g-overlay'))) && (await frames(p)) > back);
    await ctx.close();
  }

  {
    const { ctx, p } = await open(b, PHONE, src, 'phone');
    await p.evaluate(() => __loft.act('holochess'));
    await p.waitForFunction(() => window.__ch && document.querySelector('.g-ch-pick'), null, { timeout: 20000 });
    await p.waitForTimeout(400);
    const fits = await p.evaluate(() => { const r = document.querySelector('.g-ch-pick').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight && document.documentElement.scrollWidth <= innerWidth; });
    check('phone: the level picker fits the screen', fits);
    await p.tap('.g-ch-levels label:nth-child(1)');
    await p.tap('.g-ch-pick .g-main');
    await p.evaluate(() => __ch.fen('4k3/1P6/8/8/8/8/P7/4K3 w - - 0 1'));
    const b7 = await square(p, 'b7'), b8 = await square(p, 'b8');
    await p.touchscreen.tap(b7.x, b7.y); await p.waitForTimeout(120); await p.touchscreen.tap(b8.x, b8.y); await p.waitForTimeout(150);
    const box = await p.evaluate(() => { const e = document.querySelector('.g-ch-promo'), c = document.querySelector('.g-ch-board canvas'); if (!e) return null; const r = e.getBoundingClientRect(), q = c.getBoundingClientRect(); return [r.top >= q.top - 1, r.bottom <= q.bottom + 1, r.height]; });
    check('phone: the promotion choice opens on the board, four squares tall', box && box[0] && box[1] && box[2] > 150, JSON.stringify(box));
    await p.screenshot({ path: `${OUT}/phone-promotion.png` });
    await p.tap('.g-ch-promo button[aria-label="Knight"]');
    await p.waitForTimeout(150);
    check('phone: a tap on the knight promotes to a knight', (await p.evaluate(() => __ch.fenNow)).startsWith('1N2k3/'), await p.evaluate(() => __ch.fenNow));
    await yourMove(p);
    {
      const c = await column(p), board = c.pop();
      check('phone: whose move above the board, the two captures cards together under it, then the moves and the buttons',
        c[0].bottom <= board.top && c[1].top >= board.bottom && c.slice(1).every((x, i) => !i || x.top >= c[i].bottom) && c[2].top - c[1].bottom <= 10, c.map(x => `${x.q} ${x.top}`).join(', '));
    }
    await p.evaluate(c => { __ch.fen(c.fen); __ch.play(...c.line); }, CAPS);
    await p.waitForTimeout(150);
    const pb0 = await rect(p, '.g-ch-board');
    await p.tap('.g-you .g-ch-pb'); await p.waitForTimeout(150);
    const pp = await p.evaluate(() => { const e = document.querySelector('.g-you .g-ch-pop'); const r = e.getBoundingClientRect(); return { open: !e.hidden, fits: r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth, items: e.querySelectorAll('li').length }; });
    check('phone: a tap opens my captures card in the screen, the board unmoved', pp.open && pp.fits && pp.items === 5 && JSON.stringify(await rect(p, '.g-ch-board')) === JSON.stringify(pb0), JSON.stringify(pp));
    await p.screenshot({ path: `${OUT}/phone-captures-open.png` });
    // The chess plaque's card on a phone: whole on the screen, and its Play button opens this game.
    await p.keyboard.press('Escape'); await p.waitForTimeout(400);
    await p.evaluate(() => __loft.act('plaque_chess'));
    await p.waitForSelector('.plq', { timeout: 5000 }).catch(() => {});
    const plq = await p.evaluate(() => { const c = document.querySelector('.plq'); if (!c) return null; const r = c.getBoundingClientRect(); return [r.left >= 0, r.right <= innerWidth, r.top >= 0, r.bottom <= innerHeight, document.documentElement.scrollWidth <= innerWidth]; });
    check('phone: the chess plaque opens as a card that fits the screen', plq && plq.every(Boolean), JSON.stringify(plq));
    await p.screenshot({ path: `${OUT}/phone-plaque.png` });
    await p.tap('.plq button:text("Play holochess")');
    await p.waitForSelector('.g-overlay .g-ch-pick', { timeout: 20000 }).catch(() => {});
    check('phone: its Play holochess opens the game at its levels', await p.evaluate(() => !document.querySelector('.plq') && !!document.querySelector('.g-overlay .g-ch-pick')));
    await ctx.close();
  }

  await b.close();
  console.log(errs.length ? 'page errors:\n  ' + errs.join('\n  ') : 'no page errors');
  const pass = results.filter(Boolean).length;
  console.log(`${pass}/${results.length} passed`);
  process.exit(pass === results.length && !errs.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
