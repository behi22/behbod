// What a MIDI keyboard says, read: a key down or up, the pedal, or everything let go. Anything else (its clock, its other knobs)
// is null. `vel` is how hard, 0 to 1, a soft touch still heard.
export function heard([status, a, b = 0]) {
  const kind = status & 0xf0;
  if (kind === 0x90 && b > 0) return { down: a, vel: 0.15 + 0.85 * (b / 127) };
  if (kind === 0x80 || kind === 0x90) return { up: a };
  if (kind === 0xb0 && a === 64) return { pedal: b >= 64 };
  if (kind === 0xb0 && (a === 120 || a === 123)) return { all: true };
  return null;
}
