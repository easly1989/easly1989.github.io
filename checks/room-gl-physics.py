"""What moves by physics in the scene (#160, ticket 13, slice A: gl/physics.js, Rapier): the room is built as colliders (the floor, the walls, the desk and the mat, a convex hull for each
mesh of the scene's objects, the triangles of the open ones); the odds and ends on the desk are bodies, asleep and not drawn again until something pushes them; a ball dropped on the
desk comes to rest on its surface and goes to sleep; a ball rolled at a book does not pass through it; one dropped over Willy's box goes into it; a pencil pushed over the edge
falls to the floor, and the live line is told (`knocked`); his paw pushes what it meets, and flicks what it was asked to; and under reduced motion nothing moves. The look is
judged on a real GPU (checks/README.md)."""
import sys
import time

from cdp import Browser
from serve import serve

failures = []


def check(ok, what):
    print(("ok    " if ok else "FAIL  ") + what)
    if not ok:
        failures.append(what)


READY = "!!(window.ROOMGL && window.ROOMGL.ready && window.ROOMGL.physics)"
KEYS = "localStorage.setItem('site:room','1');localStorage.setItem('room-gl','1');sessionStorage.setItem('room-light','on')"
BALL = """((x, y, z, r) => { const T = ROOMGL.THREE, m = new T.Mesh(new T.SphereGeometry(r, 24, 16), new T.MeshStandardMaterial({ color: '#c44' }));
  m.position.set(x, y, z); ROOMGL.scene.add(m); ROOMGL.physics.add(m, { shape: { ball: r }, name: 'ball' }); window.__balls = (window.__balls || []).concat(m); return window.__balls.length - 1; })"""


def wait(b, expr, limit=60):
    t = time.time()
    while time.time() - t < limit:
        try:
            if b.js(expr):
                return True
        except RuntimeError:
            pass
        time.sleep(0.2)
    return False


def load(b, base, motion):
    b.media(prefers_color_scheme="light", prefers_reduced_motion=motion)
    b.nav(base + "/index.html", 0.5)
    b.js(KEYS)
    b.call("Page.navigate", url=base + "/index.html?room&weather=clear-day&radio=0&odds&toys=none")
    ok = wait(b, READY)
    time.sleep(2)
    return ok


def where(b, i):
    return b.js(f"ROOMGL.physics.where(__balls[{i}])")


