"""Songs into books, from the drawing to the site's own pictures, one command for all of it:
  python make.py <build folder> <leather|lacquer|cloth> [song or plain ...]      BLENDER=<blender.exe>, QUIET=1 to stay light
A new song needs a picture of its own in each set: a scene (scenes.py) and its board (tooling.py), a miniature (minis.py), a print
(prints.py). Its name and who wrote it are read from the site's list of songs."""
import importlib
import os
import subprocess
import sys
from pathlib import Path
from stuff import SAID
from tooling import BOOKS

HERE = Path(__file__).parent; SITE = HERE.parents[1] / 'web/assets/songbooks'
BLENDER = os.environ.get('BLENDER', r'C:\Program Files\Blender Foundation\Blender 5.2\blender.exe')


def run(*a): subprocess.run([str(x) for x in a], check=True)
def blender(script, *a): run(BLENDER, '-b', '--factory-startup', *(['-t', '4'] if os.environ.get('QUIET') else []), '-P', HERE / script, '--', *a)


def main(build, kind, songs):
    build = Path(build).resolve(); m = importlib.import_module(kind); songs = songs or [*SAID, *m.PLAINS]; print(kind, *songs, flush=True)
    if kind == 'leather':
        # The painting let into the cover is a small scene of its own.
        plates = build / 'plates'; scene = {**{s: d[0] for s, d in m.DRAW.items()}, **{s: b[0] for s, b in BOOKS.items()}}; need = [scene[s] for s in songs if s in scene and not (plates / f'{scene[s]}.png').exists()]
        if need: run(sys.executable, HERE / 'skies.py', plates); blender('scenes.py', plates, 1000, *need)
        run(sys.executable, HERE / 'leather.py', build, plates, *songs)
    else: run(sys.executable, HERE / f'{kind}.py', build, *songs)
    if kind == 'cloth': smooth = [f'{s}-smooth' for s in songs]; run(sys.executable, HERE / 'cloth.py', build, *smooth); blender('bind.py', build, 480, kind, *smooth)
    blender('bind.py', build, 760, kind, *songs); run(sys.executable, HERE / 'pack.py', build, SITE, build / 'large', kind, *songs)


if __name__ == '__main__': main(sys.argv[1], sys.argv[2], sys.argv[3:])
