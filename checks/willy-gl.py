"""Willy in the scene (#160, ticket 09): the cat is drawn into the same three.js scene as the room (`?roomgl&willy`; the CSS room's own Willy, with the
canvases over it, is what `willy-*.py` check until the scene replaces it): no canvas of his own; he is hidden by what stands in front of him (the
computer) and hides what is behind him, judged by the scene's depth and not by outlines; his shadow is the scene's light's (castShadow); he walks the
scene's surfaces (the desk, the cushion, the shelf, the computer's top) and keeps out of its solids (`ROOM`, made from the scene: gl/room-api.js); his
button is the room's last Tab stop and answers Enter; under reduced motion he sleeps on the cushion. Headless Chrome, software drawing, a minute or two.

What of his world is not in the scene yet is not checked here: the plant (willy-gl-plant.py) and the fly (willy-fly.py: ticket 13, a PR of its own); the toys, what he knocks off the
desk and the mug and the jar he taps are in the scene and checked by willy-gl-play.py; that he keeps out of the way of the objects that are links (willy-way.py:
ticket 11); the old computer's keyboard and sounds (willy-props.py, willy-sound.py: ticket 14); his box (willy-box.py), that he never flips
(willy-flips.py: a clock that moves 1/60 s a frame, for the scene) and that he can be petted by the pointer (willy-pet.py) until the scene is the room: all
of those stay as they are and keep passing on the CSS room."""
import json
import sys
import time

from cdp import Browser
from serve import serve

failures = []
ENTER = chr(13)
LABEL = "Willy. You can pet him!"
# (and the room's light on, as left: a first load of a visit is dark for a few seconds, and the pictures he is compared in would change with it)
KEYS = "localStorage.setItem('site:room','1');localStorage.setItem('room-gl','1');sessionStorage.setItem('room-light','on')"


def check(ok, what):
    print(("ok    " if ok else "FAIL  ") + what)
    if not ok:
        failures.append(what)


def key(b, name, code, vk, text=None):
    extra = {"text": text} if text else {}
    b.call("Input.dispatchKeyEvent", type="keyDown", key=name, code=code, windowsVirtualKeyCode=vk, **extra)
    b.call("Input.dispatchKeyEvent", type="keyUp", key=name, code=code, windowsVirtualKeyCode=vk)


def until(b, expr, s, step=0.25):
    end = time.time() + s
    while time.time() < end:
        v = b.js(expr)
        if v:
            return v
        time.sleep(step)
    return None


def load(b, reduce, query="?room&willy"):
    b.media(prefers_reduced_motion="reduce" if reduce else "no-preference", prefers_color_scheme="light")
    b.size(1440, 900)
    b.nav(base + "/index.html", 0.5)
    b.js("sessionStorage.removeItem('room-gl-failed');" + KEYS)
    b.nav(base + "/index.html" + query, 1)
    until(b, "!!(window.ROOMGL && window.ROOMGL.ready)", 40)
    return until(b, "!!(window.ROOMGL && window.ROOMGL.willy)", 150)


