// The Shahnameh storybook. First alone on an empty page: every size of screen, all 92 parts and the ends, nothing cut,
// spilled or touching, the change from one page to the next at every moment of it, the buttons and the keys, every way
// out of the list of parts, the scroll and the swipe, reduced motion, the reading face missing.
// Then in the house: BH-22 offers a story once at every lounge seat and Stand never leaves the screen; it reads on
// where we stopped; on a bad line it is asked for ever more slowly and never opens over something else; the library's
// chair opens the shelf and gets me up again; the room holds still under it; the one achievement, for all fourteen,
// comes once it is shut.
//   LOFT_URL=http://127.0.0.1:8886 [BROWSER=firefox|webkit] node test/storybook.js [outdir] [only: layout,heads,turns,rush,keys,list,small,touch,calm,face,late,fire,line,chair,phone,all14] [sizes, for layout, heads, turns, list and small]
const fs = require('fs'), path = require('path');
const pw = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const { launch } = require('./quiet');
const BASE = process.env.LOFT_URL || 'http://127.0.0.1:8810', WHICH = process.env.BROWSER || 'chromium';
const SHOTS = process.argv[2] || null, ONLY = process.argv[3] ? process.argv[3].split(',') : null, AT = process.argv[4]?.split(',');
const want = part => !ONLY || ONLY.includes(part);
const OUTSIDE = /youtube|google|gstatic|ytimg|ggpht|doubleclick|open-meteo/;
const HOUSE = fs.readFileSync(path.join(__dirname, '../web/index.html'), 'utf8'), FONTS = HOUSE.match(/<link[^>]+fonts\.googleapis\.com\/css2[^>]+>/)[0], STYLE = HOUSE.match(/<style>[\s\S]*?<\/style>/)[0];
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });

let fails = 0;
const check = (name, ok, detail = '') => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` (${detail})` : ''}`); };
const until = (p, f, arg, ms = 20000) => p.waitForFunction(f, arg, { timeout: ms }).then(() => true, () => false);
const shot = async (p, name) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, `${name}.png`) }); };
function watch(p) {
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  p.on('response', r => { if (r.status() >= 400 && !OUTSIDE.test(r.url())) errs.push(`${r.status()} ${r.url().slice(0, 140)}`); });
  p.on('console', m => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text()) && !OUTSIDE.test(m.location()?.url || '')) errs.push(m.text().slice(0, 200)); });
  return errs;
}
const noErrors = (name, errs) => check(`${name}: no error`, errs.length === 0, errs.slice(0, 3).join(' | '));
const phone = (width, height) => ({ viewport: { width, height }, deviceScaleFactor: 2, isMobile: WHICH !== 'firefox', hasTouch: true });
const screen = (width, height) => ({ viewport: { width, height } });
const SIZES = { '390x844': phone(390, 844), '360x640': phone(360, 640), '360x560': phone(360, 560), '375x553': phone(375, 553), '568x320': phone(568, 320), '667x331': phone(667, 331), '844x390': phone(844, 390), '667x375': phone(667, 375), '820x1180': phone(820, 1180), '1280x720': screen(1280, 720), '1440x900': screen(1440, 900), '1920x1080': screen(1920, 1080), '2560x1440': screen(2560, 1440) };
// And what a browser's own bars leave of a computer's screen: wide and low.
for (const s of ['1920x855', '1920x950', '1536x730', '1440x700', '1366x650', '2560x1200']) SIZES[s] = screen(...s.split('x').map(Number));

// ---------- the storybook on a page of its own, under the house's own styles ----------
const PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">${FONTS}${STYLE}</head><body><script type="module">
import { makeStorybook } from '/src/storybook.js';
const q = new URLSearchParams(location.search), m = new Map(q.get('shelf') ? [['home.story', q.get('shelf')]] : []);
window.log = []; window.saved = () => JSON.parse(m.get('home.story') || 'null');
window.book = makeStorybook({ store: { get: k => m.get(k) ?? null, set: (k, v) => m.set(k, v) }, onOpen: f => log.push('open ' + f), onClose: f => log.push('close ' + f), onAll: () => log.push('all') });
book.open(q.get('way'));
</script></body></html>`;
// A picture that `routes` holds back holds back the page's load event too.
async function alone(b, opts, way, shelf = null, routes = null) {
  const ctx = await b.newContext(opts), p = await ctx.newPage(), errs = watch(p);
  await p.route('**/storybook-alone*', r => r.fulfill({ contentType: 'text/html', body: PAGE }));
  if (routes) await routes(p);
  await p.goto(`${BASE}/storybook-alone?way=${way}${shelf ? `&shelf=${encodeURIComponent(JSON.stringify(shelf))}` : ''}`, { waitUntil: routes ? 'domcontentloaded' : 'load' });
  await p.waitForFunction(() => window.book?.isOpen, null, { timeout: 30000 });
  return { ctx, p, errs };
}
const at = p => p.evaluate(() => JSON.stringify([book.at?.kind, book.at?.id, book.at?.part ?? '']));
const hints = p => p.evaluate(() => document.querySelector('.sbk-keys')?.innerText.replace(/\s+/g, ' ').trim() ?? 'the book is shut');
// Nothing of the book moves any more but the painting's own drift.
const stands = p => until(p, () => document.querySelector('.sbk.in') && !document.querySelector('.sbk .gone') && document.fonts.status === 'loaded' && !document.getAnimations().some(a => a.playState === 'running' && a.effect.getTiming().iterations !== Infinity && a.effect.target?.closest('.sbk')), null, 15000);
const text = p => p.evaluate(() => document.querySelector('.sbk')?.innerText.replace(/\s+/g, ' ') ?? '');

