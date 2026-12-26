import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { loadFigure } from './figure.mjs';
import { makePierce, HEADS, CLOTHES } from './pierce.mjs';
import { matrices, skinned } from './figure.mjs';
import { seatShapes } from './seatshapes.mjs';
import { ease } from '../../web/src/pure/tier.js';
import { SIT_BACK, SIT_WAY, STAND_UP, moved, onPath } from '../../web/src/pure/sitway.js';

// Every clip of the library the page plays standing up: how far a hand, a finger or a sleeve goes into him or what he wears,
// in millimetres, 30 times a second. SIT_FULL=1 looks at every point of his hands and at the whole of every loop.
const FULL = !!process.env.SIT_FULL, MOST = 4, fig = loadFigure('web/assets/behbod_v3.glb'), info = JSON.parse(readFileSync('web/assets/sitposes.json'));
// His watch and his bracelets go with the sleeves they are on.
fig.meshes.V3_hoodie = [...fig.meshes.V3_hoodie, ...fig.meshes.V3_acc_watch, ...fig.meshes.V3_acc_bracelets];
const SHOES = ['upper', 'sole', 'sock', 'collar'].flatMap(n => [`V3_${n}_l`, `V3_${n}_r`]), WORN = [...CLOTHES, ...HEADS.hood, ...SHOES], look = makePierce(fig, WORN, FULL ? 1 : 3);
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
// How he sits is how he chose it, on every seat and at the desk. If this fails, something changed it; put it back, or ask him
// first and only then pin the new one. On the seats his arms are left out: they lie on him, not in him (the tests after this).
const tips = ['hand_l', 'hand_r', 'middle_03_l', 'middle_03_r', 'thumb_03_l', 'thumb_03_r'].map(n => fig.bones.findIndex(b => b.name === n));
const ARM = /^(clavicle|upperarm|lowerarm|hand|index|middle|ring|pinky|thumb)_/, SEATS = Object.entries(info.families);
for (const [what, chosen, pin] of [['on every seat and at the desk', SEATS.filter(([n]) => n !== 'piano'), '2102de824d628a07'], ['at the piano', SEATS.filter(([n]) => n === 'piano'), '7300851751a9f176']]) test(`he sits the way he chose ${what}`, () => {
  const sum = createHash('sha256'), add = (clip, times, all = true) => { for (const t of times) { const rig = fig.rig(); fig.clips[clip].pose(rig, t); rig.fk(); fig.bones.forEach((b, i) => (all || !ARM.test(b.name)) && sum.update(`${b.name} ${[...rig.WP[i]].map(v => Math.round(v * 2000))};`)); } };
  add('SitPoses', [info.stand, 2, 3].map(f => f / info.fps)); add('SitPoses', chosen.flatMap(([, f]) => [f.sat, f.a, f.b]).map(f => f / info.fps), false);
  for (const c of ['Sitting_Enter', 'Sitting_Idle_Loop', 'Sitting_Exit']) add(c, [0, 0.25, 0.5, 0.75, 1].map(k => k * fig.clips[c].secs));
  assert.equal(sum.digest('hex').slice(0, 16), pin);
});
// Where his wrists and his middle fingers' tips lay on each seat before they were lifted out of what he wears, in millimetres
// (out, up, ahead; left, then right): the gesture he likes, so each stays within WRIST and TIP of it.
const WRIST = 65, TIP = 125, HIS = {
  sofa: [[[148, 704, -238], [108, 587, -128]], [[-146, 714, -255], [-121, 588, -154]]],
  lounge: [[[148, 602, -88], [108, 487, 24]], [[-147, 614, -106], [-123, 491, -3]]],
  bench: [[[157, 636, 25], [120, 511, 127]], [[-154, 653, 5], [-133, 519, 95]]],
  low: [[[90, 585, -200], [-42, 545, -109]], [[-90, 585, -200], [21, 524, -98]]],
  cross: [[[254, 353, 219], [254, 234, 333]], [[-249, 374, 196], [-265, 248, 297]]],
  egg: [[[160, 823, 112], [123, 717, 233]], [[-155, 834, 89], [-134, 717, 200]]],
  recline: [[[90, 685, -220], [-5, 648, -91]], [[-90, 685, -220], [-29, 625, -82]]],
  nook: [[[155, 1051, -84], [-7, 1076, -68]], [[-155, 1051, -84], [-6, 1068, -21]]],
  couch: [[[150, 656, -114], [111, 537, -6]], [[-148, 666, -130], [-123, 539, -33]]],
  club: [[[147, 670, -222], [108, 551, -115]], [[-146, 681, -239], [-121, 553, -141]]],
};
const every = makePierce(fig, WORN, 1), at = n => fig.bones.findIndex(b => b.name === n), seated = f => { const rig = fig.rig(); fig.clips.SitPoses.pose(rig, f / info.fps); rig.fk(); return rig; }, far = (p, q) => Math.hypot(...[...p].map((v, c) => v * 1000 - q[c]));
for (const [seat, f] of SEATS) test(`${seat}: his hands lie on him and not in him, where he had them`, () => {
  for (const pose of ['sat', 'a', 'b']) for (const s of 'lr') {
    const rig = seated(f[pose]), r = every.look(rig, s, { more: (x, y) => y }), on = Object.values(r.near).filter(d => d < 0.005).length;
    if (pose === 'sat') console.log(`# ${seat} ${s}: hand ${r.hand.toFixed(1)} mm, sleeve ${r.sleeve.toFixed(1)} mm in, ${on} of 6 lie on something`);
    assert.ok(!r.through && r.hand <= 3, `${pose} ${s}: hand ${r.hand.toFixed(1)} mm in ${r.through || r.in}`); assert.ok(r.sleeve <= MOST, `${pose} ${s}: sleeve ${r.sleeve.toFixed(1)} mm in ${r.in}`);
    if (!HIS[seat]) continue; assert.ok(on >= 4, `${pose} ${s}: only ${on} of his palm and five fingers lie on something`);
    const [w, t] = HIS[seat]['lr'.indexOf(s)], [dw, dt] = [far(rig.WP[at(`hand_${s}`)], w), far(rig.WP[at(`middle_03_${s}`)], t)]; assert.ok(dw < WRIST && dt < TIP, `${pose} ${s}: wrist ${dw.toFixed(0)} mm and fingers ${dt.toFixed(0)} mm from where he had them`);
  }
});
// The way down to each seat as the page plays it (me.js; up is the same way back): his body by way of the chair, or by a way of
// its own in straight lines, and his arms by places of theirs.
function along(keys, t, soft = ease) { const k = Math.max(0, keys.findIndex(q => q[1] >= t) - 1), [[a, ta], [b, tb]] = [keys[k], keys[k + 1]], rig = fig.rig(); fig.clips.SitPoses.pose(rig, a / info.fps); fig.clips.SitPoses.pose(rig, b / info.fps, soft((t - ta) / (tb - ta))); return rig; }
function way(f, t) { const rig = along([[info.stand, 0], ...(f.way || (f.mid ? [[f.mid, 0.45]] : [])), [f.sat, 1]], t, f.way ? u => u : ease); if (!f.over?.length) { rig.fk(); return rig; } const arms = along([[info.stand, 0], ...(f.over || []), [f.sat, 1]], t); fig.bones.forEach((b, i) => ARM.test(b.name) && rig.Q[i].set(arms.Q[i])); rig.fk(); return rig; }
for (const [seat, f] of SEATS) test(`down to ${seat} and up again his hands go through nothing and do not snap`, () => {
  const frames = Math.round(30 * (f.secs || 1)), r = worst(u => way(f, u), 1, 1 / frames, true); let most = 0, was = null;
  for (let i = 0; i <= frames; i++) { const rig = way(f, i / frames), [out, ahead] = f.path ? onPath(f.path, i / frames) : [0, 0], now = tips.map(n => { const [x, y, z] = rig.WP[n]; return [x + out, y, z + ahead]; }); if (was) now.forEach((p, n) => { most = Math.max(most, 100 * Math.hypot(...p.map((x, c) => x - was[n][c]))); }); was = now; }
  console.log(`# way to ${seat}: worst ${r.top.toFixed(1)} mm (${r.where}), ${most.toFixed(1)} cm a frame`); assert.ok(r.top <= 6, `${r.top.toFixed(1)} mm, ${r.where}`); assert.ok(most <= 12.2, `${most.toFixed(1)} cm in a frame`);
});
// How deep his thighs, his shins and his shoes go into what he sits down into on the way there and back, in millimetres, turning
// and gliding as the page moves him, having come up to the seat face on: never through it, so no deeper than he then sits in it
// (his thighs in a bean bag, his shoes in the floor cushion's edge) or than a cushion gives.
const world = JSON.parse(readFileSync('web/assets/world.json')), LEG = /^(thigh|calf|foot|ball)_/, GIVES = { nook: 30, low: 60, cross: 60 }, JOINTS = ['pelvis', 'calf_l', 'calf_r', 'foot_l', 'foot_r', 'ball_l', 'ball_r'].map(at);
const legs = ['V3_pants', 'V3_cargo_l', 'V3_cargo_r', 'V3_flap_l', 'V3_flap_r', ...SHOES].flatMap(n => fig.meshes[n]).map(p => {
  const held = i => { let b = 0; for (let c = 1; c < 4; c++) if (p.weights[i * 4 + c] > p.weights[i * 4 + b]) b = c; return LEG.test(fig.bones[p.joints[i * 4 + b]].name); };
  return { p, out: new Float64Array(p.pos.length), list: Array.from({ length: p.pos.length / 3 }, (_, i) => i).filter(i => i % (FULL ? 1 : 4) === 0 && held(i)) };
});
function deep(rig, solid, [x0, , z0] = [0, 0, 0], turn = 0) {
  const mats = matrices(fig, rig), c = Math.cos(turn), s = Math.sin(turn); let most = 0, piece = 'nothing';
  for (const { p, out, list } of legs) { skinned(fig, rig, p, out, { mats, only: list }); for (const i of list) { const [x, y, z] = out.subarray(i * 3, i * 3 + 3), q = [x * c + z * s + x0, y, z * c - x * s + z0]; for (const [name, into] of Object.entries(solid)) { const d = into(q) * 1000; if (d > most) { most = d; piece = name; } } } }
  return { most, piece };
}
for (const { id, kind } of world.interact.filter(i => i.seat && GIVES[i.kind])) test(`down to ${id} and up again his legs go round it, not through it`, () => {
  const f = info.families[kind], { at: from, solid } = seatShapes(world, id, [...seated(f.sat).WP[at('pelvis')]]), sits = deep(seated(f.sat), solid).most, most = Math.max(GIVES[kind], sits + 3); let step = 0;
  for (const [name, by, turn] of [['down', f.way ? SIT_WAY : SIT_BACK, Math.PI], ['down', f.way ? SIT_WAY : SIT_BACK, -Math.PI], ['up', STAND_UP, 0]]) {
    let top = { most: 0 }, when = 0, was = null;
    for (let i = 0; i <= 30; i++) {
      const { gone, turned } = moved(by, i / 30), up = name === 'up', rig = way(f, up ? 1 - i / 30 : i / 30), away = up ? gone : 1 - gone, d = deep(rig, solid, from.map(v => v * away), turn * (1 - turned)); if (d.most > top.most) { top = d; when = i / 30; }
      const now = JOINTS.map(n => [...rig.WP[n]]); if (was) now.forEach((p, n) => { step = Math.max(step, 100 * Math.hypot(...p.map((v, c) => v - was[n][c]))); }); was = now;
    }
    console.log(`# ${name} ${id}: ${top.most.toFixed(0)} mm in the ${top.piece} at ${when.toFixed(2)} s, sits ${sits.toFixed(0)} mm in it, ${step.toFixed(1)} cm a frame`); assert.ok(top.most <= most, `${name}: ${top.most.toFixed(0)} mm in the ${top.piece} at ${when.toFixed(2)} s`);
  }
  assert.ok(step <= 12, `${step.toFixed(1)} cm in a frame`);
});
// The library's own clips: standing, walking, running, jumping, at the desk, crouched, and the roll. How many frames each
// lasts, the furthest a fingertip or a wrist goes in a frame, in centimetres, and over a loop's seam, in millimetres, as
// it was before the clips were put right, so that nothing jerks.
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
