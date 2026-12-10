// Passing, crossing and shooting as a person plays them: a pass goes to the teammate aimed at, firm along the grass, and
// he comes to meet it; a cross is lofted to the one in the box aimed at, who heads it (a defender it reaches heads it
// clear); a shot strays with distance, pressure and a body turned away. And the two ways to play the pass and the shot
// he can pick between: a tap ('a') or held for power ('b').
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newMatch, stepMatch, passPace, DT, HALF, WIDE } from '../../web/src/games/pure/football.js';
import { offsideLine, LEVEL } from '../../web/src/games/pure/rules.js';

// Warmed up: neighboring seeds give near-equal first draws from this generator.
const seeded = s => { const r = () => ((s = (s * 16807) % 2147483647) / 2147483647); r(); r(); r(); return r; };
const ctl = (player, more = {}) => ({ player, mx: 0, my: 0, pass: false, cross: false, shoot: false, save: false, charge: false, chargePass: false, ...more });
const segDist = (p, a, b) => { const dx = b.x - a.x, dy = b.y - a.y, L = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / L)); return Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t); };
const angOff = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

// A scene somewhere on the pitch: our 22 (me) on the ball, our 10 `d` meters away in any direction, both standing or
// on the move; the others anywhere, but none of theirs within 4 m of the pass's line or of my 10, my other teammates
// well off its way, and my 10 onside. `press`: one of theirs `off` meters from the line, halfway along it.
function passScene(rand, d, press = null, opts) {
  for (let tries = 0; tries < 500; tries++) {
    const m = newMatch({ opts }), ps = m.players, me = ps.find(p => p.team === 0 && p.num === 22), to = ps.find(p => p.team === 0 && p.num === 10);
    const px = -14 + rand() * 24, py = (rand() - 0.5) * 16, th = (rand() - 0.5) * 2 * Math.PI, tx = px + Math.cos(th) * d, ty = py + Math.sin(th) * d;
    if (Math.abs(tx) > 16 || Math.abs(ty) > 10.5) continue;
    const runA = rand() * 2 * Math.PI, runS = rand() < 0.4 ? 0 : 1 + rand() * 4, myA = rand() * 2 * Math.PI, myS = rand() < 0.5 ? 0 : 1 + rand() * 3;
    Object.assign(me, { x: px, y: py, vx: Math.cos(myA) * myS, vy: Math.sin(myA) * myS, face: myS ? myA : th, act: null, cool: 0 });
    Object.assign(to, { x: tx, y: ty, vx: Math.cos(runA) * runS, vy: Math.sin(runA) * runS, face: runS ? runA : th + Math.PI, act: null, cool: 0 });
    const a = { x: px, y: py }, b = { x: tx, y: ty };
    let bad = false;
    for (const p of ps) {
      if (p === me || p === to) continue;
      if (p.role === 'keeper') { Object.assign(p, { x: p.team ? HALF - 0.5 : -HALF + 0.5, y: 0, vx: 0, vy: 0 }); continue; }
      let placed = false;
      for (let k = 0; k < 200 && !placed; k++) {
        const x = -17 + rand() * 34, y = (rand() - 0.5) * 21, q = { x, y };
        if (Math.hypot(x - px, y - py) < 3 || Math.hypot(x - tx, y - ty) < 4) continue;
        if (p.team === 1 && segDist(q, a, b) < 4) continue;
        if (p.team === 0 && angOff(Math.atan2(y - py, x - px), th) < 0.9) continue;
        Object.assign(p, { x, y, vx: 0, vy: 0 }); placed = true;
      }
      if (!placed) bad = true;
    }
    if (bad) continue;
    if (press) {
      const o = ps.find(p => p.team === 1 && p.role === 'back'), s = rand() < 0.5 ? 1 : -1, nx = -Math.sin(th) * s, ny = Math.cos(th) * s;
      Object.assign(o, { x: px + Math.cos(th) * d * 0.5 + nx * press, y: py + Math.sin(th) * d * 0.5 + ny * press, vx: 0, vy: 0, face: Math.atan2(-ny, -nx) });
      if (Math.abs(o.x) > HALF - 1 || Math.abs(o.y) > WIDE - 0.5) continue;
    }
    if (tx > offsideLine(ps, 0, px) + LEVEL - 0.3) continue;
    for (const p of ps) p.think = rand() * 0.15;
    const s2 = Math.hypot(me.vx, me.vy);
    Object.assign(m.ball, { x: px + Math.cos(me.face) * (0.48 + s2 * 0.05), y: py + Math.sin(me.face) * (0.48 + s2 * 0.05), z: 0.11, vx: me.vx, vy: me.vy, vz: 0 });
    Object.assign(m, { owner: me, last: me, pass: null, shot: null, watch: null });
    return { m, me, to, th, from: { x: tx, y: ty } };
  }
  throw new Error('no scene');
}
// One pass, J pressed with the nearest of the eight ways toward my 10 (held for power: pressed standing, held `hold`
// steps and let go with that way held), then I am handed whoever it is for with the stick let go, as the match does.
// Who has it within five seconds, how fast it left, and where my 10 took it.
function pass(rand, d, press = null, { opts, hold = 0 } = {}) {
  const { m, me, to, th, from } = passScene(rand, d, press, opts), q = Math.round(th / (Math.PI / 4)) * (Math.PI / 4);
  let you = me, out = null;
  for (let s = 0; s < 5 / DT; s++) {
    const go = s === hold, ev = stepMatch(m, rand, you === me && !out ? ctl(me, { pass: s === 0, chargePass: s < hold, mx: go ? Math.cos(q) : 0, my: go ? Math.sin(q) : 0 }) : ctl(you));
    if (!out && ev.some(e => e.kind === 'pass')) { out = { v: Math.hypot(m.ball.vx, m.ball.vy), z: m.ball.z, aimed: m.pass?.to === to }; if (m.pass?.to?.team === 0) you = m.pass.to; }
    if (out && m.owner) return { ...out, res: m.owner === to ? 'mate' : m.owner.team === 0 ? 'ours' : 'them', came: Math.hypot(to.x - me.x, to.y - me.y) < Math.hypot(from.x - me.x, from.y - me.y) };
    if (m.phase !== 'play') return { ...out, res: 'out' };
  }
  return { ...out, res: 'none' };
}