// What is wrong with the screen as it stands. The ink of every line of words is measured from its own letters, so the
// tall Persian script is held to its real height, not its line's.
const faults = p => p.evaluate(() => {
  const out = [], root = document.querySelector('.sbk'), W = innerWidth, H = innerHeight, g = document.createElement('canvas').getContext('2d'), tall = root.classList.contains('tall'), shelf = !!root.querySelector('.sbk-shelf');
  const seen = e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && !e.closest('.gone, .sbk-parts:not(.on), .sbk-tip'); };
  const says = e => e.getAttribute('aria-label') || e.textContent.slice(0, 30);
  const foot = (e, end) => { const m = document.createElement('span'); m.style.cssText = 'display:inline-block;width:0;height:0'; if (end) e.append(m); else e.prepend(m); const y = m.getBoundingClientRect().bottom; m.remove(); return y; };
  const ink = e => {
    const s = getComputedStyle(e), r = e.getBoundingClientRect();
    g.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`; g.direction = s.direction;
    const m = g.measureText(s.textTransform === 'uppercase' ? e.textContent.toUpperCase() : e.textContent);
    return { says: says(e), l: r.left, r: r.right, t: foot(e, false) - m.actualBoundingBoxAscent, b: foot(e, true) + m.actualBoundingBoxDescent };
  };
  const words = [...root.querySelectorAll('.sbk-main .fa, .sbk-main h2, .sbk-main h3, .sbk-main p, .sbk-main .by, .sbk-head > span:not(.fa, :has(small)), .sbk-head small')].filter(seen).map(ink).sort((a, b) => a.t - b.t);
  words.forEach((a, i) => words.slice(i + 1).forEach(b => { if (a.r > b.l + 1 && b.r > a.l + 1 && b.t < a.b + 2) out.push(`"${a.says}" touches "${b.says}" by ${(a.b - b.t).toFixed(1)}`); }));
  const edge = tall ? W + 0.5 : root.querySelector('.sbk-main').getBoundingClientRect().right + 1;
  for (const w of words) if (w.l < 0 || w.r > edge) out.push(`"${w.says}" runs off ${tall ? 'the screen' : 'its side, over the painting'}`);
  const line = root.querySelector('.sbk-line'), s = root.querySelector(tall ? '.sbk-main' : '.sbk-words');
  if (line && !tall && s.getBoundingClientRect().bottom > line.getBoundingClientRect().top + 8) out.push('the words run into the line');
  for (const e of root.querySelectorAll('h2, h3, p, b, button, .at')) if (seen(e) && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline') out.push(`"${says(e)}" is wider than its box`);
  const buttons = [...root.querySelectorAll('button')].filter(e => seen(e) && !e.closest('.sbk-line'));
  for (const e of buttons) if (!e.querySelector('.sbk-pic4')) {
    const range = document.createRange(); range.selectNodeContents(e);
    const r = e.getBoundingClientRect(), c = range.getBoundingClientRect();
    if (c.left < r.left - 0.5 || c.right > r.right + 0.5 || c.top < r.top - 0.5 || c.bottom > r.bottom + 0.5) out.push(`"${says(e)}" stands outside its button, ${c.width.toFixed(0)} by ${c.height.toFixed(0)} in ${r.width.toFixed(0)} by ${r.height.toFixed(0)}`);
  }
  if (matchMedia('(pointer: coarse)').matches || W < 500) for (const e of buttons) { const r = e.getBoundingClientRect(); if (r.width < 43.5 || r.height < 43.5) out.push(`${says(e)} is only ${r.width.toFixed(0)} by ${r.height.toFixed(0)}`); }
  // One family on a computer: the row's buttons all one height, the rest of them all the other.
  if (!matchMedia('(pointer: coarse)').matches) {
    const high = sel => [...new Set([...root.querySelectorAll(sel)].filter(seen).map(e => Math.round(e.getBoundingClientRect().height)))];
    const big = high('.sbk-row button'), small = high('.sbk-x, .sbk-go, .sbk-do .also, .sbk-shelf .rb');
    if (big.length > 1 || small.length > 1 || Math.min(...big) < 56 || Math.min(...small) < 48) out.push(`the controls are ${big} and ${small} tall`);
  }
  // The buttons that do not scroll: whole on the screen, none over another.
  const fixed = buttons.filter(e => !e.closest('.list, .sbk-main')).map(e => ({ says: says(e), r: e.getBoundingClientRect() }));
  for (const { says: name, r } of fixed) if (r.left < 0 || r.top < 0 || r.right > W + 0.5 || r.bottom > H + 0.5) out.push(`${name} is off the screen`);
  fixed.forEach((a, i) => fixed.slice(i + 1).forEach(b => { if (Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left) > 1 && Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top) > 1) out.push(`${a.says} is over ${b.says}`); }));
  const over = s.scrollHeight - s.clientHeight > 12, more = root.querySelector('.sbk-more').classList.contains('on');
  if (over !== more && !(shelf && tall)) out.push((over ? 'the words go on and nothing says so' : 'it says there is more and there is none') + ` (${s.scrollHeight} in ${s.clientHeight})`);
  if (s.scrollTop > 0) out.push('it does not start at the top');
  if (shelf && !tall && over) out.push('the story on the shelf does not fit');
  if (/public domain|museum|wikimedia|\bmin\b|minutes? read|\d+ of 14/i.test(root.innerText)) out.push('it shows a credit, a length or a count');
  return out;
});

// The rules of the house's styles, and of its other panels, that reach into the storybook: a name they share, as one
// button's had, changes its look only inside the house.
const strays = p => p.evaluate(() => {
  const inside = [...document.querySelectorAll('.sbk, .sbk *')], out = new Set();
  const walk = rules => { for (const r of rules) {
    if (!r.selectorText) { if (r.cssRules) walk(r.cssRules); continue; }
    if (!r.selectorText.includes('.sbk')) for (const sel of r.selectorText.split(/,(?![^(]*\))/)) { const bare = sel.trim().replace(/::?(hover|active|focus(-visible|-within)?|before|after|-webkit-[\w-]+)/g, '') || '*'; try { if (inside.some(e => e.matches(bare))) out.add(sel.trim()); } catch {} }
  } };
  for (const s of document.styleSheets) { let rules = []; try { rules = s.cssRules; } catch {} walk(rules); }
  return [...out];
});

async function layout(b) {
  for (const [size, opts] of Object.entries(SIZES).filter(([s]) => !AT || AT.includes(s))) {
    const { ctx, p, errs } = await alone(b, opts, 'fire');
    await until(p, () => { const need = [["500 30px 'Noto Nastaliq Urdu'", '\u0632\u0627\u0644'], ["900 30px 'Archivo'"], ["800 14px 'Archivo'"], ["400 18px 'Literata'"]]; need.forEach(f => document.fonts.load(...f)); return [...document.fonts].filter(f => f.status === 'loaded').length >= 4 && need.every(f => document.fonts.check(...f)); });
    await p.addStyleTag({ content: '.sbk, .sbk * { animation: none !important; transition: none !important; }' });
    const bad = [], click = s => p.evaluate(s => document.querySelector(s).click(), s);
    const look = async where => { await p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))); for (const f of await faults(p)) bad.push(`${where}: ${f}`); };
    await look('the shelf by the fire');
    let strange = await strays(p);
    check(`${size}: BH-22 recommends the first story`, /BH-22 recommends/.test(await text(p)));
    // Every story from its card to its end, by the buttons a visitor has.
    const stories = await p.evaluate(async () => (await import('/src/pure/tales.js')).TALES.map(t => [t.id, t.parts.length]));
    let parts = 0, lastEnd = '';
    for (const [id, count] of stories) {
      await click(`.sbk-shelf [data-id="${id}"]`);
      for (let i = 0; i < count; i++) {
        await look(`${id} ${i + 1}`); parts++;
        if (i === 0 && ['zahhak', 'kavus'].includes(id)) { strange = [...strange, ...await strays(p)]; await click('.pill.list'); await p.waitForTimeout(300); await look('its parts'); await click('.pill.list'); await p.waitForTimeout(100); }
        await click('.sbk-row .next');
      }
      if (!/"end"/.test(await at(p))) bad.push(`${id}: no end`);
      await look(`the end of ${id}`);
      lastEnd = await text(p);
      if (id !== 'chess') await click('.sbk-do .also');
    }
    check(`${size}: all ${parts} parts, 14 ends and the shelf: nothing touches, spills, is cut or too small`, bad.length === 0 && parts === 92, bad.slice(0, 6).join('; ') + (bad.length > 6 ? `; and ${bad.length - 6} more` : ''));
    check(`${size}: no style of the house's reaches into it`, !strange.length, strange.join(', '));
    check(`${size}: the last of the fourteen has an ending of its own`, /The whole book/i.test(lastEnd) && !/Next story/.test(lastEnd) && await p.evaluate(() => document.querySelectorAll('.sbk-all button').length === 14));
    noErrors(size, errs);
    await ctx.close();
  }
}

// All 106 paintings as they come up, and the whole of their slow move: no face goes under a button, no head above the
// words is cut by the top or the right edge at either end of the move, a small one is not grown past its real pixels,
// and an edge that melts away leaves no line: no mask repeats, and the painting stops short of its box there.
async function heads(b) {
  for (const size of AT || ['1440x900', '1920x1080', '390x844', '844x390']) {
    const { ctx, p, errs } = await alone(b, SIZES[size], 'chair');
    await p.addStyleTag({ content: '.sbk, .sbk * { animation: none !important; transition: none !important; }' });
    const got = await p.evaluate(async () => {
      const [{ TALES }, { TALE_PICS }] = await Promise.all([import('/src/pure/tales.js'), import('/src/pure/talepics.js')]);
      const root = document.querySelector('.sbk'), out = { seen: new Set(), under: [], cut: [], grown: [], lines: [] }, wait = ms => new Promise(r => setTimeout(r, ms)), click = s => document.querySelector(s).click();
      const look = async id => {
        const pic = TALE_PICS.find(q => q.id === id), mine = () => { const i = [...root.querySelectorAll('.sbk-pic')].pop(); return i?.querySelector('.sbk-pan > *')?.dataset.src?.includes(`/${id}-t.`) && i.querySelector('.sbk-pan').getAnimations()[0]; };
        for (let i = 0; i < 200 && !mine(); i++) await wait(20);
        const pan = [...root.querySelectorAll('.sbk-pic')].pop().querySelector('.sbk-pan'), w = parseFloat(pan.style.width), h = parseFloat(pan.style.height);
        const [a, z] = pan.getAnimations()[0].effect.getKeyframes().map(k => k.transform.match(/-?[\d.]+(?=px, |px\)|\))/g).map(Number)).map(m => [m[0], m[1], m[m.length - 1]]);
        const over = [...root.querySelectorAll('.sbk-x, .sbk-row button, .sbk-bar .sbk-shelf')].map(e => [e.getAttribute('aria-label') || e.textContent, e.getBoundingClientRect()]);
        for (let t = 0; t <= 1.001; t += 0.1) {
          const [x, y, k] = a.map((v, i) => v + (z[i] - v) * t);
          pic.faces.forEach(([fx, fy, fw, fh]) => { const l = x + (fx + fw / 4) * w * k, r = l + fw / 2 * w * k, u = y + (fy + fh / 4) * h * k, d = u + fh / 2 * h * k; for (const [says, o] of over) if (l < o.right - 1 && r > o.left + 1 && u < o.bottom - 1 && d > o.top + 1) out.under.push(`${id} under ${says}`); });
        }
        const wide = !root.classList.contains('tall'), floor = wide ? root.querySelector('.sbk-bar').getBoundingClientRect().top : parseFloat(root.style.getPropertyValue('--pic'));
        for (const [x, y, k] of [a, z]) pic.faces.forEach(([fx, fy, fw, fh]) => { const l = x + fx * w * k, r = l + fw * w * k, u = y + fy * h * k; if (l < innerWidth - 1 && r > (wide ? innerWidth / 2 : 1) && u < floor && (u < -1 || r > innerWidth + 1)) out.cut.push(id); });
        const css = getComputedStyle(pan), melts = css.maskImage.split('url(').length - 1, bare = e => parseFloat(css[`border${e}Width`]) >= 1, short = (bare('Left') || bare('Right')) + (bare('Top') || bare('Bottom'));
        if (melts !== short || (melts && css.maskRepeat.split(', ').some(v => v !== 'no-repeat'))) out.lines.push(id);
        if (Math.max(pic.w, pic.h) < 1400 && w / pic.w > Math.max(1, innerHeight * 0.88 / pic.h)) out.grown.push(`${id} ${(w / pic.w).toFixed(2)}`);
        out.seen.add(id);
      };
      for (const t of TALES) {
        if (!root.classList.contains('tall')) { root.classList.add('keyed'); root.querySelector(`.sbk-shelf [data-id="${t.id}"]`).focus({ preventScroll: true }); await look(`${t.id}-cover`); }
        click(`.sbk-shelf [data-id="${t.id}"]`);
        for (let i = 0; i < t.parts.length; i++) { await look(`${t.id}-${i}`); click('.sbk-row .next'); }
        await look(`${t.id}-cover`);
        click('.sbk-row .pill'); await wait(30);
      }
      return { seen: out.seen.size, under: [...new Set(out.under)], cut: [...new Set(out.cut)], grown: out.grown, lines: out.lines };
    });
    check(`${size}: all 106 paintings stand and move with no face under a button`, got.seen === 106 && !got.under.length, `${got.seen} seen; ${got.under.slice(0, 6).join(', ')}`);
    check(`${size}: and with no head cut by an edge, nor a line where an edge melts away`, !got.cut.length && !got.lines.length, `${got.cut.slice(0, 6).join(', ')} ${got.lines.length}`);
    check(`${size}: no small painting is grown past its real pixels`, !got.grown.length, got.grown.join(', '));
    noErrors(`heads ${size}`, errs);
    await ctx.close();
  }
}

