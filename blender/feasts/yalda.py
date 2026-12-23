"""Shab-e Yalda, the longest night: a korsi's quilt and a red termeh over the coffee table, and on it pomegranates whole
and split, a watermelon and its slices, ajil, persimmons and apples, sweets, tea, candles and a Divan of Hafez open for
the fal. x is toward the sofa, y north; the cloth's middle is 0."""
import math, random
from . import cloth, fruit, ware
from .kit import R90, THINGS, pile, place, settle, stand

AJIL = ['pistachio'] * 24 + ['almond'] * 18 + ['hazelnut'] * 15 + ['cashew'] * 15 + ['walnut'] * 9 + ['raisin'] * 14 + ['seed'] * 8 + ['fig'] * 6 + ['apricot'] * 6


def build():
    rnd = random.Random(21)
    design = cloth.design('termeh_yalda')
    cloth.quilt(design)
    sheet, top = cloth.termeh(design, 0.0075)
    cloth.finish(sheet, rnd)
    lift = lambda parts, x, y: place(parts, (x, y, top))

    # The footed bowl: pomegranates, persimmons and apples as they fell.
    x, y = -0.13, 0.0
    dish, inside = ware.bowl('fruit_bowl', r=0.130, h=0.062, foot=0.052, stem=0.030, times=9)
    fall = [(fruit.pomegranate('fruit', 0.043, 1), 0.052, 0.4, 0.17), (fruit.pomegranate('fruit', 0.040, 2), 0.055, 2.5, 0.17), (fruit.pomegranate('fruit', 0.041, 4), 0.052, 4.6, 0.17),
            (fruit.persimmon('fruit', 0.036, 1), 0.072, 1.45, 0.21), (fruit.apple('fruit', 0.036, 5), 0.070, 3.55, 0.21), (fruit.persimmon('fruit', 0.035, 2), 0.070, 5.6, 0.21), (fruit.pomegranate('fruit', 0.042, 7), 0.008, 1.0, 0.27)]
    for p, q, a, z in fall:
        place(p, (q * math.cos(a), q * math.sin(a), z), (rnd.uniform(-0.6, 0.6), rnd.uniform(-0.6, 0.6), rnd.uniform(0, 6)))
    settle([p for p, *_ in fall], dish, frames=200, slack=1.05, fence=(0.127, 0.10))
    lift(THINGS['fruit_bowl'] + THINGS['fruit'], x, y)

    # The whole watermelon, and one cut into slices on a platter.
    melon = fruit.watermelon('watermelon', 0.092)
    stand(melon, -0.170, -0.262, top, yaw=1.9)
    platter, floor = ware.plate('platter', 0.138, 0.015, flat=0.68, times=10, band=(0.80, 0.995))
    flat = []
    for k in range(7):
        s = fruit.slice_of('slices', 0.090, 45, 0.017, 0.020, seed=k, under=False)
        flat += place(s, (0, 0, floor + 0.0004), (0, 0, 2 * math.pi * k / 7))
    drop = []
    for k in range(3):
        s = fruit.slice_of('slices', 0.090, 45, 0.017, 0.020, seed=20 + k)
        a = 2 * math.pi * k / 3 + 0.25
        drop.append(place(s, (0.012 * math.cos(a), 0.012 * math.sin(a), floor + 0.030 + 0.024 * k), (0.0, -0.10, a)))
    settle(drop, platter + [o for o in flat if o['layer'] == 'items'], frames=160)
    lift(THINGS['platter'] + THINGS['slices'], 0.120, -0.380)

    # Split pomegranates, their seeds showing, some fallen on the cloth, and a bowl of loose seeds.
    stand(fruit.pomegranate_half('split_a', 0.043, 3), 0.085, -0.150, top, yaw=0.5, lean=(0.0, 0.42, 0.0))
    stand(fruit.pomegranate_half('split_b', 0.043, 9), -0.018, -0.196, top, yaw=2.6, lean=(0.0, 0.36, 0.0))
    seeds, s0 = ware.bowl('seed_bowl', r=0.056, h=0.032, foot=0.026, times=5)
    place(fruit.aril_heap('seeds', 0.0455, 0.016, rnd, 165), (0, 0, s0 + 0.0145))
    lift(THINGS['seed_bowl'] + THINGS['seeds'], 0.212, -0.172)

    # Ajil: heaped by falling into its bowl.
    x, y = -0.172, 0.262
    dish, inside = ware.bowl('ajil_bowl', r=0.086, h=0.044, foot=0.036, stem=0.012, times=7)
    kinds = AJIL[:]
    rnd.shuffle(kinds)
    heap = ware.filling('ajil', 0.066, inside + 0.012, 0.020, (0.10, 0.045, 0.02))
    settle(pile(kinds, 'ajil', rnd, 0.052, 0.085, fruit.nut), dish + [heap], frames=200, slack=1.08, fence=(0.081, 0.062))
    lift(THINGS['ajil_bowl'] + THINGS['ajil'], x, y)

    # The Divan of Hafez, open for the fal, toward the sofa.
    rest, lie = ware.book_rest('rest')
    book = ware.open_book('hafez', 'hafez')
    for o in book:
        o.data.transform(lie)
    place(rest + book, (0.142, 0.040, top), R90)

    # The tea tray: a rose teapot, two glasses and sugar.
    tray, floor = ware.tray('tray', 0.155, 0.105)
    place(ware.teapot('teapot'), (0.0, 0.044, floor + 0.0003), (0, 0, math.pi))
    for k, s in enumerate((-1, 1)):
        place(ware.estekan(f'tea_{k}'), (s * 0.052, -0.042, floor + 0.0003))
    sugar, lumps = ware.sugar_bowl('sugar', rnd, 0.029, 0.024)
    for i, p in enumerate(lumps):
        place(p, (0.011 * math.cos(i * 2.4), 0.011 * math.sin(i * 2.4), 0.030 + 0.011 * i), (rnd.uniform(0, 3), rnd.uniform(0, 3), rnd.uniform(0, 3)))
    settle(lumps, sugar, frames=160, fence=(0.0265, 0.025))
    place(THINGS['sugar'], (0.108, 0.015, floor + 0.0003))
    place(THINGS['tray'] + THINGS['teapot'] + THINGS['tea_0'] + THINGS['tea_1'] + THINGS['sugar'], (0.137, 0.332, top), R90)

    # Sweets: baklava round the plate, noghl in the middle.
    plate, floor = ware.plate('sweet_plate', 0.084, 0.013, flat=0.74, times=7)
    sweets = []
    for k in range(8):
        a = 2 * math.pi * k / 8
        sweets += place(ware.baklava('sweets', rnd), (0.043 * math.cos(a), 0.043 * math.sin(a), floor + 0.0003), (0, 0, a))
    drops = [place(ware.noghl('sweets', rnd), (0.011 * math.cos(i * 2.4) * (i % 3) / 2, 0.011 * math.sin(i * 2.4) * (i % 3) / 2, floor + 0.012 + 0.012 * i), (i, i * 2, 0)) for i in range(13)]
    settle(drops, plate + sweets, frames=120, slack=1.10)
    lift(THINGS['sweet_plate'] + THINGS['sweets'], -0.055, 0.437)

    # Light: two tall candles, two red glasses.
    flames = []
    for k, (x, y, h, tall) in enumerate(((-0.165, -0.462, 0.118, 0.135), (-0.226, 0.412, 0.104, 0.120))):
        stick, cup = ware.candlestick(f'candlestick_{k}', h)
        wax, tip = ware.candle(f'candlestick_{k}', 0.0110, tall, seed=k + 3)
        lift(stick + place(wax, (0, 0, cup)), x, y)
        flames.append((x + 0.0009, y + 0.0003, top + cup + tip, 1.0))
    for k, (x, y) in enumerate(((0.243, -0.493), (0.243, 0.493))):
        glass, tip = ware.votive(f'votive_{k}')
        lift(glass, x, y)
        flames.append((x + 0.0011, y, top + tip, 0.62))

    # Loose fruit, nuts and seeds between them.
    stand(fruit.pomegranate('loose_pomegranate', 0.041, 11), -0.040, -0.478, top, yaw=1.0, lean=(1.1, 0.2, 0))
    stand(fruit.persimmon('loose_persimmon', 0.036, 6), -0.020, 0.178, top, yaw=0.4)
    taken = [(-0.13, 0, 0.06), (-0.17, -0.262, 0.10), (0.12, -0.38, 0.14), (0.085, -0.15, 0.048), (-0.018, -0.196, 0.048), (0.212, -0.172, 0.032), (-0.172, 0.262, 0.045), (0.137, 0.332, 0.165),
             (-0.055, 0.437, 0.085), (-0.165, -0.462, 0.045), (-0.226, 0.412, 0.045), (0.243, -0.493, 0.034), (0.243, 0.493, 0.034), (-0.04, -0.478, 0.045), (-0.02, 0.178, 0.04), (0.142, 0.04, 0.155)]

    def scatter(name, n, near, spread, size, make):
        k = tries = 0
        while k < n and tries < 4000:
            tries += 1
            px, py = near[0] + rnd.gauss(0, spread), near[1] + rnd.gauss(0, spread)
            if abs(px) > 0.27 or abs(py) > 0.52 or any(math.hypot(px - a, py - b) < q + size for a, b, q in taken):
                continue
            taken.append((px, py, size))
            stand(make(name), px, py, top, yaw=rnd.uniform(0, 6))
            k += 1
        if k < n:
            raise RuntimeError(f'no room for {n} {name}')
    scatter('spilled', 13, (0.035, -0.185), 0.045, 0.006, lambda n: fruit.aril(n, rnd, (0, 0, 0), (rnd.choice((-1, 1)), rnd.uniform(-1, 1), 0.1)))
    scatter('walnuts', 3, (-0.24, 0.17), 0.04, 0.020, lambda n: fruit.whole_walnut(n, rnd.randint(0, 9)))
    scatter('strays', 7, (-0.10, 0.20), 0.05, 0.013, lambda n: fruit.nut(n, rnd.choice(('almond', 'pistachio', 'hazelnut')), rnd))
    return {'cloth': 'termeh_yalda', 'flames': flames, 'eye': (0.02, 0.0, 0.32)}
