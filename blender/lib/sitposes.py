"""Sitting styles for the character: one per kind of seat, each with a sit-down, an idle loop and a stand-up.

The animation library has one chair sit, so the rest are posed here by direction: where the hips go, how far the back
leans, where the feet and hands land; a two-joint solver works out the knees and elbows. Every style is built for the
seat height it is used on, so the hips rest on the cushion and the feet on the floor.

Character space (Blender): x is the character's left, -y is forward, z is up; the page draws the character at 90%, so
room measurements are divided by SCALE.
"""
import bpy, math
from mathutils import Vector, Matrix, Quaternion

SCALE = 0.9
CONTACT = 0.065   # the hip joint sits this far above the seat surface, in the room


def m(v):
    return v / SCALE


# Every measurement in room metres. hip_back: how far the hips sit behind the point between the feet (the character's
# origin). feet: (forward of the origin, height) of the ankles. lean: degrees the back leans back (negative: forward).
# hands: what the hands rest on (REST says how). mid: the in-between pose when sitting down ('chair', 'crouch' or None).
FAMILIES = {
    # Sofas and armchairs 0.50 m high, measured from the cushion's top; the hips sit 2.5 cm up so the thighs rest on
    # the cushion instead of in it, the knees just past its front edge. The shins are too short to reach the floor
    # flat-footed from there, so the toes go down to it.
    'sofa':    dict(seat=0.525, hip_back=0.40, lean=20, feet=(0.09, 0.135), toes=45, spread=0.11, hands='lap', head=-8, mid='chair'),
    'lounge':  dict(seat=0.41, hip_back=0.28, lean=16, feet=(0.18, 0.076), spread=0.12, hands='lap', head=-8, mid='chair'),
    'bench':   dict(seat=0.45, hip_back=0.26, lean=-3, feet=(0.06, 0.076), spread=0.12, hands='knees', head=-4, mid='chair'),
    # Bean bags: the hips sink about 9 cm into the bag, the knees up over its front, the feet on the floor beyond it.
    'low':     dict(seat=0.32, hip_back=0.30, lean=22, feet=(0.36, 0.076), spread=0.15, hands='belly', head=-12, mid='crouch', knees_up=True),
    'cross':   dict(seat=0.14, hip_back=0.10, lean=-4, feet=(0.16, 0.06), spread=-0.10, hands='knees', head=-6, mid='crouch', cross=True),
    'stool':   dict(seat=0.77, hip_back=0.10, lean=-6, feet=(0.10, 0.33), spread=0.10, hands='counter', head=-4, mid=None),
    # The egg chair: sat low in its bowl near the lip, the legs hanging down over it, the head well under the shell's top.
    'egg':     dict(seat=0.60, hip_back=0.12, lean=14, feet=(0.28, 0.24), toes=50, spread=0.12, hands='knees', head=-8, mid=None),
    'recline': dict(seat=0.40, hip_back=0.32, lean=38, feet=(0.34, 0.076), spread=0.14, hands='belly', head=-22, mid='chair'),
    'piano':   dict(seat=0.57, hip_back=0.30, lean=-7, feet=(0.12, 0.076), spread=0.13, hands='keys', head=-12, mid='chair'),
    # The window seat: back against the pillows on the glass, knees up, feet on the cushion.
    'nook':    dict(seat=0.53, hip_back=0.14, lean=14, feet=(0.06, 0.60), spread=0.10, hands='knees', head=-8, mid='chair', knees_up=True),
    # The lounge's sofa and armchairs, sized to the character: a cushion 0.45 m high and 0.47 m deep to the back cushions,
    # the hips 3 cm over it and back against them, the knees just past the front edge, the feet flat on the rug.
    'couch':   dict(seat=0.48, hip_back=0.28, lean=18, feet=(0.16, 0.076), spread=0.12, hands='lap', head=-8, mid='chair'),
    # The video corner's club chairs: a seat 0.45 m high and 0.515 deep, the hips 4 cm up and forward enough that the knees
    # clear its piped edge, the toes down.
    'club':    dict(seat=0.49, hip_back=0.40, lean=16, feet=(0.15, 0.14), toes=40, spread=0.12, hands='lap', head=-8, mid='chair'),
}


