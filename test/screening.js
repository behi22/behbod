// The screening corner: walking up, the wall plays the films' loops in turn and says what E does; E opens the picker
// (the room holds still, three squares play with no sound); a pick plays from the start with the house gone quiet;
// the 10 second jumps, the line, captions off then on, pause; full screen (the button at the far right, CC just left of
// it; in and out by the button, F and Esc; the player alone, the picture letterboxed, the controls fading as before, the
// captions showing; after it the player exactly as before; where a phone has none, the same look in the page); Esc back
// to the picker (sound back, the room still drawn behind it after a new window size), Esc again out (the wall plays
// again); a film that ends goes back to the picker on the next one. On a computer and a phone in Chrome; in Firefox and
// WebKit, which may lack the films' codec under Playwright, a film plays or says it cannot, and goes full screen and back.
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
const tiles = p => p.evaluate(() => [...document.querySelectorAll('.scr-tile')].map(t => { const v = t.querySelector('video'); return { title: t.textContent, muted: v.muted, playing: !v.paused && v.readyState > 2 && v.currentTime > 0.3 }; }));
const shot = async (p, name) => { if (SHOTS) await p.screenshot({ path: `${SHOTS}/${name}.png` }); };
const lineAt = (p, f) => p.evaluate(f => { const r = document.querySelector('.scr-play .track').getBoundingClientRect(); return { x: r.left + r.width * f, y: r.top + r.height / 2 }; }, f);
// Where each part of the player sits and how it is drawn, to hold the view after full screen against the one before.
const parts = p => p.evaluate(() => {
  const box = document.querySelector('.scr-play');
  const each = ['> video', '.top', '.bot', '.line', '.btns', '.btns .mid', '.ib.cc', '.ib.fs', '.cap', '.scr-x'].map(s => {
    const e = box.querySelector(':scope ' + s), r = e.getBoundingClientRect(), c = getComputedStyle(e);
    return [s, ...[r.left, r.top, r.width, r.height].map(Math.round), c.backgroundImage, c.objectFit].join(' ');
  });
  return [box.className.replace(/\b(idle|waiting)\b/g, '').trim(), ...each].join(' | ');
});
const same = (a, b) => { const x = a.split(' | '), y = b.split(' | '), i = x.findIndex((v, j) => v !== y[j]); return i < 0 ? '' : `${x[i]} -> ${y[i]}`; };
const fullView = p => p.evaluate(() => {
  const box = document.querySelector('.scr-play'), vid = box.querySelector(':scope > video'), v = vid.getBoundingClientRect(), b = box.getBoundingClientRect(), fs = box.querySelector('.ib.fs');
  return { fe: document.fullscreenElement === box, full: box.classList.contains('full'), fills: v.top === b.top && v.height === b.height && v.width === b.width && b.width === innerWidth && b.height === innerHeight,
    fit: getComputedStyle(vid).objectFit, label: fs.getAttribute('aria-label'), exitIcon: fs.innerHTML.includes('M9.5 4.5') };
});
const left = p => p.evaluate(() => { const box = document.querySelector('.scr-play'), fs = box.querySelector('.ib.fs'); return { fe: !!document.fullscreenElement, full: box.classList.contains('full'), label: fs.getAttribute('aria-label'), enterIcon: fs.innerHTML.includes('M4.5 9.5') }; });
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
  await p.evaluate(v => { document.getElementById('snd').click(); __loft.pos.set(v.x, v.y + 0.05, v.z); __loft.yaw = -Math.PI / 2; }, SPOT);
  const near = await until(p, () => __loft.near === 'video0', null, 8000);
  const words = await p.evaluate(() => document.querySelector('.prompt')?.textContent.trim() || '');
  check('at the screen, E says what it does', near && /Watch a video/.test(words), words);
  const live = await until(p, () => __loft.wall.live && __loft.wall.time > 0.5, null, 15000);
  const first = await p.evaluate(() => __loft.wall.at);
  const turned = await until(p, a => __loft.wall.at === (a + 1) % 3, first, 12000);
  check('nobody watching: the wall plays the loops, silently, one after another', live && turned, `on ${first}, then ${await p.evaluate(() => __loft.wall.at)}`);
  check("the room draws while you walk, the house's sound on", (await frames(p)) > 5 && (await p.evaluate(() => __loft.houseGain)) > 0.5);

  // Each film's second when it is first seen in the picker.
  await p.evaluate(() => {
    const first = window.__first = new Map();
    const look = () => { for (const v of document.querySelectorAll('.scr video')) if (!first.has(v) && v.isConnected && getComputedStyle(v).visibility !== 'hidden') first.set(v, v.currentTime); if (first.size < 4) requestAnimationFrame(look); };
    look();
  });
  await p.keyboard.press('KeyE');
  const opened = await until(p, () => __loft.screening.view === 'pick', null, 5000);
  await until(p, () => [...document.querySelectorAll('.scr-tile video')].every(v => !v.paused && v.readyState > 2 && v.currentTime > 0.3), null, 15000);
  await until(p, () => __first.size === 4, null, 8000);
  // Regression: every loop began at its dark first frame, so a picture stood there, went black, and came back.
  const seen = await p.evaluate(async () => { const { FILMS } = await import('/src/pure/screening.js'); return [...__first].map(([v, t]) => [v.src.match(/loop-(\w+)/)[1], +t.toFixed(2), FILMS.find(f => v.src.includes(f.id)).still]); });
  check('a film first shows at the moment its still picture was taken, never at its dark start', seen.length === 4 && seen.every(([, t, still]) => t >= still - 0.05), JSON.stringify(seen));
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

  const place = await p.evaluate(() => {
    const q = s => document.querySelector('.scr-play ' + s), r = s => q(s).getBoundingClientRect(), fs = r('.ib.fs'), cc = r('.ib.cc'), row = r('.btns');
    return { right: Math.round(row.right - fs.right), gap: Math.round(fs.left - cc.right), level: Math.abs(fs.top - cc.top), last: q('.btns .end').lastElementChild === q('.ib.fs'),
      size: [q('.ib.fs svg'), q('.ib.cc svg')].map(e => getComputedStyle(e).width).join(), label: q('.ib.fs').getAttribute('aria-label') };
  });
  check('the full screen button sits at the far right of the controls, CC just to its left, both the size of the others', place.right === 0 && place.gap > 0 && place.gap <= 14 && place.level < 1 && place.last && place.size === '26px,26px' && place.label === 'Full screen', JSON.stringify(place));
  await p.mouse.move(at.x, at.y - 180);
  const was = await parts(p);
  await p.click('.scr-play .ib.fs');
  await until(p, () => { const s = __loft.screening.player.state(); return s.fs && s.full; }, null, 5000);
  const fv = await fullView(p);
  check('the button puts the player alone in full screen: the picture fills it, letterboxed, and the button says how to leave', fv.fe && fv.full && fv.fills && fv.fit === 'contain' && fv.label === 'Exit full screen' && fv.exitIcon, JSON.stringify(fv));
  await shot(p, 'corner-player-full');
  await p.keyboard.press(' '); await p.waitForTimeout(300);
  const fPaused = (await st(p)).paused;
  await p.click('.scr-play .ib.big'); await p.waitForTimeout(400);
  const fPlaying = await st(p);
  check('in full screen Space still pauses (the click gave the focus back) and the buttons work', fPaused && !fPlaying.paused && fPlaying.fs, JSON.stringify({ fPaused, playing: !fPlaying.paused }));
  await p.keyboard.press('c');
  const fCap = await until(p, () => __loft.screening.player.state().cap.length > 0, null, 12000);
  // Wait for the fade itself, not a fixed time: a busy machine can run the 2.6 s timer and the fade late.
  await until(p, () => ['.top', '.bot'].every(s => getComputedStyle(document.querySelector('.scr-play ' + s)).opacity === '0'), null, 8000);
  const fIdle = await p.evaluate(() => { const q = s => document.querySelector('.scr-play ' + s), cap = q('.cap span').getBoundingClientRect(); return { idle: q('.scr-x').closest('.scr-play').classList.contains('idle'), top: getComputedStyle(q('.top')).opacity, bot: getComputedStyle(q('.bot')).opacity, x: getComputedStyle(q('.scr-x')).pointerEvents, cap: cap.height > 0 && cap.top >= 0 && cap.bottom <= innerHeight }; });
  await shot(p, 'corner-player-full-idle');
  await p.mouse.move(at.x, at.y - 120);
  await p.waitForTimeout(500);
  const fWoke = await p.evaluate(() => [getComputedStyle(document.querySelector('.scr-play .top')).opacity, getComputedStyle(document.querySelector('.scr-play .bot')).opacity].join());
  check('in full screen the title and controls fade while it plays and come back with the mouse, the captions staying on the picture', fCap && fIdle.idle && fIdle.top === '0' && fIdle.bot === '0' && fIdle.x === 'none' && fIdle.cap && fWoke === '1,1', JSON.stringify([fIdle, fWoke]));
  await p.keyboard.press('Escape');
  await until(p, () => !__loft.screening.player?.state().fs, null, 5000);
  await p.keyboard.press('c');
  await p.mouse.move(at.x, at.y - 180);
  await p.waitForTimeout(500);
  const out = await left(p), escView = await view(p), after = await parts(p);
  check('Esc leaves full screen and nothing else: the player is exactly as it was', escView === 'play' && !out.fe && !out.full && out.label === 'Full screen' && out.enterIcon && !same(was, after), same(was, after) || JSON.stringify(out));
  await p.keyboard.press('f');
  const fKey = await until(p, () => { const s = __loft.screening.player.state(); return s.fs && s.full; }, null, 5000);
  await p.keyboard.press('f');
  const fKeyOut = await until(p, () => !document.fullscreenElement && !__loft.screening.player.state().full, null, 5000);
  await p.mouse.move(at.x, at.y - 160); await p.waitForTimeout(500);
  const afterF = await parts(p);
  check('F goes in and out of full screen, and the player is again exactly as it was', fKey && fKeyOut && !same(was, afterF), same(was, afterF));
  // A second F before the page's full screen event has come (it can come a frame late) still brings it out: the event is
  // held back here so that moment is certain.
  await p.evaluate(() => { window.__holding = true; window.__hold = e => { if (window.__holding) e.stopImmediatePropagation(); }; addEventListener('fullscreenchange', window.__hold, true); });
  await p.keyboard.press('f');
  const inHeld = await until(p, () => !!document.fullscreenElement, null, 5000);
  await p.keyboard.press('f');
  await p.waitForTimeout(600);
  await p.evaluate(() => { window.__holding = false; removeEventListener('fullscreenchange', window.__hold, true); document.dispatchEvent(new Event('fullscreenchange')); });
  const quickOut = await until(p, () => !document.fullscreenElement && !__loft.screening.player.state().full, null, 3000);
  if (!quickOut) { await p.evaluate(() => document.fullscreenElement && document.exitFullscreen()); await until(p, () => !document.fullscreenElement, null, 3000); }
  check('F pressed again before the page has heard it is in full screen still brings it out', inHeld && quickOut);
  // Ctrl and Cmd keys stay the browser's: Ctrl+F is find in page, not full screen; Ctrl+L is the address bar, not a skip.
  const tMod = (await st(p)).t;
  await p.keyboard.press('Control+f'); await p.keyboard.press('Meta+f'); await p.keyboard.press('Control+l');
  await p.waitForTimeout(600);
  const mod = await p.evaluate(() => { const s = __loft.screening.player.state(); return { full: s.full, fs: s.fs, fe: !!document.fullscreenElement, t: s.t }; });
  check('Ctrl+F and Cmd+F leave full screen alone and Ctrl+L skips nothing', !mod.full && !mod.fs && !mod.fe && mod.t - tMod < 3, JSON.stringify({ tMod, ...mod }));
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
  const lone = await p.evaluate(() => { const q = s => document.querySelector('.scr-play ' + s), fs = q('.ib.fs').getBoundingClientRect(); return { cc: q('.ib.cc').hidden, right: Math.round(q('.btns').getBoundingClientRect().right - fs.right), shown: fs.width > 0 }; });
  check('with no captions the full screen button alone sits at the far right', lone.cc && lone.shown && lone.right === 0, JSON.stringify(lone));
  await p.mouse.move(640, 60);
  await p.keyboard.press('f');
  const storyFull = await until(p, () => { const s = __loft.screening.player?.state(); return s?.fs && s.full; }, null, 5000);
  await p.evaluate(() => { const v = __loft.screening.player.video; v.currentTime = v.duration - 1.5; });
  const ended = await until(p, () => __loft.screening.view === 'pick', null, 15000);
  const next = await p.evaluate(() => __loft.screening.chosen);
  check('My Story plays from this house; at its end the picker is back on the next film', story && /assets\/film\/home-film-wide\.mp4$/.test(ss.src) && ended && next === 1, `${ss.src.replace(/^.*\//, '')}, then on ${next}`);
  check('a film that ends in full screen leaves it as the picker comes back', storyFull && ended && !(await p.evaluate(() => document.fullscreenElement)));
  // Paradox, from its page, with its captions there to turn on.
  await p.click('.scr-tile[data-i="2"]');
  const para = await until(p, () => __loft.screening.player?.video.currentTime > 1, null, 40000);
  await p.evaluate(() => { __loft.screening.player.video.currentTime = 116; });
  await p.keyboard.press('c');
  const paraCap = await until(p, () => __loft.screening.player.state().cap.length > 0, null, 15000);
  const ps = await st(p);
  check('Paradox plays from its page and its captions come on', para && paraCap && /behi22\.github\.io\/meet-paradox\//.test(ps.src) && ps.cues > 30, `${ps.cues} cues, "${ps.cap.slice(0, 40)}"`);
  await p.keyboard.press('f');
  const paraFull = await until(p, () => { const s = __loft.screening.player?.state(); return s?.fs && s.full; }, null, 5000);
  await p.evaluate(() => __loft.screening.player.video.pause());
  await p.waitForTimeout(500);
  const capBox = await p.evaluate(() => { const r = document.querySelector('.scr-play .cap span').getBoundingClientRect(); return { x: Math.round(r.left), y: Math.round(r.top), width: Math.round(r.width), height: Math.round(r.height) }; });
  const withBar = capBox.width > 0 ? await tint(p, capBox) : null;
  await p.evaluate(() => document.querySelector('.scr-play').classList.add('idle'));
  await p.waitForTimeout(600);
  const noBar = capBox.width > 0 ? await tint(p, capBox) : null;
  check('in full screen the captions sit above the shade behind the controls: as bright with the controls showing as without', !!withBar && alike(withBar, noBar, 4), `${withBar} and ${noBar}`);
  await p.mouse.move(640, 300);
  await p.click('.scr-play .scr-x');
  const xBack = await until(p, () => __loft.screening.view === 'pick' && !document.fullscreenElement, null, 5000);
  check('the close button in full screen leaves it and goes back to the films', paraFull && xBack);
  await p.keyboard.press('Escape');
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
  await until(p, () => [...document.querySelectorAll('.scr-tile video')].every(v => !v.paused && v.readyState > 2 && v.currentTime > 0.3), null, 15000);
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
  const lone = await p.evaluate(() => { const q = s => document.querySelector('.scr-play ' + s), fs = q('.ib.fs').getBoundingClientRect(); return { cc: q('.ib.cc').hidden, right: Math.round(q('.btns').getBoundingClientRect().right - fs.right), fits: fs.left >= 0 && fs.right <= innerWidth }; });
  check('phone: the full screen button sits at the far right and fits', lone.cc && lone.right === 0 && lone.fits, JSON.stringify(lone));
  const showControls = async () => { await p.waitForTimeout(400); if ((await st(p)).idle) { await p.touchscreen.tap(195, 420); await p.waitForTimeout(500); } };
  await showControls();
  const was = await parts(p);
  await p.tap('.scr-play .ib.fs');
  await until(p, () => { const s = __loft.screening.player.state(); return s.fs && s.full; }, null, 5000);
  const fv = await fullView(p);
  await shot(p, 'corner-player-phone-full');
  await showControls();
  await p.tap('.scr-play .ib.fs');
  await until(p, () => !__loft.screening.player.state().full, null, 5000);
  await showControls();
  const backOut = await parts(p);
  check('phone: a tap goes full screen, the picture filling it, and a tap comes back to the player exactly as it was', fv.fe && fv.full && fv.fills && fv.label === 'Exit full screen' && !same(was, backOut), same(was, backOut) || JSON.stringify(fv));
  // An iPhone has no full screen for a page: the player takes the same look in the page, captions and all.
  await p.evaluate(() => Object.defineProperty(document, 'fullscreenEnabled', { configurable: true, get: () => false }));
  await showControls();
  await p.tap('.scr-play .ib.fs');
  await until(p, () => __loft.screening.player.state().full, null, 5000);
  const pv = await fullView(p);
  await shot(p, 'corner-player-phone-full-inpage');
  await showControls();
  await p.tap('.scr-play .ib.fs');
  await until(p, () => !__loft.screening.player.state().full, null, 5000);
  await showControls();
  const backIn = await parts(p);
  await p.evaluate(() => { delete document.fullscreenEnabled; });
  check('phone without full screen (an iPhone): the same full view inside the page, and back exactly as it was', !pv.fe && pv.full && pv.fills && pv.label === 'Exit full screen' && !same(was, backIn), same(was, backIn) || JSON.stringify(pv));
  await p.tap('.scr-play .scr-x');
  await p.waitForTimeout(500);
  const back = await view(p);
  await p.tap('.scr-pick .scr-x');
  await p.waitForTimeout(500);
  check('phone: the close buttons go back to the picker, then out', back === 'pick' && (await view(p)) === null);
  // A film with captions on narrow phones: CC and full screen at the right, the middle buttons still in the middle.
  await p.evaluate(() => __loft.act('video0'));
  await until(p, () => __loft.screening.view === 'pick', null, 5000);
  await p.evaluate(() => __loft.screening.play(1));
  const narrow = [];
  for (const width of [360, 320, 280]) {
    await p.setViewportSize({ width, height: 760 }); await p.waitForTimeout(400);
    narrow.push(await p.evaluate(() => {
      const r = s => document.querySelector('.scr-play ' + s).getBoundingClientRect(), mid = r('.btns .mid'), cc = r('.ib.cc'), fs = r('.ib.fs'), snd = r('.ib.snd');
      return { w: innerWidth, b: Math.round(snd.width), mid: Math.round((mid.left + mid.right) / 2 - innerWidth / 2), clear: cc.left >= mid.right && snd.right <= mid.left && fs.left >= cc.right, fits: fs.right <= innerWidth && snd.left >= 0 };
    }));
  }
  check('phone: with captions, CC and full screen fit at the right and the middle buttons stay in the middle, down to 280 wide (the buttons as big as ever at 360)', narrow.every(n => n.clear && n.fits && Math.abs(n.mid) <= 2) && narrow[0].b === 44, JSON.stringify(narrow));
  // A film with no captions keeps its full size buttons on a narrow phone.
  await p.keyboard.press('Escape'); await until(p, () => __loft.screening.view === 'pick', null, 5000);
  await p.evaluate(() => __loft.screening.play(0)); await p.waitForTimeout(600);
  const plain = await p.evaluate(() => { const r = s => document.querySelector('.scr-play ' + s).getBoundingClientRect(), mid = r('.btns .mid'), fs = r('.ib.fs'), snd = r('.ib.snd'); return { cc: document.querySelector('.scr-play .ib.cc').hidden, b: Math.round(snd.width), mid: Math.round((mid.left + mid.right) / 2 - innerWidth / 2), fits: fs.right <= innerWidth && snd.left >= 0 }; });
  check('phone: a film with no captions keeps its buttons full size and in the middle at 280 wide', plain.cc && plain.b === 44 && Math.abs(plain.mid) <= 2 && plain.fits, JSON.stringify(plain));
  await p.keyboard.press('Escape'); await p.waitForTimeout(300); await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  check('phone: no page errors', !errs.length, errs.slice(0, 3).join(' | '));
  await ctx.close();
  await b.close();
}

