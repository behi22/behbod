// The painting on the mezzanine seen up close, in a real Chrome, part by part:
//   way      from every side and with the camera anywhere round me: I walk to my place and turn to it, the camera glides
//            past me with no jump and never through me, the frame and its lamp fill the view, the way out is the couch's own button;
//            back again the camera is with me, the lens is the usual one, and the painting's words come then, once
//   out      E, Escape, Space, a movement key and the button each end it, and a movement key walks me off at once
//   early    left on the way there, I am shown, the camera comes back and nothing is said
//   deaf     no other key, click or wheel does anything while I look
//   busy     pressed with a movement key held, in the wardrobe, in a roll and in a jump, with BH-22 on my place
//   size     the window changes shape while I look: the painting still fills it; back out the lens is the usual one
//   still    neither the mouse, the wheel nor time moves the view: straight in front of the painting's middle
//   lost     the graphics context goes while I look and comes back
//   phone    the button, the walking circle, a finger over the view, both ways up
//   LOFT_URL=http://127.0.0.1:8864 node test/gaze.js [outdir] [only: parts, comma-separated]
const fs = require('fs');
const pw = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const { launch } = require('./quiet');
const BASE = process.env.LOFT_URL || 'http://127.0.0.1:8810';
const OUT = process.argv[2] || 'test-output/gaze', ONLY = process.argv[3] || 'way,out,early,deaf,busy,size,still,lost,phone';
fs.mkdirSync(OUT, { recursive: true });
const want = part => ONLY.split(',').includes(part);
let fails = 0;
const check = (name, ok, detail = '') => { if (!ok) fails++; console.log(`${name}${detail ? ': ' + detail : ''} ${ok ? 'PASS' : 'FAIL'}`); };
const DESK = { viewport: { width: 1280, height: 800 } };
const UPRIGHT = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const SIDEWAYS = { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true };
const TABLET = { viewport: { width: 768, height: 1024 }, isMobile: true, hasTouch: true };
const OUTSIDE = /youtube|google|gstatic|ytimg|ggpht|doubleclick|open-meteo/;
// The camera's turn that has the painting straight ahead.
const BEHIND = Math.PI;

