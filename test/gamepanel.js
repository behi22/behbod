// My favorite games, the panel by the console table: E (or Use on a phone) opens it over the held-still room, titled and
// with no line under the title; the games A to Z, each with its number and its one line; the arrows, Home and End, Tab
// round its own buttons, Enter on them, a click or a drag on the covers, a swipe on a phone; every cover painted; no
// mirrored copy under the covers; all of it fits with nothing to scroll, from his laptop's window to 1080 tall and on
// phones held upright or sideways; on the narrowest phones (320 wide) the cover one size whichever game; Esc closes it
// where you stood. In Chrome, Firefox and WebKit, no page errors.
//   LOFT_URL=http://127.0.0.1:8851 node test/gamepanel.js [picture folder]     (GAMES_ONLY=chrome, firefox or webkit runs one)
const path = require('path');
const pw = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const { launch } = require('./quiet');
const BASE = process.env.LOFT_URL || 'http://127.0.0.1:8810';
const SHOTS = process.argv[2] || null;
const CHROME = { channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] };
const DESK = { viewport: { width: 1280, height: 800 } };
const UPRIGHT = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
const SIDEWAYS = { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
const b2t = (x, y, z) => ({ x, y: z, z: -y });
const SPOT = b2t(1.08, 12.5, 0), FACE = b2t(0.6, 12.47, 1.18);
const AZ = ["Assassin's Creed", 'Batman: Arkham series', 'Battlefield', 'Call of Duty', 'Counter-Strike 1.6', 'CS:GO', 'Dark Souls', 'Detroit: Become Human',
  'Elden Ring', 'Escape from Tarkov', 'Fallout', 'FIFA', 'GTA', 'Hunt: Showdown', 'Mafia series', 'Max Payne', 'Rainbow Six Siege', 'Spider-Man', 'Warzone', 'Watch Dogs'];

const rows = [];
const check = (name, ok, detail = '') => rows.push(`${ok ? 'PASS' : 'FAIL'} ${name}${detail && !ok ? ' (' + detail + ')' : ''}`);
const until = (p, f, arg, ms = 20000) => p.waitForFunction(f, arg, { timeout: ms }).then(() => true, () => false);

async function page(b, opts, q) {
  const ctx = await b.newContext(opts);
  const p = await ctx.newPage(), errs = [];
  p.on('pageerror', e => errs.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/favicon|youtube/.test(m.text() + (m.location()?.url || ''))) errs.push(m.text().slice(0, 160)); });
  await p.goto(`${BASE}/?auto&matchday=off&q=${q}`);
  await p.waitForFunction(() => window.__loft && __loft.renderer.info.render.calls > 0, null, { timeout: 120000 });
  await p.evaluate(() => { const g = document.getElementById('gate'); if (g) g.style.display = 'none'; });
  await p.waitForTimeout(800);
  await p.evaluate(([v, f]) => { __loft.pos.set(v.x, v.y + 0.05, v.z); __loft.yaw = Math.atan2(-(f.x - v.x), -(f.z - v.z)); }, [SPOT, FACE]);
  await p.waitForTimeout(600);
  return { ctx, p, errs };
}
const state = p => p.evaluate(() => {
  const r = document.querySelector('.pn.pn-games');
  if (!r) return null;
  const h3 = r.querySelector('.gf-info h3'), kick = r.querySelector('.gf-kick'), line = r.querySelector('.gf-info p');
  return { title: h3?.textContent, kick: kick?.textContent, line: line?.textContent, focus: document.activeElement?.getAttribute('aria-label') || document.activeElement?.textContent || '' };
});
const at = async p => (await state(p))?.title;
// The room's own frames over a second: none while the panel covers it.
const frames = p => p.evaluate(() => new Promise(r => {
  const R = __loft.renderer, draw = R.render;
  let n = 0;
  R.render = function (s, c) { if (c === __loft.camera) n++; return draw.apply(this, arguments); };
  setTimeout(() => { R.render = draw; r(n); }, 1000);
}));
const centre = (p, sel, k = 0) => p.evaluate(([sel, k]) => { const r = document.querySelectorAll(sel)[k].getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, [sel, k]);
const painted = p => p.evaluate(() => [...document.querySelectorAll('.gf-item')].map(it => {
  const c = it.querySelector('canvas');
  if (!c) return 0;
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let lit = 0;
  for (let i = 0; i < d.length; i += 64) if (d[i] + d[i + 1] + d[i + 2] > 90) lit++;
  return lit;
}));
// Where everything sits: the screen, the box, the chosen cover, the number, name and line, the row, the keys, the Close button.
const fit = p => p.evaluate(() => {
  const q = s => document.querySelector(s)?.getBoundingClientRect(), R = r => r && r.width && [r.left, r.top, r.right, r.bottom].map(Math.round);
  return { w: innerWidth, h: innerHeight, sideways: document.documentElement.scrollWidth > innerWidth + 1, box: R(q('.pn-games .pn-box')), boxScroll: (() => { const b = document.querySelector('.pn-games .pn-box'); return b.scrollWidth > b.clientWidth + 1 || b.scrollHeight > b.clientHeight + 1; })(),
    pageScroll: document.documentElement.scrollHeight > innerHeight + 1, over: (() => { const g = document.querySelector('.gf'); return g.scrollHeight - g.clientHeight; })(), cover: R(q('.gf-item.on')), kick: R(q('.gf-kick')), h3: R(q('.gf-info h3')), line: R(q('.gf-info p')), nav: R(q('.gf-nav')), keys: R(q('.gf-keys')), close: R(q('.pn-games h2 button')) };
});
// All of it on screen with nothing to scroll, none over another (the keys only where they show).
const fits = f => [f.cover, f.kick, f.h3, f.line, f.nav, f.keys].every(r => !r || inside(r, f.w, f.h)) && apart(f.cover, f.kick) && apart(f.cover, f.h3) && apart(f.h3, f.nav)
  && apart(f.line, f.nav) && (!f.keys || apart(f.nav, f.keys)) && !f.sideways && !f.boxScroll && !f.pageScroll && f.over <= 1;
// No mirrored copy of anything under the covers (Firefox has no such property, so it has none).
const reflected = p => p.evaluate(() => [...document.querySelectorAll('.pn-games, .pn-games *')].filter(e => { const v = getComputedStyle(e).webkitBoxReflect; return v && v !== 'none'; }).length);
// The screen sizes the panel is checked at: his laptop's Chrome window (2x) and a shorter one, then the usual heights.
const HEIGHTS = [[1212, 600], [1212, 645], [1280, 720], [1366, 768], [1280, 800], [1600, 900], [1920, 1080]];
const SHORT_PHONES = [[375, 667, 'upright'], [667, 375, 'sideways'], [360, 640, 'upright'], [640, 360, 'sideways']];
// The narrowest phones, where some names and lines take more rows than others.
const NARROW = [[320, 568], [320, 480], [320, 460]];
// A point on the visible edge of the cover `i` (the far side from the middle, where the nearer covers do not overlap it,
// kept on the screen).
const edge = (p, i) => p.evaluate(i => { const it = document.querySelector(`.gf-item[data-i="${i}"]`), r = it.getBoundingClientRect(), on = document.querySelector('.gf-item.on').getBoundingClientRect(); return [r.left > on.left ? Math.min(r.right, innerWidth) - 12 : Math.max(r.left, 0) + 12, r.top + r.height / 2]; }, i);
const inside = (r, w, h) => r && r[0] >= -0.5 && r[1] >= -0.5 && r[2] <= w + 0.5 && r[3] <= h + 0.5;
const apart = (a, b) => a[3] <= b[1] + 0.5 || b[3] <= a[1] + 0.5 || a[2] <= b[0] + 0.5 || b[2] <= a[0] + 0.5;

async function openIt(p, touch) {
  if (touch) {
    await until(p, () => document.getElementById('use')?.classList.contains('hot'), null, 8000);
    await p.tap('#use');
  } else {
    await until(p, () => document.getElementById('prompt').classList.contains('on') && document.getElementById('prompt').lastChild.nodeValue === 'Look at my games', null, 8000);
    await p.keyboard.press('KeyE');
  }
  return until(p, () => !!document.querySelector('.pn.pn-games .gf-info h3'), null, 8000);
}

async function computer(name, b, q) {
  const tag = `${name} computer`;
  const { ctx, p, errs } = await page(b, DESK, q);
  const before = await p.evaluate(() => __loft.pos.toArray());
  check(`${tag}: E opens my games`, await openIt(p, false));
  check(`${tag}: the prompt lets go under the panel`, await until(p, () => !document.getElementById('prompt').classList.contains('on'), null, 2000));
  const head = await p.evaluate(() => {
    const h = document.querySelector('.pn-games .pn-box > h2'), cs = getComputedStyle(h);
    return { text: h.firstChild.nodeValue, upper: cs.textTransform, colour: cs.color, extra: [...document.querySelectorAll('.pn-games .pn-box > *')].map(e => e.tagName + '.' + e.className), drawn: /drawn for this house|favourite/i.test(document.querySelector('.pn-games').textContent) };
  });
  check(`${tag}: titled My favorite games, in the accent, and nothing under the title but the games`, head.text === 'My favorite games' && head.upper === 'uppercase' && head.colour === 'rgb(62, 230, 196)' && head.extra.join() === 'H2.,DIV.gf' && !head.drawn, JSON.stringify(head));
  const tiles = await p.evaluate(() => [...document.querySelectorAll('.gf-tile')].map(t => t.getAttribute('aria-label')));
  check(`${tag}: the row holds the twenty A to Z, numbered`, tiles.join('|') === AZ.map((t, i) => `No. ${String(i + 1).padStart(2, '0')}, ${t}`).join('|'), tiles.slice(0, 4).join(' | '));
  const first = await state(p), lines = await p.evaluate(async () => (await import('/src/pure/shelf.js')).GAMES.map(g => g.line));
  check(`${tag}: it starts on No. 01, Assassin's Creed, with its line`, first.title === AZ[0] && first.kick === 'No. 01 / 20' && first.line === lines[0], JSON.stringify(first));
  const seen = [first.title];
  for (let i = 1; i < 20; i++) { await p.keyboard.press('ArrowRight'); seen.push(await at(p)); }
  check(`${tag}: Right walks all twenty, A to Z`, seen.join('|') === AZ.join('|'), seen.join(' | '));
  await p.keyboard.press('ArrowRight');
  const last = await state(p);
  check(`${tag}: and stops at the end (No. 20, Watch Dogs)`, last.title === 'Watch Dogs' && last.kick === 'No. 20 / 20' && last.line === lines[19], JSON.stringify(last));
  await p.keyboard.press('Home'); const home = await at(p);
  await p.keyboard.press('ArrowLeft'); const still = await at(p);
  await p.keyboard.press('End'); const end = await at(p);
  await p.keyboard.press('ArrowLeft'); const back = await at(p);
  check(`${tag}: Home, Left at the start, End and Left`, home === AZ[0] && still === AZ[0] && end === AZ[19] && back === AZ[18], [home, still, end, back].join(' | '));
  check(`${tag}: the keys stay in the panel: I never moved`, (await p.evaluate(() => __loft.pos.toArray())).every((v, i) => Math.abs(v - before[i]) < 0.02));
  await p.keyboard.press('Home');
  const stops = [];
  for (let i = 0; i < 5; i++) { await p.keyboard.press('Tab'); stops.push((await state(p)).focus); }
  check(`${tag}: Tab goes round Close, the arrows and the chosen tile only`, stops.join('|') === 'Close|Previous game|No. 01, Assassin\'s Creed|Next game|Close', stops.join(' | '));
  await p.keyboard.press('Shift+Tab'); await p.keyboard.press('Enter'); await p.keyboard.press('Enter');
  const entered = await state(p);
  check(`${tag}: Enter on Next game moves on, focus stays on it`, entered.title === AZ[2] && entered.focus === 'Next game', JSON.stringify(entered));
  await p.keyboard.press('Shift+Tab'); await p.keyboard.press('ArrowRight');
  const roving = await state(p);
  check(`${tag}: Right on the chosen tile moves on and takes the focus with it`, roving.title === AZ[3] && roving.focus === `No. 04, ${AZ[3]}`, JSON.stringify(roving));
  const drawn = await until(p, () => [...document.querySelectorAll('.gf-item')].every(it => it.querySelector('canvas')), null, 30000);
  const lit = await painted(p);
  check(`${tag}: all twenty covers painted`, drawn && lit.every(n => n > 200), lit.join(' '));
  check(`${tag}: the room holds still behind it`, (await frames(p)) === 0);
  check(`${tag}: no mirrored copy of the covers or their names under them`, (await reflected(p)) === 0);
  const f = await fit(p);
  check(`${tag}: the chosen cover, its number, name, line, row and keys all on screen, none over another, nothing to scroll`, fits(f), JSON.stringify(f));
  if (SHOTS) await p.screenshot({ path: path.join(SHOTS, `${name}-computer.png`) });
  // The mouse: a click on the cover two along goes there; a drag of 140 px left moves two on; a sideways wheel one.
  await p.mouse.click(...(await edge(p, 5)));
  await p.waitForTimeout(150);
  const clicked = await at(p);
  const [sx, sy] = await centre(p, '.gf-stage');
  await p.mouse.move(sx, sy); await p.mouse.down(); await p.mouse.move(sx - 70, sy, { steps: 6 }); await p.mouse.move(sx - 140, sy, { steps: 6 }); await p.mouse.up();
  const dragged = await at(p);
  await p.mouse.wheel(60, 0); await p.waitForTimeout(100);
  const wheeled = await at(p);
  check(`${tag}: click a side cover, drag, wheel`, clicked === AZ[5] && dragged === AZ[7] && wheeled === AZ[8], [clicked, dragged, wheeled].join(' | '));
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  const after = await p.evaluate(() => [!!document.querySelector('.pn'), __loft.mode, __loft.pos.toArray()]);
  check(`${tag}: Esc closes it, and I am where I stood`, !after[0] && after[1] === 'walk' && after[2].every((v, i) => Math.abs(v - before[i]) < 0.02), JSON.stringify(after));
  check(`${tag}: the room draws again`, (await frames(p)) > 5);
  await p.keyboard.press('KeyE');
  const kept = await until(p, () => document.querySelectorAll('.pn-games .gf-item canvas').length === 20, null, 3000);
  check(`${tag}: opened again, it is back on the game I left and every cover is already there`, kept && (await at(p)) === AZ[8], await at(p));
  await p.keyboard.press('Escape');
  check(`${tag}: no page errors`, errs.length === 0, errs.slice(0, 3).join(' | '));
  await ctx.close();
}

// Down through the heights at his laptop's 2x: everything fits with nothing to scroll, the covers shrinking with the
// height and never growing as it shrinks; from 900 up they keep their full size.
async function heights(name, b, q) {
  const tag = `${name} heights`;
  const { ctx, p, errs } = await page(b, { viewport: { width: HEIGHTS[0][0], height: HEIGHTS[0][1] }, deviceScaleFactor: 2 }, q);
  check(`${tag}: E opens my games`, await openIt(p, false));
  await until(p, () => [...document.querySelectorAll('.gf-item')].every(it => it.querySelector('canvas')), null, 30000);
  const widths = [];
  for (const [w, h] of HEIGHTS) {
    await p.setViewportSize({ width: w, height: h });
    await p.waitForTimeout(400);
    const f = await fit(p);
    widths.push(f.cover[2] - f.cover[0]);
    check(`${tag}: at ${w}x${h} the cover, number, name, line, row and keys all show, none over another, nothing to scroll`, fits(f) && !!f.keys, JSON.stringify(f));
    if (SHOTS && (h === 645 || h === 1080)) await p.screenshot({ path: path.join(SHOTS, `${name}-${w}x${h}.png`) });
  }
  check(`${tag}: the covers grow with the height, full size from 900 up`, widths.every((v, i) => !i || v >= widths[i - 1] - 0.5) && widths.slice(-2).every(v => Math.abs(v - widths.at(-1)) < 1) && widths.at(-1) >= 319.5, widths.map(Math.round).join(' '));
  await p.keyboard.press('Escape');
  check(`${tag}: no page errors`, errs.length === 0, errs.slice(0, 3).join(' | '));
  await ctx.close();
}

async function phone(name, b, opts, how) {
  const tag = `${name} phone ${how}`;
  const { ctx, p, errs } = await page(b, opts, 'low');
  check(`${tag}: Use opens my games`, await openIt(p, true));
  check(`${tag}: the Use button lets go under the panel`, await until(p, () => { const u = document.getElementById('use'); return !u.classList.contains('hot') && u.textContent === 'Use'; }, null, 2000));
  await until(p, () => [...document.querySelectorAll('.gf-item')].every(it => it.querySelector('canvas')), null, 30000);
  await p.waitForTimeout(600);
  const f = await fit(p);
  check(`${tag}: it fits: the chosen cover, its number, name, line and row on screen, none over another, nothing to scroll`, fits(f), JSON.stringify(f));
  check(`${tag}: no mirrored copy under the covers`, (await reflected(p)) === 0);
  check(`${tag}: the chosen cover is a good size (a third of the screen's width or more)`, f.cover[2] - f.cover[0] >= Math.min(f.w, f.h) * 0.33, JSON.stringify(f.cover));
  check(`${tag}: Close is big enough to tap`, f.close[3] - f.close[1] >= 32 && f.close[2] - f.close[0] >= 32, JSON.stringify(f.close));
  if (SHOTS) await p.screenshot({ path: path.join(SHOTS, `${name}-phone-${how}.png`) });
  // Every game's name and line fit the room kept for them: stepping through all twenty, nothing below them moves.
  const tops = [];
  for (let i = 0; i < 20; i++) { tops.push(await p.evaluate(() => [document.querySelector('.gf-stage').getBoundingClientRect().top, document.querySelector('.gf-nav').getBoundingClientRect().top].map(Math.round).join(','))); await p.keyboard.press('ArrowRight'); }
  await p.keyboard.press('Home');
  await p.waitForTimeout(800);
  check(`${tag}: stepping through all twenty, the covers and the row never move`, new Set(tops).size === 1, [...new Set(tops)].join(' / '));
  await p.touchscreen.tap(...(await edge(p, 1)));
  await p.waitForTimeout(200);
  const tapped = await at(p);
  // A swipe: real touch in Chrome, a mouse drag in WebKit. Firefox under Playwright sends a phone page no pointer
  // events for a dragged mouse and has no touch drag, so its swipe is the one thing not checked there.
  const [sx, sy] = await centre(p, '.gf-stage');
  if (name === 'firefox') await p.keyboard.press('ArrowRight').then(() => p.keyboard.press('ArrowRight'));
  else if (name === 'chrome') {
    const cdp = await ctx.newCDPSession(p), touch = (type, x) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: sy }] });
    // A finger's pace, resting before it lifts: a flick's fling (run even with nothing to scroll) would spend the next tap.
    await touch('touchStart', sx); for (let k = 1; k <= 8; k++) { await touch('touchMove', sx - k * 17); await p.waitForTimeout(16); }
    await p.waitForTimeout(150); await touch('touchEnd');
  } else {
    await p.mouse.move(sx, sy); await p.mouse.down(); await p.mouse.move(sx - 70, sy, { steps: 6 }); await p.mouse.move(sx - 136, sy, { steps: 6 }); await p.mouse.up();
  }
  await p.waitForTimeout(500);
  const swiped = await at(p);
  await p.tap('.gf-tile:nth-child(20)');
  const jumped = await at(p);
  check(`${tag}: tap the next cover, swipe two on${name === 'firefox' ? ' (keys in Firefox)' : ''}, tap a tile`, tapped === AZ[1] && swiped === AZ[3] && jumped === AZ[19], [tapped, swiped, jumped].join(' | '));
  const lit = await painted(p);
  check(`${tag}: all twenty covers painted`, lit.every(n => n > 100), lit.join(' '));
  // Smaller phones, held either way: still all of it on screen with nothing to scroll.
  if (how === 'upright') {
    for (const [w, h, way] of SHORT_PHONES) {
      await p.setViewportSize({ width: w, height: h });
      await p.waitForTimeout(400);
      const s = await fit(p);
      check(`${tag}: a ${w}x${h} phone held ${way}: all of it on screen, none over another, nothing to scroll`, fits(s), JSON.stringify(s));
      if (SHOTS && w === 667) await p.screenshot({ path: path.join(SHOTS, `${name}-phone-${w}x${h}.png`) });
    }
    // Without the glide between covers, so each one is measured where it stops.
    await p.emulateMedia({ reducedMotion: 'reduce' });
    for (const [w, h] of NARROW) {
      await p.setViewportSize({ width: w, height: h });
      await p.waitForTimeout(400);
      await p.keyboard.press('Home');
      await p.waitForTimeout(100);
      const sizes = new Set(), wrong = [];
      for (let i = 0; i < 20; i++) {
        sizes.add(await p.evaluate(() => document.querySelector('.gf-item.on').offsetWidth));
        const s = await fit(p);
        if (!fits(s)) wrong.push(AZ[i]);
        await p.keyboard.press('ArrowRight');
      }
      await p.keyboard.press('Home');
      check(`${tag}: a ${w}x${h} phone, all twenty: the cover one size whichever game, and all of it fits`, sizes.size === 1 && !wrong.length, `covers ${[...sizes].join(' or ')} px wide, ${wrong.length ? 'not fitting: ' + wrong.join(', ') : 'all fit'}`);
    }
    await p.emulateMedia({ reducedMotion: null });
    await p.setViewportSize(opts.viewport);
  }
  await p.tap('.pn-games h2 button');
  check(`${tag}: Close closes it`, !(await p.evaluate(() => !!document.querySelector('.pn'))));
  check(`${tag}: no page errors`, errs.length === 0, errs.slice(0, 3).join(' | '));
  await ctx.close();
}

(async () => {
  const only = process.env.GAMES_ONLY;
  for (const [name, start, q] of [['chrome', () => launch(pw.chromium, CHROME), 'high'], ['firefox', () => launch(pw.firefox), 'low'], ['webkit', () => launch(pw.webkit), 'low']]) {
    if (only && only !== name) continue;
    const b = await start();
    try {
      await computer(name, b, q);
      await heights(name, b, q);
      // Firefox has no phone mode under Playwright; it takes the phone's size and touch.
      const strip = o => (name === 'firefox' ? { ...o, isMobile: undefined } : o);
      await phone(name, b, strip(UPRIGHT), 'upright');
      if (name === 'chrome') await phone(name, b, SIDEWAYS, 'sideways');
    } catch (e) { check(`${name}: ran to the end`, false, e.message.split('\n')[0]); } finally { await b.close(); }
  }
  console.log(rows.join('\n'));
  const failed = rows.filter(r => r.startsWith('FAIL')).length;
  console.log(`${rows.length - failed} of ${rows.length} passed`);
  process.exit(failed ? 1 : 0);
})();
