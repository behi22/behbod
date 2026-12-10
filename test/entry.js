// The entry in a real Chrome: each thing by the door answers on its own, the umbrella hangs by the door only on rainy
// days and takes the lamps like the room, the mailbox's plate is painted, the guestbook faces the hall, the GitHub
// frame is gone, the fish tank's fish swim inside the water with only a few bubbles, and the about board's page has
// my photo taped into its rail, fetched only when the page opens, clear of everything on a computer and a phone, and
// earns its achievement the first time it opens, its card told once the page closes. A window too short for the
// rail (a phone held sideways) gets the phone's top bar.
//   LOFT_URL=http://127.0.0.1:8819 node test/entry.js [outdir]
const fs = require('fs'), path = require('path');
const pw = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const { launch } = require('./quiet');
const BASE = process.env.LOFT_URL || 'http://127.0.0.1:8810';
const OUT = process.argv[2] || 'test-output/entry';
fs.mkdirSync(OUT, { recursive: true });
const WORLD = require('../web/assets/world.json');
const b2t = (x, y, z) => ({ x, y: z, z: -y });
let fails = 0;
const check = (name, ok, detail = '') => { if (!ok) fails++; console.log(`${name}${detail ? ': ' + detail : ''} ${ok ? 'PASS' : 'FAIL'}`); };
const OUTSIDE = /youtube|google|gstatic|ytimg|ggpht|doubleclick|open-meteo/;

function watch(p, errs) {
  p.on('pageerror', e => errs.push(e.message));
  p.on('response', r => { if (r.status() >= 400 && !OUTSIDE.test(r.url())) errs.push(`http ${r.status()} ${r.url().slice(0, 140)}`); });
  p.on('requestfailed', r => { if (!OUTSIDE.test(r.url()) && !/run\.mp3|\.mp4/.test(r.url())) errs.push(`failed ${r.url().slice(0, 140)}`); });
  p.on('console', m => {
    if (m.type() === 'error' && !/favicon/.test(m.text()) && !OUTSIDE.test(m.location()?.url || '')) errs.push(m.text().slice(0, 200));
    if (m.type() === 'warning' && /\[(loft|range)\]/.test(m.text())) errs.push(m.text().slice(0, 200));
  });
}
async function open(b, query) {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } }), p = await ctx.newPage(), errs = [];
  watch(p, errs);
  await p.goto(`${BASE}/?auto&q=high${query}`);
  await p.waitForFunction(() => window.__loft && window.__umbrella && window.__loft.renderer.info.render.calls > 0, null, { timeout: 120000 });
  await p.waitForTimeout(800);
  return { ctx, p, errs };
}
// The about page's rail: where the photo, its tapes and my name sit (screen pixels), what overlaps them, and whether
// the rail fits. FACE is my head in the photo, as parts of its width and height.
const FACE = [0.18, 0.17, 0.67, 0.66];
const railOf = p => p.evaluate(FACE => {
  const R = e => { const q = e?.getBoundingClientRect(); return q && q.width ? [q.left, q.top, q.right, q.bottom] : null; };
  const over = (a, o) => Math.min(a[2], o[2]) - Math.max(a[0], o[0]) > 0.5 && Math.min(a[3], o[3]) - Math.max(a[1], o[1]) > 0.5;
  const $ = s => document.querySelector(s), img = $('.ab-photo img'), rail = $('.ab-rail'), cs = getComputedStyle(rail);
  const fig = $('.ab-photo'), photo = R(fig), tapes = [...document.querySelectorAll('.ab-photo i')].map(R).filter(Boolean), pic = R(img);
  const others = [...document.querySelectorAll('.ab-me b, .ab-me span, .ab-nav a, .ab-foot a, .pn-box > h2 button, .ab-read')].filter(e => R(e));
  const hits = [];
  for (const a of photo ? [photo, ...tapes] : []) for (const e of others) if (over(a, R(e))) hits.push(e.className || e.tagName);
  const face = pic && [pic[0] + FACE[0] * (pic[2] - pic[0]), pic[1] + FACE[1] * (pic[3] - pic[1]), pic[0] + FACE[2] * (pic[2] - pic[0]), pic[1] + FACE[3] * (pic[3] - pic[1])];
  const r = R(rail), low = Math.max(...[...rail.children].map(R).filter(Boolean).map(q => q[3]));
  return {
    shown: !!photo && img.complete && img.naturalWidth === 300 && /\/assets\/behbod\.webp$/.test(img.currentSrc) && img.alt.length > 20 && img.offsetWidth === img.offsetHeight && getComputedStyle(img).transform === 'none',
    photo, tapes, name: R($('.ab-me b')), me: R($('.ab-me')), rail: r, box: R($('.pn-about .pn-box')), close: R($('.pn-box > h2 button')), hits,
    // Where the print sits across the rail (its own box, not the tilt): from my name's left edge, and from the middle.
    left: fig.offsetLeft - $('.ab-me').offsetLeft, middle: fig.offsetLeft + fig.offsetWidth / 2 - ($('.ab-id').offsetLeft + $('.ab-id').offsetWidth / 2),
    bar: getComputedStyle($('.ab-nav')).display === 'flex' && Math.abs(r[2] - r[0] - innerWidth) < 1, read: R($('.ab-read'))?.[3] - R($('.ab-read'))?.[1],
    onFace: !!face && tapes.some(t => over(t, face)),
    fits: rail.scrollHeight <= rail.clientHeight + 1 && low <= r[3] - parseFloat(cs.paddingBottom) + 1,
    flat: document.documentElement.scrollWidth <= innerWidth && rail.scrollWidth <= rail.clientWidth,
  };
}, FACE);
const r1 = q => q && q.map(v => Math.round(v));
// The umbrella's outline in Blender axes, or null when there is none.
const umbrellaBox = p => p.evaluate(async () => {
  const THREE = await import('three'), g = __umbrella.group;
  if (!g) return null;
  const b = new THREE.Box3().setFromObject(g.children[0]);
  return { min: [b.min.x, -b.max.z, b.min.y], max: [b.max.x, -b.min.z, b.max.y], named: !!__loft.scene.getObjectByName('umbrella'), adopted: g.children[0].material.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile };
});

