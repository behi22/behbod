"""Where his hands rest on each seat, and the way there: rows for sitposes.lay_arm, found on the finished figure by a search
that keeps his hands and sleeves out of him, of what he wears and of the house, and moves each arm from where the seat's own
pose has it as little as does that (test/unit/sitpierce.test.mjs holds them to it).

A row: `wrist`, its place in the page's axes with him seated (out, up, ahead; room metres); `palm`, the degrees his fingers
point up and turn in, and his palm rolls outward from facing down; `elbow`, the way it points; `fore`, how far the shoulder
comes ahead; `under`, the degrees the forearm turns under the sleeve; `fingers`, from the thumb on: each one's three bends, and
the degrees it lies aside, from how it is made or `on_top` of the chair's. `over`: the places his arms go by on the way down, by
the part of the way.
"""
BAR = ((0.12, 0.12), (0.22, 0.16), (0.25, 0.18), (0.28, 0.2), (0.3, 0.2))
KEYS = ((0.15, 0.2), (0.6, 0.35), (0.65, 0.4), (0.65, 0.4), (0.5, 0.35))
LAP = ((0.12, 0.15), (0.3, 0.2), (0.33, 0.23), (0.36, 0.25), (0.38, 0.24))
KNEE = ((0.15, 0.18), (0.34, 0.26), (0.36, 0.28), (0.38, 0.28), (0.38, 0.26))


def curled(first, then, aside=(0, -2.5, 0, 1.5, 3.5)):
    return tuple((a, *b, c) for a, b, c in zip(first, then, aside))


def flat(first, then):
    return curled(first, then, (0,) * 5)


def past(wrist, palm, elbow=(0.6, -1, -0.5)):
    """On the way over an edge, his elbows down."""
    return dict(wrist=wrist, palm=palm, elbow=elbow)


