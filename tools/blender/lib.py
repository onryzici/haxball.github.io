"""Shared Blender toolkit for Toparlak Lig news art.

Core: scene/render setup, safe materials (enforces the key-colour contract),
bmesh primitives, bean footballer generator with poses, lights, camera.
Run only in background mode (blender -b --factory-startup -P render.py -- ...).
"""
import bpy, bmesh, math, random, colorsys
from mathutils import Vector, Euler, Matrix

R = math.radians
KEY_P = (1.0, 0.0, 1.0)   # #FF00FF -> club primary
KEY_S = (0.0, 1.0, 1.0)   # #00FFFF -> club secondary

# ---------------------------------------------------------------- colour utils

def _s2l(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hexlin(h):
    h = h.lstrip('#')
    return tuple(_s2l(int(h[i:i + 2], 16) / 255.0) for i in (0, 2, 4))


def hue_ok(hexcol, sat_limit=0.35):
    h = hexcol.lstrip('#')
    r, g, b = (int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4))
    hh, s, v = colorsys.rgb_to_hsv(r, g, b)
    hd = hh * 360
    bad = s > sat_limit and (270 <= hd <= 330 or 165 <= hd <= 200)
    return not bad


def check_hex(hexcol, what=''):
    if not hue_ok(hexcol):
        raise ValueError('forbidden key-like hue on non-key surface %s %s' % (what, hexcol))


# ---------------------------------------------------------------- scene setup

def setup(w=960, h=540, samples=64, exposure=0.0, seed=0):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    random.seed(seed)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    try:
        prefs = bpy.context.preferences.addons['cycles'].preferences
        prefs.compute_device_type = 'METAL'
        prefs.get_devices()
        for d in prefs.devices:
            d.use = (d.type != 'CPU')
        sc.cycles.device = 'GPU'
    except Exception as e:
        print('GPU setup failed', e)
    cy = sc.cycles
    cy.samples = samples
    cy.use_adaptive_sampling = True
    cy.adaptive_threshold = 0.02
    cy.use_denoising = True
    try:
        cy.denoiser = 'OPENIMAGEDENOISE'
    except Exception:
        pass
    cy.max_bounces = 6
    cy.diffuse_bounces = 3
    cy.glossy_bounces = 2
    cy.transmission_bounces = 4
    cy.transparent_max_bounces = 8
    cy.volume_bounces = 0
    cy.caustics_reflective = False
    cy.caustics_refractive = False
    cy.blur_glossy = 1.0
    try:
        cy.sample_clamp_indirect = 4.0
    except Exception:
        pass
    sc.render.resolution_x = w
    sc.render.resolution_y = h
    sc.render.resolution_percentage = 100
    sc.render.film_transparent = False
    vs = sc.view_settings
    vs.view_transform = 'Standard'
    vs.look = 'None'
    vs.exposure = exposure
    vs.gamma = 1.0
    sc.render.use_motion_blur = False
    return sc


# ---------------------------------------------------------------- materials
_MATS = {}


def _new_mat(name):
    m = bpy.data.materials.new(name)
    try:
        m.use_nodes = True
    except Exception:
        pass
    return m


def _bsdf(m):
    return next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')


def _set(b, name, val):
    if name in b.inputs:
        b.inputs[name].default_value = val


def mat(hexcol, rough=0.5, metal=0.0, spec=0.5, coat=0.0, alpha=1.0,
        emit=0.0, sss=0.0, name=None, check=True, transmission=0.0):
    key = name or ('M_%s_%.2f_%.2f_%.2f_%.2f_%.2f_%.2f' % (hexcol, rough, metal, spec, coat, alpha, emit))
    if key in _MATS:
        return _MATS[key]
    if check:
        check_hex(hexcol, key)
    m = _new_mat(key)
    b = _bsdf(m)
    col = hexlin(hexcol) + (1.0,)
    _set(b, 'Base Color', col)
    _set(b, 'Roughness', rough)
    _set(b, 'Metallic', metal)
    _set(b, 'Specular IOR Level', spec)
    _set(b, 'Coat Weight', coat)
    _set(b, 'Coat Roughness', 0.15)
    _set(b, 'Transmission Weight', transmission)
    if sss > 0:
        _set(b, 'Subsurface Weight', sss)
        _set(b, 'Subsurface Radius', (0.4, 0.15, 0.08))
        _set(b, 'Subsurface Scale', 0.03)
    if emit > 0:
        _set(b, 'Emission Color', col)
        _set(b, 'Emission Strength', emit)
    if alpha < 1.0:
        _set(b, 'Alpha', alpha)
        try:
            m.surface_render_method = 'BLENDED'
        except Exception:
            pass
    m.diffuse_color = col
    _MATS[key] = m
    return m


def key_mat(which='P', rough=0.6):
    name = 'KEY_%s_%.2f' % (which, rough)
    if name in _MATS:
        return _MATS[name]
    m = _new_mat(name)
    b = _bsdf(m)
    c = KEY_P if which == 'P' else KEY_S
    _set(b, 'Base Color', c + (1.0,))
    _set(b, 'Roughness', rough)
    _set(b, 'Specular IOR Level', 0.25)
    m.diffuse_color = c + (1.0,)
    _MATS[name] = m
    return m


def KP():
    return key_mat('P')


def KS():
    return key_mat('S')


