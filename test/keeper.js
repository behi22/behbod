// The desk shelf and the keeper's corner in a real Chrome, at a computer and on phones: the three figures in place of
// the baked pegs, lamps on and off; the penalty ball (the old keepy-up ball's football, made smaller, on the spot, and
// no juggling left anywhere); and the save of the week in 3D on the TV menu (the house's, the visitor's own when better,
// an old week's ignored, storage blocked, and a save made in goal kept as the visitor's, then replayed from its own
// moment and minute with Play, Pause, the four speeds, the three angles and the timeline all checked).
//   LOFT_URL=http://127.0.0.1:8852 node test/keeper.js [outdir] [parts]
// Parts: shelf, shelfphone, penball, replay, replayown, replayphone, keepersave, and cost (it times frames: run it
// alone, under `timing`; SMOOTH_CPU=4 slows the processor; against a version without the shelf it prints the house's
// own frames).
const fs = require('fs'), path = require('path');
const pw = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const { launch } = require('./quiet');
const BASE = process.env.LOFT_URL || 'http://127.0.0.1:8810';
const OUT = process.argv[2] || 'test-output/keeper';
const ONLY = process.argv[3] || 'shelf,shelfphone,penball,replay,replayown,replayphone,keepersave';
fs.mkdirSync(OUT, { recursive: true });
const want = part => ONLY.split(',').includes(part);
const b2t = (x, y, z) => ({ x, y: z, z: -y });
let fails = 0;
const check = (name, ok, detail = '') => { if (!ok) fails++; console.log(`${name}${detail ? ': ' + detail : ''} ${ok ? 'PASS' : 'FAIL'}`); };
const DESK = { viewport: { width: 1280, height: 800 } };
const UPRIGHT = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const OUTSIDE = /youtube|google|gstatic|ytimg|ggpht|doubleclick|open-meteo|profile-art/;

function watch(p, errs) {
  p.on('pageerror', e => errs.push(e.message));
  p.on('response', r => { if (r.status() >= 400 && !OUTSIDE.test(r.url())) errs.push(`http ${r.status()} ${r.url().slice(0, 140)}`); });
  p.on('requestfailed', r => { if (!OUTSIDE.test(r.url()) && !/run\.mp3|\.mp4/.test(r.url())) errs.push(`failed ${r.url().slice(0, 140)}`); });
  p.on('console', m => {
    if (m.type() === 'error' && !/favicon/.test(m.text()) && !OUTSIDE.test(m.location()?.url || '')) errs.push(m.text().slice(0, 200));
    if (m.type() === 'warning' && /\[(loft|range)\]/.test(m.text())) errs.push(m.text().slice(0, 200));
  });
}
async function open(b, opts, { init = null, keeper = true } = {}) {
  const ctx = await b.newContext(opts);
  if (init) await ctx.addInitScript(init);
  const p = await ctx.newPage(), errs = [];
  watch(p, errs);
  // The room as it is on any day: on a Real Madrid game day it turns white and gold a few seconds in, under the pictures.
  await p.goto(`${BASE}/?auto&matchday=off&q=${opts.isMobile ? 'medium' : 'high'}`);
  await p.waitForFunction(k => window.__loft && (!k || window.__keeper) && window.__loft.renderer.info.render.calls > 0, keeper, { timeout: 120000 });
  return { ctx, p, errs };
}
// Where a point (three's axes) is on the screen, and what of the page is on top there.
const onScreen = (p, v) => p.evaluate(v => {
  const c = __loft.camera.position.clone().set(v.x, v.y, v.z).project(__loft.camera);
  const x = (c.x + 1) / 2 * innerWidth, y = (1 - c.y) / 2 * innerHeight, top = document.elementFromPoint(x, y);
  return { x, y, z: c.z, top: top ? top.tagName : null };
}, v);
// A fixed camera's picture (eye and target in the room's axes) at 320 x 200, without the character: its pixels.
const picture = (p, eye, at) => p.evaluate(async ([e, a]) => {
  const L = __loft, c = L.camera.clone(), r = L.renderer, THREE = await import('three');
  c.position.set(e.x, e.y, e.z); c.lookAt(a.x, a.y, a.z); c.fov = 40; c.near = 0.02; c.aspect = 1.6; c.updateProjectionMatrix();
  const pr = r.getPixelRatio(), size = r.getSize(new THREE.Vector2());
  r.setPixelRatio(1); r.setSize(320, 200, false);
  const vis = L.me.root.visible; L.me.root.visible = false;
  r.render(L.scene, c);
  const url = r.domElement.toDataURL('image/png');
  L.me.root.visible = vis; r.setPixelRatio(pr); r.setSize(size.x, size.y, false);
  const img = await new Promise(res => { const i = new Image(); i.onload = () => res(i); i.src = url; });
  const cv = document.createElement('canvas'); cv.width = 320; cv.height = 200;
  const g = cv.getContext('2d'); g.drawImage(img, 0, 0);
  return { url, px: Array.from(g.getImageData(0, 0, 320, 200).data) };
}, [b2t(...eye), b2t(...at)]);
// How much a picture changed inside and outside a box of pixels [x0, y0, x1, y1].
function changed(A, B, box) {
  let inN = 0, inC = 0, outN = 0, outC = 0;
  for (let y = 0; y < 200; y++) for (let x = 0; x < 320; x++) {
    const i = (y * 320 + x) * 4, d = (Math.abs(A.px[i] - B.px[i]) + Math.abs(A.px[i + 1] - B.px[i + 1]) + Math.abs(A.px[i + 2] - B.px[i + 2])) / 3 > 30;
    if (x >= box[0] && x < box[2] && y >= box[1] && y < box[3]) { inN++; inC += d; } else { outN++; outC += d; }
  }
  return { inside: inC / inN, outside: outC / outN };
}
const mean = (A, box) => { let s = 0, n = 0; for (let y = box[1]; y < box[3]; y++) for (let x = box[0]; x < box[2]; x++) { const i = (y * 320 + x) * 4; s += 0.2126 * A.px[i] + 0.7152 * A.px[i + 1] + 0.0722 * A.px[i + 2]; n++; } return s / n; };
const save = (A, name) => fs.writeFileSync(path.join(OUT, name), Buffer.from(A.url.split(',')[1], 'base64'));
// The shelf straight on from a step in front of it.
const SHELF_EYE = [[21.25, 1.7, 3.1], [21.88, 1.7, 3.04]];
// Where in that shelf picture the three figures stand (pixels), found by projecting their spots.
const SHELF_BOX = [40, 60, 280, 175];
// The floor of the studio, a little back from the desk, from where a visitor looks up at the shelf.
const STUDIO_FLOOR = [19.2, 1.7, 0.45];