test('a pass goes to the teammate it is aimed at: of 200 unpressured ones from 5 to 24 m, in varied scenes, at least 95% are his', () => {
  const res = { mate: 0, other: 0 }, short = [];
  for (let n = 0; n < 200; n++) {
    const d = 5 + (n % 5) * 4.75, r = pass(seeded(9001 + n * 131), d);
    if (r.res === 'mate') res.mate++; else { res.other++; if (short.length < 5) short.push({ d, ...r }); }
  }
  assert.ok(res.mate >= 190, `${res.mate} of 200 reached him: ${JSON.stringify(short)}`);
});

test('a pass is firm along the grass (8 to 17 m/s by its length), and the one it is for comes to meet it', () => {
  for (const [d, lo, hi] of [[5, 8, 9.5], [10, 10, 12], [20, 13.5, 16], [30, 15.5, 18]]) { const v = passPace(d); assert.ok(v >= lo && v <= hi, `${d} m: ${v.toFixed(1)} m/s`); }
  let came = 0, low = 0, n = 0;
  for (let i = 0; i < 60; i++) {
    const r = pass(seeded(300 + i * 71), 12);
    if (r.res !== 'mate') continue;
    n++; if (r.came) came++; if (r.z < 0.12) low++;
  }
  assert.equal(low, n, 'struck along the grass');
  assert.ok(came >= n * 0.8, `he came toward the ball for ${came} of ${n}`);
});

test('one of theirs near the line cuts it out more the nearer he stands: most at half a meter, about half at a meter, almost none from 3 m', () => {
  const cut = off => { let them = 0; for (let n = 0; n < 100; n++) if (pass(seeded(7000 + n * 59), 10, off).res === 'them') them++; return them; };
  const [near, mid, far] = [0.5, 1, 3].map(cut);
  assert.ok(near >= 70, `${near} of 100 cut out from 0.5 m`);
  assert.ok(mid >= 25 && mid <= 75, `${mid} of 100 cut out from 1 m`);
  assert.ok(far <= 5, `${far} of 100 cut out from 3 m: never a soft ball anyone near picks off`);
});

test('the bots pass the same way: firm, and most of their passes find a teammate', () => {
  let passes = 0, kept = 0, speed = 0;
  for (let n = 0; n < 4; n++) {
    const m = newMatch(), rand = seeded(77 + n * 1009);
    let open = null;
    for (let s = 0; s < 120 / DT && m.phase !== 'over'; s++) for (const e of stepMatch(m, rand)) {
      if (e.kind === 'pass') { passes++; open = e.by.team; speed += Math.hypot(m.ball.vx, m.ball.vy); }
      if (open !== null && e.kind === 'control') { if (e.by.team === open) kept++; open = null; }
      if (open !== null && ['save', 'claim', 'whistle', 'kickin', 'corner', 'goalkick', 'freekick', 'goal'].includes(e.kind)) open = null;
    }
  }
  assert.ok(speed / passes >= 8.5, `they leave at ${(speed / passes).toFixed(1)} m/s on average`);
  assert.ok(kept / passes >= 0.55, `${kept} of ${passes} found a teammate`);
});

