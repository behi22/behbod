// The typeface the stories are set in, fetched the first time one is opened: resolves once it can be drawn with, or
// cannot be fetched (Georgia stands in).
const FACE = 'https://fonts.googleapis.com/css2?family=Literata:opsz@7..72&display=swap';
let asked = null;
export function bookFace() {
  return asked ||= new Promise(done => {
    const l = document.createElement('link');
    l.rel = 'stylesheet'; l.href = FACE;
    l.addEventListener('load', () => document.fonts.load("400 18px 'Literata'").then(done, done));
    l.addEventListener('error', done);
    document.head.append(l);
  });
}
