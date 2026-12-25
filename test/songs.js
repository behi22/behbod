// Picking a song at the piano, in its two looks (?songs=vinyl and ?songs=sheet), on a computer and a phone: the panel's
// way in; every song reached by the arrows, a dot, a side one, a drag or swipe and a wheel; the ring on the chosen one
// with its E just over it, and the couch's round Esc button as the way back to the piano; everything whole, on the screen
// and clear of everything else at every size; played for you and played by you; a visitor without ?songs sees today's row.
//   LOFT_URL=http://127.0.0.1:8957 node test/songs.js [picture folder]     (SONGS_ONLY=vinyl or sheet runs one)
const pw = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const { launch } = require('./quiet');
const BASE = process.env.LOFT_URL || 'http://127.0.0.1:8810', SHOTS = process.argv[2] || null;
const DESK = { viewport: { width: 1280, height: 800 } };
const PHONE = { viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
const SIZES = [[1212, 645], [1920, 1080], [1024, 600], [820, 1180]], PHONES = [[390, 844], [360, 640], [320, 568], [844, 390], [667, 375]];
let fails = 0;
const check = (name, ok, detail = '') => { if (!ok) fails++; console.log(`${name}${!ok && detail ? ' ' + detail : ''} ${ok ? 'PASS' : 'FAIL'}`); };
const until = (p, f, arg, ms = 15000) => p.waitForFunction(f, arg, { timeout: ms }).then(() => true, () => false);

async function sit(b, opts, query, sound = false) {
  const ctx = await b.newContext(opts), p = await ctx.newPage(), errs = [];
  p.on('pageerror', e => errs.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/favicon|youtube|open-meteo/.test(m.text() + (m.location()?.url || ''))) errs.push(m.text().slice(0, 160)); });
  await p.goto(`${BASE}/?q=low&auto&matchday=off${query}`);
  await p.waitForFunction(() => window.__loft && __loft.renderer.info.render.calls > 0, null, { timeout: 120000 });
  if (sound) await p.click('#snd');
  await p.evaluate(() => __loft.pos.set(16, 0.05, -8.9));
  await p.waitForTimeout(400);
  await p.evaluate(() => __loft.act('piano'));
  await p.waitForFunction(() => __loft.mode === 'sit' && document.querySelector('.pm-keys'), null, { timeout: 15000 });
  await p.waitForTimeout(1800);
  return { ctx, p, errs };
}
const chosen = p => p.evaluate(() => { const r = document.querySelector('.pn-songs'); return r && { title: r.querySelector('h3 span').textContent, dot: [...r.querySelectorAll('.sp-dot')].findIndex(d => d.getAttribute('aria-current') === 'true'), on: r.querySelectorAll('.sp-item.on').length }; });
// Everything in the view, measured once it is at rest: what is off the screen, cut short, or on top of something else.
const fits = p => p.evaluate(() => {
  const R = document.querySelector('.pn-songs'), box = e => e.getBoundingClientRect(), seen = e => e.getClientRects().length > 0, bad = [];
  const words = e => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect(); };
  const rows = e => { const r = document.createRange(); r.selectNodeContents(e.lastChild); return r.getClientRects().length; };
  const on = R.querySelector('.sp-item.on'), parts = { title: words(R.querySelector('h2').firstChild.parentNode), name: box(R.querySelector('h3')), by: box(R.querySelector('.sp-info p')), act: box(R.querySelector('.sp-act')), nav: box(R.querySelector('.sp-nav')), back: box(R.querySelector('.up')) };
  parts.art = [...on.querySelectorAll('.sp-sleeve, .sp-disc, .sp-page')].map(box).reduce((a, r) => ({ left: Math.min(a.left, r.left), top: Math.min(a.top, r.top), right: Math.max(a.right, r.right), bottom: Math.max(a.bottom, r.bottom) }));
  const mark = R.querySelector('.sp .prompt');
  if (seen(mark)) parts.mark = box(mark);
  for (const [k, r] of Object.entries(parts)) if (r.left < -0.5 || r.top < -0.5 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5) bad.push(`${k} is off the screen`);
  const names = Object.keys(parts);
  for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length; j++) { const a = parts[names[i]], c = parts[names[j]]; if (a.left < c.right - 1 && c.left < a.right - 1 && a.top < c.bottom - 1 && c.top < a.bottom - 1) bad.push(`${names[i]} is on ${names[j]}`); }
  for (const e of R.querySelectorAll('.sp-act button, .up, h3 > span, .sp-info p span')) { if (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline') bad.push(`"${e.textContent}" is cut`); if (rows(e) > 1) bad.push(`"${e.textContent}" breaks over two lines`); }
  const B = R.querySelector('.pn-box');
  if (B.scrollHeight > B.clientHeight + 1 || B.scrollWidth > B.clientWidth + 1) bad.push('the view scrolls');
  return { bad, art: Math.round(parts.art.bottom - parts.art.top) };
});
const pictured = p => until(p, () => { const c = [...document.querySelectorAll('.pn-songs .sp-item canvas')]; return c.length && c.every(k => k.width > 0 && k.width !== 300 && k.getContext('2d').getImageData(k.width >> 1, k.height >> 1, 1, 1).data[3] > 0); });

