// The shell's finishes (walkthrough step 3B, his picks): oak floors, plaster walls with real brick on the east wall,
// wood slats on the ceilings, walnut beams, trimmed downlights, clear glass with a sheen. The maps arrive from a worker
// and switch on together; the light switch still dims the shell under them; the glass wall is clear; nothing costs a
// frame; no errors. Pictures of each finish go to the out folder.
const pw = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const { launch } = require('./quiet');
const path = require('path');
const OUT = process.argv[2] || 'test-output';
require('fs').mkdirSync(OUT, { recursive: true });
const URL = (process.env.LOFT_URL || 'http://127.0.0.1:8810') + '/?auto&q=high';
const WHICH = process.env.BROWSER || 'chromium';
let fails = 0;
const check = (name, ok, info = '') => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ` (${info})`}`); if (!ok) fails++; };
// Eyes and targets in the house's axes (x east, y north, z up).
const VIEWS = {
  wide: [[1.0, 1.0, 1.7], [12, 12, 2.4]], floor: [[12, 6, 1.7], [12.6, 8.2, 0]], lounge: [[9.3, 7.4, 1.1], [5, 11.5, -0.45]],
  east: [[17, 10, 1.6], [22, 10.5, 1.8]], south: [[13, 5.5, 1.7], [13, 0, 2.2]], ceiling: [[3, 2.5, 1.7], [14, 12, 5.6]],
  glass: [[2.6, 12.2, 1.5], [12, 15, 2.6]], mezz: [[2, 1.6, 4.9], [9, 2.6, 3.4]],
};

(async () => {
  const b = await launch(pw[WHICH], WHICH === 'chromium' ? { channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] } : {});
  const p = await b.newPage({ viewport: { width: 1366, height: 768 } });
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/compute-pressure|net::ERR|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  await p.goto(URL);
  await p.waitForFunction(() => window.__loft && __loft.renderer.info.render.calls > 0, null, { timeout: 120000 });
  const arrived = await p.evaluate(() => window.__finish?.done);
  const st = await p.evaluate(() => {
    const L = __loft, shell = L.scene.getObjectByName('shell_baked'), panes = [];
    L.scene.traverse(o => { if (o.isMesh && /^(window_glass|slider_\w+_glass)/.test(o.name)) panes.push([o.name, o.material.opacity]); });
    // The downlights are one real fitting with its own light map, drawn at every spot in one go.
    const fit = name => { const o = L.scene.getObjectByName(name); return o?.isInstancedMesh ? [o.count, !!o.material.map] : null; };
    return { on: __finish.on, key: shell.material.customProgramCacheKey(), panes, trim: fit('downlight_baked'), lens: fit('downlight_lens'),
      lines: ['light_lines', 'light_lines_sky'].map(n => L.scene.getObjectByName(n)?.material.customProgramCacheKey() || '') };
  });
  check('the finish maps arrive from their worker and switch on together', arrived === true && st.on, JSON.stringify({ arrived, on: st.on }));
  check("the shell keeps the light switch's change, the reading lamp that stays lit, and adds its own", st.key === 'lamp-kept-round+finish', st.key);
  check('the 39 downlights in the roof and the 8 under the mezzanine are all there, each a baked fitting with its lens', st.trim?.[0] === 47 && st.trim[1] && st.lens?.[0] === 47, JSON.stringify([st.trim, st.lens]));
  // Read back from what the page draws: each one's middle, size and height against the house's list.
  const spots = await p.evaluate(async () => {
    const THREE = await import('three'), { at } = __loft.meta.downlights, off = [];
    for (const name of ['downlight_baked', 'downlight_lens']) {
      const o = __loft.scene.getObjectByName(name), m = new THREE.Matrix4(), b = new THREE.Box3(), c = new THREE.Vector3();
      o.geometry.computeBoundingBox(); o.updateWorldMatrix(true, false);
      const wide = o.geometry.boundingBox.getSize(c).x;
      at.forEach(([x, y, z, k], i) => {
        o.getMatrixAt(i, m);
        b.copy(o.geometry.boundingBox).applyMatrix4(m.premultiply(o.matrixWorld)).getCenter(c);
        if (Math.hypot(c.x - x, c.z + y) > 0.002 || b.min.y < z - 0.02 || b.min.y > z + 0.1 || Math.abs(b.max.x - b.min.x - wide * k) > 0.001) off.push([name, i, [c.x, -c.z, b.min.y].map(v => +v.toFixed(3))]);
      });
    }
    return { n: at.length, off };
  });
  check("every downlight stands at its own place in the ceiling, its lens with it", spots.n === 47 && spots.off.length === 0, JSON.stringify(spots).slice(0, 300));
  // A fitting looks lit: the light in its cup is drawn at every spot, and looked up into from the side it is bright and
  // warm with the lamps on, dark with them off.
  const lamp = await p.evaluate(async () => {
    const THREE = await import('three'), L = __loft, R = L.renderer, [x, y, z] = L.meta.downlights.at.find(l => l[2] < 3), cam = new THREE.PerspectiveCamera(6, 1, 0.05, 40);
    cam.position.set(x + 1.6, 1.6, -(y + 0.6)); cam.lookAt(x, z + 0.02, -y); cam.updateMatrixWorld(); L.scene.updateMatrixWorld();
    const to = new THREE.WebGLRenderTarget(64, 64, { type: THREE.FloatType }), px = new Float32Array(64 * 64 * 4);
    const look = () => { R.setRenderTarget(to); R.render(L.scene, cam); R.readRenderTargetPixels(to, 0, 0, 64, 64, px); R.setRenderTarget(null); let t = [0, 0, 0], n = 0; for (let v = 26; v < 38; v++) for (let u = 26; u < 38; u++, n++) for (let i = 0; i < 3; i++) t[i] += px[4 * (64 * v + u) + i]; return t.map(c => c / n); };
    const u = __lights.uniforms.bulb.value, was = u.clone(), on = look(); u.setScalar(0.05); const off = look(); u.copy(was); to.dispose();
    return { on, off, n: ['downlight_glow', 'downlight_halo'].map(name => L.scene.getObjectByName(name)?.count) };
  });
  check('every fitting is seen lit from below: bright and warm with the lamps on, dark with them off', lamp.n.every(n => n === 47) && lamp.on[0] > 0.6 && lamp.on[0] > 1.4 * lamp.on[2] && lamp.off[0] < 0.35 * lamp.on[0], JSON.stringify(lamp));
  check('the thin light lines are widened, and the one under the skylight keeps the light switch\'s change', st.lines[0].endsWith('+light_lines') && st.lines[1] === 'lamp+light_lines_sky', JSON.stringify(st.lines.map(k => k.slice(-24))));
  check('every pane of the glass wall and the skylight is clear (5%), as meant', st.panes.length === 6 && st.panes.some(([n]) => n === 'window_glass_roof') && st.panes.every(([, o]) => o === 0.05), JSON.stringify(st.panes));

  // Pictures, and a pixel check: the floor is no longer one flat colour.
  await p.evaluate(() => { document.querySelector('.hud').style.display = 'none'; const c = __loft.camera; c.__look = c.lookAt; });
  const look = (eye, at) => p.evaluate(([e, t]) => { const c = __loft.camera, T = new c.position.constructor(t[0], t[2], -t[1]); c.lookAt = function () { this.position.set(e[0], e[2], -e[1]); __loft.me.root.visible = false; return this.__look(T); }; }, [eye, at]);
  // How much fine detail a patch of the picture has: the mean change in brightness from one pixel to the next (light
  // falling across a floor changes slowly, boards and their seams change fast), from a real screenshot of it.
  const spread = async (x, y, w, h) => {
    const png = (await p.screenshot({ clip: { x, y, width: w, height: h } })).toString('base64');
    return p.evaluate(async src => {
      const img = new Image(); img.src = 'data:image/png;base64,' + src; await img.decode();
      const s = document.createElement('canvas'); s.width = img.width; s.height = img.height;
      const g = s.getContext('2d'); g.drawImage(img, 0, 0);
      const W = s.width, H = s.height, d = g.getImageData(0, 0, W, H).data, l = i => 0.2126 * d[i * 4] + 0.7152 * d[i * 4 + 1] + 0.0722 * d[i * 4 + 2];
      let t = 0, n = 0;
      for (let y = 0; y < H - 1; y++) for (let x = 0; x < W - 1; x++) { const i = y * W + x; t += Math.abs(l(i) - l(i + 1)) + Math.abs(l(i) - l(i + W)); n += 2; }
      return t / n;
    }, png);
  };
  await look(...VIEWS.floor); await p.waitForTimeout(900);
  const on = await spread(200, 380, 500, 300);
  await p.evaluate(() => { __finish.on = false; }); await p.waitForTimeout(500);
  const off = await spread(200, 380, 500, 300);
  await p.evaluate(() => { __finish.on = true; }); await p.waitForTimeout(500);
  check('the floor shows boards: clearly more fine detail than the flat floor it was', on > off * 1.3, `detail ${on.toFixed(2)} with the finish, ${off.toFixed(2)} without`);

  // The sunken lounge's walls were left plain once: every one of the four must show its boards.
  const plain = [];
  for (const [side, eye, at] of [['north', [6.5, 12.1, 0.2], [6.5, 13.6, -0.24]], ['south', [8.3, 8.5, 0.2], [8.3, 7.0, -0.24]], ['west', [3.9, 12.4, 0.2], [2.4, 12.4, -0.24]], ['east', [8.3, 7.9, 0.2], [9.8, 7.9, -0.24]]]) {
    await look(eye, at); await p.waitForTimeout(700);
    const boards = await spread(483, 350, 400, 70);
    await p.screenshot({ path: path.join(OUT, `finish-lounge-${side}.jpg`), quality: 88 });
    await p.evaluate(() => { __finish.on = false; }); await p.waitForTimeout(400);
    const bare = await spread(483, 350, 400, 70);
    await p.evaluate(() => { __finish.on = true; });
    if (!(boards > bare * 1.3)) plain.push(`${side} ${boards.toFixed(2)} against ${bare.toFixed(2)}`);
  }
  check("the sunken lounge's four walls show boards too, none of them plain", plain.length === 0, plain.join(', '));

  // The light switch still dims the finished shell.
  const lum = async () => {
    const png = (await p.screenshot({ clip: { x: 0, y: 0, width: 1366, height: 768 }, scale: 'css' })).toString('base64');
    return p.evaluate(async src => { const img = new Image(); img.src = 'data:image/png;base64,' + src; await img.decode(); const s = document.createElement('canvas'); s.width = 96; s.height = 54; const g = s.getContext('2d'); g.drawImage(img, 0, 0, 96, 54); const d = g.getImageData(0, 0, 96, 54).data; let a = 0; for (let i = 0; i < d.length; i += 4) a += d[i] + d[i + 1] + d[i + 2]; return a / (d.length / 4) / 3; }, png);
  };
  const bright = await lum();
  await p.evaluate(() => window.__lights.set(false)); await p.waitForTimeout(2500);
  const dim = await lum();
  await p.evaluate(() => window.__lights.set(true)); await p.waitForTimeout(2500);
  check('turning the lamps off still dims the finished room', dim < bright * 0.85, `${bright.toFixed(1)} on, ${dim.toFixed(1)} off`);

  for (const [n, v] of Object.entries(VIEWS)) { await look(...v); await p.waitForTimeout(800); await p.screenshot({ path: path.join(OUT, `finish-${n}.jpg`), quality: 88 }); }

  // The cost: frame time at the wide view, the finish off and on, twice.
  await look(...VIEWS.wide);
  // The median frame, so a spike from whatever else the machine is doing does not decide it.
  const ft = () => p.evaluate(() => new Promise(res => { const t = []; const tick = now => { t.push(now); if (t.length < 360) requestAnimationFrame(tick); else { const d = t.slice(1).map((v, i) => v - t[i]).sort((a, b) => a - b); res(d[d.length >> 1]); } }; requestAnimationFrame(tick); }));
  const r = [];
  for (let i = 0; i < 2; i++) { await p.evaluate(() => { __finish.on = false; }); await p.waitForTimeout(500); r.push(['off', await ft()]); await p.evaluate(() => { __finish.on = true; }); await p.waitForTimeout(500); r.push(['on', await ft()]); }
  const offAvg = (r[0][1] + r[2][1]) / 2, onAvg = (r[1][1] + r[3][1]) / 2;
  check('the finishes cost no frame time to speak of (within half a millisecond)', onAvg - offAvg < 0.5, r.map(([k, v]) => `${k} ${v.toFixed(2)} ms`).join(', '));
  check('no error', errs.length === 0, errs.slice(0, 3).join(' | '));
  await b.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
