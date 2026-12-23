// The house's own sounds in the real house: fetched only once the sound is on and only what is near, one file that never
// comes holding up no other; how loud each place is against the rule (24 dB under my story alone, 20 together); in at the
// terrace door and out again without a jump; the steps in time and quiet; the door, the record and the achievement's chime;
// the Sound switch; the sound stopped from outside and started again; a phone. The browser stays silent (test/quiet.js).
//   LOFT_URL=http://127.0.0.1:8895 node test/background.js [parts]      BROWSER=firefox (the test WebKit has no Web Audio)
// Parts: fetch, late, dry, rain, door, steps, record, switch, held, phone. Each one alone stays under two minutes and a half.
const pw = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const { launch } = require('./quiet');
const BASE = process.env.LOFT_URL || 'http://127.0.0.1:8810', WHICH = process.env.BROWSER || 'chromium';
const ONLY = process.argv[2] || 'fetch,late,dry,rain,door,steps,record,switch,held,phone', want = part => ONLY.split(',').includes(part);
let fails = 0;
const check = (name, ok, detail = '') => { if (!ok) fails++; console.log(`${name}${detail ? ': ' + detail : ''} ${ok ? 'PASS' : 'FAIL'}`); };
const OUTSIDE = /youtube|google|gstatic|ytimg|ggpht|doubleclick|open-meteo|espn|profile-art|favicon|compute-pressure/;
const STORY = -14;

