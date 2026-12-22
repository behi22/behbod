import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeBot, roll, swing, follow, backUp, spring, sprung, ledge, landing, makeHop, hopOver, hopAt, wrap, TRACK, WHEEL, PACE, HOP } from '../../web/src/pure/drive.js';

const DT = 1 / 60;
// A drive along a route, with everything measured each frame.
function drive(b, route, opts = {}, dt = DT, most = 60) {
  const from = { x: b.x, z: b.z }, log = [];
  for (let t = 0; t < most; t += dt) {
    const was = { ...b }, end = follow(b, route, from, dt, opts);
    log.push({ t, x: b.x, z: b.z, yaw: b.yaw, v: b.v, w: b.w, slide: Math.abs(-(b.x - was.x) * Math.cos((b.yaw + was.yaw) / 2) + (b.z - was.z) * Math.sin((b.yaw + was.yaw) / 2)), left: b.left - was.left, right: b.right - was.right, step: Math.hypot(b.x - was.x, b.z - was.z), turn: wrap(b.yaw - was.yaw) });
    if (end) return log;
  }
  assert.fail(`never got there: ${b.x.toFixed(2)}, ${b.z.toFixed(2)}`);
}
const off = (p, a, b) => { const dx = b.x - a.x, dz = b.z - a.z, t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz))); return Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t); };

test('straight on, its speed builds and falls, and it stops on the spot', () => {
  const log = drive(makeBot(), [{ x: 0, z: 3 }]), v = log.map(l => l.v), top = Math.max(...v), end = log.at(-1);
  assert.ok(top > 0.85 && top <= 0.9 + 1e-9, `${top}`);
  assert.ok(Math.hypot(end.x, end.z - 3) < 0.015, `${end.z}`);
  assert.ok(end.v < 0.13);
  for (let i = 1; i < v.length; i++) assert.ok(Math.abs(v[i] - v[i - 1]) < PACE.down * DT * 1.05, `a jump of ${v[i] - v[i - 1]} at ${i}`);
  const up = v.findIndex(x => x > 0.85);
  assert.ok(up * DT > 0.5 && up * DT < 1.2, `${up * DT} s to its full speed`);
});

test('it only ever rolls the way it faces, and each wheel turns by its own bit of floor', () => {
  const b = makeBot(0, 0, 1), log = drive(b, [{ x: 0, z: 2 }, { x: 2, z: 2 }, { x: 2.5, z: 0.4 }]);
  for (const l of log) {
    assert.ok(l.slide < 1e-9, `slid ${l.slide}`);
    const s = (l.left + l.right) / 2 * WHEEL;
    assert.ok(Math.abs(Math.abs(s) - l.step) < 1e-9);
    assert.ok(Math.abs((l.right - l.left) * WHEEL - 2 * TRACK * l.turn) < 1e-9);
  }
});

test('a corner is an arc that keeps near the route, never a turn on the spot', () => {
  for (const bend of [0.4, 0.8, 1.2, 1.57, 2.1]) {
    const c = { x: 0, z: 1.5 }, e = { x: Math.sin(bend) * 1.5, z: 1.5 + Math.cos(bend) * 1.5 };
    const log = drive(makeBot(), [{ ...c }, { ...e }]);
    const stray = Math.max(...log.map(p => Math.min(off(p, { x: 0, z: 0 }, c), off(p, c, e))));
    assert.ok(stray < 0.13, `${bend}: strays ${stray.toFixed(3)} m`);
    for (const l of log) if (Math.abs(l.w) > 0.5) assert.ok(Math.abs(l.v) > 0.02, `${bend}: turning ${l.w.toFixed(2)} at ${l.v.toFixed(3)} m/s`);
  }
});

