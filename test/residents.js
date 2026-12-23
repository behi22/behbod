// Pishi, Jessi and BH-22's moments, in a real Chrome, each started by its test hook (or by what sets it off), with the
// one-at-a-time rule over all three and the cat tree fix:
//   tree     Pishi climbs her cat tree to the perch over the fire, stretches after her nap and walks back out (failed
//            before: the tree's foot was in a pocket the walk grid cannot enter)
//   one      one showy moment at a time; then a calm gap
//   pishi    each of her clips, sun nap, the piano keys (real notes), the birds, the stolen seat, the pen knocked off (BH-22 puts it back), her felt mouse, my lap, the aquarium
//   edges    the pen errand after the knock ended holds the slot; she leaves a seat I sat in on her way
//   jessi    the toy at my feet, howling with the piano, the spin and a nap on her back, the head tilt as I type,
//            begging at the tea bar, the hard wag, chasing her tail
//   bh22     dancing, vacuuming, watering, the telescope, low power at night
//   nudge    BH-22 comes over once to point me to the about page: never during a game, a panel, a seat or its own
//            errand, and only once
//   set      what sets them off: the piano, standing still, the tea bar
//   phone    a few of them on a phone, and no nudge once the about page has been read
//   LOFT_URL=http://127.0.0.1:8866 node test/residents.js [outdir] [only: parts, comma-separated]
const fs = require('fs'), path = require('path');
const pw = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const { launch } = require('./quiet');
const BASE = process.env.LOFT_URL || 'http://127.0.0.1:8810';
const OUT = process.argv[2] || 'test-output/residents';
const ONLY = process.argv[3] || 'tree,one,pishi,bodies,edges,jessi,bh22,nudge,set,phone';
fs.mkdirSync(OUT, { recursive: true });
const want = part => ONLY === 'all' || ONLY.split(',').includes(part);
let fails = 0;
const check = (name, ok, detail = '') => { if (!ok) fails++; console.log(`${name}${detail ? ': ' + detail : ''} ${ok ? 'PASS' : 'FAIL'}`); };
const DESK = { viewport: { width: 1280, height: 800 } };
const UPRIGHT = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const OUTSIDE = /youtube|google|gstatic|ytimg|ggpht|doubleclick|open-meteo|espn/;
const W = require('../web/assets/world.json');
const b2t = (x, y, z) => ({ x, y: z, z: -y });

function watch(p, errs) {
  p.on('pageerror', e => errs.push(e.message));
  p.on('response', r => { if (r.status() >= 400 && !OUTSIDE.test(r.url())) errs.push(`http ${r.status()} ${r.url().slice(0, 140)}`); });
  p.on('console', m => {
    if (m.type() === 'error' && !/favicon/.test(m.text()) && !OUTSIDE.test(m.location()?.url || '')) errs.push(m.text().slice(0, 200));
    if (m.type() === 'warning' && /\[(loft|range)\]|GL_INVALID|WebGL/.test(m.text())) errs.push(m.text().slice(0, 200));
  });
}
async function open(b, opts) {
  const ctx = await b.newContext(opts), p = await ctx.newPage(), errs = [];
  watch(p, errs);
  await p.goto(`${BASE}/?auto&q=${opts.isMobile ? 'medium' : 'high'}`);
  await p.waitForFunction(() => window.__loft && window.__loft.renderer.info.render.calls > 0, null, { timeout: 120000 });
  // Their bodies arrive after the house is up.
  await p.waitForFunction(() => { const C = __loft.creatures; return C.pishi.body && C.jessi.body && C.bh22.legs; }, null, { timeout: 60000 });
  await p.waitForTimeout(800);
  // Helpers in the page: put a resident somewhere (Blender axes) in a state, out of whatever it was doing; me too; and
  // a record of where they walk, to check against the furniture.
  await p.evaluate(() => {
    const L = __loft, C = L.creatures;
    window.__put = (who, at, state, extra = {}) => {
      const a = C[who];
      // Out of the story she is in, too (pishi.js).
      if (who === 'pishi') { a.hop = null; C.start('sit'); }
      Object.assign(a, { route: [], hop: null, then: null, pending: null, moving: false, state, timer: 999, onFloor: true }, extra);
      a.epoch++;
      a.pos.set(at[0], at[2], -at[1]);
    };
    window.__me = (at, yaw) => { L.pos.set(at[0], at[2] + 0.05, -at[1]); if (yaw !== undefined) L.yaw = yaw; };
    window.__walks = [];
    window.__log = setInterval(() => {
      for (const who of ['pishi', 'jessi', 'bh22']) { const a = C[who]; if (!a.hop && (who === 'bh22' ? a.state !== 'dock' : a.onFloor)) __walks.push([who, a.state, a.pos.x, -a.pos.z, a.pos.y]); }
    }, 100);
    // The others out of the way: Jessi asleep in her bed, BH-22 in its dock, so nothing else starts.
    window.__calm = () => {
      __put('jessi', L.meta.points.jessi_bed, 'nap', { onFloor: false });
      __put('bh22', L.meta.points.bh22_dock, 'dock', { chaseCool: 999 });
      __put('pishi', [3.0, 13.0, 0], 'sit');
    };
    // The scheduler's calm gap, and these moments' own cooldowns, as if they last ran a long while ago.
    window.__openGap = (...ids) => { const t = performance.now() / 1000; for (const id of ['tail', ...ids]) { C.moments.force(id, t - 9999); C.moments.end(id, t - 200); } };
  });
  return { ctx, p, errs };
}
const until = (p, fn, arg, ms) => p.waitForFunction(fn, arg, { timeout: ms }).then(() => true, () => false);
// Nobody walking inside a piece of furniture or a wall: every sample on the floor, its body clear of every box.
function clipped(walks) {
  const bad = [];
  for (const [who, state, x, y, z] of walks) {
    for (const c of W.colliders) {
      if (c.max[2] < z + 0.08 || c.min[2] > z + 0.25) continue;
      if (x > c.min[0] + 0.03 && x < c.max[0] - 0.03 && y > c.min[1] + 0.03 && y < c.max[1] - 0.03) { bad.push(`${who} ${state} in ${c.name} at ${x.toFixed(2)},${y.toFixed(2)}`); break; }
    }
  }
  return bad;
}
const walksOf = async p => { const w = await p.evaluate(() => __walks.splice(0)); return w; };