# The tea bar's top is at 0.95 m, the piano's keys at 0.7625 and 0.782: over the edge first, never through it.
RESTS = {
    'stool': dict(
        l=dict(wrist=(0.190, 0.992, 0.250), palm=(-7, 10, 0), fore=0.03, fingers=flat((0.15, -0.255, -0.24, -0.284, -0.282), BAR)),
        r=dict(wrist=(0.186, 0.994, 0.226), palm=(-7, 10, 0), fore=0.045, fingers=flat((0.15, -0.235, -0.222, -0.266, -0.259), BAR)),
        over=((0.4, dict(l=past((0.190, 1.12, 0.14), (-8, 14, 0)), r=past((0.186, 1.12, 0.14), (-8, 14, 0)))),)),
    'piano': dict(
        l=dict(wrist=(0.166, 0.832, -0.008), palm=(3, 6, 0), fingers=flat((-0.284, -0.117, -0.184, 0.036, 0.273), KEYS)),
        r=dict(wrist=(0.174, 0.832, -0.012), palm=(3, 6, 0), fore=0.02, fingers=flat((-0.284, 0.107, -0.182, -0.196, 0.273), KEYS)),
        over=((0.36, dict(l=past((0.2, 0.985, -0.09), (0, 8, 0), (1, -0.6, -0.4)), r=dict(past((0.208, 0.985, -0.09), (0, 8, 0), (1, -0.6, -0.4)), under=-30))),
              (0.72, dict(l=past((0.166, 0.892, -0.012), (3, 6, 0)), r=past((0.174, 0.892, -0.012), (3, 6, 0)))))),
    'sofa': dict(
        l=dict(wrist=(0.1671, 0.7137, -0.2399), palm=(-26.3, 30.7, 13.9), elbow=(0.997, -0.08, 0.02), fore=0.0128, under=45.2, fingers=curled((-0.75, -0.218, -0.271, -0.363, -0.338), LAP)),
        r=dict(wrist=(0.1691, 0.7243, -0.2438), palm=(-30.9, 29.8, 14.6), elbow=(0.86, 0.365, 0.357), fore=0.0289, under=21.9, fingers=curled((-0.75, -0.336, -0.374, -0.45, -0.387), LAP)),
        over=((0.45, dict(l=dict(wrist=(0.2149, 0.7414, -0.1222), palm=(-25, 24.1, 8.2), elbow=(0.883, -0.154, -0.442), under=15.8),
                         r=dict(wrist=(0.2057, 0.7538, -0.1167), palm=(-27.3, 20.5, 10.5), elbow=(0.869, -0.199, -0.452), under=31.7))),)),
    'lounge': dict(
        l=dict(wrist=(0.1631, 0.6256, -0.0788), palm=(-19.8, 22.2, 19.6), elbow=(0.905, -0.357, -0.23), fore=0.0086, under=44.8, fingers=curled((-0.75, -0.255, -0.284, -0.35, -0.305), LAP)),
        r=dict(wrist=(0.1625, 0.632, -0.102), palm=(-21.4, 26.1, 23.1), elbow=(0.998, -0.057, 0.004), fore=0.0162, under=27.6, fingers=curled((-0.75, -0.235, -0.282, -0.362, -0.315), LAP)),
        over=((0.45, dict(l=dict(wrist=(0.2161, 0.7223, -0.0912), palm=(-21.1, 18.6, 12), elbow=(0.88, -0.189, -0.435), under=1.6),
                         r=dict(wrist=(0.1966, 0.7332, -0.1108), palm=(-21.4, 20.9, 14.6), elbow=(0.902, -0.182, -0.392), under=11.4))),)),
    'couch': dict(
        l=dict(wrist=(0.1603, 0.6706, -0.113), palm=(-29.9, 30.5, 15.4), elbow=(0.995, -0.026, 0.1), fore=0.0104, under=47.3, fingers=curled((-0.75, -0.213, -0.279, -0.384, -0.377), LAP)),
        r=dict(wrist=(0.1737, 0.6753, -0.1226), palm=(-29.7, 31.9, 13.6), elbow=(0.943, 0.231, 0.24), fore=0.0274, under=22.5, fingers=curled((-0.75, -0.29, -0.335, -0.419, -0.373), LAP)),
        over=((0.45, dict(l=dict(wrist=(0.208, 0.7457, -0.116), palm=(-28.8, 25.9, 9.9), elbow=(0.894, -0.181, -0.411), under=18.2),
                         r=dict(wrist=(0.207, 0.7489, -0.1187), palm=(-26.2, 21.8, 7.9), elbow=(0.866, -0.19, -0.462), under=22.8))),)),
    'club': dict(
        l=dict(wrist=(0.1648, 0.6879, -0.2311), palm=(-25.9, 28.9, 16.7), elbow=(0.985, -0.159, -0.058), under=49.3, fingers=curled((-0.75, -0.243, -0.297, -0.392, -0.365), LAP)),
        r=dict(wrist=(0.1644, 0.6947, -0.2388), palm=(-28.6, 32.1, 17.4), elbow=(0.979, 0.119, 0.164), fore=0.0243, under=26.5, fingers=curled((-0.75, -0.244, -0.301, -0.395, -0.385), LAP)),
        over=((0.45, dict(l=dict(wrist=(0.2104, 0.7396, -0.1304), palm=(-24.5, 24.4, 9.9), elbow=(0.903, -0.139, -0.408), under=12.6),
                         r=dict(wrist=(0.2047, 0.7382, -0.1181), palm=(-24.6, 26.2, 11), elbow=(0.87, -0.187, -0.457), under=21.9))),)),
    'bench': dict(
        l=dict(wrist=(0.164, 0.6376, 0.0358), palm=(-35.9, 9.8, 4), elbow=(0.973, 0.088, 0.214), fore=0.0024, under=22, fingers=curled((-0.598, -0.227, -0.196, -0.194, -0.166), LAP)),
        r=dict(wrist=(0.1712, 0.6488, -0.0095), palm=(-29.8, 19.7, 16.2), elbow=(0.974, -0.16, -0.16), fore=0.0122, under=16.9, fingers=curled((-0.733, -0.342, -0.307, -0.296, -0.202), LAP)),
        over=((0.45, dict(l=dict(wrist=(0.2254, 0.7261, -0.0004), palm=(-34.4, 9.1, 3), elbow=(0.893, -0.255, -0.371), under=0.6),
                         r=dict(wrist=(0.1946, 0.7224, -0.0533), palm=(-33.2, 14.3, 10.7), elbow=(0.92, -0.213, -0.33)))),)),
    'egg': dict(
        l=dict(wrist=(0.1678, 0.8098, 0.0999), palm=(-24.1, 20, 20.1), elbow=(0.931, -0.307, -0.199), fore=0.0138, under=42.2, fingers=curled((-0.75, -0.329, -0.317, -0.328, -0.227), LAP)),
        r=dict(wrist=(0.1596, 0.8163, 0.0683), palm=(-25.5, 23.9, 24.3), elbow=(0.993, 0.05, 0.107), fore=0.0194, under=26.5, fingers=curled((-0.75, -0.294, -0.324, -0.38, -0.293), LAP)),
        over=((0.45, dict(l=dict(wrist=(0.1837, 0.8496, 0.1035), palm=(-26.7, 19.7, 8.4), elbow=(0.916, -0.21, -0.343)),
                         r=dict(wrist=(0.283, 0.8739, -0.0236), palm=(-16.9, 6.5, 10.6), elbow=(0.342, -0.252, -0.905)))),)),
    'cross': dict(
        l=dict(wrist=(0.249, 0.383, 0.2259), palm=(-39.5, -4.4, -10.4), elbow=(0.495, -0.609, -0.62), fingers=curled((-0.75, 0.428, 0.479, 0.486, 0.479), KNEE)),
        r=dict(wrist=(0.2455, 0.3855, 0.201), palm=(-31, -8.9, -6.8), elbow=(0.877, -0.258, -0.406), under=-12, fingers=curled((-0.75, 0.373, 0.392, 0.465, 0.462), KNEE)),
        over=((0.42, dict(l=dict(wrist=(0.3424, 0.8352, 0.2406), palm=(-13.5, 12, -37.5), elbow=(0.881, -0.43, 0.198), under=-58.9),
                         r=dict(wrist=(0.3178, 0.8539, 0.1722), palm=(-70.4, 16.7, 46.2), elbow=(0.832, -0.52, 0.194), under=46.7))),
              (0.65, dict(l=dict(wrist=(0.2993, 0.5293, 0.1781), palm=(-7.3, -7.8, -22.1), elbow=(0.671, -0.67, -0.318), under=-19.8),
                         r=dict(wrist=(0.3218, 0.5374, 0.2256), palm=(6.7, -29.5, -2.8), elbow=(0.7, -0.714, 0.015), under=-14))),
              (0.8667, dict(l=dict(wrist=(0.2033, 0.42, 0.2034), palm=(7.9, -7.2, -12.3), elbow=(0.701, -0.333, -0.631), under=56),
                         r=dict(wrist=(0.3002, 0.4658, 0.2297), palm=(-24.8, -13.4, 22.8), elbow=(0.763, -0.032, -0.645), under=16.1))))),
    'nook': dict(
        l=dict(wrist=(0.1464, 1.0675, -0.0582), palm=(15.7, 85.2, 70.2), elbow=(0.927, -0.237, 0.29), fingers=((0.113, 0.204, 0.143, 2.4), (0.187, 0.21, 0.147, -1.1), (-0.317, -0.014, -0.01, 0), (-0.059, -0.008, -0.006, 2.2), (0.066, -0.036, -0.025, 0.9)), on_top=True),
        r=dict(wrist=(0.1647, 1.0786, -0.0602), palm=(19.9, 73.3, 60.8), elbow=(0.968, -0.225, 0.109), fore=0.0045, fingers=((-0.207, -0.097, -0.068, 2.8), (0.241, 0.01, 0.007, 0.2), (0.091, -0.014, -0.01, 0.3), (-0.015, -0.02, -0.014, 0.2), (-0.022, 0.074, 0.052, 1.3)), on_top=True),
        over=((0.3, dict(l=dict(wrist=(0.2931, 0.8953, 0.24), palm=(-36.1, 25.3, 16.9), elbow=(0.822, -0.031, -0.568), under=-7),
                         r=dict(wrist=(0.2699, 0.9195, 0.1698), palm=(-44, 10.3, 35.9), elbow=(0.804, -0.254, -0.538), under=26.7))),
              (0.55, dict(l=dict(wrist=(0.2191, 0.8621, 0.1843), palm=(21.8, 65.3, 26.1), elbow=(0.6, -0.8, 0.029), under=49),
                         r=dict(wrist=(0.2457, 0.8757, 0.2861), palm=(21.3, 38.6, 14.6), elbow=(0.746, -0.586, 0.317), under=-4.2))),
              (0.8, dict(l=dict(wrist=(0.289, 0.9693, -0.0237), palm=(71.9, 19.1, 22.4), elbow=(0.686, -0.706, -0.174), under=25.3),
                         r=dict(wrist=(0.333, 0.9664, 0.0533), palm=(51.3, 41.5, 57.3), elbow=(0.951, -0.278, -0.134), under=-3.9))))),
    'low': dict(
        l=dict(wrist=(0.0959, 0.5773, -0.1604), palm=(-36.3, 36.4, 3.6), elbow=(0.92, 0.077, 0.385), fore=0.0158, fingers=curled((-0.85, 0.62, 0.497, 0.225, 0.046), LAP)),
        r=dict(wrist=(0.1153, 0.5643, -0.1486), palm=(-34.8, 36, 29.8), elbow=(0.868, 0.306, 0.391), fore=0.0257, fingers=curled((-0.75, 0.144, 0.068, -0.06, -0.078), LAP)),
        over=((0.35, dict(l=dict(wrist=(0.2511, 0.8855, 0.1221), palm=(-23.1, 25.3, 21), elbow=(0.932, -0.345, 0.111), under=50.3),
                         r=dict(wrist=(0.2039, 0.8799, 0.0677), palm=(-15.5, 13.3, 34.1), elbow=(0.932, -0.325, -0.161), under=44.9))),
              (0.65, dict(l=dict(wrist=(0.2156, 0.6996, -0.0395), palm=(30.3, 26.9, 10.2), elbow=(0.666, -0.743, 0.075), under=20.4),
                         r=dict(wrist=(0.2608, 0.6985, -0.0659), palm=(10.8, 4.2, 41.2), elbow=(0.568, -0.596, -0.568), under=30.3))))),
    'recline': dict(
        l=dict(wrist=(0.1116, 0.6893, -0.2207), palm=(-29.2, 25.7, -0.9), elbow=(0.685, 0.61, 0.398), fore=0.0264, fingers=curled((-0.75, 0.511, 0.551, 0.335, 0.443), LAP)),
        r=dict(wrist=(0.1195, 0.7133, -0.2193), palm=(-32, 37.4, -21.6), elbow=(0.626, 0.727, 0.284), fore=0.0256, fingers=curled((-0.705, -0.001, 0.332, 0.326, 0.394), LAP)),
        over=((0.45, dict(l=dict(wrist=(0.2184, 0.807, -0.1415), palm=(-20.7, 27.4, 7.3), elbow=(0.838, -0.184, -0.514), under=98.3),
                         r=dict(wrist=(0.2113, 0.8066, -0.1272), palm=(-28.9, 34.1, -17.3), elbow=(0.974, -0.009, -0.226), under=46.2))),)),
}


