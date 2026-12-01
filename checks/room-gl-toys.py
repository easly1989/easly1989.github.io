"""Willy's toys in the scene (#160, ticket 13, slice B: gl/toys.js, gl/rope.js): two to four of the five lie on the desk on each visit (all of them with ?toys, none with ?toys=none), each a body of
the physics, asleep until pressed, and a button last in the Tab order. Pressed, the yarn is sent off and pays out a real thread, a chain of beads of a length that is not the same each time, which
lies on the desk and goes through nothing, and a press when the thread is all out winds it back; the crinkle ball hops, the mouse spins, the treat bag tips over and spills treats that lie on the
desk (the ones it spills are at most three), the paper bag rustles; a toy is busy a moment after it is pressed; a key presses it as a click does; and under reduced motion nothing moves: the yarn
is shown out on its thread, the treats lie round the bag. The look is judged on a real GPU (checks/README.md)."""
import sys
import time

from cdp import Browser
from serve import serve

failures = []


def check(ok, what):
    print(("ok    " if ok else "FAIL  ") + what)
    if not ok:
        failures.append(what)


READY = "!!(window.ROOMGL && window.ROOMGL.ready && window.ROOMGL.toys)"
KEYS = "localStorage.setItem('site:room','1');localStorage.setItem('room-gl','1');sessionStorage.setItem('room-light','on')"
ALL = "yarn,ball,mouse,bag,paper"
NAMES = ["yarn", "crinkle ball", "catnip mouse", "treat bag", "paper bag"]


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


def load(b, base, motion, toys=ALL):
    b.media(prefers_color_scheme="light", prefers_reduced_motion=motion)
    b.nav(base + "/index.html", 0.5)
    b.js(KEYS)
    b.call("Page.navigate", url=base + f"/index.html?room&weather=clear-day&radio=0&toys={toys}")
    ok = wait(b, READY)
    time.sleep(2)
    return ok


def toy(b, kind):
    return b.js(f"(() => {{ const t = ROOMGL.toys.list().find((t) => t.kind === '{kind}'); return {{ x: t.x, y: t.y, z: t.z, yaw: t.yaw, up: t.up, still: t.still, laid: !!t.laid, beads: t.rope ? t.rope.beads : null, budget: t.rope ? t.rope.budget : null, state: t.rope ? t.rope.state : null}}; }})()")


def asleep(b, kind):
    return b.js(f"ROOMGL.toys.list().find((t) => t.kind === '{kind}').still") is True


# the way the yarn is sent: of 24, the one with the longest clear run on the desk (a ball boxed in by a book is not a failure of the thread)
ANGLE = "(() => { const y = ROOMGL.toys.list().find((t) => t.kind === 'yarn'); let best = 0, bestN = -1; for (let i = 0; i < 24; i++) { const a = i * Math.PI / 12; let n = 0; for (let k = 3; k <= 10; k++) { const x = y.x + Math.cos(a) * k * 30, v = y.y + Math.sin(a) * k * 30; if (x < -1150 || x > 650 || v < -550 || v > 550) break; if (ROOMGL.physics.touching([x, v, 26], 28).filter((m) => m !== 'room').length) break; n++; } if (n > bestN) { bestN = n; best = a; } } return best; })()"


base = serve()
b = Browser(1440, 900, headless=False)


def press_yarn():
    return b.js(f"ROOMGL.toys.touch('yarn', 'reader', {{ angle: {ANGLE} }})")


