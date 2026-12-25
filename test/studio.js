// Team colours for the football games, the studio's LEDs with the music, the goal reactions and the horn, and the PC's
// lights and insides, in a real Chrome.
//   LOFT_URL=http://127.0.0.1:8815 node test/studio.js [outdir] [only: kits,phone,stored,music,goals,flash,horn,motes,pc]
const fs = require('fs'), path = require('path');
const pw = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const { launch } = require('./quiet');
const BASE = process.env.LOFT_URL || 'http://127.0.0.1:8810';
const OUT = process.argv[2] || 'test-output/studio';
const ONLY = process.argv[3] || 'all';
fs.mkdirSync(OUT, { recursive: true });
const want = part => ONLY === 'all' || ONLY.split(',').includes(part);
let fails = 0;
const check = (name, ok, detail = '') => { if (!ok) fails++; console.log(`${name}${detail ? ': ' + detail : ''} ${ok ? 'PASS' : 'FAIL'}`); };
const DESK = { viewport: { width: 1280, height: 800 } };
const UPRIGHT = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const OUTSIDE = /youtube|google|gstatic|ytimg|ggpht|doubleclick|open-meteo/;
const b2t = (x, y, z) => ({ x, y: z, z: -y });

function watch(p, errs) {
  p.on('pageerror', e => errs.push(e.message));
  p.on('response', r => { if (r.status() >= 400 && !OUTSIDE.test(r.url())) errs.push(`http ${r.status()} ${r.url().slice(0, 140)}`); });
  p.on('console', m => {
    if (m.type() === 'error' && !/favicon/.test(m.text()) && !OUTSIDE.test(m.location()?.url || '')) errs.push(m.text().slice(0, 200));
    if (m.type() === 'warning' && /\[(loft|range)\]/.test(m.text())) errs.push(m.text().slice(0, 200));
  });
}
async function open(b, opts, { ctx = null, query = '', init = null } = {}) {
  ctx ||= await b.newContext(opts);
  if (init) await ctx.addInitScript(init);
  const p = await ctx.newPage(), errs = [];
  watch(p, errs);
  // The studio's own scenes whatever the date: on a Real Madrid game day the strips would turn white and gold by themselves,
  // and on a holiday they start in its colours.
  await p.goto(`${BASE}/?auto&matchday=off&holiday=none&q=${opts.isMobile ? 'medium' : 'high'}${query}`);
  await p.waitForFunction(() => window.__loft && window.__loft.renderer.info.render.calls > 0, null, { timeout: 120000 });
  await p.waitForTimeout(800);
  return { ctx, p, errs };
}
const standAt = async (p, at, yaw) => { await p.evaluate(([v, yw]) => { __loft.pos.set(v.x, v.y + 0.05, v.z); if (yw !== undefined) __loft.yaw = yw; }, [b2t(...at), yaw]); await p.waitForTimeout(500); };
// Which swatch each kit row (the arcade's) shows as picked, and what its line says.
const rows = p => p.evaluate(() => [...document.querySelectorAll('.g-kit')].map(r => ({ name: r.querySelector('.g-kit-name').textContent, on: [...r.querySelectorAll('[aria-pressed="true"]')].map(s => s.dataset.kit) })));
// The TV menu's matchup: each side's row of kits, how many, the one picked, and the name under that side's shirt.
const matchup = p => p.evaluate(() => [...document.querySelectorAll('.tv-menu .team')].map(t => {
  const g = t.querySelector('[role="radiogroup"]');
  return { side: g.getAttribute('aria-label'), kits: g.children.length, on: g.querySelector('[aria-checked="true"]')?.getAttribute('aria-label') ?? null, name: t.querySelector('.tv-side span')?.textContent ?? null };
}));
// A dot on the TV menu: `side` 'BEHI FC' or 'BOTS', `kit` its name.
const dot = (side, kit) => `.tv-menu [aria-label="${side} kit"] [aria-label^="${kit}"]`;
// The 3D match opened from the TV menu, ready to play, and the shirts on its scoreboard (BEHI FC's, the bots').
async function playMatch(p, tap = false) {
  const go = p.locator('.tv-mode', { hasText: 'Play the match' }).locator('button');
  if (tap) { await go.scrollIntoViewIfNeeded(); await go.tap(); } else await go.click();
  await p.waitForFunction(() => window.__m3d?.ready, null, { timeout: 120000 });
  return p.evaluate(() => [...document.querySelectorAll('.m3-bug .kit')].map(e => e.style.getPropertyValue('--a')));
}
// How many pixels of a canvas (or of the room's TV, 'tv') sit within a few steps of a colour.
const near = (p, sel, hex) => p.evaluate(([s, h]) => {
  const c = s === 'tv' ? __loft.screens.textures.tv.image : document.querySelector(s);
  const g = c.getContext('2d'), d = g.getImageData(0, 0, c.width, c.height).data, n = parseInt(h.slice(1), 16), R = n >> 16, G = (n >> 8) & 255, B = n & 255;
  let k = 0;
  for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - R) < 7 && Math.abs(d[i + 1] - G) < 7 && Math.abs(d[i + 2] - B) < 7) k++;
  return k;
}, [sel, hex]);
// The studio's purple strips: the one material the merged strip is drawn with, found by its colour at the start.
// (The PC's purple lights are merged in that colour too, as their own mesh, and are left out.)
const findStrip = p => p.evaluate(() => {
  let found = null;
  __loft.scene.traverse(o => {
    if (o.isMesh && /^merged_/.test(o.name) && !/^merged_(pc_fans_|ram\d_led|gpu\d_led)/.test(o.name) && o.material.color && Math.abs(o.material.color.r - 0.55 * 3.2) < 1e-6 && Math.abs(o.material.color.b - 3.2) < 1e-6
      && (!found || o.geometry.attributes.position.count > found.geometry.attributes.position.count)) found = o;
  });
  window.__strip = found?.material || null;
  return found ? { name: found.name, colour: found.material.color.toArray() } : null;
});
const strip = p => p.evaluate(() => ({ colour: __strip.color.toArray(), leds: __loft.world.leds, key: __strip.customProgramCacheKey() }));
const CHILL = [0.55 * 3.2, 0.15 * 3.2, 1.0 * 3.2];
const exact = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);

