import * as THREE from 'three';
import { b2t } from './engine.js';
import { wrap } from './pure/petpath.js';
import { heading, ahead } from './pure/pishi.js';
import { LEGS } from './pure/kneel.js';
import { PETS, REST, beside, crouchTo, kneesTo, shoulderTo, strokes, rubs } from './pure/petted.js';

const at = v => [v.x, -v.z, v.y], flat = (a, b) => Math.hypot(a.x - b[0], a.z + b[1]);
// I have walked off when I am this far from where it began (metres); stroking her of my own accord it ends as I move at all.
const GONE = { mine: 0.05, asked: 0.35 }, PATIENCE = 8, READY = 0.8, AWAY = 1.2;

// Petting `pet`, the one way for Pishi and Jessi: where she comes to stand under my right hand, how I get down to her, how
// long my hand goes over her, and her look up at me after. pethands.js moves my hand by `hands`; `s` is her own story
// (pishi.js: begin, creatures.js: dog).
//   come(s, { how, times, quiet, felt }): on the floor: she comes round under my hand and stands (or lies) there as long as
//     it goes over her. False if there is no room for that. `felt` is called as my hand is on her
//   there({ times, quiet, felt }): as she is, wherever that is; gives the seconds it takes
//   quiet: of my own accord, left alone: over as soon as I am wanted for anything else
export function makePetting(pet, kind, { moves, room, groundAt }) {
  const HER = PETS[kind];
  let now = null, left = 99, ctx = null, open = 0, stood = false;
  Object.assign(pet, { hand: new THREE.Vector3(), handK: 0, gaze: null });
  const floorAt = p => { const v = b2t(...p); v.y = groundAt(v.x, v.z, v.y + 0.3); return v; };
  // How I get down to her, `over` metres higher than I stand, looking along `way`.
  function down(over, way) {
    const s = Math.sin(way), c = Math.cos(way), p = ctx.player, knees = kneesTo(over), stand = (x, z) => room(x, z, p.y, 0.05) && Math.abs(groundAt(x, z, p.y + 0.1) - p.y) < 0.03;
    return { low: crouchTo(over), knees: knees && (LEGS[knees].every(([x, z]) => stand(p.x + x * c + z * s, p.z - x * s + z * c)) ? knees : 'Bend') };
  }
  // Whether she can go from here to `o` (petted.js: beside) straight, not through me, and stand there.
  function fits(o, takes) {
    const [x, y] = o.spot, here = at(pet.pos), me = at(ctx.player), off = Math.min(0.26, flat(pet.pos, me)), n = Math.ceil(flat(pet.pos, o.spot) / 0.08) + 1, floor = floorAt(o.spot);
    if (Math.abs(floor.y - pet.pos.y) > 0.02 || (takes && !room(floor.x + Math.cos(o.face) * takes[0], floor.z - Math.sin(o.face) * takes[0], pet.pos.y, takes[1]))) return false;
    const way = Array.from({ length: n }, (_, i) => [here[0] + (x - here[0]) * i / n, here[1] + (y - here[1]) * i / n]);
    // Nor over an edge: straight across the pit's corner she would walk on air.
    const level = p => Math.abs(groundAt(p[0], -p[1], pet.pos.y + 0.02) - pet.pos.y) < 0.06;
    return way.every((p, i) => i === 0 || (Math.hypot(p[0] - me[0], p[1] - me[1]) > off && level(p))) && [...way.slice(1), ...[-0.2, 0, 0.13, 0.25].map(d => ahead(o.spot, o.face, d))].every(p => room(p[0], -p[1], pet.pos.y, HER.wide));
  }
  // Whichever side she need turn less for, if there is room.
  function place({ sides, takes, out = 0 }) {
    const me = at(ctx.player), to = flat(ctx.player, at(pet.pos)) > 0.15 ? heading(me, at(pet.pos)) : ctx.facing, turn = o => Math.abs(wrap(o.face - pet.facing));
    return [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2, 1.7, -1.7].flatMap(d => sides.map(side => beside(me, to + d, side, HER.ahead + out)).sort((a, b) => turn(a) - turn(b))).find(o => fits(o, takes));
  }
  function begin(W, times, more) {
    const plan = W.rubs ? rubs(times, W.rest) : strokes(times);
    now = { W, plan, waits: 0, from: ctx.player.clone(), ...more, t: -READY };
    return plan.secs;
  }
  const lies = () => now.t > -READY || !now.W.lies || (pet.m.clip?.name === now.W.clip && pet.m.clip.t > now.W.lies);
  function stop() { now = null; left = 99; pet.gaze = null; open = 0; pet.opens = false; pet.want.blink = 0; }
  async function come(s, { how = 'strokes', times = 3, quiet = false, felt = null } = {}) {
    const W = HER.ways[how], here = place(W);
    if (!here) return false;
    const { way, spot, face } = here, there = floorAt(spot), mine = now = { W, quiet, way, face, ...down(0, way), stands: true, waits: 0, spot: there.clone().setY(there.y + HER.held), head: floorAt(ahead(spot, face, 0.17)).setY(there.y + 0.32), from: ctx.player.clone() };
    const walked = flat(pet.pos, spot) < 0.06 || await s.walk(there);
    if (!walked) { if (now === mine) now = null; return true; }
    await s.face(face);
    while (now === mine && ctx.down === false) await s.wait(0.1);
    if (now !== mine) return true;
    const secs = begin(W, times, { ...mine, felt });
    if (W.clip) await s.play(W.clip, { last: W.rubs ? secs + 2.3 : secs - 1 }); else while (now) await s.wait(0.1);
    return true;
  }
  function there({ times = 3, quiet = false, felt = null } = {}) {
    const over = pet.pos.y - ctx.player.y, way = heading(at(ctx.player), at(pet.pos)) + shoulderTo(over);
    return begin(HER.ways.strokes, times, { quiet, felt, way, face: pet.facing, head: pet.body?.bone('head').getWorldPosition(new THREE.Vector3()) ?? pet.pos, ...down(over, way) });
  }
  function tick(dt, c) {
    ctx = c; pet.by = c.player;
    // Her legs stay open till my hand is out from between them.
    if (now?.plan && now.W.numb && pet.m.clip?.name === now.W.clip && pet.m.clip.t > now.W.lies - 0.5) open = 0.7; else open -= dt;
    pet.opens = open > 0;
    // My hand waits for me to be down, and for her to be on her back.
    const waits = now && (!now.plan || ctx.down === false || !lies());
    if (waits && (now.waits += dt) > PATIENCE) now = null; else if (now && !waits) now.t += dt;
    if (now?.felt && now.t > 0.2) { now.felt(now.plan.secs - now.t); now.felt = null; }
    if (now && (pet.hop || ctx.player.distanceTo(now.from) > GONE[now.quiet ? 'mine' : 'asked'] || (now.quiet && (!ctx.free || ctx.going.lengthSq() > 0)) || now.t > now.plan?.secs)) {
      const { W } = now, early = !(now.t > now.plan?.secs);
      stood = !!now.stands; now = null; left = 0;
      // On her back she gets up first; on her feet she is free at once.
      if (W.clip && pet.m.clip?.name === W.clip) { if (early && !W.rubs) moves.cut(pet); else if (early || !W.rubs) moves.finish(pet); }
    }
    if (left > 4) return;
    left += dt;
    // After my hand as it goes, once it is off her, then up at me.
    pet.gaze = left > 4 || left < 0.6 ? null : left < 1.3 ? pet.hand : ctx.head;
    pet.want.blink = left > 2 && left < 3.4 ? 1 : 0;
  }
  return {
    come, there, tick, stop,
    // She only looks at me and shuts her eyes slowly, as they do to those they like.
    look() { left = 0; },
    get on() { return !!now; }, get quiet() { return !!now?.quiet; }, get plan() { return !!now?.plan; }, get stands() { return now ? !!now.stands : stood && left < AWAY; },
    can(c, how = 'strokes') { ctx = c; return !!place(HER.ways[how]); },
    get path() { return now?.plan ? { ...now.plan.at(now.t), live: now.t > 0 ? 1 : 0 } : { at: REST, up: 0, live: 0 }; },
    // What this asks of my hands and my body, or null: to turn to her (`way`), to crouch if she is low, the knees I go
    // down on, and the hand, held out at `spot` until she is under it.
    get hands() { return now && { pet, lap: false, quiet: !!now.quiet, on: !!now.plan && ctx.down !== false && now.t > -READY, path: this.path, spot: now.spot, at: now.spot || pet.pos, head: now.head, way: now.way, face: now.face, low: now.low, knees: now.knees, felt: !now.W.numb, span: now.W.span }; },
  };
}
