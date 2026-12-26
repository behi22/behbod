"""What the boards are covered with, and how a finished cover is handed to Blender (bind.py)."""
import colorsys
import json
import math
import re
import subprocess
import urllib.request
from pathlib import Path
import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from paint import blank, blur, clamp, filled, hexc, load, save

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
    """What Blender needs beside the maps: the thread at the book's head, and if it is one of his favorites a ribbon and the thread of its heart."""
    his = SAID.get(song, {}).get('favorite'); (d / 'look.json').write_text(json.dumps({'band': band, 'ribbon': ribbon if his else None, 'heart': thread(ribbon) if his else None}))


def thread(ribbon):
    """The ribbon's own colour, much deeper on a pale one and nearly white on a strong one."""
    c = hexc(ribbon); h, s, _ = colorsys.rgb_to_hsv(*map(float, c)); pale = float(c @ np.float32([0.3, 0.59, 0.11])) > 0.62; c = colorsys.hsv_to_rgb(h, min(0.68, max(0.60, s * 1.6)), 0.54) if pale else 1 - (1 - c) * 0.27; return '#%02x%02x%02x' % tuple(int(round(float(x) * 255)) for x in c)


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
