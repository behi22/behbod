// My story plays at the door while the house loads behind it, and one graphics process both shows the film and does
// the house's graphics work. Handed that work all at once, it fell seconds behind and the film started late and froze.
// While the story plays, the loading waits for it to come on screen, then hands its graphics work over a piece at a
// time, each once the graphics process has done the one before.
let gl = null, story = () => null, pumping = false;
const waiting = new Map(), last = new Map();

// `state()`: what the story is doing over the loading: null (no story), 'starting' (not on screen yet), or 'on'.
export function paceWith(renderer, state) { gl = renderer.getContext(); story = state; }
const busy = () => !!story() && !document.hidden && !!gl && !gl.isContextLost();
// A frame, or a moment in a hidden tab, which draws none.
const frame = () => new Promise(done => { requestAnimationFrame(done); setTimeout(done, 100); });

// While the story plays: once it is on screen and the graphics process has done all it has been given, and as many
// frames again as that took, so the story's own work there catches up too; two frames from now at the soonest. The first
// lets what this turn painted on a 2D canvas reach it, which happens as the turn ends.
export async function settle() {
  if (!busy()) return;
  do await frame(); while (busy() && story() === 'starting');
  if (!busy()) return;
  const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  gl.flush();
  let took = 0;
  try { do { await frame(); took++; } while (busy() && gl.getSyncParameter(sync, gl.SYNC_STATUS) !== gl.SIGNALED); }
  finally { gl.deleteSync(sync); }
  while (--took > 0 && busy()) await frame();
}

// Graphics work done now, or while the story plays, in turn, each after a settle(): a piece asked for again before its
// turn is done once, in its first place. `atCard`: a piece that would cost the story frames even in its turn waits
// for its closing card instead (or its end, or a skip).
export function soon(key, work, { atCard = false } = {}) {
  if (atCard && busy()) { last.set(key, work); return; }
  last.delete(key);
  if (!busy() && !waiting.size) { work(); return; }
  waiting.set(key, work);
  if (!pumping) pump();
}
async function pump() {
  pumping = true;
  try {
    while (waiting.size) {
      await settle();
      for (const [key, work] of waiting) { waiting.delete(key); work(); break; }
    }
  } finally { pumping = false; }
}

// The story at its closing card, skipped or never played, and the house about to be drawn: whatever still waits is
// done now, and the pacing ends.
export function endPacing() {
  story = () => null;
  for (const [key, work] of waiting) { waiting.delete(key); work(); }
  for (const [key, work] of last) { last.delete(key); work(); }
}
