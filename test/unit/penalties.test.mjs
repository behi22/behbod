import test from 'node:test';
import assert from 'node:assert/strict';
import { keeperGuess, penaltyResult, landing, verdict, ending, KICKS, REACH_Y, REACH_Z } from '../../web/src/pure/penalties.js';
import { penLine, apart } from '../../web/src/penhud.js';

// The mini goal as built (META.penalty in web/assets/world.json).
const W = 0.85, H = 0.575;
const seq = (...v) => { let i = 0; return () => v[i++ % v.length]; };

test('outside the frame is wide or over, whatever the keeper does', () => {
  const stay = { dy: 0, hop: 0.05 };
  assert.equal(penaltyResult({ y: 0.47, z: 0.2 }, stay, W, H), 'wide');
  assert.equal(penaltyResult({ y: -0.47, z: 0.2 }, stay, W, H), 'wide');
  assert.equal(penaltyResult({ y: 0.1, z: 0.62 }, stay, W, H), 'over');
});

test('BH-22 saves what it lands on, low enough for its height and hop', () => {
  const right = { dy: 0.27, hop: 0.05 };
  assert.equal(penaltyResult({ y: 0.3, z: 0.2 }, right, W, H), 'saved');
  assert.equal(penaltyResult({ y: 0.3, z: REACH_Z + 0.05 + 0.03 }, right, W, H), 'goal', 'over its head');
  assert.equal(penaltyResult({ y: 0.3, z: REACH_Z + 0.1 }, { dy: 0.27, hop: 0.18 }, W, H), 'saved', 'a hop reaches higher');
  assert.equal(penaltyResult({ y: 0.27 - REACH_Y - 0.01, z: 0.2 }, right, W, H), 'goal', 'just past its reach');
  assert.equal(penaltyResult({ y: -0.3, z: 0.2 }, right, W, H), 'goal', 'the wrong way');
});

test('when BH-22 reads the kick it goes the right way; otherwise it picks left, middle or right', () => {
  const read = keeperGuess({ y: 0.3, z: 0.4 }, W, H, seq(0.05));
  assert.ok(read.dy > 0 && read.hop > 0.1, 'read: right way, and up for a high one');
  assert.equal(keeperGuess({ y: 0.02, z: 0.1 }, W, H, seq(0.05)).dy, 0, 'a kick down the middle, read, it stays');
  const sides = [0.0, 0.5, 0.9].map(r => keeperGuess({ y: 0.3, z: 0.2 }, W, H, seq(0.9, r, 0.9)).dy);
  assert.deepEqual(sides.map(Math.sign), [-1, 0, 1]);
  for (const g of sides) assert.ok(Math.abs(g) <= W / 2);
});

test('a kick lands near its aim and never under the floor', () => {
  const at = landing({ y: 0.1, z: 0.3 }, [0.02, -0.01]);
  assert.ok(Math.abs(at.y - 0.12) < 1e-9 && Math.abs(at.z - 0.29) < 1e-9);
  assert.equal(landing({ y: 0, z: 0.01 }, [0, -0.05]).z, 0.02);
});

test('over many kicks to the corners, BH-22 saves some but not most', () => {
  let s = 7; const rand = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  let saved = 0, n = 2000;
  for (let i = 0; i < n; i++) {
    const aim = { y: (rand() < 0.5 ? -1 : 1) * (0.2 + rand() * 0.2), z: 0.08 + rand() * 0.45 };
    if (penaltyResult(landing(aim, [(rand() - 0.5) * 0.06, (rand() - 0.5) * 0.05]), keeperGuess(aim, W, H, rand), W, H) === 'saved') saved++;
  }
  assert.ok(saved / n > 0.15 && saved / n < 0.5, `saves ${(saved / n * 100).toFixed(0)}%`);
});

