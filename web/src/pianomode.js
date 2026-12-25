// Sitting at the piano. Three things to do: play it freely (where one starts), have a song played, or learn one. The letters,
// a finger, the mouse and a MIDI keyboard all play the same 88 keys. pianoscreen.js is what one sees of it, pianolights.js
// the real keys, songbooks.js where the songs are.
import { octaveFor } from './audio/pure/notes.js';
import { songData, finder } from './audio/pure/songdata.js';
import { LOW, HIGH, saidName } from './pure/pianokeys.js';
import { makeLesson, PARTS, stepsOf } from './pure/lesson.js';
import { makeRecording, asSong } from './pure/recording.js';
import { DEFAULTS, WORLDS, HEARTS, WAYS, choose } from './pure/pianolooks.js';
import { makeShuffle } from './pure/shuffle.js';
import { SONGS } from './audio/pure/songs.js';
import { settle } from './pace.js';
import { makePianoScreen, makeSongChip } from './pianoscreen.js';
import { makeFall } from './pianofall.js';
import { makePages } from './pianopages.js';
import { songBooks, bookThumb, warmBooks } from './songbooks.js';

const RATES = [0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1, 1.1, 1.25, 1.5], KEPT = 'loft.piano.mine', FALL = 3.2, REST = 3500, BREATH = 2500;

