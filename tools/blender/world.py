"""Environment generators: pitch, goal, ball, stadium + crowd, sky/outside, rain."""
import bpy, bmesh, math, random
from mathutils import Vector, Matrix, Euler
from lib import *  # noqa

PL, PW = 105.0, 68.0


# ---------------------------------------------------------------- pitch

def grass_mat(wet=False, c1='#4f9a35', c2='#62ad42', name=None):
    name = name or 'GRASS_%s_%s_%d' % (c1, c2, wet)

    def b(nt, bsdf):
        tc = nt.nodes.new('ShaderNodeTexCoord')
        sep = nt.nodes.new('ShaderNodeSeparateXYZ')
        nt.links.new(tc.outputs['Object'], sep.inputs[0])
        d = nt.nodes.new('ShaderNodeMath'); d.operation = 'DIVIDE'; d.inputs[1].default_value = 5.25
        nt.links.new(sep.outputs['X'], d.inputs[0])
        mo = nt.nodes.new('ShaderNodeMath'); mo.operation = 'FLOORED_MODULO'; mo.inputs[1].default_value = 2
        nt.links.new(d.outputs[0], mo.inputs[0])
        st = nt.nodes.new('ShaderNodeMath'); st.operation = 'GREATER_THAN'; st.inputs[1].default_value = 0.999
        nt.links.new(mo.outputs[0], st.inputs[0])
        noise = nt.nodes.new('ShaderNodeTexNoise'); noise.inputs['Scale'].default_value = 0.35
        noise.inputs['Detail'].default_value = 4
        nt.links.new(tc.outputs['Object'], noise.inputs['Vector'])
        mix = nt.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'
        mix.inputs[6].default_value = hexlin(c1) + (1,)
        mix.inputs[7].default_value = hexlin(c2) + (1,)
        nt.links.new(st.outputs[0], mix.inputs[0])
        # subtle large-scale variation
        mix2 = nt.nodes.new('ShaderNodeMix'); mix2.data_type = 'RGBA'; mix2.blend_type = 'MULTIPLY'
        mix2.inputs[0].default_value = 0.25
        nt.links.new(mix.outputs[2], mix2.inputs[6])
        nt.links.new(noise.outputs['Color'], mix2.inputs[7])
        nt.links.new(mix2.outputs[2], bsdf.inputs['Base Color'])
        # fine bump
        n2 = nt.nodes.new('ShaderNodeTexNoise'); n2.inputs['Scale'].default_value = 60
        nt.links.new(tc.outputs['Object'], n2.inputs['Vector'])
        bump = nt.nodes.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = 0.25
        nt.links.new(n2.outputs['Fac'], bump.inputs['Height'])
        nt.links.new(bump.outputs['Normal'], bsdf.inputs['Normal'])
        bsdf.inputs['Roughness'].default_value = 0.28 if wet else 0.85
        bsdf.inputs['Specular IOR Level'].default_value = 0.6 if wet else 0.2
    return node_mat(name, b)


def pitch(wet=False, lines=True, size=(140, 100), grass=None):
    g = grass or grass_mat(wet)
    p = plane(g, size, (0, 0, 0), name='Pitch')
    if lines:
        pitch_lines()
    return p


def pitch_lines():
    lm = mat('#f4f4ef', rough=0.7, name='LINE')
    w = 0.12; t = 0.012
    hl, hw = PL / 2, PW / 2

    def seg(x0, y0, x1, y1):
        cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
        L = math.hypot(x1 - x0, y1 - y0)
        ang = math.degrees(math.atan2(y1 - y0, x1 - x0))
        rbox(lm, (L + w, w, t), (cx, cy, t / 2), (0, 0, ang), bevel=0.0, name='Line')
    seg(-hl, -hw, hl, -hw); seg(-hl, hw, hl, hw)
    seg(-hl, -hw, -hl, hw); seg(hl, -hw, hl, hw)
    seg(0, -hw, 0, hw)
    torus(lm, 9.15, w / 2, (0, 0, 0.0), scale=(1, 1, 0.1), seg=96, rseg=6, name='Circle')
    for sx in (1, -1):
        x = hl * sx
        seg(x, -20.16, x - 16.5 * sx, -20.16); seg(x, 20.16, x - 16.5 * sx, 20.16)
        seg(x - 16.5 * sx, -20.16, x - 16.5 * sx, 20.16)
        seg(x, -9.16, x - 5.5 * sx, -9.16); seg(x, 9.16, x - 5.5 * sx, 9.16)
        seg(x - 5.5 * sx, -9.16, x - 5.5 * sx, 9.16)
        cylinder(lm, 0.15, t, (x - 11 * sx, 0, t / 2), name='Spot')
    cylinder(lm, 0.15, t, (0, 0, t / 2), name='Spot')


