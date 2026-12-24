import test from 'node:test';
import assert from 'node:assert/strict';
import { makePetView } from '../../web/src/pure/petview.js';

// The camera's own arm and her sight, open everywhere but where `shut` (from the way I face) says.
const looks = (clear = () => true, arm = () => 1, free = () => true) => (hands, me, way, pitch, dist) => ({ arm: arm(way, dist, pitch), clear: () => clear(way, dist, pitch), free: free(way, dist) });
const run = (view, cam, secs, hands, looked = 0, from = 1000) => { for (let t = 0; t < secs; t += 1 / 60) cam = view.tick(1 / 60, hands, null, cam, looked, from + t * 1000); return cam; };
const off = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
// How far a way is from 2 radians off mine, to my left or to my right.
const aside = way => Math.abs(off(way, 0) - 2);

test('while I pet her the camera comes round to our side, softly, and takes back its distance after', () => {
  for (const [way, yaw] of [[0, Math.PI], [2, -1.2], [-1.3, 1.9], [0.5, 3.4]]) {
    const view = makePetView(looks()), hands = { way, face: way };
    let cam = [yaw, 0.6, 3.3], speeds = [];
    for (let i = 0; i < 180; i++) { const was = cam; cam = view.tick(1 / 60, hands, null, cam, 0, 1000 + i * 17); speeds.push(Math.abs(cam[0] - was[0])); }
    assert.ok(off(cam[0], way) < 1.16 && off(cam[0], way) > 1.1, `${cam}`);
    assert.ok(Math.abs(cam[2] - 1.8) < 1e-6 && Math.abs(cam[1] - 0.34) < 1e-6, `${cam}`);
    assert.ok(speeds.every((v, i) => Math.abs(v - (speeds[i - 1] || 0)) < 0.004) && speeds.at(-1) === 0, 'no jerk as it starts, nor as it stops');
    assert.equal(view.aim, 1);
    const there = cam;
    cam = run(view, cam, 3, null);
    assert.ok(cam[0] === there[0] && Math.abs(cam[2] - 3.3) < 1e-6, 'it stays on that side of us, at my own distance');
    assert.equal(view.aim, 0);
  }
});

test('it goes only where she is in clear sight, along a way that is open, and else stays', () => {
  const hands = { way: 0, face: 0 }, from = [Math.PI - 0.1, 0.3, 3];
  // A wall in front of her on my left.
  assert.ok(off(run(makePetView(looks(way => Math.sin(way) < 0)), from, 3, hands)[0], -1.15) < 0.01);
  // Something on the way round on that side: the camera would be pushed in on its way.
  assert.ok(off(run(makePetView(looks(undefined, way => (off(way, 2.2) < 0.2 ? 0.4 : 1))), from, 3, hands)[0], -1.15) < 0.01);
  // Something low on every way round: over it.
  let high = 0;
  const over = off(run(makePetView(looks(way => off(way, 0) < 1.2, (way, dist, pitch) => { high = Math.max(high, pitch); return aside(way) < 0.3 && pitch < 0.55 ? 0.3 : 1; })), from, 3, hands)[0], 0);
  assert.ok(over < 1.2 && over > 0.8 && high > 0.55, `${over} ${high}`);
  // Something tall, but with room behind it: round behind it, its arm long till it is past.
  const tall = (free = () => true) => makePetView(looks(way => off(way, 0) < 1.2, way => (aside(way) < 0.4 ? 0.3 : 1), free)).tick;
  let cam = from, least = 9;
  { const tick = tall(); for (let i = 0; i < 180; i++) { cam = tick(1 / 60, hands, null, cam, 0, 1000 + i * 17); if (aside(cam[0]) < 0.2) least = Math.min(least, cam[2]); } }
  assert.ok(off(cam[0], 0) < 1.2 && least > 2.4 && least < 9, `${cam} ${least}`);
  // No room behind it either: it stays.
  assert.deepEqual(run({ tick: tall(way => aside(way) > 0.2) }, from, 3, hands), from);
  // Room for less of an arm only.
  assert.equal(+run(makePetView(looks(way => off(way, 0) < 1.2, (way, dist) => (off(way, 0) < 1.2 && dist > 1.6 ? 0.6 : 1))), from, 3, hands)[2].toFixed(3), 1.5);
  // Her side shut but from above.
  assert.equal(+run(makePetView(looks((way, dist, pitch) => off(way, 0) < 2 && pitch > 0.9)), from, 3, hands)[1].toFixed(2), 0.9);
  // Nowhere.
  const none = makePetView(looks(() => false));
  assert.deepEqual(run(none, from, 3, hands), from); assert.equal(none.aim, 0);
  // She can be seen from where it is.
  const seen = makePetView(looks());
  assert.deepEqual(run(seen, [1.5, 0.2, 3], 3, hands), [1.5, 0.2, 3]); assert.equal(seen.aim, 1);
  // The same, but pushed up close behind me.
  assert.notDeepEqual(run(makePetView(looks(undefined, (way, dist) => (off(way, 1.7) < 0.1 ? 1.05 / dist : 1))), [1.7, 0.2, 3], 3, hands), [1.7, 0.2, 3]);
});

