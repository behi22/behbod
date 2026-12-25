import { makeEngine, makeClock, vec } from './core.js';
import { makeMusic } from './music.js';
import { makePiano } from './piano.js';
import { makeSfx } from './sfx.js';
import { makeBackground } from './background.js';
import { makeFeet } from './feet.js';
import { makeSaberAudio } from './saber.js';
import { makeRunMusic } from './runmusic.js';

// Rides on the Sound's own context and master gain, and stays silent until sound.start() has made them.
export function makeAudio(sound, rugs, phone) {
  let eng = null;
  const env = {
    sound,
    clock: makeClock(),
    eng() {
      if (!eng && sound && sound.ctx && sound.master) eng = makeEngine(sound.ctx, sound.master);
      return eng;
    },
    ready() { return sound && sound.on ? env.eng() : null; },
    // For a short sound: only while the sound's clock goes. A phone may hold it, and all that was asked for meanwhile would
    // be heard at once on the next touch.
    awake() { const e = env.ready(); return e?.ctx.state === 'running' ? e : null; },
    // Two reasons to fade the records (the piano, a run), so one ending never brings them back while the other holds.
    duck(who, level, seconds) {
      ducks[who] = Math.max(0, Math.min(1, level));
      const e = env.eng();
      if (!e) return;
      // Their echo fades with them.
      for (const n of [e.musicIn, e.musicSend]) n.gain.setTargetAtTime(Math.min(ducks.house, ducks.run), e.ctx.currentTime, seconds / 3);
      if (who === 'run') e.pianoIn.gain.setTargetAtTime(ducks.run, e.ctx.currentTime, seconds / 3);
    },
  };
  const ducks = { house: 1, run: 1 };
  const music = makeMusic(env), piano = makePiano(env), sfx = makeSfx(env), background = makeBackground(env, phone), feet = makeFeet(env, rugs), saber = makeSaberAudio(env), runMusic = makeRunMusic(env);

  return {
    music, piano, sfx, saber, runMusic, background, feet,
    setListener(pos, forward) {
      const e = env.eng(), p = vec(pos);
      if (!e || !p) return;
      let f = vec(forward), n = f ? Math.hypot(f.x, f.y, f.z) : 0;
      if (n < 1e-6) { f = { x: 0, y: 0, z: -1 }; n = 1; }
      const L = e.ctx.listener;
      const fx = f.x / n, fy = f.y / n, fz = f.z / n, up = Math.abs(fy) > 0.99 ? [0, 0, -Math.sign(fy)] : [0, 1, 0];
      if (L.positionX) {
        L.positionX.value = p.x; L.positionY.value = p.y; L.positionZ.value = p.z;
        L.forwardX.value = fx; L.forwardY.value = fy; L.forwardZ.value = fz;
        L.upX.value = up[0]; L.upY.value = up[1]; L.upZ.value = up[2];
      } else {
        L.setPosition(p.x, p.y, p.z);
        L.setOrientation(fx, fy, fz, ...up);
      }
    },
    // Fades the records toward `level` over about `seconds`, so the piano and the music never play over each other.
    // How loud the records are let through right now (1 full, 0 faded out).
    musicLevel() { const e = env.eng(); return e ? e.musicIn.gain.value : 1; },
    duckMusic(level, seconds = 1.2) { env.duck('house', level, seconds); },
    tick() {
      if (!env.eng()) return;
      feet.load();
      sfx.loadResidents();
      env.clock.run();
    },
  };
}
