// The house's background sounds: where each one lives, how it fades with distance, and how loud it may ever be.
// Loudness is LUFS. Nothing here is louder at its loudest spot than UNDER.each below my story (the film's song), and
// everything together, anywhere, stays UNDER.all below it.
export const STORY = -14;
export const UNDER = { each: 24, all: 20 };

// Every file is brought to this loudness; `loud` is how loud it is in the house where it is heard best. `secs` is how long
// the loop is and `rate` what it was recorded at.
export const FILE = -20;
export const SOUNDS = {
  fire: { loud: -40, secs: 24, rate: 24000 },
  city: { loud: -43, secs: 24, rate: 24000 },
  hum: { loud: -50, secs: 24, rate: 24000 },
  sea: { loud: -40, secs: 36, rate: 32000 },
  wind: { loud: -43, secs: 30, rate: 24000 },
  rainin: { loud: -42, secs: 24, rate: 32000 },
  rainout: { loud: -38, secs: 24, rate: 32000 },
  printer: { loud: -48, secs: 20, rate: 24000 },
};
export const gainFor = name => 10 ** ((SOUNDS[name].loud - FILE) / 20);

// Blender's axes, as in world.json: x, north, height.
export const HEARTH = [0.3, 10.6, 0.4], DOOR = [11.7, 15.1], PRINTER = [21.6, 3];
const GLASS = 15.1;
const smooth = (a, b, v) => { const k = Math.max(0, Math.min(1, (v - a) / (b - a))); return k * k * (3 - 2 * k); };

// How much of each I hear standing at x, north, z: 0 to 1. The terrace's sounds come in at the door and nowhere else,
// nothing jumps as I step through it, and the printer is heard beside it while it works and is gone at three metres.
export function heardAt(x, north, z, rainy = false, printing = false) {
  const past = north - GLASS, out = past > 0, door = Math.hypot(x - DOOR[0], past);
  const open = out ? 0.4 + 0.6 * smooth(0, 1.5, door) : 0.4 * (1 - smooth(0.2, 1.8, door));
  const house = smooth(-1.2, 0.6, north), window = 1 - smooth(1, 9.5, -past);
  const indoors = Math.max(0.3 + 0.7 * window, 0.3 + 0.25 * smooth(0.5, 3, z)) * house;
  return {
    fire: out ? 0 : (1 - smooth(1.8, 8.5, Math.hypot(x - HEARTH[0], north - HEARTH[1], z + 0.6 - HEARTH[2]))) * house,
    city: out ? 0.63 + 0.37 * smooth(0, 1.5, past) : 0.63 * window,
    hum: out ? 1 - smooth(0, 1.5, past) : 1,
    sea: open,
    wind: open,
    rainin: !rainy ? 0 : out ? 1 - smooth(0, 1.7, door) : indoors,
    rainout: rainy ? open : 0,
    printer: printing && !out && z < 2 ? 1 - smooth(1, 3, Math.hypot(x - PRINTER[0], north - PRINTER[1])) : 0,
  };
}

// The terrace's own are fetched on the way to its door, so they are there when it opens.
export const soon = (north, rainy = false) => (north > 10 ? ['sea', 'wind', ...(rainy ? ['rainout'] : [])] : []);
// The glass takes the top off the city: how high it is let through, in Hz.
export const cityTop = north => 900 + 2600 * smooth(0, 1.5, north - GLASS);
