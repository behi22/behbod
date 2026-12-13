// The referee and his assistant in the 3D match: off the pitch along the touchlines, the flag for offside, the
// whistle, advantage, and each card shown to the player before play goes on; everyone turning to it while it is.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newMatch, stepMatch, startShootout, officiate, minApart, ACTS, DT, HALF, WIDE } from '../../web/src/games/pure/football.js';
import { AREA } from '../../web/src/games/pure/rules.js';
import { R, GOAL_W } from '../../web/src/games/pure/ball.js';

const seeded = s => () => ((s = (s * 16807) % 2147483647) / 2147483647);
// A match with the keepers in goal and everyone else far away standing still, and `set` placing who matters.
function scene(set) {
  const m = newMatch();
  m.players.forEach((p, i) => { if (p.role !== 'keeper') Object.assign(p, { x: -HALF + 4 + i, y: p.team ? -WIDE + 1 : -WIDE + 3 }); Object.assign(p, { vx: 0, vy: 0, act: null, think: 10 }); });
  Object.assign(m, { owner: null, last: null, pass: null, shot: null });
  set(m, m.squad);
  for (const p of m.players) Object.assign(p, { tx: p.x, ty: p.y, want: 0 });
  return m;
}
// One seeded stream per match, carried on from one call to the next.
const rngs = new WeakMap(), rngOf = m => rngs.get(m) || rngs.set(m, seeded(5)).get(m);
const play = (m, secs, each, ctl = null) => { const ev = [], rand = rngOf(m); for (let t = 0; t < secs; t += DT) { const e = stepMatch(m, rand, ctl); ev.push(...e); each?.(m, e); } return ev; };
// One of theirs (8) going into our 22 on the ball from behind: a tackle at `pace`, or a slide.
const fromBehind = (pace, slide = false, extra) => scene((m, ps) => {
  const a = ps[3], t = ps[8];
  Object.assign(a, { x: 2, y: 4, face: 0 }); m.owner = a; m.last = a; Object.assign(m.ball, { x: 2.5, y: 4.05, z: R });
  if (slide) Object.assign(t, { x: -0.2, y: 4, face: 0, vx: pace, act: { kind: 'slide', t: 0.05, ...ACTS.slide } });
  else Object.assign(t, { x: 1.2, y: 4, face: 0, vx: pace, act: { kind: 'tackle', t: ACTS.tackle.at - DT / 2, ...ACTS.tackle } });
  extra?.(m, ps);
});
// Steps until the referee has shown every card, noting the moment each went up and where everyone was.
function untilShown(m, secs = 12, each) {
  const shows = [], ev = [];
  play(m, secs, (m, e) => {
    ev.push(...e); each?.(m);
    const r = m.officials[0], a = r.act;
    if (a?.kind === 'card' && !shows.some(s => s.act === a)) shows.push({ act: a, card: a.card, who: a.who, d: Math.hypot(r.x - a.who.x, r.y - a.who.y), phase: m.phase, at: m.clock });
    for (const s of shows) if (!s.raised && s.act.t >= ACTS.card.at) s.raised = { booked: s.who.act?.kind === 'booked' };
  });
  return { shows, ev };
}

