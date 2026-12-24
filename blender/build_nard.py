"""Build the backgammon set on the balcony: the table and its two chairs, the board, what moves on it in the game, and the
stand of its plaque, lit in the finished house. Needs blender/nard_pictures.mjs run first, and blender/pack_nard.js after,
which makes web/assets/nard/nard.glb. The house's own bake holds none of it (blender/zones/balcony.py).

blender -b --factory-startup -P blender/build_nard.py            (full quality)
blender -b --factory-startup -P blender/build_nard.py -- draft   (a quick look, whatever the checks say)
blender -b --factory-startup -P blender/build_nard.py -- check   (only the checks; no bake)
Add cpu=10 to bake on ten processor cores instead of the graphics chip.
"""
import bpy, os, random, sys, time
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))).replace(os.sep, '/')
sys.path.insert(0, ROOT + '/blender')
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
CPU = next((int(a[4:]) for a in ARGS if a.startswith('cpu=')), 0)

bpy.ops.wm.read_factory_settings(use_empty=True)
from feasts import kit
from nard import bake, board, forms, stand, table
t0 = time.time()
table.build()
board.build()
apart = {k: kit.THINGS.pop(k) for k in bake.PIECES}
stand.build()
print(f'set in {time.time() - t0:.0f} s', flush=True)
bad = [f'{a} runs {d * 1000:.1f} mm into {b}' for a, b, d in kit.clashes() if d > 0.0006]
bad += [f'{a} and {b} lie on each other over {area * 1e4:.2f} cm2' for (a, b), area in kit.same_plane().items() if area > 1e-5]
bad += [f'{a} shows {area * 1e4:.2f} cm2 of its back' for a, area in kit.inside_out(reach=1.5).items() if area > 1e-4]
print('\n'.join(bad) or 'nothing runs into anything, lies on anything or shows its back', flush=True)
if 'check' in ARGS or bad and 'draft' not in ARGS:
    sys.exit(1 if bad else 0)
kit.THINGS.update(apart)

random.seed(7)
from lib.bake import use_gpu
from lib.core import make_materials
from zones import shell, studio, lounge, piano, teabar, entry, mezz, balcony, gallery, range as holo_range, world
M, E, G = make_materials()
for z in (shell, studio, lounge, piano, teabar, entry, mezz, balcony, gallery, holo_range):
    z.build(M, E, G)
world.build(M, E, G)
scn = bpy.context.scene
if CPU:
    scn.render.engine, scn.cycles.device = 'CYCLES', 'CPU'
    scn.render.threads_mode, scn.render.threads = 'FIXED', CPU
else:
    use_gpu(scn)
bake.run(forms.PICTURES, draft='draft' in ARGS)
print(f'baked in {time.time() - t0:.0f} s', flush=True)
sys.exit(1 if bad else 0)