// Our 22 (me) wide and deep on the ball, our 10 in the box with one of theirs marking him goal side and one by the near
// post: L with the nearest of the eight ways toward the 10, then I am handed him with the stick let go.
function cross(rand, { press = false } = {}) {
  const m = newMatch(), ps = m.players, me = ps.find(p => p.team === 0 && p.num === 22), to = ps.find(p => p.team === 0 && p.num === 10), k = ps.find(p => p.team === 1 && p.role === 'keeper');
  const side = rand() < 0.5 ? 1 : -1, cx = HALF - 5 - rand() * 9, cy = side * (6 + rand() * 4.5), tx = HALF - 5 - rand() * 4, ty = (rand() - 0.5) * 5;
  for (const p of ps) if (p !== me && p !== to && p !== k) Object.assign(p, { x: -6 - (p.id % 5) * 2, y: (p.id % 5) * 3 - 6, vx: 0, vy: 0 });
  const backs = ps.filter(p => p.team === 1 && p.role === 'back');
  Object.assign(backs[0], { x: tx + 1.2 + rand(), y: ty + (rand() - 0.5) * 2 });
  Object.assign(backs[1], { x: HALF - 3, y: side * 2.5 });
  Object.assign(me, { x: cx, y: cy, face: Math.atan2(-cy, HALF - cx), act: null });
  Object.assign(to, { x: tx, y: ty, face: Math.PI, act: null });
  Object.assign(k, { x: HALF - 0.6, y: side * 0.8, act: null });
  Object.assign(m, { owner: me, last: me, pass: null, shot: null, watch: null });
  Object.assign(m.ball, { x: cx + Math.cos(me.face) * 0.48, y: cy + Math.sin(me.face) * 0.48, z: 0.11 });
  for (const p of ps) p.think = rand() * 0.15;
  const th = Math.atan2(ty - cy, tx - cx), q = Math.round(th / (Math.PI / 4)) * (Math.PI / 4), out = { apex: 0, first: null, header: false, goal: false, to: null };
  let you = me, tapped = false;
  for (let s = 0; s < 4 / DT && m.phase === 'play'; s++) {
    const c = s === 0 ? ctl(me, { cross: true, mx: Math.cos(q), my: Math.sin(q) }) : ctl(you);
    // Pressing shoot as it comes, well before it is there: the header waits for the ball.
    if (press && out.to && !tapped && Math.hypot(m.ball.x - to.x, m.ball.y - to.y) < 4) { c.shoot = true; tapped = true; }
    const ev = stepMatch(m, rand, c);
    if (!out.to && ev.some(e => e.kind === 'cross')) { out.to = m.pass?.to; if (out.to) you = out.to; }
    if (out.to && !out.first && m.last !== me) out.first = m.last;
    if (out.to && m.last === me) out.apex = Math.max(out.apex, m.ball.z);
    for (const e of ev) {
      if (e.kind === 'shot' && e.header !== undefined && e.by === to) out.header = true;
      if (e.kind === 'goal' && e.team === 0) out.goal = true;
    }
    if (out.to && m.owner) break;
  }
  return { ...out, mine: out.to === to, first: out.first === to ? 'him' : out.first?.team === 1 ? 'them' : 'other' };
}

test("a cross is lofted to the teammate in the box it is aimed at, who heads it without a press; a marker it reaches heads it clear", () => {
  const t = { lofted: 0, mine: 0, him: 0, them: 0, headed: 0, goals: 0 };
  for (let n = 0; n < 100; n++) {
    const c = cross(seeded(4242 + n * 97));
    if (c.apex > 1.9) t.lofted++; if (c.mine) t.mine++; if (c.first === 'him') t.him++; if (c.first === 'them') t.them++; if (c.header) t.headed++; if (c.goal) t.goals++;
  }
  assert.equal(t.lofted, 100, `lofted over the heads (2 m and more) in ${t.lofted}`);
  assert.equal(t.mine, 100, `for the one aimed at in ${t.mine}`);
  assert.ok(t.headed >= 35 && t.him >= 50, `he got to it first in ${t.him} and headed it in ${t.headed} of 100`);
  assert.ok(t.them >= 10 && t.them <= 45, `the marker got to it first in ${t.them}`);
  assert.ok(t.goals >= 5 && t.goals <= 40, `${t.goals} of 100 headed in`);
});

