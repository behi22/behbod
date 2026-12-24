// The Shahnameh pieces in a real Chrome, at a desk and on phones.
//   LOFT_URL=http://127.0.0.1:8814 node test/shahnameh.js [outdir] [only]
const pw = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const { launch } = require('./quiet');
const OUT = process.argv[2] || 'test-output/shahnameh';
const ONLY = process.argv[3] || 'all';
require('fs').mkdirSync(OUT, { recursive: true });
const BASE = process.env.LOFT_URL || 'http://127.0.0.1:8810';
const URL = BASE + '/?auto&q=low';
const results = [], errs = [];
const check = (name, ok, detail = '') => { results.push(ok); console.log(`${name}: ${detail} ${ok ? 'PASS' : 'FAIL'}`); };
const want = part => ONLY === 'all' || ONLY.split(',').includes(part);
const DESK = { viewport: { width: 1280, height: 800 } };
const UPRIGHT = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const SIDEWAYS = { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true };
// Each wallpaper, its painting and what Settings calls it.
const WALLS = [['persepolis', 'jamshid-3', 'jamshid'], ['simorgh', 'zal-1', 'simorgh'], ['isfahan', 'rakhsh-1', 'rakhsh']];
const OUTSIDE = /youtube|google|gstatic|ytimg|ggpht|doubleclick|open-meteo/;

function watch(p, tag) {
  p.on('pageerror', e => errs.push(`${tag}: ${e.message}`));
  p.on('console', m => { if (m.type() === 'error' && !/favicon/.test(m.text()) && !OUTSIDE.test(m.location()?.url || '')) errs.push(`${tag}: ${m.text().slice(0, 160)}`); });
  p.on('response', r => { if (r.status() >= 400 && !OUTSIDE.test(r.url())) errs.push(`${tag}: http ${r.status()} ${r.url().slice(0, 120)}`); });
}
async function open(b, ctxOpts, tag) {
  const ctx = await b.newContext(ctxOpts), p = await ctx.newPage();
  watch(p, tag);
  await p.goto(URL);
  await p.waitForFunction(() => window.__loft && window.__loft.renderer.info.render.calls > 0, null, { timeout: 120000 });
  // BH-22 comes a while after the house.
  await p.waitForFunction(() => __loft.creatures.bh22.here, null, { timeout: 120000 });
  await p.evaluate(() => { const g = document.getElementById('gate'); if (g) g.style.display = 'none'; });
  await p.waitForTimeout(800);
  return { ctx, p };
}
const sit = async p => { await p.evaluate(() => __loft.useDesk()); await p.waitForFunction(() => document.querySelector('.dt.on'), null, { timeout: 15000 }); await p.waitForTimeout(700); };
const toast = p => p.evaluate(() => document.getElementById('toast').textContent);
// Where a named mesh's middle lands on the screen, and what the page has on top there.
const onScreen = (p, name) => p.evaluate(n => {
  let o = __loft.scene.getObjectByName(n);
  if (o && !o.geometry) o.traverse(c => { if (!o.geometry && c.geometry) o = c; });
  if (!o) return null;
  o.updateWorldMatrix(true, false);
  o.geometry.computeBoundingBox();
  const c = o.geometry.boundingBox.getCenter(o.position.clone()).applyMatrix4(o.matrixWorld).project(__loft.camera);
  const x = (c.x + 1) / 2 * innerWidth, y = (1 - c.y) / 2 * innerHeight, top = document.elementFromPoint(x, y);
  return { x, y, z: c.z, top: top ? top.tagName + (top.className ? '.' + String(top.className).split(' ')[0] : '') : null };
}, name);
const cmdShown = p => p.evaluate(() => getComputedStyle(document.getElementById('cmd')).display);
// With a story open whose names are the longest, the mouse on each piece of its line: do its name and the button apart?
const namesClear = async (p, reader) => {
  await p.evaluate(() => __loft.screens.desktop.readerGo('read:labours')); await p.evaluate(() => __loft.screens.desktop.readerGo('part:3')); await p.waitForTimeout(500);
  const n = await p.locator(`${reader} .rd-piece`).count(), over = [];
  let thin = Infinity, gap = Infinity;
  for (let i = 0; i < n; i++) {
    await p.hover(`${reader} .rd-piece[data-act="part:${i}"]`);
    const r = await p.evaluate(s => { const q = document.querySelector(s), box = x => q.querySelector(x).getBoundingClientRect(), w = box('[data-id=where]'), g = box('.rd-go'), v = q.getBoundingClientRect(), k = v.width / q.offsetWidth, f = box('.rd-flow'); return { say: q.querySelector('[data-id=where]').textContent, gap: g.left - w.right, up: w.top - f.bottom, thin: box('.rd-piece').width / k }; }, reader);
    thin = Math.min(thin, r.thin); gap = Math.min(gap, r.gap);
    if (r.gap < 4 || r.up < -2 || !r.say.startsWith(`Part ${i + 1}: `)) over.push(r.say);
  }
  return { ok: n > 8 && !over.length && thin >= 23, say: `${n} pieces, the thinnest ${thin.toFixed(0)}, the nearest name ${gap.toFixed(0)} off ${over.join(' / ')}` };
};
// Does something and looks at every frame until it is over: how much of a painting is in its place, the one before or the new one.
const darkest = async (p, reader, act) => {
  await p.evaluate(s => {
    const q = document.querySelector(s), clear = e => +getComputedStyle(e).opacity, seen = window.__place = [];
    const look = () => {
      if (window.__place !== seen) return;
      const main = q.querySelector('.rd-pic[data-main]'), was = q.querySelector('.rd-was');
      const now = main?.querySelector('img') ? clear(main.querySelector('img')) : 0, ground = main && !/, 0\)$|transparent/.test(getComputedStyle(main).backgroundColor);
      seen.push(Math.max(now, was?.querySelector('img') && !ground ? clear(was) * clear(was.querySelector('img')) : 0));
      requestAnimationFrame(look);
    };
    look();
  }, reader);
  await act();
  return p.evaluate(() => { const seen = window.__place; window.__place = null; return { least: Math.min(...seen), frames: seen.length }; });
};
// A story opened with its next two paintings held back; `come(n)` lets one through.
const slowLine = async (ctx, p, story, arrived) => {
  const lets = {}, urls = [1, 2].map(n => `**/assets/shah/tales/${story}-${n}*`);
  for (const [i, url] of urls.entries()) { const held = new Promise(r => { lets[i + 1] = r; }); await ctx.route(url, r => held.then(() => r.continue()).catch(() => {})); }
  await p.evaluate(s => __loft.screens.desktop.readerGo(`read:${s}`), story);
  await arrived();
  return { come: n => lets[n](), done: async () => { lets[1](); lets[2](); for (const url of urls) await ctx.unroute(url); } };
};
// Enter held down on the button that has the focus, as a keyboard repeats it.
const holdEnter = async p => { for (let i = 0; i < 8; i++) { await p.keyboard.down('Enter'); await p.waitForTimeout(40); } await p.keyboard.up('Enter'); await p.waitForTimeout(150); };
const type = async (p, text) => { await p.keyboard.type(text); await p.keyboard.press('Enter'); await p.waitForTimeout(150); };
const termLines = p => p.evaluate(() => __loft.screens.desktop.term.lines.slice());

