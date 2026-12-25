// What you play, written down as a song's own data (audio/pure/songs.js says how), so everything that shows a song shows it
// too. Kept short enough for the browser to keep.
export const LONGEST = 600, MOST = 5000;    // seconds, notes

export function makeRecording(t0) {
  const notes = [], down = new Map(), pedal = [];
  let foot = null;
  const at = t => Math.round((t - t0) * 1000) / 1000;
  const off = (m, t) => { const n = down.get(m); if (n) { n[1] = Math.max(0.05, Math.round((at(t) - n[0]) * 1000) / 1000); down.delete(m); } };
  return {
    get count() { return notes.length; },
    full: t => t - t0 > LONGEST || notes.length >= MOST,
    on(m, vel, t) { off(m, t); const n = [at(t), 0.3, m, Math.round(vel * 100) / 100, m < 60 ? 'L' : 'R']; notes.push(n); down.set(m, n); }, off,
    pedal(on, t) { if (on && foot === null) foot = at(t); else if (!on && foot !== null) { pedal.push([foot, at(t)]); foot = null; } },
    // It starts with its first note, not with the silence before it. Nothing played: null.
    end(t) {
      for (const m of [...down.keys()]) off(m, t);
      this.pedal(false, t);
      if (!notes.length) return null;
      const from = notes[0][0], r = v => Math.round((v - from) * 1000) / 1000;
      return asSong({ notes: notes.map(([a, ...rest]) => [r(a), ...rest]), pedal: pedal.filter(([, b]) => b > from).map(([a, b]) => [Math.max(0, r(a)), r(b)]) });
    },
  };
}

const num = (v, a, b) => typeof v === 'number' && v >= a && v <= b;
// A recording read back from the browser, or null when it is not one.
export function asSong(raw) {
  const { notes, pedal } = raw || {};
  if (!Array.isArray(notes) || !notes.length || notes.length > MOST || !notes.every(n => Array.isArray(n) && num(n[0], 0, LONGEST + 60) && num(n[1], 0, LONGEST) && Number.isInteger(n[2]) && num(n[2], 21, 108) && num(n[3], 0, 1) && (n[4] === 'L' || n[4] === 'R'))) return null;
  return { id: 'mine', title: 'What you played', by: 'You', notes, pedal: (Array.isArray(pedal) ? pedal : []).filter(p => Array.isArray(p) && num(p[0], 0, LONGEST + 60) && num(p[1], p[0], LONGEST + 60)) };
}
