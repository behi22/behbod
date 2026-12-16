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
// Same-facing faces sharing a plane flicker and bake black; a patch pressed all over by an opposite face is out of sight.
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

test('the club chairs in the video corner have no two faces lying on each other, so their arms never show a black patch', () => {
  const boxes = WORLD.colliders.filter(c => /^lounge_chair\d$/.test(c.name));
  assert.equal(boxes.length, 2);
  const inside = p => boxes.some(c => p[0] >= c.min[0] - 0.02 && p[0] <= c.max[0] + 0.02 && p[1] >= c.min[1] - 0.02 && p[1] <= c.max[1] + 0.02 && p[2] > 0 && p[2] < 1);
  // The gallery is one baked mesh, so each triangle is named by where it sits.
  const at = t => [0, 1, 2].map(i => ((t.p[0][i] + t.p[1][i] + t.p[2][i]) / 3).toFixed(2)).join(' ');
  const seen = triangles('gallery').filter(t => t.p.every(inside)).map(t => ({ ...t, name: at(t) }));
  assert.ok(seen.length > 4000, `${seen.length} triangles on the two`);
  const shared = [...lyingOnEachOther(seen)].sort((a, c) => c[1] - a[1]);
  assert.equal(shared.length, 0, `${(shared.reduce((s, [, a]) => s + a, 0) * 1e4).toFixed(1)} cm2: ` + shared.slice(0, 4).map(([k, a]) => `${k}: ${(a * 1e4).toFixed(1)} cm2`).join('; '));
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

test('the cat tree has no two faces lying on each other, so its den\'s edges never show a black line', () => {
  const c = WORLD.colliders.find(c => c.name === 'cat_tree');
  const inside = p => p[0] >= c.min[0] && p[0] <= c.max[0] && p[1] >= c.min[1] && p[1] <= c.max[1] && p[2] > -0.01 && p[2] <= c.max[2];
  const tris = triangles('lounge').filter(t => t.p.every(inside));
  assert.ok(tris.length > 1000, `${tris.length} triangles on the cat tree`);
  const shared = lyingOnEachOther(tris);
  const total = [...shared.values()].reduce((s, a) => s + a, 0);
  assert.equal(shared.size, 0, `${(total * 1e4).toFixed(1)} cm2 shared`);
});

test('the cat tree\'s den is closed: a ray at its front stops on the door board unless it goes through the round door, and one at a side or the back stops on that board', () => {
  // The den as lounge_props.py builds it: x, y, z ranges, its boards' thickness, the door hole's centre (y, z) and radius.
  const X = [0.32, 0.92], Y = [13.95, 14.27], Z = [0.035, 0.4], T = 0.018, DOOR = [14.11, 0.2075, 0.1];
  const near = p => p[0] > X[0] - 0.05 && p[0] < X[1] + 0.05 && p[1] > Y[0] - 0.05 && p[1] < Y[1] + 0.05 && p[2] > Z[0] - 0.05 && p[2] < Z[1] + 0.05;
  const tris = triangles('lounge').filter(t => t.p.every(near));
  // Where a ray along axis ax first meets the den, coming from the + side (s = -1) or the - side (s = 1), at (u, v) on the other two axes.
  const firstHit = ax => {
    const [i, j] = [0, 1, 2].filter(q => q !== ax), cell = new Map(), C = 0.005, key = (a, b) => a * 100000 + b;
    for (const t of tris) {
      const us = t.p.map(p => p[i]), vs = t.p.map(p => p[j]);
      for (let a = Math.floor(Math.min(...us) / C); a <= Math.floor(Math.max(...us) / C); a++) {
        for (let b = Math.floor(Math.min(...vs) / C); b <= Math.floor(Math.max(...vs) / C); b++) {
          if (!cell.has(key(a, b))) cell.set(key(a, b), []);
          cell.get(key(a, b)).push(t);
        }
      }
    }
    return (s, u, v) => {
      let best = s < 0 ? -Infinity : Infinity;
      for (const { p: [P, Q, R] } of cell.get(key(Math.floor(u / C), Math.floor(v / C))) || []) {
        const d = (Q[i] - P[i]) * (R[j] - P[j]) - (R[i] - P[i]) * (Q[j] - P[j]);
        if (Math.abs(d) < 1e-14) continue;
        const l1 = ((u - P[i]) * (R[j] - P[j]) - (R[i] - P[i]) * (v - P[j])) / d, l2 = ((Q[i] - P[i]) * (v - P[j]) - (u - P[i]) * (Q[j] - P[j])) / d;
        if (l1 < -1e-9 || l2 < -1e-9 || l1 + l2 > 1 + 1e-9) continue;
        const at = P[ax] + l1 * (Q[ax] - P[ax]) + l2 * (R[ax] - P[ax]);
        best = s < 0 ? Math.max(best, at) : Math.min(best, at);
      }
      return best;
    };
  };
  // Every square millimetre of a face; rays skimming along a bevelled edge or seam that runs with them are left out.
  const grid = (a, b, f) => { for (let u = a[0] + 0.00037; u < a[1]; u += 0.001) for (let v = b[0] + 0.00037; v < b[1]; v += 0.001) f(u, v); };
  const alongX = firstHit(0), alongY = firstHit(1), open = { front: 0, back: 0, left: 0, right: 0 };
  grid(Y, Z, (y, z) => {
    if (Math.min(y - Y[0], Y[1] - y) < 0.004) return;
    if (Math.hypot(y - DOOR[0], z - DOOR[1]) > DOOR[2] + 0.001 && alongX(-1, y, z) < X[1] - T - 0.0005) open.front++;
    if (alongX(1, y, z) > X[0] + T + 0.0005) open.back++;
  });
  grid(X, Z, (x, z) => {
    if (Math.min(x - X[0], X[1] - x) < 0.004) return;
    if (alongY(1, x, z) > Y[0] + T + 0.0005) open.left++;
    if (alongY(-1, x, z) < Y[1] - T - 0.0005) open.right++;
  });
  assert.deepEqual(open, { front: 0, back: 0, left: 0, right: 0 }, `square millimetres open: ${JSON.stringify(open)}`);
});

test('the warm pool under the arc lamp is a light only the shell bakes with, and every bake lets go of its light map', () => {
  const ROOT = fileURLToPath(new URL('../../', import.meta.url)), read = f => readFileSync(ROOT + f, 'utf8').replaceAll('\r\n', '\n');
  assert.match(read('blender/zones/lounge.py'), /^\s+spot\('L_lounge_pool', [\d.]+, \(LX, LY - [\d.]+, z \+ [\d.]+\), .*, zone='shell'\)$/m);
  // bake.py's own bake() on stand-ins for Blender, for every zone of the house.
  const py = `import ast, json, os, sys, types
S = types.SimpleNamespace
class Nodes(dict):
    active = None
    def new(self, kind):
        self['bake_target'] = S(image=None)
        return self['bake_target']
class Obj(S):
    def get(self, k, d=None):
        return getattr(self, k, d)
    def select_set(self, v):
        pass
def run(zid):
    baked = Obj(name=zid + '_baked', type='MESH', hide_render=False, data=S(polygons=[]), material_slots=[S(material=S(node_tree=S(nodes=Nodes()))) for _ in range(2)])
    lights = [Obj(name='L_lounge_pool', type='LIGHT', hide_render=False, material_slots=[], zone='shell'), Obj(name='L_lounge_lamp', type='LIGHT', hide_render=False, material_slots=[])]
    seen = []
    bpy = S(context=S(scene=S(cycles=S(samples=0, use_denoising=True, sample_clamp_indirect=0.0), objects=[baked] + lights), view_layer=S(objects=S(active=None))),
            data=S(images=S(new=lambda *a, **k: S(save=lambda: None), remove=lambda im: None)),
            ops=S(object=S(select_all=lambda **k: None, bake=lambda **k: seen.extend(o.name for o in lights if o.hide_render))))
    ns = {'bpy': bpy, 'os': os, 'GROUPS': {zid: {'object': baked}}}
    exec(compile(ast.Module([n for n in tree.body if isinstance(n, ast.FunctionDef) and n.name in ('shut_lights', 'bake')], []), 'bake.py', 'exec'), ns)
    ns['bake'](zid, 64, 1, '.')
    return {'off': seen, 'still_off': [o.name for o in lights if o.hide_render], 'maps_held': sum(s.material.node_tree.nodes['bake_target'].image is not None for s in baked.material_slots)}
tree = ast.parse(open(sys.argv[1], encoding='utf-8').read())
print(json.dumps({z: run(z) for z in json.loads(sys.argv[2])}))`;
  const zones = WORLD.zones.map(z => z.id), r = spawnSync(process.env.PYTHON || 'python', ['-c', py, ROOT + 'blender/lib/bake.py', JSON.stringify(zones)], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const got = JSON.parse(r.stdout.trim().split('\n').pop());
  assert.ok(zones.includes('shell') && zones.length > 5, zones.join());
  for (const z of zones) assert.deepEqual(got[z], { off: z === 'shell' ? [] : ['L_lounge_pool'], still_off: [], maps_held: 0 }, z);
});