test('with its way behind it, it turns round as a car does, back and then on, in little room', () => {
  for (const yaw of [Math.PI, 2.6, -2.2]) {
    const log = drive(makeBot(0, 0, yaw), [{ x: 0, z: 2 }]);
    assert.ok(log.some(l => l.v < -0.05), 'some of it backwards');
    assert.ok(Math.max(...log.map(l => Math.abs(l.x))) < 0.3, `${yaw}: ${Math.max(...log.map(l => Math.abs(l.x)))}`);
    assert.ok(Math.max(...log.map(l => Math.abs(l.w))) <= PACE.spin + 1e-9);
  }
});

test('turning to someone from a stand it swings about a wheel, gets there and stays about where it was', () => {
  for (const to of [0.5, -1, 1.7, 3.1]) {
    const b = makeBot();
    let t = 0, spun = 0;
    for (; t < 5 && !swing(b, to, DT); t += DT) if (Math.abs(b.v) < 0.35 * TRACK * Math.abs(b.w)) spun += Math.abs(b.w) * DT;
    assert.ok(spun < 0.16, `${to}: ${spun.toFixed(2)} of it round its own middle`);
    assert.ok(Math.abs(wrap(b.yaw - to)) < 0.035 && t < 2.6, `${to}: ${b.yaw} after ${t}`);
    assert.ok(Math.hypot(b.x, b.z) < 0.17, `${to}: moved ${Math.hypot(b.x, b.z)}`);
  }
});

test('blocked, it turns where it stands and never goes in', () => {
  const b = makeBot(0, 0, 0), wall = (x, z) => z < 0.05;
  for (let t = 0; t < 1; t += DT) { roll(b, 0.5, 0, DT, wall); assert.ok(b.z < 0.05); }
  assert.equal(b.v, 0);
});

test('a slow computer drives the same way', () => {
  for (const dt of [1 / 144, 1 / 30, 1 / 15]) {
    const log = drive(makeBot(0, 0, 0.6), [{ x: 0, z: 1.5 }, { x: 1.5, z: 1.5 }], {}, dt), end = log.at(-1);
    assert.ok(Math.hypot(end.x - 1.5, end.z - 1.5) < 0.05, `${dt}: ${end.x}, ${end.z}`);
    assert.ok(end.t < 7, `${end.t}`);
  }
});

test('its weight settles after a stop: one small swing, then still', () => {
  const s = spring(0.1), log = [];
  for (let t = 0; t < 2; t += DT) log.push(sprung(s, 0, DT));
  assert.ok(Math.min(...log) < -0.002 && Math.min(...log) > -0.03);
  assert.ok(Math.abs(log.at(-1)) < 1e-3);
  const q = spring(0.1); sprung(q, 0, 0.4);
  assert.ok(Math.abs(q.x) < 0.1);
});

