// Pishi, Jessi, BH-22's fan, the pen and the treat jar as recordings, in the real house: fetched only once the house is
// up and its sound on, one at a time; every moment plays the recording he picked for it, from where the animal is; the
// howls follow the recording's own length (failed before: a new one every 1.9 s, over a 3.6 s howl); how loud, how far
// and which side, rendered offline; the purr's loop without a seam; the Sound switch; and the house without its
// recordings. The browser stays silent (test/quiet.js).
//   LOFT_URL=http://127.0.0.1:8895 node test/residentsound.js [parts]      BROWSER=firefox (the test WebKit has no Web Audio)
// Parts: load, moments, purr, howl, levels (Chrome only), seam, mute, blocked.
const fs = require('fs'), path = require('path');
const pw = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const { launch } = require('./quiet');
const BASE = process.env.LOFT_URL || 'http://127.0.0.1:8810';
const WHICH = process.env.BROWSER || 'chromium';
const ONLY = process.argv[2] || 'load,moments,purr,howl,levels,seam,mute,blocked';
const want = part => ONLY.split(',').includes(part);
let fails = 0;
const check = (name, ok, detail = '') => { if (!ok) fails++; console.log(`${name}${detail ? ': ' + detail : ''} ${ok ? 'PASS' : 'FAIL'}`); };
const OUTSIDE = /youtube|google|gstatic|ytimg|ggpht|doubleclick|open-meteo|espn|profile-art/;
const FOLDER = path.join(__dirname, '../web/assets/residents');
const ALL = fs.existsSync(FOLDER) ? fs.readdirSync(FOLDER).filter(f => f.endsWith('.mp3')).map(f => f.slice(0, -4)) : [];

