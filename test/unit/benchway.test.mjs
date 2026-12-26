import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadFigure, matrices, skinned } from './figure.mjs';
import { CLOTHES, HEADS } from './pierce.mjs';
import { onPath, UP_IN } from '../../web/src/pure/sitway.js';

// The way to the piano's bench and back (blender/lib/benchway.py), 30 times a second as the page plays it: in metres round the
// place he ends up on (out to his left, up, ahead), the bench and the piano's front as blender/zones/grand.py builds them.
const fig = loadFigure('web/assets/behbod_v3.glb'), info = JSON.parse(readFileSync('web/assets/sitposes.json')), f = info.families.piano, keys = [[info.stand, 0], ...f.way, [f.sat, 1]];
const src = readFileSync('blender/zones/grand.py', 'utf8'), num = re => +re.exec(src)[1], BACK = num(/^BACK = ([\d.]+)/m), IN = num(/^SEAT, BMID = [\d.]+, (-[\d.]+) - BACK/m), HERE = -1.38 + f.hip[1] * info.scale;
const at = n => fig.bones.findIndex(b => b.name === n), FRAMES = Math.round(30 * f.secs), JOINTS = ['pelvis', 'spine_03', 'Head', 'calf_l', 'calf_r', 'foot_l', 'foot_r', 'ball_l', 'ball_r', 'lowerarm_l', 'lowerarm_r', 'hand_l', 'hand_r', 'middle_03_l', 'middle_03_r'].map(at);
const box = (x0, x1, y0, y1, z0, z1) => ([x, y, z]) => Math.max(0, Math.min(x - x0, x1 - x, y - y0, y1 - y, z - z0, z1 - z));
const solids = bench => { const mid = IN - BACK * (1 - bench) - HERE; return {
  cushion: box(-0.42, 0.42, 0.44, 0.572, mid - 0.14, mid + 0.14), edge: box(-0.42, 0.42, 0.44, 0.545, mid - 0.162, mid + 0.162), ...Object.fromEntries([[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([a, b], i) => [`bench leg ${i}`, box(a * 0.369 - 0.02, a * 0.369 + 0.02, 0, 0.44, mid + b * 0.128 - 0.02, mid + b * 0.128 + 0.02)])),
  'key slip': box(-0.745, 0.745, 0.668, 0.7485, -1.0575 - HERE, 1), keys: box(-0.68, 0.68, 0.668, 0.7625, -1.04 - HERE, 1), fallboard: box(-0.7, 0.7, 0.668, 0.83, -0.874 - HERE, 1), lyre: box(-0.135, 0.135, 0.054, 0.668, -0.7045 - HERE, 1),
  ...Object.fromEntries([-1, 1].map(s => [`leg ${s}`, ([x, , z]) => Math.max(0, 0.05 - Math.hypot(x - s * 0.632, z + 0.715 + HERE))])) }; };
// How deep a cushion of leather gives under him; everything else is hard.
const GIVES = { cushion: 26, edge: 12 }, HARD = 4;
const SHOES = ['upper', 'sole', 'sock', 'collar'].flatMap(n => [`V3_${n}_l`, `V3_${n}_r`]), worn = [...new Set([...CLOTHES, ...HEADS.hood, ...SHOES, 'V3_body'])].flatMap(n => (fig.meshes[n] || []).map(p => ({ n, p, out: new Float64Array(p.pos.length), only: Array.from({ length: p.pos.length / 3 }, (_, i) => i).filter(i => n.startsWith('V3_sole') || i % 3 === 0) })));
const pose = k => { const i = Math.max(1, keys.findIndex(q => q[1] >= k)), [a, ta] = keys[i - 1], [b, tb] = keys[i], rig = fig.rig(); fig.clips.SitPoses.pose(rig, a / info.fps); fig.clips.SitPoses.pose(rig, b / info.fps, (k - ta) / (tb - ta)); rig.fk(); return rig; };
const film = Array.from({ length: FRAMES + 1 }, (_, i) => {
  const rig = pose(i / FRAMES), [ox, oz, bench] = onPath(f.path, i / FRAMES), hard = solids(bench), mats = matrices(fig, rig), low = { l: 9, r: 9 }, cut = {};
  for (const { n, p, out, only } of worn) { skinned(fig, rig, p, out, { mats, only }); for (const q of only) { const w = [out[q * 3] + ox, out[q * 3 + 1], out[q * 3 + 2] + oz]; if (n.startsWith('V3_sole')) low[n.at(-1)] = Math.min(low[n.at(-1)], w[1]); for (const s in hard) { const d = hard[s](w) * 1000; if (d > (cut[s] || 0)) cut[s] = d; } } }
  return { low, cut, joints: JOINTS.map(j => [rig.WP[j][0] + ox, rig.WP[j][1], rig.WP[j][2] + oz]) };
});
test('on the way to the bench his feet are on the floor, never in it, and stay where they stand', () => {
  let deep = 0, slid = 0, both = 0;
  film.forEach(({ low, joints }, i) => {
    for (const s of 'lr') { deep = Math.max(deep, -low[s] * 1000); const was = film[i - 1], j = 5 + 'lr'.indexOf(s); if (was && low[s] < 0.0035 && was.low[s] < 0.0035) slid = Math.max(slid, 1000 * Math.hypot(joints[j][0] - was.joints[j][0], joints[j][2] - was.joints[j][2])); }
    if (Math.min(low.l, low.r) > 0.006) both++;
  });
  console.log(`# his soles ${deep.toFixed(1)} mm in the floor at most, a standing foot moves ${slid.toFixed(1)} mm in a frame, ${both} frames with neither down`);
  assert.ok(deep <= 4 && slid <= 5 && both === 0);
});
test('no part of him goes into the bench, the keys or the piano, and nothing of him jumps', () => {
  const worst = {}; for (const { cut } of film) for (const s in cut) worst[s] = Math.max(worst[s] || 0, cut[s]);
  let most = 0, which = ''; for (let i = 1; i < film.length; i++) film[i].joints.forEach((p, j) => { const d = 100 * Math.hypot(...p.map((x, c) => x - film[i - 1].joints[j][c])); if (d > most) { most = d; which = `${fig.bones[JOINTS[j]].name} at ${(i / 30).toFixed(2)} s`; } });
  console.log(`# ${Object.entries(worst).map(([s, d]) => `${s} ${d.toFixed(0)} mm`).join(', ') || 'nothing touched'}; ${most.toFixed(1)} cm a frame (${which}), up again ${(most / UP_IN).toFixed(1)}`);
  for (const s in worst) assert.ok(worst[s] <= (GIVES[s] || HARD), `${worst[s].toFixed(0)} mm in the ${s}`); assert.ok(most / UP_IN <= 8.5, `${most.toFixed(1)} cm in a frame`);
});
