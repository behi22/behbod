import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeMidiKeys } from '../../web/src/midikeys.js';
import { makeKeySigns } from '../../web/src/keysigns.js';
import { makeKeyMap, LETTER_KEYS } from '../../web/src/audio/pure/notes.js';

// A made-up MIDI keyboard and the browser's side of it: `plug` and `pull` it, `send` what it says.
function browser({ says = 'yes', granted = false } = {}) {
  const inputs = new Map(), ports = { inputs, onstatechange: null }; let asked = 0;
  const nav = { requestMIDIAccess: async () => { asked++; if (nav.says === 'no') throw Object.assign(new Error('no'), { name: 'NotAllowedError' }); return ports; }, permissions: { query: async ({ name }) => { assert.equal(name, 'midi'); return { state: granted ? 'granted' : 'prompt' }; } }, says };
  return { nav, get asked() { return asked; },
    plug(id = 'a', name = 'Test 88') { const i = { id, name, state: 'connected', onmidimessage: null }; inputs.set(id, i); ports.onstatechange?.({ port: i }); return { send: (...data) => i.onmidimessage?.({ data: Uint8Array.from(data) }) }; },
    pull(id = 'a') { const i = inputs.get(id); i.state = 'disconnected'; ports.onstatechange?.({ port: i }); inputs.delete(id); ports.onstatechange?.({ port: i }); } };
}
function piano(b) { const said = [], down = new Set(); let foot = false; const keys = makeMidiKeys({ nav: b.nav, strike: (m, vel) => { down.add(m); said.push([m, +vel.toFixed(2)]); }, letGo: m => down.delete(m), pedal: on => { foot = on; }, changed: () => {} }); return { keys, said, down, get foot() { return foot; } }; }

test('a MIDI keyboard plays: keys down as hard as struck and up again, velocity 0 is a key let go, the pedal is a pedal', async () => {
  const b = browser(), p = piano(b), k = b.plug();
  assert.equal(await p.keys.ask(), true); assert.deepEqual(p.keys.names, ['Test 88']);
  k.send(0x90, 60, 127); k.send(0x90, 64, 1); k.send(0x93, 67, 64); assert.deepEqual(p.said, [[60, 1], [64, 0.16], [67, 0.58]]); assert.deepEqual([...p.down], [60, 64, 67]);
  k.send(0x80, 60, 64); k.send(0x90, 64, 0); assert.deepEqual([...p.down], [67]);
  k.send(0xb0, 64, 127); assert.equal(p.foot, true); k.send(0xb0, 64, 63); assert.equal(p.foot, false); k.send(0xb0, 64, 64); assert.equal(p.foot, true);
  // Its clock, its wheel and its other knobs are nothing to the piano.
  const before = p.said.length; for (const other of [[0xf8], [0xfe], [0xe0, 0, 64], [0xb0, 1, 100], [0xc0, 5], [0xd0, 90], [0xa0, 60, 50]]) k.send(...other); assert.equal(p.said.length, before); assert.deepEqual([...p.down], [67]);
  k.send(0xb0, 123, 0); assert.equal(p.down.size, 0); assert.equal(p.foot, false);
});

test('it may be plugged in later or pulled out with keys and pedal down, and nothing stays down', async () => {
  const b = browser(), p = piano(b); assert.equal(await p.keys.ask(), false);
  let k = b.plug(); assert.deepEqual(p.keys.names, ['Test 88']); k.send(0x90, 60, 90); k.send(0xb0, 64, 127); assert.deepEqual([[...p.down], p.foot], [[60], true]);
  b.pull(); assert.deepEqual([[...p.down], p.foot, p.keys.names], [[], false, []]);
  k = b.plug('b', 'Second'); k.send(0x90, 72, 90); assert.deepEqual([...p.down], [72]); assert.deepEqual(p.keys.names, ['Second']);
  // Two at once: pulling one leaves the other's keys alone. Standing up lets everything go.
  const c = b.plug('c', 'Third'); c.send(0x90, 40, 90); b.pull('b'); assert.deepEqual([...p.down], [40]); p.keys.release(); assert.equal(p.down.size, 0);
  assert.equal(b.asked, 1, 'asked for once');
});

test('refused, it says so and may be asked again; let in on an earlier visit it is simply there, otherwise nobody is asked', async () => {
  const b = browser({ says: 'no' }), p = piano(b); await assert.rejects(p.keys.ask()); await assert.rejects(p.keys.ask()); assert.deepEqual(p.keys.names, []);
  b.nav.says = 'yes'; b.plug(); assert.equal(await p.keys.ask(), true);
  const known = browser({ granted: true }), q = piano(known); known.plug(); await q.keys.known(); assert.equal(known.asked, 1); assert.deepEqual(q.keys.names, ['Test 88']);
  const strange = browser(), r = piano(strange); await r.keys.known(); assert.equal(strange.asked, 0);
  assert.equal(makeMidiKeys({ nav: {}, strike() {}, letGo() {}, pedal() {} }).can, false); await makeMidiKeys({ nav: {}, strike() {}, letGo() {}, pedal() {} }).known();
});

