import * as THREE from 'three';
import { b2t } from './engine.js';
import { piece, mesh, sph, PAINT } from './shapes.js';
import { makeFeltMouse } from './feltmouse.js';
import { makeDeskPen } from './deskpen.js';
import { TREE, PIANO, SEATS, PEN, SUN_SPOTS, sunSpot, pawNotes } from './pure/residents.js';
import { wrap } from './pure/petpath.js';
import { beside, crouchTo, kneesTo, shoulderTo, strokes, REST } from './pure/petted.js';
import { LEGS } from './pure/kneel.js';
import { SILL, TANK, LAP, TOY, CLIP, heading, shortOf, ahead, bounce, skid, stalkFrom, batted } from './pure/pishi.js';

const rnd = (a, b) => a + Math.random() * (b - a), pick = a => a[Math.floor(Math.random() * a.length)];
const at = v => [v.x, -v.z, v.y], flat = (a, b) => Math.hypot(a.x - b[0], a.z + b[1]);
// Where she may walk to for no reason at all, and where her zoomies take her.
const WANDER = [[3.0, 13.0, 0], [11.5, 11.0, 0], [10.6, 11.6, 0], [6.6, 6.4, 0], [14.0, 10.5, 0]];
const DASH = [...WANDER, [3.2, 6.2, 0], [9.0, 6.0, 0], [13.2, 9.0, 0], [6.5, 12.9, 0]];
const WALK = 0.6, TROT = 1.3, RUN = 2.6, CREEP = 0.17;

