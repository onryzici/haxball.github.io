"""Quick-match art: striker volleys the ball past a lunging defender, floodlit night.

variants: banner-quick (1800x560), card-quick (900x600)
"""
from art_common import *  # noqa


def build(name):
    kind = art_setup(name, samples=64, seed=5)
    night_world(0.16)
    pitch()
    stadium(rows=16, crowd='cheer', density=0.95, roof_lights=True, towers=True)
    floodlights(60000)
    goal(PL / 2, -1)
    sx, sy = 36.0, 0.0
    # striker: mid-kick, right boot through the ball
    bean('ST', (sx, sy, 0.04), 62, 'kick', face='focused', hair_style='quiff', skin='#c98d66', hair='#2a1d16',
         pose_over=dict(leg_r=(78, 0), leg_l=(-12, 0), arm_l=(-35, 55), arm_r=(40, 55), lean=-14, head=(4, -10, 0)))
    # ball leaving the boot, rising
    ball((sx + 1.05, sy - 0.75, 1.42), r=0.13)
    # defender (neutral away kit) stretching to block
    bean('DF', (sx + 2.3, sy + 0.9, 0), 292, 'run', away_kit('#eceae4', '#5e5f63'), face='open',
         hair_style='short', skin='#f2c7a5',
         pose_over=dict(leg_l=(55, 8), leg_r=(-30, 0), arm_l=(10, 70), arm_r=(10, 70), lean=18, head=(-10, 0, 0)))
    # second defender + keeper in the distance
    bean('DF2', (sx + 6.5, sy - 2.5, 0), 270, 'run', away_kit('#eceae4', '#5e5f63'), face='open', hair_style='buzz')
    bean('GK', (51.0, 0.6, 0), 270, 'hands_hips', kit(mat('#f3c331', 0.6), mat('#2b2b2e', 0.6),
         mat('#2b2b2e', 0.6), mat('#f3c331', 0.6), collar=mat('#2b2b2e', 0.6)), face='focused',
         pose_over=dict(arm_l=(20, 35), arm_r=(20, 35)))
    # supporting teammate
    if kind != 'banner':
        bean('T1', (sx - 3.0, sy + 7.0, 0), 80, 'run2', face='open', hair_style='curly')
    # light rig: warm key from camera-left, cool rim from behind
    light('AREA', (sx - 3.0, sy - 6.0, 4.0), (sx + 1, sy, 0.8), 1600, '#fff3e4', 5, name='Key')
    light('AREA', (sx + 5.0, sy + 6.0, 5.0), (sx + 1, sy, 1.0), 1800, '#e4ecff', 4, name='Rim')
    if kind == 'banner':
        camera((sx - 0.2, sy - 6.6, 0.55), (sx + 1.5, sy + 1.0, 0.85), lens=30, fstop=2.4,
               focus=(sx + 1.0, sy, 0.8), shift=(-0.25, 0.02))
    else:
        camera((sx - 0.9, sy - 4.4, 0.5), (sx + 1.3, sy + 0.6, 0.85), lens=30, fstop=2.4,
               focus=(sx + 1.0, sy, 0.8), shift=(0.0, 0.03))
