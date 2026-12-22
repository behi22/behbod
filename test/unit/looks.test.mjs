import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LOOKS } from '../../web/src/pure/looks.js';

const at = (look, x, y) => LOOKS[look](x, y, Math.sqrt(1 - x * x - y * y));
const light = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const ball = look => {
  const out = [];
  for (let x = -0.99; x <= 0.99; x += 0.03) for (let y = -0.99; y <= 0.99; y += 0.03) if (x * x + y * y < 0.996) out.push({ x, y, v: at(look, x, y) });
  return out;
};

test('every look is a real colour all over the ball', () => {
  for (const look of Object.keys(LOOKS)) for (const { x, y, v } of ball(look)) assert.ok(v.length === 3 && v.every(c => c >= 0 && c < 1.3), `${look} ${x.toFixed(2)} ${y.toFixed(2)}: ${v}`);
});

test('a white coat reads white from the front and is never grey or tinted', () => {
  const front = at('coat', 0, 0);
  assert.ok(light(front) > 0.82, String(front));
  for (const { v } of ball('coat')) assert.ok(light(v) > 0.3 && Math.max(...v) / Math.min(...v) < 1.12, String(v));
});

test('BH-22 is near black facing you, and his shoulders catch the light', () => {
  assert.ok(light(at('plastic', 0, 0)) < 0.03);
  assert.ok(light(at('plastic', -0.12, 0.66)) > 5 * light(at('plastic', 0, 0)));
  assert.ok(ball('plastic').every(({ v }) => light(v) < 0.25));
});

test('what is wet shows only a small window of light, up on the left', () => {
  const bright = ball('wet').filter(({ v }) => light(v) > 0.4);
  assert.ok(bright.length > 5 && bright.length / ball('wet').length < 0.03, `${bright.length} points`);
  assert.ok(bright.every(({ x, y }) => x < 0 && y > 0.2));
});

test('BH-22\'s two models have every part the house moves, each in a look the page knows, and are light', () => {
  for (const [file, parts, most, faces] of [
    ['bh22', ['body', 'dome', 'eye_L', 'eye_R', 'tip', 'thigh_L', 'thigh_R', 'shin_L', 'shin_R', 'wheel_L', 'wheel_R', 'flap_front', 'flap_back', 'lid'], 450, 18000],
    ['bh22tools', ['vac_head', 'vac_roller', 'vac_arm', 'vac_brush', 'vac_tube', 'hose', 'nozzle'], 180, 6000],
  ]) {
    const b = readFileSync(new URL(`../../web/assets/${file}.glb`, import.meta.url)), doc = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8'));
    const names = doc.nodes.map(n => n.name);
    for (const n of parts) assert.ok(names.includes(n), n);
    for (const m of doc.materials) assert.ok(m.name.slice(3) in LOOKS || ['bh_eye', 'bh_line', 'bh_tip', 'bh_status'].includes(m.name), m.name);
    assert.ok(b.length < most * 1024, `${file}: ${b.length} bytes`);
    const tris = doc.meshes.flatMap(m => m.primitives).reduce((n, p) => n + doc.accessors[p.indices].count / 3, 0);
    assert.ok(tris < faces, `${file}: ${tris} triangles`);
  }
});

test('BH-22\'s legs bend where its model has them: hip, knee and wheel are the same numbers in both', () => {
  const b = readFileSync(new URL('../../web/assets/bh22.glb', import.meta.url)), nodes = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8')).nodes;
  const src = readFileSync(new URL('../../web/src/bh22body.js', import.meta.url), 'utf8'), num = n => +src.match(new RegExp(`\\b${n} = ([\\d.]+)`))[1], list = n => src.match(new RegExp(`\\b${n} = \\[([^\\]]+)\\]`))[1].split(',').map(Number);
  const knee = list('KNEE'), axle = list('AXLE');
  for (const [name, at] of [['thigh_L', [num('HIP'), num('HIP_Y'), 0]], ['shin_L', knee], ['wheel_L', [axle[0] + num('WHEEL_OUT'), axle[1], axle[2]]]]) {
    const t = nodes.find(n => n.name === name).translation;
    at.forEach((v, i) => assert.ok(Math.abs(v - (t[i] || 0)) < 1e-4, `${name}: ${t} in the model, ${at} in the page`));
  }
});
