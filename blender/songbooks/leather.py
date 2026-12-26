"""A. Tooled leather: goatskin over raised bands, tooled blind and in silver, a small painting of the song let into the board."""
import math
import sys
from pathlib import Path
import cv2
import numpy as np
from book import DOTS, FRONT, spine_size
from ornament import along, arch, around, filigree, flower, leaf, rect, rim, star, vine
from paint import bend, bloom, blur, clamp, filled, grade, grid, hexc, light, line, load, oil, oval, smooth, TAU
from stuff import blind, bound_with, leather, letters, SAID, tooled, word

W, H_ = FRONT; CX = W // 2
SONGS = {
    'golden-dreams': dict(skin='#14264f', label='#6d1f33', band=['#7c2238', '#e2e6f0'], ribbon='#8e2742', face='Cormorant Garamond:wght@500', title='Golden Dreams', back=['Golden', 'Dreams']),
    'clair-de-lune': dict(skin='#23262d', label='#26456b', band=['#2f5480', '#e2e8f0'], ribbon='#3f6796', face='Italiana', title='Clair de Lune', back=['Clair', 'de Lune']),
    'daylight': dict(skin='#9a5f34', label='#2f4a4e', band=['#ece4da', '#35595e'], ribbon='#3b6a70', face='Cormorant Garamond:wght@500', title='On the Nature\nof Daylight', back=['Nature of', 'Daylight']),
    'mind': dict(skin='#5a1a1f', label='#1b1d22', band=['#c9a3a0', '#3a1417'], ribbon='#b9c4c2', face='IM Fell Double Pica SC', title='Where Is My Mind', back=['Where Is', 'My Mind']),
    'hotline': dict(skin='#3d1f47', label='#8b2050', band=['#ff8fb8', '#3a1a44'], ribbon='#ff8fb8', face='Poiret One', title='Hotline Bling', back=['Hotline', 'Bling']),
}
PLAINS = {'plain': ('#1f4034', '#e7ecea', '#3f6b58')}


def picture(name, plates):
    """The scene, lit a little more like a painter would, then painted."""
    from tooling import lit, UNDER
    a = load(plates / f'{name}.png')[..., :3]; h, w = a.shape[:2]; x, y = grid(w, h); u, v = x / w, y / h
    if name == 'clair': a = grade(bloom(a, 0.7, (5, 16, 50), (0.4, 0.35, 0.3)), 1.12, 1.18, 0.36); light(a, '#a8d4e8', 0.16 * np.exp(-((u - 0.66) ** 2 + (v - 0.2) ** 2) / 0.05))
    if name == 'golden': a = grade(bloom(a, 0.62, (5, 18, 60), (0.5, 0.4, 0.35)), 1.2, 1.14, 0.4)
    if name == 'daylight':
        sx, sy = 0.585, 0.372; g = a @ np.float32([0.3, 0.59, 0.11]); sky = smooth(0.42, 0.72, g) * smooth(0.62, 0.5, v); acc = np.zeros_like(g); q = np.sqrt((u - sx) ** 2 + ((v - sy) * h / w) ** 2); src = sky * np.exp(-q / 0.16) + 0.4 * np.exp(-(q / 0.03) ** 2)
        for i in range(60): s = 1 + i * 0.05; acc += cv2.warpAffine(src, np.float32([[1 / s, 0, sx * w * (1 - 1 / s)], [0, 1 / s, sy * h * (1 - 1 / s)]]), (w, h), flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP) * (1 - i / 60) ** 1.3
        a = grade(a, 1.28, 1.2, 0.46); light(a, '#ffe9c9', clamp(acc / 60 * 2.6) * 0.95); light(a, '#fff3df', 0.9 * np.exp(-q / 0.055) + 0.42 * np.exp(-q / 0.24)); a = grade(a, 1.12, 1.1, 0.5)
    if name == 'mind': a = grade(a, 1.15, 1.2, 0.42); q = ((u - 0.5) / 0.62) ** 2 + ((v - 0.52) / 0.62) ** 2; a *= (1 - 0.72 * smooth(0.35, 1.5, q))[..., None]; back = (1 - smooth(0.0, 0.06, np.abs(a - a[4:5]).sum(-1))); a = a * np.float32([1.05, 0.98, 0.86]); light(a, '#c9b98a', 0.10 * np.exp(-((u - 0.62) ** 2 + (v - 0.33) ** 2) / 0.03))
    if name == 'hotline': a = grade(bloom(a, 0.66, (5, 18, 60), (0.45, 0.4, 0.35)), 1.15, 1.16, 0.4)
    if name in UNDER: a = lit(name, a, u, v)
    k = 1180 / w; a = cv2.resize(a, None, fx=k, fy=k, interpolation=cv2.INTER_CUBIC); g = blur(a @ np.float32([0.3, 0.59, 0.11]), 1.2); d = blur(np.abs(cv2.Laplacian(g, cv2.CV_32F, ksize=5)), 9); d = clamp(d / np.percentile(d, 94)) ** 0.6
    return oil(a, (34, 18, 10, 6, 3.6, 2.3), 7, d, 6.5, {'clair': '#1b2a3c', 'golden': '#1a1c3c', 'daylight': '#8a6a4c', 'mind': '#2c2a20', 'hotline': '#2a1030', **UNDER}[name])


