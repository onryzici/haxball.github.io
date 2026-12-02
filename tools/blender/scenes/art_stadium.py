"""Background art: floodlit night stadium, wide elevated view, match in progress.

variants: bg-stadium-night (1920x1080)
"""
from art_common import *  # noqa


def build(name):
    art_setup(name, samples=48, seed=31)
    night_world(0.14)
    pitch()
    stadium(rows=18, crowd='mixed', density=0.95, roof_lights=True, towers=True, sides=('n', 'e', 'w'))
    for o in [o for o in bpy.data.objects if o.name.startswith('Corner') and o.location.y < 0]:
        bpy.data.objects.remove(o)
    floodlights(38000)
    goal(PL / 2, -1)
    goal(-PL / 2, 1)
    rng = random.Random(2)
    home = [(-40, 0), (-28, -16), (-30, -4), (-30, 6), (-27, 18), (-14, -20), (-16, 0), (-12, 14),
            (2, -12), (4, 4), (-2, 22)]
    away = [(48, 0), (30, -14), (32, -3), (31, 8), (28, 19), (18, -6), (14, 10), (20, 2), (8, -18), (6, 18),
            (9, -2)]
    for i, (x, y) in enumerate(home):
        k = kit(mat('#f3c331', 0.6), mat('#2b2b2e', 0.6), mat('#2b2b2e', 0.6), mat('#f3c331', 0.6),
                collar=mat('#2b2b2e', 0.6)) if i == 0 else None
        bean('H%d' % i, (x, y, 0), rng.uniform(40, 140), rng.choice(['run', 'run2', 'jog']), k, face='happy',
             scale=1.25)
    for i, (x, y) in enumerate(away):
        k = kit(mat('#7fd45a', 0.6), mat('#2b2b2e', 0.6), mat('#2b2b2e', 0.6), mat('#7fd45a', 0.6),
                collar=mat('#2b2b2e', 0.6)) if i == 0 else away_kit('#eceae4', '#5e5f63')
        bean('A%d' % i, (x, y, 0), rng.uniform(220, 320), rng.choice(['run', 'run2', 'jog']), k, face='happy',
             scale=1.25)
    ball((5.6, 3.4, 0.14), r=0.16)
    camera((-48, -56, 24), (2, 6, 0), lens=28, fstop=None)
