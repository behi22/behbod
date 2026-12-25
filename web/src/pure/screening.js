// The screening corner: its three films and the small rules the picker, the player and the wall screen share.
const GH = 'https://behi22.github.io/';
// `still`: the second of its loop the still is taken from. A loop begins and ends in the dark, so one that starts over its
// still starts there, or the picture would go black first.
export const FILMS = Object.freeze([
  { id: 'film', title: 'My Story', kind: 'Short film', len: '2 min', still: 1.25,
    line: 'The short film that opens this house: how I got here, from my first classes to building voice AI.',
    src: { wide: 'assets/film/home-film-wide.mp4', tall: 'assets/film/home-film-tall.mp4' } },
  { id: 'bex', title: 'Meet Bex', kind: 'Voice AI demo', len: '7 min', still: 3.5, page: GH + 'meet-bex/',
    line: 'A voice AI you just talk to. She looks things up, makes pictures, writes websites while you watch, and builds other AI agents for you.',
    src: GH + 'meet-bex/demo/meet-bex-demo.mp4', captions: GH + 'meet-bex/demo/meet-bex-demo.vtt', poster: GH + 'meet-bex/demo/poster.jpg' },
  { id: 'paradox', title: 'Paradox', kind: 'Voice AI demo', len: '3 min', still: 2.5, page: GH + 'meet-paradox/',
    line: 'Five AI voices on one live call. Here they are a board of advisers arguing out a four-day week, and you just speak to join in.',
    src: GH + 'meet-paradox/demo/paradox-demo.mp4', captions: GH + 'meet-paradox/demo/paradox-demo.vtt', poster: GH + 'meet-paradox/demo/poster.jpg' },
].map(f => Object.freeze(f)));

export const loopOf = id => `assets/screening/loop-${id}.mp4`;
export const stillOf = id => `assets/screening/loop-${id}.jpg`;
// A screen taller than it is wide gets my story's tall cut; the demos have one shape.
export const srcFor = (film, tall) => (typeof film.src === 'string' ? film.src : tall ? film.src.tall : film.src.wide);

// 75 -> "1:15", 3725 -> "1:02:05"; nothing known yet reads 0:00.
export function clock(s) {
  s = Number.isFinite(s) && s > 0 ? Math.floor(s) : 0;
  const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, r = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${r}` : `${m}:${r}`;
}
// The pick moved by the arrow keys, round the row.
export const step = (i, dir, n) => (((i + dir) % n) + n) % n;
// A jump never lands past the end (that would end the film) or before the start; with no length known yet it waits.
export function jump(t, by, d) {
  if (!Number.isFinite(d) || d <= 0) return t;
  return Math.max(0, Math.min(d - 0.25, t + by));
}
// Where along the line a pointer is, from 0 to 1.
export const along = (x, left, width) => (width > 0 ? Math.max(0, Math.min(1, (x - left) / width)) : 0);
// Which third of the picture a tap is in: -1 left, 0 middle, 1 right.
export const side = (x, width) => (x < width / 3 ? -1 : x > (width * 2) / 3 ? 1 : 0);
// The words of the captions showing now, without the file's styling marks (<v Sofia>, <i>) or its escapes.
export function cueText(texts) {
  return texts.map(t => String(t).replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').trim()).filter(Boolean).join('\n');
}
// The wall screen plays while you are near and in front of it, with some give so it never flickers at the edge.
export const wantLive = (playing, dist, facing) => facing > 0.15 && dist < (playing ? 9.5 : 7.5);