def set_in(c, P, art, wide=0.034):
    """A painting let into the board: a bevel down to it, silver at its lip, varnish over the paint."""
    can, hgt = art; x0, y0 = np.floor(P.min(0)).astype(int); x1, y1 = np.ceil(P.max(0)).astype(int); w, h = x1 - x0, y1 - y0; k = max(w / can.shape[1], h / can.shape[0]) * 1.01; can = cv2.resize(can, None, fx=k, fy=k, interpolation=cv2.INTER_AREA if k < 1 else cv2.INTER_CUBIC); hgt = cv2.resize(hgt, (can.shape[1], can.shape[0])); ox, oy = (can.shape[1] - w) // 2, (can.shape[0] - h) // 2
    c.window = around(P, wide * DOTS + 16); m = c.mask([P]); pad = np.zeros_like(c.rgb); ph = np.zeros_like(c.up); pad[y0:y1, x0:x1] = can[oy:oy + h, ox:ox + w]; ph[y0:y1, x0:x1] = hgt[oy:oy + h, ox:ox + w]
    B_ = wide * DOTS; wall = c.mask([around(P, B_)]); d = cv2.distanceTransform((m < 0.5).astype(np.uint8), cv2.DIST_L2, 5); slope = smooth(B_, 0, d) * (1 - m) + m; c.up = c.up * (1 - 0.7 * slope) - 0.0115 * slope; tooled(c, c.mask([rim(around(P, B_ + 9), 7)]), 3, 0.08); tooled(c, c.mask([rim(around(P, 6), 9)]), 4, 0.05); c.rgb *= (1 - 0.42 * slope * (1 - m) * (1 - c.foil))[..., None]
    k = m[..., None]; shade = 0.55 + 0.45 * smooth(0, 26, cv2.distanceTransform((m > 0.5).astype(np.uint8), cv2.DIST_L2, 5)); c.rgb = c.rgb * (1 - k) + pad * shade[..., None] * k; c.up = c.up + (-0.0115 + ph * 0.00115 - c.up) * m; c.rough = c.rough * (1 - m) + (0.36 - 0.08 * ph) * m; c.metal *= 1 - m; c.coat = c.coat * (1 - m) + 0.42 * m; c.foil *= 1 - m


def fillets(c, *insets):
    return [rim(rect(d, d, W - d, H_ - d), w) for d, w in insets]


def corners(fn):
    """A corner's ornament drawn for the upper left, turned into all four."""
    out = []
    for fx, fy in ((0, 0), (1, 0), (0, 1), (1, 1)): out += [np.stack([W - s[:, 0] if fx else s[:, 0], H_ - s[:, 1] if fy else s[:, 1]], 1) for s in (np.asarray(q, np.float32) for q in fn)]
    return out


def mirror(fn): return list(fn) + [np.asarray(s, np.float32) * [-1, 1] + [W, 0] for s in fn]