test('pressing shoot as the cross comes waits for the ball: he heads it as often as without the press', () => {
  let without = 0, withPress = 0;
  for (let n = 0; n < 60; n++) { if (cross(seeded(5100 + n * 37)).header) without++; if (cross(seeded(5100 + n * 37), { press: true }).header) withPress++; }
  assert.ok(withPress >= without - 3 && withPress >= 20, `headed ${withPress} pressing, ${without} not`);
});

test('the cross goes to the one in the box it is aimed at; with no way held, to the most central', () => {
  for (const side of [1, -1]) for (const aim of [10, 4, null]) {
    const m = newMatch(), ps = m.players, me = ps.find(p => p.team === 0 && p.num === 22), num = n => ps.find(p => p.team === 0 && p.num === n);
    for (const p of ps) if (p.role !== 'keeper') Object.assign(p, { x: -8 - (p.id % 5) * 2, y: (p.id % 5) * 3 - 6 });
    // My 10 at the far post, our 4 in the middle, me out wide.
    Object.assign(me, { x: HALF - 9, y: side * 9, face: -side * Math.PI / 2 }); Object.assign(num(10), { x: HALF - 3, y: -side }); Object.assign(num(4), { x: HALF - 9.5, y: side * 0.2 });
    Object.assign(m, { owner: me, last: me }); Object.assign(m.ball, { x: HALF - 9, y: side * 8.52 });
    const to = aim && num(aim), dx = to ? to.x - me.x : 0, dy = to ? to.y - me.y : 0, L = Math.hypot(dx, dy) || 1;
    let got;
    for (let s = 0; s < 1 / DT && !got; s++) if (stepMatch(m, seeded(3), ctl(me, { cross: s === 0, mx: dx / L, my: dy / L })).some(e => e.kind === 'cross')) got = m.pass.to;
    assert.equal(got?.num, aim ?? 4, `aimed at ${aim}, side ${side}`);
  }
});

// Our 22 alone `d` meters out (their keeper in goal, the rest far off), standing `face` off the way to goal, maybe
// with one of theirs `presser` meters to his side; a tap of shoot, or shoot held `hold` steps with the bar, the way
// across held (`way`) as it goes.
function shot(rand, d, { face = 0, presser = null, opts, hold = null, way = 0 } = {}) {
  const m = newMatch({ opts }), me = m.players.find(p => p.team === 0 && p.num === 22), k = m.players.find(p => p.team === 1 && p.role === 'keeper');
  for (const p of m.players) if (p !== me && p !== k) Object.assign(p, { x: -HALF + 3 + (p.id % 5), y: (p.id % 5) * 2 - 4, think: 99 });
  const y = (rand() - 0.5) * 8;
  Object.assign(me, { x: HALF - d, y, face, act: null }); Object.assign(k, { x: HALF - 0.4, y: y * 0.2, act: null });
  if (presser !== null) Object.assign(m.players.find(p => p.team === 1 && p.num === 3), { x: HALF - d + 0.5, y: y + presser, think: 99, cool: 9 });
  Object.assign(m, { owner: me, last: me, pass: null, shot: null });
  Object.assign(m.ball, { x: HALF - d + Math.cos(face) * 0.48, y: y + Math.sin(face) * 0.48, z: 0.11 });
  const out = { res: 'off', v: 0, z: 0, y: 0 };
  let struck = false;
  for (let s = 0; s < 6 / DT; s++) {
    const ev = stepMatch(m, rand, ctl(me, { shoot: s === 0, charge: hold !== null && s < hold, my: s === (hold ?? 0) ? way : 0 }));
    // Where it is headed across the goal line as it leaves the foot, and how high it goes.
    if (ev.some(e => e.kind === 'shot')) { struck = true; out.v = Math.hypot(m.ball.vx, m.ball.vy); out.y = m.ball.y + (m.ball.vy * (HALF - m.ball.x)) / m.ball.vx; }
    if (struck && m.last === me) out.z = Math.max(out.z, m.ball.z);
    if (ev.some(e => e.kind === 'goal')) { out.res = 'in'; break; }
    if (ev.some(e => e.kind === 'save')) { out.res = 'saved'; break; }
    if (struck && (m.phase !== 'play' || Math.hypot(m.ball.vx, m.ball.vy) < 0.5)) break;
  }
  return out;
}
const onTarget = (n, f) => { let on = 0; for (let i = 0; i < n; i++) if (f(i).res !== 'off') on++; return on; };

