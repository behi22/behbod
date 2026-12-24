import { b2t } from '../engine.js';

// What there is around him for an idle movement: the record player, the bay, the hour. Read a few times a
// second at most. Metres: how near the record he nods to it, how near the glass he looks out over the bay.
const RECORD = 3, GLASS = 2.6, OUT = Math.PI, EACH = 0.5;
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const clock = new Intl.DateTimeFormat('en-CA', { hour: 'numeric', hour12: false, timeZone: 'America/Vancouver' }), hourNow = () => +clock.format(new Date()) % 24;
export function idlePlaces({ meta, me, creatures, audio, looks }) {
  const platter = meta.points.platter ? b2t(...meta.points.platter) : null, [, deck] = meta.regions, here = { on: false, calm: false, facing: 0, spots: [...looks, ...creatures.places], watch: false, pocket: false, record: false, beat: null, hour: 12, outside: false, get pet() { return !!creatures.strokes(); } };
  let read = 0;
  return (on, calm, facing) => {
    here.on = on; here.calm = calm; here.facing = facing; if (!on) return here;
    const now = performance.now() / 1000; if (now < read) return here; read = now + EACH;
    const p = me.root.position, look = me.look;
    here.watch = me.wears('V3_acc_watch'); here.pocket = me.wears('V3_pocket'); here.hour = hourNow();
    here.beat = audio.music.beat; here.record = !!here.beat && !!platter && Math.hypot(p.x - platter.x, p.z - platter.z) < RECORD && Math.abs(p.y - platter.y) < 1.5;
    here.outside = !(look.head === 'tv' && me.hoodUp) && p.y > 0 && -p.z > deck.min[1] - GLASS && Math.abs(wrap(facing - OUT)) < 0.7;
    return here;
  };
}
