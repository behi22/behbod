// While I pet one of them my bent back would hide her from the camera behind me. It comes round to our side then, where
// both of us and my hand on her are seen, to a place from which she is in clear sight and the way there is open, best of
// all where she faces it; where there is none, or she can be seen from where it is, it stays. After, it takes back its own
// distance. It starts and ends softly.
//   look(hands, me, way, pitch, dist): the camera there, { arm: how much of its arm it has (0 to 1), clear(): whether
//   nothing is between it and her, free: whether it could be at its arm's end } (camera.js)
//   tick(dt, hands, me, cam, looked, now): `hands` as pishi.js has them or null, `cam` [yaw, pitch, dist] now, `looked`
//   when I last looked around by hand (that takes over, till I pet her again); gives the next `cam`. `aim`, 0 to 1: how
//   far it is turned from me to her; `loose`: on its way round a thing, not to be pulled in before it.
// How far from me it sits, and the least of that anywhere (nearer it would be in my hood).
const BEST = 1.15, NEAR = [1.8, 1.5], LEAST = 1.2;
// Its places, [round from the way I face, pitch]: at our side, or where there is no room, over my shoulder or from above.
const ROUND = [...[1.15, 1.4, 0.85, 1.65].map(a => [a, 0.34]), ...[1.65, 1.95, 2.3, 2.65].map(a => [a, 0.7]), ...[1.4, 1.65, 1.95, 2.3].map(a => [a, 0.9])].flatMap(([a, p]) => [[a, p], [-a, p]]);
// How far round from the way I face the camera may be with her still in sight past me; how long the way takes (seconds,
// and more for each radian).
const PAST = 1.9, TIME = 1, MORE = 0.45, STAY = {};
// How much lower it sits beside us when I am down on the floor with her (radians): it looks under my hood then.
const LOWER = 0.22;
// The ways round, the first that is open: straight there; higher on the way (radians), over what stands there; round
// behind it, coming in at the end.
const WAYS = [{ up: 0 }, { up: 0.3 }, { up: 0.6 }, { up: 0, loose: true }, { up: 0.3, loose: true }];
const turn = (to, from) => Math.atan2(Math.sin(to - from), Math.cos(to - from)), smooth = k => k * k * (3 - 2 * k);
// How far of its way it has come, `k` of it: [round, up or down, out or in].
const along = (by, k) => { const s = smooth(k); return [by.yaw * s, by.pitch * s + by.up * Math.sin(Math.PI * s) ** 2, by.dist * smooth(by.loose ? Math.max(0, k - 0.45) / 0.55 : Math.min(1, k / 0.55))]; };

export function makePetView(look) {
  let since = null, move = null, own = null, gave = null, ours = false, aim = 0;
  function place(hands, me, yaw, pitch, dist) {
    const here = look(hands, me, yaw, pitch, dist);
    if (Math.abs(turn(yaw, hands.way)) < PAST && here.arm * dist > LEAST && here.clear()) return STAY;
    const open = by => {
      const at = look(hands, me, yaw + by.yaw, pitch + by.pitch, dist + by.dist), n = Math.ceil(Math.abs(by.yaw) / 0.1);
      // If it is in a thing or pushed up close to me to begin with, it may come out of there.
      let near = Math.min(LEAST, here.arm * dist);
      return at.arm * (dist + by.dist) > LEAST && at.clear() && (!by.loose || here.arm > 0.97) && Array.from({ length: n }, (_, i) => (i + 1) / n).every(k => {
        const [y, p, d] = along(by, k), l = look(hands, me, yaw + y, pitch + p, dist + d);
        if (by.loose) return l.free;
        const far = l.arm * (dist + d), was = near;
        near = Math.min(LEAST, Math.max(near, far));
        return far > was - 0.02;
      });
    };
    const cost = ([a, up, , nearer]) => 0.4 * Math.abs(turn(hands.way + a, yaw)) + Math.abs(Math.abs(a) - BEST) - 0.6 * Math.cos(hands.face - hands.way - a) + 0.3 * nearer + 1.2 * up;
    const places = NEAR.flatMap((near, i) => ROUND.map(([a, up]) => [a, up - LOWER * (hands.low || 0) * (up < 0.4), Math.min(near, dist), i])).sort((p, q) => cost(p) - cost(q));
    for (const way of WAYS) for (const [a, up, far] of places) {
      const by = { ...way, yaw: turn(hands.way + a, yaw), pitch: up - pitch, dist: far - dist };
      if (open(by)) return by;
    }
    return null;
  }
  const go = by => (by ? { by, k: 0, secs: TIME + MORE * Math.abs(by.yaw) } : null);
  function tick(dt, hands, me, [yaw, pitch, dist], looked, now) {
    if (hands && looked > since) { move = null; ours = false; }
    if (dist !== gave) move = own = null;
    if (hands && since === null) {
      since = now; move = go(place(hands, me, yaw, pitch, dist));
      ours = !!move;
      if (move?.by === STAY) move = null; else if (move) own ??= dist;
    } else if (!hands && since !== null) {
      since = null; ours = false; move = own === null ? null : go({ yaw: 0, pitch: 0, up: 0, dist: own - dist });
    }
    if (move) {
      const was = along(move.by, move.k), next = along(move.by, move.k = Math.min(1, move.k + dt / move.secs));
      yaw += next[0] - was[0]; pitch += next[1] - was[1]; dist += next[2] - was[2];
      if (move.k === 1) { move = null; if (!hands) own = null; }
    }
    aim = Math.min(1, Math.max(0, aim + (ours ? dt : -dt) / TIME));
    gave = dist;
    return [yaw, pitch, dist];
  }
  return { tick, get aim() { return smooth(aim); }, get loose() { return !!move?.by.loose; } };
}