# ---------------------------------------------------------------- goal / ball

def goal(x=PL / 2, facing=-1, bulge=None, net_col='#f2f2ee', post_col='#fbfbf8'):
    """goal on goal line x; facing -1 means opening faces -X (right-hand goal).
    bulge: (y, z, depth) pushes the net back around that point."""
    pm = mat(post_col, rough=0.3, spec=0.6, name='POST')
    nm = mat(net_col, rough=0.8, name='NET')
    W, H, D = 7.32, 2.44, 2.0
    r = 0.06
    back = -facing  # net extends behind line, away from pitch
    root = empty('Goal', (x, 0, 0))
    for y in (-W / 2, W / 2):
        cylinder(pm, r, H, (0, y, H / 2), parent=root, name='Post')
    cylinder(pm, r, W + 2 * r, (0, 0, H), (90, 0, 0), parent=root, name='Bar')
    # back support frame (thin)
    fm = mat('#d8d8d4', rough=0.4, name='FRAME')
    for y in (-W / 2, W / 2):
        cylinder(fm, 0.025, D, (back * D / 2, y, 0.02), (0, 90, 0), parent=root, name='Frame')
        cylinder(fm, 0.025, math.hypot(D * 0.6, H), (back * D * 0.3 + back * 0.0, y, H / 2),
                 (0, back * math.degrees(math.atan2(D * 0.6, H)), 0), parent=root, name='Strut')

    def net_fill(bm):
        nu, nv = 44, 24
        grid = []
        for i in range(nu + 1):
            y = -W / 2 + W * i / nu
            row = []
            for j in range(nv + 1):
                t = j / nv
                # profile: from crossbar (0,H) -> back top (0.6D, H*0.95) -> back bottom (D, 0)
                if t < 0.35:
                    tt = t / 0.35
                    px, pz = D * 0.6 * tt, H - 0.1 * tt
                else:
                    tt = (t - 0.35) / 0.65
                    px, pz = D * 0.6 + D * 0.4 * tt, (H - 0.1) * (1 - tt)
                px += 0.12 * math.sin(math.pi * i / nu) * math.sin(math.pi * t)  # slack
                if bulge:
                    by, bz, bd = bulge
                    dd = math.hypot(y - by, pz - bz)
                    px += bd * math.exp(-(dd / 0.9) ** 2)
                row.append(bm.verts.new((back * px, y, pz)))
            grid.append(row)
        for i in range(nu):
            for j in range(nv):
                bm.faces.new((grid[i][j], grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1]))
        # sides
        for y in (-W / 2, W / 2):
            sv = []
            n = 12
            for i in range(n + 1):
                col = []
                for j in range(n + 1):
                    u = i / n; v = j / n
                    # triangle-ish side: x from 0..D , z limited by profile
                    px = D * u
                    ztop = H - 0.1 * min(1, px / (D * 0.6)) if px < D * 0.6 else (H - 0.1) * (1 - (px - D * 0.6) / (D * 0.4))
                    zz = ztop * v
                    col.append(bm.verts.new((back * px, y, zz)))
                sv.append(col)
            for i in range(n):
                for j in range(n):
                    bm.faces.new((sv[i][j], sv[i + 1][j], sv[i + 1][j + 1], sv[i][j + 1]))
    me = mesh_from_fn('net', net_fill, smooth=False)
    net = obj('Net', me, nm, (0, 0, 0), parent=root)
    add_mod(net, 'WIREFRAME', thickness=0.014, use_replace=True)
    return root


