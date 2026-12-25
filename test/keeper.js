// The desk shelf and the keeper's corner in a real Chrome, at a computer and on phones: the three figures in place of
// the baked pegs, lamps on and off; the penalty ball (the old keepy-up ball's football, made smaller, on the spot, and
// no juggling left anywhere); penalties, first to three, won and lost at a computer, left on a phone, their line clear
// of the ball at every window shape, and their sounds;
// and the save of the week in 3D on the TV menu (the house's, the visitor's own when better, an old week's ignored,
// storage blocked, and a save made in goal kept as the visitor's, then replayed from its own moment and minute with
// Play, Pause, the four speeds, the three angles and the timeline all checked).
//   LOFT_URL=http://127.0.0.1:8852 node test/keeper.js [outdir] [parts]
// Parts: shelf, shelfphone, penball, pens, pensphone, penfit, pensound, replay, replayown, replayphone, keepersave, and cost (it
// times frames: run it alone, under `timing`; SMOOTH_CPU=4 slows the processor; against a version without the shelf it
// prints the house's own frames).
const fs = require('fs'), path = require('path');
const pw = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const { launch } = require('./quiet');
const BASE = process.env.LOFT_URL || 'http://127.0.0.1:8810';
const OUT = process.argv[2] || 'test-output/keeper';
const ONLY = process.argv[3] || 'shelf,shelfphone,penball,pens,pensphone,penfit,pensound,replay,replayown,replayphone,keepersave';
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
  // BH-22 comes a while after the house.
  await p.waitForFunction(() => __loft.creatures.bh22.here, null, { timeout: 120000 });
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
      // BH-22's way to the goal given up twice: it says so and I walk on, and it is not suddenly in the goal.
      await p.keyboard.press('KeyE');
      await p.waitForFunction(() => __loft.mode !== 'walk' && __loft.creatures.bh22.state === 'keeperGo' && __loft.creatures.bh22.then, null, { timeout: 15000 });
      const gone = await p.evaluate(() => { const r = __loft.creatures.bh22, was = r.pos.clone(); r.then(false); r.then(false); return { state: r.state, moved: r.pos.distanceTo(was), mode: __loft.mode, line: !!document.querySelector('.pen-hud'), kept: !!r.keep }; });
      check('BH-22 finds no way to the goal: no penalties, and it stays where it is', gone.state === 'pause' && gone.moved === 0 && gone.mode === 'walk' && !gone.line && !gone.kept, JSON.stringify(gone));
      check('penalty ball: no error', errs.length === 0, errs.slice(0, 3).join(' | '));
      await ctx.close();
    }

    // ---------- penalties: first to three ----------
    // Where a point on the mini goal's mouth is on the screen: `across` metres off its middle, `up` from the floor.
    const mouthAt = (p, across, up) => p.evaluate(([a, u]) => {
      const L = __loft, P = L.meta.points.pen_line, v = L.camera.position.clone().set(P[0], P[2] + u, -P[1] - a).project(L.camera);
      return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight };
    }, [across, up]);
    // A click at `at` once a kick is up, with the dice fixed so BH-22 always dives the same way (away from 0.3 m off the
    // middle) and the ball lands where aimed, give or take; then the line's word for it and what a screen reader heard.
    const kick = async (p, at, tap = false) => {
      await p.waitForSelector('.pen-hud .pip.cur', { timeout: 30000 });
      await p.evaluate(() => { window.__rand = Math.random; Math.random = () => 0.2; });
      if (tap) await p.touchscreen.tap(at.x, at.y);
      else { await p.mouse.move(at.x, at.y); await p.mouse.down(); await p.mouse.up(); }
      await p.evaluate(() => { Math.random = window.__rand; });
      await p.waitForSelector('.pen-hud .msg', { timeout: 5000 });
      return p.evaluate(() => `${document.querySelector('.pen-hud .msg').textContent}|${document.getElementById('toast').textContent}`);
    };
    // Every penalties sound and BH-22's word on the result, as they are asked for (its hops after a win too).
    const spyPens = p => p.evaluate(() => {
      const s = __loft.audio.sfx, c = __loft.creatures, log = window.__pens = [], at = window.__pensAt = [];
      for (const n of ['penGoal', 'penWin', 'penLose', 'bh22Result', 'miss', 'goalHorn']) {
        const f = s[n];
        s[n] = (...a) => { log.push(n === 'bh22Result' ? `voice:${a[0] ? 'win' : 'lose'}` : n); at.push([n, a.some(v => v && typeof v === 'object')]); return f.apply(s, a); };
      }
      const say = c.keeperSay, dive = c.keeperDive;
      c.keeperSay = (...a) => { log.push(`says:${a[0]}:${a[1]}`); return say.apply(c, a); };
      c.keeperDive = (...a) => { if (a[0] === 0 && a[1] === 0.16) log.push('hop'); return dive.apply(c, a); };
    });
    const pensNow = p => p.evaluate(() => ({
      msg: document.querySelector('.pen-hud .msg')?.textContent ?? null,
      pips: [...document.querySelectorAll('.pen-hud .pip')].map(e => e.className.replace(/^pip ?/, '')).join(),
      log: window.__pens.slice(), heard: document.getElementById('toast').textContent, lane: __loft.notes.shown,
    }));
    const settled = p => p.waitForFunction(() => /^YOU /.test(document.querySelector('.pen-hud .msg')?.textContent || ''), null, { timeout: 5000 });
    const times = (log, what) => log.filter(x => x === what).length;
    const LANE = /goal!|saved by|wide of|over the bar|you win|you lose/i;
    // Waits on the house's own clock, not the wall's: the seconds its frames step the world (and the penalties) by.
    const gameClock = p => p.evaluate(() => { const W = __loft.world, tick = W.tick; window.__gt = 0; W.tick = function (dt, ...rest) { __gt += dt; return tick.call(this, dt, ...rest); }; });
    const gameWait = async (p, s) => p.waitForFunction(t => __gt >= t, (await p.evaluate(() => __gt)) + s, { timeout: 30000 });
    // The camera come to rest at the penalties: under a twentieth of a millimetre from one drawn frame to the next.
    const atRest = p => p.waitForFunction(() => {
      const c = __loft.camera.position, f = __loft.renderer.info.render.frame, w = window.__cam;
      if (w && w.f === f) return false;
      window.__cam = { f, x: c.x, y: c.y, z: c.z };
      return !!w && Math.hypot(c.x - w.x, c.y - w.y, c.z - w.z) < 5e-5;
    }, null, { polling: 'raf', timeout: 30000 });
    // BH-22's word on the round: whether its bubble (the sprite drawn on a 256 x 112 canvas) is up, the font its last line
    // was set in and how wide that sets `text`, and its face.
    const word = (p, text = '') => p.evaluate(text => {
      const sp = __loft.creatures.bh22.root.children.find(o => o.isSprite && o.material.map?.image?.width === 256 && o.material.map.image.height === 112);
      const g = sp.material.map.image.getContext('2d');
      return { shown: sp.visible, font: g.font, width: text ? Math.round(g.measureText(text).width) : null, mood: __loft.creatures.mood };
    }, text);

    if (want('pens')) {
      // At a computer, sound on: three goals win 3 : 0 and it stops there; E, then three kicks wide lose 0 : 3. Each end is
      // said once (the line, its sound, BH-22's word and face, BH-22's voice), screen readers hear every kick and the
      // result, and none of it goes to the lane at the top left, as the line says it. A goal is the net's sound, not the horn.
      // Every wait is on the game: its state, or its own clock.
      const { ctx, p, errs } = await open(b, DESK);
      await gameClock(p);
      await p.click('#snd'); await p.waitForFunction(() => __loft.sound.on);
      await spyPens(p);
      // The first goal ever earns its achievement, which screen readers then hear; earned already, so the kicks' own words stay.
      await p.evaluate(() => __loft.progress.earn('goal'));
      await p.evaluate(() => __loft.act('penalties'));
      await p.waitForSelector('.pen-hud .pip.cur', { timeout: 30000 });
      await atRest(p);
      const into = await mouthAt(p, 0.3, 0.3), wide = await mouthAt(p, 0.7, 0.3);
      const goals = [];
      for (let i = 0; i < 3; i++) goals.push(await kick(p, into));
      await settled(p); await p.waitForFunction(() => __pens.includes('voice:win'), null, { timeout: 10000 });
      const won = await pensNow(p), winWord = await word(p, 'you win! gg');
      // Then until BH-22 has finished saying it: its bubble down and its face back.
      await p.waitForFunction(() => __loft.creatures.mood === null && !__loft.creatures.bh22.root.children.some(o => o.isSprite && o.visible && o.material.map?.image?.height === 112), null, { timeout: 10000 });
      const later = await pensNow(p), quiet = await word(p);
      check('three goals, each said on the line and to screen readers as it lands', goals.join() === 'GOAL|Goal!,GOAL|Goal!,GOAL|Goal!', goals.join());
      check('3 : 0 settles it after three kicks: YOU WIN 3 : 0, the two balls not needed faded', won.msg === 'YOU WIN3 : 0' && won.pips === 'g,g,g,off,off', JSON.stringify(won));
      check('each goal makes the net\'s sound, never the horn', times(won.log, 'penGoal') === 3 && times(won.log, 'goalHorn') === 0, won.log.join());
      check('the win said once: its sound, "you win! gg" seeing stars, and BH-22\'s voice, nothing of a loss',
        times(won.log, 'penWin') === 1 && times(won.log, 'says:you win! gg:dizzy') === 1 && times(won.log, 'voice:win') === 1 && !won.log.some(x => /penLose|voice:lose|says:you lose|hop/.test(x)), won.log.join());
      check('and only once: nothing more by the time BH-22 has finished saying it', !quiet.shown && later.log.length === won.log.length, `${JSON.stringify(quiet)} ${later.log.slice(won.log.length).join()}`);
      check('screen readers hear the result; the lane at the top left stays out of it', won.heard === 'You win 3 : 0.' && !won.lane.some(x => LANE.test(x)), JSON.stringify({ heard: won.heard, lane: won.lane }));
      await p.keyboard.press('KeyE');
      const from = later.log.length, misses = [];
      for (let i = 0; i < 3; i++) misses.push(await kick(p, wide));
      await settled(p);
      await p.waitForFunction(n => { const l = __pens.slice(n); return l.includes('voice:lose') && l.filter(x => x === 'hop').length >= 2; }, from, { timeout: 10000 });
      const lost = await pensNow(p), log = lost.log.slice(from), loseWord = await word(p, 'you lose! hehe');
      check('E plays again; three kicks wide, each said as it lands', misses.join() === 'WIDE|Wide of the post.,WIDE|Wide of the post.,WIDE|Wide of the post.', misses.join());
      check('0 : 3 settles it after three kicks: YOU LOSE 0 : 3, the two balls not needed faded', lost.msg === 'YOU LOSE0 : 3' && lost.pips === 'm,m,m,off,off', JSON.stringify(lost));
      check('each miss makes the soft miss sound', times(log, 'miss') === 3 && times(log, 'penGoal') === 0, log.join());
      check('the loss said once: its sound, "you lose! hehe" pleased, BH-22\'s voice, two hops in goal, nothing of a win',
        times(log, 'penLose') === 1 && times(log, 'says:you lose! hehe:happy') === 1 && times(log, 'voice:lose') === 1 && times(log, 'hop') === 2 && !log.some(x => /penWin|voice:win|says:you win/.test(x)), log.join());
      check('screen readers hear the loss; the lane stays out of it', lost.heard === 'You lose 0 : 3.' && !lost.lane.some(x => LANE.test(x)), JSON.stringify({ heard: lost.heard, lane: lost.lane }));
      // Its bubble: "you win! gg" in the bubble's full size; "you lose! hehe", too long for that, set smaller so it fits
      // whole (222 px, its widest), not squeezed.
      const size = f => +(/(\d+)px/.exec(f)?.[1] ?? 0);
      check('BH-22\'s bubble: "you win! gg" at full size, "you lose! hehe" set smaller to fit whole, never squeezed',
        winWord.shown && size(winWord.font) === 38 && winWord.width <= 222 && loseWord.shown && size(loseWord.font) < 38 && size(loseWord.font) >= 30 && loseWord.width <= 222, JSON.stringify({ winWord, loseWord }));
      // E plays again: BH-22's word and face from the round just lost go at once, not 3.4 s later.
      const from2 = lost.log.length;
      await p.keyboard.press('KeyE');
      await gameWait(p, 0.1);
      const hushed = await word(p);
      check('E plays again: BH-22\'s word on the last round and its face go at once', loseWord.mood === 'happy' && !hushed.shown && hushed.mood === null, JSON.stringify({ before: loseWord, after: hushed }));
      for (let i = 0; i < 3; i++) await kick(p, into);
      await settled(p); await p.keyboard.press('KeyE');
      for (let i = 0; i < 3; i++) await kick(p, wide);
      await settled(p); await p.keyboard.press('Escape');
      await gameWait(p, 1.2);
      const quick = (await pensNow(p)).log.slice(from2);
      check('E or Esc at once after the end: no voice from BH-22 once I have gone on (twice its delay waited, on the game\'s clock)', times(quick, 'penWin') === 1 && times(quick, 'penLose') === 1 && !quick.some(x => /^voice:/.test(x)), quick.join());
      const placed = await p.evaluate(() => ({ all: __pensAt.length, far: __pensAt.filter(([, far]) => far).map(([n]) => n) }));
      check('every result sound and BH-22\'s word play at full level, not placed at the goal 3 to 4 m off (a third as loud)', placed.all >= 6 && placed.far.length === 0, JSON.stringify(placed));
      const out = await p.evaluate(() => ({ mode: __loft.mode, line: !!document.querySelector('.pen-hud') }));
      check('Esc leaves: walking again, the line gone', out.mode === 'walk' && !out.line, JSON.stringify(out));
      check('penalties: no error', errs.length === 0, errs.slice(0, 3).join(' | '));
      await ctx.close();
    }

    if (want('pensphone')) {
      // On a phone the walking buttons (and Use) do nothing at the penalties, so they go and the line has its own Leave,
      // there while a kick is said too; they come back whichever way I leave, by Leave or by Esc.
      const { ctx, p, errs } = await open(b, UPRIGHT);
      const now = () => p.evaluate(() => ({ mode: __loft.mode, row: getComputedStyle(document.querySelector('.touch')).display, leave: !!document.querySelector('.pen-hud .leave'), msg: document.querySelector('.pen-hud .msg')?.textContent ?? null, line: !!document.querySelector('.pen-hud') }));
      const walking = await now();
      for (const how of ['Leave', 'Esc']) {
        await p.evaluate(() => __loft.act('penalties'));
        await p.waitForSelector('.pen-hud .pip.cur', { timeout: 30000 });
        // Leave is tapped while a kick is being said, Esc pressed while one is lined up.
        if (how === 'Leave') { await atRest(p); await kick(p, await mouthAt(p, 0.7, 0.3), true); }
        const during = await now();
        if (how === 'Leave') await p.tap('.pen-hud .leave'); else await p.keyboard.press('Escape');
        await p.waitForFunction(() => __loft.mode === 'walk', null, { timeout: 5000 });
        const after = await now();
        check(`phone: the walking buttons go at the penalties, the line has Leave${how === 'Leave' ? ' (with a kick being said)' : ''}, and ${how} brings them back`,
          walking.row !== 'none' && during.mode === 'pens' && during.row === 'none' && during.leave && (how === 'Esc' || during.msg === 'WIDE') && after.mode === 'walk' && after.row === walking.row && !after.line, JSON.stringify({ walking, during, after }));
      }
      check('penalties on a phone: no error', errs.length === 0, errs.slice(0, 3).join(' | '));
      await ctx.close();
    }

    if (want('penfit')) {
      // The line never covers the ball, whatever the window's shape: the ball's box on the screen (800 points spread over
      // it, the camera come to rest) clear of the line's by 2 px or more, with a kick lined up, with one being said, and at
      // the end; then a computer window made short and wide, and back.
      const VIEWS = [[1280, 800], [1920, 1080], [1366, 657], [390, 844, 1], [360, 640, 1], [844, 390, 1], [740, 360, 1]];
      const fit = p => p.evaluate(() => {
        const L = __loft, c = L.camera, at = L.scene.getObjectByName('penalty_ball').position, R = 0.075, v = c.position.clone(), box = { l: Infinity, t: Infinity, r: -Infinity, b: -Infinity };
        for (let i = 0; i < 800; i++) {
          const h = 1 - (i + 0.5) / 400, k = Math.sqrt(1 - h * h), a = i * 2.399963;
          v.set(Math.cos(a) * k * R, h * R, Math.sin(a) * k * R).add(at).project(c);
          const x = (v.x + 1) / 2 * innerWidth, y = (1 - v.y) / 2 * innerHeight;
          box.l = Math.min(box.l, x); box.r = Math.max(box.r, x); box.t = Math.min(box.t, y); box.b = Math.max(box.b, y);
        }
        const q = document.querySelector('.pen-hud .line').getBoundingClientRect(), hud = document.querySelector('.pen-hud');
        return { gap: Math.round(Math.max(q.top - box.b, box.t - q.bottom, q.left - box.r, box.l - q.right)), seat: ['compact', 'side', 'top'].find(k => hud.classList.contains(k)) || 'middle',
          ball: [box.l, box.t, box.r, box.b].map(Math.round).join(), line: [q.left, q.top, q.right, q.bottom].map(Math.round).join(), inside: q.left >= 0 && q.top >= 0 && q.right <= innerWidth && q.bottom <= innerHeight };
      });
      for (const [w, h, phone] of VIEWS) {
        const { ctx, p, errs } = await open(b, phone ? { viewport: { width: w, height: h }, isMobile: true, hasTouch: true } : { viewport: { width: w, height: h } });
        await p.evaluate(() => { __loft.progress.earn('goal'); __loft.act('penalties'); });
        await p.waitForSelector('.pen-hud .pip.cur', { timeout: 30000 });
        await atRest(p);
        const seen = { aim: await fit(p) }, wide = await mouthAt(p, 0.7, 0.3);
        await kick(p, wide, !!phone);
        seen.said = await fit(p);
        for (let i = 0; i < 2; i++) await kick(p, wide, !!phone);
        await settled(p);
        seen.end = await fit(p);
        if (w === 1280) {
          // The same computer window made short and wide while a kick is lined up, then put back.
          await p.keyboard.press('KeyE');
          await p.waitForSelector('.pen-hud .pip.cur');
          await p.setViewportSize({ width: 844, height: 390 });
          await p.waitForFunction(() => Math.abs(__loft.camera.aspect - innerWidth / innerHeight) < 1e-6);
          seen.short = await fit(p);
          await p.setViewportSize({ width: 1280, height: 800 });
          await p.waitForFunction(() => Math.abs(__loft.camera.aspect - innerWidth / innerHeight) < 1e-6);
          seen.back = await fit(p);
        }
        const bad = Object.entries(seen).filter(([, f]) => f.gap < 2 || !f.inside);
        check(`${w}x${h}${phone ? ' (a phone)' : ''}: the line clear of the ball at every step (${Object.entries(seen).map(([k, f]) => `${k} ${f.seat} ${f.gap} px`).join(', ')})`,
          !bad.length && (w !== 1280 || seen.back.seat === 'middle'), JSON.stringify(bad.length ? Object.fromEntries(bad) : seen.aim));
        check(`${w}x${h}: no error`, errs.length === 0, errs.slice(0, 3).join(' | '));
        await ctx.close();
      }
    }

    if (want('pensound')) {
      // The penalties' sounds rendered offline and heard every 10 ms (the test page sends what reaches the speakers to
      // silence): each is heard, never clips and dies away, and BH-22's "you lose" runs unbroken, "you lose" and not
      // "you lo-ose".
      const { ctx, p, errs } = await open(b, DESK);
      const r = await p.evaluate(async () => {
        const { makeEngine } = await import('/src/audio/core.js'), { makeSfx } = await import('/src/audio/sfx.js'), out = {};
        for (const [name, play, dur] of [['goal', s => s.penGoal(), 2.6], ['win', s => s.penWin(), 3.2], ['loss', s => s.penLose(), 2.4], ['"you win"', s => s.bh22Result(true), 1.6], ['"you lose"', s => s.bh22Result(false), 1.6]]) {
          const sr = 48000, ctx = new OfflineAudioContext(1, sr * dur, sr), an = ctx.createAnalyser(), buf = new Float32Array(512), env = [];
          an.fftSize = 512; an.connect(ctx.destination);
          const e = makeEngine(ctx, an);
          play(makeSfx({ ready: () => e, awake: () => e, eng: () => e, sound: { on: true } }));
          for (let k = 1; k <= Math.round(dur * 100) - 1; k++) ctx.suspend(k / 100).then(() => { an.getFloatTimeDomainData(buf); let s = 0, pk = 0; for (const v of buf) { s += v * v; pk = Math.max(pk, Math.abs(v)); } env.push([Math.sqrt(s / buf.length), pk]); ctx.resume(); });
          await ctx.startRendering();
          out[name] = env;
        }
        return out;
      });
      for (const [name, env] of Object.entries(r)) {
        const loud = Math.max(...env.map(v => v[0])), peak = Math.max(...env.map(v => v[1])), tail = env.at(-1)[0];
        check(`the penalties' ${name}: heard, never clipping, then quiet`, loud > 0.01 && peak < 0.95 && tail < 0.005, JSON.stringify({ loud: +loud.toFixed(4), peak: +peak.toFixed(3), tail: +tail.toFixed(5) }));
      }
      // From the first moment at a fifth of its loudest to the last, never two frames running under a tenth.
      const v = r['"you lose"'].map(x => x[0]), top = Math.max(...v), on = v.findIndex(x => x > top / 5), off = v.length - 1 - [...v].reverse().findIndex(x => x > top / 5);
      const breaks = v.slice(on, off).filter((x, i, a) => x < top / 10 && a[i + 1] < top / 10).length;
      check('BH-22\'s "you lose" in one go: no break inside, about half a second (two syllables)', breaks === 0 && (off - on) / 100 < 0.6, JSON.stringify({ from: on / 100, to: off / 100, breaks }));
      check('penalty sounds: no error', errs.length === 0, errs.slice(0, 3).join(' | '));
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
      // Here frames come one right after the other, so it gets its one slice a second, and the match has some 200.
      await p.waitForFunction(() => __keeper.weekSave.stats.done, null, { timeout: 300000, polling: 500 });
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
