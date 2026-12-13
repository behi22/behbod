// The save of the week in 3D: the week, the house's match played the same in every browser, saves filmed, and a
// visitor's own save kept and checked.
import test from 'node:test';
import assert from 'node:assert/strict';
import { isoWeek, weekKey, sinSame, cosSame, atan2Same, hypotSame, same, savePoints, makeRecorder, makeWeekSearch, pack, unpack, choose, HZ, BEFORE, AFTER, KINDS } from '../../web/src/games/pure/matchrec.js';
import { newMatch, stepMatch, DT } from '../../web/src/games/pure/football.js';

const seeded = (s = 9) => () => ((s = (s * 16807) % 2147483647) / 2147483647);
const week = '2026-W47';
const played = w => { const s = makeWeekSearch(w); while (!s.run(500)); return s.best; };
const house = played(week);

test('the week is the ISO week: Monday to Sunday, week 1 holding the year\'s first Thursday', () => {
  assert.deepEqual(isoWeek(2026, 11, 21), { year: 2026, week: 47 });
  assert.deepEqual(isoWeek(2026, 11, 16), { year: 2026, week: 47 });
  assert.deepEqual(isoWeek(2026, 11, 15), { year: 2026, week: 46 });
  assert.deepEqual(isoWeek(2026, 12, 31), { year: 2026, week: 53 });
  assert.deepEqual(isoWeek(2027, 1, 3), { year: 2026, week: 53 });
  assert.deepEqual(isoWeek(2027, 1, 4), { year: 2027, week: 1 });
  assert.deepEqual(isoWeek(2024, 12, 30), { year: 2025, week: 1 });
});

test('by the calendar in Vancouver: Monday early in the morning there is already Monday in London, still Sunday there', () => {
  assert.equal(weekKey(new Date('2026-11-23T05:00:00Z')), '2026-W47');
  assert.equal(weekKey(new Date('2026-11-23T12:00:00Z')), '2026-W48');
  assert.equal(weekKey(new Date('2026-06-15T05:00:00Z')), '2026-W24');
  assert.equal(weekKey(new Date('2026-06-15T12:00:00Z')), '2026-W25');
  assert.equal(weekKey(new Date('2027-01-04T05:00:00Z')), '2026-W53');
  assert.equal(weekKey(new Date('2027-01-04T12:00:00Z')), '2027-W01');
});

test('the plain-arithmetic sine, cosine, atan2 and hypot agree with the browser\'s, and the swap always puts them back', () => {
  const r = seeded(4);
  for (let i = 0; i < 5000; i++) {
    const x = (r() - 0.5) * 2000, y = (r() - 0.5) * 60, z = (r() - 0.5) * 60;
    assert.ok(Math.abs(sinSame(x) - Math.sin(x)) < 1e-9, `sin ${x}`);
    assert.ok(Math.abs(cosSame(x) - Math.cos(x)) < 1e-9, `cos ${x}`);
    assert.ok(Math.abs(atan2Same(y, z) - Math.atan2(y, z)) < 1e-12, `atan2 ${y} ${z}`);
  }
  for (const [y, x] of [[0, 1], [0, -1], [1, 0], [-1, 0], [0, 0], [-0.5, -2], [3, -1e-9]]) assert.ok(Math.abs(atan2Same(y, x) - Math.atan2(y, x)) < 1e-12, `${y} ${x}`);
  assert.equal(hypotSame(3, 4), 5);
  const { sin, cos, atan2, hypot } = Math;
  assert.throws(() => same(() => { assert.equal(Math.atan2, atan2Same); throw new Error('x'); }));
  assert.equal(Math.sin, sin); assert.equal(Math.cos, cos); assert.equal(Math.atan2, atan2); assert.equal(Math.hypot, hypot);
});

test('harder saves score more: further to go, a dive, struck from closer, held', () => {
  const base = { moved: 0.5, dived: false, distance: 10, held: false };
  assert.ok(savePoints({ ...base, moved: 1.5 }) > savePoints(base));
  assert.ok(savePoints({ ...base, dived: true }) > savePoints(base));
  assert.ok(savePoints({ ...base, distance: 6 }) > savePoints(base));
  assert.ok(savePoints({ ...base, held: true }) > savePoints(base));
  assert.equal(savePoints({ ...base, distance: 30 }), savePoints({ ...base, distance: 14 }));
});