test('at the goal as built, no low kick inside the posts is a sure goal, and the corners are saved about a third of the time', () => {
  for (let y = 0; y <= W / 2 - 0.03; y += 0.005) {
    const saves = [-1, 0, 1].some(side => penaltyResult({ y, z: 0.15 }, keeperGuess({ y, z: 0.15 }, W, H, seq(0.9, (side + 1) / 3 + 0.01, 0.9)), W, H) === 'saved');
    assert.ok(saves, `y ${y.toFixed(3)} beats every dive`);
  }
  let s = 11; const rand = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  let saved = 0, n = 4000;
  for (let i = 0; i < n; i++) {
    const aim = { y: (rand() < 0.5 ? -1 : 1) * 0.36, z: rand() < 0.5 ? 0.15 : 0.45 };
    if (penaltyResult(landing(aim, [(rand() - 0.5) * 0.06, (rand() - 0.5) * 0.05]), keeperGuess(aim, W, H, rand), W, H) === 'saved') saved++;
  }
  assert.ok(saved / n > 0.22 && saved / n < 0.42, `corners saved ${(saved / n * 100).toFixed(0)}%`);
});

test('first to three: settled on the kick that brings goals or misses to three, never before', () => {
  const G = n => Array(n).fill('goal'), M = (n, k = 'saved') => Array(n).fill(k);
  for (const [kicks, want, why] of [
    [G(3), { goals: 3, missed: 0, over: 'win' }, '3 : 0 after three'],
    [[...M(1), ...G(3)], { goals: 3, missed: 1, over: 'win' }, '3 : 1 after four'],
    [['goal', 'saved', 'goal', 'wide', 'goal'], { goals: 3, missed: 2, over: 'win' }, '3 : 2 on the fifth'],
    [['goal', 'saved', 'goal', 'wide', 'over'], { goals: 2, missed: 3, over: 'lose' }, '2 : 3 on the fifth'],
    [['saved', 'goal', 'over', 'saved'], { goals: 1, missed: 3, over: 'lose' }, '1 : 3 after four'],
    [['saved', 'wide', 'over'], { goals: 0, missed: 3, over: 'lose' }, '0 : 3 after three, a miss of either kind counting for BH-22'],
    [[], { goals: 0, missed: 0, over: null }, 'nothing kicked'],
    [['goal', 'goal', 'saved'], { goals: 2, missed: 1, over: null }, '2 : 1 after three'],
    [['goal', 'saved', 'goal', 'wide'], { goals: 2, missed: 2, over: null }, '2 : 2 goes to the fifth'],
  ]) assert.deepEqual(verdict(kicks), want, why);
  // Every way five kicks can go: it stops at the first kick that brings either side to three, and the fifth always does.
  for (let n = 0; n < 1 << KICKS; n++) {
    const kicks = Array.from({ length: KICKS }, (_, i) => (n >> i & 1 ? 'goal' : 'wide'));
    const at = kicks.findIndex((_, i) => verdict(kicks.slice(0, i + 1)).over) + 1;
    const g = kicks.slice(0, at).filter(k => k === 'goal').length;
    assert.ok(at >= 3 && at <= KICKS, `${kicks.join()} settled at ${at}`);
    assert.ok(g === 3 || at - g === 3, `${kicks.join()} stopped as a side reached three`);
    assert.equal(verdict(kicks.slice(0, at)).over, g === 3 ? 'win' : 'lose');
  }
});

test('the end: BH-22 says "you win! gg" seeing stars, or "you lose! hehe" pleased with itself', () => {
  assert.deepEqual(ending(true), { says: 'you win! gg', mood: 'dizzy' });
  assert.deepEqual(ending(false), { says: 'you lose! hehe', mood: 'happy' });
});

// The line's text without its tags, and the pips' classes in order.
const text = html => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const pips = html => [...html.matchAll(/class="pip(?: ([^"]*))?"/g)].map(m => m[1] ?? '');

