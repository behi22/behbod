// Pishi, Jessi and BH-22's moments, in a real Chrome, each started by its test hook (or by what sets it off), with the
// one-at-a-time rule over all three and the cat tree fix:
//   tree     Pishi climbs her cat tree to the perch over the fire, stretches after her nap and walks back out (failed
//            before: the tree's foot was in a pocket the walk grid cannot enter)
//   one      one showy moment at a time; then a calm gap
//   pishi    stretch and yawn, sun nap, the piano keys (real notes), chattering, the stolen seat, zoomies (BH-22 startled), the pen knocked off (BH-22 puts it back)
//   edges    the pen errand after the knock ended holds the slot; she leaves a seat I sat in on her way
//   jessi    the toy at my feet, howling with the piano, the spin and a nap, the head tilt as I type,
//            begging at the tea bar, the hard wag, chasing her tail
//   bh22     dancing, vacuuming, watering, the telescope, low power at night
//   greet    each is greeted where it is, never at its dock, its bed or its tree with nobody in it
//   solid    BH-22 is solid: walked and run into it stops me, then rolls out of my way; it never rolls into me or pushes me,
//            whatever is at my back; jumped onto it I slip off
//   pass     in the narrow place beside the glass case it makes way and goes on, never through the case
//   way      it makes way: at seats and the desk, on walks by click; a click on it always walks me up to it
//   story    it comes with its story wherever round a seat by the fire I sat down from
//   rugs     on every rug and mat my feet, the pets and BH-22 stand on its top and their shadows lie clear over it;
//            my shadow as light on the low setting as on high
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
const ONLY = process.argv[3] || 'tree,one,pishi,bodies,edges,jessi,bh22,greet,solid,pass,way,story,rugs,nudge,set,phone';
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
async function open(b, opts, engine = true) {
  const ctx = await b.newContext(opts), p = await ctx.newPage(), errs = [];
  if (!engine) await ctx.route(/rapier/, r => r.abort());
  watch(p, errs);
  const asked = new Set();
  p.on('request', r => asked.add(r.url()));
  for (const e of ['requestfinished', 'requestfailed']) p.on(e, r => asked.delete(r.url()));
  await p.goto(`${BASE}/?auto&q=${opts.isMobile ? 'medium' : 'high'}`);
  await p.waitForFunction(() => window.__loft && window.__loft.renderer.info.render.calls > 0, null, { timeout: 120000 })
    .catch(e => { throw new Error(`the house did not come up (${e.message.split('\n')[0]}). Errors: ${errs.join(' | ') || 'none'}. Still asked for: ${[...asked].slice(0, 8).join(' ') || 'nothing'}`); });
  // Their bodies arrive after the house is up.
  await p.waitForFunction(() => { const C = __loft.creatures; return C.pishi.body && C.jessi.body && C.bh22.legs; }, null, { timeout: 60000 });
  await p.waitForTimeout(800);
  // Helpers in the page: put a resident somewhere (Blender axes) in a state, out of whatever it was doing; me too; and
  // a record of where they walk, to check against the furniture.
  await p.evaluate(() => {
    const L = __loft, C = L.creatures;
    window.__put = (who, at, state, extra = {}) => {
      const a = C[who];
      Object.assign(a, { route: [], goal: null, aside: false, detour: false, lost: null, hop: null, then: null, pending: null, moving: false, state, timer: 999, onFloor: true }, extra);
      a.epoch++;
      a.pos.set(at[0], at[2], -at[1]);
    };
    window.__me = (at, yaw) => { L.pos.set(at[0], at[2] + 0.05, -at[1]); if (yaw !== undefined) L.yaw = yaw; };
    window.__walks = [];
    window.__log = setInterval(() => {
      // The balcony door slides away for whoever comes near.
      const open = Object.values(L.world.doors).filter(d => d.k > 0.85).map(d => d.collider);
      for (const who of ['pishi', 'jessi', 'bh22']) { const a = C[who]; if (!a.hop && (who === 'bh22' ? a.state !== 'dock' : a.onFloor)) __walks.push([who, a.state, a.pos.x, -a.pos.z, a.pos.y, open]); }
    }, 100);
    // The others out of the way: Jessi asleep in her bed, BH-22 in its dock, so nothing else starts.
    window.__calm = () => {
      __put('jessi', L.meta.points.jessi_bed, 'nap', { onFloor: false });
      __put('bh22', L.meta.points.bh22_dock, 'dock');
      __put('pishi', [3.0, 13.0, 0], 'sit');
    };
    // The scheduler's calm gap, and these moments' own cooldowns, as if they last ran a long while ago.
    window.__openGap = (...ids) => { const t = performance.now() / 1000; for (const id of ['tail', ...ids]) { C.moments.force(id, t - 9999); C.moments.end(id, t - 200); } };
  });
  return { ctx, p, errs };
}
// What the parts about BH-22 being solid watch.
const follow = p => p.evaluate(async () => {
  __calm();
  const G = await import('/src/pure/giveway.js'), L = __loft, bot = L.creatures.bh22;
  window.__roll = (to, state = 'patrol') => Object.assign(bot, { state, goal: to, reach: 0, held: 0, aside: false, detour: false, lost: null, route: [L.pos.clone().set(to[0], to[2], -to[1])], then: () => { window.__there = true; } });
  // Every frame while it watches: the nearest the two of us come, whether we are ever inside each other, and how far
  // I am moved in one frame beyond what 3 m/s makes of that frame's time (the house counts 50 ms of a frame at most).
  window.__eye = null;
  (function frame() {
    if (window.__eye) {
      const e = __eye, m = L.pos, b = bot.pos, now = performance.now();
      const flat = Math.hypot(m.x - b.x, m.z - b.z);
      if (Math.abs(m.y - b.y) < 0.3) e.near = Math.min(e.near, flat); else if (flat < G.TOUCH) e.over++;
      if (G.inside(m, b)) e.inside++;
      if (e.last) e.jump = Math.max(e.jump, Math.hypot(m.x - e.last.x, m.z - e.last.z) - 3 * Math.min(now - e.at, 50) / 1000);
      e.last = m.clone(); e.at = now; e.n++;
    }
    requestAnimationFrame(frame);
  })();
  window.__see = () => { window.__there = false; window.__eye = { near: 9, over: 0, inside: 0, jump: 0, last: null, n: 0 }; };
  window.__seen = () => { const { near, over, inside, jump, n } = __eye; window.__eye = null; const m = L.pos, b = bot.pos; return { near: +near.toFixed(3), over, inside, jump: +jump.toFixed(3), n, me: [m.x, -m.z, m.y].map(v => +v.toFixed(2)), bot: [b.x, -b.z, b.y].map(v => +v.toFixed(2)), apart: +Math.hypot(m.x - b.x, m.z - b.z).toFixed(2), state: bot.state, there: window.__there, mode: L.mode }; };
});
const until = (p, fn, arg, ms) => p.waitForFunction(fn, arg, { timeout: ms }).then(() => true, () => false);
// Nobody walking inside a piece of furniture or a wall: every sample on the floor, its body clear of every box (the
// balcony door slides open for whoever comes).
function clipped(walks) {
  const bad = [];
  for (const [who, state, x, y, z, open] of walks) {
    for (const c of W.colliders) {
      if (open.includes(c.name) || c.max[2] < z + 0.08 || c.min[2] > z + 0.25) continue;
      if (x > c.min[0] + 0.03 && x < c.max[0] - 0.03 && y > c.min[1] + 0.03 && y < c.max[1] - 0.03) { bad.push(`${who} ${state} in ${c.name} at ${x.toFixed(2)},${y.toFixed(2)}`); break; }
    }
  }
  return bad;
}
const walksOf = async p => { const w = await p.evaluate(() => __walks.splice(0)); return w; };

