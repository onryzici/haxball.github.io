"""Character art: dressing room, kits hanging in wooden lockers, bench, player in his new kit.

variants: banner-character (1800x560), card-character (900x600)
"""
from art_common import *  # noqa

LW, LH, LD = 0.92, 2.3, 0.55     # locker width / height / depth
WALL_Y = 1.2


def locker_row(x0, n):
    wood = wood_mat('#6e4628', '#8a5a36', name='LOCKER_WOOD')
    dark = mat('#3a2a1e', 0.6, name='LOCKER_BACK')
    plate = mat('#d9d4c7', 0.4, name='NAMEPLATE')
    y = WALL_Y - LD / 2
    for i in range(n + 1):
        x = x0 + i * LW
        rbox(wood, (0.05, LD, LH), (x, y, LH / 2), bevel=0.01, name='LDiv')
    W = n * LW
    xc = x0 + W / 2
    rbox(dark, (W, 0.04, LH), (xc, WALL_Y - 0.02, LH / 2), bevel=0.0, name='LBack')
    rbox(wood, (W + 0.05, LD + 0.04, 0.08), (xc, y, LH + 0.04), bevel=0.01, name='LTop')
    rbox(wood, (W, LD, 0.05), (xc, y, 0.42), bevel=0.01, name='LShelf')
    rbox(wood, (W, LD, 0.05), (xc, y, 1.95), bevel=0.01, name='LShelf2')
    rbox(dark, (W + 0.05, LD, 0.1), (xc, y, 0.05), bevel=0.01, name='LPlinth')
    rng = random.Random(12)
    for i in range(n):
        cx = x0 + (i + 0.5) * LW
        hanging_jersey((cx, y + 0.02, 1.86), 0, stripes=(i % 4 == 2), scale=1.0, alt=(i % 5 == 3))
        rbox(plate, (0.42, 0.01, 0.1), (cx, y - LD / 2 + 0.005, 2.15), bevel=0.005, name='Plate')
        # boots on the lower shelf
        if rng.random() < 0.7:
            bm_ = mat('#1c1d21', 0.35, spec=0.6, name='BOOTM')
            for k in (-1, 1):
                sphere(bm_, (cx + k * 0.1, y - 0.05, 0.5), 1, (0.075, 0.13, 0.055), (0, 0, rng.uniform(-15, 15)),
                       name='Boot')
        # bag on top shelf
        if rng.random() < 0.45:
            rbox(mat('#2c2c30', 0.7, name='BAG'), (0.5, 0.3, 0.22), (cx, y, 2.09), bevel=0.08, name='Bag')


def room():
    plane(tile_mat('#bfb8a8', '#b2ab9b', 2.0, name='FLOORTILE'), (20, 12), (0, -3, 0), name='Floor')
    wallm = mat('#2d2925', 0.8, name='LR_WALL')
    rbox(wallm, (20, 0.2, 5), (0, WALL_Y + 0.1, 2.5), bevel=0.0, name='BackWall')
    rbox(mat('#1e1d1c', 0.8, name='LR_CEIL'), (20, 12, 0.2), (0, -3, 3.6), bevel=0.0, name='Ceil')
    for sx in (-1, 1):
        rbox(wallm, (0.2, 12, 5), (sx * 7.2, -3, 2.5), bevel=0.0, name='SideWall')
    # club band along the wall above the lockers (key colours)
    rbox(KP(), (20, 0.03, 0.16), (0, WALL_Y - 0.01, 2.62), bevel=0.0, name='WallBand')
    rbox(KS(), (20, 0.03, 0.05), (0, WALL_Y - 0.01, 2.5), bevel=0.0, name='WallBand2')


def bench(x, y, L):
    wood = wood_mat('#9a6a40', '#b88252', name='BENCH_WOOD')
    leg = mat('#333336', 0.4, metal=0.6, name='BENCH_LEG')
    for k in range(3):
        rbox(wood, (L, 0.12, 0.05), (x, y - 0.13 + k * 0.13, 0.45), bevel=0.015, name='Slat')
    for sx in (-1, 1):
        rbox(leg, (0.05, 0.36, 0.43), (x + sx * (L / 2 - 0.3), y, 0.215), bevel=0.01, name='BLeg')


def build(name):
    kind = art_setup(name, samples=64, seed=14)
    world('#121212', '#121212', '#121212', 1.0, amb='#b9bcc2', amb_strength=0.03)
    room()
    locker_row(-5.06, 11)
    bench(0.4, -0.35, 6.0)
    # props on the bench
    ball((-0.6, -0.33, 0.585), r=0.13)
    rbox(mat('#f3f1ea', 0.7, name='TOWEL'), (0.45, 0.3, 0.06), (1.9, -0.32, 0.505), bevel=0.03, name='Towel')
    for k in (-1, 1):
        sphere(mat('#1c1d21', 0.35, spec=0.6, name='BOOTM'), (-1.45 + k * 0.12, -0.32, 0.53), 1,
               (0.075, 0.13, 0.055), (0, 0, 20 * k), name='BenchBoot')
    # player in the new kit, proud pose
    px, py = (2.35, -1.3) if kind == 'banner' else (0.9, -1.0)
    bean('P', (px, py, 0), -14, 'hands_hips', face='happy', hair_style='quiff', skin='#e0a985', hair='#3b2a20',
         pose_over=dict(head=(-4, -6, 0)))
    # second player sitting on the bench lacing up (banner only)
    if kind == 'banner':
        bean('S', (0.95, -0.45, -0.02), -12, 'sit_chair', face='open', hair_style='short', skin='#7d4f35',
             hair='#151312', pose_over=dict(head=(-6, -18, 0), arm_l=(40, 30), arm_r=(25, 15), lean=8))
    # lights: warm overhead pools (no bloom), soft front fill
    for i, lx in enumerate((-4.0, -1.0, 1.6, 4.2)):
        e = 420 if lx > 0 else (90 if lx > -2 else 25)
        light('AREA', (lx, -0.4, 3.45), (lx, 0.3, 0), e, '#ffe3c2', 1.4, name='Pool')
        rbox(emissive('#fff1dc', 3.0, name='CEIL_LAMP'), (1.2, 0.4, 0.03), (lx, -0.4, 3.49), bevel=0.01,
             name='CeilLamp')
    light('SPOT', (px - 0.6, py - 3.5, 2.2), (px, py, 0.9), 260, '#fff4ea', 0.5, name='Fill', spot=40, blend=0.8)
    light('AREA', (px + 2.5, py + 0.5, 2.4), (px, py, 1.1), 160, '#e6ecff', 1.5, name='Rim')
    if kind == 'banner':
        camera((0.6, -6.0, 0.95), (1.2, 0.6, 0.95), lens=22, fstop=4.0, focus=(px, py, 1.0), shift=(-0.2, 0.0))
    else:
        camera((0.6, -4.6, 1.1), (0.5, 0.6, 1.15), lens=28, fstop=4.0, focus=(px, py, 1.0), shift=(0.0, 0.02))
