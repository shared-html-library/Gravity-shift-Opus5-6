"""主人公ツグ(磁器の土笛の鳥)。右向き、足の裏が y=-0.5。出力: public/models/tsugu.glb
絵付けは scripts/paint.ts が作る tsugu.webp。体は横からの投影、羽は長さ方向の投影でUVを決める。"""
import math
import os
import sys

import bpy
import numpy as np
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(__file__))
from common import (bake_ao, capsule, ellipsoid, export_glb, loft, make_mesh, reset, sdf_mesh, smax, smin, smoothstep)

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# 絵付けの1枚(1024×1024)の割り当て。左下が原点。体は x,y とも [-0.8, 0.8] を写す
BODY_UV = (0.0, 0.3, 1.0, 1.0)
FEATHER_UV = (0.01, 0.17, 0.49, 0.29)
TAIL_UV = (0.51, 0.17, 0.99, 0.29)
CREST_UV = (0.01, 0.09, 0.24, 0.15)
AMBER = (0.32, 0.12)
IRON = (0.44, 0.12)
EYE_UV = (0.51, 0.02, 0.62, 0.13)
HAPPY = (0.70, 0.12)
WHITE = (0.82, 0.12)
GOLD = (0.937, 0.12)

# 骨: 名前 -> (親, 位置)
BONES = {
    'root': (None, (0, 0, 0)),
    'body': ('root', (-0.03, -0.05, 0)),
    'neck': ('body', (0.08, 0.13, 0)),
    'head': ('neck', (0.14, 0.21, 0)),
    'jaw': ('head', (0.35, 0.226, 0)),
    'tail': ('body', (-0.36, 0.05, 0)),
}


def body_sdf(p):
    d = ellipsoid(p, (-0.065, -0.035, 0), (0.325, 0.285, 0.285))
    d = smin(d, ellipsoid(p, (0.035, -0.055, 0), (0.24, 0.24, 0.255)), 0.08)
    head = ellipsoid(p, (0.175, 0.290, 0), (0.238, 0.226, 0.226))
    d = smin(d, head, 0.085)
    d = smin(d, capsule(p, (-0.26, 0.0, 0), (-0.50, 0.115, 0), 0.165, 0.075), 0.12)
    # 腿のふくらみ
    q = p.copy()
    q[:, 2] = np.abs(q[:, 2])
    d = smin(d, ellipsoid(q, (-0.02, -0.245, 0.105), (0.105, 0.095, 0.085)), 0.06)
    # 背の指穴
    for c in ((-0.17, 0.262, 0), (-0.285, 0.198, 0)):
        d = smax(d, -(np.linalg.norm(p - np.array(c), axis=1) - 0.034), 0.018)
    # 尾の先の歌口
    d = smax(d, -capsule(p, (-0.56, 0.143, 0), (-0.63, 0.175, 0), 0.036, 0.04), 0.015)
    return d


def body_uv(p):
    u = (p[:, 0] + 0.8) / 1.6
    v = (p[:, 1] + 0.56) / 1.12
    u0, v0, u1, v1 = BODY_UV
    return np.stack([u0 + u * (u1 - u0), v0 + v * (v1 - v0)], axis=1)


parts = []


def add(name, verts, faces, uvs, weights):
    """weights: 骨の名前、または {骨: 頂点ごとの重み}"""
    ob = make_mesh(name, verts, faces, uvs)
    if isinstance(weights, str):
        weights = {weights: np.ones(len(verts))}
    for bone, w in weights.items():
        g = ob.vertex_groups.new(name=bone)
        for i, x in enumerate(np.broadcast_to(w, len(verts))):
            if x > 0.002:
                g.add([i], float(x), 'REPLACE')
    parts.append(ob)
    return ob


def solid(uv, n):
    return np.tile(np.array(uv), (n, 1))


def feather(name, bone, parent, base, direction, side, length, width, thick, uv, camber=0.12, tip=0.62):
    """base から direction へ伸びる1枚の羽。side は羽の面の外向き。"""
    d = np.array(direction, float)
    d /= np.linalg.norm(d)
    s = np.array(side, float)
    s -= d * (s @ d)
    s /= np.linalg.norm(s)
    w = np.cross(s, d)
    n = 14
    us = np.linspace(0, 1, n)
    centers, hw, ht = [], [], []
    for u in us:
        # 付け根は細く、先寄りがいちばん広い丸い羽
        shape = math.sin(math.pi * min(1, u ** tip * 0.93 + 0.07)) ** 0.62
        centers.append(np.array(base) + d * u * length + s * math.sin(math.pi * u) * camber * length)
        hw.append(max(0.004, width * shape))
        ht.append(max(0.003, thick * (0.35 + 0.65 * shape)))
    v, f, t = loft(centers, [(w, s)] * n, hw, ht, 14, uv)
    BONES[bone] = (parent, tuple(base))
    add(name, v, f, t, bone)