test('the line: five balls, the one to take ringed, what to press at a computer and on a phone', () => {
  const desk = penLine({ kicks: [], phase: 'aim', touch: false });
  assert.deepEqual(pips(desk), ['cur', '', '', '', '']);
  assert.equal(text(desk), 'PENALTIES FIRST TO 3 Aim: mouse or WASD Click Space shoot Esc leave');
  const phone = penLine({ kicks: ['goal', 'saved', 'goal'], phase: 'aim', touch: true });
  assert.deepEqual(pips(phone), ['g', 'm', 'g', 'cur', '']);
  assert.equal(text(phone), 'PENALTIES FIRST TO 3 Tap where to shoot Leave');
  assert.match(phone, /<button class="leave" type="button">Leave<\/button>/);
  assert.equal(text(penLine({ kicks: [], phase: 'calling', touch: false })), 'PENALTIES FIRST TO 3 BH-22 is on its way to the goal');
  assert.match(penLine({ kicks: [], phase: 'calling', touch: true }), /class="leave"/, 'a phone can leave while BH-22 is still on its way');
});

test('the line: each kick said as it lands, the ball just taken popping in', () => {
  for (const [r, word, tone, pip] of [['goal', 'GOAL', 'good', 'g new'], ['saved', 'SAVED', 'bad', 'm new'], ['wide', 'WIDE', 'bad', 'm new'], ['over', 'OVER THE BAR', 'bad', 'm new']]) {
    const html = penLine({ kicks: ['goal', r], phase: 'result', touch: false });
    assert.equal(text(html), `PENALTIES FIRST TO 3 ${word}`, r);
    assert.match(html, new RegExp(`class="msg ${tone}"`), r);
    assert.deepEqual(pips(html), ['g', pip, '', '', ''], r);
    const phone = penLine({ kicks: ['goal', r], phase: 'result', touch: true });
    assert.equal(text(phone), `PENALTIES FIRST TO 3 ${word} Leave`, `${r}: a phone can leave while the kick is said`);
    assert.match(phone, /<button class="leave" type="button">Leave<\/button>/, r);
  }
});

test('the line at the end: the result and the score, the balls not needed left faded, and how to play again', () => {
  const won = penLine({ kicks: ['goal', 'goal', 'goal'], phase: 'done', touch: false });
  assert.equal(text(won), 'PENALTIES FIRST TO 3 YOU WIN 3 : 0 E play again Esc leave');
  assert.match(won, /class="msg good"/);
  assert.deepEqual(pips(won), ['g', 'g', 'g', 'off', 'off']);
  const lost = penLine({ kicks: ['goal', 'saved', 'goal', 'wide', 'over'], phase: 'done', touch: true });
  assert.equal(text(lost), 'PENALTIES FIRST TO 3 YOU LOSE 2 : 3 Tap to play again Leave');
  assert.match(lost, /class="msg bad"/);
  assert.deepEqual(pips(lost), ['g', 'm', 'g', 'm', 'm']);
});

test('two boxes on the screen are apart only with the whole gap between them, on any side', () => {
  const ball = { left: 100, top: 300, right: 130, bottom: 330 };
  assert.equal(apart({ left: 60, top: 300, right: 200, bottom: 378 }, ball), false, 'over it');
  assert.equal(apart({ left: 60, top: 338, right: 200, bottom: 400 }, ball, 8), true, 'below by the gap');
  assert.equal(apart({ left: 60, top: 337, right: 200, bottom: 400 }, ball, 8), false, 'below, a pixel short of the gap');
  assert.equal(apart({ left: 138, top: 280, right: 400, bottom: 360 }, ball, 8), true, 'beside it on the right');
  assert.equal(apart({ left: 0, top: 280, right: 92, bottom: 360 }, ball, 8), true, 'beside it on the left');
  assert.equal(apart({ left: 60, top: 0, right: 200, bottom: 292 }, ball, 8), true, 'above it');
  assert.equal(apart({ left: 60, top: 330, right: 200, bottom: 400 }, ball), true, 'touching edges, no gap asked');
});
