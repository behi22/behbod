// The match's screens: the looks asked for in the address, the loading screen's line, and a goal's lower third facts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LOOKS, looksFrom, loadStep, goalCard } from '../../web/src/games/pure/screens.js';

test("no look asked for, or one that is not an option, is today's", () => {
  const none = Object.fromEntries(Object.keys(LOOKS).map(k => [k, '']));
  for (const q of ['', '?g=match-team', '?load=z&lead=&skip=A&third=1&menu=c', '?load=__proto__']) assert.deepEqual(looksFrom(q), none, q);
});

test('each screen takes its own option from the address', () => {
  assert.deepEqual(looksFrom('?g=match-team&load=b&lead=a&skip=c&third=b&menu=a'), { load: 'b', lead: 'a', skip: 'c', third: 'b', menu: 'a' });
  assert.deepEqual(looksFrom('?third=c'), { load: '', lead: '', skip: '', third: 'c', menu: '' });
});

test('the loading line follows the build: lights, teams, kits, referees, then kick off', () => {
  const seen = [0, 0.29, 0.3, 0.54, 0.55, 0.9, 0.95, 0.99, 1].map(v => loadStep(v));
  assert.deepEqual(seen, ['Lights on', 'Lights on', 'Teams out', 'Teams out', 'Kits on', 'Kits on', 'Referees out', 'Referees out', 'Kick off']);
});

test("the save of the week builds the ground in its first 80%, then finds the save, then is ready", () => {
  const seen = [0, 0.3, 0.55, 0.75, 0.95, 1].map(a => a * 0.8).concat([0.99, 1]).map(v => loadStep(v, true));
  assert.deepEqual(seen, ['Lights on', 'Teams out', 'Kits on', 'Kits on', 'Referees out', "Finding this week's save", "Finding this week's save", 'Ready']);
});

test("a goal's lower third: the kind, the scorer and his side, the minute, the assist, the strike and the score after", () => {
  const by = { team: 0, num: 22, role: 'fwd' }, assist = { team: 0, num: 10 };
  assert.deepEqual(goalCard({ team: 0, by, assist, minute: 34, speed: 22.5, distance: 3.2 }, [1, 0]),
    { kind: 'GOAL', team: 0, num: 22, side: 'BEHI FC', byTeam: 0, keeper: false, minute: 34, assist: 10, kmh: 81, metres: 3, score: [1, 0] });
  const pen = goalCard({ team: 1, by: { team: 1, num: 9, role: 'fwd' }, penalty: true, minute: 61, speed: 19, distance: 11 }, [1, 1]);
  assert.equal(pen.kind, 'PENALTY'); assert.equal(pen.side, 'BOTS'); assert.equal(pen.assist, null); assert.equal(pen.metres, 11);
  // An own goal: their 3 put it in for us; the score is ours, the number and side his.
  const own = goalCard({ team: 0, by: { team: 1, num: 3, role: 'back' }, own: true, minute: 5, speed: 9, distance: null }, [2, 0]);
  assert.deepEqual([own.kind, own.team, own.num, own.side, own.byTeam, own.metres], ['OWN GOAL', 0, 3, 'BOTS', 1, null]);
  // Nobody to credit: no number or side.
  assert.deepEqual([goalCard({ team: 1, minute: 0, speed: 0 }, [0, 1]).num, goalCard({ team: 1, minute: 0, speed: 0 }, [0, 1]).side], [null, null]);
});

test("the score is copied, so a later goal does not change a lower third already up", () => {
  const score = [1, 0], card = goalCard({ team: 0, minute: 1, speed: 10 }, score);
  score[0] = 2;
  assert.deepEqual(card.score, [1, 0]);
});
