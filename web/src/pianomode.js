// Sitting at the piano. Three things to do: play it freely (where one starts), have a song played, or learn one. The letters,
// a finger, the mouse and a MIDI keyboard all play the same 88 keys. pianoscreen.js is what one sees of it, pianolights.js
// the real keys, songbooks.js where the songs are.
import { octaveFor } from './audio/pure/notes.js';
import { songData, finder } from './audio/pure/songdata.js';
import { LOW, HIGH, saidName } from './pure/pianokeys.js';
import { makeLesson, PARTS, stepsOf } from './pure/lesson.js';
import { COLOURS } from './pure/pianolooks.js';
import { makeShuffle } from './pure/shuffle.js';
import { SONGS } from './audio/pure/songs.js';
import { settle } from './pace.js';
import { makePianoScreen, makeSongChip } from './pianoscreen.js';
import { makePages } from './pianopages.js';
import { makeMidiKeys } from './midikeys.js';
import { makeKeySigns } from './keysigns.js';
import { songBooks, bookThumb, warmBooks } from './songbooks.js';

const RATES = [0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1, 1.1, 1.25, 1.5], BREATH = 2500, PAUSE = 1.6;
const SHOWN = 'loft.piano.letters', LOUD = 'loft.piano.loud', FORGOTTEN = ['loft.piano.mine', 'loft.notenames'];

