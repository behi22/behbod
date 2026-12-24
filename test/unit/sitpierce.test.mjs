import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadFigure } from './figure.mjs';
import { makePierce, HEADS, CLOTHES } from './pierce.mjs';
import { sitKeys, sitEase, ARM } from '../../web/src/pure/sit.js';

// Sitting down on every seat, sitting there and standing up, crouching, crouched walking and the roll: how far a hand, a
// finger or a sleeve goes into him or what he wears, in millimetres, 30 times a second. SIT_FULL=1 looks at every point of
// his hands and at the whole of every loop.
const FULL = !!process.env.SIT_FULL, MOST = 4, fig = loadFigure('web/assets/behbod_v3.glb'), info = JSON.parse(readFileSync('web/assets/sitposes.json'));
// His watch goes with the sleeve it is on.
fig.meshes.V3_hoodie = [...fig.meshes.V3_hoodie, ...fig.meshes.V3_acc_watch];
const SHOES = ['upper', 'sole', 'sock', 'collar'].flatMap(n => [`V3_${n}_l`, `V3_${n}_r`]), look = makePierce(fig, [...CLOTHES, ...HEADS.hood, ...SHOES], FULL ? 1 : 3);
const poses = fig.clips.SitPoses, arms = fig.bones.map(b => ARM.test(b.name)), P = (rig, f) => { poses.pose(rig, f / info.fps); return rig; };
// A seat's motion at `t`, his arms by their own way (me.js makes its clips of the same keys).
function sat(kind, motion, t) {
  const keys = sitKeys(info.families[kind], info.stand), rig = fig.rig(), at = seq => { let k = 0; while (k < seq.length - 2 && t > seq[k + 1][1]) k++; const [a, ta] = seq[k], [b, tb] = seq[k + 1], r = P(fig.rig(), a); poses.pose(r, b / info.fps, sitEase(Math.min(1, (t - ta) / (tb - ta)))); return r; };
  const body = at(keys.body[motion]), way = at(keys.arms[motion]); rig.Q.forEach((q, i) => q.set((arms[i] ? way : body).Q[i])); rig.P.forEach((p, i) => p.set(body.P[i])); rig.fk(); return rig;
}
const played = (clip, t) => { const rig = fig.rig(); fig.clips[clip].pose(rig, t); rig.fk(); return rig; };
function worst(poseAt, secs, step, floor = false) {
  let top = 0, where = 'nothing', gap = 0; const n = Math.round(secs / step);
  for (let i = 0; i <= n; i++) {
    const t = secs * i / n, rig = poseAt(t);
    for (const s of 'lr') { const r = look.look(rig, s, floor ? { more: (x, y) => y } : {}), d = r.through && !r.through.startsWith('pinky') ? 99 : Math.max(r.hand, r.sleeve); if (d > top) { top = d; where = `${d === 99 ? r.through : r.in} (${s}) at ${t.toFixed(2)} s`; } gap = Math.max(gap, r.gap * 1000); }
  }
  return { top, where, gap };
}
const FRAME = 1 / 30;
for (const kind of Object.keys(info.families)) test(`${kind}: his hands lie on him, not in him, sitting down, sat and standing up`, () => {
  const down = worst(t => sat(kind, 'Enter', t), 1, FRAME), rest = worst(t => sat(kind, 'Loop', t), 4, FULL ? FRAME : 0.25), up = FULL ? worst(t => sat(kind, 'Exit', t), 1, FRAME) : down;
  console.log(`# ${kind}: down ${down.top.toFixed(1)}, sat ${rest.top.toFixed(1)}, up ${up.top.toFixed(1)} mm, never further from him than ${rest.gap.toFixed(1)}`);
  for (const r of [down, rest, up]) assert.ok(r.top <= MOST, `${r.top.toFixed(1)} mm, ${r.where}`);
  // At the piano and the tea bar they are on the keys and the counter instead.
  if (kind !== 'piano' && kind !== 'stool') assert.ok(rest.gap <= MOST, `a hand hangs ${rest.gap.toFixed(1)} mm over him`);
});
// The library's own clips: at the desk, crouched, and the roll. How many frames each lasts, and the furthest a fingertip
// or a wrist goes in a frame, in centimetres, as it was before the clips were put right, so that nothing jerks.
const tips = ['hand_l', 'hand_r', 'middle_03_l', 'middle_03_r', 'thumb_03_l', 'thumb_03_r'].map(n => fig.bones.findIndex(b => b.name === n));
const LIB = { Sitting_Enter: [31, 5.5], Sitting_Idle_Loop: [40, 0.1], Sitting_Exit: [24, 5.5], Crouch_Idle_Loop: [70, 0.5], Crouch_Fwd_Loop: [48, 1.4], Roll: [35, 45] };
for (const [clip, [frames, move]] of Object.entries(LIB)) test(`${clip}: no hand, finger or sleeve goes into anything, and nothing jerks`, () => {
  const { secs } = fig.clips[clip], r = worst(t => played(clip, t), secs, FRAME, !clip.startsWith('Sit')); let most = 0, was = null;
  for (let t = 0; t <= secs; t += FRAME) { const rig = played(clip, t), now = tips.map(i => [...rig.WP[i]]); if (was) now.forEach((p, i) => { most = Math.max(most, 100 * Math.hypot(...p.map((x, c) => x - was[i][c]))); }); was = now; }
  console.log(`# ${clip}: worst ${r.top.toFixed(1)} mm (${r.where}), ${most.toFixed(1)} cm a frame`);
  assert.ok(Math.abs(secs * info.fps - frames) < 0.01, `lasts ${(secs * info.fps).toFixed(2)} frames`); assert.ok(r.top <= MOST, `${r.top.toFixed(1)} mm, ${r.where}`); assert.ok(most <= move, `${most.toFixed(1)} cm in a frame`);
  if (clip.endsWith('Loop')) { const a = played(clip, 0), b = played(clip, secs); for (const i of tips) assert.ok(Math.hypot(...a.WP[i].map((x, c) => x - b.WP[i][c])) < 0.002, 'the loop closes'); }
});
test('at the desk his hands stay where they are from sitting down through sitting to standing up', () => {
  const ends = [['Sitting_Enter', fig.clips.Sitting_Enter.secs], ['Sitting_Idle_Loop', 0], ['Sitting_Exit', 0]].map(([c, t]) => played(c, t)); let off = 0;
  for (const i of tips) for (const e of ends) off = Math.max(off, 1000 * Math.hypot(...e.WP[i].map((x, c) => x - ends[1].WP[i][c]))); console.log(`# desk: ${off.toFixed(1)} mm between the clips`); assert.ok(off < 3, `${off} mm`);
});
