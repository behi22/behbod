"""Where the two Persian wall pieces hang and the lights made for them, in the house's metres (x east, y north, z up)."""
import math
from lib.glbtrim import noted

GUESTS = 'wall pieces'                                    # by this name the shell's model says that its light holds the two

SUN = dict(at=(7.06, 4.80), off=0.022, r=1.247)          # the tile sun on the west wall: its middle (y, z), its back off the wall, its rim
PAINTING = (5.1, 0.0, 4.55)                               # the painting's middle on the mezzanine's wall
FRAME = dict(half=(0.533, 0.5704), deep=0.0605)
SPOT_WHITE, LAMP_WARM = (0.81, 0.80, 1.0), (1.0, 0.72, 0.44)
BEAM = dict(y=6.5, under=6.18, ends=(1.93, 2.87))         # the track that holds the two spots, along the beam's underside
PIVOT = 0.088                                             # a spot turns about a point this far under the beam
LENS = 0.050                                              # and its lens is this far ahead of it


def spot(x, aim, half, power):
    p, to = (x, BEAM['y'], BEAM['under'] - PIVOT), (0.07, SUN['at'][0] + aim[0], SUN['at'][1] + aim[1])
    l = math.dist(p, to)
    axis = tuple((b - a) / l for a, b in zip(p, to))
    return dict(pivot=p, axis=axis, at=tuple(a + (LENS + 0.004) * d for a, d in zip(p, axis)), half=half, power=power)


# One low and narrow, one over the whole sun: together they light it evenly, and hardly the wall beside it.
SPOTS = [spot(2.15, (0.0, -0.70), 26, 1.0), spot(2.65, (0.04, 0.11), 36, 1.25)]
# A strip of warm light behind the sun: a ring of this radius in the middle of the gap, looking outward along the wall, so
# it runs out softly and is never seen itself. How far off the wall and how wide.
HALO = dict(r=1.150, off=0.011, wide=0.010)
# The picture light's strip, from the painting's middle: to the viewer's right, up, off the wall; its size; how far it leans
# toward the wall and how wide its shade lets it shine, in degrees: over all of the frame, and in a soft pool on the wall round its top.
LAMP = dict(at=(0.0, 0.63835, 0.19), size=(0.424, 0.017), lean=24, spread=150)
# Watts, found with blender/build_persia.py so the pieces are as bright as in the picks he chose from.
SPOT_POWER, HALO_POWER, LAMP_POWER = 50.0, 38.0, 11.9


def held(root):
    """Whether the house's walls, as they are baked now, hold the pieces' shade and their lamps' light already."""
    return GUESTS in (noted(f'{root}/web/assets/zones/shell.glb', 'holds') or [])
