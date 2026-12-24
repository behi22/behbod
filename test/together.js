// What Pishi, Jessi and BH-22 do together, in the real page: each moment walked from its start to its end, and cut short at
// its start, in its middle and at its end. The house is stepped by hand, sixty frames for each second, and every frame is
// measured (test/eyes.mjs): nothing more than 4 mm in anything else, no planted paw sliding, no leap between two frames.
//   nap       both asleep by the fire, close by each other, one breathing in as the other breathes out
//   napcut    petted on her way, called to the treat jar asleep, and one of them woken
//   LOFT_URL=http://127.0.0.1:8893 node test/together.js [outdir] [only: parts, comma-separated]
const fs = require('fs'), path = require('path');
const pw = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const { launch } = require('./quiet');
const BASE = process.env.LOFT_URL || 'http://127.0.0.1:8810', OUT = process.argv[2] || 'test-output/together', ONLY = (process.argv[3] || 'nap,napcut').split(',');
fs.mkdirSync(OUT, { recursive: true });
let fails = 0;
const check = (name, ok, detail = '') => { if (!ok) fails++; console.log(`${name}${detail ? ': ' + detail : ''} ${ok ? 'PASS' : 'FAIL'}`); };

async function open(b) {
  const p = await b.newPage({ viewport: { width: 960, height: 600 } }), errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.route('**/eyes.mjs', r => r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(path.join(__dirname, 'eyes.mjs'), 'utf8') }));
  await p.goto(`${BASE}/?auto&q=low`);
  await p.waitForFunction(() => { const C = window.__loft?.creatures; return C?.pishi.body && C.jessi.body && C.bh22.legs && C.bh22.vacuum; }, null, { timeout: 120000 });
  await p.evaluate(async () => {
    const L = __loft, C = L.creatures, { makeEyes } = await import('/eyes.mjs'), { sightBoxes } = await import('/src/pure/residents.js'), { makeCollision } = await import('/src/pure/collide.js');
    const boxes = sightBoxes(L.meta).filter(c => !/slider_slide|secret_door|_edge/.test(c.name)), { groundAt } = makeCollision(L.meta), real = C.tick;
    // From here on the house stands still but for them, and only as they are told to.
    let ctx = null;
    C.tick = (dt, t, c) => { ctx = c; };
    await new Promise(done => { const look = () => (ctx ? done() : setTimeout(look, 50)); look(); });
    window.requestAnimationFrame = () => 0;
    ctx = { ...ctx, player: ctx.player.clone(), head: ctx.player.clone(), going: ctx.player.clone().set(0, 0, 0), mode: 'walk', free: true, seated: false, stand: null, visits: null };
    ctx.room = [ctx.player];
    let now = performance.now() / 1000 + 5, q = 7;
    // The same luck every time, and no moment of their own.
    Math.random = () => { q = (q * 48271) % 2147483647; return q / 2147483647; };
    C.moments.due = () => false;
    const T = window.__t = {
      C, ctx, eyes: null,
      me(x, y, z = 0) { ctx.player.set(x, z, -y); ctx.head.set(x, z + 1.6, -y); },
      put(who, at, state) {
        const a = C[who];
        if (who === 'pishi') { a.hop = null; C.start('sit'); }
        Object.assign(a, { route: [], goal: null, hop: null, then: null, pending: null, state, timer: 999, onFloor: true });
        a.epoch++; a.pos.set(at[0], at[2], -at[1]);
      },
      // `until()` or `secs` long; true once it came. The way finder answers from another thread, so the page breathes now and then.
      async run(secs, until = () => false) {
        for (let i = 0; i < secs * 60; i++) {
          now += 1 / 60; real(1 / 60, now, ctx);
          await null; await null;
          if (i % 4 === 0) await new Promise(done => { const c = new MessageChannel(); c.port1.onmessage = done; c.port2.postMessage(0); });
          T.eyes?.see(now);
          if (until()) return true;
        }
        return false;
      },
      watch() { T.eyes = makeEyes({ C, boxes, groundAt }); return T.eyes.worst; },
      // What the house looks like now from `from` to `to`.
      shot(from, to) {
        const c = L.camera.clone(), r = L.renderer;
        c.position.set(from[0], from[2], -from[1]); c.lookAt(to[0], to[2], -to[1]); c.fov = 40; c.updateProjectionMatrix(); c.updateMatrixWorld(true);
        r.setRenderTarget(null); r.render(L.scene, c);
        return r.domElement.toDataURL('image/jpeg', 0.85);
      },
    };
    T.me(8, 11, -0.45); C.nudge.done();
  });
  return { p, errs };
}
const save = (name, url) => fs.writeFileSync(path.join(OUT, name), Buffer.from(url.split(',')[1], 'base64'));
// What no moment may show, in mm. A leap: a joint's way in one frame against its way in the one before
// (a trotting paw comes down from more than 3 m/s and stands).
// The floor: 4, and what setting off at a walk takes her own paws in.
const MOST = { floor: 5, furniture: 4, 'in BH-22': 4, slide: 4, jolt: 70, 'in each other': 4 };
function clean(name, worst) {
  const over = Object.entries(worst).filter(([k, w]) => Object.entries(MOST).some(([m, most]) => k.endsWith(m) && w.mm > most));
  check(`${name} on every frame`, !over.length, Object.entries(worst).map(([k, w]) => `${k} ${w.mm}`).join(', ') + over.map(([k, w]) => ` | ${k} ${w.mm} at ${w.t} s (${w.what})`).join(''));
}
const lay = () => { const T = __t; T.put('bh22', __loft.meta.points.bh22_dock, 'dock'); T.put('pishi', [6.6, 6.4, 0], 'sit'); T.put('jessi', [3.6, 6.4, 0], 'sniff'); };

