//   LOFT_URL=http://127.0.0.1:8815 node test/saber.js [outdir]
const pw = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const { launch } = require('./quiet');
const OUT = process.argv[2] || 'test-output/saber';
require('fs').mkdirSync(OUT, { recursive: true });
const BASE = process.env.LOFT_URL || 'http://127.0.0.1:8810';
const b2t = (x, y, z) => ({ x, y: z, z: -y });
let fails = 0;
// What the in-play bar shows on a computer with the blade lit: keys to press, the mouse being busy with the blade.
const KEYS_LIT = 'key:Spaceswitch off,key:Eput it back,key:Ccolor';
const check = (name, ok, detail = '') => { if (!ok) fails++; console.log(`${name}${detail ? ' ' + detail : ''} ${ok ? 'PASS' : 'FAIL'}`); };

function watch(p, errs) {
  p.on('pageerror', e => errs.push(e.message));
  p.on('response', r => { if (r.status() >= 400) errs.push(`http ${r.status()} ${r.url().slice(0, 140)}`); });
  p.on('requestfailed', r => { if (!/youtube|googlevideo|google|gstatic|ytimg|ggpht|doubleclick|open-meteo/.test(r.url())) errs.push(`failed ${r.url().slice(0, 140)} ${r.failure()?.errorText || ''}`); });
  p.on('console', m => { if (m.type() === 'error' && !/favicon/.test(m.text()) && !/youtube/.test(m.location()?.url || '')) errs.push(m.text().slice(0, 200)); });
}
async function open(b, opts, q = opts.isMobile ? 'medium' : 'ultra') {
  const p = await b.newPage(opts), errs = [];
  watch(p, errs);
  await p.goto(`${BASE}/?auto&q=${q}`);
  await p.waitForFunction(() => window.__loft && window.__loft.renderer.info.render.calls > 0 && window.__saber, null, { timeout: 120000 });
  await p.waitForTimeout(1200);
  return { p, errs };
}
const toStand = p => p.evaluate(v => { __loft.pos.set(v.x, v.y + 0.05, v.z); }, b2t(...(require('../web/assets/world.json').interact.find(i => i.id === 'vader').at)));
// Takes the saber at the case and starts from the card (Start has the focus, so Enter presses it).
async function takeAndStart(p) {
  await toStand(p);
  await p.waitForTimeout(500);
  await p.keyboard.press('KeyE');
  await p.waitForTimeout(1300);
  await p.keyboard.press('Enter');
  await p.waitForTimeout(500);
}
// Started, the drone's fire held and the blade pointed the usual way.
async function lightUp(p) {
  await takeAndStart(p);
  await p.evaluate(() => { __saber.hold(true); __saber.point(0.25, -0.15); });
  await p.waitForTimeout(500);
}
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
// The drone's middle every frame for `ms`, in room coordinates.
const track = (p, ms) => p.evaluate(ms => new Promise(done => {
  const out = [], t0 = performance.now();
  const step = () => { const d = __saber.drone; out.push([d.x, d.y, d.z]); if (performance.now() - t0 < ms) requestAnimationFrame(step); else done(out); };
  step();
}), ms);
// Frames where a drone of radius 0.062 (and its 12 mm bob) met the glass or its frame instead of the gap under the lid.
function throughGlass(box, pts) {
  const R = 0.062 + 0.012, bad = [], [cx, , cz] = box.centre, [hx, hz] = box.half, F = 0.014;
  pts.forEach(([x, y, z], i) => {
    const dx = Math.abs(x - cx), dz = Math.abs(z - cz), lo = y - R, hi = y + R;
    const within = dx + R < hx && dz + R < hz, clear = dx - R > hx + F || dz - R > hz + F;
    if (hi > 1.0 && lo < box.top && !within && !clear) bad.push(`wall, frame ${i}`);
  });
  return bad;
}
// The case inside its plinth's footprint (above the floor, under `reach`), and nothing of the room in the box it sweeps.
const roomClear = (p, reach) => p.evaluate(reach => {
  const k = __saber.knight.root, c = k.position, v = c.clone(), cen = [c.x, c.y + (0.003 + reach) / 2, c.z], half = [0.362, (reach - 0.003) / 2, 0.362];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  // A triangle against the box, by separating axes.
  const meets = tri => {
    const t = tri.map(q => sub(q, cen)), e = [sub(t[1], t[0]), sub(t[2], t[1]), sub(t[0], t[2])], axes = [[1, 0, 0], [0, 1, 0], [0, 0, 1], cross(e[0], e[1])];
    for (const ed of e) for (const u of [[1, 0, 0], [0, 1, 0], [0, 0, 1]]) axes.push(cross(u, ed));
    return axes.every(ax => { const pr = t.map(q => dot(q, ax)), r = half[0] * Math.abs(ax[0]) + half[1] * Math.abs(ax[1]) + half[2] * Math.abs(ax[2]); return !(Math.min(...pr) > r + 1e-9 || Math.max(...pr) < -r - 1e-9); });
  };
  const ours = o => { for (let q = o; q; q = q.parent) if (q.name === 'knight' || q.name === 'saber_drone' || q.name === 'saber_cradle') return true; return false; };
  const shown = o => { for (let q = o; q; q = q.parent) if (!q.visible) return false; return true; };
  let hits = 0, out = 0;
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
  k.updateWorldMatrix(true, true);
  k.traverse(o => {
    if (!o.isMesh || !shown(o)) return;
    for (let q = o; q; q = q.parent) if (q === k.children[0]) return;
    const pos = o.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld).sub(c); if (Math.abs(v.x) > 0.362 || Math.abs(v.z) > 0.362 || v.y < -1.0005 || v.y > reach) out++; }
  });
  return { hits, where, out };
}, reach);
const CARD = p => p.evaluate(() => {
  const c = document.querySelector('.sb-card'), r = c?.getBoundingClientRect();
  return {
    card: __saber.card, shown: !!c, inView: !!r && r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight, wide: document.documentElement.scrollWidth <= innerWidth,
    swatches: c ? c.querySelectorAll('.sw').length : 0, levels: c ? [...c.querySelectorAll('.lv')].map(b => b.textContent) : [], go: c?.querySelector('.go')?.textContent,
    focus: document.activeElement?.className || '', bar: [...document.querySelectorAll('.sb-bar:not(.off) > *')].map(b => b.textContent),
    small: c ? Math.min(...[...c.querySelectorAll('button')].map(b => b.getBoundingClientRect().height)) : 0,
  };
});