test('a shot strays more under pressure and struck with the body turned away (for a person as for a bot), and turned it is weaker', () => {
  const clean = onTarget(100, i => shot(seeded(800 + i * 13), 14)), pressed = onTarget(100, i => shot(seeded(800 + i * 13), 14, { presser: 1.6 }));
  const turned = onTarget(100, i => shot(seeded(800 + i * 13), 14, { face: Math.PI / 2 }));
  assert.ok(pressed <= clean - 15, `on target ${clean} of 100 clean, ${pressed} pressed`);
  assert.ok(turned <= clean - 10, `on target ${clean} of 100 facing the goal, ${turned} turned away`);
  const weak = shot(seeded(5), 10, { face: Math.PI / 2 }).v, full = shot(seeded(5), 10).v;
  assert.ok(weak < full * 0.96, `struck at ${weak.toFixed(1)} m/s turned away, ${full.toFixed(1)} facing the goal`);
});

test('a shot from close in never flies off upward: from 0.4 to 3 m, any way he faces, pressed or not, tapped or held full, it stays below 5 m', () => {
  let worst = 0, at = '';
  for (let i = 0; i < 200; i++) {
    const rand = seeded(1300 + i * 7), d = 0.4 + rand() * 2.6, face = (rand() - 0.5) * 2 * Math.PI, presser = rand() < 0.5 ? 0.8 + rand() : null;
    const z = shot(rand, d, { face, presser, ...(i % 2 ? { opts: { pass: 'a', shoot: 'b' }, hold: Math.round(0.9 / DT) } : {}) }).z;
    if (z > worst) { worst = z; at = `${d.toFixed(1)} m out, facing ${face.toFixed(1)}${presser ? ', pressed' : ''}${i % 2 ? ', held full' : ''}`; }
  }
  assert.ok(worst < 5, `rose to ${worst.toFixed(1)} m (${at})`);
});

test("held for power ('b'): a pass's pace follows the bar (a tap the softest, full the hardest), to the same teammate", () => {
  const b = { pass: 'b', shoot: 'a' }, at = h => pass(seeded(4100), 10, null, { opts: b, hold: h }), auto = pass(seeded(4100), 10);
  const tap = at(0), half = at(Math.round(0.45 / DT)), full = at(Math.round(1 / DT));
  assert.ok(tap.v < auto.v * 0.7 && full.v > auto.v * 1.3 && Math.abs(half.v - auto.v) < auto.v * 0.1, `tap ${tap.v.toFixed(1)}, half ${half.v.toFixed(1)}, full ${full.v.toFixed(1)}, a tap's pass ${auto.v.toFixed(1)} m/s`);
  assert.ok(tap.aimed && half.aimed && full.aimed, 'to the one aimed at');
  let mate = 0;
  for (let n = 0; n < 50; n++) if (pass(seeded(9001 + n * 131), 10, null, { opts: b, hold: Math.round(0.45 / DT) }).res === 'mate') mate++;
  assert.ok(mate >= 47, `half the bar reaches him ${mate} of 50 times`);
});

test("held for power ('b'): a shot's pace and height follow the bar, a tap from 30 m never goes in, and the way held picks the side", () => {
  const b = { pass: 'a', shoot: 'b' }, at = (h, d = 10, way = 0, s = 31) => shot(seeded(s), d, { opts: b, hold: h, way });
  const tap = at(0), half = at(Math.round(0.45 / DT)), full = at(Math.round(1 / DT));
  assert.ok(tap.v < 16 && half.v > 19 && half.v < 23 && full.v > 26, `pace: tap ${tap.v.toFixed(1)}, half ${half.v.toFixed(1)}, full ${full.v.toFixed(1)} m/s`);
  assert.ok(tap.z < 0.6 && full.z > half.z + 0.6, `height: tap ${tap.z.toFixed(2)}, half ${half.z.toFixed(2)}, full ${full.z.toFixed(2)} m`);
  let far = 0;
  for (let n = 0; n < 100; n++) if (at(0, 30, 0, 900 + n * 17).res === 'in') far++;
  assert.equal(far, 0, `a tap from 30 m went in ${far} times`);
  for (const way of [1, -1]) {
    let side = 0;
    for (let n = 0; n < 20; n++) if (Math.sign(at(Math.round(0.6 / DT), 10, way, 700 + n * 23).y) === way) side++;
    assert.ok(side >= 17, `held ${way > 0 ? 'one' : 'the other'} way: ${side} of 20 that side`);
  }
});