def build():
    reset()
    p, faces = sdf_mesh(body_sdf, (-0.75, -0.5, -0.45), (0.55, 0.62, 0.45), 0.026)
    # 首は滑らかに、頭と尾は骨に素直に付いていく重み
    up = smoothstep(0.08, 0.30, p[:, 1] + 0.35 * p[:, 0])
    head = smoothstep(0.42, 0.95, up)
    neck = up * (1 - head)
    tail = smoothstep(-0.30, -0.44, p[:, 0]) * (1 - up)
    add('BodyMesh', p, faces, body_uv(p),
        {'head': head, 'neck': neck, 'tail': tail, 'body': np.clip(1 - head - neck - tail, 0, 1)})

    # 首輪。紐はこの後ろの結び目から出る。胴の表面を探って、ぴったり巻く
    c0, ax = np.array((0.050, 0.118, 0.0)), np.array((0.594, 0.804, 0.0))
    e1, e2 = np.array((0.804, -0.594, 0.0)), np.array((0.0, 0.0, 1.0))
    seg, ring = 56, 10
    vs, us, fs = [], [], []
    for i in range(seg):
        t = 2 * math.pi * i / seg
        d = e1 * math.cos(t) + e2 * math.sin(t)
        lo, hi = 0.0, 0.6
        for _ in range(40):
            m = (lo + hi) / 2
            lo, hi = (m, hi) if body_sdf((c0 + d * m)[None, :])[0] < 0 else (lo, m)
        q = c0 + d * (lo + 0.004)
        if i == seg // 2:
            back = q + d * 0.012
        for j in range(ring):
            a = 2 * math.pi * j / ring
            vs.append(q + d * math.cos(a) * 0.021 + ax * math.sin(a) * 0.024)
    for i in range(seg):
        for j in range(ring):
            k, l = (i + 1) % seg, (j + 1) % ring
            fs.append((i * ring + j, i * ring + l, k * ring + l, k * ring + j))
    vs = np.array(vs)
    u2 = smoothstep(0.08, 0.30, vs[:, 1] + 0.35 * vs[:, 0])
    h2 = smoothstep(0.42, 0.95, u2)
    add('Collar', vs, fs, solid(GOLD, len(vs)), {'head': h2, 'neck': u2 * (1 - h2), 'body': 1 - u2})
    v, f = sdf_mesh(lambda q: ellipsoid(q, tuple(back), (0.040, 0.040, 0.046)), tuple(back - 0.07), tuple(back + 0.07), 0.011)
    add('Knot', v, f, solid(GOLD, len(v)), 'neck')
    print('結び目', [round(float(x), 3) for x in back])

    # くちばし(上下)
    def upper(q):
        return smax(capsule(q, (0.365, 0.272, 0), (0.535, 0.232, 0), 0.064, 0.014), -(q[:, 1] - 0.232 + 0.02 * q[:, 0]), 0.012)

    def lower(q):
        return smax(capsule(q, (0.320, 0.236, 0), (0.505, 0.216, 0), 0.066, 0.018), q[:, 1] - 0.228 + 0.02 * q[:, 0], 0.012)

    v, f = sdf_mesh(upper, (0.26, 0.15, -0.09), (0.58, 0.37, 0.09), 0.012)
    add('BeakUp', v, f, solid(AMBER, len(v)), 'head')
    v, f = sdf_mesh(lower, (0.26, 0.13, -0.09), (0.58, 0.31, 0.09), 0.012)
    add('BeakLow', v, f, solid(AMBER, len(v)), 'jaw')
    # 口の中。開いたときに、くちばしの付け根がつながって見える
    v, f = sdf_mesh(lambda q: capsule(q, (0.31, 0.226, 0), (0.425, 0.222, 0), 0.040, 0.016), (0.24, 0.15, -0.07), (0.47, 0.30, 0.07), 0.012)
    add('Mouth', v, f, solid(HAPPY, len(v)), 'head')

    # 目: 開いた目と、笑った弧
    for s, tag in ((1, 'L'), (-1, 'R')):
        c = np.array((0.272, 0.302, 0.196 * s))
        n = np.array((0.44, 0.06, 0.9 * s))
        n /= np.linalg.norm(n)
        a = np.cross((0, 1, 0), n)
        a /= np.linalg.norm(a)
        b = np.cross(n, a)
        rings, seg = 7, 24
        vs, us, fs = [], [], []
        for i in range(rings):
            r = math.sin(i / (rings - 1) * math.pi / 2)
            h = math.cos(i / (rings - 1) * math.pi / 2)
            for j in range(seg):
                t = 2 * math.pi * j / seg
                vs.append(c + a * math.cos(t) * r * 0.066 + b * math.sin(t) * r * 0.080 + n * (h * 0.026 - 0.004))
                # 右向きの絵を左右の目で共有する(瞳の光は前上に置く)
                us.append((EYE_UV[0] + (0.5 + 0.5 * math.cos(t) * r * s) * (EYE_UV[2] - EYE_UV[0]),
                           EYE_UV[1] + (0.5 + 0.5 * math.sin(t) * r) * (EYE_UV[3] - EYE_UV[1])))
        for i in range(rings - 1):
            for j in range(seg):
                k = (j + 1) % seg
                fs.append((i * seg + j, (i + 1) * seg + j, (i + 1) * seg + k, i * seg + k))
        BONES[f'eye{tag}'] = ('head', tuple(c))
        add(f'Eye{tag}', np.array(vs), fs, us, f'eye{tag}')

        arc = [c + n * 0.016 + a * math.cos(t) * 0.068 + b * (math.sin(t) * 0.068 - 0.022) for t in np.linspace(0.12 * math.pi, 0.88 * math.pi, 12)]
        fr = []
        for i in range(12):
            tan = arc[min(11, i + 1)] - arc[max(0, i - 1)]
            tan /= np.linalg.norm(tan)
            fr.append((np.cross(n, tan), n))
        v, f, _ = loft(arc, fr, [0.006 + 0.010 * math.sin(math.pi * i / 11) for i in range(12)], [0.010] * 12, 8)
        BONES[f'happy{tag}'] = ('head', tuple(c + n * 0.016))
        add(f'Happy{tag}', v, f, solid(HAPPY, len(v)), f'happy{tag}')

        # 翼: 3枚の羽が重なり、開くと扇になる
        shoulder = np.array((0.075, 0.030, 0.258 * s))
        BONES[f'wing{tag}'] = ('body', tuple(shoulder))
        for i, (ang, ln, wd, off) in enumerate(((4, 0.47, 0.105, 0.030), (-4, 0.41, 0.100, 0.014), (-13, 0.33, 0.090, 0.0))):
            t = math.radians(180 + ang * -1)
            d = (math.cos(t), math.sin(t), 0.02 * s)
            feather(f'Wing{tag}{i}', f'wing{tag}{i}', f'wing{tag}', shoulder + np.array((0.02 * i, -0.022 * i, (off + 0.012) * s)),
                    d, (0, 0, s), ln, wd, 0.017, FEATHER_UV, camber=0.07)

        # 脚: 腿 -> すね -> 足
        hip = np.array((-0.02, -0.235, 0.105 * s))
        knee = np.array((-0.065, -0.345, 0.110 * s))
        ankle = np.array((-0.01, -0.470, 0.112 * s))
        BONES[f'thigh{tag}'] = ('root', tuple(hip))
        BONES[f'shin{tag}'] = (f'thigh{tag}', tuple(knee))
        BONES[f'foot{tag}'] = (f'shin{tag}', tuple(ankle))
        for nm, bone, p0, p1, r0, r1 in (('Thigh', 'thigh', hip, knee, 0.044, 0.025), ('Shin', 'shin', knee, ankle, 0.0245, 0.022)):
            lo = np.minimum(p0, p1) - 0.08
            hi = np.maximum(p0, p1) + 0.08
            v, f = sdf_mesh(lambda q, p0=p0, p1=p1, r0=r0, r1=r1: capsule(q, p0, p1, r0, r1), lo, hi, 0.0125)
            add(f'{nm}{tag}', v, f, solid(IRON, len(v)), f'{bone}{tag}')

        def foot(q, a=ankle, s=s):
            d = np.linalg.norm((q - (a + np.array((0, -0.004, 0)))) , axis=1) - 0.030
            for ang, ln in ((-30, 0.125), (0, 0.145), (30, 0.125), (180, 0.075)):
                t = math.radians(ang)
                tip = a + np.array((math.cos(t) * ln, -0.0135, math.sin(t) * ln))
                d = smin(d, capsule(q, a + np.array((0, -0.008, 0)), tip, 0.022, 0.0165), 0.016)
            return smax(d, -(q[:, 1] + 0.5), 0.006)
        v, f = sdf_mesh(foot, ankle + np.array((-0.13, -0.05, -0.12)), ankle + np.array((0.2, 0.06, 0.12)), 0.0125)
        add(f'Foot{tag}', v, f, solid(IRON, len(v)), f'foot{tag}')

    # 冠羽: 後ろへ流れる3枚
    for i, (bx, by, ang, ln) in enumerate(((0.165, 0.505, 116, 0.20), (0.092, 0.498, 136, 0.24), (0.022, 0.458, 156, 0.195))):
        t = math.radians(ang)
        feather(f'Crest{i}', f'crest{i}', 'head', (bx, by - 0.012, 0), (math.cos(t), math.sin(t), 0), (math.sin(t), -math.cos(t), 0),
                ln, 0.036, 0.030, CREST_UV, camber=0.16, tip=0.7)

    # 尾羽: 上へ跳ねた3枚。横から見て扇になる
    for i, (ang, ln, z) in enumerate(((128, 0.33, 0.0), (148, 0.37, 0.012), (168, 0.31, -0.012))):
        t = math.radians(ang)
        feather(f'TailF{i}', f'tail{i}', 'tail', (-0.475 + 0.02 * i, 0.150 - 0.030 * i, z), (math.cos(t), math.sin(t), 0), (0, 0, 1),
                ln, 0.070, 0.022, TAIL_UV, camber=0.0, tip=0.8)