// From one page to the next, stopped at every sixtieth of a second of it. What goes stands where it stood, but for a
// small drift the way I turn; no line of words is cut that was not; the old and the new are never both there to read;
// what is on both pages does not blink; only opacity and transform move (and a phone's bar its colour); and it answers at once and is soon done.
const TURN = 1000 / 60;
const measured = (p, act, dir) => p.evaluate(async ([act, dir, TURN]) => {
  const root = document.querySelector('.sbk'), out = {}, say = (kind, what, t) => { out[kind] ??= `${what}${t === undefined ? '' : ` at ${Math.round(t)} ms`}`; };
  // The page before this one, all in its place.
  await new Promise(r => setTimeout(r, 60));
  const mine = () => document.getAnimations().filter(a => a.effect?.target?.closest?.('.sbk') && !a.effect.target.matches('.sbk-pan, .sbk-pan *'));
  mine().forEach(a => a.finish()); await new Promise(r => setTimeout(r, 60));
  const shows = n => { let o = 1; for (let e = n; e && e !== document.body; e = e.parentElement) { const s = getComputedStyle(e); if (s.visibility === 'hidden' || s.display === 'none') return 0; o *= s.opacity; } return o; };
  // How far a line reaches out of the boxes that cut what is in them, a side at a time.
  const cut = (n, q) => { const c = [0, 0, 0, 0]; for (let e = n; e !== root; e = e.parentElement) if (getComputedStyle(e).overflow !== 'visible') { const b = e.getBoundingClientRect(); [b.left - q.left, b.top - q.top, q.right - b.right, q.bottom - b.bottom].forEach((v, i) => { c[i] = Math.max(c[i], v); }); } return c; };
  const lines = () => { const all = []; for (const box of root.querySelectorAll('.sbk-main')) { const w = document.createTreeWalker(box, NodeFilter.SHOW_TEXT); while (w.nextNode()) { const n = w.currentNode, g = document.createRange(), o = shows(n.parentElement); g.selectNodeContents(n); [...g.getClientRects()].forEach((q, i) => { if (q.width) all.push({ n, i, o, q, cut: cut(n.parentElement, q), key: `${n.data}|${i}|${Math.round(q.x)}|${Math.round(q.y)}` }); }); } } return all; };
  const id = l => `${ids.get(l.n) ?? (ids.set(l.n, ids.size), ids.size - 1)}|${l.i}`, ids = new Map(), by = list => new Map(list.map(l => [id(l), l]));
  const before = by(lines().filter(l => l.o > 0.5));
  // All of it in one go, with no time let by: only the moments set here.
  if (act.startsWith('.')) document.querySelector(act).click(); else window.dispatchEvent(new KeyboardEvent('keydown', { key: act, bubbles: true }));
  const all = mine(); all.forEach(a => a.pause());
  const set = t => all.forEach(a => { a.currentTime = t; });
  set(5000);
  const last = lines(), after = by(last.filter(l => l.o > 0.5)), keys = m => new Set([...m.values()].map(l => l.key)), stay = new Set([...keys(before)].filter(k => keys(after).has(k)));
  if (!last.some(l => l.o > 0.98 && !stay.has(l.key))) say('new', 'nothing new came');
  // The ring round a chosen card is a choice, not a movement.
  const props = new Set(all.filter(a => !a.effect.target.closest('.sbk-card')).flatMap(a => (a.transitionProperty ? [a.transitionProperty] : a.effect.getKeyframes().flatMap(k => Object.keys(k).filter(p => !/^(offset|easing|composite|computedOffset)$/.test(p)))).filter(p => !['opacity', 'transform', 'visibility'].includes(p) && !(p === '--tone' && a.effect.target.matches('.sbk.tall .sbk-bar')))));
  if (props.size) say('props', `it moves ${[...props]}`);
  let done = 0, moved = false;
  for (let t = 0; t < 900; t += TURN) {
    set(t);
    const now = lines(), goes = [], comes = [];
    for (const l of now) {
      const was = before.get(id(l)), will = after.get(id(l));
      if (was && !stay.has(was.key)) {
        goes.push(l.o);
        if (l.o > 0.02) {
          const dx = l.q.x - was.q.x, dy = l.q.y - was.q.y;
          if (Math.abs(dy) > 1 || dx * dir > 1 || Math.abs(dx) > 40 || (t === 0 && Math.abs(dx) > 1)) say('spot', `"${l.n.data.slice(0, 18)}" is ${dx.toFixed(0)}, ${dy.toFixed(0)} off its spot`, t);
          if (l.cut.some((v, i) => v > Math.max(0, was.cut[i]) + 1)) say('cut out', `"${l.n.data.slice(0, 18)}" is cut on its way out`, t);
        }
      } else if (!was && !(will && stay.has(will.key))) {
        comes.push(l.o);
        if (will && l.o > 0.02) {
          if (Math.abs(l.q.y - will.q.y) > 1 || (l.q.x - will.q.x) * dir < -1) say('place', `"${l.n.data.slice(0, 18)}" does not come straight to its place`, t);
          if (l.cut.some((v, i) => v > Math.max(0, will.cut[i]) + 1)) say('cut in', `"${l.n.data.slice(0, 18)}" is cut on its way in`, t);
        }
      }
    }
    for (const k of stay) if (Math.max(0, ...now.filter(l => l.key === k).map(l => l.o)) < 0.9) say('both', `"${k.slice(0, 18)}", on both, goes away`, t);
    const o = Math.max(0, ...goes), n = Math.max(0, ...comes);
    if (o > 0.25 && n > 0.25) say('two', `two texts to read, ${o.toFixed(2)} and ${n.toFixed(2)}`, t);
    if (t <= 50 && (o < 0.97 || n > 0.03)) moved = true;
    if (o > 0.01 || Math.min(...comes) < 0.99) done = t;
  }
  if (!moved && before.size > stay.size) say('slow', 'nothing moves in the first 50 ms');
  all.forEach(a => a.play());
  return { out: Object.values(out), done: Math.round(done) };
}, [act, dir, TURN]);
const TURNS = [
  ['a long part to a short one', 'ArrowRight', 1, 600], ['and back', 'ArrowLeft', -1, 600], ['a short one again', 'ArrowRight', 1, 600], ['to the story\'s end', 'ArrowRight', 1, 700], ['the next story', 'ArrowRight', 1, 700],
  ['its second part', 'ArrowRight', 1, 600], ['back to the stories', 'Escape', -1, 700], ['another story on the shelf', 'ArrowRight', 1, 700], ['and the one before', 'ArrowLeft', -1, 700], ['into a story', '.sbk-hero .sbk-go', 1, 700],
];
async function turns(b) {
  for (const size of AT || ['1920x855', '1920x950', '1536x730', '1440x700', '1366x650', '2560x1200', '390x844', '360x640', '844x390', '820x1180']) {
    const { ctx, p, errs } = await alone(b, SIZES[size], 'fire', { at: { id: 'labours', part: 8 }, done: [] }), bad = [], took = [];
    await p.waitForTimeout(900);
    for (const [name, act, dir, limit] of TURNS) {
      // The arrows go along the shelf on a computer; on a tall screen they scroll to the card.
      if (/shelf|before/.test(name) && SIZES[size].viewport.height > SIZES[size].viewport.width) continue;
      const { out, done } = await measured(p, act, dir);
      out.forEach(o => bad.push(`${name}: ${o}`)); took.push(`${done}${done > 300 && done <= limit ? '' : ' (no)'}`);
    }
    check(`${size}: every change of page, nothing cut, nothing jumps, never two texts at once`, !bad.length, bad.slice(0, 6).join('; ') + (bad.length > 6 ? `; and ${bad.length - 6} more` : ''));
    check(`${size}: a part is there within 0.6 s, a story within 0.7 s`, !/no/.test(took), took.join(' '));
    noErrors(`turns ${size}`, errs);
    await ctx.close();
  }
  // Less motion asked for: the same, with nothing sliding.
  const { ctx, p } = await alone(b, { ...SIZES['1280x720'], reducedMotion: 'reduce' }, 'fire', { at: { id: 'labours', part: 8 }, done: [] });
  await p.waitForTimeout(600);
  const slid = await p.evaluate(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' })); const all = document.getAnimations(), at = () => [...document.querySelectorAll('.sbk-main :is(h2, .txt)')].map(e => e.getBoundingClientRect().x.toFixed(1)).join(), first = at(); let n = 0; for (let t = 0; t < 700; t += 20) { all.forEach(a => { a.pause(); a.currentTime = t; }); if (at() !== first) n++; } all.forEach(a => a.play()); return n; });
  check('with less motion asked for the words change without moving', slid === 0, String(slid));
  await ctx.close();
}

// Ten turns as fast as the keys go, and in a quick hand's time: they never pile up and end on the right page.
async function rush(b) {
  for (const [size, gap] of [['1536x730', 0], ['1536x730', 70], ['1536x730', 160], ['390x844', 70]]) {
    const { ctx, p, errs } = await alone(b, SIZES[size], 'fire', { at: { id: 'labours', part: 2 }, done: [] });
    await p.waitForTimeout(900);
    const got = await p.evaluate(async gap => {
      const wait = ms => new Promise(r => setTimeout(r, ms)), n = s => document.querySelectorAll(s).length, out = { pages: 0, paintings: 0 }, look = () => { out.pages = Math.max(out.pages, n('.sbk-main')); out.paintings = Math.max(out.paintings, n('.sbk-pic')); };
      let on = true; const every = () => { look(); if (on) requestAnimationFrame(every); }; every();
      for (const k of ['Right', 'Right', 'Right', 'Left', 'Left', 'Right', 'Right', 'Right', 'Left', 'Right']) { window.dispatchEvent(new KeyboardEvent('keydown', { key: `Arrow${k}` })); look(); if (gap) await wait(gap); }
      // As the movement's own clock counts it: a busy machine draws its first picture late.
      const last = document.querySelector('.sbk-main:not(.gone) h2').getAnimations()[0], from = performance.now();
      while (last && last.currentTime < 300 && performance.now() - from < 5000) await new Promise(requestAnimationFrame);
      out.soon = [...document.querySelectorAll('.sbk-main h2')].filter(e => { let o = 1; for (let q = e; q; q = q.parentElement) o *= getComputedStyle(q).opacity; return o > 0.05; }).map(e => e.textContent).join(' + ');
      await wait(1600); on = false;
      const { TALES } = await import('/src/pure/tales.js'), t = TALES.find(t => t.id === book.at.id);
      return { ...out, part: book.at.part, want: t.parts[book.at.part].h, says: document.querySelector('.sbk-words').innerText.slice(0, 60), at: document.querySelector('.sbk-row .mid').innerText.trim(), left: n('.sbk .gone'), pics: [...document.querySelectorAll('.sbk-pic')].map(e => e.querySelector('.sbk-pan > *').dataset.src?.match(/labours-\d/)?.[0]).join() };
    }, gap);
    check(`${size}: ten turns ${gap} ms apart end on the right part`, got.part === 6 && got.at === '7 of 10' && got.says.toUpperCase().startsWith(got.want.toUpperCase()) && got.pics === 'labours-6', JSON.stringify(got));
    check(`${size}: with only that one to read soon after, and nothing left over or piled up`, got.soon === got.want && got.left === 0 && got.pages <= 5 && got.paintings <= 5, JSON.stringify(got));
    noErrors('rush', errs);
    await ctx.close();
  }
  // Every drift ever started is counted: one that goes on after its painting was taken off is on no list of the page's.
  const { ctx, p } = await alone(b, SIZES['1536x730'], 'chair', null, p => p.addInitScript(() => { window.drifts = []; const run = Element.prototype.animate; Element.prototype.animate = function (...a) { const m = run.apply(this, a); drifts.push(m); return m; }; window.live = () => drifts.filter(m => m.playState !== 'idle').length; }));
  const got = await p.evaluate(async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms)), out = { over: 0 };
    document.querySelector('.sbk-go').click();
    for (let i = 0; i < 30; i++) { await wait(260); window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' })); out.over = Math.max(out.over, live() - document.querySelectorAll('.sbk-pic').length); }
    await wait(1600); return { ...out, started: drifts.length, live: live() };
  });
  check('thirty pages on, only the painting on the screen drifts', got.started >= 20 && got.over === 0 && got.live === 1, JSON.stringify(got));
  await p.evaluate(() => book.close()); await until(p, () => !document.querySelector('.sbk'));
  const after = await p.evaluate(() => [live(), document.getAnimations().length]);
  check('and shut, nothing of it goes on', after.join() === '0,0', after.join());
  await ctx.close();
}

