// Backgammon's slow sums, off the page's main thread so the board never stalls: the dice's throws, worked out before
// they are played, and Hard's moves and the hint (its network is fetched the first time either is asked for).
import { findThrow } from './pure/bgdice.js';
import { findPour } from './pure/bgcup.js';
import { diceWorld, diceArea, tossSpec } from './pure/bglayout.js';
import { makeNet, botPlay, hint } from './pure/bgbot.js';

let net = null;
const theNet = async () => (net ||= makeNet((await import('./pure/bgnet.js')).WEIGHTS));

async function work(q) {
  if (q.kind === 'pour') return findPour(diceWorld(q.st), diceArea(0), q.n, q);
  if (q.kind === 'toss') return findThrow(diceWorld(q.st), tossSpec(q.n), diceArea(1), q)?.frames || null;
  const n = await theNet(), until = performance.now() + q.cap;
  return q.kind === 'bot' ? botPlay('hard', q.st, q.side, q.d1, q.d2, { net: n, until }) : hint(n, q.start, q.side, q.seqs, q.played, { until });
}
// One that cannot be worked out (the network could not be fetched) is answered with nothing: the page finds its own way.
onmessage = async ({ data: q }) => {
  let out;
  try { out = await work(q); } catch (e) { console.warn(`[backgammon] no answer to "${q.kind}"`, e); }
  postMessage({ id: q.id, out });
};