try:
    b.size(1440, 900)
    check(load(b, base, "no-preference", "none"), "the scene is up")
    check(b.js("ROOMGL.toys.list().length") == 0 and b.js("ROOMGL.loose.toys.length") == 0, "?toys=none: no toy on the desk")
    check(load(b, base, "no-preference", ALL), "the scene is up with all five toys")
    check(sorted(b.js("ROOMGL.loose.toys")) == sorted(ALL.split(",")), "?toys: all five are on the desk")
    st = b.js("ROOMGL.physics.state()")
    check(all(x["asleep"] for x in st["bodies"]) and st["running"] is False, "the toys are bodies, asleep, and nothing is running")
    labels = b.js("[...document.querySelectorAll('.room-link')].filter((e) => e.getClientRects().length).map((e) => e.getAttribute('aria-label'))")
    check(labels[-5:] == ["Play with the " + n for n in NAMES], f"a button on each, the last five of the Tab order, named as the CSS room's: {labels[-5:]}")
    # the pointer finds a toy: what is under the middle of its button is the toy
    for kind, n in zip(ALL.split(","), NAMES):
        x, y, w, h = b.js(f"(() => {{ const r = document.querySelector('.room-link[aria-label=\"Play with the {n}\"]').getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; }})()")
        # (some part of it is in the open: another toy, the jar or the computer may hide the middle of one)
        found = [b.js(f"ROOMGL.links.pickAt({x + w * fx}, {y + h * fy})") for fx in (0.3, 0.5, 0.7) for fy in (0.3, 0.5, 0.7)]
        check(len([f for f in found if f == "toy-" + kind]) >= 3, f"the {n} is what is under the pointer over it ({len([f for f in found if f == 'toy-' + kind])} of 9 points)")

    # ---- the yarn: sent off, it pays out a thread of its own length, which lies on the desk and goes through nothing
    p0 = toy(b, "yarn")
    check(press_yarn() is True, "pressing the yarn is answered")
    check(press_yarn() is False, "and it is busy for a moment: a second press at once is not")
    time.sleep(4)
    p1 = toy(b, "yarn")
    d = ((p1["x"] - p0["x"]) ** 2 + (p1["y"] - p0["y"]) ** 2) ** 0.5
    check(p1["beads"] and p1["beads"] >= 6 and 18 <= p1["budget"] <= 52, f"it has paid out a thread: {p1['beads']} beads of at most {p1['budget']} ({p1['beads'] and p1['beads'] * 8} px)")
    check(d > 30, f"and rolled {round(d)} px away (what is in its way stops it)")
    pts = b.js("ROOMGL.toys.list().find((t) => t.kind === 'yarn').rope.points()")
    near = [p for p in pts[1:] if ((p[0] - p1["x"]) ** 2 + (p[1] - p1["y"]) ** 2) ** 0.5 > 40]
    check(near and all(p[2] < 6.5 or p[2] > 60 for p in near), "the thread lies on the desk, not in the air")
    bad = b.js("(() => { const out = new Set(); const y = ROOMGL.toys.list().find((t) => t.kind === 'yarn'); for (const p of y.rope.points().slice(1)) if (Math.hypot(p[0] - y.x, p[1] - y.y) > 50) for (const n of ROOMGL.physics.touching([p[0], p[1], p[2]], 1)) out.add(n); out.delete('room'); out.delete('thread'); return [...out]; })()")
    check(bad == [], f"it goes through nothing: no bead is in a thing of the room, a toy or one of the odds and ends ({bad})")
    check(b.js("ROOMGL.toys.list().find((t) => t.kind === 'yarn').object.userData.pivot.scale.x") < 1, "the ball is smaller for the thread it gave")
    check(wait(b, "ROOMGL.physics.state().running === false", 30), "once the thread is out and still the loop stops: nothing keeps running")
    # (the length is not always the same: another visit's ball is sent again, until all its thread is out)
    time.sleep(3)
    press_yarn()
    time.sleep(4)
    p2 = toy(b, "yarn")
    check(p2["beads"] >= p1["beads"] or (p1["beads"] >= p1["budget"] and p2["beads"] < p1["beads"]), f"pressed again, it pays out more, or winds back if all of it was out ({p1['beads']} to {p2['beads']} of {p2['budget']})")
    # a press when all the thread is out winds it back
    for _ in range(5):
        if p2["beads"] >= p2["budget"]:
            break
        time.sleep(3)
        press_yarn()
        time.sleep(4)
        p2 = toy(b, "yarn")
    if p2["beads"] >= p2["budget"]:
        time.sleep(3)
        press_yarn()
        wait(b, "ROOMGL.toys.list().find((t) => t.kind === 'yarn').rope.beads <= 2", 15)
        p3 = toy(b, "yarn")
        check(p3["beads"] <= 2, f"with all the thread out, a press winds it back ({p2['beads']} to {p3['beads']} beads)")
    else:
        check(False, f"the thread did not run out in six presses ({p2['beads']} of {p2['budget']})")

    # ---- sent over the desk's front edge it goes, pays out the thread it has and hangs from it: the thread is held by the edge and the ball does not fall to the floor
    time.sleep(3)
    b.js("ROOMGL.toys.rewind()")
    yarn = "ROOMGL.objects['toy-yarn']"
    # (from a place on the desk with a clear way to the edge: nothing of the room or of the toys on the way)
    gx = b.js("(() => { for (let x = -900; x < 500; x += 80) { if (![-470, -520, -570].some((y) => ROOMGL.physics.touching([x, y, 26], 30).filter((n) => n !== 'room').length)) return x; } return null; })()")
    check(gx is not None, "the desk has a clear way to its front edge for the yarn")
    gx = gx or 0
    b.js(f"ROOMGL.physics.place({yarn}, [{gx}, -520, 0])")
    time.sleep(1.5)
    press_yarn()
    b.js(f"ROOMGL.physics.push({yarn}, [0, -650, 0], [0.5, 0, 0])")
    time.sleep(7)
    pe = toy(b, "yarn")
    check(-540 < pe["z"] < -60 and pe["beads"] >= pe["budget"] - 1, f"over the desk's edge it hangs by its thread (z {round(pe['z'])}, {pe['beads']} of {pe['budget']} beads)")

    # ---- the crinkle ball hops and comes to rest; the mouse spins; the paper bag rustles
    time.sleep(3)
    p0 = toy(b, "ball")
    b.js("window.__zmax = 0; window.__t = setInterval(() => { window.__zmax = Math.max(window.__zmax, ROOMGL.toys.list().find((t) => t.kind === 'ball').z); }, 20)")
    b.js("ROOMGL.toys.touch('ball')")
    time.sleep(0.8)
    zmax = b.js("window.__zmax")
    check(zmax > p0["z"] + 10, f"the crinkle ball hops ({round(p0['z'])} to {round(zmax)})")
    check(wait(b, "ROOMGL.toys.list().find((t) => t.kind === 'ball').still === true", 15), "and comes to rest")
    b.js("clearInterval(window.__t)")
    p0 = toy(b, "mouse")
    b.js("ROOMGL.toys.touch('mouse')")
    time.sleep(1.5)
    p1 = toy(b, "mouse")
    turn = abs(p1["yaw"] - p0["yaw"])
    check(turn > 0.5 or ((p1["x"] - p0["x"]) ** 2 + (p1["y"] - p0["y"]) ** 2) ** 0.5 > 30, f"the mouse spins ({round(turn, 2)} rad) and moves")
    p0 = toy(b, "paper")
    b.js("ROOMGL.toys.touch('paper')")
    time.sleep(1.2)
    p1 = toy(b, "paper")
    check(abs(p1["yaw"] - p0["yaw"]) + abs(p1["x"] - p0["x"]) + abs(p1["y"] - p0["y"]) > 0.3, "the paper bag is shaken")

    # ---- the treat bag tips over and spills treats, which lie on the desk
    b.js("ROOMGL.toys.touch('bag')")
    time.sleep(4)
    pb = toy(b, "bag")
    tr = b.js("ROOMGL.toys.treats().map((t) => [t.x, t.y, t.z, t.still])")
    check(1 <= len(tr) <= 3, f"it spilled treats: {len(tr)}")
    check(pb["up"][2] < 0.7 or pb["z"] < 20, f"and it lies tipped over (up {[round(v, 2) for v in pb['up']]})")
    check(wait(b, "ROOMGL.toys.treats().every((t) => t.still || t.z < -300)", 15), "the treats come to rest")
    if tr:
        b.js("ROOMGL.toys.eat(ROOMGL.toys.treats()[0])")
        check(b.js("ROOMGL.toys.treats().length") == len(tr) - 1, "a treat is eaten: it is gone")
    b.js("window.__nope = 0")

    # ---- a key presses a toy as a click does
    time.sleep(3)
    b.js("ROOMGL.toys.rewind()")
    time.sleep(0.5)
    b.js("document.querySelector('.room-link[aria-label=\"Play with the yarn\"]').focus()")
    for t in ("keyDown", "keyUp"):
        b.call("Input.dispatchKeyEvent", type=t, key="Enter", code="Enter", windowsVirtualKeyCode=13, text="\r" if t == "keyDown" else "")
    time.sleep(2.5)
    check((toy(b, "yarn")["beads"] or 0) > 0, "Enter on the yarn's button sends it off, as a click does")

    # ---- reduced motion: nothing moves; the yarn lies out on its thread, the treats lie round the bag
    check(load(b, base, "reduce", ALL), "the scene is up under reduced motion")
    p0 = toy(b, "yarn")
    press_yarn()
    time.sleep(1)
    p1 = toy(b, "yarn")
    d = ((p1["x"] - p0["x"]) ** 2 + (p1["y"] - p0["y"]) ** 2) ** 0.5
    check(p1["beads"] is None and p1["laid"] and d > 80, f"the yarn is shown out on its thread, at once and still ({round(d)} px from where it lay)")
    check(wait(b, "ROOMGL.physics.state().running === false", 10), "and nothing runs once it is set down")
    time.sleep(3)
    press_yarn()
    time.sleep(0.5)
    p2 = toy(b, "yarn")
    check(((p2["x"] - p0["x"]) ** 2 + (p2["y"] - p0["y"]) ** 2) ** 0.5 < 5, "pressed again it is back where it lay")
    pb0 = toy(b, "bag")
    b.js("ROOMGL.toys.touch('bag')")
    time.sleep(1)
    pb1 = toy(b, "bag")
    tr = b.js("ROOMGL.toys.treats().map((t) => [t.x, t.y, t.z, t.still])")
    check(1 <= len(tr) <= 3 and all(t[3] for t in tr) and pb1["up"][2] > 0.95 and abs(pb1["x"] - pb0["x"]) < 1, f"the treats lie round the bag, which stands as it was ({len(tr)})")
    for kind in ("ball", "mouse", "paper"):
        a = toy(b, kind)
        b.js(f"ROOMGL.toys.touch('{kind}')")
        time.sleep(0.6)
        c = toy(b, kind)
        check(abs(a["x"] - c["x"]) + abs(a["y"] - c["y"]) + abs(a["z"] - c["z"]) < 0.5, f"the {kind} does not move")
    errors = b.js("window.__errors || []")
finally:
    b.close()

print("\nfinished" if not failures else f"\n{len(failures)} failed")
sys.exit(1 if failures else 0)
