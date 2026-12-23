// Pishi, Jessi and BH-22's moments, in a real Chrome, each started by its test hook (or by what sets it off), with the
// one-at-a-time rule over all three and the cat tree fix:
//   tree     Pishi climbs her cat tree to the perch over the fire, stretches after her nap and walks back out (failed
//            before: the tree's foot was in a pocket the walk grid cannot enter)
//   one      one showy moment at a time; then a calm gap
//   pishi    each of her clips, sun nap, the piano keys (real notes), the birds, the stolen seat, the pen knocked off (BH-22 puts it back), her felt mouse, my lap, the aquarium
//   bodies   their models as they rest, walk, turn, climb and look; late, lost or worn ones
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
    window.__click = who => {
      const at = C[who].body.bone('chest').getWorldPosition(L.camera.position.clone()).project(L.camera), cv = L.renderer.domElement, r = cv.getBoundingClientRect();
      const e = { clientX: r.left + (at.x + 1) / 2 * r.width, clientY: r.top + (1 - at.y) / 2 * r.height, pointerId: 1, pointerType: 'mouse', button: 0, bubbles: true };
      cv.dispatchEvent(new PointerEvent('pointerdown', e)); cv.dispatchEvent(new PointerEvent('pointerup', e));
    };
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
      await C(() => {
        __calm(); __me([6, 9, 0]);
        // All the way up and down, how far her front legs fold: under about 45 degrees at the elbow the coat tears away from
        // her ribs (it did, 29, at the bottom of a landing).
        const c = __loft.creatures.pishi, at = n => c.body.bone(n).getWorldPosition(c.pos.clone()), log = window.__fold = { n: 0, least: 180 }, tail = window.__tail = { n: 0, deep: 0 }, bones = c.body.bones.filter(b => /^tail/.test(b.name));
        (function frame() {
          const j = c.m.jump; if (log.done) return;
          // Her tail against the wall the shelves hang on (x 0).
          const wall = Math.max(...bones.map(b => -b.getWorldPosition(c.pos.clone()).x)); tail.deep = Math.max(tail.deep, Math.round(wall * 1000)); if (wall > 0.02) tail.n++;
          if (j && (j.t < j.plan.set || j.t > j.plan.on)) for (const s of ['.L', '.R']) { const e = at('forearm' + s), d = at('arm' + s).sub(e).angleTo(at('wrist' + s).sub(e)) * 180 / Math.PI; log.n++; if (d < log.least) log.least = Math.round(d); }
          requestAnimationFrame(frame);
        })();
      });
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
      const fold = await C(() => { __fold.done = true; return __fold; });
      check('tree: gathering herself and landing, her front legs bend and never fold', fold.n > 40 && fold.least > 45, JSON.stringify(fold));
      const tail = await C(() => __tail);
      check('tree: along her wall shelves, up and down, her tail stays out of the wall', tail.n < 4 && tail.deep < 60, JSON.stringify(tail));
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
      // Four laps of the house, some down into the pit and out of it: half a minute and more.
      const ended = await until(p, () => __loft.creatures.moment === null, null, 45000);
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
      }, ['stretch', 'treat', 'groom', 'knead']);
      check('pishi: she stretches, washes, eats and kneads, each from its start to its end, nothing under the floor', Object.values(clips).every(v => v.played && v.low > -3), JSON.stringify(clips));
      // Petted: she comes under my hand; it goes over her from her head to her hips, she comes up to it, her paws where
      // they are, and at the end she looks up at my face.
      const pet = await C(async () => {
        __put('pishi', [6.0, 2.0, 0], 'sit'); __me([6.0, 1.2, 0]);
        await new Promise(r => setTimeout(r, 900));
        const c = __loft.creatures, a = c.pishi, V = a.pos.constructor, back = a.body.feel.back, feet = ['foot.L', 'foot.R'], place = n => a.body.bone(n).getWorldPosition(new V()), out = { head: 9, hips: 9, slid: 0, looks: 9, knelt: 1, face: -9 }, hips = [], heads = [], mine = n => __loft.me.bones[n].getWorldPosition(new V());
        c.start('petted');
        let stood = null;
        for (const t0 = performance.now(); performance.now() - t0 < 24000 && !(stood && a.state === 'sit');) {
          await new Promise(requestAnimationFrame);
          if (a.handK > 0.95) {
            out.head = Math.min(out.head, back(0, new V()).distanceTo(a.hand)); out.hips = Math.min(out.hips, back(1, new V()).distanceTo(a.hand));
            hips.push(place('hips').y); heads.push(place('head').y);
            // How far my fingers come over her face, past her eyes.
            const eye = place('lid.L').add(place('lid.R')).multiplyScalar(0.5), to = place('mouth').sub(place('head')).normalize();
            for (const f of ['index', 'middle', 'ring', 'pinky']) out.face = Math.max(out.face, mine(`${f}_03_r`).sub(eye).dot(to));
            out.knelt = Math.min(out.knelt, __loft.me.kneltK);
          }
          if (a.m.clip?.name === 'petted' && a.m.clip.w > 0.99 && a.handK > 0.5) { const now = feet.map(place); stood ??= now; now.forEach((q, i) => { out.slid = Math.max(out.slid, Math.hypot(q.x - stood[i].x, q.z - stood[i].z)); }); }
          if (stood && !c.hands && a.gaze) { const e = place('head'), m = __loft.me.headNow().sub(e).normalize(), f = place('mouth').sub(e).normalize(); out.looks = Math.min(out.looks, m.angleTo(f)); }
        }
        out.hipsUp = Math.max(...hips) - Math.min(...hips); out.headUp = Math.max(...heads) - Math.min(...heads);
        return Object.fromEntries(Object.entries(out).map(([k, x]) => [k, +x.toFixed(3)]));
      });
      check('pishi: petted, my hand goes over her from her head to her hips, she comes up to it and then looks up at me, I on one knee, her face free', pet.knelt > 0.9 && pet.face < 0 && pet.head < 0.07 && pet.hips < 0.09 && pet.hipsUp > 0.012 && pet.headUp > 0.02 && pet.slid < 0.003 && pet.looks < 0.75, JSON.stringify(pet));
      // Asleep on my desk chair, or up on the cat tree's deck, she does not come to me: a click, and I walk over as near
      // as I get and my hand is on her.
      const over = (at, state, more, me, yaw) => C(async ([at, state, more, me, yaw]) => {
        const c = __loft.creatures, a = c.pishi, V = a.pos.constructor, out = { off: 9 }, t0 = performance.now();
        __put('pishi', at, state, { onFloor: false, ...more }); __me(me, yaw);
        await new Promise(r => setTimeout(r, 1500));
        __click('pishi');
        while (performance.now() - t0 < 14000 && out.off > 0.06) {
          await new Promise(requestAnimationFrame);
          if (c.hands?.path.live && a.handK > 0.95) out.off = Math.min(...Array.from({ length: 11 }, (_, i) => a.body.feel.back(i / 10, new V()).distanceTo(a.hand)));
        }
        return { off: +out.off.toFixed(3), secs: +((performance.now() - t0) / 1000).toFixed(1), at: [__loft.pos.x, -__loft.pos.z].map(x => +x.toFixed(2)), state: a.state, near: __loft.near, knelt: +__loft.me.kneltK.toFixed(2) };
      }, [at, state, more, me, yaw]);
      const there = await over([20.47, 1.2, 1.0], 'seat', { seat: 'chair', rest: 'curl' }, [20.9, 3.2, 0.45], -0.2 + Math.PI), tree = await over(TREE.seat, 'treesit', { rest: 'sit', facing: TREE.out }, [1.6, 11.5, 0], 0.34);
      check('pishi: asleep on my desk chair, a click on her and I walk over and pet her there', there.off < 0.06 && there.state === 'seat' && !there.near && there.knelt > 0.9, JSON.stringify(there));
      check('pishi: on the cat tree, a click on her and I walk in beside it and pet her there, on my feet', tree.off < 0.06 && tree.state === 'treesit' && !tree.near && tree.knelt === 0 && Math.hypot(tree.at[0] - TREE.seat[0], tree.at[1] - TREE.seat[1]) < 0.62, JSON.stringify(tree));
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
      check('pishi: up beside the piano, across the keys, and down at the other end', onKeys && walked && where.floor && where.y < 0.4, JSON.stringify(where));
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
      const seat = await C(() => __loft.pos.toArray());
      await shot('pishi-lap', 'pishi', -1.2, -0.6, -0.45);
      // Back on my seat: she is petted only within my reach.
      await C(at => { __loft.pos.fromArray(at); }, seat);
      check('pishi: on the couch she curls up on my lap', onLap && Math.hypot(lapAt[0] - LAP.lap[0], lapAt[1] - LAP.lap[1]) < 0.05, String(lapAt.map(v => v.toFixed(2))));
      // A click on her: my right palm over her fur from her head to her hips, on her all the way.
      await p.waitForTimeout(2500);
      const stroke = onLap && await C(async () => {
        const c = __loft.creatures.pishi, v = __loft.camera.position.clone();
        __click('pishi');
        const out = { head: 9, hips: 9, off: 0 }, end = performance.now() + 9000;
        while (performance.now() < end) {
          await new Promise(requestAnimationFrame);
          const ask = __loft.creatures.hands, p = ask?.path;
          if (!p?.live || c.handK < 0.95) continue;
          out.head = Math.min(out.head, c.body.feel.back(0, v).distanceTo(c.hand)); out.hips = Math.min(out.hips, c.body.feel.back(1, v).distanceTo(c.hand));
          if (!p.up) out.off = Math.max(out.off, c.body.feel.back(p.at, v).distanceTo(c.hand));
        }
        return Object.fromEntries(Object.entries(out).map(([k, x]) => [k, +x.toFixed(3)]));
      });
      await shot('pishi-lap-petted', 'pishi', -1.0, 0.5, -0.45);
      check('pishi: a click on her and my hand strokes her from her head to her hips', stroke && stroke.head < 0.08 && stroke.hips < 0.1 && stroke.off < 0.06, JSON.stringify(stroke));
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
          seen[`${who} ${name}`] = await C(w => {
            const a = __loft.creatures[w], far = a.m.paws.paws.map(p => Math.hypot(p.x - a.pos.x, p.z - a.pos.z));
            return [+((a.body.lowest() - a.pos.y) * 1000).toFixed(1), Math.round(Math.max(...far) * 100)];
          }, who);
        }
        await C(w => { for (const k of ['lean', 'roll', 'blink']) __loft.creatures[w].want[k] = 0; }, who);
      }
      check('pets: petted, on their side and asleep, never under the floor and never above it, their paws with them', Object.values(seen).every(([low, far]) => low > -2 && low < 5 && far < 40), JSON.stringify(seen));
      // Sitting down, lying down, curling up and getting up again, every frame of it: nothing of her under the floor, no
      // blend straight across (her hips never drop faster than an animal lets itself down), and asleep she breathes.
      const ways = {};
      for (const [who, at] of [['jessi', [4.0, 4.0, 0]], ['pishi', [4.0, 6.0, 0]]]) {
        ways[who] = await C(async ([w, at]) => {
          __calm(); __put(w, at, 'wander', { timer: 999 });
          const { moves } = __loft.creatures, { rest } = moves, a = __loft.creatures[w], hips = a.body.bone('hips'), v = a.pos.clone(), went = [], ribs = []; let low = 99, fast = 0, last = null;
          const until = pose => new Promise(done => { moves.rest = (b, how) => rest(b, b === a ? pose : how); const t0 = performance.now(); (function frame() {
            const w = a.m.way, y = hips.getWorldPosition(v).y - a.pos.y; low = Math.min(low, (a.body.lowest() - a.pos.y) * 1000);
            // On the way's own clock: the page's frames come unevenly.
            if (w && last?.name === w.name && w.t - last.t > 0.004) fast = Math.max(fast, Math.abs(y - last.y) / (w.t - last.t));
            last = w && { name: w.name, t: w.t, y }; if (w && went[went.length - 1] !== w.name) went.push(w.name);
            if ((a.m.pose === pose && !w) || performance.now() - t0 > 15000) done(); else requestAnimationFrame(frame);
          })(); });
          // From wherever she was, up on her feet: what follows is measured from there.
          await until('stand'); went.length = 0; low = 99; fast = 0; last = null;
          await until('sit'); await until('curl');
          const inv = a.body.meshes[0].skeleton.boneInverses[a.body.bones.indexOf(a.body.bone('chest'))];
          for (let i = 0; i < 40; i++) { ribs.push(Math.hypot(...inv.elements.slice(0, 3))); await new Promise(r => setTimeout(r, 120)); }
          await until('stand'); moves.rest = rest;
          return { went, low: +low.toFixed(1), fast: +fast.toFixed(2), breath: +(Math.max(...ribs) / Math.min(...ribs)).toFixed(3) };
        }, [who, at]);
      }
      check('pets: down to sit, lie and curl up, asleep and breathing, and up again, by their own ways', Object.values(ways).every(k => k.went.join() === 'stand_sit,sit_lie,lie_curl,curl_lie,lie_stand' && k.low > -4 && k.fast < 0.9 && k.breath > 1.06), JSON.stringify(ways));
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
      // On the open floor of the hall: she walks round me where I stand, the two pass each other head on, and when I walk
      // straight at her she gets out of my way. Middle to middle, by their hips, chest and nose.
      const clear = await C(async () => {
        const L = __loft, { jessi, pishi } = L.creatures, spine = a => ['hips', 'chest', 'head'].map(n => { const v = a.body.bone(n).getWorldPosition(a.pos.clone()); return [v.x, v.z]; });
        const near = (P, Q) => Math.min(...P.flatMap(p => Q.map(q => Math.hypot(p[0] - q[0], p[1] - q[1])))), me = () => [[L.pos.x, L.pos.z]], out = {};
        const go = (a, x) => { a.arrived = false; a.route = [a.pos.clone().set(x, 0, -5.3)]; a.then = ok => { a.arrived = ok !== false; }; };
        // Measured once she is drawn where she was put, not where she was before.
        const until = (secs, over, far, each) => new Promise(done => { let least = 9, t0, last; setTimeout(() => { t0 = last = performance.now(); frame(); }, 150); function frame() {
          const t = performance.now(); each?.(Math.min(0.05, (t - last) / 1000)); last = t; least = Math.min(least, far());
          if (over() || t - t0 > secs * 1000) done({ cm: Math.round(least * 100), done: over(), s: +((t - t0) / 1000).toFixed(1) }); else requestAnimationFrame(frame);
        } });
        __calm(); __me([8.0, 5.3, 0]); __put('pishi', [6.4, 5.35, 0], 'wander', { timer: 999, speed: pishi.base });
        go(pishi, 9.6); out.round = await until(20, () => pishi.arrived, () => near(spine(pishi), me()));
        // On her way to the desk, or Pishi would run up her tree from Jessi. And a calm gap from now on, or Jessi may fetch her toy or run
        // to welcome me back.
        const now = performance.now() / 1000; L.creatures.moments.force('tail', now); L.creatures.moments.end('tail', now); L.creatures.moments.force('wag', now);
        __me([8.0, 8.0, 0]); __put('jessi', [6.4, 5.3, 0], 'wander', { timer: 999, speed: jessi.base }); pishi.state = 'todesk';
        go(pishi, 6.4); go(jessi, 9.6); out.pass = await until(20, () => pishi.arrived && jessi.arrived, () => near(spine(pishi), spine(jessi)));
        out.pass.at = [pishi, jessi].map(a => `${a.state} ${a.pos.x.toFixed(1)}, ${(-a.pos.z).toFixed(1)}`);
        __calm(); __me([6.2, 5.3, 0]); __put('pishi', [8.0, 5.3, 0], 'wander', { timer: 999, facing: 0, rest: 'stand' });
        out.aside = await until(9, () => L.pos.x > 9.4, () => near(spine(pishi), me()), dt => { L.pos.x += 1.3 * dt; L.pos.z = -5.3; });
        __me([8.0, 13.0, 0]);
        return out;
      });
      check('pets: round someone who stands in their way, past each other, and aside for someone who comes at them', clear.round.done && clear.pass.done && clear.aside.done && clear.round.cm >= 28 && clear.pass.cm >= 18 && clear.aside.cm >= 24, JSON.stringify(clear));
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
      // Pishi's whiskers, drawn alone from 1 and from 6 m: each is one unbroken line, and far away they are all but gone
      // (failed before: dots and dashes).
      const hairs = await C(async () => {
        const T = await import('three'), L = __loft, R = L.renderer, b = L.creatures.pishi.body, m = b.meshes.find(x => x.material.name === 'whisker'), N = 400;
        const cam = new T.PerspectiveCamera(20, 1, 0.05, 50), to = new T.WebGLRenderTarget(N, N), head = b.mouth.getWorldPosition(new T.Vector3()), px = new Uint8Array(N * N * 4), was = [R.getRenderTarget(), L.scene.background, m.layers.mask], out = {};
        cam.layers.set(9); m.layers.set(9); L.scene.background = null;
        for (const d of [1, 6]) {
          cam.position.copy(head).add(new T.Vector3(0.8, 0.5, 0.33).setLength(d)); cam.fov = 20 / d; cam.lookAt(head); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
          // As fine as a laptop's whole picture (1080 pixels tall, 55 degrees) shows them.
          const tall = Math.round(1080 * Math.tan(cam.fov * Math.PI / 360) / Math.tan(27.5 * Math.PI / 180));
          to.setSize(tall, tall); R.setRenderTarget(to); R.setClearColor(0, 0); R.clear(); R.render(L.scene, cam);
          const buf = px.subarray(0, tall * tall * 4); R.readRenderTargetPixels(to, 0, 0, tall, tall, buf);
          const on = Array.from({ length: tall * tall }, (_, i) => Math.max(buf[i * 4], buf[i * 4 + 1], buf[i * 4 + 2])), seen = new Set();
          let pieces = 0;
          for (let i = 0; i < on.length; i++) {
            if (!on[i] || seen.has(i)) continue;
            pieces++; const todo = [i]; seen.add(i);
            while (todo.length) { const k = todo.pop(), x = k % tall, y = (k - x) / tall; for (let dy = -1; dy < 2; dy++) for (let dx = -1; dx < 2; dx++) { const q = (y + dy) * tall + x + dx; if (x + dx >= 0 && x + dx < tall && on[q] && !seen.has(q)) { seen.add(q); todo.push(q); } } }
          }
          out[d] = { pieces, drawn: on.filter(Boolean).length, brightest: on.reduce((x, y) => Math.max(x, y)) };
        }
        R.setRenderTarget(was[0]); L.scene.background = was[1]; m.layers.mask = was[2]; to.dispose();
        return out;
      });
      check('pets: Pishi\'s whiskers are unbroken lines from 1 m, and soft from 6 m', hairs[1].pieces > 0 && hairs[1].pieces <= 30 && hairs[1].drawn > 200 && hairs[6].brightest < hairs[1].brightest / 2, JSON.stringify(hairs));
      // Each body once more, built here and put through its poses by hand: it comes a piece at a time; no leg jumps where a
      // stride begins again; every part stays inside what the camera looks for; a tap asks only the light copy.
      const own = await C(async () => {
        const T = await import('three'), { loadPetBody } = await import('./src/petbody.js'), moves = (await import('./src/petmoves.js')).makeMoves({ groundAt: () => 0 }), res = {}, v = new T.Vector3(), none = { bow: 0, paw: 0, roll: 0, beg: 0, groom: 0, lean: 0, blink: 0, up: 0 };
        for (const kind of ['jessi', 'pishi']) {
          let rests = 0, since = 0, longest = 0;
          const piece = () => { if (since) longest = Math.max(longest, performance.now() - since); };
          const b = await loadPetBody(kind, () => { piece(); rests++; return new Promise(r => setTimeout(() => { since = performance.now(); r(); })); }), root = new T.Group();
          piece();
          root.add(b.group);
          const a = { root, body: b, pos: new T.Vector3(), facing: 0, moving: true, speed: 0.6, route: [new T.Vector3(0, 0, 50)], then: null, hop: null, onFloor: true, sitK: 0, sleepK: 0, state: 'sit', pose: { ...none }, want: {} };
          moves.join(a, kind);
          const step = (dt, t) => { moves.tick(a, dt); root.position.copy(a.pos); root.rotation.y = a.facing; b.pose(a, dt, t, () => 0); };
          const legs = b.bones.filter(x => /arm|wrist|paw|thigh|shin|hock|foot/.test(x.name)), was = legs.map(() => new T.Quaternion());
          let jump = 0, out = -9;
          b.pose(a, 1 / 240, 0, () => 0);
          const inner = b.meshes.find(m => m.material.name === 'mouth'), unseen = [inner.visible];
          a.here = true; b.pose(a, 1 / 240, 0, () => 0); unseen.push(inner.visible);
          const jaw = b.bone('jaw'), shut = jaw.quaternion.clone(), side = b.bones.find(x => x.name === 'corners');
          const lips = side && [10, 20, 34].map(d => { jaw.quaternion.copy(shut).multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), d / 57.3)); b.lips(a); return Math.round(side.quaternion.angleTo(shut) * 57.3); });
          // How much of the skin within 15 mm of her eyes' middles hangs on her ears.
          const coat = b.meshes.find(m => /_coat$/.test(m.material.name)), { position, skinIndex, skinWeight } = coat.geometry.attributes, at = new T.Vector3();
          const eyes = b.bones.flatMap((x, i) => (/^lid/.test(x.name) ? [new T.Vector3().setFromMatrixPosition(coat.skeleton.boneInverses[i].clone().invert())] : []));
          let rims = 0, by = 0;
          for (let v = 0; v < position.count; v++) {
            at.fromBufferAttribute(position, v).applyMatrix4(coat.bindMatrix);
            if (Math.min(...eyes.map(e => e.distanceTo(at))) > 0.015) continue;
            by++; rims = Math.max(rims, [0, 1, 2, 3].reduce((k, i) => k + (/^ear/.test(b.bones[skinIndex.getComponent(v, i)].name) ? skinWeight.getComponent(v, i) : 0), 0));
          }
          for (let i = 0; i < 960; i++) { step(1 / 240, i / 240); legs.forEach((x, k) => { if (i > 480) jump = Math.max(jump, x.quaternion.angleTo(was[k]) * 57.3); was[k].copy(x.quaternion); }); }
          a.route = [];
          for (const [how, set] of [['sit', {}], ['curl', {}], ['lie', { roll: 1 }], ['sit', { beg: 1 }], ['sit', { groom: 1 }], ['stand', { bow: 1 }], ['sit', { paw: 1 }], ['sit', { state: 'treat', bow: 0.55 }]]) {
            Object.assign(a, { state: 'sit', pose: { ...none } });
            for (const [k, x] of Object.entries(set)) (k in none ? a.pose : a)[k] = x;
            for (let i = 0; i < 300; i++) { moves.rest(a, how); step(1 / 60, i / 60); }
            root.updateMatrixWorld(true);
            for (const m of b.meshes) for (let i = 0; i < m.geometry.attributes.position.count; i += 5) out = Math.max(out, m.getVertexPosition(i, v).distanceTo(m.boundingSphere.center) - m.boundingSphere.radius);
          }
          __put(kind, [6.0, kind === 'jessi' ? 1.0 : 1.75, 0], 'petted', { timer: 999 });
          await new Promise(r => setTimeout(r, 500));
          const S = T.SkinnedMesh.prototype, turn = S.applyBoneTransform;
          let asked = 0;
          S.applyBoneTransform = function (...x) { asked++; return turn.apply(this, x); };
          const ray = new T.Raycaster(__loft.creatures[kind].pos.clone().add(new T.Vector3(0, 1, 0)), new T.Vector3(0, -1, 0));
          ray.camera = __loft.camera;
          const hit = __loft.creatures.hit(ray);
          S.applyBoneTransform = turn;
          res[kind] = { rests, longest: Math.round(longest), unseen, lips, rims: by > 100 ? +rims.toFixed(2) : -1, jump: +jump.toFixed(1), out: Math.round(out * 1000), hit, asked };
        }
        return res;
      });
      check('pets: their bodies are built a piece at a time, none of them long enough to stop the house (ms)', Object.values(own).every(o => o.rests > 0 && o.longest < 60), JSON.stringify(own));
      check('pets: the inside of her mouth is made ready before she shows, and with her mouth shut it is not drawn', own.jessi.unseen.join() === 'true,false' && own.pishi.unseen.join() === 'true,false', `${own.jessi.unseen} ${own.pishi.unseen}`);
      check('pets: the corners of Pishi\'s mouth stay shut at a small opening and go all the way along with a wide one', own.pishi.lips.join() === '0,0,34', String(own.pishi.lips));
      check('pets: a turned ear leaves the rims of her eyes where they are (the most any of it hangs on an ear)', own.jessi.rims >= 0 && own.jessi.rims < 0.02 && own.pishi.rims >= 0 && own.pishi.rims < 0.02, `${own.jessi.rims} ${own.pishi.rims}`);
      check('pets: no leg jumps in the middle of a step, nor where a stride begins again (degrees in 1/240 s)', own.jessi.jump < 25 && own.pishi.jump < 25, `${own.jessi.jump} ${own.pishi.jump}`);
      check('pets: in every pose, every part is inside what the camera looks for (mm outside it)', own.jessi.out < 0 && own.pishi.out < 0, `${own.jessi.out} ${own.pishi.out}`);
      check('pets: a tap finds her, asking only her light copy', own.jessi.hit === 'jessi' && own.pishi.hit === 'pishi' && own.jessi.asked < 12000 && own.pishi.asked < 12000, `${own.jessi.asked} ${own.pishi.asked}`);
      // Up and down the house's stairs by hand, every fifth picture looked at: nothing of her is in a tread and every paw
      // that stands is on one (failed before: her belly 6 cm, her tail 15 cm down in them).
      const climb = await C(async () => {
        const T = await import('three'), { loadPetBody } = await import('./src/petbody.js'), { makeMoves } = await import('./src/petmoves.js'), { groundAt } = (await import('./src/pure/collide.js')).makeCollision(__loft.meta);
        const none = { bow: 0, paw: 0, roll: 0, beg: 0, groom: 0, lean: 0, blink: 0, up: 0 }, res = {}, v = new T.Vector3(), top = new T.Vector3(0.75, 3, -4), foot = new T.Vector3(0.75, 0, -9.2);
        const treads = __loft.meta.floors.filter(f => f.z > 0.05 && f.min[0] < 0.2 && f.max[0] < 1.4), PAWS = ['paw.L', 'paw.R', 'foot.L', 'foot.R'];
        for (const kind of ['jessi', 'pishi']) {
          const b = await loadPetBody(kind, () => new Promise(r => setTimeout(r))), root = new T.Group(), coat = b.meshes.find(m => /_coat$/.test(m.material.name)), { skinIndex: I, skinWeight: W } = coat.geometry.attributes;
          const owner = Array.from({ length: I.count }, (_, i) => b.bones[I.getComponent(i, [0, 1, 2, 3].reduce((x, k) => (W.getComponent(i, k) > W.getComponent(i, x) ? k : x), 0))].name), paws = PAWS.map(n => owner.flatMap((o, i) => (o === b.bone(n).name ? [i] : [])));
          root.add(b.group);
          for (const [way, from, to] of [['up', foot, top], ['down', top, foot]]) {
            const a = { root, body: b, pos: from.clone(), facing: way === 'up' ? 0 : Math.PI, moving: true, speed: 0.6, route: [to.clone()], then: null, hop: null, onFloor: true, here: true, sitK: 0, sleepK: 0, state: 'sit', pose: { ...none }, want: {} }, moves = makeMoves({ groundAt });
            moves.join(a, kind);
            let done = false, sunk = 0, off = 0, stood = 0, loose = 0, part = '', n = 0;
            a.then = () => { done = true; };
            for (; !done && n < 1200; n++) {
              moves.tick(a, 1 / 60); root.position.copy(a.pos); root.rotation.y = a.facing; b.pose(a, 1 / 60, n / 60, () => 0);
              if (n % 5) continue;
              root.updateMatrixWorld(true);
              for (let i = 0; i < owner.length; i += 3) {
                coat.getVertexPosition(i, v).applyMatrix4(coat.matrixWorld);
                for (const f of treads) { const d = Math.min(f.z - v.y, v.y - f.z + 0.06, -v.z - f.min[1] + 0.01, f.max[1] + 0.01 + v.z); if (d > sunk && v.x > f.min[0] && v.x < f.max[0]) { sunk = d; part = owner[i]; } }
              }
              a.m.paws.paws.forEach((p, k) => {
                if (!p.down) return;
                const gap = Math.abs(Math.min(...paws[k].map(i => coat.getVertexPosition(i, v).applyMatrix4(coat.matrixWorld).y)) - p.y);
                off = Math.max(off, gap); stood++; if (gap > 0.015) loose++;
              });
            }
            res[`${kind} ${way}`] = { done, sunk: Math.round(sunk * 1000), part, off: Math.round(off * 1000), loose: +(100 * loose / stood).toFixed(1), sec: +(n / 60).toFixed(1) };
          }
        }
        return res;
      });
      check('pets: up and down the stairs nothing of her is in a tread, and every paw that stands is on one but for a picture as it lands or leaves (mm, % of pictures)', Object.values(climb).every(c => c.done && c.sunk < 10 && c.off < 50 && c.loose < 4), JSON.stringify(climb));
      // BH-22's legs end on its wheels however its body stands (failed before: up to 8 cm off them), and its eyes and its
      // bulb sit where they were built (failed before: wherever the dome bobbed as they came in).
      const bot = await C(async () => {
        const T = await import('three'), { JOINTS: F } = await import('./src/pure/bh22.js'), r = __loft.creatures.bh22, was = [r.body.position.clone(), r.body.rotation.clone()], p = new T.Vector3(), w = new T.Vector3(), gaps = {};
        const thighs = r.body.children.filter(o => o.isGroup && Math.abs(o.position.y - F.hip[1]) < 1e-6), foot = F.axle.map((v, k) => v - F.knee[k]);
        for (const [n, y, x, z] of [['standing', 0, 0, 0], ['squat', -0.03, 0, 0], ['leaning', 0, 0.12, 0], ['reeling', 0, 0, 0.2], ['dive', 0.02, 0, 0.9]]) {
          r.body.position.y = y; r.body.rotation.set(x, 0, z); r.legs.stand(); r.root.updateMatrixWorld(true);
          gaps[n] = +Math.max(...thighs.map(t => {
            const s = Math.sign(t.position.x), shin = t.children.find(c => Math.abs(c.position.z - F.knee[2]) < 1e-6);
            return shin.localToWorld(p.set(...foot).setX(s * foot[0])).distanceTo(r.wheels[s > 0 ? 0 : 1].localToWorld(w.set(s * (F.axle[0] - F.wheel[0]), 0, 0))) * 1000;
          })).toFixed(2);
        }
        r.body.position.copy(was[0]); r.body.rotation.copy(was[1]);
        return { legs: thighs.length, gaps, off: Math.max(...[...r.eye.children, ...r.tip.children].filter(o => o.isGroup).map(o => Math.abs(o.position.y) * 1000)) };
      });
      check('bodies: BH-22\'s legs end on its wheels however it stands (mm)', bot.legs === 2 && Object.values(bot.gaps).every(g => g < 0.1), JSON.stringify(bot.gaps));
      check('bodies: BH-22\'s eyes and bulb sit where they were built (mm off)', bot.off < 0.1, bot.off.toFixed(2));
      // Shut, an eye is fur with the dark line of its lids across it, seen from in front with fur over and under it (failed
      // before: a blank disc, and on Pishi the line there but hidden under the eye's rim).
      const shut = await C(async () => {
        const T = await import('three'), res = {}, pets = [['jessi', 1.0], ['pishi', 1.75]];
        // `todesk`: so near Jessi she would hiss and run.
        for (const [w, y] of pets) { __put(w, [6.0, y, 0], w === 'pishi' ? 'todesk' : 'petted', { timer: 999 }); __loft.creatures[w].want.blink = 0.65; }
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
      // The ball she fetches: felt with its nap and its seam in the light of her coat, a shadow under it where it lies
      // (failed before: a plain ball, nearly black in the house's light, and no shadow).
      const felt = await C(async () => {
        const L = __loft, c = L.creatures, got = {}; let ball, shade;
        L.scene.traverse(o => { if (o.material?.name === 'ball') ball = o; if (o.geometry?.type === 'CircleGeometry' && o.geometry.parameters.radius === 0.048) shade = o; });
        if (!ball || !shade) return got;
        Object.assign(got, { size: ball.geometry.parameters.radius, look: [ball.material.map, ball.material.normalMap].map(t => t?.image.width).join(), room: ball.material.userData.lamp, before: ball.parent.visible || shade.visible });
        __me([10.4, 7.0, 0]);
        // Whichever way there is room to throw, whatever her prompt offers first.
        for (let i = 0; i < 24 && c.jessi.state !== 'fetch'; i++) { __put('jessi', [16.5, 12, 0], 'sniff'); c.act('jessi', { player: L.pos.clone(), facing: i * Math.PI / 4 }); }
        for (const t0 = performance.now(); performance.now() - t0 < 5000 && !got.lies;) {
          await new Promise(requestAnimationFrame);
          const b = ball.parent.position;
          if (shade.visible) got.flew = Math.max(got.flew || 0, b.y - shade.position.y);
          if (got.flew > 0.3 && shade.visible && b.y - shade.position.y < 0.021) got.lies = [b.x - shade.position.x, b.z - shade.position.z, shade.material.opacity].map(k => +k.toFixed(3)).join();
        }
        return got;
      });
      check('jessi: her ball is a tennis ball in the house\'s light, its shadow under it where it lies', felt.size === 0.032 && felt.look === '1024,1024' && felt.room === 'room' && !felt.before && felt.lies === '0,0,1', JSON.stringify(felt));
      // Their models late, once lost, or never there: the house stands, the desk shelf's figures of them wait without
      // working (failed before: their build went round and round in every spare moment), and nobody meets one who is not
      // drawn (failed before: shadows gliding about, prompts to pet nothing, a robot of two eyes).
      const q = await ctx.newPage(), threw = [];
      q.on('pageerror', e => threw.push(e.message));
      let asked = 0, send;
      const held = new Promise(done => { send = done; });
      await q.route('**/assets/bh22.glb', async r => { await held; await r.continue(); });
      await q.route('**/assets/pets/pishi.glb', r => r.abort());
      await q.route('**/assets/pets/jessi.glb', r => (asked++ ? r.continue() : r.abort()));
      await q.goto(`${BASE}/?auto&q=low`);
      await q.waitForFunction(() => window.__loft && window.__keeper && window.__loft.renderer.info.render.calls > 0, null, { timeout: 120000 });
      const met = () => q.evaluate(() => Object.fromEntries(['bh22', 'pishi', 'jessi'].map(w => {
        const a = __loft.creatures[w];
        let drawn = 0;
        a.bub.say('!', performance.now() / 1000 + 9);
        a.root.traverseVisible(o => { drawn += o.isMesh || o.isSprite ? 1 : 0; });
        return [w, { drawn, shadow: a.shadow.visible, offered: __loft.creatures.nearest(a.pos)?.id ?? null }];
      })));
      await q.waitForTimeout(2000);
      const before = await met();
      check('bodies: until its body is in, nothing of a resident is drawn or offered', Object.values(before).every(m => !m.drawn && !m.shadow && !m.offered), JSON.stringify(before));
      // Each of their shaders is drawn with once, out of sight, before they show (failed before: the picture stood still for
      // a quarter of a second as Pishi came).
      await q.evaluate(() => {
        const R = __loft.renderer, C = __loft.creatures, draw = R.render;
        window.__ahead = { bh22: 0, jessi: 0 };
        R.render = function (scene, cam) { if (cam.layers.mask === 1 << 30) __ahead[C.bh22.here ? 'jessi' : 'bh22']++; return draw.call(this, scene, cam); };
      });
      send();
      const came = await until(q, () => __loft.creatures.bh22.legs && __loft.creatures.jessi.body, null, 45000), after = await met();
      check('bodies: BH-22 late and Jessi lost once still come, and Pishi not coming keeps neither away', came && after.bh22.drawn > 5 && after.jessi.drawn > 3 && !after.pishi.drawn && !after.pishi.shadow, JSON.stringify(after));
      const pics = await q.evaluate(() => Object.fromEntries(__loft.creatures.jessi.body.meshes.filter(m => m.material.map).map(m => [m.material.name, m.material.map.image.width])));
      check('pets: on the lowest quality her coat\'s pictures are half as wide, her eyes\' whole', pics.jessi_coat === 512 && pics.jessi_eye === 256, JSON.stringify(pics));
      // Drawn straight to the screen, with her shine and without: it adds next to nothing to white fur (failed before: a
      // white line round her nose and her bow).
      const line = await q.evaluate(async () => {
        const T = await import('three'), L = __loft, R = L.renderer, gl = R.getContext(), a = Object.assign(L.creatures.jessi, { route: [], hop: null, then: null, pending: null, moving: false, state: 'petted', timer: 999, onFloor: true });
        a.epoch++; a.pos.set(6, 0, -1);
        // Three seconds, and on a slow machine at least forty pictures: then she stands there.
        const t0 = performance.now(); let frames = 0;
        while (performance.now() - t0 < 3000 || frames < 40) { await new Promise(requestAnimationFrame); frames++; }
        const wet = a.body.meshes.find(m => m.material.name === 'wet'), N = 300, shots = [], was = R.getRenderTarget();
        const cam = new T.PerspectiveCamera(16, innerWidth / innerHeight, 0.05, 50), at = a.body.mouth.getWorldPosition(new T.Vector3());
        // A bone runs along its own y: the head's points out of her nose.
        cam.position.copy(at).addScaledVector(new T.Vector3(0, 1, 0).transformDirection(a.body.bone('head').matrixWorld), 0.6); cam.lookAt(at); cam.updateMatrixWorld();
        for (const on of [true, false]) {
          wet.visible = on; R.setRenderTarget(null); R.render(L.scene, cam);
          const px = new Uint8Array(N * N * 4); gl.readPixels((gl.drawingBufferWidth - N) >> 1, (gl.drawingBufferHeight - N) >> 1, N, N, gl.RGBA, gl.UNSIGNED_BYTE, px); shots.push(px);
        }
        wet.visible = true; R.setRenderTarget(was);
        let fur = 0, most = 0, dark = 0;
        for (let i = 0; i < N * N * 4; i += 4) {
          const plain = Math.min(shots[1][i], shots[1][i + 1], shots[1][i + 2]), more = shots[0][i + 1] - shots[1][i + 1];
          if (plain > 180) { fur++; most = Math.max(most, more); } else if (plain < 60) dark = Math.max(dark, more);
        }
        return { fur, most, dark, frames, off: +Math.hypot(at.x - 6, at.z + 1).toFixed(2), up: +at.y.toFixed(2) };
      });
      check('pets: on the lowest quality her shine draws no line on her fur', line.fur > 2000 && line.most < 20 && line.dark > 30, JSON.stringify(line));
      const ahead = await q.evaluate(() => __ahead);
      check('bodies: every shader of theirs is drawn with once before they show', ahead.bh22 >= 2 && ahead.jessi >= 4, JSON.stringify(ahead));
      const none = await q.evaluate(() => ({ body: !!__loft.creatures.pishi.body, built: __keeper.figures.built, steps: __keeper.figures.times.length }));
      check('pets: their models not arriving breaks nothing and keeps nothing busy', !threw.length && !none.body && !none.built && none.steps === 0, JSON.stringify({ ...none, threw }));
      // A file without a clip her pose counts on is refused as she is built, like one that never came (failed before: she
      // was let in, and the first frame that asked for it stopped the house).
      const worn = Buffer.from(fs.readFileSync(path.join(__dirname, '../web/assets/pets/pishi.glb')).toString('latin1').replace('"trot":', '"tr0t":'), 'latin1');
      await q.unroute('**/assets/pets/pishi.glb');
      await q.route('**/assets/pets/pishi.glb', r => r.fulfill({ body: worn, contentType: 'model/gltf-binary' }));
      const said = await q.evaluate(async () => { const { loadPetBody } = await import('/src/petbody.js'); return loadPetBody('pishi', async () => {}, true).then(() => 'let in', e => e.message); });
      check('pets: a model without one of the clips she needs is refused', said === 'pishi.glb has no clip trot', said);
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
      const z = await until(q, () => __loft.creatures.moment === null, null, 45000);
      await q.evaluate(() => { __put('bh22', [8.0, 8.0, 0], 'pause', { timer: 60 }); __loft.creatures.force('dance'); });
      const d = await until(q, () => __loft.creatures.bh22.state === 'pause', null, 9000);
      await q.evaluate(() => { __put('jessi', [8.0, 11.0, 0], 'sniff', { timer: 60 }); __loft.creatures.force('tail'); });
      const t = await until(q, () => __loft.creatures.jessi.state === 'happy', null, 7000);
      await q.screenshot({ path: path.join(OUT, 'phone.png') });
      const bad = clipped(await walksOf(q));
      check('phone: zoomies, a dance and a tail chase all run and end', z && d && t, JSON.stringify({ z, d, t }));
      check('phone: no furniture walked through, no page errors', bad.length === 0 && e2.length === 0, [...bad.slice(0, 2), ...e2.slice(0, 2)].join(' | '));
      await c2.close();
    }
  } finally {
    await b.close();
  }
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
