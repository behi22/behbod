// The piano's own things, on a computer and a phone, lamps on and off:
//   the note names on the keys;
//   the real 88 keys going down;
//   the lamp that warms while it plays;
//   the sheet music that turns its pages with the song;
//   a song asked for with the sound left off on an earlier visit.
//   LOFT_URL=http://127.0.0.1:8822 node test/piano.js [names|keys|lamp|sheet|silent|phone|all]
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
  await p.waitForFunction(() => __loft.mode === 'sit' && document.querySelector('.ps'), null, { timeout: 10000 });
  await p.waitForTimeout(1300);
}
const button = (p, text) => p.locator('.ps button', { hasText: text }).first();
// Has a song played, or taught, as choosing its book does.
const take = (p, id, to) => p.evaluate(([i, t]) => __loft.pianoMode.take(i, t), [id, to]);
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
const LAMP_VIEW = [[18.75, 10.13, 1.42], [18.48, 10.58, 1.48]];
const SHEET_VIEW = [[18.35, 9.95, 1.62], [18.35, 10.62, 1.26]], KEYS_VIEW = [[18.55, 10.0, 1.7], [18.55, 10.3, 1.07]], WALL_VIEW = [[20, 9, 1.7], [21.9, 9, 1.9]];

(async () => {
  const SH = await import('../web/src/pure/sheet.js');
  const { noteName } = await import('../web/src/pure/pianokeys.js');
  const b = await launch(pw.chromium, { channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
  try {
    // ---------- the note names ----------
    if (want('names')) {
      const { ctx, p, errs } = await open(b, DESK, { extra: '&way=fall' });
      await sit(p);
      const state = () => p.evaluate(() => ({ names: document.querySelectorAll('.ps-k em').length, letters: [...document.querySelectorAll('.ps-w span')].map(s => s.textContent).join(''), pressed: [...document.querySelectorAll('.ps button')].find(b => b.textContent === 'Note names')?.getAttribute('aria-pressed') }));
      const off = await state();
      check('the note names are hidden at first, the letters on the keys they play', off.names === 0 && off.pressed === 'false' && off.letters === 'ASDFGHJKL;', JSON.stringify(off));
      await p.keyboard.press('KeyN');
      await p.waitForTimeout(150);
      const on = await p.evaluate(() => [...document.querySelectorAll('.ps-k')].map(k => {
        const n = k.querySelector('em'); if (!n) return { m: +k.dataset.m, black: k.classList.contains('ps-x') };
        const r = document.createRange(); r.selectNodeContents(n); const box = r.getBoundingClientRect(), key = k.getBoundingClientRect();
        return { m: +k.dataset.m, black: k.classList.contains('ps-x'), text: n.textContent, px: parseFloat(getComputedStyle(n).fontSize), fits: box.left >= key.left - 0.5 && box.right <= key.right + 0.5 };
      }));
      const white = on.filter(k => !k.black);
      check('N shows the name of every white key of the 88, the octave on each C', on.length === 88 && white.length === 52 && white.every(k => k.text === noteName(k.m)), white.slice(0, 8).map(k => k.text).join(' '));
      check('every name fits inside its key at a readable size', on.every(k => !k.text || (k.fits && k.px >= 9)), JSON.stringify(on.filter(k => k.text && (!k.fits || k.px < 9)).slice(0, 3)));
      check('the button says the names are on', (await button(p, 'Note names').getAttribute('aria-pressed')) === 'true');
      // With Ctrl held, N is the browser's new window: the piano leaves it alone.
      const browsers = await p.evaluate(() => { const e = new KeyboardEvent('keydown', { code: 'KeyN', key: 'n', ctrlKey: true, bubbles: true, cancelable: true }); window.dispatchEvent(e); return [e.defaultPrevented, document.querySelectorAll('.ps-k em').length > 0]; });
      check('Ctrl and N is left to the browser', browsers[0] === false && browsers[1] === true, JSON.stringify(browsers));
      // Kept for the next visit, and through standing up and sitting down again.
      await p.keyboard.press('Escape'); await p.waitForTimeout(1500);
      await p.reload();
      await p.waitForFunction(() => window.__loft && window.__loft.renderer.info.render.calls > 0, null, { timeout: 120000 });
      await sit(p);
      const kept = (await state()).names > 0;
      await button(p, 'Note names').click();
      await p.waitForTimeout(150);
      const after = [(await state()).names > 0, await p.evaluate(() => localStorage.getItem('loft.notenames'))];
      check('the choice is remembered on the next visit, and a click turns them off again', kept && after[0] === false && after[1] === '0', JSON.stringify({ kept, after }));
      check('names: no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
      await ctx.close();
    }

    // ---------- the real keys ----------
    if (want('keys')) {
      const { ctx, p, errs } = await open(b, DESK, { extra: '&way=keys' });
      await sit(p);
      const down = m => p.evaluate(k => __piano.grand.keys[k - 20], m);
      const before = [await down(60), await down(61)];
      await p.keyboard.down('KeyA'); await p.keyboard.down('KeyW'); await p.waitForTimeout(400);
      const held = [await down(60), await down(61), await down(62)];
      await p.keyboard.up('KeyA'); await p.keyboard.up('KeyW'); await p.waitForTimeout(500);
      const up = [await down(60), await down(61)];
      check('two letters at once press two real keys down, held as long as they are, and they come back up', before.every(v => Math.abs(v) < 1e-6) && held[0] > 0.04 && held[1] > 0.04 && Math.abs(held[2]) < 1e-6 && up.every(v => Math.abs(v) < 1e-6), JSON.stringify({ before, held, up }));
      const hit = await p.evaluate(async () => { const T = await import('three'), v = __piano.lights.middle.clone().add(new T.Vector3(0, 0.004, 0.05)).project(__loft.camera); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; });
      await p.mouse.move(...hit); await p.mouse.down(); await p.waitForTimeout(120);
      const one = await p.evaluate(() => __loft.pianoMode.state.lit);
      await p.mouse.move(hit[0] + 160, hit[1], { steps: 12 }); await p.waitForTimeout(80);
      const slid = await p.evaluate(() => __loft.pianoMode.state.lit); await p.mouse.up(); await p.waitForTimeout(80);
      const none = await p.evaluate(() => __loft.pianoMode.state.lit);
      check('the mouse plays the real keys and slides along them, one key at a time', one.length === 1 && slid.length === 1 && slid[0] > one[0] + 3 && !none.length, JSON.stringify({ one, slid, none }));
      check('keys: no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
      await ctx.close();
    }

    // ---------- a song with the sound left off ----------
    // A page opened straight in is one of a visitor who turned the sound off last time (see quiet.js).
    if (want('silent')) for (const [what, opts] of [['computer', DESK], ['phone', PHONE]]) {
      const { ctx, p, errs } = await open(b, opts, { extra: '&way=fall' });
      await sit(p);
      const song = () => p.evaluate(() => ({ made: !!__loft.sound.ctx, playing: __loft.audio.piano.playing, earned: __loft.progress.has('piano'), says: document.getElementById('toast').textContent, lit: document.querySelectorAll('.ps-k.on').length }));
      await take(p, 'fur-elise', 'listen');
      await p.waitForTimeout(700);
      const off = await song();
      const clear = await p.evaluate(() => { const r = [...document.querySelectorAll('#lane .nt .tx')].find(e => e.textContent === document.getElementById('toast').textContent)?.getBoundingClientRect() || {}, under = [...document.querySelectorAll('.ps-top > *, .ps-foot, .ps-keys, #snd')].map(e => e.getBoundingClientRect()).filter(q => q.width && r.left < q.right && q.left < r.right && r.top < q.bottom && q.top < r.bottom); return r.width > 0 && r.left >= 0 && r.right <= innerWidth && !under.length; });
      if (OUT) await p.screenshot({ path: `${OUT}/piano-silent-${what}.png` });
      check(`${what}: a song asked for with the sound left off says to turn it on, where it can be read, and earns nothing`, !off.made && !off.playing && !off.earned && off.says === 'Turn the sound on (top right) to hear a song.' && clear, JSON.stringify({ ...off, clear }));
      await p.click('#snd');
      await p.locator('.ps-main').click();
      const plays = await p.waitForFunction(() => document.querySelector('.ps-k.on'), null, { timeout: 5000 }).then(() => true, () => false);
      const on = await song();
      check(`${what}: turned on, it plays and counts`, plays && on.playing && on.earned, JSON.stringify(on));
      check(`${what}, sound left off: no page errors`, errs.length === 0, errs.slice(0, 3).join(' | '));
      await ctx.close();
    }

    // ---------- the lamp ----------
    if (want('lamp')) {
      const { ctx, p, errs } = await open(b, DESK, { extra: '&time=22:00' });
      const bulbs = () => p.evaluate(() => { const out = []; __loft.scene.traverse(o => { if (o.isMesh && o.material?.userData?.lamp === 'bulb' && o.name !== 'pianolamp_glow_warm') out.push(o.name + ':' + o.material.color.toArray().map(v => +v.toFixed(4)).join()); }); return out.join('|'); });
      const rest = await p.evaluate(() => ({ k: __piano.lamp.k, shown: __piano.lamp.glow.visible, own: __piano.lamp.glow.material.userData.lamp === 'glow', built: !!__loft.renderer.properties.get(__piano.lamp.glow.material).currentProgram }));
      check('at rest the line of light is not drawn at all; it is not on the light switch, its shader built with the rest of the house', rest.k === 0 && !rest.shown && rest.own && rest.built, JSON.stringify(rest));
      const bulbs0 = await bulbs();
      const cold = region(await picture(p, ...LAMP_VIEW), 120, 75, 180, 125);
      await sit(p);
      for (let i = 0; i < 8; i++) { await p.keyboard.press(['KeyA', 'KeyD', 'KeyG', 'KeyJ'][i % 4]); await p.waitForTimeout(180); }
      const warm = await p.evaluate(() => ({ k: __piano.lamp.k, shown: __piano.lamp.glow.visible, colour: __piano.lamp.glow.material.color.toArray() }));
      const hot = region(await picture(p, ...LAMP_VIEW), 120, 75, 180, 125);
      check('playing brightens it: a warm light swells under the shade', warm.k > 0.8 && warm.shown && warm.colour[0] > warm.colour[1] && warm.colour[1] > warm.colour[2], JSON.stringify(warm));
      const line = await p.evaluate(() => { const m = __piano.lamp.glow, { width, height } = m.geometry.parameters, c = m.material.map.image, g = c.getContext('2d'), a = u => g.getImageData(Math.round(u * c.width), c.height / 2, 1, 1).data[3]; return { width, height, along: [0.12, 0.3, 0.5, 0.7, 0.88].map(a), end: a(0) }; });
      check('that light is a thin line as long as the bar, the same all along it: no ball under its middle', line.width > 0.35 && line.width < 0.45 && line.height < 0.06 && line.along.every(a => a === line.along[0] && a > 200) && line.end < 20, JSON.stringify(line));
      check('the lamp shows brighter in the room, and as warm as before', hot.lum > cold.lum + 8 && hot.r - hot.b > cold.r - cold.b - 3, `lum ${cold.lum.toFixed(0)} to ${hot.lum.toFixed(0)}, red over blue ${(cold.r - cold.b).toFixed(0)} to ${(hot.r - hot.b).toFixed(0)}`);
      check('no other lamp changes', (await bulbs()) === bulbs0);
      await p.waitForTimeout(3500);
      const cooling = await p.evaluate(() => __piano.lamp.k);
      check('it eases back once the playing stops', cooling < 0.75 && cooling > 0, cooling.toFixed(3));
      // With the lamps off it stays lit, and the pages and the keys with it; the room round it goes dark.
      const seen = async () => { const at = async (v, ...r) => region(await picture(p, ...v), ...r); return { pages: await at(SHEET_VIEW, 90, 70, 210, 130), keys: await at(KEYS_VIEW, 90, 70, 210, 130), wall: await at(WALL_VIEW, 90, 50, 210, 150) }; };
      const lit = await seen();
      await p.evaluate(() => __lights.set(false));
      // Played until it is warm again, then looked at straight away.
      for (let i = 0; i < 40 && (await p.evaluate(() => __piano.lamp.k)) < 0.9; i++) { await p.keyboard.press(['KeyA', 'KeyD', 'KeyG', 'KeyJ'][i % 4]); await p.waitForTimeout(120); }
      await p.waitForTimeout(400);
      const k = await p.evaluate(() => [__piano.lamp.k, __lights.k]);
      const dark = region(await picture(p, ...LAMP_VIEW), 120, 75, 180, 125);
      const off = await seen(), part = n => off[n].lum / lit[n].lum, say = Object.keys(lit).map(n => `${n} ${lit[n].lum.toFixed(0)} to ${off[n].lum.toFixed(0)}`).join(', ');
      check('with the lamps off the piano\'s lamp stays lit', k[0] > 0.8 && k[1] === 0 && dark.lum > cold.lum * 0.35, `lum ${hot.lum.toFixed(0)} lit, ${dark.lum.toFixed(0)} off; ${JSON.stringify(k)}`);
      check('it lights its pages and keys, warm, and nothing else in the room', part('pages') > 0.7 && part('keys') > 0.45 && part('wall') < 0.45 && off.pages.r > off.pages.b + 10, say);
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
      await take(s.p, 'golden-dreams', 'listen');
      await s.p.waitForTimeout(2500);
      const song = await s.p.evaluate(() => [__loft.audio.piano.playing, __piano.lamp.k]);
      check('a song played for you warms it too', song[0] && song[1] > 0.8, JSON.stringify(song));
      await s.p.evaluate(() => __loft.audio.piano.stopSong());
      await s.ctx.close();
    }

    // ---------- the sheet music ----------
    if (want('sheet')) {
      const { ctx, p, errs } = await open(b, DESK, { sound: true, extra: '&way=fall' });
      const st0 = await p.evaluate(() => ({ ...__piano.sheet.state, w: __loft.screens.textures.sheet.image.width, h: __loft.screens.textures.sheet.image.height, leaf: __piano.sheet.leaf.visible }));
      check('the desk opens at the first song\'s first two pages, nothing turning', st0.song === 'golden-dreams' && st0.spread === 0 && st0.left === 0 && st0.right === 1 && !st0.turn && !st0.leaf && st0.w === 840 && st0.h === 560, JSON.stringify(st0));
      await sit(p);
      // Sitting at the piano, the first two pages of every song are drawn ahead in spare time, so starting one draws none.
      const firsts = ['golden-dreams', 'clair-de-lune', 'fur-elise'].flatMap(id => [id + ':0', id + ':1']);
      await p.waitForFunction(f => f.every(k => __piano.sheet.state.ready?.includes(k)), firsts, { timeout: 8000 }).catch(() => {});
      const pre = await p.evaluate(() => __piano.sheet.state);
      await take(p, 'fur-elise', 'listen');
      await p.waitForTimeout(200);
      const st1 = await p.evaluate(() => __piano.sheet.state);
      // What is drawn after that is the song's next two pages, ahead again.
      const later = st1.ready.filter(k => !pre.ready.includes(k));
      check('a new song opens the sheet at its first page', st1.song === 'fur-elise' && st1.spread === 0 && st1.left === 0 && st1.right === 1, JSON.stringify(st1));
      check('seated, the first pages of every song are drawn ahead, and starting one draws no page', firsts.every(k => pre.ready?.includes(k)) && later.every(k => !firsts.includes(k)) && st1.drawn - pre.drawn === later.length, JSON.stringify({ ready: pre.ready, later, drawn: [pre.drawn, st1.drawn] }));
      const sc = SH.score('fur-elise'), next = sc.spreads[1].from;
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
      check('the first page turn starts just before the first bar on the next pages', Math.abs(startAt - sc.turns[1]) < 0.08, `starts at ${startAt?.toFixed(2)} s, due ${sc.turns[1].toFixed(2)} s`);
      check('and lands as that bar begins', Math.abs(endAt - sc.starts[next]) < 0.08, `lands at ${endAt?.toFixed(2)} s, the bar at ${sc.starts[next].toFixed(2)} s`);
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
      await p.locator('.ps-main').click();
      await p.waitForTimeout(300);
      const halt = await p.evaluate(() => __piano.sheet.state);
      await p.waitForTimeout(1500);
      const halt2 = await p.evaluate(() => [__piano.sheet.state, __piano.sheet.leaf.visible]);
      check('stopped, the sheet stays still where it is', JSON.stringify(halt) === JSON.stringify(halt2[0]) && halt.spread === 1 && !halt2[1], JSON.stringify(halt2));
      await p.locator('.ps button[aria-label="From the start"]').click(); await p.locator('.ps-main').click();
      await p.waitForTimeout(200);
      const again = await p.evaluate(() => __piano.sheet.state);
      check('starting the song again puts it back on page one', again.song === 'fur-elise' && again.spread === 0 && again.left === 0, JSON.stringify(again));
      // Learning: the page turns when you reach the first note on the next pages.
      await take(p, 'fur-elise', 'learn');
      await p.waitForTimeout(200);
      const learn0 = await p.evaluate(() => __piano.sheet.state);
      let turnedAt = null, steps = 0;
      for (; steps < 260; steps++) {
        const s = await p.evaluate(() => [__loft.pianoMode.sheet, __piano.sheet.state, __loft.pianoMode.state.need]);
        if (!s[0]) break;
        if (s[1].turn && turnedAt === null) turnedAt = SH.barAt(sc, s[0].at);
        if (s[1].spread === 1) break;
        await p.evaluate(m => { for (const k of m) { const d = document.querySelector(`.ps-k[data-m="${k}"]`), r = d.getBoundingClientRect(), at = { clientX: r.x + r.width / 2, clientY: d.classList.contains('ps-x') ? r.y + r.height / 2 : r.bottom - 8, pointerId: 1, button: 0, bubbles: true }, on = d.parentNode; try { on.dispatchEvent(new PointerEvent('pointerdown', at)); } finally { on.dispatchEvent(new PointerEvent('pointerup', at)); } } }, s[2]);
        await p.waitForTimeout(25);
      }
      await p.waitForTimeout(1200);
      const learn1 = await p.evaluate(() => [__piano.sheet.state]);
      check('learning Für Elise opens its first page; the page turns as you reach the first note on the next pages', learn0.song === 'fur-elise' && learn0.spread === 0 && turnedAt === next && learn1[0].spread === 1 && !learn1[0].turn, JSON.stringify({ turnedAt, steps, st: learn1[0] }));
      // The turns, step by step, straight to the sheet: back from a hidden tab pages on, it goes straight there.
      await p.keyboard.press('Escape'); await p.waitForTimeout(1500);
      const direct = await p.evaluate(turns => {
        const s = __piano.sheet, out = [];
        const src = at => ({ id: 'fur-elise', run: 'test', at, live: true });
        s.tick(0.016, src(0)); out.push(s.state.spread);
        s.tick(0.016, src(turns[1] + 0.3)); out.push(s.state.turn ? +s.state.turn.p.toFixed(2) : null);
        s.tick(0.016, src(turns[1] + 0.95)); out.push(s.state.spread);
        s.tick(0.016, src(turns[2] + 2)); out.push([s.state.spread, !!s.state.turn]);
        s.tick(0.016, src(turns[3] + 2)); out.push([s.state.spread, !!s.state.turn]);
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
      const [sheetLit, sheetOff] = [lifted, liftedDark].map(px => region(px, 60, 30, 240, 170));
      check('with the lamps off the sheet and its turning page stay lit by the piano\'s lamp, warmer and no brighter', sheetOff.lum > sheetLit.lum * 0.7 && sheetOff.lum < sheetLit.lum && sheetOff.r / sheetOff.b > sheetLit.r / sheetLit.b, `lum ${sheetLit.lum.toFixed(0)} to ${sheetOff.lum.toFixed(0)}, red over blue ${(sheetLit.r / sheetLit.b).toFixed(2)} to ${(sheetOff.r / sheetOff.b).toFixed(2)}`);
      check('sheet at night: no page errors', n.errs.length === 0, n.errs.slice(0, 3).join(' | '));
      await n.ctx.close();
    }

    // ---------- on a phone ----------
    if (want('phone')) {
      const { ctx, p, errs } = await open(b, PHONE, { extra: '&way=fall' });
      await sit(p);
      const ph = await p.evaluate(() => {
        const keys = [...document.querySelectorAll('.ps-w')].map(k => k.getBoundingClientRect()), small = [...document.querySelectorAll('.ps button')].filter(b => b.getClientRects().length).map(b => [b.textContent || b.getAttribute('aria-label'), b.getBoundingClientRect()]).filter(([, r]) => r.width < 43.5 || r.height < 41.5 || r.left < -0.5 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5).map(([t]) => t);
        return { white: keys.length, narrow: Math.min(...keys.map(r => r.width)), low: keys.at(-1).bottom <= innerHeight, small, map: !!document.querySelector('.ps-map').getClientRects().length, scroll: document.documentElement.scrollWidth <= innerWidth };
      });
      check('phone: keys a finger can hit, the whole keyboard in little over them, every button whole and a finger\'s size, no sideways scroll', ph.white >= 8 && ph.narrow >= 44 && ph.low && !ph.small.length && ph.map && ph.scroll, JSON.stringify(ph));
      check('phone: no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
      await ctx.close();
    }
  } finally {
    await b.close();
  }
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