def ball_mat():
    def b(nt, bsdf):
        tc = nt.nodes.new('ShaderNodeTexCoord')
        vor = nt.nodes.new('ShaderNodeTexVoronoi'); vor.inputs['Scale'].default_value = 3.2
        nt.links.new(tc.outputs['Object'], vor.inputs['Vector'])
        vor2 = nt.nodes.new('ShaderNodeTexVoronoi'); vor2.feature = 'DISTANCE_TO_EDGE'
        vor2.inputs['Scale'].default_value = 3.2
        nt.links.new(tc.outputs['Object'], vor2.inputs['Vector'])
        gt = nt.nodes.new('ShaderNodeMath'); gt.operation = 'GREATER_THAN'; gt.inputs[1].default_value = 0.72
        sepc = nt.nodes.new('ShaderNodeSeparateColor')
        nt.links.new(vor.outputs['Color'], sepc.inputs[0])
        nt.links.new(sepc.outputs[0], gt.inputs[0])
        seam = nt.nodes.new('ShaderNodeMath'); seam.operation = 'LESS_THAN'; seam.inputs[1].default_value = 0.04
        nt.links.new(vor2.outputs['Distance'], seam.inputs[0])
        mx = nt.nodes.new('ShaderNodeMath'); mx.operation = 'MAXIMUM'
        nt.links.new(gt.outputs[0], mx.inputs[0]); nt.links.new(seam.outputs[0], mx.inputs[1])
        mix = nt.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'
        mix.inputs[6].default_value = hexlin('#f7f6f2') + (1,)
        mix.inputs[7].default_value = hexlin('#24262b') + (1,)
        nt.links.new(mx.outputs[0], mix.inputs[0])
        nt.links.new(mix.outputs[2], bsdf.inputs['Base Color'])
        bsdf.inputs['Roughness'].default_value = 0.35
        bsdf.inputs['Coat Weight'].default_value = 0.4
    return node_mat('BALL', b)


def ball(loc, r=0.11, parent=None):
    o = sphere(ball_mat(), loc, r, parent=parent, name='Ball')
    return o


# ---------------------------------------------------------------- crowd + stands

def crowd_body_mat(keyfrac=0.62, name='CROWD'):
    a = keyfrac * 0.6; b = keyfrac
    stops = [(0.0, KEY_P), (a, KEY_S), (b, '#f2f0ea'), (b + (1 - b) * 0.3, '#3a3d44'),
             (b + (1 - b) * 0.55, '#27324a'), (b + (1 - b) * 0.8, '#8a8378')]
    return random_color_mat(name + '_%.2f' % keyfrac, stops, rough=0.7)


def crowd_skin_mat():
    def b(nt, bsdf):
        oi = nt.nodes.new('ShaderNodeObjectInfo')
        m1 = nt.nodes.new('ShaderNodeMath'); m1.operation = 'MULTIPLY'; m1.inputs[1].default_value = 17.31
        nt.links.new(oi.outputs['Random'], m1.inputs[0])
        fr = nt.nodes.new('ShaderNodeMath'); fr.operation = 'FRACT'
        nt.links.new(m1.outputs[0], fr.inputs[0])
        cr = ramp(nt, [(i / len(SKINS), c) for i, c in enumerate(SKINS)], 'CONSTANT')
        nt.links.new(fr.outputs[0], cr.inputs[0])
        nt.links.new(cr.outputs[0], bsdf.inputs['Base Color'])
        bsdf.inputs['Roughness'].default_value = 0.55
    return node_mat('CROWD_SKIN', b)


def crowd_person_mesh(arms='down', keyfrac=0.62, scarf=False):
    k = ('crowd', arms, keyfrac, scarf)
    from lib import _MESH
    if k in _MESH:
        return _MESH[k]
    bm = bmesh.new()
    bm_capsule(bm, 0.19, 0.22, 12, 8, Matrix.Translation((0, 0, 0.42)) @ Matrix.Diagonal((1, 0.8, 1, 1)), 0)
    bm_sphere(bm, 0.16, 14, 8, Matrix.Translation((0, 0, 0.86)), 1)
    bm_sphere(bm, 0.165, 10, 6, Matrix.Translation((0, 0.03, 0.9)) @ Matrix.Diagonal((1, 1, 0.75, 1)), 2)
    if arms == 'up':
        for sx in (1, -1):
            m = Matrix.Translation((0.2 * sx, 0, 0.82)) @ Matrix.Rotation(math.radians(-25 * sx), 4, 'Y')
            bm_capsule(bm, 0.055, 0.3, 8, 6, m, 0)
            bm_sphere(bm, 0.06, 8, 6, Matrix.Translation((0.27 * sx, 0, 1.03)), 1)
        if scarf:
            bm_capsule(bm, 0.035, 0.5, 8, 6, Matrix.Translation((0, -0.02, 1.07)) @ Matrix.Rotation(math.radians(90), 4, 'Y'), 3)
    elif arms == 'clap':
        for sx in (1, -1):
            m = Matrix.Translation((0.12 * sx, -0.12, 0.62)) @ Matrix.Rotation(math.radians(55), 4, 'X') @ Matrix.Rotation(math.radians(20 * sx), 4, 'Y')
            bm_capsule(bm, 0.05, 0.2, 8, 6, m, 0)
        bm_sphere(bm, 0.07, 8, 6, Matrix.Translation((0, -0.27, 0.74)), 1)
    me = _mesh_from_bm_pub(bm, 'crowd')
    me.materials.append(crowd_body_mat(keyfrac))
    me.materials.append(crowd_skin_mat())
    me.materials.append(mat('#2a211b', 0.7, name='CROWD_HAIR'))
    me.materials.append(stripes_mat('X', 0.06))
    _MESH[k] = me
    return me