async function look(b, kind) {
  // ---------- on a computer ----------
  {
    const { ctx, p, errs } = await sit(b, DESK, `&songs=${kind}`, true);
    const row = await p.evaluate(() => ({ text: document.querySelector('.pm-choose')?.textContent, old: document.querySelectorAll('.pm-song').length, now: document.querySelector('.pm-now').hidden }));
    check(`${kind}: the panel has one way to the songs, and says nothing plays`, row.text === 'EnterChoose a song' && !row.old && row.now, JSON.stringify(row));
    await p.keyboard.press('Enter');
    check(`${kind}: Enter opens it, on my own Golden Dreams`, (await until(p, () => document.querySelector('.pn-songs'))) && (await chosen(p)).title === 'Golden Dreams');
    check(`${kind}: every picture is painted`, await pictured(p));
    await p.waitForTimeout(800);
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/songs-${kind}-desk.png` });
    const mark = await p.evaluate(k => {
      const q = document.querySelector('.sp .prompt').getBoundingClientRect(), o = document.querySelector('.sp .pring').getBoundingClientRect(), t = document.querySelector(k === 'vinyl' ? '.sp-item.on .sp-disc' : '.sp-item.on .sp-page').getBoundingClientRect();
      const up = document.querySelector('.pn-songs .up'), u = up.getBoundingClientRect(), H = document.getElementById('up'), was = H.className;
      H.className = 'up on'; const h = H.getBoundingClientRect(), cs = getComputedStyle(H), us = getComputedStyle(up), same = ['height', 'borderRadius', 'fontSize', 'fontWeight', 'color', 'backgroundColor', 'borderTopColor', 'bottom'].filter(n => cs[n] !== us[n]); H.className = was;
      return { x: o.x + 6 - (t.x + t.width / 2), y: o.y + 6 - t.y, over: o.y - q.bottom, mid: q.x + q.width / 2 - o.x - 6, key: document.querySelector('.sp .prompt b').textContent, says: up.textContent, same, at: [u.y - h.y, u.x + u.width / 2 - innerWidth / 2] };
    }, kind);
    check(`${kind}: the ring is on the top edge of the chosen one, the E just over it`, Math.abs(mark.x) < 2 && Math.abs(mark.y) < 2 && mark.over > 0 && mark.over < 40 && Math.abs(mark.mid) < 1 && mark.key === 'E', JSON.stringify(mark));
    check(`${kind}: the way back is the couch's round button, in its place`, mark.says === 'EscBack' && !mark.same.length && mark.at.every(v => Math.abs(v) < 1), JSON.stringify(mark));
    // Every way round.
    const walk = [];
    for (let i = 0; i < 4; i++) { await p.keyboard.press('ArrowRight'); walk.push((await chosen(p)).title); }
    check(`${kind}: the arrow keys go round all four and home again`, new Set(walk).size === 4 && walk[3] === 'Golden Dreams', walk.join(', '));
    await p.locator('.sp-dot').nth(1).click();
    const dot = await chosen(p);
    await p.waitForTimeout(800);
    await p.locator('.sp-arrow').last().click();
    const next = await chosen(p);
    await p.waitForTimeout(800);
    const side = await p.evaluate(() => { const r = [...document.querySelectorAll('.sp-item')].find(i => i.at === -1).getBoundingClientRect(); return [r.x + r.width * 0.3, r.y + r.height / 2]; });
    await p.mouse.click(...side);
    const back = await chosen(p);
    await p.waitForTimeout(800);
    const st = await p.locator('.sp-stage').boundingBox(), cx = st.x + st.width / 2, cy = st.y + st.height / 2;
    await p.mouse.move(cx, cy); await p.mouse.down(); await p.mouse.move(cx - 30, cy); await p.mouse.move(cx - 70, cy, { steps: 4 }); await p.mouse.up();
    const drag = await chosen(p);
    await p.waitForTimeout(400);
    await p.mouse.wheel(0, -60);
    await p.waitForTimeout(100);
    const wheel = await chosen(p);
    check(`${kind}: a dot, the round arrow, one at the side, a drag and the wheel each go to a song`, [dot.dot, next.dot, back.dot, drag.dot, wheel.dot].join() === '1,2,1,2,1' && wheel.on === 1, [dot.dot, next.dot, back.dot, drag.dot, wheel.dot].join());
    // Tab goes round its own controls; Esc is back to the piano, still seated, and it opens where you left it.
    const tabs = [];
    for (let i = 0; i < 9; i++) { await p.keyboard.press('Tab'); tabs.push(await p.evaluate(() => { const a = document.activeElement; return a.closest('.pn-songs') ? a.textContent || a.getAttribute('aria-label') : 'outside'; })); }
    check(`${kind}: Tab goes round the view's own buttons`, tabs[0] === 'Play it for me' && tabs[1] === 'Play it myself' && tabs[8] === 'EscBack' && !tabs.includes('outside'), tabs.join(', '));
    await p.keyboard.press('Escape');
    const seated = await p.evaluate(() => !document.querySelector('.pn') && __loft.mode === 'sit' && !!document.querySelector('.pm'));
    await p.click('.pm-choose');
    const kept = await chosen(p);
    check(`${kind}: Esc goes back to the piano, still seated, and it opens again where I left it`, seated && kept.dot === 1, JSON.stringify({ seated, kept }));
    for (const [w, h] of SIZES) {
      await p.setViewportSize({ width: w, height: h });
      const seen = [], tall = new Set();
      for (let i = 0; i < 4; i++) { await p.keyboard.press('ArrowRight'); await p.waitForTimeout(750); const f = await fits(p); tall.add(f.art); seen.push(...f.bad); }
      check(`${kind}: ${w} by ${h}: every song whole and clear of the rest, its picture one size`, !seen.length && tall.size === 1, [...new Set(seen), [...tall].join()].join('; '));
    }
    await p.setViewportSize(DESK.viewport);
    // Played for you: E, the panel takes over, the keys light, its record turns, the time moves.
    await p.keyboard.press('KeyE');
    const plays = await until(p, () => __loft.audio.piano.playing && document.querySelector('.pm-keys .on, .pm-keys .duet'));
    await p.waitForTimeout(2200);
    const on = await p.evaluate(() => ({ open: !!document.querySelector('.pn'), hidden: document.querySelector('.pm-now').hidden, name: document.querySelector('.pm-name b').textContent, time: document.querySelector('.pm-name span').textContent, turning: !!document.querySelector('.pm-pic .turning'), page: !!document.querySelector('.pm-pic .sp-page'), id: __loft.audio.piano.song.id }));
    check(`${kind}: E has it played for me, and the panel shows it`, plays && !on.open && !on.hidden && on.name === 'Für Elise' && on.id === 'fur-elise' && /^0:0[1-9] \/ \d:\d\d$/.test(on.time) && (kind === 'vinyl' ? on.turning : on.page), JSON.stringify({ plays, ...on }));
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/songs-${kind}-playing.png` });
    // Played by me: the song stops, the first gold key waits, and each right key moves it on.
    await p.keyboard.press('Enter');
    await p.locator('.sp-act button', { hasText: 'Play it myself' }).click();
    const first = await p.evaluate(() => ({ playing: __loft.audio.piano.playing, gold: document.querySelectorAll('.pm-keys .next').length, says: document.querySelector('.pm .grow').textContent, count: document.querySelector('.pm-name span').textContent }));
    const box = await p.locator('.pm .next').first().boundingBox();
    await p.mouse.click(box.x + box.width / 2, box.y + box.height - 8);
    await p.waitForTimeout(400);
    const second = await p.evaluate(() => document.querySelector('.pm-name span').textContent);
    check(`${kind}: play it myself stops the song and waits on the gold key`, !first.playing && first.gold === 1 && /Fur Elise: 1 of/.test(first.says) && /^1 of/.test(first.count) && /^2 of/.test(second), JSON.stringify({ ...first, second }));
    await p.click('.pm button:has-text("Stop")');
    check(`${kind}: Stop clears it`, await until(p, () => document.querySelector('.pm-now').hidden && !document.querySelector('.pm-keys .next')));
    // The letters are the piano's again, and Esc stands up.
    await p.keyboard.press('Escape');
    check(`${kind}: Esc at the piano stands up as before`, await until(p, () => !document.querySelector('.pm') && __loft.mode === 'walk'));
    check(`${kind}: no page errors on a computer`, !errs.length, errs.slice(0, 3).join(' | '));
    await ctx.close();
  }
  // ---------- on a phone ----------
  {
    const { ctx, p, errs } = await sit(b, PHONE, `&songs=${kind}`, true);
    await p.tap('.pm-choose');
    await pictured(p); await p.waitForTimeout(700);
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/songs-${kind}-phone.png` });
    const st = await p.locator('.sp-stage').boundingBox(), y = st.y + st.height / 2, cdp = await ctx.newCDPSession(p), touch = (type, x) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    await touch('touchStart', 300);
    for (const x of [280, 260, 240, 225]) { await touch('touchMove', x); await p.waitForTimeout(30); }
    await touch('touchEnd');
    await p.waitForTimeout(500);
    const swiped = await chosen(p);
    check(`${kind}, phone: a swipe goes to the next song`, swiped.dot === 0, JSON.stringify(swiped));
    const keys = await p.evaluate(() => ({ ring: document.querySelector('.sp .pring').getClientRects().length, back: document.querySelector('.pn-songs .up').innerText, small: [...document.querySelectorAll('.pn-songs button')].filter(k => k.getClientRects().length && k.getBoundingClientRect().height < 38).length }));
    check(`${kind}, phone: no keys are named, Back is there, and every button is a finger's size`, !keys.ring && keys.back === 'Back' && !keys.small, JSON.stringify(keys));
    for (const [w, h] of PHONES) {
      await p.setViewportSize({ width: w, height: h });
      const seen = [], tall = new Set();
      for (let i = 0; i < 4; i++) { await p.keyboard.press('ArrowRight'); await p.waitForTimeout(750); const f = await fits(p); tall.add(f.art); seen.push(...f.bad); }
      check(`${kind}, phone ${w} by ${h}: every song whole and clear of the rest, its picture one size (${[...tall].join()} px)`, !seen.length && tall.size === 1 && Math.min(...tall) > 100, [...new Set(seen)].join('; '));
      if (SHOTS && w === 844) await p.screenshot({ path: `${SHOTS}/songs-${kind}-sideways.png` });
    }
    await p.setViewportSize(PHONE.viewport);
    await p.waitForTimeout(300);
    await p.tap('.sp-act button >> nth=0');
    check(`${kind}, phone: play it for me plays it`, await until(p, () => !document.querySelector('.pn') && __loft.audio.piano.playing && document.querySelector('.pm-keys .on, .pm-keys .duet')));
    await p.waitForTimeout(600);
    const panel = await p.evaluate(() => { const r = document.querySelector('.pm').getBoundingClientRect(), n = document.querySelector('.pm-now').getBoundingClientRect(), t = document.querySelector('.pm-name'); return { in: r.left >= 0 && r.right <= innerWidth && n.right <= r.right, cut: t.scrollWidth > t.clientWidth + 1, wide: document.documentElement.scrollWidth <= innerWidth }; });
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/songs-${kind}-phone-playing.png` });
    check(`${kind}, phone: the panel holds the song with nothing cut`, panel.in && !panel.cut && panel.wide, JSON.stringify(panel));
    check(`${kind}: no page errors on a phone`, !errs.length, errs.slice(0, 3).join(' | '));
    await ctx.close();
  }
}
(async () => {
  const b = await launch(pw.chromium, { channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'] });
  for (const kind of ['vinyl', 'sheet']) if (!process.env.SONGS_ONLY || process.env.SONGS_ONLY === kind) await look(b, kind);
  if (!process.env.SONGS_ONLY) {
    const { ctx, p } = await sit(b, DESK, '&songs=constructor');
    const today = await p.evaluate(() => ({ songs: document.querySelectorAll('.pm-song').length, rows: document.querySelectorAll('.pm-row').length, choose: !!document.querySelector('.pm-choose') }));
    check('without one of the two looks the panel is today\'s', today.songs === 4 && today.rows === 3 && !today.choose, JSON.stringify(today));
    await ctx.close();
  }
  await b.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error('FAILED', e); process.exit(1); });
