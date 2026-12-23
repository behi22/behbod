"""An ordinary day, tea for two: a green and gold termeh, the brass tea tray, an enamel vase of Shiraz narcissus, Hafez
and Khayyam with reading glasses. What lies on the low shelf is a set of its own (shelf.py). x is toward the sofa, y north."""
import math, random
from . import cloth, home, ware
from .kit import THINGS, place, settle, stand


def build():
    rnd = random.Random(5)
    sheet, top = cloth.termeh(cloth.design('termeh_day'), 0.0, quilted=False, half=(0.40, 0.67), share=1.0)
    cloth.finish(sheet, rnd)

    tray, floor = ware.tray('tray', 0.155, 0.105)
    place(ware.teapot('teapot'), (0.0, 0.044, floor + 0.0003), (0, 0, math.pi))
    for k, s in enumerate((-1, 1)):
        place(ware.estekan(f'tea_{k}'), (s * 0.052, -0.042, floor + 0.0003))
    sugar, lumps = ware.sugar_bowl('sugar', rnd, 0.029, 0.024)
    for i, p in enumerate(lumps):
        place(p, (0.011 * math.cos(i * 2.4), 0.011 * math.sin(i * 2.4), 0.030 + 0.011 * i), (rnd.uniform(0, 3), rnd.uniform(0, 3), rnd.uniform(0, 3)))
    settle(lumps, sugar, frames=160, fence=(0.0265, 0.025))
    place(THINGS['sugar'], (0.108, 0.015, floor + 0.0003))
    place(THINGS['tray'] + THINGS['teapot'] + THINGS['tea_0'] + THINGS['tea_1'] + THINGS['sugar'], (0.100, 0.255, top), (0, 0, math.pi / 2 + 0.09))

    # Narcissus, at the sun's edge on the far side, so the cloth's middle shows.
    pot, mouth, r = home.vase('vase')
    place(pot + home.narcissus('narcissus', rnd, mouth, r), (-0.082, -0.036, top))

    # Khayyam on Hafez, put down where someone sat, the glasses below the title.
    stand(home.book('hafez', 'book_hafez', 0.150, 0.215, 0.030), 0.098, -0.325, top, yaw=math.pi / 2 + 0.11)
    stand(home.book('khayyam', 'book_khayyam', 0.125, 0.180, 0.021), 0.104, -0.321, top + 0.0303, yaw=math.pi / 2 - 0.07)
    stand(home.spectacles('glasses'), 0.142, -0.315, top + 0.0303 + 0.0212, yaw=math.pi / 2 + 0.22)

    # Fine painting and chasing get more of the picture than plain china does.
    for name, detail in (('vase', 2.4), ('teapot', 1.8), ('tray', 1.8)):
        for o in THINGS[name]:
            o['detail'] = detail
    return {'cloth': 'termeh_day', 'flames': [], 'eye': (0.02, 0.0, 0.32), 'beside': ('shelf',)}