test('the house\'s save of the week: a real save by BEHI FC\'s keeper, the same every time for the same week', () => {
  assert.ok(house, 'there is a save');
  assert.equal(house.who, 'house'); assert.equal(house.week, week);
  assert.equal(house.frames.length, Math.round((BEFORE + AFTER) * HZ));
  // At the save, BEHI FC's keeper (player 0) is within reach of the ball.
  const f = house.frames[house.saveAt], k = f.p[0];
  assert.ok(Math.hypot(f.b[0] - k[0], f.b[1] - k[1]) < 2.6, `ball ${f.b[0]},${f.b[1]} keeper ${k[0]},${k[1]}`);
  assert.ok(house.minute >= 0 && house.minute <= 90);
  assert.deepEqual(played(week), house);
  assert.notDeepEqual(played('2026-W48').frames, house.frames);
});

test('a week whose keeper has made no save by the end of its search plays on, up to twice as long, for one', () => {
  const searched = opts => { const s = makeWeekSearch(week, opts); while (!s.run(500)); return s; };
  // When its first save is filmed; a search ending before that plays on to it, unless it would take twice as long.
  const at = searched({ maxClock: Infinity, maxSaves: 1 }).clock, on = searched({ maxClock: at * 0.75 }), off = searched({ maxClock: at / 3 });
  assert.ok(on.best && Math.abs(on.clock - at) < 1e-9, `on to ${on.clock.toFixed(2)} s for the save filmed at ${at.toFixed(2)} s`);
  assert.ok(off.best === null && Math.abs(off.clock - (2 * at) / 3) < 0.01, `given up at ${off.clock.toFixed(2)} s`);
});

test('it comes out the same whatever the browser\'s own sine, cosine, atan2 and hypot round to', () => {
  const { sin, cos, atan2, hypot } = Math;
  Object.assign(Math, { sin: x => sin(x) * (1 + 2e-16), cos: x => cos(x) * (1 - 2e-16), atan2: (y, x) => atan2(y, x) * (1 + 2e-16), hypot: (...v) => hypot(...v) * (1 + 2e-16) });
  try { assert.deepEqual(played(week), house); } finally { Object.assign(Math, { sin, cos, atan2, hypot }); }
});

test('a few steps at a time it is the same match as all at once', () => {
  const s = makeWeekSearch(week), r = seeded(2);
  while (!s.run(1 + Math.floor(r() * 40)));
  assert.deepEqual(s.best, house);
});

test('only BEHI FC\'s keeper\'s saves are filmed, each with the seconds round it, and one still being filmed at the end is kept', () => {
  // Matches until two saves have been filmed (most matches have two or more; the odd one has one).
  const clips = [];
  for (let seed = 5; clips.length < 2 && seed < 10; seed++) {
    const m = newMatch({ kickoff: 1 }), r = seeded(seed), rec = makeRecorder({ length: 360 });
    let shotAt = false, saves = 0;
    for (let i = 0; i < 120 * 360; i++) {
      const evs = stepMatch(m, r);
      for (const e of evs) {
        if (e.kind === 'shot' && e.by.team === 1) shotAt = true;
        if (e.kind === 'save' && e.by.team === 0 && shotAt) { saves++; shotAt = false; }
        if (e.kind === 'goal' || e.kind === 'kickoff') shotAt = false;
      }
      rec.step(m, evs);
    }
    rec.flush();
    assert.equal(rec.clips.length, saves);
    clips.push(...rec.clips);
  }
  assert.ok(clips.length >= 2, `${clips.length} saves`);
  for (const c of clips) {
    assert.ok(c.frames.length >= 10 && c.frames.length <= Math.round((BEFORE + AFTER) * HZ));
    assert.ok(c.saveAt >= 0 && c.saveAt < c.frames.length);
    assert.ok(Number.isInteger(c.minute) && c.minute >= 0 && c.minute <= 90);
    assert.ok(unpack(pack({ ...c, week }), week), 'a clip filmed in play passes the checks for storage');
  }
});