(async () => {
  const F = await import('../web/src/pure/figures.js');
  const meta = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'web', 'assets', 'world.json')));
  const b = await launch(pw.chromium, { channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
  try {
    if (want('shelf')) {
      const { ctx, p, errs } = await open(b, DESK);
      const early = await p.evaluate(() => __keeper.figures.built);
      check('the figures are not built while the house opens', early === false);
      const before = await picture(p, ...SHELF_EYE);
      const built = await p.waitForFunction(() => __keeper.figures.built, null, { timeout: 30000 }).then(() => true, () => false);
      check('a few seconds on, the figures are built in spare moments', built, errs.slice(0, 3).join(' | '));
      if (!built) throw new Error('the figures were never built');
      await p.waitForTimeout(500);
      const pegs = await p.evaluate(async () => {
        const F = await import('./src/pure/figures.js');
        const g = __loft.scene.getObjectByName('studio_baked').geometry, idx = g.index.array;
        const inside = F.trianglesInside(idx, g.attributes.position.array, F.PEG_BOXES);
        return { inside: inside.length, live: inside.filter(t => !(idx[t] === idx[t + 1] && idx[t] === idx[t + 2])).length, folded: __keeper.figures.folded, ranges: g.index.updateRanges.length };
      });
      check('the three baked peg figures are folded away, every one of their triangles', pegs.folded === 516 && pegs.inside === 516 && pegs.live === 0, JSON.stringify(pegs));
      // Hidden figures show the shelf as the pegs left it: the pegs' place changes, nothing else does.
      const hide = v => p.evaluate(v => { for (const n of ['shelf_figures', 'bobble_head']) __loft.scene.getObjectByName(n).visible = v; }, v);
      await hide(false);
      const empty = await picture(p, ...SHELF_EYE);
      await hide(true);
      const after = await picture(p, ...SHELF_EYE);
      save(before, 'shelf-before.png'); save(empty, 'shelf-empty.png'); save(after, 'shelf-after.png');
      const gone = changed(before, empty, SHELF_BOX), shown = changed(empty, after, SHELF_BOX);
      check('on screen the pegs are gone and the rest of the shelf is as it was', gone.inside > 0.02 && gone.outside < 0.003, JSON.stringify(gone));
      check('and the figures stand where they stood', shown.inside > 0.04 && shown.outside < 0.003, JSON.stringify(shown));
      const fit = await p.evaluate(() => {
        const g = __loft.scene.getObjectByName('shelf_figures').geometry, a = g.attributes.position.array;
        const parts = [0, 1, 2].map(() => ({ x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity, z0: Infinity, z1: -Infinity, n: 0 }));
        for (let i = 0; i < a.length; i += 3) {
          const k = a[i + 2] > -1.625 ? 0 : a[i + 2] > -1.775 ? 1 : 2, q = parts[k];
          q.x0 = Math.min(q.x0, a[i]); q.x1 = Math.max(q.x1, a[i]); q.y0 = Math.min(q.y0, a[i + 1]); q.y1 = Math.max(q.y1, a[i + 1]); q.z0 = Math.min(q.z0, a[i + 2]); q.z1 = Math.max(q.z1, a[i + 2]); q.n++;
        }
        const h = __loft.scene.getObjectByName('bobble_head'), head = { x0: Infinity, x1: -Infinity, y1: -Infinity };
        h.updateMatrixWorld(true);
        h.traverse(o => { if (o.isMesh) { o.geometry.computeBoundingBox(); const bb = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld); head.x0 = Math.min(head.x0, bb.min.x); head.x1 = Math.max(head.x1, bb.max.x); head.y1 = Math.max(head.y1, bb.max.y); } });
        return { parts, head, tris: (a.length / 9) | 0 };
      });
      const [pishi, behi, jessi] = fit.parts;
      const onShelf = q => q.x0 >= 21.785 && q.x1 <= 21.955 && q.y0 >= 2.9645;
      check('each figure stands on the shelf, clear of its front edge and the wall behind', fit.parts.every(onShelf) && fit.head.x0 >= 21.785 && fit.head.x1 <= 21.955, JSON.stringify(fit.parts.map(q => [q.x0, q.x1, q.y0].map(v => +v.toFixed(3)))));
      check('a tiny Pishi and a tiny Jessi about 10 cm tall either side, the bobblehead about 18 cm in the middle', pishi.y1 - 2.965 > 0.07 && pishi.y1 - 2.965 < 0.14 && jessi.y1 - 2.965 > 0.07 && jessi.y1 - 2.965 < 0.14 && fit.head.y1 - 2.965 > 0.15 && fit.head.y1 - 2.965 < 0.21 && behi.n > 0,
        `pishi ${(pishi.y1 - 2.965).toFixed(3)}, jessi ${(jessi.y1 - 2.965).toFixed(3)}, bobblehead ${(fit.head.y1 - 2.965).toFixed(3)} m`);
      const mats = await p.evaluate(() => {
        const body = __loft.scene.getObjectByName('shelf_figures'), head = __loft.scene.getObjectByName('bobble_head'), meshes = [];
        head.traverse(o => { if (o.isMesh) meshes.push(o); });
        return { body: body.material.customProgramCacheKey?.() === 'lamp', head: meshes[0].material === body.material, eyes: meshes[1].material.userData.lamp === 'glow' && meshes[1].material.color.g > 1.3 };
      });
      check('the figures dim with the lamps, the bobblehead\'s eyes keep their glow', mats.body && mats.head && mats.eyes, JSON.stringify(mats));
      // From the studio floor, a click on the bobblehead sets its head nodding, and I stay where I am.
      await p.evaluate(([v]) => { __loft.pos.set(v.x, v.y + 0.05, v.z); __loft.yaw = -Math.PI / 2; }, [b2t(...STUDIO_FLOOR)]);
      await p.waitForTimeout(1200);
      const head = await onScreen(p, b2t(F.PEG_X, -F.PEG_Z[1], F.SHELF_TOP + 0.14));
      // Seen in the room, each of their materials is one the house already draws with, or draws with a shader another
      // material already uses, so no shader is built for them.
      const shared = await p.evaluate(() => {
        const r = __loft.renderer, mine = new Set(), mats = [], others = new Set();
        for (const n of ['shelf_figures', 'bobble_head']) __loft.scene.getObjectByName(n).traverse(o => { if (o.isMesh) { mine.add(o); mats.push(o.material); } });
        __loft.scene.traverse(o => { if (o.isMesh && !mine.has(o)) for (const m of [].concat(o.material)) others.add(m); });
        return mats.map(m => others.has(m) || r.properties.get(m).currentProgram?.usedTimes > 1);
      });
      check('the figures cost no new shader and a few draws', shared.length === 3 && shared.every(Boolean) && fit.tris < 40000, `${JSON.stringify(shared)}; ${fit.tris} triangles`);
      await p.screenshot({ path: path.join(OUT, 'shelf-from-floor.png') });
      check('from the studio floor the bobblehead is on screen', head.z < 1 && head.x > 0 && head.x < 1280 && head.y > 0 && head.y < 800 && head.top === 'CANVAS', JSON.stringify(head));
      await p.mouse.click(head.x, head.y);
      await p.waitForTimeout(250);
      const bob = await p.evaluate(() => ({ on: __keeper.figures.bobbing, tilt: __keeper.figures.tilt, route: __loft.route }));
      check('a click on it bobs its head, without walking me off', bob.on && Math.abs(bob.tilt[0]) + Math.abs(bob.tilt[1]) > 0.02 && bob.route === 0, JSON.stringify(bob));
      await p.waitForFunction(() => !__keeper.figures.bobbing, null, { timeout: 10000 }).catch(() => {});
      const still = await p.evaluate(() => ({ on: __keeper.figures.bobbing, tilt: __keeper.figures.tilt }));
      check('and it settles back still within a few seconds', !still.on && still.tilt.every(v => v === 0), JSON.stringify(still));
      // With the lamps off the figures dim with the room.
      await p.evaluate(() => window.__lights.set(false));
      await p.waitForFunction(() => window.__lights.k === 0, null, { timeout: 10000 });
      const dark = await picture(p, ...SHELF_EYE);
      save(dark, 'shelf-lamps-off.png');
      await p.evaluate(() => window.__lights.set(true));
      const dim = mean(dark, SHELF_BOX) / mean(after, SHELF_BOX);
      check('with the lamps off the figures go dim with the room', dim < 0.75 && dim > 0.05, dim.toFixed(3));
      check('the shelf: no error', errs.length === 0, errs.slice(0, 3).join(' | '));
      await ctx.close();
    }

    if (want('shelfphone')) {
      // On a phone, from the studio floor: the figures in place, and a tap on the bobblehead bobs it.
      const { ctx, p, errs } = await open(b, UPRIGHT);
      await p.waitForFunction(() => __keeper.figures.built, null, { timeout: 30000 });
      await p.evaluate(([v]) => { __loft.pos.set(v.x, v.y + 0.05, v.z); __loft.yaw = -Math.PI / 2; }, [b2t(...STUDIO_FLOOR)]);
      await p.waitForTimeout(1500);
      const head = await onScreen(p, b2t(F.PEG_X, -F.PEG_Z[1], F.SHELF_TOP + 0.14));
      await p.screenshot({ path: path.join(OUT, 'phone-shelf.png') });
      check('phone: from the studio floor the bobblehead is on screen', head.z < 1 && head.x > 0 && head.x < 390 && head.y > 0 && head.y < 844 && head.top === 'CANVAS', JSON.stringify(head));
      await p.touchscreen.tap(head.x, head.y);
      await p.waitForTimeout(200);
      check('phone: a tap on the bobblehead bobs it, without walking me off', await p.evaluate(() => __keeper.figures.bobbing && __loft.route === 0));
      check('phone shelf: no error', errs.length === 0, errs.slice(0, 3).join(' | '));
      await ctx.close();
    }

    if (want('penball')) {
      // The penalty ball: white with eight large stars (navy and green in turn) from its map, a soft shadow, resting on
      // the spot; the juggling is gone, so nothing offers it and no second ball lies in the corner. The net hangs in
      // the goal behind it.
      const { ctx, p, errs } = await open(b, DESK);
      await p.waitForFunction(() => { let ok = false; __loft.scene.getObjectByName('penalty_ball')?.traverse(o => { if (o.material?.map?.image?.complete) ok = true; }); return ok; }, null, { timeout: 15000 }).catch(() => {});
      const r = await p.evaluate(() => {
        const S = __loft.scene, ball = S.getObjectByName('penalty_ball'), spot = __loft.meta.points.pen_spot;
        if (!ball) return { ball: false };
        let radius = 0, map = null;
        ball.traverse(o => { if (o.isMesh) { o.geometry.computeBoundingSphere(); radius = Math.max(radius, o.geometry.boundingSphere.radius); map = o.material.map?.image || map; } });
        const net = S.getObjectByName('goal_net');
        return { ball: true, keepy: !!S.getObjectByName('keepy_ball'), at: [ball.position.x, ball.position.y, ball.position.z], spot, radius: +radius.toFixed(4),
          offered: __loft.things.some(t => /keep (the|it)/i.test(t.label || '') || t.id === 'keepy'), map: map ? [map.naturalWidth || map.width, map.naturalHeight || map.height] : null,
          net: net ? net.children.length : 0 };
      });
      check('the penalty ball is the football, about 15 cm across', r.ball && r.radius > 0.07 && r.radius < 0.085, JSON.stringify(r));
      check('it wears its star map', JSON.stringify(r.map) === '[1024,512]', JSON.stringify(r.map));
      check('the net hangs in the goal: its back and both sides', r.net === 3, String(r.net));
      check('it rests on the spot', r.ball && Math.abs(r.at[0] - r.spot[0]) < 1e-6 && Math.abs(r.at[2] + r.spot[1]) < 1e-6 && Math.abs(r.at[1] - (r.spot[2] + 0.075)) < 1e-6, JSON.stringify(r.at));
      check('no keepy-up ball anywhere, and nothing offers juggling', !r.keepy && !r.offered, JSON.stringify(r));
      await p.evaluate(([x, y, z]) => __loft.pos.set(x, z + 0.05, -y), [8.9, 2.25, 0]);
      await p.waitForTimeout(900);
      check('on the spot, E takes a penalty', await p.evaluate(() => __loft.near) === 'penalties');
      check('penalty ball: no error', errs.length === 0, errs.slice(0, 3).join(' | '));
      await ctx.close();
    }

    // ---------- the save of the week ----------
    // The house's save for this week, worked out in the page from the same pure code, its points made `points`, kept as
    // the visitor's own for week `week` (default this one). Returns the house's own points.
    const keepOwn = (p, points, week = null) => p.evaluate(async ([points, week]) => {
      const R = await import('./src/games/pure/matchrec.js'), s = R.makeWeekSearch(R.weekKey());
      while (!s.run(500));
      localStorage.setItem(R.KEY, R.pack({ ...s.best, points, week: week || R.weekKey() }));
      return s.best.points;
    }, [points, week]);
    // From here on the house's save of the week is its own, scored `points`, and set against mine by the app's own choice
    // once the house's match has played out as usual.
    const houseAt = (p, points) => p.evaluate(async points => {
      const R = await import('./src/games/pure/matchrec.js'), ws = __keeper.weekSave, s = R.makeWeekSearch(R.weekKey());
      while (!s.run(500));
      const house = { ...s.best, points }, get = window.__realGet ||= ws.get;
      ws.get = async function () { await get.call(this); const week = R.weekKey(); return R.choose(house, R.unpack(localStorage.getItem(R.KEY), week), week); };
      return { points: house.points, minute: house.minute };
    }, points);
    const openReplay = async p => {
      await p.evaluate(() => __loft.act('tv'));
      await p.waitForSelector('.tv-menu');
      await p.locator('.tv-mode', { hasText: 'Save of the week' }).locator('button').click();
      await p.waitForFunction(() => document.querySelector('.g-title')?.textContent === 'SAVE OF THE WEEK', null, { timeout: 10000 });
    };
    const replayLine = p => p.evaluate(() => document.querySelector('.m3-rtag')?.textContent || '');
    const playing = (p, timeout = 60000) => p.waitForFunction(() => window.__m3d?.ready && document.querySelector('.m3-rbar .play')?.getAttribute('aria-label') === 'Pause', null, { timeout });
    const ended = (p, timeout = 30000) => p.waitForFunction(() => document.querySelector('.m3-rbar .play')?.getAttribute('aria-label') === 'Play', null, { timeout });
    // The grass's green in the 3D picture: the replay is drawing.
    const drawing = p => p.evaluate(async () => {
      const img = new Image(); img.src = __m3d.still('image/png'); await img.decode();
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
      const g = c.getContext('2d'); g.drawImage(img, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height).data;
      let n = 0;
      for (let i = 0; i < d.length; i += 16) if (d[i + 1] > 60 && d[i + 1] > d[i] * 1.3 && d[i + 1] > d[i + 2] * 1.3) n++;
      return n;
    });
    const HOUSE = "the house's keeper", MINE = 'your save, the best this week';

    if (want('replay')) {
      const { ctx, p, errs } = await open(b, DESK);
      const early = await p.evaluate(() => __keeper.weekSave.stats);
      check("the house's match for the week does not start while the house opens", !early.started && !early.done, JSON.stringify(early));
      await p.waitForFunction(() => __keeper.weekSave.stats.done, null, { timeout: 120000, polling: 500 });
      const st = await p.evaluate(() => __keeper.weekSave.stats);
      check('later it is played out in spare moments, never more than a few ms at a time', st.done && st.slowest < 6 && st.clock > 0 && /^\d{4}-W\d{2}$/.test(st.week), JSON.stringify(st));
      await p.evaluate(() => __loft.act('tv'));
      await p.waitForSelector('.tv-menu');
      const cards = await p.evaluate(() => [...document.querySelectorAll('.tv-mode h2')].map(e => e.textContent));
      check('the TV menu offers the whole team, in goal and the save of the week', JSON.stringify(cards) === JSON.stringify(['Play the match', 'Play in goal', 'Save of the week']), JSON.stringify(cards));
      await p.screenshot({ path: path.join(OUT, 'replay-menu.png') });
      await p.locator('.tv-mode', { hasText: 'Save of the week' }).locator('button').click();
      await p.waitForFunction(() => document.querySelector('.g-title')?.textContent === 'SAVE OF THE WEEK', null, { timeout: 10000 });
      await playing(p);
      await p.waitForTimeout(1200);
      const line = await replayLine(p), green = await drawing(p), points = await p.evaluate(() => document.querySelector('.m3-rinfo .pts')?.textContent || '');
      check("picked, it plays the house's best save this week on the 3D pitch, with its points", line.includes(HOUSE) && green > 2000 && /\d/.test(points), `${line} | ${green} | ${points}`);
      await p.screenshot({ path: path.join(OUT, 'replay-playing.png') });
      const t0 = Date.now();
      await ended(p);
      const took = (Date.now() - t0) / 1000;
      check('slowed down round the save, it stops at the end with Play ready', took > 3 && took < 20, `${took.toFixed(1)} s more`);
      await p.screenshot({ path: path.join(OUT, 'replay-end.png') });
      await p.keyboard.press('Space');
      await p.waitForTimeout(300);
      check('Space watches it again', await p.evaluate(() => document.querySelector('.m3-rbar .play').getAttribute('aria-label') === 'Pause'));
      await p.keyboard.press('Escape');
      await p.waitForTimeout(300);
      check('Esc closes it, back in the room', await p.evaluate(() => !document.querySelector('.g-overlay') && __loft.mode === 'walk'));
      check('the replay: no error', errs.length === 0, errs.slice(0, 3).join(' | '));
      await ctx.close();
    }

    if (want('replayown')) {
      const { ctx, p, errs } = await open(b, DESK);
      // A save of my own this week, better than the house's: it takes the spot, marked as mine.
      const house = await keepOwn(p, 99);
      await openReplay(p);
      await playing(p);
      check('my own better save this week takes the spot, marked as mine', (await replayLine(p)).includes(MINE), await replayLine(p));
      await p.waitForTimeout(1000);
      await p.screenshot({ path: path.join(OUT, 'replay-own.png') });
      await p.keyboard.press('Escape');
      // Not better than the house's: the house's stays.
      await keepOwn(p, Math.max(0, house - 0.5));
      await openReplay(p);
      await playing(p);
      check("my save that is not better leaves the house's", (await replayLine(p)).includes(HOUSE), await replayLine(p));
      await p.keyboard.press('Escape');
      // Last week's save, however good, is not this week's.
      await keepOwn(p, 99, '2020-W01');
      await openReplay(p);
      await playing(p);
      check("an older week's save is ignored", (await replayLine(p)).includes(HOUSE), await replayLine(p));
      await p.keyboard.press('Escape');
      // A broken entry in storage, or one from the old flat match, is ignored too, and nothing breaks.
      for (const text of ['{"v":2,"frames":[[1,2]]', '{"v":1,"week":"x","frames":[]}']) {
        await p.evaluate(t => localStorage.setItem('loft.save', t), text);
        await openReplay(p);
        await playing(p);
        check(`a broken or old entry in storage is ignored (${text.slice(0, 16)})`, (await replayLine(p)).includes(HOUSE), await replayLine(p));
        await p.keyboard.press('Escape');
      }
      // Saves filmed by the same recorder the match uses, offered in turn: only a better one is kept.
      const r = await p.evaluate(async () => {
        const R = await import('./src/games/pure/matchrec.js'), F = await import('./src/games/pure/football.js');
        let s = 3;
        const rand = () => ((s = (s * 16807) % 2147483647) / 2147483647);
        const m = F.newMatch({ kickoff: 1 }), rec = R.makeRecorder({ length: 180 });
        for (let i = 0; i < 120 * 360; i++) rec.step(m, F.stepMatch(m, rand));
        rec.flush();
        localStorage.removeItem(R.KEY);
        const clips = rec.clips, best = clips.reduce((a, c) => (!a || c.points > a.points ? c : a), null);
        const kept = clips.map(c => __keeper.weekSave.offer(c));
        const chosen = await __keeper.weekSave.get(), stored = R.unpack(localStorage.getItem(R.KEY), R.weekKey());
        const h = R.makeWeekSearch(R.weekKey());
        while (!h.run(500));
        return { n: clips.length, kept: kept.filter(Boolean).length, best: best?.points, stored: stored?.points, who: chosen?.who, house: h.best.points };
      });
      check('saves made as keeper are kept only when better, the best of them stored for this week', r.n >= 2 && r.stored === r.best && r.kept >= 1 && r.kept <= r.n, JSON.stringify(r));
      check("and the save of the week is mine only if it beats the house's", r.who === (r.best > r.house ? 'you' : 'house'), JSON.stringify(r));
      check('my save: no error', errs.length === 0, errs.slice(0, 3).join(' | '));
      await ctx.close();
      // Storage blocked: the house's save plays, and a save of mine counts for this visit.
      const init = () => { Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('blocked', 'SecurityError'); } }); };
      const q = await open(b, DESK, { init });
      await openReplay(q.p);
      await playing(q.p, 120000);
      check("storage blocked: the house's save plays", (await replayLine(q.p)).includes(HOUSE), await replayLine(q.p));
      await q.p.keyboard.press('Escape');
      const mine = await q.p.evaluate(async () => {
        const R = await import('./src/games/pure/matchrec.js'), s = R.makeWeekSearch(R.weekKey());
        while (!s.run(500));
        const ok = __keeper.weekSave.offer({ ...s.best, points: 99 });
        return { ok, who: (await __keeper.weekSave.get())?.who };
      });
      check('storage blocked: a better save of mine still takes the spot for this visit', mine.ok && mine.who === 'you', JSON.stringify(mine));
      check('storage blocked: no error', q.errs.length === 0, q.errs.slice(0, 3).join(' | '));
      await q.ctx.close();
    }

    if (want('replayphone')) {
      const { ctx, p, errs } = await open(b, UPRIGHT);
      await openReplay(p);
      await playing(p, 120000);
      await p.waitForTimeout(1000);
      const fit = await p.evaluate(() => { const c = document.querySelector('.m3-stage canvas').getBoundingClientRect(), bar = document.querySelector('.m3-rbar').getBoundingClientRect(); return { over: document.documentElement.scrollWidth - innerWidth, w: c.width, h: c.height, bar: bar.right <= innerWidth && bar.bottom <= innerHeight }; });
      check('phone: the replay fits the screen, its controls on it, and draws', fit.over <= 0 && fit.w > 300 && fit.h > 400 && fit.bar && (await drawing(p)) > 1000, JSON.stringify(fit));
      await p.screenshot({ path: path.join(OUT, 'phone-replay.png') });
      await ended(p, 40000);
      await p.screenshot({ path: path.join(OUT, 'phone-replay-end.png') });
      await p.locator('.m3-rbar .play').tap();
      await p.waitForTimeout(300);
      check('phone: a tap on Play watches it again', await p.evaluate(() => document.querySelector('.m3-rbar .play').getAttribute('aria-label') === 'Pause'));
      check('phone replay: no error', errs.length === 0, errs.slice(0, 3).join(' | '));
      await ctx.close();
    }

    if (want('keepersave')) {
      // In goal for real: the shots come in, Space dives at each, and the first save made is offered and kept as mine,
      // then shown as the save of the week when it beats the house's.
      const { ctx, p, errs } = await open(b, DESK);
      await p.evaluate(() => localStorage.removeItem('loft.save'));
      await p.evaluate(() => __loft.act('tv'));
      await p.waitForSelector('.tv-menu');
      await p.locator('.tv-mode', { hasText: 'Play in goal' }).locator('.g-main').click();
      await p.waitForFunction(() => window.__m3d?.ready, null, { timeout: 120000 });
      const r = await p.evaluate(async () => {
        const M = __m3d; M.pause();
        let seed = 41; Math.random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
        const offered = [], ws = __keeper.weekSave, offer = ws.offer.bind(ws);
        ws.offer = c => { const ok = offer(c); offered.push({ points: c.points, ok, minute: document.querySelector('.m3-bug .ck').textContent }); return ok; };
        const key = (type, code) => dispatchEvent(new KeyboardEvent(type, { code, key: code === 'Space' ? ' ' : code }));
        const minute0 = document.querySelector('.m3-bug .ck').textContent;
        let i = 0;
        for (; i < 5400 && !offered.length; i++) {
          const m = M.m, k = m.players[0];
          if (m.shot && m.shot.team === 1 && m.shot.t > 0.05 && !k.act) { key('keydown', 'Space'); key('keyup', 'Space'); }
          M.frame(1 / 30);
        }
        ws.offer = offer;
        const R = await import('./src/games/pure/matchrec.js');
        return { frames: i, offered, stored: R.unpack(localStorage.getItem(R.KEY), R.weekKey())?.points ?? null, minute0, minute: document.querySelector('.m3-bug .ck').textContent, offerMinute: offered[0]?.minute };
      });
      check('in goal, the clock runs and a save I make is offered as my save of the week and kept', r.offered.length >= 1 && r.offered[0].ok && r.stored === r.offered[0].points && r.minute !== r.minute0, JSON.stringify(r));
      await p.keyboard.press('Escape');
      await p.waitForTimeout(300);
      const whose = await p.evaluate(async () => { const s = await __keeper.weekSave.get(); return s?.who; });
      await openReplay(p);
      await playing(p);
      const line = await replayLine(p);
      check('the replay then shows whichever is better, mine or the house\'s, and says whose it is', line.includes(whose === 'you' ? MINE : HOUSE), `${whose} | ${line}`);
      // Which one wins goes with the week and the match's code (in 2026-W50 the house's 6.3 beat mine), so from here the
      // house's save is set below mine, then above it.
      await p.keyboard.press('Escape');
      await p.waitForTimeout(300);
      await houseAt(p, r.stored / 2);
      await openReplay(p);
      await playing(p);
      // The replay end to end: the save it shows is the one kept, marked where it happens and at the minute it was made;
      // Play and Pause, the four speeds, the three angles and a click on the timeline all do what they say.
      const rp = await p.evaluate(async ([stored, minute]) => {
        const M = __m3d, c = M.clip, n = c.frames.length - 1, { HZ } = await import('./src/games/pure/matchrec.js');
        M.pause();
        const k = 0, kp = c.frames[c.saveAt].p[k];
        const near = Math.min(...c.frames.slice(Math.max(0, c.saveAt - 2), c.saveAt + 3).map(f => Math.hypot(f.b[0] - f.p[k][0], f.b[1] - f.p[k][1])));
        const mark = parseFloat(document.querySelector('.m3-rbar .line u').style.left), dd = [...document.querySelectorAll('.m3-rinfo dd')].map(e => e.textContent);
        const btn = (group, text) => [...document.querySelectorAll(`.m3-rbar [aria-label="${group}"] button`)].find(b => b.textContent === text);
        const play = document.querySelector('.m3-rbar .play');
        // A speed: from a frame well before the save, a second's worth of frames, how far the replay moved (in seconds).
        const moved = (v, from = 1) => { if (v) btn('Speed', v).click(); M.rt = from; M.rplaying = true; for (let i = 0; i < 10; i++) M.frame(0.1); return +((M.rt - from) / HZ).toFixed(3); };
        const speeds = { '1x': moved('1x'), '0.5x': moved('0.5x'), '0.25x': moved('0.25x') };
        const pressed = btn('Speed', '0.25x').getAttribute('aria-pressed');
        btn('Speed', 'Auto').click();
        const auto = { before: moved(null, 1), atSave: moved(null, c.saveAt - 0.3 * HZ) };
        // Play and Pause.
        M.rt = 2; M.rplaying = true; play.click();
        const pausedLabel = play.getAttribute('aria-label'), r0 = M.rt; for (let i = 0; i < 5; i++) M.frame(0.1);
        const still = M.rt === r0; play.click();
        const playLabel = play.getAttribute('aria-label'); for (let i = 0; i < 5; i++) M.frame(0.1);
        const goes = M.rt > r0;
        // The angles: each its own camera, the one behind the goal behind its line.
        const cams = {};
        for (const a of ['Broadcast', 'Behind the goal', 'Wide']) { btn('Angle', a).click(); M.frame(0.05); const q = M.camera.position; cams[a] = [+q.x.toFixed(1), +q.y.toFixed(1), +q.z.toFixed(1), btn('Angle', a).getAttribute('aria-pressed')]; }
        btn('Angle', 'Broadcast').click();
        // A click a quarter of the way along the timeline goes there.
        M.rplaying = false;
        const r = document.querySelector('.m3-rbar .line').getBoundingClientRect();
        document.querySelector('.m3-rbar .line').dispatchEvent(new PointerEvent('pointerdown', { clientX: r.left + r.width * 0.25, clientY: r.top + r.height / 2, bubbles: true }));
        const jumped = +(M.rt / n).toFixed(3);
        M.pause(false);
        return { points: c.points, stored, who: c.who, minuteShown: dd[dd.length - 1], clipMinute: c.minute, minute, ballToKeeper: +near.toFixed(2), keeperMove: kp[5], mark: +mark.toFixed(1), markWant: +((c.saveAt / n) * 100).toFixed(1), speeds, pressed, auto, pausedLabel, still, playLabel, goes, cams, jumped };
      }, [r.stored, r.offerMinute]);
      check('the replay opens on the save I made: its points, the minute it was made, the ball at our keeper where the timeline marks the save', rp.who === 'you' && rp.points === rp.stored && rp.minuteShown === `${rp.clipMinute}'` && [0, 1].includes(parseInt(rp.minute) - rp.clipMinute) && rp.ballToKeeper < 1.8 && Math.abs(rp.mark - rp.markWant) < 0.1, JSON.stringify(rp));
      check('Pause stops it and Play goes on, the button saying which', rp.pausedLabel === 'Play' && rp.still && rp.playLabel === 'Pause' && rp.goes, JSON.stringify(rp));
      check('the speeds: 1x a second a second, 0.5x half, 0.25x a quarter, Auto full speed before the save and slowed through it', Math.abs(rp.speeds['1x'] - 1) < 0.02 && Math.abs(rp.speeds['0.5x'] - 0.5) < 0.02 && Math.abs(rp.speeds['0.25x'] - 0.25) < 0.02 && rp.pressed === 'true' && Math.abs(rp.auto.before - 1) < 0.02 && rp.auto.atSave < 0.5, JSON.stringify({ speeds: rp.speeds, auto: rp.auto }));
      const cams = Object.values(rp.cams);
      check('the three angles each move the camera, behind the goal behind its line', new Set(cams.map(c => c.slice(0, 3).join())).size === 3 && Math.abs(rp.cams['Behind the goal'][0]) > 20 && cams.every(c => c[3] === 'true'), JSON.stringify(rp.cams));
      check('a click a quarter along the timeline goes a quarter in', Math.abs(rp.jumped - 0.25) < 0.02, String(rp.jumped));
      await p.keyboard.press('Escape');
      await p.waitForTimeout(300);
      // Above mine: the house's save, with its own points and minute.
      const better = await houseAt(p, r.stored + 1);
      await openReplay(p);
      await playing(p);
      const hp = await p.evaluate(() => { const c = __m3d.clip, dd = [...document.querySelectorAll('.m3-rinfo dd')].map(e => e.textContent); return { who: c.who, points: c.points, minute: c.minute, minuteShown: dd[dd.length - 1], line: document.querySelector('.m3-rtag')?.textContent || '' }; });
      check("a house's save better than mine opens on the house's: its points and the minute it was made", hp.who === 'house' && hp.points === better.points && hp.minute === better.minute && hp.minuteShown === `${better.minute}'` && hp.line.includes(HOUSE), JSON.stringify({ ...hp, want: better }));
      await p.evaluate(() => { __keeper.weekSave.get = window.__realGet; delete window.__realGet; });
      await p.keyboard.press('Escape');
      await p.waitForTimeout(300);
      check('in goal with the recorder: no error', errs.length === 0, errs.slice(0, 3).join(' | '));
      await ctx.close();
    }

    if (want('cost')) {
      // Frame times and the shelf's own share of each frame (its tick timed from inside, and the figures' slowest piece
      // of building in spare moments): the figures built, the first bob, then still, then the replay opened (a slice a
      // frame of the week's match while it waits, if it is not played out yet) and played. Against a version without
      // it, the house's own frames.
      const cpu = Number(process.env.SMOOTH_CPU || 1), slow = cpu > 1 ? ` (processor ${cpu}x slower)` : '';
      for (const [dev, opts] of [['desktop', DESK], ['phone', UPRIGHT]]) {
        if (dev === 'phone' && cpu === 1) continue;
        const { ctx, p, errs } = await open(b, opts, { keeper: false });
        const has = await p.evaluate(() => !!window.__keeper);
        if (cpu > 1) await (await p.context().newCDPSession(p)).send('Emulation.setCPUThrottlingRate', { rate: cpu });
        await p.evaluate(() => {
          window.__frames = []; let last = performance.now();
          const f = t => { window.__frames.push(t - last); last = t; requestAnimationFrame(f); }; requestAnimationFrame(f);
          window.__own = 0;
          const k = window.__keeper;
          if (k) { const tick = k.tick; k.tick = function (...a) { const t = performance.now(); tick.apply(this, a); window.__own = Math.max(window.__own, performance.now() - t); }; }
        });
        const take = () => p.evaluate(() => { const f = window.__frames.slice(2).sort((a, b) => a - b), own = window.__own; window.__frames = []; window.__own = 0; return { worst: +(f.at(-1) || 0).toFixed(1), p95: +(f[Math.floor(f.length * 0.95)] || 0).toFixed(1), n: f.length, own: +own.toFixed(2) }; });
        const rows = {};
        if (has) await p.waitForFunction(() => __keeper.figures.built, null, { timeout: 60000 }); else await p.waitForTimeout(5000);
        await p.waitForTimeout(1000);
        rows.build = await take();
        if (has) { rows.build.steps = await p.evaluate(() => __keeper.figures.times); rows.build.own = Math.max(rows.build.own, ...rows.build.steps); }
        await p.waitForTimeout(3000);
        rows.idle = await take();
        if (has) {
          await p.evaluate(async () => { const THREE = await import('three'); const c = new THREE.Vector3(21.2, 3.08, -1.7), r = new THREE.Raycaster(c, new THREE.Vector3(1, -0.05, 0).normalize()); __keeper.figures.hit(r, null); });
          await p.waitForTimeout(1500);
          rows.firstBob = await take();
          await p.waitForTimeout(5000);
          await take();
          await p.waitForTimeout(3000);
          rows.still = await take();
          await p.waitForFunction(() => __keeper.weekSave.stats.started, null, { timeout: 60000, polling: 500 });
          await p.waitForTimeout(2000);
          await take();
          await openReplay(p);
          await playing(p, 120000);
          rows.search = { ...(await take()), slice: await p.evaluate(() => __keeper.weekSave.stats.slowest) };
          await p.waitForTimeout(6000);
          rows.replay = await take();
          await p.keyboard.press('Escape');
        }
        console.log(`${dev}${slow}, ${has ? 'with the shelf' : 'without it'} (ms): ${JSON.stringify(rows)}`);
        if (has) {
          const bar = cpu > 1 ? 16.7 : 4;
          for (const k of ['build', 'firstBob']) check(`${dev}${slow}: ${k}, its own share of any frame under ${bar} ms`, rows[k].own < bar, `${rows[k].own} ms`);
          check(`${dev}${slow}: lying still, its share stays near zero`, rows.still.own < 0.3 * cpu, `${rows.still.own} ms`);
          check(`${dev}${slow}: the house's match for the week never takes more than ${cpu > 1 ? bar : 6} ms at a time`, rows.search.slice < (cpu > 1 ? bar : 6), `${rows.search.slice} ms`);
        }
        check(`${dev}${slow}: no error`, errs.length === 0, errs.slice(0, 3).join(' | '));
        await ctx.close();
      }
    }
  } finally {
    await b.close();
  }
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
