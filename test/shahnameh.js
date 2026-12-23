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
    const lit = sel => p.evaluate(s => { const c = document.querySelector(s); if (!c) return 0; const g = c.getContext('2d'), d = g.getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] > 120) n++; return n; }, sel);
    if (want('reader')) {
      await p.click('.dt-icon[aria-label="Open Shahnameh"]'); await p.waitForTimeout(400);
      const r = await p.evaluate(() => { const w = document.querySelector('.dt-win[data-app="shahnameh"]'); return w && { focus: w.classList.contains('focus'), tabs: [...w.querySelectorAll('.dt-pill')].map(b => b.textContent), title: [...w.querySelectorAll('.dt-t')].map(t => t.textContent)[0], pic: w.querySelector('canvas.dt-pic')?.getAttribute('aria-label') }; });
      check('the Shahnameh opens from the dock with its four stories', r && r.focus && r.tabs.join() === 'Zal,Seven Labours,Siavash,Sohrab' && r.title === 'Zal and the Simorgh' && /Simorgh/.test(r.pic), JSON.stringify(r));
      check('its picture is painted', (await lit('.dt-win[data-app="shahnameh"] canvas.dt-pic')) > 5000, `${await lit('.dt-win[data-app="shahnameh"] canvas.dt-pic')} lit pixels`);
      await p.screenshot({ path: `${OUT}/reader-zal.png` });
      const seen = [];
      for (const tab of ['Seven Labours', 'Siavash', 'Sohrab']) {
        await p.click(`.dt-win[data-app="shahnameh"] .dt-pill:text-is("${tab}")`); await p.waitForTimeout(300);
        seen.push(await p.evaluate(() => [...document.querySelectorAll('.dt-win[data-app="shahnameh"] .dt-t')].map(t => t.textContent)));
        await p.screenshot({ path: `${OUT}/reader-${tab.split(' ').at(-1).toLowerCase()}.png` });
      }
      check('each tab shows its story, whole on one page', seen.map(s => s[0]).join(' | ') === 'The Seven Labours of Rostam | Siavash and the Fire | Rostam and Sohrab' && seen.every(s => !s.some(t => /^page /.test(t))) && seen[2].at(-1).endsWith('and Sohrab died.'), seen.map(s => `${s[0]} (${s.length - 1} lines)`).join(', '));
      // The monitor shows the same window when I stand.
      const painted = await p.evaluate(() => __loft.screens.desktop.st.focus);
      check('the monitor has it in front', painted === 'shahnameh', painted);
    }
    if (want('wallpaper')) {
      await p.click('.dt-icon[aria-label="Open Settings"]'); await p.waitForTimeout(300);
      const before = await p.evaluate(() => getComputedStyle(document.querySelector('.dt')).backgroundImage.slice(0, 30));
      // A pixel of the monitor's own picture left of the terminal, clear of every window and the dock.
      const monitorPixel = () => [...__loft.screens.textures.main.image.getContext('2d').getImageData(20, 500, 1, 1).data.slice(0, 3)];
      const plainPx = await p.evaluate(monitorPixel);
      const pills = await p.evaluate(() => [...document.querySelectorAll('.dt-win[data-app="settings"] .dt-pill')].map(b => b.textContent).slice(-4));
      check('Settings offers the wallpapers', pills.join() === 'plain,persepolis,simorgh,isfahan', pills.join(' '));
      for (const id of ['persepolis', 'simorgh', 'isfahan']) {
        await p.click(`.dt-win[data-app="settings"] .dt-pill:text-is("${id}")`); await p.waitForTimeout(500);
        const s = await p.evaluate(() => [__loft.screens.desktop.wallpaper, getComputedStyle(document.querySelector('.dt')).backgroundImage.slice(0, 26), localStorage.getItem('home.wallpaper'), [...document.querySelectorAll('.dt-win[data-app="settings"] .dt-pill.on')].map(b => b.textContent).join()]);
        await p.waitForTimeout(700);
        const px = await p.evaluate(monitorPixel);
        check(`${id}: behind the windows, kept, lit in Settings, and on the monitor`, s[0] === id && s[1].startsWith('url("data:image/jpeg') && s[2] === id && s[3].split(',').includes(id) && px.join() !== plainPx.join(), `${s.slice(0, 3).join(' | ')} | lit ${s[3]} | monitor ${px.join(',')}`);
        await p.screenshot({ path: `${OUT}/wall-${id}.png` });
      }
      await p.click('.dt-win[data-app="settings"] .dt-pill:text-is("plain")'); await p.waitForTimeout(1200);
      const plain = await p.evaluate(() => [localStorage.getItem('home.wallpaper'), __loft.screens.desktop.wallpaperURL(), getComputedStyle(document.querySelector('.dt')).backgroundImage.slice(0, 30)]);
      const back = await p.evaluate(monitorPixel);
      check('plain goes back to the old background, on the monitor too', plain[0] === 'plain' && plain[1] === null && before.startsWith('radial-gradient') && plain[2] === before && back.every((v, i) => Math.abs(v - plainPx[i]) <= 3), `${before} | ${plain.join(' ')} | monitor ${back.join(',')} was ${plainPx.join(',')}`);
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
    const visits = [];
    // Each visit starts with a different story: three page loads.
    for (let v = 0; v < 3; v++) {
      if (v) { await p.reload(); await p.waitForFunction(() => window.__loft && window.__loft.renderer.info.render.calls > 0, null, { timeout: 120000 }); await p.evaluate(() => { const g = document.getElementById('gate'); if (g) g.style.display = 'none'; }); await p.waitForTimeout(800); }
      // Stand by the fire, BH-22 beside me, its turn to talk.
      await p.evaluate(() => { const l = __loft; l.pos.set(2.0, 0.05, -11.8); l.creatures.bh22.pos.set(2.3, 0, -11.5); });
      await p.waitForTimeout(900);
      const label = await p.evaluate(() => document.getElementById('prompt').lastChild.nodeValue);
      await p.keyboard.press('KeyE'); await p.waitForTimeout(400);
      const first = await toast(p);
      visits.push(first);
      if (!v) {
        check('by the fire, BH-22 offers a story', label === 'Ask BH-22 for a story', label);
        check('and tells one, starting with where it is from', /^BH-22: A story from the Shahnameh\. /.test(first), first);
        await p.screenshot({ path: `${OUT}/bh22-fire.png` });
        await p.waitForTimeout(5200);
        const second = await toast(p);
        check('a line at a time', second.startsWith('BH-22: ') && second !== first && !second.includes('A story from'), second);
      }
    }
    check('each visit begins with a different story', new Set(visits).size === 3, visits.map(s => s.slice(43, 80)).join(' | '));
    // Walking off ends the story; away from the fire it gives its tips as before.
    await p.evaluate(() => { const s = __loft.meta.points.spawn; __loft.pos.set(s[0], s[2] + 0.05, -s[1]); });
    await p.waitForTimeout(1200);
    const left = await p.evaluate(() => __loft.creatures.bh22.state);
    const quiet = await toast(p); await p.waitForTimeout(5000);
    check('walking off ends the story', left !== 'story' && (await toast(p)) === quiet, `state ${left}`);
    const hi = await p.evaluate(() => JSON.stringify(JSON.parse(localStorage.getItem('loft.progress') || '{}')).includes('bh22'));
    check('asking for it still counts as saying hi to BH-22, though I walked off', hi, String(hi));
    // BH-22 has gone back to its rounds by now: bring it over and hold it still while it is asked, turn by turn.
    const here = async () => {
      await p.evaluate(() => { const s = __loft.meta.points.spawn; Object.assign(__loft.creatures.bh22, { state: 'pause', timer: 30, route: [] }); __loft.creatures.bh22.pos.set(s[0] + 0.4, s[2], -s[1]); });
      await p.waitForFunction(() => document.getElementById('prompt').classList.contains('on') && /BH-22/.test(document.getElementById('prompt').lastChild.nodeValue), null, { timeout: 4000 }).catch(() => {});
    };
    for (let i = 0; i < 3; i++) {
      await here(); await p.waitForTimeout(400);
      const lab = await p.evaluate(() => document.getElementById('prompt').lastChild.nodeValue);
      if (lab === 'Talk to BH-22') break;
      await p.keyboard.press('KeyE'); await p.waitForTimeout(4200);
    }
    await here(); await p.waitForTimeout(400);
    await p.keyboard.press('KeyE'); await p.waitForTimeout(300);
    const tip = await toast(p), st = await p.evaluate(() => __loft.creatures.bh22.state), why = await p.evaluate(() => [__loft.mode, document.getElementById('prompt').lastChild.nodeValue, __loft.pos.toArray().map(v => v.toFixed(2)).join(','), __loft.creatures.bh22.pos.toArray().map(v => v.toFixed(2)).join(',')].join(' / '));
    check('away from the fire, a tip as before', /^BH-22: /.test(tip) && st === 'talk', `${st}: ${tip} (${why})`);
    // Sitting on the couch by the fire calls it over (no tea this time).
    await p.evaluate(() => { const l = __loft, at = l.meta.interact.find(i => i.id === 'couch_east').at; Math.random = () => 0.9; Object.assign(l.creatures.bh22, { state: 'home', route: [] }); l.creatures.bh22.pos.set(7, -0.45, -10.2); l.pos.set(at[0], at[2] + 0.05, -at[1]); });
    await p.waitForTimeout(600);
    await p.evaluate(() => { window.__r2log = []; const r2 = __loft.creatures.bh22; window.__r2t = setInterval(() => __r2log.push(__loft.mode + ':' + r2.state), 1000); __loft.act('couch_east'); });
    await p.waitForFunction(() => /^BH-22: A story from the Shahnameh/.test(document.getElementById('toast').textContent), null, { timeout: 60000 }).catch(() => {});
    const sat = await p.evaluate(() => [__loft.mode, document.getElementById('toast').textContent, __loft.creatures.bh22.state]);
    check('sitting by the fire, BH-22 comes over and tells a story', sat[0] === 'sit' && sat[1].startsWith('BH-22: A story from the Shahnameh') && sat[2] === 'story', sat.join(' | ') + ' / ' + (await p.evaluate(() => __r2log.slice(0, 8).join(' '))));
    await p.screenshot({ path: `${OUT}/bh22-couch.png` });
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
    // On a phone the story runs on under its picture and scrolls; a new story starts at the top.
    await p.evaluate(() => document.activeElement?.blur());
    await p.tap('.dt-icon[aria-label="Open Shahnameh"]'); await p.waitForTimeout(500);
    const r = await p.evaluate(() => {
      const w = document.querySelector('.dt-win[data-app="shahnameh"]'), q = w.getBoundingClientRect(), pic = w.querySelector('canvas.dt-pic').getBoundingClientRect();
      const inView = [...w.querySelectorAll('.dt-pill')].every(b => { const x = b.getBoundingClientRect(); return x.left >= q.left - 1 && x.right <= q.right + 1; });
      return { left: q.left, right: q.right, vw: innerWidth, scrolls: w.scrollHeight > w.clientHeight, pic: pic.width > 100 && pic.height > 50, inView, last: [...w.querySelectorAll('.dt-t')].at(-1).textContent };
    });
    check(`${tag}: the reader fills the screen, its picture on top, the whole story below`, r.left >= 0 && r.right <= r.vw && r.pic && r.inView && r.last.endsWith('the mother and the child.'), JSON.stringify(r));
    // Read down to the end of a story long enough to scroll on this screen, then the next story from a tab (pressed
    // where it is, without scrolling back up first).
    // (A tall enough screen shows every story whole; then there is nothing to scroll, and only the switch is checked.)
    const tabs = await p.evaluate(() => [...document.querySelectorAll('.dt-win[data-app="shahnameh"] .dt-pill')].map(b => b.textContent).filter(t => t !== 'Siavash'));
    let scrolls = false;
    for (const t of tabs) {
      await p.tap(`.dt-win[data-app="shahnameh"] .dt-pill:text-is("${t}")`); await p.waitForTimeout(300);
      if ((scrolls = await p.evaluate(() => { const w = document.querySelector('.dt-win[data-app="shahnameh"]'); return w.scrollHeight > w.clientHeight + 40; }))) break;
    }
    await p.evaluate(() => { const w = document.querySelector('.dt-win[data-app="shahnameh"]'); w.scrollTop = w.scrollHeight; }); await p.waitForTimeout(150);
    const down = await p.evaluate(() => document.querySelector('.dt-win[data-app="shahnameh"]').scrollTop);
    await p.evaluate(() => [...document.querySelectorAll('.dt-win[data-app="shahnameh"] .dt-pill')].find(b => b.textContent === 'Siavash').click()); await p.waitForTimeout(300);
    const s2 = await p.evaluate(() => [__loft.screens.desktop.reader.story, document.querySelector('.dt-win[data-app="shahnameh"] .dt-t').textContent, document.querySelector('.dt-win[data-app="shahnameh"]').scrollTop]);
    check(`${tag}: its tabs switch the story, and a new one starts at the top`, (down > 20 || !scrolls) && s2[0] === 'siavash' && s2[1] === 'Siavash and the Fire' && s2[2] === 0, `scrolled ${down}${scrolls ? '' : ' (every story fits)'}, then ${s2.join(' | ')}`);
    await p.screenshot({ path: `${OUT}/${tag}-reader.png` });
    await ctx.close();
  }

  await b.close();
  console.log(errs.length ? 'page errors:\n  ' + errs.join('\n  ') : 'no page errors');
  const pass = results.filter(Boolean).length;
  console.log(`${pass}/${results.length} passed`);
  process.exit(pass === results.length && !errs.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
