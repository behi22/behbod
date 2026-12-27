import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

// Every screen brings its own styles and puts them on the page once, by a name. The new piano took the 3D printer's name, came first,
// and the printer opened with no styles at all.
const web = new URL('../../web/', import.meta.url);
const files = readdirSync(web, { recursive: true }).map(f => String(f).replaceAll('\\', '/')).filter(f => f.endsWith('.js') && !/^(assets|dev|vendor)\//.test(f));
const code = new Map(files.map(f => [f, readFileSync(new URL(f, web), 'utf8')]));

test('no two screens put their styles on the page under the same name', () => {
  const owner = new Map();
  for (const [f, text] of code) for (const name of new Set([...text.matchAll(/getElementById\('([\w-]*-css)'\)/g)].map(m => m[1]))) {
    assert.equal(owner.get(name), undefined, `${name}: ${owner.get(name)} and ${f}`);
    owner.set(name, f);
  }
  assert.ok(owner.size > 12, `${owner.size} found`);
});

test('the printer and the piano share no class', () => {
  const classes = f => new Set([...code.get(f).matchAll(/\bps-[a-z]+/g)].map(m => m[0]));
  const printer = classes('src/printscreen.js'), piano = ['src/pianoscreen.js', 'src/pianokeyboard.js', 'src/pianopages.js'].flatMap(f => [...classes(f)]);
  assert.deepEqual(piano.filter(c => printer.has(c)), []);
});
