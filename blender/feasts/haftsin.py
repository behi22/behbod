"""The haft-sin, Nowruz's table: seven things whose names begin with the letter sin, and a mirror between two candles,
painted eggs, goldfish, coins, a hyacinth, sweets and the Shahnameh open at the first Nowruz, on a turquoise termeh.
x is toward the sofa, y north; the cloth's middle is 0."""
import math, random
from . import cloth, fruit, spring, ware
from .kit import R90, THINGS, pile, place, settle, stand

TURN, TURN6 = 2 * math.pi / 5, 2 * math.pi / 6


def build():
    rnd = random.Random(13)
    sheet, top = cloth.termeh(cloth.design('termeh_nowruz'), 0.0012, quilted=False)
    cloth.finish(sheet, rnd)
    lift = lambda names, x, y, yaw=0.0: place([o for n in names for o in THINGS[n]], (x, y, top), (0, 0, yaw))
    flames = []

    # The mirror between its two candles, at the head of the table.
    spring.mirror('mirror')
    lift(['mirror'], 0.0, 0.445)
    for o in THINGS['mirror']:
        o['near'] = True
    for k, x in enumerate((-0.185, 0.185)):
        stick, cup = ware.candlestick(f'candlestick_{k}', 0.112)
        wax, tip = ware.candle(f'candlestick_{k}', 0.0110, 0.125, seed=k + 8)
        place(stick + place(wax, (0, 0, cup)), (x, 0.440, top))
        flames.append((x + 0.0009, 0.4403, top + cup + tip, 1.0))

    # Sabzeh: sprouts in an enamel dish, a green ribbon round them.
    dish, inside = ware.plate('sabzeh_dish', 0.092, 0.020, flat=0.80, times=9, deep=True)
    place(spring.sabzeh('sabzeh', rnd), (0, 0, inside + 0.0006))
    lift(['sabzeh_dish', 'sabzeh'], -0.150, 0.140, -0.5)

    # Four small bowls: samanu, senjed, somaq and sir.
    r, h, foot = 0.056, 0.034, 0.028
    _, z = ware.bowl('samanu_bowl', r=r, h=h, foot=foot, times=5)
    spring.samanu('samanu', 0.0490, z + 0.0175)
    lift(['samanu_bowl', 'samanu'], -0.040, 0.000)
    dish, z = ware.bowl('senjed_bowl', r=r, h=h, foot=foot, times=5)
    heap = ware.filling('senjed', 0.046, z + 0.010, 0.013, (0.16, 0.06, 0.02))
    settle(pile(['senjed'] * 46, 'senjed', rnd, 0.032, 0.062, lambda n, _, q: spring.senjed(n, q)), dish + [heap], frames=200, slack=1.08, fence=(0.052, 0.042))
    lift(['senjed_bowl', 'senjed'], -0.175, -0.050)
    _, z = ware.bowl('somaq_bowl', r=r, h=h, foot=foot, times=5)
    spring.sumac('somaq', 0.0480, z + 0.0165)
    lift(['somaq_bowl', 'somaq'], -0.050, -0.142)
    dish, z = ware.bowl('sir_bowl', r=0.062, h=0.030, foot=0.030, times=5)
    heads = [place(spring.garlic('sir', k), (0.027 * math.cos(2.1 * k), 0.027 * math.sin(2.1 * k), z + 0.004 + (0.052 if k == 3 else 0)), (0.25 * math.sin(k), 0.25 * math.cos(k), k)) for k in range(3)]
    heads.append(place(spring.garlic('sir', 5), (0.002, 0.004, z + 0.050), (0.5, 0.2, 1.0)))
    settle(heads, dish, frames=160, fence=(0.058, 0.040))
    lift(['sir_bowl', 'sir'], -0.190, -0.190)

    # Sib: red apples in a footed bowl.
    dish, z = ware.bowl('sib_bowl', r=0.104, h=0.050, foot=0.042, stem=0.018, times=8)
    fall = [place(fruit.apple('sib', 0.035, 30 + k, leaf=k % 2 == 0), (0.044 * math.cos(1.5708 * k), 0.044 * math.sin(1.5708 * k), 0.125), (rnd.uniform(-0.4, 0.4), rnd.uniform(-0.4, 0.4), k)) for k in range(4)]
    fall.append(place(fruit.apple('sib', 0.036, 41), (0.004, 0.002, 0.200), (0.2, 0.1, 0.5)))
    settle(fall, dish, frames=170, fence=(0.100, 0.070))
    lift(['sib_bowl', 'sib'], -0.110, -0.345)

    # Serkeh: vinegar in its decanter.
    spring.decanter('serkeh')
    lift(['serkeh'], 0.228, 0.078)

    # The goldfish: the bowl here, the fish by themselves so that they can swim.
    _, middle, reach = spring.fishbowl('fishbowl', rnd)
    x, y = 0.062, 0.252
    lift(['fishbowl'], x, y)
    place(spring.goldfish('fish'), (x, y, top + middle))

    # The hyacinth in its pot.
    _, z = ware.bowl('pot', r=0.047, h=0.062, foot=0.032, times=5)
    place(spring.hyacinth('hyacinth', rnd), (0, 0, z + 0.040))
    ware.filling('hyacinth', 0.0400, z + 0.036, 0.006, (0.030, 0.017, 0.009))
    lift(['pot', 'hyacinth'], -0.200, 0.318)

    # Painted eggs in a dish.
    dish, z = ware.plate('egg_dish', 0.084, 0.020, flat=0.60, times=7)
    kinds = ['red', 'blue', 'green', 'rose', 'gold', 'violet']
    eggs = [place(spring.egg('eggs', k), (0.036 * math.cos(TURN * i), 0.036 * math.sin(TURN * i), z + 0.032), (math.pi / 2 + 0.1, 0.0, TURN * i + 0.4)) for i, k in enumerate(kinds[:5])]
    eggs.append(place(spring.egg('eggs', kinds[5]), (0.001, 0.002, z + 0.075), (math.pi / 2, 0.3, 0.9)))
    settle(eggs, dish, frames=190, slack=1.06, fence=(0.074, 0.026))
    lift(['egg_dish', 'eggs'], 0.112, -0.365)

    # Sekkeh: gold coins in a dish and by it.
    dish, z = ware.plate('coin_dish', 0.047, 0.012, flat=0.62, times=5)
    settle([place(spring.coin('coins', rnd), (0.013 * math.cos(2.4 * i), 0.013 * math.sin(2.4 * i), z + 0.006 + 0.0075 * i), (rnd.uniform(-0.3, 0.3), rnd.uniform(-0.3, 0.3), i)) for i in range(15)], dish, frames=170, slack=1.05, fence=(0.044, 0.014))
    lift(['coin_dish', 'coins'], 0.105, 0.100)
    for i, (x, y) in enumerate(((0.046, 0.078), (0.158, 0.062), (0.150, 0.150))):
        stand(spring.coin(f'loose_coin_{i}', rnd), x, y, top, yaw=i)

    # Sweets: chickpea clovers and noghl.
    dish, z = ware.plate('sweet_plate', 0.064, 0.012, flat=0.72, times=6)
    for k in range(6):
        place(spring.nokhodchi('sweets', rnd), (0.031 * math.cos(TURN6 * k), 0.031 * math.sin(TURN6 * k), z + 0.0003), (0, 0, k))
    base = list(THINGS['sweets'])
    settle([place(ware.noghl('sweets', rnd), (0.008 * math.cos(2.4 * i), 0.008 * math.sin(2.4 * i), z + 0.012 + 0.011 * i), (i, 2 * i, 0)) for i in range(9)], dish + base, frames=150, slack=1.06, fence=(0.060, 0.03))
    lift(['sweet_plate', 'sweets'], 0.216, 0.255)

    # The Shahnameh, open at Jamshid's throne and the first Nowruz, toward the sofa.
    rest, lie = ware.book_rest('rest')
    book = ware.open_book('shahnameh', 'shahnameh', cover=(0.012, 0.055, 0.075), ribbon='#c58f2e')
    for o in book:
        o.data.transform(lie)
    place(rest + book, (0.146, -0.122, top), R90)

    # Two small lights in turquoise glass at the foot of the table.
    for k, x in enumerate((-0.243, 0.243)):
        glass, tip = ware.votive(f'votive_{k}', tint=(0.010, 0.22, 0.27))
        place(glass, (x, -0.493, top))
        flames.append((x + 0.0011, -0.493, top + tip, 0.62))
    # The mirror takes its picture of the room from just in front of itself.
    return {'cloth': 'termeh_nowruz', 'flames': flames, 'eye': (0.0, 0.40, 0.16), 'room': 2048, 'live': {'fish': [0.062, 0.252, round(top + middle, 4), round(reach, 4)]}}

