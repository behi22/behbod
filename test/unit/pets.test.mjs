import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { nlerp, rowTime, frameAt, bodyFit, pawFloor, support, postures } from '../../web/src/pure/petpose.js';
import { BUILD, gaitMix } from '../../web/src/pure/petgait.js';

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
    const JESSI = 'belly lean smart dead roll beg howl treat pickup drop invite ready worry stretch wag spin tail nest tilt bark'.split(' ');
    const want = ['stand', 'walk', 'trot', 'run', 'sit', 'lie', 'curl', 'side', 'bow', 'paw', 'eat', 'blink', ...(pet === 'jessi' ? JESSI : ['groom'])];
    assert.deepEqual([...names].sort(), [...want].sort());
    for (const a of doc.animations) {
      assert.deepEqual(a.extras.planted, T[a.name].planted, a.name);
      const gait = BUILD[pet].gaits[a.name];
      // The page plans the paws by the same strides the clips were made with.
      if (gait) assert.deepEqual([a.extras.stride, a.extras.beta, a.extras.lift, a.extras.loop], [...gait.slice(0, 3), true], a.name);
      else assert.ok(typeof a.extras.at === 'string', `${a.name}: no pose it starts from`);
    }
    assert.deepEqual(doc.extras.legs, ['front.L', 'front.R', 'rear.L', 'rear.R']);
    // No back sleep: the curl is how they sleep, and stood up it is not.
    assert.ok(!names.includes('back'));
    assert.deepEqual(doc.materials.map(m => m.name).sort(), [`${pet}_coat`, `${pet}_eye`, pet === 'jessi' ? 'bow' : 'whisker', 'wet'].sort());
    const bytes = readFileSync(new URL(`web/assets/pets/${pet}.glb`, ROOT)).length;
    // Jessi's 21 clips of her own are 110 KB of turns and 240 KB of the file's list of them.
    assert.ok(bytes < (pet === 'jessi' ? 1200 : 900) * 1024, `${bytes} bytes`);
    const tris = doc.meshes.flatMap(m => m.primitives).reduce((n, p) => n + doc.accessors[p.indices].count / 3, 0);
    assert.ok(tris > 10000 && tris < 20000, `${tris} triangles`);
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
      const m = gaitMix(v, BUILD[pet].marks);
      assert.ok(Math.abs(m[0] + m[1] + m[2] - 1) < 1e-9 && m.every(x => x >= 0), `${v}: ${m}`);
    }
  });
}

test('her own speeds walk, trot and run', () => {
  const at = (pet, v) => gaitMix(v, BUILD[pet].marks);
  assert.deepEqual(at('jessi', 0.65), [1, 0, 0]);
  assert.deepEqual(at('jessi', 1.6), [0, 1, 0]);
  assert.deepEqual(at('jessi', 2.6), [0, 0, 1]);
  assert.deepEqual(at('pishi', 0.6), [1, 0, 0]);
  assert.deepEqual(at('pishi', 1.4), [0, 1, 0]);
  assert.deepEqual(at('pishi', 3.0), [0, 0, 1]);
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
