// The light switch by the front door. `day`: daylight outside, 0 to 1; `lamps`: the switch eased, 0 off to 1 on.

// Stair-tread night lights and the balcony's string lights are not on it, so the dark house stays walkable.
const ON_SWITCH = /^(ceiling_light|downlight|(?!read_lamp)\w*_bulb|video_lamp\d*_glow|lightbar_glow|shelf_led|island_led|tea_cabinet_glow|kilim_light_glow|trophy_led)/;
const WARM = ['E_warm', 'E_warm_soft'];
export const onSwitch = (name, material) => WARM.includes(material) && ON_SWITCH.test(name);

// What the window still gives with the lamps off, in linear light: a dim moonlit room by night, most of it by day.
export const OFF = { night: [0.09, 0.105, 0.16], day: [0.5, 0.53, 0.6] };
const BULB_OFF = { night: 0.05, day: 0.16 };
const FILL_OFF = { night: 0.3, day: 0.75 };

const mix = (a, b, t) => a + (b - a) * t;
// At lamps = 1 every level is exactly 1, whatever the day, so the house with the lamps on looks as it always has.
const level = (off, lamps) => 1 - (1 - off) * (1 - lamps);
const clamp = v => Math.min(1, Math.max(0, v));

// The Movie scene turns the lamps down low and warm; `movie` eases it in and out, 0 to 1, under the switch's `lamps`.
export const MOVIE = { level: 0.22, warm: [1, 0.72, 0.42] };
export const dimsLamps = scene => scene === 'movie';
const shine = (lamps, movie) => clamp(lamps) * (1 - clamp(movie) * (1 - MOVIE.level));

export function roomLight(day, lamps, movie = 0) {
  const d = clamp(day), l = shine(lamps, movie), m = clamp(movie);
  return OFF.night.map((n, i) => level(mix(n, OFF.day[i], d), l * (1 - m * (1 - MOVIE.warm[i]))));
}
export const bulbLight = (day, lamps, movie = 0) => level(mix(BULB_OFF.night, BULB_OFF.day, clamp(day)), shine(lamps, movie));
// The library's own lamps, set in its shelves: with the room's off they stay on, low and warm.
export const SHELF_LOW = [0.4, 0.33, 0.25];
export const shelfLight = (day, lamps, movie = 0) => roomLight(day, lamps, movie).map((v, i) => Math.max(v, SHELF_LOW[i]));
// The library's reading lamp and the piano's are not on the switch: as the others go, what each gives by itself (a share of the light
// baked with all of them) comes back over the room's level, and in the library the light on people moves to its lamp, soft and near.
export const keptLight = (lamps, movie = 0) => 1 - shine(lamps, movie);
export const NEAR_LAMP = 0.3;
export const fillLight = (day, lamps, movie = 0) => level(mix(FILL_OFF.night, FILL_OFF.day, clamp(day)), shine(lamps, movie));

// Settles exactly on 0 or 1, so a finished flip back on leaves every level at exactly 1. A scene fades more slowly.
export function settle(k, on, dt, rate = on ? 14 : 20) {
  const to = on ? 1 : 0, next = k + (to - k) * Math.min(1, dt * rate);
  return Math.abs(next - to) < 0.004 ? to : next;
}
export const SCENE_RATE = 3;

// The balcony, past the window wall, keeps its own lights.
export const GLASS_Y = 15.12;
// The PC's case is lit inside by its own LEDs, coolant and strip: this much of that light stays with the lamps off.
export const OWN_LIGHT = 0.65;
export const indoors = y => y < GLASS_Y;

// The fire's glow is the one warm light kept low (under 1 m), so it is told apart from the lamps by height.
export function lightRole(l) {
  if (l.kind === 'hemi' || l.kind === 'sun') return 'fill';
  if (l.kind !== 'point' || l.role === 'rgb') return null;
  const [, y, z] = l.at;
  if (y < 0 || !indoors(y) || z < 1) return null;
  const c = parseInt(String(l.color).replace('#', ''), 16), r = c >> 16, b = c & 255;
  return r > b ? 'lamp' : null;
}

// Beside the front door on its handle side, on the south wall's face (y 0), turned to face into the hall. The spot is
// toward the door so the character does not stand in front of it, and clear of the mailbox's.
export const SWITCH = { x: 3.28, y: 0, z: 1.2, w: 0.085, h: 0.13 };
export const SPOT = { id: 'light_switch', at: [3.05, 0.62, 0], r: 0.4 };
export const label = on => (on ? 'Turn the lights off' : 'Turn the lights on');
export const said = on => (on ? 'Lights on.' : 'Lights off.');
export function lightsCommand(arg, on) {
  const a = String(arg || '').trim().toLowerCase();
  if (a === 'on' || a === 'off') return { set: a === 'on', lines: [a === 'on' ? 'lights on.' : 'lights off. the switch by the front door turns them back on.'] };
  if (a) return { set: null, lines: ['lights on  or  lights off'] };
  return { set: null, lines: [`the lights are ${on ? 'on' : 'off'}. lights on  or  lights off`] };
}