// In the page before its own scripts: a gate behind every source, so one kind can be listened to alone, and a meter on
// what reaches the speakers, weighted as the ear hears it (LUFS), a tenth of a second at a time.
function ears() {
  const kinds = new WeakMap(), gates = [], array = Response.prototype.arrayBuffer, connect = AudioNode.prototype.connect;
  let only = null;
  Response.prototype.arrayBuffer = async function () { const b = await array.call(this); if (/assets\/feet\//.test(this.url)) kinds.set(b, 'feet'); return b; };
  const P = (window.BaseAudioContext || window.AudioContext).prototype, decode = P.decodeAudioData;
  P.decodeAudioData = async function (b) { const k = kinds.get(b), out = await decode.call(this, b); if (k) kinds.set(out, k); return out; };
  const kind = s => (s.buffer && kinds.get(s.buffer)) || (s.loop && s.buffer && s.buffer.duration >= 20 ? 'background' : 'other');
  const set = g => { g.gate.gain.value = !only || kind(g.src) === only ? 1 : 0; };
  AudioNode.prototype.connect = function (to, ...rest) {
    if (!(this instanceof AudioScheduledSourceNode) || !(to instanceof AudioNode)) return connect.call(this, to, ...rest);
    const gate = new GainNode(this.context), g = { src: this, gate };
    connect.call(this, gate); connect.call(gate, to, ...rest); gates.push(g); set(g);
    return to;
  };
  window.__only = k => { only = k; gates.forEach(set); };
  window.__listen = async out => {
    const c = out.context, src = `registerProcessor('meter', class extends AudioWorkletProcessor {
      constructor() { super(); this.s = 0; this.n = 0; }
      process([i]) { for (const ch of i) for (const v of ch) this.s += v * v; this.n += 128; if (this.n >= sampleRate / 10) { this.port.postMessage(this.s / this.n); this.s = this.n = 0; } return true; } });`;
    await c.audioWorklet.addModule(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
    const shelf = new BiquadFilterNode(c, { type: 'highshelf', frequency: 1681, gain: 4 }), low = new BiquadFilterNode(c, { type: 'highpass', frequency: 38, Q: -6 });
    const meter = new AudioWorkletNode(c, 'meter', { channelCount: 2, channelCountMode: 'explicit', numberOfOutputs: 0 });
    window.__meter = [];
    meter.port.onmessage = e => __meter.push(e.data);
    connect.call(out, shelf); connect.call(shelf, low); connect.call(low, meter);
  };
  const lufs = v => +(10 * Math.log10(v + 1e-12) - 0.691).toFixed(1), mean = a => a.reduce((s, v) => s + v, 0) / a.length;
  // How loud it was from block `from` on: all of it, and its loudest 0.4 s.
  window.__loud = (from = 0) => { const a = __meter.slice(from), m = a.slice(3).map((_, i) => mean(a.slice(i, i + 4))); return { all: lufs(mean(a)), moment: lufs(Math.max(...m)) }; };
}
async function open(b, opts = {}, { weather = 'clear', sound = true } = {}) {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, ...opts }), p = await ctx.newPage(), errs = [], asked = [];
  await ctx.addInitScript(ears);
  p.on('pageerror', e => errs.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !OUTSIDE.test(m.text()) && !OUTSIDE.test(m.location()?.url || '')) errs.push(m.text().slice(0, 200)); });
  p.on('request', r => { const m = r.url().match(/assets\/(background|feet)\/([a-z]+)\.mp3/); if (m) asked.push(`${m[1]} ${m[2]}`); });
  await p.goto(`${BASE}/?auto&matchday=off&q=low&weather=${weather}`);
  await p.waitForFunction(() => window.__loft && __loft.renderer.info.render.calls > 0, null, { timeout: 180000 });
  const stand = (at, ms = 0) => p.evaluate(([[x, n, z], t]) => { __loft.pos.set(x, z + 0.05, -n); return new Promise(r => setTimeout(r, t)); }, [at, ms]);
  const on = async () => { await p.click('#snd'); await p.waitForFunction(() => __loft.sound.ctx?.state === 'running', null, { timeout: 15000 }); await p.evaluate(() => __listen(__loft.sound.shown)); };
  if (sound) await on();
  // How loud it is over the next `secs`, only `kind` let through (or everything).
  const loud = async (secs, kind = null, act = null) => {
    await p.evaluate(k => __only(k), kind); await p.waitForTimeout(400);
    const from = await p.evaluate(() => __meter.length);
    if (act) await act();
    await p.waitForTimeout(secs * 1000);
    return p.evaluate(f => __loud(f), from);
  };
  const playing = () => p.evaluate(() => __loft.audio.background.playing());
  const until = names => p.waitForFunction(ns => ns.every(n => n in __loft.audio.background.playing()), names, { timeout: 40000 }).catch(() => {});
  return { ctx, p, errs, asked, stand, on, loud, playing, until };
}
const FRONT = [2.55, 1.2, 0], FIRE = [2.2, 10.6, -0.45], SOFA = [7, 9.4, -0.45], GLASS = [5.4, 13.9, 0], DESK = [19.6, 1.2, 0.45], UP = [4, 1, 3], TERRACE = [11.7, 16.8, 0], RANGE = [11, -3, 0], HALL = [11.7, 11.5, 0];
const list = o => Object.keys(o).sort().join(' ');

