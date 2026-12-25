import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MAPS, makeMap, SHELL, BOARD } from '../../web/src/pure/finish.js';

const mean = a => a.reduce((s, v) => s + v, 0) / a.length;
// How much a map changes from one column to the next inside it, and across its edge into the next copy.
function edges(m) {
  const { w, h, data } = m, at = (i, j) => data[j * w + i];
  const inCol = [], wrapCol = [], inRow = [], wrapRow = [];
  for (let j = 0; j < h; j++) { for (let i = 0; i < w - 1; i++) inCol.push(Math.abs(at(i, j) - at(i + 1, j))); wrapCol.push(Math.abs(at(w - 1, j) - at(0, j))); }
  for (let i = 0; i < w; i++) { for (let j = 0; j < h - 1; j++) inRow.push(Math.abs(at(i, j) - at(i, j + 1))); wrapRow.push(Math.abs(at(i, h - 1) - at(i, 0))); }
  return { inCol: mean(inCol), wrapCol: mean(wrapCol), inRow: mean(inRow), wrapRow: mean(wrapRow) };
}

for (const name of Object.keys(MAPS)) {
  test(`${name}: no line where one copy of the map meets the next`, () => {
    const e = edges(makeMap(name, 0.5));
    // Tight enough that a step of 2 on a smooth map fails (the plaster's sweep once broke every 2 m and read as a line).
    assert.ok(e.wrapCol <= e.inCol * 1.6 + 0.5, `across its sides: ${e.wrapCol.toFixed(2)} at the edge, ${e.inCol.toFixed(2)} inside`);
    assert.ok(e.wrapRow <= e.inRow * 1.6 + 0.5, `across its top and bottom: ${e.wrapRow.toFixed(2)} at the edge, ${e.inRow.toFixed(2)} inside`);
  });
}

test('the maps keep the baked light about as bright as it was (the slats darker in their gaps, on purpose)', () => {
  for (const name of ['oak', 'plaster', 'brick', 'walnut']) {
    const m = mean([...makeMap(name, 0.25).data]) / 128;
    assert.ok(m > 0.85 && m < 1.15, `${name}: ${m.toFixed(3)}`);
  }
  const s = mean([...makeMap('slats', 0.25).data]) / 128;
  assert.ok(s > 0.7 && s < 0.9, `slats: ${s.toFixed(3)}`);
});

test('a map is the size asked for, a phone taking half', () => {
  const full = makeMap('walnut'), half = makeMap('walnut', 0.5);
  assert.deepEqual([full.w, full.h, half.w, half.h], [1024, 256, 512, 128]);
  assert.equal(full.data.length, 1024 * 256);
});

test("the shell's measures match the Blender build that made it", () => {
  const read = f => readFileSync(new URL(`../../blender/zones/${f}`, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
  const layout = read('layout.py'), shell = read('shell.py');
  const nums = re => re.exec(layout)?.slice(1).map(Number);
  assert.deepEqual(nums(/^W, D, H = ([\d.]+), ([\d.]+), ([\d.]+)/m), [SHELL.W, SHELL.D, SHELL.H]);
  assert.equal(nums(/^PIT_Z, DAIS_Z, STUDIO_Z, MEZZ_Z = [-\d.]+, [\d.]+, [\d.]+, ([\d.]+)/m)[0], SHELL.MEZZ_Z);
  assert.equal(nums(/^MEZZ_UNDER = ([\d.]+)/m)[0], SHELL.MEZZ_UNDER);
  assert.equal(nums(/^ENTRY_WALL_X, ENTRY_WALL_Y1 = ([\d.]+)/m)[0], SHELL.ENTRY_WALL_X);
  assert.equal(nums(/^PARTITION_X = ([\d.]+)/m)[0], SHELL.PARTITION_X);
  assert.deepEqual(/for i, y in enumerate\(\(([\d., ]+)\)\):\n\s+box\(f'beam\{i\}'/.exec(shell)[1].split(',').map(Number), SHELL.BEAMS);
  const beam = /box\(f'beam\{i\}', \(W, ([\d.]+), ([\d.]+)\)/.exec(shell).slice(1).map(Number);
  assert.deepEqual([beam[0] / 2, beam[1]], [SHELL.BEAM_HALF, SHELL.BEAM_DEPTH]);
  assert.deepEqual(nums(/^PIT = \(([\d.]+), ([\d.]+), ([\d.]+), ([\d.]+)\)/m), SHELL.PIT);
  assert.equal(nums(/^PIT_Z, DAIS_Z, STUDIO_Z, MEZZ_Z = ([-\d.]+)/m)[0], SHELL.PIT_Z);
  assert.equal(Number(/^PLATE = ([\d.]+)/m.exec(shell)[1]), SHELL.PLATE);
  for (const at of SHELL.PIT) assert.ok(Math.abs(at / BOARD.W - Math.round(at / BOARD.W)) < 1e-9, `a whole board in the lounge's corner at ${at}`);
});
