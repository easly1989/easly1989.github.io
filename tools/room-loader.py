"""Draws the room's outline for the loader (gl/loader.js): what the reader sees, drawn as lines, while the scene is built.

Run it after the room's look or framing changes, and commit what it writes:

    python tools/room-loader.py

It renders the scene once at 1440 x 900 with every object in a flat colour of its own (a second renderer, over the same
scene, depth test and all, so what hides what is as in the room), traces each colour's outline, and writes gl/loader.js: a
classic script that puts the outlines in the page, `path`s in the order they are drawn (the big things first, then the
rest from the back to the front; `--i` is a path's place in it). index.html's styles draw them one after the other. Needs numpy and opencv-python (this tool
only; the site loads neither)."""
import base64
import json
import pathlib
import sys
import time

import cv2
import numpy as np

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "checks"))
from cdp import Browser  # noqa: E402
from serve import serve  # noqa: E402

W, H = 1440, 900
EPS = 1.6  # px: how far an outline may stray from the trace
MIN_AREA = 50  # px2: what is smaller is not drawn
BIG = 60000  # px2: drawn first

# every group of the scene with a mesh in it, in a colour of its own; what only adds light (the beams) is left out
IDS = """(() => {
  const T = ROOMGL.THREE, scene = ROOMGL.scene, cam = ROOMGL.camera;
  const r = new T.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true });
  r.setPixelRatio(1); r.setSize(innerWidth, innerHeight, false);
  r.outputColorSpace = T.LinearSRGBColorSpace; r.toneMapping = T.NoToneMapping; r.setClearColor(0x000000, 1);
  const saved = [], oldBg = scene.background, oldEnv = scene.environment, oldFog = scene.fog;
  scene.background = null; scene.environment = null; scene.fog = null;
  let id = 0;
  scene.children.forEach((top) => {
    let n = 0, add = 0;
    top.traverse((m) => { if (m.isMesh) { n++; const mt = Array.isArray(m.material) ? m.material[0] : m.material; if (mt.blending === T.AdditiveBlending) add++; } });
    if (!n) return;
    if (add === n) { saved.push([top, top.visible, true]); top.visible = false; return; }
    const mat = new T.MeshBasicMaterial({ color: new T.Color().setRGB(++id * 3 / 255, 0, 0, T.LinearSRGBColorSpace), side: T.DoubleSide });
    top.traverse((m) => { if (m.isMesh) { saved.push([m, m.material]); m.material = mat; } });
  });
  cam.updateMatrixWorld(true);
  r.render(scene, cam);
  const url = r.domElement.toDataURL("image/png");
  saved.forEach(([o, v, hidden]) => { if (hidden) o.visible = v; else o.material = v; });
  scene.background = oldBg; scene.environment = oldEnv; scene.fog = oldFog;
  r.dispose();
  return url;
})()"""


def render():
    base = serve()
    with Browser(W, H, headless=False) as b:
        b.media(prefers_color_scheme="light", prefers_reduced_motion="reduce")
        b.size(W, H)
        b.nav(base + "/index.html", 0.5)
        b.js("sessionStorage.removeItem('room-gl-failed')")
        b.nav(base + "/index.html?room", 0.2)
        for _ in range(240):
            if b.js("!!(window.ROOMGL && window.ROOMGL.ready)"):
                break
            time.sleep(0.5)
        else:
            sys.exit("the room did not come up")
        time.sleep(1)
        url = b.js(IDS)
    data = np.frombuffer(base64.b64decode(url.split(",", 1)[1]), np.uint8)
    return cv2.imdecode(data, cv2.IMREAD_COLOR)[..., 2].astype(int)  # (the red channel, where the id is)


def outlines(red):
    groups = []
    for v in np.unique(red):
        if v == 0 or v % 3:  # (the edges between two colours blend into others: only the exact ones are an id)
            continue
        mask = cv2.morphologyEx((red == v).astype("uint8") * 255, cv2.MORPH_OPEN, np.ones((2, 2), np.uint8))
        area = int(mask.sum() // 255)
        if area < MIN_AREA:
            continue
        found, _ = cv2.findContours(mask, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_SIMPLE)
        d = ""
        for c in found:
            if cv2.contourArea(c) < MIN_AREA / 2:
                continue
            a = cv2.approxPolyDP(c, EPS, True).reshape(-1, 2)
            if len(a) < 3:
                continue
            d += f"M{a[0][0]} {a[0][1]}" + "".join(f"l{q[0] - p[0]} {q[1] - p[1]}" for p, q in zip(a, a[1:])) + "z"
        if d:
            ys, xs = np.nonzero(mask)
            groups.append((area, float(ys.mean()), float(xs.mean()), d))
    big = sorted([g for g in groups if g[0] > BIG], key=lambda g: -g[0])
    rest = sorted([g for g in groups if g[0] <= BIG], key=lambda g: (g[1] // 140, g[2]))
    return [g[3] for g in big + rest]


def main():
    paths = outlines(render())
    svg = "".join(f'<path style="--i:{i}" pathLength="1" d="{d}"/>' for i, d in enumerate(paths))
    markup = (
        f'<div class="room-loader" role="status"><svg aria-hidden="true" viewBox="0 0 {W} {H}" preserveAspectRatio="xMidYMid slice" fill="none">{svg}</svg>'
        "<p>Building the room</p></div>"
    )
    out = (
        "// Generated by tools/room-loader.py (python tools/room-loader.py): the room's outline, which index.html's styles draw while the scene is built.\n"
        "// Written into the page by index.html's body, only for a reader who has the room.\n"
        f"document.write({json.dumps(markup)});\n"
    )
    (ROOT / "gl" / "loader.js").write_text(out, encoding="utf-8", newline="\n")
    print(f"gl/loader.js: {len(paths)} outlines, {len(out) / 1024:.1f} kB")


main()
