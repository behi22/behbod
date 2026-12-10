// The holochess bot thinks here, off the page's main thread, so the board and the room never stall while it does.
import { think, hashOf } from './pure/chessbot.js';

onmessage = ({ data: { id, s, level, history } }) => {
  const m = think(s, { level, history: history.map(p => hashOf(p)[0]) });
  postMessage({ id, m: m && { from: m.from, to: m.to, promo: m.promo } });
};