test('a ball out: the whistle, the referee stopped square to the pitch with his arm out the way it goes, the assistant\'s flag up; the rest walk back into shape and the ball sits still on its spot a moment before it is taken', () => {
  // Off whom it goes out, where and how: the restart, and his arm (he faces the pitch from the far side: right is -x).
  for (const [kind, off, ball, hand] of [['kickin', 8, { x: 4, y: WIDE - 0.2, vx: 0.9, vy: 4 }, 'l'], ['kickin', 3, { x: -3, y: WIDE - 0.2, vx: -0.9, vy: 4 }, 'r'],
    ['corner', 8, { x: HALF - 0.2, y: 4, vx: 4, vy: 0.5 }, 'l'], ['goalkick', 8, { x: -HALF + 0.2, y: -4, vx: -4, vy: -0.5 }, 'r']]) {
    const m = scene((m, ps) => { Object.assign(m.ball, ball, { z: R }); m.last = ps[off]; });
    const [ref, line] = m.officials, tag = `${kind} off ${off}`;
    let out = null, whistled = false, point = null, flag = false, fast = 0, still = 0, kick = null;
    const bringers = new Set(), far = new Map();
    play(m, 16, (m, e) => {
      if (kick) return;
      if (!out && e.some(x => x.kind === kind)) { out = m.clock; whistled = ref.act?.kind === 'whistle'; }
      if (!out) return;
      if (ref.act?.kind === 'point') { point ??= { hand: ref.act.hand, at: m.clock - out }; assert.ok(Math.hypot(ref.vx, ref.vy) < 0.3 && Math.abs(ref.face + Math.PI / 2) < 0.3, `${tag}: still, square to the pitch`); }
      flag ||= line.act?.kind === 'flag';
      // Those not bringing it ease to a walk (a second after the ball goes out, or after coming within 6 m of their place).
      if (m.bring?.by) bringers.add(m.bring.by);
      if (m.phase === 'set') for (const p of m.players) {
        if (Math.hypot(p.tx - p.x, p.ty - p.y) > 6) far.set(p, m.clock);
        if (!bringers.has(p) && p !== m.set.taker && m.clock - Math.max(out, far.get(p) ?? -9) > 1) fast = Math.max(fast, Math.hypot(p.vx, p.vy));
      }
      still = m.phase === 'set' && !m.bring && Math.hypot(m.ball.x - m.set.x, m.ball.y - m.set.y) < 1e-9 ? still + DT : m.phase === 'set' ? 0 : still;
      if (e.some(x => x.kind === 'pass' || x.kind === 'cross')) kick = still;
    });
    assert.ok(out !== null && whistled, `${tag}: the whistle`);
    assert.ok(point && point.hand === hand && point.at < 1.2, `${tag}: his arm out ${JSON.stringify(point)}`);
    assert.ok(flag, `${tag}: the flag`);
    assert.ok(fast < 1.62, `${tag}: walked back at up to ${fast.toFixed(2)} m/s`);
    assert.ok(kick >= 0.8, `${tag}: still on its spot ${kick?.toFixed(2)} s before it is taken`);
  }
});

test('a card owed when the ball goes out (advantage played) is shown before the restart, the referee on the pitch going across to the player', () => {
  const m = scene((m, ps) => { Object.assign(m.ball, { x: 4, y: WIDE - 0.2, vx: 0.4, vy: 4, z: R }); m.last = ps[8]; });
  // The player booked stands far along from the referee, who is on the pitch.
  const [ref] = m.officials, who = m.squad[6], stay = () => Object.assign(who, { x: -12, y: -6, vx: 0, vy: 0 });
  Object.assign(ref, { x: 2, y: 3, vx: 0, vy: 0 });
  m.toShow.push({ who, card: 'yellow' });
  let shown = null;
  const ev = play(m, 14, m => { stay(); if (ref.act?.kind === 'card') shown ??= Math.hypot(ref.x - who.x, ref.y - who.y); });
  assert.ok(shown !== null && shown < 2, `shown ${shown?.toFixed(2)} m from him`);
  assert.ok(!m.toShow.length && ev.some(e => e.kind === 'pass' || e.kind === 'cross'), 'then the kick-in');
});

test('a yellow: the referee goes to the player and holds it up to him, he protests, and play restarts only after', () => {
  const m = fromBehind(3);
  const { shows, ev } = untilShown(m);
  const f = ev.find(e => e.kind === 'foul'), t = m.squad[8];
  assert.equal(f.card, 'yellow');
  assert.equal(shows.length, 1);
  const s = shows[0];
  assert.ok(s.card === 'yellow' && s.who === t && s.d < 1.9, JSON.stringify({ card: s.card, d: s.d }));
  assert.ok(s.raised.booked, 'he protests as it goes up');
  const fk = ev.findIndex(e => e.kind === 'freekick'), whistle = ev.findIndex(e => e.kind === 'whistle');
  assert.ok(whistle >= 0 && fk > whistle, 'the free kick follows');
  assert.ok(m.toShow.length === 0);
});

test('the restart waits for the card: nothing is set while the referee is on his way or holding it up', () => {
  const m = fromBehind(3);
  let setWhileBusy = false;
  play(m, 12, (m, e) => { if (e.some(x => x.kind === 'freekick') && (m.toShow.length || m.officials[0].act?.kind === 'card')) setWhileBusy = true; });
  assert.ok(!setWhileBusy);
});

