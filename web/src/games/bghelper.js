// The bot's helper: the dice's paths, Hard's moves and the hint, worked out off the page. `undefined` back means the
// helper cannot say (it does not run, it failed, or it took longer than `patience` ms), and the page finds its own way;
// `null`, that nobody waits for it any more (a game closed), and nothing more is to be worked out.
export function makeHelper(work = () => new Worker(new URL('./bgworker.js', import.meta.url), { type: 'module' }), patience = 6000) {
  let w = null, stopped = false, n = 0;
  const waiting = new Map();
  const settle = (id, out) => { const r = waiting.get(id); if (r) { waiting.delete(id); r(out); } };
  const answer = out => { for (const id of [...waiting.keys()]) settle(id, out); };
  try {
    w = work();
    w.onmessage = e => settle(e.data.id, e.data.out);
    w.onerror = e => { e.preventDefault(); w?.terminate(); w = null; answer(undefined); };
  } catch (e) { w = null; }
  return {
    ask(q) {
      if (stopped) return Promise.resolve(null);
      if (!w) return Promise.resolve(undefined);
      const id = ++n;
      return new Promise(r => {
        const late = setTimeout(() => settle(id, undefined), patience);
        waiting.set(id, out => { clearTimeout(late); r(out); });
        w.postMessage({ ...q, id });
      });
    },
    // The game that asked is over; the helper stays for the next one.
    forget() { answer(null); },
    stop() { stopped = true; w?.terminate(); w = null; answer(null); },
  };
}
