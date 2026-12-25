// Makes the rugs' surfaces and their fringe's threads off the page's thread.
import { makeSurface } from './pure/tufts.js';

self.onmessage = e => { const m = makeSurface(...e.data); self.postMessage(m, [m.data.buffer]); };
