// Pictures at half their size each way, a quarter of the memory: for phones, and for a computer on the lowest quality.
// A small one (light that is soft anyway, the room that polished things mirror) stays whole, and none is wider than `most`.
export function halfOf(w, h, most = Infinity) {
  const widest = Math.max(w, h), k = widest > 512 ? Math.min(0.5, most / widest) : 1;
  return [w * k, h * k];
}

export async function halved(url, most) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`could not load ${url} (${res.status})`);
  const whole = await createImageBitmap(await res.blob()), [resizeWidth, resizeHeight] = halfOf(whole.width, whole.height, most);
  if (resizeWidth === whole.width) return whole;
  try {
    const half = await createImageBitmap(whole, { resizeWidth, resizeHeight, resizeQuality: 'medium' });
    whole.close();
    return half;
  } catch (e) { return whole; }                     // a browser that cannot resize
}

// A browser resizes on the page's own thread, which held a slowed phone for a fifth of a second, so a worker does it,
// one picture at a time: only one is ever whole in memory. Where the worker cannot, or has not begun after three seconds
// (its own file may hang), the page does it after all.
let worker = null, silent = false, waiting = 0, turn = Promise.resolve();
const inWorker = (url, most) => new Promise((done, failed) => {
  if (silent) throw new Error('the worker never began');
  worker ||= new Worker(new URL('./pictureworker.js', import.meta.url), { type: 'module' });
  const wait = setTimeout(() => { silent = true; failed(new Error('the worker never began')); }, 3000);
  worker.onmessage = ({ data }) => { clearTimeout(wait); if (data.bitmap) done(data.bitmap); else if (data.error) failed(new Error(data.error)); };
  worker.onerror = e => { clearTimeout(wait); failed(e); };
  worker.postMessage({ url: new URL(url, location.href).href, most });
});
const dismiss = () => { worker?.terminate(); worker = null; };

export function halfPicture(url, most) {
  waiting++;
  const mine = turn.then(() => inWorker(url, most)).catch(() => { dismiss(); return halved(url, most); }).finally(() => { if (!--waiting) dismiss(); });
  turn = mine.catch(() => {});
  return mine;
}