async function keys(b) {
  const { ctx, p, errs } = await alone(b, SIZES['1440x900'], 'chair', { at: { id: 'zal', part: 2 }, done: [] });
  check('from the chair it opens at the shelf, with nothing recommended and no place kept', await at(p) === '["shelf","jamshid",""]' && !/recommends/i.test(await text(p)));
  await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowRight');
  check('the arrows go along the shelf', await at(p) === '["shelf","zal",""]' && /Zal and the Simorgh/i.test(await text(p)));
  await p.keyboard.press('Enter');
  check('Enter reads the story', await at(p) === '["page","zal",0]', await at(p));
  await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowLeft');
  check('the arrows turn the parts, on and back', await at(p) === '["page","zal",1]', await at(p));
  check('what BH-22 remembers is not touched from the chair', JSON.stringify(await p.evaluate(() => saved())) === '{"at":{"id":"zal","part":2},"done":[]}');
  const line = await p.evaluate(() => [...document.querySelectorAll('.sbk-line button')].map(s => [s.classList.contains('read'), s.classList.contains('now'), s.getAttribute('aria-label')]));
  check('the line has a piece for every part, filled up to this one', line.length === 6 && line[0][0] && line[1][1] && !line[2][0] && /^Part 3, /.test(line[2][2]), JSON.stringify(line.slice(0, 3)));
  await p.hover('.sbk-line button:nth-child(4)'); await p.waitForTimeout(300);
  const name = await p.evaluate(() => { const t = document.querySelector('.sbk-tip'), r = t.getBoundingClientRect(); return { on: t.classList.contains('on'), says: t.innerText.trim(), ok: r.left >= 0 && r.top >= 0 && r.right <= innerWidth }; });
  check('hovering the line names the part', name.on && name.ok && name.says.length > 3, name.says);
  await p.click('.sbk-line button:nth-child(4)');
  check('and a click on it goes there', await at(p) === '["page","zal",3]');
  // Tab goes round inside it, and what has the focus is seen to have it.
  const stops = [];
  for (let i = 0; i < 18; i++) { await p.keyboard.press('Tab'); stops.push(await p.evaluate(() => { const e = document.activeElement, s = getComputedStyle(e); return { in: !!e.closest('.sbk'), ring: s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 2, id: e.getAttribute('aria-label') || e.textContent }; })); }
  check('Tab stays inside and every stop shows its focus', stops.every(r => r.in && r.ring) && new Set(stops.map(r => r.id)).size >= 9, JSON.stringify(stops.filter(r => !r.ring || !r.in).slice(0, 3)));
  await p.evaluate(() => document.querySelector('.pill.list').focus()); await p.keyboard.press('Enter'); await p.waitForTimeout(350);
  const cards = await p.evaluate(() => [...document.querySelectorAll('.sbk-parts.on .sbk-card')].filter(c => c.querySelector('.sbk-pic4') && c.innerText.trim()).length);
  check('Parts shows each part with its picture and its name', cards === 6, String(cards));
  await p.keyboard.press('Escape'); await p.waitForTimeout(100);
  check('Esc shuts the parts first, not the story', await at(p) === '["page","zal",3]' && !(await p.evaluate(() => document.querySelector('.sbk-parts.on'))));
  check('the hint says where Esc goes from a story', /ESC all stories/.test(await hints(p)), await hints(p));
  await p.keyboard.down('Escape');
  // The ring fades in.
  const ring = () => { const e = document.activeElement, s = getComputedStyle(e.querySelector('.sbk-pic4') || e); return s.outlineStyle === 'solid' && s.outlineColor === 'rgb(62, 230, 196)'; };
  const menu = async () => ({ ...await p.evaluate(() => ({ on: book.isOpen && book.still, id: document.activeElement.dataset.id ?? null })), ring: await until(p, ring) });
  const first = await menu();
  check('then it goes back to the stories, on the one I came from', await at(p) === '["shelf","zal",""]' && first.on && first.id === 'zal' && first.ring, JSON.stringify(first));
  await p.keyboard.down('Escape'); await p.keyboard.down('Escape'); await p.keyboard.up('Escape');
  check('held down it goes no further', (await menu()).on && await at(p) === '["shelf","zal",""]');
  check('and there the hint says it closes', /ESC close/.test(await hints(p)), await hints(p));
  await p.keyboard.press('Enter');
  check('Enter opens that story again', await at(p) === '["page","zal",0]', await at(p));
  for (let i = 0; i < 6; i++) await p.keyboard.press('ArrowRight');
  check('from a story\'s end Esc goes back to the stories too', await at(p) === '["end","zal",""]' && /ESC all stories/.test(await hints(p)) && await p.keyboard.press('Escape').then(() => at(p)) === '["shelf","zal",""]');
  await p.focus('.sbk-hero .sbk-go'); await p.keyboard.press('Enter');
  check('the button that opens a story goes, and the focus stays in the book', await at(p) === '["page","zal",0]' && await p.evaluate(() => document.activeElement === document.querySelector('.sbk')), await p.evaluate(() => document.activeElement.className || document.activeElement.tagName));
  const hold = async sel => { await p.focus(sel); for (let i = 0; i < 8; i++) await p.keyboard.down('Enter'); await p.keyboard.up('Enter'); };
  await hold('.sbk-row .next');
  check('Enter held on Next turns one page', await at(p) === '["page","zal",1]', await at(p));
  const inside = async () => { await p.waitForTimeout(1000); return p.evaluate(() => document.querySelector('.sbk').contains(document.activeElement)); };
  await p.focus('.sbk-row .prev'); await p.keyboard.press('Enter');
  check('back on the first part Previous is switched off, and the focus stays in the book', await inside() && await at(p) === '["page","zal",0]' && await p.isDisabled('.sbk-row .prev'), await at(p));
  await p.keyboard.press('ArrowRight');
  await hold('.sbk-row .list');
  check('and held on Parts it opens the list, once', await p.evaluate(() => !!document.querySelector('.sbk-parts.on')));
  await p.keyboard.press('Escape');
  for (let i = 0; i < 4; i++) await p.keyboard.press('ArrowRight');
  await p.hover('.sbk-line button:nth-child(6)'); await until(p, () => document.querySelector('.sbk-tip.on'));
  const over = await p.evaluate(() => document.querySelector('.sbk-tip.on')?.innerText.trim());
  await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(900);
  const left = await p.evaluate(() => document.querySelector('.sbk-tip.on')?.innerText.trim() || '');
  check('with the mouse resting on the line, the name of a part goes with its story', !!over && await at(p) === '["page","rudabeh",0]' && left !== over, `${over} -> ${left || 'none'}`);
  await p.keyboard.press('Escape');
  await p.focus('.sbk-shelf .rb.next');
  for (let i = 0; i < 5 && !(await p.isDisabled('.sbk-shelf .rb.next')); i++) { await p.keyboard.press('Enter'); await p.waitForTimeout(900); }
  check('nor is it lost at the end of the row of covers', await p.isDisabled('.sbk-shelf .rb.next') && await inside());
  await p.keyboard.press('Escape');
  check('and from the stories it closes', await until(p, () => !book.isOpen && !document.querySelector('.sbk')) && JSON.stringify(await p.evaluate(() => log)) === '["open chair","close chair"]', JSON.stringify(await p.evaluate(() => log)));
  await p.evaluate(() => { window.heard = []; for (const k of ['keydown', 'keyup']) addEventListener(k, e => heard.push(k)); });
  await p.keyboard.press('d'); await p.setViewportSize({ width: 1200, height: 800 }); await p.waitForTimeout(100);
  check('shut, the keys are the page\'s again', (await p.evaluate(() => heard)).join() === 'keydown,keyup', (await p.evaluate(() => heard)).join() || 'none');
  noErrors('keys', errs);
  await ctx.close();
}

