"""Career art: young player walking out of the players' tunnel into a floodlit stadium.

variants: banner-career (1800x560), card-career (900x600)
"""
from art_common import *  # noqa

TW, TH = 4.4, 3.4          # tunnel inner width / height
Y0 = -41.0                 # tunnel mouth (pitch side)
TL = 16.0                  # tunnel length


def tunnel(facade=False):
    wall = mat('#2a2a2e', 0.8, spec=0.3, name='TUN_WALL')
    wall2 = mat('#202023', 0.8, spec=0.3, name='TUN_WALL2')
    floor = mat('#4c4c50', 0.45, spec=0.4, name='TUN_FLOOR')
    yc = Y0 - TL / 2
    rbox(floor, (TW + 0.2, TL, 0.1), (0, yc, -0.02), bevel=0.01, name='TFloor')
    rbox(wall, (TW + 0.6, TL, 0.3), (0, yc, TH + 0.15), bevel=0.02, name='TCeil')
    for sx in (1, -1):
        rbox(wall, (0.3, TL, TH), (sx * (TW / 2 + 0.15), yc, TH / 2), bevel=0.02, name='TWall')
        # lower dado panels
        for i in range(int(TL / 2)):
            rbox(wall2, (0.06, 1.8, 1.1), (sx * (TW / 2 - 0.02), Y0 - 1.2 - i * 2.0, 0.65), bevel=0.02,
                 name='TPanel')
        # club stripe along the right wall (key colours)
        if sx > 0:
            rbox(KP(), (0.04, TL - 1, 0.1), (sx * (TW / 2 - 0.03), yc, 1.72), bevel=0.01, name='TStripe')
            rbox(KS(), (0.04, TL - 1, 0.04), (sx * (TW / 2 - 0.03), yc, 1.62), bevel=0.01, name='TStripe2')
        # handrail
        cylinder(mat('#9097a1', 0.3, metal=0.8, name='RAIL'), 0.03, TL - 1, (sx * (TW / 2 - 0.1), yc, 1.0),
                 (90, 0, 0), verts=12, name='Rail')
    # ceiling strip lamps (dim, warm) + a few real lights
    em = emissive('#ffe9cf', 6, name='TUN_LAMP')
    for i in range(6):
        y = Y0 - 1.5 - i * 2.6
        rbox(em, (1.4, 0.18, 0.04), (0, y, TH - 0.02), bevel=0.01, name='TLamp')
        light('AREA', (0, y, TH - 0.1), (0, y, 0), 22, '#ffe6c8', 1.2, name='TLampL')
    # mouth frame (outer wall of the stand)
    fac = mat('#303033', 0.7, name='FACADE')
    if facade:
        rbox(fac, (60, 1.0, 9), (0, Y0 - 0.5, TH + 4.5), bevel=0.05, name='MouthTop')
        for sx in (1, -1):
            rbox(fac, (28, 1.0, TH + 0.1), (sx * (TW / 2 + 14), Y0 - 0.5, TH / 2), bevel=0.05, name='MouthSide')
    else:  # dark frame around the mouth on the stand front
        rbox(fac, (TW + 1.2, 0.3, 0.6), (0, Y0 - 0.4, TH + 0.3), bevel=0.05, name='MouthLintel')
        for sx in (1, -1):
            rbox(fac, (0.6, 0.3, TH), (sx * (TW / 2 + 0.3), Y0 - 0.4, TH / 2), bevel=0.05, name='MouthJamb')
    # a stand rising behind the mouth (seen from the pitch only, blocks sky in card)
    # steps down to the pitch
    rbox(mat('#3c3c40', 0.7, name='STEP'), (TW, 1.2, 0.12), (0, Y0 + 0.6, 0.06), bevel=0.02, name='Step')
    # banner over mouth (key colours)
    rbox(KP(), (TW + 0.4, 0.08, 0.5), (0, Y0 + 0.05, TH + 0.35), bevel=0.02, name='MouthBanner')
    rbox(KS(), (TW + 0.4, 0.081, 0.1), (0, Y0 + 0.05, TH + 0.12), bevel=0.01, name='MouthBannerTrim')


def south_stand_with_mouth():
    """South stand raised over the tunnel; boolean hole for the mouth."""
    root = stand(PL + 16, 14, x=0, y=Y0 - 0.5, rot=180, density=0.95, crowd='cheer', base_h=TH + 1.4,
                 roof=True, roof_lights=True, name='StandS', rng=random.Random(8))
    body = next(o for o in root.children if o.name.startswith('StandBody'))
    cut = rbox(mat('#000000', name='CUT'), (TW + 0.02, TL + 4, TH + 0.02), (0, Y0 - TL / 2, TH / 2 - 0.01), name='Cutter')
    m = body.modifiers.new('hole', 'BOOLEAN')
    m.operation = 'DIFFERENCE'
    m.object = cut
    try:
        m.solver = 'EXACT'
    except Exception:
        pass
    cut.hide_render = True
    # boards sit at local -2.2 (in front of the mouth): remove the ones over the mouth
    for o in list(root.children):
        if o.name.startswith('Board'):
            wx = o.matrix_world.translation.x if False else -o.location.x
            if abs(wx) < 4.5:
                bpy.data.objects.remove(o)
    return root


def build(name):
    kind = art_setup(name, samples=64, seed=3)
    night_world(0.12)
    pitch()
    stadium(rows=16, crowd='cheer', density=0.95, roof_lights=True, towers=True, sides=('n', 'e', 'w'))
    south_stand_with_mouth()
    floodlights(52000)
    tunnel()
    rbox(mat('#1e1e21', 0.8, name='TUN_END'), (TW + 1, 0.3, TH + 1), (0, Y0 - TL, TH / 2), name='TEnd')
    # teammates already walking out (backs to us, small against the lit pitch)
    bean('T1', (-0.9, -37.6, 0), 185, 'walk', face='happy', hair_style='short')
    bean('T2', (1.6, -35.2, 0), 170, 'jog', face='happy', hair_style='buzz')
    # hero: young player at the threshold, turning back to wave the next one out
    hx, hy = 0.7, -43.0
    bean('HERO', (hx, hy, 0), -28, 'wave', face='happy', hair_style='curly', skin='#e0a985', scale=0.92,
         pose_over=dict(head=(-6, -8, 0), leg_l=(12, 0), leg_r=(-10, 0), twist=8))
    # tunnel-side warm key on his face, cool rim from the pitch
    light('AREA', (-0.8, -45.5, 2.2), (hx, hy, 1.05), 160, '#fff0dc', 1.5, name='Key')
    light('AREA', (1.8, -38.5, 3.5), (hx, hy, 1.2), 500, '#e8eeff', 3, name='Rim')
    # cool spill from the floodlit pitch into the tunnel mouth
    light('AREA', (0, Y0 + 1.5, TH + 0.6), (0, Y0 - 4, 0), 900, '#dfe7ff', 3.5, name='Spill')
    if kind == 'banner':
        camera((-1.25, -48.6, 1.15), (0.95, -40.0, 1.15), lens=22, fstop=4.0, focus=(hx, hy, 1.0),
               shift=(-0.19, 0.0))
    else:
        camera((-0.7, -46.9, 1.05), (0.55, -40.0, 1.15), lens=28, fstop=3.5, focus=(hx, hy, 1.0),
               shift=(-0.03, 0.03))
