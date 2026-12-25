import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { newMatch, stepMatch, startShootout, HALF as PITCH, DT } from '../../web/src/games/pure/football.js';
import { SPOT } from '../../web/src/games/pure/rules.js';
import { soundsToMake, levelOf, LOOP, WRAP, isReaction, makeCrowd, crowdView, crowdTick, crowdHears, passesSave, FADE } from '../../web/src/audio/pure/matchsound.js';

// A stand-in for the browser's sound: every node remembers what it is connected to, every level where it is headed.
function fakeAudio() {
  const param = v => ({ value: v, to: v, setTargetAtTime(x) { this.to = x; }, setValueAtTime(x) { this.value = x; this.to = x; }, cancelScheduledValues() {}, linearRampToValueAtTime(x) { this.to = x; }, exponentialRampToValueAtTime(x) { this.to = x; } });
  const node = extra => ({ outs: [], connect(n) { this.outs.push(n); return n; }, disconnect() { this.cut = true; }, ...extra });
  class Ctx {
    constructor() { this.currentTime = 0; this.sampleRate = 48000; this.state = 'running'; this.destination = node({ name: 'speakers' }); }
    createGain() { return node({ gain: param(1) }); }
    createBiquadFilter() { return node({ frequency: param(350), Q: param(1) }); }
    createOscillator() { return node({ frequency: param(440), start() {} }); }
    createBufferSource() { const n = node({ start(t, at) { this.started = [t, at]; }, stop(t) { this.stopped = t; } }); fakeAudio.sources.push(n); return n; }
    createDynamicsCompressor() { const n = node({ threshold: param(-24), knee: param(30), ratio: param(12), attack: param(0.003), release: param(0.25) }); fakeAudio.limiters.push(n); return n; }
    decodeAudioData() { return Promise.resolve({ duration: 30 }); }
    createBuffer(ch, len) { return { getChannelData: () => new Float32Array(len) }; }
    resume() { return Promise.resolve(); }
    suspend() { return Promise.resolve(); }
  }
  globalThis.window = globalThis;
  globalThis.AudioContext = Ctx;
  globalThis.document = { hidden: false, addEventListener() {} };
  globalThis.addEventListener = () => {};
  globalThis.removeEventListener = () => {};
  fakeAudio.sources = [];
  fakeAudio.limiters = [];
}
// The page's fetch, as a list of what was asked for; `missing` answer 404.
function fakeFetch(missing = []) {
  const asked = [];
  globalThis.fetch = async url => { asked.push(url); return { ok: !missing.includes(url), status: 404, arrayBuffer: async () => new ArrayBuffer(8) }; };
  return asked;
}
const settle = async () => { for (let i = 0; i < 40; i++) await new Promise(r => setImmediate(r)); };
const reaches = (from, to) => from === to || from.outs.some(n => reaches(n, to));

test('the TV\'s menu and every other game keep the house\'s sound; a match, in goal or the save of the week has a stadium instead', async () => {
  // The page finds three through its import map; here a stand-in that does nothing will do.
  const nothing = "class Any { constructor() { return new Proxy(this, { get: (t, k, me) => () => me }); } } export { Any as Vector3, Any as Quaternion };";
  const map = registerHooks({ resolve: (name, from, next) => (name === 'three' ? { url: `data:text/javascript,${encodeURIComponent(nothing)}`, shortCircuit: true } : next(name, from)) });
  const { hasOwnSound } = await import('../../web/src/games/index.js');
  map.deregister();
  assert.equal(hasOwnSound('tv'), false, 'the menu where a mode is picked');
  for (const g of ['match-team', 'match-keeper', 'replay']) assert.equal(hasOwnSound(g), true, g);
  for (const g of ['arcade', 'skills', 'striker', 'holochess', 'backgammon', 'nothing']) assert.equal(hasOwnSound(g), false, g);
});

