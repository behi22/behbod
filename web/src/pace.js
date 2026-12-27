// My story plays at the door while the house loads behind it, and one graphics process both shows the film and does
// the house's graphics work. Handed that work all at once, it fell seconds behind and the film started late and froze.
// While the story plays, the loading waits for it to come on screen, then hands its graphics work over a piece at a
// time, each once the graphics process has done the one before.
import { breathe, takeTurns } from './pure/slices.js';

let gl = null, story = () => null, pumping = false, shut = false, rested = 0, turn = Promise.resolve();
const waiting = new Map();

// `state()`: what the story is doing over the loading: null (no story), 'starting' (not on screen yet), or 'on'.
export function paceWith(renderer, state) { gl = renderer.getContext(); story = state; shut = true; takeTurns(() => (playing() ? settle() : null)); }
const playing = () => !!story() && !document.hidden && !!gl && !gl.isContextLost(), busy = () => shut && playing();
// A frame, or a moment in a hidden tab, which draws none.
const frame = () => new Promise(done => { requestAnimationFrame(done); setTimeout(done, 100); });

// While the story plays: once it is on screen and the graphics process has done all it has been given, and as many
// frames again as that took, so the story's own work there catches up too; two frames from now at the soonest. The first
// lets what this turn painted on a 2D canvas reach it, which happens as the turn ends. Whoever else asks meanwhile goes after:
// five jobs let go in the same frame were 200 ms of work at once.
export const settle = () => (playing() ? (turn = turn.then(calm, calm)) : Promise.resolve());
async function calm() {
  if (!playing()) return;
  do await frame(); while (playing() && story() === 'starting');
  if (!playing()) return;
  const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  gl.flush();
  let took = 0;
  try { do { await frame(); took++; } while (playing() && gl.getSyncParameter(sync, gl.SYNC_STATUS) !== gl.SIGNALED); }
  finally { gl.deleteSync(sync); }
  while (--took > 0 && playing()) await frame();
}

// A breath between two pieces of a long job. Behind the story it is as long as the story needs. Before the shut door
// without one, nobody waits for a frame (its line runs by itself), so there is one only every so often.
const OFTEN = 50;
export async function pause() {
  if (!shut) return breathe();
  if (busy()) return settle();
  if (performance.now() - rested < OFTEN) return;
  await frame();
  rested = performance.now();
}

// Graphics work done now, or while the story plays, in turn, each after a settle(): a piece asked for again before its
// turn is done once, in its first place. Small pictures (a `key` with a width and a height) share a turn.
const SHARED = 160000;
export function soon(key, work) {
  if (!busy() && !waiting.size) { work(); return; }
  waiting.set(key, work);
  if (!pumping) pump();
}
// A piece that fails is told of, and the rest still get their turn: whoever waits for them all holds the door.
function run(key, work) { waiting.delete(key); try { work(); } catch (e) { console.warn('[loft] a piece of the loading failed', e); } }
async function pump() {
  pumping = true;
  try {
    while (waiting.size) {
      await settle();
      let room = SHARED;
      for (const [key, work] of waiting) {
        const size = key.width * key.height || SHARED;
        if (room < SHARED && size > room) break;
        run(key, work);
        if ((room -= size) <= 0) break;
      }
    }
  } finally { pumping = false; }
}

// Resolves after `ms` of somebody waiting at the door: the time my story plays does not count, and a moment the page stood
// still for its own work counts for no more than a slow frame, or that work would use up the wait for what it is doing.
const STILL = 100;
export async function patience(ms) {
  for (let left = ms, was = performance.now(); left > 0;) { await frame(); const now = performance.now(); if (!story()) left -= Math.min(now - was, STILL); was = now; }
}

// Work that would cost the story pictures however small its pieces: it waits for the closing card, or for the visitor to leave.
export async function offstage() { while (playing()) await frame(); }

// `job` done, or the story begun, whichever is first.
export async function orStory(job) { let done = false; const end = () => { done = true; }; job.then(end, end); while (!done && !playing()) await frame(); }

// Once nothing waits its turn any more.
export async function allDone() { while (waiting.size || pumping) await frame(); }

// The house ready to be drawn: whatever still waits is done now, and only what comes in after it still waits for the story.
export function endPacing() {
  shut = false;
  for (const [key, work] of waiting) run(key, work);
}
