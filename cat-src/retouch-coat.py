"""Retouches Willy's face on the coat of `assets/willy.glb`, from the glb alone (the package the model comes from is not in the repo).

A Blender script, for Blender 5.2 or later:

    blender -b --python cat-src/retouch-coat.py -- assets/willy.glb /tmp/coat.jpg
    python cat-src/swap-coat.py assets/willy.glb /tmp/coat.jpg

It paints the baked coat texture where the head lies in 3D: the black of his forehead, as it is on Carlo's photos, runs across it down to the ear on one side and over his left eye on the
other, with the white of his face running up between the eyes to a point, and the fur of the ear on the right (as the face is seen) is black, the inside of it keeping its pink. What
the model had instead, a black oval round the left eye apart from the cap, is made white again. Each texel of the head is found in 3D (the model's rest pose, in a frame centred between the
eyes: x forward, y to his left, z up) and the edges are given a little noise, so that they are uneven.

`build.py` makes the coat from its own ellipsoids, from the model's package: it does not make this one, which is made after it, on the glb it wrote.
"""
import math
import sys

import bpy
import numpy as np

src, out = sys.argv[sys.argv.index("--") + 1], sys.argv[sys.argv.index("--") + 2]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
arm = bpy.data.objects["Cat"]
mid = (arm.matrix_world @ arm.data.bones["eye.L"].head_local + arm.matrix_world @ arm.data.bones["eye.R"].head_local) / 2
body = bpy.data.objects["Cat.R_Body_LOD5"]
me = body.data
img = next(i for i in bpy.data.images if i.name == "coat")
W, H = img.size
px = np.array(img.pixels[:], dtype=np.float32).reshape(H, W, 4)
orig = px.copy()
uv = me.uv_layers[0].data
mw = body.matrix_world
rng = np.random.default_rng(7)
BLACK = np.array([0.075, 0.075, 0.08])
WHITE = np.array([0.93, 0.93, 0.92])


def noise(q):
    x, y, z = q[..., 0], q[..., 1], q[..., 2]
    return 0.5 * (np.sin(61 * y + 3.1 * z + 1.3) + np.sin(83 * z - 2.2 * x + 0.4)) * 0.5 + 0.5 * np.sin(47 * (y + z) + 5 * x)


def black(q):
    """Whether a point of the head, in the frame between his eyes, is in the black."""
    x, y, z = q[..., 0], q[..., 1], q[..., 2]
    n = noise(q) * 0.012
    # (his left: a hood from the forehead down over the eye to just under it; its inner edge slants from the middle of the forehead to the eye's inner corner, its lower edge rises towards the nose and falls to the cheek)
    y_in = np.clip(0.02 + (0.2 - z) * 0.5, 0.0, 0.13)
    z_low = np.where(y < 0.2, -0.085 + (0.2 - y) * 0.5, -0.085 + (y - 0.2) * 0.5)
    left = (y + n > y_in) & (y < 0.35 + n) & (z + n > z_low) & (x > -0.05)
    # (his right: the forehead's band down to just over the eye, the white of the face running up between the eyes to a point)
    z_low_r = 0.095 + 0.45 * np.maximum(0.0, 0.06 - np.abs(y))
    right = (y < 0.03) & (y > -0.42) & (z + n > z_low_r) & (x > -0.12)
    return left | right


changed = np.zeros((H, W), dtype=bool)
for tol in (-0.02, -0.45):  # (the second time reaching a little past each triangle, so that the texels at the seams are painted too)
    for tri in me.loop_triangles:
        ls = tri.loops
        P = [mw @ me.vertices[me.loops[l].vertex_index].co for l in ls]
        c = (P[0] + P[1] + P[2]) / 3 - mid
        if abs(c.x) > 0.5 or abs(c.y) > 0.6 or c.z > 0.9 or c.z < -0.5 or c.x < -0.3:
            continue
        T = [np.array([uv[l].uv[0] * W, uv[l].uv[1] * H]) for l in ls]
        x0, x1 = int(max(0, math.floor(min(t[0] for t in T)))), int(min(W - 1, math.ceil(max(t[0] for t in T))))
        y0, y1 = int(max(0, math.floor(min(t[1] for t in T)))), int(min(H - 1, math.ceil(max(t[1] for t in T))))
        d = (T[1][1] - T[2][1]) * (T[0][0] - T[2][0]) + (T[2][0] - T[1][0]) * (T[0][1] - T[2][1])
        if x1 < x0 or y1 < y0 or abs(d) < 1e-9:
            continue
        gx, gy = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
        a = ((T[1][1] - T[2][1]) * (gx - T[2][0]) + (T[2][0] - T[1][0]) * (gy - T[2][1])) / d
        b = ((T[2][1] - T[0][1]) * (gx - T[2][0]) + (T[0][0] - T[2][0]) * (gy - T[2][1])) / d
        k = 1 - a - b
        inside = (a >= tol) & (b >= tol) & (k >= tol) & ~changed[y0 : y1 + 1, x0 : x1 + 1]
        if not inside.any():
            continue
        q = np.stack([a * P[0].x + b * P[1].x + k * P[2].x - mid.x, a * P[0].y + b * P[1].y + k * P[2].y - mid.y, a * P[0].z + b * P[1].z + k * P[2].z - mid.z], axis=-1)
        cur = orig[y0 : y1 + 1, x0 : x1 + 1, :3]
        lum = cur.mean(axis=-1)
        new = black(q)
        if c.z > 0.12 and c.y > 0.2:  # (the ear on the right as the face is seen: its fur is black, the inside of it keeps its pink)
            new = new | ~(((cur[..., 0] - cur[..., 1]) > 0.035) & (lum > 0.45))
        oval = (lum < 0.55) & (np.hypot(q[..., 1] - 0.2, q[..., 2]) < 0.2) & (q[..., 0] > 0.0)  # (the black oval round the eye that the model had, apart from the cap)
        to_black = inside & new & (lum >= 0.2)
        to_white = inside & oval & ~new
        tex = px[y0 : y1 + 1, x0 : x1 + 1, :3]
        grain = rng.normal(0, 0.012, cur.shape[:2])[..., None]
        tex[to_black] = (BLACK + grain)[to_black]
        tex[to_white] = (WHITE + grain * 2)[to_white]
        changed[y0 : y1 + 1, x0 : x1 + 1] |= to_black | to_white

assert changed.any() and (changed.sum() < 20000), "the retouch changed too much or nothing"
img.pixels = px.ravel().tolist()
img.update()
scene = bpy.context.scene
scene.render.image_settings.file_format = "JPEG"
scene.render.image_settings.color_mode = "RGB"
scene.render.image_settings.quality = 92
# (as it is, with no view transform on it: the factory settings' AgX would darken the whole texture)
scene.view_settings.view_transform = "Standard"
scene.view_settings.look = "None"
scene.view_settings.exposure = 0.0
scene.view_settings.gamma = 1.0
scene.display_settings.display_device = "sRGB"
img.save_render(out, scene=scene)
print("RETOUCHED", int(changed.sum()), "texels, written to", out)
