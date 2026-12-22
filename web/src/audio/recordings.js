// Seconds of sound before the ones that did not come are asked for again.
const RETRY = 30;

// Recordings fetched once the sound is on, one file at a time, so they never crowd out what the house itself is fetching.
// Those that did not come (a signal lost for a moment) are asked for once more. `keep`: what is kept of each, unpacked.
export function recordings(env, names, path, keep = buf => buf) {
  const made = new Map();
  let tries = 0, next = 0;
  async function load() {
    const e = env.ready();
    if (!e || tries === 2 || e.ctx.currentTime < next) return;
    tries++; next = Infinity;
    for (const name of names) {
      if (made.has(name)) continue;
      try {
        const r = await fetch(`${path}/${name}.mp3`);
        if (r.ok) made.set(name, keep(await e.ctx.decodeAudioData(await r.arrayBuffer())));
      } catch { /* no sound for this one */ }
    }
    if (made.size === names.length) tries = 2;
    next = e.ctx.currentTime + RETRY;
  }
  return { made, load };
}
