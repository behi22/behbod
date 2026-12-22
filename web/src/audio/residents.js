import { shot, makePanner, setPos, stats } from './core.js';
import { SOUNDS, PISHI, JESSI, PEN, PURR, JAR_FIRST, vary } from './pure/residentsound.js';

// Pishi, Jessi, BH-22's fan, the pen and the treat jar, as recordings. One that has not arrived, or never does, is silence.
export function residentSounds(env) {
  const made = new Map(), mouths = {};
  let asked = false, purring = null;

  // One file at a time, so they never crowd out what the house itself is fetching.
  async function load() {
    const e = env.ready();
    if (asked || !e) return;
    asked = true;
    for (const name of Object.keys(SOUNDS)) {
      try {
        const r = await fetch(`assets/residents/${name}.mp3`);
        if (r.ok) made.set(name, await e.ctx.decodeAudioData(await r.arrayBuffer()));
      } catch { /* no sound for this one */ }
    }
  }

  // `mouth`: whose voice it is. An animal has one, so a new sound from it cuts the last one short.
  function play(name, pos, { mouth, delay = 0 } = {}) {
    const e = env.ready(), buf = made.get(name);
    if (!e || !buf) return null;
    const t = e.ctx.currentTime + delay, { rate, gain } = vary(name), S = shot(e, e.sfxIn, pos), src = S.buffer(buf), g = S.gain(gain);
    src.playbackRate.value = rate;
    src.connect(g).connect(S.out);
    S.play(t);
    const it = { secs: buf.duration / rate, stop(at = e.ctx.currentTime) { g.gain.setTargetAtTime(0, at, 0.03); S.stop(at + 0.2); } };
    if (mouth) { mouths[mouth]?.stop(t); mouths[mouth] = it; }
    return it;
  }

  return {
    loadResidents: load,
    // Pishi: 'treat' (eaten), 'seat' (I take hers), 'pen' (she pawed it off), 'birds' (at the window), 'hiss'.
    pishi(what, pos) { play(PISHI[what], pos, { mouth: 'pishi' }); },
    // Jessi: 'hello' (to BH-22), 'throw', 'drop' (her ball), 'trick', 'done' (a trick), 'jar', 'biscuit', 'toy', 'tail', 'welcome',
    // 'beg', and for moments to come: 'door' (meeting me at the front door), 'tag' (with BH-22), 'ball' (BH-22 brings it).
    jessi(what, pos) { play(JESSI[what], pos, { mouth: 'jessi', delay: what === 'jar' ? JAR_FIRST : 0 }); },
    // One howl: how long it lasts and a stop for when she is called away, or null when it makes no sound.
    howl: pos => play('howl', pos, { mouth: 'jessi' }),
    // Pishi's purr, petted, on my lap or kneading: on for `secs` more from `pos`, then it fades by itself, so a room held still
    // under a panel never leaves it running. Asked again before then it carries on, and follows her.
    purr(pos, secs = PURR.secs) {
      const e = env.ready(), buf = made.get('purr');
      if (!e || !buf) return;
      const ctx = e.ctx, now = ctx.currentTime, until = now + secs;
      if (!purring) {
        const src = ctx.createBufferSource(), g = ctx.createGain(), pan = makePanner(ctx, pos), { rate, gain } = vary('purr');
        src.buffer = buf; src.loop = true; src.loopStart = PURR.wrap; src.loopEnd = PURR.wrap + PURR.loop; src.playbackRate.value = rate;
        g.gain.value = 0;
        src.connect(g).connect(pan).connect(e.sfxIn);
        src.start(now, PURR.wrap + Math.random() * PURR.loop);
        stats.loops++;
        src.onended = () => { src.disconnect(); g.disconnect(); pan.disconnect(); stats.loops--; purring = null; };
        purring = { src, g, pan, gain, until: 0 };
      }
      setPos(purring.pan, pos);
      // Asked every frame, its end is moved on only a few times a second.
      if (until < purring.until + 0.2) return;
      const g = purring.g.gain;
      g.cancelScheduledValues(now);
      g.setTargetAtTime(purring.gain, now, PURR.fadeIn); g.setTargetAtTime(0, until, PURR.fadeOut);
      purring.src.stop(until + PURR.fadeOut * 7);
      purring.until = until;
    },
    // The desk's pen landing: 'floor' or 'desk'.
    pen(on, pos) { play(PEN[on], pos); },
    fan(pos) { play('fan', pos); },
    rattle(pos) { play('jar', pos); },
    // For the tests: the recordings in hand.
    residentsMade: () => [...made.keys()],
  };
}
