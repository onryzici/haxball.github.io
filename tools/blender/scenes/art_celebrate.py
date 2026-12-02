"""Friends art: teammates celebrating a goal together (hug + high five), floodlit night, confetti.

variants: banner-friends (1800x560), card-friends (900x600)
"""
from art_common import *  # noqa


def group(cx, cy, rot=0):
    """Three teammates; local frame faces -Y (camera side)."""
    root = empty('Group', (cx, cy, 0), (0, 0, rot))

    def b(name, x, y, z, r, **kw):
        o = bean(name, (0, 0, 0), r, **kw)
        o['root'].parent = root
        o['root'].location = (x, y, z)
        return o
    # A (centre) – arm round B, right hand up for the high five
    b('A', 0.0, 0.0, 0.0, -8, pose='stand', face='open', hair_style='curly', skin='#a66d4b', hair='#1b1714',
      pose_over=dict(arm_l=(-15, 98), arm_r=(5, 150), head=(-10, -8, 0), lean=-4, leg_l=(0, 6), leg_r=(0, 8)))
    # B (left of A) – arm round A, fist pump
    b('B', 0.6, 0.12, 0.0, 12, pose='stand', face='open', hair_style='short', skin='#f2c7a5', hair='#7a5230',
      pose_over=dict(arm_r=(-15, 98), arm_l=(85, 35), head=(-6, 10, 0), lean=-3))
    # C (jumping in from the right) – high five
    b('C', -0.86, -0.3, 0.14, 35, pose='stand', face='open', hair_style='quiff', skin='#e0a985', hair='#2a1d16',
      pose_over=dict(arm_l=(10, 112), arm_r=(-20, 40), leg_l=(40, 4), leg_r=(-15, 4), head=(-10, -30, 0),
                     lean=-6))
    return root


def build(name):
    kind = art_setup(name, samples=64, seed=9)
    night_world(0.16)
    pitch()
    stadium(rows=16, crowd='cheer', density=0.97, roof_lights=True, towers=True)
    floodlights(56000)
    gx, gy = 20.0, -22.0
    group(gx, gy, 0)
    # teammate sprinting in to join
    bean('D', (gx + 2.5, gy + 2.6, 0), -55, 'run', face='open', hair_style='buzz',
         pose_over=dict(arm_l=(10, 140), arm_r=(10, 140)))
    x0 = gx - 1.6 if kind == 'banner' else gx - 3.0
    confetti(200, ((x0, gx + 3.5), (gy - 1.0, gy + 2.5), (0.3, 3.4)), rng=random.Random(4), keys=0.5,
             size=0.07, extra=('#ffd24a', '#ffffff', '#ff8a3d'))
    light('AREA', (gx - 2.5, gy - 5.0, 3.2), (gx, gy, 1.1), 900, '#fff2e2', 4, name='Key')
    light('AREA', (gx + 3.5, gy - 3.0, 2.0), (gx, gy, 1.0), 300, '#e8eeff', 3, name='Fill')
    light('AREA', (gx, gy + 5.0, 4.0), (gx, gy, 1.2), 1400, '#e4ecff', 4, name='Rim')
    if kind == 'banner':
        camera((gx - 0.9, gy - 6.4, 0.75), (gx + 0.1, gy, 0.85), lens=30, fstop=2.8, focus=(gx, gy, 1.0),
               shift=(-0.22, 0.0))
    else:
        camera((gx - 0.3, gy - 4.6, 0.8), (gx + 0.1, gy, 0.9), lens=32, fstop=2.8, focus=(gx, gy, 1.0),
               shift=(0.0, 0.02))