# How his hands lie on him, found by letting them down onto his clothes until they touch (test/unit/sitpierce.test.mjs
# holds them to it). The left hand, the right one is its mirror: the wrist from its anchor (out, up, ahead; room metres),
# where the fingers point and the palm faces (turned out, up, palm rolled), how far each finger bends at its root and
# middle joint (index, middle, ring, thumb), how far the elbow drops from straight out, and the shoulder's reach ahead,
# all in degrees.
REST = {
    'sofa':     ((0.061, 0.118, -0.049), (-41, -11, -29), ((32, 33), (22, 25), (10, 13), (-3.2, 5.6)), 5.2, 19),
    'lounge':   ((0.061, 0.106, -0.029), (-21, -4, -26), ((25, 25), (10, 13), (1.7, 7.8), (-3.2, 15)), 14, 11),
    'bench':    ((0.032, 0.130, -0.119), (-12, -15, -23), ((20, 22), (13, 16), (8.5, 12), (-1.6, 16)), 22, 5.4),
    'low':      ((0.187, 0.270, 0.077), (-57, -41, -86), ((19, 6.4), (12, 5.9), (8.3, 3.2), (-2.9, -0.3)), -11, 0),
    'cross':    ((-0.002, 0.107, -0.033), (-17, -31, -19), ((22, 22), (21, 23), (20, 22), (-2.9, 2.3)), 21, 0.3),
    'stool':    ((0.170, 0.177, 0.357), (-11, -4.6, 14), ((8, 1.7), (9.2, 5.2), (11, 6.3), (6.3, 13)), 35, 1.7),
    'egg':      ((0.028, 0.127, -0.135), (-13, -12, -20), ((18, 20), (11, 13), (6, 8.8), (-2.8, 15)), 16, 20),
    'recline':  ((0.213, 0.238, 0.041), (-61, -17, -84), ((26, 6.7), (15, 5.9), (8.1, 3.5), (-3, 0.3)), 5.6, 0.8),
    'piano':    ((0.171, 0.216, 0.309), (-14, -8.2, -1.4), ((16, -3), (12, 0.7), (12, 0.8), (-3.7, -3.7)), 47, 0),
    'nook':     ((0.030, 0.072, -0.005), (-26, -24, -30), ((34, 38), (26, 29), (19, 22), (-3.3, 15)), -81, -0.2),
    'couch':    ((0.059, 0.120, -0.048), (-42, -12, -28), ((33, 34), (23, 25), (11, 14), (-3.2, 5.9)), 5.8, 18),
    'club':     ((0.061, 0.115, -0.044), (-41, -8.8, -27), ((34, 34), (24, 25), (11, 14), (-3.2, 12)), 14, 15),
}
# The same for his arms half way down and up, from the middle of the thigh he passes.
EASY = ((17, 17), (17, 17), (17, 17), (6, 11))
HALF = {
    'sofa':     ((0.075, 0.167, 0.012), (-36, -7.9, -41), EASY, 9.1, 2.5),
    'lounge':   ((0.088, 0.184, 0.019), (-32, -13, -40), EASY, 3.5, 4.9),
    'bench':    ((0.058, 0.197, 0.041), (-54, -20, -46), EASY, -11, 1.2),
    'low':      ((0.246, 0.160, 0.051), (13, -22, -7.4), EASY, 38, 3.9),
    'cross':    ((0.145, 0.120, 0.229), (17, 32, -42), EASY, 76, 13),
    'stool':    ((0.134, 0.178, 0.028), (-11, -29, -51), EASY, 16, 1.5),
    'egg':      ((0.120, 0.219, 0.060), (9.6, -42, -63), EASY, -18, 9.1),
    'recline':  ((0.146, 0.154, -0.036), (-5.2, -16, -35), EASY, 30, 4.9),
    'piano':    ((0.119, 0.175, 0.021), (-23, -15, -47), EASY, 5.8, 1.5),
    'nook':     ((0.111, 0.150, -0.033), (4.7, -9.7, -32), EASY, 47, 2.2),
    'couch':    ((0.078, 0.194, 0.026), (-41, -14, -30), EASY, -0.9, 3.7),
    'club':     ((0.084, 0.197, 0.030), (-26, 0.9, -29), EASY, 16, 0.9),
}
FAMILIES = {name: {**spec, 'rest': REST[name], 'half': HALF[name]} for name, spec in FAMILIES.items()}