(async () => {
  const b = await launch(pw[WHICH], WHICH === 'chromium' ? { channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] } : {});
  try {
    if (want('fetch')) {
      const h = await open(b, {}, { sound: false });
      await h.stand(FIRE, 4000);
      check('before the sound is on, none of the house\'s sounds is fetched', !h.asked.length, h.asked.join(', '));
      await h.stand(FRONT); await h.on();
      await h.until(['hum']); await h.p.waitForTimeout(3000);
      check('at the front door on a dry day: my steps and the hum, nothing else', h.asked.filter(a => a.startsWith('back')).join() === 'background hum' && h.asked.filter(a => a.startsWith('feet')).length === 5, h.asked.join(', '));
      await h.stand(FIRE); await h.until(['fire', 'city']);
      await h.stand(HALL, 6000);
      const p1 = await h.playing();
      check('the sea and the wind are fetched on the way to the terrace, before they are heard', h.asked.includes('background sea') && h.asked.includes('background wind') && !p1.sea && !p1.wind, list(p1));
      check('and each file once, the rain not at all', new Set(h.asked).size === h.asked.length && !h.asked.some(a => /rain/.test(a)), h.asked.join(', '));
      check('the fetching: no error', !h.errs.length, h.errs.slice(0, 3).join(' | '));
      await h.ctx.close();
    }
    if (want('late')) {
      const h = await open(b, {}, { sound: false });
      await h.p.route(/assets\/(background\/fire|feet\/wood)\.mp3/, () => {});
      await h.stand(FIRE); await h.on();
      await h.until(['city', 'hum']); await h.p.waitForTimeout(2000);
      const now = await h.playing(), feet = h.asked.filter(a => a.startsWith('feet')).length;
      check('the fire and the steps on wood never answer: the city and the hum are heard, the other steps come', list(now) === 'city hum' && feet === 5, `${list(now)}; ${feet} of 5 steps asked for`);
      check('files that never answer: no error', !h.errs.length, h.errs.slice(0, 3).join(' | '));
      await h.ctx.close();
    }
    for (const wet of [false, true]) if (want(wet ? 'rain' : 'dry')) {
      const weather = wet ? 'rain' : 'clear', h = await open(b, {}, { weather });
      const HEARD = { 'the front door': [FRONT, 'hum', 'rainin'], 'the fire': [FIRE, 'city fire hum', 'rainin'], 'the sofa': [SOFA, 'city fire hum', 'rainin'], 'the glass': [GLASS, 'city fire hum', 'rainin'], 'the desk': [DESK, 'hum', 'rainin'],
        'upstairs, at the back': [UP, 'hum', 'rainin'], 'the terrace': [TERRACE, 'city sea wind', 'rainout'], 'the range': [RANGE, 'hum', ''] };
      for (const [where, [at, dry, rain]] of Object.entries(HEARD)) {
        const names = [...new Set([...dry.split(' '), ...(wet && rain ? [rain] : [])])].sort();
        await h.stand(at); await h.until(names); await h.p.waitForTimeout(4500);
        const l = await h.loud(6, 'background'), now = await h.playing(), extra = Object.keys(now).filter(n => !names.includes(n) && now[n] > 0.03);
        check(`${where}, ${wet ? 'in the rain' : 'dry'}: only what lives there, 20 dB or more under my story`, names.every(n => n in now) && !extra.length && l.all <= STORY - 20 && l.all > -62, `${l.all} LUFS, ${(STORY - l.all).toFixed(0)} under; ${list(now)}`);
      }
      check(`the places, ${weather}: no error`, !h.errs.length, h.errs.slice(0, 3).join(' | '));
      await h.ctx.close();
    }
    if (want('door')) {
      const h = await open(b);
      await h.stand(FIRE); await h.until(['city']); await h.stand(HALL, 6000);
      await h.p.evaluate(() => { window.__walked = []; window.__rec = setInterval(() => __walked.push([-__loft.pos.z, { ...__loft.audio.background.playing() }]), 100); });
      const doors = await h.loud(9, 'other', async () => { await h.p.evaluate(() => { __loft.walkTo(11.7, 17, 0); setTimeout(() => __loft.walkTo(11.7, 11.5, 0), 4500); }); });
      const w = await h.p.evaluate(() => { clearInterval(__rec); return __walked; });
      let jump = 0, what = '';
      for (let i = 1; i < w.length; i++) for (const n of ['city', 'sea', 'wind', 'hum']) { const a = w[i - 1][1][n] || 0, c = w[i][1][n] || 0; if (Math.abs(w[i][0] - w[i - 1][0]) < 0.6 && Math.abs(a - c) > jump) { jump = Math.abs(a - c); what = `${n} at ${w[i][0].toFixed(1)}: ${a.toFixed(2)} to ${c.toFixed(2)}`; } }
      const far = Math.max(...w.map(x => x[0]));
      check('out through the terrace door and back in: the sea comes and goes with no jump', far > 16.5 && w.some(x => x[1].sea > 0.9) && !(w.at(-1)[1].sea > 0) && jump < 0.4, `biggest change in a tenth of a second ${what}, furthest ${far.toFixed(1)}`);
      check('the first step outside: its chime is at least 12 dB under my story now', doors.moment <= STORY - 12, `${doors.moment} LUFS, ${(STORY - doors.moment).toFixed(0)} under`);
      const again = await h.loud(9, 'other', async () => { await h.p.evaluate(() => { __loft.walkTo(11.7, 17, 0); setTimeout(() => __loft.walkTo(11.7, 11.5, 0), 4500); }); });
      check('the door alone, walked through twice: at least 24 dB under my story', again.moment <= STORY - 24 && again.moment > -60, `${again.moment} LUFS, ${(STORY - again.moment).toFixed(0)} under`);
      check('the door: no error', !h.errs.length, h.errs.slice(0, 3).join(' | '));
      await h.ctx.close();
    }
    if (want('steps')) {
      const h = await open(b);
      await h.p.waitForFunction(() => performance.getEntriesByType('resource').filter(r => /assets\/feet/.test(r.name)).length === 5, null, { timeout: 40000 }).catch(() => {});
      await h.p.waitForTimeout(1500);
      // Heels as seen (the clip passing its start and its middle) against steps as heard.
      const steps = async (at, yaw, keys, secs) => {
        await h.stand(at, 900);
        const l = await h.loud(secs, 'feet', () => h.p.evaluate(([y, ks, s]) => {
          const L = __loft, F = L.audio.feet, own = F.step, A = L.me.acts; let was = null; window.__steps = { heard: 0, seen: 0 };
          F.step = (...a) => { __steps.heard++; return own(...a); }; L.yaw = y; for (const k of ks) L.keys.add(k);
          const end = performance.now() + s * 1000 - 300, look = () => { const a = ks.length > 1 ? A.Sprint_Loop : A.Walk_Loop, p = (a.time / a.getClip().duration) % 1; if (was !== null && ((was < 0.48 && p >= 0.48) || (was > 0.9 && p < 0.1))) __steps.seen++; was = p; if (performance.now() < end) requestAnimationFrame(look); else { for (const k of ks) L.keys.delete(k); F.step = own; } };
          look();
        }, [yaw, keys, secs]));
        return { ...l, ...(await h.p.evaluate(() => __steps)) };
      };
      for (const [floor, at, yaw, keys, secs] of [['the wood, running', [13, 2.5, 0], 0, ['KeyW', 'ShiftLeft'], 1.7], ['the wood', [13, 3, 0], 0, ['KeyW'], 4], ['the terrace\'s planks', [6, 16.6, 0], -Math.PI / 2, ['KeyW'], 4], ['the lounge\'s rug', [2.9, 11.4, -0.45], -Math.PI / 2, ['KeyW'], 2]]) {
        const s = await steps(at, yaw, keys, secs);
        check(`${floor}: every heel heard once, at least 24 dB under my story`, s.heard >= 3 && Math.abs(s.heard - s.seen) <= 2 && s.moment <= STORY - 24 && s.moment > -66, `${s.heard} heard, ${s.seen} seen, loudest ${s.moment} LUFS, ${(STORY - s.moment).toFixed(0)} under`);
      }
      check('the steps: no error', !h.errs.length, h.errs.slice(0, 3).join(' | '));
      await h.ctx.close();
    }
    if (want('record')) {
      const h = await open(b);
      await h.stand(HALL, 1500);
      for (const [i, id] of (await h.p.evaluate(() => __loft.audio.music.records.map(r => r.id))).entries()) {
        await h.p.evaluate(r => __loft.audio.music.play(r), id); await h.p.waitForTimeout(6500);
        const l = await h.loud(16, 'other');
        check(`record ${i + 1}, ${id}: about 6 dB under my story`, l.all <= STORY - 3.5 && l.all >= STORY - 9.5, `${l.all} LUFS, ${(STORY - l.all).toFixed(1)} under`);
      }
      const lvl = await h.p.evaluate(() => __loft.audio.music.level());
      check('the lights that move with the music still see it', lvl > 0.2, `${lvl.toFixed(2)} of full`);
      check('the records: no error', !h.errs.length, h.errs.slice(0, 3).join(' | '));
      await h.ctx.close();
    }
    if (want('switch')) {
      const h = await open(b);
      await h.stand(FIRE); await h.until(['fire', 'city', 'hum']); await h.p.waitForTimeout(4000);
      const on = await h.loud(3, 'background');
      await h.p.click('#snd'); await h.p.waitForTimeout(1000);
      const off = await h.loud(2, 'background');
      await h.stand(TERRACE, 5000);
      const still = await h.playing();
      await h.stand(DESK, 5000); await h.p.click('#snd'); await h.p.waitForTimeout(1500);
      const back = await h.loud(3, 'background'), now = await h.playing();
      check('the Sound switch: silence, and back on at the desk it is the desk\'s sound, not the fire\'s', off.all < -80 && !still.fire && on.all > back.all + 3 && !now.fire && 'hum' in now, `fire ${on.all}, off ${off.all}, back at the desk ${back.all} LUFS; ${list(now)}`);
      check('the switch: no error', !h.errs.length, h.errs.slice(0, 3).join(' | '));
      await h.ctx.close();
    }
    // As a call or Siri does on a phone: the sound's clock stands still while the house goes on.
    if (want('held')) {
      const h = await open(b);
      await h.p.waitForFunction(() => __loft.audio.sfx.residentsMade().length > 10, null, { timeout: 40000 }).catch(() => {});
      await h.stand(HALL, 2000);
      await h.p.evaluate(() => __loft.sound.ctx.suspend()); await h.p.waitForTimeout(900);
      const says = () => h.p.evaluate(() => [document.getElementById('snd').classList.contains('on'), __loft.sound.ctx.state].join(' ')), during = await says();
      await h.p.evaluate(() => { const L = __loft, X = L.audio, at = [L.pos.x, 1, L.pos.z - 1]; for (let i = 0; i < 4; i++) { X.sfx.door('glass', at); X.sfx.bh22('curious', at); X.sfx.jessi('drop', at); X.feet.step(L.pos, 1.9); L.sound.chair(); } });
      const l = await h.loud(1.5, null, () => h.p.keyboard.press('k')), after = await says();
      check('the sound stopped from outside: the switch says off, the next key starts it, and nothing was saved up', during === 'false suspended' && after === 'true running' && l.moment <= STORY - 20, `${during}, then ${after}, loudest moment ${l.moment} LUFS`);
      check('stopped from outside: no error', !h.errs.length, h.errs.slice(0, 3).join(' | '));
      await h.ctx.close();
    }
    if (want('phone')) {
      const h = await open(b, { viewport: { width: 390, height: 844 }, ...(WHICH === 'firefox' ? {} : { isMobile: true }), hasTouch: true });
      await h.stand(FIRE); await h.until(['fire', 'city', 'hum']); await h.p.waitForTimeout(4500);
      const l = await h.loud(5, 'background'), now = await h.playing();
      const here = () => h.p.evaluate(() => __loft.audio.background.here()), by = await here();
      await h.stand(DESK, 61500);
      const away = await here();
      await h.stand(FIRE); await h.until(['fire']);
      check('a phone lets go of the fire once I am a minute away, and has it again', by.includes('fire') && !away.includes('fire') && away.includes('hum') && 'fire' in await h.playing() && h.asked.filter(a => a === 'background fire').length === 1, `by it ${by.join(' ')}; away ${away.join(' ')}`);
      check('on a phone by the fire, the same sounds as quiet', list(now) === 'city fire hum' && l.all <= STORY - 20 && l.all > -62, `${l.all} LUFS; ${list(now)}`);
      check('the phone: no error', !h.errs.length, h.errs.slice(0, 3).join(' | '));
      await h.ctx.close();
    }
  } catch (e) { fails++; console.log('stopped:', e.message, 'FAIL'); }
  finally { await Promise.race([b.close(), new Promise(r => setTimeout(r, 8000))]); }
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
