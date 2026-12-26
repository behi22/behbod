// His hands at the tea bar and at the piano: down onto the counter and the keys over their edge, lying on them while he
// sits, and off them again, never through them. His skin against the house's own shapes, 30 times a second, in millimetres.
const pw = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const { launch } = require('./quiet');
const URL = (process.env.LOFT_URL || 'http://127.0.0.1:8810') + '/?auto&matchday=off&q=low&time=12:30&weather=clear&feast=off', IN = 3, OFF = 4;
(async () => {
  const b = await launch(pw.chromium, { channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 500, height: 320 } }), errs = []; let fails = 0;
  p.on('pageerror', e => errs.push(e.message)); await p.goto(URL); await p.waitForFunction(() => window.__loft && __loft.renderer.info.render.calls > 0, null, { timeout: 120000 }); await p.waitForTimeout(1500);
  const check = (what, ok, say) => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}: ${say}`); };
  for (const id of ['stool', 'piano']) {
    const r = await p.evaluate(async id => {
      const THREE = await import('three'), L = __loft, R = L.me.root, V = THREE.Vector3, it = L.meta.interact.find(i => i.id === id), real = [performance.now, window.requestAnimationFrame], queue = []; let now = performance.now();
      performance.now = () => now; window.requestAnimationFrame = f => queue.push(f); await new Promise(q => setTimeout(q, 200));
      const step = async () => { now += 1000 / 30; for (const f of queue.splice(0)) f(now); await new Promise(q => setTimeout(q, 0)); }, wait = async n => { for (let i = 0; i < n; i++) await step(); };
      // The skin of each hand and finger: the points a bone of it holds by half or more.
      const skins = []; R.traverse(o => { if (!o.isSkinnedMesh || !/V3_body/.test(o.name + o.parent?.name)) return; const { skinIndex: I, skinWeight: W } = o.geometry.attributes; for (let i = 0; i < I.count; i++) for (let c = 0; c < 4; c++) if (W.getComponent(i, c) >= 0.5) { const m = o.skeleton.bones[I.getComponent(i, c)].name.match(/^(hand|thumb|index|middle|ring|pinky)_.*?([lr])$/); if (m) skins.push([o, i, `${m[1]}_${m[2]}`]); } });
      const v = new V(), film = [], shoot = () => { R.updateMatrixWorld(true); film.push(skins.map(([m, i]) => { v.fromBufferAttribute(m.geometry.attributes.position, i); m.applyBoneTransform(i, v); return m.localToWorld(v).toArray(); })); };
      const go = async n => { for (let i = 0; i < n; i++) { await step(); shoot(); } };
      L.pos.set(it.at[0], (it.at[2] || 0) + 0.05, -it.at[1]); await wait(10); L.act(id); await go(id === 'piano' ? 170 : 120); const sat = film.length - 1, back = new THREE.Matrix4().compose(R.getWorldPosition(new V()), R.getWorldQuaternion(new THREE.Quaternion()), new V(1, 1, 1)), mode = L.mode;
      // What is under his hands, from above: a height every 4 mm across and 5 mm ahead of him.
      const X = 0.3, DX = 0.004, DZ = 0.005, nx = 151, nz = 101, mine = new Set(), solid = []; R.traverse(o => mine.add(o)); L.scene.traverse(o => { if (o.isMesh && !o.isSkinnedMesh && o.visible && !mine.has(o) && ![].concat(o.material).some(m => m.transparent)) solid.push(o); });
      const near = solid.filter(o => { o.geometry.boundingBox || o.geometry.computeBoundingBox(); return new THREE.Box3().copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld).distanceToPoint(new V(0, 0.9, 0.3).applyMatrix4(back)) < 0.5; }), ray = new THREE.Raycaster(), floor = back.elements[13], tops = new Float64Array(nx * nz);
      for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) { ray.set(new V(x * DX - X, 1.25, z * DZ).applyMatrix4(back), new V(0, -1, 0)); tops[z * nx + x] = (ray.intersectObjects(near, false)[0]?.point.y ?? floor) - floor; }
      dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape' })); dispatchEvent(new KeyboardEvent('keyup', { code: 'Escape', key: 'Escape' })); await go(90); [performance.now, window.requestAnimationFrame] = real; for (const f of queue) requestAnimationFrame(f);
      back.invert(); const NEAR = 12; let deep = 0, at = ''; const over = {};
      film.forEach((points, f) => points.forEach((w, i) => {
        v.fromArray(w).applyMatrix4(back); if (!Number.isFinite(v.x)) { deep = Infinity; at = 'a hand is nowhere'; return; }
        const cx = Math.round((v.x + X) / DX), cz = Math.round(v.z / DZ); if (cx < 0 || cz < 0 || cx >= nx || cz >= nz) return; const top = tops[cz * nx + cx], y = v.y; if (top < 0.5) return;
        if (f === sat) over[skins[i][2]] = Math.min(over[skins[i][2]] ?? 99, 1000 * (y - top)); if (y >= top) return; let d = top - y;
        for (let z = -NEAR; z <= NEAR; z++) for (let x = -NEAR; x <= NEAR; x++) { const zz = cz + z, xx = cx + x; if (zz >= 0 && xx >= 0 && xx < nx && zz < nz && tops[zz * nx + xx] <= y) d = Math.min(d, Math.hypot(z * DZ, x * DX)); }
        if (1000 * d > deep) { deep = 1000 * d; at = `${skins[i][2]} ${f <= sat ? `${(f / 30).toFixed(2)} s after sitting down` : `${((f - sat) / 30).toFixed(2)} s after getting up`}`; } }));
      return { mode, deep, at, over, high: Math.max(...tops), points: skins.length };
    }, id);
    check(`${id}: he sits, with both his hands`, /sit|piano/.test(r.mode) && r.points > 1000, `${r.mode}, ${r.points} points of skin`);
    check(`${id}: his hands never go into it`, r.deep <= IN, `${r.deep.toFixed(1)} mm${r.at && `, ${r.at}`}`);
    const tips = Object.entries(r.over).filter(([n]) => /index|middle|ring|pinky/.test(n)), far = Math.max(...tips.map(([, d]) => d)); check(`${id}: every finger lies on it`, tips.length === 8 && far <= OFF, `${tips.length} fingers, ${far.toFixed(1)} mm over it at most`);
  }
  if (errs.length) { fails++; console.log('FAIL errors', errs.join(' | ')); } console.log(fails ? `${fails} FAILED` : 'ALL OK'); await b.close(); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
