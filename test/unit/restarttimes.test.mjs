// Restarts through a hundred bot matches (each brought to its spot, taken by the right player, in a real restart's time)
// and free kicks set up directly. Apart from restarts.test.mjs, so the hundred matches run alongside its other tests.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeBall } from '../../web/src/games/pure/ball.js';
import { inGround } from '../../web/src/games/pure/ground.js';
import { newMatch, stepMatch, DT, HALF, WIDE } from '../../web/src/games/pure/football.js';

const seeded = s => () => ((s = (s * 16807) % 2147483647) / 2147483647);

// Bot matches: every restart from the ball going out (or the whistle) to its kick.
function restarts(games, secs = 150) {
  const out = [];
  for (let g = 0; g < games; g++) {
    const m = newMatch({ kickoff: g % 2 }), rand = seeded(31 + g);
    let cur = null, prev = { ...m.ball }, set = null;
    for (let t = 0; t < secs && m.phase !== 'over'; t += DT) {
      const ev = stepMatch(m, rand), b = m.ball;
      const e = ev.find(e => ['kickin', 'goalkick', 'corner'].includes(e.kind) || e.kind === 'whistle');
      if (m.phase === 'set') set = m.set;
      if (cur) {
        cur.fan ||= !!b.crowd;
        // A ball lost out of the ground (a fan nearest the spot has another): counted apart.
        const step = Math.hypot(b.x - prev.x, b.y - prev.y, b.z - prev.z);
        if (step > 0.25 && !inGround(prev, HALF, WIDE)) cur.lost++; else cur.worst = Math.max(cur.worst, step);
        // Taken: the taker on the ball in play, or a penalty struck (the ball still on the spot that step).
        if (set && ((m.phase === 'play' && m.owner) || m.phase === 'pen')) {
          Object.assign(cur, { secs: m.clock - cur.at, off: Math.hypot(b.x - set.x, b.y - set.y), taker: m.phase === 'pen' ? m.pen.taker : m.owner, set });
          out.push(cur); cur = null; set = null;
        }
      }
      if (e && !cur) cur = { kind: e.kind === 'whistle' ? e.for : e.kind, at: m.clock, worst: 0, lost: 0, fan: false, placed: m.phase === 'set' && Math.hypot(b.x - m.set.x, b.y - m.set.y) < 1e-9 };
      prev = { ...b };
    }
  }
  return out;
}
const median = a => [...a].sort((x, y) => x - y)[a.length >> 1];

test('each restart is brought to its spot, never put there (the ball moves no further in a step than a kick takes it), taken by the right player, in a real restart\'s time', () => {
  // A hundred matches: enough of every kind but free kicks for its median to hold from one set of matches to the next.
  const rs = restarts(100), lost = rs.reduce((a, r) => a + r.lost, 0);
  assert.ok(rs.length > 30 && !rs.some(r => r.placed), `${rs.length} restarts`);
  for (const r of rs) {
    const tag = `${r.kind} ${r.secs.toFixed(1)} s`;
    assert.ok(r.worst <= 0.25, `${tag}: the ball moved ${r.worst.toFixed(2)} m in a step`);
    assert.ok(r.off < 0.005, `${tag}: kicked ${r.off.toFixed(3)} m from its spot`);
    assert.ok(r.taker === r.set.taker && r.taker.team === r.set.team && (r.kind === 'goalkick') === (r.taker.role === 'keeper'), `${tag}: by ${r.taker.team}/${r.taker.role}, not ${r.set.team}'s taker`);
  }
  // The odd ball lost out of the ground is rare.
  assert.ok(lost <= 1, `${lost} lost in ${rs.length}`);
  // Free kicks are too few here for a steady median (it moves about a second from one set of matches to the next): only
  // their longest is checked here, their median in the next test. A ball through a fan's hands (caught or taken off the
  // boards, held up and thrown back) takes longer by that path: its longest is checked apart.
  const by = (k, fan) => rs.filter(r => r.kind === k && (fan === undefined || r.fan === fan)).map(r => r.secs);
  for (const [k, med, most] of [['kickin', 3.5, 9], ['corner', 5.5, 11], ['goalkick', 7, 10], ['freekick', null, 14]]) {
    const s = by(k), own = by(k, false);
    assert.ok(s.length >= 5 && own.length > 0 && (med === null || median(s) < med) && Math.max(...own) < most, `${k}: median ${median(s)?.toFixed(1)} s, longest ${Math.max(...own).toFixed(1)} s over ${s.length} (${own.length} not through a fan)`);
  }
  // (Over three sets of a hundred matches the longest is 11.7 s: a ball over the bar into the far corner of the stand.)
  const fans = rs.filter(r => r.fan).map(r => r.secs);
  assert.ok(fans.length && Math.max(...fans) < 12.5, `through a fan's hands: longest ${Math.max(...fans).toFixed(1)} s over ${fans.length}`);
});

test('a free kick is taken in a real free kick\'s time wherever the foul, with or without a card, the ball run on near or far', () => {
  const secs = [];
  let n = 0;
  for (const [fx, fy] of [[-9, -6], [-2, 3], [4, -8], [10, 2], [14, 7]]) for (const card of [false, true]) for (const v of [2, 8]) for (const a of [0.5, 2.4, 4.1]) {
    const m = newMatch(), rand = seeded(17 + n++);
    // Their 6 fouls our 10 at the spot; play stops as a whistle stops it, the ball running on from there.
    const fouled = m.players.find(p => p.team === 0 && p.num === 10), by = m.players.find(p => p.team === 1 && p.num === 6);
    Object.assign(fouled, { x: fx, y: fy, vx: 0, vy: 0 }); Object.assign(by, { x: fx + 0.6, y: fy + 0.3, vx: 0, vy: 0 });
    for (const p of m.players) { p.stopX = p.x; p.stopY = p.y; }
    Object.assign(m, { phase: 'stop', wait: 1.6, owner: null, last: fouled, next: { kind: 'freekick', team: 0, x: fx, y: fy }, toShow: card ? [{ who: by, card: 'yellow' }] : [] });
    Object.assign(m.ball, makeBall(), { x: fx, y: fy, vx: Math.cos(a) * v, vy: Math.sin(a) * v });
    let set = false, t = 0;
    for (; t < 30 && !(set && m.phase === 'play' && m.owner); t += DT) { stepMatch(m, rand); set ||= m.phase === 'set'; }
    secs.push(t);
  }
  assert.ok(secs.length === 60 && median(secs) < 6 && Math.max(...secs) < 14, `median ${median(secs).toFixed(1)} s, longest ${Math.max(...secs).toFixed(1)} s`);
});
