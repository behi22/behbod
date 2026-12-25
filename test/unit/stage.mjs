import { readdirSync, readFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';
import { tmpdir } from 'node:os';
import { makeCollision } from '../../web/src/pure/collide.js';
import { makeNav } from '../../web/src/pure/nav.js';
import { turnTick } from '../../web/src/pure/steps.js';
import { kneesFor, crouchFor } from '../../web/src/pure/kneel.js';

// The house's own code with nobody watching: my figure and the pets as the page moves them, their real bodies and clips,
// a frame at a time as fast as they can be worked out. Only what draws (pictures, shaders, the post effects) is nothing.
// three.js is the page's own, fetched once and kept beside the temporary files; without it and without a net: null.
const web = new URL('../../web/', import.meta.url), src = new URL('src/', web), html = readFileSync(new URL('index.html', web), 'utf8');
const [, base] = html.match(/"three": "(https:[^"]+?\/)build\/three\.module\.js"/), kept = `${tmpdir()}/behbod-${base.match(/three@[\d.]+/)[0]}/`;
const FILES = { three: 'build/three.module.js', ...Object.fromEntries(['loaders/GLTFLoader', 'utils/BufferGeometryUtils', 'libs/meshopt_decoder.module', 'geometries/RoundedBoxGeometry'].map(f => [`three/addons/${f}.js`, `examples/jsm/${f}.js`])) };
async function three() {
  for (const f of Object.values(FILES)) if (!existsSync(kept + f)) {
    const r = await fetch(base + f).catch(() => null);
    if (!r?.ok) return false;
    mkdirSync(kept + f.replace(/\/[^/]*$/, ''), { recursive: true }); writeFileSync(kept + f, Buffer.from(await r.arrayBuffer()));
  }
  return true;
}
const nothing = `export const any = () => { const own = {}; return new Proxy(function () {}, {
  get: (o, k) => (k in own ? own[k] : k === Symbol.toPrimitive ? () => 0 : k === Symbol.iterator ? function* () {} : k === 'then' ? undefined : (own[k] = any())),
  set: (o, k, v) => { own[k] = v; return true; }, apply: () => any(), construct: () => any() }); };`;
// Modules that only paint, by what they are asked for.
const BLANK = { 'model.js': "import { read } from 'stage:'; export const loadModel = read;", 'whiskers.js': 'export const softWhiskers = () => {};', 'tennisball.js': "import { Group } from 'three'; export const tennisBall = async () => new Group();" };

