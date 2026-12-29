// My story: offered at the door on any key, replayed from the TV and the computer. In Chrome on a desktop and a phone
// it plays the right cut filling the window with no player, keeps the house quiet, skips on a held Space or finger,
// keeps the loading line off the picture, ends at the door on the drawing (in, or watch again) and lets you in.
// Skipped after 9 s while the house still loads at high quality, it has lost next to no picture, its sound never waited, and
// the wait at the door is short (run it with the machine otherwise quiet).
// Watched on, the loading line under it comes to a hundred and says that home is ready, and never keeps saying one thing.
//   LOFT_URL=http://127.0.0.1:8815 node test/film.js           all of it, or one part: smooth, watched, chrome, ending, firefox, webkit
// Firefox and WebKit under Playwright may lack the video's codec, so there it must either play or say it cannot.
const pw = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const { launch } = require('./quiet');
const BASE = process.env.LOFT_URL || 'http://127.0.0.1:8810';
const VIEWS = [['desktop', { viewport: { width: 1280, height: 800 } }, 'wide'], ['phone', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }, 'tall']];

const CHROME = { channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'] };

const rows = [];
const check = (name, ok, detail = '') => rows.push(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' (' + detail + ')' : ''}`);

async function page(b, opts) {
  const ctx = await b.newContext(opts);
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/favicon|404/.test(m.text()) && !/youtube/.test(m.location()?.url || '')) errs.push(m.text().slice(0, 160)); });
  return { ctx, p, errs };
}
// How the open story sits on the screen: the picture drawn inside the video's box, the picture without its own black
// bars (the wide cut is 1920 by 804 inside 1920 by 1080), and where the loading line, BH-22 and the skip ring are.
const state = p => p.evaluate(() => {
  const box = document.querySelector('.video.film'), v = box?.querySelector('video');
  if (!box) return null;
  const r = v.getBoundingClientRect(), k = Math.min(r.width / (v.videoWidth || 1), r.height / (v.videoHeight || 1));
  const w = v.videoWidth * k, h = v.videoHeight * k, top = r.top + (r.height - h) / 2, bar = v.videoWidth > v.videoHeight ? h * 138 / 1080 : 0;
  const pic = { top: top + bar, bottom: top + h - bar }, skip = box.querySelector('.i-skip'), load = document.getElementById('loading');
  const rect = el => (el && !el.closest('[hidden]') && el.getClientRects().length ? el.getBoundingClientRect() : null);
  const off = el => { const q = rect(el); return !q || q.top >= pic.bottom - 1 || q.bottom <= pic.top + 1; };
  return { src: v.currentSrc || v.src, t: v.currentTime, muted: v.askedMuted, controls: v.controls, note: box.querySelector('.film-note')?.textContent || '',
    fits: r.left >= 0 && r.top >= 0 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5, fill: Math.max(w / innerWidth, h / innerHeight),
    ratio: w / h, label: skip?.textContent || '', gain: window.__loft?.houseGain ?? null, scene: document.querySelector('.i-end') ? 'end' : 'film',
    clear: off(skip) && off(load.querySelector('.i-gauge')) && off(load.querySelector('.i-bh')) && off(load.querySelector('.say')), over: load.classList.contains('over'), loadShown: getComputedStyle(load).display !== 'none' };
});
const playing = p => p.waitForFunction(() => { const v = document.querySelector('.video.film video'); return v && v.currentTime > 1.5; }, null, { timeout: 30000 }).then(() => true, () => false);
const isOpen = p => p.evaluate(() => !!document.querySelector('.video.film'));
// A held finger (or mouse) on the story for 1.3 s, as a phone skips it.
const holdFinger = async p => {
  await p.evaluate(() => document.querySelector('.video.film').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })));
  await p.waitForTimeout(1300);
  await p.evaluate(() => dispatchEvent(new PointerEvent('pointerup', { bubbles: true })));
};
const inside = p => p.evaluate(() => ({ film: !!document.querySelector('.video.film'), gate: document.querySelector('#gate').classList.contains('gone'), gain: __loft.houseGain, mode: __loft.mode }));

async function chrome() {
  const b = await launch(pw.chromium, CHROME);
  for (const [view, opts, cut] of VIEWS) {
    const { ctx, p, errs } = await page(b, opts);
    const tag = `chrome ${view}`;
    await p.goto(BASE + '/?q=low');
    // The door: the house drawn as it loads, the press, the loading line.
    const door = await p.evaluate(() => ({ press: document.querySelector('#film')?.textContent, paths: document.querySelectorAll('#gate .i-house path').length,
      gauge: !!document.querySelector('#loading .i-gauge .i-bh svg'), wide: document.documentElement.scrollWidth <= innerWidth }));
    check(`${tag}: the door draws the house, offers the story and shows the loading line`, door.press === (opts.hasTouch ? 'TAP TO START' : 'PRESS ANY KEY') && door.paths === 14 && door.gauge && door.wide, JSON.stringify(door));
    await p.waitForFunction(() => document.querySelector('#film.ready') && document.querySelector('#enter.ready') && document.querySelector('#enter').getAttribute('aria-disabled') === 'false', null, { timeout: 90000 });
    if (opts.hasTouch) await p.tap('#film'); else await p.keyboard.press(' ');
    const played = await playing(p);
    let s = await state(p);
    check(`${tag}: ${opts.hasTouch ? 'a tap' : 'any key'} plays the ${cut} cut at the door`, played && s && s.src.endsWith(`home-film-${cut}.mp4`), s && `${s.src.split('/').pop()} at ${s.t.toFixed(1)} s`);
    check(`${tag}: it fills the window, its shape kept, with no player`, s && s.fits && s.fill > 0.97 && Math.abs(s.ratio - (cut === 'wide' ? 16 / 9 : 9 / 16)) < 0.02 && !s.controls, s && `fill ${s.fill.toFixed(3)}, ratio ${s.ratio.toFixed(3)}`);
    check(`${tag}: the house is silent while it plays`, s && !s.gain, s && `gain ${s.gain}`);
    check(`${tag}: it says how to skip it`, s && s.label === (opts.hasTouch ? 'Hold to skip' : 'Hold SPACE to skip'), s && s.label);
    check(`${tag}: the loading line, BH-22 and the skip ring stay off the picture`, s && s.over && s.clear, JSON.stringify(s && { over: s.over, clear: s.clear }));
    // The room stops drawing while it plays; what else the house fetches is made ready behind it, a piece at a time.
    let f0, f1;
    for (let i = 0; i < 45 && (f0 === undefined || f1 !== f0); i++) {
      f0 = await p.evaluate(() => __loft.renderer.info.render.frame);
      await p.waitForTimeout(1000);
      f1 = await p.evaluate(() => __loft.renderer.info.render.frame);
    }
    check(`${tag}: the room stops drawing behind the story`, f1 === f0, `${f1 - f0} frames in a second`);
    // How high I get from here on: the Space that played the story once made me jump as it ended.
    await p.evaluate(() => { const L = __loft; window.__rise = [L.pos.y, L.pos.y]; (function look() { __rise = [Math.min(__rise[0], L.pos.y), Math.max(__rise[1], L.pos.y)]; requestAnimationFrame(look); })(); });
    // A short press never skips; a held one does, and you are in with the house's sound back.
    if (opts.hasTouch) {
      await p.tap('.video.film');
      await p.waitForTimeout(400);
      check(`${tag}: a tap does not skip it`, await isOpen(p));
      await holdFinger(p);
    } else {
      await p.keyboard.press(' ');
      await p.waitForTimeout(400);
      check(`${tag}: a quick Space does not skip it`, await isOpen(p));
      await p.keyboard.down(' '); await p.waitForTimeout(1300); await p.keyboard.up(' ');
    }
    await p.waitForTimeout(1500);
    const inn = await inside(p);
    check(`${tag}: holding skips it and lets you in, sound back on`, !inn.film && inn.gate && inn.gain > 0.8 && inn.mode === 'walk', JSON.stringify(inn));
    const rise = await p.evaluate(() => __rise[1] - __rise[0]);
    check(`${tag}: and I stand at the door, no jump`, rise < 0.1, `${rise.toFixed(3)} m`);
    // Regression: the faded door's buttons stayed clickable (and reachable by Tab) in the middle of the screen all visit.
    const doorAfter = await p.evaluate(() => [...document.querySelectorAll('#gate button')].map(b => {
      const r = b.getBoundingClientRect(), hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return { id: b.id, hit: !!hit && !!hit.closest('#gate'), shown: getComputedStyle(b).visibility !== 'hidden' };
    }));
    const loadGone = await p.evaluate(() => getComputedStyle(document.getElementById('loading')).display === 'none');
    check(`${tag}: once inside, the door's buttons can no longer be pressed or reached, and the loading line is gone`, doorAfter.length === 2 && doorAfter.every(d => !d.hit && !d.shown) && loadGone, JSON.stringify(doorAfter));
    const f2 = await p.evaluate(() => __loft.renderer.info.render.frame);
    await p.waitForTimeout(500);
    check(`${tag}: the room draws again once it closes`, await p.evaluate(f => __loft.renderer.info.render.frame > f, f2));
    // The TV's menu no longer offers the story (it has its own places); played over the room, skipping it leaves you
    // where you were.
    await p.evaluate(() => __loft.act('tv'));
    await p.waitForSelector('.tv-menu');
    const tvCards = await p.evaluate(() => [...document.querySelectorAll('.tv-mode h2')].map(e => e.textContent));
    check(`${tag}: the TV menu does not offer the story`, tvCards.length === 3 && !tvCards.some(t => /story|video/i.test(t)), tvCards.join(', '));
    await p.keyboard.press('Escape');
    await p.waitForTimeout(500);
    // Started by a real click, as the places that offer it are (a film with sound needs one to play).
    await p.evaluate(() => { const b = document.createElement('button'); b.id = 'test-film'; b.textContent = 'film'; Object.assign(b.style, { position: 'fixed', left: '8px', top: '8px', zIndex: 99 }); b.onclick = () => { b.remove(); __loft.playFilm(); }; document.body.append(b); });
    await p.click('#test-film');
    const tvPlayed = await playing(p);
    s = await state(p);
    check(`${tag}: plays over the room, house silent, no loading line`, tvPlayed && s && s.gain === 0 && !s.loadShown, s && `gain ${s.gain}`);
    await holdFinger(p);
    await p.waitForTimeout(1200);
    const after = await p.evaluate(() => ({ film: !!document.querySelector('.video.film'), gain: __loft.houseGain, mode: __loft.mode, games: !!document.querySelector('.g-overlay') }));
    check(`${tag}: skipping it leaves the room as it was`, !after.film && !after.games && after.gain > 0.8 && after.mode === 'walk', JSON.stringify(after));
    // With the house's sound off, it starts muted.
    await p.click('#snd');
    await p.evaluate(() => { __loft.playFilm(); });
    await p.waitForSelector('.video.film');
    s = await state(p);
    check(`${tag}: with the sound off it starts muted`, s && s.muted === true);
    await p.keyboard.press('Escape');
    await p.waitForTimeout(300);
    check(`${tag}: Esc closes it at once`, !(await isOpen(p)));
    await p.click('#snd');
    // The computer: story (and the old film) plays it, Esc closes it and keeps the desk; help lists story, not film.
    if (!opts.hasTouch) {
      await p.evaluate(() => __loft.useDesk());
      await p.waitForTimeout(2200);
      const runs = {};
      for (const word of ['story', 'film']) {
        await p.keyboard.type(word); await p.keyboard.press('Enter');
        runs[word] = await playing(p);
        await p.keyboard.press('Escape');
        await p.waitForTimeout(800);
      }
      const d = await p.evaluate(() => ({ film: !!document.querySelector('.video.film'), mode: __loft.mode }));
      await p.keyboard.type('help'); await p.keyboard.press('Enter');
      await p.waitForTimeout(300);
      const help = await p.evaluate(() => { const l = __loft.screens.desktop.term.lines; return l.slice(l.lastIndexOf('$ help') + 1).join(' '); });
      check(`${tag}: story and film play it, Esc closes it and keeps the desk`, runs.story && runs.film && !d.film && d.mode === 'desk', JSON.stringify({ runs, d }));
      check(`${tag}: help lists story and not film`, /\bstory\b/.test(help) && !/\bfilm\b/.test(help), help.slice(-200));
    }
    check(`${tag}: no page errors`, !errs.length, errs.join(' | '));
    await ctx.close();
  }
  await b.close();
}

