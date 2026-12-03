// Makes the shell's finish maps off the page's thread and hands each back as it is done.
import { makeMap } from './pure/finish.js';

self.onmessage = e => {
  const { names, scale } = e.data;
  for (const name of names) {
    const m = makeMap(name, scale);
    self.postMessage(m, [m.data.buffer]);
  }
};