test('a match holds the house out and lets it back just as it was, the switch untouched', async () => {
  fakeAudio();
  const { Sound } = await import('../../web/sound.js');
  const s = new Sound();
  s.start();
  const master = s.master.gain.value;
  assert.equal(s.held.gain.value, 1);
  s.hold(true, FADE.houseOut);
  assert.equal(s.held.gain.to, 0, 'held out under the match');
  assert.equal(s.master.gain.value, master, 'the house\'s own level is not touched');
  // The switch flicked in the match does not let the house through.
  s.toggle(); s.toggle();
  assert.equal(s.held.gain.to, 0);
  assert.equal(s.master.gain.to, 0.9);
  s.hold(false, FADE.houseIn);
  assert.equal(s.held.gain.to, 1, 'back as it was');
  // The film's hush and the switch work on the master, before the hold; a hidden page after it.
  assert.ok(reaches(s.master, s.held) && reaches(s.held, s.shown) && reaches(s.shown, s.ctx.destination));
});

test('held before the sound has started, it starts held', async () => {
  fakeAudio();
  const { Sound } = await import('../../web/sound.js');
  const s = new Sound();
  s.hold(true, 0.25);
  assert.equal(s.gameBus(), null, 'no bus without sound');
  s.start();
  assert.equal(s.held.gain.value, 0);
  s.hold(false, 0.4);
  assert.equal(s.held.gain.to, 1);
});

test('the stadium goes round the hold but obeys the switch and a hidden page', async () => {
  fakeAudio();
  const { Sound } = await import('../../web/sound.js');
  const s = new Sound();
  s.start();
  const bus = s.gameBus();
  assert.equal(s.gameBus(), bus, 'one bus');
  assert.equal(bus.gain.value, 1);
  assert.ok(reaches(bus, s.shown) && !reaches(bus, s.held) && !reaches(bus, s.master));
  s.toggle();
  assert.equal(bus.gain.to, 0, 'the switch off silences it');
  s.toggle();
  assert.equal(bus.gain.to, 1);
  // Switched off before a match opens: its bus starts silent.
  const t = new Sound();
  t.start(); t.toggle();
  assert.equal(t.gameBus().gain.value, 0);
});

test('what a match fetches, in order: the bed and the kick-off first, the save of the week only its bed and its save', () => {
  const all = soundsToMake('match');
  assert.deepEqual(all.slice(0, 2), ['bed', 'kickoff']);
  assert.ok(all.indexOf('goal') < all.indexOf('against') && all.indexOf('save') < all.indexOf('boo'));
  assert.deepEqual(soundsToMake('replay'), ['bed', 'save']);
  for (const n of all) assert.ok(levelOf(n) > 0 && levelOf(n) <= 1, `${n} has a level`);
  assert.deepEqual(Object.keys(LOOP).sort(), ['bed', 'chant', 'lift']);
  assert.ok(isReaction('goal') && isReaction('boo') && !isReaction('peep') && !isReaction('out') && !isReaction('bed'));
  assert.ok(levelOf('goal') > levelOf('bed') * 1.5, 'a goal is well over the bed');
  assert.ok(levelOf('out') < levelOf('peep') && levelOf('peep') < levelOf('save'), 'the whistles sit under the crowd\'s cries, out of play lightest');
});

const PLAYER = team => ({ team });
const match = (over = {}) => ({ phase: 'play', ball: { x: 0, y: 0 }, owner: null, last: null, pen: null, so: null, clock: 10, shot: null, ...over });
const HALF = 20;

test('the crowd rises as BEHI FC go forward, faster than it settles, and a little when they come at us', () => {
  const c = makeCrowd(() => 0.5);
  const attack = crowdView(match({ ball: { x: 17, y: 0 }, owner: PLAYER(0) }), HALF);
  assert.equal(attack.mode, 'play');
  assert.ok(attack.push > 0.9);
  let up = 0;
  while (c.lift < 0.9) { crowdTick(c, 0.05, attack); up += 0.05; }
  assert.ok(up < 1.2, `up in ${up} s`);
  const back = crowdView(match({ ball: { x: -2, y: 0 }, owner: PLAYER(0) }), HALF);
  let down = 0;
  while (c.lift > 0.1) { crowdTick(c, 0.05, back); down += 0.05; }
  assert.ok(down > up * 2, `down in ${down} s`);
  const theirs = crowdView(match({ ball: { x: -19, y: 0 }, owner: PLAYER(1) }), HALF);
  assert.ok(theirs.push > 0.3 && theirs.push <= 0.45, String(theirs.push));
  assert.equal(crowdView(match({ ball: { x: 5, y: 0 }, owner: PLAYER(1) }), HALF).push, 0);
});