async function other(name, type) {
  const b = await launch(type);
  const { ctx, p, errs } = await page(b, { viewport: { width: 1280, height: 800 } });
  await p.evaluate(() => __loft.act('video0'));
  const opened = await until(p, () => document.querySelectorAll('.scr-tile').length === 3, null, 8000);
  await p.waitForTimeout(800);
  const tint0 = await tint(p);
  await p.evaluate(() => __loft.screening.play(1));
  const played = await until(p, () => __loft.screening.player?.video.currentTime > 1, null, 40000);
  const note = await p.evaluate(() => document.querySelector('.scr-play .note')?.textContent || '');
  check(`${name}: the picker opens and Meet Bex plays or says it cannot`, opened && (played || /could not be played/.test(note)), played ? 'played' : `note "${note}"`);
  await p.mouse.move(640, 300); await p.mouse.move(650, 310);
  const was = await parts(p);
  await p.click('.scr-play .ib.fs');
  await until(p, () => { const s = __loft.screening.player.state(); return s.fs && s.full; }, null, 5000);
  const fv = await fullView(p);
  await p.keyboard.press('Escape');
  const out = await until(p, () => !document.fullscreenElement && !__loft.screening.player?.state().full, null, 5000);
  await p.mouse.move(640, 300); await p.mouse.move(650, 310); await p.waitForTimeout(500);
  const after = await parts(p), still = await view(p);
  check(`${name}: full screen by the button, the picture filling it; Esc leaves it and the player is exactly as it was`, fv.fe && fv.full && fv.fills && out && still === 'play' && !same(was, after), same(was, after) || JSON.stringify(fv));
  await p.keyboard.press('Escape'); await p.waitForTimeout(800);
  const tint1 = await tint(p);
  check(`${name}: back at the picker the room is still drawn behind it`, (await view(p)) === 'pick' && alike(tint0, tint1), `${tint0} then ${tint1}`);
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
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