def emissive(hexcol, strength=4.0, name=None):
    key = name or 'E_%s_%.1f' % (hexcol, strength)
    if key in _MATS:
        return _MATS[key]
    check_hex(hexcol, key)
    m = _new_mat(key)
    nt = m.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Color'].default_value = hexlin(hexcol) + (1,)
    em.inputs['Strength'].default_value = strength
    nt.links.new(em.outputs[0], out.inputs['Surface'])
    _MATS[key] = m
    return m


def key_emissive(which='P', strength=1.0):
    """Self-lit key colour (screens/LED boards). Keeps exact hue."""
    key = 'KEYE_%s_%.2f' % (which, strength)
    if key in _MATS:
        return _MATS[key]
    m = _new_mat(key)
    nt = m.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Color'].default_value = (KEY_P if which == 'P' else KEY_S) + (1,)
    em.inputs['Strength'].default_value = strength
    nt.links.new(em.outputs[0], out.inputs['Surface'])
    _MATS[key] = m
    return m


def node_mat(name, builder):
    """builder(nt, bsdf) wires custom nodes into the principled BSDF."""
    if name in _MATS:
        return _MATS[name]
    m = _new_mat(name)
    nt = m.node_tree
    b = _bsdf(m)
    builder(nt, b)
    _MATS[name] = m
    return m


def ramp(nt, stops, interp='LINEAR'):
    cr = nt.nodes.new('ShaderNodeValToRGB')
    cr.color_ramp.interpolation = interp
    els = cr.color_ramp.elements
    while len(els) > len(stops):
        els.remove(els[-1])
    while len(els) < len(stops):
        els.new(0.5)
    for el, (pos, col) in zip(els, stops):
        el.position = pos
        if isinstance(col, str):
            check_hex(col, 'ramp')
            el.color = hexlin(col) + (1,)
        else:
            el.color = tuple(col) + (1,)
    return cr


def stripes_mat(axis='X', width=0.09, base='P', stripe='S', rough=0.6):
    """Vertical stripe kit: alternates key colours along object local axis."""
    name = 'STRIPE_%s_%.3f_%s%s' % (axis, width, base, stripe)

    def b(nt, bsdf):
        tc = nt.nodes.new('ShaderNodeTexCoord')
        sep = nt.nodes.new('ShaderNodeSeparateXYZ')
        nt.links.new(tc.outputs['Object'], sep.inputs[0])
        mth = nt.nodes.new('ShaderNodeMath'); mth.operation = 'DIVIDE'
        mth.inputs[1].default_value = width
        nt.links.new(sep.outputs[axis], mth.inputs[0])
        mo = nt.nodes.new('ShaderNodeMath'); mo.operation = 'FLOORED_MODULO'
        mo.inputs[1].default_value = 2.0
        nt.links.new(mth.outputs[0], mo.inputs[0])
        st = nt.nodes.new('ShaderNodeMath'); st.operation = 'GREATER_THAN'
        st.inputs[1].default_value = 1.0
        nt.links.new(mo.outputs[0], st.inputs[0])
        mix = nt.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'
        mix.inputs[6].default_value = (KEY_P if base == 'P' else KEY_S) + (1,)
        mix.inputs[7].default_value = (KEY_P if stripe == 'P' else KEY_S) + (1,)
        nt.links.new(st.outputs[0], mix.inputs[0])
        nt.links.new(mix.outputs[2], bsdf.inputs['Base Color'])
        bsdf.inputs['Roughness'].default_value = rough
        bsdf.inputs['Specular IOR Level'].default_value = 0.25
    return node_mat(name, b)


def random_color_mat(name, stops, rough=0.6, source='Random', spec=0.3):
    """Per-object/instance random colour (Object Info). stops: [(pos, hex|KEY tuple)]."""
    def b(nt, bsdf):
        oi = nt.nodes.new('ShaderNodeObjectInfo')
        cr = ramp(nt, stops, 'CONSTANT')
        nt.links.new(oi.outputs[source], cr.inputs[0])
        nt.links.new(cr.outputs[0], bsdf.inputs['Base Color'])
        bsdf.inputs['Roughness'].default_value = rough
        bsdf.inputs['Specular IOR Level'].default_value = spec
    return node_mat(name, b)


SKINS = ['#f2c7a5', '#e0a985', '#c98d66', '#a66d4b', '#7d4f35', '#5c3a28', '#eab48f']
HAIRS = ['#2a1d16', '#1b1714', '#4a3020', '#7a5230', '#c49a5a', '#3b2a20', '#151312']


def skin_mat(hexcol):
    return mat(hexcol, rough=0.45, spec=0.35, sss=0.15, name='SKIN_' + hexcol)


def skin_random_mat():
    stops = [(i / len(SKINS), c) for i, c in enumerate(SKINS)]
    return random_color_mat('SKIN_RANDOM', stops, rough=0.5)


# ---------------------------------------------------------------- mesh primitives
_MESH = {}


def _mesh_from_bm(bm, name, smooth=True):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    if smooth:
        for p in me.polygons:
            p.use_smooth = True
    return me


def bm_sphere(bm, r=1.0, seg=32, rings=16, mtx=None, mat_index=0):
    res = bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=rings, radius=r,
                                    matrix=mtx or Matrix())
    vs = res['verts']
    for f in {f for v in vs for f in v.link_faces}:
        f.material_index = mat_index
    return vs