test('a red: he stands where his slide ends until the referee has shown it to him, then runs off over the nearer touchline, and only then does play go on, about five seconds after the whistle', () => {
  const m = fromBehind(5.5, true), s = m.squad[8];
  let at = null, moved = 0, restart = null, whistled = null, offAtRestart = null, sentY = null;
  const { shows, ev } = untilShown(m, 12, (m, e) => {
    if (s.off && m.toShow.length && Math.hypot(s.vx, s.vy) < 0.05) { at ||= { x: s.x, y: s.y }; moved = Math.max(moved, Math.hypot(s.x - at.x, s.y - at.y)); }
  });
  assert.ok(ev.some(e => e.kind === 'foul' && e.card === 'red'));
  assert.ok(at && moved < 0.05, `moved ${moved.toFixed(2)} m once stopped, before the card`);
  assert.ok(shows.length === 1 && shows[0].card === 'red' && shows[0].who === s && shows[0].d < 1.9 && shows[0].raised.booked);
  const m2 = fromBehind(5.5, true), s2 = m2.squad[8];
  play(m2, 14, (m, e) => {
    if (whistled === null && e.some(x => x.kind === 'whistle')) whistled = m.clock;
    if (sentY === null && e.some(x => x.kind === 'off')) sentY = s2.y;
    if (restart === null && e.some(x => x.kind === 'freekick')) { restart = m.clock; offAtRestart = Math.abs(s2.y); }
  });
  assert.ok(offAtRestart >= WIDE + 0.3, `${offAtRestart?.toFixed(2)} m out when play went on`);
  assert.ok(restart - whistled < 6.5, `${(restart - whistled).toFixed(1)} s stopped`);
  assert.ok(Math.abs(sentY) > 1 && Math.abs(Math.abs(s2.y) - (WIDE + 1.45)) < 0.05 && Math.sign(s2.y) === Math.sign(sentY), `just over the touchline nearer where he was sent off (at y ${sentY?.toFixed(2)}): ${s2.y.toFixed(2)}`);
});

test('a second yellow: the yellow, then the red, then he walks', () => {
  const m = fromBehind(3, false, m => { m.booked[m.squad[8].id] = true; });
  const { shows, ev } = untilShown(m);
  assert.ok(ev.some(e => e.kind === 'foul' && e.card === 'red' && e.second));
  assert.deepEqual(shows.map(s => s.card), ['yellow', 'red']);
  assert.ok(m.squad[8].walk && m.toShow.length === 0);
});

test('advantage: the referee signals play on; an offside: the assistant flags it with the hand toward that half and the referee whistles', () => {
  const m = scene((m, ps) => {
    const a = ps[3], b = ps[4], t = ps[8];
    Object.assign(a, { x: 2, y: 4, face: 0 }); Object.assign(b, { x: 9, y: 4 });
    Object.assign(m.ball, { x: 3.2, y: 4, vx: 9, vy: 0 }); m.last = a; m.pass = { from: a, to: b, x: 9, y: 4 };
    Object.assign(t, { x: 1.2, y: 4, face: 0, act: { kind: 'tackle', t: ACTS.tackle.at - DT / 2, ...ACTS.tackle } });
  });
  let sig = null;
  play(m, 0.6, m => { sig ||= m.officials[0].act?.kind; });
  assert.equal(sig, 'advantage');
  // Our 22 passes to our 10 past their two backs; a person plays our 22, as a bot never passes to one offside.
  const o = scene((m, ps) => {
    const a = ps[3], b = ps[4];
    Object.assign(ps[6], { x: 6, y: -4 }); Object.assign(ps[7], { x: 6, y: -1 });
    Object.assign(a, { x: 2, y: 0, face: Math.atan2(5, 8), act: { kind: 'pass', t: ACTS.pass.at - DT / 2, ...ACTS.pass, ax: 0, ay: 0 } });
    Object.assign(b, { x: 10, y: 5, think: 0 });
    m.owner = a; m.last = a; Object.assign(m.ball, { x: 2.5, y: 0, z: R });
  });
  let called = null, call = null;
  play(o, 4, (m, e) => { if (called === null && e.some(x => x.kind === 'offside')) called = m.clock; if (!call && called !== null && m.clock - called > 0.5) call = m.officials.map(q => q.act?.kind || null); }, { player: o.squad[3], mx: 0, my: 0 });
  // Ours offside in the bots' half (+x): facing the pitch, his right hand is toward it.
  assert.deepEqual(call, ['whistle', 'flag']);
  assert.equal(o.officials[1].act?.hand ?? o.officials[1].hand, 'r');
});

