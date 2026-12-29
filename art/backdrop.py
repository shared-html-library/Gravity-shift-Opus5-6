"""背景の巨大な器を、光の計算込みで透過画像に描く。
実行: blender -b --factory-startup -P art/backdrop.py -- 世界番号 [名前,名前...] [解像度]
出力: art/out/<世界>_<名前>.png(縮小と形式変換は scripts/pack.ts)"""
import math
import os
import sys

import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(__file__))
from common import make_mesh, reset, use_gpu

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
args = sys.argv[sys.argv.index('--') + 1:]
WORLD = int(args[0])
ONLY = args[1].split(',') if len(args) > 1 and args[1] else None
RES = int(args[2]) if len(args) > 2 else 1024


def srgb(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(((x + 0.055) / 1.055) ** 2.4 if x > 0.04045 else x / 12.92 for x in c) + (1,)


def curve(points, n=140):
    """輪郭の点を滑らかな曲線でつなぐ(Catmull-Rom)。"""
    p = np.array(points, float)
    p = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    out = []
    seg = len(p) - 3
    for t in np.linspace(0, seg - 1e-6, n):
        i = int(t)
        f = t - i
        a, b, c, d = p[i:i + 4]
        out.append(0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f ** 3))
    return np.array(out)


def pot(name, profile, broken=None, thick=0.05, seg=240):
    """回転体。broken=(高さ, 荒れ, 種) を渡すと口が割れる。"""
    pr = curve(profile)
    pr[:, 0] = np.maximum(pr[:, 0], 0.001)
    n = len(pr)
    length = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(pr, axis=0), axis=1))])
    length /= length[-1]
    verts, uvs, faces = [], [], []
    for i in range(n):
        for j in range(seg + 1):
            a = 2 * math.pi * j / seg
            verts.append((pr[i, 0] * math.cos(a), pr[i, 1], pr[i, 0] * math.sin(a)))
            uvs.append((j / seg, length[i]))
    cut = None
    if broken:
        h, rough, seed = broken
        rng = np.random.default_rng(seed)
        ph = rng.random(6) * 6.28
        ang = np.linspace(0, 2 * math.pi, seg + 1)
        # 尖った割れ口になるよう、三角波を重ねる
        tri = lambda x: 2 * np.abs(2 * ((x / (2 * math.pi)) % 1) - 1) - 1
        cut = h + rough * (0.6 * tri(2 * ang + ph[0]) + 0.35 * tri(5 * ang + ph[1]) + 0.18 * tri(11 * ang + ph[2]) + 0.08 * tri(23 * ang + ph[3]))
    first = np.full(seg + 1, n)
    if cut is not None:
        # 列ごとに割れ口の高さへ頂点を寄せ、段のない縁にする
        i0 = int(n * 0.3)
        for j in range(seg + 1):
            above = np.nonzero(pr[i0:, 1] > cut[j])[0]
            if len(above):
                k = first[j] = max(i0 + int(above[0]), i0 + 1)
                f = np.clip((cut[j] - pr[k - 1, 1]) / max(pr[k, 1] - pr[k - 1, 1], 1e-6), 0.02, 1)
                r, y = pr[k - 1] + (pr[k] - pr[k - 1]) * f
                a = 2 * math.pi * j / seg
                for i in range(k, n):
                    verts[i * (seg + 1) + j] = (r * math.cos(a), y, r * math.sin(a))
                    uvs[i * (seg + 1) + j] = (j / seg, length[k - 1] + (length[k] - length[k - 1]) * f)
    for i in range(n - 1):
        for j in range(seg):
            if i >= first[j] and i >= first[j + 1]:
                continue
            a = i * (seg + 1) + j
            faces.append((a, a + seg + 1, a + seg + 2, a + 1))
    ob = make_mesh(name, np.array(verts), faces, uvs)
    m = ob.modifiers.new('S', 'SOLIDIFY')
    m.thickness = thick
    m.offset = -1
    b = ob.modifiers.new('B', 'BEVEL')
    b.width = thick * 0.3
    b.segments = 3
    b.limit_method = 'ANGLE'
    return ob


