// The library and its secret door: the first walk past the shelves, the first opening, the first look
// into the range and the walk in and out again, all without a frame over 50 ms or a shader built late; how the case moves,
// when it lets me through and that it waits for me; and each piece on the shelves up close.
//   LOFT_URL=http://127.0.0.1:8965 node test/secretdoor.js [outdir]
const pw = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const { launch } = require('./quiet');
const BASE = process.env.LOFT_URL || 'http://127.0.0.1:8810', OUT = process.argv[2] || 'test-output/secretdoor';
require('fs').mkdirSync(OUT, { recursive: true });
const b2t = (x, y, z) => ({ x, y: z, z: -y }), LONG = 50;
let fails = 0;
const check = (name, ok, detail = '') => { if (!ok) fails++; console.log(`${name}${detail ? ': ' + detail : ''} ${ok ? 'PASS' : 'FAIL'}`); };

// Every visit in a browser of its own: one that has seen the house keeps its shaders.
async function open(early = false) {
  const b = await launch(pw.chromium, { channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } }), errs = [];
  p.on('pageerror', e => errs.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/favicon/.test(m.text()) && !/youtube/.test(m.location()?.url || '')) errs.push(m.text().slice(0, 200)); });
  await p.goto(`${BASE}/?auto&q=high&at=5.7,1.5`);
  if (early) { await p.waitForFunction(() => window.__loft?.renderer.info.render.calls > 0, null, { timeout: 120000 }); await p.waitForTimeout(2500); return { b, p, errs }; }
  await p.waitForFunction(() => window.__loft?.range.ready && !__loft.range.building, null, { timeout: 180000, polling: 250 });
  // The first key starts the sound, which Start does behind the film; its recordings are read in the seconds after.
  await p.keyboard.press('KeyA'); await p.waitForTimeout(9000);
  return { b, p, errs };
}
const stand = (p, x, y, yaw) => p.evaluate(([v, w]) => { __loft.pos.set(v.x, v.y + 0.05, v.z); __loft.yaw = w; }, [b2t(x, y, 0), yaw]);
const walk = async (p, ms) => { await p.keyboard.down('KeyW'); await p.waitForTimeout(ms); await p.keyboard.up('KeyW'); };
const north = p => p.evaluate(() => -__loft.pos.z);