def _mesh_from_bm_pub(bm, name):
    from lib import _mesh_from_bm
    return _mesh_from_bm(bm, name)


def seat_mat(mode='key'):
    """mode key: sections of primary with secondary bands by instance location; grey: neutral."""
    if mode == 'grey':
        return mat('#6d7279', 0.6, name='SEAT_GREY')

    def b(nt, bsdf):
        oi = nt.nodes.new('ShaderNodeObjectInfo')
        sep = nt.nodes.new('ShaderNodeSeparateXYZ')
        nt.links.new(oi.outputs['Location'], sep.inputs[0])
        # band by height (z) -> secondary band every few rows, plus primary
        d = nt.nodes.new('ShaderNodeMath'); d.operation = 'DIVIDE'; d.inputs[1].default_value = 2.7
        nt.links.new(sep.outputs['Z'], d.inputs[0])
        mo = nt.nodes.new('ShaderNodeMath'); mo.operation = 'FLOORED_MODULO'; mo.inputs[1].default_value = 3
        nt.links.new(d.outputs[0], mo.inputs[0])
        gt = nt.nodes.new('ShaderNodeMath'); gt.operation = 'GREATER_THAN'; gt.inputs[1].default_value = 1.999
        nt.links.new(mo.outputs[0], gt.inputs[0])
        mix = nt.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'
        mix.inputs[6].default_value = KEY_P + (1,)
        mix.inputs[7].default_value = KEY_S + (1,)
        nt.links.new(gt.outputs[0], mix.inputs[0])
        nt.links.new(mix.outputs[2], bsdf.inputs['Base Color'])
        bsdf.inputs['Roughness'].default_value = 0.45
        bsdf.inputs['Specular IOR Level'].default_value = 0.4
    return node_mat('SEAT_KEY', b)


def seat_mesh(mode='key'):
    from lib import _MESH, _mesh_from_bm
    k = ('seat', mode)
    if k in _MESH:
        return _MESH[k]
    bm = bmesh.new()
    bm_capsule(bm, 0.07, 0.3, 10, 6, Matrix.Translation((0, 0, 0.42)) @ Matrix.Rotation(math.radians(90), 4, 'Y')
               @ Matrix.Diagonal((1, 2.2, 1, 1)), 0)
    bm_capsule(bm, 0.06, 0.3, 10, 6, Matrix.Translation((0, 0.2, 0.62)) @ Matrix.Rotation(math.radians(90), 4, 'Y')
               @ Matrix.Diagonal((2.4, 1, 1, 1)), 0)
    me = _mesh_from_bm(bm, 'seat')
    me.materials.append(seat_mat(mode))
    _MESH[k] = me
    return me


