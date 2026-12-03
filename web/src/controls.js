// The controls on a first visit: a small card at the bottom left that folds away once you start moving, into a
// Controls button (K) that brings it back. A phone gets the card once and nothing after it.
const KEY = 'home.ctl', WALK = 1.2, LONGEST = 25;

export function makeControls({ card, pill, store, coarse }) {
  let open = false, walked = 0, shown = 0;
  const show = v => {
    open = v; walked = 0; shown = 0;
    card.classList.toggle('on', v);
    pill.classList.toggle('on', !v && !coarse);
    pill.setAttribute('aria-expanded', String(v));
  };
  // A click with the mouse leaves no focus ring behind; the keyboard keeps its focus.
  pill.addEventListener('click', e => { show(!open); if (e.detail) pill.blur(); });
  return {
    // As I come in: the card the first time, the button after that.
    start() { show(!store.get(KEY)); },
    toggle() { show(!open); },
    get open() { return open; },
    tick(dt, moving) {
      if (!open) return;
      shown += dt; if (moving) walked += dt;
      if (walked > WALK || shown > LONGEST) { store.set(KEY, '1'); show(false); }
    },
  };
}
