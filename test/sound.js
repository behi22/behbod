// The house's sound, in real browsers (kept silent by quiet.js): on by default, on every way in, and the switch in the
// corner always saying what is really heard:
//   first    a first visit: any key as it loads, my story to its end, Enter: in the house the sound is on
//   enter    a first visit straight in with Enter, no story: on too
//   straight the page entered with no key before it (?auto): the first key or click starts it, the switch itself too
//   back     muted, then back: still muted, my story too; turned on, then back: on
//   held     a browser that plays sound only from inside a press (Safari's rule, played by a stand-in here): a tap's start
//            does not count, its end does; the switch says off until it is heard
//   again    back to the page, the browser holding the sound: the match's own button and the desk's say off too, and a press
//            on them brings the sound back, never a mute nobody chose
// Playwright's WebKit on Windows is built without web audio: there it is only checked that nothing breaks without it.
//   LOFT_URL=http://127.0.0.1:8866 node test/sound.js [parts] [browsers: chrome,firefox,webkit]
const pw = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const { launch } = require('./quiet');
const BASE = process.env.LOFT_URL || 'http://127.0.0.1:8810';
const PARTS = (process.argv[2] || 'first,enter,straight,back,held,again').split(','), BROWSERS = (process.argv[3] || 'chrome').split(',');
let fails = 0;
const check = (name, ok, detail = '') => { if (!ok) fails++; console.log(`${name}${detail ? ': ' + detail : ''} ${ok ? 'PASS' : 'FAIL'}`); };
const START = { chrome: () => launch(pw.chromium, { heard: true, channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] }), firefox: () => launch(pw.firefox, { heard: true }), webkit: () => launch(pw.webkit, { heard: true }) };
const DESK = { viewport: { width: 1280, height: 720 } }, PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };

// What is really heard, against what the switch says.
const heard = p => p.evaluate(() => {
  const s = __loft.sound, b = document.getElementById('snd'), run = s.ctx?.state === 'running';
  return { made: !!s.ctx, heard: run && s.on && s.master.gain.value > 0.5, says: b.classList.contains('on'), pressed: b.getAttribute('aria-pressed'), words: b.querySelector('.sr').textContent, kept: localStorage.getItem('home.sound') };
});
const on = r => r.heard && r.says && r.pressed === 'true' && r.words === 'Sound on';
const off = r => !r.heard && !r.says && r.pressed === 'false' && r.words === 'Sound off';
const reads = (p, want) => p.waitForFunction(w => { const s = __loft.sound; return (s.ctx?.state === 'running' && s.on && s.master.gain.value > 0.5) === w && document.getElementById('snd').classList.contains('on') === w; }, want, { timeout: 6000 }).then(() => true, () => false);
// Twice, a moment apart: a sound just started still reads as loud for an instant, before its fade from silence begins.
const becomes = async (p, want) => (await reads(p, want)) && (await p.waitForTimeout(250), reads(p, want));
// The page left and come back to, the browser holding the sound from then on (with the stand-in below).
const holdAgain = async p => {
  const hidden = v => p.evaluate(v => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => v }); document.dispatchEvent(new Event('visibilitychange')); }, v);
  await p.evaluate(() => { __loft.sound.ctx.let = false; });
  await hidden(true); await p.waitForTimeout(400); await hidden(false);
  await p.waitForFunction(() => __loft.sound.waiting, null, { timeout: 5000 });
};
// Safari's rule: a new sound clock is held, and only a resume from inside a click, a key or a tap's end lets it go.
const HELD = () => {
  const Real = window.AudioContext, may = () => ['click', 'keydown', 'pointerup', 'touchend'].includes(window.event?.type);
  window.AudioContext = class extends Real {
    constructor() { super(); this.let = may(); }
    get state() { return this.let ? super.state : 'suspended'; }
    resume() { if (!may()) return new Promise(() => {}); this.let = true; const r = super.resume(); r.then(() => this.onstatechange?.()); return r; }
  };
};