// A flight of stairs along z: treads `deep`, risers `rise`, the first edge at z = 1.
const stairs = (rise, deep, n) => (x, z, y) => { let h = 0; for (let i = 0; i < n; i++) if (z >= 1 + i * deep && (i + 1) * rise <= y + 0.32) h = (i + 1) * rise; return h; };
test('up and down stairs each wheel clears every edge and lands whole on the tread', () => {
  for (const [rise, deep] of [[0.15, 0.3], [0.15, 0.25], [0.04, 2]]) for (const way of [1, -1]) for (const slant of [0, 0.35, 0.7]) {
    const top = way > 0 ? 0 : rise * 3, up = stairs(rise, deep, 3), ground = way > 0 ? up : (x, z, y) => up(x, 2.4 - z, Math.max(y, 0));
    const b = makeBot(0, way > 0 ? 0.85 : 2.4 - 1 - 2 * deep - 0.15, slant);
    let y = top, hops = 0, near = Infinity;
    for (let i = 0; i < 400 && hops < 3; i++) {
      const e = ledge(b, y, ground, 0.6, 0.005);
      if (!e) { b.x += Math.sin(b.yaw) * 0.01; b.z += Math.cos(b.yaw) * 0.01; continue; }
      if (e.d > (e.h > y ? 0.11 : WHEEL + 0.01)) { b.x += Math.sin(b.yaw) * 0.005; b.z += Math.cos(b.yaw) * 0.005; continue; }
      const s = landing(b, e.h, e.d, ground, y);
      assert.ok(s, `no room at ${b.z} for ${rise}`);
      const h = hopOver(s, e.h - y, e.each);
      for (let k = 0; k <= 60; k++) {
        const p = hopAt(h, h.T * k / 60);
        // The wheel is a circle above its lowest point; the stairs a set of steps: how near does any of them come?
        for (const o of [-TRACK, TRACK]) {
          const cx = b.x + Math.sin(b.yaw) * p.s + Math.cos(b.yaw) * o, cz = b.z + Math.cos(b.yaw) * p.s - Math.sin(b.yaw) * o, cy = y + p.y + p.tuck + WHEEL;
          for (let a = 0; a < 6.28; a += 0.2) near = Math.min(near, cy + Math.sin(a) * WHEEL - ground(cx + Math.sin(b.yaw) * Math.cos(a) * WHEEL, cz + Math.cos(b.yaw) * Math.cos(a) * WHEEL, y + Math.max(0, h.rise)));
        }
      }
      b.x += Math.sin(b.yaw) * s; b.z += Math.cos(b.yaw) * s; y = e.h; hops++;
    }
    assert.equal(hops, rise === 0.04 ? (deep === 2 ? hops : 1) : 3, `${rise} by ${deep}, ${way}, ${slant}: ${hops} hops`);
    assert.ok(near > -0.004, `${rise} by ${deep}, ${way}, ${slant}: a wheel ${(-near * 1000).toFixed(1)} mm into the stairs`);
  }
});

test('a hop leaves and lands without a jolt in height', () => {
  const h = makeHop(0.3, 0.15);
  assert.ok(Math.abs(hopAt(h, h.T).y - 0.15) < 1e-9 && hopAt(h, 0).y === 0);
  assert.ok(Math.max(...Array.from({ length: 50 }, (_, i) => hopAt(h, h.T * i / 50).y)) < 0.15 + HOP.clear + 1e-6);
  assert.ok(h.T > 0.25 && h.T < 0.5, `${h.T}`);
});

test('it backs onto its dock straight and stops on it, from a little to either side', () => {
  for (const [aside, turned] of [[0, 0], [0.08, 0.15], [-0.08, -0.1], [0.05, -0.2]]) {
    const b = makeBot(1.55, -5.75 + aside, Math.PI / 2 + turned), act = { v: 0, w: 0 };
    let t = 0;
    for (; t < 12 && !backUp(b, { x: 0.75, z: -5.75 }, Math.PI / 2, act); t += DT) { roll(b, act.v, act.w, DT); assert.ok(b.v <= 1e-9 && b.x > 0.7); }
    assert.ok(t < 8 && Math.abs(b.x - 0.75) < 0.015 && Math.abs(b.z + 5.75) < 0.012 && Math.abs(wrap(b.yaw - Math.PI / 2)) < 0.06, `${aside}, ${turned}: ${b.x.toFixed(3)} ${(b.z + 5.75).toFixed(3)} ${wrap(b.yaw - Math.PI / 2).toFixed(3)} in ${t.toFixed(1)} s`);
  }
});

test('come to rest beside where it is going, it turns and gets there, never round and round it', () => {
  for (const away of [0.05, 0.08, 0.12, 0.18]) for (let k = 0; k < 12; k++) for (const v of [0, 0.3]) {
    const b = makeBot(), a = k * Math.PI / 6, to = { x: Math.sin(a) * away, z: Math.cos(a) * away }, from = { x: -0.3, z: 0 };
    b.v = v;
    let t = 0;
    while (t < 5 && !follow(b, [to], from, 1 / 60)) t += 1 / 60;
    assert.ok(t < 3.5, `${away} m away at ${(a * 57.3).toFixed(0)} degrees, ${v} m/s: ${t.toFixed(1)} s, ends ${Math.hypot(b.x - to.x, b.z - to.z).toFixed(2)} m off`);
  }
});
