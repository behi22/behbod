import { test } from 'node:test';
import assert from 'node:assert/strict';
import { QUICK, PARTS, nameOf, cleanHex, hexToHsv, hsvToHex, remember } from '../../web/src/pure/swatch.js';

test('fifteen quick picks, all different, every one a clean colour with a name', () => {
  assert.equal(QUICK.length, 15);
  assert.equal(new Set(QUICK.map(q => q[0])).size, 15);
  for (const [hex, name] of QUICK) { assert.equal(cleanHex(hex), hex); assert.ok(name.length > 2); }
});

test('the six parts you colour, the accessories included', () => {
  assert.deepEqual(PARTS.map(p => p[0]), ['hoodie', 'pants', 'shoes', 'headphones', 'watch', 'backpack']);
});

test('a colour is named from the quick picks, gold, or Custom', () => {
  assert.equal(nameOf('#1f2a44'), 'Midnight');
  assert.equal(nameOf('gold'), 'Gold');
  assert.equal(nameOf('#123456'), 'Custom');
});

test('typed colours: short and long, with or without #, any case; nothing else', () => {
  assert.equal(cleanHex('#ABC'), '#aabbcc');
  assert.equal(cleanHex('aabbcc'), '#aabbcc');
  assert.equal(cleanHex(' #1F2A44 '), '#1f2a44');
  for (const bad of ['', '#12', '#12345', 'red', '#ggg', null, undefined, 12]) assert.equal(cleanHex(bad), null, String(bad));
});

test('hex to hue, saturation and value and back gives the same colour', () => {
  for (const [hex] of QUICK) assert.equal(hsvToHex(hexToHsv(hex)), hex);
  for (const hex of ['#000000', '#ffffff', '#ff0000', '#00ff00', '#0000ff', '#808080']) assert.equal(hsvToHex(hexToHsv(hex)), hex);
  assert.deepEqual(hexToHsv('#ff0000'), { h: 0, s: 1, v: 1 });
  assert.equal(hsvToHex({ h: 359.9, s: 1, v: 1 }), '#ff0000');
});

test('recent custom colours: newest first, no repeats, no quick picks, at most six, junk dropped', () => {
  let r = [];
  for (const c of ['#111111', '#222222', '#111111', '#1f2a44', 'nope', '#333333', '#444444', '#555555', '#666666', '#777777']) r = remember(r, c);
  assert.deepEqual(r, ['#777777', '#666666', '#555555', '#444444', '#333333', '#111111']);
  assert.deepEqual(remember('junk', '#abcdef'), ['#abcdef']);
  assert.deepEqual(remember(['xyz', '#ABCDEF'], '#123'), ['#112233', '#abcdef']);
});