export async function openStage() {
  if (!await three()) return null;
  const names = new Set(); for (const f of readdirSync(src, { recursive: true }).filter(f => f.endsWith('.js'))) for (const [, all] of readFileSync(new URL(f.replaceAll('\\', '/'), src), 'utf8').matchAll(/import \{([^}]*)\} from '(?:postprocessing|three\/)/g)) for (const n of all.split(',')) names.add(n.trim().split(' ')[0]);
  let read = null;
  registerHooks({
    resolve: (s, c, next) => (FILES[s] ? { url: pathToFileURL(kept + FILES[s]).href, format: 'module', shortCircuit: true } : s === 'stage:' || /^(three\/|postprocessing)/.test(s) ? { url: s === 'stage:' ? s : 'nothing:', format: 'module', shortCircuit: true } : next(s, c)),
    load: (url, c, next) => {
      const blank = Object.keys(BLANK).find(f => url === new URL(f, src).href), code = url === 'stage:' ? 'export const read = u => globalThis.__read(u);' : url === 'nothing:' ? nothing + [...names].map(n => `export const ${n} = any();`).join('\n') : blank && BLANK[blank];
      return code ? { format: 'module', shortCircuit: true, source: code } : next(url, c);
    },
  });
  const { any } = await import('postprocessing'), T = await import('three'), { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js'), { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js');
  Object.assign(globalThis, { document: { createElement: any, createElementNS: any, addEventListener() {}, querySelector: () => null, hidden: false, fonts: any() }, addEventListener() {}, self: globalThis, window: globalThis, requestIdleCallback: f => setTimeout(() => f({ timeRemaining: () => 50, didTimeout: true }), 0), innerWidth: 1600, innerHeight: 900, matchMedia: () => ({ matches: false, addEventListener() {} }), localStorage: { getItem: () => null, setItem() {} } });
  // A model without its pictures.
  globalThis.__read = read = path => {
    const b = readFileSync(new URL(path, web)), n = b.readUInt32LE(12), g = JSON.parse(b.subarray(20, 20 + n)), bare = o => { for (const k of Object.keys(o)) if (/Texture$/.test(k)) delete o[k]; else if (o[k] && typeof o[k] === 'object') bare(o[k]); };
    delete g.images; delete g.textures; for (const m of g.materials || []) bare(m); g.extensionsUsed = g.extensionsUsed?.filter(x => !/texture/.test(x)); if (g.extensionsRequired) g.extensionsRequired = g.extensionsRequired.filter(x => !/texture/.test(x));
    let j = JSON.stringify(g); while (Buffer.byteLength(j) % 4) j += ' '; const jb = Buffer.from(j), rest = b.subarray(20 + n), head = Buffer.alloc(20); b.copy(head, 0, 0, 8); head.writeUInt32LE(20 + jb.length + rest.length, 8); head.writeUInt32LE(jb.length, 12); b.copy(head, 16, 16, 20);
    const all = Buffer.concat([head, jb, rest]); return new Promise((ok, no) => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parse(all.buffer.slice(all.byteOffset, all.byteOffset + all.length), '', ok, no));
  };
  const meta = JSON.parse(readFileSync(new URL('assets/world.json', web))), nav = makeNav(meta, { off: n => n === 'slider_slide' });
  const [{ makeCreatures }, { makeMe }, { makeLegs }, { makePetHands }, { makeIdle }, { b2t }] = await Promise.all(['creatures', 'me', 'legs', 'pethands', 'idle/index', 'engine'].map(f => import(new URL(f + '.js', src))));

  // I and the pets in the house, me at `me` (Blender axes) looking along `facing`. `seed`: the chances they take. `early`: called
  // while the pets are still on their way, with a call that lets seconds go by.
  async function house({ me: at, facing = 0, seed = 7, look = {}, fps = 60, early = null }) {
    const born = seed, col = makeCollision(meta), quiet = new Proxy({}, { get: () => () => {} }), said = [], random = Math.random, wall = performance.now; let clock = 100;
    Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647; performance.now = () => clock * 1000;
    const scene = new T.Scene(), me = makeMe(scene, await read('assets/behbod_v3.glb'), { saved: look, renderer: any(), sitposes: null }), legs = makeLegs(me, col), pos = b2t(...at);
    const ctx = { player: pos, mode: 'walk', facing, free: true, room: [pos], going: new T.Vector3(), head: new T.Vector3(), stand: null, seated: false, seat: null, down: true };
    const C = makeCreatures(scene, meta, { findPath: (a, b, o) => Promise.resolve(nav.path(a, b, o)), clear: (a, b) => nav.clear(a, b), groundAt: col.groundAt, fx: quiet, house: {}, onEvent: n => said.push('event ' + n), toast: s => said.push(s) });
    for (const id of ['pishi', 'jessi', 'bh22']) { const { bub } = C[id], was = bub.say; bub.say = (text, ...a) => { said.push(`${id}: ${text}`); return was(text, ...a); }; }
    C.hour = 12;
    const S = { T, C, me, ctx, pos, scene, said, col, t: 0, spin: 0, facing, walk: null, idle: null, hands: null };
    S.put = (id, [x, y, z = 0], more = {}) => { const a = C[id]; a.epoch++; Object.assign(a, { hop: null, route: [], pending: null, onFloor: true, state: 'sit', rest: 'sit', timer: 99, ...more }); a.pos.copy(b2t(x, y, z)); C.moves.stand(a); };
    // One frame, in the page's own order (main.js: frame).
    S.step = async (dt = 1 / fps) => {
      clock += dt; S.t += dt;
      if (S.walk) { const was = pos.clone(); ctx.going.set(S.walk[0], 0, -S.walk[1]); pos.addScaledVector(ctx.going, 1.9 * dt); S.solid?.(pos, was); } else ctx.going.set(0, 0, 0);
      const hs = S.walk ? 1.9 : 0, turn = turnTick(S.facing, S.spin, S.walk ? Math.atan2(ctx.going.x, ctx.going.z) : C.hands?.way ?? null, hs, dt); S.facing = turn.facing; S.spin = turn.spin;
      me.root.position.copy(pos); me.root.rotation.y = S.facing;
      S.idle?.before();
      const hers = C.hands;
      if (hers) S.knees = hers.knees; me.kneel(kneesFor(hers, { knelt: me.kneltK, facing: S.facing, off: hs > 0.3, out: S.hands.out, last: S.knees }), hs > 0.3); ctx.down = !hers?.knees || me.kneltK > 0.9;
      const low = crouchFor(hers); me.animate(dt, hs, low);
      S.still = hers || hs ? -0.6 : S.still + dt; const alone = !hers && !hs && S.still > 0.2 && Math.abs(S.spin) < 0.01 && !me.oneShot;
      S.idle?.under(dt, alone); legs.tick(dt, { on: true, stand: !me.oneShot, vx: 0, vz: 0, spin: S.spin }); S.idle?.over(dt, { ...S.here, on: alone, calm: true, facing: S.facing });
      S.hands.tick(dt, C.hands); me.root.updateMatrixWorld(true);
      me.bones.Head.getWorldPosition(ctx.head); ctx.facing = S.facing;
      C.tick(dt, clock, ctx); scene.updateMatrixWorld(true);
      await null; await null; await null;
    };
    S.run = async (secs, look = null) => { for (let end = S.t + secs; S.t < end;) { await S.step(); if (look?.(S) === false) break; } };
    S.close = () => { Math.random = random; performance.now = wall; };
    S.still = 0; S.here = { spots: [] };
    // Their bodies are fetched in the house's quiet moments.
    C.tick(0, clock, ctx); early?.(S, secs => { for (let i = 0; i < secs * 30; i++) C.tick(1 / 30, clock += 1 / 30, ctx); }); for (let i = 0; i < 4000 && !(C.pishi.body && C.jessi.body); i++) await new Promise(done => setTimeout(done, 5));
    // Which body comes first differs from run to run, and with it the chances used up by now.
    seed = born;
    S.hands = makePetHands(me); S.makeIdle = o => { S.idle = makeIdle(me, o); return S.idle; };
    return S;
  }
  return { T, house };
}
