"""The plant's pot in the scene (#160, ticket 13, slice D: gl/pot.js, gl/play.js, willy-gl.js): what the CSS room's willy-plant.py checks of it there, for the scene's physics. The pot stands on the shelf as a body
of the physics (the shelf's colliders are not made of it) and is solid to him (the room's boxes name it). Willy goes up to the shelf, takes a leaf off the plant and brings it down to the desk, where it
lies as one of the odds and ends; and butts the pot off the shelf: it lands on the desk, breaks in two pieces, spills its soil in clumps, and the pieces lie still, known to the room's boxes, with the leaves
on the big one; he is back on the desk afterwards, and nothing throws. Under reduced motion nothing pushes it: it stays whole where it is. A real GPU, a few minutes (checks/README.md)."""
import sys
import time

from cdp import Browser
from serve import serve

failures = []


def check(ok, what):
    print(("ok    " if ok else "FAIL  ") + what)
    if not ok:
        failures.append(what)


KEYS = "localStorage.setItem('site:room','1');localStorage.setItem('room-gl','1');localStorage.setItem('room-dev','1');sessionStorage.setItem('room-light','on')"
READY = "!!(window.ROOMGL && ROOMGL.ready && ROOMGL.pot && ROOMGL.willy && ROOMGL.willy.actions && ROOMGL.willy.desk)"
HOOKS = """window.__live = []; window.__e = [];
document.querySelectorAll('.willy-live').forEach((el) => new MutationObserver(() => __live.push(el.textContent)).observe(el, { childList: true, characterData: true, subtree: true }));
addEventListener('error', (e) => __e.push(e.message)); addEventListener('unhandledrejection', (e) => __e.push(String(e.reason)));"""


def load(b, base, reduced):
    b.media(prefers_color_scheme="light", prefers_reduced_motion="reduce" if reduced else "no-preference")
    b.size(1440, 900)
    b.nav(base + "/index.html", 0.5)
    b.js(KEYS)
    b.call("Page.navigate", url=base + "/index.html?room&willy&weather=clear-day&radio=0&toys=none")
    t = time.time()
    ready = READY if not reduced else "!!(window.ROOMGL && ROOMGL.ready && ROOMGL.pot)"
    while time.time() - t < 150:
        try:
            if b.js(ready):
                break
        except RuntimeError:
            pass
        time.sleep(0.5)
    time.sleep(2)
    b.js(HOOKS)


def said(b, text):
    return b.js("__live.some((l) => l && l.includes(%r))" % text)


def on_desk(b, limit=90):
    t = time.time()
    while time.time() - t < limit:
        p = b.js("ROOMGL.willy.now()")
        if p["z"] == 0 and not p["clip"].startswith("jump"):
            return True
        time.sleep(0.5)
    return False


def do(b, act, text, limit=200, again=45):
    """He is asked to do an action by name, and asked again every `again` s until the live line says `text`."""
    t = time.time()
    last = 0
    while time.time() - t < limit:
        if time.time() - last > again and on_desk(b, 40):
            b.js(f"(() => {{ ROOMGL.willy.act({act!r}); return 1; }})()")
            last = time.time()
        time.sleep(1)
        if said(b, text):
            return True
    return False


base = serve()
b = Browser(1440, 900, headless=False)
try:
    load(b, base, False)
    check(b.js("ROOMGL.pot.standing()"), "the plant stands on the shelf with its leaves on it")
    check("shelf" not in b.js("ROOMGL.physics.touching([658, -118, 205], 8)"), "the shelf's colliders are not made of it: the pot is a body of its own")
    check("the plant" in b.js("ROOM.boxes().map((o) => o.name)"), "and the room's boxes name it: solid to him")
    check(b.js("ROOMGL.willy.actions.some((a) => a.n === 'knock the plant off') && ROOMGL.willy.actions.some((a) => a.n === 'bring a leaf') && !ROOMGL.willy.actions.some((a) => /fly/.test(a.n))"), "he has the actions of the plant, and none of the fly (not in the scene yet)")
    check(b.js("ROOMGL.pot.leaves().length") == 13, "thirteen leaves on it")

    # ---- a leaf, off the plant and down to the desk
    check(do(b, "bring a leaf", "brings you a leaf"), "he takes a leaf off the plant and brings it down (the live line)")
    time.sleep(3)
    check(b.js("ROOMGL.pot.leaves().length") == 12, "one leaf gone from the plant")
    check(b.js("ROOMGL.willy.desk.things().some((o) => o.userData.kind === 'plant-leaf')"), "and it lies on the desk, one of the odds and ends from now on")

    # ---- the pot, off the shelf
    check(do(b, "knock the plant off", "butts the plant off the shelf", 240), "he goes up to the shelf and butts the plant off it (the live line)")
    t = time.time()
    while time.time() - t < 25 and not b.js("ROOMGL.pot.state.broken"):
        time.sleep(0.5)
    check(b.js("ROOMGL.pot.state.broken"), "it lands on the desk and breaks")
    check(said(b, "hits the desk and cracks"), "and the live line says so")
    t = time.time()
    while time.time() - t < 30 and not b.js("ROOMGL.physics.state().bodies.filter((x) => (x.name === 'pot' || x.name === 'soil') && !x.asleep).length === 0"):
        time.sleep(0.5)
    parts = b.js("['pot-big', 'pot-small'].map((n) => ROOMGL.willy.desk.where(ROOMGL.objects[n])).map((p) => p && [Math.round(p.x), Math.round(p.y), Math.round(p.z), p.still])")
    D = b.js("ROOM.desk")
    check(all(p and p[3] and -10 < p[2] < 70 and D["x"] - 30 < p[0] < D["x"] + D["w"] + 30 and D["y"] - 30 < p[1] < D["y"] + D["d"] + 30 for p in parts), f"the two pieces lie still on the desk ({parts})")
    check(b.js("Object.keys(ROOMGL.objects).filter((n) => n.startsWith('pot-soil')).length") >= 12, "the soil is spilled out of its mouth in clumps")
    check(b.js("ROOMGL.objects['pot-big'].children.some((c) => c.name === 'foliage' && c.children.length > 12)"), "the soil and the leaves stay with the big piece")
    time.sleep(2)
    check(b.js("ROOM.boxes().filter((o) => o.name === 'the plant').length") == 2, "the room's boxes take the two pieces into account where they lie")
    check(on_desk(b, 90), "he is back on the desk afterwards")
    check(not b.js("window.__e"), f"nothing throws ({b.js('window.__e')!r})")

    # ---- under reduced motion nothing pushes it
    load(b, base, True)
    check(b.js("ROOMGL.pot.tip()") is False and b.js("ROOMGL.pot.standing()"), "under reduced motion it stays whole where it stands")
finally:
    b.close()

print("\nfinished" if not failures else f"\n{len(failures)} failed")
sys.exit(1 if failures else 0)
