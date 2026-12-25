// Every thing one can use, asked of the page's own prompt, camera and reach, from where I stand to use it and facing it:
// it has a point of its own, the ring is on that point and the E just over it, never low in the middle.
// Drawn by the processor on purpose, as on a computer without a graphics card: the house must open there too, and soon.
//   LOFT_URL=http://127.0.0.1:8814 node test/buttons.js
const pw = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const { launch } = require('./quiet');
const BASE = process.env.LOFT_URL || 'http://127.0.0.1:8810';
(async () => {
  const b = await launch(pw.chromium), p = await (await b.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
  // The page keeps these to itself; the copy this test loads hands them out.
  await p.route(/\/main\.js(\?.*)?$/, async r => { const q = await r.fetch(); await r.fulfill({ response: q, body: (await q.text()).replace('window.__loft = {', 'window.__loft = { __q: { things, prompt, followPose },') }); });
  const from = Date.now();
  await p.goto(`${BASE}/?auto&q=low`);
  await p.waitForFunction(() => window.__loft?.__q && window.__persia && __loft.renderer.info.render.calls > 0, null, { timeout: 120000 });
  const took = (Date.now() - from) / 1000, slow = took > 90;
  console.log(`open without a graphics card after ${took.toFixed(0)} s ${slow ? 'FAIL' : 'PASS'}`);
  // The backgammon set brings its plaque's place with it, a while after the first picture without a graphics card.
  await p.waitForFunction(() => { const { things, prompt } = __loft.__q; return things.items.every(it => prompt.pointOf(it)); }, null, { timeout: 60000 }).catch(() => {});
  const rows = await p.evaluate(() => {
    const { things, prompt, followPose } = __loft.__q, c = __loft.camera, q = document.getElementById('prompt'), g = document.getElementById('pring'), at = __loft.pos.clone(), v = at.clone();
    q.classList.add('on'); c.fov = 55; c.updateProjectionMatrix();
    return things.items.map(it => {
      const t = prompt.pointOf(it);
      if (!t) return { id: it.id, label: it.label };
      q.lastChild.nodeValue = it.label; prompt.measure();
      const f = followPose(at.set(it.x, it.y, it.z), Math.atan2(it.x - t.x, it.z - t.z), 0.3, 3.3, 0);
      c.position.copy(f.p); c.lookAt(f.l); c.updateMatrixWorld(true); prompt.place(it); v.set(t.x, t.y, t.z).project(c);
      const r = q.getBoundingClientRect(), o = g.getBoundingClientRect();
      return { id: it.id, label: it.label, own: true, low: q.classList.contains('low') || !g.classList.contains('on'), off: Math.hypot((v.x + 1) / 2 * innerWidth - o.x - 6, (1 - v.y) / 2 * innerHeight - o.y - 6), over: o.y - r.bottom, key: q.querySelector('b').textContent };
    });
  });
  const bad = rows.filter(r => !r.own || r.low || r.off > 1 || r.over < 0 || r.over > 40 || r.key !== 'E');
  for (const r of bad) console.log(`${r.id}, "${r.label}": ${!r.own ? 'no point of its own' : r.low ? 'its point is out of view' : `ring ${r.off.toFixed(0)} px off, words ${r.over.toFixed(0)} px over it`} FAIL`);
  console.log(`the ring on the thing and the E over it, ${rows.length - bad.length} of ${rows.length} ${bad.length || rows.length < 60 ? 'FAIL' : 'PASS'}`);
  await b.close();
  process.exit(bad.length || rows.length < 60 || slow ? 1 : 0);
})().catch(e => { console.error('FAILED', e); process.exit(1); });
