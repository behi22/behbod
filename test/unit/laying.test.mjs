import test from 'node:test';
import assert from 'node:assert/strict';
import { makeLaying } from '../../web/src/pure/laying.js';

// A coffee table of our own: each set comes when told, the clock is ours, and so is where the visitor looks.
function table(t, feast = null) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const asked = {}, on = [], off = [], said = [], s = { on, off, said, asked, looking: true };
  s.l = makeLaying({
    feast, seen: () => s.looking, say: what => said.push(what), lay: x => on.push(x.id),
    clear: x => { off.push(x.id); if (on.includes(x.id)) on.splice(on.indexOf(x.id), 1); },
    bring: id => new Promise((come, fail) => { asked[id] = { come: () => come({ id }), fail: () => fail(new Error('404')) }; }),
  });
  s.bar = 'waiting';
  s.l.behindTheBar().then(() => { s.bar = 'done'; });
  s.wait = async (ms = 0) => { t.mock.timers.tick(ms); await new Promise(setImmediate); };
  s.give = async (...ids) => { for (const id of ids) asked[id].come(); await s.wait(); };
  s.ready = async p => { const none = {}, r = await Promise.race([p, new Promise(q => setImmediate(q, none))]); return r === none ? 'not yet' : r; };
  return s;
}

test('an ordinary day: the everyday table and the low shelf, and the bar goes on', async t => {
  const s = table(t);
  await s.give('everyday');
  assert.equal(s.bar, 'waiting');
  await s.give('shelf');
  assert.deepEqual([s.on, s.bar, Object.keys(s.asked).sort()], [['everyday', 'shelf'], 'done', ['everyday', 'shelf']]);
  assert.equal((await s.ready(s.l.tableReady)).id, 'everyday');
  assert.equal(await s.ready(s.l.feastReady), 'not yet');
});

test('a holiday: its own table, and the everyday one is never fetched', async t => {
  const s = table(t, 'yalda');
  await s.give('shelf', 'yalda');
  await s.wait(20000);
  assert.deepEqual([s.on, s.bar, s.asked.everyday, s.l.table.id], [['shelf', 'yalda'], 'done', undefined, 'yalda']);
  assert.equal((await s.ready(s.l.feastReady)).id, 'yalda');
});

test('a holiday whose table fails has the everyday one at once, and nobody is told of the holiday\'s', async t => {
  const s = table(t, 'yalda');
  s.asked.yalda.fail(); await s.wait();
  await s.give('everyday', 'shelf');
  assert.deepEqual([s.on, s.bar, s.said.length], [['everyday', 'shelf'], 'done', 1]);
  assert.equal(await s.ready(s.l.feastReady), 'not yet');
});

test('a holiday file that never answers holds back neither the everyday table nor the shelf, and the door 8 seconds at most', async t => {
  const s = table(t, 'yalda');
  await s.give('shelf');
  assert.deepEqual(s.on, ['shelf']);
  await s.wait(2900); assert.equal(s.asked.everyday, undefined);
  await s.wait(200); await s.give('everyday');
  assert.deepEqual([s.on, s.bar], [['shelf', 'everyday'], 'waiting']);
  await s.wait(5000);
  assert.equal(s.bar, 'done');
});

test('a holiday table that comes late, the bar still up, takes the everyday one\'s place', async t => {
  const s = table(t, 'yalda');
  await s.wait(3100); await s.give('everyday', 'shelf', 'yalda');
  assert.deepEqual([s.on, s.off, s.bar, s.l.sets.length], [['shelf', 'yalda'], ['everyday'], 'done', 2]);
});

test('an everyday table that comes after the holiday\'s is not laid over it', async t => {
  const s = table(t, 'yalda');
  await s.wait(3100); await s.give('yalda', 'shelf', 'everyday');
  assert.deepEqual([s.on, s.off, s.l.table.id], [['yalda', 'shelf'], ['everyday'], 'yalda']);
});

test('once the house is open nothing changes while the table is in view', async t => {
  const s = table(t, 'yalda');
  await s.wait(3100); await s.give('everyday', 'shelf'); await s.wait(8000);
  await s.give('yalda');
  s.l.tick(); await s.wait();
  assert.deepEqual([s.on, s.bar], [['everyday', 'shelf'], 'done']);
  assert.equal(await s.ready(s.l.feastReady), 'not yet');
  s.looking = false; s.l.tick(); await s.wait();
  assert.deepEqual([s.on, s.l.table.id], [['shelf', 'yalda'], 'yalda']);
  assert.equal((await s.ready(s.l.feastReady)).id, 'yalda');
});

test('when nothing comes the table is bare, the door opens and it is said', async t => {
  const s = table(t);
  s.asked.everyday.fail(); s.asked.shelf.fail(); await s.wait();
  assert.deepEqual([s.on, s.bar, s.said.length], [[], 'done', 2]);
  assert.equal(await s.ready(s.l.tableReady), null);
});