(async () => {
  const b = await launch(pw.chromium, { channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
  try {
    const { p, errs } = await open(b, { viewport: { width: 1280, height: 800 } });
    const built = await p.evaluate(() => {
      const k = __saber.knight;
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
      return { removed: k.removed, stray, out: k.out, figure: !!__loft.scene.getObjectByName('knight_lacquer'), plate: !!__loft.scene.getObjectByName('case_plate') };
    });
    check('the stand-in is cut out of the room and the knight stands in his case, its plate on the plinth', built.removed > 100 && built.stray === 0 && built.figure && built.plate && !built.out, JSON.stringify(built));
    const facing = await p.evaluate(async () => {
      const THREE = await import('three');
      const plate = __loft.scene.getObjectByName('case_plate'), own = plate.parent;
      const o = plate.getWorldPosition(new THREE.Vector3()), n = new THREE.Vector3(0, 0, 1).transformDirection(plate.matrixWorld).setY(0).normalize();
      const inCase = m => { for (let q = m; q; q = q.parent) if (q === own) return true; return false; };
      const meshes = []; __loft.scene.traverse(m => { if (m.isMesh && m.visible && !inCase(m)) meshes.push(m); });
      const hit = new THREE.Raycaster(o.clone().setY(1.5).addScaledVector(n, 0.05), n, 0, 30).intersectObjects(meshes, false)[0];
      return { clear: hit ? +hit.distance.toFixed(2) : 30, to: hit?.object.name || '' };
    });
    check('the plate faces the open room, not a wall close by', facing.clear >= 4, JSON.stringify(facing));
    const faces = await p.evaluate(async () => {
      const THREE = await import('three');
      const k = __saber.knight, fig = k.root.children[0], plate = __loft.scene.getObjectByName('case_plate');
      const spot = __loft.meta.interact.find(i => i.id === 'vader').at, way = new THREE.Vector3(spot[0], 0, -spot[1]).sub(k.root.getWorldPosition(new THREE.Vector3())).setY(0).normalize();
      const along = o => new THREE.Vector3(0, 0, 1).transformDirection(o.matrixWorld).setY(0).normalize();
      return { him: +THREE.MathUtils.radToDeg(along(fig).angleTo(way)).toFixed(1), plate: +THREE.MathUtils.radToDeg(along(plate).angleTo(way)).toFixed(1) };
    });
    check('he faces the spot where you take his saber, and his plate is on that side of the case', faces.him < 2 && faces.plate < 46, JSON.stringify(faces));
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
    // The frame's inner faces stand 0.323 from his middle, the lid 0.714 above his plinth.
    check('the knight and his raised saber stand clear inside the frame', fits[1] >= 0 && fits[4] < 0.69 && Math.max(-fits[0], -fits[2], fits[3], fits[5]) < 0.31, JSON.stringify(fits));
    // Turned to face the spot, he must still clear the drone resting in his case and its cradle (nothing overlaps).
    const rest = await p.evaluate(async () => {
      const THREE = await import('three');
      const fig = __saber.knight.root.children[0], v = new THREE.Vector3(), out = {};
      fig.updateWorldMatrix(true, true);
      for (const name of ['saber_drone', 'saber_cradle']) {
        const o = __loft.scene.getObjectByName(name), box = new THREE.Box3().setFromObject(o, true).expandByScalar(0.005);
        let inside = 0, near = 9;
        fig.traverse(m => {
          if (!m.isMesh || !m.visible) return;
          for (let i = 0; i < m.geometry.attributes.position.count; i++) {
            m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld);
            if (box.containsPoint(v)) inside++;
            near = Math.min(near, box.distanceToPoint(v));
          }
        });
        out[name] = { inside, near: +near.toFixed(3) };
      }
      return out;
    });
    check('turned to face the spot, he stays clear of the drone resting in his case and of its cradle', rest.saber_drone.inside === 0 && rest.saber_cradle.inside === 0, JSON.stringify(rest));
    // The lid at its highest is 0.714 + 0.2 + its 13 mm frame over the plinth.
    const closed = await roomClear(p, 0.93);
    check('the case stays in its plinth\'s footprint and nothing in the room is in its way', closed.hits === 0 && closed.out === 0, JSON.stringify(closed));

    // Sound on so every sound below really runs (the test browser mutes it).
    await p.click('#snd');
    await toStand(p);
    await p.waitForTimeout(500);
    const offer = await p.evaluate(() => [__loft.near, document.getElementById('prompt').textContent, document.getElementById('prompt').classList.contains('on'), __loft.audio.saber.humming.join()]);
    check('at the case it offers the saber, and the saber in the case hums', offer[0] === 'vader' && /Take the saber/.test(offer[1]) && offer[2] && offer[3] === 'case', JSON.stringify(offer));

    await p.keyboard.press('KeyE');
    const outWay = await track(p, 2600);
    const held = await p.evaluate(() => ({ mode: __loft.mode, active: __saber.active, out: __saber.knight.out, hud: !!document.querySelector('.sb-hud'), lit: __saber.lit, head: __loft.headVisible }));
    const card0 = await CARD(p);
    check('E takes the saber: first person, the case opens, the saber in the hand unlit, the start card up with Start in focus', held.mode === 'saber' && held.active && held.out && held.hud && !held.lit && !held.head && card0.card === 'start' && card0.inView && card0.focus === 'go' && card0.go === 'Start' && card0.bar.length === 0, JSON.stringify({ ...held, ...card0 }));
    const opened = await roomClear(p, 0.93);
    check('the lid up on its rods, still nothing in its way', opened.hits === 0 && opened.out === 0, JSON.stringify(opened));
    const still = await p.evaluate(() => new Promise(r => { const c0 = __saber.clock; setTimeout(() => r({ still: __saber.still, moved: __saber.clock - c0 }), 600); }));
    check('behind the card the game waits and the room holds still', still.still && still.moved === 0, JSON.stringify(still));
    const freeCursor = await p.evaluate(() => getComputedStyle(document.querySelector('canvas#view')).cursor);
    check('with the card up the pointer shows over the whole room, not only inside the card', freeCursor !== 'none', freeCursor);

    await p.keyboard.press('Enter');
    await p.waitForTimeout(500);
    const lit = await p.evaluate(() => ({ lit: __saber.lit, k: __saber.blade.k, card: __saber.card, bar: [...document.querySelectorAll('.sb-bar:not(.off) > *')].map(b => (b.tagName === 'BUTTON' ? 'button:' : 'key:') + b.textContent), humming: __loft.audio.saber.humming.join(), still: __saber.still }));
    check('Start lights it; it hums in the hand and the bar holds only the switch, the way out and the color, as keys to press', lit.lit && lit.k > 0.99 && !lit.card && lit.bar.join() === KEYS_LIT && lit.humming === 'hand' && !lit.still, JSON.stringify(lit));
    const inPlay = await p.evaluate(() => ({ cursor: getComputedStyle(document.querySelector('canvas#view')).cursor }));
    check('in play the pointer hides (it drives the blade)', inPlay.cursor === 'none', JSON.stringify(inPlay));
    await p.keyboard.press('Space'); await p.waitForTimeout(500);
    const unlit = await p.evaluate(() => ({ lit: __saber.lit, bar: [...document.querySelectorAll('.sb-bar:not(.off) > *')].map(b => (b.tagName === 'BUTTON' ? 'button:' : 'key:') + b.textContent) }));
    await p.keyboard.press('Space'); await p.waitForTimeout(500);
    check('Space switches it off and the hint then says Space lights it; Space again lights it', !unlit.lit && unlit.bar[0] === 'key:Spacelight it' && (await p.evaluate(() => __saber.lit)), JSON.stringify(unlit));

    // The blade starts at the emitter's mouth: no red glow lies around the emitter once lit.
    await p.evaluate(() => { __saber.hold(true); __saber.point(0.25, -0.15); });
    await p.waitForTimeout(500);
    const way = await p.evaluate(() => { const { a, b } = __saber.blade, d = b.map((v, i) => v - a[i]), n = Math.hypot(...d); return { a, dir: d.map(v => v / n) }; });
    const redLit = await besideEmitter(p, way);
    await p.keyboard.press('Space');
    await p.waitForTimeout(600);
    const redOff = await besideEmitter(p, way), gone = await p.evaluate(() => __saber.hand.blade.visible);
    await p.keyboard.press('Space');
    await p.waitForTimeout(400);
    await p.evaluate(() => __saber.hold(false));
    check('lit, the emitter carries no red glow around it, and switched off the blade is gone', redLit - redOff < 10 && !gone, `red beside the emitter ${redOff.toFixed(1)} unlit, ${redLit.toFixed(1)} lit`);

    const a0 = await p.evaluate(() => __saber.blade.b);
    await p.mouse.move(200, 600);
    await p.waitForTimeout(300);
    await p.mouse.move(1100, 200, { steps: 4 });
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
    const afterHit = await p.evaluate(() => ({ blocked: __saber.training.blocked, streak: __saber.training.streak, points: __saber.training.points, returned: __saber.training.returned, best: __saber.best }));
    // The blocked bolt may also fly back into the drone, which adds its own 3 points.
    check('a bolt at the blade is blocked and scores a point (and 3 more if it flies back into the drone)', afterHit.blocked === before.blocked + 1 && afterHit.streak >= 1 && afterHit.points === before.points + 1 + 3 * (afterHit.returned - before.returned), JSON.stringify({ before: { points: before.points, returned: before.returned }, ...afterHit }));
    await p.evaluate(() => __saber.test('wide'));
    await p.waitForTimeout(1800);
    const afterWide = await p.evaluate(() => ({ stung: __saber.training.stung, streak: __saber.training.streak }));
    check('a bolt wide of the blade gets through', afterWide.stung === before.stung + 1 && afterWide.streak === 0, JSON.stringify(afterWide));
    await p.evaluate(() => __saber.hold(false));
    const shots0 = await p.evaluate(() => __saber.training.shots);
    await p.waitForTimeout(6000);
    const shots1 = await p.evaluate(() => __saber.training.shots);
    check('the drone keeps firing on its own', shots1 >= shots0 + 2, `${shots0} -> ${shots1}`);

    // Esc pauses to the card; Esc again puts the saber back.
    await p.keyboard.press('Escape');
    await p.waitForTimeout(400);
    const paused = await CARD(p), pausedHum = await p.evaluate(() => [__loft.mode, __loft.audio.saber.humming.join(), __saber.lit]);
    check('Esc pauses: the card back with Resume, the bar gone, the hum quiet', paused.card === 'pause' && paused.go === 'Resume' && paused.bar.length === 0 && pausedHum[0] === 'saber' && pausedHum[1] === '' && pausedHum[2], JSON.stringify({ ...paused, pausedHum }));
    await p.keyboard.press('Escape');
    await p.waitForTimeout(300);
    const left = await p.evaluate(() => ({ mode: __loft.mode, hud: !!document.querySelector('.sb-hud, .sb-bar, .sb-card'), head: __loft.headVisible, humming: __loft.audio.saber.humming }));
    const backWay = await track(p, 2600);
    const home = await p.evaluate(() => ({ out: __saber.knight.out, drone: __saber.drone.distanceTo(__saber.knight.root.position), box: __saber.box }));
    check('Esc again puts it back: walking again, the saber and the drone back in the case', left.mode === 'walk' && !left.hud && left.head && !home.out && home.drone < 0.4, JSON.stringify({ ...left, out: home.out, drone: home.drone }));
    const bad = throughGlass(home.box, outWay.concat(backWay)), rose = Math.max(...outWay.map(q => q[1]));
    check('the drone went out and came home only by the gap under the raised lid', !bad.length && rose > home.box.top, JSON.stringify({ bad: bad.slice(0, 4), frames: outWay.length + backWay.length, rose: +rose.toFixed(3), top: home.box.top }));
    await p.keyboard.press('KeyE');
    await p.waitForTimeout(900);
    const again = await p.evaluate(() => [__loft.mode, __saber.card]);
    await p.click('.sb-card .quit');
    await p.waitForTimeout(300);
    check('it can be taken again, and Put it back on the card puts it back', again[0] === 'saber' && again[1] === 'start' && (await p.evaluate(() => __loft.mode)) === 'walk', JSON.stringify(again));
    check('computer: no page errors, console errors or failed requests', !errs.length, errs.slice(0, 5).join(' | '));
    await p.close();

    // ---------- the game: points, the combo and the red visor, the perfect block, a best for each grade ----------
    {
      const { p, errs } = await open(b, { viewport: { width: 1280, height: 800 } });
      const fresh = await p.evaluate(() => __loft.progress.unlocked().includes('visor'));
      await p.click('#snd');
      await lightUp(p);
      // Every word the game pops up, in order.
      await p.evaluate(() => { window.__pops = []; new MutationObserver(() => { const t = document.querySelector('.sb-pop')?.textContent; if (t && __pops.at(-1) !== t) __pops.push(t); }).observe(document.querySelector('.sb-pop'), { childList: true, characterData: true, subtree: true, attributes: true }); });
      await p.evaluate(() => __saber.test('back'));
      await p.waitForTimeout(2600);
      const back = await p.evaluate(() => ({ returned: __saber.training.returned, points: __saber.training.points, hud: document.querySelector('.sb-hud .points').textContent, pops: __pops.slice() }));
      check('a bolt sent back into the drone scores 3 on top of its block', back.returned === 1 && back.points === 4 && /Points 4/.test(back.hud) && back.pops.includes('+3 RIGHT BACK AT IT'), JSON.stringify(back));
      const meter = [];
      for (let i = 0; i < 9; i++) {
        await p.evaluate(() => __saber.test('hit'));
        await p.waitForTimeout(450);
        if (i === 2) meter.push(await p.evaluate(() => [document.querySelectorAll('.sb-hud .combo i.on').length, __saber.training.streak]));
      }
      await p.waitForTimeout(1200);
      const visor = await p.evaluate(() => ({ streak: __saber.training.streak, on: document.querySelectorAll('.sb-hud .combo i.on').length, full: document.querySelector('.sb-hud .combo').classList.contains('full'), label: document.querySelector('.sb-hud .combo em')?.textContent || null, unlocked: __loft.progress.unlocked().includes('visor'), kept: JSON.parse(localStorage.getItem('loft.progress')).best.saber, pops: __pops.slice() }));
      check('the combo meter fills with each block in a row', meter[0][1] >= 2 && meter[0][0] === meter[0][1], JSON.stringify(meter));
      check('ten in a row earns the red visor: the meter full, the moment shown, kept on this device', !fresh && visor.streak === 10 && visor.on === 10 && visor.full && visor.label === null && visor.unlocked && visor.kept === 10 && visor.pops.includes('RED VISOR EARNED'), JSON.stringify(visor));

      // A late block in the middle of the blade is perfect; the game slows to 30% for 0.4 s, the hand and the hum do not.
      const perfect = (from, aim, along) => p.evaluate(async ([from, aim, along]) => {
        __saber.point(...from);
        await new Promise(r => setTimeout(r, 500));
        const t0 = { perfect: __saber.training.perfect, blocked: __saber.training.blocked, flashes: 0 };
        const glare = document.querySelector('.sb-flash'), seen = new MutationObserver(() => { if (glare.classList.contains('on')) t0.flashes++; });
        seen.observe(glare, { attributes: true });
        const target = __saber.test('at', aim, along), V = __loft.camera.position.constructor, tv = new V(...target);
        let moved = false, slowAt = null;
        const rate = { slow: null, after: null, hum: null };
        await new Promise(done => {
          const t1 = performance.now();
          const frame = () => {
            const bolt = __saber.bolts.find(q => !q.back);
            if (!moved && bolt && bolt.pos.distanceTo(tv) < 0.39) { if (from.join() !== aim.join()) __saber.point(...aim); moved = true; }
            if (slowAt === null && __saber.slow > 0) {
              slowAt = performance.now();
              const c0 = __saber.clock;
              rate.hum = __loft.audio.saber.humming.join();
              setTimeout(() => { rate.slow = (__saber.clock - c0) / 0.2; setTimeout(() => { const c1 = __saber.clock; setTimeout(() => { rate.after = (__saber.clock - c1) / 0.3; done(); }, 300); }, 400); }, 200);
            }
            if (slowAt === null && performance.now() - t1 > 3000) return done();
            if (slowAt === null) requestAnimationFrame(frame);
          };
          frame();
        });
        await new Promise(r => setTimeout(r, 600));
        seen.disconnect();
        return { perfect: __saber.training.perfect - t0.perfect, blocked: __saber.training.blocked - t0.blocked, flashes: t0.flashes, ...rate };
      }, [from, aim, along]);
      const good = await perfect([-0.6, -0.2], [0.4, 0.1], 0.5);
      check('a block made at the last instant in the middle of the blade is perfect: a flash and the game at 30% for a moment', good.perfect === 1 && good.blocked === 1 && good.flashes >= 1 && Math.abs(good.slow - 0.3) < 0.08 && Math.abs(good.after - 1) < 0.15 && good.hum === 'hand', JSON.stringify(good));
      const early = await perfect([0.4, 0.1], [0.4, 0.1], 0.5);
      check('a block with the blade already there is a plain one', early.perfect === 0 && early.blocked === 1 && early.slow === null, JSON.stringify(early));
      await p.emulateMedia({ reducedMotion: 'reduce' });
      const calm = await perfect([-0.6, -0.2], [0.4, 0.1], 0.5);
      check('asking for less motion: still the slow moment, no flash', calm.perfect === 1 && calm.flashes === 0 && Math.abs(calm.slow - 0.3) < 0.08, JSON.stringify(calm));
      await p.emulateMedia({ reducedMotion: 'no-preference' });

      // Each grade keeps its own best.
      const padBest = await p.evaluate(() => __saber.best);
      await p.keyboard.press('Escape');
      await p.waitForTimeout(300);
      await p.click('.sb-card .lv[data-id="knight"]');
      const knightCard = await CARD(p);
      await p.click('.sb-card .go');
      await p.waitForTimeout(500);
      const run = await p.evaluate(() => ({ grade: __saber.grade, start: __saber.training.start, streak: __saber.training.streak, hud: document.querySelector('.sb-hud .grade').textContent }));
      await p.evaluate(() => __saber.hold(true));
      for (let i = 0; i < 2; i++) { await p.evaluate(() => __saber.test('hit')); await p.waitForTimeout(500); }
      await p.waitForTimeout(1000);
      await p.keyboard.press('Escape');
      await p.waitForTimeout(300);
      const bests = await p.evaluate(() => ({ levels: [...document.querySelectorAll('.sb-card .lv')].map(b => b.textContent), knight: localStorage.getItem('home.saber.best.knight'), padawan: localStorage.getItem('home.saber.best'), kept: localStorage.getItem('home.saber.level') }));
      check('a new grade starts a new run from its own level', knightCard.go === 'Start' && run.grade === 'knight' && run.start === 2 && run.streak === 0 && run.hud === 'KNIGHT', JSON.stringify({ go: knightCard.go, ...run }));
      check('each grade keeps its own best, and the grade picked is kept', bests.knight === '2' && Number(bests.padawan) === padBest && padBest >= 10 && bests.levels.join('|') === `PadawanBest ${padBest}|KnightBest 2|MasterBest 0` && bests.kept === 'knight', JSON.stringify(bests));
      await p.keyboard.press('Escape');
      check('the game: no page errors, console errors or failed requests', !errs.length, errs.slice(0, 5).join(' | '));
      await p.close();
    }

    // ---------- the colours: on the card, by C, kept on this device ----------
    {
      const { p, errs } = await open(b, { viewport: { width: 1280, height: 800 } });
      await toStand(p);
      await p.waitForTimeout(500);
      await p.keyboard.press('KeyE');
      await p.waitForTimeout(1300);
      const paint = () => p.evaluate(() => {
        let glow = null, core = null, steel = null, light = null, parts = 0;
        __saber.hand.blade.traverse(o => { if (o.name === 'blade_glow') glow = o.material.uniforms.color.value.toArray(); if (o.name === 'blade_core') core = o.material.uniforms.hot.value.toArray(); });
        __saber.hand.hilt.traverse(o => { if (o.isMesh) parts++; if (o.name === 'knight_gun') steel = o.material.envMap.uuid; });
        __saber.hand.scene.traverse(o => { if (o.isPointLight) light = o.color.toArray(); });
        return { colour: __saber.colour, saved: localStorage.getItem('home.saber.colour'), on: document.querySelector('.sb-card .sw[aria-pressed="true"]')?.dataset.id || null, label: document.querySelector('.sb-card .lbl .value')?.textContent || null, glow, core, steel, light, parts };
      });
      const red = await paint();
      check('colours: seven swatches on the card, red picked to start, the bold hilt in the hand', (await CARD(p)).swatches === 7 && red.colour === 'red' && red.on === 'red' && red.label === 'Red' && red.parts >= 5, JSON.stringify(red));
      await p.click('.sb-card .sw[data-id="blue"]');
      await p.waitForTimeout(300);
      const blue = await paint(), bluish = c => c && c[2] > c[0] + 0.3;
      check('colours: blue turns the glow, the core, the light on the hilt and its reflections blue, and is kept', blue.colour === 'blue' && blue.saved === 'blue' && blue.on === 'blue' && blue.label === 'Blue' && bluish(blue.glow) && blue.core[2] > blue.core[0] && bluish(blue.light) && blue.steel !== red.steel, JSON.stringify(blue));
      await p.keyboard.press('KeyC');
      await p.waitForTimeout(300);
      const green = await paint();
      check('colours: C on the card goes on to the next colour', green.colour === 'green' && green.on === 'green' && green.glow[1] > green.glow[0], JSON.stringify(green));
      await p.focus('.sb-card .go');
      await p.keyboard.press('Enter');
      await p.waitForTimeout(500);
      await p.keyboard.press('KeyC');
      await p.waitForTimeout(300);
      const purple = await paint();
      check('colours: C while playing too', purple.colour === 'purple' && purple.saved === 'purple' && purple.glow[2] > purple.glow[1], JSON.stringify(purple));
      await p.evaluate(() => { __saber.hold(true); __saber.test('hit'); });
      await p.waitForTimeout(1600);
      const sparks = await p.evaluate(() => { let c = null; __loft.scene.traverse(o => { if (o.isPoints && o.geometry.attributes.position.count === 64) c = o.material.color.toArray(); }); return c; });
      check('colours: a block throws sparks in the blade\'s colour', sparks && sparks[2] > sparks[1], JSON.stringify(sparks));
      // A reload cuts off whatever the page was still fetching; only that is let go.
      const was = errs.length;
      await p.reload();
      await p.waitForFunction(() => window.__loft && window.__saber && __loft.renderer.info.render.calls > 0, null, { timeout: 120000 });
      await p.waitForTimeout(1200);
      errs.splice(was, Infinity, ...errs.slice(was).filter(e => !/ERR_ABORTED|NS_BINDING_ABORTED/.test(e)));
      await toStand(p);
      await p.waitForTimeout(500);
      await p.keyboard.press('KeyE');
      await p.waitForTimeout(1300);
      const again = await paint();
      check('colours: the pick is remembered on this device', again.colour === 'purple' && again.on === 'purple' && again.glow[2] > again.glow[1], JSON.stringify(again));
      check('colours: no page errors, console errors or failed requests', !errs.length, errs.slice(0, 5).join(' | '));
      await p.close();
    }

    // ---------- the phone ----------
    const ph = await open(b, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    const q = ph.p;
    await toStand(q);
    await q.waitForTimeout(500);
    await q.tap('#use');
    await q.waitForTimeout(1300);
    const phCard = await CARD(q);
    check('phone: Use takes the saber to its card, every button big enough for a thumb', (await q.evaluate(() => __loft.mode)) === 'saber' && phCard.card === 'start' && phCard.inView && phCard.wide && phCard.small >= 36, JSON.stringify(phCard));
    await q.tap('.sb-card .go');
    await q.waitForTimeout(500);
    check('phone: Start lights it', await q.evaluate(() => __saber.lit && !__saber.card));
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
      const parts = [...document.querySelectorAll('.sb-hud, .sb-bar button')], snd = document.getElementById('snd'), hud = r(document.querySelector('.sb-hud')), s = snd && r(snd);
      const apart = !s || s.width === 0 || hud.right <= s.left || hud.bottom <= s.top || hud.top >= s.bottom;
      return { all: parts.every(inView), wide: document.documentElement.scrollWidth <= innerWidth, n: parts.length, apart, hud: [hud.left, hud.top, hud.right, hud.bottom].map(Math.round), snd: s && [s.left, s.top, s.right, s.bottom].map(Math.round) };
    });
    check('phone: every control is on screen, nothing scrolls sideways, the score clear of the sound button', fit.all && fit.wide && fit.n === 3 && fit.apart, JSON.stringify(fit));
    await q.evaluate(() => __saber.test('hit'));
    await q.waitForTimeout(1600);
    check('phone: a bolt at the blade is blocked', (await q.evaluate(() => __saber.training.blocked)) >= 1);
    await q.screenshot({ path: `${OUT}/phone-lit.png` });
    await q.tap('.sb-bar button:not(.hot)');
    await q.waitForTimeout(400);
    check('phone: Put it back returns to walking', (await q.evaluate(() => __loft.mode)) === 'walk');
    check('phone: no page errors, console errors or failed requests', !ph.errs.length, ph.errs.slice(0, 5).join(' | '));
    await q.close();
  } finally {
    await b.close();
  }

  // ---------- the card in Chrome, Firefox and WebKit, desktop and phone ----------
  for (const [name, start] of [['chrome', () => launch(pw.chromium, { channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] })], ['firefox', () => launch(pw.firefox)], ['webkit', () => launch(pw.webkit)]]) {
    const br = await start();
    try {
      for (const phone of [false, true]) {
        const tag = `${name} ${phone ? 'phone' : 'desktop'}`;
        const opts = phone ? { viewport: { width: 390, height: 844 }, hasTouch: true, deviceScaleFactor: 2, ...(name === 'firefox' ? {} : { isMobile: true }) } : { viewport: { width: 1280, height: 800 } };
        const { p, errs } = await open(br, opts, 'low');
        await toStand(p);
        await p.waitForTimeout(500);
        // Firefox has no phone mode, so its narrow window gets no Use button: E takes the saber there.
        const take = async () => { if (phone && await p.isVisible('#use')) await p.tap('#use'); else await p.keyboard.press('KeyE'); await p.waitForTimeout(1200); };
        await take();
        const c0 = await CARD(p);
        check(`${tag}: the card shows first, whole on screen, with seven colours, three grades and their bests`, c0.card === 'start' && c0.inView && c0.wide && c0.swatches === 7 && c0.levels.length === 3 && c0.levels.every(t => /Best \d+/.test(t)) && c0.bar.length === 0 && (!phone || c0.small >= 36), JSON.stringify(c0));
        if (!phone) {
          await p.keyboard.press('Tab');
          const tabbed = await p.evaluate(() => document.activeElement?.className);
          await p.keyboard.press('Shift+Tab');
          const back = await p.evaluate(() => document.activeElement?.className);
          check(`${tag}: Start has the focus, Tab and Shift+Tab move between the card's buttons`, c0.focus === 'go' && tabbed === 'quit' && back === 'go', JSON.stringify([c0.focus, tabbed, back]));
        }
        // A best for the grade it is played at.
        if (phone) await p.tap('.sb-card .lv[data-id="master"]'); else await p.click('.sb-card .lv[data-id="master"]');
        if (phone) await p.tap('.sb-card .go'); else { await p.focus('.sb-card .go'); await p.keyboard.press('Enter'); }
        await p.waitForTimeout(600);
        const playing = await p.evaluate(() => ({ card: __saber.card, lit: __saber.lit, grade: __saber.grade, bar: [...document.querySelectorAll('.sb-bar:not(.off) > *')].map(b => (b.tagName === 'BUTTON' ? 'button:' : 'key:') + b.textContent) }));
        check(`${tag}: Start from the card: playing, lit, only the switch and the way out on screen${phone ? ', as buttons' : ' (and the color), as keys'}`, !playing.card && playing.lit && playing.grade === 'master' && playing.bar.join() === (phone ? 'button:Switch off,button:Put it back' : KEYS_LIT), JSON.stringify(playing));
        await p.evaluate(() => { __saber.hold(true); __saber.point(0.25, -0.15); });
        await p.waitForTimeout(400);
        await p.evaluate(() => __saber.test('hit'));
        await p.waitForTimeout(1700);
        const kept = await p.evaluate(() => localStorage.getItem('home.saber.best.master'));
        if (!phone) {
          await p.keyboard.press('Escape');
          await p.waitForTimeout(300);
          const c1 = await CARD(p);
          check(`${tag}: Esc pauses to the card, the grade's new best on it`, c1.card === 'pause' && c1.go === 'Resume' && c1.levels[2] === 'MasterBest 1' && kept === '1', JSON.stringify({ ...c1, kept }));
          await p.keyboard.press('Escape');
          await p.waitForTimeout(300);
          check(`${tag}: Esc twice puts it back`, (await p.evaluate(() => __loft.mode)) === 'walk');
          // Regression: Start pressed while my hand was still on its way up left the blade dark, on any slow machine.
          await p.waitForTimeout(900);
          await p.keyboard.press('KeyE');
          await p.evaluate(async () => { let go; while (!(go = document.querySelector('.sb-card .go'))) await new Promise(r => requestAnimationFrame(r)); go.click(); });
          const early = await p.evaluate(() => __saber.lit);
          await p.waitForFunction(() => __saber.lit, null, { timeout: 8000 }).catch(() => {});
          check(`${tag}: Start pressed at once lights it as the hand gets there`, !early && await p.evaluate(() => __saber.lit && !__saber.card), `lit at once ${early}`);
          await p.keyboard.press('Escape'); await p.waitForTimeout(300); await p.keyboard.press('Escape'); await p.waitForTimeout(300);
        } else {
          check(`${tag}: the grade's best is kept`, kept === '1', String(kept));
          await p.tap('.sb-bar button:not(.hot)');
          await p.waitForTimeout(300);
          check(`${tag}: Put it back from the bar`, (await p.evaluate(() => __loft.mode)) === 'walk');
        }
        await take();
        const c2 = await CARD(p);
        if (phone) await p.tap('.sb-card .quit'); else await p.click('.sb-card .quit');
        await p.waitForTimeout(300);
        check(`${tag}: taken again, the card remembers Master with its best, and Put it back on it quits`, c2.levels[2] === 'MasterBest 1' && (await p.evaluate(() => __loft.mode)) === 'walk', JSON.stringify(c2.levels));
        check(`${tag}: no page errors, console errors or failed requests`, !errs.length, errs.slice(0, 5).join(' | '));
        await p.close();
      }
    } finally {
      await br.close();
    }
  }
  console.log(fails ? `${fails} FAILED` : 'all PASS');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
