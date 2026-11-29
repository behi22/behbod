import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WATER, BED, gravelZ, STONE, OBSTACLES, FISH, GAP, BOB, lane, fishAt, PLANTS, SWAY, plantReach, BUBBLES, bubbleAt } from '../../web/src/pure/aquarium.js';

// A fish as an ellipsoid (its length, height and width), turned by its heading.
function body(f, q, n = 8) {
  const pts = [], c = Math.cos(q.yaw), s = Math.sin(q.yaw);
  for (let i = 0; i < n; i++) for (let j = 0; j < n / 2; j++) {
    const a = 2 * Math.PI * i / n, b = Math.PI * (j + 0.5) / (n / 2);
    const lx = Math.cos(b) * f.len / 2, ly = Math.sin(b) * Math.cos(a) * f.w / 2, lz = Math.sin(b) * Math.sin(a) * f.h / 2;
    pts.push([q.x + lx * c - ly * s, q.y + lx * s + ly * c, q.z + lz]);
  }
  pts.push([q.x + c * f.len / 2, q.y + s * f.len / 2, q.z], [q.x - c * f.len / 2, q.y - s * f.len / 2, q.z]);
  return pts;
}
const within = (p, q, g) => {
  const dx = p[0] - q.x, dy = p[1] - q.y, dz = p[2] - q.z, c = Math.cos(q.yaw), s = Math.sin(q.yaw);
  return ((dx * c + dy * s) / (g.len / 2)) ** 2 + ((-dx * s + dy * c) / (g.w / 2 + 0.002)) ** 2 + (dz / (g.h / 2 + 0.002)) ** 2 < 1;
};
const inBox = (p, b, pad = 0) => p.every((v, i) => v > b.min[i] - pad && v < b.max[i] + pad);
const TIMES = Array.from({ length: 2400 }, (_, i) => i * 0.05);

test('every fish stays inside the water, turning included, and above everything on the bed', () => {
  for (const f of FISH) {
    assert.ok(lane(f) > 0.25, `${f.kind} at ${f.home} swims a good way`);
    for (const t of TIMES) {
      for (const p of body(f, fishAt(f, t))) {
        assert.ok(p[0] > WATER.x[0] + 0.005 && p[0] < WATER.x[1] - 0.005 && p[1] > WATER.y[0] + 0.005 && p[1] < WATER.y[1] - 0.005, `${f.kind} out at ${t}: ${p}`);
        assert.ok(p[2] > gravelZ(p[0], p[1]) + 0.05 && p[2] < WATER.z[1] - 0.01, `${f.kind} too low or high at ${t}`);
        for (const o of OBSTACLES) assert.ok(!inBox(p, o, 0.004), `${f.kind} into the ${o.name} at ${t}`);
      }
    }
  }
});

test('no two fish ever swim through each other', () => {
  for (const t of TIMES) {
    const qs = FISH.map(f => fishAt(f, t));
    for (let a = 0; a < FISH.length; a++) for (let b = a + 1; b < FISH.length; b++) {
      if (Math.hypot(qs[a].x - qs[b].x, qs[a].y - qs[b].y, qs[a].z - qs[b].z) > 0.12) continue;
      assert.ok(!body(FISH[a], qs[a]).some(p => within(p, qs[b], FISH[b])), `fish ${a} and ${b} meet at ${t}`);
    }
  }
});

test('the plants stay inside the glass and under the surface, clear of the rocks, the wood, the airline and the fish', () => {
  for (const p of PLANTS) {
    const r = plantReach(p), z0 = gravelZ(...p.at), sway = SWAY;
    const box = { min: [p.at[0] - r.x - sway, p.at[1] - r.y - sway * 0.4, z0], max: [p.at[0] + r.x + sway, p.at[1] + r.y + sway * 0.4, z0 + r.h] };
    assert.ok(box.min[0] > WATER.x[0] + 0.004 && box.max[0] < WATER.x[1] - 0.004 && box.min[1] > WATER.y[0] + 0.004 && box.max[1] < WATER.y[1] - 0.004, `${p.kind} at ${p.at}`);
    assert.ok(box.max[2] < WATER.z[1] - 0.04, `${p.kind} at ${p.at} under the surface`);
    for (const o of OBSTACLES) {
      const apart = [0, 1, 2].some(i => box.max[i] < o.min[i] || box.min[i] > o.max[i]);
      assert.ok(apart, `${p.kind} at ${p.at} into the ${o.name}`);
    }
    for (const f of FISH) for (const t of TIMES.filter((_, i) => i % 4 === 0)) {
      assert.ok(!body(f, fishAt(f, t)).some(q => inBox(q, box)), `${f.kind} through the ${p.kind} at ${p.at} at ${t}`);
    }
  }
});

test('a few bubbles at a time rise from the air stone to just under the surface, inside the tank', () => {
  let most = 0, total = 0;
  for (const t of TIMES) {
    let n = 0;
    for (let i = 0; i < BUBBLES.count; i++) {
      const b = bubbleAt(i, t);
      if (!b) continue;
      n++;
      assert.ok(Math.abs(b.x - STONE.x) < 0.01 && Math.abs(b.y - STONE.y) < 0.01, `bubble ${i} wanders`);
      assert.ok(b.z > gravelZ(STONE.x, STONE.y) && b.z + b.r < WATER.z[1], `bubble ${i} out of the water`);
      for (const f of FISH) assert.ok(!body(f, fishAt(f, t)).some(p => Math.hypot(p[0] - b.x, p[1] - b.y, p[2] - b.z) < b.r), `a fish swims into bubble ${i}`);
    }
    most = Math.max(most, n);
    total += n;
  }
  assert.ok(most <= BUBBLES.count && total / TIMES.length > 1 && total / TIMES.length < 3, `${most} at most, ${(total / TIMES.length).toFixed(2)} on average`);
  assert.ok(BED.x[0] < STONE.x && STONE.x < BED.x[1]);
});
