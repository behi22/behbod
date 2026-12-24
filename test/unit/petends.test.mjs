import test from 'node:test';
import assert from 'node:assert/strict';
import { openStage } from './stage.mjs';

// Pishi, Jessi and BH-22 in the house's own frames, sixty a second, where something used to go into something else: paws on
// the lounge's steps, over a rug's edge and as their tag is cut short, the ball as their game is cut short, and her tail as BH-22 comes for her. Millimetres.
const MOST = 4, stage = await openStage(), skip = stage ? false : 'three.js could not be fetched';
const eyes = stage && await import('../eyes.mjs'), { makeCollision } = await import('../../web/src/pure/collide.js'), { makeNav } = await import('../../web/src/pure/nav.js'), { MOUTH } = await import('../../web/src/pure/jessi.js'), { RIDE, course } = await import('../../web/src/pure/together.js');
const { readFileSync } = await import('node:fs'), meta = JSON.parse(readFileSync(new URL('../../web/assets/world.json', import.meta.url))), { groundAt } = makeCollision(meta), nav = makeNav(meta, { off: n => n === 'slider_slide' });

async function house(me, places, seed = 7) {
  const S = await stage.house({ me, seed }), { C } = S;
  for (let i = 0; i < 2000 && !(C.bh22.legs && C.bh22.vacuum); i++) await new Promise(done => setTimeout(done, 5));
  C.moments.due = () => false;
  S.lay = (id, [x, y, z], state) => { if (C[id].m) { S.put(id, [x, y, z], { state }); return; } C[id].epoch++; Object.assign(C[id], { route: [], pending: null, state, timer: 99 }); C[id].pos.set(x, z, -y); };
  for (const [id, [at, state]] of Object.entries(places)) S.lay(id, at, state);
  S.ball = S.scene.children.find(o => o.children.length === 1 && o.children[0].isGroup && !o.children[0].children.length);
  S.watch = () => { const { see, worst } = eyes.makeEyes({ C, boxes: [], groundAt, ball: () => (S.ball.visible && !C.jessi.carry ? S.ball.position : null) }); S.see = see; return worst; };
  S.until = async (secs, ready = () => false) => { let hit = false; await S.run(secs, () => { S.see?.(S.t); hit = !!ready(); return !hit; }); return hit; };
  return S;
}
const say = w => (w ? `${w.mm} mm at ${w.t} s (${w.what})` : 'none');

const PARKED = { bh22: [[6.6, 1.2, 0], 'dock'], pishi: [[14.5, 4, 0], 'sit'], jessi: [[15.8, 4.5, 0], 'sniff'] };
// Sent from one place to another at a trot: how long she takes, and what is worst on her way.
async function trot(S, who, from, to, speed) {
  const a = S.C[who], way = nav.path(from, to), page = ([x, y, z]) => new S.T.Vector3(x, z, -y); let there = false;
  S.put(who, [from[0], from[1], groundAt(from[0], -from[1], from[2] + 0.2)], { state: who === 'pishi' ? 'sit' : 'sniff' }); a.facing = Math.atan2(way[1][0] - from[0], from[1] - way[1][1]); S.C.moves.stand(a);
  S.see = null; await S.until(1.2, () => { S.C.moves.rest(a, 'stand'); return false; });
  const worst = S.watch(), t = S.t; Object.assign(a, { speed, route: way.slice(1).map(page), then: () => { there = true; } });
  await S.until(20, () => { a.timer = 99; return there; });
  assert.ok(there, `${who} never came to ${to}`);
  return { secs: S.t - t, slide: worst[`${who} slide`], floor: worst[`${who} floor`] };
}
for (const [who, up, down] of [['pishi', 4.95, 5.85], ['jessi', 4.4, 5.3]]) test(`${who} trots up and down the lounge's steps, and every paw stays where it is set down`, { skip }, async () => {
  const S = await house([17, 3, 0], PARKED), low = [8.4, 9.6, -0.45], high = [11, 9.6, 0];
  for (const [from, to, most] of [[low, high, up], [high, low, down]]) { const { secs, slide } = await trot(S, who, from, to, 1.1); assert.ok(slide.mm <= MOST, `slide ${say(slide)}`); assert.ok(secs < most, `${secs.toFixed(2)} s`); }
  S.close();
});
test('Jessi trots over the edge of the lounge\'s rug and of the doormat, her paws on them and not in them', { skip }, async () => {
  const S = await house([17, 3, 0], PARKED);
  for (const [from, to] of [[[6.6, 9.7, -0.45], [3.2, 13, -0.45]], [[1.4, 0.4, 0], [4, 1, 0]], [[4, 1, 0], [1.4, 0.4, 0]]]) { const { floor } = await trot(S, 'jessi', from, to, 1.1); assert.ok(!floor || floor.mm <= MOST, `floor ${say(floor)}`); }
  S.close();
});
test('their tag cut short as I sit down: she pulls up, and no paw of hers slides', { skip }, async () => {
  for (const [seed, secs] of [[2, 6.1], [5, 9.4], [7, 11.6]]) {
    const S = await house([11.5, 12, 0], { bh22: [[10.6, 9, 0], 'pause'], pishi: [[3, 13, 0], 'sit'], jessi: [[8.2, 9, -0.45], 'sniff'] }, seed), { C, ctx } = S; await S.until(3);
    const worst = S.watch(); assert.ok(C.start('tag')); await S.until(secs); assert.equal(C.moment, 'tag');
    Object.assign(ctx, { mode: 'sit', free: false, seated: true }); await S.until(4); S.close();
    assert.ok(!(worst['jessi slide']?.mm > MOST), `${secs} s on: ${say(worst['jessi slide'])}`);
  }
});