// The story's end at the door, and the story started before the house is ready.
async function ending() {
  const b = await launch(pw.chromium, CHROME);
  const { ctx, p, errs } = await page(b, { viewport: { width: 1280, height: 800 } });
  // The house's canvases sent to the graphics card in each frame, and when the story's first frame and the house's
  // sound came.
  await p.addInitScript(() => {
    if (window.top !== window) return;
    window.__ups = []; let n = 0;
    // Each canvas's sends too, with when (below) and whether it had been painted yet.
    for (const k of ['texImage2D', 'texSubImage2D']) {
      const f = WebGL2RenderingContext.prototype[k];
      WebGL2RenderingContext.prototype[k] = function (...a) {
        const c = a.find(x => x instanceof HTMLCanvasElement);
        if (c) { n++; window.__sent.set(c, [...(window.__sent.get(c) || []), when() + (window.__painted.has(c) ? '' : ' blank')]); }
        return f.apply(this, a);
      };
    }
    const loop = () => { window.__ups.push(n); n = 0; requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
    const AC = window.AudioContext;
    window.AudioContext = class extends AC { constructor(...a) { window.__soundAt ??= performance.now(); super(...a); } };
    new MutationObserver(() => { const v = document.querySelector('.video.film video'); if (v && !v.__seen) { v.__seen = true; v.requestVideoFrameCallback(now => { window.__frameAt ??= now; }); } }).observe(document, { childList: true, subtree: true });
    // When each 2D canvas was painted: while the story played, at the door, or with the house shown.
    window.__painted = new Map(); window.__sent = new Map(); let phase = null;
    const when = () => {
      if (phase) return phase;
      const v = document.querySelector('.video.film video'), left = v?.duration ? v.duration - v.currentTime : Infinity;
      phase = document.getElementById('gate')?.classList.contains('gone') ? 'in' : v && !document.querySelector('.i-end') && left >= 4 ? 'story' : 'door';
      queueMicrotask(() => { phase = null; });
      return phase;
    };
    for (const k of ['fillRect', 'strokeRect', 'fillText', 'strokeText', 'fill', 'stroke', 'drawImage', 'putImageData']) {
      const f = CanvasRenderingContext2D.prototype[k];
      CanvasRenderingContext2D.prototype[k] = function (...a) { window.__painted.set(this.canvas, (window.__painted.get(this.canvas) || new Set()).add(when())); return f.apply(this, a); };
    }
  });
  await p.goto(BASE + '/?q=low');
  await p.waitForSelector('#film');
  // Any key plays it at once, the house still loading behind it.
  await p.evaluate(() => { window.__ups.length = 0; });
  await p.keyboard.press('k');
  const early = await playing(p);
  const notYet = await p.evaluate(() => document.querySelector('#enter').getAttribute('aria-disabled') === 'true' && !window.__loft);
  check('ending: any key plays the story before the house is ready', early && notYet, JSON.stringify({ early, notYet }));
  // Regression: the house's sound, half a second or more to start, started from the key and the story
  // waited for it. It starts once the story is over.
  const order = await p.evaluate(() => ({ frame: window.__frameAt, sound: window.__soundAt }));
  check("ending: the house's sound does not start while the story plays", order.frame > 0 && order.sound === undefined, JSON.stringify(order));
  // Regression: behind the story the house sent all its canvases to the graphics card at once (107 in under a second)
  // and built the gold's shaders on the spot, and the story's first frame came 4 s after the key. Three seconds in, the
  // house's screens are part way up, a few at a time.
  await p.waitForTimeout(3000);
  const ups = await p.evaluate(() => __ups.slice()), most = Math.max(...ups);
  check('ending: while the story plays, the house\'s canvases go to the graphics card a few at a time', ups.length > 0 && most <= 3, `most in one frame: ${most}, frames counted: ${ups.length}`);
  // Skipped before the house is ready: back to the door (no ending), and in by itself once home is ready. Skipped once
  // the house is built (the desk's mouse is its last piece) and waits on the story, and a few seconds on, when the last
  // of its pictures has been asked for.
  await p.waitForFunction(() => window.__deskMouse, null, { timeout: 90000 });
  await p.waitForTimeout(3000);
  await p.keyboard.press('Escape');
  await p.waitForTimeout(400);
  const back = await p.evaluate(() => ({ film: !!document.querySelector('.video.film'), end: !!document.querySelector('.i-end'), going: document.getElementById('gate').classList.contains('going'),
    prompt: getComputedStyle(document.querySelector('.i-prompt')).visibility }));
  const by = await p.waitForFunction(() => window.__loft && document.getElementById('gate').classList.contains('gone'), null, { timeout: 90000 }).then(() => true, () => false);
  await p.waitForTimeout(1500);
  const afterSkip = await inside(p);
  check('ending: skipped before home is ready, back to the door with no ending, then in by itself, sound on', !back.film && !back.end && back.going && back.prompt === 'hidden' && by && afterSkip.gain > 0.8 && afterSkip.mode === 'walk', JSON.stringify({ back, afterSkip }));
  // The house's biggest pictures are all painted before it is shown, so its first look has them.
  const big = await p.evaluate(() => {
    const T = __loft.screens.textures, map = n => __loft.scene.getObjectByName(n)?.material?.map?.image;
    const pics = { view: T.backdrop.image, neon: T.neon.image, mat: T.mat.image, postit: T.postit.image, kit: T.jersey.image, stickers: map('laptop_stickers') };
    return Object.fromEntries(Object.entries(pics).map(([k, c]) => [k, c ? { w: c.width, when: [...(window.__painted.get(c) || [])], sent: window.__sent.get(c) || [] } : null]));
  });
  check('ending: the biggest pictures are all painted before the house is shown', Object.values(big).every(x => x && x.w >= 256 && x.when.some(w => w !== 'in')), JSON.stringify(big));
  // Regression: five of them went to the graphics card blank, and again once painted. Each goes painted, and once (the view may
  // be painted again as the weather comes).
  check('ending: and go to the graphics card once each, painted',
    Object.entries(big).every(([k, x]) => x && (k === 'view' ? /^(story|door)(,(story|door))?$/ : /^(story|door)$/).test(x.sent.filter(s => !s.startsWith('in')).join())), JSON.stringify(Object.fromEntries(Object.entries(big).map(([k, x]) => [k, x?.sent]))));
  // Regression: painted by the graphics card, which shows the story too, the house's pictures cost the story 23 of its own. Only
  // the few screens that move are painted there.
  const onCard = await p.evaluate(() => {
    const T = __loft.screens.textures, live = new Set([T.tv, T.about, T.main].map(t => t.image));
    return [...window.__painted].filter(([c, when]) => when.has('story') && !live.has(c) && !c.getContext('2d').getContextAttributes().willReadFrequently).map(([c]) => `${c.width}x${c.height}`);
    // 800 by 450: the loops on the screening wall; 384 by 154: the desk map's land, whose very edges the card draws.
  });
  check('ending: behind the story the processor paints them, all but the few screens that move', onCard.every(s => /^(800x450|384x154)$/.test(s)), onCard.join(' '));
  // Watched to its end (on a fresh visit, home ready): the ending, Watch again plays it from the start.
  await p.goto(BASE + '/?q=low');
  await p.waitForFunction(() => document.querySelector('#enter.ready') && document.querySelector('#enter').getAttribute('aria-disabled') === 'false', null, { timeout: 90000 });
  await p.mouse.click(640, 120);
  const clicked = await playing(p);
  check('ending: a click anywhere on the door plays the story', clicked);
  await p.evaluate(() => { const v = document.querySelector('.video.film video'); v.currentTime = v.duration - 0.4; });
  await p.waitForSelector('.i-end', { timeout: 5000 });
  await p.waitForTimeout(4200);
  await p.click('.i-end [data-go="again"]');
  const again = await playing(p);
  const gone = await p.evaluate(() => !document.querySelector('.i-end'));
  check('ending: Watch again plays it from the start', again && gone);
  await p.evaluate(() => { const v = document.querySelector('.video.film video'); v.currentTime = v.duration - 0.4; });
  await p.waitForSelector('.i-end', { timeout: 5000 });
  // The buttons rise in from 3.7 s, over 0.7 s.
  await p.waitForTimeout(5200);
  const end = await p.evaluate(() => {
    const e = document.querySelector('.i-end'), shown = el => el && getComputedStyle(el).opacity > 0.9;
    return { title: e.querySelector('h2')?.textContent, name: e.querySelector('.i-name p')?.textContent, buttons: [...e.querySelectorAll('button')].map(x => x.textContent.trim()),
      words: shown(e.querySelector('.i-name')), row: shown(e.querySelector('.i-row')), door: shown(e.querySelector('.i-door')), bh: e.querySelector('.i-endbh').classList.contains('there'),
      loading: getComputedStyle(document.getElementById('loading')).display === 'none', skip: getComputedStyle(document.querySelector('.i-skip')).display === 'none', house: e.querySelectorAll('.i-house path').length };
  });
  check('ending: the drawing, BH-22 at the door, the door lit, Welcome Home, Enter and Watch again; the loading line gone',
    end.title === 'Welcome Home' && end.name === 'BEHBOD BABAI' && end.buttons.join('|') === 'Enter ENTER|Watch again R' && end.words && end.row && end.door && end.bh && end.loading && end.skip && end.house === 14, JSON.stringify(end));
  await p.keyboard.press('Enter');
  await p.waitForTimeout(1500);
  const inn = await inside(p);
  check('ending: Enter goes in, sound back on', !inn.film && inn.gate && inn.gain > 0.8 && inn.mode === 'walk', JSON.stringify(inn));
  check('ending: no page errors', !errs.length, errs.join(' | '));
  await ctx.close();
  await b.close();
}

// The story over the busiest of the loading: the pictures it loses, whether its sound ever waits, and the wait once it is skipped.
async function smooth() {
  const b = await launch(pw.chromium, CHROME);
  const { ctx, p, errs } = await page(b, { viewport: { width: 1440, height: 900 } });
  await p.addInitScript(() => {
    if (window.top !== window) return;
    window.__film = { lost: 0, all: 0, waits: [], jump: 0, sound: 0 };
    const AC = window.AudioContext, v = () => document.querySelector('.video.film video');
    window.AudioContext = class extends AC { constructor(...a) { super(...a); if (v()) __film.sound++; this.addEventListener('statechange', () => { if (v()) __film.sound++; }); } };
    let seen = null, off = null;
    const look = () => {
      const f = v();
      if (f && f !== seen) { seen = f; for (const e of ['waiting', 'stalled']) f.addEventListener(e, () => { if (f.currentTime > 0.1) __film.waits.push(`${e} at ${f.currentTime.toFixed(1)} s`); }); }
      if (f) { const q = f.getVideoPlaybackQuality(); __film.lost = q.droppedVideoFrames; __film.all = q.totalVideoFrames; }
      if (f && !f.paused && f.currentTime > 0.5) { const d = f.currentTime * 1000 - performance.now(); if (off !== null) __film.jump = Math.max(__film.jump, Math.abs(d - off)); off = d; }
      if (!window.__inAt && document.getElementById('gate')?.classList.contains('gone')) window.__inAt = performance.now();
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
  await p.goto(BASE + '/?q=high');
  await p.waitForSelector('#film');
  await p.waitForTimeout(700);
  await p.keyboard.press('k');
  await playing(p);
  await p.waitForFunction(() => document.querySelector('.video.film video')?.currentTime > 9, null, { timeout: 30000 });
  const at = await p.evaluate(() => performance.now()), film = await p.evaluate(() => ({ ...__film }));
  await p.keyboard.press('Escape');
  await p.waitForFunction(() => window.__inAt, null, { timeout: 60000 });
  const wait = (await p.evaluate(() => __inAt) - at) / 1000;
  // It lost 20 of 228 before the house's pictures were painted by the processor.
  check('behind the story: it loses next to none of its pictures while the house loads', film.all > 180 && film.lost <= 4, `${film.lost} of ${film.all}`);
  check('behind the story: its sound never waits, its clock never jumps, and no other sound starts', !film.waits.length && film.jump < 60 && !film.sound, JSON.stringify(film));
  // The same house takes 3.0 to 4.4 s from one run to the next, so the limit stands above that.
  check('behind the story: skipped after 9 s, home is open within 5 s', wait < 5, `${wait.toFixed(1)} s`);
  check('behind the story: no page errors', !errs.length, errs.join(' | '));
  await ctx.close();
  await b.close();
}

// Regression: the piano's pages were shown once over the door at a hundredth, and shone through the drawing as pale sheets.
async function bare() {
  const b = await launch(pw.chromium, CHROME);
  const { ctx, p, errs } = await page(b, { viewport: { width: 1280, height: 800 } });
  await p.addInitScript(() => {
    window.__over = new Set(); window.__under = new Set();
    const look = () => {
      const gate = document.getElementById('gate');
      if (gate && !gate.classList.contains('gone')) for (const e of document.body.children) {
        const c = getComputedStyle(e), r = e.getBoundingClientRect(), name = e.id || e.className || e.firstElementChild?.className || e.tagName;
        if (e === gate || c.position !== 'fixed' || c.display === 'none' || c.visibility === 'hidden' || +c.opacity === 0 || r.width * r.height < innerWidth * innerHeight / 20) continue;
        (+c.zIndex >= +getComputedStyle(gate).zIndex ? __over : __under).add(name);
      }
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
  await p.goto(BASE + '/?q=high');
  const home = await p.waitForFunction(() => document.querySelector('#loading .say')?.textContent === 'Home is ready', null, { timeout: 75000 }).then(() => true, () => false);
  await p.waitForTimeout(1500);
  const r = await p.evaluate(() => ({ over: [...__over], under: [...__under] }));
  check('the door: nothing lies over it while the house loads', home && !r.over.length, r.over.join(' | '));
  check('the door: what is shown once is shown under it', r.under.length > 1, r.under.join(' | '));
  check('the door: no page errors', !errs.length, errs.join(' | '));
  await ctx.close();
  await b.close();
}

// Regression: what is shown once behind the door waits for the story's end, and for that long the line stood at 99 % and said
// "Almost home" every two seconds.
async function watched() {
  const b = await launch(pw.chromium, CHROME);
  const { ctx, p, errs } = await page(b, { viewport: { width: 1280, height: 800 } });
  await p.addInitScript(() => {
    window.__told = []; let was = '', at = '', from = 0; window.__still = 0;
    const look = now => {
      const say = document.querySelector('#loading .say'), pct = document.querySelector('#loading .pct')?.textContent, on = !!document.querySelector('.video.film video') && !document.querySelector('.i-end');
      if (say?.classList.contains('out')) was = ''; else if (say && say.textContent !== was && say.textContent) { was = say.textContent; __told.push([was, on]); }
      if (pct !== at) { at = pct; from = now; } else if (at !== '100%') window.__still = Math.max(__still, now - from);
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
  await p.goto(BASE + '/?q=high');
  await p.waitForSelector('#film');
  await p.waitForTimeout(700);
  await p.keyboard.press('k');
  await playing(p);
  const home = await p.waitForFunction(() => document.querySelector('#loading .say')?.textContent === 'Home is ready' && document.querySelector('#loading .pct').textContent === '100%', null, { timeout: 75000 }).then(() => true, () => false);
  const r = await p.evaluate(() => ({ told: __told, still: __still / 1000, film: !!document.querySelector('.video.film video') && !document.querySelector('.i-end') }));
  const lines = r.told.map(t => t[0]);
  check('watched on: the line comes to a hundred and says that home is ready while the story still plays', home && r.film, `${lines.length} lines, last "${lines.at(-1)}"`);
  check('watched on: "Almost home" once at most, and no line twice in a row', lines.filter(l => l === 'Almost home').length <= 1 && lines.every((l, i) => l !== lines[i - 1]), lines.slice(-6).join(' | '));
  check('watched on: the number never stands still for long', r.still < 8, `${r.still.toFixed(1)} s`);
  const at = await p.evaluate(() => performance.now());
  await p.keyboard.press('Escape');
  const inside = await p.waitForFunction(() => document.getElementById('gate').classList.contains('gone') && performance.now(), null, { timeout: 30000 }).then(h => h.jsonValue(), () => 1e9);
  check('watched on: left then, I am in within 4 s', inside - at < 4000, `${((inside - at) / 1000).toFixed(1)} s`);
  check('watched on: no page errors', !errs.length, errs.join(' | '));
  await ctx.close();
  await b.close();
}

async function other(name, type) {
  const b = await launch(type);
  const { ctx, p, errs } = await page(b, { viewport: { width: 1280, height: 800 } });
  await p.goto(BASE + '/?q=low');
  await p.waitForFunction(() => document.querySelector('#enter.ready') && document.querySelector('#enter').getAttribute('aria-disabled') === 'false', null, { timeout: 120000 });
  await p.click('#film');
  const played = await playing(p);
  const s = await state(p);
  check(`${name}: the story plays or says it cannot`, played || (s && s.note), played ? 'played' : s ? `note "${s.note}"` : 'no player');
  if (await isOpen(p)) { await p.keyboard.press('Escape'); await p.waitForTimeout(400); }
  if (await p.evaluate(() => !!document.querySelector('.i-end [data-go="in"]'))) await p.click('.i-end [data-go="in"]');
  await p.waitForTimeout(1000);
  const gone = await p.evaluate(() => !document.querySelector('.video.film') && document.querySelector('#gate').classList.contains('gone'));
  check(`${name}: closing it lets you in`, gone);
  check(`${name}: no page errors`, !errs.length, errs.join(' | '));
  await ctx.close();
  await b.close();
}

(async () => {
  const parts = { bare, smooth, watched, chrome, ending, firefox: () => other('firefox', pw.firefox), webkit: () => other('webkit', pw.webkit) };
  for (const [name, part] of Object.entries(parts)) if (!process.argv[2] || process.argv[2] === name) await part();
  console.log(rows.join('\n'));
  process.exit(rows.every(r => r.startsWith('PASS')) ? 0 : 1);
})().catch(e => { console.log(rows.join('\n')); console.error('FAILED', e.message); process.exit(1); });
