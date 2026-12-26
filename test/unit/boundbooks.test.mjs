import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { FORM, SETS, bindingOf, ownSmall, keptAt } from '../../web/src/pure/bookform.js';
import { bookList } from '../../web/src/audio/pure/songs.js';
import { choose, DEFAULTS, MENUS } from '../../web/src/pure/pianolooks.js';

const at = p => new URL(`../../${p}`, import.meta.url);

test('the page puts a book together with the measures it was bound and photographed with', () => {
  const made = JSON.parse(readFileSync(at('blender/songbooks/book.json')));
  for (const [k, v] of Object.entries(FORM)) assert.equal(v, made[k], k);
});

test('every song has a book of its own in every set, its pictures there and together no more than 90 KB', () => {
  for (const set of SETS) for (const id of [null, ...bookList(true).map(b => b.id)]) {
    const size = ['', '-body', ...(ownSmall(set, id) ? ['-small'] : [])].reduce((sum, k) => sum + statSync(at(`web/assets/songbooks/${set}/${bindingOf(id)}${k}.webp`)).size, 0);
    assert.ok(size > 20000 && size <= 90000, `${set} ${id}: ${size} bytes`);
  }
});

test('pictures are kept a third larger than shown, lighter on a phone, never larger than they are', () => {
  assert.equal(keptAt(false, 1), 635); assert.equal(keptAt(false, 0.8), 635); assert.equal(keptAt(false, 2), 760); assert.equal(keptAt(true, 3), 460);
});

test('the address chooses the binding and the way the menu is laid out; anything unknown leaves them', () => {
  const from = q => choose(k => new URLSearchParams(q).get(k));
  for (const s of SETS) assert.equal(from(`books=${s}`).books, s);
  for (const m of MENUS) assert.equal(from(`menu=${m}`).menu, m);
  assert.deepEqual([from('books=gold&menu=z').books, from('menu=z').menu], [DEFAULTS.books, DEFAULTS.menu]);
});
