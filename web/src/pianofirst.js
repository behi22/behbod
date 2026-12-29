import { songData } from './audio/pure/songdata.js';
import { makeKeyMap } from './audio/pure/notes.js';
import { SONGS } from './audio/pure/songs.js';
import { partsOf } from './pure/lesson.js';
import { makePianoScreen, makeSongChip } from './pianoscreen.js';
import { makePages } from './pianopages.js';
import { makeKeySigns } from './keysigns.js';
import { songBooks, bookThumb } from './songbooks.js';
import { offstage } from './pace.js';

// The first shadow, slant or light of its kind costs the browser up to half a second: a stutter at the piano, and pictures lost
// if my story plays. So everything the piano's screens are drawn with is shown once, a piece at a time: under the door, never
// over it (white pages shine through even at a hundredth), and never while the story plays.
export async function showPianoOnce({ coarse, door }) {
  const keys = makeKeyMap(60), { say } = makeKeySigns();
  const room = document.createElement('div'); room.inert = true; room.setAttribute('aria-hidden', 'true'); room.style.cssText = 'position:fixed;inset:0;opacity:.01;pointer-events:none'; room.style.zIndex = getComputedStyle(door).zIndex - 1; document.body.append(room);
  const open = () => { if (door.classList.contains('gone')) throw new Error('the door is open'); };
  const seen = async (frames = 2) => { for (let i = 0; i < frames; i++) await new Promise(r => { requestAnimationFrame(r); setTimeout(r, 100); }).then(open); await offstage(); open(); };
  const d = songData(SONGS[0].id), t = d.notes[20].t + 0.05, on = new Map([[60, 'left'], [73, 'right']]);
  const nook = document.createElement('div'), left = makeSongChip({ host: nook, stop: null, skip: null }); nook.className = 'corner'; nook.style.zIndex = 40; room.append(nook);
  try {
    const st = makePages(), s = makePianoScreen({ stage: st, on: {}, coarse, midi: true, host: room });
    const base = { data: null, playing: false, music: false, part: 'both', parts: [], waits: true, rate: 1, loop: null, loopFrom: null, letters: keys.letters(say), reach: keys.octaves, rows: 1, level: 1, cover: bookThumb };
    s.show({ ...base, mode: 'free' }); st.fit(); await seen(10);
    // One key alone going down and up on a keyboard already drawn is a drawing of its own.
    const still = new Map(); for (const m of [61, 60]) { s.light(new Map([[m, 'left']]), still, still); st.draw({ song: null, own: [{ t: 0, hold: 0, midi: m, open: true }], run: 1, seen: m }); await seen(5); s.light(still, still, still); await seen(5); }
    s.light(on, new Map([[64, 'right'], [66, 'right']]), new Map([[67, 'left']])); s.word('A'); await seen();
    left.show(SONGS[0]);
    const lit = new Map(d.notes.slice(12, 22).map((_, i) => [i + 12, 'right']));
    s.show({ mode: 'listen', data: d, playing: true, music: true }); s.clockTo(t, d); st.draw({ song: d, at: t, lit }); await seen();
    // The page half turned, and the pages after it drawn.
    const next = d.notes.map(n => n.t).find(x => { st.draw({ song: d, at: x - 0.1, lit }); return st.open.turned > 0; }); if (next) await seen(3);
    left.show(SONGS[1]); left.at(0.5); s.show({ mode: 'learn', parts: partsOf(d) }); st.draw({ song: d, at: t, lit }); await seen();
    s.stop();
    const none = () => {}, view = songBooks({ room: () => bookThumb(null), onBack: none, onListen: none, onLearn: none }), box = document.createElement('div'), wall = document.createElement('div');
    box.className = 'pn-box'; wall.className = 'pn pn-books'; box.append(...view.nodes); wall.append(box); room.append(wall); await seen(); view.key({ key: 'ArrowRight' }); await seen();
  } finally { room.remove(); }
}
