import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { FORM, bindingOf, keptAt } from '../../web/src/pure/bookform.js';
import { bookList } from '../../web/src/audio/pure/songs.js';

const at = p => new URL(`../../${p}`, import.meta.url);

test('the page puts a book together with the measures it was bound and photographed with', () => {
  const made = JSON.parse(readFileSync(at('blender/songbooks/book.json')));
  for (const [k, v] of Object.entries(FORM)) assert.equal(v, made[k], k);
});

test('every song has a book of its own, its pictures there and together no more than 90 KB, and no picture is left over', () => {
  const ids = [null, ...bookList(true).map(b => b.id)].map(bindingOf), parts = ['', '-body', '-small'];
  for (const id of ids) {
    const size = parts.reduce((sum, k) => sum + statSync(at(`web/assets/songbooks/cloth/${id}${k}.webp`)).size, 0);
    assert.ok(size > 20000 && size <= 90000, `${id}: ${size} bytes`);
  }
  assert.deepEqual(readdirSync(at('web/assets/songbooks')).sort(), ['cloth', 'shadow-closed.webp', 'shadow-open.webp']);
  assert.deepEqual(readdirSync(at('web/assets/songbooks/cloth')).sort(), ids.flatMap(id => parts.map(k => `${id}${k}.webp`)).sort());
});

test('pictures are kept a third larger than shown, lighter on a phone, never larger than they are', () => {
  assert.equal(keptAt(false, 1), 635); assert.equal(keptAt(false, 0.8), 635); assert.equal(keptAt(false, 2), 760); assert.equal(keptAt(true, 3), 460);
});