def material(name, base, line, pattern=None, repeat=(4, 2), bands=(), rough=0.08, drip=None, spots=False, mix=0.95, body=(0, 1)):
    """釉薬。bands=[(下, 上, 色)] は高さ方向の帯。drip=(色, 高さ) は上から流れる釉。"""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    N, L = nt.nodes, nt.links
    bsdf = next(n for n in N if n.type == 'BSDF_PRINCIPLED')
    uv = N.new('ShaderNodeTexCoord')
    sep = N.new('ShaderNodeSeparateXYZ')
    L.new(uv.outputs['UV'], sep.inputs[0])
    obj = uv.outputs['Object']

    def rgb(c):
        n = N.new('ShaderNodeRGB')
        n.outputs[0].default_value = srgb(c)
        return n.outputs[0]

    def math_(op, a, b=0.0, c=0.0):
        n = N.new('ShaderNodeMath')
        n.operation = op
        for i, x in enumerate((a, b, c)):
            if isinstance(x, (int, float)):
                n.inputs[i].default_value = x
            else:
                L.new(x, n.inputs[i])
        return n.outputs[0]

    def blend(f, a, b):
        n = N.new('ShaderNodeMix')
        n.data_type = 'RGBA'
        L.new(f, n.inputs[0])
        L.new(a, n.inputs[6])
        L.new(b, n.inputs[7])
        return n.outputs[2]

    def noise(scale, detail=3.0, vec=obj):
        n = N.new('ShaderNodeTexNoise')
        n.inputs['Scale'].default_value = scale
        n.inputs['Detail'].default_value = detail
        L.new(vec, n.inputs['Vector'])
        return n.outputs[0]

    v = sep.outputs[1]
    # 焼きむら
    tone = math_('MULTIPLY_ADD', noise(1.6), 0.22, 0.88)
    col = rgb(base)
    if pattern:
        tex = N.new('ShaderNodeTexImage')
        tex.image = bpy.data.images.load(os.path.join(ROOT, 'art', 'patterns', pattern + '.png'))
        tex.image.colorspace_settings.name = 'Non-Color'
        mp = N.new('ShaderNodeMapping')
        mp.inputs['Scale'].default_value = (repeat[0], repeat[1], 1)
        L.new(uv.outputs['UV'], mp.inputs[0])
        L.new(mp.outputs[0], tex.inputs[0])
        inside = math_('MULTIPLY', math_('GREATER_THAN', v, body[0]), math_('LESS_THAN', v, body[1]))
        wash = math_('MULTIPLY_ADD', noise(3.0), 0.7, 0.45)
        f = math_('MULTIPLY', math_('MULTIPLY', tex.outputs[0], inside), math_('MULTIPLY', wash, mix))
        col = blend(math_('MINIMUM', f, 1.0), col, rgb(line))
    for lo, hi, c in bands:
        col = blend(math_('MULTIPLY', math_('GREATER_THAN', v, lo), math_('LESS_THAN', v, hi)), col, rgb(c))
    if spots:
        # 曜変: 星のような斑と、その周りの虹色
        vo = N.new('ShaderNodeTexVoronoi')
        vo.inputs['Scale'].default_value = 5.5
        L.new(obj, vo.inputs['Vector'])
        ramp = N.new('ShaderNodeValToRGB')
        cr = ramp.color_ramp
        cr.elements[0].position, cr.elements[0].color = 0.0, srgb('#0c1024')
        cr.elements[1].position, cr.elements[1].color = 1.0, srgb('#0a0d1c')
        for pos, c in ((0.16, '#1b2250'), (0.22, '#bcd8f0'), (0.27, '#3f7fd0'), (0.36, '#5b4fb8'), (0.48, '#1a2350')):
            e = cr.elements.new(pos)
            e.color = srgb(c)
        L.new(vo.outputs['Distance'], ramp.inputs[0])
        k = math_('SMOOTHSTEP' if False else 'MULTIPLY', math_('GREATER_THAN', noise(2.2), 0.47), 0.9)
        col = blend(k, col, ramp.outputs[0])
    if drip:
        c, h, amp = drip
        lane = N.new('ShaderNodeCombineXYZ')
        L.new(sep.outputs[0], lane.inputs[0])
        edge = math_('ADD', h, math_('MULTIPLY', math_('SUBTRACT', noise(26, 2.0, lane.outputs[0]), 0.5), amp))
        f = N.new('ShaderNodeMapRange')
        f.interpolation_type = 'SMOOTHSTEP'
        L.new(math_('SUBTRACT', v, edge), f.inputs[0])
        f.inputs[1].default_value, f.inputs[2].default_value = 0.0, 0.012
        col = blend(f.outputs[0], col, rgb(c))
    mul = N.new('ShaderNodeMix')
    mul.data_type = 'RGBA'
    mul.blend_type = 'MULTIPLY'
    mul.inputs[0].default_value = 1
    L.new(col, mul.inputs[6])
    t = N.new('ShaderNodeCombineColor')
    for i in range(3):
        L.new(tone, t.inputs[i])
    L.new(t.outputs[0], mul.inputs[7])
    L.new(mul.outputs[2], bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = 0.42
    bsdf.inputs['Coat Weight'].default_value = 1.0
    bsdf.inputs['Coat Roughness'].default_value = rough
    if WORLD == 1:
        bsdf.inputs['Subsurface Weight'].default_value = 0.15
        bsdf.inputs['Subsurface Scale'].default_value = 0.08
    return m


# 輪郭(半径, 高さ)。高さ0が底
SHAPES = {
    'jar': [(0.02, 0), (0.62, 0), (0.70, 0.08), (1.05, 0.7), (1.32, 1.5), (1.22, 2.25), (0.80, 2.75), (0.62, 2.92), (0.66, 3.12), (0.78, 3.22)],
    'moon': [(0.02, 0), (0.60, 0), (0.66, 0.08), (1.22, 0.62), (1.45, 1.38), (1.22, 2.12), (0.74, 2.58), (0.70, 2.68), (0.74, 2.82)],
    'bottle': [(0.02, 0), (0.66, 0), (0.78, 0.1), (1.02, 0.6), (0.98, 1.15), (0.55, 1.75), (0.27, 2.3), (0.24, 3.2), (0.30, 3.75), (0.52, 4.0)],
    'bowl': [(0.02, 0.0), (0.42, 0.0), (0.46, 0.16), (0.62, 0.26), (1.25, 0.72), (1.62, 1.38), (1.72, 1.75)],
    'cup': [(0.02, 0.0), (0.52, 0.0), (0.60, 0.10), (0.88, 0.35), (1.00, 0.9), (1.00, 1.6), (1.06, 1.85)],
    'plate': [(0.02, 0.0), (0.8, 0.0), (0.84, 0.10), (1.5, 0.22), (2.05, 0.48)],
    'gourd': [(0.02, 0), (0.55, 0), (0.95, 0.35), (1.08, 0.95), (0.78, 1.55), (0.46, 1.86), (0.62, 2.2), (0.70, 2.6), (0.44, 3.05), (0.20, 3.35), (0.24, 3.6)],
    'kiln': [(0.02, 0), (1.55, 0), (1.62, 0.5), (1.55, 1.2), (1.25, 1.9), (0.75, 2.35), (0.42, 2.55), (0.40, 3.3), (0.48, 3.42)],
}


def glazes():
    if WORLD == 1:
        W, B, D = '#eef3f2', '#2c55ad', '#1b3a86'
        C, C2 = '#9fcfc4', '#5fa79f'
        return {
            'vine': material('vine', W, B, 'vines', (5, 2.2), [(0.94, 1, D), (0.20, 0.215, B), (0.235, 0.245, B), (0.80, 0.815, B)], body=(0.25, 0.79)),
            'wave': material('wave', W, B, 'waves', (7, 3), [(0.95, 1, D), (0.60, 0.615, B), (0.64, 0.65, B)], body=(0.0, 0.60)),
            'net': material('net', W, B, 'net', (5, 3), [(0.95, 1, D)], body=(0.1, 0.92)),
            'celadon': material('celadon', C, C2, None, drip=('#c9e6dc', 0.72, 0.5)),
            'ruri': material('ruri', '#24489c', '#dfe9f7', 'vines', (5, 2.2), [(0.95, 1, '#e9f0f4'), (0.2, 0.215, '#dfe9f7'), (0.80, 0.815, '#dfe9f7')], body=(0.25, 0.79)),
        }
    if WORLD == 2:
        K, R, G = '#d8c6a0', '#4a2a1c', '#1f6a4c'
        return {
            'vine': material('g1', K, R, 'geometry', (3, 1.5), [], drip=(G, 0.60, 0.7), body=(0.05, 0.98)),
            'wave': material('g2', '#5d3420', '#2c1710', None, drip=('#2e7d58', 0.55, 0.9), rough=0.15),
            'net': material('g3', K, R, 'geometry', (4, 2), [(0.0, 0.12, R)], drip=(G, 0.80, 0.4), body=(0.12, 0.98)),
            'celadon': material('g4', '#1d5b43', '#123a2c', None, drip=('#58a077', 0.62, 0.8)),
            'ruri': material('g5', '#7a3f20', R, None, drip=('#e2cfa6', 0.70, 0.7), rough=0.2),
        }
    return {k: material(k, b, '#7fa8e0', None, spots=True, drip=d, rough=0.04) for k, b, d in (
        ('vine', '#0d1126', ('#2a3f86', 0.90, 0.2)), ('wave', '#10142c', None), ('net', '#0f1430', ('#8fb4d8', 0.95, 0.06)),
        ('celadon', '#141a38', ('#31508f', 0.74, 0.7)), ('ruri', '#0a0d1e', None))}


# 名前: [(形, 釉, 位置x, 位置y, 拡大, 割れ, 傾き)]
SCENES = {
    'jar': [('jar', 'vine', 0, 0, 1.0, None, 0)],
    'moon': [('moon', 'celadon', 0, 0, 1.0, (2.0, 0.42, 3), 0)],
    'bottle': [('bottle', 'wave', 0, 0, 1.0, None, 0)],
    'stack': [('bowl', 'net', 0, 0, 1.0, None, 3), ('bowl', 'ruri', 0.05, 1.25, 0.86, None, -4), ('cup', 'vine', 0.0, 2.35, 0.72, None, 5), ('bowl', 'celadon', 0.05, 3.4, 0.46, (0.5, 0.12, 5), -6)],
    'broken': [('bowl', 'ruri', 0, 0, 1.5, (1.7, 0.75, 9), 6)],
    'gourd': [('gourd', 'ruri', 0, 0, 1.0, None, -3)],
    'group': [('jar', 'ruri', -1.3, 0, 0.9, None, 0), ('bottle', 'celadon', 0.65, 0, 0.92, None, 2), ('cup', 'wave', 1.75, 0, 0.62, (0.95, 0.2, 2), 0)],
}
if WORLD == 2:
    SCENES['stack'][0] = ('kiln', 'wave', 0, 0, 1.0, None, 0)
    SCENES['stack'][1:] = []
    SCENES['bottle'] = [('kiln', 'ruri', 0, 0, 1.0, None, 0), ('cup', 'net', 1.9, 0, 0.55, None, 0)]


def lights():
    cfg = {1: ('#fff2dc', '#bfe3e2', 3.4, 0.9), 2: ('#ffd9a0', '#5f8f78', 3.0, 0.55), 3: ('#a8c4ff', '#2a3570', 2.6, 0.5)}[WORLD]
    w = bpy.data.worlds.new('W')
    bpy.context.scene.world = w
    w.use_nodes = True
    bg = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND')
    bg.inputs[0].default_value = srgb(cfg[1])
    bg.inputs[1].default_value = cfg[3]
    for loc, size, power, col in (((-6, -6, 9), 5, 900 * cfg[2] / 3, cfg[0]), ((7, -3, 3), 3, 260 * cfg[2] / 3, cfg[1]), ((2, 7, 7), 6, 520 * cfg[2] / 3, cfg[0])):
        d = bpy.data.lights.new('L', 'AREA')
        d.energy = power
        d.size = size
        d.shape = 'DISK'  # 四角い映り込みは、並べると貼り紙に見える
        d.color = srgb(col)[:3]
        o = bpy.data.objects.new('L', d)
        o.location = loc
        direction = -np.array([loc[0], loc[1], loc[2] - 1.6])
        from mathutils import Vector
        o.rotation_euler = Vector(direction).to_track_quat('-Z', 'Y').to_euler()
        bpy.context.scene.collection.objects.link(o)


def main():
    reset()
    sc = bpy.context.scene
    use_gpu(56)
    sc.cycles.use_denoising = True
    sc.render.film_transparent = True
    sc.view_settings.view_transform = 'Standard'
    sc.render.image_settings.file_format = 'PNG'
    sc.render.image_settings.color_mode = 'RGBA'
    lights()
    mats = glazes()
    cam = bpy.data.cameras.new('C')
    cam.type = 'ORTHO'
    co = bpy.data.objects.new('C', cam)
    sc.collection.objects.link(co)
    sc.camera = co
    os.makedirs(os.path.join(ROOT, 'art', 'out'), exist_ok=True)
    for name, items in SCENES.items():
        for flipped in (False, True):
            key = name + ('_up' if flipped else '')
            if ONLY and key not in ONLY:
                continue
            obs = []
            for i, (shape, glaze, x, y, k, br, tilt) in enumerate(items):
                ob = pot(f'{key}{i}', SHAPES[shape], br)
                ob.data.materials.append(mats[glaze])
                ob.scale = (k, k, k)
                ob.location = (x, 0, y)
                ob.rotation_euler = (0, math.radians(tilt), 0.7 * i + 0.4)
                obs.append(ob)
            pivot = None
            if flipped:
                pivot = bpy.data.objects.new('P', None)
                sc.collection.objects.link(pivot)
                for o in obs:
                    o.parent = pivot
                pivot.rotation_euler = (0, math.pi, 0)
            bpy.context.view_layer.update()
            pts = np.array([list(o.matrix_world @ v.co) for o in obs for v in o.data.vertices])
            lo, hi = pts.min(axis=0), pts.max(axis=0)
            tilt = math.radians(7 if not flipped else -7)
            w, h = (hi[0] - lo[0]) * 1.03, (hi[2] - lo[2]) * 1.0 + 0.45
            cx, cz = (hi[0] + lo[0]) / 2, (hi[2] + lo[2]) / 2
            co.location = (cx, -20 * math.cos(tilt), cz + 20 * math.sin(tilt))
            co.rotation_euler = (math.pi / 2 - tilt, 0, 0)
            cam.ortho_scale = max(w, h)
            big = max(w, h)
            sc.render.resolution_x = int(RES * w / big)
            sc.render.resolution_y = int(RES * h / big)
            sc.render.filepath = os.path.join(ROOT, 'art', 'out', f'{WORLD}_{key}.png')
            bpy.ops.render.render(write_still=True)
            for o in obs:
                bpy.data.objects.remove(o)
            if pivot:
                bpy.data.objects.remove(pivot)
            print('描画', key)


main()
