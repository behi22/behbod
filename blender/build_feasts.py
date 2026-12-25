"""Build a holiday table: its things, settled, lit in the finished house. Needs blender/feast_pictures.mjs run first, and
blender/pack_feasts.js after, which makes web/assets/feasts/<name>.glb. Touches nothing else of the house.

blender -b --factory-startup -P blender/build_feasts.py -- yalda            (full quality)
blender -b --factory-startup -P blender/build_feasts.py -- haftsin draft    (a quick look)
blender -b --factory-startup -P blender/build_feasts.py -- yalda check      (only the checks; no bake)
Add cpu=12 to bake on twelve processor cores instead of the graphics chip, and until=5 to start no new step after five
minutes (it ends with 3; run it again to go on, until it ends with 0).
"""
import bpy, importlib, os, random, sys, time
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))).replace(os.sep, '/')
sys.path.insert(0, ROOT + '/blender')
ARGS = sys.argv[sys.argv.index('--') + 1:]
NAME, DRAFT = ARGS[0], 'draft' in ARGS
CPU = next((int(a[4:]) for a in ARGS if a.startswith('cpu=')), 0)
UNTIL = next((float(a[6:]) for a in ARGS if a.startswith('until=')), 0)

bpy.ops.wm.read_factory_settings(use_empty=True)
from feasts import bake, kit
t0 = time.time()
info = importlib.import_module(f'feasts.{NAME}').build()
print(f'{NAME} set in {time.time() - t0:.0f} s', flush=True)
bad = [f'{a} runs {d * 1000:.1f} mm into {b}' for a, b, d in kit.clashes(skip=('quilt', 'hem', 'tassels')) if d > 0.0006]
bad += [f'{a} and {b} lie on each other over {area * 1e4:.2f} cm2' for (a, b), area in kit.same_plane().items() if area > 1e-5]
bad += [f'{a} shows {area * 1e4:.2f} cm2 of its back' for a, area in kit.inside_out().items() if area > 1e-4]
bad += [f'a hole at {tuple(round(x, 3) for x in p)}, seen from {tuple(round(x, 2) for x in e)}' for p, e in bake.drop_unseen(info.get('low', -0.25))[:20]]
print('\n'.join(bad) or 'nothing runs into anything, lies on anything, shows its back or has a hole', flush=True)
if 'check' in ARGS or (bad and not DRAFT):
    sys.exit(1 if bad else 0)

random.seed(7)
from lib.bake import use_gpu
from lib.core import make_materials
from zones import shell, studio, lounge, piano, teabar, entry, mezz, balcony, gallery, range as holo_range, world
M, E, G = make_materials()
for z in (shell, studio, lounge, piano, teabar, entry, mezz, balcony, gallery, holo_range):
    z.build(M, E, G)
world.build(M, E, G)
bake.stand_by(*info.get('beside', ()))
scn = bpy.context.scene
if CPU:
    scn.render.engine, scn.cycles.device = 'CYCLES', 'CPU'
    scn.render.threads_mode, scn.render.threads = 'FIXED', CPU
else:
    use_gpu(scn)
bake.run(NAME, info, kit.PICTURES, px=512 if DRAFT else 1024, atlas_px=1024 if DRAFT else 2048, samples=48 if DRAFT else 96, until=t0 + UNTIL * 60 if UNTIL else None)
print(f'{NAME} baked in {time.time() - t0:.0f} s', flush=True)