test('stopped play is quieter, a penalty quieter still and without the crowd rising, a goal celebrated', () => {
  const c = makeCrowd(() => 0.5), run = (view, secs) => { let o; for (let t = 0; t < secs; t += 0.05) o = crowdTick(c, 0.05, view); return o; };
  assert.equal(crowdView(match({ phase: 'set' }), HALF).mode, 'stop');
  assert.ok(Math.abs(run({ mode: 'stop', push: 0 }, 4).bed - 0.85) < 0.01);
  c.spike = 1;
  const pen = run(crowdView(match({ phase: 'set', pen: { team: 0, result: null } }), HALF), 4);
  assert.ok(Math.abs(pen.bed - 0.55) < 0.01 && pen.lift < 0.01, JSON.stringify(pen));
  const goal = run(crowdView(match({ phase: 'goal', kickoff: 1 }), HALF), 4);
  assert.ok(goal.lift >= 0.49 && goal.bed > 0.99, 'ours celebrated');
  c.spike = 0.45; c.chanting = 10;
  const conceded = run(crowdView(match({ phase: 'goal', kickoff: 0 }), HALF), 4);
  assert.ok(conceded.lift < 0.01 && Math.abs(conceded.bed - 0.7) < 0.01 && !conceded.chant, `theirs: our end deflated, ${JSON.stringify(conceded)}`);
  assert.equal(crowdView(match({ phase: 'over' }), HALF).mode, 'over');
});

test('the chant comes now and then in quiet play, runs its course, and never through a penalty or a goal', () => {
  const c = makeCrowd(() => 0), quiet = { mode: 'play', push: 0 };
  let first = null;
  for (let t = 0; t < 40 && first === null; t += 0.1) if (crowdTick(c, 0.1, quiet).chant) first = t;
  assert.ok(first > 10 && first < 20, `first chant at ${first} s`);
  let run = 0;
  while (crowdTick(c, 0.1, quiet).chant) run += 0.1;
  assert.ok(run > 18 && run < 21, `ran ${run} s`);
  let next = 0;
  while (!crowdTick(c, 0.1, quiet).chant) next += 0.1;
  assert.ok(next >= 29.9, `next after ${next} s`);
  assert.equal(crowdTick(c, 0.1, { mode: 'penalty', push: 0 }).chant, 0, 'stopped for a penalty');
  c.nextChant = 0;
  assert.equal(crowdTick(c, 0.1, { mode: 'goal', push: 0 }).chant, 0);
  assert.equal(crowdTick(c, 0.1, { mode: 'play', push: 0.9 }).chant, 0, 'not with the ball near their goal');
  assert.deepEqual(crowdTick(makeCrowd(), 0.1, quiet, { screen: 'replay' }), { bed: 0.6, lift: 0, chant: 0, cues: [] }, 'the save of the week: the bed lower, nothing else');
});

