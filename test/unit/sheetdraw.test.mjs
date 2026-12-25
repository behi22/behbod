import { test } from 'node:test';
import assert from 'node:assert/strict';
import { drawSide, drawFront, FRONT, PAGE } from '../../web/src/sheetdraw.js';
import { SONGS, buildSong } from '../../web/src/audio/pure/songs.js';
import { score } from '../../web/src/pure/sheet.js';

// A stand-in for a canvas that keeps every drawing call, so the ties can be read back from what a page draws.
function recorder() {
  const calls = [];
  const g = new Proxy({}, {
    get: (_, k) => (k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : (...a) => { calls.push([k, a]); }),
    set: () => true,
  });
  return { g, calls };
}
// A tie is drawn as a move, a curve out and a curve back to where it began: [from x, to x, y].
function ties(calls) {
  const out = [];
  for (let i = 0; i + 2 < calls.length; i++) {
    const [a, b, c] = calls.slice(i, i + 3);
    if (a[0] !== 'moveTo' || b[0] !== 'quadraticCurveTo' || c[0] !== 'quadraticCurveTo') continue;
    if (c[1][2] === a[1][0] && c[1][3] === a[1][1]) out.push([a[1][0], b[1][2], a[1][1]]);
  }
  return out;
}

test('a note held over a system break is tied on to the next bar, not cut short', () => {
  // An F sharp held four bars, over the break between the page's two systems.
  SONGS.push({ id: 'held', title: 'Held', by: 'Test', bars: [0, 3, 6, 9, 12], beatsPerBar: 3, pages: [4], parts: { lead: 'F#5:12', left: 'D3:3 | D3:3 | D3:3 | D3:3' } });
  const sc = score('held'); SONGS.pop();
  for (const n of [0]) {
    const { g, calls } = recorder();
    drawSide(g, sc, n, 'left');
    const all = ties(calls);
    assert.ok(all.every(([a, b]) => b > a), `page ${n + 1}: a tie runs backwards ${JSON.stringify(all)}`);
    // Bar to bar in the first system, on to its end, a short lead-in on the second, then bar to bar again.
    const long = all.filter(([a, b]) => b - a > 40);
    assert.equal(long.length, 3, `page ${n + 1}: ${JSON.stringify(all)}`);
    const short = all.filter(([a, b]) => b - a <= 40);
    assert.equal(short.length, 1, `page ${n + 1}: ${JSON.stringify(all)}`);
    // The lead-in comes before the second system's first tie, on the same line.
    const second = all.filter(([, , y]) => y > 300);
    assert.equal(second.length, 2);
    assert.ok(second[0][1] - second[0][0] <= 40 && second[1][1] - second[1][0] > 40 && second[0][1] < second[1][1]);
  }
});

test('a note tied into a bar where a second voice joins in keeps its tie', () => {
  // Golden Dreams, page 4: bar 15's G is held into bar 16, where the fill comes in under it. One tie, bar to bar.
  const { g, calls } = recorder();
  drawSide(g, score('golden-dreams'), 3, 'right');
  const all = ties(calls);
  assert.equal(all.length, 1, JSON.stringify(all));
  assert.ok(all[0][1] - all[0][0] > 100 && all[0][1] < 420, JSON.stringify(all));
});

test('bars written under an 8va are drawn an octave down, and only those', () => {
  const sc = score('golden-dreams'), heads = page => {
    const { g, calls } = recorder();
    drawSide(g, sc, page, page % 2 ? 'right' : 'left', 0);
    return { ys: calls.filter(([k, a]) => k === 'translate' && a[1] > 0).map(([, a]) => a[1]), signs: calls.filter(([k, a]) => k === 'fillText' && a[0] === '8va').length };
  };
  // Page 2 opens on F sharp 5 and 6, written F sharp 4 and 5: the bottom space and the top line of a staff that starts at 104.
  const two = heads(1);
  assert.equal(two.signs, 2, 'marked again on the second line');
  assert.deepEqual(two.ys.slice(0, 2), [104 + 24.5, 104]);
  assert.equal(heads(3).signs, 0);
});

test('the first page of every song, as it stands to be picked, holds its lines on the page, each staff line on one row of pixels', () => {
  for (const { id } of SONGS) for (const width of [96, 300, 380, 433, 577, 920]) {
    const { g, calls } = recorder(), sc = score(id), n = Math.min(sc.pages.length, sc.pages.length > 7 ? 5 : 7);
    drawFront(g, sc, width);
    const by = calls.filter(([k]) => k === 'scale').reduce((a, [, [x]]) => a * x, 1);
    const lines = calls.filter(([k, a]) => k === 'fillRect' && a[2] * by > width * 0.8 && a[3] < 2).map(([, a]) => (a[1] + a[3] / 2) * by);
    assert.equal(lines.length, n * 10, `${id} at ${width}: ${n} lines of two staves`);
    if (width >= 300) for (const y of lines) assert.ok(Math.abs((y % 1) - 0.5) < 1e-6, `${id} at ${width}: a staff line at ${y}`);
    const tall = (width * FRONT.h) / FRONT.w;
    assert.ok(Math.min(...lines) > tall * 0.17 && Math.max(...lines) < tall * 0.95, `${id} at ${width}: from ${Math.min(...lines)} to ${Math.max(...lines)} of ${tall}`);
    for (let i = 10; i < lines.length; i += 10) assert.ok(lines[i] - lines[i - 1] > 4 * (lines[1] - lines[0]), `${id} at ${width}: the lines stand clear of each other`);
  }
});

test('the pages say where every note stands and when it sounds, written out or only played, and none is off its page', () => {
  for (const { id } of SONGS) {
    const sc = score(id), all = [];
    sc.pages.forEach((_, n) => { const seen = []; drawSide(recorder().g, sc, n, n % 2 ? 'right' : 'left', 0, seen); all.push(...seen); });
    const heads = all.flatMap(m => m.ys.map(y => [m.x, y]));
    assert.ok(heads.length >= buildSong(id).notes.length, `${id}: ${heads.length}`);
    assert.ok(heads.every(([x, y]) => x > 34 && x < PAGE.w - 12 && y > 40 && y < PAGE.h - 8), `${id}: ${JSON.stringify(heads.filter(([x, y]) => !(x > 34 && x < PAGE.w - 12 && y > 40 && y < PAGE.h - 8)).slice(0, 6))}`);
    if (sc.played) assert.deepEqual(all.map(m => `${m.t} ${m.midis[0]}`).sort(), buildSong(id).notes.map(n => `${n.t} ${n.midi}`).sort());
  }
});
