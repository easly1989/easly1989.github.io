"""The camera's photos in the scene (#160, #192): each click on the camera takes the next photo (never the one just taken), About shows it, and back in the room it is pinned in its
place and is a link to About on itself; a photo already out leaves its place when it is taken again; one picked up opens About on itself, developed, and comes back to its place; what is
out is there after a reload of the room (the visit's sessionStorage); under reduced motion the camera's link just takes a photo and opens About, with no move. The look is judged on a real
GPU (checks/README.md)."""
import sys
import time

from cdp import Browser
from serve import serve

failures = []


def check(ok, what):
    print(("ok    " if ok else "FAIL  ") + what)
    if not ok:
        failures.append(what)


READY = "!!(window.ROOMGL && window.ROOMGL.ready && window.ROOMGL.moves)"
KEYS = "localStorage.setItem('site:room','1');localStorage.setItem('room-gl','1');sessionStorage.setItem('room-light','on')"


def wait(b, expr, limit=40):
    t = time.time()
    while time.time() - t < limit:
        try:
            if b.js(expr):
                return True
        except RuntimeError:
            pass
        time.sleep(0.2)
    return False


def load(b, base, motion, clear=True):
    b.media(prefers_color_scheme="light", prefers_reduced_motion=motion)
    b.nav(base + "/index.html", 0.5)
    b.js(KEYS)
    if clear:
        b.js("['photo:next','photo:out','photo:shown','photo:developed','room:from'].forEach((k) => sessionStorage.removeItem(k))")
    b.call("Page.navigate", url=base + "/index.html?room&weather=clear-day&radio=0&toys=none")
    ok = wait(b, READY)
    time.sleep(2.5)
    return ok


def link(name):
    return f"document.querySelector('.room-link[aria-label^=\"{name}\"]')"


OUT = "ROOMGL.links.specs.filter((s) => s.id.startsWith('photo-') && s.el.style.display !== 'none').map((s) => s.id.slice(6))"
base = serve()
b = Browser(1440, 900, headless=False)
try:
    b.size(1440, 900)
    check(load(b, base, "no-preference"), "the scene is up with its photos")
    check(b.js(OUT) == [], "no photo is out at the start, and none is there to reach")
    # ---- the camera takes one; About shows it; back in the room it is pinned
    b.js(f"{link('About me: take a photo')}.click()")
    wait(b, "location.pathname === '/about.html'", 8)
    first = b.js("sessionStorage.getItem('photo:next')")
    time.sleep(1.5)
    shown = b.js("[document.querySelector('#print img').getAttribute('src'), sessionStorage.getItem('photo:shown')]")
    check(first and first in shown[0] and shown[1] == first, f"About shows the photo the camera took ({first}: {shown})")
    b.js("document.querySelector('a.crumb') ? document.querySelector('a.crumb').click() : history.back()")
    wait(b, "location.pathname === '/index.html' && " + READY, 12)
    time.sleep(2)
    out = b.js(OUT)
    check(out == [first], f"back in the room the photo is pinned in its place ({out})")
    check(b.js("sessionStorage.getItem('photo:shown')") in ("", None), "and About's mark of it is cleared")
    # ---- taken again, a photo already out is not the same one twice in a row, and the new one is pinned too
    b.js(f"{link('About me: take a photo')}.click()")
    wait(b, "location.pathname === '/about.html'", 8)
    second = b.js("sessionStorage.getItem('photo:next')")
    check(second != first, f"the next photo is not the one just taken ({first} then {second})")
    time.sleep(1)
    b.js("document.querySelector('a.crumb') ? document.querySelector('a.crumb').click() : history.back()")
    wait(b, "location.pathname === '/index.html' && " + READY, 12)
    time.sleep(2)
    out = b.js(OUT)
    check(sorted(out) == sorted([first, second]), f"both are out ({out})")
    # ---- one picked up opens About on itself, developed, and returns to its place
    b.js(f"ROOMGL.links.specs.find((s) => s.id === 'photo-{first}').el.click()")
    wait(b, "location.pathname === '/about.html'", 8)
    time.sleep(1.2)
    picked = b.js("[sessionStorage.getItem('photo:next'), sessionStorage.getItem('photo:developed'), document.querySelector('#print').classList.contains('developed')]")
    check(picked[0] == first and picked[1] == "1" and picked[2] is True, f"a photo picked up opens About on itself, developed ({picked})")
    b.js("document.querySelector('a.crumb') ? document.querySelector('a.crumb').click() : history.back()")
    wait(b, "location.pathname === '/index.html' && " + READY, 12)
    time.sleep(2)
    check(sorted(b.js(OUT)) == sorted([first, second]), "and back in the room both are in their places")
    # ---- out lasts for the visit, also across a reload of the room
    b.call("Page.navigate", url=base + "/index.html?room&weather=clear-day&radio=0&toys=none")
    wait(b, READY)
    time.sleep(2)
    check(sorted(b.js(OUT)) == sorted([first, second]), "what is out is there after the room is loaded again")
    # ---- a photo that is out leaves its place when the camera takes it again: all are pinned, and the camera (made to pick the first of its pool) takes one of them
    b.js("sessionStorage.setItem('photo:next', 'beard'); sessionStorage.setItem('photo:out', PHOTOS.all.map((p) => p.id).join(','))")
    b.call("Page.navigate", url=base + "/index.html?room&weather=clear-day&radio=0&toys=none")
    wait(b, READY)
    time.sleep(2)
    check(len(b.js(OUT)) == 7, "seven photos pinned and reachable")
    b.js("Math.random = () => 0")  # (the pool is every photo but the last one taken: its first is Carlo's usual)
    taken = b.js("ROOMGL.snaps.take().id")
    time.sleep(0.4)  # (the link layer places its elements on the next frame)
    rest = b.js(OUT)
    check(taken == "carlo" and taken not in rest and len(rest) == 6 and "carlo" not in b.js("PHOTOS.out()"), f"a photo that is out leaves its place when it is taken again ({taken}: {len(rest)} left, {rest})")
    check(b.js("ROOMGL.snaps.list.find((g) => g.userData.photo === 'carlo').visible") is False, "and its print is gone from the scene")
    # ---- reduced motion: the camera's link takes a photo and opens About, without a move
    check(load(b, base, "reduce"), "again under reduced motion")
    # (what the room looks like just after the click, written down for About to hand back: the page is gone a moment after)
    b.js("document.addEventListener('click', () => setTimeout(() => sessionStorage.setItem('chk', JSON.stringify([document.body.inert, document.querySelector('.room-dim').style.opacity, !!document.querySelector('canvas[style*=view-transition-name]')])), 0), true)")
    b.js(f"{link('About me: take a photo')}.click()")
    wait(b, "location.pathname === '/about.html'", 8)
    chk = b.js("sessionStorage.getItem('chk')")
    check(chk == '[false,"0",false]' and b.js("sessionStorage.getItem('photo:next')") is not None, f"under reduced motion the camera takes a photo and nothing moves: nothing inert, the room not dimmed, no picture laid over it ({chk})")
    wait(b, "location.pathname === '/about.html'", 8)
    check(b.js("location.pathname") == "/about.html", "and About opens")
finally:
    b.close()
sys.exit(1 if failures else 0)
