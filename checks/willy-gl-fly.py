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
    b.js("window.__path = []; setInterval(() => { const f = ROOMGL.willy.desk.fly.at(); if (f) __path.push(f.slice()); }, 70)")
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
        # ---- it keeps off the solid things: no sample of its path inside the room's boxes (but at its two ends, which are in the open under the sill), and inside the walls
        res = b.js("""(() => { const boxes = ROOM.boxes(), W = ROOM.walls, P = __path, bad = [];
          P.forEach((p, i) => { const hit = boxes.find((o) => p[0] > o.x0 + 1 && p[0] < o.x1 - 1 && p[1] > o.y0 + 1 && p[1] < o.y1 - 1 && p[2] > o.z0 + 1 && p[2] < o.z1 - 1); if (hit) bad.push([i, hit.name]); if (p[1] < W.back || p[0] > W.right) bad.push([i, 'wall']); });
          const sill = boxes.find((o) => o.name === 'the sill'); return { n: P.length, bad, startUnderSill: !sill || (P[0][2] < sill.z0 && P[P.length - 1][2] < sill.z0) }; })()""")
        check(res["n"] >= 20 and not res["bad"], f"it never goes through a solid thing, nor a wall ({res['n']} samples, {res['bad'][:4]})")
        check(res["startUnderSill"], "it comes out from under the window's sill and goes back there, not through the glass")
    check(not b.js("window.__e"), f"nothing throws ({b.js('window.__e')!r})")

    # ---- a hundred paths, from where he might stand, to either side: none of them goes through a solid thing, nor a wall (the path laid out, every sample and the middle of every two)
    res = b.js("""(() => { const F = ROOMGL.willy.desk.fly, boxes = ROOM.boxes(), W = ROOM.walls, win = ROOM.props().window, bad = []; let n = 0;
      for (let k = 0; k < 100; k++) { const x = -400 + Math.random() * 1500, y = 100 + Math.random() * 800, side = k % 2 ? 1 : -1, through = [(win.x0 + win.x1) / 2, win.y1 + 8, (win.z0 + win.z1) / 2], by = [x + 130, y, 110], up = [by[0] + side * 260, by[1] + Math.random() * 240 - 120, 240];
        const pts = F.plan([through, [(through[0] + by[0]) / 2 + side * 120, (through[1] + by[1]) / 2, 230], by, up, through], [0, 1.8, 3.6, 5, 8]).map((e) => e.p);
        for (let i = 1; i < pts.length - 1; i++) for (const p of [pts[i], pts[i].map((v, d) => (v * 3 + pts[i + 1][d]) / 4), pts[i].map((v, d) => (v + pts[i + 1][d]) / 2), pts[i].map((v, d) => (v + pts[i + 1][d] * 3) / 4)]) { n++; if (boxes.some((o) => p[0] > o.x0 + 1 && p[0] < o.x1 - 1 && p[1] > o.y0 + 1 && p[1] < o.y1 - 1 && p[2] > o.z0 + 1 && p[2] < o.z1 - 1) || p[1] < W.back || p[0] > W.right) bad.push([k, i]); } }
      return { n, bad }; })()""")
    check(res["n"] > 20000 and not res["bad"], f"a hundred paths from anywhere keep off every solid thing and every wall ({res['n']} samples, {res['bad'][:4]})")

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