test('the offside drawing lasts only while play is stopped for it: gone when the free kick is set', () => {
  const o = scene((m, ps) => {
    const a = ps[3], b = ps[4];
    Object.assign(ps[6], { x: 6, y: -4 }); Object.assign(ps[7], { x: 6, y: -1 });
    Object.assign(a, { x: 2, y: 0, face: Math.atan2(5, 8), act: { kind: 'pass', t: ACTS.pass.at - DT / 2, ...ACTS.pass, ax: 0, ay: 0 } });
    Object.assign(b, { x: 10, y: 5, think: 0 });
    m.owner = a; m.last = a; Object.assign(m.ball, { x: 2.5, y: 0, z: R });
  });
  const seen = { stop: 0, other: 0 };
  let call = null;
  play(o, 8, (m, e) => {
    if (e.some(x => x.kind === 'offside')) call = { ...m.call };
    if (m.call) seen[m.phase === 'stop' ? 'stop' : 'other']++;
  }, { player: o.squad[3], mx: 0, my: 0 });
  assert.ok(call && Math.abs(call.x - 6) < 0.01 && call.was > call.x && call.by === o.squad[4], JSON.stringify(call && { x: call.x, was: call.was }));
  assert.ok(seen.stop > 100, 'shown while stopped');
  assert.equal(seen.other, 0, 'never once the free kick is set or played');
  assert.ok(o.phase === 'play' || o.phase === 'set');
});

test('at a penalty the assistant is on the goal line by the area when it is taken', () => {
  const m = scene((m, ps) => {
    const a = ps[3], t = ps[8];
    Object.assign(a, { x: HALF - 4, y: 1, face: 0 }); m.owner = a; m.last = a; Object.assign(m.ball, { x: HALF - 3.5, y: 1, z: R });
    Object.assign(t, { x: HALF - 4.8, y: 1, face: 0, act: { kind: 'tackle', t: ACTS.tackle.at - DT / 2, ...ACTS.tackle } });
  });
  let at = null, set = false, heading = [];
  play(m, 9, (m, e) => {
    set ||= e.some(x => x.kind === 'penalty');
    if (m.phase === 'stop' && m.next?.kind === 'penalty') heading.push(m.officials[1].tx);
    if (set && !at && m.phase === 'play') at = { x: m.officials[1].x, y: m.officials[1].y };
  });
  assert.ok(at && Math.abs(at.x - HALF) < 0.3 && Math.abs(at.y + GOAL_W / 2 + AREA) < 0.3, JSON.stringify(at));
  // From the whistle he heads for the goal line, never the spot first.
  assert.ok(heading.length > 10 && heading.every(x => x === HALF), JSON.stringify([...new Set(heading)]));
});

test('ten bot matches: the two officials off the pitch in play (but on the way back from a card or a penalty), the referee level with the ball on the far side, the assistant level with it on the near side, and nobody inside one', () => {
  const gaps = { ref: [], line: [] };
  let onPitch = 0, inside = 0, steps = 0, card = -9, pen = -9, out = 0;
  for (let i = 0; i < 10; i++) {
    const m = newMatch({ level: [0.72, 1, 1.32][i % 3] }), rand = seeded(900 + i * 17);
    for (let t = 0; t < 180 && m.phase !== 'over'; t += DT) {
      stepMatch(m, rand);
      const [ref, line] = m.officials;
      assert.equal(m.officials.length, 2);
      if (ref.act?.kind === 'card') card = m.clock;
      if (m.pen) pen = m.clock;
      out = Math.max(out, ...m.officials.map(o => Math.abs(o.y)));
      for (const o of m.officials) for (const q of [...m.squad, ...m.officials]) if (q !== o && Math.hypot(o.x - q.x, o.y - q.y) < minApart(o, q) - 1e-6) inside++;
      if (m.phase !== 'play') continue;
      steps++;
      if ((ref.y < WIDE && m.clock - card > 4) || (Math.abs(line.y) < WIDE && m.clock - pen > 3) || ref.y < 0 || line.y > 0) onPitch++;
      gaps.ref.push(Math.abs(ref.x - Math.max(-HALF + 1, Math.min(HALF - 1, m.ball.x))));
      gaps.line.push(Math.abs(line.x - Math.max(-HALF + 0.5, Math.min(HALF - 0.5, m.ball.x))));
    }
  }
  const pct = (xs, q) => xs.slice().sort((a, b) => a - b)[Math.floor(xs.length * q)];
  assert.equal(inside, 0, 'nobody inside an official');
  // The boards stand 1.8 m off the touchlines: an official stays clear of them.
  assert.ok(out <= WIDE + 1.4 + 1e-9, `${out.toFixed(2)} m out`);
  assert.equal(onPitch, 0, `on the pitch in ${onPitch} of ${steps} steps`);
  // They run, so they lag a sprint or a pass (most passes go faster than they run): level half the time and close most
  // of it.
  assert.ok(pct(gaps.ref, 0.5) < 2 && pct(gaps.ref, 0.75) < 4, `referee ${pct(gaps.ref, 0.5).toFixed(2)} m off the ball half the time, ${pct(gaps.ref, 0.75).toFixed(2)} three quarters`);
  assert.ok(pct(gaps.line, 0.5) < 2 && pct(gaps.line, 0.75) < 4, `assistant ${pct(gaps.line, 0.5).toFixed(2)} m off the line half the time, ${pct(gaps.line, 0.75).toFixed(2)} three quarters`);
});

