import { soundsFor, soundsToMake, levelOf, LOOP, WRAP, isReaction, makeCrowd, crowdView, crowdTick, crowdHears, passesSave, FADE } from './pure/matchsound.js';

// The match's stadium: the house held under it, the crowd's bed and its rising and its chant looping, the cries and
// the referee's whistle on top, all through one limiter onto the house's game bus (so the Sound switch and a hidden
// page rule it too). The recordings (web/assets/stadium, credited in its CREDITS.txt) are fetched the first time a
// match opens and kept for the visit.
const FILES = {
  bed: 'assets/stadium/bed.mp3', lift: 'assets/stadium/lift.mp3', chant: 'assets/stadium/chant.mp3', goal: 'assets/stadium/goal.mp3',
  save: 'assets/stadium/save.mp3', ooh: 'assets/stadium/ooh.mp3', against: 'assets/stadium/against.mp3', boo: 'assets/stadium/boo.mp3',
  peep: 'assets/stadium/peep.mp3', out: 'assets/stadium/out.mp3', kickoff: 'assets/stadium/kickoff.mp3', end: 'assets/stadium/end.mp3',
};
const made = new Map();
let busy = null, queue = [];
const waiting = new Set();

// One file at a time, the most needed first, and only while a match wants them. Without its bed the match has no
// stadium (and the house is let back); any other file missing is a cry the crowd goes without.
function pump(ctx) {
  if (busy) return;
  const name = queue.shift();
  if (!name) return;
  busy = name;
  const done = buf => {
    busy = null;
    // Kept only while a match is open: decoded, the twelve are about 50 MB, and the files come back from the cache.
    if (buf && waiting.size) made.set(name, buf);
    if (!buf && name === 'bed') queue = [];
    for (const w of waiting) w(name, !!buf);
    pump(ctx);
  };
  fetch(FILES[name]).then(r => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.status)))).then(b => ctx.decodeAudioData(b)).then(done, () => done(null));
}

