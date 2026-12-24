"""Small corrections over the animation library's own clips, where a hand or a sleeve goes into his toy proportions: the
clip stays what it is, only the arm is moved out of the cloth (test/unit/sitpierce.test.mjs holds it to that).

KEYS: for a clip, [frame, {side: row}], eased from one to the next; no row is the clip as it came. A row: the wrist moved
(out, up, ahead; room metres), the hand turned (about his left, up, ahead; degrees), the fingers bent further, the elbow
swung out, the shoulder brought ahead, and last, where it has one, the forearm turned under his watch (degrees).
"""
import bpy, math
from mathutils import Vector, Quaternion
from . import sitposes as S

# At the desk: his hands on his thighs, his elbows off his hoodie; and stood before the chair, a finger off his side.
DESK = {'l': ((0.003, -0.001, 0.001), (-0.2, -1.8, 0.8), -5, 51.6, 11.5),
        'r': ((0.016, 0.001, 0.006), (-1.4, -8.1, -4), -6.6, 54.1, 16.1)}
STOOD = {'r': ((0.010, 0, 0), (0, 0, 0), 0, 0, 0)}
# Standing, his right thumb gives way to his hoodie as he breathes; walking, each hand passes just beside it;
# landing, his left sleeve stays off his thigh.
SWAY = {'r': ((0.008, 0, -0.001), (1.6, 5.7, 4.9), -0.8, 0, -1.1)}
PASS_L = {'l': ((0.003, 0, 0), (0.7, 2.7, 3), 0.3, 0.1, 0.3)}
PASS_R = {'r': ((0.004, 0, -0.001), (0.6, 2.3, 2.7), -0.3, 7.2, 0.9)}
LANDED = {'l': ((0.007, 0.002, 0.005), (0, -0.2, 0.1), -0.9, 16.8, 3.5)}
KEYS = {
    'Idle_Loop': [
        (0, {}),
        (15, SWAY),
        (31, {}),
        (46, SWAY),
        (60, {}),
    ],
    'Walk_Loop': [
        (0, PASS_L),
        (2, PASS_L),
        (9, {}),
        (14, PASS_R),
        (17, PASS_R),
        (22, {}),
        (29, PASS_L),
        (32, PASS_L),
    ],
    'Jump_Land': [
        (0, {}),
        (5, {}),
        (9, LANDED),
        (10, LANDED),
        (15, {}),
        (30, {}),
    ],
    'Crouch_Fwd_Loop': [
        (18, {}),
        (24, {'l': ((0.002, 0.001, 0), (0.2, 1, 7), -4.8, -1.4, -3.3)}),
        (29, {'l': ((0.002, 0.001, 0), (0.2, 1, 7), -4.8, -1.4, -3.3)}),
        (35, {}),
    ],
    'Roll': [
        (0, {'l': ((0.011, 0.001, -0.002), (-5.9, 22.1, 5.3), -13.1, -5.3, -1.3),
              'r': ((0.003, 0.002, 0.001), (3.1, -2.5, -1.8), -9.1, -13.1, -9.3)}),
        (5, {}),
        (10, {}),
        (16, {'r': ((0.039, -0.001, 0.017), (6.2, 4.8, 1.1), -43.1, 3.4, -4.2, 25.2)}),
        (18, {'r': ((0.078, 0.007, -0.025), (-3.8, 12.8, -11.2), 4.1, 20.5, -1.7, 34.4)}),
        (20, {'r': ((0.104, 0.023, -0.008), (-12.2, 30, -8.6), -18.9, 10.1, 6, 34.4)}),
        (23, {'r': ((0.032, 0.024, 0.033), (-4.6, 13.8, -14.4), 29.4, 54.7, 2.8, 25.2),
              'l': ((0.011, 0.011, -0.011), (12.7, -6.1, 2.5), -10.9, 18, -9.2)}),
        (25, {'r': ((0.019, 0.014, 0.020), (-2.8, 8.3, -8.7), 17.6, 32.8, 1.7, 14.9),
              'l': ((0.011, 0.011, -0.011), (12.7, -6.1, 2.5), -10.9, 18, -9.2)}),
        (30, {}),
    ],
    'Sitting_Enter': [
        (0, STOOD),
        (4, STOOD),
        (13, {'l': ((0.014, 0.001, 0.007), (-17.2, 3.7, -5.5), 1.2, 44.9, -5.4),
              'r': ((0.002, 0.002, 0.004), (1.8, 1.6, -10), -13.9, 21.9, 6.3)}),
        (24, DESK),
        (31, DESK),
    ],
    'Sitting_Idle_Loop': [
        (0, DESK),
        (40, DESK),
    ],
    'Sitting_Exit': [
        (0, DESK),
        (1, DESK),
        (9, {'l': ((0.002, 0.021, 0.020), (-16.4, 22, -21.3), -12.9, 43.5, -5.7),
              'r': ((0.010, 0.007, 0.028), (-0.7, 28.4, -13.1), -35.5, 41.7, 11.6)}),
        (21, STOOD),
        (24, STOOD),
    ],
}