def bm_capsule(bm, r, length, seg=24, rings=16, mtx=None, mat_index=0):
    """capsule along Z centred at origin (total height = length + 2r)."""
    res = bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=rings, radius=r)
    vs = res['verts']
    for v in vs:
        v.co.z += (length / 2) if v.co.z > 1e-6 else (-length / 2 if v.co.z < -1e-6 else 0)
    if mtx is not None:
        bmesh.ops.transform(bm, matrix=mtx, verts=vs)
    for f in {f for v in vs for f in v.link_faces}:
        f.material_index = mat_index
    return vs


def sphere_mesh(r=1.0, seg=32, rings=16):
    k = ('sph', r, seg, rings)
    if k not in _MESH:
        bm = bmesh.new(); bm_sphere(bm, r, seg, rings)
        _MESH[k] = _mesh_from_bm(bm, 'sph')
    return _MESH[k]


def capsule_mesh(r, length, seg=24, rings=16):
    k = ('cap', round(r, 4), round(length, 4), seg)
    if k not in _MESH:
        bm = bmesh.new(); bm_capsule(bm, r, length, seg, rings)
        _MESH[k] = _mesh_from_bm(bm, 'cap')
    return _MESH[k]


def obj(name, me, m=None, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1), parent=None, coll=None):
    o = bpy.data.objects.new(name, me)
    (coll or bpy.context.scene.collection).objects.link(o)
    if parent is not None:
        o.parent = parent
    o.location = loc
    o.rotation_euler = Euler(tuple(R(a) for a in rot)) if any(abs(a) > 0 for a in rot) else Euler((0, 0, 0))
    o.scale = scale if hasattr(scale, '__len__') else (scale, scale, scale)
    if m is not None:
        if me is not None:
            if len(o.material_slots) == 0:
                me.materials.append(None)
            o.material_slots[0].link = 'OBJECT'
            o.material_slots[0].material = m
    return o


def empty(name, loc=(0, 0, 0), rot=(0, 0, 0), parent=None, scale=1.0):
    e = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(e)
    if parent is not None:
        e.parent = parent
    e.location = loc
    e.rotation_euler = Euler(tuple(R(a) for a in rot))
    e.scale = (scale, scale, scale)
    e.empty_display_size = 0.1
    return e


def sphere(m, loc=(0, 0, 0), r=1.0, scale=(1, 1, 1), rot=(0, 0, 0), parent=None, name='Sphere'):
    return obj(name, sphere_mesh(1.0), m, loc, rot, tuple(r * s for s in scale), parent)


def capsule(m, r, length, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1), parent=None, name='Capsule'):
    return obj(name, capsule_mesh(r, length), m, loc, rot, scale, parent)


def rbox(m, size=(1, 1, 1), loc=(0, 0, 0), rot=(0, 0, 0), bevel=0.05, seg=4, parent=None, name='Box'):
    """Rounded (bevelled) box with hardened normals - smooth premium look."""
    sx, sy, sz = size
    k = ('box', round(sx, 4), round(sy, 4), round(sz, 4), round(bevel, 4), seg)
    if k not in _MESH:
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1.0)
        for v in bm.verts:
            v.co.x *= sx; v.co.y *= sy; v.co.z *= sz
        bw = min(bevel, sx / 2.01, sy / 2.01, sz / 2.01)
        if bw > 0.0005:
            bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bw, segments=seg,
                            affect='EDGES', profile=0.5, clamp_overlap=True)
        me = _mesh_from_bm(bm, 'rbox', smooth=True)
        _harden(me)
        _MESH[k] = me
    return obj(name, _MESH[k], m, loc, rot, (1, 1, 1), parent)


def _harden(me):
    """custom split normals = face normals on big flat faces, smooth on bevels."""
    me.update()
    try:
        normals = []
        fn = {}
        for p in me.polygons:
            fn[p.index] = p.normal.copy()
        # area-weighted: big faces dominate corner normals
        vnorm = [Vector() for _ in me.vertices]
        for p in me.polygons:
            for vi in p.vertices:
                vnorm[vi] += p.normal * p.area
        loopn = []
        for p in me.polygons:
            for li in p.loop_indices:
                vi = me.loops[li].vertex_index
                n = vnorm[vi].normalized()
                # if this polygon is large, keep flat
                if p.area > 4 * _median_area(me):
                    n = p.normal.copy()
                loopn.append(n)
        me.normals_split_custom_set(loopn)
    except Exception as e:
        print('harden failed', e)


_MED = {}


def _median_area(me):
    if me.name not in _MED:
        a = sorted(p.area for p in me.polygons)
        _MED[me.name] = a[len(a) // 2] if a else 0
    return _MED[me.name]


def cylinder(m, r, depth, loc=(0, 0, 0), rot=(0, 0, 0), verts=32, bevel=0.0, parent=None, name='Cyl', cap=True):
    k = ('cyl', round(r, 4), round(depth, 4), verts, round(bevel, 4), cap)
    if k not in _MESH:
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=cap, cap_tris=False, segments=verts,
                              radius1=r, radius2=r, depth=depth)
        if bevel > 0:
            edges = [e for e in bm.edges if abs(abs(e.verts[0].co.z) - depth / 2) < 1e-5
                     and abs(abs(e.verts[1].co.z) - depth / 2) < 1e-5
                     and (e.verts[0].co.xy.length > r * 0.9)]
            bmesh.ops.bevel(bm, geom=edges, offset=bevel, segments=4, affect='EDGES', profile=0.5,
                            clamp_overlap=True)
        me = _mesh_from_bm(bm, 'cyl')
        _harden(me)
        _MESH[k] = me
    return obj(name, _MESH[k], m, loc, rot, (1, 1, 1), parent)


