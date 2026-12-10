// The match's screens worked out without a page: the looks on his picks page asked for in the address (today's look
// when none is), what the loading screen says as it goes, and a goal's facts for its lower third.

// Each screen's options; '' is today's.
export const LOOKS = { load: ['a', 'b', 'c'], lead: ['a', 'b', 'c'], skip: ['a', 'b', 'c'], third: ['a', 'b', 'c'], menu: ['a', 'b'] };

export function looksFrom(search = '') {
  const q = new URLSearchParams(search), out = {};
  for (const [name, ids] of Object.entries(LOOKS)) { const v = q.get(name); out[name] = ids.includes(v) ? v : ''; }
  return out;
}

// The loading screen's line at `v` of the way: the ground is built, the players come out and are dressed, then the
// referees; the save of the week builds the ground in its first 80% and finds the save in the rest.
const STEPS = [[0.3, 'Lights on'], [0.55, 'Teams out'], [0.95, 'Kits on'], [Infinity, 'Referees out']];
export function loadStep(v, replay = false) {
  if (v >= 1) return replay ? 'Ready' : 'Kick off';
  if (replay && v >= 0.8) return "Finding this week's save";
  return STEPS.find(([until]) => v < until * (replay ? 0.8 : 1))[1];
}

// A goal as its lower third tells it: what it was, the scorer's number and side, the minute, the assist, the strike's
// speed in km/h and its distance in metres (none for a ball that was not struck from anywhere), and the score after it.
export function goalCard(e, score) {
  const by = e.by;
  return {
    kind: e.own ? 'OWN GOAL' : e.penalty ? 'PENALTY' : 'GOAL', team: e.team, num: by ? by.num : null, side: by ? (by.team ? 'BOTS' : 'BEHI FC') : null, byTeam: by ? by.team : null,
    keeper: by?.role === 'keeper', minute: e.minute, assist: e.assist ? e.assist.num : null, kmh: Math.round(e.speed * 3.6), metres: e.distance == null ? null : Math.round(e.distance), score: [...score],
  };
}