test('what the crowd does with each thing that happens', () => {
  const names = cues => cues.map(([n, g]) => `${n}@${g}`).join(' ');
  // Each heard by a crowd that has just seen a shot, as a save or the woodwork always follow one.
  const hear = (e, m = match()) => { const c = makeCrowd(); crowdHears(c, { kind: 'shot', by: PLAYER(0) }, m); return names(crowdHears(c, e, m)); };
  assert.equal(hear({ kind: 'goal', team: 0 }), 'goal@1');
  assert.equal(hear({ kind: 'goal', team: 1 }), 'against@1');
  assert.equal(hear({ kind: 'save', by: PLAYER(0) }), 'save@1', 'our keeper');
  assert.equal(hear({ kind: 'save', by: PLAYER(1) }), 'ooh@0.9', 'theirs, from our shot');
  assert.equal(hear({ kind: 'save', by: PLAYER(0) }, match({ so: {} })), '', 'a shootout\'s saves are its kicks');
  assert.equal(hear({ kind: 'post' }, match({ shot: PLAYER(0) })), '', 'off the woodwork it may still go in: held');
  assert.equal(hear({ kind: 'post' }, match({ last: PLAYER(0) })), '', 'the woodwork with no shot on: a dead ball');
  assert.equal(hear({ kind: 'whistle', for: 'freekick', team: 0 }), 'peep@1');
  assert.equal(hear({ kind: 'offside', by: PLAYER(0) }), 'peep@1');
  assert.equal(hear({ kind: 'kickoff' }), 'kickoff@1');
  assert.equal(hear({ kind: 'kickin', team: 1 }), 'out@1', 'out of play: the short light whistle');
  assert.equal(hear({ kind: 'corner', team: 1 }), 'out@1');
  assert.equal(hear({ kind: 'penalty', team: 0 }), '', 'the ball carried to the spot: no whistle yet');
  const corner = makeCrowd();
  crowdHears(corner, { kind: 'corner', team: 0 }, match());
  assert.equal(corner.spike, 0.5, 'a corner to us lifts the crowd');
  assert.equal(hear({ kind: 'foul', by: PLAYER(1), on: PLAYER(0) }), 'boo@0.5', 'a foul on us');
  assert.equal(hear({ kind: 'foul', by: PLAYER(1), on: PLAYER(0), penalty: true }), '', 'our penalty: the crowd rises instead');
  assert.equal(hear({ kind: 'foul', by: PLAYER(0), on: PLAYER(1), penalty: true }), 'boo@1', 'a penalty against us');
  assert.equal(hear({ kind: 'foul', by: PLAYER(0), on: PLAYER(1), card: 'yellow' }), 'boo@0.7');
  assert.equal(hear({ kind: 'foul', by: PLAYER(0), on: PLAYER(1) }), '', 'our foul, no card: nothing');
  assert.equal(hear({ kind: 'kick', team: 0, result: 'goal' }), 'goal@0.85');
  assert.equal(hear({ kind: 'kick', team: 0, result: 'saved' }), 'ooh@0.9');
  assert.equal(hear({ kind: 'kick', team: 1, result: 'missed' }), 'save@0.9');
  assert.equal(hear({ kind: 'kick', team: 1, result: 'goal' }), 'against@0.85');
  assert.equal(hear({ kind: 'shootout', winner: 0 }), 'goal@1');
  assert.equal(hear({ kind: 'end', won: true }), 'end@1 goal@0.6');
  assert.equal(hear({ kind: 'end', won: false }), 'end@1');
  assert.equal(hear({ kind: 'end', won: true }, match({ so: {} })), '', 'a shootout ends on its own cheer');
  for (const kind of ['pass', 'tackle', 'control', 'bounce', 'net', 'abandoned', 'freekick', 'throw']) assert.equal(hear({ kind, by: PLAYER(0), team: 0 }), '', kind);
  // A shot of ours rises the crowd; wide of the goal, a groan at their goal kick soon after, none long after.
  const c = makeCrowd();
  crowdHears(c, { kind: 'shot', by: PLAYER(0) }, match({ clock: 30 }));
  assert.equal(c.spike, 1);
  assert.equal(names(crowdHears(c, { kind: 'goalkick', team: 1 }, match({ clock: 32 }))), 'out@1 ooh@0.6');
  assert.equal(names(crowdHears(c, { kind: 'goalkick', team: 1 }, match({ clock: 40 }))), 'out@1');
  assert.equal(names(crowdHears(c, { kind: 'goalkick', team: 0 }, match({ clock: 31 }))), 'out@1');
});

