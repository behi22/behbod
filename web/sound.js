// The sound's own clock, its switch, and the small knocks made here; the recordings and the instruments are in src/audio.
const KEEP = 'home.sound', PRESSES = ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'];

export class Sound {
  // `store` keeps the switch from one visit to the next: on, until a visitor turns it off. `onShown(on)`: what the
  // switch should say has changed.
  constructor(store = null, onShown = null) {
    Object.assign(this, { ctx: null, on: false, holding: false, waiting: false, store, switches: new Set(onShown ? [onShown] : []) });
    this.wanted = store?.get(KEEP) !== 'off';
    this.press = e => this.pressed(e);
  }
  // The switch never says on while the browser still holds the sound back.
  get shownOn() { return this.on && !this.waiting; }
  tell() { for (const f of this.switches) f(this.shownOn); }
  // Another switch, told the same for as long as it is up (a match's own); returns what takes it away again.
  watch(f) { this.switches.add(f); return () => this.switches.delete(f); }
  // Sound where the visitor wants it: a visitor who turned it off gets none until they turn it on again.
  start() {
    if (this.ctx || !this.wanted) return;
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return;
    const ctx = this.ctx = new C();
    this.master = ctx.createGain();
    this.master.gain.value = 0.9;
    // After the master, so a hidden page never touches the Sound switch or what the film and the piano have faded.
    this.shown = ctx.createGain();
    // Between the two, the house held under a game with a sound of its own (the match's stadium), whatever the switch says.
    this.held = ctx.createGain();
    this.held.gain.value = this.holding ? 0 : 1;
    this.master.connect(this.held).connect(this.shown).connect(ctx.destination);
    document.addEventListener('visibilitychange', () => this.setHidden(document.hidden));
    const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    let b = 0;
    for (let i = 0; i < len; i++) { b = (b + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = b * 3.5; }
    this.noise = buf;
    this.on = true;
    ctx.onstatechange = () => { this.settle(); this.recheck(); };
    // Started a moment after the key or the tap that asked for it (my story comes first), a browser set to hold sound
    // holds it till the next.
    if (ctx.state === 'suspended') this.startOnInput(); else this.settle();
  }
  toggle() {
    this.wanted = !this.shownOn;
    this.store?.set(KEEP, this.wanted ? 'on' : 'off');
    if (!this.ctx) { this.start(); return this.on; }
    if (this.waiting) this.ctx.resume().catch(() => {});
    this.on = this.wanted;
    this.tell();
    this.master.gain.setTargetAtTime(this.on ? 0.9 : 0, this.ctx.currentTime, 0.05);
    this.bus?.gain.setTargetAtTime(this.on ? 1 : 0, this.ctx.currentTime, 0.05);
    return this.on;
  }
  // The house quiet at once under my story (`quiet`), or coming back up from nothing after it.
  hush(quiet) {
    if (!this.ctx) return;
    const g = this.master.gain, t = this.ctx.currentTime;
    g.cancelScheduledValues(t);
    // Said again as it comes back: straight in from my story its quiet was set this very moment, and has just been cancelled.
    if (quiet || this.hushed) g.setValueAtTime(0, t);
    if (!quiet) g.setTargetAtTime(this.on ? 0.9 : 0, t, 0.3);
    this.hushed = quiet;
  }
  // The house's sound faded out under a game's own (`on`) or back to just as it was, over about `secs` * 4.
  hold(on, secs) {
    this.holding = on;
    if (!this.ctx) return;
    const g = this.held.gain, t = this.ctx.currentTime;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.setTargetAtTime(on ? 0 : 1, t, secs);
  }
  // A game's own sound joins after the hold, so holding the house never quiets it; the switch and a hidden page still do.
  gameBus() {
    if (!this.ctx) return null;
    if (!this.bus) { this.bus = this.ctx.createGain(); this.bus.gain.value = this.on ? 1 : 0; this.bus.connect(this.shown); }
    return this.bus;
  }
  // A quick fade, then the sound's clock stops: every loop and record waits where it is until the page is shown again.
  setHidden(hidden) {
    const ctx = this.ctx;
    if (!ctx) return;
    clearTimeout(this.hideT); clearTimeout(this.wakeT);
    const g = this.shown.gain, t = ctx.currentTime;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    if (hidden) { g.setTargetAtTime(0, t, 0.03); this.hideT = setTimeout(() => ctx.suspend().catch(() => {}), 200); }
    else { ctx.resume().catch(() => {}); g.setTargetAtTime(1, t, 0.08); this.recheck(); }
  }
  // A phone may keep the sound stopped as the page comes back, or stop it by itself under a call: then the next press
  // starts it, and the switch says off until it does.
  recheck() {
    clearTimeout(this.wakeT);
    this.wakeT = setTimeout(() => { if (this.ctx.state !== 'running' && !document.hidden) this.startOnInput(); }, 300);
  }
  // Browsers play sound only after a click, a touch or a key, and some take only the end of a touch for one, so every
  // press tries until it plays. One on a switch itself (the match has its own) is the switch's to answer; of the keys, while
  // it holds the focus, only the two that press a button.
  startOnInput() {
    if (this.waiting || !(this.ctx || this.wanted)) return;
    this.waiting = true;
    for (const type of PRESSES) addEventListener(type, this.press, true);
    this.tell();
  }
  pressed(e) {
    if (document.hidden || (e?.target?.closest?.('#snd, .g-snd') && [undefined, 'Enter', ' '].includes(e.key))) return;
    if (!this.ctx) this.start(); else this.ctx.resume().catch(() => {});
    this.settle();
  }
  settle() {
    if (this.ctx?.state !== 'running') return;
    if (this.waiting) { this.waiting = false; for (const type of PRESSES) removeEventListener(type, this.press, true); }
    this.tell();
  }
  burst(freq, q, dur, gain, delay = 0) {
    if (!this.on || this.ctx?.state !== 'running') return;
    const ctx = this.ctx, t = ctx.currentTime + delay;
    const s = ctx.createBufferSource(); s.buffer = this.noise;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.master);
    s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }
  chair() { this.burst(900, 4, 0.2, 0.08); this.burst(300, 1, 0.12, 0.2, 0.05); }
  key() { this.burst(2400, 6, 0.03, 0.05); }
}
