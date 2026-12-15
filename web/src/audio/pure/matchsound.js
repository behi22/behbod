// The crowd's rules kept apart from Web Audio, so they are tested without a browser; audio/stadium.js plays them.

// Each sound against the others.
const LEVEL = { bed: 0.45, lift: 0.6, chant: 0.55, goal: 0.95, save: 0.9, ooh: 0.8, against: 0.8, boo: 0.65, peep: 0.3, out: 0.2, kickoff: 0.32, end: 0.36 };
export const levelOf = name => LEVEL[name];
// The loops' lengths (s), each inside its file after WRAP s of its own end.
export const LOOP = { bed: 24, lift: 26, chant: 26 }, WRAP = 0.25;
// The cries that take over from one still sounding (a whistle sounds over anything).
export const isReaction = name => !(name in LOOP) && !['peep', 'out', 'kickoff', 'end'].includes(name);
// Most needed first, so the ground murmurs and the kick-off is blown before the rarer cries have arrived.
export function soundsToMake(screen) {
  if (screen === 'replay') return ['bed', 'save'];
  return ['bed', 'kickoff', 'peep', 'out', 'lift', 'goal', 'save', 'ooh', 'chant', 'against', 'boo', 'end'];
}
// Time constants (s): the house out under the stadium and back after it, the stadium in and out.
export const FADE = { houseOut: 0.25, houseIn: 0.4, stadiumIn: 0.6, stadiumOut: 0.2 };
// The save of the week is a highlights show: the bed lower, no crowd rising, no chant.
const REPLAY_BED = 0.6;
// How long the home end sings once it starts, and the quiet before the next time.
const CHANT_RUN = 20, CHANT_GAP = [30, 55];
// Off the woodwork it can still go in (up to 0.7 s later in the engine's matches), so its cry waits until it cannot.
const WOOD_WAIT = 1;
const clamp = x => Math.max(0, Math.min(1, x));

export function makeCrowd(rand = Math.random) {
  return { lift: 0, spike: 0, bed: 1, chanting: 0, nextChant: 16 + rand() * 14, shotAt: -99, pen: null, answered: true, blown: null, wood: null };
}
// A shot can meet a save, the woodwork, the line and a goal kick in turn; the crowd answers only the first.
const once = (c, cry) => (c.answered ? [] : ((c.answered = true), [cry]));

// Read off the match's state each step, not its events, so the crowd follows the play all the time (`half`: centre to goal line).
export function crowdView(m, half) {
  const missed = m.pen && !m.so && m.pen.result === 'missed' ? m.pen : null, kick = m.pen?.live && !m.pen.result ? m.pen : null;
  const away = m.ball.x * m.ball.vx < 0, at = (mode, push = 0) => ({ mode, push, missed, kick, away });
  if (m.phase === 'over') return at('over');
  if (m.pen && !m.pen.result) return at('penalty');
  if (m.phase === 'goal') return at(m.kickoff === 1 ? 'goal' : 'conceded');
  if (m.phase !== 'play') return at('stop');
  const x = m.ball.x / half, ours = (m.owner || m.last)?.team === 0;
  return at('play', ours ? clamp((x - 0.2) / 0.6) : clamp((-x - 0.45) / 0.45) * 0.45);
}

// The crowd rises fast and settles slowly, as a real one does: a chance is heard at once, a dull spell drifts down.
export function crowdTick(c, dt, view, { screen = 'match', rand = Math.random } = {}) {
  if (screen === 'replay') return { bed: REPLAY_BED, lift: 0, chant: 0, cues: [] };
  c.spike = Math.max(0, c.spike - dt * 0.35);
  const want = view.mode === 'penalty' || view.mode === 'conceded' ? 0 : view.mode === 'goal' ? Math.max(0.5, c.spike) : view.mode === 'play' ? Math.max(view.push, c.spike) : c.spike;
  c.lift += Math.max(-dt / 2.5, Math.min(dt / 0.8, want - c.lift));
  const bed = view.mode === 'penalty' ? 0.55 : view.mode === 'conceded' ? 0.7 : view.mode === 'stop' ? 0.85 : 1;
  c.bed += Math.max(-dt / 1.5, Math.min(dt / 1.5, bed - c.bed));
  // The chant now and then while the ball is nowhere near a goal, never at a penalty or a goal either way.
  if (c.chanting > 0) {
    c.chanting = ['penalty', 'goal', 'conceded'].includes(view.mode) || c.lift > 0.7 ? 0 : c.chanting - dt;
    if (c.chanting <= 0) c.nextChant = CHANT_GAP[0] + rand() * (CHANT_GAP[1] - CHANT_GAP[0]);
  } else if ((view.mode === 'play' || view.mode === 'stop') && Math.max(c.lift, view.push) < 0.5 && (c.nextChant -= dt) <= 0) c.chanting = CHANT_RUN;
  const cues = [];
  // The referee lets a penalty be taken once its taker and keeper are set (pen.live), not as the ball reaches the spot.
  if (view.kick && view.kick !== c.blown) { c.blown = view.kick; cues.push(['peep', 1, 0]); }
  if (c.wood && ((c.wood.left -= dt) <= 0 || view.away)) { cues.push(c.wood.cry); c.wood = null; }
  if (view.missed && view.missed !== c.pen) { c.pen = view.missed; cues.push(...once(c, view.missed.team === 0 ? ['ooh', 1, 0] : ['save', 0.8, 0])); }
  return { bed: c.bed, lift: c.lift, chant: c.chanting > 0 ? 1 : 0, cues };
}