const TOUCH = 0.41, away = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const spot = [12.8, 11.1, 0];
// Walked into from each side, then jumped onto; and all of it again where the physics engine could not load.
const solid = async (p, how) => {
  const C = (f, a) => p.evaluate(f, a);
  for (const [dx, dy, run] of [[1.6, 0, false], [-1.6, 0, false], [0, 1.6, false], [0, -1.6, false], [1.6, 0, true], [0, -1.6, true]]) {
    await C(([s, dx, dy]) => { __put('bh22', s, 'pause'); __me([s[0] + dx, s[1] + dy, 0], Math.atan2(dx, -dy)); }, [spot, dx, dy]);
    await p.waitForTimeout(300);
    await C(() => __see());
    if (run) await p.keyboard.down('Shift');
    await p.keyboard.down('w');
    const past = await until(p, ([s, dx, dy]) => { const m = __loft.pos; return (dx ? (m.x - s[0]) * -Math.sign(dx) : (-m.z - s[1]) * -Math.sign(dy)) > 0.6; }, [spot, dx, dy], 6000);
    await p.keyboard.up('w');
    if (run) await p.keyboard.up('Shift');
    const r = await C(() => __seen());
    check(`solid${how}: walking into it from ${dx ? (dx > 0 ? 'the east' : 'the west') : (dy > 0 ? 'the north' : 'the south')}${run ? ' at a run' : ''} stops me against it, then it rolls out of my way and I walk on`, r.near >= TOUCH - 0.02 && !r.inside && past, JSON.stringify(r));
  }
  for (const [name, at] of [['out on the floor', spot], ['by the mezzanine rail', [6, 4.1, 3]]]) {
    await C(at => { __put('bh22', at, 'pause'); __me([at[0], at[1] - 0.05, at[2] + 0.8]); __see(); }, at);
    await p.waitForTimeout(1500);
    const r = await C(() => __seen()), g = await C(at => __loft.pos.y - at[2], at);
    check(`solid${how}: jumped onto it ${name}, I slip off beside it and stand on the floor`, Math.abs(g) < 0.05 && r.apart >= TOUCH - 0.01 && !r.inside && r.jump < 0.05, JSON.stringify(r));
  }
  await C(s => { __put('bh22', s, 'pause'); __me([s[0], s[1] - 1.7, 0], 0); }, spot);
  await p.waitForTimeout(300);
  await C(() => __see());
  await p.keyboard.down('Shift'); await p.keyboard.down('w'); await p.waitForTimeout(260); await p.keyboard.press('Space', { delay: 60 }); await p.waitForTimeout(900);
  // Come down short of it I slide off on my own side, and it makes way while I keep on.
  const past = await until(p, s => -__loft.pos.z - s[1] > 0.6, spot, 6000);
  await p.keyboard.up('w'); await p.keyboard.up('Shift');
  await p.waitForTimeout(400);
  const over = await C(() => __seen());
  check(`solid${how}: a running jump goes over it and brings me past it, never through it`, past && over.over > 0 && !over.inside && over.apart >= TOUCH - 0.01 && Math.abs(over.me[2]) < 0.05, JSON.stringify({ past, ...over }));
};

