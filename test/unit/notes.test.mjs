import { test } from 'node:test';
import assert from 'node:assert/strict';
import { noteOf, durationOf, overflow, LANE_MAX } from '../../web/src/pure/notes.js';

test('a plain line is a quiet message, read out whole', () => {
  const n = noteOf('No room to throw here.');
  assert.equal(n.kind, 'msg');
  assert.equal(n.title, 'No room to throw here.');
  assert.equal(n.eyebrow, null);
  assert.equal(n.text, 'No room to throw here.');
});

test('a line from BH-22, Pishi or Jessi shows who said it above the words', () => {
  const a = noteOf('BH-22: A story from the Shahnameh.');
  assert.deepEqual([a.eyebrow, a.title, a.text], ['BH-22', 'A story from the Shahnameh.', 'BH-22: A story from the Shahnameh.']);
  const b = noteOf('BH-22 brought you a glass of tea.');
  assert.deepEqual([b.eyebrow, b.title], ['BH-22', 'Brought you a glass of tea.']);
  const c = noteOf('Pishi is walking on the keyboard. Type shoo to move her.');
  assert.deepEqual([c.from, c.title], ['Pishi', 'Is walking on the keyboard. Type shoo to move her.']);
});

test('a name inside the line, or a longer word starting with one, is not taken for the sender', () => {
  assert.equal(noteOf('Good girl. Jessi gets a treat.').from, null);
  assert.equal(noteOf("Pishi's bowl is full.").from, null);
});

test('an achievement says what and how many, and is read out as before', () => {
  const n = noteOf({ kind: 'ach', title: 'Played the piano', count: 4, of: 21 });
  assert.deepEqual([n.eyebrow, n.title, n.meta, n.text], ['Achievement', 'Played the piano', '4 of 21', 'Achievement: Played the piano']);
  assert.equal(noteOf({ kind: 'ach', title: 'Welcome home' }).meta, null);
});

test('an unlock says what was won and where to wear it', () => {
  const n = noteOf({ kind: 'unl', title: 'The gold colorway', sub: 'Wear it in the wardrobe' });
  assert.equal(n.eyebrow, 'Unlocked');
  assert.equal(n.text, 'Unlocked: The gold colorway. Wear it in the wardrobe.');
});

test('each kind stays its own time: a line by its length, then achievement, unlock and note', () => {
  assert.equal(durationOf({ kind: 'msg', text: 'abcd' }), 3700);
  assert.equal(noteOf('x'.repeat(40)).dur, 4600);
  assert.deepEqual(['ach', 'unl', 'note'].map(kind => noteOf({ kind, title: 't' }).dur), [5000, 7000, 9000]);
  assert.equal(noteOf({ kind: 'msg', title: 't', dur: 1234 }).dur, 1234);
});

test('the lane holds three; a fourth sends the oldest', () => {
  assert.equal(LANE_MAX, 3);
  assert.deepEqual(overflow(['d', 'c', 'b']), []);
  assert.deepEqual(overflow(['e', 'd', 'c', 'b']), ['b']);
  assert.deepEqual(overflow(['f', 'e', 'd', 'c', 'b']), ['c', 'b']);
});
