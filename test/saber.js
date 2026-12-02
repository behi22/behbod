//   LOFT_URL=http://127.0.0.1:8815 node test/saber.js [outdir]
const pw = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const { launch } = require('./quiet');
const OUT = process.argv[2] || 'test-output/saber';
require('fs').mkdirSync(OUT, { recursive: true });
const BASE = process.env.LOFT_URL || 'http://127.0.0.1:8810';
const b2t = (x, y, z) => ({ x, y: z, z: -y });
let fails = 0;
const check = (name, ok, detail = '') => { if (!ok) fails++; console.log(`${name}${detail ? ' ' + detail : ''} ${ok ? 'PASS' : 'FAIL'}`); };

function watch(p, errs) {
  p.on('pageerror', e => errs.push(e.message));
  p.on('response', r => { if (r.status() >= 400) errs.push(`http ${r.status()} ${r.url().slice(0, 140)}`); });
  p.on('requestfailed', r => { if (!/youtube|googlevideo|ytimg/.test(r.url())) errs.push(`failed ${r.url().slice(0, 140)} ${r.failure()?.errorText || ''}`); });
  p.on('console', m => { if (m.type() === 'error' && !/favicon/.test(m.text()) && !/youtube/.test(m.location()?.url || '')) errs.push(m.text().slice(0, 200)); });
}
async function open(b, opts, extra = '') {
  const p = await b.newPage(opts), errs = [];
  watch(p, errs);
  await p.goto(`${BASE}/?auto&q=${opts.isMobile ? 'medium' : 'ultra'}${extra}`);
  await p.waitForFunction(() => window.__loft && window.__loft.renderer.info.render.calls > 0 && window.__saber, null, { timeout: 120000 });
  await p.waitForTimeout(1200);
  return { p, errs };
}
const toStand = p => p.evaluate(v => { __loft.pos.set(v.x, v.y + 0.05, v.z); }, b2t(...(require('../web/assets/world.json').interact.find(i => i.id === 'vader').at)));
// How much redder than the rest of its colour the picture is just beside the emitter's mouth (the blade's way
// from __saber.blade, taken while lit, projected to the screen), read back from a screenshot.
async function besideEmitter(p, way) {
  const png = await p.screenshot();
  return p.evaluate(async ([src, way]) => {
    const c = __loft.camera, ty = Math.tan(c.fov * Math.PI / 360), tx = ty * c.aspect;
    const pr = v => [(v[0] / (-v[2] * tx) + 1) / 2 * innerWidth, (1 - v[1] / (-v[2] * ty)) / 2 * innerHeight];
    const { a, dir } = way, n = Math.hypot(dir[0], dir[1]), perp = [dir[1] / n, -dir[0] / n], spots = [];
    for (const s of [-0.004, 0.006, 0.016, 0.026]) for (const k of [-1, 1]) spots.push(pr([a[0] - dir[0] * s + perp[0] * k * 0.034, a[1] - dir[1] * s + perp[1] * k * 0.034, a[2] - dir[2] * s]));
    const im = await new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = src; });
    const cv = document.createElement('canvas'); cv.width = im.width; cv.height = im.height;
    const g = cv.getContext('2d'), k = im.width / innerWidth;
    g.drawImage(im, 0, 0);
    let red = 0, n2 = 0;
    for (const [x, y] of spots) {
      const d = g.getImageData(Math.round(x * k) - 3, Math.round(y * k) - 3, 6, 6).data;
      for (let i = 0; i < d.length; i += 4) { red += d[i] - (d[i + 1] + d[i + 2]) / 2; n2++; }
    }
    return red / n2;
  }, [`data:image/png;base64,${png.toString('base64')}`, way]);
}
// Takes the saber at the case, holds the drone's fire, points it the usual way and lights it; gives the blade's way.
async function lightUp(p) {
  await toStand(p);
  await p.waitForTimeout(500);
  await p.keyboard.press('KeyE');
  await p.waitForTimeout(1300);
  await p.evaluate(() => { __saber.hold(true); __saber.point(0.25, -0.15); });
  await p.keyboard.press('Space');
  await p.waitForTimeout(700);
  return p.evaluate(() => { const { a, b } = __saber.blade, d = b.map((v, i) => v - a[i]), n = Math.hypot(...d); return { a, dir: d.map(v => v / n) }; });
}
// The drone's middle every frame for `ms`, in room coordinates.
const track = (p, ms) => p.evaluate(ms => new Promise(done => {
  const out = [], t0 = performance.now();
  const step = () => { const d = __saber.drone; out.push([d.x, d.y, d.z]); if (performance.now() - t0 < ms) requestAnimationFrame(step); else done(out); };
  step();
}), ms);
// Frames where a drone of radius 0.062 (and its 12 mm bob) met the glass instead of the case's opening.
function throughGlass(box, pts) {
  const R = 0.062 + 0.012, bad = [], [cx, , cz] = box.centre, [hx, hz] = box.half, F = 0.014;
  pts.forEach(([x, y, z], i) => {
    const dx = Math.abs(x - cx), dz = Math.abs(z - cz), lo = y - R, hi = y + R;
    const within = dx + R < hx && dz + R < hz, clear = dx - R > hx + F || dz - R > hz + F;
    if (hi > 1.0 && lo < box.top && !within && !clear) bad.push(`wall, frame ${i}`);
    if (box.kind === 'port' && !clear && hi > box.top - 0.004 && lo < box.top + F && Math.hypot(x - box.port[0], z - box.port[1]) + 0.062 >= 0.085) bad.push(`top, frame ${i}`);
  });
  return bad;
}