(async () => {
  const { GAP } = await import('../web/src/pure/moments.js');
  const { TREE, PEN, HOWL, TEA, SUN_SPOTS } = await import('../web/src/pure/residents.js');
  const { NUDGE } = await import('../web/src/pure/bh22.js');
  const { byFire } = await import('../web/src/pure/shahnameh.js');
  const { makeCollision } = await import('../web/src/pure/collide.js');
  const { makeInteract } = await import('../web/src/pure/interact.js');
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
      const up = await until(p, () => __loft.creatures.pishi.state === 'perch', null, 20000);
      const at = await C(() => { const c = __loft.creatures.pishi; return [c.pos.x, -c.pos.z, c.pos.y].map(v => +v.toFixed(2)); });
      check('tree: Pishi climbs the cat tree to the perch over the fire', up && at[2] > 2.9, `state ${await C(() => __loft.creatures.pishi.state)} at ${at}`);
      // Waking: a stretch and a yawn up there, then down the tree and out of the pocket on her own.
      await C(() => { __loft.creatures.pishi.timer = 0; });
      const stretched = await until(p, () => __loft.creatures.pishi.state === 'stretch', null, 3000);
      const out = await until(p, ([x, y]) => { const c = __loft.creatures.pishi; return c.onFloor && !c.hop && Math.hypot(c.pos.x - x, -c.pos.z - y) < 0.25; }, TREE.reach, 25000);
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
      // The stretch and yawn, and the nap in the sun.
      await C(() => { __put('pishi', [6.0, 12.0, 0], 'sit'); __loft.creatures.force('stretch'); });
      const st = await C(() => __loft.creatures.pishi.state);
      await p.waitForTimeout(1500);
      const pose = await C(() => { const q = __loft.creatures.pishi.pose; return { bow: +q.bow.toFixed(2), up: +q.up.toFixed(2) }; });
      await shot('pishi-stretch', 'pishi', 1.6, -1.6, -0.45);
      check('pishi: a stretch, front paws out, then a yawn', st === 'stretch' && (pose.bow > 0.3 || pose.up > 0.3), JSON.stringify(pose));
      await until(p, () => __loft.creatures.pishi.state !== 'stretch', null, 4000);
      await C(() => { __put('pishi', [6.8, 14.2, 0], 'sit'); __loft.creatures.force('sunnap'); });
      const sun = await until(p, () => __loft.creatures.pishi.state === 'sunnap', null, 15000);
      const sunAt = await C(() => [__loft.creatures.pishi.pos.x, -__loft.creatures.pishi.pos.z]);
      check('pishi: a nap on the floor in the sun by the glass', sun && SUN_SPOTS.some(s => Math.hypot(s[0] - sunAt[0], s[1] - sunAt[1]) < 0.4), String(sunAt));
      await C(() => { __loft.creatures.pishi.timer = 0; });
      check('pishi: she stretches when she wakes from it', await until(p, () => __loft.creatures.pishi.state === 'stretch', null, 3000));

      // The piano keys: real notes, softly, under her paws.
      await C(() => { __calm(); window.__notes = []; const P = __loft.audio.piano, on = P.noteOn; P.noteOn = (m, v) => { __notes.push([m, v]); return on(m, v); }; __put('pishi', [16.0, 9.0, 0], 'sit'); __me([16, 7.5, 0]); __loft.creatures.force('keywalk'); });
      const onKeys = await until(p, () => __loft.creatures.pishi.state === 'keywalk' && __loft.creatures.pishi.pos.y > 1.0, null, 15000);
      await p.waitForTimeout(700);
      await shot('pishi-keys', 'pishi', 0.4, -2.2, 0.3);
      const walked = await until(p, () => __loft.creatures.moment === null, null, 15000);
      const notes = await C(() => __notes.splice(0));
      const where = await C(() => { const c = __loft.creatures.pishi; return { y: +c.pos.y.toFixed(2), floor: c.onFloor }; });
      check('pishi: up on the bench, across the keys, and down again', onKeys && walked && where.floor && where.y < 0.4, JSON.stringify(where));
      check('pishi: each step on the keys plays a real piano note, softly', notes.length >= 8 && notes.every(([m, v]) => m >= 21 && m <= 108 && v <= 0.3), `${notes.length} notes`);

      // Chattering at the window.
      await C(() => { __calm(); __put('pishi', __loft.meta.points.cat_window, 'window', { onFloor: false, timer: 30 }); __me([5.4, 11.8, 0]); __loft.creatures.force('chatter'); });
      const ch = await C(() => ({ s: __loft.creatures.pishi.state }));
      await p.waitForTimeout(800);
      // How far her tail's end moves in a fifth of a second, in millimetres.
      const tw = await C(async () => {
        const b = __loft.creatures.pishi.body, end = b.bones.filter(x => /^tail\d+$/.test(x.name)).pop(), a = end.getWorldPosition(end.position.clone());
        await new Promise(r => setTimeout(r, 200));
        return +(end.getWorldPosition(end.position.clone()).distanceTo(a) * 1000).toFixed(1);
      });
      const back = await until(p, () => __loft.creatures.pishi.state === 'window', null, 7000);
      check('pishi: she chatters at the window, tail twitching, then goes back to watching', ch.s === 'chatter' && back && tw > 3, `tail end moved ${tw} mm`);

      // The stolen seat: the desk chair, and off it when I sit down.
      await C(() => { __calm(); __put('pishi', [19.4, 3.0, 0.45], 'sit'); __me([16.5, 4.5, 0.45]); const r = Math.random; Math.random = () => 0; __loft.creatures.force('steal'); Math.random = r; });
      const onSeat = await until(p, () => __loft.creatures.pishi.state === 'seat', null, 15000);
      const seatAt = await C(() => [__loft.creatures.pishi.pos.x, -__loft.creatures.pishi.pos.z, __loft.creatures.pishi.pos.y]);
      await shot('pishi-seat', 'pishi', -1.6, 1.4, 0.45);
      check('pishi: she takes the desk chair for a nap', onSeat && Math.hypot(seatAt[0] - 20.47, seatAt[1] - 1.2) < 0.15 && seatAt[2] > 0.95, String(seatAt.map(v => v.toFixed(2))));
      await C(() => __loft.useDesk());
      const off = await until(p, () => !['seat', 'down'].includes(__loft.creatures.pishi.state) && __loft.creatures.pishi.onFloor, null, 6000);
      check('pishi: she hops off when I come to sit', off, await C(() => __loft.creatures.pishi.state));
      await C(() => __loft.leaveDesk());
      await p.waitForTimeout(1500);

      // The pen off the desk, and BH-22 putting it back.
      await C(() => { __calm(); __put('pishi', [19.6, 3.2, 0.45], 'sit'); __put('bh22', [18.6, 3.6, 0.45], 'pause', { timer: 120 }); __me([19.3, 1.6, 0.45], Math.PI / 2); __loft.creatures.force('knock'); });
      const upDesk = await until(p, () => __loft.creatures.pishi.state === 'knock', null, 12000);
      await p.waitForTimeout(2000);
      await shot('pishi-knock', 'pishi', -1.9, 0.4, 0.45);
      const fell = await until(p, () => ['floor', 'carry'].includes(__loft.creatures.pen), null, 6000);
      const going = await until(p, () => __loft.creatures.bh22.state === 'pen', null, 3000);
      const lies = await C(() => __loft.scene.getObjectByName('desk_pen').position.y);
      check('pishi: up by the keyboard she paws the pen off the desk; it lands on the floor', upDesk && fell && lies > PEN.fall[2] + 0.015, `${await C(() => __loft.creatures.pen)}, ${lies.toFixed(4)}`);
      const still = await C(() => __loft.creatures.moments.active);
      const home = await until(p, () => __loft.creatures.pen === 'home', null, 25000);
      const pen = await C(() => { const o = __loft.scene.getObjectByName('desk_pen'); return [o.position.x, -o.position.z, o.position.y]; });
      check('bh22: BH-22 rolls over, picks the pen up and puts it back on the desk', going && home && Math.hypot(pen[0] - PEN.home[0], pen[1] - PEN.home[1]) < 0.01, `${pen.map(v => v.toFixed(2))}, the knock's moment while it works: ${still}`);
      check('pishi: the knock and the pen are one moment', still === 'knock' && await until(p, () => __loft.creatures.moment === null, null, 5000));
      const bad = clipped(await walksOf(p));
      check('pishi: no furniture walked through', bad.length === 0, bad.slice(0, 3).join(' | '));
    }

    // ---------- their bodies ----------
    if (want('bodies')) {
      // Petted (sitting and leaning into the hand, or over on her side for a belly rub) and asleep: no part of either
      // goes under the floor, and she rests on it rather than hovering over it.
      const seen = {};
      for (const [who, at, sleep] of [['jessi', [4.0, 4.0, 0], 'nap'], ['pishi', [4.0, 6.0, 0], 'sunnap']]) {
        for (const [name, wants, state] of [['leaning', { lean: 1, blink: 0.7 }, 'petted'], ['belly rub', { roll: 1, blink: 0.7 }, 'petted'], ['asleep', {}, sleep]]) {
          await C(([w, at, wants, state]) => { __calm(); __put(w, at, state, { timer: 999 }); Object.assign(__loft.creatures[w].want, wants); }, [who, at, wants, state]);
          await p.waitForTimeout(2600);
          seen[`${who} ${name}`] = await C(w => { const a = __loft.creatures[w]; return +((a.body.lowest() - a.pos.y) * 1000).toFixed(1); }, who);
        }
        await C(w => { for (const k of ['lean', 'roll', 'blink']) __loft.creatures[w].want[k] = 0; }, who);
      }
      check('pets: petted, on their side and asleep, never under the floor and never above it', Object.values(seen).every(v => v > -2 && v < 5), JSON.stringify(seen));
      // Up from her nap and off, two metres over the flat floor, every frame: nothing of her under it, and a paw always
      // on it (failed before: rising out of the curl, a folded leg went 9 mm under).
      const walk = {};
      for (const [who, y] of [['jessi', 1.0], ['pishi', 1.75]]) {
        walk[who] = await C(async ([w, y]) => {
          __calm();
          const a = __loft.creatures[w];
          __put(w, [6.0, y, 0], 'wander', { timer: 999, speed: a.base });
          a.route = [a.pos.clone().set(8.0, 0, -y)];
          const lows = [];
          await new Promise(done => { const t0 = performance.now(); (function frame() { if (a.moving) lows.push((a.body.lowest() - a.pos.y) * 1000); if (performance.now() - t0 < 1800) requestAnimationFrame(frame); else done(); })(); });
          const at = lows.indexOf(Math.min(...lows));
          lows.sort((m, n) => m - n);
          return { n: lows.length, min: +lows[0].toFixed(1), at, p90: +lows[Math.floor(lows.length * 0.9)].toFixed(1) };
        }, [who, y]);
      }
      check('pets: walking, nothing under the floor and a paw always on it', Object.values(walk).every(v => v.n > 20 && v.min > -2 && v.p90 < 5), JSON.stringify(walk));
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
      const over = await until(p, () => __loft.creatures.moment === null && __loft.creatures.pen === 'floor', null, 15000);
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
      const spin = await until(p, () => __loft.creatures.jessi.state === 'nap' && __loft.creatures.jessi.spinT > 0, null, 12000);
      const f0 = await C(() => __loft.creatures.jessi.facing);
      await p.waitForTimeout(500);
      const f1 = await C(() => __loft.creatures.jessi.facing);
      check('jessi: she turns round and round before lying down', spin && Math.abs(f1 - f0) > 2, `${(f1 - f0).toFixed(2)} rad in half a second`);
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
      check('jessi: she comes and sits up begging beside me at the tea bar', begs);
      // The hard wag, and the tail chase.
      await C(() => { __put('jessi', [12.0, 11.0, 0], 'sniff', { timer: 60 }); __loft.creatures.force('wag'); });
      const wag = await C(() => ({ w: __loft.creatures.jessi.wag, s: __loft.creatures.jessi.state }));
      await p.waitForTimeout(200);
      check('jessi: back after a while away, she runs up wagging hard', (await C(() => __loft.creatures.jessi.wag)) === 2 && wag.s === 'follow', JSON.stringify(wag));
      await C(() => { __put('jessi', [12.0, 11.0, 0], 'sniff', { timer: 60 }); __loft.creatures.force('tail'); });
      const t0 = await C(() => __loft.creatures.jessi.facing);
      await p.waitForTimeout(1000);
      const t1 = await C(() => __loft.creatures.jessi.facing);
      const tailEnd = await until(p, () => __loft.creatures.jessi.state === 'happy', null, 6000);
      check('jessi: she chases her tail, round and round, then stops', t1 - t0 > 5 && tailEnd, `${(t1 - t0).toFixed(1)} rad in a second`);
      const bad = clipped(await walksOf(p));
      check('jessi: no furniture walked through', bad.length === 0, bad.slice(0, 3).join(' | '));
    }

    // ---------- BH-22 ----------
    if (want('bh22')) {
      await C(() => { __calm(); __me([8, 6, 0]); });
      // The foot of each leg against its wheel's hub, every frame from here on (failed before: up to 5 cm apart in a crouch).
      await C(() => {
        const r = __loft.creatures.bh22, v = r.pos.clone(), w = r.pos.clone();
        window.__ankles = { most: 0, frames: 0, in: '' };
        const look = () => {
          if (!window.__ankles) return;
          r.root.updateMatrixWorld(true);
          ['shin_L', 'shin_R'].forEach((n, i) => {
            const s = i ? -1 : 1, d = r.root.worldToLocal(r.body.getObjectByName(n).localToWorld(v.set(0, -0.0575, 0.018))).distanceTo(w.set(-s * 0.019, 0, 0).applyEuler(r.wheels[i].rotation).add(r.wheels[i].position));
            if (d > __ankles.most) Object.assign(__ankles, { most: d, in: r.state });
          });
          __ankles.frames++; requestAnimationFrame(look);
        };
        look();
      });
      const y0 = await C(() => { __put('bh22', [8.0, 8.0, -0.45], 'pause', { timer: 60 }); const y = __loft.creatures.bh22.pos.y; __loft.creatures.force('dance'); return y; });
      const moved = await C(() => new Promise(ok => {
        const r = __loft.creatures.bh22, from = r.pos.clone(), m = { low: 0, sway: 0, far: 0, frames: 0 }, look = () => {
          if (r.state !== 'dance') return ok({ ...m, off: Math.hypot(r.pos.x - from.x, r.pos.z - from.z) });
          m.low = Math.min(m.low, r.body.position.y); m.sway = Math.max(m.sway, Math.abs(r.body.rotation.z)); m.far = Math.max(m.far, Math.hypot(r.pos.x - from.x, r.pos.z - from.z)); m.frames++;
          requestAnimationFrame(look);
        };
        look();
      }));
      const y1 = await C(() => __loft.creatures.bh22.pos.y);
      check('bh22: it dances, bobbing, swaying and driving, then stands back down where it was', moved.frames > 20 && moved.low < -0.015 && moved.sway > 0.06 && moved.far > 0.08 && moved.off < 0.15 && Math.abs(y1 - y0) < 0.005, JSON.stringify({ ...moved, y0, y1 }));
      // Tag with Jessi: it goes after her, then keeps away till she stands right by it.
      const tag = (at, chasing) => C(([at, chasing]) => new Promise(done => { __put('bh22', [13.0, 9.5, 0], 'pause', { timer: 60 }); __put('jessi', at, 'sniff', { timer: 60 }); const K = __loft.creatures; K.tag(K.jessi, chasing, chasing ? 12 : 4, touched => done([touched, +K.bh22.pos.distanceTo(K.jessi.pos).toFixed(1)])); }), [at, chasing]);
      const [caught, gap] = await tag([15.5, 9.2, 0], true), [reached, far] = await tag([14.0, 9.2, 0], false);
      await C(() => __calm());
      check('bh22: in a game of tag it catches her, and gets well away from her when it is her turn', caught && gap <= 0.5 && !reached && far > 2, JSON.stringify([caught, gap, reached, far]));
      // Its tools come in a file of their own once the house is up, ready to draw: taking them for the first time builds nothing.
      const tools = await until(p, () => !!__loft.creatures.bh22.vacuum && !!__loft.creatures.bh22.hose, null, 30000);
      const kinds = () => C(() => {
        const { vacuum, hose } = __loft.creatures.bh22, seen = {};
        for (const g of [...vacuum.groups, ...hose.groups]) g.traverse(o => { if (o.material) seen[o.material.uuid] = [...(__loft.renderer.properties.get(o.material).programs?.keys() || [])]; });
        return seen;
      });
      await p.waitForTimeout(400);
      const had = await kinds();
      await C(() => { __put('bh22', [8.0, 6.0, 0], 'pause', { timer: 60 }); __loft.creatures.force('vacuum'); });
      const out = await until(p, () => __loft.creatures.bh22.vacuum.k === 1, null, 8000);
      await p.waitForTimeout(2500);
      const vac = await C(() => { const r = __loft.creatures.bh22; return { s: r.state, at: [r.pos.x, r.pos.z] }; });
      // A pet on its top, as it says where that is: level enough to sit on, and never far from its middle.
      const ride = await C(() => new Promise(done => {
        const K = __loft.creatures, r = K.bh22, at = r.pos.clone(), turn = r.root.quaternion.clone(), m = { low: 9, high: 0, off: 0, tilt: 0, n: 0 }, end = performance.now() + 5000;
        const look = () => {
          K.perch(at, turn); const up = at.clone().set(0, 1, 0).applyQuaternion(turn).y;
          m.n++; m.low = Math.min(m.low, at.y - r.pos.y); m.high = Math.max(m.high, at.y - r.pos.y); m.off = Math.max(m.off, Math.hypot(at.x - r.pos.x, at.z - r.pos.z)); m.tilt = Math.max(m.tilt, Math.acos(Math.min(1, up)));
          if (performance.now() < end) return requestAnimationFrame(look);
          K.rider(null); done(m);
        };
        K.rider(K.pishi); setTimeout(look, 1200);
      }));
      check('bh22: with someone riding on it, its top stays level under her', ride.n > 20 && ride.low > 0.27 && ride.high < 0.33 && ride.off < 0.06 && ride.tilt < 0.16, JSON.stringify(ride));
      await shot('bh22-vacuum', 'bh22', 0.8, -2.0, 0);
      const vacEnd = await until(p, () => __loft.creatures.bh22.state === 'pause', null, 60000);
      const away = await C(() => __loft.creatures.bh22.vacuum.k);
      check('bh22: its floor tool comes out, it vacuums its lanes, and the tool goes away', out && vac.s === 'vacuum' && vacEnd && away === 0, JSON.stringify([vac, away]));
      await C(() => { __put('bh22', [14.8, 12.0, 0], 'pause', { timer: 60 }); __me([14.6, 11.4, 0], -0.4); __loft.creatures.force('water'); });
      const pouring = await until(p, () => __loft.creatures.bh22.waterT > 1 && __loft.creatures.bh22.hose.pouring, null, 25000);
      // The hose itself, not only its spout: a bead every centimetre or so, each with a shape (failed before: beads of nothing).
      const beads = await C(() => __loft.creatures.bh22.hose.groups[0].children.filter(o => o.isInstancedMesh).map(o => [o.count, o.geometry.attributes.position?.count || 0]));
      await shot('bh22-water', 'bh22', -1.6, -1.2, 0);
      const waterEnd = await until(p, () => __loft.creatures.bh22.state === 'pause', null, 12000);
      const plant = await C(() => __loft.creatures.bh22.plant?.name);
      check('bh22: it waters the nearest plant from beside the pot', pouring && waterEnd && plant === 'piano_plant' && beads.length > 0 && beads.every(([n, v]) => n > 25 && v > 20), JSON.stringify([plant, beads]));
      const built = Object.entries(await kinds()).filter(([m, keys]) => !had[m].length || keys.some(k => !had[m].includes(k))).length;
      check('bh22: its tools are fetched after the house is up and drawn for the first time without building a shader', tools && built === 0, String([tools, built, Object.keys(had).length]));
      // That file late, then missing: it does something else, and nothing goes wrong.
      const q = await ctx.newPage(), threw = [];
      let drop = null;
      q.on('pageerror', e => threw.push(e.message));
      await q.route('**/assets/bh22tools.glb', route => { drop = () => route.abort(); });
      await q.goto(`${BASE}/?auto&q=low`);
      await q.waitForFunction(() => window.__loft?.creatures.bh22.legs && __loft.renderer.info.render.calls > 0, null, { timeout: 120000 });
      await lanes(q);
      const without = () => q.evaluate(async () => {
        const r = __loft.creatures.bh22, seen = [];
        for (const id of ['vacuum', 'water']) { Object.assign(r, { route: [], then: null, state: 'pause', timer: 60 }); r.pos.set(8, 0, -6); __loft.creatures.force(id); await new Promise(ok => { const t0 = Date.now(), w = () => (r.state !== id || Date.now() - t0 > 25000 ? ok() : setTimeout(w, 100)); w(); }); seen.push(r.state); }
        return seen;
      });
      // Asked for some time after the house is up: waited for here.
      for (let i = 0; !drop && i < 300; i++) await q.waitForTimeout(100);
      const late = await without();
      drop?.();
      await q.waitForTimeout(300);
      const missing = await without();
      check('bh22: with its tools late or missing it does something else, without an error', !!drop && [...late, ...missing].every(x => x !== 'vacuum' && x !== 'water') && !threw.length, JSON.stringify({ late, missing, threw }));
      await q.close();
      // On its rounds from the tea bar its next stop is the window seat, past the edge of the lounge pit (it used to sink in there for good).
      const round = await C(at => new Promise(ok => {
        __calm();
        const r = __loft.creatures.bh22, rnd = Math.random, t0 = performance.now();
        __put('bh22', at, 'pause', { timer: 0, stops: 5 }); Math.random = () => 0.19;
        const out = { low: 9, there: false }, look = () => {
          if (r.route.length || r.pending) Math.random = rnd;
          out.low = Math.min(out.low, r.pos.y); out.at = [r.pos.x, -r.pos.z, r.pos.y].map(v => +v.toFixed(2));
          const s = (performance.now() - t0) / 1000;
          if ((s > 2 && !r.route.length && !r.pending && r.state === 'pause') || s > 40) { Math.random = rnd; return ok({ ...out, s: +s.toFixed(1) }); }
          requestAnimationFrame(look);
        };
        look();
      }), [14.6, 9.4, 0]);
      check('bh22: from the tea bar to the window it keeps off the edge of the lounge pit and gets there', round.low > -0.01 && Math.hypot(round.at[0] - W.spots.window[0], round.at[1] - W.spots.window[1]) < 0.3, JSON.stringify(round));
      // Its body missing and its tools there: the house goes on, and nothing glows over its empty dock.
      const e = await ctx.newPage(), broke = [];
      e.on('pageerror', x => broke.push(x.message));
      await e.route('**/assets/bh22.glb', r => r.abort());
      await e.goto(`${BASE}/?auto&q=low`);
      await e.waitForFunction(() => window.__loft?.creatures.pishi.body && __loft.renderer.info.render.calls > 0, null, { timeout: 120000 });
      const empty = await e.evaluate(async () => {
        const L = __loft, frames = n => new Promise(ok => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : ok()); f(); });
        await new Promise(ok => setTimeout(ok, 4000));
        const from = L.renderer.info.render.frame; await frames(20);
        const lit = []; L.scene.traverseVisible(o => { if (/^bh22_(charge|gauge)$/.test(o.name)) lit.push(o.name); });
        return { drawn: L.renderer.info.render.frame - from, state: L.creatures.bh22.state, lit, tools: !!(L.creatures.bh22.vacuum || L.creatures.bh22.hose) };
      });
      check('bh22: with its body missing the house goes on, without its tools and with nothing over its dock', empty.drawn >= 15 && empty.state === 'dock' && !empty.lit.length && !empty.tools && !broke.length, JSON.stringify({ ...empty, broke: broke.slice(0, 2) }));
      await e.close();
      await C(() => { __put('bh22', [8.0, 14.2, 0], 'pause', { timer: 60 }); __me([9.5, 14.4, 0]); __loft.creatures.force('scope'); });
      const atScope = await until(p, () => __loft.creatures.bh22.atScope, null, 20000);
      const up = await until(p, () => { const d = __loft.creatures.bh22.dome; return d.getWorldDirection(d.position.clone()).y > 0.3; }, null, 4000);
      check('bh22: out on the balcony at the telescope, looking up', atScope && up);
      await C(() => { __loft.creatures.hour = 23.5; __put('bh22', __loft.meta.points.bh22_dock, 'dock'); });
      await p.waitForTimeout(600);
      const night = await C(() => { const r = __loft.creatures.bh22; return { k: r.eyeMat.color.r / r.eyeLit.r, eye: r.eye.scale.y }; });
      await C(() => { __loft.creatures.hour = 12; });
      await p.waitForTimeout(300);
      const day = await C(() => { const r = __loft.creatures.bh22; return { k: r.eyeMat.color.r / r.eyeLit.r }; });
      await C(() => { __loft.creatures.hour = null; });
      check('bh22: docked at night it runs low on power, eyes dimmed, and wakes bright', night.k < 0.4 && night.eye < 0.5 && Math.abs(day.k - 1) < 0.01, JSON.stringify({ night, day }));
      // Everything that crouches, bows or jumps, one after the other.
      for (const id of ['holo', 'greet', 'b_pet', 'bump', 'fan']) { await C(k => { __calm(); __me([14, 9, 0]); __put('bh22', [14.8, 9.6, 0], 'pause', { timer: 60 }); __loft.creatures.start(k); }, id); await p.waitForTimeout(2600); }
      const ankles = await C(() => { const a = window.__ankles; window.__ankles = null; return a; });
      check('bh22: its legs meet their wheels in everything it does', ankles.frames > 300 && ankles.most < 0.001, `${(ankles.most * 1000).toFixed(2)} mm ${ankles.in}, ${ankles.frames} frames`);
      const bad = clipped(await walksOf(p));
      check('bh22: no furniture rolled through', bad.length === 0, bad.slice(0, 3).join(' | '));
    }

    // ---------- greeted where they are ----------
    if (want('greet')) {
      const near = async at => { await C(at => __me(at), at); await p.waitForTimeout(500); return C(() => ({ id: __loft.near, says: document.getElementById('prompt').classList.contains('on') ? document.getElementById('prompt').lastChild.nodeValue : null })); };
      const dock = [W.points.bh22_dock[0] + 1.0, W.points.bh22_dock[1], 0], bed = [W.points.jessi_bed[0], W.points.jessi_bed[1] - 0.9, 0];
      for (const [who, name, at] of [['bh22', "BH-22's dock", dock], ['jessi', "Jessi's bed", bed], ['pishi', "Pishi's tree", [...TREE.reach, 0]]]) {
        await C(() => { __put('bh22', [12.0, 9.6, 0], 'pause'); __put('jessi', [15.0, 11.4, 0], 'sit'); __put('pishi', [9.6, 9.0, 0], 'sit'); });
        const r = await near(at);
        check(`greet: at ${name} with ${who === 'bh22' ? 'BH-22' : 'her'} somewhere else, nothing offers to talk or pet`, !['bh22', 'jessi', 'pishi'].includes(r.id) && !/BH-22|Jessi|Pishi/.test(r.says || ''), JSON.stringify(r));
      }
      for (const [who, says] of [['bh22', /BH-22/], ['jessi', /Jessi/], ['pishi', /Pishi/]]) {
        await C(who => { __calm(); __put(who, [13.4, 11.1, 0], who === 'bh22' ? 'pause' : 'sit'); }, who);
        const r = await near([12.8, 11.1, 0]);
        check(`greet: ${who} beside me out on the floor is offered`, r.id === who && says.test(r.says || ''), JSON.stringify(r));
      }
      await C(() => { __calm(); });
      const r = await near(dock);
      await p.screenshot({ path: path.join(OUT, 'greet-dock.png') });
      await p.keyboard.press('e');
      const said = await until(p, () => ['talk', 'petted', 'play'].includes(__loft.creatures.bh22.state), null, 4000);
      check('greet: BH-22 home in its dock is offered beside it, and answers', r.id === 'bh22' && said, JSON.stringify(r));
      await C(() => __calm());
    }
    if (want('solid') || want('pass') || want('way')) await follow(p);
    // ---------- BH-22 is solid, and gives way: nobody is ever inside anybody, and nobody is pushed ----------
    if (want('solid')) {
      await solid(p, '');
      // With a rail, a wall or a step at my back, right across its way: I am not moved, and it goes round me.
      for (const [name, me, from, to] of [
        ['the mezzanine rail', [5.6, 4.1, 3], [5.6, 2.4, 3], [5.6, 4.1, 3]], ['the mezzanine corner', [10.85, 3.6, 3], [10.98, 1.2, 3], [10.98, 3.6, 3]],
        ['the window seat', [9, 14.6, 0], [7.2, 14.4, 0], [10.6, 14.4, 0]], ['the stools', [15.45, 6.95, 0], [16.4, 6.6, 0], [13.9, 6.4, 0]],
        ['the balcony rail', [10, 17.6, 0], [10, 16, 0], [10, 17.6, 0]], ['the foot of the stairs', [1.0, 8.9, 0], [2.0, 9.6, 0], [0.9, 8.6, 0]],
      ]) {
        await C(([me, from]) => { __put('bh22', from, 'pause'); __me(me); }, [me, from]);
        await p.waitForTimeout(500);
        const was = await C(() => [__loft.pos.x, -__loft.pos.z]);
        await C(to => { __see(); __roll(to); }, to);
        await until(p, () => window.__there, null, 20000);
        const r = await C(() => __seen());
        check(`solid: rolling across ${name} where I stand, it never touches me, I do not move, and it is done in the end`, r.near >= TOUCH && !r.inside && away(r.me, was) < 0.03 && r.there, JSON.stringify(r));
      }
      const bad = clipped(await walksOf(p));
      check('solid: no furniture rolled through', bad.length === 0, bad.slice(0, 3).join(' | '));
      check('solid: no error', errs.length === 0, errs.slice(0, 3).join(' | '));
    }
    // ---------- the narrow place beside the glass case ----------
    if (want('pass')) {
      await walksOf(p);
      // Head on with it on its way home, I walk into it for a while and stop there: what it left its way for, it finds a way back to.
      for (const [y, push] of [[6.4, 800], [6.6, 1500], [6.5, 2500], [6.6, 4000]]) {
        await C(y => { __put('bh22', [7.0, 6.5, 0], 'pause'); __me([5.0, y, 0], -Math.PI / 2); }, y);
        await p.waitForTimeout(400);
        await C(() => { __see(); __roll([3.2, 6.5, 0]); });
        await p.keyboard.down('w'); await p.waitForTimeout(push); await p.keyboard.up('w');
        const done = await until(p, () => window.__there, null, 20000);
        const r = await C(() => __seen()), bad = clipped(await walksOf(p));
        check(`pass: BH-22 on its way past the glass case, walked into for ${push / 1000} s: it goes on or gives up, never through the case`, done && !bad.length && !r.inside, bad[0] || JSON.stringify(r));
      }
      // The same head on while it is off to look through the telescope: it rolls aside for me there too.
      await C(() => { __put('bh22', [3.6, 6.5, 0], 'pause'); __me([7.2, 6.5, 0], Math.PI / 2); });
      await p.waitForTimeout(400);
      await C(() => { __see(); __loft.creatures.force('scope'); });
      await p.keyboard.down('w');
      const t0 = Date.now(), past = await until(p, () => __loft.pos.x < 4.2, null, 12000), took = (Date.now() - t0) / 1000;
      await p.keyboard.up('w');
      const met = await C(() => __seen());
      check('pass: met on its way to the telescope it makes way, and I am past it in a few seconds', past && took < 5 && !met.inside, `${took.toFixed(1)} s ${JSON.stringify(met)}`);
      const there = await until(p, () => __loft.creatures.bh22.atScope, null, 30000), bad = clipped(await walksOf(p));
      check('pass: and it still gets to the telescope, through no furniture', there && !bad.length, bad[0] || '');
    }
    // ---------- BH-22 makes way: seats, the desk, walks by click, and clicks on it ----------
    if (want('way')) {
      const seat = id => W.interact.find(i => i.id === id);
      for (const [id, side] of [['stool'], ['couch_east'], ['mezz_bean1'], ['couch_south', [3.9, 9.6, -0.45]]]) {
        const { at } = seat(id);
        await C(at => { __put('bh22', [14.6, 9.0, 0], 'pause'); __me(at); window.__rand = Math.random; Math.random = () => 0.1; }, side || at);
        await p.waitForTimeout(400);
        await C(id => __loft.act(id), id);
        const pours = await until(p, () => __loft.creatures.bh22.state === 'tea', null, 4000);
        await C(() => { Math.random = window.__rand; });
        const came = pours && await until(p, () => { const b = __loft.creatures.bh22; return b.cup.visible && !b.pending && !b.route.length && b.pos.distanceTo(__loft.pos) < 2.2; }, null, 60000);
        await C(() => { __see(); __loft.stand(); });
        await until(p, () => __loft.mode === 'walk', null, 5000);
        await p.waitForTimeout(500);
        const r = await C(() => __seen());
        check(`way: BH-22's tea at the ${id}${side ? ', sat down on from its end,' : ''} comes beside me, and I stand up onto clear floor`, came && !r.inside && r.near >= TOUCH && away(r.me, at) < 0.05 && r.mode === 'walk', JSON.stringify(r));
      }
      // It stands right where I sit down from and stand up to: it rolls clear first, then I sit; and the same leaving the desk.
      for (const id of ['window_seat', 'couch_north', 'read_chair']) {
        const { at } = seat(id), side = id === 'couch_north' ? [-0.6, 0] : [0.6, 0];
        await C(([at, side]) => { __put('bh22', at, 'pause'); __me([at[0] + side[0], at[1] + side[1], at[2]]); }, [at, side]);
        await p.waitForTimeout(400);
        await C(id => { __see(); window.__rand = Math.random; Math.random = () => 0.99; __loft.act(id); }, id);
        await p.waitForTimeout(2600);
        await C(() => { Math.random = window.__rand; });
        const down = await C(() => __seen());
        await C(() => { __see(); __loft.stand(); });
        await until(p, () => __loft.mode === 'walk', null, 5000);
        const up = await C(() => __seen());
        check(`way: BH-22 on the spot in front of the ${id}: it rolls clear, I sit and stand up again`, down.mode === 'sit' && !down.inside && up.mode === 'walk' && !up.inside && away(up.me, at) < 0.05, JSON.stringify([down, up]));
      }
      await C(() => { __put('bh22', __loft.meta.points.desk_use, 'pause'); __me([19.0, 1.7, 0.45]); });
      await p.waitForTimeout(300);
      await C(() => __loft.useDesk());
      await p.waitForTimeout(1500);
      await C(() => { __see(); __loft.leaveDesk(); });
      await until(p, () => __loft.mode === 'walk', null, 6000);
      const left = await C(() => __seen());
      check('way: BH-22 on the spot I leave the desk to: it is clear of it by then', left.mode === 'walk' && !left.inside && left.near >= TOUCH && away(left.me, W.points.desk_use) < 0.05, JSON.stringify(left));

      // Walks by click: round it on the open floor, and where it fills the way it makes way.
      for (const [name, me, bot, to, ms] of [
        ['on the open floor', [12.8, 9.6, 0], [12.8, 11.1, 0], [12.8, 12.9, 0], 5000], ['on the steps down to the lounge', [10.6, 10.3, 0], [9.3, 10.3, -0.3], [7.7, 10.3, -0.45], 6000],
        ['in the balcony door', [11.7, 13.4, 0], [11.7, 15.1, 0], [11.7, 16.6, 0], 8000], ['between the couch and its table', [5.2, 8.9, -0.45], [5.2, 10.4, -0.45], [5.2, 11.5, -0.45], 9000],
        ['on the stairs', [0.8, 8.9, 0], [0.8, 6.8, 1.125], [2.2, 3.6, 3], 12000],
      ]) {
        await C(([me, bot]) => { __put('bh22', bot, 'pause'); __me(me); }, [me, bot]);
        await p.waitForTimeout(500);
        await C(to => { __see(); __loft.walkTo(...to); }, to);
        await until(p, () => __loft.route > 0, null, 2000);
        const got = await until(p, to => __loft.route === 0 && Math.hypot(__loft.pos.x - to[0], -__loft.pos.z - to[1]) < 0.5, to, ms);
        const r = await C(() => __seen());
        check(`way: a walk by click past BH-22 ${name} gets there`, got && !r.inside && r.near >= TOUCH - 0.02, JSON.stringify(r));
        await p.keyboard.press('w');
      }

      // A click on it, with the mouse, from wherever I can see it: I end up beside it and it answers.
      for (const [name, me, bot, state] of [['in its dock, from the north', [1.0, 9.0, 0], W.points.bh22_dock, 'dock'], ['in its dock, from the east', [3.6, 5.9, 0], W.points.bh22_dock, 'dock'],
        ['beside the studio sofa', [14.6, 2.4, 0.45], [12.6, 4.0, 0.45], 'pause'], ['behind the glass case', [4.6, 5.0, 0], [6.2, 5.6, 0], 'pause'], ['on its way across the room', [12.0, 8.9, 0], [14.5, 9.4, 0], 'roll'], ['down in the lounge, from the mezzanine', [8.0, 4.0, 3], [7.4, 10.2, -0.45], 'pause']]) {
        await C(([me, bot, state]) => { __put('bh22', bot, state === 'roll' ? 'pause' : state); __me(me); __see(); }, [me, bot, state]);
        let clicked = false;
        for (let k = 0; k < 16 && !clicked; k++) {
          await C(k => { __loft.yaw = k * Math.PI / 8; }, k);
          await p.waitForTimeout(650);
          const at = await C(() => { const L = __loft, v = L.creatures.bh22.pos.clone(); v.y += 0.24; v.project(L.camera); return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight, z: v.z }; });
          if (at.z > 1 || at.x < 40 || at.x > 1240 || at.y < 40 || at.y > 760) continue;
          await C(() => __see());
          // It rolls off as the click lands, not before: on a busy machine it was gone from under the mouse by then.
          if (state === 'roll') await C(() => addEventListener('pointerup', () => __roll([16.0, 12.0, 0]), { capture: true, once: true }));
          await p.mouse.click(at.x, at.y);
          clicked = await until(p, () => __loft.route > 0, null, 700);
        }
        const answered = clicked && await until(p, () => ['talk', 'petted', 'play', 'story'].includes(__loft.creatures.bh22.state), null, 20000);
        const r = await C(() => __seen());
        check(`way: a click on BH-22 ${name} walks me up beside it and it answers`, answered && r.apart <= 1.1 && !r.inside, JSON.stringify(r));
        await p.keyboard.press('w');
        await C(() => __calm());
      }
      // It was put down in the balcony's doorway with the door shut.
      const bad = clipped(await walksOf(p)).filter(x => !x.includes('slider_slide'));
      check('way: no furniture rolled through', bad.length === 0, bad.slice(0, 3).join(' | '));
      check('way: no error', errs.length === 0, errs.slice(0, 3).join(' | '));
    }

    // ---------- its story by the fire ----------
    if (want('story')) {
      await C(() => __calm());
      // Sat down by the fire from every place its seat is offered at (a hand's breadth apart), the story comes: BH-22 finds
      // its way over each time, and at the last of each seat it is told.
      const things = makeInteract(W.interact), walls = makeCollision(W);
      for (const it of W.interact.filter(i => i.seat && byFire(...i.at))) {
        const from = [], none = [];
        for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) {
          const at = [it.at[0] + i * 0.2, it.at[1] + j * 0.2, it.at[2]], me = b2t(...at), put = { ...me };
          walls.pushOut(put, put.y);
          if (Math.hypot(put.x - me.x, put.z - me.z) < 1e-3 && things.nearest(me)?.id === it.id) from.push(at);
        }
        for (const at of from) {
          await C(at => { __put('bh22', [7.6, 10.2, -0.45], 'pause'); __me(at); }, at);
          await p.waitForTimeout(150);
          const got = await C(id => new Promise(done => {
            const b = __loft.creatures.bh22, rand = Math.random, t0 = performance.now();
            let asked = false;
            Math.random = () => 0.99;
            __loft.act(id);
            (function look() {
              asked ||= b.state === 'toStory';
              if (!(asked && (b.state !== 'toStory' || (!b.pending && b.route.length))) && performance.now() - t0 < 5000) return requestAnimationFrame(look);
              Math.random = rand;
              done(['toStory', 'story'].includes(b.state) ? null : asked ? 'no way' : 'never asked');
            })();
          }), it.id);
          if (got) none.push(`${got} from ${at.map(v => +v.toFixed(2)).join()}`);
          const last = at === from.at(-1), told = !last || await until(p, () => __loft.creatures.bh22.state === 'story', null, 20000);
          if (!told) none.push('not told');
          await C(() => __loft.stand());
          await until(p, () => __loft.mode === 'walk', null, 5000);
        }
        check(`story: BH-22 comes with a story to the ${it.id} wherever I sat down on it from`, from.length > 5 && !none.length, none.length ? `${none.length} of ${from.length}: ${none.slice(0, 4).join(' | ')}` : `${from.length} places`);
      }
      const bad = clipped(await walksOf(p));
      check('story: no furniture rolled through', bad.length === 0, bad.slice(0, 3).join(' | '));
    }

    // ---------- on a rug ----------
    if (want('rugs')) {
      // The pets and BH-22 walk the last hand's breadth to where they are looked at, as they always come to a place.
      await C(() => { __calm(); __me([8, 6.4, 0]); });
      await C(async () => {
        const THREE = await import('three'), L = __loft, blobs = [];
        L.scene.traverse(o => { if (o.geometry?.type === 'CircleGeometry' && o.renderOrder === 1 && Math.abs(o.rotation.x + Math.PI / 2) < 1e-6) blobs.push(o); });
        // The highest thing of the house itself within a hand's breadth of the floor at (x, y).
        const house = L.scene.children.filter(o => o.name === 'Scene' && o !== L.me.root), ray = new THREE.Raycaster();
        const topAt = (x, y, z) => { ray.set(new THREE.Vector3(x, z + 0.1, -y), new THREE.Vector3(0, -1, 0)); ray.far = 0.2; return Math.max(-9, ...house.flatMap(o => ray.intersectObject(o, true)).map(h => h.point.y)); };
        window.__stood = (who, [x, y, z]) => {
          const root = who === 'me' ? L.me.root : L.creatures[who].root, v = new THREE.Vector3();
          // How far each of their shadows is over what lies under its middle and all round it.
          const clear = blobs.filter(b => b.visible && Math.hypot(b.position.x - x, b.position.z + y) < 0.5).map(b => {
            let under = -9; for (let k = 0; k < 17; k++) { const r = k ? b.geometry.parameters.radius * 0.9 : 0, a = k * Math.PI / 8; under = Math.max(under, topAt(b.position.x + Math.cos(a) * r, -b.position.z + Math.sin(a) * r, z)); }
            return b.position.y - under;
          });
          const foot = who === 'me' ? Math.min(...['foot_l', 'foot_r'].map(n => L.me.bones[n].getWorldPosition(v).y)) : root.position.y;
          return { top: topAt(x, y, z), foot, shadow: Math.min(...clear) };
        };
        // Every such shadow drawn or not, and where the one under me is on the screen.
        window.__shown = on => { for (const b of blobs) b.layers.mask = on ? 1 : 0; const v = L.me.root.position.clone().project(L.camera); return { x: Math.round((v.x + 1) / 2 * innerWidth), y: Math.round((1 - v.y) / 2 * innerHeight) }; };
        window.__shadesAt = p => blobs.filter(b => b.visible && b.material.opacity > 0 && Math.hypot(b.position.x - p.x, b.position.z - p.z) < 0.6).length;
      });
      const flat = {}, off = { me: [6.4, 6.0, 0], pishi: [6.4, 6.0, 0], jessi: [6.4, 6.0, 0], bh22: [6.4, 6.0, 0] };
      const stand = async (who, at) => { await C(([who, at]) => { __calm(); __me([8, 6.4, 0]); if (who === 'me') { __me(at); return; } __put(who, [at[0] - 0.25, at[1], at[2]], who === 'bh22' ? 'pause' : 'sit'); __loft.creatures[who].route = [__loft.pos.clone().set(at[0], at[2], -at[1])]; }, [who, at]); await p.waitForTimeout(700); return C(([who, at]) => __stood(who, at), [who, at]); };
      // On the bare floor: how high my ankle is over what I stand on, and that everyone's shadow is clear of it.
      for (const who of Object.keys(off)) { const r = await stand(who, off[who]); flat[who] = r.foot - r.top; }
      for (const [rug, at, edge] of [['the studio rug', [19.45, 2.35, 0.45], [18.8, 2.35, 0.45]], ['the lounge rug', [3.7, 9.0, -0.45], [7.2, 9.4, -0.45]], ['the mezzanine rug', [3.7, 2.1, 3], [4.7, 1.75, 3]], ['the welcome mat', [2.55, 0.5, 0], [2.0, 0.95, 0]]]) for (const who of Object.keys(off)) {
        const r = await stand(who, at), e = await stand(who, edge);
        check(`rugs: ${who === 'me' ? 'I stand' : who + ' stands'} on ${rug}, not in it, the shadow clear of it there and at its edge`, Math.abs(r.foot - r.top - flat[who]) < 0.004 && Math.min(r.shadow, e.shadow) > 0.008, JSON.stringify({ sunk: +(flat[who] - (r.foot - r.top)).toFixed(4), shadow: +r.shadow.toFixed(4), edge: +e.shadow.toFixed(4) }));
      }
      // Over its edge at a walk: up it as up a slope, never in one jump.
      await C(() => { __calm(); __me([2.75, 8.7, -0.45], -Math.PI / 2); });
      await p.waitForTimeout(500);
      await C(() => { const L = __loft, at = L.pos.clone(); window.__rise = { jump: 0, up: 0, x: at.x }; (function f() { const e = window.__rise; if (!e) return; e.jump = Math.max(e.jump, Math.abs(L.pos.y - at.y) - 0.15 * Math.hypot(L.pos.x - at.x, L.pos.z - at.z)); at.copy(L.pos); e.x = at.x; e.up = at.y + 0.45; requestAnimationFrame(f); })(); });
      await p.keyboard.down('w'); const on = await p.waitForFunction(() => window.__rise.x > 3.7, null, { timeout: 8000 }).catch(() => null); await p.keyboard.up('w');
      const rise = await C(() => { const e = window.__rise; window.__rise = null; return e; });
      check('rugs: walking onto the lounge rug I go up onto it without a jump', !!on && rise.jump < 0.003 && Math.abs(rise.up - 0.012) < 0.003, JSON.stringify(rise));
      // At the desk my body is not drawn, so no shadow of it may lie on the rug under the chair.
      await C(() => { __calm(); __loft.useDesk(); });
      const sat = await until(p, () => __loft.mode === 'desk' && !__loft.headVisible, null, 15000);
      await p.waitForTimeout(300);
      const left = await C(() => __shadesAt(__loft.me.root.position));
      check('rugs: sat at the desk, my body out of sight, my shadow is gone with it', sat && left === 0, `${left} left`);
      // The same black on low, drawn straight to the screen, and on high: how much light my shadow takes in its middle.
      await C(() => __loft.leaveDesk());
      await until(p, () => __loft.mode === 'walk', null, 6000);
      await C(() => { const s = document.createElement('style'); s.id = 'bare'; s.textContent = 'body > *:not(canvas):not(:has(canvas)) { visibility: hidden !important }'; document.head.append(s); __me([6.4, 6.0, 0], 0); __loft.me.root.traverse(o => { if (o.isMesh) { o.userData.was = o.layers.mask; o.layers.mask = 0; } }); });
      const takes = {};
      for (const q of ['low', 'high']) {
        await C(q => __loft.setQuality(q), q);
        await p.waitForTimeout(2500);
        const lit = [];
        for (const on of [true, false]) {
          const at = await C(on => __shown(on), on);
          await p.waitForTimeout(300);
          const png = (await p.screenshot({ clip: { x: at.x - 5, y: at.y - 5, width: 10, height: 10 } })).toString('base64');
          lit.push(await C(async s => { const i = new Image(); i.src = `data:image/png;base64,${s}`; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0); return g.getImageData(0, 0, c.width, c.height).data.reduce((t, v, k) => t + (k % 4 < 3 ? v : 0), 0); }, png));
        }
        takes[q] = +(lit[0] / lit[1]).toFixed(3);
      }
      await C(() => { __shown(true); document.getElementById('bare').remove(); __loft.me.root.traverse(o => { if (o.isMesh) o.layers.mask = o.userData.was; }); });
      check('rugs: my shadow takes as much light on the low setting as on high', takes.high < 0.9 && Math.abs(takes.low - takes.high) < 0.1, JSON.stringify(takes));
      check('rugs: no error', errs.length === 0, errs.slice(0, 3).join(' | '));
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

    // The same with the physics engine blocked, once the first page is closed: two houses drawing at once load too slowly.
    if (want('solid')) {
      const plain = await open(b, DESK, false);
      await follow(plain.p);
      check('solid: with the physics engine blocked the house runs on its own boxes', await plain.p.evaluate(() => __loft.physics) === 'boxes');
      await solid(plain.p, ', no physics engine');
      await plain.ctx.close();
    }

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
      await q.evaluate(() => { __put('bh22', [8.0, 8.0, -0.45], 'pause', { timer: 60 }); __loft.creatures.force('dance'); });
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
