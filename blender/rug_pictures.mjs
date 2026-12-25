// The rugs' pictures, one dot a knot (blender/rugs/*.mjs draws them), into blender/build/rugs/<name>.png.
//   node blender/rug_pictures.mjs [name...]
// The page's own, without a dot lost: ffmpeg -i <name>.png -c:v libwebp -lossless 1 -compression_level 6 -quality 100 web/assets/rugs/<name>.webp
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { fileURLToPath } from 'url';
import { DESIGNS } from './rugs/designs.mjs';

const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'build/rugs');

// Colour and pile height (alpha) as a PNG.
function png({ w, h, data }) {
  const rows = Buffer.alloc((w * 4 + 1) * h), part = (type, body) => { const t = Buffer.concat([Buffer.from(type), body]), n = Buffer.alloc(4), c = Buffer.alloc(4); n.writeUInt32BE(body.length); c.writeUInt32BE(zlib.crc32(t)); return Buffer.concat([n, t, c]); };
  for (let y = 0; y < h; y++) Buffer.from(data.buffer, y * w * 4, w * 4).copy(rows, y * (w * 4 + 1) + 1);
  const head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), part('IHDR', head), part('IDAT', zlib.deflateSync(rows, { level: 9 })), part('IEND', Buffer.alloc(0))]);
}

fs.mkdirSync(OUT, { recursive: true });
for (const name of process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(DESIGNS)) {
  const t = Date.now(), out = png(DESIGNS[name]());
  fs.writeFileSync(path.join(OUT, `${name}.png`), out);
  console.log('wove', name, `${Date.now() - t} ms`, Math.round(out.length / 1024), 'KB');
}
