// The piano's screen on a computer and a phone: sitting down is free play on all 88 keys, with letters and a MIDI keyboard of
// one's own; the songs are books, opened from there and back; a song played for you is on its open pages, every note lit as it
// sounds, and can be moved in, slowed and repeated; a lesson waits or keeps time; standing up fades the song out, or leaves it
// on with a way to stop it anywhere; the records (?songs=vinyl); everything whole at every size.
//   LOFT_URL=http://127.0.0.1:8957 node test/songs.js [free|keys|midi|books|bound|listen|pages|learn|stand|fit|phone|vinyl|all] [picture folder]
const pw = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const { launch } = require('./quiet');
const BASE = process.env.LOFT_URL || 'http://127.0.0.1:8810', ONLY = process.argv[2] || 'all', SHOTS = process.argv[3] || null;
const want = k => ONLY === 'all' || ONLY === k;
const DESK = { viewport: { width: 1280, height: 800 } };
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
const SIZES = [[1440, 900], [1536, 730], [1212, 645], [1920, 1080], [1030, 730], [1024, 600], [961, 700], [820, 1180], [770, 700]], PHONES = [[390, 844], [360, 640], [320, 568], [844, 390], [667, 375]];
let fails = 0;
const check = (name, ok, detail = '') => { if (!ok) fails++; console.log(`${name}${!ok && detail ? ' ' + detail : ''} ${ok ? 'PASS' : 'FAIL'}`); };
const until = (p, f, arg, ms = 15000) => p.waitForFunction(f, arg, { timeout: ms }).then(() => true, () => false);

async function sit(b, opts, query, sound = true, before = null) {
  const ctx = await b.newContext(opts), p = await ctx.newPage(), errs = []; if (before) await p.addInitScript(before);
  p.on('pageerror', e => errs.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/favicon|youtube|open-meteo/.test(m.text() + (m.location()?.url || ''))) errs.push(m.text().slice(0, 160)); });
  await p.goto(`${BASE}/?q=low&auto&matchday=off&${query}`);
  await p.waitForFunction(() => window.__loft && __loft.renderer.info.render.calls > 0, null, { timeout: 120000 });
  if (sound) await p.click('#snd');
  await p.evaluate(() => __loft.pos.set(16, 0.05, -8.9)); await p.waitForTimeout(400);
  await p.evaluate(() => __loft.act('piano'));
  await p.waitForFunction(() => __loft.mode === 'sit' && document.querySelector('.ps'), null, { timeout: 15000 });
  await p.waitForTimeout(1800);
  return { ctx, p, errs };
}
const state = p => p.evaluate(() => __loft.pianoMode.state);
// The bar of the song left playing: what it says, how far its line is, and how it stands to the icons and to all that may be near it.
const bar = p => p.evaluate(() => {
  const at = q => [...document.querySelectorAll(q)].filter(e => { const s = getComputedStyle(e); return e.getClientRects().length && s.visibility === 'visible' && +s.opacity > 0.05; }).map(e => { if (!e.matches('.clk')) return e.getBoundingClientRect(); const n = document.createRange(); n.selectNodeContents(e); return n.getBoundingClientRect(); }), c = at('.pc-chip')[0], k = at('.corner')[0]; if (!c) return null;
  const n = document.querySelector('.pc-name'), both = [...document.querySelectorAll('.pc-chip button')], bad = [];
  if (Math.abs(c.top - k.top) > 0.6 || Math.abs(c.bottom - k.bottom) > 0.6) bad.push(`not as high as the icons: ${c.top} ${c.bottom}, ${k.top} ${k.bottom}`); if (Math.abs(k.left - c.right - 8) > 0.6) bad.push(`${k.left - c.right} px from the icons`); if (c.left < 8) bad.push('off the screen');
  for (const q of ['.tag', '.lane .nt', '.up.on', '.prompt.on', '.pring.on', '.wd', '.dt-bar .clk']) for (const o of at(q)) if (o.left < c.right && c.left < o.right && o.top + (q === '.dt-bar .clk' ? 3 : 0) < c.bottom && c.top < o.bottom) bad.push(`on ${q}`);
  for (const b of both) { const r = b.getBoundingClientRect(); if (!b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))) bad.push(`${b.textContent} is covered`); }
  return { says: n.textContent, whole: n.scrollWidth <= n.clientWidth, size: n.getBoundingClientRect().height, buttons: both.map(b => [b.getAttribute('aria-label'), b.textContent, b.offsetWidth, b.offsetHeight].join()).join(' | '), titles: document.querySelectorAll('.pc-chip[title], .pc-chip [title]').length, far: new DOMMatrix(getComputedStyle(document.querySelector('.pc-run i')).transform).a, moves: document.querySelectorAll('.pc-eq i').length === 4 && document.querySelector('.pc-eq i').getAnimations().length === 1, bad };
});
const button = (p, text) => p.locator('.ps button:visible', { hasText: text }).first();
const take = (p, id, to) => p.evaluate(([i, t]) => __loft.pianoMode.take(i, t), [id, to]);
const shot = async (p, name) => { if (SHOTS) await p.screenshot({ path: `${SHOTS}/piano-${name}.png` }); };
// What is off the screen, cut short, too small for a finger or on top of something else.
const fits = (p, finger) => p.evaluate(async touch => {
  // Once everything has come to rest, however busy the computer is.
  await Promise.race([Promise.all(document.getAnimations().filter(a => a.effect.getTiming().iterations !== Infinity).map(a => a.finished.catch(() => {}))), new Promise(r => setTimeout(r, 4000))]);
  const R = document.querySelector('.pn-books') || document.querySelector('.ps'), book = R.matches('.pn-books'), bad = [];
  const list = [...R.querySelectorAll(book ? 'h2, .up, .bk-info h3, .bk-info p, .bk-act button, .bk-shelf' : '.ps-song, .ps-turn button, .ps-up button, .ps-time, .ps-row button, .ps-keys, .ps-map')].filter(e => e.getClientRects().length).map(e => [e.className || e.textContent.slice(0, 20), e, e.getBoundingClientRect()]);
  if (!book) { const s = document.getElementById('snd'); list.push(['sound', s, s.getBoundingClientRect()]); }
  const art = R.querySelector('.bk-item.on .bd-cover'); if (art) { const r = art.getBoundingClientRect(), painted = [0.019, 0.034, 0.019, 0.0135]; list.push(['cover', art, new DOMRect(r.x + r.width * painted[0], r.y + r.height * painted[1], r.width * (1 - painted[0] - painted[2]), r.height * (1 - painted[1] - painted[3]))]); } // the book itself, not the clear margin round it in its picture (ROUND in bookform.js)
  for (const [n, e, r] of list) {
    if (r.left < -0.5 || r.top < -0.5 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5) bad.push(`${n} is off the screen`);
    if (e.matches('button') && e.scrollWidth > e.clientWidth + 1) bad.push(`"${e.textContent}" is cut`);
    if (touch && e.matches('button') && (r.width < 43.5 || r.height < 41.5)) bad.push(`"${e.textContent || e.getAttribute('aria-label')}" is ${Math.round(r.width)} by ${Math.round(r.height)}`);
  }
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) { const [n, a, x] = list[i], [m, c, y] = list[j]; if (a.contains(c) || c.contains(a)) continue; if (x.left < y.right - 1 && y.left < x.right - 1 && x.top < y.bottom - 1 && y.top < x.bottom - 1) bad.push(`${n} is on ${m}`); }
  if (document.documentElement.scrollWidth > innerWidth) bad.push('the page scrolls sideways');
  return [...new Set(bad)];
}, finger);