// `screen`: 'match' (playing the team or in goal) or 'replay' (the save of the week); `half`: the pitch's half length.
export function makeStadiumSound(sound, { screen = 'match', half = 1 } = {}) {
  const mix = soundsFor(screen), mood = makeCrowd(), names = soundsToMake(screen);
  const loops = {}, live = new Set(), played = [];
  let out = null, lim = null, stopped = false, broken = false, holding = !mix.house, sinceApply = 1, levels = { bed: 0, lift: 0, chant: 0 };
  sound.hold(holding, FADE.houseOut);

  const ctx = () => sound.ctx;
  function ready(name, ok = true) {
    if (!ok) { if (name === 'bed') broken = true; return; }
    if (!stopped && out && name in LOOP && names.includes(name) && !loops[name]) startLoop(name);
  }
  // Wired once the sound has started and is on: the limiter, the stadium faded in, its sounds asked for.
  function wire() {
    const c = ctx(), bus = sound.gameBus();
    out = c.createGain(); out.gain.value = 0;
    lim = c.createDynamicsCompressor();
    lim.threshold.value = -4; lim.knee.value = 4; lim.ratio.value = 6; lim.attack.value = 0.003; lim.release.value = 0.25;
    out.connect(lim).connect(bus);
    out.gain.setTargetAtTime(1, c.currentTime, FADE.stadiumIn);
    waiting.add(ready);
    for (const n of names) if (made.has(n)) ready(n);
    queue = [...new Set([...queue, ...names.filter(n => !made.has(n) && n !== busy)])];
    pump(c);
  }
  function startLoop(name) {
    const c = ctx(), src = c.createBufferSource(), g = c.createGain();
    // The middle of the file loops: it carries WRAP s of its own end before and of its start after.
    src.buffer = made.get(name); src.loop = true; src.loopStart = WRAP; src.loopEnd = WRAP + LOOP[name]; g.gain.value = 0;
    src.connect(g).connect(out);
    src.start(c.currentTime, WRAP + Math.random() * LOOP[name]);
    loops[name] = { src, g, set: -1 };
    apply(0.4);
  }
  // The loops' levels set toward the crowd's, ten times a second at most and only when they have moved.
  function apply(secs = 0.12) {
    const c = ctx();
    for (const [name, l] of Object.entries(loops)) {
      const v = levels[name] * levelOf(name);
      if (Math.abs(v - l.set) > 0.005) { l.set = v; l.g.gain.setTargetAtTime(v, c.currentTime, secs); }
    }
  }
  function play(name, gain, delay) {
    const buf = made.get(name);
    if (!buf || !out) return;
    const c = ctx(), t = c.currentTime + delay, src = c.createBufferSource(), g = c.createGain();
    if (isReaction(name)) for (const s of live) if (s.reaction && t - s.at > 0.5) fade(s, t, 0.25);
    src.buffer = buf; g.gain.value = gain * levelOf(name);
    src.connect(g).connect(out);
    src.start(t);
    const s = { src, g, at: t, reaction: isReaction(name), name };
    live.add(s); played.push(name);
    src.onended = () => { live.delete(s); src.disconnect(); g.disconnect(); };
  }
  function fade(s, t, secs) {
    s.g.gain.cancelScheduledValues(t);
    s.g.gain.setTargetAtTime(0, t, secs);
    try { s.src.stop(t + secs * 6); } catch { /* already stopped */ }
    s.reaction = false;
  }
  function tick(dt, m) {
    if (stopped) return;
    if (broken && holding) { holding = false; sound.hold(false, FADE.houseIn); }
    if (!out) { if (sound.ctx && sound.on) wire(); else return; }
    const view = m ? crowdView(m, half) : { mode: 'play', push: 0, missed: null };
    const now = crowdTick(mood, dt, view, { screen });
    levels = now;
    for (const [name, gain, delay] of now.cues) play(name, gain, delay);
    // Waiting on a penalty, the last cry is let go so the ground goes quiet for it.
    if (view.mode === 'penalty') for (const s of live) if (s.reaction && ctx().currentTime - s.at > 3) fade(s, ctx().currentTime, 0.5);
    if ((sinceApply += dt) >= 0.1) { sinceApply = 0; apply(); }
  }

  return {
    tick,
    hear(e, m) { if (!stopped && out) for (const [name, gain, delay] of crowdHears(mood, e, m)) play(name, gain, delay); },
    // The save of the week moved on from `was` to `now` (frames) while playing: its save cheered as it passes.
    replayed(was, now, saveAt) { if (passesSave(was, now, saveAt)) play('save', 1, 0); },
    // Leaving: the stadium fades out as the house comes back, and nothing more is fetched until a match opens again.
    stop() {
      if (stopped) return;
      stopped = true;
      waiting.delete(ready);
      if (!waiting.size) { queue = []; made.clear(); }
      if (holding) sound.hold(false, FADE.houseIn);
      if (!out) return;
      const c = ctx(), t = c.currentTime, o = out, l = lim;
      o.gain.cancelScheduledValues(t); o.gain.setValueAtTime(o.gain.value, t); o.gain.setTargetAtTime(0, t, FADE.stadiumOut);
      for (const l of Object.values(loops)) l.src.stop(t + FADE.stadiumOut * 8);
      for (const s of live) try { s.src.stop(t + FADE.stadiumOut * 8); } catch { /* already stopped */ }
      for (const l of Object.values(loops)) l.src.onended = () => { l.src.disconnect(); l.g.disconnect(); };
      // Its screen can be held a while after closing, so the stadium lets go of its nodes, and their recordings, itself.
      setTimeout(() => { o.disconnect(); l.disconnect(); out = lim = null; for (const k of Object.keys(loops)) delete loops[k]; live.clear(); }, FADE.stadiumOut * 8000 + 200);
    },
    // For the tests: what is playing and at what level, and what has been fetched.
    get state() { return { wired: !!out, stopped, holding, loops: Object.keys(loops), live: [...live].map(s => s.name), played: [...played], levels: { ...levels }, made: [...made.keys()], broken }; },
  };
}
