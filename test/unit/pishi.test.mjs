import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SILL, TANK, LAP, TOY, CLIP, heading, shortOf, bounce, skid, stalkFrom, batted, lookAt, stroking } from '../../web/src/pure/pishi.js';
import { PEN } from '../../web/src/pure/residents.js';

const ROOT = new URL('../../', import.meta.url);
const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) <= e, `${a} is not ${b}`);
const glb = readFileSync(new URL('web/assets/pets/pishi.glb', ROOT));
const doc = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString('utf8'));
const clip = Object.fromEntries(doc.animations.map(a => [a.name, a.extras]));

test('what the page does at a moment of a clip, it does at the moment the model has', () => {
  assert.equal(clip.catch.bat, CLIP.catch.bat);
  assert.equal(clip.pick.take, CLIP.pick.take);
  assert.equal(clip.maow.call, CLIP.maow.call);
  assert.deepEqual(clip.tap.push, CLIP.tap.push);
  assert.deepEqual(clip.fish.taps, CLIP.fish.taps);
  for (const [name, secs] of [['treat', CLIP.treat.gone], ['stretch', CLIP.stretch.yawn], ['tap', CLIP.tap.push.at(-1)], ['fish', CLIP.fish.taps.at(-1)]])
    assert.ok(clip[name].planted.length / 30 > secs, `${name} is over before ${secs} s`);
});