def stand(length, rows=16, step_h=0.42, step_d=0.8, base_h=1.2, x=0, y=0, rot=0, density=0.85,
          crowd='mixed', seats='key', rng=None, keyfrac=0.62, roof=True, roof_lights=False, name='Stand',
          concrete='#7c8189', gap=0.62):
    """Stand along local X, rising toward +Y (local). Placed at (x,y) rotated rot (deg)."""
    rng = rng or random.Random(11)
    root = empty(name, (x, y, 0), (0, 0, rot))
    cm = mat(concrete, 0.8, name='CONCRETE_' + concrete)

    def fill(bm):
        prof = [(0, 0), (0, base_h)]
        for i in range(rows):
            z = base_h + i * step_h
            yy = i * step_d
            prof.append((yy + step_d, z))
            prof.append((yy + step_d, z + step_h))
        top_y = rows * step_d
        prof.append((top_y + 1.0, base_h + rows * step_h))
        prof.append((top_y + 1.0, 0))
        L = length / 2
        a = [bm.verts.new((-L, py, pz)) for py, pz in prof]
        b = [bm.verts.new((L, py, pz)) for py, pz in prof]
        for i in range(len(prof) - 1):
            bm.faces.new((a[i], a[i + 1], b[i + 1], b[i]))
        bm.faces.new(list(reversed(a)))
        bm.faces.new(b)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = mesh_from_fn('standmesh', fill, smooth=False)
    obj('StandBody', me, cm, (0, 0, 0), parent=root)
    # front wall / ad boards in key colours (alternating panels)
    nb = int(length / 6)
    for i in range(nb):
        bx = -length / 2 + 3 + i * 6
        rbox(KP() if i % 2 == 0 else KS(), (5.8, 0.15, 0.9), (bx, -2.2, 0.45), bevel=0.04, parent=root,
             name='Board')
    seat_pts, crowd_pts, crowd_up = [], [], []
    for r_ in range(rows):
        z = base_h + r_ * step_h
        yy = r_ * step_d + 0.35
        n = int(length / gap)
        for i in range(n):
            px = -length / 2 + (i + 0.5) * gap + rng.uniform(-0.02, 0.02)
            seat_pts.append((px, yy, z))
            if crowd != 'empty' and rng.random() < density:
                pt = (px + rng.uniform(-0.06, 0.06), yy - 0.05 + rng.uniform(-0.05, 0.05), z + 0.05)
                if crowd == 'cheer' or (crowd == 'mixed' and rng.random() < 0.35):
                    crowd_up.append(pt)
                else:
                    crowd_pts.append(pt)
    sp = point_cloud(name + '_seatpts', seat_pts); sp.parent = root
    instance_on(sp, obj('Seat', seat_mesh(seats), None))
    if crowd_pts:
        cp = point_cloud(name + '_crowd', crowd_pts); cp.parent = root
        arms = 'clap' if crowd == 'clap' else 'down'
        instance_on(cp, obj('Fan', crowd_person_mesh(arms, keyfrac), None))
    if crowd_up:
        cu = point_cloud(name + '_crowdup', crowd_up); cu.parent = root
        instance_on(cu, obj('FanUp', crowd_person_mesh('up', keyfrac, scarf=True), None))
    top_z = base_h + rows * step_h
    if roof:
        rm = mat('#3a3f47', 0.6, name='ROOF')
        rbox(rm, (length + 2, rows * step_d + 6, 0.5), (0, rows * step_d / 2 - 1, top_z + 5.5),
             (-6, 0, 0), bevel=0.2, parent=root, name='Roof')
        # back wall
        rbox(rm, (length + 2, 0.4, 6), (0, rows * step_d + 1, top_z + 3), bevel=0.1, parent=root, name='BackWall')
        if roof_lights:
            em = emissive('#fff8ec', 25, name='ROOFLIGHT')
            for i in range(int(length / 8)):
                rbox(em, (3.0, 0.5, 0.3), (-length / 2 + 4 + i * 8, -2.3, top_z + 4.9), bevel=0.05, parent=root,
                     name='RoofLamp')
        # support pillars
        for i in range(int(length / 20) + 1):
            cylinder(rm, 0.18, 6, (-length / 2 + i * 20, rows * step_d, top_z + 3), parent=root, name='Pillar')
    return root


def stadium(margin=6, rows=16, density=0.85, crowd='mixed', seats='key', roof=True, roof_lights=False,
            towers=False, keyfrac=0.62, sides=('n', 's', 'e', 'w'), rng=None, outside=True):
    rng = rng or random.Random(5)
    out = []
    hl, hw = PL / 2, PW / 2
    if 'n' in sides:
        out.append(stand(PL + 16, rows, x=0, y=hw + margin, rot=0, density=density, crowd=crowd, seats=seats,
                         rng=rng, roof=roof, roof_lights=roof_lights, keyfrac=keyfrac, name='StandN'))
    if 's' in sides:
        out.append(stand(PL + 16, rows, x=0, y=-hw - margin, rot=180, density=density, crowd=crowd, seats=seats,
                         rng=rng, roof=roof, roof_lights=roof_lights, keyfrac=keyfrac, name='StandS'))
    if 'e' in sides:
        out.append(stand(PW + 12, rows, x=hl + margin, y=0, rot=-90, density=density, crowd=crowd, seats=seats,
                         rng=rng, roof=roof, roof_lights=roof_lights, keyfrac=keyfrac, name='StandE'))
    if 'w' in sides:
        out.append(stand(PW + 12, rows, x=-hl - margin, y=0, rot=90, density=density, crowd=crowd, seats=seats,
                         rng=rng, roof=roof, roof_lights=roof_lights, keyfrac=keyfrac, name='StandW'))
    # corner fillers
    cm = mat('#7c8189', 0.8, name='CONCRETE_#7c8189')
    for sx in (1, -1):
        for sy in (1, -1):
            rbox(cm, (16, 16, rows * 0.42 + 1.2), (sx * (hl + margin + 6), sy * (hw + margin + 6),
                                                    (rows * 0.42 + 1.2) / 2), (0, 0, 45), bevel=0.3,
                 name='Corner')
    if towers:
        for sx in (1, -1):
            for sy in (1, -1):
                floodlight_tower((sx * (hl + margin + 14), sy * (hw + margin + 14), 0))
    # running track / surround ground
    plane(mat('#3f4a3b', 0.9, name='SURROUND'), (400, 400), (0, 0, -0.02), name='Ground')
    return out


