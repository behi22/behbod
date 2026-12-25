// Sitting at the piano: the keyboard plays it (A W S E D F T G Y H U J K O L P ;, Z and X shift the octave), the
// keys on screen light up and can be tapped. Each song has two ways: Learn (the next keys glow gold and wait for you)
// and Play for me (it plays on, with BH-22 on the duet, even after you stand up and walk off). N shows the note names
// on the keys. With a `look`, the songs are picked from records or sheet music in a view of their own (songpick.js).
import { octaveFor } from './audio/pure/notes.js';
import { clock } from './pure/songpick.js';

const CSS = `
.pm { position: fixed; left: 50%; bottom: calc(14px + env(safe-area-inset-bottom, 0px)); transform: translateX(-50%); z-index: 30; width: min(760px, calc(100vw - 32px));
  box-sizing: border-box; padding: 12px; border-radius: 14px; background: rgba(10, 12, 18, .86); border: 1px solid rgba(255,255,255,.14);
  font: 500 12px/1.3 ui-monospace, Menlo, Consolas, monospace; color: #d8dee9; }
.pm-row { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; margin-bottom: 10px; }
.pm-row .grow { flex: 1 1 auto; color: #8a93a6; }
.pm button { font: inherit; color: #e8edf5; background: rgba(255,255,255,.06); border: 1px solid rgba(255,255,255,.16); border-radius: 999px; padding: 5px 10px; cursor: pointer; }
.pm button[aria-pressed="true"] { border-color: #3ee6c4; color: #3ee6c4; }
.pm-keys { position: relative; height: 92px; touch-action: none; user-select: none; }
.pm-w { position: absolute; top: 0; height: 92px; box-sizing: border-box; background: #eeeae2; border: 1px solid #23262d; border-radius: 0 0 4px 4px; }
.pm-b { position: absolute; top: 0; height: 56px; background: #15171c; border-radius: 0 0 3px 3px; z-index: 1; }
.pm-w.on { background: #3ee6c4; } .pm-b.on { background: #1fa58c; }
.pm-w.duet { background: #b993ff; } .pm-b.duet { background: #7a52d0; }
.pm-w.next { background: #f5c451; box-shadow: inset 0 -6px 0 #d69a1e; } .pm-b.next { background: #c48f1c; }
.pm-song { display: inline-flex; gap: 4px; align-items: center; margin-right: 6px; } .pm-song b { font-weight: 600; color: #e8edf5; margin-right: 2px; }
.pm-msg { color: #f5c451; }
.pm-pick { flex-wrap: nowrap; gap: 14px; }
.pm .pm-choose { flex: none; display: inline-flex; align-items: center; gap: 9px; padding: 8px 14px 8px 10px; font-weight: 700; color: #f1f5fb; border-color: rgba(62,230,196,.55); }
.pm .pm-choose:hover { background: rgba(62,230,196,.14); }
.pm-choose kbd { font: 700 11px/1 ui-monospace, Menlo, Consolas, monospace; color: #3ee6c4; border: 1.5px solid #3ee6c4; border-radius: 6px; padding: 4px 6px; }
.pm-now { flex: 1 1 auto; min-width: 0; display: flex; align-items: center; gap: 11px; }
.pm-now[hidden] { display: none; }
.pm-pic { flex: none; position: relative; width: 44px; height: 44px; display: grid; place-items: center; }
.pm-pic .sp-disc { inset: 0; box-shadow: 0 0 0 1px rgba(255,255,255,.22); } .pm-pic .sp-page { width: 31px; height: 44px; }
.pm-song-at { flex: 1 1 auto; min-width: 0; }
.pm-name { display: flex; justify-content: space-between; gap: 12px; white-space: nowrap; color: #e8edf5; } .pm-name b { font-weight: 700; } .pm-name span { color: #aab3c3; font-variant-numeric: tabular-nums; }
.pm-bar { height: 3px; margin-top: 7px; border-radius: 2px; background: rgba(255,255,255,.18); overflow: hidden; } .pm-bar i { display: block; height: 100%; width: 0; background: #3ee6c4; }
.pm-w span { position: absolute; bottom: 4px; left: 0; right: 0; text-align: center; color: #6a6f78; font-size: 10px; }
.pm-n { display: none; position: absolute; left: 0; right: 0; text-align: center; font-style: normal; font-weight: 700; pointer-events: none; }
.pm-keys.names .pm-n { display: block; }
.pm-w .pm-n { bottom: 19px; color: #2a2e36; font-size: 11px; }
.pm-b .pm-n { bottom: 5px; color: #d8dee9; font-size: 9px; font-weight: 600; }
@media (max-width: 560px) { .pm-pick { flex-wrap: wrap; justify-content: space-between; } .pm-now { order: 1; flex-basis: 100%; }
  .pm-keys.names .pm-b .pm-n { display: none; } .pm-w .pm-n { font-size: 10px; bottom: 18px; } }
`;
const LO = 48, HI = 84, BLACK = new Set([1, 3, 6, 8, 10]);
const LABELS = ['A', 'W', 'S', 'E', 'D', 'F', 'T', 'G', 'Y', 'H', 'U', 'J', 'K', 'O', 'L', 'P', ';'];
const NAMES = ['C', 'C\u266f', 'D', 'D\u266f', 'E', 'F', 'F\u266f', 'G', 'G\u266f', 'A', 'A\u266f', 'B'];
// The Cs carry their octave (C4 is middle C), so the names also say where you are on the keyboard.
export const noteName = m => NAMES[m % 12] + (m % 12 === 0 ? Math.floor(m / 12) - 1 : '');

