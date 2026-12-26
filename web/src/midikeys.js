// A MIDI keyboard at the piano. The browser is asked for it only when its button is pressed, or when it was let in on an earlier
// visit. Plugged in or out later it comes and goes by itself, and nothing it held stays down when it goes.
import { heard } from './pure/midi.js';

export function makeMidiKeys({ strike, letGo, pedal, changed = () => {}, nav = navigator }) {
  let ports = null, asking = null, foot = false;
  const held = new Map();                     // the keys each keyboard holds down
  const inputs = () => (ports ? [...ports.inputs.values()].filter(i => i.state !== 'disconnected') : []);
  function drop(id) { for (const m of held.get(id) || []) letGo(m); held.delete(id); if (foot) { foot = false; pedal(false); } }
  function hear(id, e) {
    const it = heard(e.data); if (!it) return;
    const mine = held.get(id) || held.set(id, new Set()).get(id);
    if (it.down) { mine.add(it.down); strike(it.down, it.vel); } else if (it.up) { if (mine.delete(it.up)) letGo(it.up); } else if (it.all) drop(id); else { foot = it.pedal; pedal(it.pedal); }
  }
  function look() {
    const now = inputs();
    for (const i of now) i.onmidimessage = e => hear(i.id, e);
    for (const id of [...held.keys()]) if (!now.some(i => i.id === id)) drop(id);
    changed();
  }
  async function ask() {
    if (!ports) { ports = await nav.requestMIDIAccess({ sysex: false }); ports.onstatechange = look; look(); }
    return inputs().length > 0;
  }
  return {
    can: typeof nav.requestMIDIAccess === 'function',
    // The names of the keyboards that are in.
    get names() { return inputs().map(i => i.name || 'MIDI keyboard'); },
    // Asks for it: true when one is in, false when none is yet, and it throws when the browser says no.
    ask() { return (asking ||= ask().finally(() => { asking = null; })); },
    // Let in on an earlier visit, it is simply there.
    async known() { try { if (!ports && (await nav.permissions.query({ name: 'midi' })).state === 'granted') await this.ask(); } catch { /* it says so when its button is pressed */ } },
    // Standing up: what it holds is let go.
    release() { for (const id of [...held.keys()]) drop(id); },
  };
}
