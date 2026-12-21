// Backgammon's slow sums, off the page's main thread so the board never stalls: the dice's throws, worked out before
// they are played, and Hard's moves and the hint (its network is fetched the first time either is asked for).
import { findThrow } from './pure/bgdice.js';
import { diceWorld, diceArea, throwSpec } from './pure/bglayout.js';
import { makeNet, botPlay, hint } from './pure/bgbot.js';

let net = null;
const theNet = async () => (net ||= makeNet((await import('./pure/bgnet.js')).WEIGHTS));

onmessage = async ({ data: q }) => {
  let out = null;
  if (q.kind === 'throw') out = findThrow(diceWorld(q.st), throwSpec(q.style, q.n), diceArea(q.side), { seed: q.seed, budget: q.budget })?.frames || null;
  else {
    const n = await theNet(), until = performance.now() + q.cap;
    out = q.kind === 'bot' ? botPlay('hard', q.st, q.side, q.d1, q.d2, { net: n, until }) : hint(n, q.start, q.side, q.seqs, q.played, { until });
  }
  postMessage({ id: q.id, out });
};