def cone(m, r1, r2, depth, loc=(0, 0, 0), rot=(0, 0, 0), verts=32, parent=None, name='Cone'):
    k = ('cone', round(r1, 4), round(r2, 4), round(depth, 4), verts)
    if k not in _MESH:
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=verts,
                              radius1=r1, radius2=r2, depth=depth)
        me = _mesh_from_bm(bm, 'cone')
        _harden(me)
        _MESH[k] = me
    return obj(name, _MESH[k], m, loc, rot, (1, 1, 1), parent)


def torus(m, R_, r, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1), arc=360, seg=48, rseg=16, parent=None,
          name='Torus'):
    k = ('tor', round(R_, 4), round(r, 4), arc, seg, rseg)
    if k not in _MESH:
        bm = bmesh.new()
        n = seg
        rings = []
        closed = arc >= 360
        cnt = n if closed else n + 1
        for i in range(cnt):
            a = R(arc) * i / n
            ring = []
            for j in range(rseg):
                b = 2 * math.pi * j / rseg
                x = (R_ + r * math.cos(b)) * math.cos(a)
                y = (R_ + r * math.cos(b)) * math.sin(a)
                z = r * math.sin(b)
                ring.append(bm.verts.new((x, y, z)))
            rings.append(ring)
        rng = range(cnt if closed else cnt - 1)
        for i in rng:
            a1 = rings[i]; a2 = rings[(i + 1) % cnt]
            for j in range(rseg):
                bm.faces.new((a1[j], a2[j], a2[(j + 1) % rseg], a1[(j + 1) % rseg]))
        if not closed:
            bm.faces.new(list(reversed(rings[0])))
            bm.faces.new(rings[-1])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        _MESH[k] = _mesh_from_bm(bm, 'torus')
    return obj(name, _MESH[k], m, loc, rot, scale, parent)


def plane(m, size=(1, 1), loc=(0, 0, 0), rot=(0, 0, 0), parent=None, name='Plane', subdiv=0):
    k = ('pl', round(size[0], 3), round(size[1], 3), subdiv)
    if k not in _MESH:
        bm = bmesh.new()
        bmesh.ops.create_grid(bm, x_segments=max(1, subdiv), y_segments=max(1, subdiv), size=0.5)
        for v in bm.verts:
            v.co.x *= size[0]; v.co.y *= size[1]
        _MESH[k] = _mesh_from_bm(bm, 'plane', smooth=False)
    return obj(name, _MESH[k], m, loc, rot, (1, 1, 1), parent)


def mesh_from_fn(name, fn, smooth=True):
    """fn(bm) fills a bmesh."""
    bm = bmesh.new()
    fn(bm)
    return _mesh_from_bm(bm, name, smooth)


def add_mod(o, kind, **kw):
    md = o.modifiers.new(kind.lower(), kind)
    for k, v in kw.items():
        setattr(md, k, v)
    return md


def subsurf(o, lv=2):
    return add_mod(o, 'SUBSURF', levels=lv, render_levels=lv)


# ---------------------------------------------------------------- bean footballer

def kit(shirt=None, sleeve=None, shorts=None, socks=None, boots=None, legs=None, collar=None):
    """kit dict of materials; defaults = home kit in key colours."""
    k = {
        'shirt': shirt or KP(),
        'sleeve': sleeve or KS(),
        'shorts': shorts or KS(),
        'socks': socks or KP(),
        'boots': boots or mat('#1c1d21', rough=0.35, spec=0.6),
        'legs': legs,       # None => skin
        'collar': collar or KS(),
    }
    return k


def away_kit(main='#f4f1ea', trim='#2b3446', shorts=None, socks=None):
    return kit(mat(main, 0.6), mat(trim, 0.6), mat(shorts or trim, 0.6), mat(socks or main, 0.6),
               collar=mat(trim, 0.6))


def tracksuit(colour='S'):
    m = KS() if colour == 'S' else (KP() if colour == 'P' else mat(colour, 0.6))
    trim = KP() if colour == 'S' else mat('#20242b', 0.6)
    return kit(m, m, m, m, legs=m, collar=trim)


DEF_POSE = dict(arm_l=(5, 10), arm_r=(5, 10), leg_l=(0, 3), leg_r=(0, 3), lean=0, side=0, twist=0,
                head=(0, 0, 0), hip=None, pelvis=(0, 0, 0))

