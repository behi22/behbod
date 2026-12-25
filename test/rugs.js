// The rugs, the welcome mat and the hanging kilim in the house: all there, the right way round, each on its own floor with
// nothing in its plane, in the light of its own place, dimmed with the lamps, brighter by day, there even when its files are
// not, on a computer and a phone.
//   LOFT_URL=http://127.0.0.1:8850 node test/rugs.js [only: phone,late,made,way,light,planes,lamps,day]
const pw = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const { launch } = require('./quiet');
const BASE = process.env.LOFT_URL || 'http://127.0.0.1:8810';
const ONLY = process.argv[2] || 'phone,late,made,way,light,planes,lamps,day', want = part => ONLY.split(',').includes(part);
let fails = 0;
const check = (name, ok, detail = '') => { if (!ok) fails++; console.log(`${name}${detail ? ': ' + detail : ''} ${ok ? 'PASS' : 'FAIL'}`); };

async function open(b, opts, q, { before = () => {}, whole = true } = {}) {
  const ctx = await b.newContext(opts), errs = [];
  await before(ctx);
  const p = await ctx.newPage();
  p.on('pageerror', e => errs.push(e.message));
  p.on('console', m => { if (m.type() === 'error' || /\[loft\].* rug|THREE\.WebGL/.test(m.text())) errs.push(m.text().slice(0, 300)); });
  await p.goto(`${BASE}/?auto&matchday=off&q=${q}`);
  const up = await p.waitForFunction(whole => window.__loft && (__rugs.ready || !whole), whole, { timeout: 90000 }).then(() => true, () => false);
  if (!up) { check(whole ? 'the house opens with all its rugs whole' : 'late: the door opens all the same, on every rug, none black', false, 'not within 90 s'); await done(b); }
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
// How bright each rug is near its middle.
const bright = p => p.evaluate(names => names.map(n => { const x = __over(n, 0.2, 0.2, 0.1, 0.1, 24); return x.reduce((s, v) => s + v[0] + v[1] + v[2], 0) / x.length / 3; }), NAMES);
const NAMES = ['tabriz', 'contour', 'gabbeh', 'wallkilim', 'coir'];

async function done(b) {
  await b.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
}

(async () => {
  const b = await launch(pw.chromium, { channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
  const DESK = { viewport: { width: 900, height: 600 } }; let night;
  if (want('phone')) {
    const f = await open(b, { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, 'medium');
    const { n, mb } = await f.p.evaluate(() => {
      const has = new Set(), { properties } = __loft.renderer;
      for (const m of __rugs.group.children) for (const u of Object.values(properties.get(m.material).uniforms)) if (u.value?.isTexture) has.add(u.value);
      return { n: __rugs.group.children.length, mb: [...has].reduce((s, t) => s + t.image.width * t.image.height * 4 * (t.generateMipmaps ? 4 / 3 : 1), 0) / 1e6 };
    });
    check('phone: all of them there, in under 23 MB of pictures', n === 9 && mb > 15 && mb < 23, `${n}, ${mb.toFixed(1)} MB`);
    check('phone: no error', f.errs.length === 0, f.errs.slice(0, 3).join(' | '));
    await f.p.context().close();
  }
  if (want('late') || want('day')) {
    // The Tabriz's picture is held back, the studio's light refused, the worker asked and never answering.
    const held = [], asked = [];
    const { p, errs } = await open(b, DESK, 'high&time=22:00', { whole: false, before: async ctx => {
      await ctx.route('**/assets/rugs/tabriz.webp', r => { held.push(r); });
      await ctx.route('**/assets/rugs/light_rug_studio.webp', r => { asked.push('light'); return r.fulfill({ status: 404, body: '' }); });
      await ctx.route('**/src/rugworker.js', () => { asked.push('worker'); });
    } });
    // How far the Tabriz's dots stray from its one colour: plain, they are lighter and darker of the same.
    const coloured = () => p.evaluate(() => { const x = __over('tabriz', 0.2, 0.2, 0.1, 0.1, 48).map(v => (v[0] - v[2]) / (v[0] + v[1] + v[2] + 1)), m = x.reduce((s, v) => s + v, 0) / x.length; return Math.sqrt(x.reduce((s, v) => s + (v - m) ** 2, 0) / x.length); });
    const pieces = await p.evaluate(() => __rugs.group.children.length), lit = await bright(p), was = await coloured();
    check('late: the door opens all the same, on every rug, none black', held.length === 1 && asked.sort().join() === 'light,worker' && pieces === 9 && lit.every(v => v > 12), JSON.stringify({ pieces, lit: lit.map(Math.round) }));
    for (const r of held) await r.continue();
    const whole = await p.waitForFunction(() => __rugs.ready, null, { timeout: 20000 }).then(() => true, () => false), now = await coloured(); night = await bright(p);
    check('late: plain without its picture, which takes its place when it comes', whole && was < 0.05 && now > was * 3, `${was.toFixed(3)} to ${now.toFixed(3)}`);
    const left = errs.filter(e => !/404|light_rug_studio/.test(e));
    check('late: said of the one that was refused, and no other error', errs.some(e => /light_rug_studio.*did not come/.test(e)) && !left.length, left.slice(0, 3).join(' | '));
    await p.context().close();
  }
  if (!['made', 'way', 'light', 'planes', 'lamps', 'day'].some(want)) return done(b);
  const { p, errs } = await open(b, DESK, 'high&time=13:00&weather=clear');
  if (want('made')) {
    const got = await p.evaluate(() => __rugs.group.children.map(m => m.name).sort());
    check('made: the four floors have theirs, the wall its kilim, those that are woven their fringe', NAMES.every(n => got.includes(`rug_${n}`)) && got.length === 9, got.join(' '));
    // Each end seen from above (the hung one from the room), with its threads and without them.
    const fringes = await p.evaluate(names => names.flatMap(name => {
      const { g, p: { half, hung } } = __rug(name), m = __rugs.group.getObjectByName(`rug_${name}_fringe`);
      return (hung ? [1] : [-1, 1]).map(s => {
        const look = () => __over(name, ...(g.turned ? [s * (half[0] + 0.02), 0] : [0, s * (half[1] + 0.02)]), 0.015, 0.015, 24);
        const on = look(); m.visible = false; const off = look(); m.visible = true;
        return +(on.filter((v, i) => v[0] - off[i][0] > 20).length / on.length).toFixed(2);
      });
    }), ['tabriz', 'gabbeh', 'wallkilim']);
    check('made: a fringe shows its threads at every end', fringes.length === 5 && fringes.every(v => v > 0.3), fringes.join(' '));
    // The rod as the house has it, felt for from above and from the room, against the loops over it.
    const rod = await p.evaluate(async () => {
      const THREE = await import('three'), { p: { at: [x, y, z] } } = __rug('wallkilim'), house = []; __loft.scene.traverse(o => { if (o.isMesh && o.parent !== __rugs.group) house.push(o); });
      const top = new THREE.Raycaster(new THREE.Vector3(x + 0.003, z + 1, -y - 0.2), new THREE.Vector3(0, -1, 0), 0, 1).intersectObjects(house, false)[0]?.point, P = __rugs.group.getObjectByName('rug_wallkilim_loops').geometry.attributes.position; let high = 0;
      for (let i = 0; i < P.count; i++) high = Math.max(high, P.getY(i));
      return top && (high - top.y) * 1000;
    });
    check('made: the kilim hangs on its rod', rod > 0.2 && rod < 2, `${rod?.toFixed(2)} mm of cloth and air over it`);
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
  if (want('way')) {
    // Said here in the house's own axes, not read from the table the page is built from.
    const r = await p.evaluate(() => {
      const see = (name, x, y, a) => { const { p, f } = __rug(name), [u, v] = f.toRug([p.at[0] + x, p.at[1] + y, p.at[2]]), dots = __over(name, u, v, a, a, 32).map(d => d[0] + d[1] + d[2]); return dots; };
      const pale = d => d.filter(v => v > 200).length / d.length, mean = d => d.reduce((s, v) => s + v, 0) / d.length;
      return { top: pale(see('contour', 0.125, 0.12, 0.025)), across: pale(see('contour', -0.125, -0.12, 0.025)), ink: [[0, -0.075], [-0.086, 0.093]].map(q => mean(see('coir', ...q, 0.026))), gaps: [[0.086, -0.075], [0, 0.093]].map(q => mean(see('coir', ...q, 0.026))) };
    });
    check('way: the Mountain\'s top points east, away from where the studio is entered', r.top > 0.2 && r.across < r.top / 3, `${r.top.toFixed(2)} and ${r.across.toFixed(2)} pale`);
    check('way: the mat reads "are you a / 1 or a 0?" for who stands inside, facing the door', Math.max(...r.ink) < Math.min(...r.gaps) * 0.93, JSON.stringify(r));
  }
  if (want('light')) {
    // The Tabriz is its own mirror both ways, so what differs between two of its halves is the light: as its light's file has
    // it, whose first row is the north and whose first dot the west.
    const r = await p.evaluate(async () => {
      const N = 32, D = 4, { p, f } = __rug('tabriz'), im = new Image(); im.src = 'assets/rugs/light_rug_lounge.webp'; await im.decode();
      const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const q = c.getContext('2d'); q.drawImage(im, 0, 0);
      const half = p.half.map(v => v * 0.95), dots = __over('tabriz', 0, 0, ...half, N * D), [x0, y0, x1, y1] = p.light, seen = [], lit = [];
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const [x, y] = f.toHouse(((i + 0.5) / N * 2 - 1) * half[0], ((j + 0.5) / N * 2 - 1) * half[1], 0), l = q.getImageData(Math.round(((x - x0) / (x1 - x0)) * im.width) - 4, Math.round(((y1 - y) / (y1 - y0)) * im.height) - 4, 8, 8).data;
        lit.push(l.reduce((s, v, k) => s + (k % 4 < 3 ? v : 0), 0) / 192); let s = 0; for (let b = 0; b < D; b++) for (let a = 0; a < D; a++) s += dots[(j * D + b) * N * D + i * D + a].reduce((u, v) => u + v, 0); seen.push(s / D / D / 3);
      }
      const uneven = (a, to) => a.map((v, k) => v - a[to(k % N, Math.floor(k / N))]), alike = (a, b) => { let s = 0, t = 0, w = 0; a.forEach((v, k) => { s += v * b[k]; t += v * v; w += b[k] * b[k]; }); return s / Math.sqrt(t * w); };
      return [(i, j) => (N - 1 - j) * N + i, (i, j) => j * N + N - 1 - i].map(to => alike(uneven(seen, to), uneven(lit, to)));
    });
    check('light: it lies on the rug as it lies in the room, north to south and west to east', r.every(v => v > 0.3), r.map(v => v.toFixed(2)).join(' '));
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
    const on = await bright(p); await p.evaluate(() => __lights.set(false)); await p.waitForTimeout(1500); const off = await bright(p); await p.evaluate(() => __lights.set(true)); await p.waitForTimeout(1500);
    check('lamps: each goes dark with them, none black', on.every((v, i) => off[i] < v * 0.8 && off[i] > 1), JSON.stringify({ on: on.map(Math.round), off: off.map(Math.round) }));
  }
  if (want('day')) {
    // Not the Mountain, whose light was refused there.
    const day = (await bright(p)).map((v, i) => v / night[i]).filter((v, i) => NAMES[i] !== 'contour');
    check('day: it is lighter in them by day than by night', day.every(v => v > 1.03 && v < 1.25), day.map(v => v.toFixed(3)).join(' '));
  }
  check('no error', errs.length === 0, errs.slice(0, 3).join(' | '));
  await p.context().close();
  await done(b);
})();