// In the page before its own scripts: each of these recordings known by its name from the file to the speaker, so what
// plays, when, from where and beside whom is on record in __plays.
function trace() {
  const name = new WeakMap(), to = new WeakMap();
  window.__plays = [];
  performance.setResourceTimingBufferSize(4000);
  const array = Response.prototype.arrayBuffer;
  Response.prototype.arrayBuffer = async function () { const b = await array.call(this), m = this.url.match(/assets\/residents\/([a-z-]+)\.mp3/); if (m) name.set(b, m[1]); return b; };
  const P = (window.BaseAudioContext || window.AudioContext).prototype, decode = P.decodeAudioData;
  P.decodeAudioData = async function (b) { const n = name.get(b), out = await decode.call(this, b); if (n) name.set(out, n); return out; };
  const connect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (n, ...rest) { if (!to.has(this)) to.set(this, n); return connect.call(this, n, ...rest); };
  const start = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (when = 0, ...rest) {
    const n = name.get(this.buffer);
    if (n) {
      let pan = this;
      while (pan && !(pan instanceof PannerNode)) pan = to.get(pan);
      const C = window.__loft?.creatures, near = o => (o && pan ? Math.hypot(o.x - pan.positionX.value, o.y - pan.positionY.value, o.z - pan.positionZ.value) : null), rate = this.playbackRate.value;
      const e = { name: n, at: Math.max(when, this.context.currentTime), rate, secs: this.buffer.duration / rate, loop: this.loop, pan: pan && [pan.positionX.value, pan.positionY.value, pan.positionZ.value], off: { pishi: near(C?.pishi.pos), jessi: near(C?.jessi.pos), pen: near(window.__loft?.scene.getObjectByName('desk_pen')?.position) }, ended: null };
      __plays.push(e);
      this.addEventListener('ended', () => { e.ended = this.context.currentTime; });
    }
    return start.call(this, when, ...rest);
  };
}
async function open(b, { block = false, sound = true } = {}) {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } }), p = await ctx.newPage(), errs = [], asked = [];
  await ctx.addInitScript(trace);
  p.on('pageerror', e => errs.push(String(e.stack || e.message).split('\n').slice(0, 3).join(' < ')));
  p.on('console', m => { if (m.type() === 'error' && !/favicon|compute-pressure/.test(m.text()) && !OUTSIDE.test(m.text()) && !OUTSIDE.test(m.location()?.url || '')) errs.push(m.text().slice(0, 200)); });
  p.on('request', r => { if (/assets\/residents\//.test(r.url())) asked.push(r.url().replace(/^.*\/|\.mp3$/g, '')); });
  if (block) await p.route('**/assets/residents/**', r => r.abort());
  await p.goto(`${BASE}/?auto&matchday=off&q=low`);
  await p.waitForFunction(() => window.__loft && __loft.renderer.info.render.calls > 0 && ['pishi', 'jessi', 'bh22'].every(k => __loft.creatures[k].here), null, { timeout: 180000 });
  // Someone put where a moment wants them (Blender axes), out of whatever they were doing; the others out of the way.
  await p.evaluate(() => {
    const L = __loft, C = L.creatures;
    window.__put = (who, at, state, extra = {}) => {
      const a = C[who];
      Object.assign(a, { route: [], hop: null, then: null, pending: null, moving: false, state, timer: 999, onFloor: true }, extra);
      a.epoch++;
      a.pos.set(at[0], at[2], -at[1]);
    };
    window.__me = at => { L.pos.set(at[0], at[2] + 0.05, -at[1]); };
    window.__calm = () => { __put('jessi', L.meta.points.jessi_bed, 'nap', { onFloor: false }); __put('bh22', L.meta.points.bh22_dock, 'dock'); __put('pishi', [3.0, 13.0, 0], 'sit'); };
    window.__act = who => C.act(who, { player: L.pos, mode: 'walk', facing: 0 });
    // Her purr starts once my hand is on her: 0.7 s into it.
    window.__purring = then => { const look = setInterval(() => { if (__plays.some(q => q.name === 'purr')) { clearInterval(look); setTimeout(then, 700); } }, 50); };
    // How far her nose is over her ears, in metres.
    window.__headUp = () => { const at = b => C.jessi.body.bone(b).getWorldPosition(C.jessi.pos.clone()).y; return at('mouth') - at('head'); };
    // Her ball thrown whichever way there is room for it.
    window.__throw = () => { for (let i = 0; i < 8 && C.jessi.state !== 'fetch'; i++) C.act('jessi', { player: L.pos, mode: 'walk', facing: (i * Math.PI) / 4 }); };
    __calm();
  });
  if (sound) {
    await p.click('#snd');
    await p.waitForFunction(() => __loft.sound.ctx?.state === 'running', null, { timeout: 15000 });
    if (!block && ALL.length) await p.waitForFunction(n => (__loft.audio.sfx.residentsMade?.().length ?? n) === n, ALL.length, { timeout: 60000 });
  }
  return { ctx, p, errs, asked };
}
const until = (p, fn, arg, ms = 20000) => p.waitForFunction(fn, arg, { timeout: ms }).then(() => true, () => false);

// Everything the moments need on one page: stage(), then go(), then exactly the sounds it should make.
function stager(p) {
  const C = (f, a) => p.evaluate(f, a);
  // Everyone put in place, then the moment set going and its recordings waited for, as they are heard: [name, whose
  // place it comes from] each.
  const moment = async (what, stage, go, arg, sounds, ms) => {
    await C(() => { __calm(); __plays.length = 0; });
    await C(stage, arg);
    await p.waitForTimeout(200);
    await C(go, arg);
    const names = sounds.map(s => s[0]), in_ = await until(p, names => { __plays.sort((a, b) => a.at - b.at); return names.every((n, i) => __plays[i]?.name === n); }, names, ms);
    // A moment more, so a sound that starts twice, or one that has no business there, is caught too.
    await p.waitForTimeout(800);
    const got = await C(() => __plays.slice());
    const placed = got.every((g, i) => !sounds[i] || (sounds[i][1] ? g.off[sounds[i][1]] < 0.35 : g.pan));
    check(what, in_ && got.length === names.length && placed && got.every(g => Math.abs(g.rate - 1) <= 0.05), got.map(g => `${g.name}${Object.entries(g.off).filter(o => o[1] !== null && o[1] < 0.35).map(o => ' at ' + o[0]).join('')}`).join(', '));
  };
  const none = () => {}, byPishi = () => { __put('pishi', [6, 10, 0], 'sit'); __me([6.7, 10, 0]); }, byJessi = () => { __put('jessi', [8.7, 11, 0], 'sniff', { timer: 60 }); __me([8, 11, 0]); };
  return { C, moment, none, byPishi, byJessi };
}

(async () => {
  const { PEN, TEA, SEATS } = await import('../web/src/pure/residents.js');
  const b = await launch(pw[WHICH], WHICH === 'chromium' ? { channel: 'chrome' } : {});
  try {
    if (want('load')) {
      const { ctx, p, errs, asked } = await open(b, { sound: false });
      await p.waitForTimeout(3000);
      check('nothing of these is fetched while the sound is off', asked.length === 0, asked.join());
      await p.click('#snd');
      const all = await until(p, n => __loft.audio.sfx.residentsMade().length === n, ALL.length, 60000);
      const times = await p.evaluate(() => performance.getEntriesByType('resource').filter(r => /assets\/residents\//.test(r.name)).map(r => [r.startTime, r.responseEnd]));
      check(`the sound on: all ${ALL.length} come in, each once`, all && asked.length === ALL.length && new Set(asked).size === ALL.length, asked.join());
      check('one at a time', times.length === ALL.length && times.every(([s], i) => !i || s >= times[i - 1][1] - 1), JSON.stringify(times.slice(0, 3)));
      check('load: no error', errs.length === 0, errs.slice(0, 3).join(' | '));
      await ctx.close();
      // A first visit: my story plays with its sound at the door while the house loads behind it, then the way in.
      const c2 = await b.newContext({ viewport: { width: 1280, height: 800 } }), q = await c2.newPage(), early = [];
      q.on('request', r => { if (/assets\/residents\//.test(r.url())) early.push(r.url()); });
      await q.goto(`${BASE}/?q=low&matchday=off`);
      await q.waitForFunction(() => document.querySelector('#film.ready') && document.querySelector('#enter.ready'), null, { timeout: 90000 });
      await q.keyboard.press('k');
      await q.waitForFunction(() => document.querySelector('.video.film video')?.currentTime > 3, null, { timeout: 30000 });
      const atStory = early.length;
      await q.keyboard.down(' '); await q.waitForTimeout(1300); await q.keyboard.up(' ');
      await q.waitForFunction(() => !document.querySelector('.video.film') && __loft.mode === 'walk', null, { timeout: 15000 });
      const inHouse = await until(q, n => __loft.audio.sfx.residentsMade().length === n, ALL.length, 60000);
      check('a first visit: none of them at the door or under the story, all of them once inside', atStory === 0 && inHouse, `${atStory}, then ${early.length}`);
      await c2.close();
    }

    if (want('moments')) {
      const { ctx, p, errs } = await open(b);
      const { C, moment, none, byPishi, byJessi } = stager(p);
      await moment('Pishi petted: her purr, from where she is', byPishi, () => __act('pishi'), null, [['purr', 'pishi']]);
      const purr = await until(p, () => __plays[0].ended !== null, null, 18000), ran = await C(() => __plays[0].ended - __plays[0].at);
      check('the purr ends by itself, a moment after my hand has gone', purr && ran > 2.5 && ran < 15, `${ran.toFixed(1)} s`);
      await moment('Pishi finishes a treat', byPishi, () => __act('pishi'), null, [['maow', 'pishi']]);
      await moment('Pishi gives up the bench as I come to sit', S => { __put('pishi', S.seat, 'seat', { seat: 'bench', onFloor: false, zz: 9 }); __me([S.seat[0], S.seat[1] - 0.35, 0.3]); }, none, SEATS.bench, [['mrrp', 'pishi']]);
      await moment('Pishi sees birds at the window', () => { __put('pishi', __loft.meta.points.cat_window, 'window', { onFloor: false, timer: 30 }); __me([5.4, 11.8, 0]); }, () => __loft.creatures.force('birds'), null, [['maow-birds', 'pishi']]);
      await moment('Jessi comes too close: Pishi hisses', () => { __put('pishi', [6, 10, 0], 'sit'); __put('jessi', [6.6, 10, 0], 'sniff'); __me([7, 8.5, 0]); }, none, null, [['hiss', 'pishi']]);
      await moment('Pishi knocks the pen off, the pen lands, she says so, and BH-22 puts it back', () => { __put('pishi', [20.3, 1.9, 0.45], 'sit'); __put('bh22', [18.6, 3.6, 0.45], 'pause', { timer: 120 }); __me([19.3, 1.6, 0.45]); }, () => __loft.creatures.force('knock'), null, [['pen-floor', 'pen'], ['meh', 'pishi'], ['pen-desk', 'pen']], 60000);
      const pens = await C(() => __plays.filter(q => q.name.startsWith('pen')).map(q => q.pan));
      check('the pen is heard from the floor, then from the desk', pens.length === 2 && pens[0][1] < PEN.reach[2] + 0.1 && pens[1][1] > PEN.home[2] - 0.05, JSON.stringify(pens));
      await moment('BH-22 says hi to Jessi and she answers', () => { __put('jessi', [12, 11, 0], 'sniff', { timer: 60 }); __me([11, 8.5, 0]); }, () => { __put('bh22', [13.4, 11, 0], 'pause', { timer: 0, stops: 3 }); window.__r = Math.random; Math.random = () => 0.1; setTimeout(() => { Math.random = __r; }, 400); }, null, [['woof-soft', 'jessi']], 30000);
      await moment('I throw Jessi her ball, and she drops it at my feet', byJessi, () => __throw(), null, [['woof-sharp', 'jessi'], ['woof', 'jessi']], 30000);
      await moment('Jessi starts a trick and finishes it', byJessi, () => { __act('jessi'); __act('jessi'); }, null, [['woof', 'jessi'], ['woof-twice', 'jessi']]);
      await moment('the treat jar shaken: its rattle, then Jessi', () => { __put('jessi', [12.6, 12.6, 0], 'sniff', { timer: 60 }); __put('pishi', [15.4, 12.4, 0], 'sit'); __me([14.65, 14.4, 0]); }, () => __jar.shake(), null, [['jar', null], ['woof-twice', 'jessi']]);
      const later = await C(() => __plays[1].at - __plays[0].at);
      check('she hears the jar before she answers it', later > 0.35 && later < 0.6, `${later.toFixed(2)} s`);
      const ate = await until(p, () => __plays.some(q => q.name === 'woof') && __plays.some(q => q.name === 'maow'), null, 30000);
      check('then both, once they have eaten', ate, await C(() => __plays.map(q => q.name).join(', ')));
      await moment('Jessi brings her rope toy', () => { __put('jessi', [11, 12, 0], 'sniff', { timer: 60 }); __me([8, 12, 0]); }, () => __loft.creatures.force('toy'), null, [['woof-twice', 'jessi']], 40000);
      await moment('Jessi caught her tail', () => { __put('jessi', [9, 11, 0], 'sniff', { timer: 60 }); __me([8, 9.5, 0]); }, () => __loft.creatures.force('tail'), null, [['woof', 'jessi']]);
      await moment('Jessi welcomes me back', () => { __put('jessi', [9, 11, 0], 'sniff', { timer: 60 }); __me([8, 9.5, 0]); }, () => __loft.creatures.force('wag'), null, [['woof-twice', 'jessi']]);
      await moment('Jessi begs at the tea bar', at => { __put('jessi', [12, 11, 0], 'sniff', { timer: 60 }); __me(at); }, () => __loft.creatures.force('beg'), TEA.at, [['whine', 'jessi']], 30000);
      await moment('BH-22 switches the desk fan on', () => { __put('bh22', [19, 3.4, 0.45], 'pause', { timer: 1 }); __me([19.3, 3.8, 0.45]); }, () => __loft.screens.desktop.games.start('orbit'), null, [['fan', null]], 40000);
      const fan = await C(() => { const f = __loft.world.fanAt, q = __plays[0]?.pan; __loft.screens.desktop.games.stop(); return q && Math.hypot(q[0] - f.x, q[1] - f.y, q[2] - f.z); });
      check('the fan is heard from the fan', fan !== undefined && fan < 0.01, String(fan));
      await C(() => { __calm(); __plays.length = 0; const at = __loft.pos, s = __loft.audio.sfx; s.jessi('door', at); s.jessi('tag', at); s.jessi('ball', at); s.purr(at, 6); });
      check('the sounds for moments to come are ready', await C(() => __plays.map(q => q.name).join()) === 'woof-twice,woof-soft,woof,purr');
      check('and nothing is left playing', await until(p, () => __plays.every(q => q.ended !== null), null, 15000));
      check('moments: no error', errs.length === 0, errs.slice(0, 3).join(' | '));
      await ctx.close();
    }

    // A pet cut short: her purr goes with her.
    if (want('purr')) {
      const { ctx, p, errs } = await open(b), { C, moment, byPishi } = stager(p);
      const letGo = () => { const [purr, next] = __plays; return purr.ended !== null && purr.ended - (next ? next.at : __up) < 0.7; };
      await moment('petted with Jessi close behind me: the hiss takes over from the purr', byPishi, () => { __act('pishi'); __purring(() => __put('jessi', [6.5, 10, 0], 'sniff')); }, null, [['purr', 'pishi'], ['hiss', 'pishi']]);
      check('the purr stops as she hisses', await until(p, letGo, null, 4000));
      await moment('petted, then off she runs', byPishi, () => { __act('pishi'); __act('pishi'); window.__up = NaN; __purring(() => { const c = __loft.creatures; c.force('zoomies'); const look = setInterval(() => { if (c.pishi.moving || c.pishi.hop) { clearInterval(look); __up = __loft.sound.ctx.currentTime; } }, 16); }); }, null, [['purr', 'pishi']]);
      check('the purr does not stay where she was', await until(p, letGo, null, 6000), await C(() => `${(__plays[0].ended - __up).toFixed(2)} s after she is off`));
      check('purr: no error', errs.length === 0, errs.slice(0, 3).join(' | '));
      await ctx.close();
    }

    if (want('howl')) {
      const { ctx, p, errs } = await open(b);
      // Every howl she is asked for, with the piano playing all the while and me sitting near.
      await p.evaluate(() => {
        const f = __loft.audio.sfx, howl = f.howl, P = __loft.audio.piano;
        window.__howls = [];
        f.howl = pos => { __howls.push(__loft.sound.ctx.currentTime); return howl(pos); };
        Object.defineProperty(P, 'playing', { get: () => true, configurable: true });
        __put('jessi', [16.4, 9.2, 0], 'sniff', { timer: 60 }); __me([15, 7.5, 0]); __loft.creatures.force('howl');
      });
      const up = await until(p, () => __howls.length > 0) && await until(p, () => __headUp() > 0.03, null, 2500);
      const three = await until(p, () => __howls.length >= 3, null, 25000), done = await until(p, () => __loft.creatures.jessi.state === 'happy', null, 12000);
      await until(p, () => __plays.filter(q => q.name === 'howl').every(q => q.ended !== null), null, 5000);
      const r = await p.evaluate(() => ({ at: __howls, plays: __plays.filter(q => q.name === 'howl') }));
      const SECS = 3.56, gaps = r.at.slice(1).map((t, i) => t - r.at[i]);
      check('three howls, never one over another', three && done && gaps.length === 2 && gaps.every(g => g > SECS * 0.98 + 0.3 && g < SECS * 1.02 + 1.5), `${gaps.map(g => g.toFixed(2))} s apart`);
      check('each one heard to its end before the next', r.plays.length === 3 && r.plays.every((q, i) => q.ended !== null && (!r.plays[i + 1] || r.plays[i + 1].at > q.ended)), r.plays.map(q => `${q.at.toFixed(2)} to ${q.ended?.toFixed(2)}`).join(', '));
      check('her head goes up with it', up, await p.evaluate(() => `${(__headUp() * 100).toFixed(1)} cm now`));
      // Petted in the middle of a howl, she stops howling. (Her ball first: petting is what comes after it.)
      await p.evaluate(() => { __me([8, 11, 0]); __put('jessi', [8.7, 11, 0], 'sniff', { timer: 60 }); });
      await until(p, () => { __throw(); return __loft.creatures.jessi.state === 'fetch'; });
      await p.evaluate(() => { __me([15, 7.5, 0]); __put('jessi', [16.8, 9.4, 0], 'sniff', { timer: 60 }); });
      await p.waitForTimeout(1200);
      await p.evaluate(() => { __plays.length = 0; __loft.creatures.force('howl'); });
      const again = await until(p, () => __plays.length === 1);
      const headUp = await until(p, () => __headUp() > 0.03, null, 2500);
      const now = await p.evaluate(() => { __act('jessi'); return __loft.creatures.jessi.state; });
      const cut = again && (await until(p, () => __plays[0].ended !== null, null, 2500)), [len, whole] = cut ? await p.evaluate(() => [__plays[0].ended - __plays[0].at, __plays[0].secs]) : [];
      check('petted mid-howl, the howl stops with her', again && headUp && now === 'petted' && cut && len < whole - 0.1, `${now}, ${cut ? `after ${len.toFixed(2)} of ${whole.toFixed(2)} s` : 'not stopped'}`);
      check('howl: no error', errs.length === 0, errs.slice(0, 3).join(' | '));
      await ctx.close();
    }

    if (want('levels') && WHICH === 'chromium') {
      // Each sound on its own, through the house's own engine, its every sample read off just before the speakers.
      const ctx = await b.newContext(), p = await ctx.newPage(), errs = [];
      p.on('pageerror', e => errs.push(String(e.stack || e.message).split('\n').slice(0, 3).join(' < ')));
      await p.goto(`${BASE}/dev/audio.html`);
      await p.evaluate(async () => {
        const { makeEngine } = await import('/src/audio/core.js'), { makeSfx } = await import('/src/audio/sfx.js'), sr = 48000, N = 512;
        Math.random = () => 0.5;
        window.__hear = async (code, pos, secs = 1.5) => {
          const ctx = new OfflineAudioContext(2, secs * sr, sr), out = ctx.createGain(), split = ctx.createChannelSplitter(2), ears = [0, 1].map(c => { const a = ctx.createAnalyser(); a.fftSize = N; split.connect(a, c); a.connect(ctx.destination); return a; });
          out.gain.value = 0.9; out.connect(split);
          const e = makeEngine(ctx, out), s = makeSfx({ ready: () => e, awake: () => e, eng: () => e, sound: { on: true } }), got = [new Float32Array(secs * sr), new Float32Array(secs * sr)];
          await s.loadResidents();
          new Function('s', 'pos', code)(s, pos);
          for (let k = 1; k * N < secs * sr; k++) ctx.suspend((k * N) / sr).then(() => { ears.forEach((a, c) => { const w = new Float32Array(N); a.getFloatTimeDomainData(w); got[c].set(w, (k - 1) * N); }); ctx.resume(); });
          await ctx.startRendering();
          return got;
        };
        // The loudest tenth of a second of both ears together, the peak, and the left against the right, in dB.
        window.__loud = async (code, pos, secs) => {
          const [l, r] = await __hear(code, pos, secs), w = sr / 10, db = x => 10 * Math.log10(x + 1e-12);
          let top = 0, sum = 0, peak = 0, L = 0, R = 0;
          for (let i = 0; i < l.length; i++) { const p2 = l[i] * l[i] + r[i] * r[i]; L += l[i] * l[i]; R += r[i] * r[i]; sum += p2; if (i >= w) sum -= l[i - w] * l[i - w] + r[i - w] * r[i - w]; top = Math.max(top, sum / w); peak = Math.max(peak, Math.abs(l[i]), Math.abs(r[i])); }
          return { db: +db(top).toFixed(1), peak: +peak.toFixed(3), side: +(db(L) - db(R)).toFixed(1) };
        };
      });
      const loud = (code, pos = [0, 0, -1.5], secs) => p.evaluate(([c, q, s]) => __loud(c, q, s), [code, pos, secs]);
      const VOICES = { 'pishi treat': "s.pishi('treat', pos)", 'pishi seat': "s.pishi('seat', pos)", 'pishi pen': "s.pishi('pen', pos)", 'pishi birds': "s.pishi('birds', pos)", 'pishi hiss': "s.pishi('hiss', pos)", 'jessi throw': "s.jessi('throw', pos)", 'jessi drop': "s.jessi('drop', pos)", 'jessi done': "s.jessi('done', pos)", 'jessi hello': "s.jessi('hello', pos)", 'jessi beg': "s.jessi('beg', pos)", 'jessi howl': 's.howl(pos)', 'pishi purr': 's.purr(pos)' };
      const THINGS = { jar: 's.rattle(pos)', 'pen on the floor': "s.pen('floor', pos)", 'pen on the desk': "s.pen('desk', pos)", fan: 's.fan(pos)' };
      const chirp = await loud("s.bh22('happy', pos)"), word = await loud("s.bh22Word('yay', pos)"), got = {};
      for (const [n, code] of Object.entries({ ...VOICES, ...THINGS })) got[n] = await loud(code, undefined, n === 'jessi howl' ? 4 : 1.5);
      const say = names => names.map(n => `${n} ${got[n].db}`).join(', ');
      check(`the animals sit with BH-22 (its chirp ${chirp.db} dB, its word ${word.db}): none more than 3 dB over its word or 8 under its chirp`, Object.keys(VOICES).every(n => got[n].db < word.db + 3 && got[n].db > chirp.db - 8), say(Object.keys(VOICES)));
      // The sound that was here before them, measured the same way on the code before: -17.7 dB.
      check('her two old maows are as loud as they were, within 2 dB', ['pishi treat', 'pishi seat'].every(n => Math.abs(got[n].db + 17.7) <= 2.05), say(['pishi treat', 'pishi seat']));
      check('small things are heard, and quieter than any animal', Object.keys(THINGS).every(n => got[n].db > chirp.db - 25 && got[n].db < Math.min(...Object.keys(VOICES).map(v => got[v].db))), say(Object.keys(THINGS)));
      check('nothing near clipping', Object.values(got).every(g => g.peak < 0.7), `loudest peak ${Math.max(...Object.values(got).map(g => g.peak))}`);
      const bad = [];
      for (const [n, code] of Object.entries({ ...VOICES, ...THINGS })) {
        const far = await loud(code, [0, 0, -8]), left = await loud(code, [-3, 0, 0]), right = await loud(code, [3, 0, 0]);
        // The house's own fall-off (audio/core.js makePanner): from 1.5 m to 8 m, 15 dB.
        if (Math.abs(got[n].db - far.db - 15.1) > 0.6 && n !== 'jessi howl') bad.push(`${n} far ${far.db}`);
        if (!(left.side > 20 && right.side < -20)) bad.push(`${n} sides ${left.side} ${right.side}`);
      }
      check('each fades with distance and comes from its own side', bad.length === 0, bad.join(', '));

      // The purr held through its loop: across the join no step bigger than its own rattle makes anywhere else.
      const seam = await p.evaluate(async () => {
        const [l] = await __hear('s.purr(pos, 11)', [0, 0, -1.5], 14), sr = 48000, step = i => Math.abs(l[i] - l[i - 1]), all = [];
        for (let i = sr; i < 10 * sr; i++) all.push(step(i));
        all.sort((a, b) => a - b);
        // Begun half way round (Math.random is a half), so it comes to the join 2.5 s in, then every 5.
        const joins = [2.5, 7.5].map(t => { let m = 0; for (let i = Math.round((t - 0.005) * sr); i < (t + 0.005) * sr; i++) m = Math.max(m, step(i)); return m; });
        const rms = (a, z) => { let s = 0; for (let i = Math.round(a * sr); i < z * sr; i++) s += l[i] * l[i]; return Math.sqrt(s / ((z - a) * sr)); };
        return { joins, usual: all[Math.floor(all.length * 0.999)], in: rms(0, 0.05), full: rms(2, 10), around: rms(2.4, 2.6), out: rms(12.6, 13.4) };
      });
      check('the purr goes round with no click and no gap', seam.joins.every(j => j <= seam.usual) && seam.around > seam.full / 3, JSON.stringify(seam));
      check('it fades in and out', seam.in < seam.full / 3 && seam.out < seam.full / 100, `${seam.in.toFixed(5)}, ${seam.full.toFixed(5)}, ${seam.out.toFixed(6)}`);
      check('levels: no error', errs.length === 0, errs.slice(0, 3).join(' | '));
      await ctx.close();
    }

    if (want('seam')) {
      // As this browser decodes it: the loop's end runs on into its start, and every file is there.
      const ctx = await b.newContext(), p = await ctx.newPage();
      await p.goto(`${BASE}/dev/audio.html`);
      const r = await p.evaluate(async names => {
        const c = new OfflineAudioContext(1, 48000, 48000), out = {};
        for (const n of names) { const a = await c.decodeAudioData(await (await fetch(`/assets/residents/${n}.mp3`)).arrayBuffer()), d = a.getChannelData(0); let peak = 0; for (const v of d) peak = Math.max(peak, Math.abs(v)); out[n] = [+a.duration.toFixed(3), +peak.toFixed(2)]; if (n === 'purr') window.__purr = a; }
        const d = __purr.getChannelData(0), sr = __purr.sampleRate, a = Math.round(0.25 * sr), z = Math.round(5.25 * sr);
        let typical = 0, diff = 0, all = 0;
        for (let i = a; i < z; i++) typical = Math.max(typical, Math.abs(d[i] - d[i - 1]));
        for (let i = -4000; i < 4000; i++) { diff += (d[z + i] - d[a + i]) ** 2; all += d[a + i] ** 2; }
        return { out, join: Math.abs(d[a] - d[z - 1]), typical, same: Math.sqrt(diff / all) };
      }, ALL);
      check(`${WHICH}: every recording decodes and has something in it`, Object.keys(r.out).length === ALL.length && Object.values(r.out).every(([s, pk]) => s > 0.2 && pk > 0.15), JSON.stringify(r.out));
      check(`${WHICH}: the purr's end runs on into its start`, r.join < r.typical / 2 && r.same < 0.15, JSON.stringify({ join: r.join, typical: r.typical, same: r.same }));
      await ctx.close();
    }

    if (want('mute')) {
      const { ctx, p, errs } = await open(b);
      await p.evaluate(() => {
        const s = __loft.sound, a = s.ctx.createAnalyser();
        a.fftSize = 32768; s.master.connect(a);
        window.__rms = () => { const d = new Float32Array(a.fftSize); a.getFloatTimeDomainData(d); let t = 0; for (const v of d) t += v * v; return Math.sqrt(t / d.length); };
        __put('pishi', [6, 10, 0], 'sit'); __me([6.7, 10, 0]); __act('pishi');
      });
      const purring = await until(p, () => __plays.length === 1);
      await p.waitForTimeout(900);
      const on = await p.evaluate(() => __rms());
      await p.click('#snd');
      await p.waitForTimeout(1400);
      const off = await p.evaluate(() => { const r = __rms(); __plays.length = 0; __loft.audio.sfx.jessi('drop', __loft.pos); __jar.shake(); return r; });
      const none = await p.evaluate(() => __plays.length);
      check('the Sound switch silences a purr in progress, and nothing new starts', purring && on > 0.002 && off < 1e-4 && none === 0, `${on.toFixed(4)} to ${off.toFixed(6)}, ${none} started`);
      await p.click('#snd');
      await p.evaluate(() => { __loft.audio.sfx.jessi('drop', __loft.pos); });
      check('and back on, they play again', await p.evaluate(() => __plays.map(q => q.name).join()) === 'woof');
      // A panel over the room holds it still, and the purr still ends.
      await p.evaluate(() => { __calm(); __plays.length = 0; __put('pishi', [6, 10, 0], 'sit'); __me([6.7, 10, 0]); __loft.audio.sfx.purr(__loft.creatures.pishi.pos); __loft.act('tv'); });
      check('a purr ends by itself under a panel', await until(p, () => __plays[0]?.ended !== null, null, 9000));
      check('mute: no error', errs.length === 0, errs.slice(0, 3).join(' | '));
      await ctx.close();
    }

    if (want('blocked')) {
      const { ctx, p, errs, asked } = await open(b, { block: true });
      const tried = await until(p, () => performance.getEntriesByType('resource').length > 0) && await p.waitForTimeout(4000).then(() => asked.length);
      const day = q => q.evaluate(async () => {
        const wait = ms => new Promise(f => setTimeout(f, ms)), C = __loft.creatures;
        __put('pishi', [6, 10, 0], 'sit'); __me([6.7, 10, 0]); __act('pishi'); await wait(300);
        const petted = C.pishi.state;
        __put('jessi', [16.8, 9.4, 0], 'sniff', { timer: 60 }); __me([15, 7.5, 0]); C.force('howl');
        for (let i = 0; i < 150 && !C.jessi.howls; i++) await wait(100);   // she walks there first, about 8 s
        // In the house's own time (main.js counts at most 1/20 s a frame): a busy computer slows both, not one of them.
        let secs = 0, last = performance.now(), on = true;
        requestAnimationFrame(function tick(now) { secs += Math.min(Math.max(now - last, 0) / 1000, 1 / 20); last = now; if (on) requestAnimationFrame(tick); });
        for (let i = 0; i < 200 && C.jessi.state === 'howl'; i++) await wait(100);
        on = false; __jar.shake(); await wait(500);
        return { petted, howls: C.jessi.howls, secs, plays: __plays.length };
      });
      const r = await day(p), other = await open(b, {}), heard = await day(other.p); await other.ctx.close();
      check('with every file blocked, the animals do all they do, in silence, at the same pace', tried === ALL.length && r.petted === 'petted' && r.howls === 1 && r.secs > 3.5 && Math.abs(r.secs - heard.secs) < 0.5 && r.plays === 0 && heard.plays > 0, JSON.stringify({ tried, ...r, heard }));
      const shown = await p.evaluate(() => document.body.innerText);
      check('and a visitor is told of no error', errs.every(e => /Failed to load resource|assets\/residents|NetworkError|access control/i.test(e)) && !/error|failed/i.test(shown), errs.filter(e => !/Failed to load resource/.test(e)).slice(0, 3).join(' | '));
      await ctx.close();
    }
  } finally { await b.close(); }
  console.log(fails ? `${fails} FAILED` : 'all passed');
  process.exit(fails ? 1 : 0);
})();