def _update():
    bpy.context.view_layer.update()


def _pb(arm, name):
    return arm.pose.bones[name]


def aim(arm, name, d):
    """Turn a pose bone so its length (local Y) points along `d` (armature space), keeping its head where it is."""
    pb = _pb(arm, name)
    M = pb.matrix.copy()
    y = (M.to_3x3() @ Vector((0, 1, 0))).normalized()
    q = y.rotation_difference(d.normalized())
    R = (q.to_matrix() @ M.to_3x3()).to_4x4()
    R.translation = M.translation
    pb.matrix = R
    _update()


def twist(arm, name, deg):
    pb = _pb(arm, name)
    M = pb.matrix.copy()
    y = (M.to_3x3() @ Vector((0, 1, 0))).normalized()
    R = (Matrix.Rotation(math.radians(deg), 3, y) @ M.to_3x3()).to_4x4()
    R.translation = M.translation
    pb.matrix = R
    _update()


def head(arm, name):
    return _pb(arm, name).head.copy()


def tail(arm, name):
    return _pb(arm, name).tail.copy()


def two_bone(arm, upper, lower, target, pole):
    """Point a two-bone chain (thigh and calf, or upper and lower arm) at `target`, bending toward `pole`."""
    a = head(arm, upper)
    l1, l2 = arm.data.bones[upper].length, arm.data.bones[lower].length
    d = target - a
    dist = max(1e-4, min(d.length, (l1 + l2) * 0.999))
    dn = d.normalized()
    cos_a = max(-1.0, min(1.0, (l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist)))
    ang = math.acos(cos_a)
    pp = pole - dn * pole.dot(dn)
    if pp.length < 1e-6:
        pp = Vector((0, -1, 0))
    pp.normalize()
    up_dir = dn * math.cos(ang) + pp * math.sin(ang)
    aim(arm, upper, up_dir)
    joint = head(arm, lower)
    aim(arm, lower, (a + dn * dist) - joint)


def room(x, y, z):
    """A way in the page's axes (x to his left, y up, z ahead) in the character's."""
    return Vector((x, -z, y))


ANCHOR = {
    'lap': lambda hip, knee, pelvis: hip.lerp(knee, 0.62),
    'knees': lambda hip, knee, pelvis: knee,
    'belly': lambda hip, knee, pelvis: pelvis,
    'keys': lambda hip, knee, pelvis: pelvis,
    'counter': lambda hip, knee, pelvis: pelvis,
}


def shoulder_line(arm):
    """Which way the left shoulder lies from the neck, as his upper back has it; the library holds the right one lower."""
    return _pb(arm, 'spine_03').matrix.to_3x3().inverted() @ (tail(arm, 'clavicle_l') - head(arm, 'clavicle_l')).normalized()


def _palm(arm, side):
    """The way the palm faces, in the hand bone's own axes."""
    bones = arm.data.bones
    across = bones[f'hand_{side}'].matrix_local.to_3x3().inverted() @ (bones[f'ring_01_{side}'].head_local - bones[f'index_01_{side}'].head_local)
    across.y = 0
    return Vector((0, 1, 0)).cross(across.normalized()) * (1 if side == 'r' else -1)


def bend(arm, bone, side, rad, on_top=False):
    """A finger bone bent toward the palm by `rad` from how it is made, or `on_top` of how it is."""
    bones = arm.data.bones
    M = bones[bone].matrix_local.to_3x3()
    y, palm = M @ Vector((0, 1, 0)), bones[f'hand_{side}'].matrix_local.to_3x3() @ _palm(arm, side)
    pb = _pb(arm, bone)
    pb.rotation_mode = 'QUATERNION'
    q = Quaternion(M.inverted() @ y.cross(palm - y * palm.dot(y)).normalized(), rad)
    pb.rotation_quaternion = pb.rotation_quaternion @ q if on_top else q


