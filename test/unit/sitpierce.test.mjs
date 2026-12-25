import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { loadFigure } from './figure.mjs';
import { makePierce, HEADS, CLOTHES } from './pierce.mjs';

// Every clip of the library the page plays standing up: how far a hand, a finger or a sleeve goes into him or what he wears,
// in millimetres, 30 times a second. SIT_FULL=1 looks at every point of his hands and at the whole of every loop.
const FULL = !!process.env.SIT_FULL, MOST = 4, fig = loadFigure('web/assets/behbod_v3.glb'), info = JSON.parse(readFileSync('web/assets/sitposes.json'));
// His watch and his bracelets go with the sleeves they are on.
fig.meshes.V3_hoodie = [...fig.meshes.V3_hoodie, ...fig.meshes.V3_acc_watch, ...fig.meshes.V3_acc_bracelets];
const SHOES = ['upper', 'sole', 'sock', 'collar'].flatMap(n => [`V3_${n}_l`, `V3_${n}_r`]), look = makePierce(fig, [...CLOTHES, ...HEADS.hood, ...SHOES], FULL ? 1 : 3);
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
// How he sits is how he chose it, on every seat and at the desk: his body, his arms, his hands. If this fails, something
// changed it; put it back, or ask him first and only then pin the new one. At the tea bar and the piano his arms are left
// out: he asked for hands that lie on the counter and the keys and not in them (the test after this).
const ARM = /^(clavicle|upperarm|lowerarm|hand|index|middle|ring|pinky|thumb)_/, LAID = ['stool', 'piano'];
test('he sits the way he chose', () => {
  const sum = createHash('sha256'), add = (clip, times, all = true) => { for (const t of times) { const rig = fig.rig(); fig.clips[clip].pose(rig, t); rig.fk(); fig.bones.forEach((b, i) => (all || !ARM.test(b.name)) && sum.update(`${b.name} ${[...rig.WP[i]].map(v => Math.round(v * 2000))};`)); } };
  const poses = laid => Object.entries(info.families).filter(([k]) => LAID.includes(k) === laid).flatMap(([, f]) => [f.sat, f.a, f.b]).map(f => f / info.fps);
  add('SitPoses', [...[info.stand, 2, 3].map(f => f / info.fps), ...poses(false)]); add('SitPoses', poses(true), false);
  for (const c of ['Sitting_Enter', 'Sitting_Idle_Loop', 'Sitting_Exit']) add(c, [0, 0.25, 0.5, 0.75, 1].map(k => k * fig.clips[c].secs));
  assert.equal(sum.digest('hex').slice(0, 16), 'ded971fd0c112792');
});
// The library's own clips: standing, walking, running, jumping, at the desk, crouched, and the roll. How many frames each
// lasts, the furthest a fingertip or a wrist goes in a frame, in centimetres, and over a loop's seam, in millimetres, as
// it was before the clips were put right, so that nothing jerks.
const tips = ['hand_l', 'hand_r', 'middle_03_l', 'middle_03_r', 'thumb_03_l', 'thumb_03_r'].map(n => fig.bones.findIndex(b => b.name === n));
const LIB = { Idle_Loop: [60, 0.5, 3.2], Walk_Loop: [32, 3], Jog_Fwd_Loop: [22, 12.5, 19.7], Sprint_Loop: [16, 11.6, 3.6], Jump_Start: [32, 21.8], Jump_Loop: [60, 0.5], Jump_Land: [30, 20.4], Sitting_Enter: [31, 5.5], Sitting_Idle_Loop: [40, 0.1], Sitting_Exit: [24, 5.5], Crouch_Idle_Loop: [70, 0.5], Crouch_Fwd_Loop: [48, 1.4], Roll: [35, 45] };
for (const [clip, [frames, move, seam = 2]] of Object.entries(LIB)) test(`${clip}: ${clip.startsWith('Sit') ? '' : 'no hand, finger or sleeve goes into anything, and '}nothing jerks`, () => {
  const { secs } = fig.clips[clip], r = worst(t => played(clip, t), secs, FRAME, !clip.startsWith('Sit')); let most = 0, was = null;
  for (let t = 0; t <= secs; t += FRAME) { const rig = played(clip, t), now = tips.map(i => [...rig.WP[i]]); if (was) now.forEach((p, i) => { most = Math.max(most, 100 * Math.hypot(...p.map((x, c) => x - was[i][c]))); }); was = now; }
  console.log(`# ${clip}: worst ${r.top.toFixed(1)} mm (${r.where}), ${most.toFixed(1)} cm a frame`);
  assert.ok(Math.abs(secs * info.fps - frames) < 0.01, `lasts ${(secs * info.fps).toFixed(2)} frames`); if (!clip.startsWith('Sit')) assert.ok(r.top <= MOST, `${r.top.toFixed(1)} mm, ${r.where}`); assert.ok(most <= move, `${most.toFixed(1)} cm in a frame`);
  if (clip.endsWith('Loop')) { const a = played(clip, 0), b = played(clip, secs); for (const i of tips) assert.ok(Math.hypot(...a.WP[i].map((x, c) => x - b.WP[i][c])) * 1000 < seam, 'the loop closes'); }
});
// Half way between two of them, as he sets off, speeds up and lands. The steps go in time with each other, his breathing does not.
const half = (a, b, t, u) => { const rig = fig.rig(); fig.clips[a].pose(rig, t * fig.clips[a].secs); fig.clips[b].pose(rig, u * fig.clips[b].secs, 0.5); rig.fk(); return rig; };
for (const [a, b] of [['Idle_Loop', 'Walk_Loop'], ['Walk_Loop', 'Jog_Fwd_Loop'], ['Jog_Fwd_Loop', 'Sprint_Loop'], ['Jump_Land', 'Idle_Loop'], ['Jump_Land', 'Walk_Loop']]) test(`half way between ${a} and ${b} nothing goes into anything`, () => {
  const all = (/Idle|Jump/.test(a) ? [0, 0.25, 0.5, 0.75] : [0]).map(off => worst(t => half(a, b, (t + off) % 1, t), 1, FULL ? 1 / 40 : 1 / 16)), r = all.reduce((p, q) => (q.top > p.top ? q : p));
  console.log(`# half ${a} ${b}: worst ${r.top.toFixed(1)} mm (${r.where})`); assert.ok(r.top <= MOST, `${r.top.toFixed(1)} mm, ${r.where}`);
});
test('at the desk his hands stay where they are from sitting down through sitting to standing up', () => {
  const ends = [['Sitting_Enter', fig.clips.Sitting_Enter.secs], ['Sitting_Idle_Loop', 0], ['Sitting_Exit', 0]].map(([c, t]) => played(c, t)); let off = 0;
  for (const i of tips) for (const e of ends) off = Math.max(off, 1000 * Math.hypot(...e.WP[i].map((x, c) => x - ends[1].WP[i][c]))); console.log(`# desk: ${off.toFixed(1)} mm between the clips`); assert.ok(off < 3, `${off} mm`);
});
