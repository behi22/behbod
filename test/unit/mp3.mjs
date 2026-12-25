import assert from 'node:assert/strict';

// An MP3's own rate, and its length from the Info header: frames of samples, less the encoder's own padding.
export function mp3(b) {
  const low = !(b[1] & 8), rate = [44100, 48000, 32000][(b[2] >> 2) & 3] / (low ? 2 : 1), tag = Math.max(b.indexOf('Info'), b.indexOf('Xing'));
  assert.ok(tag > 0 && tag < 64 && b.readUInt32BE(tag + 4) === 15, 'its Info header');
  const pad = b.readUIntBE(tag + 141, 3);
  return { rate, secs: (b.readUInt32BE(tag + 8) * (low ? 576 : 1152) - (pad >> 12) - (pad & 4095)) / rate };
}