def wrist_turn(arm, side):
    """How far the hand is turned against its forearm about the forearm's length, from how it is made."""
    bones, low, hand = arm.data.bones, f'lowerarm_{side}', f'hand_{side}'
    made = bones[low].matrix_local.to_3x3().inverted() @ bones[hand].matrix_local.to_3x3()
    L = _pb(arm, low).matrix.to_3x3().inverted()
    q = (L @ _pb(arm, hand).matrix.to_3x3() @ made.inverted()).to_quaternion()
    t = 2 * math.atan2(Vector(q[1:]).dot((L @ (head(arm, hand) - head(arm, low))).normalized()), q.w)
    return (t + math.pi) % (2 * math.pi) - math.pi


def turn_forearm(arm, side, rad):
    """The forearm turned about its length, the hand staying as it is."""
    low, hand = f'lowerarm_{side}', f'hand_{side}'
    held = _pb(arm, hand).matrix.copy()
    M = _pb(arm, low).matrix.copy()
    R = (Quaternion((head(arm, hand) - head(arm, low)).normalized(), rad).to_matrix() @ M.to_3x3()).to_4x4()
    R.translation = M.translation
    _pb(arm, low).matrix = R
    _update()
    _pb(arm, hand).matrix = held
    _update()


def lay_arm(arm, side, anchor, rest, reach):
    """One arm with its hand laid as a row of REST or HALF says, the forearm turned a little off the hand: a cuff in line
    with the hand leaves the watch no room."""
    at, turned, bends, drop, ahead = rest
    sx = 1 if side == 'l' else -1
    yaw, pitch, roll, drop, ahead = (math.radians(v) for v in (*turned, drop, ahead))
    line = _pb(arm, 'spine_03').matrix.to_3x3() @ reach
    out, up, fore = line.x, line.z, -line.y
    aim(arm, f'clavicle_{side}', room(sx * out * math.cos(ahead), up, fore + abs(out) * math.sin(ahead)))
    pole = room(sx * math.cos(drop), -0.4 * math.sin(drop), -0.9 * math.sin(drop))
    two_bone(arm, f'upperarm_{side}', f'lowerarm_{side}', anchor + room(sx * m(at[0]), m(at[1]), m(at[2])), pole)
    fingers = Vector((math.sin(yaw) * math.cos(pitch), math.sin(pitch), math.cos(yaw) * math.cos(pitch)))
    beside = Vector((math.cos(yaw), 0, -math.sin(yaw)))
    down = beside.cross(fingers)
    palm = (-down if down.y > 0 else down) * math.cos(roll) + beside * math.sin(roll)
    hand = f'hand_{side}'
    aim(arm, hand, room(sx * fingers.x, fingers.y, fingers.z))
    M = _pb(arm, hand).matrix.to_3x3()
    y, now, want = M @ Vector((0, 1, 0)), M @ _palm(arm, side), room(sx * palm.x, palm.y, palm.z)
    want = (want - y * want.dot(y)).normalized()
    twist(arm, hand, math.degrees(math.atan2(now.cross(want).dot(y), now.dot(want))))
    turn = wrist_turn(arm, side)
    if -25 < math.degrees(turn) * -sx < 40:
        turn_forearm(arm, side, turn - math.radians(25) * sx)
    index, middle, ring, thumb = bends
    for name, (a, b), last in (('index', index, 0.7), ('middle', middle, 0.7), ('ring', ring, 0.7), ('thumb', thumb, 1)):
        for k, v in enumerate((a, b, b * last)):
            bend(arm, f'{name}_0{k + 1}_{side}', side, math.radians(v))
    # The toy hand has no little finger; its bones are kept above the cloth all the same.
    for k, v in enumerate((ring[0] / 2 - 7, 0, 0)):
        bend(arm, f'pinky_0{k + 1}_{side}', side, math.radians(v))
    _update()