const FIELD = { bh22: [[10.6, 9, 0], 'pause'], pishi: [[3, 13, 0], 'sit'], jessi: [[14.6, 10.2, 0], 'sniff'] };
const game = async () => { const S = await house([8, 11, -0.45], FIELD); await S.until(3); S.ball.visible = true; S.ball.position.set(12.2, 0.032, -13.2); return S; };
test('their ball game cut short with the ball in her mouth: it falls out ahead of her, and nobody walks into it', { skip }, async () => {
  for (const later of [0, 0.7, 1.4]) {
    const S = await game(), { C, ctx } = S, worst = S.watch(), of = C.jessi;
    assert.ok(C.start('ballgame') && await S.until(40, () => of.carry), 'she never had it');
    await S.until(later); S.pos.set(C.bh22.pos.x - 0.8, 0, C.bh22.pos.z); C.act('bh22', ctx);
    await S.until(0.4); assert.ok(!of.carry, 'she still holds it');
    await S.until(6); S.close();
    for (const k of ['ball in Jessi', 'ball in BH-22', 'ball floor']) assert.ok(!(worst[k]?.mm > MOST), `${later} s later, ${k}: ${say(worst[k])}`);
  }
});
test('thrown for her in the middle of it, she stops with the ball at her mouth and not under her', { skip }, async () => {
  for (const facing of [0.75, 3.33]) {
    const S = await game(), { C, ctx } = S, of = C.jessi, worst = S.watch(); C.start('ballgame'); await S.until(5);
    S.facing = ctx.facing = facing; S.pos.set(of.pos.x - 0.8, 0, of.pos.z); assert.ok(C.start('j_fetch'));
    assert.ok(await S.until(12, () => of.m.clip?.name === 'pickup' && of.m.clip.t > 0), 'she never came to it'); S.close();
    const far = Math.hypot(S.ball.position.x - of.pos.x, S.ball.position.z - of.pos.z);
    assert.ok(Math.abs(far - MOUTH.pickup[1]) < 0.03, `she stands ${far.toFixed(3)} m from it`); assert.ok(!(worst['ball in Jessi']?.mm > MOST), say(worst['ball in Jessi']));
  }
});
test('BH-22 comes for her where she sits with her back to it: her tail goes round it', { skip }, async () => {
  const way = course(RIDE.way, true);
  for (const [along, off] of [[2, 3.1], [6, 2.7]]) {
    const [x, y] = way.at(along), [x1, y1] = way.at(along + 0.1), [bx, by] = way.at(along - 1.5);
    const S = await house([8, 11, -0.45], { bh22: [[bx, by, 0], 'pause'], pishi: [[x, y, 0], 'sit'], jessi: [[3, 13, 0], 'sniff'] }), { C } = S, worst = S.watch();
    C.pishi.facing = Math.atan2(x1 - x, y - y1) + off; C.moves.stand(C.pishi); await S.until(1.5);
    assert.ok(C.start('ride')); const up = await S.until(20, () => C.pishi.hop); S.close();
    assert.ok(up, 'she never sprang up'); assert.ok(!(worst['pishi in BH-22']?.mm > MOST), `at ${along}: ${say(worst['pishi in BH-22'])}`);
  }
});
