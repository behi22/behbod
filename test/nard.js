// The backgammon set on the balcony in a real Chrome: it stands on the balcony as its game begins, and its
// plaque is read by walking up to it. The game is played on that very set: from the press to the first throw nothing on the
// table changes but how it is seen (the house's last picture and the game's own from the same place, dot by dot), by day,
// in the evening and in the rain, with the lamps off, at a desk and on a phone, from three places on the balcony and from a
// chair; closed in the middle of a game, the set stands as it did before it. And a set that cannot be fetched is asked for
// again by the next press.
// PARTS: set, plaque, seam, out, away.
//   LOFT_URL=http://127.0.0.1:8871 node test/nard.js [outdir] [part,part]
const fs = require('fs'), path = require('path');
const pw = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const { launch } = require('./quiet');
const OUT = process.argv[2] || 'test-output/nard', ONLY = process.argv[3] || 'all', BASE = process.env.LOFT_URL || 'http://127.0.0.1:8810';
const want = part => ONLY === 'all' || ONLY.split(',').includes(part);
fs.mkdirSync(OUT, { recursive: true });
let fails = 0;
const check = (name, ok, detail = '') => { if (!ok) fails++; console.log(`${name}: ${detail} ${ok ? 'PASS' : 'FAIL'}`); };
const DESK = { viewport: { width: 1280, height: 800 } }, PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
const OUTSIDE = /youtube|google|gstatic|ytimg|ggpht|doubleclick|open-meteo/;

async function open(b, opts = DESK, query = '', errs = [], before) {
  const ctx = await b.newContext(opts), p = await ctx.newPage();
  p.on('pageerror', e => errs.push(e.message));
  p.on('console', m => { if ((m.type() === 'error' || /THREE\.WebGL|\[loft\]/.test(m.text())) && !/favicon/.test(m.text()) && !OUTSIDE.test(m.location()?.url || '')) errs.push(m.text().slice(0, 300)); });
  await before?.(p);
  await p.goto(`${BASE}/?auto&matchday=off&q=${opts.isMobile ? 'medium' : 'high'}${query}`);
  await p.waitForFunction(() => window.__loft && __loft.renderer.info.render.calls > 0, null, { timeout: 120000 });
  return { ctx, p, errs };
}
const stood = p => p.waitForFunction(() => window.__nard.set, null, { timeout: 60000 });
const standAt = (p, [x, y, z = 0]) => p.evaluate(([x, y, z]) => __loft.pos.set(x, z + 0.05, -y), [x, y, z]);
const prompt = p => p.evaluate(() => (document.getElementById('prompt').classList.contains('on') ? document.getElementById('prompt').lastChild.nodeValue : ''));
const spotOf = (p, id) => p.evaluate(id => __loft.things.find(t => t.id === id)?.at, id);
// Where everything that moves on the table is, in millimetres and hundredths of a turn.
const lying = p => p.evaluate(() => {
  const s = __nard.set, of = o => [...o.position.toArray().map(v => Math.round(v * 1000)), ...o.quaternion.toArray().map(v => Math.round(v * 100))];
  return JSON.stringify({ checkers: s.checkers.map(of), cup: of(s.cup), dice: s.dice.map(d => [d.visible, d.parent === s.cup, ...of(d)]), near: s.near.visible });
});

