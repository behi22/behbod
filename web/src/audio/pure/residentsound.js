// The residents' recorded sounds, his picks of 2026-12-21: which recording each moment plays, how loud, and how far one
// play may stray from the next. The files are assets/residents/<name>.mp3, the voices all cut to one loudness.
// `bend`: the most its speed and pitch move either way.
export const SOUNDS = {
  maow: { level: 1.3, bend: 0.035 },
  mrrp: { level: 1.22, bend: 0.035 },
  meh: { level: 0.77, bend: 0.035 },
  'maow-birds': { level: 0.86, bend: 0.03 },
  hiss: { level: 0.6, bend: 0.04 },
  purr: { level: 0.93, bend: 0.03 },
  woof: { level: 0.82, bend: 0.035 },
  'woof-twice': { level: 0.94, bend: 0.035 },
  'woof-sharp': { level: 0.87, bend: 0.03 },
  'woof-soft': { level: 0.69, bend: 0.035 },
  howl: { level: 0.65, bend: 0.02 },
  whine: { level: 0.55, bend: 0.035 },
  'pen-floor': { level: 0.6, bend: 0.05 },
  'pen-desk': { level: 0.4, bend: 0.05 },
  'paw-glass': { level: 0.55, bend: 0.05 },
  fan: { level: 0.6, bend: 0.015 },
  jar: { level: 1.1, bend: 0.04 },
};

export const PISHI = { treat: 'maow', seat: 'mrrp', pen: 'meh', birds: 'maow-birds', hiss: 'hiss' };
export const JESSI = {
  hello: 'woof-soft', throw: 'woof-sharp', drop: 'woof', trick: 'woof', done: 'woof-twice', jar: 'woof-twice', biscuit: 'woof', toy: 'woof-twice',
  tail: 'woof', welcome: 'woof-twice', beg: 'whine', door: 'woof-twice', tag: 'woof-soft', ball: 'woof',
};
// She hears the jar before she answers it.
export const JAR_FIRST = 0.4;
export const PEN = { floor: 'pen-floor', desk: 'pen-desk', glass: 'paw-glass' };

// How much softer than its level a play may come out.
const DIP = 0.15;
export function vary(name, rand = Math.random) {
  const { level, bend } = SOUNDS[name];
  return { rate: 1 + bend * (rand() * 2 - 1), gain: level * (1 - DIP * rand()) };
}

// The purr's file is its loop with WRAP s of its own end before it and of its start after, so it joins without a click.
export const PURR = { loop: 5, wrap: 0.25, secs: 2.6, fadeIn: 0.12, fadeOut: 0.16 };

// A howl begun at `now`: when her head comes back down, and when the next may begin, a breath after this one has ended.
// `secs`: how long this one lasts; without it (nobody near, the sound off, no recording) the file's own length.
export const HOWL_SECS = 3.56;
export const howlTimes = (now, secs = HOWL_SECS) => ({ down: now + secs - 0.25, next: now + secs + 0.7 });
