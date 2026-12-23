import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GAIT_MARKS, gaitMix, nlerp, rowTime, frameAt, bodyFit, pawFloor, support, postures } from '../../web/src/pure/petpose.js';

const ROOT = new URL('../../', import.meta.url);
const glbJson = name => {
  const b = readFileSync(new URL(`web/assets/pets/${name}.glb`, ROOT));
  return JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8'));
};
const table = name => JSON.parse(readFileSync(new URL(`blender/pets/${name}_ground.json`, ROOT), 'utf8'));

// Every frame of every clip, from the table the Blender build writes beside the model: a planted paw's lowest point
// is between 2 mm under the floor and 5 mm over it, and no part of her is more than 2 mm under it.
for (const pet of ['jessi', 'pishi']) {
  test(`${pet}: planted paws are on the floor and nothing goes under it, in every frame of every clip`, () => {
    const T = table(pet), bad = [];
    for (const [clip, { planted, paws, low }] of Object.entries(T)) {
      planted.forEach((bits, f) => {
        paws[f].forEach((mm, l) => { if ((bits >> l) & 1 && (mm < -2 || mm > 5)) bad.push(`${clip}:${f} paw ${l} at ${mm} mm`); });
        if (low[f] < -2) bad.push(`${clip}:${f} lowest ${low[f]} mm`);
      });
    }
    assert.deepEqual(bad, []);
  });

  test(`${pet}: the model carries the clips her behaviours use, each with its planted paws, and is light`, () => {
    const doc = glbJson(pet), T = table(pet);
    const names = doc.animations.map(a => a.name);
    const want = ['stand', 'walk', 'trot', 'run', 'sit', 'lie', 'curl', 'side', 'bow', 'paw', 'eat', 'jump', 'blink', pet === 'jessi' ? 'beg' : 'groom'];
    assert.deepEqual([...names].sort(), [...want].sort());
    for (const a of doc.animations) {
      assert.deepEqual(a.extras.planted, T[a.name].planted, a.name);
      if (['walk', 'trot', 'run'].includes(a.name)) assert.ok(a.extras.stride > 0.1 && a.extras.loop, a.name);
    }
    assert.deepEqual(doc.extras.legs, ['front.L', 'front.R', 'rear.L', 'rear.R']);
    // No back sleep: the curl is how they sleep, and stood up it is not.
    assert.ok(!names.includes('back'));
    assert.deepEqual(doc.materials.map(m => m.name).sort(), [`${pet}_coat`, `${pet}_eye`, pet === 'jessi' ? 'bow' : 'whisker', 'wet', 'mouth'].sort());
    const bytes = readFileSync(new URL(`web/assets/pets/${pet}.glb`, ROOT)).length;
    assert.ok(bytes < 900 * 1024, `${bytes} bytes`);
    // What is drawn, and the light copy that never is (the desk shelf's figure and the taps read it).
    const tris = name => doc.meshes.find(m => m.name === name).primitives.reduce((n, p) => n + doc.accessors[p.indices].count / 3, 0);
    assert.deepEqual(doc.meshes.map(m => m.name).sort(), [pet, `${pet}_figure`]);
    assert.ok(tris(pet) > 10000 && tris(pet) < 20000, `${tris(pet)} triangles`);
    assert.ok(tris(`${pet}_figure`) < 2500, `${tris(`${pet}_figure`)} in the light copy`);
  });

  test(`${pet}: a jaw on her head, a tongue on it, and an inside of the mouth that her light copy does without`, () => {
    const doc = glbJson(pet), parent = n => doc.nodes.find(o => o.children?.includes(doc.nodes.findIndex(c => c.name === n)))?.name;
    assert.deepEqual(['jaw', 'tongue1', 'tongue2', 'mouth'].map(parent), ['head', 'jaw', 'tongue1', 'head']);
    // A cat's mouth has corners that open last (petbody.js), turning where the jaw turns.
    const at = n => { const o = doc.nodes.find(c => c.name === n); return o && [parent(n), o.translation, o.rotation]; };
    assert.deepEqual(at('corners'), pet === 'pishi' ? at('jaw') : undefined);
    const parts = doc.meshes.flatMap(m => m.primitives.map(p => ({ mesh: m.name, material: doc.materials[p.material].name, coloured: 'COLOR_0' in p.attributes })));
    assert.deepEqual(parts.filter(p => p.material === 'mouth' || p.coloured), [{ mesh: pet, material: 'mouth', coloured: true }]);
  });

  test(`${pet}: the page reads every clip from its first key to its last, a frame at a time`, () => {
    const doc = glbJson(pet);
    for (const a of doc.animations) for (const s of a.samplers) {
      const { min: [first], max: [last] } = doc.accessors[s.input], frames = a.extras.planted.length, at = k => rowTime(k, [first, last], 30);
      assert.equal(at(0), first, a.name); assert.ok(at(0) < at(1), `${a.name}: a frozen frame`);
      if (a.extras.loop && frames > 1) assert.ok(Math.abs(at(frames) - last) < 1e-6 && at(frames) - at(frames - 1) > 0.033, `${a.name}: does not close`);
    }
  });

  test(`${pet}: walking, the gaits share out by speed and always add up to one`, () => {
    for (let v = 0; v <= 3.2; v += 0.05) {
      const m = gaitMix(v, GAIT_MARKS[pet]);
      assert.ok(Math.abs(m[0] + m[1] + m[2] - 1) < 1e-9 && m.every(x => x >= 0), `${v}: ${m}`);
    }
  });
}