// Most cries come from the match's events rather than its state, so one that starts and ends within a step is still heard.
export function crowdHears(c, e, m = null) {
  const wood = c.wood && !SETTLES_NOTHING.includes(e.kind) ? c.wood.cry : null;
  if (wood) c.wood = null;
  const cries = heard(c, e, m);
  return wood && e.kind !== 'goal' && !(e.kind === 'kick' && e.result === 'goal') ? [wood, ...cries] : cries;
}
// The ball's own knocks and a keeper's dive leave a shot off the woodwork still going in or not.
const SETTLES_NOTHING = ['bounce', 'net', 'post', 'bar', 'dive'];
function heard(c, e, m) {
  const ours = e.team === 0;
  switch (e.kind) {
    case 'kickoff': c.spike = Math.max(c.spike, 0.4); return [['kickoff', 1, 0]];
    case 'shot':
      if (e.by?.team === 0) { c.spike = 1; c.shotAt = m?.clock ?? 0; } else c.spike = Math.max(c.spike, 0.45);
      c.answered = false;
      return [];
    case 'goal': c.spike = 0; c.chanting = 0; c.nextChant = CHANT_GAP[0]; return [[ours ? 'goal' : 'against', 1, 0]];
    // A shootout's saves are its kicks.
    case 'save': return m?.so ? [] : once(c, e.by?.team === 0 ? ['save', 1, 0] : ['ooh', 0.9, 0]);
    // A penalty off the woodwork is as big as one saved or wide, since its save or miss will not be heard after it.
    case 'post': case 'bar': {
      const [w] = m?.shot ? once(c, m.shot.team === 0 ? ['ooh', 1, 0] : ['save', m.so ? 0.9 : m.pen ? 0.8 : 0.55, 0]) : [];
      if (w) c.wood = { cry: w, left: WOOD_WAIT };
      return [];
    }
    // Out of play: a short light whistle; our shot gone wide, a groan with their goal kick; a corner to us, a lift.
    case 'kickin': return [['out', 1, 0]];
    case 'goalkick': return [['out', 1, 0], ...(e.team === 1 && m && m.clock - c.shotAt < 4 ? once(c, ['ooh', 0.6, 0]) : [])];
    case 'corner': if (e.team === 0) c.spike = Math.max(c.spike, 0.5); return [['out', 1, 0]];
    case 'whistle': case 'offside': return [['peep', 1, 0]];
    case 'foul': {
      const given = e.penalty && !e.advantage;
      if (e.by?.team === 1) {
        if (given) { c.spike = 1; return []; }
        if (e.card) { c.spike = Math.max(c.spike, 0.6); return []; }
        return [['boo', 0.5, 0.15]];
      }
      return given ? [['boo', 1, 0.15]] : e.card ? [['boo', e.card === 'red' ? 0.9 : 0.7, 0.15]] : [];
    }
    case 'kick': return e.result === 'goal' ? [[ours ? 'goal' : 'against', 0.85, 0]] : once(c, [ours ? 'ooh' : 'save', 0.9, 0]);
    case 'shootout': return [[e.winner === 0 ? 'goal' : 'against', 1, 0.4]];
    // Full time (a shootout ends on its own cheer); a win cheered once the whistle has gone.
    case 'end': return m?.so ? [] : [['end', 1, 0], ...(e.won ? [['goal', 0.6, 1.8]] : [])];
  }
  return [];
}

// The save of the week playing through its save (from `was` to `now`, in frames): never set off by a jump there.
export const passesSave = (was, now, saveAt) => was < saveAt && now >= saveAt && now - was < 2;