POSES = {
    'stand': {},
    'cheer': dict(arm_l=(0, 155), arm_r=(0, 155), head=(-12, 0, 0), lean=-6),
    'cheer1': dict(arm_l=(10, 160), arm_r=(10, 25), head=(-10, 0, 5), lean=-5),
    'fist': dict(arm_l=(80, 40), arm_r=(150, 10), head=(-8, 0, 0)),
    'run': dict(arm_l=(-40, 12), arm_r=(50, 12), leg_l=(35, 0), leg_r=(-35, 0), lean=12),
    'run2': dict(arm_l=(50, 12), arm_r=(-40, 12), leg_l=(-35, 0), leg_r=(35, 0), lean=12),
    'jog': dict(arm_l=(-25, 12), arm_r=(30, 12), leg_l=(22, 0), leg_r=(-20, 0), lean=6),
    'walk': dict(arm_l=(-15, 8), arm_r=(18, 8), leg_l=(15, 0), leg_r=(-15, 0), lean=2),
    'sad': dict(arm_l=(-5, 5), arm_r=(-5, 5), head=(28, 0, 0), lean=10),
    'hands_hips': dict(arm_l=(-10, 40), arm_r=(-10, 40), head=(5, 0, 0)),
    'anthem': dict(arm_l=(0, 6), arm_r=(60, -38), head=(-4, 0, 0)),
    'lift': dict(arm_l=(170, 18), arm_r=(170, 18), head=(-20, 0, 0), lean=-8),
    'sit_grass': dict(hip=0.18, leg_l=(80, 14), leg_r=(70, 6), arm_l=(-35, 28), arm_r=(-35, 28),
                      head=(22, 0, 0), lean=-8),
    'sit_knees': dict(hip=0.18, leg_l=(115, 12), leg_r=(115, -6), arm_l=(70, -15), arm_r=(70, -15),
                      head=(30, 0, 0), lean=18),
    'sit_chair': dict(hip=0.5, leg_l=(90, 6), leg_r=(90, 6), arm_l=(55, 2), arm_r=(55, 2), head=(2, 0, 0)),
    'lie': dict(),
    'point': dict(arm_l=(5, 10), arm_r=(90, 35), head=(0, -20, 0)),
    'clap': dict(arm_l=(70, -20), arm_r=(70, -20), head=(-6, 0, 0)),
    'hold_front': dict(arm_l=(75, 8), arm_r=(75, 8)),
    'kick': dict(arm_l=(-30, 40), arm_r=(30, 40), leg_l=(0, 4), leg_r=(70, 0), lean=-10),
    'dive': dict(arm_l=(0, 160), arm_r=(0, 150), leg_l=(0, 10), leg_r=(0, 20), lean=0),
    'knee_slide': dict(hip=0.32, leg_l=(95, 10), leg_r=(-60, 5), arm_l=(0, 140), arm_r=(0, 140), lean=-18,
                       head=(-20, 0, 0)),
    'wave': dict(arm_l=(5, 10), arm_r=(0, 150), head=(-6, 0, 0)),
    'scarf_up': dict(arm_l=(10, 140), arm_r=(10, 140), head=(-14, 0, 0)),
    'shake': dict(arm_r=(80, -10), arm_l=(5, 8)),
    'flag': dict(arm_l=(10, 150), arm_r=(20, 130), head=(-14, 0, 0), lean=-4),
}


def bean(name='P', loc=(0, 0, 0), rot=0.0, pose='stand', kitd=None, skin=None, hair=None, hair_style=None,
         face='happy', scale=1.0, number=False, pose_over=None, look=None, kid=False, extra_tilt=(0, 0)):
    """Build a bean/capsule footballer. Returns dict with root and pivots.

    Faces -Y at rot=0. rot is degrees around Z.
    """
    kd = kitd or kit()
    skin = skin or random.choice(SKINS)
    hair = hair or random.choice(HAIRS)
    hair_style = hair_style if hair_style is not None else random.choice(['short', 'short', 'buzz', 'curly', 'bald', 'quiff'])
    sm = skin_mat(skin)
    hm = mat(hair, rough=0.7, spec=0.3, name='HAIR_' + hair)
    p = dict(DEF_POSE)
    p.update(POSES.get(pose, {}))
    if pose_over:
        p.update(pose_over)

    root = empty(name, loc, (extra_tilt[0], extra_tilt[1], rot), scale=scale)
    hip_h = p['hip'] if p['hip'] is not None else 0.52
    pel = empty(name + '_pelvis', (0, 0, hip_h), p['pelvis'], root)
    sphere(kd['shorts'], (0, 0, -0.01), 1, (0.24, 0.19, 0.14), parent=pel, name=name + '_shorts')

    legs = {}
    for side, sx in (('l', 1), ('r', -1)):
        fwd, out = p['leg_' + side]
        piv = empty(name + '_hip' + side, (0.11 * sx, 0, -0.05), (0, 0, 0), pel)
        piv.rotation_euler = Euler((R(-fwd), R(-out * sx), 0))
        lm = kd['legs'] or sm
        capsule(kd['shorts'], 0.086, 0.03, (0, 0, -0.05), parent=piv, name=name + '_shortleg')
        capsule(lm, 0.07, 0.16, (0, 0, -0.2), parent=piv, name=name + '_thigh')
        capsule(kd['socks'], 0.077, 0.1, (0, 0, -0.33), parent=piv, name=name + '_sock')
        sphere(kd['boots'], (0, -0.045, -0.445), 1, (0.085, 0.14, 0.065), parent=piv, name=name + '_boot')
        legs[side] = piv

    spine = empty(name + '_spine', (0, 0, 0), (p['lean'], p['side'], p['twist']), pel)
    torso_m = kd['shirt']
    capsule(torso_m, 0.235, 0.17, (0, 0, 0.255), scale=(1, 0.82, 1), parent=spine, name=name + '_torso')
    torus(kd['collar'], 0.1, 0.03, (0, 0.0, 0.47), (0, 0, 0), (1, 0.85, 1), parent=spine, name=name + '_collar')
    arms = {}
    for side, sx in (('l', 1), ('r', -1)):
        fwd, out = p['arm_' + side]
        piv = empty(name + '_sh' + side, (0.235 * sx, 0, 0.39), (0, 0, 0), spine)
        piv.rotation_euler = Euler((R(-fwd), R(-out * sx), 0), 'XYZ')
        sphere(kd['sleeve'], (0, 0, -0.02), 1, (0.085, 0.085, 0.09), parent=piv, name=name + '_shoulder')
        capsule(kd['sleeve'], 0.08, 0.06, (0, 0, -0.08), parent=piv, name=name + '_sleeve')
        capsule(kd['legs'] if (kd['legs'] is not None and kd['legs'] is kd['sleeve']) else sm, 0.058, 0.14,
                (0, 0, -0.2), parent=piv, name=name + '_arm')
        sphere(sm, (0, 0, -0.335), 1, (0.072, 0.072, 0.078), parent=piv, name=name + '_hand')
        arms[side] = piv

    hx, hz, hy = p['head']
    neck = empty(name + '_neck', (0, 0, 0.49), (hx, hy, hz), spine)
    sphere(sm, (0, 0, 0.03), 1, (0.075, 0.075, 0.08), parent=neck, name=name + '_neckm')
    head = empty(name + '_head', (0, 0, 0.27), (0, 0, 0), neck)
    HR = 0.29
    sphere(sm, (0, 0, 0), HR, (1, 0.96, 0.97), parent=head, name=name + '_skull')
    # ears
    for sx in (1, -1):
        sphere(sm, (HR * 0.96 * sx, 0.02, -0.01), 0.06, (0.6, 0.9, 1), parent=head, name=name + '_ear')
    # face
    _face(name, head, HR, face, hm, sm)
    _hair(name, head, HR, hair_style, hm)
    return dict(root=root, pelvis=pel, spine=spine, arms=arms, legs=legs, head=head, neck=neck)


