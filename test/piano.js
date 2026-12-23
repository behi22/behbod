// The piano's own things, on a computer and a phone, lamps on and off:
//   the note names on the keys;
//   the lamp that warms while it plays;
//   the sheet music that turns its pages with the song;
//   a song asked for with the sound left off on an earlier visit.
//   LOFT_URL=http://127.0.0.1:8822 node test/piano.js [names|lamp|sheet|silent|phone|all]
const pw = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const { launch } = require('./quiet');
const BASE = process.env.LOFT_URL || 'http://127.0.0.1:8810';
const ONLY = process.argv[2] || 'all', OUT = process.argv[3];
const want = k => ONLY === 'all' || ONLY === k;
const b2t = (x, y, z) => ({ x, y: z, z: -y });
let fails = 0;
const check = (name, ok, detail = '') => { if (!ok) fails++; console.log(`${name}${detail ? ' ' + detail : ''} ${ok ? 'PASS' : 'FAIL'}`); };
const DESK = { viewport: { width: 1280, height: 800 } };
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
const OUTSIDE = /youtube|google|gstatic|ytimg|ggpht|doubleclick|open-meteo/;

function watch(p, errs) {
  p.on('pageerror', e => errs.push(e.message));
  p.on('response', r => { if (r.status() >= 400 && !OUTSIDE.test(r.url())) errs.push(`http ${r.status()} ${r.url().slice(0, 140)}`); });
  p.on('console', m => {
    if (m.type() === 'error' && !/favicon/.test(m.text()) && !OUTSIDE.test(m.location()?.url || '')) errs.push(m.text().slice(0, 200));
    if (m.type() === 'warning' && /\[(loft|range)\]|GL_|WebGL/.test(m.text())) errs.push(m.text().slice(0, 200));
  });
}
// `sound`: come in through the door, which starts the sound; otherwise the page opens straight in, silent.
async function open(b, opts, { sound = false, extra = '' } = {}) {
  const ctx = await b.newContext(opts), p = await ctx.newPage(), errs = [];
  watch(p, errs);
  await p.goto(`${BASE}/?q=low${sound ? '' : '&auto'}${extra}`);
  await p.waitForFunction(() => window.__loft && window.__loft.renderer.info.render.calls > 0, null, { timeout: 120000 });
  if (sound) { await p.waitForSelector('#enter.ready', { timeout: 120000 }); await p.click('#enter'); }
  await p.waitForTimeout(800);
  return { ctx, p, errs };
}
async function sit(p) {
  await p.evaluate(q => { __loft.pos.set(q.x, q.y + 0.05, q.z); }, b2t(16.0, 8.9, 0));
  await p.waitForTimeout(300);
  await p.evaluate(() => __loft.act('piano'));
  await p.waitForFunction(() => __loft.mode === 'sit' && document.querySelector('.pm-keys'), null, { timeout: 10000 });
  await p.waitForTimeout(1300);
}
const button = (p, text) => p.locator('.pm button', { hasText: text }).first();
const hide = (p, hidden) => p.evaluate(h => {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') });
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => h });
  document.dispatchEvent(new Event('visibilitychange'));
}, hidden);
// A fixed camera's picture (no character), and the pixels inside a box of it.
const picture = (p, eye, at, fov = 30) => p.evaluate(async ([e, a, fv]) => {
  const L = __loft, c = L.camera.clone(), r = L.renderer, THREE = await import('three');
  c.position.set(e.x, e.y, e.z); c.lookAt(a.x, a.y, a.z); c.fov = fv; c.aspect = 1.5; c.updateProjectionMatrix();
  const pr = r.getPixelRatio(), size = r.getSize(new THREE.Vector2()), cc = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha();
  r.setPixelRatio(1); r.setSize(300, 200, false); r.setClearColor(0x000000, 1);
  const vis = L.me.root.visible; L.me.root.visible = false;
  r.render(L.scene, c);
  const url = r.domElement.toDataURL('image/png');
  L.me.root.visible = vis; r.setPixelRatio(pr); r.setSize(size.x, size.y, false); r.setClearColor(cc, ca);
  const img = await new Promise(res => { const i = new Image(); i.onload = () => res(i); i.src = url; });
  const cv = document.createElement('canvas'); cv.width = 300; cv.height = 200;
  const g = cv.getContext('2d'); g.drawImage(img, 0, 0);
  return Array.from(g.getImageData(0, 0, 300, 200).data);
}, [b2t(...eye), b2t(...at), fov]);
const region = (px, x0, y0, x1, y1) => {
  let r = 0, g = 0, b = 0, n = 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = (y * 300 + x) * 4; r += px[i]; g += px[i + 1]; b += px[i + 2]; n++; }
  return { r: r / n, g: g / n, b: b / n, lum: (0.2126 * r + 0.7152 * g + 0.0722 * b) / n };
};
// The lamp's bulb and the sheet music, from just off the piano.
const LAMP_VIEW = [[18.9, 10.25, 1.45], [18.59, 10.66, 1.51]];
const SHEET_VIEW = [[18.35, 9.95, 1.62], [18.35, 10.62, 1.26]];