def armature():
    arm = bpy.data.armatures.new('Rig')
    rig = bpy.data.objects.new('Rig', arm)
    bpy.context.scene.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode='EDIT')
    for name, (_, pos) in BONES.items():
        b = arm.edit_bones.new(name)
        # 全部の骨を同じ向きにそろえ、実行時に x,y,z の回転をそのまま書けるようにする
        b.head = Vector((pos[0], -pos[2], pos[1]))
        b.tail = b.head + Vector((0, 0, 0.1))
        b.roll = 0
    for name, (parent, _) in BONES.items():
        if parent:
            arm.edit_bones[name].parent = arm.edit_bones[parent]
    bpy.ops.object.mode_set(mode='OBJECT')
    return rig


def shards(source, count=17):
    """体の殻を割った破片。ミスの演出で、本物の絵付けのまま飛び散る。"""
    rng = np.random.default_rng(5)
    me = source.data
    co = np.empty(len(me.vertices) * 3)
    me.vertices.foreach_get('co', co)
    co = co.reshape(-1, 3)
    centers = np.array([p.center for p in me.polygons])
    seeds = [centers[rng.integers(len(centers))]]
    for _ in range(count - 1):
        d = np.min([np.linalg.norm(centers - s, axis=1) for s in seeds], axis=0)
        cand = np.argsort(-d)[:60]
        seeds.append(centers[rng.choice(cand)])
    owner = np.argmin([np.linalg.norm(centers - s, axis=1) + 0.02 * np.sin(centers @ (40, 23, 31) + i) for i, s in enumerate(seeds)], axis=0)
    uv = me.uv_layers.active.data
    out = []
    for i in range(count):
        polys = [me.polygons[k] for k in np.nonzero(owner == i)[0]]
        if len(polys) < 4:
            continue
        ids = sorted({v for p in polys for v in p.vertices})
        remap = {v: k for k, v in enumerate(ids)}
        uvs = np.zeros((len(ids), 2))
        for p in polys:
            for li in p.loop_indices:
                uvs[remap[me.loops[li].vertex_index]] = uv[li].uv
        pts = co[ids]
        c = pts.mean(axis=0)
        game = np.stack([pts[:, 0] - c[0], pts[:, 2] - c[2], -(pts[:, 1] - c[1])], axis=1)
        ob = make_mesh(f'Shard{i:02d}', game, [[remap[v] for v in p.vertices] for p in polys], uvs)
        ob.location = c
        m = ob.modifiers.new('S', 'SOLIDIFY')
        m.thickness = 0.035
        m.offset = -1
        m2 = ob.modifiers.new('D', 'DECIMATE')
        m2.ratio = 0.45
        bpy.context.view_layer.objects.active = ob
        ob.select_set(True)
        bpy.ops.object.modifier_apply(modifier='S')
        bpy.ops.object.modifier_apply(modifier='D')
        out.append(ob)
    return out