(async () => {
  for (const name of BROWSERS) {
    const b = await START[name](), phone = name !== 'firefox';
    const open = async (opts, query, script) => {
      const ctx = await b.newContext(opts), p = await ctx.newPage(), errs = [];
      p.on('pageerror', e => errs.push(e.message));
      if (script) await p.addInitScript(script);
      return { ctx, p, errs, go: () => p.goto(`${BASE}/?holiday=none&matchday=off&q=low${query}`) };
    };
    const inside = p => p.waitForFunction(() => window.__loft && document.getElementById('gate').classList.contains('gone') && !__loft.filmPlaying, null, { timeout: 120000 });
    const ready = p => p.waitForFunction(() => document.getElementById('enter').getAttribute('aria-disabled') === 'false', null, { timeout: 120000 });
    // Past my story, skipped once home is ready, or begun as the house loads and seen to its end; whether it was muted.
    const story = async (p, whole = false) => {
      await p.waitForSelector('#film.ready');
      if (!whole) await ready(p);
      await p.keyboard.press('a');
      await p.waitForFunction(() => document.querySelector('.video.film video')?.currentTime > 1, null, { timeout: 60000 });
      const muted = await p.evaluate(() => document.querySelector('.video.film video').askedMuted);
      if (whole) {
        await p.evaluate(() => { const v = document.querySelector('.video.film video'); v.currentTime = v.duration - 1; });
        await p.waitForFunction(() => { const b = document.querySelector('.i-end [data-go="in"]'); return b && !b.disabled; }, null, { timeout: 120000 });
        await p.keyboard.press('Enter');
      } else {
        // Held until it lets go: a browser drawing slowly fills the ring slowly.
        await p.keyboard.down(' ');
        await p.waitForFunction(() => !document.querySelector('.video.film:not(.leaving)'), null, { timeout: 60000 });
        await p.keyboard.up(' ');
      }
      await inside(p);
      return muted;
    };
    try {
      const bare = await b.newPage(), able = await bare.evaluate(() => 'AudioContext' in window || 'webkitAudioContext' in window);
      await bare.close();
      if (!able) {
        const { ctx, p, errs, go } = await open(DESK, '&auto');
        await go(); await inside(p);
        await p.keyboard.press('w'); await p.click('#snd'); await p.waitForTimeout(800);
        const r = await heard(p);
        check(`${name}: no web audio here at all: the house goes on, the switch says off, no error`, off(r) && !errs.length, JSON.stringify({ ...r, errs }));
        await ctx.close();
        continue;
      }
      if (PARTS.includes('first')) {
        const { ctx, p, errs, go } = await open(DESK, '');
        await go();
        const silent = await story(p, true);
        check(`${name}: a first visit, my story with its sound to its end while the house loads, then in: the sound is on in the house, and the switch says so`, silent === false && await becomes(p, true) && on(await heard(p)), JSON.stringify(await heard(p)));
        await p.click('#snd');
        check(`${name}: the switch turns it off, and that is kept`, await becomes(p, false) && off(await heard(p)) && (await heard(p)).kept === 'off');
        check(`${name}: no error on the way in`, !errs.length, errs.slice(0, 2).join(' | '));
        await ctx.close();
      }
      if (PARTS.includes('enter')) {
        const { ctx, p, errs, go } = await open(DESK, '');
        await go();
        await ready(p);
        await p.click('#enter');
        await inside(p);
        check(`${name}: straight in with Enter, no story: the sound is on`, await becomes(p, true) && on(await heard(p)), JSON.stringify(await heard(p)));
        check(`${name}: no error straight in`, !errs.length, errs.slice(0, 2).join(' | '));
        await ctx.close();
      }
      if (PARTS.includes('straight')) {
        for (const [how, press] of [['a key', p => p.keyboard.press('w')], ['a click', p => p.mouse.click(640, 200)], ['the switch itself', p => p.click('#snd')]]) {
          const { ctx, p, go } = await open(DESK, '&auto');
          await go(); await inside(p); await p.waitForTimeout(800);
          const before = await heard(p);
          await press(p);
          const now = await becomes(p, true);
          await p.waitForTimeout(500);
          check(`${name}: entered with no press before: silent and the switch says so, then ${how} starts the sound`, off(before) && !before.made && now && on(await heard(p)), JSON.stringify([before, await heard(p)]));
          await ctx.close();
        }
      }
      if (PARTS.includes('back')) {
        const { ctx, p, go } = await open(DESK, '&auto');
        await go(); await inside(p);
        await p.keyboard.press('w'); await becomes(p, true);
        await p.click('#snd'); await becomes(p, false);
        await p.goto(`${BASE}/?holiday=none&matchday=off&q=low`);
        const muted = await story(p);
        await p.keyboard.press('w'); await p.mouse.click(640, 200); await p.waitForTimeout(800);
        const still = await heard(p);
        check(`${name}: muted last time: still muted past the door and after keys and clicks, my story too`, muted === true && off(still) && !still.made, JSON.stringify({ muted, ...still }));
        await p.click('#snd');
        check(`${name}: turned on again, it is`, await becomes(p, true) && (await heard(p)).kept === 'on');
        await p.goto(`${BASE}/?holiday=none&matchday=off&q=low`);
        const silent = await story(p);
        check(`${name}: left on last time: on past the door, my story with its sound`, await becomes(p, true) && on(await heard(p)) && silent === false, JSON.stringify({ silent, ...await heard(p) }));
        await ctx.close();
      }
      if (PARTS.includes('held')) {
        const { ctx, p, go } = await open(DESK, '', HELD);
        await go();
        await story(p);
        await p.waitForTimeout(500);
        const at = await heard(p);
        await p.keyboard.press('w');
        check(`${name}: held by the browser: the switch says off until the next key, which starts the sound`, (off(at) || on(at)) && await becomes(p, true) && on(await heard(p)), JSON.stringify([at, await heard(p)]));
        await ctx.close();
        if (phone) {
          const two = await open(PHONE, '&auto', HELD);
          await two.go(); await inside(two.p); await two.p.waitForTimeout(800);
          await two.p.evaluate(() => { document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch' })); });
          await two.p.waitForTimeout(400);
          const start = await heard(two.p);
          await two.p.touchscreen.tap(200, 300);
          check(`${name}: on a phone the start of a touch starts nothing and uses nothing up; the tap does`, off(start) && await becomes(two.p, true) && on(await heard(two.p)), JSON.stringify([start, await heard(two.p)]));
          await two.ctx.close();
        }
      }
      if (PARTS.includes('again')) {
        const { ctx, p, errs, go } = await open(phone ? PHONE : DESK, '&auto', HELD), tap = q => (phone ? p.tap(q) : p.click(q));
        // The match itself never arrives: its loading screen carries the same button.
        await p.route(/games\/match3d\.js/, () => {});
        await go(); await inside(p);
        await p.keyboard.press('w'); await becomes(p, true);
        await p.evaluate(() => __loft.act('tv'));
        await p.locator('.tv-mode', { hasText: 'Play the match' }).locator('button').click();
        const says = () => p.evaluate(() => { const b = document.querySelector('.g-snd'); return [b.getAttribute('aria-pressed'), b.getAttribute('aria-label')].join(' '); });
        await p.waitForSelector('.g-snd');
        const first = await says();
        await holdAgain(p);
        const held = await says();
        await tap('.g-snd');
        const back = await becomes(p, true), r = await heard(p);
        check(`${name}: back at an open match, the sound held: its button says off, and a press on it brings the sound back`, first === 'true Sound on' && held === 'false Sound off' && back && r.heard && r.kept === 'on' && await says() === 'true Sound on', JSON.stringify([first, held, await says(), r]));
        await holdAgain(p);
        await tap('.g-title');
        const woke = await becomes(p, true), lit = await says();
        await tap('.g-snd');
        check(`${name}: a press anywhere else brings it back too and the button says so; then the button turns it off, and that is kept`, woke && lit === 'true Sound on' && await becomes(p, false) && await says() === 'false Sound off' && (await heard(p)).kept === 'off', JSON.stringify([lit, await says(), await heard(p)]));
        await tap('.g-snd'); await becomes(p, true);
        await p.keyboard.press('Escape');
        await p.waitForFunction(() => !document.querySelector('.g-overlay'));
        await p.evaluate(async () => { const m = await import('/src/pure/desktop.js'), D = __loft.screens.desktop; m.open(D.st, 'settings'); D.changed(); __loft.useDesk(); });
        const pill = p.locator('.dt-win[data-app="settings"] .dt-pill').nth(5);
        await p.waitForFunction(() => __loft.mode === 'desk' && document.querySelector('.dt-win[data-app="settings"]'), null, { timeout: 15000 });
        await p.waitForTimeout(2500);
        const was = await pill.textContent();
        await holdAgain(p);
        await p.waitForTimeout(1500);
        const mute = await pill.textContent();
        if (phone) await pill.tap(); else await pill.click();
        check(`${name}: at the desk the same: its sound button says off while held, and a press on it brings the sound back`, was === 'on' && mute === 'off' && await becomes(p, true) && (await heard(p)).kept === 'on', JSON.stringify([was, mute, await heard(p)]));
        check(`${name}: no error on the way`, !errs.length, errs.slice(0, 2).join(' | '));
        await ctx.close();
      }
    } finally { await b.close(); }
  }
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
