import * as THREE from 'three';
import { TAG, course } from './pure/together.js';

// Tag: BH-22 after Jessi through the lounge; at the far end it has her, turns round and is off the way they came, she after
// it, until she has it. They leave off at once when I step in between, sit down or call one of them.

export function makeTag({ begin, end, calm, near, free, jessi, r2, dog, bot, goTo, all }) {
  const way = course(TAG.way), FAR = way.long, spot = s => [...way.at(s), TAG.z], place = s => { const [x, y, z] = spot(s); return new THREE.Vector3(x, z, -y); };
  const flat = (p, q) => Math.hypot(p.x - q.x, p.z - q.z), toward = (a, p) => Math.atan2(p.x - a.pos.x, p.z - a.pos.z);
  // Every half metre from `from` to `to`, either way.
  const along = (from, to) => { const n = Math.max(1, Math.round(Math.abs(to - from) / 0.5)); return Array.from({ length: n }, (_, i) => from + (to - from) * (i + 1) / n); };

  function start() {
    const g = begin('tag', { jessi: ['tag'], bh22: ['race'] });
    bot.fresh(); r2.state = 'race';
    Object.assign(g, { behind: null, look: true, tick: () => tick(g), over: () => over(g) });
    play(g, g.told.jessi = dog.begin('tag'));
  }
  const path = (from, to, speed) => { const [first, ...rest] = along(from, to); return [spot(first), speed, rest.map(place)]; };
  const drive = (g, stops) => g.step(done => goTo(r2, spot(stops[0]), done, { on: stops.slice(1).map(place) }));
  async function play(g, s) {
    const woof = () => dog.bark('tag');
    const [it, she] = await Promise.all([drive(g, [0]), s.go(spot(1.15), 1.1)]);
    if (!it || !she) { end(); return; }
    await s.face(toward(jessi, r2.pos));
    woof();
    await s.play('invite');
    // She first, and it after her as soon as there is room.
    bot.chirp();
    g.look = false; g.behind = r2;
    const run = s.go(...path(1.15, FAR, TAG.lead));
    await g.wait(0.3);
    r2.speed = TAG.bot;
    await Promise.all([run, drive(g, along(0, FAR - TAG.apart))]);
    // It has her: a moment to get their breath, and the other way round.
    g.behind = null; g.look = true;
    bot.feel('happy', 1.4); bot.yay();
    await s.face(toward(jessi, r2.pos));
    await s.play('ready');
    g.look = false; g.behind = jessi;
    r2.speed = TAG.bot * 0.9;
    const off = drive(g, along(FAR - TAG.apart, 0));
    await g.until(() => flat(r2.pos, jessi.pos) > TAG.apart + 0.25);
    await Promise.all([off, s.go(...path(FAR, TAG.apart, TAG.dog))]);
    // Now she has it.
    g.behind = null; g.look = true;
    await s.face(toward(jessi, r2.pos));
    woof();
    await s.play('invite');
    bot.feel('love', 2); bot.chirp();
    await g.wait(2);
    end();
  }
  function tick(g) {
    const c = g.ctx(), me = c.player;
    // I am in their way, or want something of them.
    if (!calm(c) || (Math.abs(me.y - jessi.pos.y) < 0.6 && [jessi, r2].some(a => flat(a.pos, me) < TAG.near || [0.4, 0.8].some(d => Math.hypot(a.pos.x + Math.sin(a.facing) * d - me.x, a.pos.z + Math.cos(a.facing) * d - me.z) < TAG.near * 0.7)))) { end(); return; }
    // Whoever is behind keeps a little off, so nobody is ever run into.
    if (g.behind) {
      const most = g.behind === r2 ? TAG.bot : TAG.dog;
      g.behind.speed = most * Math.max(0.4, Math.min(1, Math.round((flat(jessi.pos, r2.pos) - 0.45) / 0.35 * 5) / 5));
    }
    if (g.look && !r2.route.length && !r2.pending) bot.moves.face(jessi.pos);
  }
  function over(g) {
    if (r2.state === 'race') { bot.fresh(); Object.assign(r2, { state: 'pause', timer: 2 }); }
    if (g.told.jessi.on()) g.told.jessi.off();
  }
  const mid = place(0), below = a => a.pos.distanceTo(mid) < 9;
  const can = c => calm(c) && free.jessi() && free.bh22() && below(jessi) && below(r2) && near(mid, c, 11) && !TAG.way.some(p => Math.hypot(p[0] - c.player.x, p[1] + c.player.z) < TAG.near + 0.4);
  return { show: { tag: { a: all, states: ['tag'], go: start, stop: end, can } } };
}