# page helpers: a frame drawn, the pixel of the window, the computer's outline on the screen, what differs with and without him
HELPERS = r"""
window.__h = {
  frames: async (n = 2) => { for (let i = 0; i < n; i++) { const d = ROOMGL.drawn; ROOMGL.redraw(); let k = 0; while (ROOMGL.drawn <= d && k++ < 400) await new Promise((r) => setTimeout(r, 16)); } },
  hull: (pts) => { pts = pts.map((p) => p.slice()).sort((a, b) => a[0] - b[0] || a[1] - b[1]); const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]); const lo = [], up = []; for (const p of pts) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); } for (const p of pts.slice().reverse()) { while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); } return lo.slice(0, -1).concat(up.slice(0, -1)); },
  inside: (h, x, y) => { let s = 0; for (let i = 0; i < h.length; i++) { const [ax, ay] = h[i], [bx, by] = h[(i + 1) % h.length], c = (bx - ax) * (y - ay) - (by - ay) * (x - ax); if (!c) continue; if (s && Math.sign(c) !== s) return false; s = Math.sign(c); } return h.length > 2; },
  // the computer's case on the screen: the hull of where its own vertices are drawn (not of its box, which a turned thing's is bigger than)
  pc: () => { const T = ROOMGL.THREE, c = ROOMGL.camera, case_ = ROOMGL.objects.pc.children[0], v = new T.Vector3(), pts = []; case_.updateMatrixWorld(true);
    case_.traverse((o) => { if (!o.isMesh) return; const p = o.geometry.attributes.position, step = Math.max(1, Math.floor(p.count / 800)); for (let i = 0; i < p.count; i += step) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).project(c); pts.push([((v.x + 1) / 2) * innerWidth, ((1 - v.y) / 2) * innerHeight]); } });
    return window.__h.hull(pts); },
  read: (pts) => pts.map(([x, y]) => ROOMGL.pixel(x, y)),
};
"""

# him held at x, y on the desk facing heading, drawn with and without him (or without his shadow): the pixels of a grid over the box round him
COMPARE = """(async (x, y, heading, what) => {
  const h = window.__h, W = ROOMGL.willy;
  W.hold(x, y, 'desk', heading, 'idle');
  await h.frames(3);
  const a = W.w.area(), pad = what === 'shadow' ? 90 : 0;
  const pts = [];
  for (let px = Math.floor(a.left - pad); px < a.right + pad; px += 5) for (let py = Math.floor(a.top - pad); py < a.bottom + pad; py += 5) if (px > 0 && py > 0 && px < innerWidth && py < innerHeight) pts.push([px, py]);
  const skins = [];
  ROOMGL.scene.traverse((o) => { if (o.isSkinnedMesh) skins.push(o); });
  const was = skins.map((o) => o.castShadow);
  const set = (v) => { if (what === 'shadow') skins.forEach((o, i) => (o.castShadow = v && was[i])); else W.w.visible = v; };
  const withHim = h.read(pts);
  set(false);
  await h.frames(3);
  const without = h.read(pts);
  set(true);
  await h.frames(2);
  const pc = h.pc();
  // (a point well inside the case's outline: a few px from its edge on every side)
  const deep = ([px, py]) => [[0, 0], [6, 0], [-6, 0], [0, 6], [0, -6]].every(([dx, dy]) => h.inside(pc, px + dx, py + dy));
  const out = { n: pts.length, inPc: 0, inPcDiff: 0, diff: 0, darker: 0, lighter: 0 };
  pts.forEach((p, i) => {
    const d = Math.max(...[0, 1, 2].map((k) => Math.abs(withHim[i][k] - without[i][k])));
    const dl = withHim[i][0] + withHim[i][1] + withHim[i][2] - (without[i][0] + without[i][1] + without[i][2]);
    if (d > 6) { out.diff++; if (dl < 0) out.darker++; else out.lighter++; }
    if (deep(p)) { out.inPc++; if (d > 6) out.inPcDiff++; }
  });
  return out;
})"""

