import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const WORLD = JSON.parse(readFileSync(new URL('../../web/assets/world.json', import.meta.url), 'utf8'));
// A zone's meshes as the page gets them, in Blender axes (x east, y north, z up), each triangle with its mesh's name.
function triangles(zone) {
  const b = readFileSync(new URL(`../../web/assets/zones/${zone}.glb`, import.meta.url));
  const len = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + len).toString()), bin = 20 + len + 8;
  const read = a => {
    const A = j.accessors[a], v = j.bufferViews[A.bufferView], T = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array }[A.componentType];
    const at = bin + (v.byteOffset || 0) + (A.byteOffset || 0), n = A.count * (A.type === 'VEC3' ? 3 : 1);
    return new T(b.buffer.slice(b.byteOffset + at, b.byteOffset + at + n * T.BYTES_PER_ELEMENT));
  };
  const out = [];
  for (const n of j.nodes.filter(n => n.mesh !== undefined)) {
    assert.ok(!n.rotation && !n.scale, `${zone} ${n.name} is only moved, never turned or scaled`);
    const [tx, ty, tz] = n.translation || [0, 0, 0];
    for (const pr of j.meshes[n.mesh].primitives) {
      const pos = read(pr.attributes.POSITION), idx = read(pr.indices);
      const at = i => [pos[3 * i] + tx, -(pos[3 * i + 2] + tz), pos[3 * i + 1] + ty];
      for (let k = 0; k < idx.length; k += 3) out.push({ name: n.name, p: [at(idx[k]), at(idx[k + 1]), at(idx[k + 2])] });
    }
  }
  return out;
}
const sub = (a, c) => a.map((v, i) => v - c[i]), dot = (a, c) => a[0] * c[0] + a[1] * c[1] + a[2] * c[2];
const cross = (a, c) => [a[1] * c[2] - a[2] * c[1], a[2] * c[0] - a[0] * c[2], a[0] * c[1] - a[1] * c[0]];
const area = poly => poly.reduce((s, a, k) => { const c = poly[(k + 1) % poly.length]; return s + a[0] * c[1] - a[1] * c[0]; }, 0) / 2;
function clip(poly, by) {
  for (let i = 0; i < by.length && poly.length; i++) {
    const a = by[i], c = by[(i + 1) % by.length], side = p => (c[0] - a[0]) * (p[1] - a[1]) - (c[1] - a[1]) * (p[0] - a[0]), was = poly;
    poly = [];
    was.forEach((P, k) => {
      const Q = was[(k + 1) % was.length], sp = side(P), sq = side(Q);
      if (sp >= 0) poly.push(P);
      if ((sp >= 0) !== (sq >= 0)) { const u = sp / (sp - sq); poly.push([P[0] + (Q[0] - P[0]) * u, P[1] + (Q[1] - P[1]) * u]); }
    });
  }
  return poly;
}
// Pairs of triangles in one plane, facing the same way, that cover each other: the graphics card draws them in turn
// pixel by pixel (a flickering stripe), and the bake shades each as hidden under the other (black). A patch that a face
// turned the other way presses on all over (an end held against an arm) is out of sight and left out. Returns the area
// they share, by mesh pair, in square metres.
function lyingOnEachOther(tris) {
  const shared = new Map(), flat = [];
  for (const t of tris) {
    const n = cross(sub(t.p[1], t.p[0]), sub(t.p[2], t.p[0])), L = Math.hypot(...n);
    if (L > 1e-9) flat.push({ ...t, n: n.map(v => v / L), d: dot(n, t.p[0]) / L });
  }
  flat.sort((a, c) => a.d - c.d);
  for (let i = 0; i < flat.length; i++) {
    const A = flat[i], ax = A.n.map(Math.abs).indexOf(Math.max(...A.n.map(Math.abs))), keep = [0, 1, 2].filter(q => q !== ax);
    const on = t => { const p = t.p.map(v => keep.map(q => v[q])); return area(p) < 0 ? p.reverse() : p; };
    for (let k = i + 1; k < flat.length && flat[k].d - A.d < 2e-4; k++) {
      const B = flat[k];
      if (dot(A.n, B.n) < 0.99995) continue;
      const P = clip(on(A), on(B)), a = Math.abs(area(P));
      if (a <= 1e-6) continue;
      const pressed = flat.filter(C => Math.abs(C.d + A.d) < 2e-4 && dot(C.n, A.n) < -0.99995).reduce((s, C) => s + Math.abs(area(clip(P, on(C)))), 0);
      if (pressed < a - 1e-7) { const key = [A.name, B.name].sort().join(' and '); shared.set(key, (shared.get(key) || 0) + a - pressed); }
    }
  }
  return shared;
}