(async () => {
  const b = await launch(pw.chromium, { channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
  try {
    const { p, errs } = await open(b, { viewport: { width: 1280, height: 800 } });
    const built = await p.evaluate(() => {
      const k = __saber.knight, THREE = __loft.camera.constructor;
      // Anything left inside the case that is not ours is the old stand-in.
      const box = { min: k.root.position.clone(), max: k.root.position.clone() };
      box.min.x -= 0.32; box.min.z -= 0.32; box.min.y += 0.01; box.max.x += 0.32; box.max.z += 0.32; box.max.y += 0.7;
      let stray = 0;
      const mine = o => { for (let q = o; q; q = q.parent) if (q.name === 'knight' || q.name === 'saber_drone') return true; return false; };
      const v = k.root.position.clone();
      __loft.scene.traverse(o => {
        if (!o.isMesh || !o.visible || mine(o) || o.isSkinnedMesh || !o.geometry.attributes.position) return;
        const pos = o.geometry.attributes.position, idx = o.geometry.index, n = idx ? idx.count : pos.count;
        o.updateWorldMatrix(true, false);
        for (let i = 0; i < n; i += 3) {
          let inside = 0;
          for (let j = 0; j < 3; j++) {
            v.fromBufferAttribute(pos, idx ? idx.getX(i + j) : i + j).applyMatrix4(o.matrixWorld);
            if (v.x > box.min.x && v.x < box.max.x && v.y > box.min.y && v.y < box.max.y && v.z > box.min.z && v.z < box.max.z) inside++;
          }
          if (inside === 3) stray++;
        }
      });
      return { removed: k.removed, stray, out: k.out, figure: !!__loft.scene.getObjectByName('knight_lacquer') };
    });
    check('the stand-in is cut out of the room and the knight stands in the case', built.removed > 100 && built.stray === 0 && built.figure && !built.out, JSON.stringify(built));
    const fits = await p.evaluate(() => {
      const root = __saber.knight.root, v = root.position.clone(), lo = [9, 9, 9], hi = [-9, -9, -9];
      root.updateWorldMatrix(true, true);
      root.children[0].traverse(o => {
        if (!o.isMesh || !o.visible) return;
        const pos = o.geometry.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld).sub(root.position);
          [v.x, v.y, v.z].forEach((c, k) => { lo[k] = Math.min(lo[k], c); hi[k] = Math.max(hi[k], c); });
        }
      });
      return [...lo, ...hi].map(c => +c.toFixed(3));
    });
    // The panes stand 0.33 from his middle and the lid 0.71 above his base.
    check('the knight and his raised saber fit inside the glass', fits[1] >= 0 && fits[4] < 0.7 && Math.max(-fits[0], -fits[2], fits[3], fits[5]) < 0.32, JSON.stringify(fits));

    // Sound on so every sound below really runs (the test browser mutes it).
    await p.click('#snd');
    await toStand(p);
    await p.waitForTimeout(500);
    const offer = await p.evaluate(() => [__loft.near, document.getElementById('prompt').textContent, document.getElementById('prompt').classList.contains('on'), __loft.audio.saber.humming.join()]);
    check('at the case it offers the saber, and the saber in the case hums', offer[0] === 'vader' && /Take the saber/.test(offer[1]) && offer[2] && offer[3] === 'case', JSON.stringify(offer));

    await p.keyboard.press('KeyE');
    await p.waitForTimeout(1300);
    const held = await p.evaluate(() => ({ mode: __loft.mode, active: __saber.active, out: __saber.knight.out, hud: !!document.querySelector('.sb-hud'), lit: __saber.lit, head: __loft.headVisible, look: __saber.look, colour: __saber.colour, row: !!document.querySelector('.sb-cols') }));
    check('E takes the saber: first person, the case opens, the saber is in the hand, unlit', held.mode === 'saber' && held.active && held.out && held.hud && !held.lit && !held.head, JSON.stringify(held));
    check('with no draft switch: today\'s saber in its own red, and no colour row', held.look === 'today' && held.colour === null && !held.row, JSON.stringify(held));

    await p.keyboard.press('Space');
    await p.waitForTimeout(400);
    const lit = await p.evaluate(() => ({ lit: __saber.lit, k: __saber.blade.k, button: document.querySelector('.sb-bar button')?.textContent, humming: __loft.audio.saber.humming.join() }));
    check('Space lights it and it hums in the hand', lit.lit && lit.k > 0.99 && lit.button === 'Switch off' && lit.humming === 'hand', JSON.stringify(lit));

    // The blade starts at the emitter's mouth: no red glow lies around the emitter once lit.
    await p.evaluate(() => { __saber.hold(true); __saber.point(0.25, -0.15); });
    await p.waitForTimeout(500);
    const way = await p.evaluate(() => { const { a, b } = __saber.blade, d = b.map((v, i) => v - a[i]), n = Math.hypot(...d); return { a, dir: d.map(v => v / n) }; });
    const redLit = await besideEmitter(p, way);
    await p.keyboard.press('Space');
    await p.waitForTimeout(600);
    const redOff = await besideEmitter(p, way);
    await p.keyboard.press('Space');
    await p.waitForTimeout(400);
    await p.evaluate(() => __saber.hold(false));
    check('lit, the emitter carries no red glow around it', redLit - redOff < 10, `red beside the emitter ${redOff.toFixed(1)} unlit, ${redLit.toFixed(1)} lit`);

    const a0 = await p.evaluate(() => __saber.blade.b);
    await p.mouse.move(200, 600);
    await p.waitForTimeout(300);
    await p.mouse.move(1100, 200, { steps: 4 });
    await p.screenshot({ path: `${OUT}/desk-swing.png` });
    await p.waitForTimeout(300);
    const a1 = await p.evaluate(() => __saber.blade.b);
    check('the blade follows the mouse', a1[0] > a0[0] + 0.1 && a1[1] > a0[1], `${a0.map(v => v.toFixed(2))} -> ${a1.map(v => v.toFixed(2))}`);
    await p.screenshot({ path: `${OUT}/desk-lit.png` });

    // The drone holds its own fire so only these two bolts count.
    await p.evaluate(() => __saber.hold(true));
    await p.waitForTimeout(1500);
    const before = await p.evaluate(() => ({ ...__saber.training }));
    await p.evaluate(() => __saber.test('hit'));
    await p.waitForTimeout(1600);
    const afterHit = await p.evaluate(() => ({ blocked: __saber.training.blocked, streak: __saber.training.streak, best: __saber.best }));
    check('a bolt at the blade is blocked', afterHit.blocked === before.blocked + 1 && afterHit.streak >= 1, JSON.stringify(afterHit));
    await p.evaluate(() => __saber.test('wide'));
    await p.waitForTimeout(1800);
    const afterWide = await p.evaluate(() => ({ stung: __saber.training.stung, streak: __saber.training.streak }));
    check('a bolt wide of the blade gets through', afterWide.stung === before.stung + 1 && afterWide.streak === 0, JSON.stringify(afterWide));

    await p.evaluate(() => __saber.hold(false));
    const shots0 = await p.evaluate(() => __saber.training.shots);
    await p.waitForTimeout(6000);
    const shots1 = await p.evaluate(() => __saber.training.shots);
    check('the drone keeps firing on its own', shots1 >= shots0 + 2, `${shots0} -> ${shots1}`);
    await p.screenshot({ path: `${OUT}/desk-training.png` });

    await p.keyboard.press('Escape');
    await p.waitForTimeout(300);
    const left = await p.evaluate(() => ({ mode: __loft.mode, hud: !!document.querySelector('.sb-hud, .sb-bar'), head: __loft.headVisible, humming: __loft.audio.saber.humming }));
    await p.waitForTimeout(1800);
    const back = await p.evaluate(() => ({ out: __saber.knight.out, drone: __saber.drone.distanceTo(__saber.knight.root.position) }));
    check('Esc puts it back: walking again, the saber and the drone back in the case', left.mode === 'walk' && !left.hud && left.head && !back.out && back.drone < 0.4, JSON.stringify({ ...left, ...back }));
    await p.keyboard.press('KeyE');
    await p.waitForTimeout(900);
    const again = await p.evaluate(() => __loft.mode);
    await p.keyboard.press('KeyE');
    await p.waitForTimeout(300);
    check('it can be taken again and E also puts it back', again === 'saber' && (await p.evaluate(() => __loft.mode)) === 'walk');
    check('computer: no page errors, console errors or failed requests', !errs.length, errs.slice(0, 5).join(' | '));
    await p.close();

    const ph = await open(b, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    const q = ph.p;
    await toStand(q);
    await q.waitForTimeout(500);
    await q.tap('#use');
    await q.waitForTimeout(1300);
    check('phone: Use takes the saber', (await q.evaluate(() => __loft.mode)) === 'saber');
    await q.tap('.sb-bar button.hot');
    await q.waitForTimeout(400);
    check('phone: the button lights it', await q.evaluate(() => __saber.lit));
    const t0 = await q.evaluate(() => __saber.blade.b);
    await q.evaluate(() => {
      const c = document.getElementById('view'), ev = (type, x, y) => new PointerEvent(type, { pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, buttons: type === 'pointerup' ? 0 : 1, bubbles: true });
      c.dispatchEvent(ev('pointerdown', 80, 700)); window.dispatchEvent(ev('pointermove', 200, 500)); window.dispatchEvent(ev('pointermove', 330, 300));
    });
    await q.waitForTimeout(400);
    const t1 = await q.evaluate(() => __saber.blade.b);
    check('phone: a finger drag moves the blade', t1[0] > t0[0] + 0.03 && t1[1] > t0[1], `${t0.map(v => v.toFixed(2))} -> ${t1.map(v => v.toFixed(2))}`);
    const fit = await q.evaluate(() => {
      const r = el => el.getBoundingClientRect(), inView = e => { const b = r(e); return b.left >= 0 && b.right <= innerWidth && b.top >= 0 && b.bottom <= innerHeight; };
      const parts = [...document.querySelectorAll('.sb-hud, .sb-bar button, .sb-bar .hint')];
      return { all: parts.every(inView), wide: document.documentElement.scrollWidth <= innerWidth, n: parts.length };
    });
    check('phone: every control is on screen and nothing scrolls sideways', fit.all && fit.wide && fit.n === 4, JSON.stringify(fit));
    await q.evaluate(() => __saber.test('hit'));
    await q.waitForTimeout(1600);
    check('phone: a bolt at the blade is blocked', (await q.evaluate(() => __saber.training.blocked)) >= 1);
    await q.screenshot({ path: `${OUT}/phone-lit.png` });
    await q.tap('.sb-bar button:not(.hot)');
    await q.waitForTimeout(400);
    check('phone: Put it back returns to walking', (await q.evaluate(() => __loft.mode)) === 'walk');
    check('phone: no page errors, console errors or failed requests', !ph.errs.length, ph.errs.slice(0, 5).join(' | '));
    await q.close();

    // ---------- drafts for Behbod to pick from: ?saberlook=a|b, ?colours, ?case=a|b|c ----------
    for (const look of ['a', 'b']) {
      const { p, errs } = await open(b, { viewport: { width: 1280, height: 800 } }, `&saberlook=${look}`);
      const way = await lightUp(p);
      const got = await p.evaluate(() => {
        let parts = 0, len = null;
        __saber.hand.hilt.traverse(o => { if (o.isMesh) parts++; });
        __saber.hand.blade.traverse(o => { if (o.name === 'blade_core') len = o.material.uniforms.len.value; });
        return { look: __saber.look, parts, len, k: __saber.blade.k };
      });
      check(`look ${look}: its own hilt in the hand, the blade lit to its full length`, got.look === look && got.parts >= 5 && Math.abs(got.len - 0.78) < 1e-6 && got.k === 1, JSON.stringify(got));
      const redLit = await besideEmitter(p, way);
      await p.keyboard.press('Space');
      await p.waitForTimeout(600);
      const redOff = await besideEmitter(p, way), gone = await p.evaluate(() => __saber.hand.blade.visible);
      check(`look ${look}: no red glow round the emitter, and switched off the blade is gone`, redLit - redOff < 10 && !gone, `${redOff.toFixed(1)} unlit, ${redLit.toFixed(1)} lit`);
      check(`look ${look}: no page errors, console errors or failed requests`, !errs.length, errs.slice(0, 5).join(' | '));
      await p.close();
    }

    {
      const { p, errs } = await open(b, { viewport: { width: 1280, height: 800 } }, '&colours');
      await lightUp(p);
      const paint = () => p.evaluate(() => {
        let glow = null, core = null, steel = null, light = null;
        __saber.hand.blade.traverse(o => { if (o.name === 'blade_glow') glow = o.material.uniforms.color.value.toArray(); if (o.name === 'blade_core') core = o.material.color.toArray(); });
        __saber.hand.hilt.traverse(o => { if (o.name === 'knight_steel') steel = o.material.envMap.uuid; });
        __saber.hand.scene.traverse(o => { if (o.isPointLight) light = o.color.toArray(); });
        return { colour: __saber.colour, saved: localStorage.getItem('home.saber.colour'), on: document.querySelector('.sb-cols button.on')?.dataset.id, n: document.querySelectorAll('.sb-cols button').length, glow, core, steel, light };
      });
      const red = await paint();
      check('colours: seven swatches, red picked to start', red.n === 7 && red.colour === 'red' && red.on === 'red', JSON.stringify(red));
      await p.click('.sb-cols button[data-id="blue"]');
      await p.waitForTimeout(300);
      const blue = await paint(), bluish = c => c && c[2] > c[0] + 0.3;
      check('colours: blue turns the glow, the core, the light on the hilt and its reflections blue, and is kept', blue.colour === 'blue' && blue.saved === 'blue' && blue.on === 'blue' && bluish(blue.glow) && blue.core[2] > blue.core[0] && bluish(blue.light) && blue.steel !== red.steel, JSON.stringify(blue));
      await p.keyboard.press('KeyC');
      await p.waitForTimeout(300);
      const green = await paint();
      check('colours: C goes on to the next colour', green.colour === 'green' && green.on === 'green' && green.glow[1] > green.glow[0], JSON.stringify(green));
      await p.evaluate(() => __saber.test('hit'));
      await p.waitForTimeout(1600);
      const sparks = await p.evaluate(() => { let c = null; __loft.scene.traverse(o => { if (o.isPoints && o.geometry.attributes.position.count === 64) c = o.material.color.toArray(); }); return c; });
      check('colours: a block throws sparks in the blade\'s colour', sparks && sparks[1] > sparks[0] && sparks[1] > sparks[2], JSON.stringify(sparks));
      // A reload cuts off whatever the page was still fetching; only that is let go.
      const was = errs.length;
      await p.reload();
      await p.waitForFunction(() => window.__loft && window.__saber && __loft.renderer.info.render.calls > 0, null, { timeout: 120000 });
      await p.waitForTimeout(1200);
      errs.splice(was, Infinity, ...errs.slice(was).filter(e => !/ERR_ABORTED|NS_BINDING_ABORTED/.test(e)));
      await lightUp(p);
      const again = await paint();
      check('colours: the pick is remembered on this device', again.colour === 'green' && again.on === 'green' && again.glow[1] > again.glow[0], JSON.stringify(again));
      check('colours: no page errors, console errors or failed requests', !errs.length, errs.slice(0, 5).join(' | '));
      await p.close();
    }
    {
      const { p, errs } = await open(b, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }, '&colours&saberlook=b');
      await toStand(p);
      await p.waitForTimeout(500);
      await p.tap('#use');
      await p.waitForTimeout(1300);
      await p.tap('.sb-bar button.hot');
      await p.tap('.sb-cols button[data-id="purple"]');
      await p.waitForTimeout(300);
      const fit = await p.evaluate(() => {
        const inView = e => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight && r.width >= 24; };
        return { all: [...document.querySelectorAll('.sb-hud, .sb-bar button, .sb-bar .hint')].every(inView), wide: document.documentElement.scrollWidth <= innerWidth, colour: __saber.colour, lit: __saber.lit, look: __saber.look };
      });
      check('phone: the colour row and every control fit on screen, and a tap picks', fit.all && fit.wide && fit.colour === 'purple' && fit.lit && fit.look === 'b', JSON.stringify(fit));
      check('phone colours: no page errors, console errors or failed requests', !errs.length, errs.slice(0, 5).join(' | '));
      await p.close();
    }

    // Each case: inside its plinth's own footprint, clear of everything in the room, the figure inside the glass,
    // and the drone out and home again only through the case's own opening.
    for (const [kind, reach] of [['a', 0.93], ['b', 0.735], ['c', 1.4]]) {
      const { p, errs } = await open(b, { viewport: { width: 1280, height: 800 } }, `&case=${kind}`);
      const room = () => p.evaluate(reach => {
        const k = __saber.knight.root, c = k.position, v = c.clone(), cen = [c.x, c.y + (0.003 + reach) / 2, c.z], half = [0.362, (reach - 0.003) / 2, 0.362];
        const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
        const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
        // A triangle against the box the case sweeps, by separating axes.
        const meets = tri => {
          const t = tri.map(q => sub(q, cen)), e = [sub(t[1], t[0]), sub(t[2], t[1]), sub(t[0], t[2])], axes = [[1, 0, 0], [0, 1, 0], [0, 0, 1], cross(e[0], e[1])];
          for (const ed of e) for (const u of [[1, 0, 0], [0, 1, 0], [0, 0, 1]]) axes.push(cross(u, ed));
          return axes.every(ax => { const pr = t.map(q => dot(q, ax)), r = half[0] * Math.abs(ax[0]) + half[1] * Math.abs(ax[1]) + half[2] * Math.abs(ax[2]); return !(Math.min(...pr) > r + 1e-9 || Math.max(...pr) < -r - 1e-9); });
        };
        const ours = o => { for (let q = o; q; q = q.parent) if (q.name === 'knight' || q.name === 'saber_drone' || q.name === 'saber_cradle') return true; return false; };
        const shown = o => { for (let q = o; q; q = q.parent) if (!q.visible) return false; return true; };
        let hits = 0;
        const where = [];
        __loft.scene.updateMatrixWorld(true);
        __loft.scene.traverse(o => {
          if (!o.isMesh || ours(o) || o.isSkinnedMesh || !shown(o) || !o.geometry.attributes.position) return;
          const pos = o.geometry.attributes.position, idx = o.geometry.index, n = idx ? idx.count : pos.count, tri = [[], [], []];
          if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
          const bb = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld);
          if (bb.max.x < cen[0] - half[0] || bb.min.x > cen[0] + half[0] || bb.max.y < cen[1] - half[1] || bb.min.y > cen[1] + half[1] || bb.max.z < cen[2] - half[2] || bb.min.z > cen[2] + half[2]) return;
          for (let i = 0; i < n; i += 3) {
            for (let j = 0; j < 3; j++) { v.fromBufferAttribute(pos, idx ? idx.getX(i + j) : i + j).applyMatrix4(o.matrixWorld); tri[j] = [v.x, v.y, v.z]; }
            if (meets(tri)) { hits++; if (where.length < 3) where.push(o.name); }
          }
        });
        // And the case itself inside its plinth's footprint, above the floor and under its reach.
        let out = 0;
        k.updateWorldMatrix(true, true);
        k.traverse(o => {
          if (!o.isMesh || !shown(o)) return;
          for (let q = o; q; q = q.parent) if (q === k.children[0]) return;
          const pos = o.geometry.attributes.position;
          for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld).sub(c); if (Math.abs(v.x) > 0.362 || Math.abs(v.z) > 0.362 || v.y < -1.0005 || v.y > reach) out++; }
        });
        return { hits, where, out, kind: __saber.box.kind };
      }, reach);
      const closed = await room();
      check(`case ${kind}: the case stays in its plinth's footprint and nothing in the room is in its way`, closed.hits === 0 && closed.out === 0, JSON.stringify(closed));
      const fits = await p.evaluate(() => {
        const root = __saber.knight.root, v = root.position.clone(), lo = [9, 9, 9], hi = [-9, -9, -9];
        root.children[0].traverse(o => { if (!o.isMesh) return; const pos = o.geometry.attributes.position; for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld).sub(root.position); [v.x, v.y, v.z].forEach((c, k) => { lo[k] = Math.min(lo[k], c); hi[k] = Math.max(hi[k], c); }); } });
        return [...lo, ...hi].map(c => +c.toFixed(3));
      });
      // The frame's inner faces stand 0.323 from his middle, the top 0.714 above his plinth.
      check(`case ${kind}: the figure and his raised saber stand clear inside the frame`, fits[1] >= 0 && fits[4] < 0.69 && Math.max(-fits[0], -fits[2], fits[3], fits[5]) < 0.31, JSON.stringify(fits));
      await toStand(p);
      await p.waitForTimeout(500);
      await p.keyboard.press('KeyE');
      const outWay = await track(p, 2600);
      const box = await p.evaluate(() => __saber.box);
      const opened = await room();
      check(`case ${kind}: opened, still nothing in its way`, opened.hits === 0 && opened.out === 0, JSON.stringify(opened));
      await p.keyboard.press('Escape');
      const backWay = await track(p, 3600);
      const home = await p.evaluate(() => ({ out: __saber.knight.out, d: __saber.drone.distanceTo(__saber.knight.root.position) }));
      const bad = throughGlass(box, outWay.concat(backWay)), rose = Math.max(...outWay.map(q => q[1]));
      const how = { lift: 'the gap under the raised lid', port: 'the port in the top', hinge: 'the open front under the swung lid' }[box.kind];
      check(`case ${kind}: the drone goes out and comes home only by ${how}`, box.kind === { a: 'lift', b: 'port', c: 'hinge' }[kind] && !bad.length && rose > box.top && !home.out && home.d < 0.4, JSON.stringify({ bad: bad.slice(0, 4), frames: outWay.length + backWay.length, rose: +rose.toFixed(3), top: box.top, ...home }));
      check(`case ${kind}: no page errors, console errors or failed requests`, !errs.length, errs.slice(0, 5).join(' | '));
      await p.close();
    }
  } finally {
    await b.close();
  }
  console.log(fails ? `${fails} FAILED` : 'all PASS');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
