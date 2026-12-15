// The TV match's stadium sound in a real Chrome, on the house: nothing plays before the visitor asks; the TV's menu
// keeps the house's sound; a match holds the house out (its own level untouched) and brings the crowd in, its sounds
// asked for only then; a goal roars over the bed; the match's sound button is the house's switch; closing fades the
// stadium out and lets the house back as it was; a match with the sound never started makes nothing and plays nothing;
// the save of the week has the bed lower and cheers its save when played through, never on a jump; each stoppage's
// event is heard as its whistle; a real goal of ours roars without the house's horn, a real goal of theirs groans and
// our end goes quiet; on a first visit nothing of the stadium is asked for before a match opens; a match closed while
// loading starts nothing after, a hidden page silences it all, and five times in and out leaves no audio held. The
// browser stays silent (test/quiet.js): the levels are read off the sound's own nodes.
//   LOFT_URL=http://127.0.0.1:8866 node test/matchsound.js [outdir] [parts]
// Parts: load, match, unstarted, closed, replay, cycles.
const pw = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const { launch } = require('./quiet');
const BASE = process.env.LOFT_URL || 'http://127.0.0.1:8810';
const ONLY = process.argv[3] || 'load,match,unstarted,closed,replay,cycles';
const want = part => ONLY.split(',').includes(part);
const WHICH = process.env.BROWSER || 'chromium';
let fails = 0;
const check = (name, ok, detail = '') => { if (!ok) fails++; console.log(`${name}${detail ? ': ' + detail : ''} ${ok ? 'PASS' : 'FAIL'}`); };
const OUTSIDE = /youtube|google|gstatic|ytimg|ggpht|doubleclick|open-meteo|profile-art/;
const STADIUM = /\/audio\/stadium\.js|\/audio\/pure\/matchsound\.js|\/assets\/stadium\//;