test('the sofa and the armchairs have no two faces lying on each other, so their backs never flash black', () => {
  const boxes = WORLD.colliders.filter(c => /^(couch_e(_arm\d)?|armchair\d)$/.test(c.name));
  assert.equal(boxes.length, 5);
  const inside = p => boxes.some(c => p[0] >= c.min[0] - 0.01 && p[0] <= c.max[0] + 0.01 && p[1] >= c.min[1] - 0.01 && p[1] <= c.max[1] + 0.01 && p[2] > -0.45 && p[2] < 0.4);
  // Their undersides (the base's and the arms' bottoms, 12 cm over the floor) face the floor, where no eye goes.
  const up = t => { const n = cross(sub(t.p[1], t.p[0]), sub(t.p[2], t.p[0])); return n[2] / Math.hypot(...n) > -0.9; };
  const seen = triangles('lounge_soft').filter(t => t.p.every(inside) && up(t));
  assert.ok(seen.length > 15000, `${seen.length} triangles on the three`);
  const shared = lyingOnEachOther(seen);
  assert.equal(shared.size, 0, [...shared].map(([k, a]) => `${k}: ${(a * 1e4).toFixed(1)} cm2`).join('; '));
});

test('the three warm strips on the pit\'s steps sit alike, each 2 mm in front of its riser and 2 cm under its step, none in the floor', () => {
  const tris = triangles('shell'), names = ['pit_edge_led', 'pit_step0_led', 'pit_step1_led'];
  const fits = names.map(name => {
    const p = tris.filter(t => t.name === name).flatMap(t => t.p), hi = [0, 1, 2].map(i => Math.max(...p.map(v => v[i]))), lo = [0, 1, 2].map(i => Math.min(...p.map(v => v[i])));
    assert.ok(p.length, name);
    // The step it lights: the floor just over it whose edge it runs along.
    const step = WORLD.floors.find(f => f.z > hi[2] && f.z < hi[2] + 0.03 && Math.abs(f.min[0] - hi[0]) < 0.03 && f.min[1] <= lo[1] && f.max[1] >= hi[1]);
    assert.ok(step, `${name}: no step over it`);
    return { name, gap: step.min[0] - hi[0], under: step.z - hi[2], deep: hi[0] - lo[0] };
  });
  for (const f of fits) {
    assert.ok(Math.abs(f.gap - 0.002) < 5e-4, `${f.name}: ${(f.gap * 1000).toFixed(1)} mm in front of its riser`);
    assert.ok(Math.abs(f.under - 0.015) < 5e-4 && Math.abs(f.deep - 0.012) < 5e-4, `${f.name}: ${(f.under * 1000).toFixed(1)} mm under its step, ${(f.deep * 1000).toFixed(1)} mm deep`);
  }
  const shared = [...lyingOnEachOther(tris.filter(t => names.includes(t.name) || t.name === 'shell_baked'))].filter(([k]) => names.some(n => k.includes(n)));
  assert.equal(shared.length, 0, shared.map(([k, a]) => `${k}: ${(a * 1e4).toFixed(1)} cm2`).join('; '));
});

test('the warm pool under the arc lamp is a light only the shell bakes with: every other zone bakes without it', () => {
  const ROOT = fileURLToPath(new URL('../../', import.meta.url)), read = f => readFileSync(ROOT + f, 'utf8').replaceAll('\r\n', '\n');
  assert.match(read('blender/zones/lounge.py'), /^\s+spot\('L_lounge_pool', [\d.]+, \(LX, LY - [\d.]+, z \+ [\d.]+\), .*, zone='shell'\)$/m);
  const bake = read('blender/lib/bake.py'), body = bake.slice(bake.indexOf('\ndef bake('), bake.indexOf('\ndef ', bake.indexOf('\ndef bake(') + 1));
  const at = ['shut_lights(', 'hide_render = True', 'bpy.ops.object.bake(', 'hide_render = False'].map(k => body.indexOf(k));
  assert.ok(at.every((v, i) => v > 0 && (i === 0 || v > at[i - 1])), `bake(): the zone's lights shut, the bake, then back on (${at})`);
  // bake.py's own shut_lights, run on stand-in lights for every zone of the house.
  const py = `import ast, json, sys
tree = ast.parse(open(sys.argv[1], encoding='utf-8').read())
ns = {}
exec(compile(ast.Module([n for n in tree.body if isinstance(n, ast.FunctionDef) and n.name == 'shut_lights'], []), 'bake.py', 'exec'), ns)
lights = [{'name': 'L_lounge_pool', 'zone': 'shell'}, {'name': 'L_lounge_lamp'}]
print(json.dumps({z: [o['name'] for o in ns['shut_lights'](lights, z)] for z in json.loads(sys.argv[2])}))`;
  const zones = WORLD.zones.map(z => z.id), r = spawnSync(process.env.PYTHON || 'python', ['-c', py, ROOT + 'blender/lib/bake.py', JSON.stringify(zones)], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const off = JSON.parse(r.stdout);
  assert.ok(zones.includes('shell') && zones.length > 5, zones.join());
  for (const z of zones) assert.deepEqual(off[z], z === 'shell' ? [] : ['L_lounge_pool'], z);
});
