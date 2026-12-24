import test from 'node:test';
import assert from 'node:assert/strict';
import { openStage } from './stage.mjs';

// Left alone I stroke whichever of them is beside me: how it begins, how quiet it is, and that it gives way at once.
const stage = await openStage(), skip = stage ? false : 'three.js could not be fetched';
async function house(who, { pin = true, seed = 7 } = {}) {
  const S = await stage.house({ me: [10, 8, 0], seed });
  S.put('pishi', [16, 12]); S.put('jessi', [17, 11], { state: 'sniff' }); S.put(who, [10.3, 7.2], who === 'jessi' ? { state: 'sniff' } : {});
  S.makeIdle({ pin: pin ? { id: 'stroke', slow: 1 } : null, deeds: { stroke: () => !S.once && S.C.stroke(pin ? who : null) } });
  Object.defineProperty(S.here, 'pet', { enumerable: true, get: () => !!S.C.strokes() });
  await S.run(0.5); S.said.length = 0; return S;
}
const until = async (S, ok, secs) => { await S.run(secs, () => !ok()); return ok(); };
const wrist = S => S.me.bones.hand_r.getWorldPosition(new S.T.Vector3()).sub(S.pos);
// Up on my feet, my hand at my side, and she is not left in it.
async function over(S, who, side) {
  assert.ok(await until(S, () => !S.C.hands && S.C[who].handK === 0, 0.1), 'it goes on'); S.once = true;
  await S.run(2.5); assert.ok(S.me.kneltK === 0 && !S.me.oneShot, 'still on my knees');
  if (side) assert.ok(wrist(S).y > side.y - 0.06, `my hand is still down at ${wrist(S).y.toFixed(2)}`);
  assert.ok(!S.C[who].m.clip && !['petted', 'lean'].includes(S.C[who].state), `she is still ${S.C[who].state}`);
}
for (const who of ['pishi', 'jessi']) {
  test(`${who} beside me is stroked two or three times without a word, and I stand up again`, { skip }, async () => {
    const S = await house(who), side = wrist(S); let held = 0, runs = 0, was = false;
    try {
      assert.ok(await until(S, () => S.C.hands, 4), 'it never began'); assert.ok(S.C.hands.quiet && S.C.hands.pet === S.C[who], 'quiet, and her');
      await S.run(22, () => { const H = S.C.hands; if (!H) return false; const down = H.on && H.path.live && !H.path.up && S.C[who].handK > 0.9; if (down) held += 1 / 60; if (H.path.up > 0.02 && !was) runs++; was = H.path.up > 0.02; });
      assert.ok(held > 2.5 && runs >= 2 && runs <= 4, `on her fur ${held.toFixed(1)} s, up off her ${runs} times`);
      assert.deepEqual(S.said.filter(t => t.startsWith(who) || t.startsWith('event')), [], 'words or an achievement'); await over(S, who, side);
    } finally { S.close(); }
  });
  for (const [why, off] of [['I walk away', S => { S.walk = [0, 1]; }], ['a panel opens', S => { S.ctx.free = false; }]]) test(`stroking ${who} ends at once when ${why}`, { skip }, async () => {
    const S = await house(who);
    try {
      assert.ok(await until(S, () => S.C[who].handK > 0.9, 14), 'my hand never got to her');
      off(S); await S.run(0.05); assert.equal(S.C.hands, null); await S.run(0.6); S.walk = null; await over(S, who);
    } finally { S.close(); }
  });
}
test('left alone beside her it comes of itself; asked for in the middle of it, she is petted as ever', { skip }, async () => {
  const S = await house('pishi', { pin: false });
  try {
    // She stays by me, with nothing else to do, and Jessi away from her.
    for (let s = 0; s < 60 && !S.C.hands; s++) { S.put('pishi', [10.3, 7.2]); S.put('jessi', [17, 11], { state: 'sniff' }); await until(S, () => S.C.hands, 1); }
    assert.ok(S.C.hands, 'never in a minute'); assert.ok(S.C.hands.quiet);
    assert.ok(await until(S, () => S.C.pishi.handK > 0.9, 10)); S.C.act('pishi', S.ctx); await S.run(0.1); assert.ok(S.C.hands && !S.C.hands.quiet, 'E does nothing');
    assert.ok(await until(S, () => S.said.length > 0, 12), 'not a purr'); assert.ok(await until(S, () => !S.C.hands, 25), 'it never ends'); await over(S, 'pishi');
  } finally { S.close(); }
});
test('neither is stroked asleep, up on something, away from me or while I am busy, nor Pishi with Jessi close by', { skip }, async () => {
  const S = await house('pishi', { pin: false }), { C } = S;
  try {
    assert.equal(C.strokes(), 'pishi'); assert.equal(C.strokes('jessi'), null);
    S.put('pishi', [10, 7.2], { state: 'nap', rest: 'nap' }); await S.run(0.1); assert.equal(C.strokes('pishi'), null, 'asleep');
    S.put('pishi', [10, 7.2]); C.pishi.pos.y += 0.4; assert.equal(C.strokes('pishi'), null, 'up on something');
    S.put('pishi', [10, 6.2]); assert.equal(C.strokes('pishi'), null, 'too far');
    S.put('pishi', [10, 7.2]); await S.run(0.1); assert.equal(C.strokes(), 'pishi'); S.ctx.free = false; assert.equal(C.strokes(), null, 'busy');
    S.ctx.free = true; S.put('jessi', [11, 7.2], { state: 'sniff' }); assert.equal(C.strokes('pishi'), null, 'she would hiss and run');
  } finally { S.close(); }
});
test('what he shows can be changed as it plays, and let go of', { skip }, async () => {
  const S = await house('pishi', { pin: false }), { idle } = S, now = id => until(S, () => idle.now === id, 3);
  try {
    assert.equal(idle.pinned, null);
    idle.show({ id: 'stretch', slow: 1 }); assert.ok(await now('stretch'));
    idle.show({ id: 'neck', slow: 1 }); assert.equal(idle.now, null); assert.ok(await now('neck'));
    for (const none of [{ id: 'no such thing' }, { id: null }, null]) { idle.show(none); assert.equal(idle.pinned, null); assert.equal(idle.now, null); }
  } finally { S.close(); }
});
