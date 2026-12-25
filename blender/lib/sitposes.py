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
# hands: where the hands rest. mid: the in-between pose when sitting down ('chair', 'crouch' or None).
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
    # The balcony's low deck chairs: the hips far enough forward that the knees clear the front board and the shins hang free
    # of it, the shoulders back against the chair's back.
    'recline': dict(seat=0.42, hip_back=0.32, lean=46, feet=(0.24, 0.076), spread=0.14, hands='belly', head=-22, mid='chair'),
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


# Hands on a counter or on keys, measured on the house's own (the bar's top at 0.95 m, the keys at 0.7625 and 0.782):
# each wrist's place in the page's axes with him seated (x outward), the degrees his fingers point up and turn in, how far
# a shoulder comes forward for it, and every finger's three bends, so its skin just lies there. over: the way there, as
# (part of the way down, the wrists' height and how far ahead, up, in): over the edge first, never through it.
RESTS = {
    'counter': dict(wrist=dict(l=(0.190, 0.992, 0.250), r=(0.186, 0.994, 0.226)), up=-7, turn=10, fore=dict(l=0.03, r=0.045),
                    first=dict(l=(0.15, -0.255, -0.24, -0.284, -0.282), r=(0.15, -0.235, -0.222, -0.266, -0.259)),
                    then=((0.12, 0.12), (0.22, 0.16), (0.25, 0.18), (0.28, 0.2), (0.3, 0.2)),
                    over=((0.4, 1.12, 0.14, -8, 14),)),
    'keys':    dict(wrist=dict(l=(0.166, 0.832, -0.008), r=(0.174, 0.832, -0.012)), up=3, turn=6, fore=dict(l=0, r=0.02),
                    first=dict(l=(-0.284, -0.117, -0.184, 0.036, 0.273), r=(-0.284, 0.107, -0.182, -0.196, 0.273)),
                    then=((0.15, 0.2), (0.6, 0.35), (0.65, 0.4), (0.65, 0.4), (0.5, 0.35)),
                    over=((0.36, 0.985, -0.09, 0, 8), (0.72, 0.892, -0.012, 3, 6))),
}
DIGITS = ('thumb', 'index', 'middle', 'ring', 'pinky')


def _update():
    bpy.context.view_layer.update()


def _pb(arm, name):
    return arm.pose.bones[name]


def aim(arm, name, d, was=None):
    """Turn a pose bone so its length (local Y), or `was`, points along `d` (armature space), keeping its head where it is."""
    pb = _pb(arm, name)
    M = pb.matrix.copy()
    y = (was or M.to_3x3() @ Vector((0, 1, 0))).normalized()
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


def lay_arm(arm, side, wrist, up, turn, fore=0.0, pole=(0.9, -0.5, -0.4)):
    """A wrist at a place in the house, the hand flat over what is under it: its fingers `up` degrees and turned in by `turn`."""
    sx = 1 if side == 'l' else -1
    if fore:
        joint = head(arm, f'clavicle_{side}')
        aim(arm, f'clavicle_{side}', head(arm, f'upperarm_{side}') + room(0, 0, m(fore)) - joint, head(arm, f'upperarm_{side}') - joint)
    two_bone(arm, f'upperarm_{side}', f'lowerarm_{side}', room(sx * m(wrist[0]), m(wrist[1]), m(wrist[2])), room(sx * pole[0], pole[1], pole[2]))
    p, w = math.radians(up), math.radians(turn)
    y = room(-sx * math.sin(w) * math.cos(p), math.sin(p), math.cos(w) * math.cos(p))
    down = Vector((0, 0, -1))
    palm, own = (down - y * down.dot(y)).normalized(), _palm(arm, side).normalized()
    to = Matrix((palm, y, palm.cross(y))).transposed()
    pb = _pb(arm, f'hand_{side}')
    R = (to @ Matrix((own, Vector((0, 1, 0)), own.cross(Vector((0, 1, 0)))))).to_4x4()
    R.translation = head(arm, f'hand_{side}')
    pb.matrix = R
    _update()


def lay_hands(arm, rest):
    for side in 'lr':
        lay_arm(arm, side, rest['wrist'][side], rest['up'], rest['turn'], rest['fore'][side])
        for digit, first, then in zip(DIGITS, rest['first'][side], rest['then']):
            for k, rad in enumerate((first, *then), 1):
                bend(arm, f'{digit}_0{k}_{side}', side, rad)
    _update()


