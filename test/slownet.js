// The house opens though another server never answers: whatever it asks of one while it loads, bar the libraries it is
// built with, is held open for good. The door opens, the walls still hold me, and nothing is thrown. In Chrome.
//   LOFT_URL=http://127.0.0.1:8851 node test/slownet.js
const pw = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const { launch } = require('./quiet');
const BASE = process.env.LOFT_URL || 'http://127.0.0.1:8810';
const NEEDED = /\/npm\/(three|postprocessing)@/;

const rows = [];
const check = (name, ok, detail = '') => rows.push(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' (' + detail + ')' : ''}`);

(async () => {
  const b = await launch(pw.chromium, { channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1000, height: 620 } }), errs = [], held = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.route(u => u.origin !== new URL(BASE).origin && !NEEDED.test(u.href), r => { held.push(new URL(r.request().url()).host + new URL(r.request().url()).pathname); });
  await p.goto(BASE + '/?auto&q=low', { waitUntil: 'commit' });
  const up = await p.waitForFunction(() => window.__loft?.renderer.info.render.calls > 0, null, { timeout: 90000 }).then(() => true, () => false);
  check('the house opens though no other server answers', up, `held: ${[...new Set(held)].join(' ')}`);
  if (up) {
    check('Rapier was held, and the house runs on its own boxes', held.some(h => /rapier/.test(h)) && await p.evaluate(() => __loft.physics) === 'boxes');
    check('the fonts were held too', held.some(h => /googleapis/.test(h)));
    // Straight at the nearest wall for a while: I walk, and I end up on this side of it.
    const from = await p.evaluate(() => [__loft.pos.x, __loft.pos.z]);
    await p.keyboard.down('w'); await p.waitForTimeout(6000); await p.keyboard.up('w');
    const to = await p.evaluate(() => { const { pos, meta } = __loft, f = meta.spawn; return { x: pos.x, y: pos.y, z: pos.z, f }; });
    check('I walk, and the house still holds me', Math.hypot(to.x - from[0], to.z - from[1]) > 1 && to.y > -0.05, JSON.stringify(to));
  }
  check('nothing thrown', !errs.length, errs.join(' | '));
  await b.close();
  console.log(rows.join('\n'));
  process.exit(rows.some(r => r.startsWith('FAIL')) ? 1 : 0);
})().catch(e => { console.log(rows.join('\n')); console.error('FAILED', e.message); process.exit(1); });