def _row(keys, side, frame):
    before = [k for k in keys if k[0] <= frame] or keys[:1]
    after = [k for k in keys if k[0] > frame] or keys[-1:]
    (a, ka), (b, kb) = before[-1], after[0]
    u = max(0.0, min(1.0, (frame - a) / (b - a))) if b > a else 0
    u = u * u * (3 - 2 * u)
    p, q = (k.get(side) or ((0,) * 3, (0,) * 3, 0, 0, 0, 0) for k in (ka or {}, kb or {}))
    flat = [([*r[0], *r[1], *r[2:]] + [0])[:10] for r in (p, q)]
    return [x + (y - x) * u for x, y in zip(*flat)]


def _turn(arm, name, axis, rad):
    pb = arm.pose.bones[name]
    M = pb.matrix.copy()
    R = (Quaternion(axis, rad).to_matrix() @ M.to_3x3()).to_4x4()
    R.translation = M.translation
    pb.matrix = R
    S._update()


def nudge(arm, side, row):
    sx = 1 if side == 'l' else -1
    out, up, ahead, rx, ry, rz, more, swing, reach, under = [*row[:3], *(math.radians(v) for v in row[3:])]
    upper, lower, hand = f'upperarm_{side}', f'lowerarm_{side}', f'hand_{side}'
    held = arm.pose.bones[hand].matrix.to_quaternion()
    wrist = S.head(arm, hand)
    bow = S.head(arm, lower) - S.head(arm, upper)
    target = wrist + S.room(sx * S.m(out), S.m(up), S.m(ahead))
    line = (wrist - S.head(arm, upper)).normalized()
    bow -= line * bow.dot(line)
    _turn(arm, f'clavicle_{side}', Vector((0, 0, 1)), -reach * sx)
    line = (target - S.head(arm, upper)).normalized()
    pole = Quaternion(line, swing * sx) @ (bow - line * bow.dot(line)).normalized()
    S.two_bone(arm, upper, lower, target, pole)
    held = Quaternion(S.room(0, 0, 1), rz * sx) @ Quaternion(S.room(0, 1, 0), ry * sx) @ Quaternion((1, 0, 0), rx) @ held
    M = held.to_matrix().to_4x4()
    M.translation = S.head(arm, hand)
    arm.pose.bones[hand].matrix = M
    S._update()
    if under:
        S.turn_forearm(arm, side, under)
    for finger in ('index', 'middle', 'ring'):
        for k in (1, 2, 3):
            S.bend(arm, f'{finger}_0{k}_{side}', side, more, on_top=True)
    S._update()


def correct(arm):
    """Every clip in KEYS with its arms moved, keyed on each of its frames."""
    for name, keys in KEYS.items():
        act = bpy.data.actions[name]
        first, last = (int(round(v)) for v in act.frame_range)
        was, poses = {}, {}
        for frame in range(first, last + 1):
            was[frame] = S.pose_from_action(arm, name, frame)
            S.apply(arm, was[frame])
            for side in 'lr':
                row = _row(keys, side, frame)
                if any(row):
                    nudge(arm, side, row)
            poses[frame] = S.capture(arm)
        moved = {b for b in poses[first] if S.is_arm(b) and any(poses[f][b][0].rotation_difference(was[f][b][0]).angle > 1e-4 for f in poses)}
        ad = arm.animation_data
        ad.action = act
        if getattr(act, 'slots', None):
            ad.action_slot = act.slots[0]
        prev = {}
        for frame, pose in poses.items():
            for bone in moved:
                q = pose[bone][0].copy()
                if bone in prev and q.dot(prev[bone]) < 0:
                    q.negate()
                prev[bone] = q
                arm.pose.bones[bone].rotation_quaternion = q
                arm.pose.bones[bone].keyframe_insert('rotation_quaternion', frame=frame, group=bone)
        for fc in S._fcurves(act):
            if fc.data_path in {f'pose.bones["{b}"].rotation_quaternion' for b in moved}:
                for kp in fc.keyframe_points:
                    kp.interpolation = 'LINEAR'
        ad.action = None