(async () => {
  const K = await import('../web/src/games/pure/kits.js');
  const b = await launch(pw.chromium, { channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
  try {
    // ---------- the kits, at a computer: mouse and keyboard ----------
    if (want('kits')) {
      const { ctx, p, errs } = await open(b, DESK);
      await p.evaluate(() => __loft.act('tv'));
      await p.waitForSelector('.tv-menu');
      let m = await matchup(p);
      check('the TV menu shows the matchup: eight kits a side, BEHI FC in White and purple and the bots in Night and orange',
        JSON.stringify(m) === JSON.stringify([{ side: 'BEHI FC kit', kits: 8, on: 'White and purple', name: 'White and purple' }, { side: 'BOTS kit', kits: 8, on: 'Night and orange', name: 'Night and orange' }]), JSON.stringify(m));
      const modes = await p.evaluate(() => [...document.querySelectorAll('.tv-mode')].map(c => [c.querySelector('h2').textContent, c.querySelectorAll('.dot').length]));
      check('the kits are picked on the setup card only; the three ways to play under it carry none', JSON.stringify(modes) === JSON.stringify([['Play the match', 0], ['Play in goal', 0], ['Save of the week', 0]]), JSON.stringify(modes));
      const focus0 = await p.evaluate(() => document.activeElement.textContent);
      check('the menu still opens with Play in focus', focus0 === 'Play', focus0);
      await p.screenshot({ path: path.join(OUT, 'tv-menu.png') });
      // The mouse.
      await p.click(dot('BEHI FC', 'Sky blue'));
      m = await matchup(p);
      check('a click picks it: its dot, and the name under the shirt', m[0].on === 'Sky blue' && m[0].name === 'Sky blue', JSON.stringify(m[0]));
      check('the pick is remembered in this browser', (await p.evaluate(() => localStorage.getItem('loft.kit'))) === 'sky');
      // The keyboard: Space picks the dot in focus and keeps the focus there; Shift+Tab steps back a dot, Enter picks that.
      await p.focus(dot('BEHI FC', 'Red'));
      await p.keyboard.press('Space');
      const onRed = await p.evaluate(() => document.activeElement.getAttribute('aria-label'));
      m = await matchup(p);
      check('Space picks the dot in focus, and the focus stays on it', onRed === 'Red' && m[0].on === 'Red', `${onRed} ${JSON.stringify(m[0])}`);
      await p.keyboard.press('Shift+Tab');
      const back = await p.evaluate(() => document.activeElement.getAttribute('aria-label'));
      await p.keyboard.press('Enter');
      m = await matchup(p);
      check('Shift+Tab steps back along the dots and Enter picks one', back === 'Sky blue' && m[0].on === 'Sky blue', `${back} ${JSON.stringify(m[0])}`);
      check('the menu is still open and the room did not move', await p.evaluate(() => !!document.querySelector('.tv-menu') && __loft.mode === 'walk'));
      // The match, in the kits.
      const worn = await playMatch(p);
      await p.screenshot({ path: path.join(OUT, 'match-sky.png') });
      check('the match is played in the picks: BEHI FC in Sky blue against the bots in Night and orange', worn.join() === '#7cc4ff,#1f2533', worn.join());
      await p.keyboard.press('Escape');
      await p.waitForFunction(() => !document.querySelector('.g-overlay'));
      // The room's own TV shows the match in the pick.
      await standAt(p, [4.2, 10.6, 0], Math.PI / 2);
      await p.waitForTimeout(2500);
      const tv = await near(p, 'tv', '#7cc4ff');
      check('the TV in the room shows BEHI FC in the pick', tv > 20, `${tv} sky blue pixels on the TV`);
      // Black: too close to the bots' dark kit, so it is not for BEHI FC while they wear it; in their light kit it is.
      await p.evaluate(() => __loft.act('tv'));
      await p.waitForSelector('.tv-menu');
      const blocked = await p.evaluate(s => { const d = document.querySelector(s); return { off: d.disabled, label: d.getAttribute('aria-label') }; }, dot('BEHI FC', 'Black and gold'));
      await p.click(dot('BOTS', 'White and orange'));
      const freed = await p.evaluate(s => !document.querySelector(s).disabled, dot('BEHI FC', 'Black and gold'));
      await p.click(dot('BEHI FC', 'Black and gold'));
      m = await matchup(p);
      check('Black and gold is taken for BEHI FC while the bots wear Night and orange, and free once they change into White and orange',
        blocked.off && blocked.label === 'Black and gold, taken by the bots' && freed && m[0].on === 'Black and gold' && m[1].on === 'White and orange', JSON.stringify({ blocked, freed, m }));
      const dark = await playMatch(p);
      await p.screenshot({ path: path.join(OUT, 'match-black.png') });
      check('against a black kit the bots play in their light kit', dark.join() === '#141419,#e9ecf2', dark.join());
      await p.keyboard.press('Escape');
      await p.waitForFunction(() => !document.querySelector('.g-overlay'));
      // Striker 22 from the arcade, in another kit; opened again, it is still in the last pick.
      await p.evaluate(() => __loft.act('arcade'));
      await p.waitForSelector('.g-kit');
      let r = await rows(p);
      const arcade = await p.evaluate(() => [...document.querySelectorAll('.g-card')].map(c => [c.querySelector('h2').textContent, c.querySelectorAll('.g-kit-sw').length]));
      check('the arcade shows the kit row on Striker 22 only, with the pick', r.length === 1 && r[0].on.join() === 'black' && JSON.stringify(arcade) === JSON.stringify([['Skills Shooter', 0], ['Striker 22', 6]]), JSON.stringify([r, arcade]));
      await p.click('.g-card:has-text("Striker 22") [data-kit="red"]');
      await p.click('.g-card:has-text("Striker 22") .g-main');
      await p.waitForSelector('.g-stage canvas');
      await p.waitForTimeout(1200);
      const red = await near(p, '.g-stage canvas', '#d7263d');
      await p.screenshot({ path: path.join(OUT, 'striker-red.png') });
      check('Striker 22 is played in the picked kit', red > 300, `${red} red pixels`);
      await p.keyboard.press('Escape'); await p.waitForTimeout(300);
      await p.evaluate(() => __loft.act('arcade'));
      await p.waitForSelector('.g-kit');
      await p.click('.g-card:has-text("Striker 22") .g-main');
      await p.waitForSelector('.g-stage canvas');
      await p.waitForTimeout(1200);
      const red2 = await near(p, '.g-stage canvas', '#d7263d');
      check('Striker 22 opened again wears the last pick', red2 > 300, `${red2} red pixels`);
      await p.keyboard.press('Escape'); await p.waitForTimeout(300);
      check('kits: no error', errs.length === 0, errs.slice(0, 3).join(' | '));
      await ctx.close();
    }
    // ---------- a phone: taps ----------
    if (want('phone')) {
      const { ctx, p, errs } = await open(b, UPRIGHT);
      await p.evaluate(() => __loft.act('tv'));
      await p.waitForSelector('.tv-menu');
      const size = await p.evaluate(() => [...document.querySelectorAll('.tv-menu .arrow')].map(a => { const r = a.getBoundingClientRect(); return Math.min(r.width, r.height); }));
      check('on a phone the kit arrows meet the 24 px minimum tap target (the small dots have them as their equivalent)', size.length === 4 && size.every(x => x >= 24), size.map(Math.round).join());
      const next = p.locator('[aria-label="Next BEHI FC kit"]');
      await next.scrollIntoViewIfNeeded();
      await next.tap();
      const stepped = (await matchup(p))[0];
      const sw = p.locator(dot('BEHI FC', 'Teal'));
      await sw.scrollIntoViewIfNeeded();
      await sw.tap();
      const m = await matchup(p);
      check('a tap on the arrow steps BEHI FC\'s kit (past Black and gold, too close to the bots\'), and a tap on a dot picks one', stepped.on === 'Purple' && m[0].on === 'Teal' && m[0].name === 'Teal', JSON.stringify({ stepped, now: m[0] }));
      const fit = await p.evaluate(() => ({ over: document.documentElement.scrollWidth - innerWidth, cards: [...document.querySelectorAll('.tv-card')].every(c => { const q = c.getBoundingClientRect(); return q.left >= 0 && q.right <= innerWidth; }) }));
      check('the menu fits the phone across', fit.over <= 0 && fit.cards, JSON.stringify(fit));
      await p.screenshot({ path: path.join(OUT, 'phone-tv-menu.png') });
      const worn = await playMatch(p, true);
      check('the match on a phone is in the picked kit', worn[0] === '#2fc9ac', worn.join());
      await p.screenshot({ path: path.join(OUT, 'phone-match-teal.png') });
      check('phone: no error', errs.length === 0, errs.slice(0, 3).join(' | '));
      await ctx.close();
    }
    // ---------- the pick kept, and a browser that keeps nothing ----------
    if (want('stored')) {
      const ctx = await b.newContext(DESK);
      let { p, errs } = await open(b, DESK, { ctx });
      await p.evaluate(() => __loft.act('arcade'));
      await p.waitForSelector('.g-kit');
      await p.click('[data-kit="purple"]');
      await p.reload();
      await p.waitForFunction(() => window.__loft && window.__loft.renderer.info.render.calls > 0, null, { timeout: 120000 });
      await p.evaluate(() => __loft.act('tv'));
      await p.waitForSelector('.tv-menu');
      const m = await matchup(p);
      check('after a reload the pick from the arcade is BEHI FC\'s on the TV menu', m[0].on === 'Purple', JSON.stringify(m[0]));
      check('stored: no error', errs.length === 0, errs.slice(0, 3).join(' | '));
      await ctx.close();
      // Storage that throws (blocked site data): the games open, the first kit shows, a pick holds for the visit.
      // (Only the house's own page: YouTube's frame on the wall has its own storage and its own errors.)
      const blocked = () => { if (window.top !== window) return; const no = () => { throw new DOMException('blocked', 'SecurityError'); }; Storage.prototype.getItem = no; Storage.prototype.setItem = no; };
      ({ p, errs } = await open(b, DESK, { init: blocked }));
      await p.evaluate(() => __loft.act('tv'));
      await p.waitForSelector('.tv-menu');
      const m0 = await matchup(p);
      await p.click(dot('BEHI FC', 'Teal'));
      const m1 = await matchup(p);
      check('with storage blocked the first kits show and a pick still works', m0[0].on === 'White and purple' && m0[1].on === 'Night and orange' && m1[0].on === 'Teal', JSON.stringify([m0, m1]));
      check('blocked storage: no error', errs.length === 0, errs.slice(0, 3).join(' | '));
      await p.context().close();
    }
    // ---------- the LEDs and the music ----------
    if (want('music')) {
      const { ctx, p, errs } = await open(b, DESK);
      const s0 = await findStrip(p);
      check('the purple strip is found in its chill colour', !!s0 && exact(s0.colour, CHILL), JSON.stringify(s0));
      await standAt(p, [15.6, 4.4, 0.45], -2.2);
      // Sound off: a record cannot start, and nothing moves.
      await p.evaluate(() => __loft.act('records'));
      await p.waitForTimeout(1500);
      let s = await strip(p);
      check('with the sound off the strips stay exactly as they were', exact(s.colour, CHILL) && s.leds.music === 0 && s.key !== 'stripviz', JSON.stringify(s));
      await p.click('#snd'); await p.waitForTimeout(300);
      await p.evaluate(() => __loft.audio.music.play('night-shift'));
      await p.waitForFunction(() => __loft.world.leds.music === 1, null, { timeout: 8000 }).catch(() => {});
      const seen = [];
      for (let i = 0; i < 24; i++) { seen.push((await strip(p)).colour[2]); await p.waitForTimeout(90); }
      const lo = Math.min(...seen), hi = Math.max(...seen);
      check('with a record on, the strips pulse with it', (await strip(p)).leds.music === 1 && hi - lo > 0.6 && lo < 3.2 * 0.95, `blue channel ${lo.toFixed(2)} to ${hi.toFixed(2)} (steady is 3.2)`);
      await p.screenshot({ path: path.join(OUT, 'studio-pulse.png') });
      // The piano fades the records out, and with them the pulse.
      await p.evaluate(() => __loft.audio.duckMusic(0, 0.3));
      await p.waitForFunction(() => __loft.world.leds.music === 0, null, { timeout: 8000 }).catch(() => {});
      s = await strip(p);
      check('faded for the piano, the strips settle back exactly', s.leds.music === 0 && exact(s.colour, CHILL), JSON.stringify(s));
      await p.evaluate(() => __loft.audio.duckMusic(1, 0.3));
      await p.waitForFunction(() => __loft.world.leds.music === 1, null, { timeout: 8000 }).catch(() => {});
      // The visualizer.
      await p.evaluate(() => __loft.world.scene('visualizer'));
      await p.waitForTimeout(1500);
      const bands = [];
      for (let i = 0; i < 12; i++) { bands.push((await strip(p)).leds.bands); await p.waitForTimeout(120); }
      s = await strip(p);
      const moving = bands.some((x, i) => i && x.some((v, j) => Math.abs(v - bands[i - 1][j]) > 0.05));
      check('the visualizer lays the spectrum along the strips, and it moves', s.key === 'stripviz' && s.leds.viz > 0.9 && moving && exact(s.colour, CHILL), JSON.stringify({ key: s.key, viz: s.leds.viz, moving }));
      await p.screenshot({ path: path.join(OUT, 'studio-visualizer.png') });
      // Off: the record stopped, the strips are exactly the chill scene again and the visualizer is idle.
      await p.evaluate(() => __loft.audio.music.stop());
      await p.waitForFunction(() => __loft.world.leds.music === 0, null, { timeout: 8000 }).catch(() => {});
      s = await strip(p);
      check('with the record stopped, the visualizer goes still and the colours are exactly the scene', s.leds.music === 0 && s.leds.viz === 0 && exact(s.colour, CHILL), JSON.stringify(s));
      // The sound switched off mid-record does the same.
      await p.evaluate(() => { __loft.world.scene('chill'); __loft.audio.music.play('lions-gate'); });
      await p.waitForFunction(() => __loft.world.leds.music === 1, null, { timeout: 8000 }).catch(() => {});
      await p.click('#snd');
      await p.waitForFunction(() => __loft.world.leds.music === 0, null, { timeout: 8000 }).catch(() => {});
      s = await strip(p);
      check('the sound switched off mid-record puts the strips back exactly', s.leds.music === 0 && exact(s.colour, CHILL), JSON.stringify(s));
      await p.click('#snd');
      await p.evaluate(() => __loft.audio.music.stop());
      // Party keeps turning with no record on.
      await p.evaluate(() => __loft.world.scene('party'));
      const a1 = (await strip(p)).colour; await p.waitForTimeout(700); const a2 = (await strip(p)).colour;
      check('party still turns through the colours with no record', !exact(a1, a2), JSON.stringify([a1, a2]));
      await p.evaluate(() => __loft.world.scene('chill'));
      // The terminal and Settings offer it like the other scenes.
      await p.evaluate(() => __loft.useDesk());
      await p.waitForFunction(() => document.querySelector('.dt.on'), null, { timeout: 15000 });
      await p.waitForTimeout(700);
      await p.keyboard.type('scene'); await p.keyboard.press('Enter'); await p.waitForTimeout(150);
      await p.keyboard.type('scene visualizer'); await p.keyboard.press('Enter'); await p.waitForTimeout(150);
      const lines = await p.evaluate(() => __loft.screens.desktop.term.lines.slice(-5));
      check('the terminal lists it and picks it, with a hint while nothing plays', lines.join('|') === ['$ scene', 'scenes: chill  focus  matchday  movie  off  party  visualizer', '$ scene visualizer', 'lights: visualizer', 'play a record and it moves with the music.'].join('|'), lines.join(' | '));
      check('the Settings lights row has every scene', await p.evaluate(async () => { const { rows } = await import('/src/pure/desktop.js'); return rows('settings', { scenes: __loft.world.scenes, scene: 'visualizer' }).find(r => r.text[0][0] === 'lights').pills.map(x => x.label).join() === 'chill,focus,matchday,movie,off,party,visualizer'; }));
      await p.evaluate(() => __loft.leaveDesk());
      await p.waitForTimeout(1500);
      check('music: no error', errs.length === 0, errs.slice(0, 3).join(' | '));
      await ctx.close();
    }
    // ---------- goals: the mini goal and Striker 22 ----------
    if (want('goals')) {
      const { ctx, p, errs } = await open(b, DESK);
      await findStrip(p);
      await p.click('#snd'); await p.waitForTimeout(300);
      await p.evaluate(() => {
        const s = __loft.audio.sfx, f = s.goalHorn, net = s.penGoal; window.__horns = 0; window.__nets = 0;
        s.goalHorn = (...a) => { __horns++; return f(...a); };
        s.penGoal = (...a) => { __nets++; return net(...a); };
      });
      // The first goal ever earns its achievement, which screen readers then hear; earned already, so the goal's own word stays.
      await p.evaluate(() => __loft.progress.earn('goal'));
      // BH-22 keeps the goal: he comes a few seconds after the house.
      await p.waitForFunction(() => __loft.creatures.bh22.here, null, { timeout: 60000 });
      await p.evaluate(() => __loft.act('penalties'));
      await p.waitForSelector('.pen-hud .pip.cur', { timeout: 30000 });
      await p.waitForTimeout(1500);
      const conf0 = await p.evaluate(() => __loft.scene.getObjectByName('goal_confetti').visible);
      // BH-22 is sent the other way and the kick goes into the right of the goal.
      const at = await p.evaluate(() => {
        const L = __loft, P = L.meta.points.pen_line, v = L.camera.position.clone().set(P[0], 0.3, -P[1] - 0.3).project(L.camera);
        return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight };
      });
      await p.evaluate(() => { window.__rand = Math.random; Math.random = () => 0.2; });
      await p.mouse.move(at.x, at.y); await p.mouse.down(); await p.mouse.up();
      await p.evaluate(() => { Math.random = window.__rand; });
      await p.waitForSelector('.pen-hud .msg', { timeout: 5000 }).catch(() => {});
      const g = await p.evaluate(() => ({ hud: document.querySelector('.pen-hud .msg')?.textContent, toast: document.getElementById('toast').textContent, nets: __nets, leds: __loft.world.leds, confetti: __loft.scene.getObjectByName('goal_confetti').visible, horns: __horns }));
      await p.screenshot({ path: path.join(OUT, 'mini-goal-burst.png') });
      check('the mini goal: a goal', g.hud === 'GOAL' && g.toast === 'Goal!', `${g.hud} ${g.toast}`);
      check('the mini goal: the net\'s sound from the goal and no horn, a burst of confetti, the strips flash', g.nets === 1 && g.horns === 0 && g.confetti && !conf0 && g.leds.goal, JSON.stringify(g));
      const mid = (await strip(p)).colour;
      check('the flash is white and gold', exact(mid, [3.2, 3.2, 3.2]) || exact(mid, [3.2, 0.72 * 3.2, 0.18 * 3.2]), JSON.stringify(mid));
      await p.waitForTimeout(2300);
      const after = await p.evaluate(() => ({ leds: __loft.world.leds, confetti: __loft.scene.getObjectByName('goal_confetti').visible }));
      const back = (await strip(p)).colour;
      check('then the confetti is gone and the strips are exactly as before', !after.confetti && !after.leds.goal && exact(back, CHILL), JSON.stringify({ after, back }));
      await p.keyboard.press('Escape'); await p.waitForTimeout(500);
      // Striker 22: aim left (its keeper is sent right), shoot.
      await p.evaluate(() => __loft.act('arcade'));
      await p.waitForSelector('.g-card:has-text("Striker 22") .g-main');
      await p.click('.g-card:has-text("Striker 22") .g-main');
      await p.waitForFunction(() => document.querySelector('.g-stage')?.dataset.phase === 'aim', null, { timeout: 10000 });
      await p.waitForTimeout(400);
      await p.keyboard.down('ArrowLeft'); await p.waitForTimeout(1300); await p.keyboard.up('ArrowLeft');
      await p.keyboard.down('ArrowDown'); await p.waitForTimeout(300); await p.keyboard.up('ArrowDown');
      await p.keyboard.press('Space');
      await p.waitForTimeout(500);
      await p.evaluate(() => { window.__rand = Math.random; Math.random = () => 0.99; });
      await p.keyboard.press('Space');
      await p.waitForFunction(() => document.querySelector('.g-stage')?.dataset.phase === 'after', null, { timeout: 5000 }).catch(() => {});
      await p.evaluate(() => { Math.random = window.__rand; });
      const sg = await p.evaluate(() => ({ score: document.querySelector('.g-score')?.textContent, leds: __loft.world.leds, horns: __horns }));
      await p.screenshot({ path: path.join(OUT, 'striker-goal.png') });
      check('Striker 22: a goal sounds the horn and flashes the strips', sg.score.replace(/\s/g, '') === 'You1:0Bot' && sg.horns === 1 && sg.leds.goal, JSON.stringify(sg));
      await p.keyboard.press('Escape'); await p.waitForTimeout(2500);
      // The TV match (3D): a goal of ours, put in through the match itself as test/matchsound.js does it. The house counts it and
      // the strips flash; the match's crowd is its sound, so no horn.
      await p.waitForFunction(() => !__loft.world.leds.goal, null, { timeout: 10000 });
      await p.evaluate(() => __loft.act('tv'));
      await p.waitForSelector('.tv-menu');
      await playMatch(p);
      const ours = await p.evaluate(() => {
        const rand = Math.random;
        let s = 11; Math.random = () => ((s = (s * 16807) % 2147483647) / 2147483647);
        try {
          const M = __m3d, m = M.m, was = m.score[0];
          M.pause();
          const by = m.squad.find(q => q.team === 0 && q.num === 22), mate = m.squad.find(q => q.team === 0 && q.num === 10);
          for (let i = 0; i < 1800 && (M.goalReplay || m.phase === 'goal'); i++) M.frame(1 / 30);
          const still = () => { for (const q of m.squad) Object.assign(q, { tx: q.x, ty: q.y, vx: 0, vy: 0, think: 1, cool: 1 }); for (const k of m.squad) if (k.role === 'keeper' && k.team !== 0) Object.assign(k, { y: 2.4 }); };
          Object.assign(by, { x: 17.6, y: -1.4, face: 0, act: null });
          Object.assign(m, { phase: 'play', set: null, next: null, pen: null, call: null, toShow: [], wait: 0, owner: by, hands: false, last: by, pass: null, shot: null });
          Object.assign(m.ball, { x: 18.0, y: -1.4, z: 0.11, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0 });
          for (let i = 0; i < 156; i++) { still(); M.frame(1 / 30); }
          Object.assign(m, { owner: null, last: by, kick: { by, x: 17.8, y: -1.3, speed: 22.5, at: m.clock }, passer: mate, shot: { team: 0, by, t: 0 } });
          Object.assign(m.ball, { x: 18.4, y: -1.3, z: 0.4, vx: 11, vy: 0.3, vz: 0.6, wx: 0, wy: 0, wz: 0 });
          for (let i = 0; i < 120 && m.score[0] === was; i++) M.frame(1 / 30);
          return { in: m.score[0] === was + 1, leds: { ...__loft.world.leds }, horns: __horns };
        } finally { Math.random = rand; }
      });
      check('the TV match: a goal of ours flashes the strips, with no horn (the crowd is its sound)', ours.in && ours.leds.goal && ours.horns === 1, JSON.stringify(ours));
      await p.keyboard.press('Escape');
      await p.waitForFunction(() => !document.querySelector('.g-overlay'));
      check('goals: no error', errs.length === 0, errs.slice(0, 3).join(' | '));
      await ctx.close();
    }
    // ---------- the goal flash's pace, frame by frame, also with a second goal while it runs, and with a late frame ----------
    if (want('flash')) {
      // Every change of the purple strip's colour from a goal on (the change at the goal itself included), in ms by the
      // house's own clock as it drew it, so a long task of the house's own before its frame cannot fake a short gap.
      // `stall`: the frame due just after the third beat is held up that long, as a busy moment would.
      const changes = (p, again, stall = 0) => p.evaluate(([again, stall]) => new Promise(done => {
        const t0 = performance.now(), at = [], frames = [], W = __loft.world, tick = W.tick;
        let prev = __strip.color.toArray().join(), second = again == null, held = !stall;
        W.tick = function (dt, t, ...rest) {
          const out = tick.call(this, dt, t, ...rest), c = __strip.color.toArray().join();
          if (c !== prev) { at.push(t * 1000 - t0); prev = c; }
          return out;
        };
        W.goal(t0 / 1000);
        const rec = ts => {
          const now = performance.now();
          frames.push(ts);
          if (!second && now - t0 >= again * 1000) { second = true; W.goal(now / 1000); }
          if (!held && now > t0 + 500 - 30) { held = true; while (performance.now() < t0 + 500 + stall) { /* a long task */ } }
          if (now - t0 < 4600) requestAnimationFrame(rec);
          else { W.tick = tick; done({ at, back: __strip.color.toArray().join(), goal: W.leds.goal, frame: frames.slice(1).map((f, i) => f - frames[i]).sort((a, b) => a - b)[frames.length >> 1] }); }
        };
        requestAnimationFrame(rec);
      }), [again, stall]);
      const pace = at => {
        let most = 0, gap = Infinity;
        for (let i = 0; i < at.length; i++) { let n = 0; for (let j = i; j < at.length && at[j] - at[i] <= 1000; j++) n++; most = Math.max(most, n); if (i) gap = Math.min(gap, at[i] - at[i - 1]); }
        return { most, gap: Math.round(gap) };
      };
      const chill = CHILL.join();
      for (const motion of ['full', 'reduce']) {
        const { ctx, p, errs } = await open(b, { ...DESK, reducedMotion: motion === 'reduce' ? 'reduce' : 'no-preference' });
        await findStrip(p);
        for (const [again, stall] of [[null, 0], [1.0, 0], [1.85, 0], [1.95, 0], [null, 105]]) {
          const r = await changes(p, again, stall), f = pace(r.at);
          const ok = motion === 'reduce' ? r.at.length === 2 : f.most <= 5 && f.gap >= 200;
          check(`the goal flash (${motion} motion${again ? `, a second goal at ${again} s` : ''}${stall ? `, a frame ${stall} ms late` : ''}): under three flashes in any second, never two changes under 200 ms apart, then exactly the scene`,
            ok && r.back === chill && !r.goal, `${r.at.length} changes, at most ${f.most} in a second, closest ${f.gap} ms apart (a frame is ${r.frame.toFixed(1)} ms): ${r.at.map(Math.round).join(' ')}`);
          await p.waitForTimeout(300);
        }
        check(`flash (${motion}): no error`, errs.length === 0, errs.slice(0, 3).join(' | '));
        await ctx.close();
      }
    }
    // ---------- the horn itself, rendered offline ----------
    if (want('horn')) {
      const { ctx, p, errs } = await open(b, DESK);
      // Rendered offline and heard through an analyser every 50 ms (the test page sends anything that reaches the speakers to silence).
      const h = await p.evaluate(async () => {
        const { makeEngine } = await import('/src/audio/core.js'), { makeSfx } = await import('/src/audio/sfx.js');
        const sr = 48000, dur = 2.6, ctx = new OfflineAudioContext(1, sr * dur, sr), an = ctx.createAnalyser(), buf = new Float32Array(2048), env = {};
        an.fftSize = 2048; an.connect(ctx.destination);
        const e = makeEngine(ctx, an);
        makeSfx({ ready: () => e, awake: () => e, eng: () => e, sound: { on: true } }).goalHorn();
        for (let k = 2; k <= 50; k++) {
          const t = k * 0.05;
          ctx.suspend(t).then(() => { an.getFloatTimeDomainData(buf); let s = 0, pk = 0; for (const v of buf) { s += v * v; pk = Math.max(pk, Math.abs(v)); } env[t.toFixed(2)] = [Math.sqrt(s / buf.length), pk]; ctx.resume(); });
        }
        await ctx.startRendering();
        const at = t => env[t.toFixed(2)][0];
        return { peak: Math.max(...Object.values(env).map(v => v[1])), first: at(0.25), gap: at(0.4), second: Math.min(at(0.8), at(1.2), at(1.6)), tail: at(2.5) };
      });
      check('the horn: two blasts, a breath between, loud but never clipping, then quiet', h.peak < 0.95 && h.first > 0.03 && h.second > 0.03 && h.gap < h.first * 0.6 && h.tail < 0.005, JSON.stringify(h));
      check('horn: no error', errs.length === 0, errs.slice(0, 3).join(' | '));
      await ctx.close();
    }
    // ---------- the dust motes are gone; the light switch still works ----------
    if (want('motes')) {
      const { ctx, p, errs } = await open(b, DESK);
      const pts = await p.evaluate(() => { const out = []; __loft.scene.traverse(o => { if (o.isPoints) out.push(o.geometry.attributes.position.count); }); return out; });
      check('no dust motes in the air', !pts.includes(420), JSON.stringify(pts));
      await p.evaluate(() => __lights.set(false)); await p.waitForTimeout(900);
      const off = await p.evaluate(() => ({ k: __lights.k, room: __lights.uniforms.room.value.toArray() }));
      await p.evaluate(() => __lights.set(true)); await p.waitForTimeout(900);
      const on = await p.evaluate(() => ({ k: __lights.k, room: __lights.uniforms.room.value.toArray() }));
      check('the light switch still turns the room down and back exactly', off.k === 0 && off.room.every(v => v < 1) && on.k === 1 && on.room.every(v => v === 1), JSON.stringify({ off, on }));
      check('motes: no error', errs.length === 0, errs.slice(0, 3).join(' | '));
      await ctx.close();
    }
    // ---------- the PC: its lights follow their channels at their own strengths, its perforated steel, and its insides
    // keep their own light when the lamps go off ----------
    if (want('pc')) {
      const { ctx, p, errs } = await open(b, DESK);
      const { OWN_LIGHT } = await import('../web/src/pure/lamps.js');
      // Every colour the PC's lights are drawn in (they are merged by colour, so each mesh is one channel and strength).
      const glow = () => p.evaluate(() => {
        const out = [];
        __loft.scene.traverse(o => { if (o.isMesh && /^(merged_)?(coolant_|cpu_block|pc_fans_|ram\d_led|gpu\d_led)/.test(o.name)) out.push(o.material.color.toArray().map(v => +v.toFixed(4))); });
        return out;
      });
      const has = (list, c) => list.some(a => a.every((v, i) => Math.abs(v - c[i]) < 1e-3));
      // The coolant glows at 0.75 (world.js EMISSIVE.E_coolant), the pump block and the fans at the RGB's 3.2.
      const TEAL = [0.32, 2.88, 2.56], RED = [0.75, 0.09, 0.075], RED_PUMP = [3.2, 0.384, 0.32], TEAL_COOLANT = [0.075, 0.675, 0.6];
      await p.evaluate(() => __loft.screens.run('scene chill', () => {}));
      const start = await glow();
      check('the PC starts with teal fans and RAM, a teal pump block and softer teal coolant', has(start, TEAL) && has(start, [0.3, 2.7, 2.4]) && has(start, TEAL_COOLANT), JSON.stringify(start));
      await p.evaluate(() => __loft.world.coolant('red'));
      await p.waitForTimeout(300);
      const red = await glow();
      check('coolant red: the tubes and reservoir a soft red, the pump block bright red, the fans and RAM as they were',
        has(red, RED) && has(red, RED_PUMP) && has(red, TEAL) && !has(red, TEAL_COOLANT), JSON.stringify(red));
      await p.evaluate(() => __loft.screens.run('scene movie', () => {}));
      await p.waitForTimeout(400);
      const movie = await glow();
      check('Movie dims the fans and RAM but not the coolant', has(movie, [0.096, 0.64, 0.576]) && !has(movie, TEAL) && has(movie, RED) && has(movie, RED_PUMP), JSON.stringify(movie));
      await p.evaluate(() => { __loft.screens.run('scene chill', () => {}); __loft.world.coolant('teal'); });
      const sheet = await p.evaluate(() => {
        const m = __loft.scene.getObjectByName('pc_mesh').material, img = m.map.image, d = img.getContext('2d').getImageData(0, 0, img.width, img.height).data, a = (x, y) => d[(y * img.width + x) * 4 + 3];
        return { transparent: m.transparent, twoSided: m.side === 2, onePass: m.forceSinglePass, hole: a(8, 8), steel: a(0, 16), lamp: m.userData.lamp || null, dims: !!m.customProgramCacheKey && m.customProgramCacheKey() === 'lamp' };
      });
      check('the front mesh is perforated steel: see-through holes, drawn in one pass, dimmed by the lamps like the case', sheet.transparent && sheet.twoSided && sheet.onePass && sheet.hole === 0 && sheet.steel === 255 && !sheet.lamp && sheet.dims, JSON.stringify(sheet));
      // Through the glass, a bare patch of the case's inside wall (beside the reservoir's tube, above the 24-pin cable),
      // without bloom so the pixels are the baked light times the lamps.
      await p.evaluate(() => {
        __loft.setQuality('low');
        const st = document.createElement('style'); st.textContent = 'body * { visibility: hidden !important; } canvas { visibility: visible !important; }'; document.head.append(st);
      });
      const wall = [20.18, 0.182, 1.592];
      await p.evaluate(([w]) => {
        const c = __loft.camera, own = Object.getPrototypeOf(c).lookAt, V = c.position.constructor, E = new V(w[0], 1.5, -0.9), L = new V(w[0], w[2], -w[1]);
        c.lookAt = function () { this.position.copy(E); this.fov = 40; this.updateProjectionMatrix(); return own.call(this, L); };
      }, [wall]);
      await p.waitForTimeout(1200);
      const patch = async () => {
        const at = await p.evaluate(([w]) => { const c = __loft.camera, v = new c.position.constructor(w[0], w[2], -w[1]).project(c); return [Math.round((v.x + 1) / 2 * innerWidth), Math.round((1 - v.y) / 2 * innerHeight)]; }, [wall]);
        const png = await p.screenshot({ clip: { x: at[0] - 6, y: at[1] - 6, width: 12, height: 12 } });
        return p.evaluate(async b64 => {
          const im = new Image(); im.src = 'data:image/png;base64,' + b64; await im.decode();
          const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0);
          const d = g.getImageData(0, 0, c.width, c.height).data, lin = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }, s = [0, 0, 0];
          for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) s[k] += lin(d[i + k]);
          return s.map(v => v / (d.length / 4));
        }, png.toString('base64'));
      };
      const on = await patch();
      await p.evaluate(() => __lights.set(false)); await p.waitForTimeout(1500);
      const off = await patch(), room = await p.evaluate(() => __lights.uniforms.room.value.toArray());
      await p.evaluate(() => __lights.set(true)); await p.waitForTimeout(1500);
      const back = await patch();
      const kept = off.map((v, i) => v / on[i]), want = room.map(r => 1 - (1 - OWN_LIGHT) * (1 - r));
      check('with the lamps off the PC\'s insides keep most of their own light, far more than the room keeps',
        on.every(v => v > 0.004) && kept.every((k, i) => Math.abs(k - want[i]) < 0.1 && k > room[i] + 0.2), JSON.stringify({ on, off, kept, want, room }));
      check('and come back exactly with the lamps on', back.every((v, i) => Math.abs(v - on[i]) < 0.002), JSON.stringify({ on, back }));
      check('pc: no error', errs.length === 0, errs.slice(0, 3).join(' | '));
      await ctx.close();
    }
  } finally {
    await b.close();
  }
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