test('one cry for each shot, whatever it meets after the first', () => {
  const near = cues => cues.filter(([n]) => n === 'ooh' || n === 'save').map(([n, g]) => `${n}@${g}`);
  // Our penalty, struck at 10 s, goes wide; their goal kick 2.5 s later.
  const a = makeCrowd(() => 0.5), wide = [], pen = { team: 0, result: 'missed' };
  crowdHears(a, { kind: 'shot', by: PLAYER(0) }, match({ clock: 10 }));
  for (let t = 10.5; t < 12.5; t += 0.05) wide.push(...crowdTick(a, 0.05, crowdView(match({ phase: 'pen', pen, clock: t }), HALF)).cues);
  wide.push(...crowdHears(a, { kind: 'goalkick', team: 1 }, match({ clock: 12.5 })));
  assert.deepEqual(near(wide), ['ooh@1'], 'our penalty wide, then their goal kick');
  // Ours off the post and wide.
  const b = makeCrowd(), post = [];
  crowdHears(b, { kind: 'shot', by: PLAYER(0) }, match({ clock: 30 }));
  post.push(...crowdHears(b, { kind: 'post' }, match({ clock: 30.4, shot: PLAYER(0) })), ...crowdHears(b, { kind: 'goalkick', team: 1 }, match({ clock: 30.7 })));
  assert.deepEqual(near(post), ['ooh@1'], 'ours off the post, then wide');
  // Theirs in a shootout off the post and out, and their match penalty off the bar and wide: the relief once, as big
  // as a miss.
  const so = makeCrowd(), kick = [];
  crowdHears(so, { kind: 'shot', by: PLAYER(1) }, match({ so: {}, shot: PLAYER(1) }));
  kick.push(...crowdHears(so, { kind: 'post' }, match({ so: {}, shot: PLAYER(1) })), ...crowdHears(so, { kind: 'kick', team: 1, result: 'missed' }, match({ so: {} })));
  assert.deepEqual(near(kick), ['save@0.9'], 'their shootout kick off the post');
  const p = makeCrowd(), bar = [], theirs = { team: 1, result: 'missed' };
  crowdHears(p, { kind: 'shot', by: PLAYER(1) }, match());
  bar.push(...crowdHears(p, { kind: 'bar' }, match({ phase: 'pen', pen: { team: 1, result: null }, shot: PLAYER(1) })));
  for (let t = 0; t < 1.5; t += 0.05) bar.push(...crowdTick(p, 0.05, crowdView(match({ phase: 'pen', pen: theirs }), HALF)).cues);
  assert.deepEqual(near(bar), ['save@0.8'], 'their penalty off the bar, then wide');
  // The next shot is answered again.
  crowdHears(b, { kind: 'shot', by: PLAYER(0) }, match({ clock: 40 }));
  assert.deepEqual(near(crowdHears(b, { kind: 'save', by: PLAYER(1) }, match({ clock: 40.5 }))), ['ooh@0.9']);
});

test('a shot off the woodwork that goes in is only the goal; one that does not is its cry, once, as soon as it cannot', () => {
  const said = (c, events, ticks = []) => {
    const out = [];
    for (const [e, m] of events) out.push(...crowdHears(c, e, m));
    for (const view of ticks) out.push(...crowdTick(c, 0.05, view).cues);
    return out.map(([n, g]) => `${n}@${g}`).join(' ');
  };
  const shot = (team, over = {}) => { const c = makeCrowd(); crowdHears(c, { kind: 'shot', by: PLAYER(team) }, match({ shot: PLAYER(team), ...over })); return c; };
  const still = Array(40).fill({ mode: 'goal', push: 0, missed: null });
  const ours = match({ shot: PLAYER(0) }), theirs = match({ shot: PLAYER(1) });
  assert.equal(said(shot(0), [[{ kind: 'post' }, ours], [{ kind: 'net' }, ours], [{ kind: 'goal', team: 0 }, ours]], still), 'goal@1', 'ours in off the post: the roar alone, no groan under it');
  assert.equal(said(shot(1), [[{ kind: 'bar' }, theirs], [{ kind: 'bounce' }, theirs], [{ kind: 'goal', team: 1 }, theirs]], still), 'against@1', 'theirs in off the bar: the groan alone, no relief under it');
  const pen = match({ phase: 'pen', pen: { team: 0, result: null }, shot: PLAYER(0) });
  assert.equal(said(shot(0, { phase: 'pen' }), [[{ kind: 'post' }, pen], [{ kind: 'goal', team: 0, penalty: true }, pen]], still), 'goal@1', 'our penalty in off the post');
  const so = match({ so: {}, shot: PLAYER(1) });
  assert.equal(said(shot(1, { so: {} }), [[{ kind: 'post' }, so], [{ kind: 'kick', team: 1, result: 'goal' }, match({ so: {} })]], still), 'against@0.85', 'their shootout kick in off the post');
  assert.equal(said(shot(0), [[{ kind: 'post' }, ours], [{ kind: 'save', by: PLAYER(1) }, ours]]), 'ooh@1', 'ours off the post into their keeper\'s hands: the post\'s ooh, once');
  assert.equal(said(shot(0), [[{ kind: 'bar' }, ours], [{ kind: 'goalkick', team: 1 }, match({ clock: 10.2 })]]), 'ooh@1 out@1', 'ours off the bar and over: the ooh as it goes out');
  const back = said(shot(0), [[{ kind: 'post' }, ours]], [{ mode: 'play', push: 0, missed: null, away: true }]);
  assert.equal(back, 'ooh@1', 'ours off the post and back into play: the ooh as soon as it comes out');
  const held = shot(1), waits = [];
  crowdHears(held, { kind: 'post' }, theirs);
  for (let i = 0; i < 30; i++) waits.push(crowdTick(held, 0.05, { mode: 'play', push: 0, missed: null, away: false }).cues.map(([n, g]) => `${n}@${g}`).join(' '));
  assert.equal(waits.findIndex(Boolean), 19, 'still on the line: the relief after a second at most');
  assert.deepEqual(waits.filter(Boolean), ['save@0.55'], 'their open-play shot off the post: the relief, at its size');
  assert.equal(said(makeCrowd(), [[{ kind: 'post' }, match({ last: PLAYER(0) })], [{ kind: 'goalkick', team: 1 }, match()]]), 'out@1', 'the woodwork with no shot on: nothing of its own');
  // A real one: the engine's shootout (seeded), their kick in off the woodwork; the crowd hears every event and step.
  const seeded = n => () => ((n = (n * 16807) % 2147483647) / 2147483647);
  const m = newMatch(), r = seeded(104729), c = makeCrowd(), cries = [];
  m.score = [1, 1];
  startShootout(m, r);
  let wood = null, scored = null;
  for (let i = 0; i < 20 / DT && scored === null; i++) {
    const ev = stepMatch(m, r);
    for (const [n] of crowdTick(c, DT, crowdView(m, PITCH)).cues) cries.push(n);
    for (const e of ev) {
      if ((e.kind === 'post' || e.kind === 'bar') && m.shot && wood === null) wood = cries.length;
      for (const [n] of crowdHears(c, e, m)) cries.push(n);
      if (wood !== null && e.kind === 'kick') scored = e.result === 'goal' ? cries.length : -1;
    }
  }
  assert.ok(wood !== null && scored > wood, `a kick in off the woodwork (${JSON.stringify({ wood, scored, clock: m.clock })})`);
  assert.deepEqual(cries.slice(wood, scored), ['against'], 'the engine\'s own: the groan alone');
  // The view sees a ball coming back out from the goal it is near, never one going in.
  assert.ok(crowdView(match({ ball: { x: 19.5, y: 1, vx: -3 } }), HALF).away && crowdView(match({ ball: { x: -19.5, y: 1, vx: 3 } }), HALF).away);
  assert.ok(!crowdView(match({ ball: { x: 19.5, y: 1, vx: 3 } }), HALF).away && !crowdView(match(), HALF).away);
});

