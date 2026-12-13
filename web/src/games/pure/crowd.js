// The crowd: what every fan is doing, worked out each frame from what happens on the pitch. Plain numbers, tested
// headless; the stadium builds each fan's body to FAN and its shader bends the body to these numbers. A fan sits at a
// place round the ground (`round`, 0 to 1 the way a wave goes round), supports a side (0 BEHI FC, 1 the bots) and has
// its habits (`seed`, 0 to 1: under 0.3 a scarf, under 0.65 hands up, the rest clap; under 0.45 hands on the head).

// The seated body, in metres from the fan's spot (y up, z toward the pitch, x to the fan's left): where the shoulders
// turn, the arm's two lengths and the hand, the head; standing up lifts the body and brings it forward off the seat.
// Two fans in a row sit at least `apart`.
export const FAN = { apart: 0.58, shoulder: 0.19, shoulderY: 0.7, upper: 0.27, fore: 0.25, hand: 0.045, head: [0, 0.9, 0.02], headR: 0.105, rise: [0, 0.78, 0.3] };
// Arms as [raise forward from hanging, spread out sideways, elbow bend, turned in], radians.
export const ARMS = {
  lap: [0.5, 0.06, 1.2, 0.2], // hands on the thighs
  clap: [0.85, 0.02, 1.5, 0.29], // hands together in front of the chest
  up: [2.8, 0.06, 0.2, 0.08], // both arms up
  scarf: [2.55, 0.1, 0.55, 0.22], // a scarf held up over the head
  head: [2.36, -0.33, 1.66, -0.66], // hands on the head, elbows forward
  ooh: [1.55, 0.12, 0.95, 0.32], // hands up in front, a chance
};
// A fan who has caught a ball out of play: holding it up over his head between his palms, then throwing it back.
export const CATCH = { up: [2.45, -0.05, 0.85, 0.1], throw: [2, -0.05, 0.05, 0] };
// How long each mood lasts (s), the wave's speed (laps a second), and how long the crowd waits, calm, before one starts.
const JOY = 7, HOPE = 2.4, APPLAUD = 4, WAVE = 0.065, CALM = 14;

export function makeCrowd() {
  return { t: 0, joy: [0, 0], hope: [0, 0], clap: [0, 0], wave: null, calm: 0 };
}

// What the crowd sees: a goal, a shot or a save (`team`: whose fans it is for).
export function crowdSees(c, kind, team) {
  if (kind === 'goal') { c.joy[team] = 1; c.hope = [0, 0]; c.wave = null; }
  else if (kind === 'shot') c.hope[team] = 1;
  else if (kind === 'save') { c.clap[team] = 1; c.hope[1 - team] = Math.min(c.hope[1 - team], 0.5); }
  c.calm = 0;
}

// Time goes on: the moods fade, a wave travels round (twice), and after a calm spell one may start.
export function stepCrowd(c, dt, rand) {
  c.t += dt; c.calm += dt;
  for (let i = 0; i < 2; i++) { c.joy[i] = Math.max(0, c.joy[i] - dt / JOY); c.hope[i] = Math.max(0, c.hope[i] - dt / HOPE); c.clap[i] = Math.max(0, c.clap[i] - dt / APPLAUD); }
  if (c.wave) { c.wave.at += WAVE * dt; if (c.wave.at - c.wave.from > 2.1) c.wave = null; }
  else if (c.calm > CALM && rand() < dt * 0.08) { const from = rand(); c.wave = { from, at: from }; }
}

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// How far up the wave has this fan: 0 to 1, rising as the front reaches them and sitting back down after it, on each
// of its two laps.
const bump = d => (d < 0 || d > 0.08 ? 0 : d < 0.03 ? smooth(0, 0.03, d) : 1 - smooth(0.03, 0.08, d));
export function waveAt(c, round) {
  if (!c.wave) return 0;
  const since = c.wave.at - c.wave.from - ((((round - c.wave.from) % 1) + 1) % 1);
  return Math.max(bump(since), bump(since - 1));
}

// One fan's body now, into `body` from `o` (stand, bounce, scarf held up, head turn) and `arm` (both arms the same:
// raise, spread, bend, turned in). `look`: the head's turn toward the ball, worked out by the stadium. No garbage: it
// runs for every fan every frame.
export function fanPose(c, fan, look, body, arm, o = 0) {
  const own = fan.side, s = fan.seed, t = c.t, joy = c.joy[own], hope = c.hope[own] * (1 - joy);
  const gloom = c.joy[1 - own] * smooth(0.45, 0.6, c.joy[1 - own]), wave = waveAt(c, fan.round);
  // Idle clappers clap in bursts of their own.
  const burst = s >= 0.65 ? smooth(0.55, 0.8, Math.sin(t * 0.37 + s * 40)) : 0, clap = Math.max(c.clap[own], burst) * (1 - wave);
  const cheer = s < 0.3 ? ARMS.scarf : s < 0.65 ? ARMS.up : ARMS.clap, sad = s < 0.45 ? ARMS.head : ARMS.lap;
  const sum = wave + joy + gloom + hope + clap, rest = Math.max(0, 1 - sum), total = sum + rest;
  for (let i = 0; i < 4; i++) arm[o + i] = (ARMS.up[i] * wave + cheer[i] * joy + sad[i] * gloom + ARMS.ooh[i] * hope + ARMS.clap[i] * clap + ARMS.lap[i] * rest) / total;
  // Clapping: the hands meet and part four times a second.
  arm[o + 3] += ((clap + (cheer === ARMS.clap ? joy : 0)) / total) * 0.08 * Math.sin(t * 25 + s * 6);
  body[o] = Math.max(wave, joy, hope * 0.85);
  body[o + 1] = joy * 0.08 * Math.abs(Math.sin(t * 7 + s * 20));
  body[o + 2] = cheer === ARMS.scarf ? smooth(0.1, 0.4, joy) : 0;
  body[o + 3] = look;
}

// Where an arm's shoulder, elbow and hand are for these angles, seated, on the fan's left (side 1) or right (-1): the
// same turns the shader makes.
export function armJoints(arm, side) {
  const [raise, spread, bend, inward] = arm;
  const turn = ([x, y, z]) => {
    const y1 = y * Math.cos(raise) + z * Math.sin(raise), z1 = -y * Math.sin(raise) + z * Math.cos(raise);
    const yaw = -side * inward, x2 = x * Math.cos(yaw) + z1 * Math.sin(yaw), z2 = -x * Math.sin(yaw) + z1 * Math.cos(yaw);
    return [x2, y1, z2];
  };
  const sp = side * spread, down = [Math.sin(sp), -Math.cos(sp), 0];
  // The forearm hangs from the elbow, bent forward, then turns with the upper arm.
  const fore = [Math.sin(sp) * Math.cos(bend), -Math.cos(sp) * Math.cos(bend), Math.sin(bend)];
  const S = [side * FAN.shoulder, FAN.shoulderY, 0], u = turn(down), f = turn(fore);
  const E = S.map((v, i) => v + u[i] * FAN.upper), H = E.map((v, i) => v + f[i] * (FAN.fore + FAN.hand));
  return { S, E, H };
}