test('her own speeds walk, trot and run', () => {
  assert.deepEqual(gaitMix(0.85, GAIT_MARKS.jessi), [1, 0, 0]);
  assert.deepEqual(gaitMix(1.6, GAIT_MARKS.jessi), [0, 1, 0]);
  assert.deepEqual(gaitMix(2.6, GAIT_MARKS.jessi), [0, 0, 1]);
  assert.deepEqual(gaitMix(0.35, GAIT_MARKS.pishi), [1, 0, 0]);
  assert.deepEqual(gaitMix(1.4, GAIT_MARKS.pishi), [0, 1, 0]);
  assert.deepEqual(gaitMix(3.0, GAIT_MARKS.pishi), [0, 0, 1]);
});

test('turns mix the shorter way round and stay unit length', () => {
  const a = [0, 0, 0, 1], b = [0, 0, -Math.sin(0.5), -Math.cos(0.5)], out = [0, 0, 0, 0];
  nlerp(out, 0, a, 0, b, 0, 0.5);
  assert.ok(Math.abs(Math.hypot(...out) - 1) < 1e-12);
  // b is a's neighbour written with the other sign: halfway is a quarter turn, not three quarters.
  assert.ok(out[3] > 0.9 && out[2] > 0, String(out));
});

test('a loop wraps to its first frame again; a one-off holds its last', () => {
  assert.deepEqual(frameAt(1.0, 30, 30, true), [0, 1, 0]);
  assert.deepEqual(frameAt(29.5 / 30, 30, 30, true).slice(0, 2), [29, 30]);
  assert.deepEqual(frameAt(5, 31, 30, false), [30, 30, 0]);
  assert.deepEqual(frameAt(-1, 31, 30, false), [0, 1, 0]);
});

test('on a floor rising ahead the body tips nose up and rises to its paws; on the flat it stays', () => {
  const flat = bodyFit([0.12, 0.12, -0.12, -0.12], [0, 0, 0, 0], 4);
  assert.equal(flat.pitch, 0); assert.equal(flat.lift, 0);
  const up = bodyFit([0.12, 0.12, -0.12, -0.12], [0.05, 0.05, 0, 0], 4);
  assert.ok(Math.abs(up.pitch - Math.atan(0.05 / 0.24)) < 1e-9 && Math.abs(up.lift - 0.025) < 1e-9, JSON.stringify(up));
  const steep = bodyFit([0.12, 0.12, -0.12, -0.12], [0.3, 0.3, 0, 0], 4);
  assert.equal(steep.pitch, 0.6);
});

test('a paw over an edge stays at her own floor; a small step it reaches', () => {
  assert.equal(pawFloor(0.03, 0), 0.03);
  assert.equal(pawFloor(-0.02, 0), -0.02);
  assert.equal(pawFloor(-0.4, 0), 0);
  assert.equal(pawFloor(0.18, 0), 0);
});

test('the skin\'s support points are its furthest in each direction: a cube\'s eight corners, never what is inside', () => {
  const pts = [0, 0, 0, 0.5, 0.2, 0.1];
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) pts.push(x, y, z);
  assert.deepEqual(support(new Float32Array(pts)).sort((a, b) => a - b), [2, 3, 4, 5, 6, 7, 8, 9]);
  assert.deepEqual(support(new Float32Array(0)), []);
});

test('what she is doing picks her clips: a sit with a treat eats, sleep lies down and then curls, no back sleep', () => {
  const pose = { bow: 0, paw: 0, roll: 0, beg: 0, groom: 0, lean: 0, blink: 0, up: 0 };
  assert.deepEqual(postures({ pose, state: 'sit', sitK: 1, sleepK: 0 }, 'pishi'), ['sit', 1]);
  assert.deepEqual(postures({ pose: { ...pose, bow: 0.55 }, state: 'treat', sitK: 1, sleepK: 0 }, 'pishi'), ['sit', 1, 'eat', 1]);
  assert.deepEqual(postures({ pose, state: 'nap', sitK: 0, sleepK: 0.25 }, 'jessi'), ['lie', 0.5]);
  assert.deepEqual(postures({ pose, state: 'nap', sitK: 0, sleepK: 1 }, 'jessi'), ['lie', 1, 'curl', 1]);
  assert.deepEqual(postures({ pose: { ...pose, beg: 1, groom: 1 }, state: 'beg', sitK: 1, sleepK: 0 }, 'jessi'), ['sit', 1, 'beg', 1]);
  assert.deepEqual(postures({ pose: { ...pose, beg: 1, groom: 1 }, state: 'sit', sitK: 1, sleepK: 0 }, 'pishi'), ['sit', 1, 'groom', 1]);
  assert.deepEqual(postures({ pose: { ...pose, roll: 1 }, state: 'petted', sitK: 1, sleepK: 0 }, 'jessi'), ['sit', 1, 'side', 1]);
});
