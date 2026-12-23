// The fonts' list comes from another server, and the page opens without waiting for it (index.html). What is painted on
// a canvas keeps the letters it was painted with, so that waits until the list is in, or a few seconds at most.
const WAIT = 4000;
let coming = null;
export const fontsListed = () => coming ||= new Promise(done => {
  const link = globalThis.document?.getElementById('fonts');
  if (!link || link.media === 'all') { done(); return; }
  for (const e of ['load', 'error']) link.addEventListener(e, done, { once: true });
  setTimeout(done, WAIT);
});
