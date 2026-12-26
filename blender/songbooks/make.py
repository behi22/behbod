"""Songs into books, from the drawing to the site's own pictures, one command for all of it:
  python make.py <build folder> [song or plain ...]      BLENDER=<blender.exe>, QUIET=1 to stay light
A new song needs a picture of its own in prints.py. Its name and who wrote it are read from the site's list of songs."""
import os
import subprocess
import sys
from pathlib import Path
from cloth import PLAINS
from stuff import SAID

HERE = Path(__file__).parent; SITE = HERE.parents[1] / 'web/assets/songbooks'
BLENDER = os.environ.get('BLENDER', r'C:\Program Files\Blender Foundation\Blender 5.2\blender.exe')


def run(*a): subprocess.run([str(x) for x in a], check=True)
def blender(script, *a): run(BLENDER, '-b', '--factory-startup', *(['-t', '4'] if os.environ.get('QUIET') else []), '-P', HERE / script, '--', *a)


def main(build, songs):
    build = Path(build).resolve(); songs = songs or [*SAID, *PLAINS]; smooth = [f'{s}-smooth' for s in songs]; print(*songs, flush=True)
    run(sys.executable, HERE / 'cloth.py', build, *songs, *smooth); blender('bind.py', build, 480, *smooth); blender('bind.py', build, 760, *songs); run(sys.executable, HERE / 'pack.py', build, SITE, build / 'large', *songs)


if __name__ == '__main__': main(sys.argv[1], sys.argv[2:])
