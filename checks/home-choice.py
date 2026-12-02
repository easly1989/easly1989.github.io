"""Which home a reader gets: the professional page until the reader chooses the room, which is
remembered; the room (the scene) where the window holds it, and the professional page below its
smallest scale, on a phone, with ?room=0, and where the scene cannot start. Its way into the room
shows only where the room would fit."""
import sys
import time

from cdp import Browser
from serve import serve

# a window too small for the room at a scale of 0.7: the professional page instead
SMALL = (1100, 640)
ROOM = "document.documentElement.classList.contains('gl')"
# the professional page's way into the room is showing
PEEK = "getComputedStyle(document.querySelector('.peek')).display !== 'none'"

failures = []


def check(ok, what):
    print(("ok    " if ok else "FAIL  ") + what)
    if not ok:
        failures.append(what)


base = serve()
b = Browser(1460, 1000, headless=True)
try:
    b.media(prefers_reduced_motion="reduce")
    b.size(1440, 900)
    b.nav(base + "/index.html", 3)
    check(not b.js(ROOM) and b.js(PEEK), "a first visit to the home gets the professional page, with the way into the room")
    b.js("document.querySelector('.peek').click()")
    time.sleep(4)
    check(b.js(ROOM) and b.js("localStorage.getItem('site:room') === '1'"), "Step into the room chooses the room, and it shows")
    check(b.js("sessionStorage.getItem('room') === '1'"), "the visit says the room has shown (About and the radio read it)")
    b.js("sessionStorage.clear()")
    b.nav(base + "/index.html", 4)
    check(b.js(ROOM), "the choice is remembered on the next visit")
    check(b.js("sessionStorage.getItem('room') === '1'"), "and a new visit says the room has shown again")
    b.size(*SMALL)
    b.nav(base + "/index.html?room", 4)
    check(not b.js(ROOM) and not b.js(PEEK), f"{SMALL[0]} x {SMALL[1]}: too small for the room, so the professional page shows, with no way in")
    # the first visit on a small window: the head finds it does not fit and shows the professional page
    b.js("localStorage.clear(); sessionStorage.clear()")
    b.nav(base + "/index.html?room", 4)
    check(not b.js(ROOM), f"{SMALL[0]} x {SMALL[1]}, first visit: the professional page")
    b.size(390, 844, mobile=True)
    b.nav(base + "/index.html?room", 3)
    check(not b.js(ROOM) and not b.js(PEEK), "on a phone the room is ignored: the professional page, with no way in")
    # remembered: after ?room=0 and then ?room, the plain address keeps the room
    b.size(1440, 900)
    b.nav(base + "/index.html?room=0", 2)
    b.nav(base + "/index.html?room", 4)
    b.nav(base + "/index.html", 4)
    check(b.js(ROOM), "?room is remembered")
    # the window changing size under the room: narrower than the room holds, then wide again
    b.size(860, 900)
    time.sleep(4)
    check(not b.js(ROOM), "narrowed to 860, the room gives way to the professional page")
    b.size(1440, 900)
    time.sleep(4)
    check(b.js(ROOM), "widened to 1440 again, the room comes back")
    # ?room=0 turns it off, and it stays off
    b.nav(base + "/index.html?room=0", 3)
    off = not b.js(ROOM)
    b.js("sessionStorage.clear()")
    b.nav(base + "/index.html", 3)
    check(off and not b.js(ROOM), "?room=0 turns the room off, and it stays off")
    # ?room leaves a clean address; the tie on the chair opens the plain home, and it stays
    b.nav(base + "/index.html?room", 6)
    clean = b.js("location.search === ''") and b.js(ROOM)
    b.js("document.querySelector('.room-link[aria-label^=\"Plain version\"]').click()")
    time.sleep(4)
    plain = b.js("!" + ROOM + " && location.pathname.endsWith('/index.html') && location.search === '' && localStorage.getItem('site:room') === '0'")
    b.call("Page.reload")
    time.sleep(3)
    check(clean and plain and not b.js(ROOM), "?room leaves a clean address, and the tie opens the plain home, which a reload keeps")
finally:
    b.close()
sys.exit(1 if failures else 0)