def half_way(arm, stand, mid, sat, chair, row):
    """His body as he passes `mid` (or the way from standing to sitting where a style has none), his arms by HALF."""
    k = 4 * 0.45 ** 3
    body = mid or {n: (stand[n][0].slerp(sat[n][0], k), stand[n][1].lerp(sat[n][1], k)) for n in stand}
    apply(arm, chair)
    reach = shoulder_line(arm)
    apply(arm, {n: chair[n] if is_arm(n) else body[n] for n in body})
    # Both from the left thigh: his legs do not pass here level with each other.
    thigh = head(arm, 'thigh_l').lerp(head(arm, 'calf_l'), 0.5)
    lay_arm(arm, 'l', thigh, row, reach)
    lay_arm(arm, 'r', Vector((-thigh.x, thigh.y, thigh.z)), row, reach)
    return capture(arm)


def is_arm(name):
    return name.startswith(('clavicle_', 'upperarm_', 'lowerarm_', 'hand_', 'index_', 'middle_', 'ring_', 'pinky_', 'thumb_'))


def leaned(deg):
    """Straight up, tipped back by `deg` (toward +y, behind the character)."""
    r = math.radians(deg)
    return Vector((0, math.sin(r), math.cos(r)))


# ---------- reading and writing poses ----------

def capture(arm):
    return {pb.name: (pb.rotation_quaternion.copy(), pb.location.copy()) for pb in arm.pose.bones}


def apply(arm, pose):
    for pb in arm.pose.bones:
        if pb.name in pose:
            pb.rotation_mode = 'QUATERNION'
            pb.rotation_quaternion, pb.location = pose[pb.name][0].copy(), pose[pb.name][1].copy()
    _update()


def pose_from_action(arm, action_name, frame=1):
    ad = arm.animation_data or arm.animation_data_create()
    act = bpy.data.actions[action_name]
    ad.action = act
    if getattr(act, 'slots', None):
        ad.action_slot = act.slots[0]
    bpy.context.scene.frame_set(frame)
    _update()
    p = capture(arm)
    ad.action = None
    return p


def build_pose(arm, base, spec, breathe=0.0, look=0.0):
    """One sitting pose from a family's spec, starting from the library's chair sit (`base`)."""
    apply(arm, base)
    reach = shoulder_line(arm)
    hip_z = m(spec['seat'] + CONTACT)
    lean = spec['lean'] + breathe
    # Hips: placed behind the origin at seat height, tipped with the back.
    pel = _pb(arm, 'pelvis')
    M = pel.matrix.copy()
    M.translation = Vector((0, m(spec['hip_back']), hip_z))
    pel.matrix = M
    _update()
    aim(arm, 'pelvis', leaned(lean * 0.5))
    for name, k in (('spine_01', 0.7), ('spine_02', 0.9), ('spine_03', 1.0)):
        aim(arm, name, leaned(lean * k))
    aim(arm, 'neck_01', leaned(lean * 0.5 + spec['head'] * 0.5))
    aim(arm, 'Head', leaned(lean * 0.2 + spec['head']))
    if look:
        twist(arm, 'Head', look)
    # Legs: ankles at the family's spot, knees bending forward (up for knees-up and cross-legged poses).
    fy, fz = spec['feet']
    for side, sx in (('l', 1), ('r', -1)):
        if spec.get('cross'):
            # Each foot tucks under the other knee; the knees fall outward.
            target = Vector((-sx * abs(spec['spread']), -m(fy), m(fz)))
            pole = Vector((sx * 1.0, -0.6, 0.6))
        else:
            target = Vector((sx * m(spec['spread']), -m(fy), m(fz)))
            pole = Vector((sx * 0.1, -1.0, 0.9 if spec.get('knees_up') else 0.25))
        two_bone(arm, f'thigh_{side}', f'calf_{side}', target, pole)
        if 'toes' in spec:
            # Toes down to the floor from a seat the shins are too short to reach flat-footed.
            r = math.radians(spec['toes'])
            foot_dir = Vector((0, -math.cos(r), -math.sin(r)))
        else:
            foot_dir = Vector((0, -0.55, 0.84)) if fz > 0.3 and fy > 0.4 else Vector((0, -0.89, -0.45))
        aim(arm, f'foot_{side}', foot_dir)
        aim(arm, f'ball_{side}', Vector((0, -1, 0.02)))
    for side in 'lr':
        lay_arm(arm, side, ANCHOR[spec['hands']](head(arm, f'thigh_{side}'), head(arm, f'calf_{side}'), head(arm, 'pelvis')), spec['rest'], reach)
    return capture(arm)


