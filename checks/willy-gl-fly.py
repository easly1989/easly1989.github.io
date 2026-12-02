"""The fly in the scene (#160, ticket 13, the fly: gl/fly.js, gl/play.js, willy-gl.js): what the CSS room's willy-fly.py checks of it there. By day, asked for, a fly comes in at the window and flies about the
room (a small fly in the scene with beating wings, which turns the way it goes) and out again, while Willy follows it and swats at it and misses, said on the live line; none by night; none in a new visit.
Under reduced motion he does none of it. His fur is checked with him (willy-gl.py). A real GPU, a few minutes (checks/README.md)."""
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
READY = "!!(window.ROOMGL && ROOMGL.ready && ROOMGL.willy && ROOMGL.willy.desk && ROOMGL.willy.actions)"
HOOKS = """window.__lines = []; window.__e = [];
document.querySelectorAll('.willy-live').forEach((el) => new MutationObserver(() => { const t = el.textContent; if (t) __lines.push(t); }).observe(el, { childList: true, characterData: true, subtree: true }));
addEventListener('error', (e) => __e.push(e.message)); addEventListener('unhandledrejection', (e) => __e.push(String(e.reason)));"""
# where the fly is on the screen, or null
SPOT = "(() => { const f = ROOMGL.willy.desk.fly.at(); if (!f) return null; const s = ROOMGL.project(f[0], f[1], f[2]); return [s[0], s[1], innerWidth, innerHeight]; })()"


def load(b, base, weather, reduced):
    b.media(prefers_color_scheme="light", prefers_reduced_motion="reduce" if reduced else "no-preference")
    b.size(1440, 900)
    b.nav(base + "/index.html", 0.5)
    b.js(KEYS)
    b.call("Page.navigate", url=base + f"/index.html?room&willy&weather={weather}&radio=0&toys=none")
    t = time.time()
    ready = READY if not reduced else "!!(window.ROOMGL && ROOMGL.ready)"
    while time.time() - t < 150:
        try:
            if b.js(ready):
                break
        except RuntimeError:
            pass
        time.sleep(0.5)
    time.sleep(2)
    b.js(HOOKS)


def until(b, expr, s, step=0.25):
    end = time.time() + s
    while time.time() < end:
        v = b.js(expr)
        if v:
            return v
        time.sleep(step)
    return None


def on_desk(b, limit=60):
    t = time.time()
    while time.time() - t < limit:
        p = b.js("ROOMGL.willy.now()")
        if p["z"] == 0 and not p["clip"].startswith("jump"):
            return True
        time.sleep(0.5)
    return False


def fly_visit(b):
    """Asked for (again, until it starts); the lines he says, where the fly was on the screen as it flew, whether it was gone."""
    for _ in range(6):
        if on_desk(b):
            b.js("__lines.length = 0; (() => { ROOMGL.willy.act('watch a fly'); return 1; })()")
        if until(b, "__lines.includes('Willy watches a fly.')", 25):
            break
    else:
        return None
    seen = []
    end = time.time() + 14
    while time.time() < end:
        f = b.js(SPOT)
        if f:
            seen.append(f)
        elif seen:
            break
        time.sleep(0.4)
    return seen


base = serve()
b = Browser(1440, 900, headless=False)
try:
    load(b, base, "clear-day", False)
    check(b.js("ROOMGL.willy.actions.some((a) => a.n === 'watch a fly')"), "he has the action of the fly")
    seen = fly_visit(b)
    check(bool(seen), "he watches a fly, and it is said")
    if seen:
        check(len(seen) >= 8, f"the fly is drawn all the while ({len(seen)} samples)")
        check(all(0 <= x <= w and 0 <= y <= h for x, y, w, h in seen), "and stays on the screen")
        moved = max((abs(a[0] - c[0]) + abs(a[1] - c[1]) for a, c in zip(seen, seen[1:])), default=0)
        check(moved > 15, f"and it moves ({moved:.0f} px between two samples at most)")
        check(b.js("(() => { const s = ROOMGL.willy.desk.fly.state(); return !s || s.wings === 2; })()"), "it has its two wings, which beat")
        check(bool(until(b, "__lines.includes('Willy swats at the fly and misses.')", 15)), "he swats at it and misses, and it is said")
        check(bool(until(b, "!ROOMGL.willy.desk.fly.state()", 15)), "it goes out, and there is no fly left in the scene")
    check(not b.js("window.__e"), f"nothing throws ({b.js('window.__e')!r})")

    # ---- his show cut short (asked for something else while it flies): the fly goes out of the room at once
    load(b, base, "clear-day", False)
    cut = None
    for _ in range(6):
        if on_desk(b):
            b.js("__lines.length = 0; (() => { ROOMGL.willy.act('watch a fly'); return 1; })()")
        if until(b, "!!ROOMGL.willy.desk.fly.state()", 25):
            b.js("(() => { ROOMGL.willy.act('sniff the mug'); return 1; })()")
            cut = until(b, "!ROOMGL.willy.desk.fly.state()", 4)
            break
    check(bool(cut), "asked for something else while it flies, the fly is out of the room (his show was cut short)")

    # ---- a new visit has none
    load(b, base, "clear-day", False)
    check(not b.js("ROOMGL.willy.desk.fly.state()"), "a new visit has no fly")

    # ---- none by night
    load(b, base, "clear-night", False)
    on_desk(b)
    b.js("__lines.length = 0; (() => { ROOMGL.willy.act('watch a fly'); return 1; })()")
    time.sleep(12)
    check(not b.js("__lines.includes('Willy watches a fly.')") and not b.js("!!ROOMGL.willy.desk.fly.state()"), "none by night")

    # ---- under reduced motion he does none of it
    load(b, base, "clear-day", True)
    check(not b.js("!!(ROOMGL.willy && ROOMGL.willy.desk && ROOMGL.willy.desk.fly.state())"), "under reduced motion nothing of it happens")
finally:
    b.close()

print("\nfinished" if not failures else f"\n{len(failures)} failed")
sys.exit(1 if failures else 0)