test('it comes out of a thing it stands in, and never goes into one or as near as my hood', () => {
  const hands = { way: 0, face: 0 }, from = [Math.PI - 0.1, 0.3, 3], stands = way => off(way, Math.PI) < 0.4;
  assert.ok(off(run(makePetView(looks(undefined, way => (stands(way) ? 0 : 1))), from, 3, hands)[0], 0) < 1.2);
  for (const there of [0, 0.6]) {
    const shut = way => off(way, 0) > 2 && off(way, 0) < 2.4;
    assert.deepEqual(run(makePetView(looks(way => off(way, 0) < 1.2, way => (stands(way) ? 0 : shut(way) ? there : 1), () => false)), from, 3, hands), from, `${there}`);
  }
});

test('of the two sides it takes the one she faces', () => {
  for (const [way, face] of [[0, 1.45], [0, -1.45], [2, 0.55], [-2.5, -1.05]]) {
    const cam = run(makePetView(looks()), [way + Math.PI, 0.3, 3], 3, { way, face });
    assert.ok(off(cam[0], face) < 0.6 && off(cam[0], way) > 1, `${way} ${face}: ${cam[0]}`);
  }
});

test('on its way round behind a thing it is not pulled in before it, and at no other time is it loose', () => {
  const view = makePetView(looks(way => off(way, 0) < 1.2, way => (aside(way) < 0.4 ? 0.3 : 1))), hands = { way: 0, face: 0 };
  let cam = view.tick(1 / 60, hands, null, [Math.PI - 0.1, 0.3, 3], 0, 1000);
  assert.ok(view.loose);
  cam = run(view, cam, 3, hands); assert.ok(!view.loose);
  run(view, cam, 0.5, null); assert.ok(!view.loose);
});

test('looking around or zooming by hand takes over at once, till I pet her again', () => {
  const view = makePetView(looks()), hands = { way: 0, face: 0 };
  let cam = run(view, [Math.PI, 0.3, 3.3], 0.5, hands);
  cam = [2.9, 0.1, cam[2]];
  assert.deepEqual(run(view, cam, 2, hands, 1550, 1560), cam);
  cam = run(view, cam, 3, null, 1550, 4000);
  assert.ok(cam[0] === 2.9 && cam[1] === 0.1 && Math.abs(cam[2] - 3.3) < 1e-6, 'only the distance it took comes back');
  assert.ok(off(run(view, cam, 3, hands, 1550, 8000)[0], 1.15) < 0.01);
  const zoomed = makePetView(looks()); cam = run(zoomed, [Math.PI, 0.3, 3.3], 1, hands);
  cam = run(zoomed, [cam[0], cam[1], 4], 1, hands, 0, 2100);
  assert.equal(cam[2], 4);
  assert.equal(run(zoomed, cam, 3, null, 0, 3200)[2], 4);
});