def hip_of(arm, pose):
    apply(arm, pose)
    return head(arm, 'pelvis')


# ---------- actions ----------

def _key(arm, pose, frame, prev):
    apply(arm, pose)
    for pb in arm.pose.bones:
        q = pb.rotation_quaternion.copy()
        # Keep each bone on the short way round between keys, or it would spin the long way.
        if pb.name in prev and q.dot(prev[pb.name]) < 0:
            q.negate()
            pb.rotation_quaternion = q
        prev[pb.name] = q.copy()
        pb.keyframe_insert('rotation_quaternion', frame=frame, group=pb.name)
        if pb.name in ('pelvis', 'root'):
            pb.keyframe_insert('location', frame=frame, group=pb.name)


def make_action(arm, name, keys):
    """An action from (frame, pose) keys, added as a muted NLA track the exporter writes out as its own clip."""
    ad = arm.animation_data or arm.animation_data_create()
    act = bpy.data.actions.new(name)
    act.use_fake_user = True
    ad.action = act
    prev = {}
    for frame, pose in keys:
        _key(arm, pose, frame, prev)
    for fc in _fcurves(act):
        for kp in fc.keyframe_points:
            kp.interpolation = 'BEZIER'
            kp.easing = 'EASE_IN_OUT'
    ad.action = None
    tr = ad.nla_tracks.new()
    tr.name = name
    st = tr.strips.new(name, 1, act)
    if hasattr(st, 'action_slot') and getattr(act, 'slots', None):
        st.action_slot = act.slots[0]
    tr.mute = True
    return act


def _fcurves(act):
    # Blender 5 keeps keys in layers and strips; older versions on the action itself.
    if hasattr(act, 'layers') and act.layers:
        for layer in act.layers:
            for strip in layer.strips:
                for bag in getattr(strip, 'channelbags', []):
                    yield from bag.fcurves
    elif hasattr(act, 'fcurves'):
        yield from act.fcurves


def add_sitting(arm, out_json=None):
    """Adds one clip, SitPoses, holding every pose the sitting styles need as single frames (standing, the chair and
    crouch in-betweens, then each family's sitting pose, two breathing variants and its arms half way down), and writes
    which frame is which and where each family's hips land. The page builds the sit-down, idle and stand-up motions from these poses: one
    clip of a few dozen frames instead of thirty clips, each of which the exporter would describe bone by bone."""
    import json
    stand = pose_from_action(arm, 'Idle_Loop')
    chair = pose_from_action(arm, 'Sitting_Idle_Loop')
    crouch = pose_from_action(arm, 'Crouch_Idle_Loop')
    keys, frames, hips = [(1, stand), (2, chair), (3, crouch)], {}, {}
    f = 4
    for fam, spec in FAMILIES.items():
        sat = build_pose(arm, chair, spec)
        hips[fam] = [round(v, 4) for v in hip_of(arm, sat)]
        a = build_pose(arm, chair, spec, breathe=-1.2, look=6)
        b = build_pose(arm, chair, spec, breathe=-1.2, look=-6)
        mid = {'chair': 2, 'crouch': 3}.get(spec['mid'])
        arms = half_way(arm, stand, mid and keys[mid - 1][1], sat, chair, spec['half'])
        keys += [(f, sat), (f + 1, a), (f + 2, b), (f + 3, arms)]
        frames[fam] = {'sat': f, 'a': f + 1, 'b': f + 2, 'mid': mid, 'arms': f + 3}
        f += 4
    make_action(arm, 'SitPoses', keys)
    apply(arm, stand)
    scn = bpy.context.scene
    if out_json:
        with open(out_json, 'w') as fh:
            json.dump({'scale': SCALE, 'fps': scn.render.fps / scn.render.fps_base, 'stand': 1,
                       'families': {k: {'hip': hips[k], 'seat': FAMILIES[k]['seat'], **frames[k]} for k in FAMILIES}}, fh, indent=1)
    return hips
