import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FILMS, loopOf, stillOf, srcFor, clock, step, jump, along, side, cueText, wantLive } from '../../web/src/pure/screening.js';

test('the three films, in order, each with its words and where it plays from', () => {
  assert.deepEqual(FILMS.map(f => f.id), ['film', 'bex', 'paradox']);
  for (const f of FILMS) {
    assert.ok(f.title && f.kind && f.len && f.line.length > 40, f.id);
    assert.ok(!/[\u2013\u2014]/.test(f.title + f.kind + f.line), 'no long dashes in ' + f.id);
    assert.equal(loopOf(f.id), `assets/screening/loop-${f.id}.mp4`);
    assert.equal(stillOf(f.id), `assets/screening/loop-${f.id}.jpg`);
    assert.ok(f.still > 0.5 && f.still < 7, 'the still is from inside the loop, not from its dark ends: ' + f.id);
  }
  assert.equal(srcFor(FILMS[0], false), 'assets/film/home-film-wide.mp4');
  assert.equal(srcFor(FILMS[0], true), 'assets/film/home-film-tall.mp4');
  for (const f of FILMS.slice(1)) {
    assert.equal(srcFor(f, true), srcFor(f, false));
    assert.ok(f.src.startsWith('https://behi22.github.io/') && f.captions.endsWith('.vtt') && f.page.startsWith('https://behi22.github.io/'));
  }
  assert.equal(FILMS[0].captions, undefined, 'my story has no captions');
  assert.ok(Object.isFrozen(FILMS) && Object.isFrozen(FILMS[1]));
});

test('clock reads seconds as the player shows them', () => {
  assert.equal(clock(0), '0:00');
  assert.equal(clock(9.9), '0:09');
  assert.equal(clock(75), '1:15');
  assert.equal(clock(426), '7:06');
  assert.equal(clock(3725), '1:02:05');
  for (const bad of [NaN, Infinity, -4, undefined, null]) assert.equal(clock(bad), '0:00');
});

test('the arrows go round the row both ways', () => {
  assert.equal(step(0, 1, 3), 1);
  assert.equal(step(2, 1, 3), 0);
  assert.equal(step(0, -1, 3), 2);
  assert.equal(step(1, -4, 3), 0);
});

test('a 10 second jump stays inside the film and waits for its length', () => {
  assert.equal(jump(30, 10, 124.8), 40);
  assert.equal(jump(4, -10, 124.8), 0);
  assert.equal(jump(120, 10, 124.8), 124.55);
  assert.equal(jump(12, 10, NaN), 12);
  assert.equal(jump(12, 10, Infinity), 12);
  assert.equal(jump(12, 10, 0), 12);
});

test('a pointer on the line and a tap on the picture', () => {
  assert.equal(along(150, 100, 200), 0.25);
  assert.equal(along(50, 100, 200), 0);
  assert.equal(along(400, 100, 200), 1);
  assert.equal(along(150, 100, 0), 0);
  assert.equal(side(10, 390), -1);
  assert.equal(side(195, 390), 0);
  assert.equal(side(380, 390), 1);
});

test('caption words lose the file\'s marks and keep their lines', () => {
  assert.equal(cueText(['Hi, I\'m Bex.']), 'Hi, I\'m Bex.');
  assert.equal(cueText(['<v Sofia>Could we shift</v>', '<i>everyone</i> &amp; all']), 'Could we shift\neveryone & all');
  assert.equal(cueText(['I can do quite a bit.\nSay a section.']), 'I can do quite a bit.\nSay a section.');
  assert.equal(cueText(['  ', '<b></b>']), '');
  assert.equal(cueText([]), '');
  assert.equal(cueText(['1 &lt; 2&nbsp;ok']), '1 < 2 ok');
});

test('the wall plays near and in front, with give at the edge', () => {
  assert.equal(wantLive(false, 5, 0.9), true);
  assert.equal(wantLive(false, 8, 0.9), false);
  assert.equal(wantLive(true, 8, 0.9), true);
  assert.equal(wantLive(true, 10, 0.9), false);
  assert.equal(wantLive(false, 3, 0.1), false);
  assert.equal(wantLive(true, 3, -0.5), false);
});