base = serve()
b = Browser(1460, 1000, headless=True)
try:
    # (what the page says of itself, to see that nothing went wrong)
    b.call("Page.addScriptToEvaluateOnNewDocument", source="window.__log=[];['warn','error'].forEach(k=>{const o=console[k];console[k]=(...a)=>{window.__log.push(k+': '+a.map(x=>String(x&&x.stack||x)).join(' ').slice(0,300));o.apply(console,a)}});addEventListener('error',e=>window.__log.push('error: '+e.message));addEventListener('unhandledrejection',e=>window.__log.push('error: '+String(e.reason&&e.reason.stack||e.reason).slice(0,300)));")
    # without ?willy there is no Willy: the room is as it was
    ok = load(b, True, "?room") is None
    time.sleep(1)
    check(ok and b.js("!!(window.ROOMGL && ROOMGL.ready)") and not b.js("!!document.querySelector('.willy-pet')"), "without ?willy the scene is up and there is no Willy and no button for him")

    # ---- under reduced motion: asleep on the cushion, in the scene, with no canvas of his own ----
    check(load(b, True), "Willy is there under reduced motion")
    skins = b.js("(() => { let n = 0; ROOMGL.scene.traverse((o) => { if (o.isSkinnedMesh) n++; }); return n; })()")
    check(skins >= 1, f"his body is in the scene ({skins} skinned meshes)")
    check(b.js("document.querySelectorAll('canvas.willy, canvas.willy-low, canvas.willy-shadow').length") == 0, "he has no canvas of his own, no flat copy and no shadow canvas")
    check(b.js("document.querySelectorAll('canvas').length") == 1, "the page has the scene's one canvas")
    names = b.js("ROOM.surfaces.map((s) => s.name).join(',')")
    check(names == "desk,perch,shelf,top,floor,seat", f"his surfaces come from the scene: the desk, the cushion, the shelf, the computer's top, the floor and the chair's seat ({names})")
    now = b.js("(() => { const n = ROOMGL.willy.now(); return { clip: n.clip, z: n.z, perch: ROOMGL.willy.SURF.perch.z, sink: ROOM.sink(n.x, n.y, n.z) }; })()")
    check(now["clip"].startswith("sleep") and now["z"] == now["perch"], f"he sleeps on the cushion ({now})")
    # (the cushion gives under him from the first frame, with no easing: reduced motion shows no movement)
    check(now["sink"] >= 8, f"and he lies in the dent the cushion has taken under him ({now['sink']:.1f} px)")
    # his surfaces' heights are the scene's own: the fleece's top, the shelf board's top, the computer's top with Cupid's letter on it
    tops = b.js("""(() => { const T = ROOMGL.THREE, O = ROOMGL.objects, top = (g, name) => { let m = null; g.traverse((o) => { if (!m && o.name === name) m = o; }); return new T.Box3().setFromObject(m).max.z; };
      const pc = new T.Box3().setFromObject(O.post).max.z;
      return { fleece: top(O.window, 'fleece'), shelf: top(O.shelf, 'shelf-board'), post: pc, surfaces: Object.fromEntries(ROOM.surfaces.map((s) => [s.name, s.z])) }; })()""")
    sf = tops["surfaces"]
    check(abs(sf["perch"] - tops["fleece"]) <= 4 and abs(sf["shelf"] - tops["shelf"]) <= 2 and abs(sf["top"] - tops["post"]) <= 5, f"they stand at the heights of what they are in the scene ({sf} against {tops})")
    # his button: the last Tab stop, labelled; Enter is answered, and the live line says what he did
    box = b.js("(() => { const t = document.querySelector('.willy-pet'); if (!t || t.hidden) return null; const r = t.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, label: t.getAttribute('aria-label'), l: r.left, t: r.top, r: r.right, b: r.bottom }; })()")
    check(box is not None and box["label"] == LABEL, f"his button is there, on him ({box})")
    where = b.js("(() => { const n = ROOMGL.willy.now(); return ROOMGL.project(n.x, n.y, n.z); })()")
    check(box is not None and box["l"] <= where[0] <= box["r"] and box["t"] <= where[1] <= box["b"], f"it is round where he lies on the screen ({where})")
    b.js("document.activeElement.blur(); document.querySelector('.willy-pet').focus()")
    key(b, "Enter", "Enter", 13, ENTER)
    live = until(b, "(document.querySelector('.willy-live') || {}).textContent", 5)
    check(bool(live), f"Enter on him is answered, and the live line says so ({live!r})")

    # ---- with motion: held behind the computer he is hidden by it, in front of it he hides it ----
    check(load(b, False), "Willy is there where motion is allowed")
    b.js(HELPERS)
    # places on the desk where he fits, and the computer's outline overlaps the box round him: behind it (further from the reader) and in front of it
    spots = b.js("""(() => { const h = window.__h, W = ROOMGL.willy, pc = ROOM.boxes().find((o) => o.name === 'the computer'), hull = h.pc(), out = { behind: [], front: [] };
      const depth = (x, y, z) => -x + y + z, mid = depth((pc.x0 + pc.x1) / 2, (pc.y0 + pc.y1) / 2, pc.z1 / 2);
      for (let x = pc.x0 - 260; x <= pc.x1 + 260; x += 40) for (let y = pc.y0 - 330; y <= pc.y1 + 330; y += 40) {
        const [sx, sy] = ROOM.toScreen(x, y, 60);
        const d = depth(x, y, 60) > mid ? 'front' : 'behind';
        // (his middle over the computer's outline, or within a hand of it for the one in front, which is only a part of him over it)
        const near = d === 'front' ? [[0, 0], [60, 0], [-60, 0], [0, 60], [0, -60], [40, 40], [-40, -40]].some(([dx, dy]) => h.inside(hull, sx + dx, sy + dy)) : h.inside(hull, sx, sy);
        if (!near) continue;
        const heading = d === 'front' ? 90 : 270;
        if (W.w.fits(x, y, 0, heading, 'idle', { on: W.SURF.desk })) out[d].push([x, y, heading]);
      }
      return out; })()""")
    for k in spots:
        spots[k] = spots[k][:: max(1, len(spots[k]) // 10)][:10]
    check(len(spots["behind"]) and len(spots["front"]), f"there are places behind and in front of the computer where he fits and the computer is in front of or behind part of him ({spots})")
    # (one of them leaves part of him over the computer's outline, hidden, and part of him beside it, drawn)
    tried = []
    for x, y, hd in spots["behind"]:
        r = b.js(f"{COMPARE}({x}, {y}, {hd}, 'hidden')")
        tried.append((round(x), round(y), r["inPc"], r["inPcDiff"], r["diff"]))
    # the one that leaves the most of him hidden by the computer's outline while some of him shows
    ok_ = [t for t in tried if t[2] >= 40 and t[4] >= 40]
    best = min(ok_, key=lambda t: t[3] / t[2]) if ok_ else None
    check(best is not None, f"he can be held where the computer is in front of part of him and part of him shows ({tried})")
    # (every place where a good part of him is over the computer's outline, not the luckiest one)
    over = [t for t in tried if t[2] >= 150]
    bad = [t for t in over if t[3] > max(6, t[2] * 0.01)]
    check(len(over) >= 3 and not bad, f"behind the computer, what of him is over it is hidden by it, in each of {len(over)} places; the ones where he is not: {bad} (x, y, px in its outline, changed in it, changed in all)")
    front = None
    for x, y, hd in spots["front"]:
        r = b.js(f"{COMPARE}({x}, {y}, {hd}, 'hides')")
        if r["inPc"] >= 40 and (front is None or r["inPc"] > front[1]["inPc"]):
            front = ((x, y), r)
    check(front is not None, "he can be held where he is in front of the computer")
    if front:
        r = front[1]
        check(r["inPcDiff"] >= 30, f"in front of the computer he covers it: {r['inPcDiff']} of {r['inPc']} px of its outline under him changed")

    # ---- his shadow is the scene's light's ----
    shadow = None
    for x, y in [(900, 600), (1000, 470), (330, 330), (800, 880)]:
        ok = b.js(f"(() => {{ const W = ROOMGL.willy; return W.w.fits({x}, {y}, 0, 90, 'idle', {{ on: W.SURF.desk }}); }})()")
        if ok:
            shadow = b.js(f"{COMPARE}({x}, {y}, 90, 'shadow')")
            break
    check(shadow is not None and shadow["darker"] >= 30 and shadow["lighter"] <= shadow["darker"] * 0.05, f"he casts a shadow on the desk: pixels darker with it, none lighter ({shadow})")
    b.js("ROOMGL.willy.release()")

    # ---- he walks: moves about the scene's surfaces, and is always on one of them ----
    seen = []
    for _ in range(24):
        time.sleep(1.2)
        seen.append(b.js("(() => { const W = ROOMGL.willy, n = W.now(); return [n.x, n.y, n.z, n.clip, W.w.into(n.x, n.y, n.z, n.h, n.clip.replace(/-(air|from|to)$/, ''), null, n.z === W.SURF.seat.z ? ['seat'] : [])]; })()"))
    zs = b.js("[...new Set(ROOM.surfaces.map((s) => s.z).concat(ROOM.lows().map((l) => l.z)))]")
    moved = max(((a[0] - c[0]) ** 2 + (a[1] - c[1]) ** 2) ** 0.5 for a in seen for c in seen)
    check(moved > 80, f"he moves about, {moved:.0f} px between where he was at most")
    off = [s for s in seen if min(abs(s[2] - z) for z in zs) > 25 and not s[3].startswith("jump")]
    check(not off, f"and he is always on a surface or over a low thing, or in a jump ({off[:2]})")
    # (his box is one he goes into, on purpose, and sits in)
    inside = [(round(s_[0]), round(s_[1]), s_[3], s_[4]) for s_ in seen if [n for n in (s_[4] or []) if n != "Willy's box"] and not s_[3].startswith("jump")]
    check(not inside, f"he never goes into anything solid: the outlines of the scene's things are the boundaries he keeps out of ({len(seen)} samples; into: {inside[:3]})")

    # ---- the floor: down the desk's front edge and back up, by jumps that clear the desk, and on the floor he keeps out of the chair, the wastebasket and the legs ----
    way = b.js("""(async () => { const { arc } = await import('./willy-paths.js'); const W = ROOMGL.willy, P = W.P, w = W.w, out = { down: null, up: null, hops: [P.hops('floor', 'desk').length, P.hops('desk', 'floor').length], into: [], under: 0 };
      const kinds = (r) => r && r.map((l) => (l.walk ? 'walk' : 'jump ' + l.jump.a + '>' + l.jump.b)).join(' ');
      const desk = W.SURF.desk, floor = W.SURF.floor;
      for (let n = 0; n < 8 && !(out.down && out.up); n++) {
        const s = P.spot('desk', 'walk'), f = P.spot('floor', 'walk');
        if (!s || !f) continue;
        const r = await P.route({ surface: 'desk', x: s[0], y: s[1], heading: s[2] }, { surface: 'floor', x: f[0], y: f[1], heading: f[2] });
        if (r) {
          out.down = kinds(r);
          const d = P.spot('desk', 'walk');
          const r2 = d && (await P.route({ surface: 'floor', x: f[0], y: f[1], heading: f[2] }, { surface: 'desk', x: d[0], y: d[1], heading: d[2] }));
          if (r2) out.up = kinds(r2);
          // (every jump, sampled: the feet are never under the desk, and he is clear of what is solid but the desk and the floor)
          for (const l of [...r, ...(r2 || [])]) if (l.jump) for (let q = 0.05; q < 0.96; q += 0.05) {
            const p = arc(l.jump, q);
            if (p[0] > desk.x0 && p[0] < desk.x1 && p[1] > desk.y0 && p[1] < desk.y1 && p[2] < desk.z - 2) out.under++;
          }
        }
      }
      return out; })()""")
    check(way["hops"][0] >= 3 and way["hops"][1] >= 3, f"there are ways down off the desk's front edge and back up ({way['hops']})")
    # (down by the seat is a way too, desk to seat to floor, as up is, floor to seat to desk: the planner picks among them by their length)
    check(way["down"] in ("walk jump desk>floor walk", "walk jump desk>seat walk jump seat>floor walk") and way["up"] in ("walk jump floor>desk walk", "walk jump floor>seat walk jump seat>desk walk"), f"he can go from the desk to the floor and back ({way['down']}; {way['up']})")
    check(way["under"] == 0, f"in those jumps his feet are never under the desk ({way['under']} samples)")
    # (on the floor, with motion: the action itself)
    floored = b.js("""(async () => { const W = ROOMGL.willy, w = W.w, out = { floor: 0, into: [], zs: [] };
      for (let t = 0; t < 90 && out.floor < 12; t++) {
        // (asked again while he is not on the floor: an action he cannot start from where he is, up on the shelf, is dropped)
        if (t % 4 === 0 && out.floor === 0) W.act('explore the floor');
        await new Promise((r) => setTimeout(r, 1000));
        const n = W.now();
        if (Math.abs(n.z - W.SURF.floor.z) < 0.5) {
          out.floor++;
          const clip = n.clip.replace(/-(air|from|to)$/, '');
          const inside = w.into(n.x, n.y, n.z, n.h, clip);
          if (inside.length && !n.clip.startsWith('jump')) out.into.push([Math.round(n.x), Math.round(n.y), n.clip, inside.join('+')]);
        }
      }
      return out; })()""")
    check(floored["floor"] >= 3, f"he explores the floor: {floored['floor']} samples on it")
    check(not floored["into"], f"and on it he keeps out of the chair, the wastebasket and the desk's legs (into: {floored['into'][:3]})")

    # ---- the chair's seat: up onto it by a jump, to sit, sleep and sharpen his claws against the back; it gives under him as the cushion does ----
    seat = b.js("""(async () => { const W = ROOMGL.willy, P = W.P, S = W.SURF.seat, out = { seat: [S.x0, S.y0, S.x1, S.y1, S.z], q: S.q, back: S.back, hops: [P.hops('desk', 'seat').length, P.hops('floor', 'seat').length, P.hops('seat', 'desk').length], route: null };
      const kinds = (r) => r && r.map((l) => (l.walk ? 'walk' : 'jump ' + l.jump.a + '>' + l.jump.b)).join(' ');
      for (let n = 0; n < 10 && !out.route; n++) {
        const s = P.spot('desk', 'walk'), f = P.spot('seat', 'sit');
        if (!s || !f) continue;
        const r = await P.route({ surface: 'desk', x: s[0], y: s[1], heading: s[2] }, { surface: 'seat', x: f[0], y: f[1], heading: f[2] });
        if (r) out.route = kinds(r);
      }
      return out; })()""")
    check(seat["hops"][0] >= 1 and seat["hops"][1] >= 1 and seat["hops"][2] >= 1, f"there are jumps onto the seat from the desk and the floor, and off it to the desk ({seat['hops']})")
    check(bool(seat["route"]) and seat["route"].endswith("jump desk>seat walk") or bool(seat["route"]) and seat["route"].endswith("jump floor>seat walk"), f"he can go from the desk onto the seat, straight or by the floor ({seat['route']})")
    # (the seat is the chair's own, turned as it is: a rectangle of 244 by 262, between the arms and in front of the back, not a square left inside it)
    edges = sorted(((a[0] - b_[0]) ** 2 + (a[1] - b_[1]) ** 2) ** 0.5 for a, b_ in zip(seat["q"], seat["q"][1:] + seat["q"][:1]))
    check(len(seat["q"]) == 4 and abs(edges[0] - 244) <= 3 and abs(edges[3] - 262) <= 3, f"and its surface is the seat between its arms, turned as the chair is ({seat['q']}, edges {[round(e) for e in edges]})")
    chair = b.js("""(async () => { const W = ROOMGL.willy, S = W.SURF.seat, o = { slept: null, sink: 0, dent: 0, rest: null, claws: null, into: [], out: null };
      const wait = async (name, done, s) => { for (let t = 0; t < s; t++) { if (t % 6 === 0) W.act(name); await new Promise((r) => setTimeout(r, 1000)); const n = W.now(); if (Math.abs(n.z - S.z) < 0.5 && done(n)) return n; } return null; };
      const top = () => { const g = ROOMGL.objects.chair.getObjectByName('seat').geometry.attributes.position; let m = 1e9; for (let i = 0; i < g.count; i++) if (Math.abs(g.getX(i)) < 100 && Math.abs(g.getY(i)) < 100 && g.getZ(i) > 8) m = Math.min(m, g.getZ(i)); return m; };
      const flat = top();
      window.__flat = flat;
      window.__jumped = false;
      setInterval(() => { if (/^jump/.test(W.now().clip)) window.__jumped = true; }, 80);
      const n = await wait('nap on the chair', (n) => n.clip === 'sleep-idle', 80);
      if (n) {
        o.slept = [Math.round(n.x), Math.round(n.y)];
        o.jumped = window.__jumped;
        o.in = (() => { const q = S.q; let pos = 0, neg = 0; q.forEach((u, i) => { const v = q[(i + 1) % 4], c = (v[0] - u[0]) * (n.y - u[1]) - (v[1] - u[1]) * (n.x - u[0]); c > 0 ? pos++ : neg++; }); return pos === 4 || neg === 4; })();
        await new Promise((r) => setTimeout(r, 1500));
        o.sink = ROOM.sink(n.x, n.y, n.z);
        o.dent = flat - top();
        o.into = W.w.into(n.x, n.y, n.z, n.h, 'sleep-idle', null, ['seat']);
      }
      const c = await wait('sharpen claws on the chair', (n) => n.clip === 'claws', 80);
      if (c) {
        await new Promise((r) => setTimeout(r, 1200));
        const m = W.now(), r = (S.back.heading * Math.PI) / 180, d = (S.back.x - m.x) * Math.cos(r) - (S.back.y - m.y) * Math.sin(r);
        o.claws = { facing: Math.round(((m.h - S.back.heading + 540) % 360) - 180), reach: Math.round(d), clip: m.clip };
      }
      return o; })()""")
    check(chair["slept"] is not None and chair["in"] and chair["jumped"], f"he gets up on the chair to sleep, by a jump, and where he lies is on the seat ({chair['slept']}, jumped: {chair['jumped']})")
    check(chair["sink"] >= 8 and chair["dent"] >= 8, f"the seat gives under him asleep: he is let down {chair['sink']:.1f} px and it is dented {chair['dent']:.1f} px")
    check(not chair["into"], f"asleep, he is in nothing solid ({chair['into']})")
    check(chair["claws"] is not None and abs(chair["claws"]["facing"]) <= 15 and 110 <= chair["claws"]["reach"] <= 160, f"he stands up against the back to sharpen his claws, facing it, a paw's reach from it ({chair['claws']})")
    # (and it comes back up when he has gone)
    b.js("ROOMGL.willy.act('back to the desk')")
    until(b, "ROOMGL.willy.now().z === 0", 90)
    time.sleep(1.5)
    check(b.js("(() => { const g = ROOMGL.objects.chair.getObjectByName('seat').geometry.attributes.position; let m = 1e9; for (let i = 0; i < g.count; i++) if (Math.abs(g.getX(i)) < 100 && Math.abs(g.getY(i)) < 100 && g.getZ(i) > 8) m = Math.min(m, g.getZ(i)); return m; })() >= window.__flat - 0.05") , "and the seat is back as it was once he is up and gone")
    errors = [m for m in b.js("(window.__log || [])") or [] if not m.startswith("warn")]
    check(not errors, f"nothing went wrong ({errors[:2]})")
finally:
    b.close()

sys.exit(1 if failures else 0)