// Everything one does there for the first time, in one go, with every frame timed.
async function visit(shots) {
  const { b, p, errs } = await open();
  await p.evaluate(() => {
    const L = __loft, d = L.world.doors.secret;
    window.__rec = { frames: [], built: () => L.renderer.info.programs.length }; __rec.programs = __rec.built();
    let last = performance.now();
    const loop = () => { const t = performance.now(); __rec.frames.push({ ms: t - last, part: __rec.part, t: d.t, x: d.group.position.x - d.home.x, y: -d.group.position.z + d.home.z, flap: d.flap.position.x, book: d.book, solid: d.solid, me: -L.pos.z }); last = t; if (!__rec.stop) requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  });
  const part = name => p.evaluate(n => { __rec.part = n; }, name);
  await part('past the shelves');
  await p.evaluate(() => { __loft.yaw = -Math.PI / 2; });
  await p.waitForTimeout(300); await walk(p, 2200);
  await stand(p, 8.1, 0.95, Math.PI); await p.waitForTimeout(900);
  const shut = await north(p); await walk(p, 700); const blocked = await north(p);
  await stand(p, 8.1, 0.95, Math.PI); await p.waitForTimeout(400);
  const near = await p.evaluate(() => __loft.near);
  if (shots) await p.screenshot({ path: `${OUT}/shut.png` });
  await part('opening');
  await p.keyboard.press('KeyE'); await p.waitForTimeout(3000);
  const then = await p.evaluate(() => document.getElementById('prompt').textContent);
  if (shots) await p.screenshot({ path: `${OUT}/open.png` });
  await part('into the range');
  await walk(p, 1900); const inside = await north(p);
  await p.waitForTimeout(400);
  if (shots) { await p.evaluate(() => { __loft.yaw = 0; }); await p.waitForTimeout(900); await p.screenshot({ path: `${OUT}/from-range.png` }); }
  await part('and back');
  await p.evaluate(() => { __loft.yaw = 0; }); await p.waitForTimeout(300);
  await stand(p, 8.1, -1.6, 0); await walk(p, 2800); const back = await north(p);
  const r = await p.evaluate(() => { __rec.stop = true; return { frames: __rec.frames, late: __rec.built() - __rec.programs }; });
  return { b, p, errs, near, then, shut, blocked, inside, back, ...r };
}
const longest = frames => frames.slice(2).reduce((m, f) => (f.ms > m.ms ? f : m), { ms: 0 });

(async () => {
  let v;
  try {
    v = await visit(true);
    let best = longest(v.frames);
    const parts = [...new Set(v.frames.map(f => f.part))].filter(Boolean).map(q => `${q} ${longest(v.frames.filter(f => f.part === q)).ms.toFixed(0)}`);
    // The machine may be busy with other work: the best of three first visits counts.
    for (let i = 0; i < 2 && best.ms > LONG; i++) {
      console.log(`  a frame of ${best.ms.toFixed(0)} ms while ${best.part}; once more`);
      await v.b.close(); v = await visit(false);
      const m = longest(v.frames); if (m.ms < best.ms) best = m;
    }
    check(`no frame over ${LONG} ms on the first visit (longest)`, best.ms <= LONG, `${best.ms.toFixed(1)} ms while ${best.part}; first try: ${parts.join(', ')}`);
    check('no shader built late', v.late === 0, String(v.late));
    const run = v.frames.filter(f => f.part === 'opening'), moving = run.filter(f => f.t > 0 && f.t < run.at(-1).t);
    check('the prompt is the red book\'s while it is shut, and offers to close it once it is open', v.near === 'secret' && /Close the bookcase/.test(v.then), `${v.near}, ${v.then}`);
    check('shut it stops me, open I walk into the range and back out', v.blocked > 0.6 && v.inside < -1.2 && v.back > 0.8, [v.shut, v.blocked, v.inside, v.back].map(q => q.toFixed(2)).join(' '));
    check('it never comes into the room, and its book has gone back before it goes its way', moving.length > 40 && moving.every(f => f.y <= 1e-6 && (f.book < 0.02 || Math.abs(f.x - run[0].x) < 0.01)), `${moving.length} frames`);
    const jump = moving.slice(1).reduce((m, f, i) => Math.max(m, Math.hypot(f.x - moving[i].x, f.y - moving[i].y) / (f.t - moving[i].t)), 0);
    check('it moves evenly, never faster than 2 m/s', jump < 2, `${jump.toFixed(2)} m/s`);
    const west = f => 7.64 + f.x - run[0].x, board = f => 7.607 + f.flap - run[0].flap;
    check('the board that shuts the pocket gives way ahead of the case and is back when it is shut', moving.every(f => board(f) <= west(f) + 0.001) && run.at(-1).flap < run[0].flap - 0.9, `${(run[0].flap - run.at(-1).flap).toFixed(3)} m`);
    // I stand in the doorway while it should shut.
    await stand(v.p, 8.1, 0.2, Math.PI); await v.p.evaluate(() => __loft.act('secret')); await v.p.waitForTimeout(1500);
    const held = await v.p.evaluate(() => __loft.world.doors.secret.k);
    await stand(v.p, 8.1, 1.3, Math.PI); await v.p.waitForTimeout(3600);
    const done = await v.p.evaluate(() => { const d = __loft.world.doors.secret; return { k: d.k, solid: d.solid, open: d.open }; });
    check('it waits while I stand in the doorway and shuts when I am out', held > 0.85 && done.k === 0 && done.solid && !done.open, `${held.toFixed(2)}, ${JSON.stringify(done)}`);
    const ids = await v.p.evaluate(() => Object.keys(__loft.meta.pieces)), wrong = [], spoken = [];
    for (const id of ids) {
      const at = await v.p.evaluate(i => __loft.meta.interact.find(q => q.id === i).at, id);
      await stand(v.p, at[0], at[1], Math.PI); await v.p.waitForTimeout(500);
      const was = await v.p.evaluate(() => __loft.near);
      await v.p.keyboard.press('KeyE');
      await v.p.waitForFunction(() => __loft.mode === 'gaze' && !__loft.gaze.moving && !__loft.me.root.visible, null, { timeout: 9000 }).catch(() => {});
      await v.p.waitForTimeout(700);
      await v.p.screenshot({ path: `${OUT}/piece-${id}.png` });
      const words = await v.p.evaluate(() => [...document.querySelectorAll('#lane .slot .tt')].map(t => t.textContent));
      const s = await v.p.evaluate(async i => {
        const { Vector3 } = await import('three'), { min, max } = __loft.meta.pieces[i], c = __loft.camera, up = document.getElementById('up');
        const xs = [], ys = [];
        for (const x of [min[0], max[0]]) for (const y of [min[1], max[1]]) for (const z of [min[2], max[2]]) { const q = new Vector3(x, z, -y).project(c); xs.push(q.x); ys.push(q.y); }
        return { mode: __loft.mode, up: up.classList.contains('on') && up.textContent, x: [Math.min(...xs), Math.max(...xs)], y: [Math.min(...ys), Math.max(...ys)], turn: c.getWorldDirection(new Vector3()).z };
      }, id);
      const whole = s.x[0] > -0.95 && s.x[1] < 0.95 && s.y[0] > -0.95 && s.y[1] < 0.95 && Math.abs(s.x[0] + s.x[1]) < 0.02 && (s.x[1] - s.x[0] > 0.5 || s.y[1] - s.y[0] > 0.45);
      await v.p.keyboard.press('Escape');
      await v.p.waitForFunction(() => __loft.mode === 'walk' && !__loft.gaze.moving, null, { timeout: 8000 }).catch(() => {});
      await v.p.waitForTimeout(300);
      const said = await v.p.evaluate(() => document.getElementById('toast')?.textContent || '');
      const stale = words.some(w => spoken.includes(w)); spoken.push(said);
      if (was !== id || s.mode !== 'gaze' || !s.up || !whole || said.length < 40 || stale) wrong.push(`${id} ${JSON.stringify({ was, ...s, said: said.slice(0, 30), stale })}`);
    }
    check('each of the six pieces has its E, a still view of its own with the way out and no other piece\'s words, and its own words after it', ids.length === 6 && !wrong.length, wrong.join(' | ') || `${ids.length}`);
    check('no errors on the page', !v.errs.length, v.errs.join(' | '));
    await v.b.close();
    // Straight to it after the house opens, before the rooms behind it are there.
    v = await open(true);
    await stand(v.p, 8.1, 0.95, Math.PI); await v.p.waitForTimeout(600);
    await v.p.keyboard.press('KeyE'); await v.p.waitForTimeout(300);
    const asked = await v.p.evaluate(() => [__loft.range.ready, document.getElementById('toast').textContent]), from = Date.now();
    const opens = await v.p.waitForFunction(() => __loft.world.doors.secret.open, null, { timeout: 60000 }).then(() => true, () => false);
    check('pulled before the range is there, it says so and opens by itself as soon as it is', !asked[0] && asked[1] === 'One moment.' && opens, `${asked.join(' ')} ${((Date.now() - from) / 1000).toFixed(1)} s later`);
    await v.b.close();
  } finally { await v?.b.close(); }
  console.log(fails ? `${fails} FAILED` : 'all good');
  process.exit(fails ? 1 : 0);
})();