test('every clip the page plays by name is in the model, and she starts it in a pose she has', () => {
  const src = readFileSync(new URL('web/src/pishi.js', ROOT), 'utf8');
  const played = new Set([...src.matchAll(/play\((?:pishi, )?'(\w+)'/g)].map(m => m[1]));
  assert.ok(played.size >= 12, [...played].join(' '));
  for (const name of [...played, 'creep', 'crouch']) assert.ok(clip[name], `${name} is not in the model`);
  for (const name of played) assert.ok(['stand', 'sit', 'lie', 'curl'].includes(clip[name].at), name);
});

test('headings are three\'s: south is 0, east a quarter turn', () => {
  near(heading([0, 0], [0, -1]), 0);
  near(heading([0, 0], [1, 0]), Math.PI / 2);
  near(Math.abs(heading([0, 0], [0, 1])), Math.PI);
});

test('short of a thing, on the straight way to it', () => {
  const p = shortOf([0, 0, 0], [3, 4, 0.2], 1);
  near(p[0], 2.4); near(p[1], 3.2); near(p[2], 0.2);
});

test('what is let go falls, bounces lower each time and comes to rest on the floor', () => {
  let top = 0, low = Infinity, hits = 0; const tops = [];
  for (let t = 0; t < 4; t += 1 / 240) {
    const b = bounce(t, 0.76, 0.2, 0.32);
    assert.ok(b.y >= 0 && b.y < 0.77, `${b.y} at ${t}`);
    if (b.hits > hits) { tops.push(top); top = 0; hits = b.hits; }
    top = Math.max(top, b.y); low = Math.min(low, b.y);
  }
  assert.ok(hits >= 3 && low < 0.01);
  for (let i = 1; i < tops.length; i++) assert.ok(tops[i] < tops[i - 1] * 0.5, tops.join(' '));
  assert.deepEqual(bounce(9, 0.76, 0.2, 0.32).y, 0);
  assert.equal(skid(-1, 2), 0); assert.equal(skid(9, 2), 1);
  assert.ok(skid(0.2, 2) > 0.1 && skid(1.9, 2) - skid(1.8, 2) < skid(0.2, 2) - skid(0.1, 2), 'it slows down');
});

test('she stalks from the nearest side that is open, and from nowhere when none is', () => {
  const p = stalkFrom(TOY.home, [1.7, 5, 0], () => true);
  near(Math.hypot(p[0] - TOY.home[0], p[1] - TOY.home[1]), TOY.from);
  assert.ok(p[1] < TOY.home[1] - 1, 'from the south, where she is');
  assert.ok(stalkFrom(TOY.home, [1.7, 5, 0], q => q[1] > TOY.home[1])[1] > TOY.home[1], 'round it when the south is shut');
  assert.equal(stalkFrom(TOY.home, [1.7, 5, 0], () => false), null);
  assert.ok(TOY.from > TOY.freeze && TOY.freeze > TOY.spring && TOY.spring > CLIP.catch.reach);
});

test('a bat sends the mouse on, whichever way she faces, and never out of its corner', () => {
  const [x0, y0, x1, y1] = TOY.box;
  for (let way = -3.1; way < 3.2; way += 0.31) for (const rand of [0, 0.5, 0.99]) for (const from of [TOY.home, [x0, y0, 0], [x1, y1, 0]]) {
    const p = batted(from, way, rand);
    assert.ok(p[0] >= x0 && p[0] <= x1 && p[1] >= y0 && p[1] <= y1, String(p));
    if (from === TOY.home) assert.ok(Math.hypot(p[0] - from[0], p[1] - from[1]) > 0.15, `${way} ${rand}: ${p}`);
  }
});

test('her head turns to a thing no further than a cat\'s can', () => {
  near(lookAt(0, 0.5), 0.5); near(lookAt(3, -3), 2 * Math.PI - 6); near(lookAt(0, 2.5), 1.15); near(lookAt(0, -2.5), -1.15);
});

test('petting her on my lap: my hand goes to her head, strokes her down to her hips three times, and lies still again', () => {
  let was = stroking(0), down = 0; const heads = [];
  assert.deepEqual(stroking(-1), { at: 0.4, up: 0 }); assert.deepEqual(stroking(99), { at: 0.4, up: 0 });
  for (let t = 0; t < 5; t += 1 / 60) {
    const s = stroking(t);
    assert.ok(Math.abs(s.at - was.at) < 0.075 && Math.abs(s.up - was.up) < 0.01, `it jumps at ${t.toFixed(2)} s`);
    assert.ok(s.at >= 0.05 && s.at <= 0.87 && s.up >= 0 && s.up <= 0.05);
    // Against her fur only from her head toward her hips, never up against the lie of it.
    if (s.at < was.at - 1e-6) assert.ok(s.up > 0 || was.up > 0 || t < 1 / 30, `against her fur at ${t.toFixed(2)} s`);
    if (s.at > was.at && s.up === 0) { if (!down) heads.push(+was.at.toFixed(2)); down = 1; } else down = 0;
    was = s;
  }
  assert.deepEqual(heads, [0.06, 0.06, 0.06]);
});

test('her places: the sill beside my seat, the tank\'s lid, my lap, and the pen within her reach', () => {
  const W = JSON.parse(readFileSync(new URL('web/assets/world.json', ROOT), 'utf8')), box = n => W.colliders.find(c => c.name === n);
  const sill = box('window_seat'), seats = Object.fromEntries(W.interact.map(s => [s.id, s]));
  near(SILL.seat[2], sill.max[2], 0.02);
  assert.ok(SILL.seat[0] > sill.min[0] + 0.3 && SILL.seat[0] < sill.max[0] - 0.3 && SILL.seat[1] > sill.min[1] && SILL.seat[1] < sill.max[1]);
  assert.ok(Math.abs(SILL.seat[0] - seats.window_seat.seat[0]) > 0.45, 'room for both of us');
  assert.ok(seats[LAP.seat], LAP.seat);
  assert.ok(Math.abs(LAP.lap[1] - seats[LAP.seat].seat[1]) < 0.05 && Math.abs(LAP.cushion[1] - LAP.lap[1]) > 0.45, 'beside me, then on me');
  assert.ok(TANK.lid[2] > 1.4 && TANK.from[2] === 0 && TANK.off[2] === 0);
  const gap = Math.hypot(PEN.home[0] - PEN.sit[0], PEN.home[1] - PEN.sit[1]);
  assert.ok(gap > 0.12 && gap < 0.2, `the pen lies ${gap.toFixed(3)} m from her`);
  assert.ok(Math.abs(heading(PEN.sit, PEN.home) - PEN.face) < 0.2, 'and ahead of her');
});