test('the referee blows for a penalty once its taker and keeper are set, before the kick, once, in a match and a shootout', () => {
  const seeded = n => () => ((n = (n * 16807) % 2147483647) / 2147483647);
  // The match itself, bots only, from the foul's restart to the kick; the crowd hears every event and every step.
  const blows = (m, rand, steps) => {
    const c = makeCrowd(), out = [];
    let live = null, shot = null;
    for (let i = 0; i < steps && shot === null; i++) {
      for (const e of stepMatch(m, rand)) {
        for (const [n] of crowdHears(c, e, m)) if (n === 'peep') out.push(i);
        if (e.kind === 'shot') shot = i;
      }
      if (live === null && m.pen?.live) live = i;
      for (const [n] of crowdTick(c, DT, crowdView(m, PITCH)).cues) if (n === 'peep') out.push(i);
    }
    return { out, live, shot };
  };
  const m = newMatch(), rand = seeded(5), d = 1;
  m.players.forEach((p, i) => { if (p.role !== 'keeper') Object.assign(p, { x: d * (PITCH - SPOT - 3 - (i % 5) * 0.8), y: (i % 5) * 1.6 - 3.2 + (p.team ? 0.8 : 0), vx: 0, vy: 0, act: null, think: 10 }); });
  Object.assign(m.ball, { x: d * (PITCH - SPOT), y: 0 });
  Object.assign(m, { phase: 'stop', wait: DT / 2, next: { kind: 'penalty', team: 0, x: d * (PITCH - SPOT), y: 0 }, owner: null, last: null, pass: null, shot: null });
  const match = blows(m, rand, 20 / DT);
  assert.ok(match.live !== null && match.shot !== null && match.live < match.shot, JSON.stringify(match));
  assert.deepEqual(match.out, [match.live], `a match penalty: one whistle, as it goes live (${JSON.stringify(match)})`);
  const so = newMatch(), r2 = seeded(9);
  so.score = [1, 1];
  startShootout(so, r2);
  const first = blows(so, r2, 30 / DT);
  assert.ok(first.live !== null && first.shot !== null, JSON.stringify(first));
  assert.deepEqual(first.out, [first.live], `a shootout's first kick (${JSON.stringify(first)})`);
});