def _onface(HR, ax, az, push=0.0):
    """point on the head sphere: ax=horizontal angle (deg, 0=front), az=vertical angle."""
    a = R(ax); e = R(az)
    d = Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e)))
    return d * (HR + push), d


def _face(name, head, HR, face, hm, sm):
    white = mat('#fbfaf6', rough=0.25, spec=0.6, name='EYEWHITE')
    pupil = mat('#16181c', rough=0.15, spec=0.8, name='PUPIL')
    mouth_m = mat('#5a1f1c', rough=0.5, name='MOUTH')
    for sx in (1, -1):
        pos, d = _onface(HR, 21 * sx, 8, -0.025)
        e = sphere(white, pos, 1, (0.062, 0.03, 0.078), parent=head, name=name + '_eye')
        e.rotation_euler = d.to_track_quat('-Y', 'Z').to_euler()
        lookx = 4 * sx if face != 'sad' else 0
        pos2, d2 = _onface(HR, 20 * sx + (lookx * 0.2), 6 if face != 'sad' else 3, 0.0)
        pu = sphere(pupil, pos2, 1, (0.037, 0.018, 0.048), parent=head, name=name + '_pupil')
        pu.rotation_euler = d2.to_track_quat('-Y', 'Z').to_euler()
        pos3, d3 = _onface(HR, 17 * sx, 12, 0.012)
        sphere(white, pos3, 0.012, parent=head, name=name + '_glint')
        # brows
        tilt = {'sad': 18, 'angry': -20, 'focused': -12, 'open': 6, 'happy': 4}.get(face, 0)
        bpos, bd = _onface(HR, 21 * sx, 26, 0.0)
        br = capsule(hm, 0.016, 0.07, bpos, parent=head, name=name + '_brow')
        q = bd.to_track_quat('-Y', 'Z').to_euler()
        br.rotation_euler = q
        br.rotation_euler.rotate_axis('Y', R(90 + tilt * sx))
    # nose
    npos, nd = _onface(HR, 0, -4, 0.0)
    sphere(sm, npos, 0.038, (1, 0.8, 0.9), parent=head, name=name + '_nose')
    # mouth
    if face in ('happy', 'focused'):
        mpos, md = _onface(HR, 0, -20, -0.012)
        mo = torus(mouth_m, 0.06, 0.013, mpos, (0, 0, 0), (1, 1, 1), arc=150, seg=20, rseg=8, parent=head,
                   name=name + '_mouth')
        mo.rotation_euler = md.to_track_quat('-Y', 'Z').to_euler()
        mo.rotation_euler.rotate_axis('Z', R(195))  # arc opening upwards -> smile
        if face == 'focused':
            mo.scale = (0.7, 0.35, 1)
    elif face == 'open':
        mpos, md = _onface(HR, 0, -20, -0.03)
        mo = sphere(mouth_m, mpos, 1, (0.07, 0.04, 0.06), parent=head, name=name + '_mouth')
        mo.rotation_euler = md.to_track_quat('-Y', 'Z').to_euler()
        tpos, td = _onface(HR, 0, -15, -0.018)
        sphere(white, tpos, 1, (0.05, 0.02, 0.012), parent=head, name=name + '_teeth').rotation_euler = \
            td.to_track_quat('-Y', 'Z').to_euler()
    elif face in ('sad', 'neutral'):
        mpos, md = _onface(HR, 0, -22, -0.006)
        mo = torus(mouth_m, 0.05, 0.011, mpos, (0, 0, 0), (1, 1, 1), arc=120, seg=16, rseg=8, parent=head,
                   name=name + '_mouth')
        mo.rotation_euler = md.to_track_quat('-Y', 'Z').to_euler()
        mo.rotation_euler.rotate_axis('Z', R(30 if face == 'sad' else 195))
        if face == 'neutral':
            mo.scale = (0.8, 0.2, 1)