async function open(b, opts, query = '') {
  const ctx = await b.newContext(opts), p = await ctx.newPage(), errs = [];
  p.on('pageerror', e => errs.push(e.message));
  p.on('console', m => { if ((m.type() === 'error' && !OUTSIDE.test(m.location()?.url || '')) || /\[loft\]|GL_INVALID/.test(m.text())) errs.push(m.text().slice(0, 200)); });
  await p.goto(`${BASE}/?auto&q=${opts.isMobile ? 'medium' : 'high'}${query}`);
  await p.waitForFunction(() => window.__loft && window.__persia && __loft.renderer.info.render.calls > 0, null, { timeout: 120000 });
  await p.waitForTimeout(800);
  return { ctx, p, errs };
}
// Me on the mezzanine at x, y (Blender axes) with the camera turned to `yaw`.
async function stand(p, x, y, yaw) {
  await p.evaluate(([x, y, yaw]) => { const L = __loft; L.pos.set(x, 3.05, -y); L.keys.clear(); if (yaw !== null) L.yaw = yaw; }, [x, y, yaw ?? null]);
  await p.waitForTimeout(900);
}
const state = p => p.evaluate(() => {
  const L = __loft, c = L.camera, u = document.getElementById('use'), q = document.getElementById('prompt');
  const up = () => { const e = document.getElementById('up'), r = e.getBoundingClientRect(); return { says: r.width ? e.textContent.trim() : '', middle: r.x + r.width / 2 - innerWidth / 2, foot: innerHeight - r.bottom, tall: r.height }; };
  return { mode: L.mode, shown: L.me.root.visible, fov: c.fov, at: L.pos.toArray(), eye: c.position.toArray(), facing: L.facing, near: L.near, use: u.textContent, hint: q.classList.contains('on') ? q.textContent : '', low: q.classList.contains('low'), way: up(), said: document.getElementById('toast').textContent, aspect: c.aspect };
});
const looking = p => p.waitForFunction(() => __loft.mode === 'gaze' && !__loft.me.root.visible && !__loft.gaze.moving, null, { timeout: 15000 });
const backWith = p => p.waitForFunction(() => __loft.mode === 'walk' && !__loft.gaze.moving, null, { timeout: 8000 });
const clearWords = p => p.evaluate(() => { document.getElementById('toast').textContent = ''; });
// Every corner of the frame and its lamp on the view, -1 to 1 each way: [left, right, foot, top].
const box = p => p.evaluate(() => {
  const L = __loft, v = L.pos.clone(), q = [9, -9, 9, -9];
  L.camera.updateMatrixWorld();
  // Everything carved: what is flat on the wall behind it is its shade and its light.
  __persia.group.getObjectByName('persia_frame').traverse(m => {
    const a = m.geometry?.type !== 'PlaneGeometry' && m.geometry?.attributes.position;
    if (!a) return;
    m.updateWorldMatrix(true, false);
    for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i).applyMatrix4(m.matrixWorld).project(L.camera); q[0] = Math.min(q[0], v.x); q[1] = Math.max(q[1], v.x); q[2] = Math.min(q[2], v.y); q[3] = Math.max(q[3], v.y); }
  });
  return q;
});
const fills = (q, least = 0.84) => q.every(v => Math.abs(v) < 1) && Math.max((q[1] - q[0]) / 2, (q[3] - q[2]) / 2) > least;
const say = q => q.map(v => v.toFixed(2)).join(' ');
// Writes down every frame's camera until asked for it.
const film = p => p.evaluate(() => {
  const log = window.__log = [], V = __loft.pos.constructor;
  const f = () => {
    if (window.__log !== log) return;
    const L = __loft, c = L.camera, d = c.getWorldDirection(new V()), h = L.me.headNow().sub(c.position);
    log.push({ t: performance.now(), p: c.position.toArray(), d: d.toArray(), head: h.length(), ahead: h.dot(d), shown: L.me.root.visible, mode: L.mode, said: document.getElementById('toast').textContent, far: L.gaze.moving, clear: ['prompt', 'ctl'].every(id => !(document.getElementById(id).classList.contains('on') && getComputedStyle(document.getElementById(id)).display !== 'none')) });
    requestAnimationFrame(f);
  };
  requestAnimationFrame(f);
});
const cut = p => p.evaluate(() => { const l = window.__log; window.__log = null; return l; });
const len = v => Math.hypot(...v);
const turned = (a, b) => Math.abs(Math.atan2(Math.sin(b.facing - a.facing), Math.cos(b.facing - a.facing)));
// The most the camera moves and turns, over stretches of 60 ms and more (single frames come unevenly), and how near it
// comes to my head while I show.
function judge(log) {
  let speed = 0, turn = 0, near = 9, popped = 0, i = 0;
  log.forEach((q, k) => {
    if (q.shown) near = Math.min(near, q.head);
    // I come and go only where the camera cannot see me: behind it.
    if (k && q.shown !== log[k - 1].shown && q.ahead > 0.1) popped++;
    const o = log[i], dt = q.t - o.t;
    if (dt < 60) return;
    speed = Math.max(speed, len(q.p.map((v, n) => v - o.p[n])) / dt * 1000);
    turn = Math.max(turn, Math.acos(Math.min(1, q.d.reduce((s, v, n) => s + v * o.d[n], 0))) / dt * 1000);
    i = k;
  });
  return { speed, turn, near, popped };
}
// Until the camera has come to rest (three seconds at the most: it is judged then as it is).
const still = p => p.evaluate(async () => { const c = __loft.camera.position, end = performance.now() + 3000; for (let n = 0, was = c.clone(); n < 6 && performance.now() < end; was = c.clone()) { await new Promise(requestAnimationFrame); n = c.distanceTo(was) < 5e-4 ? n + 1 : 0; } });
// Where the camera is from me.
const arm = s => s.eye.map((v, i) => v - s.at[i]);