test('a match\'s penalty that goes wide is heard once, and the save of the week cheers its save only when played through', () => {
  const c = makeCrowd(), pen = { team: 0, result: 'missed' };
  crowdHears(c, { kind: 'shot', by: PLAYER(0) }, match());
  const view = crowdView(match({ phase: 'play', pen }), HALF);
  assert.deepEqual(crowdTick(c, 0.05, view).cues, [['ooh', 1, 0]]);
  assert.deepEqual(crowdTick(c, 0.05, view).cues, []);
  assert.equal(crowdView(match({ pen, so: {} }), HALF).missed, null, 'a shootout\'s are its kicks');
  assert.ok(passesSave(99.2, 100.4, 100));
  assert.ok(!passesSave(100, 101, 100) && !passesSave(98, 99.9, 100), 'not before it, not again after it');
  assert.ok(!passesSave(20, 140, 100), 'a jump over it is not playing through it');
});

// An MP3's length from its Info (or Xing) header: frames of 1152 samples at its rate.
function mp3Secs(b) {
  let i = b.toString('latin1', 0, 3) === 'ID3' ? 10 + ((b[6] << 21) | (b[7] << 14) | (b[8] << 7) | b[9]) : 0;
  const rate = [44100, 48000, 32000][(b[i + 2] >> 2) & 3], tag = b.indexOf('Info', i) >= 0 ? b.indexOf('Info', i) : b.indexOf('Xing', i);
  assert.ok(tag > 0 && tag - i < 64 && b.readUInt32BE(tag + 4) & 1, 'a frame count');
  return (b.readUInt32BE(tag + 8) * 1152) / rate;
}
test('every sound the match plays is a recording the runtime names, the loops the length it loops, all small', () => {
  const root = new URL('../../web/', import.meta.url), runtime = readFileSync(new URL('src/audio/stadium.js', root), 'utf8');
  let bytes = 0;
  for (const n of soundsToMake('match')) {
    const path = `assets/stadium/${n}.mp3`, file = new URL(path, root);
    assert.ok(runtime.includes(`'${path}'`), `${n} named in audio/stadium.js`);
    bytes += statSync(file).size;
    const secs = mp3Secs(readFileSync(file));
    if (n in LOOP) assert.ok(Math.abs(secs - (LOOP[n] + 2 * WRAP)) < 0.1, `${n}: ${secs} s holds its ${LOOP[n]} s loop and the wrap either side`);
    else assert.ok(secs > 1 && secs < 20, `${n}: ${secs} s`);
  }
  assert.ok(bytes < 2e6, `${bytes} bytes`);
});

