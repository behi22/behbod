import { stats } from './core.js';
import { recordings } from './recordings.js';
import { FLOORS, FILE, GAP, LANDS, floorUnder, stepLoud, nextTake, takeStarts } from './pure/feet.js';

const amp = db => 10 ** ((db - FILE) / 20);

// My feet, as recordings of a hard shoe on each floor. One not here yet is answered by the wood's, or by silence.
export function makeFeet(env, rugs) {
  const { made, load } = recordings(env, FLOORS, 'assets/feet', buf => ({ buf, starts: takeStarts(buf.getChannelData(0), buf.sampleRate) }));
  let phase = null, last = [], stepAt = -1;

  // One foot down at `at`: `db` over or under a walked step there, `rate` how heavy (lower is heavier), `delay` in seconds.
  function put(at, { speed = 1.9, db = 0, rate = 1, delay = 0 } = {}) {
    const e = env.ready(), floor = floorUnder(at.x, -at.z, at.y, rugs), take = made.get(floor) || made.get('wood');
    if (!e || !take) return;
    const ctx = e.ctx, i = nextTake(last), src = ctx.createBufferSource(), g = ctx.createGain();
    last = [last.at(-1), i];
    src.buffer = take.buf;
    src.playbackRate.value = rate * (0.96 + Math.random() * 0.08);
    g.gain.value = amp(stepLoud(floor, speed) + db + (Math.random() - 0.5) * 2);
    src.connect(g).connect(e.sfxIn);
    src.start(ctx.currentTime + delay, take.starts[i], GAP - 0.03);
    stats.shots++;
    src.onended = () => { src.disconnect(); g.disconnect(); stats.shots--; };
  }

  const feet = {
    load,
    step(at, speed) { put(at, { speed }); },
    // Walking and running, in time with the feet you see: `action` is the clip that carries me. A change of pace never
    // sounds one foot twice.
    tick(action, speed, at) {
      const p = (action.time / action.getClip().duration) % 1, now = env.eng()?.ctx.currentTime ?? 0;
      if (phase !== null && LANDS.some(l => (phase < l && p >= l) || (phase > p && (p >= l || phase < l))) && now - stepAt > 0.15) { stepAt = now; feet.step(at, speed); }
      phase = p;
    },
    // Standing, in the air, landing or rolling: the next walk counts its steps from where its stride is then.
    rest() { phase = null; },
    // A foot moved on the spot.
    shuffle(at) { put(at, { db: -5 }); },
    jump(at) { put(at, { db: -2, rate: 1.05 }); },
    land(at) { put(at, { db: 3, rate: 0.9 }); put(at, { db: 1, rate: 0.94, delay: 0.035 }); },
    // Over my shoulder, then up on my feet.
    roll(at) { put(at, { db: -1, rate: 0.75, delay: 0.16 }); put(at, { db: -4, rate: 0.8, delay: 0.32 }); put(at, { rate: 0.95, delay: 0.68 }); },
  };
  return feet;
}
