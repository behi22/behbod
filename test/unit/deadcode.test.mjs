import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { posix } from 'node:path';
import { fileURLToPath } from 'node:url';

// Nothing dead in web/: every JS file is loaded by something, every export is used somewhere, and every asset is named.
const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const SKIP = /(^|\/)(node_modules|test-output|_downloads|build|vendor|\.git)(\/|$)/;
const ALL = readdirSync(ROOT, { recursive: true }).map(f => f.replaceAll('\\', '/')).filter(f => !SKIP.test(f));
const CODE = ALL.filter(f => /^(web|test|blender)\/.*\.(m?js|cjs|html)$/.test(f) || f === 'serve.js');
const MODULES = CODE.filter(f => f.startsWith('web/') && f.endsWith('.js'));
const text = Object.fromEntries(CODE.map(f => [f, readFileSync(ROOT + f, 'utf8')]));
const TOKEN = /('(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\.|[^`\\])*`|\\.)|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g;
const plain = Object.fromEntries(CODE.map(f => [f, text[f].replace(TOKEN, (m, s) => s ?? '')]));

// The web modules a file names in a string: './x.js', '../web/src/x.js', '/src/x.js' (the served root) or `${BASE}/src/x.js`.
// A browser test's './src/x.js' runs in the page, so it is from the served root too.
const loads = f => [...text[f].matchAll(/['"`]([^'"`\s]+?\.js)(?=[?#'"`])/g)].map(([, p]) => p.replace(/^.*\}/, ''))
  .flatMap(p => (p.startsWith('/') ? ['web' + p] : [posix.join(posix.dirname(f), p), posix.join('web', p)])).map(posix.normalize)
  .filter(m => m !== f && m in text);
const LOADS = Object.fromEntries(CODE.map(f => [f, new Set(loads(f))]));

// Every name a module exports. Strings and comments go first, then every bracketed part, so the top level is plain.
function exported(src) {
  const flat = src.replace(TOKEN, (m, s) => (s ? '0' : ''));
  const names = [...flat.matchAll(/^export\s*\{([^}]*)\}/gm)].flatMap(([, list]) => list.split(',').map(n => n.trim().split(/\s+as\s+/).pop()));
  let top = flat, was;
  do { was = top; top = top.replace(/\([^()[\]{}]*\)|\[[^()[\]{}]*\]|\{[^()[\]{}]*\}/g, ''); } while (top !== was);
  for (const [, n] of top.matchAll(/^export\s+(?:async\s+)?(?:function\s*\*?|class)\s*([\w$]+)/gm)) names.push(n);
  for (const [, list] of top.matchAll(/^export\s+(?:const|let|var)\s+([^;]*?)(?=;|\n(?![ \t]*[-+*/%&|^?:.,=<>]))/gm)) {
    for (const part of list.split(',')) { const m = /^\s*([\w$]+)\s*=/.exec(part); if (m) names.push(m[1]); }
  }
  return names.filter(Boolean);
}

test('every web JS file is loaded by a page, a test or a build script', () => {
  const seen = new Set(), todo = CODE.filter(f => f.endsWith('.html') || !f.startsWith('web/'));
  while (todo.length) { const f = todo.pop(); if (!seen.has(f)) { seen.add(f); todo.push(...LOADS[f]); } }
  assert.ok(MODULES.length > 250, `${MODULES.length} modules`);
  assert.deepEqual(MODULES.filter(f => !seen.has(f)), []);
});

test('every export is used inside its own file or by a file that loads it', () => {
  const unused = [];
  for (const m of MODULES) {
    // Its own file, less its imports and export lists: what is left names a used export twice, where it is made and used.
    const own = plain[m].replace(/^(?:import\b[^;]*?from\s*['"][^'"]+['"]|export\s*\{[^}]*\})/gm, '');
    for (const n of exported(text[m])) {
      const word = `(^|[^\\w$])${n.replaceAll('$', '\\$')}(?![\\w$])`;
      const inside = (own.match(new RegExp(word, 'g')) || []).length > 1;
      if (!inside && !CODE.some(f => LOADS[f].has(m) && new RegExp(word).test(plain[f]))) unused.push(`${m}: ${n}`);
    }
  }
  assert.deepEqual(unused, []);
});

// Asset names the page builds at run time, and files kept for people rather than for the page.
const NAMED_AT_RUN_TIME = [
  [/^assets\/piano\/(A|C|Ds|Fs)\d\.mp3$/, 'audio/piano.js builds each sample\'s name from its note'],
  [/^assets\/piano\/CREDITS\.txt$/, 'the piano samples\' licence asks for this credit; the page never loads it'],
  [/^assets\/background\/[a-z]+\.mp3$/, 'audio/background.js builds each recording\'s name from its entry in pure/background.js'],
  [/^assets\/feet\/[a-z]+\.mp3$/, 'audio/feet.js builds each floor\'s name from pure/feet.js'],
  [/^assets\/residents\/[a-z-]+\.mp3$/, 'audio/residents.js builds each recording\'s name from its entry in pure/residentsound.js'],
  [/^assets\/zones\/(lamp|corner|grand|tank)_\w+\.webp$/, 'main.js builds each name from its list of pictures'],
  [/^assets\/rugs\/(\w+)\.webp$/, 'rugs.js builds each rug\'s name and its light\'s from pure/rugs.js'],
  [/^assets\/screening\/loop-\w+\.(mp4|jpg)$/, 'pure/screening.js builds each loop\'s and still\'s name from its film'],
  [/^assets\/shah\/tales\/[a-z]+-(cover|\d+)(-[mt])?\.webp$/, 'pure/storybook.js builds each painting\'s name from its story, part and size'],
  [/^assets\/feasts\/\w+\.glb$/, 'persia/feasts.js builds the name from the set it lays: a holiday\'s, an ordinary day\'s or the low shelf\'s'],
  [/^assets\/songbooks\/(leather|lacquer|cloth)\/[a-z0-9-]+\.webp$/, 'boundbooks.js builds each picture\'s name from the set and the song'],
  [/^assets\/pets\/(jessi|pishi)\.glb$/, 'petbody.js builds each pet\'s model name from its kind'],
];
test('every asset is named by the page, its data, or a name the page builds at run time', () => {
  const page = ALL.filter(f => /^web\/.*\.(js|html|json)$/.test(f)).map(f => [f, text[f] ?? readFileSync(ROOT + f, 'utf8')]);
  const unnamed = ALL.filter(f => f.startsWith('web/assets/') && /\.\w+$/.test(f)).map(f => f.slice(4)).filter(a =>
    !NAMED_AT_RUN_TIME.some(([re]) => re.test(a)) && !page.some(([f, t]) => f !== 'web/' + a && t.includes(posix.basename(a))));
  assert.deepEqual(unnamed, []);
});
