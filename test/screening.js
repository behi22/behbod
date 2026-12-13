// The screening corner: walking up, the wall plays the films' loops in turn and says what E does; E opens the picker
// (the room holds still, three squares play with no sound); a pick plays from the start with the house gone quiet;
// the 10 second jumps, the line, captions off then on, pause; Esc back to the picker (sound back, the room still drawn
// behind it after a new window size), Esc again out (the wall plays again); a film that ends goes back to the picker on
// the next one. On a computer and a phone in Chrome;
// in Firefox and WebKit, which may lack the films' codec under Playwright, a film plays or says it cannot.
// Pass a folder as the first argument to keep pictures of the picker and the player.
const pw = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const { launch } = require('./quiet');
const BASE = process.env.LOFT_URL || 'http://127.0.0.1:8810';
const SHOTS = process.argv[2] || null;
const CHROME = { channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] };
const b2t = (x, y, z) => ({ x, y: z, z: -y });
const SPOT = b2t(20.7, 7.65, 0);

const rows = [];
const check = (name, ok, detail = '') => rows.push(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' (' + detail + ')' : ''}`);

async function page(b, opts, q = 'low') {
  const ctx = await b.newContext(opts);
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/favicon/.test(m.text())) errs.push(m.text().slice(0, 160)); });
  await p.goto(`${BASE}/?auto&q=${q}`);
  await p.waitForFunction(() => window.__loft && __loft.renderer.info.render.calls > 0, null, { timeout: 120000 });
  await p.waitForTimeout(1500);
  return { ctx, p, errs };
}
const until = (p, f, arg, ms = 20000) => p.waitForFunction(f, arg, { timeout: ms }).then(() => true, () => false);
const st = p => p.evaluate(() => __loft.screening.player?.state() ?? null);
const view = p => p.evaluate(() => __loft.screening.view);
// The room's own frames over a second (draws from the house's camera, not the screens' copies): none while the corner
// covers it.
const frames = p => p.evaluate(() => new Promise(r => {
  const R = __loft.renderer, draw = R.render;
  let n = 0;
  R.render = function (s, c) { if (c === __loft.camera) n++; return draw.apply(this, arguments); };
  setTimeout(() => { R.render = draw; r(n); }, 1000);
}));
const tiles = p => p.evaluate(() => [...document.querySelectorAll('.scr-tile')].map(t => { const v = t.querySelector('video'); return { title: t.textContent, muted: v.muted, playing: !v.paused && v.currentTime > 0.3 }; }));
const shot = async (p, name) => { if (SHOTS) await p.screenshot({ path: `${SHOTS}/${name}.png` }); };
const lineAt = (p, f) => p.evaluate(f => { const r = document.querySelector('.scr-play .track').getBoundingClientRect(); return { x: r.left + r.width * f, y: r.top + r.height / 2 }; }, f);
// The colour of a strip down the left of the screen, where the room shows through the picker's edge.
const tint = async (p, clip = { x: 0, y: 200, width: 30, height: 300 }) => {
  const png = await p.screenshot({ clip });
  return p.evaluate(async b64 => {
    const im = await createImageBitmap(await (await fetch('data:image/png;base64,' + b64)).blob());
    const c = Object.assign(document.createElement('canvas'), { width: im.width, height: im.height }), g = c.getContext('2d');
    g.drawImage(im, 0, 0);
    const d = g.getImageData(0, 0, im.width, im.height).data, s = [0, 0, 0];
    for (let i = 0; i < d.length; i += 4) { s[0] += d[i]; s[1] += d[i + 1]; s[2] += d[i + 2]; }
    return s.map(v => Math.round(v / (d.length / 4)));
  }, png.toString('base64'));
};
const alike = (a, b, by = 6) => a.every((v, i) => Math.abs(v - b[i]) <= by);

async function computer() {
  const b = await launch(pw.chromium, CHROME);
  const { ctx, p, errs } = await page(b, { viewport: { width: 1280, height: 800 } }, 'high');
  await p.evaluate(v => { __loft.sound.start(); __loft.pos.set(v.x, v.y + 0.05, v.z); __loft.yaw = -Math.PI / 2; }, SPOT);
  const near = await until(p, () => __loft.near === 'video0', null, 8000);
  const words = await p.evaluate(() => document.querySelector('.prompt')?.textContent.trim() || '');
  check('at the screen, E says what it does', near && /Watch a video/.test(words), words);
  const live = await until(p, () => __loft.wall.live && __loft.wall.time > 0.5, null, 15000);
  const first = await p.evaluate(() => __loft.wall.at);
  const turned = await until(p, a => __loft.wall.at === (a + 1) % 3, first, 12000);
  check('nobody watching: the wall plays the loops, silently, one after another', live && turned, `on ${first}, then ${await p.evaluate(() => __loft.wall.at)}`);
  check("the room draws while you walk, the house's sound on", (await frames(p)) > 5 && (await p.evaluate(() => __loft.houseGain)) > 0.5);

  await p.keyboard.press('KeyE');
  const opened = await until(p, () => __loft.screening.view === 'pick', null, 5000);
  await until(p, () => [...document.querySelectorAll('.scr-tile video')].every(v => !v.paused && v.currentTime > 0.3), null, 15000);
  const t0 = await tiles(p);
  const head = await p.evaluate(() => document.querySelector('.scr-head h2')?.textContent);
  check('E opens the picker, titled Watch, three squares each playing its loop with no sound', opened && head === 'Watch' && t0.map(t => t.title).join() === 'My Story,Meet Bex,Paradox' && t0.every(t => t.muted && t.playing), JSON.stringify(t0));
  const held = await frames(p), wallOff = await p.evaluate(() => !__loft.wall.live);
  check('the room holds still behind it and the wall stops', held === 0 && wallOff, `${held} frames`);
  await p.keyboard.press('ArrowRight');
  await p.waitForTimeout(500);
  const chosen = await p.evaluate(() => [__loft.screening.chosen, document.querySelector('.scr-info h3')?.textContent]);
  check('the arrows choose: the big picture and its words follow', chosen[0] === 1 && chosen[1] === 'Meet Bex', chosen.join(' '));
  await shot(p, 'corner-picker-computer');

  await p.keyboard.press('Enter');
  const played = await until(p, () => __loft.screening.player?.video.currentTime > 1, null, 40000);
  const s0 = await st(p);
  const quiet = await p.evaluate(() => __loft.houseGain);
  check('a pick plays from the start, from its own page, with the house quiet', played && s0.id === 'bex' && s0.t < 4 && /behi22\.github\.io\/meet-bex\//.test(s0.src) && quiet === 0, `t ${s0?.t.toFixed(1)}, gain ${quiet}`);
  const top = await p.evaluate(() => { const k = document.querySelector('.scr-play .top .k'); return { k: k.textContent, colour: getComputedStyle(k).color, h: document.querySelector('.scr-play h1').textContent }; });
  check('the title at the very top, its kind and length in teal', top.h === 'Meet Bex' && /Voice AI demo/.test(top.k) && /7 min/.test(top.k) && top.colour === 'rgb(62, 230, 196)', JSON.stringify(top));
  const layout = await p.evaluate(() => {
    const r = s => document.querySelector(s).getBoundingClientRect(), mid = r('.scr-play .btns .mid'), line = r('.scr-play .line'), v = r('.scr-play > video'), top = r('.scr-play .top'), bot = r('.scr-play .bot');
    return { mid: (mid.left + mid.right) / 2 - innerWidth / 2, line: [line.left, innerWidth - line.right], clear: v.top >= top.bottom - 1 && v.bottom <= bot.top + 1, skip: [...document.querySelectorAll('.scr-play *')].some(e => /skip/i.test((e.getAttribute('aria-label') || '') + ' ' + e.className + ' ' + (e.children.length ? '' : e.textContent))) };
  });
  check('the controls sit in the middle with even margins, no Skip anywhere, and nothing covers the picture', Math.abs(layout.mid) < 2 && Math.abs(layout.line[0] - layout.line[1]) < 2 && layout.clear && !layout.skip, JSON.stringify(layout));
  for (let i = 0; i < 3; i++) await p.keyboard.press('ArrowRight');
  await p.waitForTimeout(400);
  const s1 = await st(p);
  const at = await lineAt(p, 0.5);
  await p.mouse.move(at.x, at.y); await p.mouse.click(at.x, at.y);
  await until(p, () => !__loft.screening.player.video.seeking && __loft.screening.player.video.readyState >= 3, null, 20000);
  const s2 = await st(p);
  check('Right jumps 10 s three times, and a click on the line goes there', s1.t - s0.t >= 28 && Math.abs(s2.t - s2.d / 2) < 3, `${s0.t.toFixed(1)} -> ${s1.t.toFixed(1)} s, line ${s2.t.toFixed(1)} of ${s2.d.toFixed(1)}`);
  await p.waitForTimeout(2500);
  const off = await st(p);
  await p.mouse.move(at.x, at.y - 200);
  await p.waitForTimeout(400);
  await shot(p, 'corner-player-computer');
  await p.keyboard.press('c');
  const on = await until(p, () => __loft.screening.player.state().cap.length > 0, null, 12000);
  const withCap = await st(p);
  await shot(p, 'corner-player-captions');
  await p.keyboard.press('c');
  await p.waitForTimeout(300);
  const offAgain = await st(p);
  check('captions start off, C turns them on (from the demo\'s own file) and off', !off.cc && off.cap === '' && on && withCap.cues > 50 && !offAgain.cc && offAgain.cap === '', `${withCap.cues} cues, "${withCap.cap.slice(0, 40)}"`);
  await p.keyboard.press(' '); await p.waitForTimeout(300);
  const paused = (await st(p)).paused;
  await p.keyboard.press(' '); await p.waitForTimeout(600);
  check('Space pauses and plays', paused && !(await st(p)).paused);
  await p.keyboard.press('Escape');
  await p.waitForTimeout(800);
  const back = await view(p), gain = await p.evaluate(() => __loft.houseGain), still = await frames(p);
  await until(p, () => [...document.querySelectorAll('.scr-tile video')].every(v => !v.paused), null, 5000);
  const t1 = await tiles(p);
  check('Esc goes back to the picker, the squares play again and the sound comes back, the room still held', back === 'pick' && t1.every(t => t.muted && t.playing) && gain > 0.3 && still === 0, `gain ${gain}`);
  const tint0 = await tint(p);
  await p.evaluate(() => { const R = __loft.renderer, draw = R.render; window.__draws = 0; window.__draw = draw; R.render = function (s, c) { if (c === __loft.camera) window.__draws++; return draw.apply(this, arguments); }; });
  await p.setViewportSize({ width: 1100, height: 700 }); await p.waitForTimeout(400);
  await p.setViewportSize({ width: 1280, height: 800 }); await p.waitForTimeout(600);
  const draws = await p.evaluate(() => { __loft.renderer.render = window.__draw; return window.__draws; });
  const tint1 = await tint(p), heldAfter = await frames(p);
  check('a new window size (full screen and back, a phone turned) with the picker open draws the room behind it again, then holds still', draws >= 1 && draws <= 4 && heldAfter === 0 && alike(tint0, tint1), `${draws} draws, ${tint0} then ${tint1}, ${heldAfter} frames after`);
  await p.keyboard.press('Escape');
  await p.waitForTimeout(600);
  const gone = await view(p), drawing = await frames(p), wallBack = await until(p, () => __loft.wall.live, null, 6000);
  check('Esc again closes it: the room draws again and the wall plays', gone === null && drawing > 5 && wallBack && !(await p.evaluate(() => document.querySelector('.scr'))), `${drawing} frames`);

  // My story from this machine; seeked to its end, it goes back to the picker on the next film.
  await p.evaluate(() => { __loft.act('video0'); });
  await until(p, () => __loft.screening.view === 'pick', null, 5000);
  await p.click('.scr-tile[data-i="0"]');
  const story = await until(p, () => __loft.screening.player?.video.currentTime > 1, null, 20000);
  const ss = await st(p);
  await p.mouse.move(640, 60);
  await p.evaluate(() => { const v = __loft.screening.player.video; v.currentTime = v.duration - 1.5; });
  const ended = await until(p, () => __loft.screening.view === 'pick', null, 15000);
  const next = await p.evaluate(() => __loft.screening.chosen);
  check('My Story plays from this house; at its end the picker is back on the next film', story && /assets\/film\/home-film-wide\.mp4$/.test(ss.src) && ended && next === 1, `${ss.src.replace(/^.*\//, '')}, then on ${next}`);
  // Paradox, from its page, with its captions there to turn on.
  await p.click('.scr-tile[data-i="2"]');
  const para = await until(p, () => __loft.screening.player?.video.currentTime > 1, null, 40000);
  await p.evaluate(() => { __loft.screening.player.video.currentTime = 116; });
  await p.keyboard.press('c');
  const paraCap = await until(p, () => __loft.screening.player.state().cap.length > 0, null, 15000);
  const ps = await st(p);
  check('Paradox plays from its page and its captions come on', para && paraCap && /behi22\.github\.io\/meet-paradox\//.test(ps.src) && ps.cues > 30, `${ps.cues} cues, "${ps.cap.slice(0, 40)}"`);
  await p.keyboard.press('Escape'); await p.keyboard.press('Escape');
  await p.waitForTimeout(400);
  check('computer: no page errors', !errs.length, errs.slice(0, 3).join(' | '));
  await ctx.close();
  await b.close();
}

async function phone() {
  const b = await launch(pw.chromium, CHROME);
  const { ctx, p, errs } = await page(b, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await p.evaluate(v => { __loft.pos.set(v.x, v.y + 0.05, v.z); __loft.yaw = -Math.PI / 2; }, SPOT);
  await p.waitForTimeout(800);
  await p.evaluate(() => __loft.act('video0'));
  await until(p, () => [...document.querySelectorAll('.scr-tile video')].every(v => !v.paused && v.currentTime > 0.3), null, 15000);
  const t0 = await tiles(p), wide = await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  const sub = await p.evaluate(() => { const e = document.querySelector('.scr-head .sub'), r = e.getBoundingClientRect(); return r.width > 0 && r.left >= 0 && r.right <= innerWidth && e.textContent; });
  check('phone: the picker fits, its line shows under Watch, three squares playing with no sound', t0.length === 3 && t0.every(t => t.muted && t.playing) && wide && sub === 'Pick one to watch from the start', JSON.stringify([t0.map(t => t.playing), sub]));
  await shot(p, 'corner-picker-phone');
  await p.tap('.scr-tile[data-i="0"]');
  const played = await until(p, () => __loft.screening.player?.video.currentTime > 1, null, 20000);
  const s0 = await st(p);
  check('phone: a tap plays, and my story is the tall cut', played && /home-film-tall\.mp4$/.test(s0.src), s0?.src.replace(/^.*\//, ''));
  const fits = await p.evaluate(() => { const r = document.querySelector('.scr-play .bot').getBoundingClientRect(), x = document.querySelector('.scr-play .scr-x').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && x.right <= innerWidth && x.top >= 0; });
  check('phone: the controls and the close button fit on the screen', fits);
  await p.waitForTimeout(3200);
  const idle = (await st(p)).idle;
  await p.touchscreen.tap(195, 420);
  await p.waitForTimeout(500);
  const shown = !(await st(p)).idle;
  check('phone: the controls fade while it plays and a tap brings them back', idle && shown);
  await shot(p, 'corner-player-phone');
  const before = (await st(p)).t;
  await p.touchscreen.tap(350, 420); await p.waitForTimeout(120); await p.touchscreen.tap(350, 420);
  await p.waitForTimeout(700);
  const after = (await st(p)).t;
  check('phone: two quick taps on the right jump 10 s', after - before >= 9 && after - before < 13, `${before.toFixed(1)} -> ${after.toFixed(1)}`);
  await p.tap('.scr-play .scr-x');
  await p.waitForTimeout(500);
  const back = await view(p);
  await p.tap('.scr-pick .scr-x');
  await p.waitForTimeout(500);
  check('phone: the close buttons go back to the picker, then out', back === 'pick' && (await view(p)) === null);
  check('phone: no page errors', !errs.length, errs.slice(0, 3).join(' | '));
  await ctx.close();
  await b.close();
}

async function other(name, type) {
  const b = await launch(type);
  const { ctx, p, errs } = await page(b, { viewport: { width: 1280, height: 800 } });
  await p.evaluate(() => __loft.act('video0'));
  const opened = await until(p, () => document.querySelectorAll('.scr-tile').length === 3, null, 8000);
  await p.evaluate(() => __loft.screening.play(1));
  const played = await until(p, () => __loft.screening.player?.video.currentTime > 1, null, 40000);
  const note = await p.evaluate(() => document.querySelector('.scr-play .note')?.textContent || '');
  check(`${name}: the picker opens and Meet Bex plays or says it cannot`, opened && (played || /could not be played/.test(note)), played ? 'played' : `note "${note}"`);
  await p.keyboard.press('Escape'); await p.waitForTimeout(300); await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  check(`${name}: Esc twice closes it`, (await view(p)) === null);
  check(`${name}: no page errors`, !errs.length, errs.slice(0, 3).join(' | '));
  await ctx.close();
  await b.close();
}

(async () => {
  // ONLY=computer,phone runs just those parts.
  const only = (process.env.ONLY || 'computer,phone,firefox,webkit').split(',');
  if (only.includes('computer')) await computer();
  if (only.includes('phone')) await phone();
  if (only.includes('firefox')) await other('firefox', pw.firefox);
  if (only.includes('webkit')) await other('webkit', pw.webkit);
  console.log(rows.join('\n'));
  process.exit(rows.every(r => r.startsWith('PASS')) ? 0 : 1);
})().catch(e => { console.log(rows.join('\n')); console.error('FAILED', e.message); process.exit(1); });
