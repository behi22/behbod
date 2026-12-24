import { FIRE, byTheFire, outOfStep } from './pure/together.js';
import { makeBallgame } from './ballgame.js';
import { makeTag } from './tag.js';
import { makeRide } from './ride.js';

// What Pishi, Jessi and BH-22 do together, one thing at a time and minutes apart (pure/moments.js has the clock): asleep side by
// side at the fire, BH-22 bringing Jessi her ball (ballgame.js), tag (tag.js) and Pishi's ride on BH-22 (ride.js). Each is told as a story, step after step, and
// is over for whoever something else takes away in the middle of it (I pet her, the treat jar, an errand): she goes on with that, the
// others with their day.
//   cat: Pishi's own stories (pishi.js); dog, bot: what Jessi and BH-22 can be told (creatures.js); free: { pishi, jessi, bh22 };
//   petting(): whether my hand is on one of them.
const at = v => [v.x, -v.z, v.y], rnd = (a, b) => a + Math.random() * (b - a);

export function makeTogether({ pishi, jessi, r2, moves, cat, dog, bot, free, petting, goTo, groundAt }) {
  let now = 0, ctx = null, on = null;
  const HERS = { pishi, jessi }, waits = [], sleepy = { pishi: ['tofire', 'sunnap'], jessi: ['tofire', 'nap'] };

  // `states`: what each of them is in while it goes on, by name.
  function begin(id, states) {
    const g = on = { id, in: { ...states }, of: Object.keys(states).length, told: {} };
    // A step that only goes on while the story does.
    g.step = go => new Promise(done => go(v => { if (on === g) done(v); }));
    g.wait = secs => g.step(done => waits.push({ g, at: now + secs, done }));
    g.until = async ready => { while (!ready()) await g.wait(0.05); };
    g.ctx = () => ctx;
    return g;
  }
  function end() {
    const g = on;
    on = null;
    // Whoever was only on her way there goes about her day; asleep, she sleeps on.
    for (const [who, s] of Object.entries(g?.told || {})) if (g.in[who] && s.state !== 'nap' && HERS[who].state === 'tofire') s.off();
    waits.length = 0;
    g?.over?.();
  }
  // The two may lie or play close by each other: she does not hiss and run from her until they are apart again.
  function friends() { pishi.friend = true; }

  // ---------- asleep by the fire ----------
  // The one who is nearer goes first; the other sees her go and follows. Whoever comes second finds out there where there is room.
  function fireside() {
    const g = begin('fireside', sleepy), far = a => Math.hypot(a.pos.x - FIRE.x, a.pos.z + FIRE.at[0]);
    friends();
    const [first, second] = [pishi, jessi].sort((a, b) => far(a) - far(b));
    g.lies = {};
    toFire(g, first, 0); toFire(g, second, 2.5);
  }
  const others = me => [ctx.mode === 'walk' && ctx.player, r2.here && r2.pos].filter(p => p && Math.abs(p.y - me.pos.y) < 0.6).map(at);
  async function toFire(g, a, secs) {
    const who = a === pishi ? 'pishi' : 'jessi', mate = a === pishi ? jessi : pishi, s = g.told[who] = a === pishi ? cat.begin('tofire') : dog.begin('tofire');
    if (secs) { await s.face(Math.atan2(mate.pos.x - a.pos.x, mate.pos.z - a.pos.z)); await s.wait(secs); }
    // Looked for anew once she is there: taken by then, she goes on to the next.
    let place = null;
    for (let i = 0; i < 4; i++) {
      const to = byTheFire(who, g.lies[who === 'pishi' ? 'jessi' : 'pishi'] || null, others(a));
      if (!to) break;
      if (place && Math.hypot(place[0] - to[0], place[1] - to[1]) < 0.05) break;
      g.lies[who] = place = to;
      if (!await s.go(to, BRISK)) { place = null; break; }
    }
    if (!place || on !== g) { delete g.lies[who]; s.off(); return; }
    await s.face(FIRE[who]);
    const alone = !(mate.sleepK > 0.5);
    // One of them stays a while longer than the other.
    s.sleep(rnd(60, 80) + (alone ? 0 : 14), alone);
  }
  // A good way off she comes at a trot, and walks the last of it.
  const BRISK = 1.1;
  function tickFire() {
    for (const [who, a] of Object.entries(HERS)) if (on.lies[who] && a.speed === BRISK && Math.hypot(a.pos.x - on.lies[who][0], a.pos.z + on.lies[who][1]) < 1.6) a.speed = a.base;
    if (pishi.sleepK > 0.9 && jessi.sleepK > 0.9 && pishi.body && jessi.body) [pishi.calm, jessi.calm] = outOfStep(pishi.body.breath, jessi.body.breath);
    else pishi.calm = jessi.calm = 1;
  }

  function tick(t, c) {
    now = t; ctx = c;
    for (let i = waits.length - 1; i >= 0; i--) if (now >= waits[i].at) { const w = waits.splice(i, 1)[0]; if (w.g === on) w.done(); }
    if (pishi.friend && !on && pishi.pos.distanceTo(jessi.pos) > 1.1) pishi.friend = false;
    ball.tidy(ctx, !on || on.id === 'ride'); ride.carry();
    if (!on) return;
    for (const [who, a] of [['pishi', pishi], ['jessi', jessi], ['bh22', r2]]) if (on.in[who] && (!on.in[who].includes(a.state) || on.told[who]?.on?.() === false)) { delete on.in[who]; if (on.lies) delete on.lies[who]; }
    if (on.id === 'fireside') { tickFire(); if (!on.in.pishi && !on.in.jessi) end(); } else if (Object.keys(on.in).length < on.of) end(); else on.tick(t);
  }

  // For the house's list of moments (creatures.js: SHOW): each goes on while `state` is its name.
  const all = { get state() { return on?.id ?? null; } }, calm = c => c.free && !c.visits && !petting();
  const near = (p, c, d) => Math.hypot(p.x - c.player.x, p.z - c.player.z) < d;
  const ball = makeBallgame({ begin, end, calm, near, free, pishi, jessi, r2, moves, dog, bot, goTo, groundAt, all, on: () => on });
  const tag = makeTag({ begin, end, calm, near, free, jessi, r2, dog, bot, goTo, all });
  const ride = makeRide({ begin, end, calm, near, free, pishi, jessi, r2, cat, bot, goTo, groundAt, all, now: () => ({ t: now, player: ctx.player }) });
  const show = {
    ...ball.show, ...tag.show, ...ride.show,
    fireside: { a: all, states: ['fireside'], go: fireside, stop: end, can: c => calm(c) && free.pishi() && free.jessi() && near({ x: FIRE.x, z: -FIRE.at[0] }, c, 13) && !near({ x: FIRE.x, z: -FIRE.at[0] }, c, 1.3) },
  };
  // Once BH-22 has moved this frame: what it holds goes with it, and who sits on it.
  const after = dt => { on?.after?.(); ride.after(dt); };
  return { show, tick, after };
}
