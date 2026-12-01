"""Willy plays in the scene (#160, ticket 13, slice C: gl/play.js, willy-gl.js): what the CSS room's willy-toys.py, willy-fall.py, willy-push.py and willy-prop-actions.py check of him there, for the scene's
physics and toys. His toys are solid to him (the room's boxes name them) and each has a place beside it where he can stand; he goes up to a toy, notices it and bats it, and it shows its effect (the live
line says so, and so does the toy: `toytouch` from Willy); one the reader presses he may come to (by chance); he rolls onto his back by the yarn; the bag spilled treats, he eats; he pushes one of the odds
and ends towards the desk's edge and off it, and the live line says it fell; he taps the mug or the jar, which rocks. Each is an action he does on his own, started here by name (`ROOMGL.willy.act`).
Three visits, so that what one does to the room (a toy that rolls off the desk, a treat that falls) is not what the next finds. Under reduced motion he does none of it (willy-gl.py). A real GPU,
a few minutes (checks/README.md)."""
import sys
import time

from cdp import Browser
from serve import serve

failures = []


def check(ok, what):
    print(("ok    " if ok else "FAIL  ") + what)
    if not ok:
        failures.append(what)


KEYS = "localStorage.setItem('site:room','1');localStorage.setItem('room-gl','1');sessionStorage.setItem('room-light','on')"
READY = "!!(window.ROOMGL && ROOMGL.ready && ROOMGL.willy && ROOMGL.toys && ROOMGL.willy.actions)"
HOOKS = """window.__live = []; window.__ev = [];
document.querySelectorAll('.willy-live').forEach((el) => new MutationObserver(() => __live.push(el.textContent)).observe(el, { childList: true, characterData: true, subtree: true }));
addEventListener('toytouch', (e) => __ev.push(['toytouch', e.detail.kind, e.detail.by]));
ROOMGL.physics.on('knocked', (e) => __ev.push(['knocked', e.name]));"""
# a place on the mat clear of everything, as near its middle as there is one (scene px)
FREE = """(() => { let best = null; for (let x = -600; x <= 600; x += 60) for (let y = -420; y <= 420; y += 60) { if (ROOMGL.physics.touching([x, y, 40], 60).some((n) => n !== 'room')) continue; const d = Math.hypot(x, y); if (!best || d < best[2]) best = [x, y, d]; } return best; })()"""


# each toy put in the open in turn, on a mat place clear of everything and of the toys already put, with room beside it for him to stand (scene px: [kind, x, y] each)
LAY = """(() => { const me = ROOMGL.willy.now(), used = [], out = []; for (const t of ROOMGL.willy.desk.toys.list()) { const need = t.kind === 'yarn' ? ['lie', 'roll-over', 'lie-from'] : [], far = t.kind === 'yarn' ? 300 : 180, half = Math.max(t.x1 - t.x0, t.y1 - t.y0) / 2; let done = false;
for (let x = -500; x <= 500 && !done; x += 100) for (let y = -300; y <= 300 && !done; y += 100) { if (used.some((u) => Math.hypot(u[0] - x, u[1] - y) < 240) || Math.hypot(x + 640 - me.x, 440 - y - me.y) < 250) continue; if (ROOMGL.physics.touching([x, y, half + 10], half + 30).some((n) => n !== 'room' && n !== 'a body')) continue; if (!ROOMGL.willy.canStand(x + 640, 440 - y, half, need, far).length) continue; ROOMGL.physics.place(t.el, [x, y, 0]); used.push([x, y]); out.push([t.kind, x, y]); done = true; } } return out; })()"""


def load(b, base, toys):
    b.media(prefers_color_scheme="light", prefers_reduced_motion="no-preference")
    b.size(1440, 900)
    b.nav(base + "/index.html", 0.5)
    b.js(KEYS)
    b.call("Page.navigate", url=base + f"/index.html?room&willy&weather=clear-day&radio=0&odds&toys={toys}")
    t = time.time()
    while time.time() - t < 150:
        try:
            if b.js(READY):
                break
        except RuntimeError:
            pass
        time.sleep(0.5)
    time.sleep(2)
    b.js(HOOKS)


def said(b, text):
    return b.js("__live.some((l) => l && l.includes(%r))" % text)


def on_desk(b, limit=90):
    """He is on the desk (an action of the desk is not started from the chair or the shelf) and not in the air."""
    t = time.time()
    while time.time() - t < limit:
        p = b.js("ROOMGL.willy.now()")
        if p["z"] == 0 and not p["clip"].startswith("jump"):
            return True
        time.sleep(0.5)
    return False


def do(b, act, text, limit=100, again=35):
    """He is asked to do an action by name, and asked again every `again` s until the live line says `text` (an action he cannot start just then is not a failure)."""
    t = time.time()
    last = 0
    while time.time() - t < limit:
        if act and time.time() - last > again and on_desk(b, 40):
            b.js(f"ROOMGL.willy.act({act!r})")
            last = time.time()
        time.sleep(1)
        if said(b, text):
            return True
    return False


