// Brings a picture in at half size, off the page's thread (see halfpicture.js).
import { halved } from './halfpicture.js';

onmessage = async ({ data }) => {
  postMessage({ begun: true });
  try {
    const bitmap = await halved(data.url, data.most);
    postMessage({ bitmap }, [bitmap]);
  } catch (e) {
    postMessage({ error: String(e?.message || e) });
  }
};
