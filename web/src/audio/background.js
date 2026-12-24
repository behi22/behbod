import { makePanner, stats } from './core.js';
import { inTurn, soundFile, RETRY } from './recordings.js';
import { SOUNDS, gainFor, HEARTH, heardAt, cityTop, soon } from './pure/background.js';

// Seconds: how long a loop's end lies under its start, how fast a level moves, and how long a phone keeps a loop unpacked
// that is out of hearing (all eight are 41 MB, as files 1.6).
const JOIN = 1.5, FADE = 0.5, KEEP = 60;
const SILENT = 0.002;

// A recording as a loop with no seam: its last JOIN seconds are laid under its first, so the end runs into the start.
export function seamless(ctx, buf, secs) {
  const sr = buf.sampleRate, n = Math.round(secs * sr), j = Math.round(JOIN * sr), lead = Math.max(0, Math.floor((buf.length - n - j) / 2));
  const out = ctx.createBuffer(buf.numberOfChannels, n, sr);
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const from = buf.getChannelData(c), to = out.getChannelData(c);
    to.set(from.subarray(lead, lead + n));
    for (let i = 0; i < j; i++) { const k = i / j; to[i] = to[i] * Math.sqrt(k) + (from[lead + n + i] || 0) * Math.sqrt(1 - k); }
  }
  return out;
}

// The house's background sounds, as recordings: each fetched the first time it is to be heard, and silence until it is here.
export function makeBackground(env, phone = false) {
  const files = Object.fromEntries(Object.keys(SOUNDS).map(n => [n, { buf: null, file: null, near: 0, tries: 0, next: 0 }])), live = {};
  let loading = false;

  // Unpacked at its own rate, not the speakers', which halves the memory it takes. A phone keeps the file as it came, so
  // that a loop it let go of is back at once, without the network.
  async function load(e, name) {
    const f = files[name], { secs, rate } = SOUNDS[name], kept = f.file;
    if (f.buf || f.tries === 2 || e.ctx.currentTime < f.next || (loading && !kept)) return;
    f.tries++; f.next = Infinity;
    const { got, next } = inTurn(async signal => {
      const file = kept || await soundFile(`assets/background/${name}.mp3`, signal);
      const buf = seamless(e.ctx, await new OfflineAudioContext(1, 1, rate).decodeAudioData(phone ? file.slice(0) : file), secs);
      if (phone) f.file = file;
      return buf;
    });
    if (!kept) { loading = true; next.then(() => { loading = false; }); }
    f.buf = await got;
    if (f.buf) { f.tries = 0; f.next = 0; } else f.next = e.ctx.currentTime + RETRY;
  }

  function start(e, name) {
    const ctx = e.ctx, src = ctx.createBufferSource(), g = ctx.createGain(), nodes = [src, g];
    src.buffer = files[name].buf; src.loop = true; g.gain.value = 0;
    let top = null;
    if (name === 'city') {
      top = ctx.createBiquadFilter(); top.type = 'lowpass'; top.frequency.value = 900; top.Q.value = 0.5;
      src.connect(top).connect(g); nodes.push(top);
    } else src.connect(g);
    // The fire is in the wall it burns in: half of it from there, half all round, so it never sits in one ear.
    if (name === 'fire') {
      const pan = makePanner(ctx, [HEARTH[0], HEARTH[2], -HEARTH[1]]), near = ctx.createGain(), round = ctx.createGain();
      pan.rolloffFactor = 0; near.gain.value = 0.6; round.gain.value = 0.5;
      g.connect(near).connect(pan).connect(e.ambIn); g.connect(round).connect(e.ambIn);
      nodes.push(pan, near, round);
    } else g.connect(e.ambIn);
    src.start(ctx.currentTime, Math.random() * src.buffer.duration);
    stats.loops++;
    src.onended = () => { for (const n of nodes) n.disconnect(); stats.loops--; };
    return { src, g, top, hz: 900, level: 0, over: 0 };
  }

  function apply(e, name, level) {
    const now = e.ctx.currentTime;
    let a = live[name];
    // Faded out, and let go of once it is silent. Back before then the same loop comes up again, so there is never a second.
    if (level < SILENT) {
      if (a?.level) { a.level = 0; a.over = now + FADE * 6; a.g.gain.setTargetAtTime(0, now, FADE); }
      else if (a && now >= a.over) { a.src.stop(now); delete live[name]; }
      return;
    }
    if (!a) { if (!files[name].buf) return; a = live[name] = start(e, name); }
    if (Math.abs(level - a.level) < 0.003) return;
    a.level = level;
    a.g.gain.setTargetAtTime(level * gainFor(name), now, FADE);
  }

  function hear(heard, north, rainy) {
    const e = env.eng();
    if (!e) return;
    const ahead = soon(north, rainy), now = e.ctx.currentTime;
    for (const name of Object.keys(SOUNDS)) {
      const level = heard[name] || 0, f = files[name];
      if (level >= SILENT || ahead.includes(name)) { f.near = now; if (env.ready()) load(e, name); }
      else if (phone && now - f.near > KEEP) f.buf = null;
      apply(e, name, level);
    }
    const c = live.city, hz = cityTop(north);
    if (c && Math.abs(hz - c.hz) > 5) { c.hz = hz; c.top.frequency.setTargetAtTime(hz, now, FADE); }
  }

  return {
    // How much of each sound is heard (pure/background.js), a few times a second: `follow` from where I am.
    hear,
    follow(pos, rainy, printing) { hear(heardAt(pos.x, -pos.z, pos.y, rainy, printing), -pos.z, rainy); },
    here: () => Object.keys(SOUNDS).filter(n => files[n].buf),
    playing: () => Object.fromEntries(Object.entries(live).filter(([, a]) => a.level).map(([n, a]) => [n, a.level])),
  };
}