// Every way out of the list of parts. After each the heading and the words are there to be seen: nothing hides them,
// nothing lies over them, and the button and the focus know that the list is shut.
const readable = () => {
  const root = document.querySelector('.sbk.in'), first = sel => [...root?.querySelectorAll(`.sbk-main:not(.gone) ${sel}`) ?? []].find(e => e.getClientRects().length), h = first(':is(h2, h3)'), t = first(':is(.txt, .sbk-next p, .sbk-go)'), list = root?.querySelector('.sbk-parts:not(.gone)'), b = root?.querySelector('.sbk-bar:not(.gone) .pill.list');
  if (!h || !t) return false;
  const shows = e => { for (let q = e; q !== document.body; q = q.parentElement) { const s = getComputedStyle(q); if (s.visibility !== 'visible' || s.opacity < 0.99) return false; } const g = document.createRange(); g.selectNodeContents(document.createTreeWalker(e, NodeFilter.SHOW_TEXT).nextNode()); const l = g.getClientRects()[0], top = document.elementFromPoint(l.x + l.width / 2, l.y + l.height / 2); return e.contains(top) || !!top?.closest('.txt, h2, h3'); };
  return shows(h) && shows(t) && !list?.classList.contains('on') && !root.classList.contains('listing') && (!b || b.getAttribute('aria-expanded') === 'false') && root.contains(document.activeElement);
};
async function list(b) {
  const NEXT = '.sbk-row .next', BACK = '.sbk-row .prev', ALL = '.sbk-row .pill:first-child', PARTS = '.sbk-row .pill.list';
  for (const size of AT || ['1440x900', '390x844', '844x390']) {
    const { ctx, p, errs } = await alone(b, SIZES[size], 'chair'), press = sel => p.evaluate(sel => document.querySelector(sel).click(), sel), key = k => p.evaluate(k => document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true })), k);
    const open = async () => { await press(PARTS); return until(p, () => document.querySelector('.sbk-parts.on') && getComputedStyle(document.querySelector('.sbk-parts.on')).opacity === '1' && getComputedStyle(document.querySelector('.sbk-words')).opacity === '0', null, 5000); };
    const out = async (name, go, where) => { const opened = await open(); await go(); const seen = await until(p, readable, null, 5000), now = await at(p); check(`${size}: out of the list by ${name}, and the words are there to read`, opened && seen && now === where, `${now}${opened ? '' : ', it did not open'}${seen ? '' : ', not to be seen'}`); };
    await until(p, readable, null, 5000); await press('.sbk-go');
    await out('its button', () => press(PARTS), '["page","jamshid",0]');
    await out('Escape', () => key('Escape'), '["page","jamshid",0]');
    await out('the part I am on', () => press('.sbk-parts .sbk-card.on'), '["page","jamshid",0]');
    await out('another part', () => press('.sbk-parts .sbk-card:nth-child(5)'), '["page","jamshid",4]');
    await open(); await press(NEXT);
    check(`${size}: from part to part it stays open, with its mark on the new one`, await at(p) === '["page","jamshid",5]' && await p.evaluate(() => !!document.querySelector('.sbk.listing .sbk-parts.on .sbk-card:nth-child(6).on')));
    await press(PARTS); await until(p, readable, null, 5000);
    await out('Next to the story\'s end', () => press(NEXT), '["end","jamshid",""]');
    await out('Back from the end', () => press(BACK), '["page","jamshid",5]');
    await press(NEXT); await until(p, readable, null, 5000);
    await out('a part from the end', () => press('.sbk-parts .sbk-card:last-child'), '["page","jamshid",5]');
    await press(NEXT); await until(p, readable, null, 5000);
    await out('Next into another story', () => press(NEXT), '["page","zahhak",0]');
    check(`${size}: and the list is that story's own`, await open() && await p.evaluate(async () => { const t = (await import('/src/pure/tales.js')).TALES.find(t => t.id === 'zahhak'); return document.querySelectorAll('.sbk-parts').length === 1 && document.querySelectorAll('.sbk-parts .sbk-card').length === t.parts.length && document.querySelector('.sbk-parts h3').textContent === t.title; }));
    await press(PARTS); await until(p, readable, null, 5000);
    await out('All stories', () => press(ALL), '["shelf","zahhak",""]');
    check(`${size}: nothing of the list is left on the shelf`, await p.evaluate(() => !document.querySelector('.sbk-parts')));
    await press('.sbk-go');
    check(`${size}: and a story opened after that is there to read`, await until(p, readable, null, 5000) && await at(p) === '["page","zahhak",0]', await at(p));
    if (SIZES[size].hasTouch !== true) {
      const { width, height } = SIZES[size].viewport;
      await out('a window made tall', () => p.setViewportSize({ width: 700, height }), '["page","zahhak",0]');
      await out('a window made wide', () => p.setViewportSize({ width, height }), '["page","zahhak",0]');
    }
    await open(); await press('.sbk-x'); await until(p, () => !document.querySelector('.sbk'));
    await p.evaluate(() => book.open('chair'));
    check(`${size}: shut whole with the list open, it opens again to read`, await until(p, readable, null, 5000));
    noErrors(`list ${size}`, errs);
    await ctx.close();
  }
}

// The smallest phones: of every part some lines stand to be read at once, and nothing lies on "Read this story".
async function small(b) {
  for (const size of AT || ['360x560', '375x553', '568x320', '667x331']) {
    const { ctx, p, errs } = await alone(b, SIZES[size], 'chair');
    await until(p, () => document.fonts.status === 'loaded');
    const got = await p.evaluate(async () => {
      const { TALES } = await import('/src/pure/tales.js'), wait = ms => new Promise(r => setTimeout(r, ms)), box = e => e.getBoundingClientRect(), now = sel => document.querySelector(`.sbk-main:not(.gone) ${sel}`), key = k => dispatchEvent(new KeyboardEvent('keydown', { key: k })), out = { covered: [], least: 99 };
      // The top of what lies over the words at the foot of the screen.
      const foot = () => Math.min(...['.sbk-more.on', '.sbk-bar:not(.gone)'].map(s => document.querySelector(s)).filter(e => e?.offsetHeight).map(e => box(e).top), innerHeight);
      for (const t of TALES) {
        while (book.at.id !== t.id) key('ArrowRight');
        await wait(40); now('').scrollTop = 0; await wait(40);
        const go = box(now('.sbk-go')), more = document.querySelector('.sbk-more.on'), lies = more && box(more);
        if (go.bottom > Math.min(innerHeight, box(document.querySelector('.sbk-bar:not(.gone)')).top || innerHeight) || (lies && lies.left < go.right && lies.right > go.left && lies.top < go.bottom && lies.bottom > go.top)) out.covered.push(t.id);
        now('.sbk-go').click();
        for (const part of t.parts.keys()) {
          await wait(40);
          const tops = new Set(), g = document.createRange(), end = foot();
          for (const q of document.querySelectorAll('.sbk-main:not(.gone) .txt p')) { g.selectNodeContents(q); for (const l of g.getClientRects()) if (l.bottom <= end + 1) tops.add(Math.round(l.top)); }
          out.least = Math.min(out.least, tops.size);
          if (part < t.parts.length - 1) key('ArrowRight');
        }
        key('Escape');
      }
      return out;
    });
    check(`${size}: nothing lies on "Read this story", whichever of the fourteen it is`, !got.covered.length, got.covered.join(' '));
    check(`${size}: every part shows at least two lines of its story before it is scrolled`, got.least >= 2, `${got.least}`);
    noErrors(`small ${size}`, errs);
    await ctx.close();
  }
}

