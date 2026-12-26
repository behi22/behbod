// The piano's screen on a computer and a phone: sitting down is free play on all 88 keys, with a recording to hear again;
// the songs are books, opened from there and back; a song played for you shows both hands, and can be moved in, slowed and
// repeated; a lesson waits or keeps time, with the letters in one row or two; standing up fades the song out, or leaves it
// on with a way to stop it anywhere; the three screens, the records (?songs=vinyl), the song book in both its
// layouts (?menu=a|b) and every binding (?books=); everything whole at every size.
//   LOFT_URL=http://127.0.0.1:8957 node test/songs.js [free|books|bound|listen|learn|stand|ways|over|fit|vinyl|phone|all] [picture folder]
const pw = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const { launch } = require('./quiet');
const BASE = process.env.LOFT_URL || 'http://127.0.0.1:8810', ONLY = process.argv[2] || 'all', SHOTS = process.argv[3] || null;
const want = k => ONLY === 'all' || ONLY === k;
const DESK = { viewport: { width: 1280, height: 800 } };
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
const SIZES = [[1440, 900], [1212, 645], [1920, 1080], [1024, 600], [820, 1180]], PHONES = [[390, 844], [360, 640], [320, 568], [844, 390], [667, 375]], OVER = [[1536, 730], [1280, 620], [1920, 950], [1440, 900], [1366, 650], [1024, 600]];
let fails = 0;
const check = (name, ok, detail = '') => { if (!ok) fails++; console.log(`${name}${!ok && detail ? ' ' + detail : ''} ${ok ? 'PASS' : 'FAIL'}`); };
const until = (p, f, arg, ms = 15000) => p.waitForFunction(f, arg, { timeout: ms }).then(() => true, () => false);

async function sit(b, opts, query, sound = true) {
  const ctx = await b.newContext(opts), p = await ctx.newPage(), errs = [];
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
const button = (p, text) => p.locator('.ps button:visible', { hasText: text }).first();
const take = (p, id, to) => p.evaluate(([i, t]) => __loft.pianoMode.take(i, t), [id, to]);
const shot = async (p, name) => { if (SHOTS) await p.screenshot({ path: `${SHOTS}/piano-${name}.png` }); };
// What is off the screen, cut short, too small for a finger or on top of something else.
const fits = (p, finger) => p.evaluate(touch => {
  const R = document.querySelector('.pn-books') || document.querySelector('.ps'), book = R.matches('.pn-books'), bad = [];
  const list = [...R.querySelectorAll(book ? 'h2, .up, .bk-info h3, .bk-info p, .bk-act button, .bk-shelf' : '.ps-song, .ps-modes, .ps-out button, .ps-time, .ps-row button, .ps-loud, .ps-keys, .ps-map')].filter(e => e.getClientRects().length).map(e => [e.className || e.textContent.slice(0, 20), e, e.getBoundingClientRect()]);
  if (!book) { const s = document.getElementById('snd'); list.push(['sound', s, s.getBoundingClientRect()]); }
  const art = R.querySelector('.bk-item.on .bd-cover'); if (art) list.push(['cover', art, art.getBoundingClientRect()]);
  for (const [n, e, r] of list) {
    if (r.left < -0.5 || r.top < -0.5 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5) bad.push(`${n} is off the screen`);
    if (e.matches('button') && e.scrollWidth > e.clientWidth + 1) bad.push(`"${e.textContent}" is cut`);
    if (touch && e.matches('button') && (r.width < 43.5 || r.height < 41.5)) bad.push(`"${e.textContent || e.getAttribute('aria-label')}" is ${Math.round(r.width)} by ${Math.round(r.height)}`);
  }
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) { const [n, a, x] = list[i], [m, c, y] = list[j]; if (a.contains(c) || c.contains(a)) continue; if (x.left < y.right - 1 && y.left < x.right - 1 && x.top < y.bottom - 1 && y.top < x.bottom - 1) bad.push(`${n} is on ${m}`); }
  if (document.documentElement.scrollWidth > innerWidth) bad.push('the page scrolls sideways');
  return [...new Set(bad)];
}, finger);

