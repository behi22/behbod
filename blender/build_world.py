"""Build the whole loft: every zone, baked light, one model per zone and web/assets/world.json.

blender -b --factory-startup -P blender/build_world.py -- draft    (about two minutes, a quick look)
blender -b --factory-startup -P blender/build_world.py              (full quality)
blender -b --factory-startup -P blender/build_world.py -- mid      (half the full bake's size and samples: enough to judge a look)
blender -b --factory-startup -P blender/build_world.py -- reuse     (finish and export the last full bake again)
blender -b --factory-startup -P blender/build_world.py -- reuse only=shell   (finish and export just these again from their saved bakes)
blender -b --factory-startup -P blender/build_world.py -- reuse only=shell box=-0.1,1,5,0.1,3.6,6   (bake just the faces that reach into that box again, in Blender's metres, into the saved bake)
blender -b --factory-startup -P blender/build_world.py -- only=gallery,shell   (bake just these zones; the rest stay as they are)
blender -b --factory-startup -P blender/build_world.py -- rugs cpu=12   (the light on each rug, about a quarter of an hour; only=rug_lounge,kilim for some)
blender -b --factory-startup -P blender/build_world.py -- lamp cpu=10   (what the reading lamp and the piano's give by themselves, for when the room's are off; after every bake of what they stand by; only=grand,round for some)
blender -b --factory-startup -P blender/build_world.py -- room cpu=10   (the room all round the piano, which its lacquer throws back; about a minute)
blender -b --factory-startup -P blender/build_world.py -- corner cpu=6   (the same round the reading corner, for its brass, enamel and leather)
blender -b --factory-startup -P blender/build_world.py -- veneer   (the sharp grain of the piano's walnut, the tank stand's, the front door's and the doorway's)
blender -b --factory-startup -P blender/build_world.py -- meta  (only write web/assets/world.json, for the layout checks)
blender -b --factory-startup -P blender/build_world.py -- only=studio cpu=8   (bake on 8 processor cores instead of the graphics chip)
blender -b --factory-startup -P blender/build_world.py -- sealed  (check that no ray gets through the walls, ceiling or floor; no bake)
blender -b --factory-startup -P blender/build_world.py -- clear  (check that the entry's pieces run into nothing; no bake)
blender -b --factory-startup -P blender/build_world.py -- seats  (sit in every seat and check no skin goes through the furniture; no bake)
"""
import bpy, os, sys, random
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))).replace(os.sep, '/')
sys.path.insert(0, ROOT + '/blender')
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []

bpy.ops.wm.read_factory_settings(use_empty=True)
random.seed(7)
from lib.core import make_materials
from lib import bake
from zones import shell, studio, lounge, piano, teabar, entry, mezz, balcony, gallery, range as holo_range, world

M, E, G = make_materials()
for z in (shell, studio, lounge, piano, teabar, entry, mezz, balcony, gallery, holo_range):
    z.build(M, E, G)
world.build(M, E, G)
EXPOSURE = next((float(a[9:]) for a in ARGS if a.startswith('exposure=')), 1.3)
# `reuse` finishes and exports from the bakes saved in blender/build instead of baking again.
ONLY = next((set(a[5:].split(',')) for a in ARGS if a.startswith('only=')), None)
if 'meta' in ARGS:
    # Layout only: the room's data without baking or exporting, so the placement checks run in seconds.
    import json
    from lib.core import META
    with open(ROOT + '/web/assets/world.json', 'w') as f:
        json.dump(META, f, indent=1)
    print('world.json written (layout only)')
    sys.exit(0)
if 'seats' in ARGS:
    from lib import seatfit
    from lib.core import META
    sys.exit(0 if seatfit.report(seatfit.measure(ROOT, META['interact'])) else 1)
if 'clear' in ARGS:
    from lib import clear
    sys.exit(0 if clear.check() else 1)
if 'sealed' in ARGS:
    from lib import sealed
    from zones.layout import W, D, H, WALL
    sys.exit(0 if sealed.report(sealed.leaks(W, D, H, WALL)) else 1)
if not ONLY or ONLY & {'lounge', 'lounge_soft', 'rug_lounge'}:
    # What an ordinary day has on the coffee table, for the shade it throws; its own light is build_feasts.py's.
    from feasts.bake import stand_by
    stand_by('everyday', 'shelf')
# The Persian wall pieces shade and light the rooms they hang in; their own light is baked by blender/build_persia.py.
from lib import wallpieces
wallpieces.hang()
BOX = next((tuple(float(v) for v in a[4:].split(',')) for a in ARGS if a.startswith('box=')), None)
CPU = next((int(a[4:]) for a in ARGS if a.startswith('cpu=')), 0)
if 'lamp' in ARGS:
    from lib import lamplight
    lamplight.bake_lamp(ROOT, EXPOSURE, ONLY, CPU)
    sys.exit(0)
if 'room' in ARGS:
    from lib import around
    from lib.core import META
    x, y, z = META['grand']['at']
    around.take(ROOT, 'grand', (x, y, z + 1.1), ('grand',), CPU)
    sys.exit(0)
if 'corner' in ARGS:
    from lib import around
    from lib.core import META
    around.take(ROOT, 'corner', META['shine']['from'], ('reading',), CPU)
    sys.exit(0)
if 'veneer' in ARGS:
    from zones import grand, reading, tankstand
    for piece in (grand, reading, tankstand):
        piece.veneer(ROOT)
    sys.exit(0)
if 'rugs' in ARGS:
    from lib import ruglight
    ruglight.bake(ROOT, ONLY, CPU)
    sys.exit(0)
bake.build_all(ROOT, draft='draft' in ARGS, exposure=EXPOSURE, reuse='reuse' in ARGS, only=ONLY, cpu=CPU, mid='mid' in ARGS, box=BOX)
