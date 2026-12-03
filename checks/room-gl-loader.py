"""The room's outline while the scene is built (gl/loader.js, styled in index.html, written by tools/room-loader.py): it is in the page from the start of a room visit, drawn line by line
(still, and whole, under reduced motion), gone once the room is up, and not there at all on the professional home. And the page is not held while the shaders link: gl/room-gl.js compiles them
ahead without stopping it, so no stretch of the build leaves the page without a frame for long (it was some 11 s on a cold start, with nothing on the screen)."""
import sys
import time

from cdp import Browser
from serve import serve

READY = "!!(window.ROOMGL && window.ROOMGL.ready)"
LOADER = "document.querySelectorAll('.room-loader').length"
# the longest time between two frames of the screen while the page loads, kept in window.__gap
GAPS = "(() => { let last = performance.now(); window.__gap = 0; const t = (n) => { window.__gap = Math.max(window.__gap, n - last); last = n; requestAnimationFrame(t); }; requestAnimationFrame(t); })()"
LIMIT = 5000  # ms: well under the 10 s and more a cold start used to stop it for, and over what a slow machine takes to build geometry

failures = []


def check(ok, what):
    print(("ok    " if ok else "FAIL  ") + what)
    if not ok:
        failures.append(what)


def wait(b, limit=60):
    t = time.time()
    while time.time() - t < limit:
        try:
            if b.js(READY):
                return True
        except RuntimeError:
            pass
        time.sleep(0.25)
    return False


base = serve()
b = Browser(1440, 900, headless=False)
try:
    for motion in ("no-preference", "reduce"):
        b.media(prefers_color_scheme="dark", prefers_reduced_motion=motion)
        b.size(1440, 900)
        b.nav(base + "/index.html", 0.5)
        b.js("sessionStorage.removeItem('room-gl-failed')")
        b.call("Page.addScriptToEvaluateOnNewDocument", source=GAPS)
        b.call("Page.navigate", url=base + "/index.html?room")
        t = time.time()
        seen = 0
        while time.time() - t < 3 and not seen:
            try:
                seen = b.js(LOADER)
            except RuntimeError:
                pass
            time.sleep(0.05)
        check(seen == 1, f"{motion}: the outline is in the page while the room is built")
        if seen:
            paths = b.js("document.querySelectorAll('.room-loader path').length")
            check(paths >= 20 and b.js("[...document.querySelectorAll('.room-loader path')].every(p => p.getAttribute('pathLength') === '1')"), f"{motion}: it is a drawing of {paths} outlines, each one line to draw")
            name = b.js("getComputedStyle(document.querySelector('.room-loader path')).animationName")
            if motion == "reduce":
                check(name == "none", f"reduce: nothing draws the outlines, the drawing is whole and still (animation {name})")
            else:
                check(name == "rl-draw", f"no-preference: the outlines are drawn by an animation ({name})")
        check(wait(b), f"{motion}: the room comes up")
        time.sleep(1.5)
        check(b.js(LOADER) == 0 and b.js("document.documentElement.classList.contains('gl-ready')"), f"{motion}: the outline is gone once the room is up")
        gap = b.js("window.__gap")
        check(gap < LIMIT, f"{motion}: the page was never without a frame for long ({gap / 1000:.1f} s at most, under {LIMIT / 1000:.0f} s)")
    # the professional home loads none of it
    b.media(prefers_reduced_motion="reduce")
    b.nav(base + "/index.html?room=0", 1)
    check(b.js(LOADER) == 0 and not b.js("!!document.querySelector('script[src$=\"gl/loader.js\"]')") and not b.js("document.documentElement.classList.contains('gl')"), "the professional home has no outline and does not fetch it")
finally:
    b.close()
sys.exit(1 if failures else 0)