test('a save\'s clip never runs across a ball put in place: it starts after one before the save and ends before one after it', () => {
  // The ball drifts 3 cm a step, so each frame says when it was filmed; it is put 5 m away a second before the save and
  // half a second after it.
  const m = newMatch(), rec = makeRecorder(), k = m.players.find(p => p.team === 0 && p.role === 'keeper'), them = m.players.find(p => p.team === 1);
  const steps = s => { for (let i = 0; i < Math.round(s / DT); i++) { m.ball.y += 0.03; rec.step(m, []); } };
  steps(2); m.ball.x += 5; steps(0.6);
  rec.step(m, [{ kind: 'shot', by: them }]); steps(0.4);
  const savedAt = m.ball.y;
  rec.step(m, [{ kind: 'save', by: k, held: false }]); steps(0.5); m.ball.x += 5; steps(1.5);
  rec.flush();
  assert.equal(rec.clips.length, 1);
  const { frames, saveAt } = rec.clips[0];
  for (let i = 1; i < frames.length; i++) assert.ok(Math.abs(frames[i].b[0] - frames[i - 1].b[0]) < 1.5, `put in place at frame ${i} of ${frames.length}`);
  assert.ok(Math.abs(frames[saveAt].b[1] - savedAt) < 0.1, `the save is at ${frames[saveAt].b[1]}, the ball was at ${savedAt}`);
  assert.ok(frames.length > 30 && frames.length < 50, `${frames.length} frames`);
});

test('a save\'s minute is the one its clock shows: the match\'s own unless it is given the one on the screen', () => {
  const save = opts => {
    const m = newMatch(), rec = makeRecorder(opts), k = m.players.find(p => p.team === 0 && p.role === 'keeper'), them = m.players.find(p => p.team === 1);
    const steps = s => { for (let i = 0; i < Math.round(s / DT); i++) rec.step(m, []); };
    m.clock = 50;
    steps(2); rec.step(m, [{ kind: 'shot', by: them }]); steps(0.4);
    rec.step(m, [{ kind: 'save', by: k, held: true }]); steps(1.5);
    rec.flush();
    return rec.clips[0].minute;
  };
  assert.equal(save({ length: 180 }), 25);
  // After a goal the sim runs on while they walk back and the clock on the screen stands still.
  assert.equal(save({ length: 180, clock: () => 20 }), 10);
});

test('a kept save comes back exactly, and anything else in storage is ignored', () => {
  const text = pack(house), back = unpack(text, week);
  assert.deepEqual({ ...back, who: 'house' }, house);
  assert.equal(back.who, 'you');
  const bad = [
    null, 42, '', '{', 'null', '[]', text.slice(0, -10),
    pack({ ...house, week: '2026-W46' }),
    JSON.stringify({ ...JSON.parse(text), v: 1 }),
    JSON.stringify({ ...JSON.parse(text), points: 1e9 }),
    JSON.stringify({ ...JSON.parse(text), saveAt: house.frames.length }),
    JSON.stringify({ ...JSON.parse(text), minute: 91 }),
    JSON.stringify({ ...JSON.parse(text), held: 'yes' }),
    JSON.stringify({ ...JSON.parse(text), frames: house.frames.slice(0, 5) }),
    JSON.stringify({ ...JSON.parse(text), frames: house.frames.map((f, i) => (i === 3 ? { ...f, b: [NaN, ...f.b.slice(1)] } : f)) }),
    JSON.stringify({ ...JSON.parse(text), frames: house.frames.map((f, i) => (i === 3 ? { ...f, p: f.p.slice(1) } : f)) }),
    JSON.stringify({ ...JSON.parse(text), frames: house.frames.map((f, i) => (i === 3 ? { ...f, p: f.p.map((p, j) => (j ? p : [...p.slice(0, 5), KINDS.length, ...p.slice(6)])) } : f)) }),
    JSON.stringify({ ...JSON.parse(text), frames: house.frames.map((f, i) => (i === 3 ? { ...f, p: f.p.map((p, j) => (j ? p : [500, ...p.slice(1)])) } : f)) }),
    'x'.repeat(300001),
  ];
  for (const t of bad) assert.equal(unpack(t, week), null, String(t).slice(0, 60));
  assert.equal(unpack(text, null), null);
});

test('my save is the save of the week only if it is this week\'s and better than the house\'s', () => {
  const mine = { ...house, who: 'you', points: house.points + 1 };
  assert.equal(choose(house, mine, week), mine);
  assert.equal(choose(house, { ...mine, points: house.points }, week), house);
  assert.equal(choose(house, { ...mine, week: '2026-W46' }, week), house);
  assert.equal(choose(null, mine, week), mine);
  assert.equal(choose(null, null, week), null);
});