// The real keys as they lie on the screen: their far edge, the front of the whites down to the wood, both ends, and how tall
// the letters stand; and what is free for them, from the last thing above to the first below.
const lie = p => p.evaluate(() => {
  const { camera } = __loft, root = __piano.lights.root, V = camera.position.constructor, at = (x, y, z) => { const v = root.localToWorld(new V(x, y, z)).project(camera); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; };
  const strip = root.getObjectByName('piano_words'), pic = strip.material.map.image, ink = strip.visible ? pic.getContext('2d').getImageData(0, 92, pic.width, 128).data : [], rows = []; for (let i = 3; i < ink.length; i += 4) if (ink[i] > 128) rows.push(((i >> 2) / pic.width) | 0);
  const down = r => at(0, 0, 0.1002 + (r / 128) * 0.0598)[1];
  const ends = [-0.68, 0.68].flatMap(x => [at(x, 0, 0), at(x, -0.0225, 0.16)]), seen = [...document.querySelectorAll('.ps-top > *, .ps-map, .ps-keys, .ps-foot')].filter(e => e.getClientRects().length).map(e => [e, e.getBoundingClientRect()]);
  const above = seen.filter(([e]) => e.parentNode.matches('.ps-top')), below = seen.filter(([e]) => !e.parentNode.matches('.ps-top'));
  return { far: Math.min(...ends.map(e => e[1])), near: Math.max(...ends.map(e => e[1])), left: Math.min(...ends.map(e => e[0])), right: Math.max(...ends.map(e => e[0])), letter: rows.length ? down(rows.at(-1) + 1) - down(rows[0]) : null, from: Math.max(...above.map(([, r]) => r.bottom)), to: Math.min(...below.map(([, r]) => r.top)), wide: innerWidth };
});

