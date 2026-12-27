import { pianoVoice, sampleVoice } from './synths.js';
import { makeKeyMap } from './pure/notes.js';
import { songData } from './pure/songdata.js';
import { stats, ahead, heard } from './core.js';

const MAX_VOICES = 40;
// How fast the strings are damped when the song has faded already, in seconds.
const HUSH = 0.012;
// The recorded grand: one file every third semitone from A0 (21) to C8 (108), in web/assets/piano.
const NOTE = ['C', 'Cs', 'D', 'Ds', 'E', 'F', 'Fs', 'G', 'Gs', 'A', 'As', 'B'];
const SAMPLED = Array.from({ length: 30 }, (_, i) => 21 + i * 3);
const fileFor = m => `assets/piano/${NOTE[m % 12]}${Math.floor(m / 12) - 1}.mp3`;

export function makePiano(env) {
  const keymap = makeKeyMap(60);
  const down = new Map(), live = new Set();
  let sustain = false, song = null, bank = null, loading = null, lastNote = -1e9, runs = 0, level = 1, fading = 0, levelled = false;
  // The recordings load the first time the sound engine is up; until they arrive the piano plays its synth voice.
  function load(e) {
    // How loud it was left, chosen before there was an engine to tell.
    if (!levelled) { levelled = true; e.pianoLevel.gain.value = level; }
    if (loading || typeof fetch === 'undefined') return;
    loading = Promise.all(SAMPLED.map(m => fetch(fileFor(m)).then(r => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.status))))
      .then(b => e.ctx.decodeAudioData(b)).then(buf => [m, buf])))
      .then(list => { bank = new Map(list); })
      .catch(() => { bank = null; });
  }
  const voice = (e, t, midi, v) => { lastNote = performance.now(); return bank ? sampleVoice(e, e.pianoIn, t, midi, v, bank) : pianoVoice(e, e.pianoIn, t, midi, v); };

  const track = v => {
    live.add(v);
    v.S.onDone = () => live.delete(v);
    if (live.size > MAX_VOICES) {
      const oldest = live.values().next().value;
      oldest.release(env.eng().ctx.currentTime, 0.015);
      live.delete(oldest);
    }
    return v;
  };

  function noteOn(midi, vel = 0.7) {
    const e = env.eng();
    if (!e || !env.sound.on) return;
    midi = Math.round(+midi);
    if (!(midi >= 21 && midi <= 108)) return;
    let v = +vel;
    if (!(v >= 0)) v = 0.7;
    if (v > 1) v /= 127;
    load(e);
    const now = e.ctx.currentTime, old = down.get(midi);
    if (old) old.voice.release(now, 0.04);
    down.set(midi, { voice: track(voice(e, now, midi, v)), key: true });
  }

  function noteOff(midi) {
    const e = env.eng(), n = down.get(Math.round(+midi));
    if (!e || !n) return;
    n.key = false;
    if (!sustain) { n.voice.release(e.ctx.currentTime); down.delete(Math.round(+midi)); }
  }

  function setSustain(on) {
    sustain = !!on;
    const e = env.eng();
    if (sustain || !e) return;
    const now = e.ctx.currentTime;
    for (const [m, n] of down) if (!n.key) { n.voice.release(now); down.delete(m); }
  }

  // One note of the house's own, let go by itself: what a lesson plays beside you.
  function strike(midi, vel, dur) {
    const e = env.eng();
    if (!e || !env.sound.on) return;
    load(e);
    const now = e.ctx.currentTime;
    track(voice(e, now, midi, vel)).release(now + dur);
  }

  // `tau`: how fast its strings are damped, when not as a key let go would.
  function stopSong(tau) {
    if (!song) return;
    const s = song;
    song = null;
    s.finish(false, tau);
  }

  // `from`: where to start, in seconds; `rate`: 1 as written, less is slower; `loop`: a part
  // [from, to] played over and over.
  function playSong(id, { duet = false, from = 0, rate = 1, loop = null, onEnd = null } = {}) {
    stopSong(fading ? HUSH : undefined); unfade();
    const e = env.eng(), data = e && songData(id, duet);
    if (!data) return 0;
    load(e);
    const ctx = e.ctx, { notes } = data, voices = new Set();
    // Song time `at0` is heard at `t0` on the sound's clock.
    let at0 = from, t0 = ctx.currentTime + 0.15, ni = 0, done = false, still = false;
    const place = t => { ni = 0; while (ni < notes.length && notes[ni].t < t - 1e-6) ni++; };
    const songAt = now => (still ? at0 : at0 + (now - t0) * rate);
    const quiet = (now, tau) => { for (const v of voices) if (v.start > now) v.S.stop(now); else v.release(now, tau); };
    // Whatever was set down ahead of a jump, a pause or a new speed is taken back and set down again from there.
    const anchor = (t, wait = 0.06) => { const now = ctx.currentTime; quiet(now, 0.05); at0 = t; t0 = now + wait; place(t); };
    place(from);
    stats.songs++;
    const job = {
      id: data.id, data, run: ++runs,
      get at() { return Math.max(from && at0 === from ? from : -0.2, songAt(heard(ctx))); },
      // From where on its notes are set down: what began before that is not heard.
      get since() { return at0; },
      get paused() { return still; }, get rate() { return rate; }, get loop() { return loop; },
      finish(natural, tau) {
        if (done) return;
        done = true;
        stats.songs--;
        env.clock.remove(job);
        if (!natural) quiet(ctx.currentTime, tau);
        if (song === job) song = null;
        if (onEnd) try { onEnd({ id: data.id, completed: natural }); } catch (err) { console.error(err); }
      },
      kill() { job.finish(false); },
      pause() { if (still) return; at0 = Math.max(0, songAt(heard(ctx))); still = true; quiet(ctx.currentTime); },
      resume() { if (!still) return; still = false; anchor(at0); },
      seek(t) { const was = job.at; t = Math.max(0, Math.min(data.duration - 0.05, t)); if (still) { at0 = t; place(t); } else anchor(t); if (t < was) job.run = ++runs; },
      setRate(r) { if (r === rate) return; const at = songAt(ctx.currentTime); rate = r; if (!still) anchor(Math.max(0, at), 0.02); },
      setLoop(l) { loop = l; if (l && (job.at < l[0] || job.at >= l[1])) job.seek(l[0]); },
      pump() {
        if (done) return false;
        if (still) return true;
        const now = ctx.currentTime, at = songAt(now);
        if (loop && at >= loop[1]) { job.seek(loop[0]); return true; }
        const until = Math.min(at + ahead() * rate, loop ? loop[1] - 1e-3 : Infinity);
        while (ni < notes.length && notes[ni].t <= until) {
          const n = notes[ni++], t = t0 + (n.t - at0) / rate;
          if (t < now - 0.05 || !env.sound.on) continue;
          const v = track(voice(e, Math.max(t, now), n.midi, n.vel));
          v.release(t + n.dur / rate);
          voices.add(v);
          v.S.onDone = () => { live.delete(v); voices.delete(v); };
        }
        if (songAt(heard(ctx)) >= data.duration) { job.finish(true); return false; }
        return true;
      },
    };
    song = job;
    env.clock.add(job);
    return data.duration;
  }

  // How loud the piano is as a whole, yours and the songs': 0 to 1.5.
  function setLevel(k) {
    level = Math.max(0, Math.min(1.5, k));
    const e = env.eng();
    if (e && !fading) e.pianoLevel.gain.setTargetAtTime(level, e.ctx.currentTime, 0.03);
  }
  // The level comes back once the strings of the song that faded are still, or its last chord would be heard again.
  function unfade() {
    if (!fading) return;
    clearTimeout(fading); fading = 0;
    const e = env.eng();
    if (e) { e.pianoLevel.gain.cancelScheduledValues(e.ctx.currentTime); e.pianoLevel.gain.setTargetAtTime(level, e.ctx.currentTime + HUSH * 6, 0.015); }
  }
  // A song fades out over `seconds` and is then stopped.
  function fadeSong(seconds = 1.4) {
    const e = env.eng();
    if (!song || !e || fading) return;
    e.pianoLevel.gain.setTargetAtTime(0, e.ctx.currentTime, seconds / 4);
    fading = setTimeout(() => { stopSong(HUSH); unfade(); }, seconds * 1000);
  }

  return {
    noteOn, noteOff, strike, setSustain, playSong, stopSong, fadeSong, setLevel, keymap,
    get level() { return level; },
    get sustain() { return sustain; },
    get playing() { return !!song && !song.paused; },
    // The song on now: its id and data, its run (a new start, or a jump back, is a new run), how far in it is as heard, and
    // whether it stands still.
    get song() { return song ? { id: song.id, data: song.data, run: song.run, at: song.at, since: song.since, live: true, paused: song.paused, rate: song.rate, loop: song.loop } : null; },
    pause() { song?.pause(); }, resume() { song?.resume(); }, seek(t) { song?.seek(t); }, setRate(r) { song?.setRate(r); }, setLoop(l) { song?.setLoop(l); },
    // Seconds since a key last sounded (played or from a song).
    get idle() { return (performance.now() - lastNote) / 1000; },
    get sampled() { return !!bank; },
    preload() { const e = env.eng(); if (e) load(e); },
    // Where the piano stands (three's axes), so its sound comes from there.
    setPosition(p) {
      const e = env.eng();
      if (!e || !e.pianoPan) return;
      const P = e.pianoPan;
      if (P.positionX) { P.positionX.value = p.x; P.positionY.value = p.y; P.positionZ.value = p.z; } else P.setPosition(p.x, p.y, p.z);
    },
  };
}