def _hair(name, head, HR, style, hm):
    if style == 'bald':
        return
    if style in ('short', 'quiff', 'buzz'):
        sc = (1.04, 1.03, 0.82) if style != 'buzz' else (1.02, 1.01, 0.8)
        sphere(hm, (0, 0.035, 0.075), HR, sc, parent=head, name=name + '_hair')
        if style == 'quiff':
            sphere(hm, (0, -0.15, 0.22), 1, (0.17, 0.13, 0.1), (20, 0, 0), parent=head, name=name + '_quiff')
    elif style == 'curly':
        sphere(hm, (0, 0.035, 0.07), HR, (1.05, 1.04, 0.83), parent=head, name=name + '_hair')
        rnd = random.Random(hash(name) & 0xffff)
        for i in range(26):
            a = rnd.uniform(-110, 250); e = rnd.uniform(15, 80)
            if -40 < a < 40 and e < 35:
                continue
            p, d = _onface(HR * 1.02, a, e, 0)
            sphere(hm, p + Vector((0, 0.03, 0.06)), 0.075, parent=head, name=name + '_curl')
    elif style == 'long':
        sphere(hm, (0, 0.05, 0.05), HR, (1.07, 1.06, 0.9), parent=head, name=name + '_hair')
        capsule(hm, 0.2, 0.15, (0, 0.12, -0.12), scale=(1.2, 0.6, 1), parent=head, name=name + '_hairback')
    elif style == 'cap':
        cm = mat('#1f2430', rough=0.6, name='CAPMAT')
        sphere(cm, (0, 0.03, 0.08), HR, (1.06, 1.05, 0.8), parent=head, name=name + '_cap')
        sphere(cm, (0, -0.26, 0.11), 1, (0.2, 0.17, 0.025), (8, 0, 0), parent=head, name=name + '_visor')


def attach_hand(b, side, o, offset=(0, 0, -0.37), rot=(0, 0, 0)):
    """parent object to bean's hand (local to shoulder pivot)."""
    o.parent = b['arms'][side]
    o.location = offset
    o.rotation_euler = Euler(tuple(R(a) for a in rot))
    return o


def kid_bean(**kw):
    kw.setdefault('scale', 0.72)
    return bean(**kw)


# ---------------------------------------------------------------- lights / world

def light(kind, loc, target=None, energy=100, color='#ffffff', size=1.0, rot=None, name='L', spot=45,
          blend=0.3, size_y=None):
    ld = bpy.data.lights.new(name, kind)
    ld.energy = energy
    ld.color = hexlin(color) if isinstance(color, str) else color
    if kind == 'AREA':
        ld.size = size
        if size_y:
            ld.shape = 'RECTANGLE'; ld.size_y = size_y
    elif kind == 'SUN':
        ld.angle = R(size if size > 0.01 else 3)
    elif kind in ('POINT', 'SPOT'):
        ld.shadow_soft_size = size
    if kind == 'SPOT':
        ld.spot_size = R(spot); ld.spot_blend = blend
    o = bpy.data.objects.new(name, ld)
    bpy.context.scene.collection.objects.link(o)
    o.location = loc
    if target is not None:
        aim(o, target)
    elif rot is not None:
        o.rotation_euler = Euler(tuple(R(a) for a in rot))
    return o


def aim(o, target):
    d = Vector(target) - Vector(o.location)
    o.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()


def world(top='#3c6fb0', horizon='#bcd3ee', bottom='#3b3a36', strength=1.0, amb=None, amb_strength=None,
          horizon_pos=0.5):
    """Gradient sky for camera rays; separate near-neutral ambient for lighting (keeps key hues)."""
    w = bpy.data.worlds.new('W')
    bpy.context.scene.world = w
    try:
        w.use_nodes = True
    except Exception:
        pass
    nt = w.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    out = nt.nodes.new('ShaderNodeOutputWorld')
    tc = nt.nodes.new('ShaderNodeTexCoord')
    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    nt.links.new(tc.outputs['Generated'], sep.inputs[0])
    mr = nt.nodes.new('ShaderNodeMapRange')
    mr.inputs['From Min'].default_value = -1
    mr.inputs['From Max'].default_value = 1
    nt.links.new(sep.outputs['Z'], mr.inputs['Value'])
    cr = ramp(nt, [(0.0, bottom), (horizon_pos - 0.02, bottom), (horizon_pos, horizon), (1.0, top)])
    nt.links.new(mr.outputs['Result'], cr.inputs[0])
    bg = nt.nodes.new('ShaderNodeBackground')
    bg.inputs['Strength'].default_value = strength
    nt.links.new(cr.outputs[0], bg.inputs['Color'])
    bg2 = nt.nodes.new('ShaderNodeBackground')
    bg2.inputs['Color'].default_value = hexlin(amb or '#c8ccd2') + (1,)
    bg2.inputs['Strength'].default_value = amb_strength if amb_strength is not None else strength * 0.6
    lp = nt.nodes.new('ShaderNodeLightPath')
    mix = nt.nodes.new('ShaderNodeMixShader')
    nt.links.new(lp.outputs['Is Camera Ray'], mix.inputs[0])
    nt.links.new(bg2.outputs[0], mix.inputs[1])
    nt.links.new(bg.outputs[0], mix.inputs[2])
    nt.links.new(mix.outputs[0], out.inputs['Surface'])
    return w


def rig_day(sun_dir=(35, 0, 40), energy=3.2, sun_col='#fff4e4', sky=None):
    """sun_dir: (elev, unused, azimuth)."""
    el, _, az = sun_dir
    s = light('SUN', (0, 0, 20), energy=energy, color=sun_col, size=2.5, rot=(90 - el, 0, az), name='Sun')
    return s


