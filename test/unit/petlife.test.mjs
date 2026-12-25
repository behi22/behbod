import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { makeCollision } from '../../web/src/pure/collide.js';
import { makeNav } from '../../web/src/pure/nav.js';
import { makeRoom } from '../../web/src/pure/petclear.js';

// The house's residents with nothing drawn: only places are real, all else from three.js takes anything and does nothing.
const nothing = `
export class Vector3 {
  constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
  set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
  setX(x) { this.x = x; return this; } setY(y) { this.y = y; return this; } setZ(z) { this.z = z; return this; }
  copy(v) { return this.set(v.x, v.y, v.z); } clone() { return new Vector3(this.x, this.y, this.z); }
  add(v) { return this.addScaledVector(v, 1); } sub(v) { return this.addScaledVector(v, -1); }
  addVectors(a, b) { return this.copy(a).add(b); } subVectors(a, b) { return this.copy(a).sub(b); }
  addScaledVector(v, k) { return this.set(this.x + v.x * k, this.y + v.y * k, this.z + v.z * k); }
  multiplyScalar(k) { return this.set(this.x * k, this.y * k, this.z * k); }
  lerp(v, k) { return this.lerpVectors(this, v, k); }
  lerpVectors(a, b, k) { return this.set(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k, a.z + (b.z - a.z) * k); }
  dot(v) { return this.x * v.x + this.y * v.y + this.z * v.z; } lengthSq() { return this.dot(this); } length() { return Math.hypot(this.x, this.y, this.z); }
  normalize() { return this.multiplyScalar(1 / (this.length() || 1)); } distanceTo(v) { return Math.hypot(this.x - v.x, this.y - v.y, this.z - v.z); }
  applyAxisAngle() { return this; } applyQuaternion() { return this; } applyMatrix4() { return this; } setFromMatrixPosition() { return this; }
  toArray() { return [this.x, this.y, this.z]; } fromArray(a) { return this.set(...a); }
}
export const any = () => { const own = {}; return new Proxy(function () {}, {
  get: (o, k) => (k in own ? own[k] : k === Symbol.toPrimitive ? () => 0 : k === Symbol.iterator ? function* () {} : k === 'then' ? undefined : (own[k] = k === 'position' ? new Vector3() : k === 'children' ? [] : any())),
  set: (o, k, v) => { own[k] = v; return true; }, apply: () => any(), construct: () => any(),
}); };
`;
const src = new URL('../../web/src/', import.meta.url), names = new Set();
for (const f of readdirSync(src, { recursive: true }).filter(f => f.endsWith('.js'))) {
  const code = readFileSync(new URL(f.replaceAll('\\', '/'), src), 'utf8');
  for (const [, n] of code.matchAll(/THREE\.([A-Za-z]\w*)/g)) names.add(n);
  for (const [, all] of code.matchAll(/import \{([^}]*)\} from '(?:three|postprocessing)/g)) for (const n of all.split(',')) names.add(n.trim().split(' ')[0]);
}
names.delete('Vector3');
registerHooks({
  resolve: (s, c, next) => (/^(three|postprocessing)/.test(s) ? { url: 'nothing:', format: 'module', shortCircuit: true } : next(s, c)),
  load: (url, c, next) => (url === 'nothing:' ? { format: 'module', shortCircuit: true, source: nothing + [...names].map(n => `export const ${n} = any();`).join('\n') } : next(url, c)),
});
const { any, Vector3 } = await import('three');
Object.assign(globalThis, { document: { createElement: any, createElementNS: any, addEventListener() {}, querySelector: () => null, hidden: false }, addEventListener() {}, self: globalThis, window: globalThis, fetch: () => new Promise(() => {}), requestIdleCallback() {} });
const { makeCreatures } = await import('../../web/src/creatures.js'), meta = JSON.parse(readFileSync(new URL('../../web/assets/world.json', import.meta.url)));
const opens = n => n === 'slider_slide' || n === 'secret_door';

// Half an hour of their own life while I stand about, from a fixed seed: every moment where they are is looked at.
async function life(fps, seed, me, look, minutes = 30, way = null) {
  const col = makeCollision(meta), nav = makeNav(meta, { off: n => n === 'slider_slide' }), quiet = new Proxy({}, { get: () => () => {} }), random = Math.random;
  Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  try {
    const player = new Vector3(me[0], me[2], -me[1]), ctx = { player, mode: 'walk', facing: 0, free: true, room: [player], going: new Vector3(), head: player.clone().setY(me[2] + 1.35) };
    const C = makeCreatures(any(), meta, { findPath: way || ((a, b, o) => Promise.resolve(nav.path(a, b, o))), clear: (a, b) => nav.clear(a, b), groundAt: col.groundAt, sound: quiet, fx: quiet, house: {}, onEvent() {}, toast() {} });
    C.hour = 12; C.pishi.here = C.jessi.here = C.bh22.here = true;
    for (let i = 0; i < minutes * 60 * fps; i++) { C.tick(1 / fps, 100 + i / fps, ctx); await null; await null; await null; look(C, i / fps, col, ctx); }
  } finally { Math.random = random; }
}

for (const fps of [20, 144]) test(`half an hour of Pishi's own life at ${fps} frames a second: always on a floor or where she sits, never stuck, never in a thing`, async () => {
  const room = makeRoom(meta.colliders, opens), last = new Vector3(), states = new Set(), faults = [];
  let still = 0, off = 0, there = 0, was = '';
  await life(fps, 7, [6, 9, 0], ({ pishi: a }, t, col) => {
    const fault = what => { if (faults.length < 5) faults.push(`${what} at ${t.toFixed(0)} s: ${a.state} ${[a.pos.x, -a.pos.z, a.pos.y].map(v => v.toFixed(2))}`); };
    const moved = a.pos.distanceTo(last), floor = a.onFloor && !a.hop;
    last.copy(a.pos); states.add(a.state);
    if (!Number.isFinite(a.pos.x + a.pos.y + a.pos.z + a.facing)) fault('nowhere');
    if (t && !a.hop && moved > 4 / fps + 0.02) fault(`${moved.toFixed(2)} m in one go`);
    // On stairs her middle is between two treads, and along an edge it may be a little over it.
    off = floor && [[0, 0], [0.08, 0], [-0.08, 0], [0, 0.08], [0, -0.08]].every(([x, z]) => Math.abs(col.groundAt(a.pos.x + x, a.pos.z + z, a.pos.y + 0.05) - a.pos.y) > 0.11) ? off + 1 / fps : 0;
    if (off > 0.2) fault('off the floor');
    if (floor && !room(a.pos.x, a.pos.z, a.pos.y, 0.03)) fault('in a thing');
    still = (a.route.length || a.pending) && moved < 0.02 / fps ? still + 1 / fps : 0;
    if (still > 6) fault('stuck');
    there = a.state === was ? there + 1 / fps : 0; was = a.state;
    if (there > 200) fault('for ever');
  });
  assert.deepEqual(faults, []);
  assert.ok(states.size > 8, [...states].join());
});

// I walk straight at her: she steps out of my way, but not when it is her I am coming to.
for (const visits of [undefined, 'pishi']) test(visits ? 'she waits for me when I come to pet her' : 'she makes way for me when I only walk by', async () => {
  let from = null, moved = 0;
  await life(60, 7, [10, 5.2, 0], ({ pishi: a }, t, col, ctx) => {
    if (!from) { a.epoch++; Object.assign(a, { state: 'sit', timer: 99, hop: null, onFloor: true, route: [], facing: 0, rest: 'sit' }); a.pos.set(10, 0, -8); from = a.pos.clone(); }
    ctx.visits = visits;
    if (t > 1.5) ctx.player.z = Math.max(-7.4, ctx.player.z - 2.2 / 60);
    moved = Math.max(moved, a.pos.distanceTo(from));
  }, 0.07);
  assert.ok(visits ? moved < 0.02 : moved > 0.2, `${moved.toFixed(2)} m`);
});

test('she runs from Jessi straight up the cat tree, without standing about at its foot', async () => {
  let on = false, stands = 0, up = false;
  await life(60, 7, [6, 9, 0], ({ pishi: a, start }) => {
    if (!on) { Object.assign(a, { hop: null, onFloor: true, route: [] }); a.pos.set(2.2, 0, -11.8); on = start('hiss'); }
    if (a.m.jump) up = true; else if (a.hop && !up) stands += 1 / 60;
  }, 0.15);
  assert.ok(up && stands > 0 && stands < 0.6, `${stands.toFixed(2)} s`);
});

test('with no way anywhere her zoomies end by themselves, and do not hold the page up', async () => {
  let asked = 0, wild = false, state = '';
  await life(60, 7, [6, 9, 0], ({ pishi: a, start }, t) => {
    if (!wild) { Object.assign(a, { hop: null, onFloor: true, route: [] }); a.pos.set(10, 0, -8); wild = start('zoomies'); }
    state = a.state;
  }, 0.2, () => (++asked > 200 ? new Promise(() => {}) : Promise.resolve(null)));
  assert.ok(wild && asked > 3 && asked < 60, `${asked} ways asked for`);
  assert.equal(state, 'sit');
});

// The lounge pit lies 0.45 m lower: set down about it on the floor there is, how long each of the three has none under it.
async function overAir(places, begin, { secs = 12, me = [11.5, 11, 0], seed = 7 } = {}) {
  const air = { pishi: 0, jessi: 0, bh22: 0 }, been = new Set(); let on = false;
  await life(60, seed, me, (C, t, col, ctx) => {
    if (!on) {
      on = true;
      for (const [id, [x, y, z]] of Object.entries(places)) { const a = C[id]; a.epoch++; Object.assign(a, { hop: null, onFloor: true, route: [], pending: null, then: null, facing: 0, state: { pishi: 'sit', jessi: 'sniff', bh22: 'pause' }[id], timer: 3 }); a.pos.set(x, z, -y); if (id !== 'bh22') C.moves.stand(a); }
      begin(C, ctx);
    }
    been.add(C.pishi.state);
    // BH-22 springs from step to step, a hand high.
    for (const id of Object.keys(air)) { const a = C[id], { x, y, z } = a.pos; if (a.onFloor && !a.hop && [[0, 0], [0.08, 0], [-0.08, 0], [0, 0.08], [0, -0.08]].every(([u, v]) => Math.abs(col.groundAt(x + u, z + v, y + 0.05) - y) > (id === 'bh22' ? 0.25 : 0.11))) air[id] += 1 / 60; }
  }, secs / 60);
  return { air, been };
}
test('she hisses and runs from the pit, its steps and its edge, and none of the three ever stands on air', async () => {
  for (const [where, pishi, jessi, bh22] of [['in the pit', [2.75, 12.6, -0.45], [3.4, 12.6, -0.45], [7.8, 12.6, -0.45]], ['on its steps', [9.65, 9.5, -0.15], [9.35, 10.1, -0.3], [8.8, 11, -0.45]], ['at its edge', [5, 13.75, 0], [5.6, 13.75, 0], [10.6, 11.6, 0]]]) {
    const { air, been } = await overAir({ pishi, jessi, bh22 }, C => { C.start('hiss'); C.start('visit'); }, { secs: 20 });
    assert.ok(been.has('flee') && been.has('treesit'), `${where}: ${[...been]}`);
    assert.ok(Object.values(air).every(s => s < 0.1), `${where}: ${JSON.stringify(air)}`);
  }
});
test('petted round the corner of the pit they come to me by the floor or stay, never straight over the edge', async () => {
  for (const id of ['pishi', 'jessi']) for (const [me, her] of [[[10.02, 12.95, 0], [9.3, 13.75, 0]], [[9.2, 13.8, 0], [9.95, 13.0, 0]], [[10.02, 7.6, 0], [9.3, 6.85, 0]], [[2.2, 7.6, 0], [2.95, 6.85, 0]]]) {
    const { air } = await overAir({ [id]: her }, (C, ctx) => C.act(id, ctx), { me, secs: 8 });
    assert.ok(air[id] < 0.1, `${id} from ${her} to me at ${me}: ${air[id].toFixed(2)} s on air`);
  }
});
test('from close under the wall of the pit they go their way by the steps, never on through it under the floor', async () => {
  for (const id of ['pishi', 'jessi']) for (const at of [[7.7, 13.3, -0.45], [3.2, 7.25, -0.45]]) {
    const { air } = await overAir({ [id]: at }, () => {}, { secs: 14 });
    assert.ok(air[id] < 0.1, `${id} from ${at}: ${air[id].toFixed(2)} s off the floor`);
  }
});

test('a speech bubble stands nearer to the eye than my hand: the engine still has the line that is changed for it', () => {
  const [, line] = readFileSync('web/src/creatures.js', 'utf8').match(/vertexShader\.replace\('([^']+)'/), engine = readFileSync('web/vendor/three/three.module.js', 'utf8'), at = engine.indexOf('uniform float rotation;\\nuniform vec2 center;');
  assert.ok(at > 0 && engine.slice(at, at + 1500).includes(line), line);
});