// Keeps the house's last picture and the game's first own one: the room's held picture as it is shown before anything goes
// soft, and, once it all has, what the game draws. How far the held one is from the last the house itself put on the screen, and
// how the camera moves on the way.
const record = p => p.evaluate(() => {
  const L = __loft, r = L.renderer, gl = r.getContext(), was = r.render, W = r.domElement;
  const dots = () => { const c = document.createElement('canvas'); c.width = W.width; c.height = W.height; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(W, 0, 0); return g.getImageData(0, 0, c.width, c.height); };
  void gl;
  const last = document.createElement('canvas'), lg = last.getContext('2d'); last.width = innerWidth; last.height = innerHeight;
  // A phone's canvas grows sharper in that moment, so there the two are brought to one size from different ones.
  const small = c => { const s = document.createElement('canvas'); s.width = last.width; s.height = last.height; const g = s.getContext('2d', { willReadFrequently: true }); g.drawImage(c, 0, 0, s.width, s.height); return g.getImageData(0, 0, s.width, s.height).data; };
  const seen = window.__seam = { way: [], sheets: [], haze: [] };
  r.render = function (scene, camera) {
    const much = scene.children[0]?.material?.uniforms?.much;
    was.call(this, scene, camera);
    if (r.getRenderTarget()) return;
    if (!much) { if (!seen.house) lg.drawImage(W, 0, 0, last.width, last.height); return; }
    seen.haze.push(much.value);
    if (much.value === 0 && !seen.house) {
      const a = small(last), b = small(W); let s = 0, over = 0;
      for (let i = 0; i < a.length; i += 4) { const d = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])); s += d; if (d > 12) over++; }
      seen.held = { mean: s / (a.length / 4), over: over / (a.length / 4) };
      seen.house = dots();
    }
    if (much.value === 1 && !seen.game) seen.game = dots();
  };
  const step = () => {
    seen.way.push(L.camera.position.toArray());
    if (!seen.game) { if (seen.way.length % 12 === 1 && seen.sheets.length < 14) { const c = document.createElement('canvas'); c.width = 480; c.height = Math.round(480 * W.height / W.width); c.getContext('2d').drawImage(W, 0, 0, c.width, c.height); seen.sheets.push(c); } }
    if (seen.way.length < 2000 && !seen.game) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
  window.__unrecord = () => { r.render = was; };
});
// The two laid over each other, over the table's top and all that lies on it: how far apart, in steps of 255.
const apart = p => p.evaluate(async () => {
  __unrecord();
  const { house, game } = __seam, L = __loft, { width: w, height: h } = house, THREE = await import('three');
  // The top and what stands on it, seen by the house's camera.
  const rt = new THREE.WebGLRenderTarget(w, h), mask = new Uint8Array(w * h * 4), r = L.renderer, near = __nard.set.near, plain = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false }), stage = new THREE.Scene(), parent = near.parent;
  stage.overrideMaterial = plain; stage.matrixWorldAutoUpdate = false; stage.children.push(near);
  const into = r.getRenderTarget(), alpha = r.getClearAlpha(), tone = new THREE.Color(); r.getClearColor(tone);
  r.setRenderTarget(rt); r.setClearColor(0, 0); r.clear(); r.render(stage, L.camera); r.readRenderTargetPixels(rt, 0, 0, w, h, mask); r.setRenderTarget(into); r.setClearColor(tone, alpha);
  stage.children.length = 0; void parent; rt.dispose(); plain.dispose();
  // A dot at an edge is smoothed two ways, by the house in its finished picture and by the game as it draws, and the khatam
  // is all edges: they differ there by a little. A set half a dot off its place would put 8.5 % of the dots over 12.
  const on = (x, y) => x >= 0 && y >= 0 && x < w && y < h && mask[((h - 1 - y) * w + x) * 4] > 200;
  let n = 0, sum = 0, over = 0, most = 0; const tone1 = [0, 0, 0], tone2 = [0, 0, 0], sheet = document.createElement('canvas'), g = sheet.getContext('2d'), diff = new ImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4, inside = on(x - 2, y) && on(x + 2, y) && on(x, y - 2) && on(x, y + 2), d = Math.max(...[0, 1, 2].map(k => Math.abs(house.data[i + k] - game.data[i + k])));
    diff.data[i] = diff.data[i + 1] = diff.data[i + 2] = Math.min(255, d * 6); diff.data[i + 3] = 255;
    if (!inside) continue;
    n++; sum += d; if (d > 12) over++; most = Math.max(most, d);
    for (let k = 0; k < 3; k++) { tone1[k] += house.data[i + k]; tone2[k] += game.data[i + k]; }
  }
  sheet.width = w * 3; sheet.height = h; g.putImageData(house, 0, 0); g.putImageData(game, w, 0); g.putImageData(diff, w * 2, 0);
  const strip = document.createElement('canvas'), s = __seam.sheets; strip.width = (s[0]?.width || 1) * 4; strip.height = Math.ceil(s.length / 4) * (s[0]?.height || 1);
  s.forEach((c, i) => strip.getContext('2d').drawImage(c, (i % 4) * c.width, Math.floor(i / 4) * c.height));
  const hz = __seam.haze;
  return { dots: n, mean: sum / n, over: over / n, most, held: __seam.held, tone: tone1.map((v, k) => (tone2[k] - v) / n), eased: hz.every((v, i) => !i || v >= hz[i - 1]), steps: hz.filter(v => v > 0 && v < 1).length, frames: __seam.way.length,
    sheet: sheet.toDataURL('image/jpeg', 0.9), way: strip.toDataURL('image/jpeg', 0.88) };
});
const save = (name, url) => fs.writeFileSync(path.join(OUT, name), Buffer.from(url.split(',')[1], 'base64'));