export function makePianoMode(piano, { onExit, onPlay, onSilent, onLearned, store = null, look = null, panels = null }) {
  if (!document.getElementById('pm-css')) { const s = document.createElement('style'); s.id = 'pm-css'; s.textContent = CSS; document.head.append(s); }
  let el = null, keys = {}, duet = true, active = false, lesson = null, hint = null, board = null, struck = -1e9, lessons = 0;
  let names = store?.get('loft.notenames') === '1', namesBtn = null;
  let art = null, coming = null, now = null, beat = 0, pickedAt = Math.max(0, piano.songs.findIndex(s => s.id === 'golden-dreams'));
  function showNames() {
    board?.classList.toggle('names', names);
    namesBtn?.setAttribute('aria-pressed', String(names));
  }
  function toggleNames() { names = !names; store?.set('loft.notenames', names ? '1' : '0'); showNames(); }
  const light = (m, on, who) => { const k = keys[m]; if (!k) return; k.classList.toggle('on', on && who !== 'bh22'); k.classList.toggle('duet', on && who === 'bh22'); };
  function labels() {
    for (const k of Object.values(keys)) k.querySelector('span')?.remove();
    const base = 60 + 12 * piano.octave;
    LABELS.forEach((l, i) => { const k = keys[base + i]; if (k && !BLACK.has((base + i) % 12)) { const s = document.createElement('span'); s.textContent = l; k.append(s); } });
  }
  function build() {
    el = document.createElement('div'); el.className = 'pm'; el.setAttribute('role', 'dialog'); el.ariaLabel = 'Piano';
    const row = document.createElement('div'); row.className = 'pm-row';
    hint = document.createElement('span'); hint.className = 'grow'; hint.textContent = 'Play with the keys shown, Z and X for the octave';
    row.append(hint);
    const songs = document.createElement('div'); songs.className = look ? 'pm-row pm-pick' : 'pm-row';
    const button = (label, fn) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.addEventListener('click', fn); return b; };
    if (look) pickRow(songs, button);
    else for (const s of piano.songs) {
      const g = document.createElement('span'); g.className = 'pm-song';
      const name = document.createElement('b'); name.textContent = s.title.replace(/ No\. 1$/, '');
      g.append(name, button('Learn', () => learn(s)), button('Play for me', () => playFor(s)));
      songs.append(g);
    }
    const d = document.createElement('button'); d.type = 'button'; d.textContent = 'BH-22 duet'; d.setAttribute('aria-pressed', String(duet));
    d.addEventListener('click', () => { duet = !duet; d.setAttribute('aria-pressed', String(duet)); });
    const stop = document.createElement('button'); stop.type = 'button'; stop.textContent = 'Stop';
    stop.addEventListener('click', () => { piano.stopSong(); endLesson(); for (const m of Object.keys(keys)) light(+m, false); });
    const up = document.createElement('button'); up.type = 'button'; up.textContent = 'Stand up';
    up.addEventListener('click', () => onExit());
    row.append(d, stop, up);
    const tools = look ? songs : document.createElement('div'); tools.className ||= 'pm-row';
    namesBtn = button('Note names', toggleNames); namesBtn.title = 'Show the note names on the keys (N)'; namesBtn.setAttribute('aria-keyshortcuts', 'N');
    tools.append(namesBtn);
    board = document.createElement('div'); board.className = 'pm-keys';
    const whites = []; for (let m = LO; m <= HI; m++) if (!BLACK.has(m % 12)) whites.push(m);
    const w = 100 / whites.length;
    keys = {};
    whites.forEach((m, i) => { const k = document.createElement('div'); k.className = 'pm-w'; k.style.left = i * w + '%'; k.style.width = w + '%'; k.dataset.m = m; board.append(k); keys[m] = k; });
    for (let m = LO; m <= HI; m++) {
      if (!BLACK.has(m % 12)) continue;
      const i = whites.indexOf(m - 1);
      const k = document.createElement('div'); k.className = 'pm-b'; k.style.left = (i + 0.68) * w + '%'; k.style.width = w * 0.64 + '%'; k.dataset.m = m; board.append(k); keys[m] = k;
    }
    for (const [m, k] of Object.entries(keys)) { const n = document.createElement('i'); n.className = 'pm-n'; n.textContent = noteName(+m); k.append(n); }
    // Tapping the keys on screen plays them too, so it works on a phone.
    const held = new Map();
    board.addEventListener('pointerdown', e => {
      const m = +e.target.closest('[data-m]')?.dataset.m;
      if (!m) return;
      board.setPointerCapture(e.pointerId);
      held.set(e.pointerId, m); piano.noteOn(m, 0.75); light(m, true); onPlay(); pressed(m); struck = performance.now();
    });
    const release = e => { const m = held.get(e.pointerId); if (m) { piano.noteOff(m); light(m, false); held.delete(e.pointerId); } };
    board.addEventListener('pointerup', release);
    board.addEventListener('pointercancel', release);
    el.append(row, songs, tools, board);
    document.body.append(el);
    labels();
    showNames();
    if (lesson) showStep();
  }
  // The way to the songs, and beside it the one on now: its record or its first page, and how far in it is.
  function pickRow(row, button) {
    const open = button('Choose a song', choose);
    open.className = 'pm-choose';
    if (!matchMedia('(pointer: coarse)').matches) { const k = document.createElement('kbd'); k.textContent = 'Enter'; open.prepend(k); }
    now = document.createElement('div'); now.className = 'pm-now'; now.hidden = true;
    now.innerHTML = '<div class="pm-pic"></div><div class="pm-song-at"><div class="pm-name"><b></b><span></span></div><div class="pm-bar"><i></i></div></div>';
    row.append(open, now);
    coming ||= import('./songpick.js').then(m => { art = m; m.warm(look); showNow(); }).catch(e => { coming = null; console.warn('[loft] songs:', e.message); });
    beat = setInterval(showNow, 250);
  }
  function showNow() {
    if (!art || !now) return;
    const on = piano.song || lesson;
    now.hidden = !on;
    if (!on) return;
    const { heading, seconds } = art.songFacts(on.id), done = lesson ? lesson.i / lesson.steps.length : Math.min(1, Math.max(0, on.at) / seconds);
    if (now.dataset.id !== on.id) { now.dataset.id = on.id; now.querySelector('.pm-pic').replaceChildren(art.thumb(look, on.id)); now.querySelector('b').textContent = heading; }
    now.querySelector('.sp-disc')?.classList.toggle('turning', !lesson);
    now.querySelector('span').textContent = lesson ? `${lesson.i + 1} of ${lesson.steps.length}` : `${clock(Math.min(seconds, Math.max(0, on.at)))} / ${clock(seconds)}`;
    now.querySelector('i').style.width = `${(done * 100).toFixed(1)}%`;
  }
  async function choose() {
    await coming;
    if (!art || !active || panels().open) return;
    const back = () => panels().close(), of = id => piano.songs.find(s => s.id === id);
    const flow = art.songPick({ look, start: pickedAt, playing: piano.song?.id, onBack: back,
      onListen: id => { back(); playFor(of(id)); showNow(); }, onLearn: id => { back(); learn(of(id)); showNow(); } });
    panels().show(look === 'vinyl' ? 'Choose a record' : 'Choose the music', () => flow.nodes, 'songs', () => { pickedAt = flow.at; flow.stop(); }, flow.key);
  }
  // Nothing plays for a visitor who keeps the sound off: they are told, and it does not count as played.
  function playFor(s) {
    endLesson();
    if (piano.playSong(s.id, { duet, onNote: n => light(n.midi, n.on, n.who) })) onPlay(); else onSilent();
  }
  // Learn: the tune, a note at a time, moved by octaves onto the keys on screen.
  function learn(s) {
    piano.stopSong();
    const tune = piano.lead(s.id);
    if (!tune.length) return;
    const lo = Math.min(...tune.map(n => n.midi)), hi = Math.max(...tune.map(n => n.midi));
    let shift = 0;
    while (lo + shift < LO) shift += 12;
    while (hi + shift > HI && lo + shift - 12 >= LO) shift -= 12;
    const steps = tune.map(n => ({ t: n.t, midi: n.midi + shift }));
    piano.setOctave(Math.round((lo + shift - 60) / 12));
    labels();
    lesson = { id: s.id, run: `lesson ${++lessons}`, title: s.title.replace(/ No\. 1$/, ''), steps, i: 0 };
    showStep();
  }
  function endLesson() { lesson = null; for (const k of Object.values(keys)) k.classList.remove('next'); if (hint) { hint.textContent = 'Play with the keys shown, Z and X for the octave'; hint.classList.remove('pm-msg'); } }
  function showStep() {
    for (const k of Object.values(keys)) k.classList.remove('next');
    if (!lesson) return;
    const { midi } = lesson.steps[lesson.i];
    keys[midi]?.classList.add('next');
    // A tune can be wider than the letter keys: they move by an octave when the next note is out of their reach.
    const octave = octaveFor(midi, piano.octave);
    if (octave !== piano.octave) { piano.setOctave(octave); labels(); }
    hint.textContent = `${lesson.title}: ${lesson.i + 1} of ${lesson.steps.length}. Play the gold keys.`;
    hint.classList.add('pm-msg');
  }
  function pressed(m) {
    if (!lesson || m !== lesson.steps[lesson.i].midi) return;
    lesson.i++;
    if (lesson.i < lesson.steps.length) { showStep(); return; }
    const title = lesson.title;
    endLesson();
    hint.textContent = `You played ${title}!`; hint.classList.add('pm-msg');
    onLearned?.(title);
  }
  return {
    get active() { return active; },
    enter() { if (active) return; active = true; build(); },
    // A song set playing keeps going after you stand up; a lesson ends with you.
    exit() { if (!active) return; active = false; lesson = null; clearInterval(beat); el?.remove(); el = board = namesBtn = now = null; },
    // The lesson under way, for the sheet music: the song, which lesson, and where its next step is in the song.
    get lesson() { return lesson ? { id: lesson.id, run: lesson.run, at: lesson.steps[lesson.i].t, live: false } : null; },
    // When you last struck a key yourself (performance.now()), played or tapped.
    get struck() { return struck; },
    // Returns true when the key belonged to the piano.
    key(e) {
      if (e.code === 'KeyZ' || e.code === 'KeyX') { piano.keyToMidi(e); labels(); return true; }
      // With Ctrl, Cmd or Alt held the key is the browser's (its zoom, a new window), not the piano's.
      if (!e.ctrlKey && !e.metaKey && !e.altKey) {
        // On a button Enter presses it.
        if (look && e.key === 'Enter' && !el.contains(document.activeElement)) { if (!e.repeat) choose(); return true; }
        if (e.code === 'KeyN') { if (!e.repeat) toggleNames(); return true; }
      }
      const m = piano.keyToMidi(e);
      if (m === null) return false;
      if (!e.repeat) { piano.noteOn(m, 0.75); light(m, true); onPlay(); pressed(m); struck = performance.now(); }
      return true;
    },
    keyup(e) { const m = piano.keyToMidi(e); if (m !== null) { piano.noteOff(m); light(m, false); } },
  };
}
