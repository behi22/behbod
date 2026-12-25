import { test } from 'node:test';
import assert from 'node:assert/strict';
import { arrived, stepBar } from '../../web/src/pure/loadbar.js';

// Regression: every file counted the same, so with the small ones in and the biggest still coming the bar said nearly done.
test('the files count by their size, and one the server has said nothing of yet counts as an average one', () => {
  assert.equal(arrived([]), 0);
  assert.equal(arrived([{ got: 1, total: 1 }, { got: 0, total: 9 }]), 0.1);
  assert.equal(arrived([{ got: 2, total: 2 }, { got: 0, total: 0 }]), 0.5);
  assert.equal(arrived([{ got: 0, total: 0 }, { got: 0, total: 0 }]), 0);
  assert.equal(arrived([{ got: 5, total: 4 }]), 1, 'packed for the way, more comes out than was announced');
});

const run = (secs, done, ready = () => false, dt = 1 / 60) => {
  const at = [];
  let bar = { shown: 0, speed: 0.1 };
  for (let t = 0; t < secs; t += dt) { bar = stepBar(bar, done(t), ready(t), dt); at.push({ t, ...bar }); }
  return at;
};
const longestStill = at => { let from = 0, worst = 0; for (let i = 1; i < at.length; i++) { if (Math.round(at[i].shown * 100) !== Math.round(at[from].shown * 100)) from = i; worst = Math.max(worst, at[i].t - at[from].t); } return worst; };

// Regression: it stood at 48 % for five to ten seconds while the last things were set out.
test('with nothing coming in for eight seconds it still moves a per cent at least every second', () => {
  const at = run(8, t => (t < 1 ? 0.4 * t : 0.4));
  assert.ok(longestStill(at) < 1, `${longestStill(at).toFixed(2)} s`);
  assert.ok(at.at(-1).shown < 0.4 + 0.161, `${at.at(-1).shown}`);
});

test('it never goes back, never says a hundred before home is ready, and is there a third of a second after', () => {
  const at = run(12, t => Math.min(0.98, t / 8), t => t > 11);
  for (let i = 1; i < at.length; i++) assert.ok(at[i].shown >= at[i - 1].shown && at[i].soon >= at[i].shown);
  assert.ok(at.filter(a => a.t <= 11).every(a => a.shown <= 0.99 && a.soon <= 0.99));
  const late = run(6, () => 0.5, t => t > 5), end = late.find(a => a.shown >= 0.999);
  assert.ok(end.t - 5 < 0.35, `${(end.t - 5).toFixed(2)} s`);
});

test('a page held for a second and a half does not throw it far ahead of what is done', () => {
  let bar = { shown: 0.2, speed: 0.3 };
  bar = stepBar(bar, 0.25, false, 1.5);
  assert.ok(bar.shown <= 0.25 + 0.161, `${bar.shown}`);
});