build()
bodies = [o for o in parts if o.name == 'BodyMesh']
rest = [o for o in parts if o.name != 'BodyMesh']
# 動く翼の影が体に焼き付かないよう、体は翼を隠して焼く
wings = [o for o in parts if o.name.startswith(('Wing', 'Eye', 'Happy'))]
for o in wings:
    o.hide_render = True
bake_ao(bodies, 64, 0.30)
for o in wings:
    o.hide_render = False
bake_ao(rest, 32, 0.18)

broken = shards(bodies[0])
bake_ao(broken, 4, 0.01)

rig = armature()
bpy.ops.object.select_all(action='DESELECT')
for o in parts:
    o.select_set(True)
bpy.context.view_layer.objects.active = parts[0]
bpy.ops.object.join()
bird = bpy.context.view_layer.objects.active
bird.name = 'Tsugu'
bird.parent = rig
mod = bird.modifiers.new('Armature', 'ARMATURE')
mod.object = rig
print('ツグ: 頂点', len(bird.data.vertices), '面', len(bird.data.polygons), '骨', len(BONES), '破片', len(broken))
export_glb(os.path.join(ROOT, 'public', 'models', 'tsugu.glb'), [bird, rig])
export_glb(os.path.join(ROOT, 'public', 'models', 'shards.glb'), broken)
