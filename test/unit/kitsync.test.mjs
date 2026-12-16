import { test } from 'node:test';
import assert from 'node:assert/strict';

const store = new Map();
globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) };
const { setKit, homeKitId, kitId } = await import('../../web/src/games/kit.js');

// Regression: a kit picked on an arcade game's card reached the TV's match only after a reload.
test('a kit picked on a game card is BEHI FC\'s kit at the TV at once', () => {
  assert.equal(homeKitId(), 'home');
  const id = setKit('purple');
  assert.notEqual(id, 'home');
  assert.equal(kitId(), id);
  assert.equal(homeKitId(), id);
});
