// Plans walking paths off the main thread, so a long search (up to several milliseconds, more on a slow laptop) never
// costs a frame. Two grids: the bookcase shut and open; the balcony slider is always treated as open.
import { makeNav } from './pure/nav.js';
import { OFF } from './pure/secretdoor.js';

let navs = null;
onmessage = e => {
  const m = e.data;
  if (m.type === 'init') {
    navs = {
      shut: makeNav(m.meta, { off: OFF.shut }),
      open: makeNav(m.meta, { off: OFF.open }),
    };
  } else if (m.type === 'path') {
    postMessage({ id: m.id, path: navs ? navs[m.which].path(m.from, m.to, m.opts) : null });
  }
};
