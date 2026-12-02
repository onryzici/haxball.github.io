"""Training art: dusk training ground, slalom of orange cones, balls, one player dribbling.

variants: banner-help (1800x560), card-training (900x600)
"""
from art_common import *  # noqa


def fence(y, x0, x1):
    pm = mat('#4e4e52', 0.5, metal=0.5, name='FENCE_POST')
    wm = mat('#5c5c60', 0.6, metal=0.4, alpha=0.55, name='FENCE_MESH')
    n = int((x1 - x0) / 3)
    for i in range(n + 1):
        cylinder(pm, 0.04, 2.4, (x0 + i * 3, y, 1.2), verts=10, name='Post')
    plane(wm, (x1 - x0, 2.3), (0.5 * (x0 + x1), y, 1.2), (90, 0, 0), name='Mesh')
    cylinder(pm, 0.03, x1 - x0, (0.5 * (x0 + x1), y, 2.38), (0, 90, 0), verts=8, name='Rail')


def mini_goal(loc, rot=0):
    root = empty('MiniGoal', loc, (0, 0, rot))
    pm = mat('#f2f2ee', 0.4, name='MG_POST')
    for sx in (-1, 1):
        cylinder(pm, 0.04, 1.0, (sx * 1.0, 0, 0.5), verts=12, parent=root, name='MGPost')
    cylinder(pm, 0.04, 2.0, (0, 0, 1.0), (0, 90, 0), verts=12, parent=root, name='MGBar')
    nm = mat('#e8e8e2', 0.8, alpha=0.4, name='MG_NET')
    plane(nm, (2.0, 1.0), (0, 0.6, 0.5), (90 - 30, 0, 0), parent=root, name='MGNet')
    return root


def build(name):
    kind = art_setup(name, samples=64, seed=21)
    world('#25265e', '#d9a77e', '#3c3a36', 1.0, amb='#c9c6c2', amb_strength=0.5, horizon_pos=0.5)
    rig_day((16, 0, -35), 3.6, '#ffd9b0')
    pitch(lines=False, grass=grass_mat(False, '#4a8f32', '#55993a', name='TRAIN_GRASS'))
    fence(14.0, -40, 40)
    trees(60, ((-45, 45), (24, 44)), rng=random.Random(3), col=('#36602a', '#3f6e2c', '#4a7330'),
          scale=(1.2, 2.0))
    # slalom cones
    cx0 = 0.0
    for i in range(8):
        cone((cx0 + i * 1.1, 0.0, 0.0))
    # ring of marker discs + loose balls
    rng = random.Random(6)
    for i in range(6):
        ball((rng.uniform(5.5, 10.0), rng.uniform(1.5, 5.0), 0.11))
    for i in range(10):
        a = i / 10 * 6.283
        cone((-3.5 + math.cos(a) * 1.6, 4.0 + math.sin(a) * 1.6, 0.0), 0.6)
    mini_goal((9.5, 7.5, 0), 200)
    # ball bag
    rbox(mat('#2c2c30', 0.7, name='BAG'), (0.7, 0.4, 0.5), (11.0, 2.5, 0.25), bevel=0.15, name='Bag')
    # player dribbling through the cones, toward camera side
    px, py = 4.0, -0.45
    bean('P', (px, py, 0), -32, 'run', kit(), face='focused', hair_style='short',
         skin='#c98d66', hair='#2a1d16', pose_over=dict(head=(12, -6, 0), leg_r=(40, 0), leg_l=(-30, 0),
                                                       arm_l=(-40, 25), arm_r=(45, 25), lean=14))
    ball((px - 0.35, py - 0.62, 0.11))
    light('AREA', (px - 3.0, py - 5.0, 2.6), (px, py, 1.0), 900, '#fff3e6', 4, name='Fill')
    if kind == 'banner':
        camera((px - 1.4, py - 6.8, 0.75), (px + 1.2, py + 1.0, 0.95), lens=28, fstop=3.5, focus=(px, py, 0.8),
               shift=(-0.22, 0.0))
    else:
        camera((px - 2.2, py - 4.8, 0.85), (px + 0.4, py + 1.0, 0.75), lens=30, fstop=3.5, focus=(px, py, 0.8),
               shift=(0.0, 0.03))