const RUN = {
  async free(b) {
    const { ctx, p, errs } = await sit(b, DESK, 'way=fall');
    const at = await p.evaluate(() => ({ mode: __loft.pianoMode.mode, menu: !!document.querySelector('.pn'), keys: document.querySelectorAll('.ps-k').length, on: document.querySelector('.ps-modes [aria-pressed="true"]').textContent }));
    check('free: sitting down is free play, with no menu in the way and all 88 keys', at.mode === 'free' && !at.menu && at.keys === 88 && at.on === 'Free play', JSON.stringify(at));
    for (const k of ['a', 'd', 'g']) await p.keyboard.down(k);
    await p.waitForTimeout(150); const chord = (await state(p)).lit.sort((x, y) => x - y);
    await p.keyboard.down('Space'); for (const k of ['a', 'd', 'g']) await p.keyboard.up(k);
    await p.waitForTimeout(80); const held = [await p.evaluate(() => __loft.audio.piano.sustain), (await state(p)).foot];
    await p.keyboard.up('Space'); const let_ = await p.evaluate(() => __loft.audio.piano.sustain);
    check('free: three letters are a chord, and Space is the pedal for as long as it is held', chord.join() === '60,64,67' && held.join() === 'true,true' && !let_, JSON.stringify({ chord, held, let_ }));
    for (let i = 0; i < 6; i++) await p.keyboard.press('ArrowLeft');
    await p.keyboard.press('KeyH'); const low = await p.evaluate(() => document.querySelector('.ps-letters output').textContent);
    for (let i = 0; i < 12; i++) await p.keyboard.press('ArrowRight');
    const high = await p.evaluate(() => document.querySelector('.ps-letters output').textContent);
    check('free: the letters reach the lowest key and the highest', /^A0 to/.test(low) && /to C8$/.test(high), `${low}; ${high}`);
    // Soft at the top of a key, loud at its end; sliding along strikes one after another.
    const vel = await p.evaluate(() => { const got = [], P = __loft.audio.piano, on = P.noteOn; P.noteOn = (m, v) => { got.push([m, +v.toFixed(2)]); on(m, v); }; const K = document.querySelector('.ps-keys'), k = document.querySelector('.ps-k[data-m="60"]').getBoundingClientRect(), box = K.getBoundingClientRect(), send = (t, x, y, id = 1) => K.dispatchEvent(new PointerEvent(t, { clientX: x, clientY: y, pointerId: id, button: 0, bubbles: true }));
      const x = k.x + k.width / 2, set = K.setPointerCapture; K.setPointerCapture = () => {}; send('pointerdown', x, box.top + box.height * 0.7); send('pointerup', x, box.top); send('pointerdown', x, box.bottom - 2); for (let i = 1; i < 5; i++) send('pointermove', x + k.width * i, box.bottom - 2); send('pointerup', x, box.bottom); K.setPointerCapture = set; P.noteOn = on; return got; });
    check('free: pressed near its end a key is louder, and sliding along plays each white key', vel[0][0] === 60 && vel[1][0] === 60 && vel[1][1] > vel[0][1] && vel.slice(1).map(v => v[0]).join() === '60,62,64,65,67', JSON.stringify(vel));
    await button(p, 'Record').click(); await p.keyboard.press('KeyA', { delay: 120 }); await p.keyboard.press('KeyG', { delay: 120 }); await p.waitForTimeout(100); await button(p, 'Stop').click();
    const kept = await p.evaluate(() => JSON.parse(localStorage.getItem('loft.piano.mine')).notes.length);
    await button(p, 'Hear yours').click();
    const again = await until(p, () => __loft.audio.piano.song?.id === 'mine' && __loft.pianoMode.state.lit.length > 0);
    await shot(p, 'mine');
    check('free: what I play is recorded, kept in the browser, and played back to me', kept === 2 && again, JSON.stringify({ kept, again }));
    check('free: no page errors', !errs.length, errs.slice(0, 3).join(' | ')); await ctx.close();
  },
  async books(b) {
    const { ctx, p, errs } = await sit(b, DESK, 'way=fall');
    await p.keyboard.press('Enter');
    await until(p, () => document.querySelector('.pn-books')); await p.waitForTimeout(900); await shot(p, 'books');
    const at = await p.evaluate(() => { const R = document.querySelector('.pn-books'), names = [...R.querySelectorAll('.bk-row button')].map(e => e.getAttribute('aria-label')); return { names, parts: R.querySelectorAll('h4').length, title: R.querySelector('h3').textContent, by: R.querySelector('.bk-info p').textContent, persian: /[\u0600-\u06ff]/.test(R.textContent), up: R.querySelector('.up').textContent, over: R.querySelectorAll('.prompt, .pring').length, play: R.querySelector('.bk-main').textContent, key: !!R.querySelector('.bk-main kbd') }; });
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
    // The other way of laying them out: his favorites on a shelf of their own, the arrows going up and down the rows too.
    await p.evaluate(() => { __loft.pianoMode.set({ menu: 'b' }); __loft.pianoMode.songs(); }); await p.waitForTimeout(900); await shot(p, 'books-b');
    const two = await p.evaluate(() => { const T = document.querySelector('.bk-shelf'); return [...T.querySelectorAll('.bk-part')].map(d => [d.querySelector('h4').textContent, [...d.querySelectorAll('button')].map(e => e.getAttribute('aria-label').replace(', a favorite', ''))]); });
    const name = () => p.evaluate(() => document.querySelector('.bk-info h3').textContent), way = []; for (const k of ['ArrowDown', 'ArrowDown', 'ArrowUp', 'ArrowUp', 'ArrowUp']) { await p.keyboard.press(k); way.push(await name()); }
    check('books: favorites first, then the others, each from A to Z', two.length === 2 && two[0].join('|') === 'Closest to my heart|Clair de Lune,Golden Dreams,Idea 10,On the Nature of Daylight' && two[1][0] === 'All the others' && two[1][1].length === 13 && two[1][1][0] === 'Beanie', JSON.stringify(two));
    check('books: up and down go to the row over and under, and stop at the ends', way[0] === two[1][1][1] && way[1] === two[1][1][6] && way[2] === way[0] && way[3] === 'Golden Dreams' && way[4] === 'Golden Dreams', JSON.stringify(way));
    check('books: no page errors', !errs.length, errs.slice(0, 3).join(' | ')); await ctx.close();
  },
  // Every book in every binding (?books=...): each picture in, the chosen one open and its pages out, the rest shut.
  async bound(b) {
    const { ctx, p, errs } = await sit(b, DESK, 'books=cloth');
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
    for (const set of ['cloth', 'leather', 'lacquer']) {
      await p.evaluate(s => { const m = __loft.pianoMode; document.querySelector('.pn-books .up')?.click(); m.set({ books: s }); return m.warm(); }, set); await p.evaluate(() => __loft.pianoMode.songs()); await p.waitForTimeout(1600); await shot(p, `bound-${set}`);
      const at = await look(); check(`bound: ${set}: every book has its pictures, Golden Dreams stands open with its pages out and the others are shut`, at.title === 'Golden Dreams' && !at.blank && at.others === 1 && Math.abs(at.open) > 30 && at.pages > 100 && !at.out.length, JSON.stringify(at));
      if (set === 'cloth') { const l = await lines(); check('bound: cloth: no thread pattern on the small books', Object.values(l).flat().every(v => v < 1.6), JSON.stringify(l)); }
    }
    await p.keyboard.press('ArrowRight'); await p.waitForTimeout(1500); const next = await look();
    check('bound: the arrow shuts it and opens the next one', next.title === 'Hotline Bling' && next.others === 1 && Math.abs(next.open) > 30, JSON.stringify(next));
    for (const menu of ['a', 'b']) {
      await p.evaluate(m => { document.querySelector('.pn-books .up').click(); __loft.pianoMode.set({ menu: m }); __loft.pianoMode.songs(); }, menu); await p.waitForTimeout(900);
      for (const [w, h] of [...SIZES, ...PHONES]) { await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(900); const at = await look(); check(`bound: ${menu}, ${w}x${h}: the open book is whole`, !at.out.length, JSON.stringify(at.out)); }
    }
    check('bound: no page errors', !errs.length, errs.slice(0, 3).join(' | ')); await ctx.close();
  },
  async listen(b) {
    const { ctx, p, errs } = await sit(b, DESK, 'way=fall');
    await p.keyboard.press('Enter'); await until(p, () => document.querySelector('.pn-books')); await p.keyboard.press('Enter');
    const plays = await until(p, () => __loft.audio.piano.playing && document.querySelector('.ps-k.on'));
    // The first bars are the left hand's alone: looked at where both play, for three seconds.
    await p.evaluate(() => __loft.audio.piano.seek(20)); await p.waitForTimeout(300);
    const both = await p.evaluate(async () => { const seen = new Set(), wrong = [], D = __loft.audio.piano.song.data, until = performance.now() + 3000; while (performance.now() < until) { await new Promise(requestAnimationFrame); const t = __loft.audio.piano.song.at, lit = __loft.pianoMode.state.lit; for (const k of document.querySelectorAll('.ps-k.on')) seen.add(getComputedStyle(k).getPropertyValue('--k')); const due = D.notes.filter(n => n.t + 0.06 < t && t < n.t + n.hold - 0.12).map(n => n.midi); for (const m of due) if (!lit.includes(m)) wrong.push([m, +t.toFixed(2)]); } return { hands: seen.size, wrong: wrong.slice(0, 5), title: document.querySelector('.ps-say b').textContent }; });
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
    check('listen: no page errors', !errs.length, errs.slice(0, 3).join(' | ')); await ctx.close();
  },
  async learn(b) {
    const { ctx, p, errs } = await sit(b, DESK, 'way=fall');
    await take(p, 'fur-elise', 'learn'); await p.waitForTimeout(1800);
    const s0 = await state(p), first = await p.evaluate(() => ({ next: [...document.querySelectorAll('.ps-k.next')].map(k => [+k.dataset.m, k.textContent]), said: document.querySelector('.ps-live').textContent }));
    await shot(p, 'learn');
    const letter = { ';': 'Semicolon', "'": 'Quote' }[first.next[0]?.[1]] || `Key${first.next[0]?.[1]}`;
    await p.keyboard.press('KeyZ'.replace('Z', 'M')); const wrong = (await state(p)).step; await p.keyboard.press(letter); await p.waitForTimeout(100); const s1 = await state(p);
    check('learn: it waits with the next key lit and its letter on it; another key does nothing, the right one moves on', first.next.length === 1 && /[A-Z;']/.test(first.next[0][1]) && wrong === s0.step && s1.step === s0.step + 1 && /^E 5.*Right hand, 1 of/.test(first.said), JSON.stringify({ first, s: [s0.step, wrong, s1.step] }));
    await button(p, 'Both hands').click(); await p.waitForTimeout(1500);
    const two = await p.evaluate(() => [__loft.pianoMode.state.octaves.length, document.querySelectorAll('.ps-k span').length]);
    check('learn: for both hands the letters are two rows, one for each', two[0] === 2 && two[1] >= 28, JSON.stringify(two));
    await take(p, 'golden-dreams', 'learn'); await button(p, 'Left hand').click(); await p.waitForTimeout(400);
    await p.evaluate(() => { const r = document.querySelector('.ps-wave input'); r.value = 500; r.dispatchEvent(new Event('input')); }); await p.waitForTimeout(2500);
    const hard = await state(p);
    check('learn: in a hard song what the letters cannot reach is shown and taken by the house', hard.need.length + hard.given.length > 0, JSON.stringify([hard.need, hard.given]));
    await button(p, 'Keeps time').click(); const t0 = await state(p); await p.waitForTimeout(2000); const t1 = await state(p);
    check('learn: keeping time it goes on without me', t1.at > t0.at + 1.2 && t1.step > t0.step, JSON.stringify([t0.at, t1.at]));
    check('learn: no page errors', !errs.length, errs.slice(0, 3).join(' | ')); await ctx.close();
  },
  async stand(b) {
    const { ctx, p, errs } = await sit(b, DESK, 'way=fall');
    check('stand: with nothing playing there is only one way to stand up', await p.evaluate(() => document.querySelector('.ps-leave').hidden));
    await take(p, 'golden-dreams', 'listen'); await until(p, () => __loft.audio.piano.playing); await p.waitForTimeout(700);
    await p.keyboard.press('Escape'); await p.waitForTimeout(500); const fading = await p.evaluate(() => __loft.audio.piano.playing);
    const gone = await until(p, () => !__loft.audio.piano.song, null, 4000);
    check('stand: standing up fades the song out and it stops by itself', fading && gone && !(await p.evaluate(() => document.querySelector('.pc-chip'))));
    const music = await until(p, () => __loft.mode === 'walk' && __loft.audio.piano.idle > 3, null, 9000);
    await p.evaluate(() => __loft.act('piano')); await until(p, () => __loft.mode === 'sit' && document.querySelector('.ps')); await p.waitForTimeout(1600);
    await take(p, 'golden-dreams', 'listen'); await until(p, () => __loft.audio.piano.playing); await p.waitForTimeout(400);
    await button(p, 'Leave it playing').click(); await until(p, () => __loft.mode === 'walk'); await p.waitForTimeout(1500);
    const left = await p.evaluate(() => { const c = document.querySelector('.pc-chip'), r = c?.getBoundingClientRect(); return { on: __loft.audio.piano.playing, says: c?.textContent, in: !!r && r.right <= innerWidth && r.top > document.getElementById('snd').getBoundingClientRect().bottom, sheet: __piano.sheet.state.song }; });
    await shot(p, 'left');
    check('stand: the second choice leaves it playing, and the house says what plays with a Stop', music && left.on && left.says === 'Golden DreamsStop' && left.in && left.sheet === 'golden-dreams', JSON.stringify(left));
    // To the end of a song and into the next, whoever is there to hear it.
    const over = async () => { const was = await p.evaluate(() => { const s = __loft.audio.piano.song; __loft.audio.piano.seek(s.data.duration - 0.6); return s.id; }), quiet = await until(p, () => !__loft.audio.piano.song, null, 9000); return { was, quiet }; };
    const next = async was => ((await until(p, w => __loft.audio.piano.playing && __loft.audio.piano.song.id !== w, was, 6000)) ? p.evaluate(() => ({ id: __loft.audio.piano.song.id, title: __loft.audio.piano.song.data.title, says: document.querySelector('.pc-chip')?.textContent, lit: document.querySelector('.ps') ? __loft.pianoMode.state.song : null })) : null);
    await p.evaluate(() => { const A = __loft.audio, duck = A.duckMusic; window.__house = 0; A.duckMusic = (level, ...rest) => { if (level > 0) window.__house++; return duck(level, ...rest); }; });
    const one = await over(), two = await next(one.was);
    check('stand: left playing, another song follows the last one, and the house says which', one.quiet && two && two.id !== one.was && two.says === `${two.title}Stop`, JSON.stringify({ one, two }));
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
    check('stand: no page errors', !errs.length, errs.slice(0, 3).join(' | ')); await ctx.close();
  },
  async ways(b) {
    for (const way of ['fall', 'pages', 'keys']) {
      const { ctx, p, errs } = await sit(b, DESK, `way=${way}`);
      const ink = () => p.evaluate(w => { if (w === 'keys') return __piano.lights.light.geometry.instanceCount; const c = w === 'fall' ? document.querySelector('.ps-fall') : document.querySelector('.ps-leaf canvas + canvas'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 90) n++; return n; }, way);
      await take(p, 'golden-dreams', 'listen'); await until(p, () => __loft.audio.piano.playing); await p.waitForTimeout(3000);
      let most = 0; for (let i = 0; i < 10; i++) { most = Math.max(most, await ink()); await p.waitForTimeout(150); }
      check(`ways, ${way}: the song's notes are drawn`, most > (way === 'keys' ? 4 : 20), String(most));
      if (way === 'keys') { const still = await until(p, () => document.querySelector('.ps').classList.contains('quiet'), null, 9000); await p.mouse.move(400, 300); await p.mouse.move(420, 310); check('ways, keys: listening, the buttons step aside, and come back when the mouse moves', still && await until(p, () => !document.querySelector('.ps').classList.contains('quiet'), null, 1500)); }
      await shot(p, `way-${way}`);
      check(`ways, ${way}: no page errors`, !errs.length, errs.slice(0, 3).join(' | ')); await ctx.close();
    }
  },
  async over(b) {
    const whole = at => at.far >= at.from && at.near <= at.to - 4 && at.left >= 0 && at.right <= at.wide, say = at => JSON.stringify(at, (k, v) => (typeof v === 'number' ? Math.round(v) : v));
    for (const [kind, opts, sizes] of [['desk', { viewport: { width: 1536, height: 730 } }, OVER], ['phone', { ...PHONE, viewport: { width: 844, height: 390 } }, PHONES.filter(([w, h]) => w > h)]]) {
      const { ctx, p, errs } = await sit(b, opts, 'way=keys');
      for (const [w, h] of sizes) {
        await p.setViewportSize({ width: w, height: h }); const bad = [];
        for (const to of ['free', 'listen', 'learn']) {
          if (to === 'free') await p.locator('[data-do="free"]').click(); else await take(p, 'golden-dreams', to);
          await p.waitForTimeout(1500); const at = await lie(p); if (!whole(at) || (kind === 'desk' && to !== 'listen' && !(at.letter >= 9))) bad.push(`${to} ${say(at)}`);
          if (w === 1536 || w === 1280 || w === 844) await shot(p, `over-${w}-${to}`);
          // With every button out as well.
          if (kind === 'desk' && await p.locator('.ps-more').isVisible()) { await p.locator('.ps-more').click(); await p.waitForTimeout(1500); const all = await lie(p); if (!whole(all)) bad.push(`${to}, all buttons ${say(all)}`); await p.locator('.ps-more').click(); }
        }
        check(`over, ${kind} ${w} by ${h}: the real keys and their letters are whole above the buttons`, !bad.length, bad.join('; '));
      }
      if (kind === 'desk') {
        await p.setViewportSize({ width: 1536, height: 730 }); await p.locator('[data-do="free"]').click(); await p.waitForTimeout(1500);
        const steps = await p.evaluate(async () => { const { camera } = __loft, V = camera.position.constructor, y = () => (1 - __piano.lights.root.localToWorld(new V(0, 0, 0.16)).project(camera).y) / 2 * innerHeight, ys = [y()]; __loft.pianoMode.take('golden-dreams', 'learn'); const t = performance.now(); while (performance.now() - t < 1600) { await new Promise(requestAnimationFrame); ys.push(y()); } return ys; });
        const all = Math.abs(steps.at(-1) - steps[0]), most = Math.max(...steps.slice(1).map((y, i) => Math.abs(y - steps[i])));
        check('over: from free play to a lesson the picture glides up, it does not jump', all > 10 && most < all * 0.35, JSON.stringify([all, most, steps.length]));
      }
      check(`over, ${kind}: no page errors`, !errs.length, errs.slice(0, 3).join(' | ')); await ctx.close();
    }
  },
  async fit(b) {
    const { ctx, p } = await sit(b, DESK, 'way=fall');
    for (const [w, h] of SIZES) {
      await p.setViewportSize({ width: w, height: h }); const bad = [];
      for (const to of ['free', 'listen', 'learn']) { if (to === 'free') await p.locator('[data-do="free"]').click(); else await take(p, 'golden-dreams', to); await p.waitForTimeout(500); bad.push(...(await fits(p, false)).map(x => `${to}: ${x}`)); }
      for (const menu of ['a', 'b']) { await p.evaluate(m => __loft.pianoMode.set({ menu: m }), menu); await p.keyboard.press('Enter'); await p.waitForTimeout(700); for (let i = 0; i < 4; i++) { bad.push(...(await fits(p, false)).map(x => `books, ${menu}: ${x}`)); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(650); } await p.keyboard.press('Escape'); }
      check(`fit, ${w} by ${h}: everything whole and clear of the rest`, !bad.length, [...new Set(bad)].slice(0, 6).join('; '));
    }
    await ctx.close();
  },
  async phone(b) {
    const { ctx, p, errs } = await sit(b, PHONE, 'way=fall');
    for (const [w, h] of PHONES) {
      await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(400); const bad = [];
      for (const to of ['free', 'listen', 'learn']) { if (to === 'free') await p.locator('[data-do="free"]').tap(); else await take(p, 'golden-dreams', to); await p.waitForTimeout(500); bad.push(...(await fits(p, true)).map(x => `${to}: ${x}`)); if (w === 390 || w === 844) await shot(p, `phone-${w}-${to}`); }
      for (const menu of ['a', 'b']) { await p.evaluate(m => __loft.pianoMode.set({ menu: m }), menu); await p.locator('.ps-song').tap(); await p.waitForTimeout(700); for (let i = 0; i < 4; i++) { bad.push(...(await fits(p, true)).map(x => `books, ${menu}: ${x}`)); if (!i && (w === 390 || w === 844)) await shot(p, `phone-${w}-books-${menu}`); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(650); } await p.locator('.pn-books .up').tap(); }
      check(`phone, ${w} by ${h}: everything whole, clear of the rest and a finger's size`, !bad.length, [...new Set(bad)].slice(0, 6).join('; '));
    }
    await p.setViewportSize(PHONE.viewport); await p.waitForTimeout(400); await take(p, 'golden-dreams', 'learn'); await p.waitForTimeout(500);
    const seen = []; for (let i = 0; i < 25; i++) { const s = await state(p); if (s.ended) break; if (s.need.length) { seen.push(await p.evaluate(ms => ms.every(m => { const r = document.querySelector(`.ps-k[data-m="${m}"]`)?.getBoundingClientRect(); return r && r.left >= -0.5 && r.right <= innerWidth + 0.5; }), s.need)); await p.evaluate(ms => { for (const m of ms) { const K = document.querySelector('.ps-keys'), d = document.querySelector(`.ps-k[data-m="${m}"]`), r = d.getBoundingClientRect(), a = { clientX: r.x + r.width / 2, clientY: d.classList.contains('ps-x') ? r.y + 20 : r.bottom - 8, pointerId: 7, bubbles: true }; const was = K.setPointerCapture; K.setPointerCapture = () => {}; K.dispatchEvent(new PointerEvent('pointerdown', a)); K.dispatchEvent(new PointerEvent('pointerup', a)); K.setPointerCapture = was; } }, s.need); } await p.waitForTimeout(120); }
    check('phone: in a lesson the keys slide to where the next note is', seen.length > 5 && seen.every(Boolean), JSON.stringify(seen));
    check('phone: no page errors', !errs.length, errs.slice(0, 3).join(' | ')); await ctx.close();
  },
  async vinyl(b) {
    const { ctx, p, errs } = await sit(b, DESK, 'way=fall&songs=vinyl');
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
