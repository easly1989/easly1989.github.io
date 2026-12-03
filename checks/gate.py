"""Where the owner's tools work (gl/gate.js): the room's test switches (?light, ?odds, ?bench, ?pc, ?toys, ?weather, ?willy, ?ao) and the debug panel (?debug) work when the page is served from localhost
and are ignored anywhere else, so a reader on the live site who types one gets the room as it is. The site is served twice, as localhost and as a host that is not local (live.test, mapped to the same
server in the browser), and the same address is opened on both."""
import sys
import time

from cdp import Browser
from serve import serve

READY = "!!(window.ROOMGL && window.ROOMGL.ready && window.ROOMGL.light)"
ROOM = "({ loose: ROOMGL.loose.names.length, dark: ROOMGL.light.dark, panel: !!document.querySelector('.room-debug'), stored: localStorage.getItem('room-debug'), dialog: !!document.querySelector('dialog[open]') })"
SWITCHES = "&light=off&odds&debug"

failures = []


def check(ok, what):
    print(("ok    " if ok else "FAIL  ") + what)
    if not ok:
        failures.append(what)


def wait(b, limit=40):
    t = time.time()
    while time.time() - t < limit:
        try:
            if b.js(READY):
                time.sleep(1)
                return True
        except RuntimeError:
            pass
        time.sleep(0.3)
    return False


def visit(b, base, query):
    b.media(prefers_reduced_motion="reduce")
    b.size(1440, 900)
    b.nav(base + "/index.html?room", 1)
    b.js("sessionStorage.clear(); localStorage.removeItem('room-debug')")
    b.call("Page.navigate", url=base + "/index.html?room" + query)
    return wait(b)


local = serve()
live = local.replace("127.0.0.1", "live.test")
b = Browser(1440, 900, headless=True, flags=("--host-resolver-rules=MAP live.test 127.0.0.1",))
try:
    check(visit(b, live, SWITCHES + "&bench=mug"), "on the live host the room starts with the switches in the address")
    s = b.js(ROOM)
    check(3 <= s["loose"] <= 5 and not s["dark"], f"and they change nothing: three to five odds and ends, the light on ({s})")
    check(not s["panel"] and s["stored"] is None and not s["dialog"], "?debug opens no panel, keeps nothing and asks for nothing")

    check(visit(b, local, SWITCHES), "on localhost the room starts with the same switches")
    s = b.js(ROOM)
    check(s["loose"] == 7 and s["dark"], f"and they work: all seven odds and ends, the light off ({s})")
    check(s["panel"] and s["stored"] == "1", "and ?debug opens the debug panel and keeps it")
    b.call("Page.navigate", url=local + "/index.html?room&bench=mug")
    time.sleep(4)
    check(b.js("!!document.querySelector('canvas.room-gl')") and not b.js("window.ROOMGL && ROOMGL.light"), "the workbench opens by ?bench")

    # the panel kept in this browser is not shown on the live host
    visit(b, local, "&debug")
    b.call("Page.navigate", url=live + "/index.html?room")
    wait(b)
    check(not b.js(ROOM)["panel"], "and a panel kept for localhost is not shown on the live host")
finally:
    b.close()
sys.exit(1 if failures else 0)