test('the stadium at work: the house held at once, nothing fetched before the sound starts, the bed first and looped in its middle, the cries once fetched, all let go on leaving, its recordings and its limiter too', async () => {
  fakeAudio();
  const asked = fakeFetch();
  const { Sound } = await import('../../web/sound.js');
  const { makeStadiumSound } = await import('../../web/src/audio/stadium.js?at-work');
  const s = new Sound(), st = makeStadiumSound(s, { screen: 'match', half: 20 });
  assert.equal(s.holding, true, 'the house held as the match opens');
  st.tick(0.02, null);
  await settle();
  assert.deepEqual(asked, [], 'nothing fetched before the visitor turns the sound on');
  st.hear({ kind: 'goal', team: 0 }, null);
  assert.deepEqual(st.state.played, []);
  s.start();
  const house = fakeAudio.sources.length;
  assert.equal(s.held.gain.value, 0, 'started held');
  st.tick(0.02, null);
  await settle();
  assert.deepEqual(asked, soundsToMake('match').map(n => `assets/stadium/${n}.mp3`), 'one at a time, the bed first');
  assert.equal(st.state.wired, true);
  const bed = fakeAudio.sources.slice(house).find(n => n.loop);
  assert.ok(bed && bed.loopStart === WRAP && bed.loopEnd === WRAP + LOOP.bed && bed.started[1] >= WRAP && bed.started[1] < WRAP + LOOP.bed, 'the bed loops its middle, from anywhere in it');
  st.hear({ kind: 'goal', team: 0 }, null);
  st.hear({ kind: 'whistle', for: 'freekick', team: 0 }, null);
  assert.deepEqual(st.state.played, ['goal', 'peep']);
  s.ctx.state = 'interrupted';
  st.hear({ kind: 'goal', team: 0 }, null);
  assert.deepEqual(st.state.played, ['goal', 'peep'], 'nothing saved up while a phone holds the clock');
  s.ctx.state = 'running';
  mock.timers.enable({ apis: ['setTimeout'] });
  st.stop();
  assert.equal(s.holding, false);
  assert.equal(s.held.gain.to, 1, 'the house let back');
  assert.ok(fakeAudio.sources.slice(house).every(n => n.stopped !== undefined), 'every one of its sounds stopped');
  assert.deepEqual(st.state.made, [], 'no recording kept once the match is shut');
  mock.timers.tick(2000);
  mock.timers.reset();
  assert.ok(fakeAudio.limiters.length === 1 && fakeAudio.limiters[0].cut, 'its limiter let go once faded out');
  assert.ok(!st.state.wired && !st.state.loops.length && !st.state.live.length, `nothing of it held after, whoever still holds it: ${JSON.stringify(st.state)}`);
  // Back in: the recordings asked for again (the browser's cache has them), the bed looping as before.
  const again = makeStadiumSound(s, { screen: 'replay', half: 20 });
  again.tick(0.02, null);
  await settle();
  assert.deepEqual(asked.slice(soundsToMake('match').length), ['assets/stadium/bed.mp3', 'assets/stadium/save.mp3']);
  assert.deepEqual(again.state.loops, ['bed']);
  again.stop();
  assert.deepEqual(again.state.made, []);
});

test('without its bed the match has no stadium and the house is let back, and the next match tries again; any other file missing is one cry fewer', async () => {
  fakeAudio();
  fakeFetch(['assets/stadium/bed.mp3']);
  const { Sound } = await import('../../web/sound.js');
  const { makeStadiumSound } = await import('../../web/src/audio/stadium.js?no-bed');
  const s = new Sound();
  s.start();
  const st = makeStadiumSound(s, { screen: 'match', half: 20 });
  st.tick(0.02, null);
  await settle();
  st.tick(0.02, null);
  assert.ok(st.state.broken && !s.holding && s.held.gain.to === 1, JSON.stringify(st.state));
  st.stop();
  const retried = fakeFetch();
  const next = makeStadiumSound(s, { screen: 'match', half: 20 });
  next.tick(0.02, null);
  await settle();
  next.tick(0.02, null);
  assert.ok(!next.state.broken && next.state.loops.includes('bed') && s.holding && retried[0] === 'assets/stadium/bed.mp3', `the next match: ${JSON.stringify({ ...next.state, retried })}`);
  next.stop();
  fakeAudio();
  const asked = fakeFetch(['assets/stadium/goal.mp3']);
  const { makeStadiumSound: make } = await import('../../web/src/audio/stadium.js?no-goal');
  const t = new Sound();
  t.start();
  const one = make(t, { screen: 'match', half: 20 });
  one.tick(0.02, null);
  await settle();
  one.hear({ kind: 'goal', team: 0 }, null);
  assert.ok(!one.state.broken && one.state.loops.includes('bed') && t.holding && asked.length === soundsToMake('match').length && !one.state.played.length);
  one.stop();
});

test('a bed that never answers is given up after a minute, and the house is let back', async t => {
  fakeAudio();
  const { Sound } = await import('../../web/sound.js');
  const { makeStadiumSound } = await import('../../web/src/audio/stadium.js?hangs');
  globalThis.fetch = (url, { signal }) => new Promise((_, no) => signal.addEventListener('abort', () => no(signal.reason)));
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const s = new Sound();
  s.start();
  const st = makeStadiumSound(s, { screen: 'match', half: 20 });
  st.tick(0.02, null);
  t.mock.timers.tick(59000); await settle(); st.tick(0.02, null);
  assert.ok(!st.state.broken && s.holding);
  t.mock.timers.tick(1000); await settle(); st.tick(0.02, null);
  assert.ok(st.state.broken && !s.holding, JSON.stringify(st.state));
  st.stop();
});
