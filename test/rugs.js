// The rugs, the welcome mat and the hanging kilim in the house: all there, the right way round, each on its own floor with
// nothing in its plane, dimmed with the lamps, on a computer and a phone.
//   LOFT_URL=http://127.0.0.1:8850 node test/rugs.js [only: made,way,planes,lamps,phone]
const pw = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const { launch } = require('./quiet');
const BASE = process.env.LOFT_URL || 'http://127.0.0.1:8810';
const ONLY = process.argv[2] || 'made,way,planes,lamps,phone', want = part => ONLY.split(',').includes(part);
let fails = 0;
const check = (name, ok, detail = '') => { if (!ok) fails++; console.log(`${name}${detail ? ': ' + detail : ''} ${ok ? 'PASS' : 'FAIL'}`); };

async function open(b, opts, q) {
  const p = await (await b.newContext(opts)).newPage(), errs = [];
  p.on('pageerror', e => errs.push(e.message));
  p.on('console', m => { if (m.type() === 'error' || /\[loft\] the \w+ rug|THREE\.WebGL/.test(m.text())) errs.push(m.text().slice(0, 300)); });
  await p.goto(`${BASE}/?auto&matchday=off&q=${q}`);
  await p.waitForFunction(() => window.__loft && window.__rugs?.ready, null, { timeout: 120000 });
  // A piece of a rug seen from right over it, [a, b] metres to each side of (u, v): n by n dots, red, green and blue.
  await p.evaluate(async () => {
    const THREE = await import('three'), { RUGS, frame, spot } = await import('/src/pure/rugs.js'), house = await (await fetch('assets/world.json')).json(), L = __loft, r = L.renderer;
    window.__rug = name => { const p = spot(name, house); return { g: RUGS[name], p, f: frame(RUGS[name], p.at) }; };
    window.__over = (name, u, v, a, b, n) => {
      const { f } = __rug(name), at = f.toHouse(u, v, 0), eye = f.toHouse(u, v, 0.3), c = new THREE.OrthographicCamera(-a, a, b, -b, 0.05, 0.6), three = q => new THREE.Vector3(q[0], q[2], -q[1]);
      const t = new THREE.WebGLRenderTarget(n, n, { type: THREE.UnsignedByteType, colorSpace: THREE.SRGBColorSpace }), px = new Uint8Array(n * n * 4), was = L.scene.children.filter(o => o !== L.scene.getObjectByName('rugs') && o.visible);
      c.up.copy(three(f.toHouse(u, v - 1, 0)).sub(three(at))); c.position.copy(three(eye)); c.lookAt(three(at)); c.updateMatrixWorld();
      for (const o of was) o.visible = false;
      r.setRenderTarget(t); r.render(L.scene, c); r.readRenderTargetPixels(t, 0, 0, n, n, px); r.setRenderTarget(null); t.dispose();
      for (const o of was) o.visible = true;
      // The first row at the top, as the picture has it.
      return Array.from({ length: n * n }, (_, i) => { const k = ((n - 1 - Math.floor(i / n)) * n + (i % n)) * 4; return [px[k], px[k + 1], px[k + 2]]; });
    };
  });
  return { p, errs };
}
const NAMES = ['tabriz', 'contour', 'gabbeh', 'wallkilim', 'coir'];