async function touch(b) {
  const { ctx, p, errs } = await alone(b, SIZES['390x844'], 'fire', { at: { id: 'sohrab', part: 4 }, done: [] });
  check('by the fire it opens where we stopped', await at(p) === '["page","sohrab",4]');
  await p.waitForTimeout(700);
  const swipe = (x0, y0, x1, y1) => p.evaluate(([x0, y0, x1, y1]) => {
    const e = document.querySelector('.sbk-main'), send = (type, x, y) => e.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerType: 'touch', pointerId: 7, clientX: x, clientY: y }));
    send('pointerdown', x0, y0); send('pointermove', (x0 + x1) / 2, (y0 + y1) / 2); send('pointerup', x1, y1);
  }, [x0, y0, x1, y1]);
  check('a long part says there is more', await p.evaluate(() => document.querySelector('.sbk-more').classList.contains('on')));
  await p.tap('.sbk-more');
  check('and its button scrolls on', await until(p, () => document.querySelector('.sbk-main').scrollTop > 60));
  await swipe(200, 600, 140, 300);
  check('a scroll that leans turns nothing', await at(p) === '["page","sohrab",4]');
  await swipe(320, 600, 120, 620); await p.waitForTimeout(600);
  check('a swipe to the left turns the part, from the top again', await at(p) === '["page","sohrab",5]' && await p.evaluate(() => document.querySelector('.sbk-main').scrollTop === 0));
  await swipe(120, 600, 320, 590);
  check('a swipe to the right turns it back', await at(p) === '["page","sohrab",4]');
  check('the browser keeps up and down for itself, and only that', await p.evaluate(() => getComputedStyle(document.querySelector('.sbk-main')).touchAction) === 'pan-y');
  noErrors('touch', errs);
  await ctx.close();
}

// The painting moves, and stands still for someone who asked for less motion.
async function calm(b) {
  const { ctx, p } = await alone(b, SIZES['1280x720'], 'fire', { at: { id: 'zal', part: 0 }, done: [] });
  const colours = () => { const i = document.querySelector('.sbk-pic.on .sbk-pan .sharp.on'); if (!i?.width) return 0; const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = 24; g.drawImage(i, 0, 0, 24, 24); return new Set(Array.from({ length: 576 }, (_, k) => g.getImageData(k % 24, k / 24 | 0, 1, 1).data.join())).size; };
  check('the painting shows, sharp, in this browser', await until(p, `(${colours})() > 100`), String(await p.evaluate(colours)));
  await ctx.close();
  for (const reducedMotion of ['no-preference', 'reduce']) {
    const { ctx, p } = await alone(b, { ...SIZES['1280x720'], reducedMotion }, 'fire', { at: { id: 'zal', part: 0 }, done: [] });
    await until(p, () => document.querySelector('.sbk-pic.on')); await p.waitForTimeout(1200);
    const place = () => p.evaluate(() => { const r = document.querySelector('.sbk-pic.on .sbk-pan').getBoundingClientRect(); return [r.x, r.y, r.width]; });
    const from = await place(); await p.waitForTimeout(6000); const to = await place(), moved = Math.hypot(...from.map((v, i) => v - to[i]));
    if (reducedMotion === 'reduce') check('with less motion asked for the painting stands still', moved < 0.01, `${from.map(Math.round)} then ${to.map(Math.round)}`); else check('the painting drifts', moved > 1, moved.toFixed(1));
    await ctx.close();
  }
}