// Pishi's day: where she goes, what she does there and with what. How she moves is petmoves.js, her clips are
// blender/pets/clips_pishi.py. `voice(what)` is one of her sounds, `purr(secs)` hers for that long, from where she is.
export function makePishi(scene, meta, { pishi, moves, place, goTo, hops, groundAt, clear, room, love, voice, purr, clink, moments, onEvent, house, jessi, fright, busy, blob, toast }) {
  let now = 0, ctx = null, turn = 0, waiting = null, leap = null, landed = [], hum = 0, humAt = 0, slope = 0;
  // On the cat tree's shelf the bed is close over her head.
  const under = () => pishi.state === 'treesit' && !!ctx, say = (text, secs = 2.8, quiet = false) => pishi.bub.say(text, now, secs, quiet, under() ? ctx.player : null);
  const treeFoot = b2t(...TREE.foot);
  const shelves = meta.catwalk.slice(1).map((p, i) => b2t(...(TREE.shelves[i] || p), p[2]));
  const up = [b2t(...TREE.deck), ...shelves];
  const floorAt = p => { const v = b2t(...p); v.y = groundAt(v.x, v.z, v.y + 0.3); return v; };
  const wander = [meta.spots.lounge, ...WANDER].filter(Boolean);
  // Wherever she is up on something, her way down from it: from the nearest of these, each of the rest in turn (one as
  // high as she is, she walks to: the brink).
  const DOWN = [
    [SILL.seat, SILL.floor], [SEATS.chair.seat, SEATS.chair.step], [SEATS.bench.seat, SEATS.bench.by, SEATS.bench.reach], [PIANO.to, PIANO.off],
    [[PIANO.keys.x0 + 0.1, PIANO.keys.y, PIANO.keys.z], PIANO.to, PIANO.off],
    [LAP.cushion, LAP.off], [LAP.lap, LAP.cushion, LAP.off], [TANK.lid, TANK.off], [PEN.sit, PEN.brink, PEN.off],
    [TREE.seat, TREE.foot], ...up.map((p, i) => [p, ...up.slice(0, i).reverse(), treeFoot].map(at)),
  ].map(way => way.map(p => b2t(...p)));

  // ---------- telling what she does ----------
  // Each thing she does is told as a story, one step after the other. A story she has left never goes on: whatever she
  // was told last is what she does.
  function begin(state, more = {}) {
    const mine = ++turn;
    pishi.route = []; pishi.pending = null; pishi.epoch++; waiting = null;
    // Told something else before she springs up on BH-22, she stays down.
    if (pishi.hop?.b.mount && !pishi.m.jump) { pishi.hop = null; pishi.onFloor = true; }
    if (!pishi.hop) leap = null; else if (pishi.hop.next.length) { pishi.hop.next = []; leap.floor = false; }
    if (pishi.m.clip) moves.stop(pishi);
    treat.visible = false; toy.let(); slope = 0; pishi.low = 0; pishi.gaze = petting = null; left = 99; pishi.want.blink = 0; pishi.speed = WALK; pishi.rest = 'stand'; pishi.groomUntil = 0;
    Object.assign(pishi, { state }, more);
    const step = go => new Promise(done => down(() => { if (mine === turn) go(v => { if (mine === turn) done(v); }); }));
    // In the air she cannot start anything: she lands first.
    const down = go => { if (pishi.hop) landed.push(go); else go(); };
    const jump = (list, floor) => step(done => { pishi.onFloor = false; leap = { floor }; hops(pishi, list, () => { settle(); done(); }); });
    const s = {
      is: name => { pishi.state = name; },
      go: async (to, speed = WALK, on = []) => { await s.down(); pishi.speed = speed; return step(done => goTo(pishi, to, done, { on })); },
      // Straight on, over what the walk grid does not know.
      walk: (to, speed = WALK) => { pishi.speed = speed; return step(done => moves.along(pishi, to, s.paw || null, done)); },
      // From one spot to the next in one flow; `land`: the last of them is on the floor.
      hop: (...list) => jump(list, false),
      land: (...list) => jump(list, true),
      face: way => step(done => moves.face(pishi, way, done)),
      play: (clip, opts = {}) => step(done => moves.play(pishi, clip, { ...opts, then: done })),
      wait: secs => step(done => { pishi.timer = secs; waiting = done; }),
      // Down onto the floor again, the way she came.
      down: async () => {
        await step(done => done());
        if (pishi.onFloor) return;
        if (pishi.riding) return step(getOff);
        const way = DOWN.reduce((a, b) => (b[0].distanceTo(pishi.pos) < a[0].distanceTo(pishi.pos) ? b : a)).slice(1), foot = way.pop();
        while (way.length && Math.abs(way[0].y - pishi.pos.y) < 0.02) await s.walk(way.shift(), 0.3);
        await s.land(...way, floorAt(at(foot)));
      },
      toTree: speed => s.go(TREE.reach, speed, [b2t(...TREE.gap), treeFoot.clone()]),
      stretch: () => s.play('stretch', { marks: { [CLIP.stretch.yawn]: () => say('*yawn*', 1.6, true) } }),
      // For what the three of them do together (together.js): a nap where she is, a purr, and back to her own day.
      sleep: async (secs, room) => { if (room) await knead(s, 3); s.stay('sunnap', secs); }, purr: secs => purrs(secs), off: () => next(),
      // Settled: here she stays, `secs` long, and then does what RESTS says.
      stay: (name, secs) => { pishi.state = name; pishi.timer = secs; pishi.rest = RESTS[name].how; pishi.zz = 4; },
    };
    if (pishi.riding && !pishi.hop && state !== 'ride') getOff();
    return s;
  }
  // Down from a jump, whoever asked for it.
  function settle() {
    if (leap) { pishi.onFloor = leap.floor; leap = null; }
    // She has landed on BH-22 and was told something else on the way up.
    if (pishi.riding && pishi.state !== 'ride') { getOff(); return; }
    for (const go of landed.splice(0)) go();
  }
  // Down from BH-22 to the floor beside it; whatever she does next waits for that.
  function getOff(then) { leap = { floor: true }; hops(pishi, [pishi.riding.floor()], () => { settle(); then?.(); }); }
  // The states she stays in, how she holds herself there, and what she does when her time is up.
  const RESTS = {
    sit: { how: 'sit', then: next }, window: { how: 'sit', then: leave }, treesit: { how: 'sit', then: leave },
    perch: { how: 'curl', then: wake }, sunnap: { how: 'curl', then: wake }, seat: { how: 'curl', then: wake }, lap: { how: 'curl', then: leave },
  };
  const SLEEPS = Object.keys(RESTS).filter(k => RESTS[k].how === 'curl');

  function next() {
    // On a clear morning she may pick a patch of sun by the glass for her nap instead.
    const sun = sunSpot(house.sun?.());
    if (sun && Math.random() < 0.6 && moments.start('sunnap', now)) { sunNap(sun); return; }
    const r = Math.random();
    if (r < 0.35) toSill(); else if (r < 0.65) climb(); else roam();
  }
  async function roam() {
    const s = begin('wander');
    await s.go(pick(wander));
    s.stay('sit', rnd(6, 14));
  }

  // ---------- the window, the tree, the seats ----------
  async function toSill() {
    const s = begin('towindow');
    if (!await s.go(SILL.floor)) { next(); return; }
    await s.hop(b2t(...SILL.seat));
    s.stay('window', rnd(40, 80));
  }
  async function leave() { const s = begin('down'); await s.down(); next(); }
  async function wake() { await begin('stretch').stretch(); leave(); }
  // Birds or a plane go by: she says so.
  async function birds() {
    const left = Math.max(pishi.timer, 12), s = begin('birds', { rest: 'sit' });
    await s.play('maow', { marks: { [CLIP.maow.call]: () => { say('maow', 2, true); voice('birds'); } } });
    s.stay('window', left);
  }
  async function climb() {
    const s = begin('climb');
    if (!await s.toTree()) { next(); return; }
    await s.hop(...up);
    await knead(s);
    s.stay('perch', rnd(50, 90));
  }
  // Her front paws tread a soft place by turns before she curls up on it. She has landed and sat down before she purrs.
  const knead = (s, secs = 4) => s.play('knead', { last: secs, marks: { 0.3: () => purr(secs + 2) } });
  async function sunNap(to) {
    const s = begin('tosun');
    if (!await s.go(to)) { next(); return; }
    s.stay('sunnap', rnd(60, 100));
  }
  // Whether I am on it, or so near that she would not jump up there.
  const mine = (which, near = 0.9) => { const [x, y] = SEATS[which].seat; return flat(ctx.player, [x, y]) < near || (which === 'chair' && ctx.mode === 'desk'); };
  const freeSeat = () => { const ok = Object.keys(SEATS).filter(k => !mine(k) && flat(ctx.player, SEATS[k].seat) > 2.5); return ok.length ? pick(ok) : null; };
  async function stealSeat() {
    const which = freeSeat(), s = begin('toseat', { seat: which });
    // I sat down there while she was on her way: she leaves it be rather than hop up into me.
    if (!which || !await s.go(SEATS[which].reach) || mine(which)) { next(); return; }
    const { step, by, seat } = SEATS[which];
    if (step && !await s.walk(floorAt(step))) { next(); return; }
    await s.hop(...[by, seat].filter(Boolean).map(p => b2t(...p)));
    await knead(s);
    s.stay('seat', rnd(45, 75));
  }

  // ---------- with me ----------
  const toMe = () => heading(at(pishi.pos), at(ctx.player)), abovePishi = () => { const p = pishi.pos.clone(); if (under()) p.lerp(ctx.player, 0.3 / Math.max(0.3, flat(ctx.player, at(p)))); return p.setY(pishi.pos.y + 0.4); };
  // How far off my hand still gets to her, and how high up.
  const REACH = 0.8, HIGH = 1.35;
  // Up on something or asleep she does not come to me: I go to her, as near as this.
  const stays = () => !!RESTS[pishi.state] && (!pishi.onFloor || SLEEPS.includes(pishi.state)), arm = () => (pishi.onFloor ? 0.75 : 0.62);
  // My hand on her: `way`, where I turn to; `face`, where she does, and `head`, her head there; `low`, how far down to her I go, and `knees`, on which
  // knees (null, none); `t`, the seconds of `plan` (petted.js: strokes) since I am down there, my hand on its way to her
  // before 0; no plan yet, it is held out at `spot`.
  let petting = null, left = 99;
  const stroked = (more, times) => { const plan = strokes(times); petting = { plan, t: -0.8, from: ctx.player.clone(), ...more }; return plan.secs; };
  // How I get down to her, `over` metres higher than I stand, looking along `way`.
  function down(over, way) {
    const s = Math.sin(way), c = Math.cos(way), p = ctx.player, knees = kneesTo(over), stand = (x, z) => room(x, z, p.y, 0.05) && Math.abs(groundAt(x, z, p.y + 0.1) - p.y) < 0.03;
    return { low: crouchTo(over), knees: knees && (LEGS[knees].every(([x, z]) => stand(p.x + x * c + z * s, p.z - x * s + z * c)) ? knees : 'Bend') };
  }
  const purrs = secs => { purr(secs); say('prrr', 2.5, true); love(abovePishi()); };
  // Whether she can go from here to `o` (petted.js: beside) straight, not through me, and stand there.
  function fits(o) {
    const [x, y] = o.spot, here = at(pishi.pos), me = at(ctx.player), off = Math.min(0.26, flat(pishi.pos, me)), n = Math.ceil(flat(pishi.pos, o.spot) / 0.08) + 1;
    if (Math.abs(floorAt(o.spot).y - pishi.pos.y) > 0.02) return false;
    const way = Array.from({ length: n }, (_, i) => [here[0] + (x - here[0]) * i / n, here[1] + (y - here[1]) * i / n]);
    return way.every((p, i) => i === 0 || Math.hypot(p[0] - me[0], p[1] - me[1]) > off) && [...way.slice(1), ...[-0.2, 0, 0.13, 0.25].map(d => ahead(o.spot, o.face, d))].every(p => room(p[0], -p[1], pishi.pos.y, 0.07));
  }
  // Petted on the floor: she comes round under my hand, her side to me, and stands there as long as it goes over her.
  // Then her face goes after it, up to mine, and she sits down by me.
  async function petted() {
    const s = begin('petted'), me = at(ctx.player), to = flat(ctx.player, at(pishi.pos)) > 0.15 ? heading(me, at(pishi.pos)) : ctx.facing;
    // Whichever side she need turn less for, if there is room.
    const turn = o => Math.abs(wrap(o.face - pishi.facing)), here = [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2, 1.7, -1.7].flatMap(d => [1, -1].map(side => beside(me, to + d, side)).sort((a, b) => turn(a) - turn(b))).find(fits);
    if (!here) {
      await s.face(toMe());
      s.stay('sit', 8); pettedThere();
      return;
    }
    const { way, spot, face } = here, there = floorAt(spot);
    petting = { way, face, ...down(0, way), spot: there.clone().setY(there.y + 0.34), head: floorAt(ahead(spot, face, 0.17)).setY(there.y + 0.32), from: ctx.player.clone() };
    if (flat(pishi.pos, spot) > 0.06 && !await s.walk(there)) { petting = null; s.stay('sit', 8); return; }
    await s.face(face);
    while (petting && ctx.down === false) await s.wait(0.1);
    if (!petting) { s.stay('sit', 8); return; }
    const secs = stroked(petting, 3);
    await s.play('petted', { last: secs - 1, marks: { 1: () => purrs(secs + 1) } });
    s.stay('sit', 12);
  }
  // Up on something or asleep: she stays as she is, and what my hand does she answers from there. Out of its reach she
  // only looks at me and shuts her eyes slowly, as cats do to those they like.
  function pettedThere() {
    const over = pishi.pos.y - ctx.player.y;
    let secs = 4;
    if (over < HIGH && flat(ctx.player, at(pishi.pos)) < REACH) {
      const way = heading(at(ctx.player), at(pishi.pos)) + shoulderTo(over);
      secs = stroked({ way, face: pishi.facing, head: pishi.body?.bone('head').getWorldPosition(new THREE.Vector3()) ?? pishi.pos, ...down(over, way), felt: () => purrs(secs + 1) }, 3);
    } else { left = 0; purrs(secs + 1); }
    pishi.timer = Math.max(pishi.timer, secs + 7);
  }
  function tickPetting(dt) {
    if (petting?.plan && ctx.down !== false) petting.t += dt;
    if (petting?.t > 0 && petting.felt) { petting.felt(); petting.felt = null; }
    if (petting && (pishi.hop || ctx.player.distanceTo(petting.from) > 0.35 || petting.t > petting.plan?.secs)) {
      petting = null; left = 0;
      if (pishi.m.clip?.name === 'petted') moves.finish(pishi);
    }
    if (left > 4) return;
    left += dt;
    pishi.gaze = left > 4 ? null : left < 1 ? pishi.hand : ctx.head;
    pishi.want.blink = left > 2 && left < 3.4 ? 1 : 0;
  }
  const treat = mesh([piece(sph(0.014, 14, 10), '#8a5a2c', [0, 0, 0], [0, 0, 0], [1.3, 0.7, 1])], PAINT, scene);
  treat.name = 'cat_treat'; treat.visible = false;
  let toss = null;
  // I toss her a treat: it lands just ahead of her, on the side I stand on if there is floor there.
  async function treatFor() {
    const s = begin('treat'), way = toMe(), here = at(pishi.pos);
    const th = [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 3.1].map(d => way + d).find(a => clear(here, ahead(here, a, CLIP.treat.reach))) ?? pishi.facing;
    say('?');
    await s.face(th);
    const to = floorAt(ahead(here, pishi.facing, CLIP.treat.reach));
    toss = { t: 0, from: ctx.player.clone().setY(ctx.player.y + 0.8).lerp(to, 0.25), to: to.setY(to.y + 0.0098) };
    treat.visible = true;
    await s.wait(0.55);
    await s.play('treat', { marks: { [CLIP.treat.gone]: () => { treat.visible = false; } } });
    pishi.rest = 'sit'; love(abovePishi()); say('maow!'); voice('treat');
    s.stay('sit', 5);
  }
  function tickToss(dt) {
    if (!toss) return;
    const k = Math.min(1, (toss.t += dt) / 0.42), high = toss.from.y - toss.to.y;
    treat.position.lerpVectors(toss.from, toss.to, k).setY(toss.to.y + high * (1 - k * k));
    treat.rotation.set(k * 7, 0, k * 3 * (1 - k));
    if (k === 1) { treat.rotation.set(0, 0.6, 0); toss = null; }
  }
  // The treat jar was shaken: down from wherever she is, a trot over to `to`, and a treat there.
  function come(to) {
    if ((pishi.hop && pishi.state !== 'ride') || ['flee', 'down', 'totreat', 'treat', 'keywalk', 'knock', 'stretch', 'fish'].includes(pishi.state)) return false;
    (async () => {
      const s = begin('totreat');
      say('!');
      if (await s.go(to, TROT) && ctx) treatFor(); else next();
    })();
    return true;
  }
  // I sit on the couch: up beside me, a step onto my lap, round and round with her paws, and she curls up there.
  async function toLap() {
    const s = begin('tolap'), still = () => ctx.seat === LAP.seat;
    if (!await s.go(LAP.reach) || !still()) { next(); return; }
    await s.hop(b2t(...LAP.cushion));
    await s.hop(b2t(...LAP.lap));
    slope = LAP.bank;
    await s.face(LAP.face);
    await knead(s, 5);
    s.stay('lap', rnd(90, 150)); hum = now + 40;
    toast('Pishi curled up on your lap. Tap her to pet her.');
  }

  // ---------- her moments ----------
  // Along the piano's keys: up onto them at the top end, a careful walk down them (each front paw plays the key it comes
  // down on, softly) and off at the other end.
  const notes = [];
  function press(x) {
    if (!house.piano) return;
    for (const m of pawNotes(x, Math.random())) { house.piano.noteOn(m, rnd(0.16, 0.28)); notes.push({ m, at: now + 0.4 }); }
  }
  async function keyWalk() {
    const s = begin('topiano'), k = PIANO.keys;
    if (!await s.go(PIANO.reach) || mine('bench')) { next(); return; }
    s.is('keywalk');
    await s.hop(b2t(...PIANO.from), b2t(k.x1 - 0.14, k.y, k.z));
    press(k.x1 - 0.28);
    s.paw = p => press(p.x);
    await s.walk(b2t(k.x0 + 0.1, k.y, k.z), 0.3);
    leave();
  }
  // Zoomies: a few mad dashes round the room, tail up and fluffed, then a sit and a wash as if nothing happened.
  async function zoomies() {
    const s = begin('zoomies', { startled: false });
    say('!!');
    for (const t = now; now < t + 9;) {
      const near = DASH.filter(q => { const d = flat(pishi.pos, q); return d > 2 && d < 7; });
      if (!await s.go(pick(near.length ? near : DASH), RUN)) await s.wait(0.4);
    }
    say('...', 2, true);
    s.stay('sit', 12); wash();
  }
  function wash() {
    const secs = 8.8;
    pishi.groomUntil = now + secs; pishi.timer = Math.max(pishi.timer, secs + 1);
    moves.play(pishi, 'groom');
  }

  // Her felt mouse, kept in the corner between the fire and the egg chair: `home`, wherever in it she left it.
  const toy = (() => {
    const body = makeFeltMouse(scene), under = blob(0.055), home = floorAt(TOY.home);
    let st = { at: 'home' };
    body.position.copy(home); body.rotation.y = 0.7;
    const lay = (x, z, y) => { body.position.set(x, y, z); body.rotation.set(0, body.rotation.y, 0); };
    return {
      body,
      get at() { return st.at; },
      get spot() { return at(body.position); },
      fly(to) { st = { at: 'fly', t: 0, from: body.position.clone(), to: b2t(...to), spin: (Math.random() < 0.5 ? -1 : 1) * rnd(3, 6), yaw: body.rotation.y }; },
      take() { st = { at: 'mouth', t: 0, from: body.position.clone() }; },
      let() { if (st.at === 'mouth') { const { x, y, z } = pishi.pos, th = pishi.facing; lay(x + Math.sin(th) * 0.25, z + Math.cos(th) * 0.25, groundAt(x, z, y + 0.1)); st = { at: 'floor', left: 30 }; } },
      put() { if (st.at !== 'mouth') return; body.getWorldPosition(V); lay(V.x, V.z, home.y); st = { at: 'home' }; },
      tick(dt) {
        if (st.at === 'fly') {
          st.t += dt;
          const k = skid(st.t, 0.75), b = bounce(st.t, 0, 0.75, 0.4);
          body.position.lerpVectors(st.from, st.to, k); body.position.y = st.to.y + b.y;
          body.rotation.set(-b.y * 8, st.yaw + st.spin * k, b.y * 6);
          if (k === 1) { st = { at: 'home' }; }
        } else if (st.at === 'mouth') {
          // By the scruff of its back, crosswise in her mouth, which it holds open.
          st.t += dt;
          pishi.mouth.getWorldPosition(V); V.x += Math.sin(pishi.facing) * 0.0036; V.y -= 0.021; V.z += Math.cos(pishi.facing) * 0.0036;
          body.position.lerpVectors(st.from, V, Math.min(1, st.t / 0.12));
          body.rotation.set(0, pishi.facing + Math.PI / 2, 0);
        } else if (st.at === 'floor' && (st.left -= dt) < 0 && ctx && body.position.distanceTo(ctx.player) > 5) { body.position.copy(home); st = { at: 'home' }; }
        const y = groundAt(body.position.x, body.position.z, body.position.y);
        under.visible = body.position.y - y < 0.1; under.position.set(body.position.x, y + 0.006, body.position.z);
      },
    };
  })();
  // The stalk: low and slow, a stop half way, a wiggle, the spring, both paws on it, a bat, and she carries it back.
  async function stalk() {
    const s = begin('stalk'), level = p => Math.abs(floorAt(p).y - floorAt(toy.spot).y) < 0.05, from = stalkFrom(toy.spot, at(pishi.pos), (p, q) => level(p) && clear(p, q)), way = () => heading(at(pishi.pos), toy.spot);
    const short = far => floorAt(shortOf(at(pishi.pos), toy.spot, far));
    if (!from || !await s.go(from)) { next(); return; }
    await s.face(way());
    pishi.low = 1;
    if (!await s.walk(short(TOY.freeze), CREEP)) { next(); return; }
    await s.wait(1.2);
    if (!await s.walk(short(TOY.spring), CREEP)) { next(); return; }
    await s.play('ready');
    pishi.low = 0;
    await s.land(short(CLIP.catch.reach));
    await s.play('catch', { marks: { [CLIP.catch.bat]: () => toy.fly(batted(toy.spot, pishi.facing, Math.random())) } });
    if (!await s.go(shortOf(at(pishi.pos), toy.spot, CLIP.pick.reach), TROT)) { next(); return; }
    await s.face(way());
    await s.play('pick', { marks: { [CLIP.pick.take]: () => toy.take() } });
    if (!await s.go(shortOf(at(pishi.pos), TOY.home, CLIP.pick.reach))) { next(); return; }
    await s.face(heading(at(pishi.pos), TOY.home));
    await s.play('pick', { marks: { [CLIP.pick.take]: () => toy.put() } });
    s.stay('sit', rnd(10, 14)); wash();
  }

  const pen = makeDeskPen(scene, { groundAt, clink, busy });
  // Up on the desk's corner, round to face the room, and the pen goes over the edge, nudge by nudge, a look at me after
  // each.
  async function knock() {
    const s = begin('todesk');
    if (!await s.go(PEN.from) || pen.at !== 'home') { next(); return; }
    await s.hop(b2t(...PEN.sit));
    s.is('knock');
    await s.face(PEN.face);
    pishi.rest = 'sit';
    const [a, b, c] = CLIP.tap.you, you = () => { pishi.gaze = ctx.head; }, away = () => { pishi.gaze = null; };
    await s.play('tap', { marks: { [a[0]]: you, [a[1]]: away, [b[0]]: you, [b[1]]: away, [c[0]]: you, [c[1]]: away, [CLIP.tap.call]: () => { say('maow', 2); voice('pen'); } } });
    leave();
  }
  // While her paw is on the pen it goes as far as the paw does.
  function tickPen(dt) {
    const c = pishi.m.clip, P = CLIP.tap.push;
    if (c?.name === 'tap' && pen.at === 'home') {
      const on = P.some((t, i) => i % 2 === 0 && c.t >= t && c.t <= P[i + 1] + 0.05), toe = on && pishi.body?.bone('paw.R');
      if (toe) { V.setFromMatrixPosition(toe.matrixWorld).sub(pen.home); pen.push(PEN.toe - V.x); }
    }
    pen.tick(dt);
  }

  // The fish: up on the tank's lid, stretched out along its edge, and a pat on the glass over it.
  async function fish() {
    const s = begin('tofish');
    if (!await s.go(TANK.from)) { next(); return; }
    await s.hop(b2t(...TANK.lid));
    s.is('fish'); pishi.rest = 'lie';
    await s.play('fish', { last: rnd(7, 11), marks: Object.fromEntries(CLIP.fish.taps.map(t => [t, () => clink('glass', pishi.pos)])) });
    leave();
  }
  // Jessi comes too close: a hiss, and up her tree.
  async function flee() {
    const s = begin('flee');
    say('hss!'); voice('hiss');
    await s.play('hiss');
    if (!await s.toTree(RUN)) { next(); return; }
    await s.hop(b2t(...TREE.seat));
    await s.face(TREE.out);
    s.stay('treesit', 15);
  }

  const V = new THREE.Vector3(), CALM = ['flee', 'todesk', 'treat', 'totreat', 'down'];
  const free = () => pishi.here && pishi.onFloor && !pishi.hop && (pishi.state === 'sit' || pishi.state === 'wander');
  // Her moments for the house to start (see pure/moments.js): the states that belong to each, and when it can be.
  const show = {
    keywalk: { states: ['topiano', 'keywalk'], go: keyWalk, can: () => free() && !house.music?.() && flat(ctx.player, at(pishi.pos)) < 14 && flat(ctx.player, SEATS.bench.seat) > 1.5 },
    birds: { states: ['birds'], go: birds, can: () => pishi.here && pishi.state === 'window' && !pishi.hop && flat(ctx.player, at(pishi.pos)) < 12 },
    steal: { states: ['toseat', 'seat'], go: stealSeat, can: () => free() && !!freeSeat() },
    stalk: { states: ['stalk'], go: stalk, can: () => free() && toy.at === 'home' && flat(pishi.pos, TOY.home) < 7 && flat(ctx.player, TOY.home) > 1.2 },
    zoomies: { states: ['zoomies'], go: zoomies, can: () => free() && flat(ctx.player, at(pishi.pos)) < 10 },
    knock: { states: ['todesk', 'knock'], go: knock, can: () => free() && pen.at === 'home' && (ctx.mode === 'desk' || flat(ctx.player, PEN.home) < 4.5) },
    fish: { states: ['tofish', 'fish'], go: fish, can: () => free() && flat(ctx.player, TANK.lid) < 9 },
    lap: { states: ['tolap'], go: toLap, can: () => ctx.seat === LAP.seat && !pishi.hop && ['sit', 'wander'].includes(pishi.state) },
  };
  // Every one of her clips by its name (and the climb), for a walkthrough: the thing she does it in.
  const clips = {
    sit: () => begin('sit').stay('sit', 8), stretch: wake, climb, groom: () => { begin('sit').stay('sit', 12); wash(); }, treat: treatFor, petted, hiss: flee,
    creep: stalk, ready: stalk, catch: stalk, pick: stalk, tap: knock, fish, maow: async () => { if (pishi.state !== 'window') { const s = begin('towindow'); await s.go(SILL.floor); await s.hop(b2t(...SILL.seat)); } birds(); },
    knead: async () => { const s = begin('sit'); await knead(s, 6); s.stay('sit', 6); }, curl: () => begin('sunnap').stay('sunnap', 20),
  };

  // Where the day finds her.
  place(pishi, b2t(...SILL.seat));
  Object.assign(pishi, { facing: Math.PI, state: 'window', timer: rnd(40, 70), onFloor: false, rest: 'sit', low: 0, sneak: 0, bank: 0, puffK: 0, zz: 4, gaze: null, hand: new THREE.Vector3(), handK: 0 });
  moves.stand(pishi);

  function tick(dt, t, c) {
    now = t; ctx = c;
    if ((leap || landed.length) && !pishi.hop) settle();
    const st = pishi.state, R = RESTS[st];
    // I come to pet her, or do: she neither steps out of my way nor keeps her distance.
    pishi.touch = !!petting || c.visits === 'pishi';
    if (waiting && (pishi.timer -= dt) < 0) { const go = waiting; waiting = null; go(); }
    else if (R && !waiting && (pishi.timer -= dt) < 0 && !pishi.hop && !pishi.m.clip) R.then();
    if (SLEEPS.includes(st) && !petting && (pishi.zz -= dt) < 0) { pishi.zz = 7; say('z z z', 2.5, true); }
    if (st === 'sit' && !pishi.m.clip && pishi.sitK > 0.99 && Math.random() < dt * 0.06) wash();
    if (pishi.groomUntil && (now > pishi.groomUntil || !pishi.m.clip)) pishi.groomUntil = 0;
    // I sat down on her seat, or got up from under her.
    if ((st === 'seat' && mine(pishi.seat, 0.4)) || (st === 'toseat' && !pishi.onFloor && mine(pishi.seat))) { say('maow'); voice('seat'); leave(); }
    if ((st === 'lap' || (st === 'tolap' && !pishi.onFloor)) && c.seat !== LAP.seat) leave();
    // On my lap she purrs a good while before she is asleep.
    if (st === 'lap' && now < hum && now > humAt) { purr(8); humAt = now + 7; }
    // Her zoomies race past BH-22 and give it a fright.
    if (st === 'zoomies' && !pishi.startled && fright()) pishi.startled = true;
    // She runs up the cat tree when Jessi comes too close.
    if (pishi.onFloor && !pishi.hop && jessi().onFloor && !pishi.friend && !CALM.includes(st) && pishi.pos.distanceTo(jessi().pos) < 0.9) flee();
    moves.rest(pishi, pishi.rest);
    pishi.sneak += (pishi.low - pishi.sneak) * Math.min(1, dt * 3);
    pishi.bank += (slope - pishi.bank) * Math.min(1, dt * 3);
    tickPetting(dt);
    for (let i = notes.length - 1; i >= 0; i--) if (now >= notes[i].at) { house.piano?.noteOff(notes[i].m); notes.splice(i, 1); }
  }
  // After she has moved: what she holds, pushes and is thrown.
  function after(dt) {
    tickPen(dt); toy.tick(dt); tickToss(dt);
    pishi.want.open = toy.at === 'mouth' ? 12 : 0;
    pishi.puffK += ((pishi.state === 'zoomies' ? 1 : 0) - pishi.puffK) * Math.min(1, dt * 5);
  }
  return {
    show, clips, pen, toy, tick, after, come, treatFor, free, begin,
    // What she asks of my hands and my body (pethands.js), or null: on the couch room for her and then one hand on her;
    // petting her, to turn to her, to crouch if she is low, and the hand.
    get hands() {
      const lap = ctx?.seat === LAP.seat && !pishi.onFloor && flat(pishi.pos, LAP.lap) < 1, path = petting?.plan ? { ...petting.plan.at(petting.t), live: petting.t > 0 ? 1 : 0 } : { at: REST, up: 0, live: 0 };
      return lap ? { lap, on: pishi.state === 'lap', path } : petting && { lap, on: !!petting.plan && ctx.down !== false, path, spot: petting.spot, at: petting.spot || pishi.pos, head: petting.head, way: petting.way, face: petting.face, low: petting.low, knees: petting.knees };
    },
    sunNap: () => sunNap(sunSpot(house.sun?.()) || SUN_SPOTS[0]),
    pet() {
      onEvent('pishi');
      if (petting?.plan) return;
      if ((pishi.onFloor || pishi.riding) && !SLEEPS.includes(pishi.state)) petted(); else if (RESTS[pishi.state] && !pishi.hop) pettedThere(); else say('prrr', 2.5, true);
    },
    // Asleep or up on something, she does not come to me: from further than my arm I go to her, to `meet`.
    beyond: p => stays() && flat(p, at(pishi.pos)) > arm() + 0.07,
    meet: () => { const p = pishi.state === 'treesit' ? TREE.before : pishi.state === 'seat' && SEATS[pishi.seat].pet; return p ? b2t(...p) : pishi.pos.clone(); },
    near: p => flat(p, at(pishi.pos)) < (stays() ? arm() : 0.8),
  };
}
