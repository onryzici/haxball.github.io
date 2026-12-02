"""Shared bits for menu art (assets/art/*.jpg).

Banners 1800x560: subject in the RIGHT half, left ~45% kept calm/dark (title text sits there).
Cards 900x600: tighter, centred compositions.
"""
import math, random
from lib import *  # noqa
from lib import _MESH, _mesh_from_bm
from world import *  # noqa

SIZES = {'banner': (1800, 560), 'card': (900, 600), 'bg': (1920, 1080)}


def art_setup(name, samples=64, seed=1):
    kind = name.split('-')[0]
    w, h = SIZES.get(kind, (1800, 560))
    sc = setup(w, h, samples=samples, seed=seed)
    return kind


def night_world(amb_strength=0.22):
    world('#0a0a1e', '#1b1c3a', '#0f0f11', 1.0, amb='#a8a8ae', amb_strength=amb_strength)


def floodlights(power=60000, z=32, spread=1.0):
    for p in [(40, -60, z), (-40, -60, z), (40, 60, z), (-40, 60, z)]:
        light('AREA', (p[0] * spread, p[1] * spread, p[2]), (p[0] * 0.3, p[1] * 0.3, 0), power, '#f4f6ff', 12,
              name='Flood')


def cone_mesh():
    import bmesh
    k = 'traincone'
    if k in _MESH:
        return _MESH[k]
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=24, radius1=0.13, radius2=0.025, depth=0.3,
                          matrix=Matrix.Translation((0, 0, 0.17)))
    bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Translation((0, 0, 0.012)) @ Matrix.Diagonal((0.3, 0.3, 0.024, 1)))
    me = _mesh_from_bm(bm, k, smooth=False)
    me.materials.append(mat('#ff7a1a', 0.45, spec=0.4, name='CONE'))
    _MESH[k] = me
    return me


def cone(loc, s=1.0):
    o = obj('Cone', cone_mesh(), None, loc, scale=(s, s, s))
    return o


def hanging_jersey(loc, rot=0, stripes=False, scale=1.0, alt=False):
    """Shirt on a hanger, front facing -Y (local). Key colours: body P, sleeves/collar S (alt swaps)."""
    root = empty('Jersey', loc, (0, 0, rot), scale=scale)
    body = (KS() if alt else (stripes_mat('X', 0.07) if stripes else KP()))
    trim = KP() if alt else KS()
    # torso: flattened rounded box
    rbox(body, (0.46, 0.07, 0.6), (0, 0, -0.38), bevel=0.06, parent=root, name='JBody')
    # shoulders taper
    rbox(body, (0.56, 0.07, 0.14), (0, 0, -0.13), bevel=0.06, parent=root, name='JShoulder')
    for sx in (1, -1):
        s = rbox(trim, (0.16, 0.065, 0.2), (0.32 * sx, 0, -0.2), (0, 18 * sx, 0), bevel=0.05, parent=root,
                 name='JSleeve')
    torus(trim, 0.075, 0.018, (0, -0.02, -0.07), (90, 0, 0), (1, 1, 0.7), parent=root, name='JCollar')
    # number patch on chest (white)
    rbox(mat('#f3f1ea', 0.6, name='JNUM'), (0.1, 0.01, 0.12), (0.11, -0.04, -0.28), bevel=0.01, parent=root,
         name='JBadge')
    # hanger
    hm = mat('#6b5440', 0.5, name='HANGER')
    rbox(hm, (0.5, 0.03, 0.03), (0, 0, -0.07), (0, 0, 0), bevel=0.01, parent=root, name='HangerBar')
    torus(mat('#9aa0a8', 0.3, metal=0.8, name='HOOK'), 0.04, 0.006, (0, 0, 0.0), (90, 0, 0), arc=220,
          parent=root, name='Hook')
    return root


def wood_mat(c1='#8a5a36', c2='#a46d42', name='WOOD'):
    def b(nt, bsdf):
        tc = nt.nodes.new('ShaderNodeTexCoord')
        wv = nt.nodes.new('ShaderNodeTexWave')
        wv.inputs['Scale'].default_value = 3.0
        wv.inputs['Distortion'].default_value = 6.0
        wv.inputs['Detail'].default_value = 3
        nt.links.new(tc.outputs['Object'], wv.inputs['Vector'])
        cr = ramp(nt, [(0.0, c1), (1.0, c2)])
        nt.links.new(wv.outputs['Fac'], cr.inputs[0])
        nt.links.new(cr.outputs[0], bsdf.inputs['Base Color'])
        bsdf.inputs['Roughness'].default_value = 0.55
        bsdf.inputs['Specular IOR Level'].default_value = 0.35
    return node_mat(name, b)


def tile_mat(c1='#d9d4c7', c2='#c8c2b3', scale=4.0, name='TILE'):
    def b(nt, bsdf):
        tc = nt.nodes.new('ShaderNodeTexCoord')
        ck = nt.nodes.new('ShaderNodeTexBrick')
        ck.inputs['Scale'].default_value = scale
        ck.inputs['Color1'].default_value = hexlin(c1) + (1,)
        ck.inputs['Color2'].default_value = hexlin(c2) + (1,)
        ck.inputs['Mortar'].default_value = hexlin('#8e897e') + (1,)
        ck.inputs['Mortar Size'].default_value = 0.01
        ck.offset = 0.0
        nt.links.new(tc.outputs['Object'], ck.inputs['Vector'])
        nt.links.new(ck.outputs['Color'], bsdf.inputs['Base Color'])
        bsdf.inputs['Roughness'].default_value = 0.35
        bsdf.inputs['Specular IOR Level'].default_value = 0.5
    return node_mat(name, b)
