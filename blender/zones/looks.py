"""Looks that wait for his pick, chosen after `--` when the house is built; without a word all of it is as it was.

rail=glass|bars|girih   the mezzanine's railing and the stairs' (zones/rails.py), with the stairs' new stringers
case=open               the trophy shelf as an open case (zones/mezz.py)
doors=oak               the wardrobe's doors framed, in oak, baked with the room (zones/mezz.py)
"""
import sys


def _pick(key, names):
    said = next((a[len(key) + 1:] for a in sys.argv if a.startswith(key + '=')), 'today')
    if said not in ('today', *names):
        raise SystemExit(f'{key}={said}: it is one of today, {", ".join(names)}')
    return said


RAIL = _pick('rail', ('glass', 'bars', 'girih'))
CASE = _pick('case', ('open',))
DOORS = _pick('doors', ('oak',))
