import test from 'node:test';
import assert from 'node:assert/strict';
import { openStage } from './stage.mjs';
import { makeSkin, makeSolid, deepest } from './touch.mjs';
import { loadFigure } from './figure.mjs';
import { makePierce, HEADS, CLOTHES } from './pierce.mjs';
import { SILL } from '../../web/src/pure/pishi.js';

// My hand on Pishi and on Jessi in the house's own frames, looked at 30 times a second: nothing of me in her, in me or in
// the floor, and my hand on her fur while it strokes. Millimetres.
// His soles stand 5 mm in it whenever he stands.
// My fingers move as fingers do, not to the millimetre: they may sink a little into her fur (FUR), push the soft
// flap of an ear aside (EAR), and where she falls away under them my hand is now and then a little off it.
const MOST = 4, FUR = 6, EAR = 8, SOLE = 8, GAP = 6, FAR = 14, stage = await openStage(), skip = stage ? false : 'three.js could not be fetched', fig = loadFigure('web/assets/behbod_v3.glb');
const OUTFITS = { hood: {}, tv: { head: 'tv', hood: false }, emoji: { head: 'emoji', hood: false } }, WORN = { hood: 'hood', tv: 'tv', emoji: 'emoji' }, HAND = /^(hand|index|middle|ring|pinky|thumb).*_r$/;
const drawn = me => { const out = []; me.root.traverse(o => { if (!o.isSkinnedMesh) return; for (let p = o; p; p = p.parent) if (!p.visible) return; out.push(o); }); return out; };
// How far a hand or a sleeve is in his own body and clothes, in the pose he has now.
const rig = fig.rig(), own = {};
function inHimself(S, outfit) {
  fig.bones.forEach(({ name }, i) => { const b = S.me.bones[name]; if (b) rig.Q[i].set(b.quaternion.toArray()); }); rig.P[rig.at.pelvis].set(S.me.bones.pelvis.position.toArray().map(x => x * 0.9)); rig.fk();
  const look = own[outfit] ||= makePierce(fig, [...CLOTHES, ...HEADS[WORN[outfit]]], 6), both = ['r', 'l'].map(s => ({ s, ...look.look(rig, s, { more: () => 1 }) })).map(r => ({ deep: Math.max(r.hand, r.sleeve), where: `${r.in} (${r.s})` }));
  return both[0].deep > both[1].deep ? both[0] : both[1];
}
async function house(who, outfit, seed = 7) {
  const S = await stage.house({ me: [10, 8, 0], seed, look: OUTFITS[outfit] });
  S.put('pishi', [16, 12]); S.put('jessi', [17, 11], { state: 'sniff' }); S.put(who, [10, 7.2], who === 'jessi' ? { state: 'sniff' } : {});
  S.makeIdle({}); await S.run(1.5); return S;
}
// What was worst while `begin` runs its course; `spoil`: my hand put wrong by that, to see that it is seen.
async function watch(who, outfit, begin, { spoil = null, secs = 20 } = {}) {
  const S = await house(who, outfit), a = S.C[who], all = drawn(S.me), solid = makeSolid(makeSkin(S.T, a.body.meshes.filter(m => m.material.name.endsWith('_coat')))), hand = makeSkin(S.T, all.filter(m => m.name === 'V3_body'), { keep: n => HAND.test(n) }), rest = makeSkin(S.T, all, { keep: n => !HAND.test(n) }), wrist = S.me.bones.hand_r, end = new S.T.Vector3();
  const top = { her: 0, ear: 0, him: 0, floor: 0, sole: 0, jump: 0 }, where = {}, gaps = [], ends = [9, 9]; let n = 0, w0 = null, w1 = null, down = 0;
  const more = (k, v, at) => { if (v > top[k]) { top[k] = v; where[k] = at; } };
  begin(S);
  await S.run(secs, () => {
    const H = S.C.hands, t = S.t.toFixed(2); if (H) down = S.t; else if (S.t - down > 1.5) return false;
    spoil?.(S);
    const w = wrist.getWorldPosition(new S.T.Vector3()); if (w1) more('jump', w.clone().add(w1).addScaledVector(w0, -2).length() * 1000, t); w1 = w0; w0 = w;
    if (a.handK > 0.95) ends.forEach((e, i) => { a.body.feel.back(i, end); ends[i] = Math.min(e, end.distanceTo(a.hand)); });
    if (n++ % 2) return;
    solid.now(); hand.now(); rest.now(); const h = deepest(hand, solid), r = deepest(rest, solid);
    more(/^ear/.test(h.of) ? 'ear' : 'her', h.deep * 1000, `${h.by} in her ${h.of} at ${t} s`); more('her', r.deep * 1000, `${r.name} in her ${r.of} at ${t} s`);
    for (const s of [hand, rest]) for (const p of s.parts) for (const i of p.pick) more(/sole|shoe/i.test(p.mesh.name) ? 'sole' : 'floor', -p.at[i * 3 + 1] * 1000, `${p.mesh.name} at ${t} s`);
    if (n % 6 === 1) { const o = inHimself(S, outfit); more('him', o.deep, `${o.where} at ${t} s`); }
    if (H?.on && H.path.live && !H.path.up && S.t > 5) gaps.push(h.gap * 1000);
  });
  S.close(); return { S, top, where, ends, gaps: gaps.sort((x, y) => x - y) };
}
// One outfit a way; all three of them with PET_FULL=1.
const WAYS = { 'Pishi stroked': ['pishi', S => S.C.act('pishi', S.ctx)], 'Jessi stroked': ['jessi', S => S.C.force('j_pet')], 'Jessi on her back': ['jessi', S => S.C.force('j_belly')] };
for (const [i, [name, [who, begin]]] of Object.entries(WAYS).entries()) test(`${name}: my hand lies on her fur, and nothing of me is in her, in me or in the floor`, { skip }, async () => {
  for (const outfit of process.env.PET_FULL ? Object.keys(OUTFITS) : [Object.keys(OUTFITS)[i]]) {
    const { top, where, gaps, ends } = await watch(who, outfit, begin), high = gaps.filter(g => g > GAP).length, say = `${name}, ${outfit}: in her ${top.her.toFixed(1)} (${where.her}), in an ear ${top.ear.toFixed(1)}, in me ${top.him.toFixed(1)} (${where.him}), floor ${top.floor.toFixed(1)} (${where.floor}), soles ${top.sole.toFixed(1)} (${where.sole}), jump ${top.jump.toFixed(1)} (${where.jump}), off her fur ${gaps[gaps.length >> 1]?.toFixed(1)}, ${gaps.at(-1)?.toFixed(1)} at most, ${high} of ${gaps.length}`;
    console.log(`# ${say}`);
    assert.ok(top.her <= FUR && top.ear <= EAR && top.him <= MOST && top.floor <= MOST && top.sole <= SOLE, say); assert.ok(gaps.length > 40 && high <= gaps.length * 0.14 && gaps.at(-1) < FAR, say); assert.ok(top.jump < 13, say);
    // Regression: with my elbow kept from locking, a fifth of the stroke fell out of my reach and I never got to one end of her.
    if (name !== 'Jessi on her back') assert.ok(ends[0] < 0.1 && ends[1] < 0.09, `${say}: ${ends.map(e => e.toFixed(3))} m from her crown and her hips`);
  }
});
test('the check sees me 3 cm too low: my hand in her, my knee and my soles in the floor', { skip }, async () => {
  const { top, gaps } = await watch('pishi', 'hood', WAYS['Pishi stroked'][1], { secs: 7, spoil: S => { S.me.root.position.y -= 0.03; S.me.root.updateMatrixWorld(true); } });
  assert.ok(top.her > 15 && top.floor > 8 && top.sole > 25 && gaps[0] < -10, JSON.stringify([top, gaps[0]]));
});
test('on the window sill she sits facing out through the glass, petted too, with nothing of her in the glass or the sill', { skip }, async () => {
  const S = await stage.house({ me: [6.2, 14.15, 0], seed: 9 }), a = S.C.pishi, skin = makeSkin(S.T, a.body.meshes), top = { off: 0, glass: 0, sill: 0 }; let n = 0, there = 0;
  S.put('jessi', [12, 6], { state: 'nap' }); S.put('pishi', [10.6, 13.9]); await S.run(1); S.C.start('maow');
  const watch = (secs, until = '') => S.run(secs, () => {
    if (a.state === until) return false; if (!['birds', 'window'].includes(a.state)) return;
    there += 1 / 60; top.off = Math.max(top.off, Math.abs(Math.atan2(Math.sin(a.facing - SILL.out), Math.cos(a.facing - SILL.out))));
    if (n++ % 6) return;
    for (const p of skin.now().parts) for (const i of p.pick) { const [, up, z] = p.at.subarray(i * 3, i * 3 + 3); top.glass = Math.max(top.glass, -z - 15); if (-z > 14.5 && -z < 14.9) top.sill = Math.max(top.sill, 0.53 - up); }
  });
  await watch(40, 'window'); a.timer = 60; S.C.act('pishi', S.ctx); await watch(8); assert.ok(!a.onFloor, 'she stays up for it');
  assert.ok(there > 14 && top.off < 0.07 && top.glass <= 0 && top.sill < 0.004, `${there.toFixed(1)} s there, ${JSON.stringify(top)}`);
  await S.run(30, () => { if (a.state === 'window') a.timer = 0; return !(a.onFloor && !a.hop); }); S.close();
  assert.ok(a.onFloor && Math.hypot(a.pos.x - SILL.floor[0], a.pos.z + SILL.floor[1]) < 0.3, `down at ${[a.pos.x, -a.pos.z, a.pos.y]}`);
});
