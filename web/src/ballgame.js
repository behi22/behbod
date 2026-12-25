import * as THREE from 'three';
import { BALL, onField, rollWay } from './pure/together.js';
import { BALL_R, MOUTH, fly } from './pure/jessi.js';
import { discs } from './pure/giveway.js';

// BH-22 brings Jessi her ball: it comes round behind it, its floor tool out, pushes it over to her and rolls it off. She runs
// after it and brings it back; rolled off once more, she lies down with it.
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), at = v => [v.x, -v.z, v.y], b3 = (x, z, y = 0) => [x, -z, y], rnd = (a, b) => a + Math.random() * (b - a), PATIENCE = 6;

export function makeBallgame({ begin, end, calm, near, free, pishi, jessi, r2, moves, dog, bot, goTo, groundAt, all, on }) {
  const { ball } = dog, act = bot.moves.act, V = new THREE.Vector3();
  const toward = (a, p) => Math.atan2(p.x - a.pos.x, p.z - a.pos.z), flat = (p, q) => Math.hypot(p.x - q.x, p.z - q.z), ahead = (a, d) => [a.pos.x + Math.sin(a.facing) * d, a.pos.z + Math.cos(a.facing) * d];

  function start() {
    const g = begin('ballgame', { jessi: ['ball', 'fetch'], bh22: ['ball'] });
    bot.fresh(); r2.state = 'ball';
    Object.assign(g, { do: null, aim: null, held: false, lies: false, hum: 0 });
    g.tick = t => tick(g, t); g.after = () => after(g); g.over = () => over(g);
    play(g, g.told.jessi = dog.begin('ball'));
  }
  // Frame after frame, until it says that it is done.
  const until = (g, go) => g.step(done => { g.do = () => { if (go()) { g.do = null; done(); } }; });
  const drive = (g, to, reach = 0, past = []) => g.step(done => goTo(r2, to, done, { reach, past }));
  // Turned that way, or as near as it gets: a ball right under it is never quite ahead.
  const square = (g, th) => { const since = g.t; return until(g, () => { bot.moves.head(th()); return Math.abs(wrap(th() - r2.facing)) < 0.03 || g.t - since > PATIENCE; }); };

  async function play(g, s) {
    // She watches it all the while it is on its way.
    g.eyes = true;
    (async () => { while (g.eyes) { const th = toward(jessi, r2.pos); if (Math.abs(wrap(th - jessi.facing)) > 0.5) await s.face(th); await s.wait(0.5); } })();
    const round = Math.atan2(jessi.pos.x - ball.position.x, jessi.pos.z - ball.position.z);
    if (!await drive(g, b3(ball.position.x - Math.sin(round) * 0.5, ball.position.z - Math.cos(round) * 0.5), 0, discs([ball.position], 0.3))) { end(); return; }
    if (!await fetch(g)) return;
    bot.chirp();
    r2.speed = 0.55;
    if (!await drive(g, at(jessi.pos), BALL.stop)) { end(); return; }
    if (!await rollOff(g, s)) return;
    await catchIt(s);
    // Back to it with the ball, put down in front of it, and a bow for another go.
    const th = toward(r2, jessi.pos);
    if (!await s.go(b3(r2.pos.x + Math.sin(th) * 0.66, r2.pos.z + Math.cos(th) * 0.66), 1.3)) { end(); return; }
    await s.face(toward(jessi, r2.pos));
    await s.play('drop', { marks: { [MOUTH.drop[0]]: dog.letGo } });
    bot.yay(); bot.feel('love', 2);
    const back = [1.35, 1.15].flatMap(d => [0, 0.4, -0.4, 0.8, -0.8].map(o => b3(r2.pos.x + Math.sin(th + o) * d, r2.pos.z + Math.cos(th + o) * d))).find(p => onField(p, 0.2));
    if (!back) { end(); return; }
    await s.go(back, 1.1);
    await s.face(toward(jessi, r2.pos));
    dog.bark('ball');
    await s.play('invite');
    if (!await fetch(g) || !await rollOff(g, s)) return;
    await catchIt(s);
    // This time she keeps it.
    await s.play('drop', { marks: { [MOUTH.drop[0]]: dog.letGo } });
    as(s, 'ball');
    g.lies = true;
    await s.wait(3);
    bot.chirp(); bot.feel('love', 2);
    await s.wait(rnd(9, 13));
    g.lies = false;
    await s.wait(1.2);
    end();
  }
  const as = (s, state) => { s.state = jessi.state = state; };
  // To its tool's length from the ball. Kept from it (I stand there), it soon gives up.
  async function reach(g, there) {
    let best = Infinity, since = g.t;
    await until(g, () => {
      const far = flat(r2.pos, ball.position) - BALL.nose;
      act.v = Math.max(-0.12, Math.min(0.22, far * 2)); act.w = Math.max(-1, Math.min(1, wrap(toward(r2, ball.position) - r2.facing) * 3)); act.headPitch = 0.12;
      if (Math.abs(far) < best - 0.005) { best = Math.abs(far); since = g.t; }
      return there(far) || g.t - since > PATIENCE;
    });
    return g.t - since <= PATIENCE;
  }
  // Facing the ball, and back from it where it lies too near for the tool to come down; then up to it, until it has it.
  async function fetch(g) {
    await square(g, () => toward(r2, ball.position));
    if (!await reach(g, far => far > -0.006)) { end(); return false; }
    await until(g, () => { r2.vacuum.want = 1; act.v = 0; act.pitch = -0.07; act.y = -0.006; return r2.vacuum.k >= 1; });
    if (!await reach(g, far => Math.abs(far) < 0.006)) { end(); return false; }
    dog.hold(); g.held = true;
    return true;
  }
  // Turned to where there is room for it to roll, a short run at it, and off it goes, she after it.
  async function rollOff(g, s) {
    const way = (p, v) => fly(p, v, dog.floor), from = () => [r2.pos.x, r2.pos.y + BALL_R, r2.pos.z];
    const th = rollWay(from(), jessi.pos.toArray(), way);
    if (th === null) { end(); return false; }
    await square(g, () => th);
    g.aim = th; g.eyes = false;
    await s.wait(0.5);
    const crouched = s.play('ready');
    await s.wait(0.4);
    let v = 0;
    await until(g, () => { act.v = v = Math.min(0.7, v + 0.05); act.pitch = 0.05; return v >= 0.7; });
    g.held = false; g.aim = null;
    dog.roll([Math.sin(r2.facing) * BALL.roll, 0, Math.cos(r2.facing) * BALL.roll]);
    r2.vacuum.want = 0;
    await crouched;
    // Down in front, she lets it go by her.
    while (!dog.still() && flat(ball.position, r2.pos) < flat(jessi.pos, r2.pos) + 0.25) await s.wait(0.05);
    return true;
  }
  async function catchIt(s) {
    as(s, 'fetch'); jessi.guard = Infinity;
    const lies = ball.position.clone().set(...dog.rest());
    // Up short of it, square to it, and then the last step: turning with her nose over it she would push it.
    const short = dog.spotAt(lies, 0.52);
    if (!short || !await s.at(short, 1.9)) { end(); return; }
    while (!dog.still()) await s.wait(0.05);
    await s.face(toward(jessi, ball.position));
    const spot = dog.spotAt(ball.position, MOUTH.pickup[1]);
    if (!spot || !await s.at(spot)) { end(); return; }
    await s.play('pickup', { marks: { [MOUTH.pickup[0]]: dog.take } });
  }

  function tick(g, t) {
    g.t = t;
    if (g.held && t > g.hum) { g.hum = t + 0.45; bot.hum(); }
    if (g.do) g.do();
    else if (g.aim !== null) bot.moves.head(g.aim);
    // With nothing to do it looks after her.
    else if (!r2.route.length && !r2.pending) { bot.moves.face(jessi.pos); act.headPitch = 0.08; }
    if (g.lies) moves.rest(jessi, 'lie');
  }
  // The ball goes ahead of its tool and rolls as it goes.
  function after(g) {
    if (!g.held) return;
    const [x, z] = ahead(r2, BALL.nose);
    V.set(x - ball.position.x, 0, z - ball.position.z);
    const far = V.length();
    ball.position.set(x, groundAt(x, z, r2.pos.y + 0.1) + BALL_R, z);
    if (far > 1e-5) ball.rotateOnWorldAxis(V.set(V.z, 0, -V.x).divideScalar(far), far / BALL_R);
  }
  function over(g) {
    g.eyes = g.held = g.lies = false;
    r2.vacuum.want = 0;
    if (r2.state === 'ball') { bot.fresh(); Object.assign(r2, { state: 'pause', timer: 2 }); }
    if (g.told.jessi.on()) g.told.jessi.off();
  }

  // Between games it finds its way back beside her bed, while neither place is before my eyes.
  const unseen = (c, x, z) => { const dx = x - c.player.x, dz = z - c.player.z, d = Math.hypot(dx, dz); return d > 12 || (c.mode === 'walk' && d > 1.5 && (dx * Math.sin(c.facing) + dz * Math.cos(c.facing)) / d < -0.2); };
  const home = [BALL.home[0], BALL_R, -BALL.home[1]], isHome = () => ball.visible && Math.hypot(ball.position.x - home[0], ball.position.z - home[2]) < 0.05;
  // Lying about, it rolls out from under whoever walks into it (a paw, a wheel or my shoe), quicker than they come (`v`).
  const bump = (x, z, y, th, long, wide, v = 0) => {
    const dx = ball.position.x - x, dz = ball.position.z - z, on = dx * Math.sin(th) + dz * Math.cos(th), side = dx * Math.cos(th) - dz * Math.sin(th);
    if (Math.abs(ball.position.y - y) > 0.15 || on < -0.1 || on > long || Math.abs(side) > wide) return;
    const way = th + (side < 0 ? -0.7 : 0.7), off = Math.max(0.9, v * 1.6);
    dog.roll([Math.sin(way) * off, 0, Math.cos(way) * off]);
  };
  function tidy(c, idle) {
    if (idle && ball.visible && dog.left() && jessi.state !== 'fetch') {
      for (const [a, long, wide, v] of [[jessi, 0.3, 0.145, jessi.m.v], [pishi, 0.3, 0.125, pishi.m.v], [r2, 0.16, 0.155, bot.moves.bot.v]]) if ((a.moving || a.m?.mode === 'turn') && !a.hop) bump(a.pos.x, a.pos.z, a.pos.y, a.facing, long, wide, v);
      if (dog.still() && c.mode === 'walk' && c.going.lengthSq() > 0.01) bump(c.player.x, c.player.z, c.player.y, Math.atan2(c.going.x, c.going.z), 0.24, 0.2);
    }
    if (!idle || !ball.children.length || isHome() || !dog.left() || !dog.still() || jessi.state === 'fetch' || !unseen(c, home[0], home[2]) || (ball.visible && !unseen(c, ball.position.x, ball.position.z))) return;
    ball.position.set(...home); ball.visible = true;
  }
  const can = c => calm(c) && free.jessi() && free.bh22() && !!r2.vacuum && ball.visible && dog.left() && dog.still() && onField(at(ball.position)) && onField(at(jessi.pos), 0.3)
    && Math.abs(jessi.pos.y) < 0.05 && flat(jessi.pos, ball.position) > 1.3 && near(jessi.pos, c, 13) && !near(jessi.pos, c, 1);
  return { tidy, show: { ballgame: { a: all, states: ['ballgame'], go: start, stop: end, can } } };
}
