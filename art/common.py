"""造形スクリプト共通の道具。座標はゲームと同じ(x=右, y=上, z=手前)で書き、最後にBlenderの座標へ直す。"""
import math
import bpy
import numpy as np


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def to_blender(p):
    p = np.asarray(p, dtype=float)
    return np.stack([p[:, 0], -p[:, 2], p[:, 1]], axis=1)


def make_mesh(name, verts, faces, uvs=None, smooth=True):
    """uvs は頂点ごとの (u, v)。"""
    me = bpy.data.meshes.new(name)
    me.from_pydata(to_blender(verts).tolist(), [], [tuple(map(int, f)) for f in faces])
    if uvs is not None:
        layer = me.uv_layers.new(name='UVMap')
        idx = np.empty(len(me.loops), dtype=np.int32)
        me.loops.foreach_get('vertex_index', idx)
        layer.data.foreach_set('uv', np.asarray(uvs, dtype=np.float32)[idx].ravel())
    me.update()
    me.validate()
    if smooth:
        me.shade_smooth()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def sdf_mesh(fn, lo, hi, voxel):
    """符号付き距離関数を四角形の多い面にする。頂点は面上へ寄せ直して滑らかにする。"""
    import openvdb as vdb
    lo, hi = np.array(lo, float), np.array(hi, float)
    n = np.ceil((hi - lo) / voxel).astype(int) + 1
    axes = [lo[i] + np.arange(n[i]) * voxel for i in range(3)]
    grid = np.stack(np.meshgrid(*axes, indexing='ij'), axis=-1).reshape(-1, 3)
    values = fn(grid).reshape(n).astype(np.float32)
    g = vdb.FloatGrid(float(voxel * 4))
    g.copyFromArray(np.clip(values, -voxel * 4, voxel * 4))
    pts, tris, quads = g.convertToPolygons(isovalue=0.0, adaptivity=0.0)
    p = pts.astype(float) * voxel + lo
    for _ in range(6):
        d = fn(p)
        nrm = gradient(fn, p, voxel * 0.3)
        p -= nrm * d[:, None]
    faces = [tuple(f) for f in tris] + [tuple(f) for f in quads]
    # openvdbの面は内向きなので、外を向くようにそろえる
    a, b, c = p[[f[0] for f in faces]], p[[f[1] for f in faces]], p[[f[2] for f in faces]]
    out = np.sum(np.cross(b - a, c - a) * gradient(fn, a, voxel * 0.3), axis=1)
    if np.mean(out > 0) < 0.5:
        faces = [tuple(reversed(f)) for f in faces]
    return p, faces


def gradient(fn, p, e):
    g = np.zeros_like(p)
    for i in range(3):
        d = np.zeros(3)
        d[i] = e
        g[:, i] = fn(p + d) - fn(p - d)
    return g / np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-9)


def ellipsoid(p, c, r):
    r = np.array(r, float)
    q = (p - np.array(c, float))
    k0 = np.linalg.norm(q / r, axis=1)
    k1 = np.linalg.norm(q / (r * r), axis=1)
    return k0 * (k0 - 1.0) / np.maximum(k1, 1e-9)


def capsule(p, a, b, ra, rb):
    """太さが変わる棒(丸い端)。"""
    a, b = np.array(a, float), np.array(b, float)
    ab = b - a
    t = np.clip(((p - a) @ ab) / (ab @ ab), 0, 1)
    return np.linalg.norm(p - (a + t[:, None] * ab), axis=1) - (ra + (rb - ra) * t)


def smin(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)


def smax(a, b, k):
    return -smin(-a, -b, k)


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def loft(centers, frames, half_w, half_t, around, uv=None):
    """中心線に沿って楕円の断面をつなぐ。frames は (幅の向き, 厚みの向き)。端は1点に閉じる。"""
    centers = np.asarray(centers, float)
    n = len(centers)
    verts, uvs = [], []
    for i in range(n):
        for j in range(around):
            a = 2 * math.pi * j / around
            w, t = frames[i]
            verts.append(centers[i] + np.asarray(w) * math.cos(a) * half_w[i] + np.asarray(t) * math.sin(a) * half_t[i])
            uvs.append((i / (n - 1), 0.5 + 0.5 * math.cos(a) * (half_w[i] / max(max(half_w), 1e-9))))
    faces = []
    for i in range(n - 1):
        for j in range(around):
            k = (j + 1) % around
            faces.append((i * around + j, i * around + k, (i + 1) * around + k, (i + 1) * around + j))
    s, e = len(verts), len(verts) + 1
    verts += [centers[0], centers[-1]]
    uvs += [(0, 0.5), (1, 0.5)]
    for j in range(around):
        k = (j + 1) % around
        faces.append((s, k, j))
        faces.append((e, (n - 1) * around + j, (n - 1) * around + k))
    verts = np.array(verts)
    # 外向きにそろえる
    c = verts.mean(axis=0)
    f = faces[len(faces) // 3]
    mid = centers[min(n - 1, f[0] // around)]
    nrm = np.cross(verts[f[1]] - verts[f[0]], verts[f[2]] - verts[f[0]])
    if nrm @ (verts[f[0]] - mid) < 0:
        faces = [tuple(reversed(q)) for q in faces]
    if uv:
        u0, v0, u1, v1 = uv
        uvs = [(u0 + a * (u1 - u0), v0 + b * (v1 - v0)) for a, b in uvs]
    return verts, faces, uvs


def use_gpu(samples=32):
    """Cycles を GPU で使う。使えなければCPUのまま。"""
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.samples = samples
    prefs = bpy.context.preferences.addons['cycles'].preferences
    try:
        prefs.compute_device_type = 'HIP'
        prefs.get_devices()
        for d in prefs.devices:
            d.use = d.type == 'HIP'
        sc.cycles.device = 'GPU'
    except Exception as e:  # noqa: BLE001
        print('GPUを使えないためCPUで描画:', e)


def bake_ao(objects, samples=48, distance=0.35, name='Color'):
    """各頂点に環境遮蔽を焼く。"""
    use_gpu(samples)
    sc = bpy.context.scene
    if sc.world is None:
        sc.world = bpy.data.worlds.new('W')
    sc.world.light_settings.distance = distance
    for ob in objects:
        if name not in ob.data.color_attributes:
            ob.data.color_attributes.new(name, 'FLOAT_COLOR', 'POINT')
        ob.data.color_attributes.active_color_name = name
        if not ob.data.materials:
            ob.data.materials.append(bpy.data.materials.get('bake') or bpy.data.materials.new('bake'))
    for ob in objects:
        bpy.ops.object.select_all(action='DESELECT')
        ob.select_set(True)
        bpy.context.view_layer.objects.active = ob
        bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')


def export_glb(path, objects):
    bpy.ops.object.select_all(action='DESELECT')
    for ob in objects:
        ob.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=path, export_format='GLB', use_selection=True, export_yup=True,
        export_apply=False, export_animations=False, export_materials='NONE',
        export_vertex_color='ACTIVE', export_active_vertex_color_when_no_material=True,
        export_normals=True, export_texcoords=True, export_skins=True, export_all_influences=False)