const RUN = {
  async free(b) {
    const { ctx, p, errs } = await sit(b, DESK, '');
    const at = await p.evaluate(() => ({ mode: __loft.pianoMode.mode, menu: !!document.querySelector('.pn'), keys: document.querySelectorAll('.ps-k').length, on: document.querySelector('.ps-turn [aria-checked="true"]').textContent, gone: [...document.querySelectorAll('.ps button')].map(b => b.textContent).filter(t => /record|more|hear|names/i.test(t)) }));
    check('free: sitting down is free play, with no menu in the way and all 88 keys, and nothing to record, no More and no note names', at.mode === 'free' && !at.menu && at.keys === 88 && at.on === 'Free play' && !at.gone.length, JSON.stringify(at));
    const edge = await p.evaluate(() => [document.querySelector('.ps-keys').getBoundingClientRect().top, document.querySelector('.ps-part').getBoundingClientRect().left - 1]), top = await p.screenshot({ clip: { x: 0, y: edge[0], width: edge[1], height: 3 } });
    const brightest = await p.evaluate(async url => { const i = new Image(); i.src = url; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0); let m = 0; const d = g.getImageData(0, 0, c.width, 2).data; for (let j = 0; j < d.length; j += 4) m = Math.max(m, d[j]); return m; }, `data:image/png;base64,${top.toString('base64')}`);
    check('free: along the top the keys go into the dark, with no white line', brightest < 90, String(brightest));
    for (const k of ['a', 'd', 'g']) await p.keyboard.down(k);
    await p.waitForTimeout(150); const chord = (await state(p)).lit.sort((x, y) => x - y);
    await p.keyboard.down('Space'); for (const k of ['a', 'd', 'g']) await p.keyboard.up(k);
    await p.waitForTimeout(80); const held = [await p.evaluate(() => __loft.audio.piano.sustain), (await state(p)).foot];
    await p.keyboard.up('Space'); const let_ = await p.evaluate(() => __loft.audio.piano.sustain);
    check('free: three letters are a chord, and Space is the pedal for as long as it is held', chord.join() === '60,64,67' && held.join() === 'true,true' && !let_, JSON.stringify({ chord, held, let_ }));
    // Pressed, a black key is dark still, and a D and its D sharp are two notes on the page.
    await p.waitForTimeout(2500); await p.keyboard.down('KeyS'); await p.keyboard.down('KeyE'); await p.waitForTimeout(250);
    const light = async m => { const r = await p.evaluate(k => { const q = document.querySelector(`.ps-k[data-m="${k}"]`).getBoundingClientRect(); return { x: q.x + 2, y: q.y + 12, width: q.width - 4, height: q.height - 16 }; }, m), url = `data:image/png;base64,${(await p.screenshot({ clip: r })).toString('base64')}`; return p.evaluate(async u => { const i = new Image(); i.src = u; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0); const d = g.getImageData(0, 0, c.width, c.height).data; let s = 0; for (let j = 0; j < d.length; j += 4) s += 0.21 * d[j] + 0.72 * d[j + 1] + 0.07 * d[j + 2]; return Math.round(s / (d.length / 4)); }, url); };
    const dark = [await light(63), await light(61)], pressed = await p.evaluate(() => { const y = m => document.querySelector(`.ps-k[data-m="${m}"]`).getBoundingClientRect().bottom; return [y(63) - y(61), y(62) - y(60), __loft.pianoMode.state.page.lit.join()]; });
    await shot(p, 'free'); await p.keyboard.up('KeyS'); await p.keyboard.up('KeyE');
    check('free: a black key held down is dark, lit and lower than the rest, and so is a white one lower; both stand lit on the page', dark[0] < 95 && dark[0] > dark[1] + 6 && pressed[0] > 2 && pressed[1] > 2 && pressed[2] === '62,63', JSON.stringify({ dark, pressed }));
    // The letters: each on its own key, the part they play in the light, moved along, for two hands, and not shown at all.
    const seen = () => p.evaluate(() => [...document.querySelectorAll('.ps-k span')].map(e => [e.textContent, +e.parentElement.dataset.m]));
    const spot = () => p.evaluate(() => { const box = q => document.querySelector(q).getBoundingClientRect(), K = box('.ps-keys'), on = [...document.querySelectorAll('.ps-k span')].map(e => e.parentElement.getBoundingClientRect()), a = Math.min(...on.map(r => r.left)), z = Math.max(...on.map(r => r.right)); return ['.ps-veil', '.ps-part'].map(box).map(r => Math.abs(r.left - a) < 2 && Math.abs(r.right - z) < 2 && Math.abs(r.top - K.top) < 1 && Math.abs(r.bottom - K.bottom) < 1).concat(/ps-keys|ps-k/.test(document.elementFromPoint(a + 40, K.bottom - 6).className)); });
    await p.waitForTimeout(400); const lights = await spot(); await p.setViewportSize({ width: 700, height: 700 }); await p.waitForTimeout(500); const little = await spot(); await p.setViewportSize(DESK.viewport); await p.waitForTimeout(500);
    check('free: the keys with letters stand in the light, the others in the shade, and all can be pressed; in a small window too, its little keyboard left clear', [lights, little].every(l => l.every(Boolean)), JSON.stringify([lights, little]));
    const CODE = l => ({ ';': 'Semicolon', ',': 'Comma', '.': 'Period', '/': 'Slash' }[l] || (/[0-9]/.test(l) ? `Digit${l}` : `Key${l}`)), wrong = [], reached = new Set();
    const tryAll = async () => { await p.waitForTimeout(320); for (const [l, m] of await seen()) { const now = await p.evaluate(async ([code, key]) => { const send = t => dispatchEvent(new KeyboardEvent(t, { code, key, bubbles: true, cancelable: true })); send('keydown'); await new Promise(requestAnimationFrame); await new Promise(requestAnimationFrame); const lit = __loft.pianoMode.state.lit; send('keyup'); await new Promise(requestAnimationFrame); return lit; }, [CODE(l), l.toLowerCase()]); reached.add(m); if (now.join() !== String(m)) wrong.push([l, m, now]); } };
    for (let i = 0; i < 6; i++) await p.keyboard.press('ArrowLeft');
    for (let i = 0; i < 9; i++) { await tryAll(); await p.keyboard.press('ArrowRight'); }
    check('free: in every part of the piano each letter plays the key it stands on, from the lowest to the highest', !wrong.length && reached.size === 88, JSON.stringify({ wrong: wrong.slice(0, 5), reached: reached.size }));
    // At both ends some letters of the row have no key: they do nothing, and I stay where I sit.
    const ends = async codes => { const out = []; for (const c of codes) { await p.keyboard.press(c); await p.waitForTimeout(60); const s = await p.evaluate(() => [__loft.mode, __loft.pianoMode.active, !!document.querySelector('.wd')].join()); if (s !== 'sit,true,false') { out.push(`${c}: ${s}`); return out; } } return out; }, ROW = ['KeyA', 'KeyW', 'KeyS', 'KeyE', 'KeyD', 'KeyF', 'KeyT', 'KeyG', 'KeyY', 'KeyH', 'KeyU', 'KeyJ', 'KeyK', 'KeyO', 'KeyL', 'KeyP', 'Semicolon'];
    const high = await ends(ROW); for (let i = 0; i < 9; i++) await p.keyboard.press('ArrowLeft'); const low = await ends(ROW);
    check('free: at the lowest and the highest end a letter without a key does nothing, I stay seated and the wardrobe shut', !high.length && !low.length, JSON.stringify({ high, low }));
    await button(p, 'Two hands').click(); for (let i = 0; i < 9; i++) await p.keyboard.press('ArrowLeft'); for (let i = 0; i < 4; i++) await p.keyboard.press('ArrowRight'); await tryAll(); await p.locator('.ps-part button[aria-label="Letters an octave higher"]:visible').last().click(); await tryAll();
    const two = (await state(p)).octaves; check('free: for two hands the same, and one hand is moved without the other', !wrong.length && two[1] - two[0] === 2, JSON.stringify({ wrong: wrong.slice(0, 5), two }));
    await button(p, 'Off').click(); await p.waitForTimeout(100); const none = await seen(); await p.keyboard.down('KeyQ'); await p.waitForTimeout(80); const still = (await state(p)).lit.length; await p.keyboard.up('KeyQ');
    check('free: off, no letter is shown, and the keyboard still plays', !none.length && still === 1, JSON.stringify([none, still])); await button(p, 'One hand').click();
    // Soft at the top of a key, loud at its end; sliding along strikes one after another.
    const vel = await p.evaluate(() => { const got = [], P = __loft.audio.piano, on = P.noteOn; P.noteOn = (m, v) => { got.push([m, +v.toFixed(2)]); on(m, v); }; const K = document.querySelector('.ps-keys'), k = document.querySelector('.ps-k[data-m="60"]').getBoundingClientRect(), box = K.getBoundingClientRect(), send = (t, x, y, id = 1) => K.dispatchEvent(new PointerEvent(t, { clientX: x, clientY: y, pointerId: id, button: 0, bubbles: true }));
      const x = k.x + k.width / 2, set = K.setPointerCapture; K.setPointerCapture = () => {}; send('pointerdown', x, box.top + box.height * 0.7); send('pointerup', x, box.top); send('pointerdown', x, box.bottom - 2); for (let i = 1; i < 5; i++) send('pointermove', x + k.width * i, box.bottom - 2); send('pointerup', x, box.bottom); K.setPointerCapture = set; P.noteOn = on; return got; });
    check('free: pressed near its end a key is louder, and sliding along plays each white key', vel[0][0] === 60 && vel[1][0] === 60 && vel[1][1] > vel[0][1] && vel.slice(1).map(v => v[0]).join() === '60,62,64,65,67', JSON.stringify(vel));
    // Loudness opens over its button; Esc shuts it and not the piano.
    await button(p, 'Loudness').click(); await p.keyboard.press('ArrowLeft'); const loud = await p.evaluate(() => [__loft.audio.piano.level, document.querySelector('.ps-pop').hidden]); await p.keyboard.press('Escape'); await p.waitForTimeout(100);
    check('free: Loudness is set on the spot, and Esc shuts it, not the piano', loud[0] < 1 && !loud[1] && await p.evaluate(() => document.querySelector('.ps-pop').hidden && __loft.mode === 'sit'), JSON.stringify(loud));
    // The switch: the picked one in the middle, the others beside it, by mouse and by the arrow keys.
    const turned = () => p.evaluate(() => { const W = innerWidth / 2, R = [...document.querySelectorAll('.ps-turn button')].map(b => { const r = b.getBoundingClientRect(); return [b.dataset.do, Math.round(r.x + r.width / 2 - W), +getComputedStyle(b).opacity, b.getAttribute('aria-checked')]; }).sort((x, y) => x[1] - y[1]); return R; });
    await take(p, 'golden-dreams', 'listen'); await p.waitForTimeout(700); const L = await turned(); await p.locator('.ps-turn [data-do="learn"]').click(); await p.mouse.move(300, 400); await p.waitForTimeout(700); const N = await turned();
    await p.evaluate(() => document.querySelector('.ps-turn [aria-checked="true"]').focus()); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(700); const F = await turned();
    check('free: what is picked stands in the middle, the two others faded beside it; pressed or by the arrows, they move round', [[L, 'free,listen,learn'], [N, 'listen,learn,free'], [F, 'learn,free,listen']].every(([r, order]) => r.map(x => x[0]).join() === order && Math.abs(r[1][1]) < 3 && r[1][2] === 1 && r[1][3] === 'true' && r[0][2] < 0.8 && r[2][2] < 0.8), JSON.stringify([L, N, F]));
    check('free: no page errors', !errs.length, errs.slice(0, 3).join(' | ')); await ctx.close();
  },
  // After any press or drag of the mouse the keys still play the piano; a button reached with Tab is pressed by the browser.
  async keys(b) {
    const { ctx, p, errs } = await sit(b, DESK, ''), S = () => p.evaluate(() => { const P = __loft.audio.piano; return { mode: __loft.mode, plays: P.playing, song: P.song?.id, at: P.song?.at, level: P.level, book: !!document.querySelector('.pn-books'), sound: document.querySelector('#snd').getAttribute('aria-pressed'), on: document.activeElement?.id || document.activeElement?.className || document.activeElement?.tagName }; });
    const press = async k => { await p.keyboard.press(k); await p.waitForTimeout(250); return S(); };
    const drag = async (q, to) => { const r = await p.locator(q).boundingBox(), y = r.y + r.height / 2; await p.mouse.move(r.x + r.width * 0.2, y); await p.mouse.down(); await p.mouse.move(r.x + r.width * to, y, { steps: 4 }); await p.mouse.up(); await p.waitForTimeout(200); return S(); };
    await p.locator('.ps-song').click(); await until(p, () => document.querySelector('.pn-books .bk-main')); await p.waitForTimeout(600); await p.locator('.bk-main').click(); await until(p, () => __loft.audio.piano.playing); await p.waitForTimeout(400);
    const picked = await S(), still = await press('Space'), again = await press('Space');
    check('keys: a song picked with the mouse, Space stops it and sets it going again', picked.plays && !still.plays && still.song === picked.song && !still.book && again.plays, JSON.stringify([picked, still, again]));
    const moved = await drag('.ps-wave input', 0.5), stopped = await press('Space'), on = await press('Space'), heard = await p.evaluate(() => { window.__struck = []; const P = __loft.audio.piano, f = P.noteOn; P.noteOn = (m, v) => { __struck.push(m); f(m, v); }; }).then(() => press('KeyD')).then(() => p.evaluate(() => __struck));
    check('keys: the song moved along its line with the mouse, Space and the letters still work', moved.at > picked.at + 20 && !stopped.plays && on.plays && heard.length === 1, JSON.stringify([moved, stopped, on, heard]));
    const back = await press('ArrowLeft'); check('keys: the arrows move the line that was dragged, and I stay sitting', back.mode === 'sit' && back.at < on.at + 2, JSON.stringify([on, back]));
    const book = await press('Enter'); await p.keyboard.press('Escape'); await until(p, () => !document.querySelector('.pn-books')); await p.waitForTimeout(400); const shut = await S();
    check('keys: Enter still opens the songs, and Esc shuts them, not the piano', book.book && !shut.book && shut.mode === 'sit', JSON.stringify([book, shut]));
    await button(p, 'Loudness').click(); const quiet = await drag('.ps-pop input', 0.6), paused = await press('Space'); await p.keyboard.press('Escape'); await p.waitForTimeout(200);
    check('keys: the same after Loudness is dragged', quiet.level !== moved.level && !paused.plays && await p.evaluate(() => document.querySelector('.ps-pop').hidden && __loft.mode === 'sit'), JSON.stringify([quiet, paused]));
    await p.evaluate(() => document.querySelector('.ps-main').focus()); const run = await press('Space');
    await p.evaluate(() => document.querySelector('#snd').focus()); const off = await press('Enter'), sounds = await press('Enter');
    check('keys: a button reached with Tab does what it says, in the piano and beside it', run.plays && off.sound === 'false' && !off.book && sounds.sound === 'true' && !sounds.book, JSON.stringify([run, off, sounds]));
    await p.locator('#snd').click(); await p.locator('#snd').click(); await p.locator('[data-do="free"]').click(); await p.waitForTimeout(300); const pedal = await p.keyboard.down('Space').then(() => state(p)); await p.keyboard.up('Space');
    check('keys: after the sound button is clicked, Space is the pedal, not that button', pedal.foot && (await S()).sound === 'true', JSON.stringify(pedal.foot));
    // A letter still down as I get up is let go of all the same.
    await p.evaluate(() => { document.activeElement?.blur(); __struck.length = 0; }); await p.keyboard.down('KeyD'); await p.keyboard.press('Escape'); await until(p, () => __loft.mode === 'walk'); await p.keyboard.up('KeyD'); await p.waitForTimeout(300);
    await p.evaluate(() => __loft.pos.set(16, 0.05, -8.9)); await p.waitForTimeout(300); await p.evaluate(() => __loft.act('piano')); await until(p, () => __loft.mode === 'sit' && document.querySelector('.ps')); await p.waitForTimeout(1500);
    await press('ArrowRight'); await press('KeyD'); const two = await p.evaluate(() => __struck);
    check('keys: held as I get up and played again later, a letter plays its key of now', two.length === 2 && two[1] === two[0] + 12, JSON.stringify(two));
    check('keys: no page errors', !errs.length, errs.slice(0, 3).join(' | ')); await ctx.close();
  },
  async midi(b) {
    // A made-up MIDI keyboard, in place of the browser's own way to one.
    const made = () => { const inputs = new Map(), ports = { inputs, onstatechange: null }; window.__midi = { asked: 0, refuse: true, plug() { const i = { id: 'x', name: 'Made-up 88', state: 'connected', onmidimessage: null }; inputs.set('x', i); ports.onstatechange?.({ port: i }); }, pull() { const i = inputs.get('x'); i.state = 'disconnected'; inputs.delete('x'); ports.onstatechange?.({ port: i }); }, send(...d) { inputs.get('x').onmidimessage?.({ data: Uint8Array.from(d) }); } }; navigator.requestMIDIAccess = async () => { __midi.asked++; if (__midi.refuse) throw new DOMException('no', 'NotAllowedError'); return ports; }; navigator.permissions.query = async () => ({ state: 'prompt' }); };
    const { ctx, p, errs } = await sit(b, DESK, '', true, made), says = () => p.evaluate(() => document.getElementById('toast').textContent), lit = () => p.evaluate(async () => { for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame); return [__loft.pianoMode.state.lit.join(), document.querySelectorAll('.ps-k.on').length, __loft.audio.piano.sustain]; });
    const first = await p.evaluate(() => __midi.asked); await button(p, 'MIDI keyboard').click(); await p.waitForTimeout(150); const no = await says();
    await p.evaluate(() => { __midi.refuse = false; }); await button(p, 'MIDI keyboard').click(); await p.waitForTimeout(150); const none = await says();
    await p.evaluate(() => __midi.plug()); await p.waitForTimeout(80); const on = await p.evaluate(() => [...document.querySelectorAll('.ps-row button')].find(e => /MIDI/.test(e.textContent)).getAttribute('aria-pressed'));
    check('midi: asked for only at a press; refused it says so, with none plugged in too, and one plugged in later joins by itself', first === 0 && /did not let/.test(no) && /No MIDI keyboard found/.test(none) && on === 'true', JSON.stringify({ first, no, none, on }));
    const heard = await p.evaluate(() => { const got = [], P = __loft.audio.piano, was = P.noteOn; P.noteOn = (m, v) => { got.push([m, +v.toFixed(2)]); was(m, v); }; __midi.send(0x90, 21, 127); __midi.send(0x90, 61, 20); __midi.send(0x90, 108, 64); P.noteOn = was; return got; }), three = await lit();
    await p.evaluate(() => { __midi.send(0x90, 21, 0); __midi.send(0x80, 108, 0); __midi.send(0xb0, 64, 127); }); const one = await lit(); await p.evaluate(() => __midi.pull()); const pulled = await lit();
    check('midi: it plays the keys as hard as struck, velocity 0 lets go, its pedal is the pedal, and pulled out nothing stays down', heard.map(h => h[0]).join() === '21,61,108' && heard[0][1] > heard[2][1] && heard[2][1] > heard[1][1] && three.join() === '21,61,108,3,false' && one.join() === '61,1,true' && pulled.join() === ',0,false', JSON.stringify({ heard, three, one, pulled }));
    await p.evaluate(() => __midi.plug()); await take(p, 'fur-elise', 'learn'); await p.waitForTimeout(1200); const s0 = await state(p); await p.evaluate(m => __midi.send(0x90, m, 80), s0.need[0]); await p.waitForTimeout(100); const s1 = await state(p);
    check('midi: a lesson is played on it', s1.step === s0.step + 1 && s1.by === 'midi', JSON.stringify([s0.step, s1.step, s1.by]));
    await p.evaluate(m => __midi.send(0x80, m, 0), s0.need[0]); await p.keyboard.press('Escape'); await until(p, () => __loft.mode === 'walk'); await p.evaluate(() => __midi.send(0x90, 60, 90)); const after = await p.evaluate(() => __loft.pianoMode.state.lit.length);
    check('midi: away from the piano it plays nothing', after === 0, String(after));
    check('midi: no page errors', !errs.length, errs.slice(0, 3).join(' | ')); await ctx.close();
  },
  async books(b) {
    const { ctx, p, errs } = await sit(b, DESK, '');
    await p.keyboard.press('Enter');
    await until(p, () => document.querySelector('.pn-books')); await p.waitForTimeout(900); await shot(p, 'books');
    const at = await p.evaluate(() => { const R = document.querySelector('.pn-books'), names = [...R.querySelectorAll('.bk-row button')].map(e => e.getAttribute('aria-label')); return { names, parts: R.querySelectorAll('h4').length, title: R.querySelector('h3').textContent, by: R.querySelector('.bk-info p').textContent, persian: /[\u0600-\u06ff]/.test(R.textContent), up: R.querySelector('.up').textContent, over: R.querySelectorAll('.prompt, .pring').length, play: R.querySelector('.bk-main').textContent, key: !!R.querySelector('.bk-main kbd') }; });
    const back = await p.evaluate(() => { const q = document.querySelector('.pn-books .up'), r = q?.getBoundingClientRect(); return r?.width > 0 && !!document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest('.up'); });
    check('books: the way back stands at the top, nothing over it', back);
    const plain = at.names.map(n => n.replace(', a favorite', '')), az = [...plain].sort((x, y) => x.localeCompare(y, 'en', { numeric: true }));
    check("books: one row of seventeen from A to Z, Behbod's four favorites marked; it opens at Golden Dreams, with who wrote it", at.names.length === 17 && plain.join() === az.join() && !at.parts && at.names.filter(n => /favorite/.test(n)).length === 4 && at.title === 'Golden Dreams' && /Javad Maroufi.*Arranged by Behbod/.test(at.by) && !at.persian && at.up === 'EscBack', JSON.stringify(at));
    check('books: nothing hangs over the book; Enter is on the play button', !at.over && at.play === 'Play' && at.key, JSON.stringify(at));
    const mark = await p.evaluate(() => [...document.querySelectorAll('.bk-row button')].map(t => { const s = t.querySelector('.bk-small'); return [t.getAttribute('aria-current') === 'true', getComputedStyle(s.querySelector('canvas')).opacity, getComputedStyle(s, '::after').opacity].join(); }));
    check('books: the open one is marked on the shelf by a line round it, in full colour like the rest', mark.filter(m => m === 'true,1,1').length === 1 && mark.filter(m => m === 'false,1,0').length === 16, JSON.stringify(mark));
    const seen = []; for (let i = 0; i < 17; i++) { await p.keyboard.press('ArrowRight'); seen.push(await p.evaluate(() => [document.querySelector('.bk-info h3').textContent, document.querySelector('.bk-by').textContent])); }
    check('books: the arrows go round all seventeen and home again, each with who wrote it', new Set(seen.map(s => s[0])).size === 17 && seen.at(-1)[0] === 'Golden Dreams' && seen.every(s => s[1].length > 5), JSON.stringify(seen.at(-1)));
    await p.locator('.bk-row button[aria-label="North Shore Lights"]').click(); await p.waitForTimeout(300);
    const own = await p.evaluate(() => [document.querySelector('.bk-info p').textContent, document.querySelectorAll('.bk-act button').length]);
    check('books: his own pieces are under his own name, to hear and to learn', /By Behbod/.test(own[0]) && !/arranged/i.test(own[0]) && own[1] === 2, JSON.stringify(own));
    const tabs = []; for (let i = 0; i < 12; i++) { await p.keyboard.press('Tab'); tabs.push(await p.evaluate(() => (document.activeElement.closest('.pn-books') ? 1 : 0))); }
    await p.keyboard.press('Escape');
    check('books: Tab stays in the menu, Esc goes back to the piano, still seated', tabs.every(Boolean) && await p.evaluate(() => !document.querySelector('.pn') && __loft.mode === 'sit'));
    // His favorites say so beside their length, and nothing moves for it.
    await p.keyboard.press('Enter'); await until(p, () => document.querySelector('.pn-books'));
    for (const [w, h] of [[1280, 800], [390, 844]]) {
      await p.setViewportSize({ width: w, height: h }); const said = []; for (let i = 0; i < 17; i++) { said.push(await p.evaluate(() => { const l = document.querySelector('.bk-long'), r = l.getBoundingClientRect(), i = l.querySelector('i')?.getBoundingClientRect(); return [document.querySelector('.bk-info h3').textContent, l.textContent, Math.round(r.height * 10) / 10, !i || (i.right < innerWidth && i.top >= r.top - 0.5 && i.bottom <= r.bottom + 0.5)]; })); await p.keyboard.press('ArrowRight'); }
      const mine = said.filter(x => x[1].includes('Closest to my heart')).map(x => x[0]).sort();
      check(`books, ${w} by ${h}: the four closest to his heart say so beside their length, on the same height as the others`, mine.join() === 'Clair de Lune,Golden Dreams,Idea 10,On the Nature of Daylight' && said.every(x => /^\d+:\d\d(Closest to my heart)?$/.test(x[1]) && x[2] === said[0][2] && x[3]), JSON.stringify(said));
    }
    check('books: no page errors', !errs.length, errs.slice(0, 3).join(' | ')); await ctx.close();
  },
  // Every book: each picture in, the chosen one open and its pages out, the rest shut.
  async bound(b) {
    const { ctx, p, errs } = await sit(b, DESK, '');
    const look = () => p.evaluate(() => {
      const turned = e => { const m = new DOMMatrix(getComputedStyle(e).transform); return Math.round(Math.atan2(-m.m13, m.m11) * 180 / Math.PI); }, items = [...document.querySelectorAll('.bk-item')], on = document.querySelector('.bk-item.on');
      const blank = [...document.querySelectorAll('.bd-cover > canvas, .bd-body canvas, .bk-row canvas')].filter(c => { const g = c.getContext('2d').getImageData(c.width >> 1, c.height >> 1, 1, 1).data; return c.width < 100 || g[3] < 250; }).length;
      const c = on.querySelector('.bd-cover').getBoundingClientRect(), s = document.querySelector('.bk-stage').getBoundingClientRect(), pages = [...on.querySelectorAll('.bd-page')].map(e => e.getBoundingClientRect());
      // What is painted, not the clear margin round it in the picture.
      const drawn = e => { const r = e.getBoundingClientRect(), v = e.querySelector('canvas'); if (e.matches('.bd-page')) return r; const q = document.createElement('canvas'); q.width = 100; q.height = 100; const g = q.getContext('2d'); g.drawImage(v, 0, 0, 100, 100); const d = g.getImageData(0, 0, 100, 100).data, X = [], Y = []; for (let k = 0; k < 1e4; k++) if (d[k * 4 + 3] > 128) { X.push(k % 100); Y.push(k / 100 | 0); } const x0 = Math.min(...X), y0 = Math.min(...Y), x1 = Math.max(...X) + 1, y1 = Math.max(...Y) + 1; return { left: r.left + r.width * x0 / 100, right: r.left + r.width * x1 / 100, top: r.top + r.height * y0 / 100, bottom: r.top + r.height * y1 / 100 }; };
      const out = [...on.querySelectorAll('.bd-body, .bd-cover, .bd-page')].map(e => [e.className, drawn(e)]).filter(([, r]) => r.left < 2 || r.right > innerWidth - 2 || r.left < s.left - 2 || r.right > s.right + 2 || r.top < s.top - 2 || r.bottom > s.bottom + 2).map(([n, r]) => [n, r.left - s.left, r.top - s.top, s.right - r.right, s.bottom - r.bottom].map(v => (v > 0 || v < 0 ? Math.round(v) : v)).join(' '));
      const others = [...new Set(items.filter(i => i !== on).map(i => turned(i.querySelector('.bd-cover'))))];
      return { title: document.querySelector('.bk-info h3').textContent, blank, others: others.length, open: turned(on.querySelector('.bd-cover')) - others[0], pages: Math.round(Math.max(...pages.map(r => r.right)) - c.right), out };
    });
    // Lines right across a patch of plain sky are the cloth's threads beating against the dots of the small picture.
    const lines = () => p.evaluate(() => { const out = {}; for (const n of ['Idea 1', 'Idea 10']) { const c = [...document.querySelectorAll('.bk-row button')].find(b => b.querySelector('.bk-tag').textContent === n).querySelector('canvas'), x = Math.round(c.width * 0.05), y = Math.round(c.height * 0.06), w = Math.round(c.width * 0.22), h = Math.round(c.height * 0.16), d = c.getContext('2d').getImageData(x, y, w, h).data, X = new Float64Array(w), Y = new Float64Array(h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const g = d[(j * w + i) * 4 + 1]; X[i] += g / h; Y[j] += g / w; } const f = a => Math.sqrt(a.slice(2).reduce((s, v, k) => s + (v - 2 * a[k + 1] + a[k]) ** 2, 0) / (a.length - 2)); out[n] = [+f(X).toFixed(2), +f(Y).toFixed(2)]; } return out; });
    await p.keyboard.press('Enter'); await until(p, () => document.querySelector('.pn-books')); await p.waitForTimeout(1600); await shot(p, 'bound');
    const at = await look(); check('bound: every book has its pictures, Golden Dreams stands open with its pages out and the others are shut', at.title === 'Golden Dreams' && !at.blank && at.others === 1 && Math.abs(at.open) > 30 && at.pages > 100 && !at.out.length, JSON.stringify(at));
    const l = await lines(); check('bound: no thread pattern on the small books', Object.values(l).flat().every(v => v < 1.6), JSON.stringify(l));
    await p.keyboard.press('ArrowRight'); await p.waitForTimeout(1500); const next = await look();
    check('bound: the arrow shuts it and opens the next one', next.title === 'Hotline Bling' && next.others === 1 && Math.abs(next.open) > 30, JSON.stringify(next));
    for (const [w, h] of [...SIZES, ...PHONES]) { await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(900); const at = await look(); check(`bound, ${w} by ${h}: the open book is whole`, !at.out.length, JSON.stringify(at.out)); }
    check('bound: no page errors', !errs.length, errs.slice(0, 3).join(' | ')); await ctx.close();
  },
  async listen(b) {
    const { ctx, p, errs } = await sit(b, DESK, '');
    await p.keyboard.press('Enter'); await until(p, () => document.querySelector('.pn-books')); await p.keyboard.press('Enter');
    const plays = await until(p, () => __loft.audio.piano.playing && document.querySelector('.ps-k.on'));
    // The first bars are the left hand's alone: looked at where both play, for three seconds.
    await p.evaluate(() => __loft.audio.piano.seek(20)); await p.waitForTimeout(300);
    const both = await p.evaluate(async () => { const seen = new Set(), wrong = [], D = __loft.audio.piano.song.data, until = performance.now() + 3000; while (performance.now() < until) { await new Promise(requestAnimationFrame); const t = __loft.audio.piano.song.at, lit = __loft.pianoMode.state.lit; for (const k of document.querySelectorAll('.ps-k.on')) seen.add(getComputedStyle(k).getPropertyValue('--rgb')); const due = D.notes.filter(n => n.t + 0.06 < t && t < n.t + n.hold - 0.12).map(n => n.midi); for (const m of due) if (!lit.includes(m)) wrong.push([m, +t.toFixed(2)]); } return { hands: seen.size, wrong: wrong.slice(0, 5), title: document.querySelector('.ps-song b').textContent }; });
    await shot(p, 'listen');
    check('listen: Enter in the books plays it; both hands light in their own colour, and every note due is lit', plays && both.hands === 2 && !both.wrong.length && both.title === 'Golden Dreams', JSON.stringify(both));
    await p.keyboard.press('Space'); await p.waitForTimeout(200); const a = await state(p); await p.waitForTimeout(500); const c = await state(p);
    await p.keyboard.press('ArrowRight'); const f = await state(p); await p.keyboard.press('Space'); await p.waitForTimeout(500); const g = await state(p);
    check('listen: Space pauses where it is and goes on from there, the arrows move five seconds', !a.playing && a.at === c.at && Math.abs(f.at - c.at - 5) < 0.3 && g.playing && g.at > f.at, JSON.stringify([a.at, c.at, f.at, g.at]));
    await p.keyboard.press('Minus'); await p.keyboard.press('Minus'); await p.waitForTimeout(400); const s0 = await state(p); await p.waitForTimeout(1500); const s1 = await state(p);
    check('listen: slower is slower', s1.rate === 0.8 && Math.abs((s1.at - s0.at) / 1.5 - 0.8) < 0.15, `${s1.rate}, ${((s1.at - s0.at) / 1.5).toFixed(2)}`);
    await p.evaluate(() => { const r = document.querySelector('.ps-wave input'); r.value = 600; r.dispatchEvent(new Event('input')); r.dispatchEvent(new Event('change')); }); await p.waitForTimeout(300);
    const far = await state(p);
    check('listen: the line under the keys goes to any place in it', Math.abs(far.at - 0.6 * (await p.evaluate(() => __loft.audio.piano.song.data.duration))) < 2, String(far.at));
    await button(p, 'Repeat a part').click(); await p.waitForTimeout(1200); await button(p, 'Repeat to here').click();
    const loop = (await state(p)).loop, inLoop = await p.evaluate(async l => { let ok = true, back = 0, was = 0; const t0 = performance.now(); while (performance.now() - t0 < 1000 * Math.min(12, (l[1] - l[0]) / 0.8 + 1.5)) { await new Promise(r => setTimeout(r, 60)); const t = __loft.audio.piano.song?.at ?? -1; if (t < l[0] - 0.4 || t > l[1] + 0.4) ok = false; if (t < was - 0.5) back++; was = t; } return { ok, back }; }, loop);
    check('listen: a part repeats between two bar lines', !!loop && loop[1] > loop[0] && inLoop.ok && inLoop.back >= 1, JSON.stringify({ loop, inLoop }));
    await take(p, 'golden-dreams', 'listen'); const held = await until(p, () => document.querySelector('.ps-ped.down')); await p.locator('[data-do="free"]').click(); await p.waitForTimeout(400);
    check('listen: back in free play the pedal the song held is up again', held && await p.evaluate(() => { const b = document.querySelector('.ps-ped'); return !b.classList.contains('down') && b.getAttribute('aria-pressed') === 'false'; }));
    check('listen: no page errors', !errs.length, errs.slice(0, 3).join(' | ')); await ctx.close();
  },
  async learn(b) {
    const { ctx, p, errs } = await sit(b, DESK, '');
    await take(p, 'fur-elise', 'learn'); await p.waitForTimeout(1800);
    const s0 = await state(p), first = await p.evaluate(() => ({ next: [...document.querySelectorAll('.ps-k.next')].map(k => [+k.dataset.m, k.querySelector('span')?.textContent]), said: document.querySelector('.ps-live').textContent }));
    await shot(p, 'learn');
    const letter = { ';': 'Semicolon', "'": 'Quote' }[first.next[0]?.[1]] || `Key${first.next[0]?.[1]}`;
    await p.keyboard.press('KeyZ'.replace('Z', 'M')); const wrong = (await state(p)).step; await p.keyboard.press(letter); await p.waitForTimeout(100); const s1 = await state(p);
    check('learn: it waits with the next key lit and its letter on it; another key does nothing, the right one moves on', first.next.length === 1 && /[A-Z;']/.test(first.next[0][1]) && wrong === s0.step && s1.step === s0.step + 1 && /^E 5.*Right hand, 1 of/.test(first.said), JSON.stringify({ first, s: [s0.step, wrong, s1.step] }));
    await button(p, 'Both').click(); await p.waitForTimeout(1500);
    const two = await p.evaluate(() => [__loft.pianoMode.state.octaves.length, document.querySelectorAll('.ps-k span').length]);
    check('learn: for both hands the letters are two rows, one for each', two[0] === 2 && two[1] >= 28, JSON.stringify(two));
    await take(p, 'golden-dreams', 'learn'); await button(p, 'Left').click(); await p.waitForTimeout(400);
    await p.evaluate(() => { const r = document.querySelector('.ps-wave input'); r.value = 500; r.dispatchEvent(new Event('input')); }); await p.waitForTimeout(2500);
    const hard = await state(p);
    check('learn: in a hard song what the letters cannot reach is shown and taken by the house', hard.need.length + hard.given.length > 0, JSON.stringify([hard.need, hard.given]));
    await button(p, 'Waits for me').click(); const t0 = await state(p); await p.waitForTimeout(2000); const t1 = await state(p);
    check('learn: keeping time it goes on without me', t1.at > t0.at + 1.2 && t1.step > t0.step, JSON.stringify([t0.at, t1.at]));
    check('learn: no page errors', !errs.length, errs.slice(0, 3).join(' | ')); await ctx.close();
  },
  async stand(b) {
    const { ctx, p, errs } = await sit(b, DESK, '');
    check('stand: with nothing playing there is only one way to stand up', await p.evaluate(() => document.querySelector('.ps-leave').hidden));
    await take(p, 'golden-dreams', 'listen'); await until(p, () => __loft.audio.piano.playing); await p.waitForTimeout(700);
    await p.keyboard.press('Escape'); await p.waitForTimeout(500); const fading = await p.evaluate(() => __loft.audio.piano.playing);
    const gone = await until(p, () => !__loft.audio.piano.song, null, 4000);
    check('stand: standing up fades the song out and it stops by itself', fading && gone && !(await p.evaluate(() => document.querySelector('.pc-chip'))));
    const music = await until(p, () => __loft.mode === 'walk' && __loft.audio.piano.idle > 3, null, 9000);
    await p.evaluate(() => __loft.act('piano')); await until(p, () => __loft.mode === 'sit' && document.querySelector('.ps')); await p.waitForTimeout(1600);
    await take(p, 'golden-dreams', 'listen'); await until(p, () => __loft.audio.piano.playing); await p.waitForTimeout(400);
    await button(p, 'Leave it playing').click(); await until(p, () => __loft.mode === 'walk'); await p.waitForTimeout(1500);
    const left = await bar(p), sheet = await p.evaluate(() => __loft.audio.piano.playing && __piano.sheet.state.song); await shot(p, 'left');
    check('stand: the second choice leaves it playing, and beside the two icons the house says what plays, with small moving bars, a stop and a next', music && sheet === 'golden-dreams' && left?.says === 'Golden Dreams' && !left.bad.length && left.moves && !left.titles && left.buttons === 'Stop the music,Stop,36,36 | Next song,Next song,36,36', JSON.stringify({ sheet, left }));
    const far = await p.evaluate(async () => { const P = __loft.audio.piano, i = document.querySelector('.pc-run i'), here = () => [new DOMMatrix(getComputedStyle(i).transform).a, P.song.at / P.song.data.duration], out = [here()]; P.seek(P.song.data.duration / 2); await new Promise(r => setTimeout(r, 600)); out.push(here()); await new Promise(r => setTimeout(r, 3000)); out.push(here()); return out; });
    check('stand: the line under the name is as far as the song, and goes on with it', far.every(([a, b]) => Math.abs(a - b) < 0.004) && far[1][0] > 0.5 && far[2][0] > far[1][0], JSON.stringify(far));
    // The mouse on the bar, and on its two buttons.
    const said = async q => { await p.hover(q); await p.waitForTimeout(700); return p.evaluate(s => ({ arrow: getComputedStyle(document.querySelector(s)).cursor, said: [...document.querySelectorAll('.pc-say')].filter(e => +getComputedStyle(e).opacity > 0.9).map(e => e.textContent).join() }), q); };
    const hover = [await said('.pc-name'), await said('.pc-chip .ib:nth-of-type(1)'), await said('.pc-chip .ib:nth-of-type(2)')]; await shot(p, 'hover');
    check('stand: the mouse on the bar stays an arrow and says nothing; on a button its own small label comes', JSON.stringify(hover) === JSON.stringify([{ arrow: 'default', said: '' }, { arrow: 'pointer', said: 'Stop' }, { arrow: 'pointer', said: 'Next song' }]), JSON.stringify(hover));
    const skipped = await p.evaluate(async () => {
      const P = __loft.audio.piano, b = document.querySelectorAll('.pc-chip button')[1], nap = ms => new Promise(r => setTimeout(r, ms)), out = [P.song.id], name = () => document.querySelector('.pc-name').textContent;
      b.click(); await nap(900); out.push(P.song?.id); const one = P.playing && name() === P.song.data.title && P.song.at < 2;
      for (let i = 0; i < 3; i++) { b.click(); await nap(60); } await nap(900); out.push(P.song?.id); return { out, one, two: P.playing && name() === P.song.data.title && P.song.at < 2 };
    });
    check('stand: next goes to another song at once, however fast it is pressed, and the bar says which', skipped.one && skipped.two && new Set(skipped.out).size === 3, JSON.stringify(skipped));
    await p.click('.pc-chip .ib:nth-of-type(2)'); await p.keyboard.press('KeyP'); await p.waitForTimeout(1500);
    check('stand: stopped right after next, nothing begins', await p.evaluate(() => !__loft.audio.piano.song && !document.querySelector('.pc-chip')));
    await p.evaluate(() => __loft.act('piano')); await until(p, () => __loft.mode === 'sit' && document.querySelector('.ps')); await p.waitForTimeout(1600);
    await take(p, 'golden-dreams', 'listen'); await until(p, () => __loft.audio.piano.playing); await button(p, 'Leave it playing').click(); await until(p, () => __loft.mode === 'walk'); await p.waitForTimeout(900);
    // To the end of a song and into the next, whoever is there to hear it.
    const over = async () => { const was = await p.evaluate(() => { const s = __loft.audio.piano.song; __loft.audio.piano.seek(s.data.duration - 0.6); return s.id; }), quiet = await until(p, () => !__loft.audio.piano.song, null, 9000); return { was, quiet }; };
    const next = async was => ((await until(p, w => __loft.audio.piano.playing && __loft.audio.piano.song.id !== w, was, 6000)) ? p.evaluate(() => ({ id: __loft.audio.piano.song.id, title: __loft.audio.piano.song.data.title, far: new DOMMatrix(getComputedStyle(document.querySelector('.pc-run i') || document.body).transform).a, lit: document.querySelector('.ps') ? __loft.pianoMode.state.song : null })) : null);
    await p.evaluate(() => { const A = __loft.audio, duck = A.duckMusic; window.__house = 0; A.duckMusic = (level, ...rest) => { if (level > 0) window.__house++; return duck(level, ...rest); }; });
    const one = await over(), two = await next(one.was); await p.waitForTimeout(900); const then = await bar(p);
    check('stand: left playing, another song follows the last one, and the house says which', one.quiet && two && two.id !== one.was && then.says === two.title && then.whole && !then.bad.length && two.far < 0.05, JSON.stringify({ one, two, then }));
    check('stand: between the two the house keeps its own music down', await p.evaluate(() => __house === 0));
    await over(); await p.waitForTimeout(500); await p.keyboard.press('KeyP'); await p.waitForTimeout(3500);
    check('stand: stopped between two songs, no other begins', await p.evaluate(() => !__loft.audio.piano.song && !document.querySelector('.pc-chip')));
    await p.evaluate(() => __loft.act('piano')); await until(p, () => __loft.mode === 'sit' && document.querySelector('.ps')); await p.waitForTimeout(1600);
    await take(p, 'golden-dreams', 'listen'); await until(p, () => __loft.audio.piano.playing); await p.waitForTimeout(400);
    const here = await over(), after = await next(here.was);
    check('listen: sitting there it goes on to another song too, and shows it', here.quiet && after && after.lit === after.id && after.id !== 'golden-dreams', JSON.stringify({ here, after }));
    await over(); await button(p, 'Free play').click(); await p.waitForTimeout(3500);
    check('listen: gone back to free play between two songs, none begins', await p.evaluate(() => !__loft.audio.piano.song && __loft.pianoMode.state.mode === 'free'));
    await take(p, 'golden-dreams', 'listen'); await until(p, () => __loft.audio.piano.playing); await button(p, 'Leave it playing').click(); await until(p, () => __loft.mode === 'walk'); await p.waitForTimeout(900);
    await p.keyboard.press('KeyP');
    check('stand: P stops it from anywhere', await until(p, () => !__loft.audio.piano.song && !document.querySelector('.pc-chip'), null, 4000));
    // The longest name, at every size: beside the icons, clear of the notices, of my name, which steps aside where there is no room for both, and of getting up.
    await p.evaluate(() => __loft.act('piano')); await until(p, () => __loft.mode === 'sit' && document.querySelector('.ps')); await p.waitForTimeout(1600);
    await take(p, 'witcher', 'listen'); await until(p, () => __loft.audio.piano.playing); await button(p, 'Leave it playing').click(); await until(p, () => __loft.mode === 'walk'); await until(p, () => __loft.near === 'piano' || __loft.near === null);
    for (const [w, h] of [[1920, 1080], [1536, 730], [1024, 600], [820, 1180], [390, 844], [360, 640], [844, 390]]) {
      await p.setViewportSize({ width: w, height: h }); await p.evaluate(() => { __loft.notes.push({ kind: 'ach', title: 'Played the piano', count: 4, of: 23 }); __loft.toast('BH-22 brought you a glass of tea and set it down by the piano.'); }); await p.waitForTimeout(1100);
      const b = await bar(p), name = await p.evaluate(() => +getComputedStyle(document.querySelector('.tag')).opacity);
      check(`stand, ${w} by ${h}: the bar stands beside the icons and on nothing else${w < 500 ? ', my name steps aside for it' : ''}`, b && !b.bad.length && b.size === 16 && b.whole === w > 500 && name === (w < 500 ? 0 : 1), JSON.stringify({ b, name }));
    }
    await p.setViewportSize({ width: 1536, height: 730 }); await p.evaluate(() => __loft.useDesk()); await until(p, () => __loft.mode === 'desk' && document.querySelector('.dt-bar .clk')); await p.waitForTimeout(1500); const desk = [];
    for (const [w, h] of [[1920, 1080], [1536, 730], [1366, 650], [1024, 600], [820, 1180], [390, 844], [844, 390]]) { await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(700); desk.push([w, h, (await bar(p))?.bad ?? 'hidden']); }
    check('stand: at the desk it leaves the computer\'s clock free, and hides where a low window has no room for both', desk.every(([w, h, b]) => (h < 725 && w > 860 ? b === 'hidden' : Array.isArray(b) && !b.length)), JSON.stringify(desk));
    await p.evaluate(() => __loft.leaveDesk()); await until(p, () => __loft.mode === 'walk'); await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(400); await p.click('.pc-chip button'); await p.waitForTimeout(900);
    check('stand: its button stops the music, the bar goes and my name is back', await until(p, () => !__loft.audio.piano.song && !document.querySelector('.pc-chip') && getComputedStyle(document.querySelector('.tag')).opacity === '1', null, 4000));
    check('stand: no page errors', !errs.length, errs.slice(0, 3).join(' | ')); await ctx.close();
  },
  async pages(b) {
    const { ctx, p, errs } = await sit(b, DESK, '');
    // Printed all at once, a new song's pages here and on the piano's desk held one picture 70 ms. The desk's own are printed in spare time.
    await until(p, () => __piano.sheet.state.ready.length > 30, null, 20000);
    const print = await p.evaluate(async () => {
      const C = CanvasRenderingContext2D.prototype, { createLinearGradient: shade, drawImage: lay } = C, desk = __loft.screens.textures.sheet.image, W = desk.width / 2, did = { page: [], desk: [] }; let n = 0;
      C.createLinearGradient = function (...a) { if ((a[0] === W || a[2] === W) && this.canvas.width !== W) did.page.push(n); return shade.apply(this, a); }; C.drawImage = function (...a) { if (this.canvas === desk) did.desk.push(n); return lay.apply(this, a); };
      __loft.pianoMode.take('idea22', 'listen'); for (; n < 40; n++) await new Promise(requestAnimationFrame);
      C.createLinearGradient = shade; C.drawImage = lay; return did;
    });
    check('pages: a new song prints its pages one to a picture, and the desk follows with one at a time', print.page.length > 1 && print.desk.length === 2 && new Set([...print.page, ...print.desk]).size === print.page.length + 2, JSON.stringify(print));
    // Every picture of the screen for a while (a note held on while its page is turned stays lit on its key): what sounds by the piano's own clock, what is lit on the page and on the keys, and
    // whether each light is on a head of the page that is open.
    const watch = ms => p.evaluate(async for_ => {
      const P = __loft.audio.piano, S = __loft.pianoMode, late = [], wrong = new Set(), seen = new Map(), t0 = performance.now(); let frames = 0, off = 0, heads = 0, longest = 0, was = t0, before = t0;
      while (performance.now() - t0 < for_) {
        await new Promise(requestAnimationFrame); await new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); });
        const now = performance.now(); longest = Math.max(longest, now - was); before = was; was = now; const s = P.song; if (!s || s.paused) continue; frames++;
        const st = S.state, D = s.data.notes, lit = new Set(st.page.lit), t = st.at;
        for (let i = 0; i < D.length && D[i].t <= t; i++) if (D[i].t >= s.since - 0.001 && t < D[i].t + Math.max(0.06, D[i].hold - 0.04)) { const ago = (t - D[i].t) / s.rate, both = lit.has(i) && st.lit.includes(D[i].midi); if (both && !seen.has(i)) { seen.set(i, st.page.keys.join()); if (D[i].t > s.since + 0.03 && ago * 1000 < now - t0) late.push(ago); } const turnedAway = seen.has(i) && seen.get(i) !== st.page.keys.join() && st.lit.includes(D[i].midi); if (!both && !turnedAway && ago > (now - before) / 1000 + 0.012) wrong.add(`note ${i} at ${t.toFixed(2)}: page ${lit.has(i)}, pages ${st.page.keys} turned ${st.page.turned}, key ${st.lit.includes(D[i].midi)}`); }
        for (const i of lit) if (!(D[i].t <= t && t < D[i].t + Math.max(0.06, D[i].hold))) wrong.add(`note ${i} lit at ${t.toFixed(2)}, struck at ${D[i].t}`);
        // The lights drawn, against the ink under them.
        if (frames % 6 === 0) for (const slot of document.querySelectorAll('.ps-book > .ps-slot')) { const [a, o] = slot.querySelectorAll('canvas'); if (!o) continue; const g = o.getContext('2d').getImageData(0, 0, o.width, o.height).data, q = a.getContext('2d'); for (let y = 0; y < o.height; y += 3) for (let x = 0; x < o.width; x += 3) if (g[(y * o.width + x) * 4 + 3] > 250) { heads++; if (q.getImageData(x, y, 1, 1).data[0] > 200) off++; } }
      }
      late.sort((x, y) => x - y); return { frames, struck: late.length, mean: Math.round((late.reduce((x, y) => x + y, 0) / late.length) * 1000), worst: Math.round(late.at(-1) * 1000), wrong: [...wrong].slice(0, 4), wrongs: wrong.size, heads, off, longest: Math.round(longest) };
    }, ms);
    const good = r => r.struck > 3 && !r.wrongs && r.heads > 20 && r.off < r.heads * 0.15, all = [];
    const at = (id, t) => p.evaluate(([i, x]) => { __loft.pianoMode.take(i, 'listen'); if (x) document.querySelector('.ps-wave input') && __loft.audio.piano.seek(x); }, [id, t]);
    for (const [id, t] of [['golden-dreams', 0], ['fur-elise', 20], ['clair-de-lune', 150], ['idea10', 60]]) { await at(id, t); await p.waitForTimeout(250); all.push([id, await watch(7000)]); }
    await shot(p, 'pages');
    check('pages: every note is lit on its open page and its key is down while it sounds, from the first note and after a jump', all.every(([, r]) => good(r)), JSON.stringify(all)); console.log(JSON.stringify(all));
    for (let i = 0; i < 9; i++) await p.keyboard.press('Minus'); await p.waitForTimeout(400); const slow = await watch(6000); await p.keyboard.press('Space'); await p.waitForTimeout(700); const still = await p.evaluate(() => [__loft.pianoMode.state.sounds.join(), __loft.pianoMode.state.page.lit.map(String).sort().join() === __loft.pianoMode.state.sounds.map(String).sort().join()]); await p.keyboard.press('Space'); const on = await watch(6000);
    check('pages: the same at 40 %, held still on what sounds, and gone on with after a pause', (await state(p)).rate === 0.4 && good(slow) && good(on) && still[1], JSON.stringify({ slow, still, on })); console.log(JSON.stringify({ slow, on }));
    // Page by page through a whole song: each turn begins after the last note on the page and is over before the next.
    for (let i = 0; i < 12; i++) await p.keyboard.press('Equal');
    const turn = await p.evaluate(async () => { const P = __loft.audio.piano, S = __loft.pianoMode; S.take('fur-elise', 'listen'); const D = P.song.data; let part = 0, whole = 0; const t0 = performance.now(); P.seek(8); let was = '', k = []; while (performance.now() - t0 < 15000) { await new Promise(requestAnimationFrame); const o = S.state.page; if (o.turned > 0 && o.turned < 1) part++; if (o.keys.join() !== was) { was = o.keys.join(); k.push(was); } } return { part, k, D: D.notes.length, whole }; });
    check('pages: the leaf is seen turning', turn.part > 5 && turn.k.length >= 2, JSON.stringify(turn));
    check('pages: no page errors', !errs.length, errs.slice(0, 3).join(' | ')); await ctx.close();
  },
  async fit(b) {
    const { ctx, p } = await sit(b, DESK, '');
    for (const [w, h] of SIZES) {
      await p.setViewportSize({ width: w, height: h }); const bad = [];
      for (const to of ['free', 'listen', 'learn']) { if (to === 'free') await p.locator('[data-do="free"]').click(); else await take(p, 'golden-dreams', to); await p.waitForTimeout(500); bad.push(...(await fits(p, false)).map(x => `${to}: ${x}`)); }
      await p.keyboard.press('Enter'); await p.waitForTimeout(700); for (let i = 0; i < 4; i++) { bad.push(...(await fits(p, false)).map(x => `books: ${x}`)); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(650); } await p.keyboard.press('Escape');
      check(`fit, ${w} by ${h}: everything whole and clear of the rest`, !bad.length, [...new Set(bad)].slice(0, 6).join('; '));
    }
    await ctx.close();
  },
  async phone(b) {
    const { ctx, p, errs } = await sit(b, PHONE, '');
    for (const [w, h] of PHONES) {
      await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(400); const bad = [];
      for (const to of ['free', 'listen', 'learn']) { if (to === 'free') await p.locator('[data-do="free"]').tap(); else await take(p, 'golden-dreams', to); await p.waitForTimeout(500); bad.push(...(await fits(p, true)).map(x => `${to}: ${x}`)); if (w === 390 || w === 844) await shot(p, `phone-${w}-${to}`); }
      await p.locator('.ps-song').tap(); await p.waitForTimeout(700); for (let i = 0; i < 4; i++) { bad.push(...(await fits(p, true)).map(x => `books: ${x}`)); if (!i && (w === 390 || w === 844)) await shot(p, `phone-${w}-books`); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(650); } await p.locator('.pn-books .up').tap();
      check(`phone, ${w} by ${h}: everything whole, clear of the rest and a finger's size`, !bad.length, [...new Set(bad)].slice(0, 6).join('; '));
    }
    await p.setViewportSize(PHONE.viewport); await p.waitForTimeout(400); await take(p, 'golden-dreams', 'learn'); await p.waitForTimeout(500);
    const seen = []; for (let i = 0; i < 25; i++) { const s = await state(p); if (s.ended) break; if (s.need.length) { seen.push(await p.evaluate(ms => ms.every(m => { const r = document.querySelector(`.ps-k[data-m="${m}"]`)?.getBoundingClientRect(); return r && r.left >= -0.5 && r.right <= innerWidth + 0.5; }), s.need)); await p.evaluate(ms => { for (const m of ms) { const K = document.querySelector('.ps-keys'), d = document.querySelector(`.ps-k[data-m="${m}"]`), r = d.getBoundingClientRect(), a = { clientX: r.x + r.width / 2, clientY: d.classList.contains('ps-x') ? r.y + 20 : r.bottom - 8, pointerId: 7, bubbles: true }; const was = K.setPointerCapture; K.setPointerCapture = () => {}; K.dispatchEvent(new PointerEvent('pointerdown', a)); K.dispatchEvent(new PointerEvent('pointerup', a)); K.setPointerCapture = was; } }, s.need); } await p.waitForTimeout(120); }
    check('phone: in a lesson the keys slide to where the next note is', seen.length > 5 && seen.every(Boolean), JSON.stringify(seen));
    check('phone: no page errors', !errs.length, errs.slice(0, 3).join(' | ')); await ctx.close();
  },
  async vinyl(b) {
    const { ctx, p, errs } = await sit(b, DESK, 'songs=vinyl');
    await p.keyboard.press('Enter'); const open = await until(p, () => document.querySelector('.pn-songs .sp-vinyl')); await p.waitForTimeout(1500); await shot(p, 'records');
    const at = await p.evaluate(() => ({ title: document.querySelector('.sp-info h3').textContent, up: document.querySelector('.pn-songs .up').textContent, drawn: [...document.querySelectorAll('.sp-item canvas')].every(c => c.width > 0 && c.getContext('2d').getImageData(c.width / 2 | 0, c.height * 0.1 | 0, 1, 1).data[3] > 0) }));
    await p.keyboard.press('ArrowRight'); const next = await p.evaluate(() => document.querySelector('.sp-info h3').textContent); await p.waitForTimeout(700); await p.keyboard.press('KeyE');
    check('vinyl: the records are whole behind their switch, and one plays', open && at.title === 'Golden Dreams' && at.up === 'EscBack' && at.drawn && next === 'Für Elise' && await until(p, () => __loft.audio.piano.song?.id === 'fur-elise'), JSON.stringify({ at, next }));
    check('vinyl: no page errors', !errs.length, errs.slice(0, 3).join(' | ')); await ctx.close();
  },
};
(async () => {
  const b = await launch(pw.chromium, { channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'] });
  for (const [k, run] of Object.entries(RUN)) if (want(k)) await run(b).catch(e => check(`${k}: ran to its end`, false, e.message.split('\n')[0]));
  await b.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error('FAILED', e); process.exit(1); });
