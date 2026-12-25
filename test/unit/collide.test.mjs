import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeCollision, R } from '../../web/src/pure/collide.js';

// A 4 by 4 floor at 0, a raised step at 0.3, a desk box and a tall wall, in Blender axes (y north, z up).
const meta = {
  floors: [{ min: [0, 0], max: [4, 4], z: 0 }, { min: [2, 0], max: [4, 1], z: 0.3 }],
  colliders: [
    { name: 'desk', min: [1, 2, 0], max: [2, 3, 0.75] },
    { name: 'wall_north', min: [0, 4, 0], max: [4, 4.2, 6] },
    { name: 'shelf_high', min: [0, 0, 2], max: [1, 1, 2.2] },
  ],
};
const col = makeCollision(meta);

test('Blender y turns into negative three z', () => {
  assert.deepEqual(col.floors[0], { x0: 0, x1: 4, z0: -4, z1: -0, y: 0 });
  assert.equal(col.boxes[0].z0, -3);
  assert.equal(col.boxes[0].z1, -2);
});

test('groundAt picks the highest floor I can step onto', () => {
  assert.equal(col.groundAt(3, -0.5, 0), 0.3);
  assert.equal(col.groundAt(3, -2, 0), 0);
});

test('groundAt ignores a floor higher than one step', () => {
  assert.equal(col.groundAt(3, -0.5, -0.1), 0);
});

test('groundAt stands me on top of a low box and ignores boxes above my head', () => {
  assert.equal(col.groundAt(1.5, -2.5, 0.8), 0.75);
  assert.equal(col.groundAt(0.5, -0.5, 0), 0);
});

test('a rug or a mat is the ground on it, walked up and down over its edge a little at a time', () => {
  const c = makeCollision({ floors: meta.floors.slice(0, 1), colliders: [], rugs: [{ name: 'round', min: [0.5, 0.5], max: [1.5, 1.5], z: 0, thick: 0.012, r: 0.5 }, { name: 'mat', min: [2.5, 2.4], max: [3.5, 3], z: 0, thick: 0.014 }] });
  assert.equal(c.groundAt(1, -1, 0), 0.012);
  assert.equal(c.groundAt(3.4, -2.5, 0), 0.014);
  assert.equal(c.groundAt(1.45, -1.45, 0), 0, 'past the corner of a round one');
  for (const line of [t => [t * 4, -1], t => [t * 4, -2.7], t => [2.6 + t * 1.2, -t * 4]]) {
    let last = c.groundAt(...line(0), 0), top = 0;
    for (let t = 0; t <= 1; t += 0.0025) {
      const g = c.groundAt(...line(t), 0);
      assert.ok(Math.abs(g - last) < 0.0014, `a jump of ${g - last} at ${line(t)}`);
      last = g; top = Math.max(top, g);
    }
    assert.ok(top >= 0.012);
  }
});

test('a corner of a rug that never lay flat is that much higher ground, and rises to it softly', () => {
  const c = makeCollision({ floors: meta.floors.slice(0, 1), colliders: [], rugs: [{ name: 'curled', min: [0.5, 0.5], max: [2.5, 2.5], z: 0, thick: 0.012, lift: { at: [0.5, 2.5], up: 0.007, reach: 0.26 } }] });
  assert.equal(c.groundAt(0.5, -2.5, 0), 0.019);
  assert.equal(c.groundAt(0.5 + 0.27, -2.5, 0), 0.012);
  assert.equal(c.groundAt(2.5, -0.5, 0), 0.012, 'the corner across from it lies flat');
  for (let d = 0.01, last = 0.019; d <= 0.3; d += 0.01) { const g = c.groundAt(0.5 + d, -2.5, 0); assert.ok(g <= last && last - g < 0.0005, `${d}: ${g}`); last = g; }
});

test('a shadow lies on a rug as soon as any of it does, and only on its own floor', () => {
  const c = makeCollision({ ...meta, rugs: [{ name: 'round', min: [0.5, 0.5], max: [1.5, 1.5], z: 0, thick: 0.012, r: 0.5 }] });
  assert.equal(c.groundAt(1.89, -1, 0, 0.4), 0.012);
  assert.equal(c.groundAt(1.89, -1, 0), 0);
  assert.equal(c.groundAt(2.5, -1, 0, 0.4), 0.3, 'the step beside it is a step');
  assert.equal(c.groundAt(3, -3, 0, 0.4), 0);
});

test('every rug and the welcome mat of the house has its thickness, the round one its radius and the others their corners', () => {
  const world = JSON.parse(readFileSync(new URL('../../web/assets/world.json', import.meta.url), 'utf8')), c = makeCollision(world);
  assert.deepEqual(world.rugs.map(g => g.name).sort(), ['doormat', 'rug_lounge', 'rug_mezz', 'rug_studio']);
  for (const g of world.rugs) {
    const x = (g.min[0] + g.max[0]) / 2, y = (g.min[1] + g.max[1]) / 2;
    assert.equal(!!g.r, g.name === 'rug_studio', `${g.name}: only the studio's is round`);
    if (g.r) assert.ok(Math.abs(g.r - (g.max[0] - g.min[0]) / 2) < 1e-6, g.name);
    else assert.equal(c.groundAt(g.max[0] - 0.02, -g.max[1] + 0.02, g.z), g.z + g.thick, `${g.name} has corners`);
    assert.ok(g.thick >= 0.012 && c.groundAt(x + 0.2, -y - 0.2, g.z) === g.z + g.thick, g.name);
  }
});

test('groundAt is far below when nothing is under me', () => {
  assert.equal(col.groundAt(10, 10, 0), -10);
});

test('pushOut moves me out of a box by my radius', () => {
  const p = { x: 2.1, z: -2.5 };
  col.pushOut(p, 0);
  assert.ok(Math.abs(p.x - (2 + R)) < 1e-9);
  assert.equal(p.z, -2.5);
});

test('pushOut from deep inside goes to the nearest side', () => {
  const p = { x: 1.95, z: -2.5 };
  col.pushOut(p, 0);
  assert.equal(p.x, 2 + R);
});

test('pushOut leaves me alone when I am clear, above or below a box', () => {
  const clear = { x: 3, z: -2.5 };
  col.pushOut(clear, 0);
  assert.deepEqual(clear, { x: 3, z: -2.5 });
  const onTop = { x: 1.5, z: -2.5 };
  col.pushOut(onTop, 0.75);
  assert.deepEqual(onTop, { x: 1.5, z: -2.5 });
  const under = { x: 0.5, z: -0.5 };
  col.pushOut(under, 0);
  assert.deepEqual(under, { x: 0.5, z: -0.5 });
});

test('cameraRoom shortens the arm in front of furniture', () => {
  const room = col.cameraRoom({ x: 1.5, y: 0.5, z: -0.5 }, { x: 0, y: 0, z: -1 }, 4);
  assert.ok(Math.abs(room - (1.5 - 0.12)) < 1e-9);
});

test('cameraRoom looks through tall walls unless they are asked for, and never goes under 0.9', () => {
  assert.equal(col.cameraRoom({ x: 2, y: 1, z: -3.5 }, { x: 0, y: 0, z: -1 }, 3), 3);
  assert.ok(col.cameraRoom({ x: 3, y: 1, z: -2.5 }, { x: 0, y: 0, z: -1 }, 3, true) < 1.5);
  assert.equal(col.cameraRoom({ x: 1.5, y: 0.5, z: -1.9 }, { x: 0, y: 0, z: -1 }, 3), 0.9);
});
