// The wardrobe (the locker): every section and control on a laptop, its fit on a desktop and on phones, and the camera
// that comes round to my front while I dress (E at the wardrobe, reopened halfway, zoom or drag, the desk, a resize,
// seated, typing a colour code).
//   LOFT_URL=http://127.0.0.1:8816 node test/wardrobe.js        (BROWSER=firefox or webkit for the others)
const pw = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const BASE = process.env.LOFT_URL || 'http://127.0.0.1:8810';
const b2t = (x, y, z) => ({ x, y: z, z: -y });
let fails = 0;
const check = (name, ok, detail = '') => { if (!ok) fails++; console.log(`${name}${detail ? ' ' + detail : ''} ${ok ? 'PASS' : 'FAIL'}`); };
async function open(b, opts, q = '') {
  if ((process.env.BROWSER || '') === 'firefox') delete opts.isMobile;
  const ctx = await b.newContext(opts), p = await ctx.newPage(), errs = [];
  p.on('pageerror', e => errs.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/favicon|youtube|google|open-meteo|ytimg/.test(m.text() + (m.location()?.url || '')) && !/compute-pressure/.test(m.text())) errs.push(m.text().slice(0, 200)); });
  await p.goto(`${BASE}/?auto&mosaic${q}`);
  await p.waitForFunction(() => window.__loft && __loft.renderer.info.render.calls > 0, null, { timeout: 120000 });
  await p.waitForTimeout(1200);
  return { ctx, p, errs };
}
const tab = (p, name) => p.click(`.wd-tab:has-text("${name}")`);
const look = p => p.evaluate(() => JSON.parse(JSON.stringify(__loft.me.look)));
const box = p => p.evaluate(() => { const r = document.querySelector('.wd').getBoundingClientRect(), b = document.querySelector('.wd-body'); return { x: r.x, y: r.y, w: r.width, h: r.height, right: innerWidth - r.right, bottom: innerHeight - r.bottom, vw: innerWidth, vh: innerHeight, scroll: b.scrollHeight - b.clientHeight, over: document.documentElement.scrollWidth - innerWidth }; });