(async () => {
  const b = await launch(pw.chromium, { channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
  const { p, errs } = await open(b, { viewport: { width: 900, height: 600 } }, 'high');
  if (want('made')) {
    const got = await p.evaluate(() => __rugs.group.children.map(m => m.name).sort());
    check('made: the four floors have theirs, the wall its kilim, those that are woven their fringe', NAMES.every(n => got.includes(`rug_${n}`)) && got.length === 9, got.join(' '));
  }
  if (want('way')) for (const name of NAMES) {
    // What shows in each of 40 by 40 places against the picture there, as it is and mirrored, each place less those round
    // it, so the room's light counts for little (under the sofa it still dims a flower): the right way round agrees clearly
    // better than any other, unless the picture is its own mirror.
    const r = await p.evaluate(async name => {
      const N = 40, D = 4, { g, p } = __rug(name), im = new Image(); im.src = `assets/rugs/${name}.webp`; await im.decode();
      const c = document.createElement('canvas'), half = p.half.map(v => v - (g.rim || 0) - 0.02), dots = __over(name, 0, 0, ...half, N * D);
      const mean = (at, from) => { const s = [0, 0, 0]; for (let b = 0; b < D; b++) for (let a = 0; a < D; a++) from((at % N) * D + a, Math.floor(at / N) * D + b).forEach((v, k) => { s[k] += v / D / D; }); return s; };
      const shown = Array.from({ length: N * N }, (_, i) => mean(i, (x, y) => dots[y * N * D + x]));
      c.width = c.height = N * D; const q = c.getContext('2d'), out = 0.02 / (p.half[0] - (g.rim || 0)) / 2;
      const whole = document.createElement('canvas'); whole.width = im.width * (g.quarter ? 2 : 1); whole.height = im.height * (g.quarter ? 2 : 1); const w = whole.getContext('2d');
      if (g.quarter) { w.translate(im.width, im.height); for (const [a, b] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { w.save(); w.scale(a, b); w.drawImage(im, 0, 0); w.restore(); } } else w.drawImage(im, 0, 0);
      q.imageSmoothingQuality = 'high'; const cut = out * whole.width; q.drawImage(whole, cut, cut, whole.width - 2 * cut, whole.height - 2 * cut, 0, 0, N * D, N * D);
      const px = q.getImageData(0, 0, N * D, N * D).data, pic = (sx, sy) => Array.from({ length: N * N }, (_, i) => mean(i, (x, y) => { const X = sx > 0 ? x : N * D - 1 - x, Y = sy > 0 ? y : N * D - 1 - y; return [...px.subarray((Y * N * D + X) * 4, (Y * N * D + X) * 4 + 3)]; }));
      const inside = i => !p.r || Math.hypot((i % N) + 0.5 - N / 2, Math.floor(i / N) + 0.5 - N / 2) < N * 0.47;
      const sharp = a => a.flatMap((v, i) => { if (!inside(i)) return []; const s = [0, 0, 0]; let n = 0; for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) { const j = i + y * N + x; if ((i % N) + x < 0 || (i % N) + x >= N || !a[j] || !inside(j)) continue; n++; a[j].forEach((u, k) => { s[k] += u; }); } return v.map((u, k) => u - s[k] / n); });
      const alike = (a, b) => { let s = 0, t = 0, w = 0; a.forEach((v, i) => { s += v * b[i]; t += v * v; w += b[i] * b[i]; }); return +(s / Math.sqrt(t * w)).toFixed(2); };
      const ways = [[1, 1], [-1, 1], [1, -1], [-1, -1]].map(([a, b]) => sharp(pic(a, b))), seen = sharp(shown);
      return ways.map(w => ({ shown: alike(seen, w), itself: alike(ways[0], w) }));
    }, name);
    check(`way: ${name} shows its picture, the right way round`, r[0].shown > 0.5 && r.slice(1).every(w => w.itself > 0.9 || w.shown < r[0].shown - 0.1), JSON.stringify(r));
  }
  if (want('planes')) {
    const bad = await p.evaluate(async names => {
      const THREE = await import('three'), out = []; __loft.scene.updateMatrixWorld(true);
      for (const name of names) {
        const { p, f } = __rug(name), v = [0, 1, 2].map(() => new THREE.Vector3()), on = ([x, y]) => (p.r ? Math.hypot(x, y) < p.r - 0.01 : Math.abs(x) < p.half[0] - 0.01 && Math.abs(y) < p.half[1] - 0.01);
        // Everything of the house that lies flat inside the thickness of this rug: only the soles of what stands on it may.
        __loft.scene.traverse(o => {
          if (!o.isMesh || o.name.startsWith('rug_') || o.isInstancedMesh || o.isSkinnedMesh || !o.geometry.attributes.position) return;
          for (let q = o; q; q = q.parent) if (!q.visible) return;
          const P = o.geometry.attributes.position, I = o.geometry.index, n = I ? I.count : P.count; let area = 0;
          for (let i = 0; i < n; i += 3) {
            const at = v.map((w, k) => { w.fromBufferAttribute(P, I ? I.getX(i + k) : i + k).applyMatrix4(o.matrixWorld); return f.toRug([w.x, -w.z, w.y]); }), h = at.map(a => a[2]);
            if (Math.min(...h) < 0.001 || Math.max(...h) > p.thick + 0.003 || Math.max(...h) - Math.min(...h) > 0.0015 || !at.every(on)) continue;
            area += Math.abs((at[1][0] - at[0][0]) * (at[2][1] - at[0][1]) - (at[1][1] - at[0][1]) * (at[2][0] - at[0][0])) / 2;
          }
          if (area > 0.02) out.push(`${name}: ${o.name || o.geometry.type} ${(area * 1e4).toFixed(0)} cm2`);
        });
      }
      return out;
    }, NAMES);
    check('planes: nothing of the house lies inside a rug', bad.length === 0, bad.slice(0, 4).join(' | '));
  }
  if (want('lamps')) {
    const mean = () => p.evaluate(names => names.map(n => { const x = __over(n, 0.2, 0.2, 0.1, 0.1, 24); return x.reduce((s, v) => s + v[0] + v[1] + v[2], 0) / x.length / 3; }), NAMES);
    const on = await mean(); await p.evaluate(() => __lights.set(false)); await p.waitForTimeout(1500); const off = await mean(); await p.evaluate(() => __lights.set(true));
    check('lamps: each goes dark with them, none black', on.every((v, i) => off[i] < v * 0.8 && off[i] > 1), JSON.stringify({ on: on.map(Math.round), off: off.map(Math.round) }));
  }
  check('no error', errs.length === 0, errs.slice(0, 3).join(' | '));
  await p.context().close();
  if (want('phone')) {
    const f = await open(b, { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, 'medium');
    const n = await f.p.evaluate(() => __rugs.group.children.length);
    check('phone: all of them there', n === 9, `${n}`);
    check('phone: no error', f.errs.length === 0, f.errs.slice(0, 3).join(' | '));
  }
  await b.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
