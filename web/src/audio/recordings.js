// Seconds of sound before a file that did not come is asked for again.
export const RETRY = 30;
// Milliseconds: a file not here by LATE lets the next one go ahead of it, and by LIMIT it is given up.
const LATE = 3000, LIMIT = 60000;

// Files go one at a time, so they never crowd out what the house itself is fetching, and none of them holds up the rest.
// `got`: what `work` made of it, or null. `next` settles when it is here, has failed, or is late.
export function inTurn(work) {
  const stop = new AbortController();
  let onward;
  const next = new Promise(r => { onward = r; }), late = setTimeout(onward, LATE), limit = setTimeout(() => stop.abort(), LIMIT);
  const got = work(stop.signal).catch(() => null).finally(() => { clearTimeout(late); clearTimeout(limit); onward(); });
  return { got, next };
}

export async function soundFile(url, signal) {
  const r = await fetch(url, { signal });
  if (!r.ok) throw new Error(r.status);
  return r.arrayBuffer();
}

// Recordings fetched once the sound is on. Those that did not come (a signal lost for a moment) are asked for once more.
// `keep`: what is kept of each, unpacked.
export function recordings(env, names, path, keep = buf => buf) {
  const made = new Map();
  let tries = 0, next = 0;
  async function load() {
    const e = env.ready();
    if (!e || tries === 2 || e.ctx.currentTime < next) return;
    tries++; next = Infinity;
    const asked = [];
    for (const name of names) {
      if (made.has(name)) continue;
      const file = inTurn(async signal => made.set(name, keep(await e.ctx.decodeAudioData(await soundFile(`${path}/${name}.mp3`, signal)))));
      asked.push(file.got);
      await file.next;
    }
    await Promise.all(asked);
    if (made.size === names.length) tries = 2;
    next = e.ctx.currentTime + RETRY;
  }
  return { made, load };
}
