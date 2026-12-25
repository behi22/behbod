import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JOINTS, MOODS, heart, arch, cross, holoNow, HOLO_ODDS, HOLO_TEXT, NUDGE, makeNudge } from '../../web/src/pure/bh22.js';

const box = pts => pts.reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [Infinity, Infinity, -Infinity, -Infinity]);
// Twice the signed area: positive for an outline that runs anticlockwise (the side a flat shape faces).
const area = pts => pts.reduce((a, [x, y], i) => { const [u, v] = pts[(i + 1) % pts.length]; return a + x * v - u * y; }, 0);

// The page bends its legs and places its eyes by these numbers; the model was built by blender/build_bh22.py's own.
test('its joints are where the model has them, on both sides', () => {
  const b = readFileSync(new URL('../../web/assets/bh22.glb', import.meta.url)), doc = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8'));
  const { dome, eye, tip, cup, hip, knee, axle, wheel } = JOINTS, on = ([x, y, z]) => [x, y + dome, z];
  const near = (name, want) => {
    const at = doc.nodes.find(n => n.name === name).translation;
    assert.ok(at.every((v, k) => Math.abs(v - want[k]) < 1e-6), `${name}: the model has ${at}, the page ${want}`);
  };
  near('dome', [0, dome, 0]); near('tip', on(tip)); near('cup', on(cup));
  for (const [s, side] of [[1, 'L'], [-1, 'R']]) {
    const mirrored = ([x, y, z]) => [s * x, y, z];
    near(`thigh_${side}`, mirrored(hip)); near(`shin_${side}`, mirrored(knee)); near(`wheel_${side}`, mirrored(wheel));
    near(`eye_${side}`, on([s * 0.03, eye[1], eye[2]]));
  }
  // The leg ends beside the middle of its wheel.
  assert.deepEqual(axle.slice(1), wheel.slice(1));
});

test('three moods, each with eyes of its own and a short time', () => {
  assert.deepEqual(Object.keys(MOODS).sort(), ['dizzy', 'happy', 'love']);
  assert.deepEqual(Object.values(MOODS).map(m => m.eyes).sort(), ['arcs', 'hearts', 'x']);
  for (const m of Object.values(MOODS)) {
    assert.ok(m.time >= 2 && m.time <= 4);
    assert.ok(m.colour === null || (m.colour.length === 3 && Math.max(...m.colour) > 1.3), 'as bright as the eyes glow, so the light switch leaves them be');
  }
});

test('each eye shape fits where a round eye was, about its middle, and is the same both sides', () => {
  for (const [name, pts] of [['heart', heart()], ['arch', arch()], ...cross().map((c, i) => [`bar ${i}`, c])]) {
    const [x0, y0, x1, y1] = box(pts);
    assert.ok(x1 - x0 <= 0.0265 && y1 - y0 <= 0.027, `${name} ${x1 - x0} by ${y1 - y0}`);
    assert.ok(Math.abs(x0 + x1) < 1e-9, `${name} is not centred across`);
    assert.ok(Math.abs(y0 + y1) < 0.004, `${name} sits ${(y0 + y1) / 2} off the middle`);
    assert.ok(area(pts) !== 0);
  }
  const [x0, , x1] = box(heart());
  assert.ok(x1 - x0 > 0.018, 'a heart as wide as the eye');
  const [b0, b1] = cross();
  assert.deepEqual(box(b0).map(v => +v.toFixed(9)), box(b1).map(v => +v.toFixed(9)));
});

test('the arch is open below: in the middle it is only its top band, its feet reach down at the sides', () => {
  const pts = arch(), [, y0] = box(pts);
  assert.ok(!pts.some(([x, y]) => Math.abs(x) < 0.003 && y < 0));
  assert.ok(y0 < -0.003);
});