(async () => {
  const { GAP } = await import('../web/src/pure/moments.js');
  const { TREE, PEN, HOWL, TEA, SUN_SPOTS, PLANTS } = await import('../web/src/pure/residents.js');
  const { TOY, LAP } = await import('../web/src/pure/pishi.js');
  const { NUDGE } = await import('../web/src/pure/bh22.js');
  const LINE = 'BH-22: ' + NUDGE.line;
  // Every line the lane is given, and the nudge's clock wound on by a minute's walk about the house.
  const lanes = p => p.evaluate(() => { const n = __loft.notes, push = n.push; window.__lines = []; n.push = c => { __lines.push(typeof c === 'string' ? c : c.text); return push(c); }; });
  const walkedOn = p => p.evaluate(() => { __loft.creatures.nudge.tick(performance.now() / 1000, 61, true, true); return __loft.creatures.nudge.due; });
  const nudged = (p, line) => p.evaluate(l => ({ told: __lines.filter(x => x === l).length, m: __loft.creatures.moment, st: __loft.creatures.bh22.state }), line);
  const b = await launch(pw.chromium, { channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
  try {
    const { ctx, p, errs } = await open(b, DESK);
    // A picture of one of them from where I stand, dx, dy away (Blender axes) on a floor at z, looking a little to one side.
    const shot = (name, who, dx, dy, z) => p.evaluate(([w, dx, dy, z]) => { const a = __loft.creatures[w].pos; __me([a.x + dx, -a.z + dy, z], Math.atan2(dx, -dy) + 0.3); }, [who, dx, dy, z]).then(() => p.waitForTimeout(500)).then(() => p.screenshot({ path: path.join(OUT, name + '.png') }));
    const C = (f, a) => p.evaluate(f, a);

    // ---------- the cat tree ----------
    if (want('tree')) {
      await C(() => { __calm(); __me([6, 9, 0]); });
      // Sent off to climb (the second of her three ways in pishiNext) from by the fire, she reaches the perch.
      await C(() => { const r = Math.random; Math.random = () => 0.62; __put('pishi', [2.0, 12.0, 0], 'sit', { timer: 0 }); setTimeout(() => { Math.random = r; }, 300); });
      const up = await until(p, () => __loft.creatures.pishi.state === 'perch', null, 45000);
      const at = await C(() => { const c = __loft.creatures.pishi; return [c.pos.x, -c.pos.z, c.pos.y].map(v => +v.toFixed(2)); });
      check('tree: Pishi climbs the cat tree to the perch over the fire', up && at[2] > 2.9, `state ${await C(() => __loft.creatures.pishi.state)} at ${at}`);
      // Waking: a stretch and a yawn up there, then down the tree and out of the pocket on her own.
      await C(() => { __loft.creatures.pishi.timer = 0; });
      const stretched = await until(p, () => __loft.creatures.pishi.state === 'stretch', null, 3000);
      const out = await until(p, ([x, y]) => { const c = __loft.creatures.pishi; return c.onFloor && !c.hop && Math.hypot(c.pos.x - x, -c.pos.z - y) < 0.25; }, TREE.reach, 45000);
      check('tree: after her nap she stretches, climbs down and walks back out past the console shelf', stretched && out, `stretch ${stretched}, out ${out}`);
      const bad = clipped(await walksOf(p));
      check('tree: no furniture walked through', bad.length === 0, bad.slice(0, 3).join(' | '));
    }

    // ---------- one at a time ----------
    if (want('one')) {
      await C(() => { __calm(); __me([5, 10, 0]); __openGap(); });
      await C(() => { __put('bh22', [5.6, 10.6, 0], 'pause', { timer: 60 }); __put('pishi', [5.0, 11.0, 0], 'sit'); });
      const r = await C(() => { const c = __loft.creatures; const a = c.force('zoomies'); return { a, active: c.moments.active, vac: c.request('vacuum'), tail: c.request('tail'), moment: c.moment }; });
      check('one: with zoomies running, nothing else showy can start', r.a && r.active === 'zoomies' && !r.vac && !r.tail && r.moment === 'zoomies', JSON.stringify(r));
      const startled = await until(p, () => __loft.creatures.bh22.state === 'startle', null, 4000);
      check('one: BH-22 is startled by her zoomies (part of the same moment)', startled && await C(() => __loft.creatures.moments.active === 'zoomies'));
      const ended = await until(p, () => __loft.creatures.moment === null, null, 25000);
      const after = await C(() => ({ active: __loft.creatures.moments.active, vac: __loft.creatures.moments.ready('vacuum', performance.now() / 1000), state: __loft.creatures.pishi.state }));
      check('one: the zoomies end, and the calm gap holds the next one back', ended && after.active === null && !after.vac, JSON.stringify(after));
      const bad = clipped(await walksOf(p));
      check('one: no furniture walked through during the zoomies', bad.length === 0, bad.slice(0, 3).join(' | '));
    }

    // ---------- Pishi ----------
    if (want('pishi')) {
      await C(() => { __calm(); __me([6, 9, 0]); });
      // Each of her clips on the open floor, by its own name, from its first moment until she is up again: nothing of her
      // under the floor, and her own places (what she holds down, what she lets go) where they should be.
      const clips = await C(async names => {
        const c = __loft.creatures, a = c.pishi, out = {};
        for (const name of names) {
          __put('pishi', [6.0, 2.0, 0], 'sit'); __me([6.0, 1.2, 0]);
          await new Promise(r => setTimeout(r, 900));
          c.start(name);
          let low = 0, played = false; const t0 = performance.now();
          await new Promise(done => (function look() {
            const on = a.m.clip?.name === name && a.m.clip.w > 0.99; if (on) low = Math.min(low, (a.body.lowest() - a.pos.y) * 1000); played ||= on;
            if (performance.now() - t0 < 14000 && !(played && !a.m.clip)) requestAnimationFrame(look); else done();
          })());
          out[name] = { low: +low.toFixed(1), played };
        }
        return out;
      }, ['stretch', 'treat', 'groom', 'petted', 'knead']);
      check('pishi: she stretches, washes, eats, is petted and kneads, each from its start to its end, nothing under the floor', Object.values(clips).every(v => v.played && v.low > -3), JSON.stringify(clips));
      await C(() => { __put('pishi', [6.8, 14.2, 0], 'sit'); __loft.creatures.force('sunnap'); });
      const sun = await until(p, () => __loft.creatures.pishi.state === 'sunnap', null, 15000);
      const sunAt = await C(() => [__loft.creatures.pishi.pos.x, -__loft.creatures.pishi.pos.z]);
      check('pishi: a nap on the floor in the sun by the glass', sun && SUN_SPOTS.some(s => Math.hypot(s[0] - sunAt[0], s[1] - sunAt[1]) < 0.4), String(sunAt));
      await C(() => { __loft.creatures.pishi.timer = 0; });
      check('pishi: she stretches when she wakes from it', await until(p, () => __loft.creatures.pishi.state === 'stretch', null, 3000));

      // The piano keys: real notes, softly, under her paws.
      await C(() => { __calm(); window.__notes = []; const P = __loft.audio.piano, on = P.noteOn; P.noteOn = (m, v) => { __notes.push([m, v]); return on(m, v); }; __put('pishi', [16.0, 9.0, 0], 'sit'); __me([16, 7.5, 0]); __loft.creatures.force('keywalk'); });
      const onKeys = await until(p, () => __loft.creatures.pishi.state === 'keywalk' && __loft.creatures.pishi.pos.y > 1.0, null, 30000);
      await p.waitForTimeout(700);
      await shot('pishi-keys', 'pishi', 0.4, -2.2, 0.3);
      const walked = await until(p, () => __loft.creatures.moment === null && __loft.creatures.pishi.onFloor, null, 40000);
      const notes = await C(() => __notes.splice(0));
      const where = await C(() => { const c = __loft.creatures.pishi; return { y: +c.pos.y.toFixed(2), floor: c.onFloor }; });
      check('pishi: up on the bench, across the keys, and down again', onKeys && walked && where.floor && where.y < 0.4, JSON.stringify(where));
      check('pishi: each step on the keys plays a real piano note, softly', notes.length >= 8 && notes.every(([m, v]) => m >= 21 && m <= 108 && v <= 0.3), `${notes.length} notes`);

      // Birds go by the window: a plain maow, and back to watching.
      await C(() => { __calm(); __put('pishi', __loft.meta.points.cat_window, 'window', { onFloor: false, timer: 30, rest: 'sit' }); __me([5.4, 11.8, 0]); const b = __loft.creatures.pishi.bub, say = b.say; b.say = (t, ...r) => { window.__said = t; say(t, ...r); }; __loft.creatures.force('birds'); });
      const said = await until(p, () => __loft.creatures.pishi.state === 'birds' && window.__said === 'maow', null, 6000);
      check('pishi: she maows at the birds from the sill, then goes back to watching', said && await until(p, () => __loft.creatures.pishi.state === 'window', null, 7000));

      // The stolen seat: the desk chair, and off it when I sit down.
      await C(() => { __calm(); __put('pishi', [19.4, 3.0, 0.45], 'sit'); __me([16.5, 4.5, 0.45]); const r = Math.random; Math.random = () => 0; __loft.creatures.force('steal'); Math.random = r; });
      const onSeat = await until(p, () => __loft.creatures.pishi.state === 'seat', null, 30000);
      const seatAt = await C(() => [__loft.creatures.pishi.pos.x, -__loft.creatures.pishi.pos.z, __loft.creatures.pishi.pos.y]);
      await shot('pishi-seat', 'pishi', -1.6, 1.4, 0.45);
      check('pishi: she takes the desk chair for a nap', onSeat && Math.hypot(seatAt[0] - 20.47, seatAt[1] - 1.2) < 0.15 && seatAt[2] > 0.95, String(seatAt.map(v => v.toFixed(2))));
      await C(() => __loft.useDesk());
      const off = await until(p, () => !['seat', 'down'].includes(__loft.creatures.pishi.state) && __loft.creatures.pishi.onFloor, null, 12000);
      check('pishi: she hops off when I come to sit', off, await C(() => __loft.creatures.pishi.state));
      await C(() => __loft.leaveDesk());
      await p.waitForTimeout(1500);

      // The pen off the desk, and BH-22 putting it back.
      await C(() => { __calm(); __put('pishi', [19.6, 3.2, 0.45], 'sit'); __put('bh22', [18.6, 3.6, 0.45], 'pause', { timer: 120 }); __me([19.3, 1.6, 0.45], Math.PI / 2); __loft.creatures.force('knock'); });
      const upDesk = await until(p, () => __loft.creatures.pishi.state === 'knock', null, 12000);
      await p.waitForTimeout(2000);
      await shot('pishi-knock', 'pishi', -1.9, 0.4, 0.45);
      const fell = await until(p, () => ['floor', 'carry'].includes(__loft.creatures.pen), null, 15000);
      const going = await until(p, () => __loft.creatures.bh22.state === 'pen', null, 3000);
      check('pishi: up in the desk\'s corner she paws the pen off its edge; it lands on the floor', upDesk && fell, await C(() => __loft.creatures.pen));
      const still = await C(() => __loft.creatures.moments.active);
      const home = await until(p, () => __loft.creatures.pen === 'home', null, 25000);
      const pen = await C(() => { const o = __loft.scene.getObjectByName('desk_pen'); return [o.position.x, -o.position.z, o.position.y]; });
      check('bh22: BH-22 rolls over, picks the pen up and puts it back on the desk', going && home && Math.hypot(pen[0] - PEN.home[0], pen[1] - PEN.home[1]) < 0.01, `${pen.map(v => v.toFixed(2))}, the knock's moment while it works: ${still}`);
      check('pishi: the knock and the pen are one moment', still === 'knock' && await until(p, () => __loft.creatures.moment === null, null, 15000));

      // Her felt mouse, hunted: it leaves its corner by her paw, never the corner's bounds, and is home again after.
      await C(() => { __calm(); __put('pishi', [1.9, 9.6, 0], 'sit'); __me([5, 10.5, 0]); __loft.creatures.force('stalk'); });
      const caught = await until(p, () => __loft.creatures.pishi.m.clip?.name === 'catch', null, 30000);
      const mouth = await until(p, () => __loft.creatures.toy.at === 'mouth', null, 20000);
      const back = await until(p, () => __loft.creatures.toy.at === 'home', null, 20000);
      const lies = await C(([x, y, z]) => { const m = __loft.creatures.toy.body.position; return { off: +Math.hypot(m.x - x, m.z + y).toFixed(3), up: +(m.y - z).toFixed(3), at: [m.x, -m.z] }; }, TOY.home), [x0, y0, x1, y1] = TOY.box, inCorner = lies.at[0] > x0 && lies.at[0] < x1 && lies.at[1] > y0 && lies.at[1] < y1;
      check('pishi: she stalks her felt mouse, springs on it, and carries it home', caught && mouth && back && inCorner && lies.off < 0.4 && lies.up < 0.02, JSON.stringify({ caught, mouth, back, ...lies }));

      // I sit on the couch: she comes up beside me, onto my lap, and is off again when I get up.
      await C(() => { __calm(); __openGap('lap'); __put('pishi', [5.2, 12.8, -0.45], 'sit'); __me([5.25, 10.5, -0.45]); });
      await until(p, () => __loft.near === 'couch_east', null, 8000);
      await p.keyboard.press('e');
      await until(p, () => __loft.mode === 'sit', null, 8000);
      await C(() => __loft.creatures.force('lap'));
      const onLap = await until(p, () => __loft.creatures.pishi.state === 'lap', null, 45000);
      const lapAt = await C(() => { const c = __loft.creatures.pishi.pos; return [c.x, -c.z, c.y]; });
      await shot('pishi-lap', 'pishi', -1.2, -0.6, -0.45);
      check('pishi: on the couch she curls up on my lap', onLap && Math.hypot(lapAt[0] - LAP.lap[0], lapAt[1] - LAP.lap[1]) < 0.05, String(lapAt.map(v => v.toFixed(2))));
      // A click on her: my right hand on her back, over her fur, from her head (my fingers) to her hips.
      await p.waitForTimeout(2500);
      const stroke = onLap && await C(async () => {
        const c = __loft.creatures.pishi, v = __loft.camera.position.clone(), bone = n => c.body.bone(n).getWorldPosition(v.clone()), hand = __loft.me.bones.middle_01_r, tip = __loft.me.bones.middle_03_r;
        const at = bone('chest').project(__loft.camera), cv = __loft.renderer.domElement, r = cv.getBoundingClientRect();
        const e = { clientX: r.left + (at.x + 1) / 2 * r.width, clientY: r.top + (1 - at.y) / 2 * r.height, pointerId: 1, pointerType: 'mouse', button: 0, bubbles: true };
        cv.dispatchEvent(new PointerEvent('pointerdown', e)); cv.dispatchEvent(new PointerEvent('pointerup', e));
        const out = { head: 9, hips: 9, low: 9, far: 0 }, end = performance.now() + 4600;
        while (performance.now() < end) {
          await new Promise(requestAnimationFrame);
          const h = hand.getWorldPosition(v.clone()), line = ['head', 'neck1', 'chest', 'spine2', 'spine1', 'hips'].map(bone), flat = b => Math.hypot(b.x - h.x, b.z - h.z), near = line.reduce((m, b) => (flat(b) < flat(m) ? b : m));
          const f = tip.getWorldPosition(v.clone()); out.head = Math.min(out.head, Math.hypot(line[0].x - f.x, line[0].z - f.z)); out.hips = Math.min(out.hips, flat(line[5]));
          out.low = Math.min(out.low, h.y - near.y); out.far = Math.max(out.far, h.y - near.y);
        }
        return Object.fromEntries(Object.entries(out).map(([k, x]) => [k, +x.toFixed(3)]));
      });
      await shot('pishi-lap-petted', 'pishi', -1.0, 0.5, -0.45);
      check('pishi: a click on her and my hand strokes her from her head to her hips', stroke && stroke.head < 0.08 && stroke.hips < 0.1 && stroke.low > 0.03 && stroke.far < 0.2, JSON.stringify(stroke));
      await p.keyboard.press('Escape');
      check('pishi: and she gets off when I get up', await until(p, () => __loft.creatures.pishi.onFloor && !__loft.creatures.pishi.hop, null, 15000), await C(() => __loft.creatures.pishi.state));

      // The aquarium: up on its lid, a paw on the glass, and down again.
      await C(() => { __calm(); __put('pishi', [2.2, 6.0, 0], 'sit'); __me([3.2, 2.6, 0]); __loft.creatures.force('fish'); });
      const watching = await until(p, () => __loft.creatures.pishi.state === 'fish' && __loft.creatures.pishi.m.clip?.name === 'fish', null, 30000);
      await p.waitForTimeout(2500);
      await shot('pishi-fish', 'pishi', 0.6, -2.0, 0);
      check('pishi: she lies along the aquarium and watches the fish, then climbs down', watching && await until(p, () => __loft.creatures.pishi.onFloor && !__loft.creatures.pishi.hop, null, 40000), await C(() => __loft.creatures.pishi.state));
      const bad = clipped(await walksOf(p));
      check('pishi: no furniture walked through', bad.length === 0, bad.slice(0, 3).join(' | '));
    }

    // ---------- their bodies ----------
    if (want('bodies')) {
      // Petted (sitting and leaning into the hand, or over on her side for a belly rub) and asleep: no part of either
      // goes under the floor, and she rests on it rather than hovering over it.
      const seen = {};
      for (const [who, at, sleep] of [['jessi', [4.0, 4.0, 0], 'nap'], ['pishi', [4.0, 6.0, 0], 'sunnap']]) {
        for (const [name, wants, state, rest = 'sit'] of [['leaning', { lean: 1, blink: 0.7 }, 'petted'], ['belly rub', { roll: 1, blink: 0.7 }, 'petted'], ['asleep', {}, sleep, 'curl']]) {
          await C(([w, at, wants, state, rest]) => { __calm(); __put(w, at, state, { timer: 999, rest }); Object.assign(__loft.creatures[w].want, wants); }, [who, at, wants, state, rest]);
          await p.waitForTimeout(2600);
          seen[`${who} ${name}`] = await C(w => { const a = __loft.creatures[w]; return +((a.body.lowest() - a.pos.y) * 1000).toFixed(1); }, who);
        }
        await C(w => { for (const k of ['lean', 'roll', 'blink']) __loft.creatures[w].want[k] = 0; }, who);
      }
      check('pets: petted, on their side and asleep, never under the floor and never above it', Object.values(seen).every(v => v > -2 && v < 5), JSON.stringify(seen));
      // Up from her nap and off, two metres over the flat floor, every frame until she is there: nothing of her under it,
      // a paw always on it, each paw taking its steps, and none moving while it bears on the floor (a glide or a slide).
      const walk = {};
      for (const [who, y] of [['jessi', 1.0], ['pishi', 1.75]]) {
        walk[who] = await C(async ([w, y]) => {
          __calm();
          const a = __loft.creatures[w], toes = ['paw.L', 'paw.R', 'foot.L', 'foot.R'].map(b => a.body.bone(b)), v = a.pos.clone();
          __put(w, [6.0, y, 0], 'wander', { timer: 999, speed: a.base });
          a.route = [a.pos.clone().set(8.0, 0, -y)];
          const paws = a.m.paws.paws, lows = [], from = [], steps = [0, 0, 0, 0]; let slid = 0;
          await new Promise(done => { const t0 = performance.now(); (function frame() {
            if (a.moving) {
              lows.push((a.body.lowest() - a.pos.y) * 1000);
              toes.forEach((b, i) => {
                b.getWorldPosition(v);
                if (!paws[i].down) { from[i] = null; return; }
                if (from[i]) slid = Math.max(slid, Math.hypot(v.x - from[i][0], v.z - from[i][1])); else { if (from[i] === null) steps[i]++; from[i] = [v.x, v.z]; }
              });
            }
            if (a.route.length && performance.now() - t0 < 30000) requestAnimationFrame(frame); else done();
          })(); });
          const at = lows.indexOf(Math.min(...lows)), there = +Math.hypot(a.pos.x - 8, a.pos.z + y).toFixed(2);
          lows.sort((m, n) => m - n);
          return { n: lows.length, min: +lows[0].toFixed(1), at, p90: +lows[Math.floor(lows.length * 0.9)].toFixed(1), steps, slid: +(slid * 1000).toFixed(1), there };
        }, [who, y]);
      }
      check('pets: walking, nothing under the floor, a paw always on it, step by step and no paw sliding', Object.values(walk).every(v => v.there < 0.05 && Math.min(...v.steps) >= 3 && v.slid < 8 && v.min > -2 && v.p90 < 5), JSON.stringify(walk));
      // A ball drawn from its inside shows the far half of the eye and no glint: every face of the eyes, and of what
      // shines on them, looks out.
      const out = await C(() => ['jessi', 'pishi'].map(w => ['eye', 'wet'].map(part => {
        const g = __loft.creatures[w].body.meshes.find(m => m.material.name.endsWith(part)).geometry, P = g.attributes.position, I = g.index, ball = __loft.creatures[w].body.meshes.find(m => m.material.name.endsWith('eye')).geometry.attributes.position;
        const at = i => __loft.pos.clone().fromBufferAttribute(P, i), mid = [-1, 1].map(s => { const b = [1, 2, 3].map(() => [Infinity, -Infinity]); for (let i = 0; i < ball.count; i++) if (ball.getX(i) * s > 0) [ball.getX(i), ball.getY(i), ball.getZ(i)].forEach((v, k) => { b[k][0] = Math.min(b[k][0], v); b[k][1] = Math.max(b[k][1], v); }); return { c: __loft.pos.clone().set(...b.map(r => (r[0] + r[1]) / 2)), r: (b[0][1] - b[0][0]) / 2 }; });
        let right = 0, n = 0;
        for (let i = 0; i < I.count; i += 3) {
          const [a, b, c] = [0, 1, 2].map(k => at(I.getX(i + k))), m = a.clone().add(b).add(c).divideScalar(3), e = mid.find(e => e.c.distanceTo(m) < e.r * 1.1);
          if (!e) continue;
          n++; right += b.sub(a).cross(c.sub(a)).dot(m.sub(e.c)) > 0;
        }
        return n > 100 ? +(right / n).toFixed(3) : 0;
      })));
      check('pets: their eyes are seen from outside, and so is the shine on them', out.flat().every(k => k > 0.99), JSON.stringify(out));
      // The looks he picked: BH-22 lit in the house's teal, and nothing of theirs left in a plain grey.
      const looks = await C(() => {
        const C = __loft.creatures, teal = m => +(Math.min(m.color.g, m.color.b) / m.color.r).toFixed(1);
        return { line: teal(C.bh22.rgb), eyes: teal({ color: C.bh22.eyeLit }), shine: ['jessi', 'pishi'].map(w => C[w].body.meshes.filter(m => m.material.name === 'wet').length), maps: ['jessi', 'pishi'].every(w => C[w].body.meshes.every(m => m.material.matcap)) };
      });
      check('bodies: BH-22 is lit in teal, and the pets are drawn with their eyes wet', looks.line > 4 && looks.eyes > 4 && looks.shine.every(n => n === 1) && looks.maps, JSON.stringify(looks));
      // The shine is a layer over the eyes: nowhere may it sink into them (failed before: dark slivers in the shine).
      const over = await C(async () => {
        const T = await import('three'), res = {};
        for (const w of ['jessi', 'pishi']) {
          const b = __loft.creatures[w].body, part = n => b.meshes.find(x => x.material.name.endsWith(n)), v = new T.Vector3();
          for (const e of ['lid.L', 'lid.R']) {
            const eye = part('eye'), mid = new T.Vector3().setFromMatrixPosition(eye.skeleton.boneInverses[b.bones.indexOf(b.bone(e))].clone().invert());
            const far = (m, max) => { const p = m.geometry.attributes.position, out = []; for (let i = 0; i < p.count; i++) { const d = v.fromBufferAttribute(p, i).distanceTo(mid) * 1000; if (d < max) out.push(d); } return out; };
            const ball = Math.max(...far(eye, 15)), layer = Math.min(...far(part('wet'), 15));
            res[`${w} ${e}`] = [+ball.toFixed(2), +layer.toFixed(2)];
          }
        }
        return res;
      });
      check('pets: the shine lies over the whole eye, sunk into it nowhere (mm: the eye, the shine)', Object.values(over).every(([ball, layer]) => ball > 9 && ball < 13 && layer > ball), JSON.stringify(over));
      // Shut, an eye is fur with the dark line of its lids across it, seen from in front with fur over and under it (failed
      // before: a blank disc, and on Pishi the line there but hidden under the eye's rim).
      const shut = await C(async () => {
        const T = await import('three'), res = {}, pets = [['jessi', 1.0], ['pishi', 1.75]];
        for (const [w, y] of pets) { __put(w, [6.0, y, 0], 'petted', { timer: 999 }); __loft.creatures[w].want.blink = 0.65; }
        await new Promise(r => setTimeout(r, 1500));
        for (const [w] of pets) {
          const b = __loft.creatures[w].body, m = b.meshes.find(x => x.material.name.endsWith('coat')), g = m.geometry, img = m.material.map.image, at = n => b.bone(n).getWorldPosition(new T.Vector3());
          const pic = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height }).getContext('2d'); pic.drawImage(img, 0, 0);
          const lid = b.bones.indexOf(b.bone('lid.L')), eye = at('lid.L'), ahead = at('mouth').sub(at('head')).setY(0).normalize(), seen = [];
          for (let k = 12; k >= -12; k--) {
            const hit = new T.Raycaster(eye.clone().addScaledVector(ahead, 0.1).add(new T.Vector3(0, k * 0.0009, 0)), ahead.clone().negate()).intersectObjects(b.meshes, false)[0];
            if (hit?.object === m && g.attributes.skinIndex.getX(hit.face.a) === lid) seen.push([...pic.getImageData(hit.uv.x * img.width, hit.uv.y * img.height, 1, 1).data].slice(0, 3).reduce((x, y) => x + y));
          }
          const line = seen.map(x => x < Math.max(...seen) * 0.4), from = line.indexOf(true), to = line.lastIndexOf(true);
          res[w] = { lid: seen.length, line: line.filter(Boolean).length, over: from, under: from < 0 ? 0 : seen.length - 1 - to };
          __loft.creatures[w].want.blink = 0;
        }
        return res;
      });
      check('pets: a shut eye shows the line where its lids meet, fur over and under it', Object.values(shut).every(k => k.line > 0 && k.line < 7 && k.over > 2 && k.under > 0), JSON.stringify(shut));
      // Their models never arrive: the house stands, and the desk shelf's figures of them wait without working (failed
      // before: their build went round and round in every spare moment).
      const q = await ctx.newPage(), threw = [];
      q.on('pageerror', e => threw.push(e.message));
      await q.route('**/assets/pets/*.glb', r => r.abort());
      await q.goto(`${BASE}/?auto&q=low`);
      await q.waitForFunction(() => window.__loft && window.__keeper && window.__loft.renderer.info.render.calls > 0, null, { timeout: 120000 });
      await q.waitForTimeout(8000);
      const none = await q.evaluate(() => ({ body: !!__loft.creatures.pishi.body, built: __keeper.figures.built, steps: __keeper.figures.times.length }));
      check('pets: their models not arriving breaks nothing and keeps nothing busy', !threw.length && !none.body && !none.built && none.steps === 0, JSON.stringify({ ...none, threw }));
      await q.close();
    }

    // ---------- edge cases ----------
    if (want('edges')) {
      // BH-22 busy until the knock is over: when it comes for the pen afterwards, the errand still holds the one slot
      // (failed before: it ran outside the rule, so another moment could start over it).
      await C(() => { __calm(); __openGap('knock'); __put('pishi', [19.6, 3.2, 0.45], 'sit'); __put('bh22', [18.6, 3.6, 0.45], 'talk'); __me([19.3, 1.6, 0.45], Math.PI / 2); __loft.creatures.force('knock'); });
      const over = await until(p, () => __loft.creatures.moment === null && __loft.creatures.pen === 'floor', null, 30000);
      await C(() => __put('bh22', [18.6, 3.6, 0.45], 'pause', { timer: 120 }));
      const going = await until(p, () => __loft.creatures.bh22.state === 'pen', null, 3000);
      const held = await C(() => ({ moment: __loft.creatures.moment, active: __loft.creatures.moments.active }));
      const home = await until(p, () => __loft.creatures.pen === 'home', null, 25000);
      const freed = await until(p, () => __loft.creatures.moment === null, null, 5000);
      check('edges: BH-22 fetching the pen after the knock ended holds the slot, then frees it', over && going && held.moment === 'knock' && held.active === 'knock' && home && freed, JSON.stringify({ over, going, held, home, freed }));
      // Sitting down at the desk while she is on her way to steal the chair: she leaves it be (failed before: she hopped
      // up into me, then straight off).
      await C(() => { __calm(); __openGap('steal'); __put('pishi', [19.4, 3.0, 0.45], 'sit'); __me([16.5, 4.5, 0.45]); const r = Math.random; Math.random = () => 0; __loft.creatures.force('steal'); Math.random = r; __loft.useDesk(); window.__seen = new Set(); window.__seenOn = true; const look = () => { __seen.add(__loft.creatures.pishi.state); if (__seenOn) requestAnimationFrame(look); }; look(); });
      const left = await until(p, () => __loft.creatures.pishi.state !== 'toseat', null, 12000);
      await p.waitForTimeout(800);
      // Every frame, since on the chair she is there for one frame only before hopping down again.
      const seen = await C(() => { __seenOn = false; return [...__seen]; });
      check('edges: she never hops onto the chair I am sitting in', left && !seen.includes('seat') && !seen.includes('down'), seen.join(','));
      await C(() => __loft.leaveDesk());
      await p.waitForTimeout(1500);
    }

    // ---------- Jessi ----------
    if (want('jessi')) {
      await C(() => { __calm(); __me([8, 12, 0]); });
      // The toy at my feet.
      await C(() => { __put('jessi', [11.0, 12.0, 0], 'sniff', { timer: 60 }); __loft.creatures.force('toy'); });
      const dropped = await until(p, () => __loft.creatures.jessi.state === 'happy', null, 25000);
      const toy = await C(() => { const o = __loft.scene.getObjectByName('jessi_toy'), L = __loft; return { d: +Math.hypot(o.position.x - L.pos.x, o.position.z - L.pos.z).toFixed(2), y: +(o.position.y - L.pos.y).toFixed(2) }; });
      await shot('jessi-toy', 'jessi', 1.8, -1.2, 0);
      check('jessi: she brings her rope toy and drops it at my feet', dropped && toy.d < 1.3 && Math.abs(toy.y) < 0.2, JSON.stringify(toy));
      // Howling along with the piano.
      await C(() => { __put('jessi', [15.0, 9.2, 0], 'sniff', { timer: 60 }); __me([15, 6, 0]); __loft.creatures.force('howl'); });
      const howled = await until(p, () => __loft.creatures.jessi.howls >= 1, null, 12000);
      const hAt = await C(() => [__loft.creatures.jessi.pos.x, -__loft.creatures.jessi.pos.z]);
      const hEnd = await until(p, () => __loft.creatures.jessi.state === 'happy', null, 8000);
      check('jessi: she trots over to the piano and howls', howled && hEnd && Math.hypot(hAt[0] - HOWL[0], hAt[1] - HOWL[1]) < 0.4, String(hAt));
      // Round and round, then down, curled up.
      await C(() => { __put('jessi', [12.6, 12.4, 0], 'sniff', { timer: 60 }); __me([12, 10.8, 0]); __loft.creatures.force('nap'); });
      const spin = await until(p, () => __loft.creatures.jessi.state === 'nap' && __loft.creatures.jessi.moving, null, 12000);
      const f0 = await C(() => __loft.creatures.jessi.facing);
      await p.waitForTimeout(1200);
      const f1 = await C(() => __loft.creatures.jessi.facing);
      check('jessi: she walks round once before lying down', spin && Math.abs(f1 - f0) > 1.5, `${(f1 - f0).toFixed(2)} rad in 1.2 seconds`);
      await until(p, () => __loft.creatures.jessi.sleepK > 0.98, null, 9000);
      const curl = await C(() => {
        const j = __loft.creatures.jessi, h = j.body.bone('head').getWorldPosition(j.pos.clone());
        const at = b => j.body.bone(b).getWorldPosition(j.pos.clone()), flat = (a, b) => +Math.hypot(a.x - b.x, a.z - b.z).toFixed(3);
        const mid = at('hips').lerp(at('neck1'), 0.5);
        return { low: +((j.body.lowest() - j.pos.y) * 1000).toFixed(1), head: +(h.y - j.pos.y).toFixed(3), sleep: +j.sleepK.toFixed(2), nose: flat(at('mouth'), at('foot.R')), tail: flat(at('mouth'), at('tail5')), off: flat(mid, j.pos), shadow: +(j.shadow.position.y - j.pos.y).toFixed(3) };
      });
      await shot('jessi-curl', 'jessi', 0.4, -2.0, 0);
      check('jessi: she sleeps curled up, head down, on her bed and not sunk into it', curl.head < 0.12 && curl.low > -2 && curl.low < 5, JSON.stringify(curl));
      // Failed before: bent like a bean 7 cm off the middle, with her shadow on the floor under the bed.
      check('jessi: curled nose to tail in the middle of her bed, her shadow on it under her', curl.nose < 0.14 && curl.tail < 0.1 && curl.off < 0.08 && curl.shadow > 0 && curl.shadow < 0.02, JSON.stringify(curl));
      // The head tilt as I type.
      await C(() => { __put('jessi', [19.0, 2.4, 0.45], 'sniff', { timer: 60 }); __me([19.6, 1.2, 0.45]); __loft.useDesk(); });
      await p.waitForTimeout(2500);
      await p.keyboard.type('ls', { delay: 80 });
      const tilt = await until(p, () => __loft.creatures.jessi.want.lean === 1, null, 1500);
      check('jessi: she tilts her head when I type in the terminal', tilt);
      await C(() => __loft.leaveDesk());
      await p.waitForTimeout(1500);
      // Begging at the tea bar.
      await C(at => { __put('jessi', [12.0, 11.0, 0], 'sniff', { timer: 60 }); __me(at); __loft.creatures.force('beg'); }, TEA.at);
      const begs = await until(p, () => __loft.creatures.jessi.atMe && __loft.creatures.jessi.pose.beg > 0.5, null, 10000);
      const beside = await C(() => { const j = __loft.creatures.jessi, me = __loft.pos; return { state: j.state, atMe: j.atMe, beg: +j.pose.beg.toFixed(2), away: +Math.hypot(j.pos.x - me.x, j.pos.z - me.z).toFixed(2), me: [me.x, -me.z].map(v => +v.toFixed(2)) }; });
      check('jessi: she comes and sits up begging beside me at the tea bar', begs, JSON.stringify(beside));
      // The hard wag, and the tail chase.
      await C(() => { __put('jessi', [12.0, 11.0, 0], 'sniff', { timer: 60 }); __loft.creatures.force('wag'); });
      const wag = await C(() => ({ w: __loft.creatures.jessi.wag, s: __loft.creatures.jessi.state }));
      await p.waitForTimeout(200);
      check('jessi: back after a while away, she runs up wagging hard', (await C(() => __loft.creatures.jessi.wag)) === 2 && wag.s === 'follow', JSON.stringify(wag));
      await C(() => { __put('jessi', [12.0, 11.0, 0], 'sniff', { timer: 60 }); __loft.creatures.force('tail'); });
      const t0 = await C(() => __loft.creatures.jessi.facing);
      await p.waitForTimeout(1500);
      const t1 = await C(() => __loft.creatures.jessi.facing);
      const tailEnd = await until(p, () => __loft.creatures.jessi.state === 'happy', null, 6000);
      check('jessi: she chases her tail, round and round, then stops', t1 - t0 > 5 && tailEnd, `${(t1 - t0).toFixed(1)} rad in 1.5 seconds`);
      const bad = clipped(await walksOf(p));
      check('jessi: no furniture walked through', bad.length === 0, bad.slice(0, 3).join(' | '));
    }

    // ---------- BH-22 ----------
    if (want('bh22')) {
      await C(() => { __calm(); __me([8, 6, 0]); });
      await C(() => { __put('bh22', [8.0, 8.0, 0], 'pause', { timer: 60 }); __loft.creatures.force('dance'); });
      const y0 = await C(() => __loft.creatures.bh22.pos.y);
      await p.waitForTimeout(1200);
      const mid = await C(() => ({ s: __loft.creatures.bh22.state, rz: __loft.creatures.bh22.dome.rotation.z }));
      const danced = await until(p, () => __loft.creatures.bh22.state === 'pause', null, 7000);
      const y1 = await C(() => __loft.creatures.bh22.pos.y);
      check('bh22: it dances, then stands back down where it was', mid.s === 'dance' && danced && Math.abs(y1 - y0) < 0.005, `${y0.toFixed(3)} ${y1.toFixed(3)}`);
      await C(() => { __put('bh22', [8.0, 6.0, 0], 'pause', { timer: 60 }); __loft.creatures.force('vacuum'); });
      const vac = await C(() => ({ s: __loft.creatures.bh22.state }));
      await p.waitForTimeout(1500);
      const brush = await C(() => { const b = __loft.creatures.bh22.body.children.find(o => o.isMesh && o.position.z > 0.06 && o.position.y < 0.02); return !!b?.visible; });
      await shot('bh22-vacuum', 'bh22', 0.8, -2.0, 0);
      const vacEnd = await until(p, () => __loft.creatures.bh22.state === 'pause', null, 20000);
      check('bh22: it vacuums a zig-zag over the floor, its brush out, and is done', vac.s === 'vacuum' && brush && vacEnd);
      await C(() => { __put('bh22', [14.8, 12.0, 0], 'pause', { timer: 60 }); __me([14.6, 11.4, 0], -0.4); __loft.creatures.force('water'); });
      const pouring = await until(p, () => __loft.creatures.bh22.waterT > 1, null, 15000);
      await shot('bh22-water', 'bh22', -1.6, -1.2, 0);
      const waterEnd = await until(p, () => __loft.creatures.bh22.state === 'pause', null, 6000);
      const plant = await C(() => __loft.creatures.bh22.plant?.pot);
      check('bh22: it waters the nearest plant from beside the pot', pouring && waterEnd && plant && plant[0] === PLANTS[3].pot[0], String(plant));
      await C(() => { __put('bh22', [8.0, 13.5, 0], 'pause', { timer: 60 }); __me([8.5, 13.0, 0]); __loft.creatures.force('scope'); });
      const atScope = await until(p, () => __loft.creatures.bh22.atScope, null, 20000);
      await p.waitForTimeout(800);
      const look = await C(() => +__loft.creatures.bh22.dome.rotation.x.toFixed(2));
      check('bh22: out on the balcony at the telescope, looking up', atScope && look < -0.2, String(look));
      await C(() => { __loft.creatures.hour = 23.5; __put('bh22', __loft.meta.points.bh22_dock, 'dock'); });
      await p.waitForTimeout(600);
      const night = await C(() => { const r = __loft.creatures.bh22; return { k: r.eyeMat.color.r / r.eyeLit.r, eye: r.eye.scale.y }; });
      await C(() => { __loft.creatures.hour = 12; });
      await p.waitForTimeout(300);
      const day = await C(() => { const r = __loft.creatures.bh22; return { k: r.eyeMat.color.r / r.eyeLit.r }; });
      await C(() => { __loft.creatures.hour = null; });
      check('bh22: docked at night it runs low on power, eyes dimmed, and wakes bright', night.k < 0.4 && night.eye < 0.5 && Math.abs(day.k - 1) < 0.01, JSON.stringify({ night, day }));
      const bad = clipped(await walksOf(p));
      check('bh22: no furniture rolled through', bad.length === 0, bad.slice(0, 3).join(' | '));
    }

    // ---------- BH-22's nudge to read the about page ----------
    if (want('nudge')) {
      await lanes(p);
      const none = async what => { const s = await nudged(p, LINE); check(`nudge: ${what}`, s.told === 0 && s.m !== 'nudge' && s.st !== 'nudge', JSON.stringify(s)); };
      // No moment of the house's own in the meantime (they would hold the slot).
      await C(() => { window.__r0 = Math.random; Math.random = () => 0.99; __loft.creatures.hour = 12; __calm(); __me([6.2, 2.35, 0]); __put('bh22', [8.0, 4.0, 0], 'startle', { timer: 1 }); __openGap('nudge'); });
      // Sat down (it is busy for a moment, so no tea or story comes), then a panel, then a game: it stays away.
      await C(() => __loft.act('read_chair'));
      await p.waitForTimeout(1500);
      const due = await walkedOn(p);
      await p.waitForTimeout(3000);
      await none(`not while I sit (a minute walked: ${due})`);
      await C(() => __loft.stand());
      await p.waitForTimeout(1500);
      await C(() => { __me([8, 6, 0], Math.PI); __loft.act('book'); });
      await p.waitForTimeout(3000);
      await none('not while a panel is open');
      await p.keyboard.press('Escape');
      await C(() => __loft.act('holochess'));
      await p.waitForTimeout(3000);
      await none('not while a game is open');
      await p.keyboard.press('Escape');
      await p.waitForTimeout(4000);
      await none('not straight after the game closes');
      // Out on an errand (a glass of tea) when the ten calm seconds are up: it finishes that first.
      await C(() => __put('bh22', [8.0, 9.0, 0], 'tea'));
      await p.waitForTimeout(9000);
      await none('not while BH-22 is out on an errand');
      // Back from it: it comes over, stops short of me, says psst, and the lane says where to read about me.
      await C(() => __put('bh22', [8.0, 9.0, 0], 'pause', { timer: 60 }));
      const came = await until(p, l => __lines.includes(l), LINE, 25000);
      const at = await C(() => { const r = __loft.creatures.bh22, me = __loft.pos; return { st: r.state, m: __loft.creatures.moment, d: Math.hypot(r.pos.x - me.x, r.pos.z - me.z) }; });
      await p.waitForTimeout(1200);
      const card = await C(() => { const nt = document.querySelector('#lane .nt'); return { eb: nt?.querySelector('.eb').textContent, tt: nt?.querySelector('.tt').textContent, mood: __loft.creatures.mood }; });
      check('nudge: then it comes over, stops short of me and says where to read about me', came && at.st === 'talk' && at.m === 'nudge' && at.d > 0.8 && at.d < 1.9, JSON.stringify(at));
      check('nudge: the lane shows it as BH-22 speaking, and its eyes are hearts', card.eb === 'BH-22' && card.tt === NUDGE.line && card.mood === 'love', JSON.stringify(card));
      await p.waitForTimeout(4000);
      await C(() => __openGap('nudge'));
      await walkedOn(p);
      await p.waitForTimeout(6000);
      const again = await nudged(p, LINE);
      check('nudge: only once a visit', again.told === 1 && again.st !== 'nudge', JSON.stringify(again));
      await C(() => { Math.random = __r0; __loft.creatures.hour = null; __calm(); });
      const bad = clipped(await walksOf(p));
      check('nudge: no furniture rolled through', bad.length === 0, bad.slice(0, 3).join(' | '));
    }

    // ---------- what sets them off ----------
    if (want('set')) {
      // The piano starts: Jessi howls along (or BH-22 dances).
      await C(() => { __calm(); __put('jessi', [15.0, 9.2, 0], 'sniff', { timer: 60 }); __me([15, 6, 0]); __openGap('howl', 'dance'); window.__r = Math.random; Math.random = () => 0.01; const P = __loft.audio.piano; window.__pd = Object.getOwnPropertyDescriptor(P, 'playing'); Object.defineProperty(P, 'playing', { get: () => true, configurable: true }); });
      const piano = await until(p, () => __loft.creatures.moment === 'howl', null, 2000);
      await C(() => { Math.random = __r; Object.defineProperty(__loft.audio.piano, 'playing', __pd); __put('jessi', [15.0, 9.2, 0], 'sniff', { timer: 60 }); });
      check('set: the piano playing sets Jessi howling along', piano);
      // At the tea bar a moment and a half: she begs.
      await C(() => { __me([8, 8, 0]); __openGap('beg'); });
      await p.waitForTimeout(300);
      await C(at => { Math.random = () => 0.01; __put('jessi', [12.0, 11.0, 0], 'sniff', { timer: 60 }); __me(at); }, TEA.at);
      const begs = await until(p, () => __loft.creatures.moment === 'beg', null, 4000);
      await C(() => { Math.random = __r; });
      check('set: standing at the tea bar brings Jessi over to beg', begs);
      // Standing still twenty seconds: the toy.
      await C(() => { __put('jessi', [11.0, 12.0, 0], 'sniff', { timer: 60 }); __me([8, 12, 0]); __openGap('toy'); Math.random = () => 0.01; });
      const brought = await until(p, () => __loft.creatures.moment === 'toy', null, 26000);
      await C(() => { Math.random = __r; });
      check('set: standing still a while, Jessi goes for her toy', brought);
      await C(() => __calm());
    }

    check('desktop: no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
    await ctx.close();

    // ---------- a phone ----------
    if (want('phone')) {
      const { ctx: c2, p: q, errs: e2 } = await open(b, UPRIGHT);
      // The about page read: however long I walk about, BH-22 never comes to point me to it.
      await lanes(q);
      await q.evaluate(() => { __loft.creatures.hour = 12; __calm(); __me([8, 6, 0]); __loft.act('about'); });
      await q.waitForTimeout(800);
      await q.keyboard.press('Escape');
      await q.evaluate(() => { __put('bh22', [8.0, 9.0, 0], 'pause', { timer: 60 }); __openGap('nudge'); });
      // Wound on again and again for six seconds, in case a slow frame counts as busy.
      let due = false;
      for (let i = 0; i < 12; i++) { due = (await walkedOn(q)) || due; await q.waitForTimeout(500); }
      const s = await nudged(q, LINE);
      check('phone: once the about page has been read, BH-22 never comes to nudge me', due && s.told === 0 && s.m !== 'nudge' && s.st !== 'nudge', JSON.stringify({ due, ...s }));
      await q.evaluate(() => { __loft.creatures.hour = null; __calm(); __me([6, 9, 0]); __put('pishi', [6.5, 14.0, 0], 'sit'); __loft.creatures.force('zoomies'); });
      const z = await until(q, () => __loft.creatures.moment === null, null, 25000);
      await q.evaluate(() => { __put('bh22', [8.0, 8.0, 0], 'pause', { timer: 60 }); __loft.creatures.force('dance'); });
      const d = await until(q, () => __loft.creatures.bh22.state === 'pause', null, 9000);
      await q.evaluate(() => { __put('jessi', [8.0, 11.0, 0], 'sniff', { timer: 60 }); __loft.creatures.force('tail'); });
      const t = await until(q, () => __loft.creatures.jessi.state === 'happy', null, 7000);
      await q.screenshot({ path: path.join(OUT, 'phone.png') });
      const bad = clipped(await walksOf(q));
      check('phone: zoomies, a dance and a tail chase all run and end', z && d && t);
      check('phone: no furniture walked through, no page errors', bad.length === 0 && e2.length === 0, [...bad.slice(0, 2), ...e2.slice(0, 2)].join(' | '));
      await c2.close();
    }
  } finally {
    await b.close();
  }
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