# ---------------------------------------------------------------- camera

def camera(loc, target, lens=50, fstop=None, focus=None, sensor=36, shift=(0, 0), name='Cam'):
    cd = bpy.data.cameras.new(name)
    cd.lens = lens
    cd.sensor_width = sensor
    cd.shift_x, cd.shift_y = shift
    cd.clip_start = 0.05
    cd.clip_end = 2000
    o = bpy.data.objects.new(name, cd)
    bpy.context.scene.collection.objects.link(o)
    o.location = loc
    aim(o, target)
    if fstop:
        cd.dof.use_dof = True
        cd.dof.aperture_fstop = fstop
        if focus is None:
            focus = target
        if isinstance(focus, bpy.types.Object):
            cd.dof.focus_object = focus
        else:
            cd.dof.focus_distance = (Vector(focus) - Vector(loc)).length
    bpy.context.scene.camera = o
    return o


# ---------------------------------------------------------------- instancing helpers

def point_cloud(name, pts, normals=None):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(p) for p in pts], [], [])
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    return o


def instance_on(points_obj, inst_obj):
    """dupliverts: inst_obj copied onto every vertex of points_obj."""
    inst_obj.parent = points_obj
    inst_obj.location = (0, 0, 0)
    points_obj.instance_type = 'VERTS'
    inst_obj.hide_render = False
    return points_obj


def scatter_objects(me_list, n, region, mats=None, rot_rand=True, z=None, scale=(1, 1), rng=None, name='S',
                    parent=None):
    """many linked-duplicate objects (fast, allows per-object random rotation)."""
    rng = rng or random
    objs = []
    (x0, x1), (y0, y1), (z0, z1) = region
    for i in range(n):
        me = rng.choice(me_list)
        o = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(o)
        if parent:
            o.parent = parent
        o.location = (rng.uniform(x0, x1), rng.uniform(y0, y1), rng.uniform(z0, z1) if z is None else z)
        if rot_rand:
            o.rotation_euler = (rng.uniform(0, 6.28), rng.uniform(0, 6.28), rng.uniform(0, 6.28))
        s = rng.uniform(*scale)
        o.scale = (s, s, s)
        objs.append(o)
    return objs


def confetti(n, region, rng=None, keys=0.55, size=0.06, extra=('#ffd24a', '#ffffff', '#ff7a3d')):
    """paper confetti: mix of key colours (partially) + gold/white/orange."""
    rng = rng or random.Random(7)
    meshes = []
    mats_ = [KP(), KS()] + [mat(h, 0.5, name='CONF_' + h) for h in extra]
    weights = [keys / 2, keys / 2] + [(1 - keys) / len(extra)] * len(extra)
    for mi, m in enumerate(mats_):
        bm = bmesh.new()
        bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=size / 2)
        for v in bm.verts:
            v.co.y *= 0.6
        me = _mesh_from_bm(bm, 'conf%d' % mi, smooth=False)
        me.materials.append(m)
        meshes.append(me)
    out = []
    for i in range(n):
        me = rng.choices(meshes, weights)[0]
        out += scatter_objects([me], 1, region, rng=rng, name='Conf', scale=(0.7, 1.3))
    return out


def streamers(n, region, rng=None, length=1.2):
    rng = rng or random.Random(3)
    out = []
    ms = [KP(), KS(), mat('#ffd24a', 0.4, name='STREAM_GOLD')]
    for i in range(n):
        m = rng.choice(ms)
        x0 = Vector((rng.uniform(*region[0]), rng.uniform(*region[1]), rng.uniform(*region[2])))
        amp = rng.uniform(0.05, 0.15); ph = rng.uniform(0, 6)
        rz = rng.uniform(0, 6.28)

        def fill(bm, x0=x0, amp=amp, ph=ph, rz=rz):
            segs = 30
            prev = None
            for s in range(segs + 1):
                t = s / segs
                z = -t * length
                x = math.sin(t * 9 + ph) * amp
                y = math.cos(t * 7 + ph) * amp * 0.6
                ang = t * 10 + ph
                hw = 0.022
                c = Vector((x, y, z))
                off = Vector((math.cos(ang) * hw, math.sin(ang) * hw, 0))
                a = bm.verts.new(c + off); b = bm.verts.new(c - off)
                if prev:
                    bm.faces.new((prev[0], prev[1], b, a))
                prev = (a, b)
        me = mesh_from_fn('streamer', fill)
        o = obj('Streamer', me, m, tuple(x0), (0, 0, math.degrees(rz)))
        add_mod(o, 'SOLIDIFY', thickness=0.004)
        out.append(o)
    return out


def finish_render(path, quality=82, max_kb=120):
    """render once, save JPEG; drop quality until under max_kb."""
    import os
    sc = bpy.context.scene
    try:
        sc.render.image_settings.media_type = 'IMAGE'
    except Exception:
        pass
    sc.render.image_settings.file_format = 'JPEG'
    sc.render.image_settings.color_mode = 'RGB'
    bpy.ops.render.render(write_still=False)
    img = bpy.data.images['Render Result']
    q = quality
    while True:
        sc.render.image_settings.quality = q
        img.save_render(path, scene=sc)
        kb = os.path.getsize(path) / 1024
        if kb <= max_kb or q <= 50:
            break
        q -= 4
    print('SAVED', path, 'q=%d' % q, '%.1fKB' % kb)