export function makePianoMode(piano, { onExit, onPlay, onSilent, onLearned, toast = () => {}, store = null, panels = null, lights = null, coarse = false, soundOn = () => true, host = document.body, params = null }) {
  const get = k => params?.get(k) ?? null;
  let look = choose(get), records = null, active = false, screen = null, stage = null, mode = 'free', shown = 0;
  let song = null, rest = 0, rate = 1, loop = null, loopFrom = null, duet = false, names = store?.get('loft.notenames') === '1';
  let lesson = null, part = 'tune', hands = 1, waits = true, held = true, by = coarse ? 'pointer' : 'letters', struck = -1e9, moved = 0, lessons = 0, foot = false, asked = '';
  let shuffle = makeShuffle(SONGS.map(s => s.id)), coming = 0, recording = null, mine = null, middle = 64, own = [], ownFrom = 0, ownRun = 0, trail = [], plugged = false, ports = null;
  const down = new Map(), real = new Map(), letterKeys = piano.keymap;
  try { mine = asSong(JSON.parse(store?.get(KEPT) || 'null')); } catch { /* not one */ }
  const chip = makeSongChip({ host, stop: () => { wait(); piano.fadeSong(0.8); chip.show(null); } });
  const secs = () => performance.now() / 1000, finders = new WeakMap(), colours = () => WORLDS[look.world];
  const find = d => { let f = finders.get(d); if (!f) finders.set(d, f = finder(d.notes, n => Math.max(0.06, n.hold - 0.04))); return f; };
  const data = () => (song ? songData(song === 'mine' ? mine : song, duet && mode === 'listen') : null);

  // ---------- your own playing ----------
  const colourOf = m => (mode === 'free' ? (m < 60 ? colours().left : colours().right) : colours().you);
  function strike(m, vel, how) {
    if (m < LOW || m > HIGH) return;
    by = how; struck = performance.now(); moved = struck;
    piano.noteOn(m, vel); down.set(m, vel); onPlay();
    const t = secs();
    if (recording) { recording.on(m, vel, t); if (recording.full(t)) record(); }
    if (mode === 'free') {
      trail.push({ m, vel, t0: t, t1: null });
      if (!own.length || t - ownFrom > 600) { own = []; ownFrom = t; ownRun++; }
      own.push({ t: t - ownFrom, hold: 0.25, midi: m, open: true });
    }
    lesson?.press(m);
  }
  function let_(m) {
    if (!down.delete(m)) return;
    piano.noteOff(m);
    const t = secs(); recording?.off(m, t);
    for (const n of trail) if (n.m === m && n.t1 === null) n.t1 = t;
    for (const n of own) if (n.midi === m && n.open) { n.open = false; n.hold = t - ownFrom - n.t; }
  }
  function letAll() { for (const m of [...down.keys()]) let_(m); }
  function pedal(on) { if (foot === on) return; foot = on; piano.setSustain(on); recording?.pedal(on, secs()); screen?.pedal(on); }
  function record() {
    if (!recording) { if (!soundOn()) { onSilent(); return; } recording = makeRecording(secs()); say(); return; }
    const made = recording.end(secs()); recording = null;
    if (made) { mine = made; store?.set(KEPT, JSON.stringify({ notes: made.notes, pedal: made.pedal })); }
    say();
  }

  // ---------- a song, played for you or by you ----------
  const at = () => (lesson ? lesson.at : piano.song ? piano.song.at : rest);
  const playing = () => (lesson ? !held : piano.playing);
  function partsOf(d) { const sizes = new Map(PARTS.map(p => [p, stepsOf(d.notes, p).reduce((n, s) => n + s.notes.length, 0)])); return PARTS.filter(p => sizes.get(p) && !(p === 'tune' && sizes.get('tune') === sizes.get('right'))); }
  // One song after another until told to stop: a breath after the last note, the next begins, sitting there or gone.
  function wait(then) { clearTimeout(coming); coming = then ? setTimeout(() => { coming = 0; then(); }, BREATH) : 0; }
  function another() {
    if (!soundOn()) { chip.show(null); return; }
    song = shuffle.after(song); rest = 0; loop = loopFrom = null;
    listen(0); if (!active) chip.show(data().title);
  }
  function letGo() { wait(); if (lesson) rest = lesson.at; else if (piano.song) rest = piano.song.at; piano.stopSong(); lesson = null; pedal(false); trail = []; }
  function listen(from = rest) {
    const d = data(); if (!d) return;
    wait();
    if (!soundOn()) { onSilent(); say(); return; }
    if (from >= d.duration - 0.1) from = 0;
    if (piano.playSong(song === 'mine' ? mine : song, { duet, from, rate, loop, onEnd: ({ completed }) => { if (!completed) return; rest = 0; if (song !== 'mine') wait(another); if (active) say(); else if (!coming) chip.show(null); } })) onPlay();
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
    lesson.run = `lesson ${++lessons}`;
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
    if (to === 'free') { rest = from; own = []; } else { if (recording) record(); rest = from; if (to === 'listen') listen(); else learn(); }
    say();
  }
  function take(id, to) { if (song !== id) { letGo(); song = id; rest = 0; loop = null; } else if (to !== mode) letGo(); mode = 'free'; go(to); }
  const act = {
    songs, mode: go, stand: keep => onExit({ keep }),
    play() { if (mode === 'free') return; if (lesson) { if (lesson.ended) { screen.word(); rest = 0; learn(0); return; } held = !held; if (held) letAll(); } else if (piano.song) { if (piano.playing) piano.pause(); else piano.resume(); } else listen(); say(); },
    seek(t) { rest = t; if (lesson) { if (lesson.ended) learn(t); else { if (t < lesson.at) lesson.run = `lesson ${++lessons}`; lesson.seek(t); } } else piano.seek(t); },
    speed(d) { const i = RATES.reduce((b, r, k) => (Math.abs(r - rate) < Math.abs(RATES[b] - rate) ? k : b), 0); rate = RATES[Math.max(0, Math.min(RATES.length - 1, i + d))]; if (lesson) lesson.rate = rate; else piano.setRate(rate); say(); },
    loud(k) { piano.setLevel(k); store?.set('loft.piano.loud', String(k)); say(); },
    // One press marks where it starts, the next where it ends, each at its bar line; the third lets it go.
    loop() {
      const d = data(), t = Math.max(0, at()), bar = d.bars.findLastIndex(b => b <= t + 0.05);
      if (loop) { loop = null; loopFrom = null; } else if (loopFrom === null) loopFrom = d.bars[Math.max(0, bar)];
      else { const end = d.bars[Math.min(d.bars.length - 1, bar + 1)] ?? d.duration; loop = end > loopFrom ? [loopFrom, end] : [d.bars[Math.max(0, bar)], loopFrom]; loopFrom = null; }
      if (lesson) lesson.loop = loop; else piano.setLoop(loop); say();
    },
    names() { names = !names; store?.set('loft.notenames', names ? '1' : '0'); say(); },
    duet() { duet = !duet; const t = at(); piano.stopSong(); listen(t); },
    part(p) { part = p; rest = lesson ? lesson.at : rest; learn(); },
    waits(v) { waits = v; if (lesson) lesson.waits = v; say(); },
    record, hear() { if (!mine) return; song = 'mine'; rest = 0; loop = null; mode = 'free'; go('listen'); },
    pedal() { pedal(!foot); }, shift(d) { letterKeys.shift(d); say(); }, rows() { hands = letterKeys.rows === 2 ? 1 : 2; letterKeys.setRows(hands); say(); },
    down: (m, vel) => { strike(m, vel, 'pointer'); }, up: let_, fit() { stage?.fit(); }, midi: plug,
  };

  // ---------- a MIDI keyboard, asked for only when its button is pressed ----------
  async function plug() {
    if (ports) { toast(plugged ? 'Your MIDI keyboard is in. Play.' : 'No MIDI keyboard found yet. Plug it in and it joins by itself.'); return; }
    try { ports = await navigator.requestMIDIAccess({ sysex: false }); } catch { toast('The browser did not let the MIDI keyboard in.'); return; }
    const listenTo = () => { const ins = [...ports.inputs.values()].filter(i => i.state !== 'disconnected'); plugged = ins.length > 0; for (const i of ins) i.onmidimessage = heardMidi; if (active) say(); };
    ports.onstatechange = listenTo; listenTo();
    toast(plugged ? 'Your MIDI keyboard is in. Play.' : 'No MIDI keyboard found yet. Plug it in and it joins by itself.');
  }
  function heardMidi({ data: [status, a, b] }) {
    if (!active) return;
    const kind = status & 0xf0;
    if (kind === 0x90 && b) strike(a, 0.15 + 0.85 * (b / 127), 'midi'); else if (kind === 0x80 || kind === 0x90) let_(a); else if (kind === 0xb0 && a === 64) pedal(b >= 64);
  }

  // ---------- what is on the screen ----------
  const range = () => { const all = [...letterKeys.letters().keys()]; return `${short(Math.min(...all))} to ${short(Math.max(...all))}`; }, short = m => saidName(m).replace(' sharp ', '\u266f').replace(' ', '');
  function letters() {
    const l = coarse || mode === 'listen' ? new Map() : letterKeys.letters();
    if (look.way === 'keys') lights?.print(l, names);
    return { letters: l, range: range(), rows: letterKeys.rows };
  }
  function say() {
    if (!screen) return;
    const d = data();
    screen.show({ mode, data: d, playing: playing(), part, parts: d && mode === 'learn' ? partsOf(d) : [], waits, rate, loop, loopFrom, duet, names, recording: !!recording, mine: mine ? songData(mine).duration : 0, level: piano.level, plugged, ...letters(),
      cover: id => bookThumb(id || 'songs', look.world) });
    if (d) screen.clockTo(at(), d);
    if (mode !== 'learn') screen.word();
  }
  function songs() {
    if (!panels || panels().open) return;
    const close = () => panels().close(), listen_ = id => { close(); take(id, 'listen'); }, learn_ = id => { close(); take(id, 'learn'); };
    if (records) { const view = records({ playing: piano.song?.id, start: song, onBack: close, onListen: listen_, onLearn: learn_ }); panels().show('Choose a record', () => view.nodes, 'songs', null, view.key); return; }
    const view = songBooks({ world: look.world, heart: HEARTS[look.heart], all: look.shelf === 'all', start: song, onBack: close, onListen: listen_, onLearn: learn_ });
    panels().show('Songs', () => view.nodes, 'books', null, view.key);
  }
  const stageOf = way => (way === 'fall' ? makeFall() : way === 'pages' ? makePages() : null);
  // The first shadow, slant or light of its kind costs the browser up to half a second, a stutter if it came at the piano. So
  // everything its screens are drawn with is shown once behind the door, too faint to see, a piece at a time.
  async function rehearse() {
    const room = document.createElement('div'); room.inert = true; room.setAttribute('aria-hidden', 'true'); room.style.cssText = 'position:fixed;inset:0;z-index:31;opacity:.01;pointer-events:none'; document.body.append(room);
    const seen = async (frames = 2) => { for (let i = 0; i < frames; i++) await new Promise(r => { requestAnimationFrame(r); setTimeout(r, 100); }); await settle(); };
    const d = songData(SONGS[0].id), t = d.notes[20].t + 0.05, C = colours(), song_ = { data: d, find: find(d) }, kinds = ['yours', 'house', 'given'], on = new Map([[60, C.left], [73, C.right]]);
    try {
      // All three only where they can be tried one after another (the options page).
      for (const way of look.shelf === 'all' ? WAYS : [look.way]) {
        const st = stageOf(way), s = makePianoScreen({ look: { ...look, way }, stage: st, on: act, coarse, midi: true, host: room });
        const draw = song => st?.draw({ song, at: t, live: true, board: s.board, colours: C, lit: on, names: true, loop: song && [t - 1, t + 2], trail: [{ m: 64, t0: 0, t1: null, vel: 0.8 }], now: 1, own: [], ownAt: 0, ownRun: 0, style: i => kinds[i % 3], wants: null });
        s.show({ mode: 'free', data: null, playing: false, part: 'both', parts: [], waits: true, rate: 1, loop: null, loopFrom: null, names: false, letters: letterKeys.letters(), range: range(), rows: 1, level: 1, mine: 0, cover: id => bookThumb(id || 'songs', look.world) }); st?.fit(); await seen(10);
        // One key down on a keyboard already drawn is a drawing of its own.
        for (const m of [60, 61]) { s.light(new Map([[m, C.left]]), new Map(), new Map()); draw(null); await seen(5); }
        s.show({ names: true });
        s.light(on, new Map([[64, C.right], [66, C.right]]), new Map([[67, C.left]])); s.word('A'); draw(null); await seen();
        s.show({ mode: 'listen', data: d, playing: true }); s.clockTo(t, d); draw(song_); await seen();
        s.show({ mode: 'learn', parts: partsOf(d) }); draw(song_); await seen();
        s.stop();
      }
      const none = () => {}, view = songBooks({ world: look.world, heart: HEARTS[look.heart], all: look.shelf === 'all', onBack: none, onListen: none, onLearn: none }), box = document.createElement('div'), wall = document.createElement('div');
      box.className = 'pn-box'; wall.className = 'pn pn-books'; box.append(...view.nodes); wall.append(box); room.append(wall); await seen(); view.key({ key: 'ArrowRight' }); await seen();
    } finally { room.remove(); }
  }
  function open() {
    stage = stageOf(look.way); asked = '';
    screen = makePianoScreen({ look, stage, on: act, coarse, midi: !!navigator.requestMIDIAccess });
    say(); stage?.fit(); if (foot) screen.pedal(true);
  }
  function shut() { screen?.stop(); screen = stage = null; lights?.print(null, false); }

  const lit = new Map(), next = new Map(), given = new Map();
  // The real keys, and in their own way of showing a song, the light over them.
  function realKeys(dt, d, t) {
    if (!lights) return;
    lights.keys(dt, lit); lights.begin();
    if (active && look.way === 'keys') {
      const v = 1.05 / FALL, C = colours();
      if (d && mode !== 'free') {
        const f = find(d), come = mode === 'learn' || at() >= 0;
        for (const i of f.at(t)) { const n = d.notes[i]; lights.bar(n.midi, 0, (n.t + n.hold - t) * v, colourIn(n), 1.1); }
        for (let i = f.from(t); come && i < d.notes.length && d.notes[i].t < t + FALL; i++) { const n = d.notes[i], yours = !lesson || lesson.mine(i); lights.bar(n.midi, (n.t - t) * v, (n.t + Math.max(0.06, n.hold - 0.04) - t) * v, n.who === 'bh22' ? C.bh22 : n.hand === 'L' ? C.left : C.right, yours ? 0.85 : 0.2); }
      }
      const now = secs(); for (const n of trail) lights.bar(n.m, n.t1 === null ? 0 : (now - n.t1) * v, (now - n.t0) * v, colourOf(n.m), 0.4 + 0.6 * n.vel);
    }
    if (active) { const beat = 0.55 + 0.45 * Math.sin(performance.now() / 175); for (const [m, c] of next) if (!lit.has(m)) lights.glow(m, c, beat); for (const [m, c] of given) if (!lit.has(m) && !next.has(m)) lights.glow(m, c, 0.25); }
    for (const [m, c] of lit) lights.glow(m, c, 0.9);
    lights.end();
  }
  const colourIn = n => (n.who === 'bh22' ? colours().bh22 : n.hand === 'L' ? colours().left : colours().right);

  return {
    get active() { return active; }, get look() { return look; }, get mode() { return mode; }, songs, take,
    // Shows it another way at once (the options page).
    set(change) { look = { ...look, ...change }; this.warm(); if (active) { shut(); open(); } },
    warm() { if (look.songs === 'vinyl') import('./recordpick.js').then(m => { m.warm(); records = o => m.recordPick(o); }); else records = null; return warmBooks(look.world, look.shelf === 'all'); },
    // While the house loads.
    async ahead() { await this.warm(); await rehearse(); },
    enter() {
      if (active) return;
      wait(); active = true; shown = 0; moved = performance.now(); chip.show(null);
      const loud = parseFloat(store?.get('loft.piano.loud')); if (loud >= 0) piano.setLevel(loud);
      // Back at the piano with the song still playing, it is shown.
      if (piano.song) mode = 'listen'; else { mode = 'free'; song = null; rest = 0; }
      open();
    },
    // `keep`: the song goes on without me; otherwise it fades out as I get up.
    exit(keep = false) {
      if (!active) return;
      letAll(); lesson = null; pedal(false); trail = []; if (recording) record();
      if ((piano.playing || coming) && keep) chip.show(data().title); else { wait(); piano.fadeSong(); }
      active = false; mode = 'free'; shut();
    },
    stopSong() { wait(); piano.fadeSong(0.8); chip.show(null); }, get left() { return chip.on; },
    // For the sheet music on the piano's desk: the song on now or the lesson under way, when it is one of the songs.
    get sheet() { const d = lesson?.data || piano.song?.data || (mode === 'free' ? null : data()); if (!d || d.from === mine) return null; return lesson ? { id: d.id, run: lesson.run, at: lesson.at, live: false } : piano.song ? { ...piano.song, live: true } : null; },
    // Where on the keyboard the playing is, in metres from its middle.
    get middle() { const on = lit.size ? [...lit.keys()] : [...next.keys()]; if (on.length) middle += ((Math.min(...on) + Math.max(...on)) / 2 - middle) * 0.02; return ((middle - 64.5) / 88) * 1.36; },
    // How far down the screen the real keys may come, 1 its foot; under the other two ways they are only the background.
    get floor() { return look.way === 'keys' && screen ? screen.floor : 1; },
    // When you last struck a key yourself (performance.now()).
    get struck() { return struck; },
    get state() { return { mode, song, at: at(), playing: playing(), lit: [...lit.keys()], next: [...next.keys()], given: [...given.keys()], need: lesson?.need || [], hits: lesson?.hits ?? 0, step: lesson?.index ?? 0, steps: lesson?.count ?? 0, ended: !!lesson?.ended, rate, loop, part, waits, recording: !!recording, mine: mine?.notes.length || 0, foot, by, octaves: letterKeys.octaves }; },
    tick(dt) {
      const t = at(), d = lesson ? lesson.data : piano.song?.data || (mode === 'free' ? null : data()), C = colours();
      if (!active && !piano.song) { if (lit.size) lit.clear(); if (lights) realKeys(dt, null, 0); return; }
      if (lesson && !held) { lesson.tick(dt); pedal(lesson.data.pedal.some(([a, b]) => lesson.at >= a && lesson.at < b)); }
      lit.clear(); next.clear(); given.clear();
      if (d && (mode !== 'free' || !active) && (piano.song || lesson || rest > 0)) for (const i of find(d).at(t)) { const n = d.notes[i]; if (!lesson || !lesson.mine(i)) lit.set(n.midi, colourIn(n)); }
      if (lesson && !lesson.ended) {
        const hand = new Map((lesson.step?.notes || []).map(i => [d.notes[i].midi, colourIn(d.notes[i])]));
        if (lesson.waiting || (lesson.step && lesson.step.t - lesson.at < 0.5)) { for (const m of lesson.need) next.set(m, hand.get(m)); for (const m of lesson.given) given.set(m, hand.get(m)); }
      }
      for (const m of down.keys()) lit.set(m, colourOf(m));
      const now = secs(); while (trail.length && trail[0].t1 !== null && now - trail[0].t1 > FALL + 0.3) trail.shift();
      realKeys(dt, d, t);
      if (!screen) return;
      if (d && mode === 'listen') screen.pedal(d.pedal.some(([a, b]) => t >= a && t < b) && playing());
      screen.light(lit, next, given);
      if (d && mode !== 'free' && now - shown > 0.1) { shown = now; screen.clockTo(t, d); if (playing() !== screen.state.playing) say(); if (mode === 'learn' && lesson && !lesson.ended) { const k = `${lesson.index}${lesson.waiting}`; if (k !== asked) { asked = k; screen.word(...(lesson.waiting ? [bold(lesson.need.map(short).join(' ')), lesson.given.length ? `  the house takes ${lesson.given.map(short).join(' ')}` : ''] : [])); } } }
      for (const n of own) if (n.open) n.hold = now - ownFrom - n.t;
      stage?.draw({ song: d && mode !== 'free' ? { data: d, find: find(d) } : null, at: t, live: mode === 'listen', board: screen.board, colours: C, lit, names, loop, trail: mode === 'free' ? trail : [], now, own, ownAt: own.length ? now - ownFrom : 0, ownRun,
        style: i => (!lesson ? 'yours' : !lesson.mine(i) ? 'house' : lesson.step?.notes.includes(i) && lesson.given.includes(d.notes[i].midi) ? 'given' : 'yours'), wants: lesson?.step ? { t: lesson.step.t, keys: new Set(lesson.need) } : null });
      // Listening with only the keys to look at, the panels step aside until something moves.
      screen.quiet(look.way === 'keys' && mode === 'listen' && playing() && !screen.root.contains(document.activeElement?.matches(':focus-visible') ? document.activeElement : null) && performance.now() - moved > REST);
    },
    stir() { moved = performance.now(); },
    // A press on the real keys, seen from the camera; true when it was one, and then its moves and its end come here too.
    press(e, camera) { if (!active || look.way !== 'keys') return false; const k = lights?.keyUnder(e.clientX, e.clientY, camera); if (!k?.m) return false; real.set(e.pointerId, k.m); strike(k.m, 0.4 + 0.5 * k.y, 'pointer'); return true; },
    drag(e, camera) { if (!real.has(e.pointerId)) return false; const m = lights.keyUnder(e.clientX, e.clientY, camera)?.m ?? null, was = real.get(e.pointerId); if (m !== was) { if (was) let_(was); real.set(e.pointerId, m); if (m) strike(m, 0.65, 'pointer'); } return true; },
    lift(e) { if (!real.has(e.pointerId)) return false; const m = real.get(e.pointerId); real.delete(e.pointerId); if (m) let_(m); return true; },
    // True when the key belonged to the piano.
    key(e) {
      moved = performance.now();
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
      if (e.code === 'KeyN' && letterKeys.rows === 1) { if (!e.repeat) act.names(); return true; }
      if (letterKeys.rows === 1 && (e.code === 'KeyZ' || e.code === 'KeyX')) { if (!e.repeat) act.shift(e.code === 'KeyZ' ? -1 : 1); return true; }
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
