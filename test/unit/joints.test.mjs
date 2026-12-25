import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// Only the attribute's class comes from three, which the page loads by name; here a small one of the same shape.
class Attr { constructor(array, size) { this.array = array; this.itemSize = size; this.count = array.length / size; } getComponent(i, k) { return this.array[i * this.itemSize + k]; } }
const src = readFileSync(fileURLToPath(new URL('../../web/src/joints.js', import.meta.url)), 'utf8').replace(/import \{ Float32BufferAttribute \} from 'three';/, '').replace('export function', 'return function');
const floatJoints = new Function('Float32BufferAttribute', src)(Attr);

// Regression: each of a pet's shaders was built a second time as it was first drawn, five times 75 to 100 ms in the first seconds inside.
test('the joints of every skin become fractions of the same worth, shared as they were, and nothing else is touched', () => {
  const joints = new Attr(new Uint8Array([0, 3, 250, 7, 1, 2, 3, 4]), 4), own = new Attr(new Float32Array(4), 4), place = {};
  const shape = attributes => ({ attributes, setAttribute(k, a) { this.attributes[k] = a; } });
  const a = shape({ position: place, skinIndex: joints }), b = shape({ skinIndex: joints }), c = shape({ skinIndex: own }), d = shape({ position: place });
  const root = { traverse(f) { for (const geometry of [a, b, c, d, undefined]) f({ geometry }); } };
  assert.equal(floatJoints(root), root);
  assert.ok(a.attributes.skinIndex.array instanceof Float32Array);
  assert.deepEqual([...a.attributes.skinIndex.array], [...joints.array]);
  assert.equal(a.attributes.skinIndex, b.attributes.skinIndex, 'one copy on the card');
  assert.equal(c.attributes.skinIndex, own);
  assert.equal(a.attributes.position, place); assert.equal(d.attributes.skinIndex, undefined);
});