const US = 'KeyA:a KeyW:w KeyS:s KeyE:e KeyD:d KeyF:f KeyT:t KeyG:g KeyY:y KeyH:h KeyU:u KeyJ:j KeyK:k KeyO:o KeyL:l KeyP:p Semicolon:; KeyZ:z KeyX:x KeyC:c KeyV:v KeyB:b KeyN:n KeyM:m Comma:, Period:. Slash:/ KeyQ:q Digit2:2 Digit3:3 KeyR:r Digit5:5 Digit6:6 Digit7:7 KeyI:i Digit9:9 Digit0:0';
const layout = other => new Map([...US.split(' '), ...other.split(' ')].map(p => [p.slice(0, p.indexOf(':')), p.slice(p.indexOf(':') + 1)]));
const LAYOUTS = { english: layout('KeyA:a'), german: layout('KeyY:z KeyZ:y Semicolon:ö Slash:-'), french: layout('KeyA:q KeyQ:a KeyW:z KeyZ:w Semicolon:m KeyM:, Comma:; Period:: Slash:! Digit2:é Digit3:" Digit5:( Digit6:- Digit7:è Digit9:ç Digit0:à') };

test('every letter shown plays the very key it stands on: anywhere on the piano, in one row or two, on an English, a German and a French keyboard', async () => {
  let tried = 0; const reached = new Set();
  for (const [name, keys] of Object.entries(LAYOUTS)) {
    const signs = makeKeySigns({ nav: { keyboard: { getLayoutMap: async () => keys } } }); await signs.ask();
    // The visitor presses the key that has this sign on it; its place on the keyboard (event.code) is what the browser sends.
    const pressed = sign => { const codes = [...keys].filter(([code, k]) => LETTER_KEYS.includes(code) && (code.startsWith('Digit') ? code.slice(5) : k.toUpperCase()) === sign).map(([code]) => code); assert.equal(codes.length, 1, `${name}: ${sign} is on ${codes.length} keys`); return codes[0]; };
    for (const rows of [1, 2]) for (let o = -4; o <= 3; o++) for (let p = rows === 2 ? -4 : 3; p <= 3; p++) {
      const map = makeKeyMap(); map.setRows(rows); if (rows === 1) map.setOctave(o); else map.setOctaves(o, p);
      const shown = map.letters(signs.say); assert.equal(new Set([...shown.values()].map(l => l.letter)).size, shown.size, `${name}: one letter twice`);
      for (const [midi, { letter }] of shown) { const code = pressed(letter); assert.equal(map.keyToMidi({ type: 'keydown', code }), midi, `${name}, ${rows} row(s) at ${map.octaves}: ${letter}`); assert.equal(map.keyToMidi({ type: 'keyup', code }), midi); tried++; reached.add(midi); }
    }
  }
  assert.equal(reached.size, 88); assert.ok(tried > 4000, String(tried));
});

test('where the browser does not say, each letter is learned as it is pressed, and a number stays a number', async () => {
  let told = 0; const signs = makeKeySigns({ nav: {}, changed: () => { told++; } }); await signs.ask(); assert.equal(signs.say('KeyZ'), 'Z');
  signs.learn({ code: 'KeyZ', key: 'y' }); signs.learn({ code: 'KeyZ', key: 'y' }); signs.learn({ code: 'Digit2', key: 'é' }); signs.learn({ code: 'KeyA', key: 'ش' }); signs.learn({ code: 'KeyB', key: 'Dead' }); signs.learn({ code: 'KeyS', key: 'D', shiftKey: true });
  assert.deepEqual([signs.say('KeyZ'), signs.say('Digit2'), signs.say('KeyA'), signs.say('KeyB'), signs.say('KeyS'), told], ['Y', '2', 'A', 'B', 'S', 1]);
});

test('each hand of two may be moved by itself, and a key held through a move is let go where it was struck', () => {
  const k = makeKeyMap(); k.setRows(2); k.shift(-1, 0); assert.deepEqual(k.octaves, [-2, 0]); k.shift(1, 1); assert.deepEqual(k.octaves, [-2, 1]); k.shift(-1); assert.deepEqual(k.octaves, [-3, 0]);
  k.setOctaves(-1, 0); k.shift(1, 0); k.shift(-1, 1); assert.deepEqual(k.octaves, [-1, 0], 'the two rows stop where they meet'); k.setOctaves(1, 0); k.shift(1, 1); assert.deepEqual(k.octaves, [1, 1], 'crossed by a lesson, they may be moved apart'); k.setOctaves(-1, 0); k.shift(-9); assert.deepEqual(k.octaves, [-4, -3], 'at the end of the keys they stay side by side'); k.shift(9); assert.deepEqual(k.octaves, [2, 3]); k.setOctaves(-3, 0);
  const was = k.keyToMidi({ type: 'keydown', code: 'KeyQ' }); k.shift(1, 1); assert.equal(k.keyToMidi({ type: 'keyup', code: 'KeyQ' }), was);
});
