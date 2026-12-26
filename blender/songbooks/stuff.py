"""What the boards are covered with, and how a finished cover is handed to Blender (bind.py)."""
import json
import math
import re
import subprocess
import urllib.request
from pathlib import Path
import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from book import DOTS
from paint import blank, blur, cells, clamp, filled, grid, load, noise, save, smooth

class Cover:
    """One side of a book: its colour, height (in board widths), roughness, metal and varnish, painted in dots of 1600 a width."""

    def __init__(self, w, h, col, rough, coat):
        self.w, self.h = w, h; self.rgb = blank(w, h, col); self.up = np.zeros((h, w), np.float32); self.rough = np.full((h, w), rough, np.float32); self.metal = np.zeros((h, w), np.float32); self.coat = np.full((h, w), coat, np.float32); self.foil = np.zeros((h, w), np.float32)

    def mask(self, shapes, solid=False):
        """Many outlines as one mask of the whole side."""
        out = np.zeros((self.h, self.w), np.float32)
        for s in shapes:
            m, (x0, y0, x1, y1) = filled(self.w, self.h, s, 1, 3)
            if m is not None: np.maximum(out[y0:y1, x0:x1], m, out=out[y0:y1, x0:x1])
        return out

    def silver(self, m, tint=(0.86, 0.885, 0.90), rough=0.27, worn=0.0, seed=0):
        """Silver leaf where m is; `worn` rubs some of it off, on the high places first."""
        if worn: m = m * (1 - worn * smooth(0.35, 1.25, noise(self.w, self.h, 260, 7, seed + 77) + 0.5 * noise(self.w, self.h, 7, 3, seed + 78)))
        k = m[..., None]; self.rgb = self.rgb * (1 - k) + np.float32(tint) * k; self.metal = np.maximum(self.metal, m); self.rough += (rough + 0.05 * noise(self.w, self.h, 40, 5, seed + 79) - self.rough) * m; self.coat *= 1 - m; self.foil = np.maximum(self.foil, m)

    def press(self, m, deep=0.0024, soft=1.6):
        """A tool's mark: down where m is, the edge drawn in with it."""
        self.up -= deep * blur(m, soft) * 0.75 + deep * 0.25 * blur(m, soft * 4)

    def write(self, d, part):
        d.mkdir(parents=True, exist_ok=True); low = blur(self.up, 1.7); save(d / f'{part}-colour.png', self.rgb); save(d / f'{part}-stuff.png', np.stack([clamp(self.rough, 0.03, 1), clamp(self.metal), clamp(self.coat)], -1)); save(d / f'{part}-fine.hi.png', clamp((self.up - low) / 0.008 + 0.5)); np.save(d / f'{part}-height.npy', low.astype(np.float32)); save(d / f'{part}-foil.png', self.foil)


def face(folder, name):
    """A face's file, fetched once: 'Cormorant SC:wght@500'."""
    f = folder / (name.replace(' ', '').replace(':', '-').replace('@', '') + '.ttf')
    if not f.exists():
        css = urllib.request.urlopen(f"https://fonts.googleapis.com/css2?family={name.replace(' ', '+')}", timeout=30).read().decode(); f.write_bytes(urllib.request.urlopen(re.findall(r'url\((https://fonts\.gstatic\.com/[^)]+\.ttf)\)', css)[-1], timeout=30).read())
    return f


def joined(font, text, size, out):
    """Letters that join and stack (the Persian name), set by Windows itself."""
    p = out.with_suffix('.ps1'); p.write_text(f"""Add-Type -AssemblyName PresentationCore,PresentationFramework,WindowsBase
$g = New-Object System.Windows.Media.GlyphTypeface([Uri]'{font.resolve().as_uri()}'); $n = @($g.Win32FamilyNames.Values)[0]
$f = New-Object System.Windows.Media.FontFamily([Uri]'{font.resolve().parent.as_uri()}/', "./#$n"); $t = New-Object System.Windows.Controls.TextBlock
$t.Text = '{text}'; $t.FontFamily = $f; $t.FontSize = {size}; $t.Foreground = 'White'; $t.FlowDirection = 'RightToLeft'; $t.Padding = '{size},{size},{size},{size}'
$t.Measure((New-Object System.Windows.Size(9999, 9999))); $t.Arrange((New-Object System.Windows.Rect($t.DesiredSize))); $b = New-Object System.Windows.Media.Imaging.RenderTargetBitmap([int]$t.ActualWidth, [int]$t.ActualHeight, 96, 96, [System.Windows.Media.PixelFormats]::Pbgra32)
$b.Render($t); $e = New-Object System.Windows.Media.Imaging.PngBitmapEncoder; $e.Frames.Add([System.Windows.Media.Imaging.BitmapFrame]::Create($b)); $s = [IO.File]::Create('{out.resolve()}'); $e.Save($s); $s.Close(); "$n"
""", 'utf-8-sig'); r = subprocess.run(['powershell', '-NoProfile', '-STA', '-ExecutionPolicy', 'Bypass', '-File', str(p)], capture_output=True, text=True); p.unlink()
    if r.returncode or not out.exists(): raise RuntimeError(r.stderr)


def named():
    """What the site says of every song, so no name is ever typed here: { id: title, native, credit, first (who wrote it, the first of them), favorite }."""
    src = (Path(__file__).parents[2] / 'web/src/audio/pure/songs.js').as_uri(); js = f"import {{ bookList, creditOf }} from '{src}'; console.log(JSON.stringify(Object.fromEntries(bookList(true).map(b => [b.id, {{ title: b.title, native: b.native, credit: creditOf(b), first: b.by.split(/, | and /)[0], favorite: !!b.favorite }}]))))"
    return json.loads(subprocess.run(['node', '--input-type=module', '-e', js], capture_output=True, check=True).stdout.decode('utf8'))