export function makePianoMode(piano, { onExit, onPlay, onSilent, onLearned, toast = () => {}, store = null, panels = null, lights = null, coarse = false, soundOn = () => true, host = document.body, params = null, room = null }) {
  let records = null, active = false, screen = null, stage = null, mode = 'free', shown = 0;
  let song = null, rest = 0, rate = 1, loop = null, loopFrom = null, duet = false;
  let lesson = null, part = 'tune', waits = true, held = true, by = coarse ? 'pointer' : 'letters', struck = -1e9, drawnAt = 0, foot = false, asked = '';
  let shuffle = makeShuffle(SONGS.map(s => s.id)), coming = 0, own = [], ownFrom = 0, ownRun = 0, ownSeen = 0, quietAt = 0;
  const down = new Map(), letterKeys = piano.keymap;
  // The letters: not shown, for one hand, or for two.
  let hands = store?.get(SHOWN) === '2' ? 2 : 1, showLetters = store?.get(SHOWN) !== '0';
  for (const k of FORGOTTEN) store?.drop(k);
  const chip = makeSongChip({ host: host.querySelector('.corner'), skip, stop: () => { wait(); piano.fadeSong(0.8); chip.show(null); } });
  const secs = () => performance.now() / 1000, finders = new WeakMap();
  const find = d => { let f = finders.get(d); if (!f) finders.set(d, f = finder(d.notes, n => Math.max(0.06, n.hold - 0.04))); return f; };
  const data = () => (song ? songData(song, duet && mode === 'listen') : null);
  const midi = makeMidiKeys({ strike: (m, vel) => { if (active) strike(m, vel, 'midi'); }, letGo: m => let_(m), pedal: on => { if (active && mode === 'free') pedal(on); }, changed: () => { if (active) say(); } });
  const signs = makeKeySigns({ changed: () => { if (active) say(); } });

  // ---------- your own playing ----------
  const mine = m => (mode === 'free' ? (m < 60 ? 'left' : 'right') : 'you'), whose = n => (n.who === 'bh22' ? 'bh22' : n.hand === 'L' ? 'left' : 'right');
  function strike(m, vel, how) {
    if (m < LOW || m > HIGH) return;
    if (mode === 'free') {
      const t = secs();
      if (!own.length || t - ownFrom > 600) { own = []; ownFrom = t; ownRun++; }
      // A silence takes no more room on the page than a breath.
      else if (!down.size && t - quietAt > PAUSE) ownFrom += t - quietAt - PAUSE;
      for (const n of own) if (n.midi === m && n.open) { n.open = false; n.hold = t - ownFrom - n.t; }
      own.push({ t: t - ownFrom, hold: 0, midi: m, open: true }); ownSeen++;
    }
    by = how; struck = performance.now();
    piano.noteOn(m, vel); down.set(m, vel); onPlay();
    lesson?.press(m);
  }
  function let_(m) {
    if (!down.delete(m)) return;
    piano.noteOff(m); quietAt = secs();
    for (const n of own) if (n.midi === m && n.open) { n.open = false; n.hold = quietAt - ownFrom - n.t; ownSeen++; }
  }
  function letAll() { for (const m of [...down.keys()]) let_(m); }
  function pedal(on) { if (foot === on) return; foot = on; piano.setSustain(on); screen?.pedal(on); }

  // ---------- a song, played for you or by you ----------
  const at = () => (lesson ? lesson.at : piano.song ? piano.song.at : rest);
  const playing = () => (lesson ? !held : piano.playing);
  function partsOf(d) { const sizes = new Map(PARTS.map(p => [p, stepsOf(d.notes, p).reduce((n, s) => n + s.notes.length, 0)])); return PARTS.filter(p => sizes.get(p) && !(p === 'tune' && sizes.get('tune') === sizes.get('right'))); }
  // One song after another until told to stop: a breath after the last note, the next begins, sitting there or gone.
  function wait(then, ms = BREATH) { clearTimeout(coming); coming = then ? setTimeout(() => { coming = 0; then(); }, ms) : 0; }
  function onward() { song = shuffle.after(song); rest = 0; loop = loopFrom = null; }
  function another() {
    if (!soundOn()) { chip.show(null); if (active) say(); return; }
    onward();
    listen(0); if (!active) chip.show(data());
  }
  // From the bar: the name turns at once, the old song fades under it, and pressed again before the next begins it goes one further.
  function skip() {
    if (!soundOn()) { another(); return; }
    onward(); chip.show(data()); piano.fadeSong(0.3); wait(() => listen(0), 350);
  }
  function letGo() { wait(); if (lesson) rest = lesson.at; else if (piano.song) rest = piano.song.at; piano.stopSong(); lesson = null; pedal(false); screen?.pedal(false); }
  function listen(from = rest) {
    const d = data(); if (!d) return;
    wait();
    if (!soundOn()) { onSilent(); say(); return; }
    if (from >= d.duration - 0.1) from = 0;
    if (piano.playSong(song, { duet, from, rate, loop, onEnd: ({ completed }) => { if (!completed) return; rest = 0; wait(another); if (active) say(); } })) onPlay();
    say();
  }
  // What of a step you can get at, as you are playing now; the letters and the small keyboard go where the step is.
  function reach(midis, step) {
    if (by === 'midi') return midis;
    if (by === 'pointer') return screen ? screen.reach(midis) : midis;
    if (letterKeys.rows === 2) {
      const d = data(), hand = h => step.notes.filter(i => d.notes[i].hand === h).map(i => d.notes[i].midi), L = hand('L'), R = hand('R'), was = letterKeys.octaves;
      letterKeys.setOctaves(L.length ? octaveFor(L, was[0]) : was[0], R.length ? octaveFor(R, was[1]) : was[1]);
    } else letterKeys.setOctave(octaveFor(midis, letterKeys.octave));
    screen?.show(letters());
    const can = letterKeys.letters();
    return midis.filter(m => can.has(m));
  }
  function learn(from = rest) {
    const d = data(); if (!d) return;
    const has = partsOf(d); if (!has.includes(part)) part = has[0];
    letterKeys.setRows(part === 'both' ? 2 : hands);
    held = false;
    lesson = makeLesson(d, { part, waits, rate, loop, from: from >= d.duration - 0.1 ? 0 : from, reach, play: n => piano.strike(n.midi, n.vel, n.dur / rate),
      tell: kind => {
        if (kind === 'step') tellNext();
        if (kind === 'end') { const all = lesson.hits + lesson.misses; if (waits && lesson.count) { screen.word(`You played ${d.title} all the way through`); onLearned?.(d.title); } else screen.word(`You had ${lesson.hits} of ${all} notes`); held = true; rest = 0; say(); }
      } });
    // Its first note waits before there is a lesson to tell of.
    say(); tellNext();
  }
  function tellNext() {
    if (!lesson || !waits || !screen) return;
    const d = lesson.data, s = lesson.step; if (!s) return;
    const words = s.notes.map(i => `${saidName(d.notes[i].midi)}${lesson.need.includes(d.notes[i].midi) ? '' : ', the house'}`).join(', '), hand = new Set(s.notes.map(i => d.notes[i].hand));
    screen.tell(`${words}. ${hand.size > 1 ? 'Both hands' : hand.has('L') ? 'Left hand' : 'Right hand'}, ${lesson.index + 1} of ${lesson.count}`);
  }
  function go(to) {
    if (to === mode && to !== 'free' && song) return;
    if (to !== 'free' && !song) { songs(); return; }
    const from = at(); letAll(); letGo(); mode = to; loopFrom = null; letterKeys.setRows(hands); screen.word(); screen.tell('');
    rest = from; if (to === 'free') own = []; else if (to === 'listen') listen(); else learn();
    say();
  }
  function take(id, to) { if (song !== id) { letGo(); song = id; rest = 0; loop = null; } else if (to !== mode) letGo(); mode = 'free'; go(to); }
  const act = {
    songs, mode: go, stand: keep => onExit({ keep }),
    play() { if (mode === 'free') return; if (lesson) { if (lesson.ended) { screen.word(); rest = 0; learn(0); return; } held = !held; if (held) letAll(); } else if (piano.song) { if (piano.playing) piano.pause(); else piano.resume(); } else listen(); say(); },
    seek(t) { rest = t; if (lesson) { if (lesson.ended) learn(t); else lesson.seek(t); } else piano.seek(t); },
    speed(d) { const i = RATES.reduce((b, r, k) => (Math.abs(r - rate) < Math.abs(RATES[b] - rate) ? k : b), 0); rate = RATES[Math.max(0, Math.min(RATES.length - 1, i + d))]; if (lesson) lesson.rate = rate; else piano.setRate(rate); say(); },
    loud(k) { piano.setLevel(k); store?.set(LOUD, String(k)); say(); },
    // One press marks where it starts, the next where it ends, each at its bar line; the third lets it go.
    loop() {
      const d = data(), t = Math.max(0, at()), bar = d.bars.findLastIndex(b => b <= t + 0.05);
      if (loop) { loop = null; loopFrom = null; } else if (loopFrom === null) loopFrom = d.bars[Math.max(0, bar)];
      else { const end = d.bars[Math.min(d.bars.length - 1, bar + 1)] ?? d.duration; loop = end > loopFrom ? [loopFrom, end] : [d.bars[Math.max(0, bar)], loopFrom]; loopFrom = null; }
      if (lesson) lesson.loop = loop; else piano.setLoop(loop); say();
    },
    duet() { duet = !duet; const t = at(); piano.stopSong(); listen(t); },
    part(p) { part = p; rest = lesson ? lesson.at : rest; learn(); },
    waits() { waits = !waits; if (lesson) lesson.waits = waits; say(); },
    pedal() { pedal(!foot); }, shift(d, row = null) { letterKeys.shift(d, row); say(); },
    rows(n) { showLetters = n > 0; if (n) { hands = n; letterKeys.setRows(n); } store?.set(SHOWN, String(n)); say(); },
    down: (m, vel) => strike(m, vel, 'pointer'), up: let_, midi: plug,
  };

  // Asked for only when its button is pressed.
  async function plug() {
    try { const is = await midi.ask(); toast(is ? `${midi.names[0]} is in. Play.` : 'No MIDI keyboard found yet. Plug it in and it joins by itself.'); }
    catch { toast('The browser did not let the MIDI keyboard in. Allow MIDI beside the address of this page, then press again.'); }
  }

  // ---------- what is on the screen ----------
  const short = m => saidName(m).replace(' sharp ', '\u266f').replace(' ', '');
  const letters = () => ({ letters: coarse || mode === 'listen' || !showLetters ? new Map() : letterKeys.letters(signs.say), reach: letterKeys.octaves, rows: showLetters ? letterKeys.rows : 0 });
  function say() {
    if (!screen) return;
    const d = data();
    screen.show({ mode, data: d, playing: playing(), music: piano.playing || !!coming, part, parts: d && mode === 'learn' ? partsOf(d) : [], waits, rate, loop, loopFrom, duet, level: piano.level, plugged: midi.names.length > 0, ...letters(), cover: bookThumb });
    if (d) screen.clockTo(at(), d);
    if (mode !== 'learn') screen.word();
  }
  function songs() {
    if (!panels || panels().open) return;
    const close = () => panels().close(), listen_ = id => { close(); take(id, 'listen'); }, learn_ = id => { close(); take(id, 'learn'); };
    if (records) { const view = records({ playing: piano.song?.id, start: song, onBack: close, onListen: listen_, onLearn: learn_ }); panels().show('Choose a record', () => view.nodes, 'songs', null, view.key); return; }
    const view = songBooks({ start: song, room, onBack: close, onListen: listen_, onLearn: learn_ });
    panels().show('Song book', () => view.nodes, 'books', null, view.key);
  }
  // The first shadow, slant or light of its kind costs the browser up to half a second, a stutter if it came at the piano. So
  // everything its screens are drawn with is shown once behind the door, too faint to see, a piece at a time.
  async function rehearse() {
    const room = document.createElement('div'); room.inert = true; room.setAttribute('aria-hidden', 'true'); room.style.cssText = 'position:fixed;inset:0;z-index:31;opacity:.01;pointer-events:none'; document.body.append(room);
    const seen = async (frames = 2) => { for (let i = 0; i < frames; i++) await new Promise(r => { requestAnimationFrame(r); setTimeout(r, 100); }); await settle(); };
    const d = songData(SONGS[0].id), t = d.notes[20].t + 0.05, on = new Map([[60, 'left'], [73, 'right']]);
    const nook = document.createElement('div'), left = makeSongChip({ host: nook, stop: null, skip: null }); nook.className = 'corner'; nook.style.zIndex = 40; room.append(nook);
    try {
      const st = makePages(), s = makePianoScreen({ stage: st, on: act, coarse, midi: true, host: room });
      const base = { data: null, playing: false, music: false, part: 'both', parts: [], waits: true, rate: 1, loop: null, loopFrom: null, letters: letterKeys.letters(signs.say), reach: letterKeys.octaves, rows: 1, level: 1, cover: bookThumb };
      s.show({ ...base, mode: 'free' }); st.fit(); await seen(10);
      // One key alone going down and up on a keyboard already drawn is a drawing of its own.
      const still = new Map(); for (const m of [61, 60]) { s.light(new Map([[m, 'left']]), still, still); st.draw({ song: null, own: [{ t: 0, hold: 0, midi: m, open: true }], run: 1, seen: m }); await seen(5); s.light(still, still, still); await seen(5); }
      s.light(on, new Map([[64, 'right'], [66, 'right']]), new Map([[67, 'left']])); s.word('A'); await seen();
      left.show(SONGS[0]);
      const lit = new Map(d.notes.slice(12, 22).map((n, i) => [i + 12, 'right']));
      s.show({ mode: 'listen', data: d, playing: true, music: true }); s.clockTo(t, d); st.draw({ song: d, at: t, lit }); await seen();
      // The page half turned, and the pages after it drawn.
      const next = d.notes.map(n => n.t).find((x, i) => { st.draw({ song: d, at: x - 0.1, lit }); return st.open.turned > 0; }); if (next) await seen(3);
      left.show(SONGS[1]); left.at(0.5); s.show({ mode: 'learn', parts: partsOf(d) }); st.draw({ song: d, at: t, lit }); await seen();
      s.stop();
      const none = () => {}, view = songBooks({ room: () => bookThumb(null), onBack: none, onListen: none, onLearn: none }), box = document.createElement('div'), wall = document.createElement('div');
      box.className = 'pn-box'; wall.className = 'pn pn-books'; box.append(...view.nodes); wall.append(box); room.append(wall); await seen(); view.key({ key: 'ArrowRight' }); await seen();
    } finally { room.remove(); }
  }
  function open() {
    stage = makePages(); asked = '';
    screen = makePianoScreen({ stage, on: act, coarse, midi: midi.can });
    say(); stage.fit(); if (foot) screen.pedal(true);
  }
  function shut() { screen?.stop(); screen = stage = null; }

  const lit = new Map(), sounds = new Map(), next = new Map(), given = new Map();
  // The real keys go down with the rest, softly lit.
  function realKeys(dt) {
    if (!lights) return;
    lights.keys(dt, lit); lights.begin(); for (const [m, who] of lit) lights.glow(m, COLOURS[who], 0.9); lights.end();
  }

  return {
    get active() { return active; }, get mode() { return mode; }, songs, take,
    // While the house loads. ?songs=vinyl: the songs as records.
    async ahead() {
      if (params?.get('songs') === 'vinyl') import('./recordpick.js').then(m => { m.warm(); records = o => m.recordPick(o); });
      signs.ask(); await warmBooks(); await rehearse();
    },
    enter() {
      if (active) return;
      wait(); active = true; shown = 0; chip.show(null); letterKeys.setRows(hands); midi.known();
      const loud = parseFloat(store?.get(LOUD)); if (loud >= 0) piano.setLevel(loud);
      // Back at the piano with the song still playing, it is shown.
      if (piano.song) mode = 'listen'; else { mode = 'free'; song = null; rest = 0; own = []; }
      open();
    },
    // `keep`: the song goes on without me; otherwise it fades out as I get up.
    exit(keep = false) {
      if (!active) return;
      midi.release(); letAll(); lesson = null; pedal(false);
      const left = keep && (piano.playing || coming) ? data() : null; if (!left) { wait(); piano.fadeSong(); }
      active = false; mode = 'free'; shut(); if (left) chip.show(left);
    },
    stopSong() { wait(); piano.fadeSong(0.8); chip.show(null); }, get left() { return chip.on; },
    // For the sheet music on the piano's desk: the song on now or the lesson under way, at the moment the screen draws.
    get sheet() { const d = lesson?.data || piano.song?.data; return d ? { id: d.id, data: d, at: drawnAt } : null; },
    // When you last struck a key yourself (performance.now()).
    get struck() { return struck; },
    get state() { return { mode, song, at: at(), playing: playing(), lit: [...lit.keys()], sounds: [...sounds.keys()], page: stage?.open, next: [...next.keys()], given: [...given.keys()], need: lesson?.need || [], hits: lesson?.hits ?? 0, step: lesson?.index ?? 0, steps: lesson?.count ?? 0, ended: !!lesson?.ended, rate, loop, part, waits, foot, by, letters: showLetters ? letterKeys.rows : 0, octaves: letterKeys.octaves }; },
    tick(dt) {
      if (chip.on && piano.song) chip.at(piano.song.at / piano.song.data.duration);
      const t = drawnAt = at(), d = lesson ? lesson.data : piano.song?.data || (mode === 'free' ? null : data());
      if (!active && !piano.song) { if (lit.size) lit.clear(); realKeys(dt); return; }
      if (lesson && !held) { lesson.tick(dt); pedal(lesson.data.pedal.some(([a, b]) => lesson.at >= a && lesson.at < b)); }
      lit.clear(); sounds.clear(); next.clear(); given.clear();
      // What was struck before the song was moved, slowed or gone on with is not heard any more, so it is not lit; standing still, all that is held is.
      const heardFrom = lesson ? lesson.since : piano.song && !piano.song.paused ? piano.song.since : -Infinity;
      if (d && (mode !== 'free' || !active) && (piano.song || lesson || rest > 0)) for (const i of find(d).at(t)) { const n = d.notes[i]; if (n.t < heardFrom - 0.001) continue; sounds.set(i, whose(n)); if (!lesson || !lesson.mine(i)) lit.set(n.midi, whose(n)); }
      if (lesson && !lesson.ended && lesson.step) {
        const step = lesson.step.notes, hand = new Map(step.map(i => [d.notes[i].midi, whose(d.notes[i])]));
        if (lesson.waiting || lesson.step.t - lesson.at < 0.5) { for (const m of lesson.need) next.set(m, hand.get(m)); for (const m of lesson.given) given.set(m, hand.get(m)); for (const i of step) if (next.has(d.notes[i].midi)) sounds.set(i, 'you'); }
      }
      for (const m of down.keys()) lit.set(m, mine(m));
      realKeys(dt);
      if (!screen) return;
      if (d && mode === 'listen') screen.pedal(d.pedal.some(([a, b]) => t >= a && t < b) && playing());
      screen.light(lit, next, given);
      const now = secs();
      if (d && mode !== 'free' && now - shown > 0.1) { shown = now; screen.clockTo(t, d); if (playing() !== screen.state.playing) say(); if (mode === 'learn' && lesson && !lesson.ended) { const k = `${lesson.index}${lesson.waiting}`; if (k !== asked) { asked = k; screen.word(...(lesson.waiting ? [bold(lesson.need.map(short).join(' ')), lesson.given.length ? `  the house takes ${lesson.given.map(short).join(' ')}` : ''] : [])); } } }
      stage.draw(d && mode !== 'free' ? { song: d, at: Math.max(0, t), lit: sounds } : { song: null, own, run: ownRun, seen: ownSeen });
    },
    // True when the key belonged to the piano.
    key(e) {
      // With Ctrl, Cmd or Alt held the key is the browser's (its zoom, a new window), not the piano's.
      if (e.ctrlKey || e.metaKey || e.altKey) return false;
      const on = document.activeElement, mineToo = screen.root.contains(on), slider = mineToo && on.matches('input'), button = mineToo && on.matches('button');
      if (e.key === 'Enter' && !button) { if (!e.repeat) songs(); return true; }
      if (e.code === 'Space' && !button) { if (!e.repeat) { if (mode === 'free') pedal(true); else act.play(); } return true; }
      if (e.key.startsWith('Arrow') && !slider) {
        const d = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
        if (d) { if (mode === 'free') { if (!e.repeat) act.shift(d); } else act.seek(Math.max(0, at() + d * 5)); } else act.loud(Math.max(0, Math.min(1.5, Math.round((piano.level + (e.key === 'ArrowUp' ? 0.1 : -0.1)) * 10) / 10)));
        return true;
      }
      if ((e.code === 'Minus' || e.code === 'Equal') && mode !== 'free') { act.speed(e.code === 'Minus' ? -1 : 1); return true; }
      if (letterKeys.rows === 1 && (e.code === 'KeyZ' || e.code === 'KeyX')) { if (!e.repeat) act.shift(e.code === 'KeyZ' ? -1 : 1); return true; }
      signs.learn(e);
      const m = letterKeys.keyToMidi(e);
      if (m === null) return false;
      if (!e.repeat) strike(m, 0.75, 'letters');
      return true;
    },
    keyup(e) { if (e.code === 'Space' && mode === 'free' && foot) pedal(false); const m = letterKeys.keyToMidi(e); if (m !== null) let_(m); },
    // The tab or the window left with keys down: they come up.
    release() { letAll(); if (mode === 'free') pedal(false); },
  };
}
const bold = t => { const b = document.createElement('b'); b.textContent = t; return b; };
