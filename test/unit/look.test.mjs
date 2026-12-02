import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeLook, hoodUp, wornColours, accessoryPart, hexOf, DEFAULT_LOOK, OUTFITS, GOLD_HEX } from '../../web/src/pure/look.js';

test('nothing saved gives his picked defaults: navy, black and white', () => {
  assert.deepEqual(sanitizeLook(null), DEFAULT_LOOK);
  assert.deepEqual(sanitizeLook('junk'), DEFAULT_LOOK);
});

test('one fit only, the boxy hoodie and straight cargos: a fit saved before is dropped', () => {
  assert.equal('fit' in DEFAULT_LOOK, false);
  assert.equal('fit' in sanitizeLook({ fit: { hoodie: 'relaxed', pants: 'tapered' } }), false);
});

test('the toy head is called Mosaic in the wardrobe', async () => {
  const { HEAD_NAMES } = await import('../../web/src/pure/look.js');
  assert.equal(HEAD_NAMES.mosaic, 'Mosaic');
});

test('a saved look keeps what is valid and drops the rest', () => {
  const look = sanitizeLook({ head: 'tv', hood: true, fit: { hoodie: 'short', pants: 'nope' }, acc: ['watch', 'watch', 'cape'], colours: { hoodie: '#ABCDEF', pants: 'red', shoes: '#123' }, extra: 1 });
  assert.equal(look.head, 'tv');
  assert.equal(look.hood, true);
  assert.deepEqual(look.acc, ['watch']);
  assert.deepEqual(look.colours, { ...DEFAULT_LOOK.colours, hoodie: '#abcdef' });
  assert.equal('extra' in look, false);
});

test('the real you and the earned looks need unlocking', () => {
  assert.equal(sanitizeLook({ head: 'mosaic' }).head, 'hood');
  assert.equal(sanitizeLook({ head: 'mosaic' }, { mosaic: true }).head, 'mosaic');
  assert.equal(sanitizeLook({ outfit: 'kit', visor: 'red' }).outfit, null);
  assert.equal(sanitizeLook({ outfit: 'kit', visor: 'red' }).visor, 'teal');
  const earned = sanitizeLook({ outfit: 'kit', visor: 'red' }, { unlocked: ['kit', 'visor'] });
  assert.equal(earned.outfit, 'kit');
  assert.equal(earned.visor, 'red');
});

test('the accessories have colours of their own, today\'s by default, kept or dropped like the clothes\'', () => {
  assert.deepEqual(Object.keys(DEFAULT_LOOK.colours), ['hoodie', 'pants', 'shoes', 'headphones', 'watch', 'backpack']);
  const look = sanitizeLook({ colours: { headphones: '#FF0000', watch: 'blue', backpack: '#00aa00', cape: '#ffffff' } });
  assert.equal(look.colours.headphones, '#ff0000');
  assert.equal(look.colours.watch, DEFAULT_LOOK.colours.watch);
  assert.equal(look.colours.backpack, '#00aa00');
  assert.equal('cape' in look.colours, false);
});

test('gold is a colour for any part, once it is unlocked at the range', () => {
  const all = { hoodie: 'gold', pants: 'gold', shoes: 'gold', headphones: 'gold', watch: 'gold', backpack: 'gold' };
  assert.deepEqual(sanitizeLook({ colours: all }).colours, DEFAULT_LOOK.colours);
  assert.deepEqual(sanitizeLook({ colours: all }, { unlocked: ['kit'] }).colours, DEFAULT_LOOK.colours);
  assert.deepEqual(sanitizeLook({ colours: all }, { unlocked: ['gold'] }).colours, all);
  assert.equal(sanitizeLook({ colours: { hoodie: 'GOLD', shoes: 'Gold' } }, { unlocked: ['gold'] }).colours.hoodie, DEFAULT_LOOK.colours.hoodie);
  assert.equal(Object.hasOwn(OUTFITS, 'gold'), false);
});

test('a look saved in the old gold outfit comes back in gold hoodie and shoes over dark cargos, or in the defaults', () => {
  const old = { outfit: 'gold', colours: { hoodie: '#ff0000', pants: '#00ff00', shoes: '#0000ff', watch: '#123456' } };
  const kept = sanitizeLook(old, { unlocked: ['gold'] });
  assert.equal(kept.outfit, null);
  assert.deepEqual([kept.colours.hoodie, kept.colours.pants, kept.colours.shoes, kept.colours.watch], ['gold', '#2b2b2b', 'gold', '#123456']);
  const lost = sanitizeLook(old, { unlocked: ['kit'] });
  assert.equal(lost.outfit, null);
  assert.deepEqual([lost.colours.hoodie, lost.colours.pants, lost.colours.shoes, lost.colours.watch], [DEFAULT_LOOK.colours.hoodie, DEFAULT_LOOK.colours.pants, DEFAULT_LOOK.colours.shoes, '#123456']);
});

test('the hood follows each head until you choose, then your choice wins', () => {
  assert.equal(hoodUp(sanitizeLook({ head: 'hood' })), true);
  assert.equal(hoodUp(sanitizeLook({ head: 'tv' })), false);
  assert.equal(hoodUp(sanitizeLook({ head: 'tv', hood: true })), true);
  assert.equal(hoodUp(sanitizeLook({ head: 'hood', hood: false })), false);
});

test('the kit\'s colours are what you wear for the clothes; the accessories keep their own; gold stays gold', () => {
  assert.deepEqual(wornColours(sanitizeLook({})), { ...DEFAULT_LOOK.colours, rib: '#1f2a44' });
  const kit = wornColours(sanitizeLook({ outfit: 'kit', colours: { hoodie: 'gold', watch: 'gold' } }, { unlocked: ['kit', 'gold'] }));
  assert.deepEqual([kit.hoodie, kit.pants, kit.shoes, kit.rib, kit.watch], ['#111114', '#111114', '#f2f2f2', '#7b2ff7', 'gold']);
  assert.equal(wornColours(sanitizeLook({ colours: { hoodie: 'gold' } }, { unlocked: ['gold'] })).rib, 'gold');
  assert.equal(hexOf('gold'), GOLD_HEX);
  assert.equal(hexOf('#123456'), '#123456');
});

test('the headphones worn are the pair fitted to the hood up, the TV\'s roomier hood, or the head itself with the hood down', () => {
  const part = (head, hood) => accessoryPart('headphones', sanitizeLook({ head, hood }, { mosaic: true }));
  assert.equal(part('hood', true), 'V3_acc_headphones_up');
  assert.equal(part('visor', true), 'V3_acc_headphones_up');
  assert.equal(part('mosaic', null), 'V3_acc_headphones_up');
  assert.equal(part('tv', true), 'V3_acc_headphones_up_tv');
  for (const head of ['hood', 'tv', 'visor', 'emoji', 'mosaic']) assert.equal(part(head, false), 'V3_acc_headphones_down_' + head);
  assert.equal(part('emoji', null), 'V3_acc_headphones_down_emoji');
  assert.equal(accessoryPart('watch', sanitizeLook({})), 'V3_acc_watch');
  assert.equal(accessoryPart('backpack', sanitizeLook({ head: 'tv' })), 'V3_acc_backpack');
});