def mixed(a, b, k):
    return {n: (a[n][0].slerp(b[n][0], k), a[n][1].lerp(b[n][1], k)) for n in a}


def ease(u):
    """How the page eases from one pose to the next (me.js)."""
    return 4 * u ** 3 if u < 0.5 else 1 - (2 - 2 * u) ** 3 / 2


def way_over(arm, rest, body):
    """The poses that bring the hands over the edge, as (part of the way, pose), each on the body as it is at that moment:
    `body`, its poses on the way down as (pose, part of the way)."""
    out = []
    for t, height, ahead, up, turn in rest['over']:
        k = max(i for i in range(len(body) - 1) if body[i][1] <= t)
        (a, ta), (b, tb) = body[k], body[k + 1]
        pose, sat = mixed(a, b, ease((t - ta) / (tb - ta))), body[-1][0]
        apply(arm, {n: sat[n] if is_arm(n) else pose[n] for n in pose})
        for side in 'lr':
            lay_arm(arm, side, (rest['wrist'][side][0], height, ahead), up, turn, pole=(0.6, -1, -0.5))
        out.append((t, capture(arm)))
    return out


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
    # Arms: hands to where this family rests them; elbows out and back.
    for side, sx in (('l', 1), ('r', -1)):
        knee = head(arm, f'calf_{side}')
        hip = head(arm, f'thigh_{side}')
        pel_h = head(arm, 'pelvis')
        hd = tail(arm, 'Head')
        h = spec['hands']
        if h == 'lap':
            target, pole = hip.lerp(knee, 0.62) + Vector((sx * 0.02, 0, m(0.07))), Vector((sx * 0.8, 0.6, -0.3))
        elif h == 'knees':
            target, pole = knee + Vector((sx * 0.01, m(0.02), m(0.06))), Vector((sx * 0.8, 0.4, -0.2))
        elif h == 'belly':
            target, pole = pel_h + Vector((sx * m(0.09), -m(0.10), m(0.20))), Vector((sx * 1.0, 0.3, -0.4))
        elif h == 'keys':
            target, pole = Vector((sx * m(0.17), m(spec['hip_back'] - 0.46), m(0.76))), Vector((sx * 0.9, 0.3, -0.5))
        elif h == 'counter':
            target, pole = Vector((sx * m(0.19), m(spec['hip_back'] - 0.40), m(1.0))), Vector((sx * 0.9, 0.2, -0.6))
        else:  # behind_head
            target, pole = hd + Vector((sx * m(0.09), m(0.10), -m(0.06))), Vector((sx * 1.0, 0.0, 0.5))
        two_bone(arm, f'upperarm_{side}', f'lowerarm_{side}', target, pole)
        aim(arm, f'hand_{side}', tail(arm, f'lowerarm_{side}') - head(arm, f'lowerarm_{side}'))
    if spec['hands'] in RESTS:
        lay_hands(arm, RESTS[spec['hands']])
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
    crouch in-betweens, then each family's sitting pose and two breathing variants), and writes which frame is which
    and where each family's hips land. The page builds the sit-down, idle and stand-up motions from these poses: one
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
        keys += [(f, sat), (f + 1, a), (f + 2, b)]
        frames[fam] = {'sat': f, 'a': f + 1, 'b': f + 2, 'mid': {'chair': 2, 'crouch': 3}.get(spec['mid'])}
        f += 3
    for fam, spec in FAMILIES.items():
        if spec['hands'] not in RESTS:
            continue
        mid = [({'chair': chair, 'crouch': crouch}[spec['mid']], 0.45)] if spec['mid'] else []
        frames[fam]['over'] = []
        for t, pose in way_over(arm, RESTS[spec['hands']], [(stand, 0), *mid, (dict(keys)[frames[fam]['sat']], 1)]):
            keys.append((f, pose))
            frames[fam]['over'].append([f, t])
            f += 1
    make_action(arm, 'SitPoses', keys)
    apply(arm, stand)
    scn = bpy.context.scene
    if out_json:
        with open(out_json, 'w') as fh:
            json.dump({'scale': SCALE, 'fps': scn.render.fps / scn.render.fps_base, 'stand': 1,
                       'families': {k: {'hip': hips[k], 'seat': FAMILIES[k]['seat'], **frames[k]} for k in FAMILIES}}, fh, indent=1)
    return hips