(async () => {
  const b = await launch(pw.chromium, { channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
  const words = (await import('../web/src/pure/persia.js')).SAYS.miniature[0];

  if (want('way')) {
    const { ctx, p, errs } = await open(b, DESK);
    for (const [name, x, y, yaw] of [['from the front', 5.3, 1.5, BEHIND], ['from the stairs', 4.4, 1.6, -Math.PI / 2], ['from the wardrobe, close to the wall', 5.8, 0.8, 1.9], ['with the camera against the wall, looking at me', 5.1, 1.4, 0.2], ['from the balcony rail', 5.3, 1.6, 2.6]]) {
      await stand(p, x, y, yaw); await clearWords(p);
      const before = await state(p);
      check(`way, ${name}: E is for the painting there`, before.near === 'miniature', String(before.near));
      await film(p);
      await p.keyboard.press('e');
      await looking(p);
      const went = judge(await cut(p)), there = await state(p), q = await box(p);
      check(`way, ${name}: the camera glides, never through me`, went.speed < 13 && went.turn < 5 && went.near > 0.3 && !went.popped, `${went.speed.toFixed(1)} m/s, ${(went.turn * 57.3).toFixed(0)} degrees a second at most, ${went.near.toFixed(2)} m from my head, ${went.popped} pops`);
      const off = Math.atan2(5.1 - there.at[0], -there.at[2]) - there.facing;
      check(`way, ${name}: I stand beside the eye and behind it, turned to the painting`, Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) < 0.2 && there.at[2] < there.eye[2] + 0.05 && len([there.at[0] - there.eye[0], there.at[2] - there.eye[2]]) > 0.25, `${there.at.map(v => v.toFixed(2))}, eye ${there.eye.map(v => v.toFixed(2))}, ${(off * 57.3).toFixed(0)} degrees off`);
      check(`way, ${name}: E would look again from there`, there.near === 'miniature', String(there.near));
      check(`way, ${name}: the frame and its lamp fill the view`, fills(q), say(q));
      check(`way, ${name}: the way out is the button in the middle at the bottom, and nothing is said yet`, there.way.says === 'EscBack' && Math.abs(there.way.middle) < 1 && !there.hint && !there.said, `"${there.way.says}" ${there.way.middle.toFixed(1)} px off "${there.hint}" "${there.said.slice(0, 20)}"`);
      check(`way, ${name}: the eye is straight in front of its middle`, Math.abs(there.eye[0] - 5.1) < 1e-6 && Math.abs(q[0] + q[1]) < 0.005, `${there.eye[0].toFixed(4)}, ${say(q)}`);
      await film(p);
      await p.keyboard.press('Escape');
      await backWith(p); await p.waitForTimeout(500); await still(p);
      const log = await cut(p), came = judge(log), after = await state(p), away = len(arm(after).map((v, i) => v - arm(before)[i]));
      // Squeezed in between me and the wall, the camera gets as much more room as I now stand further off it.
      const room = len(arm(before)) < 2.5 ? Math.abs(after.at[2] - before.at[2]) : 0;
      check(`way, ${name}: and back to where it was from me`, came.speed < 13 && came.turn < 5 && came.near > 0.3 && !came.popped && away < 0.4 + room && after.fov === before.fov && after.shown && after.mode === 'walk', `${came.speed.toFixed(1)} m/s, ${(came.turn * 57.3).toFixed(0)} degrees a second, ${came.near.toFixed(2)} m, ${away.toFixed(2)} m off its place from me, ${came.popped} pops, my head ${after.shown ? 'there' : 'gone'}`);
      check(`way, ${name}: its words come then, not before`, after.said === words && !log.some(f => f.far && f.said), after.said.slice(0, 40));
      check(`way, ${name}: nothing lies over the painting on the way back`, log.filter(f => f.far).slice(2).every(f => f.clear) && /painting/.test(after.hint) && !after.way.says, `${after.hint} ${after.way.says}`);
    }
    check('way: no error', !errs.length, errs.join(' | '));
    await ctx.close();
  }

  if (want('out')) {
    const { ctx, p, errs } = await open(b, DESK);
    for (const [key, moves] of [['e', false], ['Escape', false], ['Space', false], ['w', true], ['a', true], ['ArrowDown', true]]) {
      await stand(p, 5.3, 1.5, BEHIND); await clearWords(p);
      await p.keyboard.press('e'); await looking(p);
      const was = await state(p);
      await p.keyboard.down(key); await p.waitForTimeout(350);
      const s = await state(p), gone = len(s.at.map((v, i) => v - was.at[i])), round = turned(was, s);
      await p.keyboard.up(key);
      check(`out by ${key}: ${moves ? 'I am off at once' : 'I stay where I am'}`, s.mode === 'walk' && (moves ? gone > 0.15 || round > 0.8 : gone < 0.02 && round < 0.02), `${gone.toFixed(2)} m and ${(round * 57.3).toFixed(0)} degrees round, ${s.mode}`);
      await backWith(p); await p.waitForTimeout(300);
      const e = await state(p);
      check(`out by ${key}: the words come, the lens and I are back`, e.said === words && e.shown && e.fov === 55, `${e.said.slice(0, 20)} ${e.shown} ${e.fov}`);
    }
    // Off at a run with the camera still on its way: it catches up with me.
    await stand(p, 5.3, 1.5, BEHIND); await p.keyboard.press('e'); await looking(p); await film(p);
    await p.keyboard.down('Shift'); await p.keyboard.down('a'); await p.waitForTimeout(1700); await p.keyboard.up('a'); await p.keyboard.up('Shift'); await p.waitForTimeout(700);
    const run = judge(await cut(p)), r = await state(p);
    check('out at a run: the camera comes after me without a jump', run.speed < 16 && run.near > 0.3 && len([r.eye[0] - r.at[0], r.eye[2] - r.at[2]]) < 4, `${run.speed.toFixed(1)} m/s, ${run.near.toFixed(2)} m`);
    // Two looks, two times the words; the second asked for while the camera is still coming back from the first.
    await stand(p, 5.3, 1.5, BEHIND); await clearWords(p); await p.keyboard.press('e'); await looking(p);
    await p.keyboard.press('e'); await p.waitForTimeout(300); await p.keyboard.press('e');
    await looking(p);
    const mid = await state(p);
    await p.keyboard.press('Escape'); await backWith(p); await p.waitForTimeout(300);
    check('out and straight back in: a second look, and the words once at the end', !mid.said && (await state(p)).said === words, `"${mid.said.slice(0, 20)}"`);
    check('out: no error', !errs.length, errs.join(' | '));
    await ctx.close();
  }

  if (want('early')) {
    const { ctx, p, errs } = await open(b, DESK);
    for (const [name, x, y, ms, key] of [['while I still walk there', 5.8, 0.6, 120, 'Escape'], ['while I still walk there, by E', 5.8, 0.6, 120, 'e'], ['by a step', 5.8, 0.6, 200, 'd'], ['as the camera sets off', 5.3, 1.5, 300, 'Escape'], ['halfway', 5.3, 1.5, 900, 'e'], ['by a step, halfway', 5.3, 1.5, 900, 's']]) {
      await stand(p, x, y, BEHIND); await clearWords(p);
      await p.keyboard.press('e'); await p.waitForTimeout(ms);
      await p.keyboard.down(key); await p.waitForTimeout(60);
      const s = await state(p); await p.waitForTimeout(100); await p.keyboard.up(key);
      await backWith(p); await p.waitForTimeout(400);
      const e = await state(p);
      check(`early, ${name}: nothing is said and I am back`, s.mode === 'walk' && e.mode === 'walk' && !e.said && e.shown && e.fov === 55, `${s.mode} ${e.mode} "${e.said.slice(0, 20)}" ${e.shown} ${e.fov}`);
    }
    await stand(p, 5.3, 1.5, BEHIND); await p.keyboard.press('e'); await looking(p);
    check('early: and it still works after all that', (await state(p)).mode === 'gaze');
    check('early: no error', !errs.length, errs.join(' | '));
    await ctx.close();
  }

  if (want('deaf')) {
    const { ctx, p, errs } = await open(b, DESK);
    await stand(p, 5.3, 1.5, BEHIND);
    const signs = () => p.evaluate(() => [__loft.me.hoodUp, __loft.head, __loft.wardrobe.open, __loft.controls.open, document.activeElement.id].join()), before = await signs();
    await p.keyboard.press('e'); await looking(p); await p.mouse.move(640, 400); await p.waitForTimeout(1500);
    const was = await state(p);
    for (const k of ['o', 'h', 'g', 'k', 'c', 'c', 'Enter', 'q', '1']) await p.keyboard.press(k);
    await p.mouse.click(640, 400); await p.mouse.wheel(0, 600); await p.waitForTimeout(400);
    const s = await state(p), after = await signs();
    check('deaf: nothing else does anything while I look', s.mode === 'gaze' && len(s.eye.map((v, i) => v - was.eye[i])) < 0.03 && after === before, `${s.mode}, ${before} then ${after}`);
    check('deaf: what is no way out is put away', await p.evaluate(() => ['.tag', '#closet', '#ctl', '#kpill'].every(q => getComputedStyle(document.querySelector(q)).display === 'none')));
    check('deaf: no error', !errs.length, errs.join(' | '));
    await ctx.close();
  }

  if (want('busy')) {
    const { ctx, p, errs } = await open(b, DESK);
    await stand(p, 5.3, 1.6, BEHIND);
    await p.keyboard.down('w'); await p.waitForTimeout(150); await p.keyboard.press('e');
    await looking(p); check('busy: with W held the painting still wins', true);
    await p.keyboard.up('w'); check('busy: and letting go of it changes nothing', (await state(p)).mode === 'gaze');
    await p.keyboard.press('Escape'); await backWith(p);
    // Dressing brings the camera round to my front; going to the painting puts it back.
    await stand(p, 5.5, 1.5, BEHIND); await p.keyboard.press('o'); await p.waitForTimeout(1500); await p.keyboard.press('e');
    await looking(p);
    check('busy: the wardrobe shuts', !(await p.evaluate(() => __loft.wardrobe.open)) && fills(await box(p)), say(await box(p)));
    await p.keyboard.press('Escape'); await backWith(p); await p.waitForTimeout(400);
    check('busy: and the camera is as far from me as before the wardrobe', await p.evaluate(() => { const L = __loft; return Math.hypot(L.camera.position.x - L.pos.x, L.camera.position.z - L.pos.z) > 2; }) && !(await p.evaluate(() => __loft.dressing)));
    await stand(p, 5.1, 1.6, BEHIND); await p.keyboard.press('Space'); await p.waitForTimeout(120); await p.keyboard.press('e'); await p.waitForTimeout(150);
    check('busy: in a jump E does nothing', (await state(p)).mode === 'walk'); await p.waitForTimeout(900);
    await stand(p, 5.3, 1.5, BEHIND); await p.keyboard.press('c'); await p.waitForTimeout(80); await p.keyboard.press('c'); await p.waitForTimeout(100); await p.keyboard.press('e'); await p.waitForTimeout(1500);
    check('busy: nor in a roll', (await state(p)).mode === 'walk');
    // BH-22 right where I am to stand.
    await stand(p, 5.5, 0.7, BEHIND);
    const place = await p.evaluate(() => __loft.gaze.stand().at);
    await p.evaluate(at => { const r = __loft.creatures.bh22; Object.assign(r, { state: 'pause', timer: 60, route: [], then: null, pending: null }); r.epoch++; r.pos.set(at[0], at[2], -at[1]); }, place);
    await p.waitForTimeout(300); await p.keyboard.press('e');
    const ok = await looking(p).then(() => true, () => false), g = await p.evaluate(() => { const L = __loft, r = L.creatures.bh22.pos; return Math.hypot(L.pos.x - r.x, L.pos.z - r.z); });
    check('busy: BH-22 on my place makes way', ok && g > 0.38, `${g.toFixed(2)} m between us`);
    await p.keyboard.press('Escape'); await backWith(p);
    check('busy: no error', !errs.length, errs.join(' | '));
    await ctx.close();
  }

  if (want('size')) {
    const { ctx, p, errs } = await open(b, DESK);
    await stand(p, 5.3, 1.5, BEHIND); await p.keyboard.press('e'); await looking(p);
    for (const [width, height] of [[1920, 700], [700, 900], [420, 860], [1366, 768]]) {
      await p.setViewportSize({ width, height }); await p.waitForTimeout(500);
      const q = await box(p), s = await state(p);
      check(`size ${width}x${height}: it fills the new shape and I stay out of it`, fills(q) && !s.shown, `${say(q)}, lens ${s.fov.toFixed(1)}`);
    }
    await p.setViewportSize({ width: 420, height: 860 }); await p.waitForTimeout(300);
    await p.keyboard.press('Escape'); await p.waitForTimeout(200); await p.setViewportSize({ width: 1280, height: 800 });
    await backWith(p); await p.waitForTimeout(300);
    const e = await state(p);
    check('size: changed on the way back, the lens is the usual one', e.fov === 55 && e.shown, `${e.fov}`);
    check('size: no error', !errs.length, errs.join(' | '));
    await ctx.close();
  }

  if (want('still')) {
    const { ctx, p, errs } = await open(b, DESK);
    await stand(p, 5.3, 1.5, BEHIND);
    const before = await state(p);
    check('still: before that the ring is on the painting and E over it, as with everything else', !before.low && /painting/.test(before.hint), before.hint);
    await p.keyboard.press('e'); await looking(p); await p.waitForTimeout(300); await film(p);
    await p.mouse.move(1270, 20); await p.waitForTimeout(700); await p.mouse.move(10, 790); await p.mouse.wheel(0, 400);
    await p.mouse.down(); await p.mouse.move(600, 300, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(700);
    const l = await cut(p), spread = Math.max(...['p', 'd'].flatMap(k => [0, 1, 2].map(i => Math.max(...l.map(f => f[k][i])) - Math.min(...l.map(f => f[k][i])))));
    check('still: the mouse, a drag and the wheel leave the view where it is', l.length > 10 && spread < 1e-6 && (await state(p)).mode === 'gaze', `${l.length} frames, ${spread}`);
    await p.screenshot({ path: `${OUT}/still.png` });
    const way = (await state(p)).way;
    await p.click('#up'); await backWith(p); check('still: a click on the button ends it', (await state(p)).said === words);
    const seat = await p.evaluate(() => { const it = __loft.meta.interact.find(i => i.id === 'couch_east'); __loft.pos.set(it.at[0], it.at[2], -it.at[1]); __loft.act('couch_east'); return it.id; });
    await p.waitForFunction(() => __loft.mode === 'sit' && document.getElementById('up').classList.contains('on'), null, { timeout: 15000 });
    const couch = (await state(p)).way;
    check('still: it is the very button of the couch, in the same place', couch.says === 'EscStand' && Math.abs(couch.foot - way.foot) < 0.5 && couch.tall === way.tall && Math.abs(couch.middle - way.middle) < 1, `${seat}: ${JSON.stringify(couch)} ${JSON.stringify(way)}`);
    check('still: no error', !errs.length, errs.join(' | '));
    await ctx.close();
  }

  if (want('lost')) {
    const { ctx, p } = await open(b, DESK);
    await stand(p, 5.3, 1.5, BEHIND); await p.keyboard.press('e'); await looking(p); await clearWords(p);
    await p.evaluate(() => { window.__lose = __loft.renderer.getContext().getExtension('WEBGL_lose_context'); __lose.loseContext(); });
    await p.waitForTimeout(600); await p.evaluate(() => __lose.restoreContext()); await p.waitForTimeout(2500);
    const s = await state(p), lit = await p.evaluate(() => new Promise(done => requestAnimationFrame(() => { const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d'); g.drawImage(document.getElementById('view'), 0, 0, 32, 32); done(g.getImageData(8, 8, 16, 16).data.reduce((a, v, i) => a + (i % 4 < 3 ? v : 0), 0) / 768); })));
    await p.screenshot({ path: `${OUT}/lost.png` });
    check('lost: the painting is back in view', s.mode === 'gaze' && fills(await box(p)), `${lit.toFixed(0)} of 255`);
    await p.keyboard.press('Escape'); await backWith(p); await p.waitForTimeout(300);
    const e = await state(p);
    check('lost: and I walk away from it as ever', e.shown && e.said === words && e.fov === 55);
    await ctx.close();
  }

  if (want('phone')) {
    for (const [name, opts] of [['upright', UPRIGHT], ['sideways', SIDEWAYS], ['a tablet', TABLET]]) {
      const { ctx, p, errs } = await open(b, opts), rect = q => p.evaluate(q => { const r = document.querySelector(q).getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; }, q);
      await stand(p, 5.3, 1.5, BEHIND); await clearWords(p);
      await p.tap('#use'); await looking(p);
      const s = await state(p), q = await box(p), [W, H] = [opts.viewport.width, opts.viewport.height], pic = [(q[0] + 1) / 2 * W, (1 - q[3]) / 2 * H, (q[1] + 1) / 2 * W, (1 - q[2]) / 2 * H];
      const over = r => r[0] < pic[2] && r[2] > pic[0] && r[1] < pic[3] && r[3] > pic[1];
      check(`phone ${name}: the frame fills the view${opts === TABLET ? ' over the circle' : ''}`, fills(q, opts === UPRIGHT ? 0.88 : 0.75), say(q));
      check(`phone ${name}: the way out is plain, and no button lies on the painting`, s.use === 'Back' && !over(await rect('#use')) && !over(await rect('#joy')) && !over(await rect('#snd')) && await p.evaluate(() => [...document.querySelectorAll('[data-go]')].every(b => !b.offsetWidth)), `${s.use}`);
      const use = await rect('#use');
      check(`phone ${name}: the way out is in the middle at the bottom`, Math.abs((use[0] + use[2]) / 2 - W / 2) < 1 && H - use[3] < 40, `${use.map(v => v.toFixed(0))} of ${W}x${H}`);
      await p.screenshot({ path: `${OUT}/phone-${name}.png` });
      const cdp = await ctx.newCDPSession(p), touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
      const [cx, cy] = [W / 2, H / 3], eye0 = s.eye[0];
      await touch('touchStart', [[cx, cy]]); for (let i = 1; i <= 8; i++) await touch('touchMove', [[cx - i * 10, cy]]); await touch('touchEnd', []); await p.waitForTimeout(1500);
      const d = await state(p);
      check(`phone ${name}: a finger over it leaves the view where it is`, d.mode === 'gaze' && Math.abs(d.eye[0] - eye0) < 1e-6 && (await box(p)).every(v => Math.abs(v) < 1), `${(d.eye[0] - eye0).toFixed(2)} m, ${say(await box(p))}`);
      await p.tap('#use'); await backWith(p); await p.waitForTimeout(300);
      const e = await state(p);
      check(`phone ${name}: Back ends it, and the words come`, e.said === words && e.shown && e.fov === 60 && e.use !== 'Back', e.use);
      // The circle: resting a thumb on it changes nothing, a push walks me off.
      await stand(p, 5.1, 1.6, BEHIND); await p.waitForTimeout(400); await p.tap('#use'); await looking(p);
      const j = await rect('#joy'), jx = (j[0] + j[2]) / 2, jy = (j[1] + j[3]) / 2, was = await state(p);
      await touch('touchStart', [[jx, jy + 4]]); await p.waitForTimeout(300);
      check(`phone ${name}: a thumb laid on the circle leaves me looking`, (await state(p)).mode === 'gaze');
      await touch('touchMove', [[jx, jy + 40]]); await p.waitForTimeout(700);
      const w = await state(p), gone = len(w.at.map((v, i) => v - was.at[i])); await touch('touchEnd', []);
      check(`phone ${name}: a push on it walks me off at once`, w.mode === 'walk' && (gone > 0.15 || turned(was, w) > 0.8), `${w.mode}, ${gone.toFixed(2)} m, ${(turned(was, w) * 57.3).toFixed(0)} degrees round`);
      check(`phone ${name}: no error`, !errs.length, errs.join(' | '));
      await ctx.close();
    }
  }

  await b.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error('FAILED', e); process.exit(1); });
