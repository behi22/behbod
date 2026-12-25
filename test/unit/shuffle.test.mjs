// node --test test/unit/shuffle.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeShuffle } from '../../web/src/pure/shuffle.js';
import { makeRng } from '../../web/src/audio/pure/rng.js';
import { SONGS } from '../../web/src/audio/pure/songs.js';

const ids = SONGS.map(s => s.id);

test('left playing, the piano plays all its songs before any comes again, and never one twice in a row', () => {
  for (let seed = 0; seed < 40; seed++) {
    const r = makeRng(`shuffle ${seed}`), s = makeShuffle(ids, () => r.next()), heard = [ids[seed % ids.length]];
    while (heard.length < ids.length * 5) heard.push(s.after(heard.at(-1)));
    for (let round = 0; round < 5; round++) assert.equal(new Set(heard.slice(round * ids.length, (round + 1) * ids.length)).size, ids.length, `round ${round}`);
    heard.forEach((id, i) => { if (i) assert.notEqual(id, heard[i - 1]); });
  }
});

test('the order is another one each time, and a song picked by hand is not played again in the same round', () => {
  const r = makeRng('order'), runs = new Set(Array.from({ length: 12 }, () => { const s = makeShuffle(ids, () => r.next()); let at = ids[0]; return ids.slice(1).map(() => (at = s.after(at))).join(); }));
  assert.equal(runs.size, 12);
  const s = makeShuffle(ids, () => r.next()), heard = [ids[0]]; for (let i = 0; i < 5; i++) heard.push(s.after(heard.at(-1)));
  const picked = ids.find(id => !heard.includes(id)); heard.push(picked);
  while (heard.length < ids.length) heard.push(s.after(heard.at(-1)));
  assert.equal(new Set(heard).size, ids.length);
});

test('one song alone goes round, and none at all stays quiet', () => {
  assert.equal(makeShuffle(['a']).after('a'), 'a'); assert.equal(makeShuffle([]).after('a'), 'a');
});