// The fonts blocked, and a painting that does not come: the words still stand where they should.
async function face(b) {
  const { ctx, p } = await alone(b, SIZES['1280x720'], 'fire', { at: { id: 'sohrab', part: 4 }, done: [] }, async p => { await p.route(/googleapis|gstatic/, r => r.abort()); await p.route(/sohrab-4(-m)?\./, r => r.abort()); });
  await p.waitForTimeout(1500);
  const bad = await faults(p), s = await p.evaluate(() => ({ tone: getComputedStyle(document.querySelector('.sbk-stage')).backgroundColor, h: document.querySelector('.sbk-words .txt').offsetHeight }));
  check('with no fonts and no painting the words are in place on their dark ground', bad.length === 0 && s.h > 200 && /^rgb\(/.test(s.tone), `${bad.slice(0, 4).join('; ')} ${s.tone}`);
  await ctx.close();
}

// The network slow: the parts to come are asked for ahead, and a painting still on its way never leaves the one before
// it standing beside the new words.
async function late(b) {
  const asked = []; let send; const held = new Promise(go => { send = go; });
  const { ctx, p, errs } = await alone(b, SIZES['1280x720'], 'fire', { at: { id: 'zal', part: 0 }, done: [] }, async p => {
    p.on('request', q => asked.push(q.url().match(/tales\/(zal-\d)(-t)?\./)?.slice(1).filter(Boolean).join('')));
    await p.route(/zal-1(-t|-m)?\./, async r => { await held; await r.continue().catch(() => {}); });
  });
  const seen = () => [...document.querySelectorAll('.sbk-pic')].filter(e => +getComputedStyle(e).opacity > 0.02).map(e => e.querySelector('.sbk-pan > *').dataset.src?.match(/zal-\d/)?.[0]).join(), there = () => p.evaluate(seen);
  check('its painting stands there in full', await until(p, () => { const e = document.querySelector('.sbk-pic.on'); return e?.querySelector('.sharp.on') && +getComputedStyle(e).opacity === 1; }) && await there() === 'zal-0', await there());
  check('the small paintings of the whole story are fetched ahead', ['zal-1-t', 'zal-2-t', 'zal-3-t', 'zal-4-t', 'zal-5-t'].every(n => asked.includes(n)), asked.filter(Boolean).join(' '));
  await p.keyboard.press('ArrowRight');
  check('a painting that is late: the old one goes from beside the new words', await until(p, `!(${seen})()`, null, 8000) && await at(p) === '["page","zal",1]', await there());
  send();
  check('and it comes up when it is here', await until(p, () => document.querySelector('.sbk-pic.on .sbk-pan > *')?.dataset.src.includes('zal-1')), await there());
  await p.evaluate(() => { HTMLImageElement.prototype.decode = window.createImageBitmap = () => new Promise(() => {}); });
  await p.keyboard.press('ArrowRight');
  check('nor does one wait for a decode, which on a busy machine takes its time', await until(p, () => document.querySelector('.sbk-pic.on .sbk-pan > *')?.dataset.src.includes('zal-2') && document.querySelectorAll('.sbk-pic').length === 1, null, 5000), await there());
  await p.keyboard.press('Escape'); await p.keyboard.press('ArrowRight');
  check('the first painting of a story is fetched while its card is chosen', await until(p, () => performance.getEntriesByType('resource').some(e => e.name.includes('/rudabeh-0-t.'))));
  noErrors('late', errs);
  await ctx.close();
  // Gone along quickly, the stories fetch nothing sharp but where I start and where I stop.
  {
    const { ctx, p } = await alone(b, SIZES['1920x1080'], 'chair'), sharp = () => p.evaluate(() => [...new Set(performance.getEntriesByType('resource').map(e => e.name.match(/tales\/(.+)\.webp/)?.[1]).filter(n => n && !n.endsWith('-t')))].map(n => n.replace('-m', '')));
    await until(p, () => document.querySelector('.sbk-pic .sharp.on')); await p.waitForTimeout(1500);
    for (let i = 0; i < 9; i++) { await p.keyboard.press('ArrowRight'); await p.waitForTimeout(60); }
    const there = await until(p, () => document.querySelector('.sbk-pic.on .sharp.on')?.dataset.src.includes('akvan-cover')); await p.waitForTimeout(1500);
    const got = await sharp();
    const mine = ['jamshid-cover', 'jamshid-0', 'zahhak-cover', 'akvan-cover', 'akvan-0', 'bizhan-cover'];
    check('nine stories passed quickly: nothing sharp is fetched but where I start, where I stop, and what may come next there', there && got.every(n => mine.includes(n)) && got.includes('akvan-cover'), got.join(' '));
    await ctx.close();
  }
  // A whole story and into the next: no part's painting is fetched sharp in one size and then in the other. (A cover
  // stands in two rooms.)
  for (const size of ['1920x1080', '390x844']) {
    const { ctx, p } = await alone(b, SIZES[size], 'chair'), rest = () => p.waitForTimeout(700);
    await rest(); await p.evaluate(() => document.querySelector('.sbk-go').click()); await rest();
    for (let i = 0; i < 8; i++) { await p.evaluate(() => document.querySelector('.sbk-row .next').click()); await rest(); }
    const got = await p.evaluate(() => [...new Set(performance.getEntriesByType('resource').map(e => e.name.match(/tales\/(.+)\.webp/)?.[1]).filter(n => n && !n.endsWith('-t')))]), twice = got.filter(n => /\d$/.test(n) && got.includes(`${n}-m`));
    check(`${size}: no painting is fetched sharp twice`, await at(p) === '["page","zahhak",1]' && got.length > 6 && !twice.length, `${await at(p)} ${twice.join(' ') || got.join(' ')}`);
    await ctx.close();
  }
  // Asked for a second time while it is still on its way, it comes all the same.
  for (const [name, size, part, want, act] of [
    ['a phone turned on its side while the first painting loads', '390x844', 0, 'zal-0', p => p.setViewportSize({ width: 844, height: 390 })],
    ['Escape in the moment a story ends', '1280x720', 5, 'zal-cover', async p => { await p.keyboard.press('ArrowRight'); await p.keyboard.press('Escape'); }],
  ]) {
    let go; const wait = new Promise(ok => { go = ok; });
    const { ctx, p } = await alone(b, SIZES[size], 'fire', { at: { id: 'zal', part }, done: [] }, p => p.route(new RegExp(`${want}(-t|-m)?\\.`), async r => { await wait; await r.continue().catch(() => {}); }));
    await p.waitForTimeout(500); await act(p); await p.waitForTimeout(500); go();
    const there = await until(p, want => { const all = [...document.querySelectorAll('.sbk-pic')]; return all.length === 1 && all[0].querySelector('.sbk-pan > *').dataset.src.includes(want) && +getComputedStyle(all[0]).opacity === 1; }, want, 8000);
    check(`${name}: the painting still comes`, there, await p.evaluate(() => [...document.querySelectorAll('.sbk-pic')].map(e => `${e.querySelector('.sbk-pan > *').dataset.src?.match(/zal-\w+/)?.[0]} ${e.className}`).join() || 'none'));
    await ctx.close();
  }
}

// ---------- in the house ----------
// `lost`: a file that does not come while the house loads.
async function house(b, opts, shelf = null, lost = null) {
  const ctx = await b.newContext(opts), p = await ctx.newPage(), errs = watch(p);
  if (lost) await p.route(lost, r => r.abort());
  if (shelf) await p.addInitScript(s => { if (!localStorage.getItem('home.story')) localStorage.setItem('home.story', s); }, JSON.stringify(shelf));
  await p.goto(`${BASE}/?auto&q=low`);
  await p.waitForFunction(() => window.__loft && __loft.renderer.info.render.calls > 0, null, { timeout: 120000 });
  await p.evaluate(() => { const g = document.getElementById('gate'); if (g) g.style.display = 'none'; });
  await p.waitForTimeout(1200);
  if (lost) await p.unroute(lost);
  return { ctx, p, errs };
}
// The way out of a seat that shows: the button on a phone, the hint with its key on a computer.
const wayOut = () => { const e = document.getElementById(matchMedia('(pointer: coarse)').matches ? 'use' : 'up'); return e.getClientRects().length && +getComputedStyle(e).opacity > 0.9 ? e.textContent : ''; };
const standShown = async p => /Stand/.test(await p.evaluate(wayOut));
const mode = p => p.evaluate(() => __loft.mode);
const lane = p => p.evaluate(() => document.getElementById('lane').innerText.replace(/\s+/g, ' '));
const offer = p => p.evaluate(() => __loft.creatures.storyOffer()?.label ?? null);
const offered = (p, ms = 90000) => until(p, () => !!__loft.creatures.storyOffer(), null, ms);
const isOpen = p => p.evaluate(() => !!document.querySelector('.sbk.in'));
const opens = p => until(p, () => document.querySelector('.sbk.in'));
const shuts = p => until(p, () => !document.querySelector('.sbk'));
const walks = p => until(p, () => __loft.mode === 'walk');
const words = p => p.evaluate(() => document.querySelector('.sbk')?.innerText.replace(/\s+/g, ' ') ?? '');
const onShelf = p => p.evaluate(() => !!document.querySelector('.sbk.in .sbk-shelf'));
const kept = p => p.evaluate(() => localStorage.getItem('home.story'));
// Watches the seat's way out on every frame until told to stop, so a moment without it is caught.
const watchOut = way => { window.__out = { frames: 0, gone: 0 }; const tick = () => { if (!window.__out) return; if (__loft.mode === 'sit') { __out.frames++; if (__out.frames > 30 && !/Stand/.test(way())) __out.gone++; } requestAnimationFrame(tick); }; tick(); };
const guard = p => p.evaluate(`(${watchOut})(${wayOut})`);
const guarded = p => p.evaluate(() => { const o = window.__out; window.__out = null; return o; });
// The room's own frames over a second.
const frames = p => p.evaluate(() => new Promise(r => { const R = __loft.renderer, draw = R.render; let n = 0; R.render = function (s, c) { if (c === __loft.camera) n++; return draw.apply(this, arguments); }; setTimeout(() => { R.render = draw; r(n); }, 1000); }));

async function fire(b) {
  const { ctx, p, errs } = await house(b, SIZES['1280x720']);
  await p.evaluate(() => { const s = __loft.things.find(i => i.id === 'couch_east'); __loft.pos.set(s.at[0], s.at[2], -s.at[1]); });
  check('standing by the fire, BH-22 does not come to offer a story', !(await offered(p, 8000)));
  for (const seat of ['couch_east', 'couch_north', 'couch_south', 'beanbag']) {
    await walks(p); await p.evaluate(s => __loft.act(s), seat); await guard(p);
    const came = await offered(p), out = await guarded(p);
    check(`${seat}: BH-22 comes and offers a story, and opens nothing by itself`, came && !(await isOpen(p)) && await mode(p) === 'sit');
    check(`${seat}: Stand is on the screen all the while`, out.gone === 0 && out.frames > 30 && await standShown(p), JSON.stringify(out));
    if (seat === 'couch_east') check('it asks in the lane, and its prompt says what E does', /BH-22:? Want to hear a story from the Shahnameh\?/.test(await lane(p)) && await offer(p) === 'Hear a story', await lane(p));
    if (seat === 'beanbag') break;
    await p.keyboard.press('Escape');
    check(`${seat}: Esc stands me up, and the offer goes`, await walks(p) && await offer(p) === null);
  }
  await shot(p, 'fire-offer');
  await p.keyboard.press('KeyE');
  check('E takes it up: the shelf, at what BH-22 recommends', await opens(p) && /BH-22 recommends/.test(await words(p)));
  await p.waitForTimeout(700);
  const where = () => p.evaluate(() => __loft.creatures.bh22.pos.toArray().join()), said = await lane(p), was = await where();
  check('the room holds still under it', await frames(p) === 0 && was === await where());
  await p.keyboard.press('Enter'); await p.waitForTimeout(300); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(300);
  // What it said before may have gone from the lane by itself.
  const now = (await lane(p)).trim();
  check('and BH-22 says nothing new', said.includes(now), `${said} | ${now}`);
  check('it keeps where we stopped', await kept(p) === '{"at":{"id":"jamshid","part":1},"done":[]}', await kept(p));
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  check('Esc in a story goes back to the stories, with me still seated', await isOpen(p) && await mode(p) === 'sit' && await onShelf(p));
  // Held a little long, as a hand does.
  for (let i = 0; i < 5; i++) { await p.keyboard.down('Escape'); await p.waitForTimeout(120); } await p.keyboard.up('Escape');
  check('Esc there shuts it and leaves me on the seat, able to stand', await shuts(p) && await mode(p) === 'sit' && await until(p, () => +getComputedStyle(document.getElementById('up')).opacity > 0.9));
  check('the room moves again', await frames(p) > 0);
  check('BH-22 does not ask twice', !(await offered(p, 12000)));
  await p.keyboard.press('Escape'); await walks(p); await p.evaluate(() => __loft.act('couch_north'));
  check('the next time I sit it asks whether to read on, and names the story', await offered(p) && await offer(p) === 'Read on' && /Want to read on\? We stopped in The First Nowruz\./.test(await lane(p)), await lane(p));
  await p.keyboard.press('KeyE');
  check('and it opens there', await opens(p) && /2 of \d/.test(await words(p)));
  await p.keyboard.press('Escape'); await p.keyboard.press('Escape'); await shuts(p); await p.keyboard.press('Escape'); await walks(p);
  await p.evaluate(() => __loft.act('couch_south')); await offered(p);
  check('ignored, it goes back to its rounds and leaves me be', await until(p, () => !__loft.creatures.storyOffer(), null, 90000) && await mode(p) === 'sit' && !(await isOpen(p)));
  noErrors('fire', errs);
  await ctx.close();
}

// The storybook's own file on a bad line, lost while the house loads: BH-22 asks for it ever more slowly, and it never opens over something else.
async function line(b) {
  const FILE = '**/src/storybook.js', beside = p => p.evaluate(() => { __loft.pos.set(2.0, 0.05, -11.8); const r2 = __loft.creatures.bh22; r2.pos.set(2.3, 0, -11.5); Object.assign(r2, { state: 'pause', timer: 60, route: [] }); });
  {
    const ctx = await b.newContext(SIZES['1280x720']), p = await ctx.newPage(); let go; const held = new Promise(ok => { go = ok; });
    await p.route(FILE, async r => { await held; await r.continue().catch(() => {}); });
    await p.addInitScript(() => { window.__over = 0; (function look() { if (document.querySelector('.sbk') && document.getElementById('gate')?.classList.contains('gone')) window.__over++; requestAnimationFrame(look); })(); });
    await p.goto(`${BASE}/?auto&q=low`); await p.waitForFunction(() => document.getElementById('gate')?.classList.contains('gone'), null, { timeout: 120000 }); go();
    await until(p, () => performance.getEntriesByType('resource').some(e => e.name.includes('/talepics.js') && e.responseEnd)); await p.waitForTimeout(2500);
    check('its file here only once the house is open, nothing of it is seen over the house', await p.evaluate(() => __over) === 0, String(await p.evaluate(() => __over)));
    await ctx.close();
  }
  {
    const { ctx, p } = await house(b, SIZES['1280x720'], null, FILE), asked = []; let off = true;
    await p.route(FILE, r => { asked.push(Date.now()); return off ? r.abort() : r.continue(); });
    await p.evaluate(() => { const r2 = __loft.creatures.bh22; r2.pos.set(7, -0.45, -10.2); Object.assign(r2, { state: 'pause', timer: 1, route: [] }); __loft.act('couch_east'); });
    await p.waitForRequest(FILE, { timeout: 90000 }); await p.waitForTimeout(30000);
    check('with no connection BH-22 asks for the stories once more in half a minute, not over and over', asked.length === 2, asked.map(t => Math.round((t - asked[0]) / 1000)).join(' '));
    off = false; await p.keyboard.press('Escape'); await walks(p); await p.evaluate(() => __loft.act('couch_east'));
    check('sat down anew with the connection back, it offers a story', await offered(p));
    await ctx.close();
  }
  for (const [name, act, comes] of [
    ['walked off meanwhile, no book opens over my walk', async p => { const x = await p.evaluate(() => __loft.pos.toArray()); await p.keyboard.down('KeyD'); await until(p, x => Math.hypot(__loft.pos.x - x[0], __loft.pos.z - x[2]) > 1.6, x); }, false],
    ['the wardrobe opened meanwhile, no book opens over it', p => p.keyboard.press('KeyO'), false],
    ['still there, it opens, and a key let go under it is let go', p => p.keyboard.down('KeyD'), true],
  ]) {
    const { ctx, p, errs } = await house(b, SIZES['1280x720'], null, FILE); let go; const held = new Promise(ok => { go = ok; });
    await p.route(FILE, async r => { await held; await r.continue().catch(() => {}); });
    await beside(p);
    const label = await until(p, () => document.getElementById('prompt').classList.contains('on') && /Ask BH-22 for a story/.test(document.getElementById('prompt').textContent));
    await p.keyboard.press('KeyE');
    const told = await until(p, () => /The stories are on their way\./.test(document.getElementById('lane').innerText), null, 8000);
    await act(p); go();
    // Fetched whole, with all that it brings along.
    await until(p, () => performance.getEntriesByType('resource').some(e => e.name.includes('/talepics.js') && e.responseEnd)); const open = comes ? await opens(p) : await p.waitForTimeout(2500).then(() => isOpen(p));
    await p.keyboard.up('KeyD');
    check(name, label && open === comes, JSON.stringify({ label, open }));
    check('and that they are on their way is said', told, await lane(p));
    if (comes) {
      await p.waitForTimeout(500); await p.keyboard.press('Escape'); await shuts(p);
      const from = await p.evaluate(() => __loft.pos.toArray()); await p.waitForTimeout(1500);
      const gone = await p.evaluate(x => Math.hypot(__loft.pos.x - x[0], __loft.pos.z - x[2]), from);
      check('shut, I stand where I stood', gone < 0.05 && await mode(p) === 'walk', gone.toFixed(2));
    }
    noErrors('line', errs);
    await ctx.close();
  }
}

async function chair(b) {
  const { ctx, p, errs } = await house(b, SIZES['1280x720'], { at: { id: 'zal', part: 2 }, done: ['jamshid'] });
  check('no book lies on the side table', !(await p.evaluate(() => __loft.things.some(i => i.id === 'shah_book') || !!__loft.scene.getObjectByName('shah_book'))));
  await p.evaluate(() => __loft.act('read_chair'));
  check('the reading chair sits me down and opens the shelf, with no place kept', await opens(p) && await mode(p) === 'sit' && await p.evaluate(() => !!document.querySelector('.sbk-shelf')) && !/recommends|read on/i.test(await words(p)));
  await stands(p);
  const odd = [...await strays(p), ...await faults(p)];
  await p.keyboard.press('ArrowRight'); await p.keyboard.press('Enter'); await p.waitForTimeout(300); await p.keyboard.press('ArrowRight'); await stands(p);
  odd.push(...await strays(p), ...await faults(p));
  check('in the house too every button holds its words, and no style but its own reaches it', !odd.length, odd.slice(0, 6).join('; '));
  check('what BH-22 remembers is left as it was', await kept(p) === '{"at":{"id":"zal","part":2},"done":["jamshid"]}', await kept(p));
  await p.keyboard.press('Escape'); await p.waitForTimeout(1000);
  check('Esc in a story goes back to the shelf, and I stay in the chair', await isOpen(p) && await onShelf(p) && await mode(p) === 'sit');
  await p.keyboard.press('Escape');
  check('Esc there shuts it and gets me up', await shuts(p) && await walks(p));
  await p.evaluate(() => { __loft.act('read_chair'); __loft.stand(); });
  await walks(p); await p.waitForTimeout(1000);
  check('stood up while still sitting down, nothing opens', !(await isOpen(p)) && await mode(p) === 'walk');
  for (const seat of ['window_seat', 'egg_chair']) {
    await p.evaluate(s => __loft.act(s), seat);
    check(`${seat}: away from the fire Stand is on the screen too, and a click on it gets me up`, await until(p, () => document.getElementById('up').getClientRects().length) && await p.click('#up').then(() => walks(p)));
  }
  // I walk there, right through the house, before I sit.
  await p.evaluate(() => __loft.act('piano')); await until(p, () => __loft.mode === 'sit'); await p.waitForTimeout(1500);
  check('at the piano it keeps to the piano\'s own way out', await mode(p) === 'sit' && !(await standShown(p)));
  noErrors('chair', errs);
  await ctx.close();
}

async function onPhone(b) {
  for (const size of ['390x844', '844x390']) {
    const { ctx, p, errs } = await house(b, SIZES[size]);
    await p.evaluate(() => __loft.act('couch_east')); await guard(p);
    check(`phone ${size}: BH-22 offers a story`, await offered(p));
    await p.waitForTimeout(400);
    const out = await guarded(p), box = await p.evaluate(() => ['story', 'use'].map(id => { const e = document.getElementById(id), r = e.getBoundingClientRect(); return { says: e.textContent, w: r.width, h: r.height, in: r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, hit: document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === e }; }));
    check(`phone ${size}: Stand never leaves, before BH-22 comes or after`, out.gone === 0 && out.frames > 30 && box[1].says === 'Stand' && box[1].hit, JSON.stringify(out));
    check(`phone ${size}: the story has a button of its own beside it, both a thumb's size`, box[0].says === 'Hear a story' && box.every(x => x.in && x.hit && x.w >= 44 && x.h >= 44), JSON.stringify(box));
    check(`phone ${size}: nothing that only walks is left on the screen`, await p.evaluate(() => ![...document.querySelectorAll('.joy, [data-go]')].some(e => e.getClientRects().length)));
    await shot(p, `phone-${size}`);
    await p.tap('#story');
    check(`phone ${size}: it opens over everything`, await opens(p) && await p.evaluate(() => { const r = document.querySelector('.sbk').getBoundingClientRect(); return r.width === innerWidth && r.height === innerHeight; }));
    await p.waitForTimeout(600);
    await p.tap('.sbk-x');
    check(`phone ${size}: closed, I am on the seat with Stand to tap`, await shuts(p) && await mode(p) === 'sit' && await standShown(p));
    await p.tap('#use');
    check(`phone ${size}: and it stands me up`, await walks(p) && await until(p, () => document.getElementById('use').textContent !== 'Stand'));
    noErrors(`phone ${size}`, errs);
    await ctx.close();
  }
}

async function all14(b) {
  const done = ['jamshid', 'zahhak', 'zal', 'rudabeh', 'rakhsh', 'labours', 'kavus', 'sohrab', 'siavash', 'akvan', 'bizhan', 'esfandiyar', 'rostam'];
  const { ctx, p, errs } = await house(b, SIZES['1280x720'], { at: { id: 'chess', part: 99 }, done });
  const earned = () => p.evaluate(() => __loft.progress.has('tales'));
  await p.evaluate(() => __loft.act('couch_east')); await offered(p); await p.keyboard.press('KeyE'); await opens(p);
  await p.keyboard.press('ArrowRight'); await p.waitForTimeout(900);
  check('the last of the fourteen ends the whole book', /The whole book/i.test(await words(p)) && !/achievement/i.test(await words(p)));
  check('with no card shown while it is open', !(await earned()) && !/The Book of Kings/.test(await lane(p)));
  await p.keyboard.press('Escape'); await p.waitForTimeout(700);
  check('nor back at the stories', await onShelf(p) && !(await earned()) && !/The Book of Kings/.test(await lane(p)));
  await p.keyboard.press('Escape');
  check('shut, the achievement comes', await until(p, () => /The Book of Kings/.test(document.getElementById('lane').innerText) && !document.querySelector('.sbk'), null, 8000) && await earned());
  await p.waitForTimeout(700);
  const n = await p.evaluate(() => { const r = [...document.querySelectorAll('#lane .nt-ach')].find(e => /Book of Kings/.test(e.innerText))?.getBoundingClientRect(); return r ? { left: Math.round(r.left), top: Math.round(r.top) } : null; });
  check('at the top left, like the others', !!n && n.left >= 0 && n.left < 60 && n.top >= 0 && n.top < 220, JSON.stringify(n));
  await shot(p, 'all14');
  noErrors('all fourteen', errs);
  await ctx.close();
}

(async () => {
  const b = await launch(pw[WHICH], WHICH === 'chromium' ? { channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] } : {});
  try {
    for (const [name, run] of Object.entries({ layout, heads, turns, rush, keys, list, small, touch, calm, face, late, fire, line, chair, phone: onPhone, all14 })) if (want(name)) await run(b);
  } finally { await b.close(); }
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