(async () => {
  const which = process.env.BROWSER || 'chromium';
  const b = await pw[which].launch(which === 'chromium' ? { args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] } : {});
  // Laptop: every control.
  {
    const { ctx, p, errs } = await open(b, { viewport: { width: 1366, height: 768 } });
    await p.keyboard.press('KeyO'); await p.waitForTimeout(300);
    let bx = await box(p);
    check('laptop: the locker opens below the corner chips, inside the screen', bx.y >= 60 && bx.bottom >= 10 && bx.right >= 10 && bx.over <= 0, JSON.stringify(bx));
    for (const t of ['Look', 'Colors', 'Gear', 'Earned']) {
      await tab(p, t); await p.waitForTimeout(150);
      const s = await box(p);
      console.log(`  ${t}: panel ${Math.round(s.w)}x${Math.round(s.h)}, body scrolls by ${s.scroll}px`);
    }
    await tab(p, 'Look');
    await p.click('.wd-card[aria-label="TV"]'); await p.waitForTimeout(100);
    check('a head card puts that head on', (await look(p)).head === 'tv');
    await p.click('.wd-seg button:has-text("Down")'); await p.waitForTimeout(100);
    check('hood down', (await look(p)).hood === false);
    await p.click('.wd-card[aria-label="Hood"]');
    await tab(p, 'Colors');
    await p.click('.wd-part:has-text("Cargos")');
    await p.click('.wd-sw[aria-label="Sand"]'); await p.waitForTimeout(100);
    check('a quick pick colours the chosen part', (await look(p)).colours.pants === '#c8b48a', (await look(p)).colours.pants);
    const label = await p.textContent('.wd-lbl span');
    check('the line above the picks names the part and colour', /Cargos: Sand/.test(label), label);
    await p.click('.wd-part:has-text("Hoodie")');
    const pad = await p.$('.wd-pad'), r = await pad.boundingBox();
    await p.mouse.move(r.x + r.width * 0.2, r.y + r.height * 0.8); await p.mouse.down();
    await p.mouse.move(r.x + r.width * 0.8, r.y + r.height * 0.2, { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(150);
    const dragged = (await look(p)).colours.hoodie;
    check('dragging the shade square colours the hoodie as you drag', /^#[0-9a-f]{6}$/.test(dragged) && dragged !== '#1f2a44', dragged);
    await p.fill('.wd-hue', '120'); await p.dispatchEvent('.wd-hue', 'change'); await p.waitForTimeout(150);
    const green = (await look(p)).colours.hoodie;
    const [R, G, B] = [1, 3, 5].map(i => parseInt(green.slice(i, i + 2), 16));
    check('the hue strip turns it green', G > R + 40 && G > B + 40, green);
    await p.fill('.wd-hex input', 'ff6b81'); await p.press('.wd-hex input', 'Enter'); await p.waitForTimeout(150);
    check('a typed code is used', (await look(p)).colours.hoodie === '#ff6b81');
    await p.fill('.wd-hex input', 'zz'); await p.waitForTimeout(50);
    check('a bad code is marked and not used', (await p.$eval('.wd-hex', n => n.classList.contains('bad'))) && (await look(p)).colours.hoodie === '#ff6b81');
    await p.press('.wd-hex input', 'Tab');
    const rec = await p.$$eval('.wd-recent .wd-sw', ns => ns.length);
    check('custom colours are kept under Recent', rec >= 2, `${rec}`);
    await p.click('.wd-link'); await p.waitForTimeout(100);
    check('back to the default', (await look(p)).colours.hoodie === '#1f2a44');
    check('gold is locked without the stars', await p.$eval('.wd-gold', n => n.disabled));
    await tab(p, 'Gear');
    await p.click('.wd-tog[aria-label="Wear the watch"]'); await p.waitForTimeout(100);
    check('the gear switch puts the watch on', (await look(p)).acc.includes('watch'));
    await p.click('.wd-colbtn[aria-label="Watch color"]'); await p.waitForTimeout(100);
    check('its colour square opens Colours on the watch', await p.$eval('.wd-part[aria-pressed="true"]', n => /Watch/.test(n.textContent)) && !(await p.$eval('section:nth-of-type(2)', n => n.hidden)));
    await tab(p, 'Earned');
    const locked = await p.$$eval('.wd-item.locked', ns => ns.length);
    check('earned: mosaic open (here by ?mosaic), the other three locked with how to get them', locked === 3, `${locked} locked`);
    await p.evaluate(() => { __loft.progress.unlocked = () => ['kit', 'gold', 'visor', 'vault']; __loft.wardrobe.render(); });
    await p.click('.wd-item:has-text("Red visor") .wd-btn'); await p.waitForTimeout(100);
    const lv = await look(p);
    check('Wear on the red visor puts on the visor head, red', lv.visor === 'red' && lv.head === 'visor', JSON.stringify({ head: lv.head, visor: lv.visor }));
    const said = () => p.$$eval('.wd-item:not(.locked)', rows => rows.map(r => `${r.querySelector('b').textContent}:${r.querySelector('.wd-btn')?.textContent}`));
    await p.click('.wd-item:has-text("Mosaic head") .wd-btn'); await p.waitForTimeout(100);
    const swapped = await said();
    check('then Wear on the mosaic: only the mosaic says Take off, the red visor says Wear again', swapped.filter(x => x.endsWith(':Take off')).join() === 'Mosaic head:Take off' && swapped.includes('Red visor:Wear'), swapped.join(' | '));
    await p.click('.wd-item:has-text("Red visor") .wd-btn'); await p.waitForTimeout(100);
    const back = await said(), lv2 = await look(p);
    check('and Wear on the red visor again: the visor head on, only it says Take off', lv2.head === 'visor' && lv2.visor === 'red' && back.filter(x => x.endsWith(':Take off')).join() === 'Red visor:Take off', back.join(' | '));
    await tab(p, 'Colors');
    check('earned, gold opens', !(await p.$eval('.wd-gold', n => n.disabled)));
    await p.keyboard.press('Escape'); await p.waitForTimeout(100);
    check('Esc closes it', !(await p.$('.wd')));
    check('laptop: no page errors', errs.length === 0, errs.join(' | '));
    await ctx.close();
  }
  // Desktop and phones: size and fit only.
  for (const [name, opts] of [
    ['desktop', { viewport: { width: 1920, height: 1080 } }],
    ['phone', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }],
    ['phone-side', { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }],
  ]) {
    const { ctx, p, errs } = await open(b, opts);
    await p.evaluate(() => __loft.wardrobe.show()); await p.waitForTimeout(2000);
    const bx = await box(p);
    check(`${name}: the locker fits the screen, nothing scrolls sideways`, bx.x >= 0 && bx.y >= 0 && bx.right >= -0.5 && bx.bottom >= -0.5 && bx.over <= 0, JSON.stringify(bx));
    {
      const seen = await p.evaluate(async () => {
        const THREE = await import('three');
        const r = document.querySelector('.wd').getBoundingClientRect(), head = __loft.me.bones.Head.getWorldPosition(new THREE.Vector3()), feet = __loft.me.root.getWorldPosition(new THREE.Vector3());
        const at = v => { const q = v.clone().project(__loft.camera); return [(q.x + 1) / 2 * innerWidth, (1 - q.y) / 2 * innerHeight]; };
        const toCam = __loft.camera.position.clone().sub(feet).setY(0).normalize(), f = __loft.facing;
        return { panel: [Math.round(r.left), Math.round(r.top)], head: at(head).map(Math.round), feet: at(feet).map(Math.round), front: +(toCam.x * Math.sin(f) + toCam.z * Math.cos(f)).toFixed(2) };
      });
      const below = seen.panel[0] < 1;
      check(`${name}: dressing, the camera faces my front and I stand clear of the locker, head to feet`, seen.front > 0.7 && seen.head[1] > 20 && (below ? seen.feet[1] < seen.panel[1] : Math.max(seen.head[0], seen.feet[0]) < seen.panel[0]), JSON.stringify(seen));
    }
    if (name === 'phone') {
      const seen = await p.evaluate(async () => {
        const THREE = await import('three');
        const top = document.querySelector('.wd').getBoundingClientRect().top, head = __loft.me.bones.Head.getWorldPosition(new THREE.Vector3()), feet = __loft.me.root.getWorldPosition(new THREE.Vector3());
        const y = v => (1 - v.project(__loft.camera).y) / 2 * innerHeight;
        return { top: Math.round(top), head: Math.round(y(head)), feet: Math.round(y(feet)), view: !!__loft.camera.view?.enabled };
      });
      check('phone: I stay in sight above the open locker, head and feet', seen.view && seen.head > 40 && seen.feet < seen.top, JSON.stringify(seen));
      await p.evaluate(() => __loft.wardrobe.hide()); await p.waitForTimeout(100);
      check('phone: closing the locker puts the picture back', !(await p.evaluate(() => !!__loft.camera.view?.enabled)));
      await p.evaluate(() => __loft.wardrobe.show()); await p.waitForTimeout(200);
    }
    const small = await p.$$eval('.wd button, .wd input', ns => ns.filter(n => { const r = n.getBoundingClientRect(); return r.width && (r.height < 24 || r.width < 24); }).map(n => n.className || n.tagName));
    if (name.startsWith('phone')) check(`${name}: every control at least 24 px`, small.length === 0, small.slice(0, 6).join(' '));
    for (const t of ['Look', 'Colors', 'Gear', 'Earned']) {
      await tab(p, t); await p.waitForTimeout(150);
    }
    check(`${name}: no page errors`, errs.length === 0, errs.join(' | '));
    await ctx.close();
  }
  {
    const ctx = await b.newContext({ viewport: { width: 1366, height: 768 } }), p = await ctx.newPage(), errs = [];
    p.on('pageerror', e => errs.push(e.message));
    p.on('console', m => { if (m.type() === 'error' && !/favicon|youtube|google|open-meteo|ytimg|compute-pressure/.test(m.text() + (m.location()?.url || ''))) errs.push(m.text().slice(0, 200)); });
    await p.goto(`${BASE}/?auto&mosaic`);
    await p.waitForFunction(() => window.__loft && __loft.renderer.info.render.calls > 0, null, { timeout: 120000 });
    await p.waitForTimeout(1500);
    const cam = () => p.evaluate(async () => {
      const THREE = await import('three');
      const L = __loft, feet = L.me.root.getWorldPosition(new THREE.Vector3()), head = L.me.bones.Head.getWorldPosition(new THREE.Vector3());
      const at = v => { const q = v.clone().project(L.camera); return [Math.round((q.x + 1) / 2 * innerWidth), Math.round((1 - q.y) / 2 * innerHeight)]; };
      const d = L.camera.position.clone().sub(feet), flat = d.clone().setY(0).normalize();
      return { yaw: +Math.atan2(d.x, d.z).toFixed(3), dist: +d.length().toFixed(2), front: +(flat.x * Math.sin(L.facing) + flat.z * Math.cos(L.facing)).toFixed(2), head: at(head), feet: at(feet), view: L.camera.view?.enabled ? [Math.round(L.camera.view.offsetX), Math.round(L.camera.view.offsetY)] : null, mode: L.mode, open: L.wardrobe.open };
    });
    const near = (a, b2, t) => Math.abs(Math.atan2(Math.sin(a - b2), Math.cos(a - b2))) < t;
    // Where the camera rests once it has stopped easing: a slow browser can still be on its way after the usual wait.
    const settled = async () => { let a = await cam(); for (let t = 0; t < 4000; t += 300) { await p.waitForTimeout(300); const b2 = await cam(); if (Math.abs(b2.yaw - a.yaw) < 0.005 && Math.abs(b2.dist - a.dist) < 0.02) return b2; a = b2; } return a; };
    const stand = async (x, y, z) => { await p.evaluate(q => { __loft.pos.set(q.x, q.y + 0.05, q.z); }, b2t(x, y, z)); await p.waitForTimeout(1500); };

    // 1. E at the wardrobe itself: I face its doors, so the camera comes round between me and it.
    await stand(6.8, 1.0, 3);
    await p.evaluate(() => { __loft.yaw = Math.PI; });
    await p.waitForTimeout(1200);
    const before1 = await settled();
    await p.evaluate(() => __loft.act('wardrobe')); await p.waitForTimeout(2200);
    const at1 = await cam();
    check('E at the wardrobe: it opens, the camera comes to my front, head and feet in the picture left of the locker', at1.open && at1.front > 0.6 && at1.head[1] > 10 && at1.feet[1] < 760 && at1.feet[0] < 892, JSON.stringify(at1));
    await p.keyboard.press('Escape'); await p.waitForTimeout(2200);
    const back1 = await settled();
    check('closing it eases the camera back where it was, the picture unshifted', !back1.open && back1.view === null && near(back1.yaw, before1.yaw, 0.08) && Math.abs(back1.dist - before1.dist) < 0.25, JSON.stringify({ before: before1, back: back1 }));

    // 2. Opened again while it is easing back: closing still returns to the first pose, not the halfway one.
    await stand(7.4, 1.0, 3);
    await p.evaluate(() => { __loft.yaw = 2.2; }); await p.waitForTimeout(1200);
    const before2 = await settled();
    await p.keyboard.press('KeyO'); await p.waitForTimeout(1800);
    await p.keyboard.press('KeyO'); await p.waitForTimeout(250);
    await p.keyboard.press('KeyO'); await p.waitForTimeout(1500);
    await p.keyboard.press('KeyO'); await p.waitForTimeout(2500);
    const back2 = await settled();
    check('open, close, open again halfway back, close: the camera ends where it started', near(back2.yaw, before2.yaw, 0.08) && Math.abs(back2.dist - before2.dist) < 0.25, JSON.stringify({ before: before2, back: back2 }));

    // 3. Zooming or dragging while dressing hands the camera back to me at once.
    await p.keyboard.press('KeyO'); await p.waitForTimeout(400);
    await p.mouse.move(300, 400);
    for (let i = 0; i < 6; i++) await p.mouse.wheel(0, 120);
    await p.waitForTimeout(1200);
    const z1 = await cam(); await p.waitForTimeout(800); const z2 = await cam();
    check('a scroll to zoom while dressing stops the camera turn where I left it', Math.abs(z2.dist - z1.dist) < 0.05 && near(z1.yaw, z2.yaw, 0.02), JSON.stringify({ z1, z2 }));
    await p.mouse.move(300, 400); await p.mouse.down(); await p.mouse.move(420, 400, { steps: 6 }); await p.mouse.up();
    await p.keyboard.press('KeyO'); await p.waitForTimeout(1500);
    const d1 = await cam(); await p.waitForTimeout(800); const d2 = await cam();
    check('closed after I moved it myself: the camera stays where I put it', near(d1.yaw, d2.yaw, 0.02) && d2.view === null, JSON.stringify({ d1, d2 }));

    // 4. Open, then something else takes the screen (the desk): no error, no shift left, no yank when I am back.
    await p.keyboard.press('KeyO'); await p.waitForTimeout(600);
    await p.evaluate(() => __loft.useDesk()); await p.waitForTimeout(1500);
    const desk = await cam();
    check('the desk closes the locker and the picture is no longer shifted', !desk.open && desk.view === null && desk.mode === 'desk', JSON.stringify(desk));
    const inDesk = await p.evaluate(() => __loft.dressing);
    await p.evaluate(() => __loft.leaveDesk()); await p.waitForTimeout(300);
    const after = await p.evaluate(() => __loft.dressing);
    check('the desk drops the dressing turn, so nothing pulls the camera round when I am back', inDesk === null && after === null, JSON.stringify({ inDesk, after }));

    // 5. Resizing while open: the picture is shifted for the new size; turned to a phone, the shift goes up instead.
    await stand(7.4, 1.0, 3);
    await p.keyboard.press('KeyO'); await p.waitForTimeout(1500);
    await p.setViewportSize({ width: 1100, height: 700 }); await p.waitForTimeout(500);
    const r1 = await p.evaluate(() => { const r = document.querySelector('.wd').getBoundingClientRect(); return { want: Math.round((innerWidth - r.left) / 2), got: Math.round(__loft.camera.view.offsetX), full: __loft.camera.view.fullWidth, w: innerWidth }; });
    check('resized: the shift follows the new size', r1.want === r1.got && r1.full === r1.w, JSON.stringify(r1));
    await p.setViewportSize({ width: 390, height: 760 }); await p.waitForTimeout(600);
    const r2 = await p.evaluate(() => { const r = document.querySelector('.wd').getBoundingClientRect(); return { x: Math.round(__loft.camera.view.offsetX), y: Math.round(__loft.camera.view.offsetY), sheet: Math.round(r.height), top: Math.round(r.top) }; });
    check('narrowed to a phone while open: the locker is a bottom sheet and the picture slides up', r2.x === 0 && r2.y > r2.sheet / 2 && r2.top > 200, JSON.stringify(r2));
    await p.setViewportSize({ width: 1366, height: 768 }); await p.waitForTimeout(400);
    await p.keyboard.press('KeyO'); await p.waitForTimeout(300);

    // 6. Seated: the camera comes round to my front on the seat and back when it closes.
    const seat = await p.evaluate(() => { const s = __loft.meta.interact.find(i => /sofa|couch|seat|chair/i.test(i.id) && !/desk|piano/i.test(i.id)); return s?.id; });
    if (seat) {
      await p.evaluate(id => __loft.act(id), seat); await p.waitForTimeout(2500);
      const sb = await cam();
      await p.keyboard.press('KeyO'); await p.waitForTimeout(2200);
      const so = await cam();
      check(`seated (${seat}): the camera comes to my front`, so.mode === 'sit' && so.front > 0.6, JSON.stringify(so));
      await p.evaluate(() => __loft.wardrobe.hide()); await p.waitForTimeout(2200);
      const sc = await cam();
      check('seated: back where it was after', near(sc.yaw, sb.yaw, 0.1), JSON.stringify({ sb, sc }));
    } else check('a seat to test with', false, 'none found');

    // 7. The colour code field: Escape leaves the field, the next Escape closes the locker; typing never walks me.
    await p.evaluate(() => __loft.stand?.()); await p.waitForTimeout(1500);
    await p.keyboard.press('KeyO'); await p.waitForTimeout(300);
    await p.click('.wd-tab:has-text("Colors")');
    const pos0 = await p.evaluate(() => __loft.pos.toArray());
    await p.click('.wd-hex input'); await p.keyboard.type('dddddd'); await p.waitForTimeout(400);
    const pos1 = await p.evaluate(() => __loft.pos.toArray());
    check('typing a code (D is a walk key) does not walk me', Math.hypot(pos1[0] - pos0[0], pos1[2] - pos0[2]) < 0.02, JSON.stringify({ pos0, pos1 }));
    await p.keyboard.press('Escape'); await p.waitForTimeout(100);
    const still = await p.evaluate(() => __loft.wardrobe.open && document.activeElement?.tagName !== 'INPUT');
    await p.keyboard.press('Escape'); await p.waitForTimeout(100);
    check('Escape leaves the field first, then closes the locker', still && !(await p.evaluate(() => __loft.wardrobe.open)));

    check('no page errors', errs.length === 0, errs.join(' | '));
  await ctx.close();
  }
  // Gold, once yours, is readied when the wardrobe opens: the first gold worn builds no shader mid-frame (it froze the
  // page for a quarter to half a second).
  {
    const ctx = await b.newContext({ viewport: { width: 1366, height: 768 } });
    await ctx.addInitScript(() => { try { localStorage.setItem('loft.progress', JSON.stringify({ best: { range: 50 } })); } catch (e) { /* blocked storage */ } });
    const p = await ctx.newPage(), errs = [];
    p.on('pageerror', e => errs.push(e.message));
    await p.goto(`${BASE}/?auto`);
    await p.waitForFunction(() => window.__loft && __loft.renderer.info.render.calls > 0, null, { timeout: 120000 });
    await p.waitForTimeout(1500);
    // The hands at the desk made first, my watch on them in steel, as on a visit that passed the desk before the gold.
    await p.evaluate(async () => { __loft.me.setLook({ acc: ['watch'] }); await __deskHands.ready(); });
    await p.waitForTimeout(1500);
    await p.keyboard.press('KeyO'); await p.waitForTimeout(2500);
    const g = await p.evaluate(async () => {
      const r = __loft.renderer, before = r.info.programs.length;
      __loft.me.setLook({ colours: { shoes: 'gold', watch: 'gold' } });
      await new Promise(res => requestAnimationFrame(() => requestAnimationFrame(res)));
      return { shoes: __loft.me.look.colours.shoes, built: r.info.programs.slice(before).map(q => q.name) };
    });
    check('gold, once yours, is readied when the wardrobe opens: the first gold worn builds no shader mid-frame', g.shoes === 'gold' && g.built.length === 0, JSON.stringify(g));
    await p.keyboard.press('Escape'); await p.waitForTimeout(1200);
    const sat = await p.evaluate(async () => {
      const r = __loft.renderer, before = r.info.programs.length, t0 = performance.now();
      __loft.useDesk();
      while (!(__loft.mode === 'desk' && __deskHands.group.visible) && performance.now() - t0 < 8000) await new Promise(res => setTimeout(res, 100));
      await new Promise(res => setTimeout(res, 1500));
      // Only the hands' own shaders count: a first sit builds one more for the desk itself (step 8's freeze pass).
      const fresh = new Set(r.info.programs.slice(before)), mine = [];
      __deskHands.group.traverse(o => { if (o.isMesh) for (const m of [].concat(o.material)) { const q = r.properties.get(m).currentProgram; if (q && fresh.has(q)) mine.push(m.name); } });
      return { mode: __loft.mode, shown: __deskHands.group.visible, built: mine, others: [...fresh].filter(q => !mine.includes(q.name)).map(q => q.name) };
    });
    check('and at the desk my gold watch on the hands builds no shader either', sat.mode === 'desk' && sat.shown && sat.built.length === 0, JSON.stringify(sat));
    check('gold: no page errors', errs.length === 0, errs.join(' | '));
    await ctx.close();
  }
  console.log(fails ? `${fails} checks failed` : 'all checks passed');
  await b.close();
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