# His body's way down to a seat he would go through by the plain in-between: past the window seat's edge, over a bean bag's
# front, over the floor cushion from behind. Each row, by the part of the way (None: as the rows round it have it): his hips
# (ahead, up) and his ankles (ahead, up) in room metres, the degrees he leans ahead and his toes hang, and how much of the
# way from standing to sitting the rest of him has gone.
WAYS = {
    'nook': ((0.2, None, None, 0.13, 0.088, None, None, None),
             (0.33, None, None, None, 0.105, None, None, None),
             (0.44, 0.06, 0.635, 0.42, 0.115, 14, 10, 0.45),
             (0.55, 0.03, 0.625, 0.42, 0.18, 6, 12, 0.58),
             (0.76, -0.09, 0.605, 0.33, 0.63, -4, 14, 0.8),
             (0.9, -0.13, 0.597, 0.16, 0.655, -2, 4, 0.94)),
    'low': ((0.18, None, None, 0.08, 0.078, None, None, None),
            (0.32, -0.1, 0.7, 0.33, 0.078, 22, 0, 0.35),
            (0.5, -0.22, 0.56, 0.36, 0.078, 18, 0, 0.6),
            (0.75, -0.29, 0.44, 0.36, 0.076, 6, 0, 0.85)),
    'cross': ((0.14, None, None, 0.02, 0.215, None, 0, None),
              (0.3, -0.02, 0.74, 0.16, 0.232, 14, 0, 0.18),
              (0.44, -0.05, 0.58, 0.4, 0.232, 22, 0, 0.42),
              (0.62, -0.09, 0.33, 0.4, 0.118, 14, 0, 0.7),
              (0.8, -0.1, 0.215, 0.3, 0.118, 4, 0, 0.88)),
}
