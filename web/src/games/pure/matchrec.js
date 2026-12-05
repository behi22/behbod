// Saves on film, for the save of the week in 3D: the match is written down thirty times a second (every player's
// place, facing and move, and the ball), and when BEHI FC's keeper saves a shot the seconds round it are kept as a
// clip, with points for how hard it was. Plain numbers only, so a clip packs into storage and plays back anywhere.
import { newMatch, stepMatch, DT } from './football.js';

export const HZ = 30, BEFORE = 2.6, AFTER = 1.4;
export const KINDS = ['', 'pass', 'cross', 'shoot', 'header', 'tackle', 'slide', 'dive', 'throw', 'punt'];
const r3 = v => Math.round(v * 1000) / 1000;

// One frame: [ball x, y, z, q0..q3], then per player [x, y, face, vx, vy, move, move time, dive side, high dive].
export function snapshot(m) {
  const b = m.ball;
  return {
    b: [r3(b.x), r3(b.y), r3(b.z), ...b.q.map(r3)],
    p: m.players.map(p => [r3(p.x), r3(p.y), r3(p.face), r3(p.vx), r3(p.vy), p.act ? KINDS.indexOf(p.act.kind) : 0, p.act ? r3(p.act.t) : 0, p.act?.side || 0, p.act?.high ? 1 : 0]),
  };
}

// Points for a save: two for each metre the keeper went from where it stood when the shot was struck, one and a half
// for a dive, up to one for a shot from close in, and one for a ball held rather than pushed away.
export function savePoints({ moved, dived, distance, held }) {
  return Math.round((2 * moved + (dived ? 1.5 : 0) + Math.max(0, Math.min(1, (14 - distance) / 8)) + (held ? 1 : 0)) * 10) / 10;
}

export function makeRecorder({ keeperTeam = 0 } = {}) {
  const ring = [], keep = Math.ceil((BEFORE + AFTER) * HZ) + 4, waiting = [], clips = [];
  let acc = 0, frame = 0, shot = null;
  return {
    clips,
    // After each step of the match, with that step's events.
    step(m, evs) {
      for (const e of evs) {
        const k = m.players.find(p => p.team === keeperTeam && p.role === 'keeper');
        if (e.kind === 'shot' && e.by.team !== keeperTeam) shot = { kx: k.x, ky: k.y, distance: Math.hypot(m.ball.x - k.x, m.ball.y - k.y), frame };
        if (e.kind === 'save' && e.by.team === keeperTeam && shot) {
          waiting.push({ until: frame + Math.round(AFTER * HZ), at: frame, info: { moved: Math.hypot(k.x - shot.kx, k.y - shot.ky), dived: k.act?.kind === 'dive', distance: shot.distance, held: !!e.held, minute: m.clock } });
          shot = null;
        }
        if (e.kind === 'goal' || e.kind === 'kickoff') shot = null;
      }
      acc += DT;
      if (acc + 1e-9 < 1 / HZ) return;
      acc -= 1 / HZ;
      ring.push(snapshot(m)); frame++;
      if (ring.length > keep) ring.shift();
      while (waiting.length && frame >= waiting[0].until) {
        const w = waiting.shift(), frames = ring.slice(-Math.round((BEFORE + AFTER) * HZ));
        clips.push({ frames, saveAt: frames.length - (frame - w.at), points: savePoints(w.info), ...w.info });
      }
    },
  };
}

// A string to a seed, the same everywhere.
export function seedOf(text) { let h = 2166136261; for (const c of String(text)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; } return (h % 2147483646) + 1; }

// The house's save of the week: its match for the week (the same seed for everyone), played until BEHI FC's keeper
// has made four saves or six minutes have gone, the best of them kept. `run(steps)` plays a slice; done says when.
export function makeWeekSearch(week, { maxClock = 360, maxSaves = 4 } = {}) {
  let s = seedOf(week);
  const rand = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const m = newMatch({ kickoff: seedOf(week + 'k') % 2 }), rec = makeRecorder();
  return {
    run(steps) {
      for (let i = 0; i < steps && !this.done; i++) rec.step(m, stepMatch(m, rand));
      return this.done;
    },
    get done() { return m.clock >= maxClock || rec.clips.length >= maxSaves; },
    get best() { return rec.clips.reduce((a, c) => (!a || c.points > a.points ? c : a), null); },
    get clock() { return m.clock; },
  };
}