(async () => {
  const b = await launch(pw.chromium, { channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
  const NOTE_SAY = 'Ferdowsi, about 1010: "Whoever knows is strong; with knowledge an old heart grows young."';

  if (want('note') || want('terminal')) {
    const { ctx, p } = await open(b, DESK, 'desk');
    await sit(p);
    if (want('note')) {
      const at = await onScreen(p, 'ferdowsi_note'), tattoo = await onScreen(p, 'postit');
      check('the Ferdowsi note is on the monitor, in view and not under the desktop', at && at.z < 1 && at.x > 0 && at.x < 1280 && at.y > 0 && at.y < 800 && at.top === 'CANVAS', JSON.stringify(at));
      check('it sits beside the tattoo post-it, nearer the middle', at && tattoo && at.x < tattoo.x && tattoo.x - at.x < 200 && Math.abs(at.y - tattoo.y) < 40, `note x ${at?.x.toFixed(0)}, tattoo x ${tattoo?.x.toFixed(0)}`);
      await p.screenshot({ path: `${OUT}/note-desk.png` });
      await p.mouse.click(at.x, at.y); await p.waitForTimeout(250);
      check('a click on it gives the line in English', (await toast(p)) === NOTE_SAY, await toast(p));
    }
    if (want('terminal')) {
      await type(p, 'ferdowsi');
      let lines = await termLines(p);
      check('ferdowsi prints the couplet, its sound and its meaning', lines.includes('  توانا بود هر که دانا بود') && lines.includes('  ze danesh del-e pir borna bovad') && lines.at(-1) === '   with knowledge an old heart grows young."', lines.slice(-7).join(' | '));
      await type(p, 'nowruz');
      lines = await termLines(p);
      const nz = lines.slice(-3);
      check('nowruz counts down to the spring equinox', /^Nowruz 14\d\d begins at the spring equinox:$/.test(nz[0]) && / in Vancouver, \d\d:\d\d in Tehran\.$/.test(nz[1]) && /to go\.$/.test(nz[2]), nz.join(' | '));
      await type(p, 'help');
      lines = await termLines(p);
      const help = lines.slice(lines.lastIndexOf('$ help') + 1);
      check('help lists them, every line fitting the terminal', help.join(' ').includes('ferdowsi') && help.join(' ').includes('nowruz') && help.join(' ').includes('story') && help.every(l => l.length <= 66), help.map(l => l.length).join(' '));
      // The seated view's own lines are drawn by the page: none runs past the window's right edge.
      const over = await p.evaluate(() => { const w = document.querySelector('.dt-win[data-app="terminal"]').getBoundingClientRect(); return [...document.querySelectorAll('.dt-term div')].filter(d => { const r = document.createRange(); r.selectNodeContents(d); const q = r.getBoundingClientRect(); return q.right > w.right + 1; }).map(d => d.textContent); });
      check('no terminal line runs past its window', over.length === 0, over.join(' | ') || 'none');
      await p.screenshot({ path: `${OUT}/terminal.png` });
    }
    await ctx.close();
  }

  if (want('plaques')) {
    const { ctx, p } = await open(b, DESK, 'plaques');
    // Each plaque's reading spot as the house has it, wherever it stands.
    for (const [id, title, game] of [['plaque_chess', 'The riddle of chess', 'Play holochess'], ['plaque_nard', "Bozorgmehr's answer", 'Play backgammon']]) {
      const spot = await p.evaluate(i => __loft.things.find(t => t.id === i).at, id);
      await p.evaluate(([x, y, z]) => { __loft.pos.set(x, z + 0.05, -y); }, spot);
      await p.waitForTimeout(1500);
      const label = await p.evaluate(() => [document.getElementById('prompt').classList.contains('on'), document.getElementById('prompt').lastChild.nodeValue]);
      check(`${id}: E reads the plaque here`, label[0] && label[1] === 'Read the plaque', label.join(' '));
      const at = await onScreen(p, id);
      check(`${id}: the plaque is in view from there`, at && at.z < 1 && at.x > 0 && at.x < 1280 && at.y > 0 && at.y < 800, JSON.stringify(at));
      await p.screenshot({ path: `${OUT}/${id}.png` });
      await p.keyboard.press('KeyE'); await p.waitForTimeout(400);
      if (id === 'plaque_chess') {
        // The chess plaque opens up close on a brass card in the middle, with its game one press away.
        const card = await p.evaluate(async () => {
          const c = document.querySelector('.plq'), { PLAQUES } = await import('./src/pure/shahnameh.js');
          if (!c) return null;
          const r = c.getBoundingClientRect();
          return { title: c.querySelector('h2').textContent, fa: c.querySelector('.plq-fa').textContent, text: c.querySelector('p').textContent === PLAQUES.plaque_chess.text,
            buttons: [...c.querySelectorAll('button')].map(b => b.textContent), mid: Math.abs((r.left + r.right) / 2 - innerWidth / 2) < 2 && Math.abs((r.top + r.bottom) / 2 - innerHeight / 2) < 2,
            focused: document.activeElement?.textContent };
        });
        check(`${id}: E opens the brass card in the middle with the whole story`, card && card.title === title.toUpperCase() && card.fa === 'شطرنج' && card.text && card.mid, JSON.stringify(card));
        check(`${id}: Play holochess or Close, Play first`, card && card.buttons.join() === 'Play holochess,Close' && card.focused === 'Play holochess', card && card.buttons.join());
        const f1 = await p.evaluate(() => __loft.renderer.info.render.frame); await p.waitForTimeout(500);
        check(`${id}: the room holds still behind it`, (await p.evaluate(() => __loft.renderer.info.render.frame)) === f1);
        await p.screenshot({ path: `${OUT}/${id}-card.png` });
        const p0 = await p.evaluate(() => __loft.pos.toArray());
        await p.keyboard.down('KeyW'); await p.waitForTimeout(400); await p.keyboard.up('KeyW');
        await p.keyboard.press('Escape'); await p.waitForTimeout(300);
        const f2 = await p.evaluate(() => __loft.renderer.info.render.frame); await p.waitForTimeout(400);
        const p1 = await p.evaluate(() => __loft.pos.toArray());
        check(`${id}: keys stay with the card, so W held over it walks nowhere`, Math.hypot(p1[0] - p0[0], p1[2] - p0[2]) < 0.01, `${p0.map(v => v.toFixed(2))} to ${p1.map(v => v.toFixed(2))}`);
        check(`${id}: Esc closes it and the room moves again`, !(await p.evaluate(() => document.querySelector('.plq'))) && (await p.evaluate(() => __loft.renderer.info.render.frame)) > f2);
        await p.keyboard.press('KeyE'); await p.waitForTimeout(400);
        await p.click('.plq button:text("Play holochess")');
        await p.waitForSelector('.g-overlay .g-ch-pick', { timeout: 20000 }).catch(() => {});
        check(`${id}: Play holochess opens the game at its levels`, await p.evaluate(() => !document.querySelector('.plq') && !!document.querySelector('.g-overlay .g-ch-pick')));
        await p.keyboard.press('Escape'); await p.waitForTimeout(400);
      } else {
        const said = await toast(p);
        check(`${id}: it tells the story`, said.startsWith(title + '. ') && said.length > 150, said.slice(0, 80));
      }
      // A step to the game's own spot, and the game is still the one offered there.
      const g = await p.evaluate(gl => { const it = __loft.meta.interact.find(i => i.label === gl); __loft.pos.set(it.at[0], it.at[2] + 0.05, -it.at[1]); return it.id; }, game);
      await p.waitForTimeout(900);
      const there = await p.evaluate(() => document.getElementById('prompt').lastChild.nodeValue);
      check(`${id}: the ${g} spot still offers the game`, there === game, there);
    }
    await ctx.close();
  }

  if (want('reader') || want('wallpaper')) {
    const { ctx, p } = await open(b, DESK, 'desk-apps');
    await p.evaluate(() => { try { localStorage.removeItem('home.wallpaper'); } catch (e) { /* none */ } });
    await sit(p);
    if (want('reader')) {
      const READER = '.dt-win[data-app="shahnameh"] .rd', at = () => p.evaluate(() => { const r = __loft.screens.desktop.reader; return `${r.story} ${r.part}`; });
      const arrived = () => p.waitForFunction(s => { const im = [...document.querySelectorAll(`${s} .rd-pic:not(.rd-was) img`)].filter(i => { const q = i.parentNode.getBoundingClientRect(), v = document.querySelector(s).getBoundingClientRect(); return q.bottom > v.top && q.top < v.bottom; }); return im.length && im.every(i => i.complete && i.naturalWidth && i.classList.contains('here')); }, READER, { timeout: 10000 }).then(() => true, () => false);
      await p.click('.dt-icon[aria-label="Open Shahnameh"]'); await p.waitForTimeout(400);
      const r = await p.evaluate(s => { const w = document.querySelector('.dt-win[data-app="shahnameh"]'), cards = [...w.querySelectorAll('.rd-card')]; return { focus: w.classList.contains('focus'), head: w.querySelector('h2').textContent, names: cards.map(c => c.querySelector('b').textContent.replace(/\n/g, ' ')), fa: cards.every(c => c.querySelector('[lang=fa]')?.textContent), lines: cards.every(c => c.getAttribute('aria-label').startsWith(c.querySelector('b').textContent.replace(/\n/g, ' ') + '. ')), pics: new Set(cards.map(c => c.querySelector('img').src)).size }; }, READER);
      check('the Shahnameh opens from the dock on its fourteen stories, each with its painting, both names and a line', r.focus && r.names.length === 14 && r.names[1] === 'Zahhak and Kaveh' && r.fa && r.lines && r.pics === 14, JSON.stringify(r));
      check('the paintings in view arrive', await arrived());
      await p.screenshot({ path: `${OUT}/reader-all.png` });
      // The browser made larger: the same page, its paintings sharper.
      const files = () => p.evaluate(s => [...document.querySelectorAll(`${s} .rd-card img`)].slice(0, 4).map(i => i.src.match(/cover(-\w)?/)[1] || 'full').join(), READER);
      const smallOnes = await files();
      await p.setViewportSize({ width: 2400, height: 1300 }); await p.waitForTimeout(1500);
      const largeOnes = await files(), stillUp = await arrived();
      await p.setViewportSize(DESK.viewport); await p.waitForTimeout(700);
      check('with the browser made larger its paintings come sharper', smallOnes === '-t,-t,-t,-t' && /-m/.test(largeOnes) && stillUp, `${smallOnes}, then ${largeOnes}`);
      // Scrolled to its foot and into a story there, then back: the list is where it was.
      await p.mouse.move(640, 400); await p.mouse.wheel(0, 4000); await p.waitForTimeout(400);
      const foot = await p.evaluate(s => document.querySelector(`${s} .rd-flow`).scrollTop, READER);
      await p.click(`${READER} .rd-card[data-act="read:chess"]`); await p.waitForTimeout(500);
      check('a story opens at its first part, with its painting', (await at()) === 'chess 0' && await arrived(), await at());
      await p.click(`${READER} [data-act="contents"]`); await p.waitForTimeout(400);
      const kept = await p.evaluate(s => document.querySelector(`${s} .rd-flow`).scrollTop, READER);
      check('back at all the stories the list is where it was left', foot > 300 && Math.abs(kept - foot) < 3, `${foot.toFixed(0)}, then ${kept.toFixed(0)}`);
      // The parts: the button says what comes next, the line opens any of them, the last one leads into the next story.
      await p.evaluate(() => __loft.screens.desktop.readerGo('read:sohrab')); await p.waitForTimeout(400);
      const next = await p.evaluate(s => document.querySelector(`${s} .rd-go`).getAttribute('aria-label'), READER);
      await p.click(`${READER} .rd-go`); await p.waitForTimeout(400);
      const one = await p.evaluate(s => { const r = document.querySelector(s); return { h: r.querySelector('h3').textContent.replace(/\n/g, ' '), where: r.querySelector('[data-id=where]').textContent, said: document.querySelector('.dt-live').textContent, own: !!r.querySelector('.rd-said'), scrolls: r.querySelector('.rd-flow').scrollHeight - r.querySelector('.rd-flow').clientHeight }; }, READER);
      check('Next turns to the part it named, and a screen reader hears which', next === `Next part: ${one.h}` && one.where === 'Part 2 of 8' && one.said === `Rostam and Sohrab. Part 2 of 8: ${one.h}` && !one.own, JSON.stringify({ next, ...one }));
      await p.hover(`${READER} .rd-piece[data-act="part:7"]`); await p.waitForTimeout(100);
      const named = await p.evaluate(s => document.querySelector(`${s} [data-id=where]`).textContent, READER);
      await p.click(`${READER} .rd-piece[data-act="part:7"]`); await p.waitForTimeout(400);
      const opened = await at();
      // In the longest story the names are longest and the pieces shortest: a name stays clear of the way on.
      const clear = await namesClear(p, READER);
      check('the name of the piece under the mouse stays clear of the button beside it, and each piece is wide enough to hit', clear.ok, clear.say);
      await p.evaluate(() => __loft.screens.desktop.readerGo('read:sohrab')); await p.evaluate(() => __loft.screens.desktop.readerGo('part:7')); await p.waitForTimeout(400);
      check('a piece of the line says its part and opens it', /^Part 8: /.test(named) && opened === 'sohrab 7', `${named}, then ${opened}`);
      const over = await p.evaluate(s => document.querySelector(`${s} .rd-go`).getAttribute('aria-label'), READER);
      await p.click(`${READER} .rd-go`); await p.waitForTimeout(400);
      check('past the last part the next story starts', over === 'Next story: Siavash and the Fire' && (await at()) === 'siavash 0', `${over}, then ${await at()}`);
      const dark = await darkest(p, READER, async () => { await p.click(`${READER} .rd-go`); await p.waitForTimeout(1200); });
      check('a page turns from painting to painting, never through dark', dark.least > 0.95 && dark.frames > 10, JSON.stringify(dark));
      // A slow line: the third part is turned to before the second's painting is here, and that one comes first.
      const slow = await slowLine(ctx, p, 'rakhsh', arrived);
      const quick = await darkest(p, READER, async () => {
        await p.click(`${READER} .rd-go`); await p.waitForTimeout(150); await p.click(`${READER} .rd-go`); await p.waitForTimeout(150);
        slow.come(1); await p.waitForTimeout(1200);
      });
      const waiting = await p.locator(`${READER} .rd-was`).count();
      const last = await darkest(p, READER, async () => { slow.come(2); await arrived(); await p.waitForTimeout(800); });
      await slow.done();
      const under = await p.locator(`${READER} .rd-was`).count();
      check('two quick turns on a slow line keep the old painting up until the last one is in, then let it go', (await at()) === 'rakhsh 2' && quick.least > 0.95 && last.least > 0.95 && waiting === 1 && under === 0, JSON.stringify({ quick, waiting, last, under }));
      // The page laid out anew, here for a narrower browser, with its painting up and with it still on the way.
      const slower = await slowLine(ctx, p, 'zahhak', arrived), narrow = async () => { await p.setViewportSize({ width: 700, height: 800 }); await p.waitForTimeout(800); };
      const still = await darkest(p, READER, narrow);
      await p.setViewportSize(DESK.viewport); await p.waitForTimeout(800);
      const coming = await darkest(p, READER, async () => { await p.click(`${READER} .rd-go`); await p.waitForTimeout(150); await narrow(); });
      await slower.done(); await p.setViewportSize(DESK.viewport); await p.waitForTimeout(800);
      check('a page laid out anew keeps a painting up too, its own or the one before', still.least > 0.95 && coming.least > 0.95, JSON.stringify({ still, coming }));
      // Enter held down on a focused button presses it once, Space too, and neither goes to the terminal behind.
      const front = () => p.evaluate(() => __loft.screens.desktop.st.focus);
      await p.evaluate(() => __loft.screens.desktop.readerGo('read:siavash')); await p.waitForTimeout(200);
      await p.focus(`${READER} .rd-go`); await holdEnter(p);
      const entered = [await at(), await front()];
      await p.focus(`${READER} [data-act="contents"]`); await p.keyboard.press('Space'); await p.waitForTimeout(200);
      entered.push(await at(), await front());
      check('Enter held on Next turns one page and Space on All stories opens them, the Shahnameh still in front', entered.join() === 'siavash 1,shahnameh,null 0,shahnameh', entered.join());
      // An arrow held down turns one page.
      await p.evaluate(() => __loft.screens.desktop.readerGo('read:siavash')); await p.waitForTimeout(200);
      for (let i = 0; i < 6; i++) await p.keyboard.down('ArrowRight');
      await p.keyboard.up('ArrowRight'); await p.waitForTimeout(150);
      const held = await at();
      check('an arrow held down turns one page, not all of them', held === 'siavash 1', held);
      await p.keyboard.press('ArrowLeft'); await p.waitForTimeout(150);
      // The keys: on, back, all the stories, along them, into one; a letter still goes to the terminal.
      const seen = [];
      for (const k of ['ArrowRight', 'ArrowRight', 'ArrowLeft', 'End', 'Home', 'Backspace', 'ArrowRight', 'ArrowRight', 'Enter']) { await p.keyboard.press(k); await p.waitForTimeout(120); seen.push(await at()); }
      check('the keys turn the parts, go back to the stories and open one', seen.join(', ') === 'siavash 1, siavash 2, siavash 1, siavash 6, siavash 0, null 0, null 0, null 0, akvan 0', seen.join(', '));
      check('its page has no words cut and no Tab stop', await p.evaluate(s => { const r = document.querySelector(s), q = r.getBoundingClientRect(); return [...r.querySelectorAll('button')].every(b => b.tabIndex === -1) && [...r.querySelectorAll('.rd-t')].every(t => { const x = t.getBoundingClientRect(); return x.left >= q.left - 1 && x.right <= q.right + 1; }); }, READER));
      await arrived(); await p.screenshot({ path: `${OUT}/reader-part.png` });
      // The calculator open behind it keeps quiet while a story is read.
      await p.click('.dt-icon[aria-label="Open Calculator"]'); await p.waitForTimeout(200);
      await p.click('.dt-icon[aria-label="Open Shahnameh"]'); await p.waitForTimeout(200);
      await p.keyboard.press('ArrowRight'); await p.waitForTimeout(150);
      await p.evaluate(() => __loft.screens.desktop.changed()); await p.waitForTimeout(150);
      const spoken = await p.evaluate(() => document.querySelector('.dt-live').textContent);
      check('the page just turned to stays the last thing said, a calculator open behind it or not', spoken.startsWith('Rostam and the Akvan Div. Part 2 of '), spoken);
      await p.keyboard.type('hi'); await p.waitForTimeout(200);
      const typed = await p.evaluate(() => [__loft.screens.desktop.st.focus, __loft.screens.desktop.term.input]);
      check('a letter still goes to the terminal', typed.join() === 'terminal,hi', typed.join());
      for (let i = 0; i < 2; i++) await p.keyboard.press('Backspace');
      // The monitor shows the same page with the same painting: its colours are there, not only the painting's own ground.
      await p.click('.dt-icon[aria-label="Open Shahnameh"]'); await p.waitForTimeout(1500);
      const colours = await p.evaluate(() => { const w = __loft.screens.desktop.st.wins.at(-1), g = __loft.screens.textures.main.image.getContext('2d'), d = g.getImageData(w.x + 10, w.y + 60, 300, 400).data, s = new Set(); for (let i = 0; i < d.length; i += 64) s.add(`${d[i] >> 4} ${d[i + 1] >> 4} ${d[i + 2] >> 4}`); return [w.app, s.size]; });
      check('the monitor has it in front, its painting too', colours[0] === 'shahnameh' && colours[1] > 60, colours.join(' '));
      // A painting that is not there leaves its own ground, and nothing broken.
      await ctx.route('**/assets/shah/tales/bizhan-*', r => r.abort());
      const had = errs.length;
      await p.evaluate(() => __loft.screens.desktop.readerGo('read:bizhan'));
      await p.waitForFunction(r => !document.querySelector(`${r} .rd-was, ${r} .rd-pic[data-main] img`), READER, { timeout: 5000 }).catch(() => {});
      const bare = await p.evaluate(s => { const r = document.querySelector(s); return [r.querySelectorAll('.rd-pic:not(.rd-was) img').length, r.querySelector('h3').textContent, r.querySelectorAll('.rd-was').length]; }, READER);
      errs.length = had;
      check('a painting that does not come leaves the page as it is', bare[0] === 0 && bare[1].length > 2 && bare[2] === 0, bare.join(' | '));
      await ctx.unroute('**/assets/shah/tales/bizhan-*');
      // Escape: out of the story, not out of the chair, however long it is held; from the list it stands up as before.
      const place = () => p.evaluate(s => [document.querySelectorAll(`${s} .rd-card`).length, __loft.mode, !!document.querySelector('.dt.on')].join(), READER);
      await p.keyboard.down('Escape'); await p.keyboard.down('Escape'); await p.keyboard.up('Escape'); await p.waitForTimeout(300);
      const list = await place(), seated = await p.evaluate(() => __loft.mode);
      await p.keyboard.press('Escape');
      await p.waitForFunction(() => __loft.mode === 'walk', null, { timeout: 15000 }).catch(() => {});
      const up = await place();
      check('Escape in a story goes back to all fourteen, and only from there does it stand up', list === `14,${seated},true` && up === '0,walk,false', `${list}, then ${up}`);
      await sit(p);
      // The window's own close button still closes the window, a story open or not.
      await p.evaluate(() => __loft.screens.desktop.readerGo('read:zal')); await p.waitForTimeout(200);
      await p.click('.dt-win[data-app="shahnameh"] .dt-dot'); await p.waitForTimeout(300);
      check('its close button closes the window from inside a story', await p.evaluate(() => !document.querySelector('.dt-win[data-app="shahnameh"]') && !!document.querySelector('.dt.on')));
      await p.evaluate(() => __loft.screens.desktop.readerGo('contents')); await p.waitForTimeout(200);
    }
    if (want('wallpaper')) {
      await p.click('.dt-icon[aria-label="Open Settings"]'); await p.waitForTimeout(300);
      const before = await p.evaluate(() => getComputedStyle(document.querySelector('.dt')).backgroundImage.slice(0, 30));
      // A pixel of the monitor's own picture left of the terminal, clear of every window and the dock.
      const monitorPixel = () => [...__loft.screens.textures.main.image.getContext('2d').getImageData(20, 500, 1, 1).data.slice(0, 3)];
      const plainPx = await p.evaluate(monitorPixel);
      const pills = await p.evaluate(() => [...document.querySelectorAll('.dt-win[data-app="settings"] .dt-pill')].map(b => b.textContent).slice(-4));
      check('Settings offers the wallpapers', pills.join() === 'plain,jamshid,simorgh,rakhsh', pills.join(' '));
      for (const [id, pic, said] of WALLS) {
        await p.click(`.dt-win[data-app="settings"] .dt-pill:text-is("${said}")`); await p.waitForTimeout(700);
        const s = await p.evaluate(() => [__loft.screens.desktop.wallpaper, getComputedStyle(document.querySelector('.dt')).backgroundImage.match(/tales\/(\w+-(?:cover|\d+))/)?.[1], localStorage.getItem('home.wallpaper'), [...document.querySelectorAll('.dt-win[data-app="settings"] .dt-pill.on')].map(b => b.textContent).join()]);
        await p.waitForTimeout(700);
        const px = await p.evaluate(monitorPixel);
        check(`${id}: its painting behind the windows, kept, lit in Settings, and on the monitor`, s[0] === id && s[1] === pic && s[2] === id && s[3].split(',').includes(said) && px.join() !== plainPx.join(), `${s.slice(0, 3).join(' | ')} | lit ${s[3]} | monitor ${px.join(',')}`);
        await p.screenshot({ path: `${OUT}/wall-${id}.png` });
      }
      await p.click('.dt-win[data-app="settings"] .dt-pill:text-is("plain")'); await p.waitForTimeout(1200);
      const plain = await p.evaluate(() => [localStorage.getItem('home.wallpaper'), getComputedStyle(document.querySelector('.dt')).backgroundImage.slice(0, 30)]);
      const back = await p.evaluate(monitorPixel);
      check('plain goes back to the old background, on the monitor too', plain[0] === 'plain' && before.startsWith('radial-gradient') && plain[1] === before && back.every((v, i) => Math.abs(v - plainPx[i]) <= 3), `${before} | ${plain.join(' ')} | monitor ${back.join(',')} was ${plainPx.join(',')}`);
    }
    await ctx.close();
  }

  if (want('haftkhan')) {
    const { ctx, p } = await open(b, DESK, 'haftkhan');
    await p.evaluate(() => { try { localStorage.removeItem('home.games'); } catch (e) { /* none */ } });
    await sit(p);
    await p.click('.dt-icon[aria-label="Open Games"]'); await p.waitForTimeout(400);
    const L = await p.evaluate(() => { const w = document.querySelector('.dt-win[data-app="games"]'), q = w.getBoundingClientRect(); return { cards: w.querySelectorAll('.dt-card').length, pics: w.querySelectorAll('canvas.dt-pic').length, buttons: [...w.querySelectorAll('.dt-pill')].map(b => b.textContent).join(), fit: [...w.querySelectorAll('.dt-pill, .dt-card')].every(e => { const r = e.getBoundingClientRect(); return r.left >= q.left - 1 && r.right <= q.right + 1 && r.bottom <= q.bottom + 1; }), titles: [...w.querySelectorAll('.dt-t')].map(t => t.textContent).filter(t => /Haft|Paddle|Orbit|Bug/.test(t)).join() }; });
    check('the Games app: four cards side by side, Haft Khan the fourth', L.cards === 4 && L.pics === 4 && L.buttons === 'Easy,Normal,Hard,Play,Play,Play' && L.fit && L.titles === 'Paddle Duel,Orbit,Bug Hunt,Haft Khan', JSON.stringify(L));
    await p.screenshot({ path: `${OUT}/games-launcher.png` });
    await p.click('.dt-win[data-app="games"] .dt-pill:text-is("Play") >> nth=2'); await p.waitForSelector('canvas.dt-game'); await p.waitForTimeout(300);
    const G = fn => p.evaluate(fn);
    check('Haft Khan starts on the first labour, its words shown', await G(() => { const g = __loft.screens.desktop.games.playing; return g.id === 'haftkhan' && g.st.phase === 'intro' && g.st.labour === 0; }), await G(() => __loft.screens.desktop.games.status()));
    await p.screenshot({ path: `${OUT}/khan-intro.png` });
    // Space skips the words; then the lion, held in the ring, is struck by Space, by a click on the picture, and by Enter.
    await p.waitForTimeout(500); await p.keyboard.press('Space'); await p.waitForTimeout(150);
    const ring = () => G(() => { const r = __loft.screens.desktop.games.playing.st.r; Object.assign(r, { x: 280, wait: 0, cool: 0, speed: 0 }); });
    await ring(); await p.keyboard.press('Space'); await p.waitForTimeout(120);
    await ring();
    const box = await p.evaluate(() => { const r = document.querySelector('canvas.dt-game').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height * 0.9]; });
    await p.mouse.click(box[0], box[1]); await p.waitForTimeout(120);
    await ring(); await p.screenshot({ path: `${OUT}/khan-lion.png` }); await p.keyboard.press('Enter'); await p.waitForTimeout(150);
    const lion = await G(() => { const g = __loft.screens.desktop.games.playing; return [g.st.phase, g.st.labour, g.st.score, __loft.screens.desktop.term.input, __loft.mode]; });
    check('Space, a click and Enter each strike the lion once; the third drives it off; nothing leaks to the terminal', lion[0] === 'won' && lion[2] >= 100 && lion[3] === '' && lion[4] === 'desk', lion.join(' | '));
    // On into the desert: the mouse walks Rostam after the ram.
    await p.waitForFunction(() => __loft.screens.desktop.games.playing.st.labour === 1, null, { timeout: 4000 }).catch(() => {});
    await p.waitForTimeout(600); await p.keyboard.press('Space');
    await p.waitForFunction(() => __loft.screens.desktop.games.playing.st.phase === 'play', null, { timeout: 3000 }).catch(() => {});
    const x0 = await G(() => __loft.screens.desktop.games.playing.st.r.rx);
    const area = await p.evaluate(() => { const r = document.querySelector('canvas.dt-game').getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; });
    const k = Math.min(area[2] / 720, area[3] / 420), ox = area[0] + (area[2] - 720 * k) / 2, oy = area[1] + (area[3] - 420 * k) / 2;
    await p.mouse.move(ox + 620 * k, oy + 380 * k); await p.waitForTimeout(1500);
    const x1 = await G(() => __loft.screens.desktop.games.playing.st.r.rx);
    check('the desert: Rostam walks to the mouse', x1 - x0 > 150 && Math.abs(x1 - 620) < 40, `${x0.toFixed(0)} -> ${x1.toFixed(0)}`);
    await p.screenshot({ path: `${OUT}/khan-desert.png` });
    // Every labour's picture, one after another, and the end: lives run out, the score is kept as the best.
    for (let i = 2; i < 7; i++) {
      await p.evaluate(n => { const st = __loft.screens.desktop.games.playing.st; st.labour = n - 1; st.phase = 'won'; st.t = 9; }, i);
      await p.waitForFunction(() => { const st = __loft.screens.desktop.games.playing.st; return st.phase === 'intro' && st.t > 0.45; }, null, { timeout: 5000 }).catch(() => {});
      await p.keyboard.press('Space');
      await p.waitForFunction(() => __loft.screens.desktop.games.playing.st.phase === 'play', null, { timeout: 4000 }).catch(() => {});
      const now = await G(() => [__loft.screens.desktop.games.playing.st.labour, __loft.screens.desktop.games.playing.st.phase]);
      if (now[0] !== i || now[1] !== 'play') check(`labour ${i + 1} opens`, false, now.join(' '));
      await p.screenshot({ path: `${OUT}/khan-${i + 1}.png` });
    }
    await G(() => { const st = __loft.screens.desktop.games.playing.st; st.lives = 1; st.score = 333; st.r.rock = { x: st.r.rx, t: 0.84 }; st.r.open = 0; });
    await p.waitForFunction(() => __loft.screens.desktop.games.playing.done, null, { timeout: 3000 }).catch(() => {});
    const end = await G(() => [__loft.screens.desktop.games.playing.note, __loft.screens.desktop.games.playing.record, localStorage.getItem('home.games')]);
    check('out of lives: Rostam rests, a new best kept in the browser', end[0] === 'Rostam rests' && end[1] === true && JSON.parse(end[2] || '{}').haftkhan === 333, end.join(' | '));
    await p.screenshot({ path: `${OUT}/khan-end.png` });
    await p.click('.dt-win[data-app="games"] .dt-pill:text-is("← Games")'); await p.waitForTimeout(300);
    const best = await G(() => [...document.querySelectorAll('.dt-win[data-app="games"] .dt-t')].map(t => t.textContent).filter(s => /^best score|^no best/.test(s)).join());
    check('its card shows the best', best.split(',').includes('best score 333'), best);
    await ctx.close();
  }

  if (want('bh22')) {
    const { ctx, p } = await open(b, DESK, 'bh22');
    const near = () => p.evaluate(() => document.getElementById('prompt').lastChild.nodeValue);
    // On my feet by the fire, BH-22 beside me, its turn to talk.
    await p.evaluate(() => { const l = __loft; l.pos.set(2.0, 0.05, -11.8); l.creatures.bh22.pos.set(2.3, 0, -11.5); });
    await p.waitForTimeout(900);
    const label = await near();
    await p.keyboard.press('KeyE');
    const opened = await p.waitForFunction(() => /BH-22 recommends/.test(document.querySelector('.sbk')?.innerText || ''), null, { timeout: 20000 }).then(() => true, () => false);
    check('by the fire, asking BH-22 for a story opens the storybook at what it recommends', label === 'Ask BH-22 for a story' && opened, label);
    await p.keyboard.press('Escape');
    await p.waitForFunction(() => !document.querySelector('.sbk'), null, { timeout: 5000 }).catch(() => {});
    await p.waitForTimeout(600);
    const shut = await p.evaluate(() => [__loft.mode, __loft.progress.has('bh22')]);
    check('shut, I am on my feet and it counts as saying hi', shut[0] === 'walk' && shut[1], shut.join(' '));
    // Away from the fire it gives its tips, turn by turn with its pats and play: bring it over and hold it still each time.
    await p.evaluate(() => { const s = __loft.meta.points.spawn; __loft.pos.set(s[0], s[2] + 0.05, -s[1]); });
    const here = async () => {
      await p.evaluate(() => { const s = __loft.meta.points.spawn; Object.assign(__loft.creatures.bh22, { state: 'pause', timer: 30, route: [] }); __loft.creatures.bh22.pos.set(s[0] + 0.4, s[2], -s[1]); });
      await p.waitForFunction(() => document.getElementById('prompt').classList.contains('on') && /BH-22/.test(document.getElementById('prompt').lastChild.nodeValue), null, { timeout: 4000 }).catch(() => {});
      await p.waitForTimeout(400);
    };
    for (let i = 0; i < 3; i++) {
      await here();
      if (await near() === 'Talk to BH-22') break;
      await p.keyboard.press('KeyE'); await p.waitForTimeout(4200);
    }
    await here();
    await p.keyboard.press('KeyE'); await p.waitForTimeout(300);
    const tip = await toast(p), st = await p.evaluate(() => __loft.creatures.bh22.state);
    check('away from the fire, a tip as before', /^BH-22: /.test(tip) && st === 'talk', `${st}: ${tip}`);
    await ctx.close();
  }

  for (const [tag, opts] of [['upright', UPRIGHT], ['sideways', SIDEWAYS]]) {
    if (!want('phone')) break;
    const { ctx, p } = await open(b, opts, tag);
    await sit(p);
    await p.evaluate(() => { const i = document.getElementById('cmd'); i.focus(); });
    for (const c of ['ferdowsi', 'nowruz']) { await p.keyboard.type(c); await p.keyboard.press('Enter'); await p.waitForTimeout(200); }
    const lines = await termLines(p);
    check(`${tag}: ferdowsi and nowruz from the phone's command box`, lines.includes('$ ferdowsi') && lines.includes('$ nowruz') && lines.some(l => l.startsWith('Nowruz 14')), lines.slice(-4).join(' | '));
    await p.screenshot({ path: `${OUT}/${tag}-terminal.png` });
    // On a phone the stories are a list, the words scroll under the finger, and the way on stays in reach.
    await p.evaluate(() => document.activeElement?.blur());
    await p.tap('.dt-icon[aria-label="Open Shahnameh"]'); await p.waitForTimeout(500);
    const RD = '.dt-win[data-app="shahnameh"] .rd';
    const r = await p.evaluate(s => {
      const w = document.querySelector(s), q = w.getBoundingClientRect(), cards = [...w.querySelectorAll('.rd-card')];
      return { left: q.left, right: q.right, vw: innerWidth, cards: cards.length, across: cards.every(c => { const x = c.getBoundingClientRect(); return x.left >= q.left - 1 && x.right <= q.right + 1; }), size: Math.min(...[...w.querySelectorAll('.rd-card .rd-t')].map(t => parseFloat(t.style.fontSize) * q.width / w.offsetWidth)) };
    }, RD);
    check(`${tag}: the reader fills the screen with its fourteen stories, in words big enough to read`, r.left >= 0 && r.right <= r.vw && r.cards === 14 && r.across && r.size >= 12, JSON.stringify(r));
    // A finger's scroll (the browser's own, not the page's), not stopped by the desktop redrawing under it.
    const cdp = await ctx.newCDPSession(p), top = () => p.evaluate(s => document.querySelector(`${s} .rd-flow`).scrollTop, RD);
    const middle = () => p.evaluate(s => { const q = document.querySelector(`${s} .rd-flow`).getBoundingClientRect(); return [q.left + q.width / 2, q.top + q.height * 0.8, q.height * 0.6]; }, RD);
    let mid = await middle();
    const drag = async (x, y, dx, dy) => { const at = k => [{ x: x + dx * k, y: y + dy * k }]; await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(0) }); for (let i = 1; i <= 12; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(i / 12) }); await p.waitForTimeout(24); } await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await p.waitForTimeout(500); };
    await drag(mid[0], mid[1], 0, -mid[2]);
    const by = (await top()) * await p.evaluate(s => { const w = document.querySelector(s); return w.getBoundingClientRect().width / w.offsetWidth; }, RD);
    check(`${tag}: a finger scrolls the stories all the way it moves`, by > mid[2] * 0.6, `${by.toFixed(0)} of ${mid[2].toFixed(0)}`);
    await p.evaluate(() => __loft.screens.desktop.readerGo('read:sohrab')); await p.waitForTimeout(500);
    const words = await p.evaluate(s => { const w = document.querySelector(s), q = w.getBoundingClientRect(), f = w.querySelector('.rd-flow').getBoundingClientRect(), k = q.width / w.offsetWidth; return { px: parseFloat([...w.querySelectorAll('p.rd-t')].at(-1).style.fontSize) * k, room: f.height, buttons: [...w.querySelectorAll('.rd-go, .rd-line')].map(b => { const x = b.getBoundingClientRect(); return Math.round(Math.min(x.width, x.height)); }) }; }, RD);
    check(`${tag}: a part's words are big enough and its buttons fit a finger`, words.px >= 15 - 0.01 && words.room > 60 && words.buttons.every(n => n >= 35), JSON.stringify(words));
    mid = await middle();
    await drag(mid[0], mid[1], 0, -mid[2]);
    const down = await top();
    await drag(mid[0] + 60, mid[1], -150, 4);
    const s2 = await p.evaluate(s => [__loft.screens.desktop.reader.part, document.querySelector(`${s} .rd-flow`).scrollTop], RD);
    check(`${tag}: a swipe turns to the next part, from its top`, down > 10 && s2.join() === '1,0', `scrolled ${down.toFixed(0)}, then part ${s2.join(' at ')}`);
    await p.tap(`${RD} .rd-go`); await p.waitForTimeout(400);
    check(`${tag}: so does its button`, await p.evaluate(() => __loft.screens.desktop.reader.part) === 2);
    await p.screenshot({ path: `${OUT}/${tag}-reader.png` });
    await ctx.close();
  }

  // Phones whose browser keeps its bars: the painting, the first words and the way on, all in the little there is.
  for (const [w, h, least] of [[375, 553, 1.5], [390, 664, 3.5]]) {
    if (!want('phone')) break;
    const tag = `${w}x${h}`, { ctx, p } = await open(b, { ...UPRIGHT, viewport: { width: w, height: h } }, tag), RD = '.dt-win[data-app="shahnameh"] .rd';
    await sit(p);
    await p.tap('.dt-icon[aria-label="Open Shahnameh"]'); await p.waitForTimeout(500);
    await p.evaluate(() => __loft.screens.desktop.readerGo('read:labours')); await p.evaluate(() => __loft.screens.desktop.readerGo('part:3')); await p.waitForTimeout(1500);
    const r = await p.evaluate(s => {
      const q = document.querySelector(s), v = q.getBoundingClientRect(), k = v.width / q.offsetWidth, box = x => q.querySelector(x).getBoundingClientRect();
      const pic = box('[data-main]'), first = q.querySelector('p.rd-t'), flow = box('.rd-flow'), go = box('.rd-go'), chips = document.querySelector('.touch').getBoundingClientRect();
      return {
        painting: Math.round(pic.height), whole: pic.left >= v.left - 1 && Math.abs(pic.width - v.width) < 2,
        lines: +((Math.min(flow.bottom, v.bottom) - first.getBoundingClientRect().top) / (parseFloat(first.style.lineHeight) * k)).toFixed(1),
        inside: [...q.querySelectorAll('.rd-t, button')].every(e => { const x = e.getBoundingClientRect(); return x.left >= v.left - 4 && x.right <= v.right + 4; }),
        next: [0.04, 0.3, 0.6, 0.96].every(at => document.elementFromPoint(go.left + go.width * at, go.top + go.height / 2)?.closest('.rd-go')),
        box: getComputedStyle(document.getElementById('cmd')).display, clear: document.querySelector('.dt').getBoundingClientRect().bottom <= chips.top,
      };
    }, RD);
    check(`${tag}: a part shows its painting, its first words and a way on that nothing lies over`, r.painting > 75 && r.whole && r.lines >= least && r.inside && r.next && r.clear, JSON.stringify(r));
    await p.screenshot({ path: `${OUT}/${tag}-reader.png` });
    await p.tap('.dt-icon[aria-label="Open Terminal"]'); await p.waitForTimeout(400);
    const back = await cmdShown(p);
    await p.tap('.dt-icon[aria-label="Open Shahnameh"]'); await p.waitForTimeout(400);
    const again = await cmdShown(p);
    check(`${tag}: the command box makes room for the stories and is back with the terminal`, [r.box, back, again].join() === 'none,block,none', [r.box, back, again].join());
    await ctx.close();
  }

  // The reader in the two other browsers. No finger can be put on their screens from here, so its press is sent as they
  // send it when they take a scroll over (down, then cancelled): the window must be left as it is, not built again.
  for (const [name, kind] of [['firefox', pw.firefox], ['webkit', pw.webkit]].filter(([n]) => want(n))) {
    const o = await launch(kind), { ctx, p } = await open(o, DESK, name), RD = '.dt-win[data-app="shahnameh"] .rd';
    await sit(p);
    await p.click('.dt-icon[aria-label="Open Shahnameh"]');
    const shown = (q, at = p) => at.waitForFunction(sel => { const i = document.querySelector(sel); return i?.complete && i.naturalWidth > 0 && i.classList.contains('here') && i.naturalWidth; }, q, { timeout: 15000 }).then(h => h.jsonValue(), () => 0);
    const card = await shown(`${RD} .rd-card img`);
    check(`${name}: the stories open, their paintings shown`, card > 0 && await p.locator(`${RD} .rd-card`).count() === 14, `${card} wide`);
    await p.mouse.move(640, 400); await p.mouse.wheel(0, 300); await p.waitForTimeout(700);
    const left = await p.evaluate(async s => {
      const f = document.querySelector(`${s} .rd-flow`), was = f.scrollTop, r = f.getBoundingClientRect();
      let built = 0;
      const seen = new MutationObserver(l => { built += l.length; });
      seen.observe(document.querySelector('.dt'), { childList: true });
      for (const type of ['pointerdown', 'pointercancel']) { f.dispatchEvent(new PointerEvent(type, { bubbles: true, isPrimary: true, pointerId: 7, pointerType: 'touch', clientX: r.x + 200, clientY: r.y + 100 })); await new Promise(d => setTimeout(d, 150)); }
      seen.disconnect();
      return { was, now: f.scrollTop, built };
    }, RD);
    check(`${name}: the list scrolls, and a finger's scroll is not cut short`, left.was > 50 && left.now === left.was && left.built === 0, JSON.stringify(left));
    await p.evaluate(() => __loft.screens.desktop.readerGo('read:sohrab'));
    const part = await shown(`${RD} .rd-pic[data-main] img`);
    check(`${name}: a part's painting is shown`, part > 0, `${part} wide`);
    await p.click(`${RD} .rd-go`); await p.waitForTimeout(400); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(600);
    const page = await p.evaluate(s => { const r = document.querySelector(s), q = r.getBoundingClientRect(), f = r.querySelector('.rd-flow'); return { part: __loft.screens.desktop.reader.part, inside: [...r.querySelectorAll('.rd-t')].every(t => { const x = t.getBoundingClientRect(); return x.left >= q.left - 1 && x.right <= q.right + 1; }), over: f.scrollHeight - f.clientHeight }; }, RD);
    check(`${name}: its button and the arrow turn the parts, no words cut`, page.part === 2 && page.inside && page.over <= 1, JSON.stringify(page));
    await p.screenshot({ path: `${OUT}/${name}-reader.png` });
    // The panel keeps the focus on its button from page to page.
    await p.evaluate(() => __loft.leaveDesk()); await p.waitForFunction(() => __loft.mode === 'walk', null, { timeout: 15000 });
    await p.evaluate(() => __loft.act('shahnameh_book')); await p.waitForSelector('.pn .rd-go');
    await p.focus('.pn .rd-go'); await holdEnter(p);
    const held = await p.evaluate(() => __loft.screens.desktop.reader.part);
    check(`${name}: in the panel Enter held on Next turns one page`, held === 3, `part ${held}`);
    await ctx.close();
    const ph = await open(o, name === 'firefox' ? { ...UPRIGHT, isMobile: undefined } : UPRIGHT, `${name} phone`);
    await sit(ph.p);
    await ph.p.tap('.dt-icon[aria-label="Open Shahnameh"]');
    const small = await shown(`${RD} .rd-card img`, ph.p);
    await ph.p.evaluate(() => __loft.screens.desktop.readerGo('read:sohrab'));
    const one = await shown(`${RD} .rd-pic[data-main] img`, ph.p);
    check(`${name}: on a phone the paintings are shown too`, small > 0 && one > 0, `${small} and ${one} wide`);
    await ph.p.screenshot({ path: `${OUT}/${name}-phone-reader.png` });
    await ph.ctx.close(); await o.close();
  }

  await b.close();
  console.log(errs.length ? 'page errors:\n  ' + errs.join('\n  ') : 'no page errors');
  const pass = results.filter(Boolean).length;
  console.log(`${pass}/${results.length} passed`);
  process.exit(pass === results.length && !errs.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