test('a referee pinned at the boards by a runner coming at him from just below slides along them clear of him', () => {
  let inside = 0, worst = '';
  for (const along of [-0.12, -0.06, -0.02, 0.02, 0.06, 0.12]) for (const deg of [45, 60, 75, 90, 105, 120, 135]) for (const sp of [1.5, 3, 5]) {
    const m = newMatch(), ref = m.officials[0], q = m.squad[3], h = deg / 57.3;
    Object.assign(m.ball, { x: 0, y: 0, vx: 0, vy: 0 });
    Object.assign(ref, { x: along, y: WIDE + 1.4, vx: 0, vy: 0, face: -Math.PI / 2, act: null });
    Object.assign(q, { x: 0, y: WIDE + 0.71, vx: Math.cos(h) * sp, vy: Math.sin(h) * sp, face: h, act: null });
    officiate(m, []);
    const d = minApart(ref, q) - Math.hypot(ref.x - q.x, ref.y - q.y);
    if (d > inside) { inside = d; worst = `${along} m along, running at ${deg} degrees, ${sp} m/s`; }
  }
  assert.ok(inside < 1e-6, `${(inside * 100).toFixed(1)} cm inside him (${worst})`);
});

test('a referee pinned at the boards by a runner in any move, at any pace and heading, slides along them clear of him', () => {
  // Seeded runners just below him: in a move or not, 0 to 6.4 m/s, up to 30 cm along from him and 0.3 to 1.1 m below.
  const KINDS = [null, 'header', 'shoot', 'pass', 'cross', 'tackle', 'slide', 'fall', 'throw'], rnd = seeded(7), N = 20000;
  let n = 0, inside = 0, worst = '';
  for (let i = 0; i < N; i++) {
    const m = newMatch(), ref = m.officials[0], q = m.squad[3], h = rnd() * 2 * Math.PI, sp = rnd() * 6.4, kind = KINDS[Math.floor(rnd() * KINDS.length)];
    Object.assign(m.ball, { x: 0, y: 0, vx: 0, vy: 0 });
    Object.assign(ref, { x: (rnd() - 0.5) * 0.3, y: WIDE + 1.4, vx: 0, vy: 0, face: -Math.PI / 2, act: null });
    Object.assign(q, { x: (rnd() - 0.5) * 0.6, y: WIDE + 1.1 - rnd() * 0.8, vx: Math.cos(h) * sp, vy: Math.sin(h) * sp, face: h, down: kind === 'fall' ? 0.6 : 0,
      act: kind && { kind, ...ACTS[kind], t: rnd() * ACTS[kind].dur } });
    officiate(m, []);
    const d = minApart(ref, q) - Math.hypot(ref.x - q.x, ref.y - q.y);
    if (d > 1e-6) { n++; if (d > inside) { inside = d; worst = `${kind || 'running'} at ${sp.toFixed(1)} m/s, heading ${(h * 57.3).toFixed(0)} degrees`; } }
  }
  assert.equal(n, 0, `inside him in ${n} of ${N}, up to ${(inside * 100).toFixed(2)} cm (${worst})`);
});

