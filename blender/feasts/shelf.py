"""The coffee table's low shelf, the same whatever is laid above it: a rolled backgammon cloth and two books. x is toward
the sofa, y north."""
import math, random
from . import home
from .kit import stand

TOP = -0.260                          # the shelf's top, under the table's own


def build():
    stand(home.rolled_nard('nard', random.Random(5)), 0.080, 0.175, TOP, yaw=-math.pi / 2 - 0.05)
    stand(home.book('saadi', 'book_saadi', 0.150, 0.215, 0.030), 0.075, -0.225, TOP, yaw=math.pi / 2 + 0.05)
    stand(home.book('masnavi', 'book_masnavi', 0.135, 0.195, 0.024), 0.080, -0.215, TOP + 0.0303, yaw=math.pi / 2 - 0.13)
    return {'cloth': None, 'flames': [], 'low': -0.34, 'beside': ('everyday',)}