def golden(c, L, art):
    P = arch(CX, 1600, 430, 1190); band = arch(CX, 1690, 540, 1420)
    blind(c, c.mask(fillets(c, (58, 12), (84, 5))), 0.003); tooled(c, c.mask(fillets(c, (106, 6))), 1)
    # The field round the arch full of scrolls, the way the old binders filled it, and the name in its own letters at the foot.
    out = around(band, 0); free = c.mask([rect(166, 166, W - 166, 1690)]) * (1 - c.mask([out])); S, F = filigree(free, 112, 15, CX, 6, 3); S += [q for x, y, r in F for q in flower(x, y, r * 1.12, 6 if r > 24 else 5, x * 0.01)]
    tooled(c, c.mask(mirror(S)), 2, 0.12); X, _ = along(rect(134, 134, W - 134, H_ - 134), 46); tooled(c, c.mask([star(x, y, 9.5, 4, 0.36) for x, y in X]), 5); tooled(c, c.mask([rim(around(band, -16), 7)]), 6); set_in(c, P, art)
    tooled(c, word(W, H_, L['golden-dreams-native'], CX, 1846, wide=780, tall=236), 7, 0.05, 0.0028); tooled(c, word(W, H_, L['golden-dreams-title'], CX, 1994, wide=560), 7, 0.05, 0.0024); tooled(c, word(W, H_, L['golden-dreams-by'], CX, 2072, wide=790), 8, 0.03, 0.002)


def clair(c, L, art):
    P = around(rect(CX - 470, 300, CX + 470, 1560, 0), 0); t = np.linspace(-math.pi, 0, 60); P = np.concatenate([np.stack([CX + 470 * np.cos(t), 770 + 470 * np.sin(t)], 1), rect(CX - 470, 770, CX + 470, 1560)[2:4]]).astype(np.float32)
    # Water: long blind lines that rise and part round the picture; stars over it.
    x = np.linspace(110, W - 110, 220); wav = []
    for i in range(23): y0 = 1640 + i * 24; wav.append(line(np.stack([x, y0 + 13 * np.sin(x / (118 - i * 1.4) + i * 0.9) * (1 + i * 0.03)], 1), 6, 6))
    calm = c.mask([rect(250, 1722, W - 250, 2006, 60)]); blind(c, c.mask(wav) * (1 - blur(calm, 14)), 0.0026, 0.55); r = np.random.default_rng(12); D = []
    for i in range(150):
        px, py = 120 + r.random() * (W - 240), 120 + r.random() ** 1.3 * 900; q = math.hypot(px - CX, py - 770)
        if q > 590 or py > 780 and abs(px - CX) > 560: D.append(star(px, py, 5 + r.random() ** 3 * 19, 4, 0.22) if r.random() < 0.55 else oval(px, py, 2.6 + r.random() * 2.4, n=14))
    tooled(c, c.mask(D), 2, 0.05); G = []
    for y, k in ((1700, 0.9), (2030, 0.7), (2076, 0.5), (2122, 0.36)): G += [line(np.stack([s, y + 5 * np.sin(s / 60 + y)], 1), 1, 1, 6.5) for a in (-1, 1) for s in [np.linspace(CX + a * 40, CX + a * 620 * k, 60)]]
    tooled(c, c.mask(G + fillets(c, (66, 7), (86, 3))), 3); set_in(c, P, art); tooled(c, word(W, H_, L['clair-de-lune-title'], CX, 1806, wide=960), 7, 0.04, 0.0026); tooled(c, word(W, H_, L['clair-de-lune-by'], CX, 1946, wide=540), 8, 0.03, 0.002)


def daylight(c, L, art):
    P = rect(CX - 452, 330, CX + 452, 1500); o = np.float32([CX + 70, 760]); rays = []
    # Light tooled blind right across the board, out of the sun in the picture.
    for i in range(64): a = (i + 0.5) / 64 * TAU; u = np.float32([math.cos(a), math.sin(a)]); rays.append(line(np.stack([o + u * 560, o + u * (1180 if i % 2 else 1900)]), 5, 26 if i % 2 == 0 else 12))
    inner = c.mask([rect(112, 112, W - 112, H_ - 112)]); calm = c.mask([rect(270, 1660, W - 270, 2050, 90)]); blind(c, c.mask(rays) * inner * (1 - blur(calm, 24)), 0.0028, 0.34); tooled(c, c.mask(fillets(c, (70, 9), (98, 4))), 1)
    # A laurel branch lying on its side, one each way from his name.
    S = []
    for s in (-1, 1):
        stem = bend([(CX + s * 262, 2000), (CX + s * 390, 1984), (CX + s * 520, 1996)]); S.append(line(stem, 5.5, 2.5)); n = len(stem)
        for j in range(7): i = int(n * (0.13 + 0.125 * j)); q, d = stem[i], stem[min(i + 3, n - 1)] - stem[max(i - 3, 0)]; a = math.atan2(d[1], d[0]); S += [leaf(q[0], q[1], 45 - 2.6 * j, a + w * (0.74 - 0.03 * j), 0.30, 0.12, w) for w in (-1, 1)]
        d = stem[-1] - stem[-4]; S.append(leaf(stem[-1][0], stem[-1][1], 32, math.atan2(d[1], d[0]), 0.30, 0.0))
    set_in(c, P, art); tooled(c, c.mask(S), 2, 0.1); T_ = word(W, H_, L['daylight-title'], CX, 1732, wide=800); tooled(c, T_, 7, 0.05, 0.0026); tooled(c, word(W, H_, L['daylight-by'], CX, 1986, wide=430), 8, 0.03, 0.002)