test('someone standing where the referee would stop: he goes round him, shows the card, and play goes on', () => {
  const m = fromBehind(3);
  let placed = false;
  // Once the card is due: one of theirs standing on the spot 1.3 m from the booked player, the referee coming straight at it.
  const { shows, ev } = untilShown(m, 12, m => {
    if (placed || !m.toShow.length) return;
    placed = true;
    const t = m.squad[8], r = m.officials[0];
    Object.assign(t, { vx: 0, vy: 0 });
    Object.assign(m.squad[9], { x: t.x, y: t.y + 1.3, vx: 0, vy: 0 });
    Object.assign(r, { x: t.x, y: t.y + 2.4, vx: 0, vy: 0 });
  });
  assert.equal(shows.length, 1);
  assert.ok(m.toShow.length === 0 && ev.some(e => e.kind === 'freekick'), 'play goes on');
});

test('full time level while a card is being shown: the shootout waits for it, and it is shown once', () => {
  const m = fromBehind(3);
  let started = false, shownAt = null, kickAt = null;
  const { shows } = untilShown(m, 12, m => {
    const r = m.officials[0];
    if (!started && r.act?.kind === 'card' && r.act.t > 0.3) { started = true; m.score = [1, 1]; startShootout(m, seeded(4)); }
    if (started && shownAt === null && !m.toShow.length) shownAt = m.clock;
    if (started && kickAt === null && m.so?.state === 'kick') kickAt = m.clock;
  });
  assert.ok(started, 'the card went up');
  assert.equal(shows.length, 1, 'shown once');
  assert.equal(m.toShow.length, 0);
  assert.ok(shownAt !== null && kickAt !== null && shownAt < kickAt, `card shown at ${shownAt?.toFixed(2)} s, the first kick set at ${kickAt?.toFixed(2)} s`);
});

test('cards are kept per player for the score bug: a booking each, a second yellow turning that player\'s card red', () => {
  // Their 9 booked, then our 4, then their 9 again: two cards, his now red (a second yellow), ours still yellow.
  const m = fromBehind(3);
  play(m, 0.3);
  assert.deepEqual(m.cards.map(c => [c.team, c.num, c.card, c.second]), [[1, 9, 'yellow', false]]);
  const o = fromBehind(3, false, (m, ps) => {
    m.booked[ps[8].id] = true; m.cards.push({ id: ps[8].id, team: 1, num: 9, card: 'yellow', second: false });
    m.booked[ps[1].id] = true; m.cards.push({ id: ps[1].id, team: 0, num: 4, card: 'yellow', second: false });
  });
  play(o, 0.3);
  assert.deepEqual(o.cards.map(c => [c.team, c.num, c.card, c.second]), [[1, 9, 'red', true], [0, 4, 'yellow', false]]);
});

test('while a card is shown everyone turns to the referee, two of the booked player\'s teammates come over to have their word, and nobody is inside anyone', () => {
  const m = fromBehind(3, false, (m, ps) => {
    Object.assign(ps[9], { x: 6, y: 6 }); Object.assign(ps[6], { x: 0, y: 7 }); Object.assign(ps[7], { x: -4, y: -2 });
    Object.assign(ps[4], { x: 8, y: 1 }); Object.assign(ps[1], { x: -2, y: 1 });
  });
  let atRaise = null, inside = 0;
  play(m, 10, m => {
    const r = m.officials[0];
    // From a step after the tackle (it starts with his foot in the other's legs).
    if (m.clock > 0.05) for (let i = 0; i < m.players.length; i++) for (let j = i + 1; j < m.players.length; j++) { const p = m.players[i], q = m.players[j]; inside = Math.max(inside, minApart(p, q) - Math.hypot(p.x - q.x, p.y - q.y)); }
    if (!atRaise && r.act?.kind === 'card' && r.act.t >= ACTS.card.at + 0.4) {
      const who = r.act.who;
      atRaise = {
        off: m.players.filter(p => !p.down && p !== who).map(p => Math.abs(Math.atan2(Math.sin(Math.atan2(r.y - p.y, r.x - p.x) - p.face), Math.cos(Math.atan2(r.y - p.y, r.x - p.x) - p.face)))),
        word: m.players.filter(p => p.team === who.team && p !== who && p.act?.kind === 'protest').map(p => Math.hypot(p.x - who.x, p.y - who.y)),
      };
    }
  });
  assert.ok(atRaise, 'the card went up');
  assert.ok(Math.max(...atRaise.off) < 0.8, `turned to him to within ${(Math.max(...atRaise.off) * 57.3).toFixed(0)} degrees`);
  assert.equal(atRaise.word.length, 2, 'two teammates having their word');
  assert.ok(atRaise.word.every(d => d < 2.5), JSON.stringify(atRaise.word));
  assert.ok(inside < 0.01, `${(inside * 100).toFixed(1)} cm inside another at most`);
});