SAID = named()


def bound_with(d, song, band, ribbon):
    """What Blender needs beside the maps: the thread at the book's head, and a ribbon if it is one of his favorites."""
    (d / 'look.json').write_text(json.dumps({'band': band, 'ribbon': ribbon if SAID.get(song, {}).get('favorite') else None}))


def letters(out, jobs):
    """Words in their own faces as masks, cut to their ink: { name: dict(face, text, size, space) }, `space` between letters in parts of the size."""
    out.mkdir(parents=True, exist_ok=True); got = {}
    for name, j in jobs.items():
        f, size, sp = face(out, j['face']), j.get('size', 200), j.get('space', 0.0); font = ImageFont.truetype(str(f), size)
        if j.get('joined'): p = out / f'{name}.png'; joined(f, j['text'], size, p); a = load(p)[..., 3]
        else:
            rows = j['text'].split('\n'); wide = [sum(font.getlength(c) + sp * size for c in r) - sp * size + sum(font.getlength(r[i:i + 2]) - font.getlength(r[i]) - font.getlength(r[i + 1]) for i in range(len(r) - 1)) for r in rows]; lead = j.get('lead', 1.1) * size; im = Image.new('L', (int(max(wide) + 2 * size), int(lead * len(rows) + 2 * size))); g = ImageDraw.Draw(im)
            for k, (r, w) in enumerate(zip(rows, wide)):
                x = (im.width - w) / 2
                for i, c in enumerate(r): g.text((x, size * 0.6 + k * lead), c, 255, font); x += font.getlength(c) + sp * size + (font.getlength(r[i:i + 2]) - font.getlength(r[i]) - font.getlength(r[i + 1]) if i < len(r) - 1 else 0)
            a = np.asarray(im, np.float32) / 255
        y, x = np.where(a > 0.05); got[name] = a[y.min():y.max() + 1, x.min():x.max() + 1]
    return got


def word(w, h, m, cx, cy, wide=None, tall=None, turn=0.0):
    """A word's mask set in the middle of cx, cy, so wide or so tall."""
    k = wide / m.shape[1] if wide else tall / m.shape[0]; 
    if wide and tall: k = min(k, tall / m.shape[0])
    if k < 0.7: m = blur(m, 0.42 / k)
    c, s = math.cos(turn) * k, math.sin(turn) * k; M = np.float32([[c, -s, cx - c * m.shape[1] / 2 + s * m.shape[0] / 2], [s, c, cy - s * m.shape[1] / 2 - c * m.shape[0] / 2]]); return cv2.warpAffine(m, M, (w, h), flags=cv2.INTER_LINEAR)


def goat(w, h, seed=1, size=8.5):
    """Goatskin: pebbles with creases between them, and the long soft wrinkles of the hide. Height 0..1 and the depth of the creases."""
    a, b, _ = cells(w, h, size, seed, 1.0, 1.25); c, d, _ = cells(w, h, size * 2.1, seed + 1, 1.0, 1.1); wx = noise(w, h, 60, 4, seed + 2); fine = smooth(0.02, 0.42, b - a); large = smooth(0.0, 0.24, d - c)
    up = fine * 0.62 + large * 0.38 + 0.10 * noise(w, h, 5, 3, seed + 3) + 0.25 * noise(w, h, 210, 4, seed + 4, 0.6) * 0.6 + wx * 0.05; return blur(up, 0.7), 1 - fine * (0.55 + 0.45 * large)


def leather(w, h, col, seed=1, dark=0.55, grain=0.0011):
    """A side bound in dyed goatskin: darker in the creases and round the edges, a little uneven all over."""
    c = Cover(w, h, col, 0.46, 0.16); up, crease = goat(w, h, seed); mot = noise(w, h, 420, 6, seed + 5); x, y = grid(w, h); e = np.minimum(np.minimum(x, w - x), np.minimum(y, h - y)) / DOTS
    k = (1 + 0.13 * mot + 0.05 * noise(w, h, 30, 4, seed + 6)) * (1 - 0.42 * crease) * (0.62 + 0.38 * smooth(0, 0.16, e + 0.02 * mot)); c.rgb = np.clip(c.rgb * k[..., None], 0, 1); hi = smooth(0.7, 1.05, up)[..., None] * 0.05; c.rgb = np.clip(c.rgb + hi * (0.4 + c.rgb), 0, 1)
    c.up = up * grain; c.rough = 0.40 + 0.22 * crease + 0.05 * mot; c.grain = up; return c


def blind(c, m, deep=0.0026, dark=0.5):
    """Tooled without metal: the hot iron darkens and smooths what it presses."""
    c.press(m, deep); c.rgb *= 1 - dark * (0.75 * m + 0.25 * blur(m, 7))[..., None]; c.rough = c.rough * (1 - 0.35 * m); c.up += (blur(c.up, 5) - c.up) * m * 0.8


def tooled(c, m, seed=1, worn=0.16, deep=0.0021, tint=(0.86, 0.885, 0.90)):
    """Tooled in silver."""
    c.press(m, deep); c.up += (blur(c.up, 4) - c.up) * m * 0.65; edge = clamp(blur(m, 3.4) - m); c.rgb *= 1 - 0.5 * edge[..., None]; c.silver(m, tint, 0.26, worn, seed)
