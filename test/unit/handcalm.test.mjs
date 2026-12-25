import test from 'node:test';
import assert from 'node:assert/strict';
import { openStage } from './stage.mjs';
import { loadFigure } from './figure.mjs';

// My hands move as hands do: five fingers on each, none of them shaking while I stroke Pishi or Jessi, my elbow never
// locked straight, and down on my knees in one go.
const stage = await openStage(), skip = stage ? false : 'three.js could not be fetched', DEG = 180 / Math.PI, FPS = 60;
const FINGERS = ['thumb', 'index', 'middle', 'ring', 'pinky'].flatMap(f => [1, 2, 3].map(k => `${f}_0${k}_r`)), ARM = ['upperarm_r', 'lowerarm_r'];

test('each hand has a thumb and four fingers', () => {
  const fig = loadFigure('web/assets/behbod_v3.glb');
  for (const s of 'lr') for (const f of ['thumb', 'index', 'middle', 'ring', 'pinky']) {
    const own = new Set(fig.bones.map((b, i) => (b.name.startsWith(f + '_') && b.name.endsWith('_' + s) ? i : -1)).filter(i => i >= 0)); let n = 0;
    for (const { joints, weights } of fig.meshes.V3_body) for (let i = 0; i < weights.length; i += 4) { let w = 0; for (let c = 0; c < 4; c++) if (own.has(joints[i + c])) w += weights[i + c]; if (w > 0.5) n++; }
    assert.ok(n > 60, `${f}_${s}: ${n} points of skin`);
  }
});

// How a joint turns from one frame to the next (degrees a second), and what of it is shaking: what is left of that without
// its average over a quarter of a second.
function shaking(turns) {
  const N = 7, left = turns.map((x, i) => { const near = turns.slice(Math.max(0, i - N), i + N + 1); return Math.hypot(...x.map((v, c) => v - near.reduce((s, y) => s + y[c], 0) / near.length)); });
  return { mean: Math.sqrt(left.reduce((s, x) => s + x * x, 0) / left.length), most: Math.max(...left) };
}
for (const [who, name, begin] of [['pishi', 'Pishi stroked', S => S.C.act('pishi', S.ctx)], ['jessi', 'Jessi stroked', S => S.C.force('j_pet')], ['jessi', 'Jessi on her back', S => S.C.force('j_belly')]]) test(`${name}: no finger shakes, my elbow stays soft and I kneel in one go`, { skip }, async () => {
  const S = await stage.house({ me: [10, 8, 0], seed: 7 }), { bones } = S.me, V = () => new S.T.Vector3(), a = V(), b = V(), c = V();
  S.put('pishi', [16, 12]); S.put('jessi', [17, 11], { state: 'sniff' }); S.put(who, [10, 7.2], who === 'jessi' ? { state: 'sniff' } : {}); S.makeIdle({}); await S.run(1.5);
  const was = {}, turns = {}, hips = []; let straight = 0, off = 0; begin(S);
  await S.run(18, () => {
    if (!S.C.hands) { off++; if (off > FPS * 1.5) return false; }
    for (const n of [...FINGERS, ...ARM]) {
      const q = /arm/.test(n) ? bones[n].getWorldQuaternion(new S.T.Quaternion()) : bones[n].quaternion.clone(), o = was[n]; was[n] = q; if (!o) continue;
      const d = o.clone().invert().multiply(q), k = (d.w < 0 ? -2 : 2) * DEG * FPS; (turns[n] ||= []).push([d.x * k, d.y * k, d.z * k]);
    }
    if (S.C.hands?.on) { bones.upperarm_r.getWorldPosition(a); bones.lowerarm_r.getWorldPosition(b); bones.hand_r.getWorldPosition(c); straight = Math.max(straight, a.distanceTo(c) / (a.distanceTo(b) + b.distanceTo(c))); }
    if (S.me.kneltK < 1 && S.C.hands && hips.at(-1) !== null) hips.push(bones.pelvis.getWorldPosition(V()).y); else hips.push(null);
  });
  S.close();
  const all = Object.fromEntries(Object.entries(turns).map(([n, t]) => [n, shaking(t)])), worst = (names, k) => names.map(n => [all[n][k], n]).sort((x, y) => y[0] - x[0])[0];
  const [finger, f] = worst(FINGERS, 'mean'), [jerk, j] = worst(FINGERS, 'most'), [arm] = worst(ARM, 'mean'), [flip] = worst(ARM, 'most'); let low = Infinity, rise = 0;
  for (const y of hips) { if (y === null) break; low = Math.min(low, y); rise = Math.max(rise, y - low); }
  console.log(`# ${name}: fingers shake ${finger.toFixed(0)} (${f}), at most ${jerk.toFixed(0)} (${j}), arm ${arm.toFixed(0)}, at most ${flip.toFixed(0)}, stretched to ${straight.toFixed(3)}, up again on the way down ${(1000 * rise).toFixed(0)} mm`);
  assert.ok(finger < 20 && jerk < 150, 'a finger shakes'); assert.ok(arm < 28 && flip < 180, 'my arm jerks'); assert.ok(straight < 0.99, 'my elbow is locked'); assert.ok(rise < 0.02, 'I rise on my way down');
});