async function open(b, { keeper = false } = {}) {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
  await ctx.addInitScript(() => performance.setResourceTimingBufferSize(5000));
  const p = await ctx.newPage(), errs = [];
  p.on('pageerror', e => errs.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/favicon|compute-pressure/.test(m.text()) && !OUTSIDE.test(m.text()) && !OUTSIDE.test(m.location()?.url || '')) errs.push(m.text().slice(0, 200)); });
  p.on('response', r => { if (r.status() >= 400 && !OUTSIDE.test(r.url())) errs.push(`http ${r.status()} ${r.url().slice(0, 140)}`); });
  await p.goto(`${BASE}/?auto&matchday=off&q=high`);
  await p.waitForFunction(k => window.__loft && (!k || window.__keeper) && __loft.renderer.info.render.calls > 0, keeper, { timeout: 120000 });
  return { ctx, p, errs };
}
// Taps on a node's output: its loudness (RMS, dB) over `ms`, read off the node itself (the speakers get nothing).
const TAP = () => {
  window.__tap = node => { const s = __loft.sound, a = s.ctx.createAnalyser(); a.fftSize = 2048; node.connect(a); return a; };
  window.__level = (a, ms) => new Promise(done => {
    const buf = new Float32Array(a.fftSize); let sum = 0, n = 0;
    const t = setInterval(() => { a.getFloatTimeDomainData(buf); for (const x of buf) { sum += x * x; n++; } }, 40);
    setTimeout(() => { clearInterval(t); done(n ? 10 * Math.log10(sum / n + 1e-12) : -120); }, ms);
  });
};
const level = (p, which, ms = 800) => p.evaluate(([w, ms]) => __level(window.__taps[w], ms), [which, ms]);
// The stadium's own modules and recordings the page has asked for.
const stadiumAsked = p => p.evaluate(() => performance.getEntriesByType('resource').filter(r => /audio\/(stadium|pure\/matchsound)\.js|assets\/stadium\/\w+\.mp3/.test(r.name)).map(r => r.name.replace(/^.*\//, '')));
// One goal staged in the match itself (as test/match.js stages it), stepped by hand until it is in: ours or theirs.
const score = (p, them) => p.evaluate(them => {
  // Seeded as test/match.js seeds its draws, and the page's own put back after.
  const rand = Math.random;
  let s = 11; Math.random = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  try {
    const M = __m3d, m = M.m, side = them ? 1 : 0, was = m.score[side];
    M.pause();
    const by = m.squad.find(q => q.team === side && q.num === (them ? 9 : 22)), mate = m.squad.find(q => q.team === side && q.num === (them ? 11 : 10)), d = them ? -1 : 1;
    // A goal of the match's own just before is played out first: its celebration and replay would take these frames.
    for (let i = 0; i < 1800 && (M.goalReplay || m.phase === 'goal'); i++) M.frame(1 / 30);
    const still = () => { for (const q of m.squad) Object.assign(q, { tx: q.x, ty: q.y, vx: 0, vy: 0, think: 1, cool: 1 }); for (const k of m.squad) if (k.role === 'keeper' && k.team !== side) Object.assign(k, { y: 2.4 }); };
    Object.assign(by, { x: d * 17.6, y: -1.4, face: them ? Math.PI : 0, act: null });
    Object.assign(m, { phase: 'play', set: null, next: null, pen: null, call: null, toShow: [], wait: 0, owner: by, hands: false, last: by, pass: null, shot: null });
    Object.assign(m.ball, { x: d * 18.0, y: -1.4, z: 0.11, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0 });
    for (let i = 0; i < 156; i++) { still(); M.frame(1 / 30); }
    Object.assign(m, { owner: null, last: by, kick: { by, x: d * 17.8, y: -1.3, speed: 22.5, at: m.clock }, passer: mate, shot: { team: side, by, t: 0 } });
    Object.assign(m.ball, { x: d * 18.4, y: -1.3, z: 0.4, vx: d * 11, vy: 0.3, vz: 0.6, wx: 0, wy: 0, wz: 0 });
    for (let i = 0; i < 120 && m.score[side] === was; i++) M.frame(1 / 30);
    return { in: m.score[side] === was + 1, phase: m.phase, kickoff: m.kickoff };
  } finally { Math.random = rand; }
}, them);
const openMode = async (p, title) => {
  await p.evaluate(() => __loft.act('tv'));
  await p.waitForSelector('.tv-menu');
  await p.locator('.tv-mode', { hasText: title }).locator('button').click();
  await p.waitForFunction(() => window.__m3d?.crowd !== undefined, null, { timeout: 30000 });
};

(async () => {
  const b = await launch(pw[WHICH], WHICH === 'chromium' ? { channel: 'chrome' } : {});
  try {
    if (want('load')) {
      // A first visit as a visitor makes it: the door, the story played then skipped, in, the TV's menu. Every request
      // the page makes is logged; the stadium's are asked for only once a match opens.
      const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
      const p = await ctx.newPage(), asked = [], errs = [];
      p.on('pageerror', e => errs.push(e.message));
      p.on('request', r => asked.push(r.url()));
      const stadium = () => asked.filter(u => STADIUM.test(u)).map(u => u.replace(/^.*\//, ''));
      await p.goto(`${BASE}/?q=low&matchday=off`);
      await p.waitForFunction(() => document.querySelector('#film.ready') && document.querySelector('#enter.ready'), null, { timeout: 90000 });
      await p.keyboard.press('k');
      await p.waitForFunction(() => { const v = document.querySelector('.video.film video'); return v && v.currentTime > 3; }, null, { timeout: 30000 });
      const film = stadium(), atFilm = asked.length;
      await p.keyboard.down(' '); await p.waitForTimeout(1300); await p.keyboard.up(' ');
      await p.waitForFunction(() => !document.querySelector('.video.film') && __loft.mode === 'walk', null, { timeout: 15000 });
      await p.waitForTimeout(4000);
      const inside = stadium(), atHouse = asked.length;
      await p.evaluate(() => __loft.act('tv'));
      await p.waitForSelector('.tv-menu');
      await p.waitForTimeout(1500);
      const menu = stadium();
      check('first visit: nothing of the stadium asked for by the door, the story, the house or the TV menu', !film.length && !inside.length && !menu.length, `${atFilm} requests by the story, ${atHouse} inside, ${asked.length} at the menu; ${[...film, ...inside, ...menu].join()}`);
      await p.locator('.tv-mode', { hasText: 'Play the match' }).locator('button').click();
      await p.waitForFunction(() => window.__m3d?.crowd?.state.made.length === 12, null, { timeout: 60000 });
      const opened = stadium(), mp3 = opened.filter(n => n.endsWith('.mp3'));
      check('a match opens: its two modules, then its twelve recordings, the bed first, each once', opened.includes('stadium.js') && opened.includes('matchsound.js') && mp3[0] === 'bed.mp3' && mp3.length === 12 && new Set(mp3).size === 12, opened.join());
      await p.keyboard.press('Escape');
      await p.waitForTimeout(500);
      check('first visit: no error', errs.length === 0, errs.slice(0, 3).join(' | '));
      await ctx.close();
    }

    if (want('match')) {
      const { ctx, p, errs } = await open(b);
      await p.evaluate(TAP);
      check('nothing plays before the visitor asks', await p.evaluate(() => __loft.sound.ctx === null));
      await p.click('#snd');
      await p.waitForFunction(() => __loft.sound.ctx?.state === 'running', null, { timeout: 10000 });
      await p.evaluate(() => { window.__taps = { house: __tap(__loft.sound.held), bus: null }; });
      // The house comes up a moment after its clock starts, later on a busy machine: read once it is there.
      for (const t = Date.now(); Date.now() - t < 15000 && (await level(p, 'house', 200)) <= -70;);
      const houseBefore = await level(p, 'house');
      check('the house sounds once the visitor turns it on', houseBefore > -70, `${houseBefore.toFixed(1)} dB`);
      await p.evaluate(() => __loft.act('tv'));
      await p.waitForSelector('.tv-menu');
      await p.waitForTimeout(700);
      const menu = await p.evaluate(() => ({ held: __loft.sound.held.gain.value, holding: __loft.sound.holding }));
      const houseMenu = await level(p, 'house');
      check('the TV menu keeps the house sound', menu.held > 0.99 && !menu.holding && Math.abs(houseMenu - houseBefore) < 6, `${JSON.stringify(menu)} ${houseMenu.toFixed(1)} dB`);
      const atMenu = await stadiumAsked(p);
      check('the stadium is not loaded at the menu', atMenu.length === 0, atMenu.join());
      const masterBefore = await p.evaluate(() => __loft.sound.master.gain.value);
      await p.locator('.tv-mode', { hasText: 'Play the match' }).locator('button').click();
      await p.waitForFunction(() => window.__m3d?.crowd, null, { timeout: 30000 });
      await p.waitForTimeout(1500);
      const held = await p.evaluate(() => ({ held: __loft.sound.held.gain.value, master: __loft.sound.master.gain.value }));
      check('in the match the house is held out, its own level untouched', held.held < 0.01 && Math.abs(held.master - masterBefore) < 1e-6, JSON.stringify(held));
      const asked = await stadiumAsked(p);
      check('the stadium loads once the match opens, the bed first', asked.includes('stadium.js') && asked.includes('matchsound.js') && asked.find(n => n.endsWith('.mp3')) === 'bed.mp3', asked.join());
      const t0 = Date.now();
      await p.waitForFunction(() => __m3d.crowd.state.loops.includes('bed'), null, { timeout: 60000 });
      const bedIn = Date.now() - t0;
      await p.evaluate(() => { __taps.bus = __tap(__loft.sound.gameBus()); });
      await p.waitForTimeout(1500);
      const houseMatch = await level(p, 'house'), bed = await level(p, 'bus', 1500);
      check('the crowd is murmuring, the house silent under it', bed > -45 && houseMatch < -90, `bed ${bed.toFixed(1)} dB (in ${bedIn} ms after the match opened), house ${houseMatch.toFixed(1)} dB`);
      await p.waitForFunction(() => __m3d.ready, null, { timeout: 120000 });
      await p.waitForTimeout(500);
      const kicked = await p.evaluate(() => __m3d.crowd.state.played);
      check('the referee blows for the kick-off', kicked.includes('kickoff'), kicked.join());
      // What the match itself tells the crowd, for 12 s of play.
      await p.evaluate(() => { const c = __m3d.crowd, hear = c.hear; window.__heard = []; c.hear = (e, m) => { __heard.push(e.kind); return hear(e, m); }; });
      await p.waitForTimeout(12000);
      const heard = await p.evaluate(() => [...new Set(__heard)]);
      check('the match\'s events reach the crowd', heard.length > 0, heard.join(','));
      await p.waitForFunction(() => __m3d.crowd.state.made.length === 12, null, { timeout: 60000 });
      // Measured from a held moment, every cry of the 12 s of play gone.
      await p.evaluate(() => __m3d.pause());
      await p.waitForFunction(() => !__m3d.crowd.state.live.length, null, { timeout: 30000 });
      await p.waitForTimeout(2000);
      const calm = await level(p, 'bus', 1200);
      await p.evaluate(() => __m3d.crowd.hear({ kind: 'goal', team: 0 }, __m3d.m));
      await p.waitForTimeout(300);
      const roar = await level(p, 'bus', 2000), live = await p.evaluate(() => __m3d.crowd.state.live);
      check('a goal roars well over the bed', live.includes('goal') && roar - calm > 5, `${calm.toFixed(1)} -> ${roar.toFixed(1)} dB`);
      // Made-up events in the match's shapes: this proves each maps to its whistle, not that the match sends them.
      const whistles = await p.evaluate(() => {
        const c = __m3d.crowd, m = __m3d.m, said = [], kinds = [
          { kind: 'whistle', for: 'freekick', team: 1 }, { kind: 'offside', by: { team: 1 } }, { kind: 'whistle', for: 'penalty', team: 0 },
          { kind: 'kickin', team: 0 }, { kind: 'goalkick', team: 1 }, { kind: 'corner', team: 1 }, { kind: 'end', won: false }];
        for (const e of kinds) { const n = c.state.played.length; c.hear(e, m); said.push(`${e.kind}:${c.state.played.slice(n).filter(x => ['peep', 'out', 'end'].includes(x)).join('+')}`); }
        return said;
      });
      check('each stoppage\'s event, in the match\'s shape, is heard as its whistle', whistles.join() === 'whistle:peep,offside:peep,whistle:peep,kickin:out,goalkick:out,corner:out,end:end', whistles.join());
      // A real goal of ours, through the match: the crowd's roar, the house's goal kept but not its horn.
      await p.evaluate(() => {
        const a = __loft.audio.sfx, w = __loft.world, horn = a.goalHorn, goal = w.goal;
        window.__house = { horn: 0, goal: 0 };
        a.goalHorn = (...x) => { __house.horn++; return horn.apply(a, x); };
        w.goal = (...x) => { __house.goal++; return goal.apply(w, x); };
      });
      const n0 = await p.evaluate(() => __m3d.crowd.state.played.length);
      const ours = await score(p, false);
      await p.waitForTimeout(2500);
      const afterOurs = await p.evaluate(n => ({ played: __m3d.crowd.state.played.slice(n), levels: __m3d.crowd.state.levels, house: { ...__house } }), n0);
      check('our goal in the match: the crowd roars and stays up, the house counts it without its horn', ours.in && afterOurs.played.includes('goal') && afterOurs.levels.lift > 0.45 && afterOurs.house.goal === 1 && afterOurs.house.horn === 0, JSON.stringify({ ours, ...afterOurs }));
      const n1 = await p.evaluate(() => __m3d.crowd.state.played.length);
      const theirs = await score(p, true);
      await p.waitForTimeout(3000);
      const afterTheirs = await p.evaluate(n => ({ played: __m3d.crowd.state.played.slice(n), levels: __m3d.crowd.state.levels, loops: __m3d.crowd.state.loops }), n1);
      check('their goal: the groan, our end deflated and not singing', theirs.in && afterTheirs.played.includes('against') && !afterTheirs.played.includes('goal') && afterTheirs.levels.lift < 0.05 && Math.abs(afterTheirs.levels.bed - 0.7) < 0.05 && afterTheirs.levels.chant === 0, JSON.stringify({ theirs, ...afterTheirs }));
      await p.evaluate(() => __m3d.pause(false));
      // The match's own sound button is the house's switch.
      const btn = p.locator('.g-snd');
      const icon = () => btn.evaluate(b => [...b.querySelectorAll('svg')].map(s => `${s.getAttribute('class')}:${getComputedStyle(s).display !== 'none' && s.getBoundingClientRect().width === 18}`).join());
      check('the match has a sound button, on, with the house\'s speaker', (await btn.count()) === 1 && (await btn.getAttribute('aria-pressed')) === 'true' && (await icon()) === 'i-off:false,i-on:true', await icon());
      await btn.click();
      await p.waitForTimeout(600);
      const off = await p.evaluate(() => ({ on: __loft.sound.on, bus: __loft.sound.bus.gain.value, house: document.getElementById('snd').classList.contains('on') }));
      check('switched off in the match: the stadium silent, the house button off too', !off.on && off.bus < 0.01 && !off.house && (await btn.getAttribute('aria-pressed')) === 'false' && (await icon()) === 'i-off:true,i-on:false', `${JSON.stringify(off)} ${await icon()}`);
      await btn.click();
      await p.waitForTimeout(600);
      const on = await p.evaluate(() => ({ on: __loft.sound.on, bus: __loft.sound.bus.gain.value, held: __loft.sound.held.gain.value }));
      check('switched back on: the stadium back, the house still held', on.on && on.bus > 0.99 && on.held < 0.01, JSON.stringify(on));
      await p.evaluate(() => { window.__crowd = __m3d.crowd; });
      await p.keyboard.press('Escape');
      await p.waitForTimeout(2500);
      const after = await p.evaluate(() => ({ held: __loft.sound.held.gain.value, master: __loft.sound.master.gain.value, st: __crowd.state, overlay: !!document.querySelector('.g-overlay') }));
      const houseAfter = await level(p, 'house'), busAfter = await level(p, 'bus');
      check('closed: the house back just as it was', !after.overlay && after.held > 0.99 && Math.abs(after.master - masterBefore) < 1e-6 && Math.abs(houseAfter - houseBefore) < 6, `${JSON.stringify({ held: after.held, master: after.master })} ${houseAfter.toFixed(1)} dB`);
      check('closed: the stadium faded out and stopped, no recording kept', after.st.stopped && !after.st.made.length && busAfter < -90, `${busAfter.toFixed(1)} dB, ${after.st.made.length} kept`);
      // Straight back in: the recordings asked for again (the browser's cache has them), the bed there at once.
      const t1 = Date.now();
      await openMode(p, 'Play in goal');
      await p.waitForFunction(() => __m3d.crowd.state.loops.includes('bed'), null, { timeout: 30000 });
      const second = Date.now() - t1, asked2 = (await stadiumAsked(p)).filter(n => n.endsWith('.mp3')).length;
      await p.waitForTimeout(1500);
      const inGoal = await p.evaluate(() => __loft.sound.held.gain.value);
      check('in goal, a second time: the house held, the bed back at once, its recordings asked for again', inGoal < 0.01 && second < 4000 && asked2 > 12, `held ${inGoal.toFixed(3)}, ${second} ms, ${asked2} asked in all`);
      await p.keyboard.press('Escape');
      await p.waitForTimeout(2500);
      check('closed again: the house back', (await p.evaluate(() => __loft.sound.held.gain.value)) > 0.99);
      check('no error', errs.length === 0, errs.slice(0, 3).join(' | '));
      await ctx.close();
    }

    if (want('unstarted')) {
      const { ctx, p, errs } = await open(b);
      await openMode(p, 'Play the match');
      await p.waitForFunction(() => __m3d.ready, null, { timeout: 120000 });
      await p.waitForTimeout(1500);
      const st = await p.evaluate(() => ({ ctx: !!__loft.sound.ctx, holding: __loft.sound.holding, ...__m3d.crowd.state }));
      check('sound never started: the match makes and plays nothing', !st.ctx && st.holding && !st.wired && st.made.length === 0, JSON.stringify(st));
      await p.keyboard.press('Escape');
      await p.waitForTimeout(300);
      await p.click('#snd');
      await p.waitForFunction(() => __loft.sound.ctx?.state === 'running', null, { timeout: 10000 });
      const later = await p.evaluate(() => ({ holding: __loft.sound.holding, held: __loft.sound.held.gain.value }));
      check('turned on after the match: the house is not held', !later.holding && later.held === 1, JSON.stringify(later));
      check('no error', errs.length === 0, errs.slice(0, 3).join(' | '));
      await ctx.close();
    }

    if (want('closed')) {
      // Never a sound with the match shut or the page hidden. Its bed held back by the network, the match is closed
      // while its stadium is still loading: nothing starts when the bed arrives. Then a match playing and the page
      // hidden: all silent, the sound's clock stopped; shown again, the stadium back and the house still held under it.
      const { ctx, p, errs } = await open(b);
      await p.evaluate(TAP);
      await p.route('**/assets/stadium/bed.mp3', async r => { await new Promise(done => setTimeout(done, 2000)); await r.continue(); });
      await p.click('#snd');
      await p.waitForFunction(() => __loft.sound.ctx?.state === 'running', null, { timeout: 10000 });
      await openMode(p, 'Play the match');
      await p.waitForFunction(() => __m3d.crowd.state.wired, null, { timeout: 10000 });
      await p.evaluate(() => { window.__gone = __m3d.crowd; window.__taps = { bus: __tap(__loft.sound.gameBus()) }; });
      const early = await p.evaluate(() => __gone.state.loops.length);
      await p.keyboard.press('Escape');
      await p.waitForTimeout(4000);
      const gone = await p.evaluate(() => ({ ...__gone.state, held: __loft.sound.held.gain.value, overlay: !!document.querySelector('.g-overlay') }));
      const quiet = await level(p, 'bus');
      check('closed while still loading: its bed arrives, is not kept and nothing starts, the house back', early === 0 && !gone.overlay && gone.stopped && !gone.made.length && !gone.loops.length && !gone.live.length && gone.held > 0.99 && quiet < -90,
        `${quiet.toFixed(1)} dB, ${JSON.stringify({ early, made: gone.made, loops: gone.loops, live: gone.live, held: gone.held })}`);
      await p.unroute('**/assets/stadium/bed.mp3');
      await openMode(p, 'Play the match');
      await p.waitForFunction(() => __m3d.ready && __m3d.crowd.state.loops.includes('bed'), null, { timeout: 120000 });
      await p.evaluate(() => { __m3d.pause(); __taps.out = __tap(__loft.sound.shown); });
      // The crowd goes on while paused (a chant may start), so what comes out is read against what goes in, together.
      const both = () => Promise.all([level(p, 'bus'), level(p, 'out')]);
      await p.waitForFunction(() => !__m3d.crowd.state.live.length, null, { timeout: 30000 });
      const [busBefore, playing] = await both();
      const hide = v => p.evaluate(v => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => v }); document.dispatchEvent(new Event('visibilitychange')); }, v);
      await hide(true);
      await p.waitForTimeout(800);
      const hid = await p.evaluate(() => ({ shown: __loft.sound.shown.gain.value, clock: __loft.sound.ctx.state }));
      check('the page hidden in a match: all silent, the sound\'s clock stopped', hid.shown < 0.01 && hid.clock === 'suspended', `${JSON.stringify(hid)}, ${playing.toFixed(1)} dB before`);
      await hide(false);
      await p.waitForTimeout(1200);
      const shown = await p.evaluate(() => ({ shown: __loft.sound.shown.gain.value, clock: __loft.sound.ctx.state, held: __loft.sound.held.gain.value }));
      const [busAgain, again] = await both();
      check('shown again: the stadium back as loud, the house still held', shown.shown > 0.99 && shown.clock === 'running' && shown.held < 0.01 && again > -50 && Math.abs(again - busAgain) < 1 && Math.abs(playing - busBefore) < 1,
        `${JSON.stringify(shown)}, the stadium in -> out ${busBefore.toFixed(1)} -> ${playing.toFixed(1)} dB before, ${busAgain.toFixed(1)} -> ${again.toFixed(1)} dB after`);
      await p.keyboard.press('Escape');
      await p.waitForTimeout(2500);
      check('closed: the house back', (await p.evaluate(() => __loft.sound.held.gain.value)) > 0.99);
      check('no error', errs.length === 0, errs.slice(0, 3).join(' | '));
      await ctx.close();
    }

    if (want('replay')) {
      const { ctx, p, errs } = await open(b, { keeper: true });
      await p.click('#snd');
      await p.waitForFunction(() => __loft.sound.ctx?.state === 'running', null, { timeout: 10000 });
      await openMode(p, 'Save of the week');
      await p.waitForFunction(() => __m3d.ready && __m3d.clip && __m3d.crowd.state.made.includes('save') && __m3d.crowd.state.loops.includes('bed'), null, { timeout: 180000 });
      const st = await p.evaluate(() => ({ held: __loft.sound.held.gain.value, ...__m3d.crowd.state }));
      check('the save of the week: the house held, the bed lower, nothing else looping', st.held < 0.01 && st.levels.bed === 0.6 && st.loops.join() === 'bed', JSON.stringify({ held: st.held, levels: st.levels, loops: st.loops }));
      const saves = () => p.evaluate(() => __m3d.crowd.state.played.filter(n => n === 'save').length);
      await p.evaluate(() => { __m3d.rplaying = false; });
      const n0 = await saves();
      await p.evaluate(() => { __m3d.rt = __m3d.clip.saveAt - 1; __m3d.rplaying = true; });
      await p.waitForTimeout(800);
      const n1 = await saves();
      check('played through its save, the crowd cheers it', n1 === n0 + 1, `${n0} -> ${n1}`);
      await p.evaluate(() => { __m3d.rt = 0; });
      await p.waitForTimeout(100);
      await p.evaluate(() => { __m3d.rt = __m3d.clip.saveAt + 20; });
      await p.waitForTimeout(500);
      check('a jump past it does not', (await saves()) === n1);
      await p.keyboard.press('Escape');
      await p.waitForTimeout(2500);
      check('closed: the house back', (await p.evaluate(() => __loft.sound.held.gain.value)) > 0.99);
      check('no error', errs.length === 0, errs.slice(0, 3).join(' | '));
      await ctx.close();
    }

    if (want('cycles')) {
      // In and out of the three match modes five times: the page's sound nodes and decoded recordings, counted in its
      // heap after a collection, come back to where they were after the first match (its game bus stays for the visit).
      const { ctx, p, errs } = await open(b);
      const cdp = await ctx.newCDPSession(p);
      await cdp.send('HeapProfiler.enable');
      const KINDS = ['AudioBuffer', 'AudioBufferSourceNode', 'GainNode', 'DynamicsCompressorNode'];
      const count = async () => {
        for (let i = 0; i < 2; i++) { await cdp.send('HeapProfiler.collectGarbage'); await p.waitForTimeout(300); }
        const out = {};
        for (const k of KINDS) {
          const { result: proto } = await cdp.send('Runtime.evaluate', { expression: `${k}.prototype`, objectGroup: 'count' });
          const { objects } = await cdp.send('Runtime.queryObjects', { prototypeObjectId: proto.objectId, objectGroup: 'count' });
          out[k] = (await cdp.send('Runtime.callFunctionOn', { objectId: objects.objectId, functionDeclaration: 'function () { return this.length; }', returnByValue: true })).result.value;
          // The list found holds what it found until let go.
          await cdp.send('Runtime.releaseObjectGroup', { objectGroup: 'count' });
        }
        return out;
      };
      const visit = async title => {
        await openMode(p, title);
        await p.waitForFunction(() => __m3d.crowd.state.loops.includes('bed'), null, { timeout: 120000 });
        await p.waitForTimeout(1000);
        const t0 = Date.now();
        await p.keyboard.press('Escape');
        // Waited for, not timed: how soon a close lands depends on what the page is still busy with.
        await p.waitForFunction(() => !__loft.sound.holding && __loft.sound.held.gain.value > 0.99, null, { timeout: 6000 }).catch(() => {});
        return p.evaluate(ms => ({ held: __loft.sound.held.gain.value, holding: __loft.sound.holding, ms }), Date.now() - t0);
      };
      const same = (a, b) => KINDS.every(k => a[k] === b[k]);
      // The browser lets audio go some seconds late and the house's own short sounds come and go: the floor of a quiet spell
      // is where things rest, and each round must come back down to it.
      const floor = async () => { const f = await count(); for (let i = 0; i < 10; i++) { const n = await count(); for (const k of KINDS) f[k] = Math.min(f[k], n[k]); } return f; };
      const backTo = async want => { let n; for (let i = 0; i < 12; i++) if (same((n = await count()), want)) return { ...n, tries: i + 1 }; return { ...n, tries: 'never' }; };
      await p.click('#snd');
      await p.waitForFunction(() => __loft.sound.ctx?.state === 'running', null, { timeout: 10000 });
      const before = await count();
      await visit('Play the match');
      const base = await floor(), rounds = [], back = [];
      for (let i = 0; i < 5; i++) {
        for (const title of ['Play the match', 'Play in goal', 'Save of the week']) back.push(await visit(title));
        rounds.push(await backTo(base));
      }
      check('in and out five times: sound nodes and recordings back where they were each time', rounds.every(r => same(r, base)),
        `before any match ${JSON.stringify(before)}, after the first ${JSON.stringify(base)}, then ${rounds.map(r => `${KINDS.map(k => r[k]).join('/')} (${r.tries})`).join(' ')}`);
      check('and the house let back after every one', back.every(h => h.held > 0.99 && !h.holding), `within ${Math.max(...back.map(h => h.ms))} ms ${JSON.stringify(back.filter(h => h.held <= 0.99 || h.holding))}`);
      check('no error', errs.length === 0, errs.slice(0, 3).join(' | '));
      await ctx.close();
    }
  } finally {
    await b.close();
  }
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
