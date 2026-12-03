"""Back to the room from a page it led to (site.js, room-gl.js): a link to the home on that page is taken as the Back button is, so the browser brings the room back as it was kept, at once,
and it plays its way back (gl/moves.js) as on a fresh load; no new history entry. Where the room is not behind the page (the professional home, or a page opened straight), the link is a link."""
import sys
import time

from cdp import Browser
from serve import serve

READY = "!!(window.ROOMGL && window.ROOMGL.ready)"
ENTRIES = "navigation.entries().length"
HOME = "[...document.querySelectorAll('a[href]')].find(a => /^(\\.\\/)?index\\.html$/.test(a.getAttribute('href')))"

failures = []


def check(ok, what):
    print(("ok    " if ok else "FAIL  ") + what)
    if not ok:
        failures.append(what)


def wait(b, expr, limit=40):
    t = time.time()
    while time.time() - t < limit:
        try:
            if b.js(expr):
                return time.time() - t
        except RuntimeError:
            pass
        time.sleep(0.05)
    return None


base = serve()
b = Browser(1440, 900, headless=False)
try:
    b.media(prefers_color_scheme="light", prefers_reduced_motion="no-preference")
    b.size(1440, 900)
    b.nav(base + "/index.html", 0.3)
    b.js("sessionStorage.removeItem('room-gl-failed')")
    b.nav(base + "/index.html?room", 0.1)
    check(wait(b, READY) is not None, "the room comes up")
    time.sleep(3)
    check(b.js("!!(navigation.currentEntry.getState() || {}).room"), "its history entry is marked as the room's")
    b.js("window.__alive = 'kept'")
    b.js("document.querySelector('.room-links a[href=\"cloudbank.html\"]').click()")
    check(wait(b, "location.pathname.endsWith('cloudbank.html') && document.readyState === 'complete'", 15) is not None, "a click on the CloudBank book opens its page")
    time.sleep(1.5)
    before = b.js(ENTRIES)
    check(b.js(f"!!({HOME})"), "the page has a link to the home")
    t = time.time()
    b.js(f"{HOME}.click()")
    got = wait(b, "location.pathname.endsWith('index.html') || location.pathname === '/'", 10)
    ok = wait(b, READY, 10)
    took = time.time() - t
    check(got is not None and ok is not None and b.js("window.__alive") == "kept", "the link brings back the room that was kept (the same page: what the room's script held is still there)")
    check(took < 1.0, f"at once ({took:.2f} s, a new build takes more than a second)")
    check(b.js(ENTRIES) == before, "and it is a step back in the history, not a new entry")
    time.sleep(0.3)
    check(b.js("ROOMGL.moves.arrivedAt") > 0, "the object's way back plays, as on a fresh load")
    time.sleep(2)
    check(b.js("document.body.inert") is False, "and when it is over the room can be used")

    # a professional page typed in after the room: its link is a link, though the room is further back
    b.js("document.querySelector('.room-links a[href=\"cloudbank.html\"]').click()")
    wait(b, "location.pathname.endsWith('cloudbank.html') && document.readyState === 'complete'", 15)
    b.nav(base + "/pro/about.html", 0.8)
    before = b.js(ENTRIES)
    PRO_HOME = "[...document.querySelectorAll('a[href]')].find(a => /index\\.html$/.test(a.getAttribute('href')))"
    check(b.js(f"!!({PRO_HOME})"), "a professional page has a link to the home")
    b.js(f"{PRO_HOME}.click()")
    wait(b, "location.pathname.endsWith('index.html')", 10)
    check(b.js(ENTRIES) == before + 1, "from a professional page the link is a link: a new entry, not a step back to the room")

    # no room behind the page: the professional home, and a page opened straight
    b.nav(base + "/index.html?room=0", 0.8)
    b.nav(base + "/cloudbank.html", 0.8)
    before = b.js(ENTRIES)
    check(b.js(f"!!({HOME})"), "a page opened straight has a link to the home")
    b.js(f"{HOME}.click()")
    wait(b, "location.pathname.endsWith('index.html')", 10)
    check(b.js(ENTRIES) == before + 1 and not b.js("!!window.ROOMGL"), "with no room behind it, the link is a link: a new entry, the professional home")
finally:
    b.close()
sys.exit(1 if failures else 0)
