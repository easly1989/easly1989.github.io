"""The owner's way in (gl/gate.js): the room's test switches (?light, ?odds, ?bench, ?pc, ?toys, ?weather, ?willy, ?ao and the debug panel) work only for someone who has given the passphrase.
A reader who types one gets the room as it is; ?debug asks for the passphrase in a dialog, a wrong one is refused, a right one reloads the address with its switches working and is kept for the tab, and
giving up takes ?debug out of the address. It serves its own key (a throwaway passphrase), so it never needs the owner's, and tests a reader with a browser that is not the owner (checks/cdp.py)."""
import hashlib
import sys
import time

from cdp import Browser
from serve import OVERRIDES, serve

PASS = "a throwaway passphrase for this check"
SALT = bytes(range(16))
ITER = 1000
HASH = hashlib.pbkdf2_hmac("sha256", PASS.encode(), SALT, ITER).hex()
KEY_JS = f'export const KEY = {{ salt: "{SALT.hex()}", iterations: {ITER}, hash: "{HASH}" }};\n'

READY = "!!(window.ROOMGL && window.ROOMGL.ready && window.ROOMGL.light)"
ROOM = "({ loose: ROOMGL.loose.names.length, dark: ROOMGL.light.dark, panel: !!document.querySelector('.room-debug'), ok: sessionStorage.getItem('debug-ok') === '" + HASH + "', bench: !ROOMGL.objects.pc })"
DIALOG = "!!document.querySelector('dialog[open]')"
TYPE = "((text) => { const d = document.querySelector('dialog[open]'); d.querySelector('input').value = text; d.querySelector('form').requestSubmit(d.querySelector('form button:not([value])')); })"
CANCEL = "(() => { const d = document.querySelector('dialog[open]'); d.querySelector('form').requestSubmit(d.querySelector('button[value=cancel]')); })()"
SWITCHES = "&light=off&odds"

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
    b.js("sessionStorage.clear()")
    b.call("Page.navigate", url=base + "/index.html?room" + query)
    return wait(b)


base = serve()
OVERRIDES["/gl/debug-key.js"] = KEY_JS.encode()
b = Browser(1440, 900, headless=True, owner=False)
try:
    check(visit(b, base, SWITCHES + "&bench=mug"), "a reader's room starts with the switches in the address")
    s = b.js(ROOM)
    check(3 <= s["loose"] <= 5 and not s["dark"] and not s["bench"], f"and they change nothing: three to five odds and ends, the light on, no workbench ({s})")
    check(not s["panel"] and not b.js(DIALOG), "?bench, ?light and ?odds do not ask for anything, and no panel opens")

    check(visit(b, base, SWITCHES + "&debug"), "?debug in a reader's address starts the room")
    check(b.js(DIALOG), "and asks for the passphrase")
    b.js(TYPE + "('not it')")
    time.sleep(1)
    check(b.js(DIALOG) and not b.js(ROOM)["ok"], "a wrong passphrase is refused, and the dialog stays")
    b.js(CANCEL)
    time.sleep(0.5)
    check(not b.js(DIALOG) and "debug" not in b.js("location.search") and not b.js(ROOM)["panel"], "giving up takes ?debug out of the address, and no panel opens")

    visit(b, base, SWITCHES + "&debug")
    b.js(TYPE + "(" + repr(PASS) + ")")
    time.sleep(1)
    wait(b)
    s = b.js(ROOM)
    check(s["ok"] and b.js("location.search").count("debug") == 1, "the right passphrase is kept for the tab and reloads the address")
    check(s["loose"] == 7 and s["dark"], f"and the switches in it now work: all seven odds and ends, the light off ({s})")
    check(s["panel"], "and the debug panel is there")
    # the owner's tab: ?bench works too
    b.call("Page.navigate", url=base + "/index.html?room&bench=mug")
    time.sleep(4)
    check(b.js("!!document.querySelector('canvas.room-gl')") and b.js("sessionStorage.getItem('debug-ok') !== null"), "the owner's workbench opens by ?bench")

    # no key set: nothing is ever right
    OVERRIDES["/gl/debug-key.js"] = b'export const KEY = { salt: "", iterations: 0, hash: "" };\n'
    visit(b, base, SWITCHES + "&debug")
    b.js(TYPE + "(" + repr(PASS) + ")")
    time.sleep(1)
    check(b.js(DIALOG) and not b.js("sessionStorage.getItem('debug-ok')") and b.js(ROOM)["loose"] <= 5, "with no key set, no passphrase opens anything")
finally:
    b.close()
sys.exit(1 if failures else 0)