def floodlight_tower(pos, h=38, lit=True):
    pm = mat('#5c626b', 0.5, metal=0.6, name='TOWER')
    x, y, _ = pos
    cylinder(pm, 0.5, h, (x, y, h / 2), name='TowerPole')
    head = empty('TowerHead', (x, y, h))
    d = Vector((-x, -y, -h * 0.8)).normalized()
    head.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
    rbox(pm, (7, 0.5, 4.5), (0, 0, 0), bevel=0.1, parent=head, name='TowerFrame')
    if lit:
        em = emissive('#fffaf0', 30, name='FLOODLAMP')
        for i in range(5):
            for j in range(3):
                cylinder(em, 0.45, 0.2, (-2.6 + i * 1.3, 0, -1.3 + j * 1.3), (0, 0, 0), parent=head, name='Lamp',
                         verts=16).rotation_euler = (0, 0, 0)
    return head


def trees(n, region, rng=None, avoid=None, col=('#3f6e2c', '#4f7f34', '#5d7a2e'), scale=(0.8, 1.4)):
    rng = rng or random.Random(9)
    tm = mat('#5a4030', 0.8, name='TRUNK')
    for i in range(n):
        x = rng.uniform(*region[0]); y = rng.uniform(*region[1])
        if avoid and avoid(x, y):
            continue
        s = rng.uniform(*scale)
        cylinder(tm, 0.25 * s, 3 * s, (x, y, 1.5 * s), name='Trunk', verts=10)
        lm = mat(rng.choice(col), 0.8, name='LEAF_' + rng.choice(col))
        for k in range(3):
            sphere(lm, (x + rng.uniform(-0.8, 0.8) * s, y + rng.uniform(-0.8, 0.8) * s, (3.5 + k * 0.9) * s),
                   (1.9 - k * 0.4) * s, name='Leaf')


def rain(n=2500, region=((-8, 8), (-4, 12), (0, 7)), rng=None, length=0.35, tilt=8):
    rng = rng or random.Random(21)
    rm = mat('#dfe6ef', 0.1, alpha=0.35, name='RAIN')
    me = capsule_mesh(0.006, length, 6, 4)
    pts = [(rng.uniform(*region[0]), rng.uniform(*region[1]), rng.uniform(*region[2])) for _ in range(n)]
    pc = point_cloud('RainPts', pts)
    drop = obj('Drop', me, rm, (0, 0, 0), (tilt, 0, 0))
    instance_on(pc, drop)
    drop.rotation_euler = (math.radians(tilt), 0, 0)
    return pc


def ad_boards(y, x0, x1, h=0.9, z=0, every=6, rot=0, name='Ads'):
    root = empty(name, (0, y, 0), (0, 0, rot))
    n = int((x1 - x0) / every)
    for i in range(n):
        rbox(KP() if i % 2 == 0 else KS(), (every - 0.15, 0.2, h), (x0 + every / 2 + i * every, 0, z + h / 2),
             bevel=0.05, parent=root, name='Ad')
    return root


def bench_dugout(x, y, rot=0):
    gm = mat('#c9d2dc', 0.05, alpha=0.3, name='GLASS')
    fm = mat('#30353d', 0.5, name='DUGFRAME')
    root = empty('Dugout', (x, y, 0), (0, 0, rot))
    rbox(fm, (6, 1.6, 0.15), (0, 0, 2.2), bevel=0.05, parent=root)
    rbox(gm, (6, 0.05, 2.0), (0, 0.8, 1.1), bevel=0.01, parent=root)
    for i in range(6):
        rbox(KP(), (0.7, 0.7, 0.9), (-2.5 + i, 0.2, 0.45), bevel=0.15, parent=root)
    return root