(async () => {
  const b = await launch(pw.chromium, { channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
  try {
    if (want('set')) {
      const { ctx, p, errs } = await open(b, DESK, '');
      await stood(p);
      const s = await p.evaluate(async () => {
        const { Box3, Vector3 } = await import('three'), s = __nard.set, box = new Box3().setFromObject(s.near), mid = box.getCenter(new Vector3()), col = __loft.meta.colliders.find(c => c.name === 'backgammon_table');
        const kinds = { draws: 0, tris: 0 }; s.group.traverseVisible(o => { if (o.isMesh) { kinds.draws++; kinds.tris += (o.geometry.index.count / 3) * (o.count || 1); } });
        return { mid: [mid.x, mid.z], lowest: box.min.y, col: !!col, ...kinds, shown: s.group.parent === __loft.scene };
      });
      check('it stands in the house, over its own collider', s.shown && s.col && Math.hypot(s.mid[0] - 15, s.mid[1] + 16.6) < 0.1, JSON.stringify(s));
      check('and costs few draws', s.draws <= 17 && s.tris < 330000, `${s.draws} draws, ${s.tris} triangles`);
      const at = JSON.parse(await lying(p)), { newGame } = await import('../web/src/games/pure/backgammon.js'), { opening } = await import('../web/src/pure/nard.js');
      check('the board lies as a game begins: thirty checkers, the cup beside it with one die', opening(newGame()).every(([, q], i) => q.every((v, k) => Math.abs(v * 1000 - at.checkers[i][k]) <= 1)) && at.dice[0][0] && at.dice[0][1] && !at.dice[1][0]);
      check('no plate and no board drawn by the page is left', await p.evaluate(() => !__loft.screens.textures.backgammon && __loft.scene.getObjectsByProperty('name', 'plaque_nard').length === 1));
      check('set: no error', !errs.length, errs.slice(0, 3).join(' | '));
      await ctx.close();
    }

    if (want('plaque')) {
      const { ctx, p, errs } = await open(b);
      await stood(p);
      await standAt(p, await spotOf(p, 'plaque_nard'));
      await p.waitForTimeout(1500);
      check('at the stand E reads the plaque', (await prompt(p)) === 'Read the plaque', await prompt(p));
      await p.screenshot({ path: path.join(OUT, 'plaque.png') });
      await p.keyboard.press('KeyE');
      await p.waitForSelector('.plq', { timeout: 20000 });
      const card = await p.evaluate(async () => { const { PLAQUES } = await import('./src/pure/shahnameh.js'), c = document.querySelector('.plq'), r = c.getBoundingClientRect(); return { same: c.querySelector('p').textContent === PLAQUES.plaque_nard.text, buttons: [...c.querySelectorAll('button')].map(b => b.textContent).join(), inside: r.top >= 0 && r.bottom <= innerHeight }; });
      check('its card has the whole story, and Play backgammon first', card.same && card.buttons === 'Play backgammon,Close' && card.inside, JSON.stringify(card));
      await p.screenshot({ path: path.join(OUT, 'card.png') });
      await p.keyboard.press('Enter');
      await p.waitForSelector('.g-bgx-pick', { timeout: 30000 });
      check('and Play backgammon opens it on the table', await p.evaluate(() => !document.querySelector('.plq')));
      await p.keyboard.press('Escape');
      check('plaque: no error', !errs.length, errs.slice(0, 3).join(' | '));
      await ctx.close();
    }

    if (want('slow')) {
      // Regression: beside the table with its set still on the way, everything built behind the scenes stood still, the pets too.
      let send; const held = new Promise(done => { send = done; });
      const { ctx, p, errs } = await open(b, DESK, '', [], p => p.route(/nard\.glb/, async r => { await held; await r.continue(); }));
      await standAt(p, [14.4, 17.3]);
      await p.waitForTimeout(4000);
      const still = await p.evaluate(async () => ({ set: !!__nard.set, still: !!(await import('./src/pure/slices.js')).paused() }));
      check('the set still on its way, and nothing in the house waits for it', !still.set && !still.still, JSON.stringify(still));
      send();
      await stood(p);
      await p.evaluate(async () => { window.__slices = await import('./src/pure/slices.js'); });
      const made = await p.waitForFunction(() => !!__slices.paused(), null, { timeout: 15000 }).then(() => true, () => false);
      const over = await p.waitForFunction(() => !__slices.paused(), null, { timeout: 40000 }).then(() => true, () => false);
      check('once it is there the board is made ready, with the page to itself for that long', made && over, JSON.stringify({ made, over }));
      check('slow: no error', !errs.length, errs.slice(0, 3).join(' | '));
      await ctx.close();
    }

    if (want('seam')) {
      const PLACES = { door: [12.9, 15.9], rail: [14.4, 17.3], east: [17.2, 16.2], chair: 'backgammon_east' };
      const CASES = [['day', DESK, '&time=12:30', 'door'], ['day by the rail', DESK, '&time=12:30', 'rail'], ['evening', DESK, '&time=21:30', 'door'], ['evening from the east', DESK, '&time=21:30', 'east'], ['evening from a chair', DESK, '&time=21:30', 'chair'],
        ['dusk', DESK, '&time=16:40', 'door'], ['rain at night', DESK, '&time=21:30&weather=rain', 'door'], ['evening, lamps off', DESK, '&time=21:30', 'door', true], ['a phone by day', PHONE, '&time=12:30', 'door'], ['a phone in the evening', PHONE, '&time=21:30', 'door'], ['a phone from a chair', PHONE, '&time=21:30', 'chair']];
      for (const [name, opts, query, from, dark] of CASES.filter(c => !process.env.CASE || c[0] === process.env.CASE)) {
        const { ctx, p, errs } = await open(b, opts, query);
        await stood(p);
        if (dark) await p.evaluate(() => __lights.set(false));
        if (from === 'chair') { await p.evaluate(id => __loft.act(id), PLACES.chair); } else { await standAt(p, PLACES[from]); await p.evaluate(() => { __loft.yaw = Math.atan2(__loft.pos.x - 15, __loft.pos.z + 16.6); }); }
        await p.waitForTimeout(4000);
        await record(p);
        await p.evaluate(() => __loft.act('backgammon'));
        await p.waitForFunction(() => window.__seam.game && document.querySelector('.g-bgx-pick'), null, { timeout: 40000 });
        const s = await apart(p), file = name.replace(/\W+/g, '-');
        save(`seam-${file}.jpg`, s.sheet); save(`way-${file}.jpg`, s.way);
        check(`${name}: the table is the same to the dot, in the house and in the game`, s.dots > 20000 && s.mean < (opts.isMobile ? 5 : 1) && s.over < (opts.isMobile ? 0.12 : 0.02) && s.tone.every(v => Math.abs(v) < 0.6), `${s.dots} dots, ${s.mean.toFixed(2)} of 255 apart on average, ${(s.over * 100).toFixed(2)} % over 12, colours ${s.tone.map(v => v.toFixed(2)).join(' ')}`);
        check(`${name}: the moment of the change shows nothing: the first picture of the game is the house's last`, s.held.mean < (opts.isMobile ? 1.5 : 0.1) && s.held.over < (opts.isMobile ? 0.02 : 0.001), `${s.held.mean.toFixed(2)} of 255 apart, ${(s.held.over * 100).toFixed(2)} % over 12`);
        check(`${name}: the room goes soft bit by bit`, s.eased && s.steps >= 3, `${s.steps} pictures between sharp and soft, ${s.frames} on the way`);
        check(`${name}: no error`, !errs.length, errs.slice(0, 3).join(' | '));
        await ctx.close();
      }
    }

    if (want('out')) {
      const { ctx, p, errs } = await open(b, DESK, '&time=21:30');
      await stood(p);
      await standAt(p, [12.9, 15.9]);
      await p.waitForTimeout(1500);
      const before = await lying(p), eye = await p.evaluate(() => __loft.camera.position.toArray());
      await p.evaluate(() => __loft.act('backgammon'));
      await p.waitForSelector('.g-bgx-pick', { timeout: 40000 });
      await p.click('.g-bgx-pick .g-main');
      await p.waitForTimeout(3000);
      const during = await lying(p);
      await p.waitForTimeout(3500);
      await p.keyboard.press('Escape');
      const after = await lying(p), back = await p.evaluate(() => __loft.camera.position.toArray());
      check('closed in the middle of a game, the set stands as it did, before the house is seen again', after === before && during !== before, `${during !== before ? 'it had moved' : 'nothing had moved'}`);
      check('and the camera is back where it was', Math.hypot(...eye.map((v, k) => v - back[k])) < 0.15);
      await p.waitForTimeout(800);
      await p.screenshot({ path: path.join(OUT, 'out.png') });
      check('out: no error', !errs.length, errs.slice(0, 3).join(' | '));
      await ctx.close();
    }

    if (want('away')) {
      let closed = true;
      const { ctx, p, errs } = await open(b, DESK, '', [], p => p.route('**/assets/nard/nard.glb', r => (closed ? r.abort() : r.continue())));
      await p.waitForTimeout(3000);
      await p.evaluate(() => __loft.act('backgammon'));
      await p.waitForFunction(() => /could not be fetched/.test(document.querySelector('.g-overlay')?.textContent || ''), null, { timeout: 30000 }).catch(() => {});
      const said = await p.evaluate(() => document.querySelector('.g-overlay')?.textContent || '');
      check('a set that cannot be fetched: the game says so in plain words', /could not be fetched/.test(said), said.slice(0, 160));
      await p.keyboard.press('Escape');
      closed = false;
      await p.evaluate(() => __loft.act('backgammon'));
      const there = await p.waitForSelector('.g-bgx-pick', { timeout: 40000 }).then(() => true, () => false);
      check('and the next press fetches it', there && await p.evaluate(() => !!__nard.set));
      await p.keyboard.press('Escape');
      const real = errs.filter(e => !/nard\.glb|Failed to load resource|could not be set out|TypeError: Failed to fetch|net::ERR_FAILED/.test(e));
      check('away: no other error', !real.length, real.slice(0, 3).join(' | '));
      await ctx.close();
    }
  } finally { await b.close(); }
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