(async () => {
  const SH = await import('../web/src/pure/sheet.js');
  const { noteName } = await import('../web/src/pianomode.js');
  const b = await launch(pw.chromium, { channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
  try {
    // ---------- the note names ----------
    if (want('names')) {
      const { ctx, p, errs } = await open(b, DESK);
      await sit(p);
      const off = await p.evaluate(() => ({ names: document.querySelector('.pm-keys').classList.contains('names'), shown: [...document.querySelectorAll('.pm-n')].filter(n => getComputedStyle(n).display !== 'none').length,
        pressed: [...document.querySelectorAll('.pm button')].find(b => b.textContent === 'Note names')?.getAttribute('aria-pressed'), letters: [...document.querySelectorAll('.pm-w span')].map(s => s.textContent).join('') }));
      check('the note names are hidden at first, the keyboard letters still on their keys', !off.names && off.shown === 0 && off.pressed === 'false' && off.letters === 'ASDFGHJKL;', JSON.stringify(off));
      await p.keyboard.press('KeyN');
      await p.waitForTimeout(150);
      const on = await p.evaluate(() => [...document.querySelectorAll('.pm-keys [data-m]')].map(k => {
        const n = k.querySelector('.pm-n'), r = document.createRange(); r.selectNodeContents(n);
        const box = r.getBoundingClientRect(), key = k.getBoundingClientRect();
        return { m: +k.dataset.m, text: n.textContent, shown: getComputedStyle(n).display !== 'none', px: parseFloat(getComputedStyle(n).fontSize), fits: box.left >= key.left - 0.5 && box.right <= key.right + 0.5 && box.bottom <= key.bottom };
      }));
      const right = on.every(k => k.text === noteName(k.m));
      check('N shows the names, C3 to C6 with the octave on each C, sharps on the black keys', right && on.every(k => k.shown) && on.length === 37, on.slice(0, 13).map(k => k.text).join(' '));
      check('every name fits inside its key at a readable size', on.every(k => k.fits && k.px >= 9), JSON.stringify(on.filter(k => !k.fits || k.px < 9).slice(0, 3)));
      const metronome = await p.evaluate(() => { let mesh = 0; __loft.scene.traverse(o => { if (/metronome/.test(o.name)) mesh++; }); return { mesh, said: /metronome|bpm/i.test(document.querySelector('.pm').textContent), api: 'metronome' in __loft.audio }; });
      check('there is no metronome: not on the lid, not in the panel, not in the sound', !metronome.mesh && !metronome.said && !metronome.api, JSON.stringify(metronome));
      check('the button says the names are on', (await button(p, 'Note names').getAttribute('aria-pressed')) === 'true');
      // With Ctrl held, N is the browser's new window: the piano leaves it alone.
      const browsers = await p.evaluate(() => { const e = new KeyboardEvent('keydown', { code: 'KeyN', key: 'n', ctrlKey: true, bubbles: true, cancelable: true }); window.dispatchEvent(e); return [e.defaultPrevented, document.querySelector('.pm-keys').classList.contains('names')]; });
      check('Ctrl and N is left to the browser', browsers[0] === false && browsers[1] === true, JSON.stringify(browsers));
      // Kept for the next visit, and through standing up and sitting down again.
      await p.keyboard.press('Escape'); await p.waitForTimeout(1500);
      await p.reload();
      await p.waitForFunction(() => window.__loft && window.__loft.renderer.info.render.calls > 0, null, { timeout: 120000 });
      await sit(p);
      const kept = await p.evaluate(() => document.querySelector('.pm-keys').classList.contains('names'));
      await button(p, 'Note names').click();
      await p.waitForTimeout(150);
      const after = await p.evaluate(() => [document.querySelector('.pm-keys').classList.contains('names'), localStorage.getItem('loft.notenames')]);
      check('the choice is remembered on the next visit, and a click turns them off again', kept && after[0] === false && after[1] === '0', JSON.stringify({ kept, after }));
      check('names: no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
      await ctx.close();
    }

    // ---------- a song with the sound left off ----------
    // A page opened straight in is one of a visitor who turned the sound off last time (see quiet.js).
    if (want('silent')) for (const [what, opts] of [['computer', DESK], ['phone', PHONE]]) {
      const { ctx, p, errs } = await open(b, opts);
      await sit(p);
      const song = () => p.evaluate(() => ({ made: !!__loft.sound.ctx, playing: __loft.audio.piano.playing, earned: __loft.progress.has('piano'), says: document.getElementById('toast').textContent, lit: document.querySelectorAll('.pm-keys .on, .pm-keys .duet').length }));
      await button(p, 'Play for me').click();
      await p.waitForTimeout(700);
      const off = await song();
      const clear = await p.evaluate(() => { const r = [...document.querySelectorAll('#lane .nt .tx')].find(e => e.textContent === document.getElementById('toast').textContent)?.getBoundingClientRect() || {}, q = document.querySelector('.pm').getBoundingClientRect(); return r.width > 0 && r.left >= 0 && r.right <= innerWidth && (r.bottom <= q.top || r.top >= q.bottom); });
      if (OUT) await p.screenshot({ path: `${OUT}/piano-silent-${what}.png` });
      check(`${what}: a song asked for with the sound left off says to turn it on, where it can be read, and earns nothing`, !off.made && !off.playing && !off.earned && off.says === 'Turn the sound on (top right) to hear a song.' && clear, JSON.stringify({ ...off, clear }));
      await p.click('#snd');
      await button(p, 'Play for me').click();
      const plays = await p.waitForFunction(() => document.querySelector('.pm-keys .on, .pm-keys .duet'), null, { timeout: 5000 }).then(() => true, () => false);
      const on = await song();
      check(`${what}: turned on, it plays and counts`, plays && on.playing && on.earned, JSON.stringify(on));
      check(`${what}, sound left off: no page errors`, errs.length === 0, errs.slice(0, 3).join(' | '));
      await ctx.close();
    }

    // ---------- the lamp ----------
    if (want('lamp')) {
      const { ctx, p, errs } = await open(b, DESK, { extra: '&time=22:00' });
      const bulbs = () => p.evaluate(() => { const out = []; __loft.scene.traverse(o => { if (o.isMesh && o.material?.userData?.lamp === 'bulb' && o.name !== 'pianolamp_glow_warm') out.push(o.name + ':' + o.material.color.toArray().map(v => +v.toFixed(4)).join()); }); return out.join('|'); });
      const rest = await p.evaluate(() => ({ k: __piano.lamp.k, shown: __piano.lamp.glow.visible, switched: __piano.lamp.glow.material.customProgramCacheKey?.() === 'lamp', built: !!__loft.renderer.properties.get(__piano.lamp.glow.material).currentProgram }));
      check('at rest the warm glow is not drawn at all; it is on the light switch, its shader built with the rest of the house', rest.k === 0 && !rest.shown && rest.switched && rest.built, JSON.stringify(rest));
      const bulbs0 = await bulbs();
      const cold = region(await picture(p, ...LAMP_VIEW), 120, 75, 180, 125);
      await sit(p);
      for (let i = 0; i < 8; i++) { await p.keyboard.press(['KeyA', 'KeyD', 'KeyG', 'KeyJ'][i % 4]); await p.waitForTimeout(180); }
      const warm = await p.evaluate(() => ({ k: __piano.lamp.k, shown: __piano.lamp.glow.visible, colour: __piano.lamp.glow.material.color.toArray() }));
      const hot = region(await picture(p, ...LAMP_VIEW), 120, 75, 180, 125);
      check('playing warms it: an amber glow swells under the shade', warm.k > 0.8 && warm.shown && warm.colour[0] > warm.colour[1] && warm.colour[1] > warm.colour[2], JSON.stringify(warm));
      check('the lamp shows brighter and warmer in the room', hot.lum > cold.lum + 8 && hot.r - hot.b > cold.r - cold.b + 8, `lum ${cold.lum.toFixed(0)} to ${hot.lum.toFixed(0)}, red over blue ${(cold.r - cold.b).toFixed(0)} to ${(hot.r - hot.b).toFixed(0)}`);
      check('no other lamp changes', (await bulbs()) === bulbs0);
      await p.waitForTimeout(3500);
      const cooling = await p.evaluate(() => __piano.lamp.k);
      check('it eases back once the playing stops', cooling < 0.75 && cooling > 0, cooling.toFixed(3));
      // With the lamps off it stays dark, playing or not.
      await p.evaluate(() => __lights.set(false));
      // Played until it is warm again, then looked at straight away.
      for (let i = 0; i < 40 && (await p.evaluate(() => __piano.lamp.k)) < 0.9; i++) { await p.keyboard.press(['KeyA', 'KeyD', 'KeyG', 'KeyJ'][i % 4]); await p.waitForTimeout(120); }
      await p.waitForTimeout(400);
      const k = await p.evaluate(() => [__piano.lamp.k, __lights.k]);
      const dark = region(await picture(p, ...LAMP_VIEW), 120, 75, 180, 125);
      check('with the lamps off the warm lamp stays dark', k[0] > 0.8 && k[1] === 0 && dark.lum < hot.lum * 0.35 && dark.lum < cold.lum, `lum ${hot.lum.toFixed(0)} lit, ${dark.lum.toFixed(0)} off; ${JSON.stringify(k)}`);
      await p.evaluate(() => __lights.set(true));
      // It settles back to exactly nothing: not drawn again.
      await p.keyboard.press('Escape');
      await p.waitForFunction(() => __piano.lamp.k === 0, null, { timeout: 20000 }).catch(() => {});
      const after = await p.evaluate(() => [__piano.lamp.k, __piano.lamp.glow.visible]);
      check('once cool it is not drawn at all again', after[0] === 0 && after[1] === false, JSON.stringify(after));
      check('lamp: no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
      await ctx.close();
      // A song played for you warms it too.
      const s = await open(b, DESK, { sound: true });
      await sit(s.p);
      await button(s.p, 'Play for me').click();
      await s.p.waitForTimeout(2500);
      const song = await s.p.evaluate(() => [__loft.audio.piano.playing, __piano.lamp.k]);
      check('a song played for you warms it too', song[0] && song[1] > 0.8, JSON.stringify(song));
      await s.p.evaluate(() => __loft.audio.piano.stopSong());
      await s.ctx.close();
    }

    // ---------- the sheet music ----------
    if (want('sheet')) {
      const { ctx, p, errs } = await open(b, DESK, { sound: true });
      const st0 = await p.evaluate(() => ({ ...__piano.sheet.state, w: __loft.screens.textures.sheet.image.width, h: __loft.screens.textures.sheet.image.height, leaf: __piano.sheet.leaf.visible }));
      check('the desk opens at the first song\'s first two pages, nothing turning', st0.song === 'gymnopedie' && st0.spread === 0 && st0.left === 0 && st0.right === 1 && !st0.turn && !st0.leaf && st0.w === 840 && st0.h === 560, JSON.stringify(st0));
      await sit(p);
      // Sitting at the piano, the first two pages of every song are drawn ahead in spare time, so starting one draws none.
      const firsts = ['gymnopedie', 'fur-elise', 'ode-to-joy'].flatMap(id => [id + ':0', id + ':1']);
      await p.waitForFunction(f => f.every(k => __piano.sheet.state.ready?.includes(k)), firsts, { timeout: 8000 }).catch(() => {});
      const pre = await p.evaluate(() => __piano.sheet.state);
      await p.locator('.pm-song', { hasText: 'Fur Elise' }).locator('button', { hasText: 'Play for me' }).click();
      await p.waitForTimeout(200);
      const st1 = await p.evaluate(() => __piano.sheet.state);
      check('a new song opens the sheet at its first page', st1.song === 'fur-elise' && st1.spread === 0 && st1.left === 0 && st1.right === 1, JSON.stringify(st1));
      check('seated, the first pages of every song are drawn ahead, and starting one draws no page', firsts.every(k => pre.ready?.includes(k)) && st1.drawn === pre.drawn, JSON.stringify({ ready: pre.ready, drawn: [pre.drawn, st1.drawn] }));
      const sc = SH.score('fur-elise');
      const log = await p.evaluate(async until => {
        const out = [];
        while (true) {
          await new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));
          const s = __loft.audio.piano.song, st = __piano.sheet.state, leaf = __piano.sheet.leaf;
          if (!s) break;
          const pos = leaf.children[0].geometry.attributes.position;
          let xs = [Infinity, -Infinity], zMin = Infinity;
          for (let i = 0; i < pos.count; i++) { xs = [Math.min(xs[0], pos.getX(i)), Math.max(xs[1], pos.getX(i))]; zMin = Math.min(zMin, pos.getZ(i)); }
          out.push({ at: s.at, spread: st.spread, p: st.turn ? st.turn.p : null, leaf: leaf.visible, left: st.left, right: st.right, xs, zMin, ready: st.ready, drawn: st.drawn });
          if (s.at > until) break;
        }
        return out;
      }, sc.turns[1] + 2);
      const turning = log.filter(r => r.p !== null);
      const startAt = turning[0]?.at, endAt = log.find(r => r.spread === 1)?.at;
      check('the first page turn starts just before bar 10, when the theme comes back', Math.abs(startAt - sc.turns[1]) < 0.08, `starts at ${startAt?.toFixed(2)} s, due ${sc.turns[1].toFixed(2)} s`);
      check('and lands as bar 10 begins', Math.abs(endAt - 9 * sc.barDur) < 0.08, `lands at ${endAt?.toFixed(2)} s, bar 10 at ${(9 * sc.barDur).toFixed(2)} s`);
      check('it moves with the song\'s clock', turning.every(r => Math.abs(r.p - (r.at - sc.turns[1]) / SH.TURN) < 0.08 || r.p === 1), JSON.stringify(turning.slice(0, 4).map(r => [+r.at.toFixed(2), +r.p.toFixed(2)])));
      const W = 0.21;
      check('the page lifts off the desk and lands on the left, staying within the open book', turning.every(r => r.leaf && r.xs[0] >= -W - 1e-3 && r.xs[1] <= W + 1e-3 && r.zMin >= 0.001) && turning.some(r => r.xs[0] < -W * 0.5),
        JSON.stringify(turning.filter((_, i) => i % 6 === 0).map(r => [+r.xs[0].toFixed(3), +r.xs[1].toFixed(3)])));
      check('while it turns, the next right page is already under it; after, both new pages show', turning.every(r => r.left === 0 && r.right === 3) && log.at(-1).left === 2 && log.at(-1).right === 3 && !log.at(-1).leaf, JSON.stringify(log.at(-1)));
      // The two pages the turn shows were drawn in spare time before it, so the turn itself draws none.
      const before = log[log.indexOf(turning[0]) - 1];
      check('the next two pages are drawn ahead of the turn, and the turn draws none', before?.ready?.includes('fur-elise:2') && before.ready.includes('fur-elise:3') && turning[0].drawn === before.drawn, JSON.stringify({ before: before && { ready: before.ready, drawn: before.drawn }, at: turning[0]?.drawn }));
      // The leaf is drawn with the desk sheet's own shader: nothing new to build when a page first turns.
      const shared = await p.evaluate(() => { const P = m => __loft.renderer.properties.get(m).currentProgram; const leaf = P(__piano.sheet.leaf.children[0].material), desk = P(__loft.world.pianoParts.sheet.material); return [!!leaf, leaf === desk]; });
      check('the turning page needs no shader of its own', shared[0] && shared[1], JSON.stringify(shared));
      // Its picture is made by the same maker as the desk sheet's and every screen's, so it goes to the graphics card the
      // same way they do (and any change to how they go, such as a faster upload, reaches it too).
      const made = await p.evaluate(() => {
        const leaf = __piano.sheet.leaf.children[0].material.map, desk = __loft.screens.textures.sheet, own = __loft.screens.textures.sheet_leaf;
        return { own: !!own && leaf === own, same: !!own && leaf.constructor === desk.constructor && ['colorSpace', 'flipY', 'anisotropy'].every(k => leaf[k] === desk[k]) && leaf.image.width === desk.image.width && leaf.image.height === desk.image.height };
      });
      check('the turning page\'s picture is made like the desk sheet\'s', made.own && made.same, JSON.stringify(made));
      // Stopped, it stays where it is; a new start of the same song goes back to page one.
      await button(p, 'Stop').click();
      const halt = await p.evaluate(() => __piano.sheet.state);
      await p.waitForTimeout(1500);
      const halt2 = await p.evaluate(() => [__piano.sheet.state, __piano.sheet.leaf.visible]);
      check('stopped, the sheet stays still where it is', JSON.stringify(halt) === JSON.stringify(halt2[0]) && halt.spread === 1 && !halt2[1], JSON.stringify(halt2));
      await p.locator('.pm-song', { hasText: 'Fur Elise' }).locator('button', { hasText: 'Play for me' }).click();
      await p.waitForTimeout(200);
      const again = await p.evaluate(() => __piano.sheet.state);
      check('starting the song again puts it back on page one', again.song === 'fur-elise' && again.spread === 0 && again.left === 0, JSON.stringify(again));
      await button(p, 'Stop').click();
      // Learning: the page turns when you reach the first note on the next pages.
      await p.locator('.pm-song', { hasText: 'Ode to Joy' }).locator('button', { hasText: 'Learn' }).click();
      await p.waitForTimeout(200);
      const ode = SH.score('ode-to-joy');
      const learn0 = await p.evaluate(() => __piano.sheet.state);
      let turnedAt = null, steps = 0;
      for (; steps < 60; steps++) {
        const s = await p.evaluate(() => [__loft.pianoMode.lesson, __piano.sheet.state]);
        if (!s[0]) break;
        if (s[1].turn && turnedAt === null) turnedAt = SH.barAt(ode, s[0].at);
        if (s[1].spread === 1) break;
        const box = await p.locator('.pm .next').first().boundingBox();
        if (!box) break;
        await p.mouse.move(box.x + box.width / 2, box.y + box.height - 10); await p.mouse.down(); await p.waitForTimeout(40); await p.mouse.up();
        await p.waitForTimeout(60);
      }
      await p.waitForTimeout(1200);
      const learn1 = await p.evaluate(() => [__piano.sheet.state, __loft.pianoMode.lesson]);
      check('learning Ode to Joy opens its first page; the page turns as you reach bar 9, the first note on the next pages', learn0.song === 'ode-to-joy' && learn0.spread === 0 && turnedAt === 8 && learn1[0].spread === 1 && !learn1[0].turn, JSON.stringify({ turnedAt, steps, st: learn1[0] }));
      // The turns, step by step, straight to the sheet: back from a hidden tab pages on, it goes straight there.
      await p.keyboard.press('Escape'); await p.waitForTimeout(1500);
      const direct = await p.evaluate(turns => {
        const s = __piano.sheet, out = [];
        const src = at => ({ id: 'fur-elise', run: 'test', at, live: true });
        s.tick(0.016, src(0)); out.push(s.state.spread);
        s.tick(0.016, src(turns[1] + 0.3)); out.push(s.state.turn ? +s.state.turn.p.toFixed(2) : null);
        s.tick(0.016, src(turns[1] + 0.95)); out.push(s.state.spread);
        s.tick(0.016, src(30)); out.push([s.state.spread, !!s.state.turn]);
        s.tick(0.016, src(39)); out.push([s.state.spread, !!s.state.turn]);
        s.tick(0.016, null); out.push(s.state.spread);
        return out;
      }, sc.turns);
      check('a turn follows the song\'s time; a jump of pages goes straight there, no turn', direct[0] === 0 && Math.abs(direct[1] - 0.33) < 0.02 && direct[2] === 1 && direct[3].join() === '2,false' && direct[4].join() === '3,false' && direct[5] === 3, JSON.stringify(direct));
      check('sheet: no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
      await ctx.close();
      // From over the bench, at night with the lamps on and off: the page turning is there to see and dims with the room.
      const n = await open(b, DESK, { extra: '&time=22:00' });
      await n.p.evaluate(() => { const s = __piano.sheet; window.__run = 'n' + Math.random(); s.tick(0.016, { id: 'fur-elise', run: __run, at: 0, live: true }); });
      await n.p.evaluate(t => { __piano.sheet.tick(0.016, { id: 'fur-elise', run: __run, at: t, live: true }); }, sc.turns[1] + SH.TURN * 0.5);
      const flat = await picture(n.p, ...SHEET_VIEW);
      await n.p.evaluate(t => { __piano.sheet.tick(0.016, { id: 'fur-elise', run: __run, at: t, live: true }); }, sc.turns[1] + SH.TURN * 0.5);
      const lifted = await picture(n.p, ...SHEET_VIEW);
      await n.p.evaluate(() => __lights.set(false)); await n.p.waitForTimeout(800);
      await n.p.evaluate(t => { __piano.sheet.tick(0.016, { id: 'fur-elise', run: __run, at: t, live: true }); }, sc.turns[1] + SH.TURN * 0.5);
      const liftedDark = await picture(n.p, ...SHEET_VIEW);
      let changed = 0;
      for (let i = 0; i < flat.length; i += 4) if (Math.abs(flat[i] - lifted[i]) + Math.abs(flat[i + 1] - lifted[i + 1]) + Math.abs(flat[i + 2] - lifted[i + 2]) > 30) changed++;
      check('mid-turn the lifted page is plain to see from the bench', changed > 300, `${changed} pixels changed`);
      check('with the lamps off the sheet and its turning page go dark with the room', region(liftedDark, 60, 30, 240, 170).lum < region(lifted, 60, 30, 240, 170).lum * 0.4, `${region(lifted, 60, 30, 240, 170).lum.toFixed(0)} to ${region(liftedDark, 60, 30, 240, 170).lum.toFixed(0)}`);
      check('sheet at night: no page errors', n.errs.length === 0, n.errs.slice(0, 3).join(' | '));
      await n.ctx.close();
    }

    // ---------- on a phone ----------
    if (want('phone')) {
      const { ctx, p, errs } = await open(b, PHONE);
      await sit(p);
      await p.locator('.pm button', { hasText: 'Note names' }).tap();
      await p.waitForTimeout(150);
      const ph = await p.evaluate(() => {
        const keys = [...document.querySelectorAll('.pm-keys [data-m]')];
        const white = keys.filter(k => k.classList.contains('pm-w')).map(k => { const n = k.querySelector('.pm-n'), r = document.createRange(); r.selectNodeContents(n); const box = r.getBoundingClientRect(), key = k.getBoundingClientRect(); return { px: parseFloat(getComputedStyle(n).fontSize), shown: getComputedStyle(n).display !== 'none', fits: box.left >= key.left - 0.5 && box.right <= key.right + 0.5 }; });
        const black = keys.filter(k => k.classList.contains('pm-b')).map(k => getComputedStyle(k.querySelector('.pm-n')).display);
        const pm = document.querySelector('.pm').getBoundingClientRect(), tools = [...document.querySelectorAll('.pm-row')][2].getBoundingClientRect();
        return { white, black, inside: pm.left >= 0 && pm.right <= innerWidth && pm.top >= 0, toolsOneLine: tools.height < 40, scroll: document.documentElement.scrollWidth <= innerWidth };
      });
      check('phone: the white keys\' names show, readable and inside their keys; the narrow black keys leave theirs off', ph.white.every(k => k.shown && k.px >= 10 && k.fits) && ph.black.every(d => d === 'none'), JSON.stringify(ph.white.slice(0, 3)));
      check('phone: the panel fits the screen, its new row on one line, no sideways scroll', ph.inside && ph.toolsOneLine && ph.scroll, JSON.stringify(ph));
      check('phone: no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
      await ctx.close();
    }
  } finally {
    await b.close();
  }
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