base = serve()
b = Browser(1440, 900, headless=False)
try:
    b.size(1440, 900)
    check(load(b, base, "no-preference"), "the scene is up with its physics")
    check(b.js("ROOMGL.physics.solids") > 100, f"the room is built as colliders ({b.js('ROOMGL.physics.solids')})")
    st = b.js("ROOMGL.physics.state()")
    odds = [x for x in st["bodies"] if x["name"] != "plant"]
    check(len(odds) == 7 and all(x["asleep"] for x in st["bodies"]) and st["running"] is False, "the seven odds and ends are bodies, asleep, and nothing is running")
    check(len(st["bodies"]) - len(odds) == 1, "and the plant's pot is one too, on the shelf (slice D)")
    # (the odds and ends are put where they cannot be in the way: a row along the desk's back edge, on the bare wood)
    b.js("Object.entries(ROOMGL.objects).filter(([n]) => n.startsWith('loose-')).forEach(([n, o], k) => ROOMGL.physics.place(o, [-900 + k * 130, 560, -4]))")
    time.sleep(1.5)

    def clear():
        b.js("(window.__balls || []).forEach((m) => { ROOMGL.physics.drop(m); m.removeFromParent(); }); window.__balls = []")

    # ---- a ball dropped on the mat comes to rest on it and sleeps
    i = b.js(BALL + "(-300, -100, 250, 28)")
    b.js(f"ROOMGL.physics.push(__balls[{i}], [0, 0, 0])")
    wait(b, f"ROOMGL.physics.where(__balls[{i}]).still", 10)
    w = where(b, i)
    check(w["still"] and abs(w["z"] - 28) < 2.5 and abs(w["x"] + 300) < 60, f"a ball dropped on the mat comes to rest on it and sleeps (z {w['z']:.1f})")
    clear()
    # ---- a ball rolled at the agenda moves and does not pass through it
    box = b.js("(() => { const bx = new ROOMGL.THREE.Box3().setFromObject(ROOMGL.objects.agenda); return [bx.min.x, bx.max.x, bx.min.y, bx.max.y, bx.max.z]; })()")
    cy = (box[2] + box[3]) / 2
    j = b.js(BALL + f"({box[1] + 150}, {cy}, 30, 28)")
    b.js(f"ROOMGL.physics.push(__balls[{j}], [-900, 0, 0])")
    time.sleep(3.5)
    w = where(b, j)
    inside = box[0] < w["x"] < box[1] and box[2] < w["y"] < box[3] and w["z"] < box[4]
    check(not inside and w["x"] < box[1] + 140 and w["x"] > box[1] - 10, f"a ball rolled at the agenda moves, stops at it and is not inside it (x {w['x']:.0f} from {box[1] + 150:.0f}, the agenda's east edge {box[1]:.0f})")
    clear()
    # ---- a ball dropped over Willy's box goes into it
    nb = b.js("(() => { const bx = new ROOMGL.THREE.Box3().setFromObject(ROOMGL.objects.nest); return [(bx.min.x + bx.max.x) / 2, (bx.min.y + bx.max.y) / 2, bx.max.z, bx.min.x, bx.max.x, bx.min.y, bx.max.y]; })()")
    k = b.js(BALL + f"({nb[0]}, {nb[1]}, {nb[2] + 160}, 24)")
    b.js(f"ROOMGL.physics.push(__balls[{k}], [0, 0, 0])")
    wait(b, f"ROOMGL.physics.where(__balls[{k}]).still", 10)
    w = where(b, k)
    check(nb[3] < w["x"] < nb[4] and nb[5] < w["y"] < nb[6] and w["z"] < nb[2] - 10, f"a ball dropped over Willy's box goes into it (z {w['z']:.0f}, its rim {nb[2]:.0f})")
    clear()
    # ---- a ball at the desk's front edge, pushed over it, falls to the floor, and it is said
    b.js("window.__told = []; ROOMGL.physics.on('knocked', (e) => __told.push(e.name))")
    e = b.js(BALL + "(560, -430, 30, 24)")
    b.js(f"ROOMGL.physics.push(__balls[{e}], [0, -1500, 0])")
    wait(b, "ROOMGL.physics.state().fell.includes('ball')", 10)
    time.sleep(2)
    p2 = where(b, e)
    told = b.js("__told")
    check("ball" in b.js("ROOMGL.physics.state().fell") and (p2 is None or p2["z"] < -300) and told == ["ball"], f"a ball pushed over the desk's front edge falls to the floor and the live line is told ({p2 and round(p2['z'])}, said {told})")
    clear()
    # ---- a pencil is a cylinder: pushed across its length it rolls, and keeps rolling a good way
    pen = "ROOMGL.objects['loose-pencil']"
    b.js(f"ROOMGL.physics.place({pen}, [-500, 300, 0])")
    time.sleep(0.8)
    p0 = b.js(f"ROOMGL.physics.where({pen})")
    b.js(f"ROOMGL.physics.push({pen}, [0, -400, 0])")
    time.sleep(1.2)
    p1 = b.js(f"ROOMGL.physics.where({pen})")
    check(p1 is not None and p0["y"] - p1["y"] > 60, f"a pencil pushed across its length rolls ({round(p0['y'])} to {round(p1['y'])})")
    # ---- his paw pushes what it meets: the paw is brought across the coin, and the coin goes with it, as hard as the paw moves
    coin = "ROOMGL.objects['loose-coin']"
    b.js(f"ROOMGL.physics.place({coin}, [-300, -100, 0])")
    time.sleep(0.8)
    c = b.js(f"ROOMGL.physics.where({coin})")
    b.js(f"ROOMGL.physics.paw([{c['x'] - 70}, {c['y']}, 8], 1 / 20)")
    time.sleep(0.1)
    for s in range(1, 9):
        b.js(f"ROOMGL.physics.paw([{c['x'] - 70 + s * 16}, {c['y']}, 8], 1 / 20)")  # (320 px/s)
        time.sleep(0.05)
    b.js("ROOMGL.physics.paw(null)")
    time.sleep(1.5)
    c2 = b.js(f"ROOMGL.physics.where({coin})")
    moved = c2["x"] - c["x"]
    check(10 < moved < 350, f"his paw pushes what it meets, as hard as it moves, and no harder ({moved:.0f} px)")
    # ---- a flick: the next time the paw touches it, the coin is sent off the way it was asked
    b.js(f"ROOMGL.physics.place({coin}, [-300, -100, 0])")
    time.sleep(0.8)
    c = b.js(f"ROOMGL.physics.where({coin})")
    b.js(f"ROOMGL.physics.flick({coin}, [0, 1500, 0])")
    b.js(f"ROOMGL.physics.paw([{c['x'] - 70}, {c['y']}, 8], 1 / 20)")
    time.sleep(0.1)
    for s in range(1, 9):
        b.js(f"ROOMGL.physics.paw([{c['x'] - 70 + s * 16}, {c['y']}, 8], 1 / 20)")
        time.sleep(0.05)
    b.js("ROOMGL.physics.paw(null)")
    time.sleep(1.2)
    c2 = b.js(f"ROOMGL.physics.where({coin})")
    check(c2["y"] - c["y"] > 40 and c2["y"] - c["y"] > abs(c2["x"] - c["x"]), f"a flick sends the coin the way it was asked ({round(c['x'])},{round(c['y'])} to {round(c2['x'])},{round(c2['y'])})")
    # ---- under reduced motion nothing moves
    check(load(b, base, "reduce"), "again under reduced motion")
    refused = b.js(f"ROOMGL.physics.push(ROOMGL.objects['loose-pencil'], [900, 0, 0])")
    time.sleep(0.4)
    check(refused is False and b.js("ROOMGL.physics.state().running") is False, "under reduced motion a push moves nothing")
finally:
    b.close()
sys.exit(1 if failures else 0)