base = serve()
b = Browser(1440, 900, headless=False)
try:
    # ---- visit 1: the toys
    load(b, base, "yarn,ball,mouse,paper")
    laid = b.js(LAY)
    time.sleep(4)  # (they settle, and he measures the room again, a second after they have moved)
    check(len(laid) == 4, f"the toys are laid in the open, each with room beside it ({laid})")
    check(b.js("!!ROOMGL.willy.desk"), "he has a desk to play on: the physics and the toys were up when he came")
    names = b.js("ROOM.boxes().map((o) => o.name)")
    toys = b.js("ROOMGL.toys.list().map((t) => t.name)")
    check(len(toys) == 4 and all("the " + n in names for n in toys), f"his toys are solid to him: the room's boxes name them ({[n for n in toys if 'the ' + n not in names]} missing)")
    check(b.js("ROOMGL.willy.desk.toys.list().every((t) => ROOMGL.willy.canStand((t.x0 + t.x1) / 2, (t.y0 + t.y1) / 2, 36, [], 300).length > 0)"), "each toy has a place beside it where he can stand")
    check(not b.js("ROOMGL.willy.actions.some((a) => /plant|leaf|fly/.test(a.n))"), "the actions of what is not in the scene yet (the plant, its leaf, the fly) are left out")
    # (the ball: it hops, and lies where it fell; the yarn is kept for the next, and the mouse and the paper bag for the last)
    t0 = time.time()
    last = 0
    while time.time() - t0 < 180 and not said(b, "Willy bats the"):
        if time.time() - last > 35 and on_desk(b, 60):
            b.js("(() => { ROOMGL.willy.act('play with a toy', { toy: ROOMGL.objects['toy-ball'] }); return 1; })()")
            last = time.time()
        time.sleep(1)
    check(said(b, "Willy bats the crinkle ball"), "he goes up to a toy, notices it and bats it (the live line)")
    ev = b.js("__ev")
    check(any(e[0] == "toytouch" and e[2] == "willy" for e in ev), f"and it shows its effect, pressed by him ({ev})")
    check(do(b, "roll with the yarn", "rolls onto his back with the yarn", 220), "he rolls onto his back by the yarn")
    check(any(e[0] == "toytouch" and e[1] == "yarn" and e[2] == "willy" for e in b.js("__ev")), "and the yarn rolls out")
    # a toy the reader presses: he may come to it (by chance: here the chance is made certain), one he can come to from where he is (not the yarn, which has rolled away by the time he is there)
    reach = None
    for _ in range(6):
        on_desk(b)
        reach = b.js("(async () => { for (const t of ROOMGL.willy.desk.toys.list()) { if (t.kind === 'yarn') continue; try { const r = await ROOMGL.willy.run('play with a toy', { toy: t.el }); if (r) return [t.kind, t.name]; } catch (e) {} } return null; })()")
        if reach:
            break
        time.sleep(10)
    check(reach is not None, "there is a toy he can come to from where he stands")
    if reach:
        b.js("__live.length = 0; __ev.length = 0")
        b.js("(() => { const r = Math.random; Math.random = () => 0; try { ROOMGL.toys.touch(%r, 'reader'); } finally { Math.random = r; } })()" % reach[0])
        check(do(b, None, "Willy notices the " + reach[1], 80), f"the {reach[1]} pressed by the reader, he comes to play with it")

    # ---- visit 2: the treats (the bag put in the open: what it spills lies on the desk)
    load(b, base, "bag")
    spot = b.js(FREE)
    b.js("ROOMGL.physics.place(ROOMGL.objects['toy-bag'], [%d, %d, 0])" % (spot[0], spot[1]))
    time.sleep(3)
    b.js("ROOMGL.toys.touch('bag', 'willy')")
    time.sleep(7)
    n = b.js("ROOMGL.toys.treats().filter((t) => t.z > -20).length")
    check(n >= 1, f"the treat bag spilled treats that lie on the desk ({n})")
    check(do(b, "eat a treat", "Willy eats a treat", 140) and b.js("ROOMGL.toys.treats().filter((t) => t.z > -20).length") < n, "he eats a treat, and it is gone")

    # ---- visit 3: what he taps and pushes off the desk, with no toy about (the toys, which are solid to him, take room at the edges); the tap first, from where he starts
    load(b, base, "none")
    # the mug or the jar: he taps it and it rocks
    b.js("window.__q0 = [ROOMGL.objects.mug, ROOMGL.objects.jar].map((o) => o.quaternion.clone()); window.__wob = 0; setInterval(() => { [ROOMGL.objects.mug, ROOMGL.objects.jar].forEach((o, i) => { __wob = Math.max(__wob, o.quaternion.angleTo(__q0[i])); }); }, 20)")
    check(do(b, "tap the mug", "It wobbles", 220, 60), "he taps the mug or the jar (the live line)")
    check(b.js("__wob") > 0.02, f"and it rocks on its foot ({b.js('__wob'):.3f} rad)")

    thing = b.js("(() => { const o = ROOMGL.willy.desk.things().find((o) => o.userData.kind === 'eraser') || ROOMGL.willy.desk.things()[0]; window.__thing = o; return o.userData.kind; })()")
    spot = None
    for x, y in [(sx, -545) for sx in range(-700, 300, 100)] + [(sx, 540) for sx in range(-700, 300, 150)]:
        b.js("ROOMGL.physics.place(__thing, [%d, %d, 0])" % (x, y))
        waited = time.time()
        while time.time() - waited < 8 and not b.js("ROOMGL.willy.desk.where(__thing).still"):
            time.sleep(0.3)
        on_desk(b)
        if b.js("(async () => { try { return !!(await ROOMGL.willy.run('push something off')); } catch (e) { return false; } })()"):
            spot = (x, y)
            break
    check(spot is not None, f"there is a place at the desk's edge where he can sit beside a thing and push it ({spot})")
    if spot:
        check(do(b, "push something off", "off the desk", 140, 40), f"he pushes one of the odds and ends towards the desk's edge ({thing}; the live line)")
        got = False
        t = time.time()
        while time.time() - t < 30 and not got:
            got = b.js("ROOMGL.physics.state().fell.length") > 0
            time.sleep(0.5)
        check(got and any(e[0] == "knocked" for e in b.js("__ev")), "and it goes over the edge and falls to the floor (the physics says so)")
finally:
    b.close()

print("\nfinished" if not failures else f"\n{len(failures)} failed")
sys.exit(1 if failures else 0)
