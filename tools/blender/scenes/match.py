import random
from lib import *
from world import *


def keeper_kit():
    return kit(mat('#f08a24', 0.6), mat('#2a2f38', 0.6), mat('#2a2f38', 0.6), mat('#f08a24', 0.6),
               collar=mat('#2a2f38', 0.6))


def build(v):
    setup(samples=64, seed=v)
    if v == 1:
        # behind the net: ball bulging the net, keeper beaten, striker wheels away
        world('#4f86c6', '#c9daf0', '#4a4f45', 1.0, amb='#d4d6da', amb_strength=0.7)
        rig_day((38, 0, 150), 3.6)
        pitch()
        stadium(rows=16, crowd='mixed', density=0.9)
        goal(PL / 2, -1, bulge=(-1.0, 1.4, 0.55))
        ball((PL / 2 + 1.75, -1.0, 1.4))
        bean('GK', (51.3, -2.6, 0.75), 0, 'dive', keeper_kit(), face='open', extra_tilt=(0, 75),
             hair_style='short')
        b = bean('ST', (46.5, 1.2, 0), 160, 'cheer', face='open', hair_style='quiff')
        bean('DF', (48.6, 3.2, 0), 120, 'hands_hips', away_kit(), face='sad')
        bean('ST2', (42.5, -3.0, 0), 140, 'run', face='open', pose_over=dict(arm_l=(0, 150), arm_r=(0, 150)))
        light('AREA', (50, 6, 4), (46.5, 1.2, 1), 800, '#fff6ea', 6, name='Key')
        camera((56.2, 1.8, 1.25), (47.5, -0.2, 1.05), lens=32, fstop=2.8, focus=(46.5, 1.2, 1.0))
    elif v == 2:
        # night: knee slide celebration toward the corner flag, crowd behind
        world('#0b1424', '#1d2a40', '#121518', 1.0, amb='#9ea6b3', amb_strength=0.25)
        pitch()
        stadium(rows=16, crowd='cheer', density=0.95, roof_lights=True, towers=True)
        for p in [(40, -60, 32), (-40, -60, 32), (40, 60, 32), (-40, 60, 32)]:
            light('AREA', p, (p[0] * 0.3, p[1] * 0.3, 0), 60000, '#f4f6ff', 12, name='Flood')
        bean('ST', (30, -26, 0), 200, 'knee_slide', face='open', hair_style='curly')
        bean('T1', (27.2, -24.0, 0), 215, 'run', face='open', pose_over=dict(arm_l=(0, 150), arm_r=(40, 120)))
        bean('T2', (32.8, -22.5, 0), 170, 'cheer1', face='open')
        ball((22, -21, 0.11))
        light('AREA', (25, -34, 5), (30, -26, 0.8), 1500, '#fff4e6', 4, name='Key')
        light('AREA', (36, -18, 4), (30, -26, 1), 1200, '#e6eeff', 3, name='Rim')
        camera((25.5, -33.5, 1.0), (30.5, -24.0, 1.3), lens=40, fstop=2.2, focus=(30, -26, 0.8))
    else:
        # dusk side view: header crossing the line, keeper stretching
        world('#2f4a78', '#f0b98a', '#3c3a36', 1.0, amb='#d9d2cb', amb_strength=0.5, horizon_pos=0.52)
        rig_day((14, 0, 200), 3.0, '#ffe2c4')
        pitch()
        stadium(rows=16, crowd='mixed', density=0.85, roof_lights=True)
        goal(PL / 2, -1, bulge=(1.4, 2.0, 0.35))
        ball((PL / 2 + 0.6, 1.4, 2.0))
        b = bean('HD', (49.5, 1.0, 0.9), 90, 'stand', face='focused', hair_style='short', extra_tilt=(-25, 0),
                 pose_over=dict(arm_l=(-10, 60), arm_r=(-10, 60), leg_l=(-30, 0), leg_r=(10, 0), head=(-15, 0, 0)))
        bean('GK', (51.6, 0.0, 1.0), 270, 'dive', keeper_kit(), face='open', extra_tilt=(0, -55))
        bean('DF', (48.0, -1.5, 0), 70, 'run', away_kit(), face='focused')
        bean('DF2', (47.2, 3.0, 0.0), 80, 'jog', away_kit(), face='open')
        light('AREA', (44, -6, 5), (49.5, 1, 1.5), 1200, '#fff1e0', 5, name='Key')
        light('AREA', (56, 6, 4), (50, 1, 1.5), 1500, '#f0f2ff', 4, name='Rim')
        camera((48.0, -9.5, 1.6), (50.5, 0.8, 1.45), lens=38, fstop=3.2, focus=(49.5, 1.0, 1.4))