def mind(c, L, art):
    P = oval(CX, 960, 470, 610, n=160); x, y = grid(W, H_); s = 92; sc = []
    # Fish scales all over, then the frame of an old family portrait.
    for j in range(-1, int(H_ / (s * 0.5)) + 2):
        for i in range(-1, W // s + 2): px, py = (i + 0.5 * (j % 2)) * s, j * s * 0.5; t = np.linspace(0.02, math.pi - 0.02, 20); a = np.stack([px + np.cos(t) * s / 2, py + np.sin(t) * s / 2], 1); sc.append(line(a, 4.5, 4.5))
    inside = c.mask([rect(150, 150, W - 150, H_ - 150)]) * (1 - c.mask([oval(CX, 960, 590, 730, n=160)])) * (1 - blur(c.mask([rect(210, 1722, W - 210, 2050, 40)]), 3)); blind(c, c.mask(sc) * inside, 0.0026, 0.5); dots = [oval((i + 0.5 * (j % 2)) * s, j * s * 0.5 + s * 0.27, 5.5, n=14) for j in range(-1, int(H_ / (s * 0.5)) + 2) for i in range(-1, W // s + 2)]; tooled(c, c.mask(dots) * inside, 2, 0.1)
    tooled(c, c.mask(fillets(c, (64, 10), (88, 4), (138, 4))), 1); X, A = along(rect(113, 113, W - 113, H_ - 113), 40); tooled(c, c.mask([leaf(p[0] - math.cos(a) * 15, p[1] - math.sin(a) * 15, 32, a, 0.42, 0.2) for p, a in zip(X, A)]), 3, 0.1)
    F = [rim(oval(CX, 960, 580, 720, n=160), 8)]; X, A = along(oval(CX, 960, 548, 688, n=300), 58); 
    for p, a in zip(X, A): F += [leaf(p[0], p[1], 50, a + w * 0.45, 0.36, 0.3, w) for w in (-1, 1)] + [oval(p[0], p[1], 7, n=14)]
    c.up += 0.004 * blur(c.mask([oval(CX, 960, 590, 730, n=160)]) - c.mask([oval(CX, 960, 512, 652, n=160)]), 9); tooled(c, c.mask(F), 4, 0.08); set_in(c, P, art, 0.022)
    tooled(c, c.mask([rim(rect(210, 1722, W - 210, 2050, 40), 6), rim(rect(224, 1736, W - 224, 2036, 30), 3)]), 5); tooled(c, word(W, H_, L['mind-title'], CX, 1846, wide=980), 7, 0.05, 0.0028); tooled(c, word(W, H_, L['mind-by'], CX, 1966, wide=450), 8, 0.03, 0.002)


def hotline(c, L, art):
    P = rect(CX - 455, 372, CX + 455, 1512, 120, 16); F = []
    # The lines and fans of a hotel of the thirties, and a bell that rings in the corners.
    for k in range(7): d = 62 + k * 21; F.append(rim(rect(d, d, W - d, H_ - d, 34 + k * 3), 8 if k in (0, 6) else 3.5))
    cut = np.ones((H_, W), np.float32); fan = []
    for cx, cy, a0 in ((62, 62, 0), (W - 62, 62, 1), (W - 62, H_ - 62, 2), (62, H_ - 62, 3)):
        m, (x0, y0, x1, y1) = filled(W, H_, oval(cx, cy, 330), 1, 3); cut[y0:y1, x0:x1] *= 1 - m; b = a0 * math.pi / 2
        for i in range(12): a = b + (i + 0.5) / 12 * math.pi / 2; u = np.float32([math.cos(a), math.sin(a)]); fan.append(line(np.stack([np.float32([cx, cy]) + u * 118, np.float32([cx, cy]) + u * 262]), 3, 16))
        for r, w in ((318, 8), (296, 3.5), (104, 6)): t = np.linspace(b, b + math.pi / 2, 50); fan.append(line(np.stack([cx + np.cos(t) * r, cy + np.sin(t) * r], 1), w, w))
        fan += [oval(cx + math.cos(b + math.pi / 4) * 50, cy + math.sin(b + math.pi / 4) * 50, 24)]
    tooled(c, c.mask(F) * cut, 1, 0.08); tooled(c, c.mask(fan), 2, 0.08); w = []
    for s in (-1, 1):
        for i in range(6): t = np.linspace(-0.72, 0.72, 30) + (math.pi if s < 0 else 0); R = 560 + i * 34; q = np.stack([CX + np.cos(t) * R, 942 + np.sin(t) * R * 1.16], 1); w.append(line(q, 2, 2, 13 - i * 1.4))
    lim = c.mask([rect(200, 420, W - 200, 1460)]); blind(c, c.mask(w) * lim, 0.003, 0.55); set_in(c, P, art, 0.026); tooled(c, word(W, H_, L['hotline-title'], CX, 1730, wide=900), 7, 0.03, 0.003); tooled(c, word(W, H_, L['hotline-by'], CX, 1868, wide=850), 8, 0.03, 0.002)


def spine(k, L, song, plain=False):
    w, h = spine_size('leather'); sx = round(w * 0.605); c = leather(w, h, k['skin'], 40 + len(song)); x, y = grid(w, h); bands = [0.135, 0.29, 0.445, 0.72, 0.875]; mid = smooth(0.06, 0.2, x / w) * smooth(0.94, 0.8, x / w)
    for b in bands: u = np.abs(y / h - b) * h; c.up += 0.0165 * np.clip(1 - (u / 36) ** 2.6, 0, 1) * mid; c.rgb *= (1 + 0.16 * np.exp(-(u / 12) ** 2) * mid)[..., None]; c.rgb *= (1 - 0.45 * np.exp(-((u - 43) / 8) ** 2))[..., None]
    rows = [r for b in bands for r in (b * h - 62, b * h + 62)] + [54, h - 54]; tooled(c, c.mask([rect(26, r - 3, w - 26, r + 3) for r in rows]), 3, 0.15); blind(c, c.mask([rect(26, r - 4, w - 26, r + 4) for b in bands for r in (b * h - 76, b * h + 76)]), 0.002)
    S = []
    for a, b in ((0.0, bands[0]), (bands[1], bands[2]), (bands[2], bands[3]), (bands[4], 1.0)):
        cy = (a + b) / 2 * h; 
        if (a, b) == (bands[2], bands[3]):
            for s in (-1, 1): S += vine(bend([(sx, cy + s * 210), (sx + 52, cy + s * 150), (sx - 46, cy + s * 86), (sx, cy + s * 30)]), 5, 4, 44, 48, 1, 0.1, 0.95)
        S += flower(sx, cy, 48, 8) + [leaf(sx + math.cos(t) * 54, cy + math.sin(t) * 54, 42, t, 0.4, 0) for t in np.arange(4) * math.pi / 2 + math.pi / 4]
    tooled(c, c.mask(S), 4, 0.15)
    if not plain:
        y0, y1 = bands[0] * h + 74, bands[1] * h - 74; m = c.mask([rect(sx - 172, y0, sx + 172, y1)]); k_ = m[..., None]; c.rgb = c.rgb * (1 - k_) + hexc(k['label']) * (0.82 + 0.25 * (c.grain[..., None] - 0.5)) * k_; tooled(c, c.mask([rim(rect(sx - 160, y0 + 12, sx + 160, y1 - 12), 4)]), 5, 0.05); n = len(k['back'])
        for i in range(n): tooled(c, word(w, h, L[f'{song}-back{i}'], sx, (y0 + y1) / 2 + (i - (n - 1) / 2) * 76, wide=272, tall=58), 6 + i, 0.02)
        tooled(c, word(w, h, L[f'{song}-low'], sx, (bands[3] + bands[4]) / 2 * h, wide=270, tall=44), 9, 0.02)
    return c


DRAW = {'golden-dreams': ('golden', golden), 'clair-de-lune': ('clair', clair), 'daylight': ('daylight', daylight), 'mind': ('mind', mind), 'hotline': ('hotline', hotline)}


def make(out, plates, names):
    from tooling import BOOKS
    looks, draw, jobs = {**SONGS, **{k: b[2] for k, b in BOOKS.items()}}, {**DRAW, **{k: b[:2] for k, b in BOOKS.items()}}, {}; names = names or [*looks, *PLAINS]
    for n, q in looks.items():
        s = {'face': q['face'], 'space': 0.02}; low = {'face': 'Cormorant SC:wght@500', 'space': 0.09}
        jobs |= {f'{n}-title': {**s, 'text': q['title'], 'size': 260}, f'{n}-by': {**low, 'text': SAID[n]['credit'].replace(', words', '\nwords') if n in BOOKS else SAID[n]['credit'], 'size': 160, 'lead': 1.35}, f'{n}-low': {**low, 'text': SAID[n]['first'], 'size': 140}} | {f'{n}-back{i}': {**low, 'text': t, 'size': 160} for i, t in enumerate(q['back'])}
    jobs |= {f'{n}-{k}': {'face': 'Marcellus', 'text': t, 'size': 300, 'space': 0.14 if k == 'idea' else 0.0} for n in ('idea1', 'idea10', 'idea22') for k, t in (('idea', 'IDEA'), ('no', n[4:]))}
    jobs['golden-dreams-native'] = {'face': 'Noto Nastaliq Urdu:wght@600', 'text': SAID['golden-dreams']['native'], 'size': 300, 'joined': True}
    L = letters(out / 'letters', jobs)
    for n in names:
        d = out / f'leather-{n}'
        if n in PLAINS:
            skin, a, b = PLAINS[n]; c = leather(W, H_, skin, len(n) + ord(n[-1])); blind(c, c.mask(fillets(c, (64, 12), (92, 5), (300, 9))), 0.003); E = [(a, b, t) for x0, x1, y, t in ((196, W - 196, 196, 0), (196, W - 196, H_ - 196, math.pi)) for a, b in [(x, y) for x in np.linspace(x0, x1, 17)[1:-1]]] + [(x, y, t) for x, t in ((196, -math.pi / 2), (W - 196, math.pi / 2)) for y in np.linspace(196, H_ - 196, 27)[1:-1]]; tooled(c, c.mask(fillets(c, (112, 5), (280, 4))), 1); S = []
            for x, y, t in E: S += flower(x, y, 23, 5, t) + [leaf(x + math.cos(t) * 12, y + math.sin(t) * 12, 34, t + w * 0.8, 0.4, 0.3, w) for w in (-1, 1)]
            for x in (196, W - 196):
                for y in (196, H_ - 196): S += flower(x, y, 40, 8)
            C = [z for t in np.arange(8) * TAU / 8 for z in vine(bend([(CX + math.cos(t) * r, H_ / 2 + math.sin(t) * r * 1.25 + math.cos(t) * k) for r, k in ((60, 0), (130, 26), (210, -20), (280, 10))]), 6, 4, 52, 56, 1, 0.1, 0.96, ('split', 'leaf'))]; tooled(c, c.mask(S), 2, 0.14); blind(c, c.mask([rim(oval(CX, H_ / 2, 340, 430, n=120), 9)]), 0.003); tooled(c, c.mask(C + flower(CX, H_ / 2, 74, 8)), 3, 0.12); q = dict(skin=skin, band=[a, b], ribbon=a)
        else: q = looks[n]; plate, fn = draw[n]; c = leather(W, H_, q['skin'], 3 + len(n)); fn(c, L, picture(plate, plates)); d.mkdir(parents=True, exist_ok=True); np.save(d / 'window.npy', c.window)
        c.write(d, 'front'); spine(q, L, n, n in PLAINS).write(d, 'spine'); bound_with(d, n, q['band'], q['ribbon']); print('drawn', n, flush=True)


if __name__ == '__main__': make(Path(sys.argv[1]), Path(sys.argv[2]), sys.argv[3:])