test('the hologram is rare: never on the first chat, never twice a visit, then one chat in HOLO_ODDS', () => {
  assert.equal(holoNow({ talks: 1, shown: false, roll: 0 }), false);
  assert.equal(holoNow({ talks: 2, shown: false, roll: 0 }), true);
  assert.equal(holoNow({ talks: 2, shown: false, roll: 1 / HOLO_ODDS }), false);
  assert.equal(holoNow({ talks: 9, shown: true, roll: 0 }), false);
  assert.equal(holoNow({ talks: 1, shown: false, roll: 0.99, force: true }), true, '?holo shows it on the first chat');
  assert.equal(holoNow({ talks: 1, shown: true, roll: 0, force: true }), false);
  let seen = 0;
  for (let i = 0; i < 80000; i++) if (holoNow({ talks: 2 + (i % 5), shown: false, roll: (i * 0.6180339887) % 1 })) seen++;
  assert.ok(Math.abs(seen / 80000 - 1 / HOLO_ODDS) < 0.005, `${seen / 80000}`);
});

test('the message is plain and short: no dashes, no emoji, a few words a line', () => {
  for (const s of [HOLO_TEXT.head, ...HOLO_TEXT.lines]) {
    assert.ok(!/[–—]|--/.test(s), s);
    assert.ok(/^[\x20-\x7e]+$/.test(s), s);
    assert.ok(s.length <= 24, `${s} is ${s.length} long`);
  }
  assert.ok(HOLO_TEXT.lines.length <= 3);
});

// The nudge's clock at 60 frames a second from t: `secs` of frames, me free or not, walking or not.
const FRAME = 1 / 60;
function frames(n, from, secs, free, walking) {
  let t = from;
  for (let i = 0; i < Math.round(secs / FRAME); i++) { t += FRAME; n.tick(t, FRAME, free, walking); }
  return t;
}

test('the nudge comes after a minute of walking about, with nothing open for the last ten seconds', () => {
  const n = makeNudge();
  let t = frames(n, 0, NUDGE.walk - 1, true, true);
  assert.equal(n.due, false, 'a second short of the minute');
  t = frames(n, t, 1.1, true, true);
  assert.equal(n.due, true);
  assert.equal(NUDGE.walk, 60);
  assert.equal(NUDGE.calm, 10);
});

test('standing still does not count toward the minute, but counts as calm', () => {
  const n = makeNudge();
  let t = frames(n, 0, 30, true, true);
  t = frames(n, t, 300, true, false);
  assert.equal(n.due, false, 'thirty seconds walking and five minutes standing');
  t = frames(n, t, 30.1, true, true);
  assert.equal(n.due, true);
});

test('anything open, a seat or the desk, holds it back until ten calm seconds after', () => {
  const n = makeNudge();
  let t = frames(n, 0, 70, true, true);
  t = frames(n, t, 5, false, false);
  assert.equal(n.due, false, 'while a panel is open');
  t = frames(n, t, NUDGE.calm - 0.5, true, false);
  assert.equal(n.due, false, 'not yet ten seconds after it closed');
  t = frames(n, t, 0.6, true, false);
  assert.equal(n.due, true);
});

test('frames that stop (a game, the film, the about page, a hidden tab) count as busy', () => {
  const n = makeNudge();
  let t = frames(n, 0, 70, true, true);
  assert.equal(n.due, true);
  t = frames(n, t + 120, FRAME, true, false);
  assert.equal(n.due, false, 'the first frame after two minutes of none');
  t = frames(n, t, NUDGE.calm + 0.1, true, false);
  assert.equal(n.due, true);
  // A long frame on a slow phone is a stop too; the minute walked before it still counts.
  t = frames(n, t + 0.6, FRAME, true, true);
  assert.equal(n.due, false);
  frames(n, t, NUDGE.calm + 0.1, true, false);
  assert.equal(n.due, true);
});

test('once told, never again that visit', () => {
  const n = makeNudge();
  let t = frames(n, 0, 70, true, true);
  assert.equal(n.due, true);
  n.done();
  t = frames(n, t, 600, true, true);
  assert.equal(n.due, false);
});

test("the nudge's words: its bubble a few letters, the lane's line plain and short, pointing to the board by the front door", () => {
  assert.ok(NUDGE.say.length <= 8 && /^[a-z!?]+$/.test(NUDGE.say), NUDGE.say);
  const l = NUDGE.line;
  assert.ok(/^[\x20-\x7e]+$/.test(l) && !/--/.test(l), l);
  assert.ok(l.length <= 90, `${l.length} long`);
  assert.ok(/Behbod/.test(l) && /board by the front door/.test(l));
});