(async () => {
  const b = await launch(pw.chromium, { channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
  try {
    // ---------- a rainy day: the umbrella by the door ----------
    {
      const { ctx, p, errs } = await open(b, '&weather=rain');
      await p.waitForFunction(() => window.__umbrella.group, null, { timeout: 15000 }).catch(() => {});
      const u = await umbrellaBox(p);
      check('on a rainy day the umbrella is out', !!u && u.named, JSON.stringify(u));
      if (u) {
        const bench = WORLD.colliders.find(c => c.name === 'shoe_bench'), door = WORLD.colliders.find(c => c.name === 'front_door');
        check('it hangs off the wall and well above the floor', u.min[1] > 0.002 && u.min[2] > 0.2, `${u.min[1].toFixed(4)} ${u.min[2].toFixed(3)}`);
        check('it hangs clear of the shoe bench and the door\'s casing', u.min[0] - bench.max[0] > 0.08 && door.min[0] - 0.07 - u.max[0] > 0.08, `${u.min[0].toFixed(3)} ${u.max[0].toFixed(3)}`);
        const hook = WORLD.walls.find(w => w.name === 'umbrella_hook');
        check('its crook is up at the hook', u.max[2] > hook.z[0] && u.max[2] < hook.z[1] + 0.02, `${u.max[2].toFixed(3)} vs ${hook.z}`);
        check('the light switch dims it like the room', u.adopted);
      }
      await p.evaluate(v => { __loft.pos.set(v.x, v.y + 0.05, v.z); __loft.yaw = Math.PI - 0.5; }, b2t(2.3, 1.4, 0));
      await p.waitForTimeout(900);
      await p.screenshot({ path: path.join(OUT, 'umbrella.png') });
      check('a rainy day: no error', errs.length === 0, errs.slice(0, 3).join(' | '));
      await ctx.close();
    }
    // ---------- any other day: none ----------
    for (const w of ['clear', 'snow']) {
      const { ctx, p, errs } = await open(b, `&weather=${w}`);
      await p.waitForTimeout(2500);
      const u = await umbrellaBox(p), named = await p.evaluate(() => !!__loft.scene.getObjectByName('umbrella'));
      check(`on a ${w} day there is no umbrella`, u === null && !named);
      check(`a ${w} day: no error`, errs.length === 0, errs.slice(0, 3).join(' | '));
      await ctx.close();
    }
    // ---------- the things by the door ----------
    {
      const { ctx, p, errs } = await open(b, '&weather=clear');
      const scene = await p.evaluate(() => {
        const s = __loft.scene, m = s.getObjectByName('screen_mailbox'), g = s.getObjectByName('screen_guestbook');
        const n = g.geometry.attributes.normal;
        return { qr: !!s.getObjectByName('screen_qr'), plate: !!(m && m.material.map), page: n ? [n.getX(0), n.getY(0), n.getZ(0)] : null };
      });
      // The coats hang over their hooks: from where a visitor stands, a line to each hook's tip meets the coat first.
      const hidden = await p.evaluate(async () => {
        const THREE = await import('three'), r = new THREE.Raycaster(), B = (x, y, z) => new THREE.Vector3(x, z, -y), out = [];
        const solid = [];
        __loft.scene.traverse(o => { if (o.isMesh && o.visible && /_baked$/.test(o.name)) solid.push(o); });
        for (const hx of [0.5, 1.1]) for (const [ex, ey, ez] of [[hx, 1.6, 1.6], [Math.max(hx - 0.5, 0.15), 1.4, 1.5], [hx + 0.5, 1.4, 1.7], [hx, 2.2, 1.2]]) {
          const tip = B(hx, 0.11, 1.785), eye = B(ex, ey, ez);
          r.set(eye, tip.clone().sub(eye).normalize());
          r.far = eye.distanceTo(tip) + 0.02;
          out.push(r.intersectObjects(solid, false)[0]?.object.name || 'nothing');
        }
        return out;
      });
      check('no hook shows through a coat', hidden.every(n => n === 'entry_soft_baked'), hidden.join(' '));
      check('the GitHub frame is gone', !scene.qr);
      check('the mailbox\'s plate is painted', scene.plate);
      check('the guestbook\'s page faces the hall (east)', scene.page && scene.page[0] > 0.2, JSON.stringify(scene.page));
      const L = await p.evaluate(() => (window.__lights ? window.__lights.spots[0] : null));
      const spots = ['mailbox', 'about', 'resume', 'guestbook'].map(id => WORLD.interact.find(i => i.id === id)).concat(L ? [L] : []);
      for (const s of spots) {
        let near = null;
        for (let k = 0; k < 3 && near !== s.id; k++) {
          await p.evaluate(v => {
            for (const c of ['pishi', 'jessi', 'bh22']) { const a = __loft.creatures[c]; if (a && a.pos.distanceTo(new a.pos.constructor(v.x, a.pos.y, v.z)) < 1.6) a.pos.set(16, a.pos.y, -9); }
            __loft.pos.set(v.x, v.y + 0.05, v.z);
          }, b2t(...s.at));
          await p.waitForTimeout(500);
          near = await p.evaluate(() => __loft.near);
        }
        check(`standing at the ${s.id}'s spot, E offers it`, near === s.id, String(near));
      }
      // ---------- the fish tank ----------
      await p.evaluate(v => { __loft.pos.set(v.x, v.y + 0.05, v.z); __loft.yaw = 0; }, b2t(3.6, 3.2, 0));
      await p.waitForTimeout(1500);
      const tank = n => p.evaluate(async () => {
        const THREE = await import('three'), A = __aquarium, out = [];
        for (const f of A.fish) { const b = new THREE.Box3().setFromObject(f.g); out.push([b.min.x, -b.max.z, b.min.y, b.max.x, -b.min.z, b.max.y]); }
        const m = new THREE.Matrix4(); let bubbles = 0;
        const g = A.group.children.find(c => c.isInstancedMesh);
        for (let i = 0; i < g.count; i++) { g.getMatrixAt(i, m); if (m.elements[0] > 0) bubbles++; }
        const sheet = A.group.children.find(c => c.material && c.material.map);
        return { fish: out, bubbles, caustics: !!(sheet && sheet.material.map.image && sheet.material.map.image.width === 128) };
      });
      const t1 = await tank(), w1 = Date.now();
      await p.waitForTimeout(1200);
      const t2 = await tank();
      const W = { x: [2.63, 4.57], y: [4.33, 4.67], z: [0.88, 1.455] };
      check('six fish swim in the tank', t1.fish.length === 6 && t1.fish.every((b, i) => Math.hypot(b[0] - t2.fish[i][0], b[2] - t2.fish[i][2]) > 0.002), `${Date.now() - w1} ms apart`);
      check('every fish is inside the water', [...t1.fish, ...t2.fish].every(b => b[0] > W.x[0] && b[3] < W.x[1] && b[1] > W.y[0] && b[4] < W.y[1] && b[2] > W.z[0] && b[5] < W.z[1]), JSON.stringify(t2.fish[0]));
      check('only a few bubbles at a time', t1.bubbles <= 5 && t2.bubbles <= 5, `${t1.bubbles} ${t2.bubbles}`);
      check('the tank light ripples on the gravel', t2.caustics);
      check('the things by the door: no error', errs.length === 0, errs.slice(0, 3).join(' | '));
      await ctx.close();
    }
    // ---------- the about page: my photo in its rail, and its achievement ----------
    for (const [label, opts] of [['a computer', { viewport: { width: 1440, height: 900 } }], ['a phone', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }]]) {
      const ctx = await b.newContext(opts), p = await ctx.newPage(), errs = [], asked = [];
      watch(p, errs);
      p.on('request', r => { if (/\/assets\/behbod\.webp$/.test(r.url())) asked.push(r.url()); });
      await p.goto(`${BASE}/?auto&q=${opts.isMobile ? 'medium' : 'high'}&weather=clear`);
      await p.waitForFunction(() => window.__loft && window.__loft.renderer.info.render.calls > 0, null, { timeout: 120000 });
      await p.waitForTimeout(1500);
      check(`${label}: my photo is not fetched with the house`, asked.length === 0, String(asked.length));
      // Every card the lane is given, to find the achievement's.
      await p.evaluate(() => { const n = __loft.notes, push = n.push; window.__cards = []; n.push = c => { __cards.push(c); return push(c); }; });
      check(`${label}: before the about page opens, its achievement is not earned`, !(await p.evaluate(() => __loft.progress.has('about'))));
      await p.evaluate(() => __loft.act('about'));
      await p.waitForFunction(() => { const i = document.querySelector('.ab-photo img'); return i && i.complete && i.naturalWidth > 0; }, null, { timeout: 10000 }).catch(() => {});
      await p.waitForTimeout(700);
      check(`${label}: it is fetched once, when the about page opens`, asked.length === 1, String(asked.length));
      const earned = await p.evaluate(() => ({ has: __loft.progress.has('about'), cards: __cards.filter(c => c.kind === 'ach').length }));
      check(`${label}: opening it earns its achievement, the card held while the page covers the lane`, earned.has && earned.cards === 0, JSON.stringify(earned));
      // Laptop windows of every common height keep the rail and the print, both a little smaller as the height drops.
      const sizes = opts.isMobile ? [[390, 844], [320, 568]] : [[1920, 969], [1536, 730], [1440, 900], [1366, 657], [1280, 720], [1366, 650], [1280, 610], [1280, 590], [1280, 540], [1280, 500], [1280, 470]];
      for (const [w, h] of sizes) {
        await p.setViewportSize({ width: w, height: h });
        await p.waitForTimeout(400);
        const r = await railOf(p), at = `${label} ${w}x${h}`;
        // A computer: above my name, inside the sheet's frame. A phone: beside my name, clear of the close button.
        const placed = !r.photo ? false : opts.isMobile
          ? r.photo[2] < r.name[0] && Math.abs((r.photo[1] + r.photo[3]) / 2 - (r.me[1] + r.me[3]) / 2) < 8 && [r.photo, ...r.tapes].every(q => q[0] >= 0 && q[1] >= 0 && q[2] < r.close[0])
          : r.photo[3] < r.name[1] && [r.photo, ...r.tapes].every(q => q[0] >= r.box[0] + 12 && q[1] >= r.box[1] + 12 && q[2] <= r.rail[2]);
        check(`${at}: my photo shows whole and square, in the rail`, r.shown && placed, JSON.stringify({ photo: r1(r.photo), tapes: r.tapes.map(r1), name: r1(r.name), rail: r1(r.rail), box: r1(r.box) }));
        check(`${at}: nothing overlaps the photo or its tapes, and the tapes keep off my face`, r.hits.length === 0 && !r.onFace, r.hits.join(' | '));
        check(`${at}: the rail fits and nothing runs sideways`, r.fits && r.flat);
        // A small print (610 tall and less) starts where my name does; a bigger one is centered.
        if (!opts.isMobile) check(`${at}: the print ${h <= 610 ? 'lines up with my name on the left' : 'is centered'}`, !r.bar && Math.abs(h <= 610 ? r.left : r.middle) < 1, JSON.stringify({ left: r.left, middle: r.middle, bar: r.bar }));
      }
      if (!opts.isMobile) {
        // Too short for the rail (a phone held sideways, a window dragged very short): the phone's top bar, nothing cut off.
        for (const [w, h] of [[1280, 469], [844, 390], [812, 340]]) {
          await p.setViewportSize({ width: w, height: h });
          await p.waitForTimeout(400);
          const r = await railOf(p), at = `a computer ${w}x${h}`;
          const beside = !!r.photo && r.photo[2] < r.name[0] && Math.abs((r.photo[1] + r.photo[3]) / 2 - (r.me[1] + r.me[3]) / 2) < 8 && [r.photo, ...r.tapes].every(q => q[0] >= 0 && q[1] >= 0 && q[2] < r.close[0]);
          check(`${at}: too short for the rail, it becomes the top bar with my photo beside my name`, r.bar && r.shown && beside, JSON.stringify({ bar: r.bar, photo: r1(r.photo), name: r1(r.name) }));
          check(`${at}: nothing overlaps, nothing is cut off, nothing runs sideways, and there is room to read`, r.hits.length === 0 && r.fits && r.flat && r.rail[3] <= h && r.read > 150, JSON.stringify({ hits: r.hits, rail: r1(r.rail), read: r.read }));
        }
      }
      // Closed, the card comes up in the house; opened and closed again, nothing more.
      await p.setViewportSize(opts.viewport);
      await p.click('.pn-box > h2 button');
      await p.waitForTimeout(1200);
      const got = await p.evaluate(() => { const a = __cards.filter(c => c.kind === 'ach'), nt = document.querySelector('#lane .nt-ach'); return { a, tt: nt?.querySelector('.tt').textContent, eb: nt?.querySelector('.eb').textContent }; });
      check(`${label}: once the page closes, Met Behbod comes up in the lane, one of 22`, got.a.length === 1 && got.a[0].title === 'Met Behbod' && got.a[0].of === 22 && got.tt === 'Met Behbod' && / of 22$/.test(got.eb), JSON.stringify(got));
      await p.evaluate(() => __loft.act('about'));
      await p.waitForTimeout(500);
      await p.click('.pn-box > h2 button');
      await p.waitForTimeout(1200);
      check(`${label}: opened again, it is not earned twice`, (await p.evaluate(() => __cards.filter(c => c.kind === 'ach').length)) === 1);
      check(`${label}: the about page: no error`, errs.length === 0, errs.slice(0, 3).join(' | '));
      await ctx.close();
    }
  } finally {
    await b.close();
  }
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