test('a fouled player keeps his facing while he falls, made the free kick\'s taker or with advantage played, and turns once he is up', () => {
  // Advantage: he has passed sideways as he is brought down from behind.
  const sideways = scene((m, ps) => {
    const a = ps[3], b = ps[4], t = ps[8];
    Object.assign(a, { x: 2, y: 4, face: 0 }); Object.assign(b, { x: 3.2, y: 12 });
    Object.assign(m.ball, { x: 3.2, y: 4, vx: 0, vy: 9 }); m.last = a; m.pass = { from: a, to: b, x: 3.2, y: 12 };
    Object.assign(t, { x: 1.2, y: 4, face: 0, act: { kind: 'tackle', t: ACTS.tackle.at - DT / 2, ...ACTS.tackle } });
  });
  for (const [m, how] of [[fromBehind(3, false), 'the taker'], [sideways, 'advantage']]) {
    const p = m.squad[3], off = a => Math.abs(Math.atan2(Math.sin(p.face - a), Math.cos(p.face - a)));
    let before = p.face, from = null, most = 0, taker = false, sig = null;
    play(m, 3, m => {
      sig ||= m.officials[0].act?.kind;
      if (p.act?.kind === 'fall') { from ??= before; taker ||= m.bring?.taker === p; most = Math.max(most, off(from)); }
      before = p.face;
    });
    assert.ok(from !== null && (how === 'advantage' ? sig === 'advantage' : taker), `${how}: he fell (${sig})`);
    assert.ok(most < 0.01, `${how}: turned ${(most * 57.3).toFixed(0)} degrees while falling`);
    assert.ok(off(from) > 0.5, `${how}: turned once he was up`);
  }
});

test('a player still falling when play stops gets up where he fell before he goes anywhere, as the free kick\'s or the kick-in\'s taker too', () => {
  // Fouled a moment ago (advantage played), he is going down as the ball rolls over the touchline: his side's kick-in.
  const kickIn = scene((m, ps) => {
    Object.assign(ps[3], { x: 8, y: WIDE - 1, face: 0.4, act: { kind: 'fall', t: 0.1, ...ACTS.fall }, down: ACTS.fall.dur - 0.1 });
    Object.assign(m.ball, { x: 8.5, y: WIDE - 0.3, z: R, vx: 0, vy: 3, vz: 0 }); m.last = ps[8];
  });
  for (const [m, how] of [[fromBehind(3, false), 'free kick'], [kickIn, 'kick-in']]) {
    const p = m.squad[3];
    let from = null, taker = false, turned = 0, fast = 0, upAt = null;
    play(m, 3, (m, e, t = m.clock) => {
      if (!from && m.phase !== 'play') from = { t, left: p.down, face: p.face, falling: p.act?.kind === 'fall' };
      if (!from || upAt !== null) return;
      taker ||= m.bring?.taker === p || m.set?.taker === p;
      if (!p.down) { upAt = t - from.t; return; }
      turned = Math.max(turned, Math.abs(Math.atan2(Math.sin(p.face - from.face), Math.cos(p.face - from.face)))); fast = Math.max(fast, Math.hypot(p.vx, p.vy));
    });
    assert.ok(from?.falling && taker && upAt !== null && upAt <= from.left + 2 * DT && turned < 0.01 && fast < 0.3,
      `${how}: ${from?.falling ? 'still falling' : 'the fall cut short'} as play stopped, ${from?.left.toFixed(2)} s of it left; ${taker ? 'the taker' : 'not the taker'}; up ${upAt === null ? 'not in 3 s' : `after ${upAt.toFixed(2)} s`}; while down turned ${turned.toFixed(2)} rad, up to ${fast.toFixed(2)} m/s`);
  }
});