async function nap(p) {
  await p.evaluate(lay);
  const r = await p.evaluate(async () => {
    const T = __t, { C } = T, sleeps = a => a.sleepK > 0.95;
    await T.run(3);
    const worst = T.watch(), started = C.start('fireside'), down = await T.run(60, () => sleeps(C.pishi) && sleeps(C.jessi));
    const apart = C.pishi.pos.distanceTo(C.jessi.pos);
    await T.run(25);
    const off = Math.abs((((C.pishi.body.breath - C.jessi.body.breath) % 1) + 1) % 1 - 0.5), shots = [T.shot([3.4, 9.6, 1.0], [1.7, 10.7, 0.1]), T.shot([2.3, 12.4, 0.9], [1.7, 10.7, 0.1])];
    const over = await T.run(100, () => C.moment !== 'fireside');
    await T.run(4);
    T.eyes = null;
    return { started, down, apart, off, shots, over, worst, friend: C.pishi.friend };
  });
  r.shots.forEach((s, i) => save(`nap-${i + 1}.jpg`, s));
  check('nap: both fall asleep by the fire, close by each other', r.started && r.down && r.apart > 0.35 && r.apart < 0.8, `${r.apart.toFixed(2)} m apart`);
  check('nap: one breathes in as the other breathes out', r.off < 0.05, r.off.toFixed(3));
  check('nap: it ends by itself', r.over);
  clean('nap', r.worst);
}
async function napcut(p) {
  for (const [name, when] of [['petted on her way', 2], ['called to the treat jar asleep', 0], ['one of them woken', 0]]) {
    await p.evaluate(lay);
    const r = await p.evaluate(async ([name, when]) => {
      const T = __t, { C, ctx } = T, at = a => [a.pos.x, -a.pos.z];
      T.me(8, 11, -0.45);
      await T.run(3);
      const worst = T.watch(); C.start('fireside');
      if (when) await T.run(when); else await T.run(60, () => C.pishi.sleepK > 0.95 && C.jessi.sleepK > 0.95);
      const [x, y] = at(C.pishi);
      if (name.startsWith('petted')) { T.me(x - 0.6, y); C.act('pishi', ctx); } else if (name.startsWith('called')) C.treats({ pishi: [13.2, 9.4, 0], jessi: [14.4, 9.4, 0] }); else { T.me(2.4, 10.1); C.act('jessi', ctx); }
      await T.run(16);
      // From here on whoever left is about her own day.
      T.eyes = null;
      const mid = [C.pishi.state, C.jessi.state], over = await T.run(90, () => C.moment !== 'fireside');
      return { worst, mid, over };
    }, [name, when]);
    check(`nap, ${name}: it is given up and both go on`, r.over && !r.mid.includes('tofire'), r.mid.join(', '));
    clean(`nap, ${name}`, r.worst);
  }
}
(async () => {
  const b = await launch(pw.chromium, { channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] }), { p, errs } = await open(b);
  for (const [id, part] of Object.entries({ nap, napcut })) if (ONLY.includes(id)) await part(p);
  check('no error in the page', !errs.length, errs.slice(0, 3).join(' | '));
  await b.close();
  process.exit(fails ? 1 : 0);
})();
