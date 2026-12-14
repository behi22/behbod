// Every sound is synthesised here, so the slice ships no audio files.
export class Sound {
  constructor() { this.ctx = null; this.on = false; this.lastPhase = null; this.holding = false; }
  start() {
    if (this.ctx) return;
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
    const tone = ctx.createBufferSource();
    tone.buffer = buf; tone.loop = true;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 380;
    const g = ctx.createGain(); g.gain.value = 0.05;
    tone.connect(lp).connect(g).connect(this.master);
    tone.start();
    const fan = ctx.createOscillator(); fan.frequency.value = 118;
    const fg = ctx.createGain(); fg.gain.value = 0.006;
    fan.connect(fg).connect(this.master); fan.start();
    this.on = true;
    // Started a moment after the key or the tap that asked for it (my story comes first), a browser set to hold sound
    // holds it till the next.
    if (ctx.state === 'suspended') this.wakeOnInput();
  }
  toggle() {
    if (!this.ctx) { this.start(); return this.on; }
    this.on = !this.on;
    this.master.gain.setTargetAtTime(this.on ? 0.9 : 0, this.ctx.currentTime, 0.05);
    this.bus?.gain.setTargetAtTime(this.on ? 1 : 0, this.ctx.currentTime, 0.05);
    return this.on;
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
  // Where a game's own sound goes: beside the house's, never held with it, silent with the switch off and with the page
  // hidden. Null until the sound has started.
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
    else {
      ctx.resume().catch(() => {}); g.setTargetAtTime(1, t, 0.08);
      this.wakeT = setTimeout(() => { if (ctx.state !== 'running' && !document.hidden) this.wakeOnInput(); }, 300);
    }
  }
  // Some phones restart the sound only from a touch or a key, so the next one wakes it.
  wakeOnInput() {
    if (this.waking) return;
    this.waking = true;
    const wake = () => {
      if (document.hidden) return;
      this.ctx.resume().catch(() => {});
      this.waking = false;
      removeEventListener('pointerdown', wake, true); removeEventListener('keydown', wake, true);
    };
    addEventListener('pointerdown', wake, true); addEventListener('keydown', wake, true);
  }
  burst(freq, q, dur, gain, delay = 0) {
    if (!this.ctx || !this.on) return;
    const ctx = this.ctx, t = ctx.currentTime + delay;
    const s = ctx.createBufferSource(); s.buffer = this.noise;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.master);
    s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }
  // A pitched blip that glides from one note to another: chirps, barks, purrs and squeaks.
  tone(from, to, dur, gain, delay = 0, type = 'sine') {
    if (!this.ctx || !this.on) return;
    const ctx = this.ctx, t = ctx.currentTime + delay;
    const o = ctx.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t); o.stop(t + dur + 0.05);
  }
  stepTick(action, speed) {
    if (!action) return;
    const clip = action.getClip(), ph = (action.time / clip.duration) % 1;
    if (this.lastPhase !== null) for (const at of [0.08, 0.58]) if ((this.lastPhase < at && ph >= at) || (this.lastPhase > ph && ph >= at)) this.burst(260 + Math.random() * 120, 1.2, 0.09, Math.min(0.5, 0.18 + speed * 0.05));
    this.lastPhase = ph;
  }
  // Steps paused (standing, in the air, landing, rolling): the next walk counts its steps from where its stride is then.
  stepRest() { this.lastPhase = null; }
  jump() { this.burst(500, 0.8, 0.07, 0.15); }
  land() { this.burst(180, 1.0, 0.16, 0.5); }
  chair() { this.burst(900, 4, 0.2, 0.08); this.burst(300, 1, 0.12, 0.2, 0.05); }
  key() { this.burst(2400, 6, 0.03, 0.05); }
}
