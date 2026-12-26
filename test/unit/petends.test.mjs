import test from 'node:test';
import assert from 'node:assert/strict';
import { openStage } from './stage.mjs';

// Pishi, Jessi and BH-22 in the house's own frames, sixty a second, where something used to go into something else: paws on
// the lounge's steps, over a rug's edge and as their tag is cut short, the ball as their game is cut short, and her tail as BH-22 comes for her. Millimetres.
const MOST = 4, stage = await openStage(), skip = stage ? false : 'three.js could not be fetched';
const eyes = stage && await import('../eyes.mjs'), { makeCollision } = await import('../../web/src/pure/collide.js'), { makeNav } = await import('../../web/src/pure/nav.js'), { MOUTH } = await import('../../web/src/pure/jessi.js'), { BALL, RIDE, course } = await import('../../web/src/pure/together.js'), { LAP } = await import('../../web/src/pure/pishi.js');
const { readFileSync } = await import('node:fs'), meta = JSON.parse(readFileSync(new URL('../../web/assets/world.json', import.meta.url))), { groundAt } = makeCollision(meta), nav = makeNav(meta, { off: n => n === 'slider_slide' });

async function house(me, places, seed = 7, fps = 60) {
  const S = await stage.house({ me, seed, fps }), { C } = S;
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
async function trot(S, who, from, to, speed, way = nav.path(from, to)) {
  const a = S.C[who], page = ([x, y, z]) => new S.T.Vector3(x, z, -y); let there = false;
  S.put(who, [from[0], from[1], groundAt(from[0], -from[1], from[2] + 0.2)], { state: who === 'pishi' ? 'sit' : 'sniff' }); a.facing = Math.atan2(way[1][0] - from[0], from[1] - way[1][1]); S.C.moves.stand(a);
  S.see = null; await S.until(1.2, () => { S.C.moves.rest(a, 'stand'); return false; });
  const worst = S.watch(), t = S.t; Object.assign(a, { speed, route: way.slice(1).map(page), then: () => { there = true; } });
  await S.until(20, () => { a.timer = 99; return there; });
  assert.ok(there, `${who} never came to ${to}`);
  return { secs: S.t - t, slide: worst[`${who} slide`], floor: worst[`${who} floor`], jolt: worst[`${who} jolt`] };
}
// No joint's step changes by more than this from one frame to the next; in a run over level floor it is 55.
const JOLT = 70, WAYS = [['jessi', 0.6, [17.12, 10.2, 0.3], [18.52, 9.57, 0.3]], ['jessi', 1.3, [16.9, 10.98, 0.3], [18.9, 13.07, 0]], ['jessi', 1.3, [19.89, 10.21, 0.15], [17.49, 11.49, 0.3]], ['jessi', 2.6, [19.48, 12.4, 0.15], [15.95, 10.75, 0]], ['pishi', 1.3, [17.12, 10.2, 0.3], [18.52, 9.57, 0.3]], ['pishi', 2.6, [17.12, 10.2, 0.3], [18.52, 9.57, 0.3]],
  ['pishi', 2.6, [19.5, 10.4, 0.3], [17.91, 9.75, 0.3]], ['pishi', 0.6, [18.71, 9.185, 0.15], [20.86, 11.92, 0]], ['jessi', 1.3, [19.5, 10.4, 0.3], [17.91, 9.75, 0.3]]];
test('round and over the piano\'s round step at any pace: no paw drops off it in a frame, and no spring or edge throws her body up', { skip }, async () => {
  const S = await house([2, 2, 0], { ...PARKED, jessi: [[2, 13, 0], 'sniff'] });
  for (const [who, speed, from, to] of WAYS) { S.lay(who === 'jessi' ? 'pishi' : 'jessi', who === 'jessi' ? [14.5, 4, 0.45] : [2, 13, 0], who === 'jessi' ? 'sit' : 'sniff'); const { jolt } = await trot(S, who, from, to, speed); assert.ok(jolt.mm <= JOLT, `${who} at ${speed} from ${from} to ${to}: ${say(jolt)}`); }
  S.close();
});
test('setting off at a walk, a trot and a run, her chest and her head stay up', { skip }, async () => {
  const S = await house([2, 2, 0], { ...PARKED, jessi: [[2, 13, 0], 'sniff'] }), v = new S.T.Vector3();
  for (const who of ['jessi', 'pishi']) for (const [speed, most] of [[0.6, 4.5], [1.3, 4.5], [2.6, 6]]) {
    const a = S.C[who], high = n => a.body.bone(n).getWorldPosition(v).y; S.put(who, [11, 12.4, 0], { state: who === 'pishi' ? 'sit' : 'sniff' }); a.facing = Math.PI / 2; S.C.moves.stand(a);
    await S.until(1.2, () => { S.C.moves.rest(a, 'stand'); return false; }); const chest = high('chest'); let dive = 0, was = high('mouth'), dash = 0;
    Object.assign(a, { speed, route: [new S.T.Vector3(15.5, 0, -12.4)], then: null });
    await S.until(1.2, () => { a.timer = 99; dive = Math.max(dive, chest - high('chest')); const y = high('mouth'); dash = Math.max(dash, Math.abs(y - was) * 60); was = y; return false; });
    assert.ok(dive * 100 < most, `${who} at ${speed}: ${(dive * 100).toFixed(1)} cm down`); assert.ok(dash < 1.7, `${who} at ${speed}: her head at ${dash.toFixed(2)} m/s`);
  }
  S.close();
});
test('asked for a clip or to sit astride a step, she first goes on to level floor, and none of her drops', { skip }, async () => {
  const S = await house([20, 3, 0.45], { ...PARKED, jessi: [[2, 13, 0], 'sniff'] });
  for (const [who, what, from, x] of [['jessi', 'stretch', [8.6, 10, -0.45], 9.32], ['jessi', 'stretch', [11, 10, 0], 9.74], ['pishi', 'sit', [8.6, 10, -0.45], 9.32], ['pishi', 'stretch', [11, 10, 0], 9.8]]) {
    const a = S.C[who], to = [x, 10, 0]; S.lay(who === 'jessi' ? 'pishi' : 'jessi', who === 'jessi' ? [14.5, 4, 0.45] : [2, 13, 0], who === 'jessi' ? 'sit' : 'sniff');
    await trot(S, who, from, to, 0.6, [from, to]); S.see = null; await S.until(0.8, () => { S.C.moves.rest(a, 'stand'); a.timer = 99; return false; });
    const ys = a.m.paws.paws.map(p => p.y), worst = S.watch(); let over = false; assert.ok(Math.max(...ys) - Math.min(...ys) > 0.1, `${who} does not stand astride: ${ys.map(y => y.toFixed(2))}`);
    if (what === 'stretch') S.C.moves.play(a, what, { then: () => { over = true; } });
    await S.until(14, () => { a.timer = 99; S.C.moves.rest(a, what === 'sit' ? 'sit' : 'stand'); return what === 'sit' ? a.sitK === 1 : over; });
    assert.ok(what === 'sit' ? a.sitK === 1 : over, `${who} never did it`); assert.ok(worst[`${who} jolt`].mm <= JOLT, `${who} ${what} from ${from[0]}: ${say(worst[`${who} jolt`])}`);
    const end = a.m.paws.paws.map(p => p.y); assert.ok(Math.max(...end) - Math.min(...end) < 0.02, `${who} ends on ${end.map(y => y.toFixed(2))}`);
  }
  S.close();
});
// Failed while a clip was lost with the way off the step: she stood before me with the ball for good.
test('back with the ball beside a step, me in her way off it, she still gives it to me', { skip }, async () => {
  for (const turn of [4, 9]) {
    const S = await house([11.9, 10.2, 0], { ...PARKED, jessi: [[11, 10, 0], 'sniff'] }), { C } = S, a = C.jessi; await S.until(1);
    S.ctx.facing = turn * Math.PI / 6; C.force('j_fetch'); assert.ok(await S.until(12, () => a.carry), 'she never had it');
    await S.until(0.95); S.pos.set(a.pos.x + 1.2, 0, a.pos.z + 0.8); const back = await S.until(25, () => a.state === 'happy'); S.close();
    assert.ok(back && !a.carry, `thrown to ${turn * 30} degrees: she stands at ${a.pos.x.toFixed(2)}, ${(-a.pos.z).toFixed(2)} with it`);
  }
});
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
test('over a rug\'s edge she stretches, and Pishi turns about, with no paw and no tail in it', { skip }, async () => {
  const S = await house([20, 3, 0.45], { ...PARKED, jessi: [[2, 13, 0], 'sniff'] });
  for (const [who, x, y] of [['jessi', 6, 12.2], ['jessi', 6.2, 12], ['pishi', 6, 12.2], ['pishi', 6.2, 12]]) {
    const a = S.C[who]; S.lay(who === 'jessi' ? 'pishi' : 'jessi', who === 'jessi' ? [14.5, 4, 0.45] : [2, 13, 0], who === 'jessi' ? 'sit' : 'sniff');
    S.put(who, [x, y, groundAt(x, -y, -0.4)], { state: who === 'pishi' ? 'sit' : 'sniff' }); a.facing = -Math.PI / 2; S.C.moves.stand(a); S.see = null; await S.until(0.8, () => { S.C.moves.rest(a, 'stand'); a.timer = 99; return false; });
    const worst = S.watch(); let over = false; S.C.moves.play(a, 'stretch', { then: () => { over = true; } });
    await S.until(14, () => { a.timer = 99; S.C.moves.rest(a, 'stand'); return over; }); assert.ok(over, `${who} never did it`); assert.ok(!(worst[`${who} floor`]?.mm > MOST), `${who} at ${x}, ${y}: ${say(worst[`${who} floor`])}`);
  }
  S.lay('jessi', [2, 13, 0], 'sniff'); const { floor } = await trot(S, 'pishi', [5.21, 12.88, -0.45], [6.99, 9.7, -0.45], 1.1, [[5.21, 12.88, -0.45], [6.99, 9.7, -0.45]]); S.close(); assert.ok(!(floor?.mm > MOST), say(floor));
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
const game = async (seed = 7, fps = 60) => { const S = await house([8, 11, -0.45], FIELD, seed, fps); await S.until(3); S.ball.visible = true; S.ball.position.set(12.2, 0.032, -13.2); return S; };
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
test('BH-22 goes round the ball to come behind it, and a ball that rolls against its side comes back off it', { skip }, async () => {
  for (const bot of [[14, 11.15, 0], [14.1, 10.8, 0]]) {
    const S = await house([8, 11, -0.45], { bh22: [bot, 'pause'], pishi: [[3, 13, 0], 'sit'], jessi: [[15.6, 11, 0], 'sniff'] }); await S.until(1); S.ball.visible = true; S.ball.position.set(13, 0.032, -11);
    const worst = S.watch(); S.C.start('ballgame'); assert.ok(await S.until(25, () => S.C.bh22.vacuum.k > 0.9), 'it never came behind it'); S.close(); assert.ok(!(worst['ball in BH-22']?.mm > MOST), `from ${bot}: ${say(worst['ball in BH-22'])}`);
  }
  // Rolled off by Jessi's paw as she walks into it.
  const S = await house([8, 11, -0.45], { bh22: [[13.68, 10.55, 0], 'pause'], pishi: [[3, 13, 0], 'sit'], jessi: [[12, 11, 0], 'sniff'] }), { C } = S; await S.until(1, () => { C.bh22.timer = 99; return false; });
  S.ball.visible = true; S.ball.position.set(13, 0.032, -10.98); const worst = S.watch(); Object.assign(C.jessi, { speed: 1.1, route: [new S.T.Vector3(14.6, 0, -11)], then: null, state: 'wander' });
  await S.until(2.5, () => { C.bh22.timer = 99; return false; }); S.close(); assert.ok(S.ball.position.x > 13.3, 'she never touched it'); assert.ok(!(worst['ball in BH-22']?.mm > MOST), say(worst['ball in BH-22']));
});
// Failed while the throw came down on her, and while she stood waiting in the ball's way.
test('thrown for her from close by, whichever way she stands, the ball keeps out of her and she brings it', { skip }, async () => {
  for (const [me, at, bot, look, face, seed] of [[[15.277, 10.417, 0], [14.887, 12.062, 0], [14.114, 12.608, 0], -3.625, 5.822, 737771], [[13.573, 12.597, 0], [15.007, 12.684, 0], [13.978, 11.913, 0], 1.705, 0.661, 607572], [[14.239, 11.656, 0], [15.329, 9.591, 0], [14.767, 12.204, 0], 0.148, 3.842, 10081]]) {
    const S = await house(me, { bh22: [bot, 'pause'], pishi: [[3, 13, 0], 'sit'], jessi: [at, 'sniff'] }, seed), { C, ctx } = S, a = C.jessi; C.bh22.timer = 99; a.facing = face; C.moves.stand(a); await S.until(1);
    S.facing = ctx.facing = look; const worst = S.watch(); assert.ok(C.start('j_fetch')); const had = await S.until(14, () => a.carry); S.close();
    assert.ok(had, 'she never had it'); assert.ok(!(worst['ball in Jessi']?.mm > MOST), `from ${me}: ${say(worst['ball in Jessi'])}`);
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
// I walk at her for `secs`, from where there is floor 1.6 m off.
async function walkAt(S, a, secs) {
  for (const th of [0, 0.8, -0.8, 1.6, -1.6, 2.4, -2.4, 3.1]) {
    const x = a.pos.x + Math.sin(a.facing + th) * 1.6, z = a.pos.z + Math.cos(a.facing + th) * 1.6, l = 1.6;
    if (Math.hypot(S.C.bh22.pos.x - x, S.C.bh22.pos.z - z) < 0.6 || Math.abs(groundAt(x, z, 0.3)) > 0.05) continue;
    S.pos.set(x, a.pos.y, z); S.walk = [(a.pos.x - x) / l, (z - a.pos.z) / l]; await S.until(secs); S.walk = null; return;
  }
  assert.fail('nowhere to walk from');
}
test('out of my way she still does what she was asked for: a clip, and a turn', { skip }, async () => {
  for (const who of ['jessi', 'pishi']) for (const what of ['clip', 'turn']) {
    const S = await house([17, 3, 0], { ...PARKED, [who]: [[11, 10.5, 0], 'told'] }), a = S.C[who]; let done = false;
    await S.until(1.5, () => { a.timer = 99; S.C.moves.rest(a, 'stand'); return false; });
    const ask = () => (what === 'clip' ? S.C.moves.play(a, 'stretch', { then: () => { done = true; } }) : S.C.moves.face(a, a.facing + 0.5, () => { done = true; }));
    S.pos.set(a.pos.x + Math.sin(a.facing) * 1.6, 0, a.pos.z + Math.cos(a.facing) * 1.6); S.walk = [-Math.sin(a.facing), Math.cos(a.facing)];
    // The clip as she goes, the turn just before she does.
    let near = 0; const goes = () => a.route.length || a.m.mode === 'walk', soon = () => (near = Math.hypot(S.pos.x - a.pos.x, S.pos.z - a.pos.z)) < 1.0;
    assert.ok(await S.until(3, what === 'clip' ? goes : soon), `${who} never made way (${near})`); ask();
    if (what === 'turn') assert.ok(await S.until(1, goes), `${who} never made way`);
    S.walk = null; const over = await S.until(14, () => { a.timer = 99; return done; }); S.close();
    assert.ok(over, `${who} never did her ${what}`);
  }
});
test('walked up to in the middle of their ball game, it still comes to its end', { skip }, async () => {
  for (const [seed, later] of [[7, 11], [3, 19], [5, 27]]) {
    const S = await game(seed, 30), { C } = S; assert.ok(C.start('ballgame')); await S.until(later); assert.equal(C.moment, 'ballgame');
    await walkAt(S, C.jessi, 0.5); const over = await S.until(110, () => C.moment !== 'ballgame'); S.close();
    assert.ok(over, `${later} s on: Jessi ${C.jessi.state}, BH-22 ${C.bh22.state}`);
  }
});
test('the ball put down right against BH-22, it does not turn on the spot for good', { skip }, async () => {
  for (const [seed, later, secs, th] of [[263, 26.402, 1.059, 1.417], [705, 28.486, 0.529, 0.0578]]) {
    const S = await game(seed, 30), { C } = S, j = C.jessi; assert.ok(C.start('ballgame')); await S.until(later);
    S.pos.set(j.pos.x + Math.sin(th) * 1.5, groundAt(j.pos.x, j.pos.z, j.pos.y + 0.2), j.pos.z + Math.cos(th) * 1.5);
    for (const end = S.t + secs; S.t < end; await S.step()) { const dx = j.pos.x - S.pos.x, dz = j.pos.z - S.pos.z, l = Math.hypot(dx, dz); S.walk = l > 0.3 ? [dx / l, -dz / l] : null; }
    S.walk = null; const over = await S.until(110, () => C.moment !== 'ballgame'); S.close();
    assert.ok(over, `${later} s on: Jessi ${j.state}, BH-22 ${C.bh22.state}`);
  }
});
test('kept from the ball, BH-22 gives up, and the game is over', { skip }, async () => {
  const S = await game(7, 30), { C } = S, r2 = C.bh22; assert.ok(C.start('ballgame'));
  assert.ok(await S.until(25, () => r2.vacuum.want === 1), 'it never came to the ball');
  S.pos.set((r2.pos.x + S.ball.position.x) / 2, 0, (r2.pos.z + S.ball.position.z) / 2);
  const over = await S.until(20, () => C.moment !== 'ballgame'); S.close(); assert.ok(over, 'it stands there for good');
});
test('pushed by BH-22, both times, the ball has its shadow under it and its seam goes round as it rolls', { skip }, async () => {
  const S = await game(7, 30), { C } = S, r2 = C.bh22, all = S.scene.children, shade = all[all.indexOf(S.ball) - 1], was = S.ball.quaternion.clone(), pushes = []; let on = 0;
  C.start('ballgame');
  await S.until(80, () => {
    const turn = 2 * Math.acos(Math.min(1, Math.abs(was.dot(S.ball.quaternion)))); was.copy(S.ball.quaternion);
    if (r2.vacuum.want === 1 && Math.abs(Math.hypot(S.ball.position.x - r2.pos.x, S.ball.position.z - r2.pos.z) - BALL.nose) < 1e-4) {
      if (!on) pushes.push({ off: 0, turn: 0 }); const p = pushes.at(-1);
      if (++on > 2) { p.off = Math.max(p.off, Math.hypot(shade.position.x - S.ball.position.x, shade.position.z - S.ball.position.z)); p.turn = Math.max(p.turn, turn); }
    } else on = 0;
    return C.moment !== 'ballgame';
  });
  S.close(); assert.equal(pushes.length, 2);
  for (const p of pushes) assert.ok(p.off < 0.03 && p.turn < 0.7, `shadow ${(p.off * 100).toFixed(1)} cm off, ${(p.turn * 57.3).toFixed(0)} degrees in a frame`);
});
test('on her ride she purrs', { skip }, async () => {
  const S = await house([8, 11, -0.45], { bh22: [[10.6, 5, 0], 'pause'], pishi: [[11.5, 11, 0], 'sit'], jessi: [[3, 13, -0.45], 'sniff'] }, 7, 30); await S.until(1.5); S.said.length = 0;
  assert.ok(S.C.start('ride')); const purrs = await S.until(60, () => S.said.some(s => JSON.stringify(s).includes('prrr'))); S.close(); assert.ok(purrs, JSON.stringify(S.said));
});
const PLACES = [[[10.33, 11.45, 0], [7.57, 5.92, 0]], [[10.2, 11.28, 0], [8.23, 6.34, 0]], [[10.63, 12.17, 0], [8.5, 5.55, 0]]];
test('Pishi springs up on BH-22, and her tail stays out of the floor', { skip }, async () => {
  const S = await house([17.5, 9, 0], { bh22: [[8, 6, 0], 'pause'], pishi: [[10.6, 11.6, 0], 'sit'], jessi: [[13.6, 13.4, 0], 'sniff'] }, 7, 240), { C } = S; await S.until(3); assert.ok(C.start('ride')); assert.ok(await S.until(40, () => C.pishi.hop), 'she never jumped');
  // Looked at twice a frame, 240 frames a second: her skin is read every second look, and this lasts 10 ms.
  const worst = S.watch(), { see } = S; S.see = t => { see(t); see(t); }; assert.ok(await S.until(6, () => C.pishi.riding), 'she never got up'); S.close(); assert.ok(!(worst['pishi floor']?.mm > MOST), say(worst['pishi floor']));
});
test('she takes her place behind BH-22 for her ride without going into it', { skip }, async () => {
  const deep = [];
  for (const [her, it] of PLACES) {
    const S = await house([17.5, 0, -9], { bh22: [it, 'pause'], pishi: [her, 'sit'], jessi: [[13.6, 13.4, 0], 'sniff'] }), worst = S.watch();
    S.C.start('ride'); const up = await S.until(45, () => S.C.pishi.riding);
    S.close(); deep.push(up ? worst['pishi in BH-22']?.mm || 0 : 'never up');
  }
  assert.ok(deep.every(mm => mm <= MOST), deep.join());
});
test('I sit down while the pets are still on their way here: the house goes on', { skip }, async () => {
  let there = null;
  const S = await stage.house({ me: [8, 11, -0.45], early: (S, wait) => { Object.assign(S.ctx, { mode: 'sit', free: false, seated: true, seat: LAP.seat }); wait(40); there = S.C.pishi.here; } });
  S.close(); assert.equal(there, false);
});
