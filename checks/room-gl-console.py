"""The old computer's console in the scene (#160, ticket 14, the way in: gl/pc.js, gl/links.js, gl/moves.js `enterConsole`): the keyboard is a button, and the screen is not, only once the computer waits at its prompt (on, not broken, not in error);
pressed, a few keys go down at the prompt ("tty": each shows after it) and the page of the console, terminal.html, opens with a picture of the glass named `crt` laid over the room for its screen to morph
from; the console finds the computer on (the session's `pc:on`), not its red FATAL screen; coming back, the room is as it was, nothing typed and nothing inert; a visit that left the computer on finds it
on; a fried one is cracked, scorched and smoking, will not start, and burns red a moment when its switch is pressed. Under reduced motion the page just opens, with no keys. Needs a real GPU and a window that paints, a few minutes (checks/README.md)."""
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
READY = "!!(window.ROOMGL && ROOMGL.ready && ROOMGL.pc && ROOMGL.moves && ROOMGL.links)"
SCREEN = "document.querySelector('.room-link[aria-label=\"Use the old computer, at its screen\"]')"  # (there is none: only the keyboard takes you in)
KEYBOARD = "document.querySelector('.room-link[aria-label=\"Use the old computer, at its keyboard\"]')"
SHOWN = "(el) => !!el && el.style.display !== 'none'"


def load(b, base, query, reduced=False, keys=True):
    b.media(prefers_color_scheme="light", prefers_reduced_motion="reduce" if reduced else "no-preference")
    b.size(1440, 900)
    b.nav(base + "/index.html", 0.5)
    b.js(KEYS if keys else "localStorage.setItem('site:room','1');localStorage.setItem('room-gl','1');localStorage.setItem('room-dev','1')")
    b.call("Page.navigate", url=base + "/index.html?room&weather=clear-day&radio=0" + query)
    t = time.time()
    while time.time() - t < 120:
        try:
            if b.js(READY):
                break
        except RuntimeError:
            pass
        time.sleep(0.4)
    time.sleep(1.5)


def until(b, expr, s, step=0.2):
    end = time.time() + s
    while time.time() < end:
        try:
            v = b.js(expr)
        except RuntimeError:
            v = None
        if v:
            return v
        time.sleep(step)
    return None


def visible(b, sel):
    return b.js(f"(() => {{ const el = {sel}; if (!el || el.style.display === 'none') return false; const r = el.getBoundingClientRect(); return r.width > 20 && r.height > 20; }})()")


base = serve()
b = Browser(1440, 900, headless=False)
try:
    # ---- off: neither is there to press
    load(b, base, "&pc=0")
    check(b.js("ROOMGL.pc.state") == "off", "the computer is off")
    check(not visible(b, SCREEN) and not visible(b, KEYBOARD), "its screen and its keyboard are not there to press")
    # ---- switched on: they are, once it waits at its prompt
    b.js("ROOMGL.pc.power(true)")
    check(not visible(b, SCREEN), "not while it starts")
    check(bool(until(b, "ROOMGL.pc.state === 'ready'", 12)), "it waits at its prompt")
    time.sleep(0.5)
    check(visible(b, KEYBOARD) and not visible(b, SCREEN), "its keyboard is there to press now, and its screen is not a button")
    check(b.js("sessionStorage.getItem('pc:on')") == "1", "the session says it is on (the console asks)")

    # ---- the screen: keys go down at the prompt, the picture of the glass is named, the console opens
    # (kept in the session: the page is gone by the time it is read)
    b.js("sessionStorage.setItem('__seen', '[]'); setInterval(() => { const t = ROOMGL.pc.typed, a = JSON.parse(sessionStorage.getItem('__seen')); if (t && a[a.length - 1] !== t) sessionStorage.setItem('__seen', JSON.stringify([...a, t])); if ([...document.querySelectorAll('canvas')].some((c) => c.style.cssText.includes('view-transition-name: crt'))) { sessionStorage.setItem('__named', '1'); const r = [...document.querySelectorAll('canvas')].find((c) => c.style.cssText.includes('view-transition-name: crt')).getBoundingClientRect(); sessionStorage.setItem('__rect', JSON.stringify([r.left, r.top, r.width, r.height])); } }, 15)")
    b.js("%s.click()" % KEYBOARD)
    until(b, "sessionStorage.getItem('__named') === '1'", 3)
    seen = b.js("JSON.parse(sessionStorage.getItem('__seen'))")
    check(seen and seen[-1] == "tty" and seen[0] == "t", f"the keys go down at the prompt, one after another ({seen})")
    check(b.js("sessionStorage.getItem('__named')") == "1", "a picture of the glass, named crt, is laid over the room before the page goes")
    rect = b.js("JSON.parse(sessionStorage.getItem('__rect') || 'null')")
    check(rect is not None and 60 < rect[2] < 300 and 60 < rect[3] < 300 and rect[0] >= 0 and rect[1] >= 0 and rect[0] + rect[2] <= 1440 and rect[1] + rect[3] <= 900, f"the picture is where the glass is, inside the window ({rect and [round(v) for v in rect]})")
    check(bool(until(b, "location.pathname.endsWith('terminal.html')", 6)), "the console opens")
    time.sleep(1.5)
    check(not b.js("/FATAL/.test(document.body.innerText)") and b.js("!!document.querySelector('.crt')"), "and finds the computer on: its screen, not the red FATAL one")

    # ---- back: the room as it was
    b.js("history.back()")
    check(bool(until(b, "window.ROOMGL && ROOMGL.ready && !location.pathname.endsWith('terminal.html')", 20)), "back to the room")
    time.sleep(1.5)
    st = b.js("({ typed: ROOMGL.pc.typed, state: ROOMGL.pc.state, inert: document.body.inert, entering: ROOMGL.moves.entering, picture: [...document.querySelectorAll('canvas')].some((c) => /view-transition-name:\\s*crt/.test(c.style.cssText)) })")
    check(st["typed"] == "" and st["state"] == "ready" and not st["inert"] and not st["entering"] and not st["picture"], f"the room is as it was: nothing typed, nothing inert, no picture over it ({st})")

    # ---- in error, it is not there to use
    b.js("ROOMGL.pc.error = true")
    time.sleep(0.5)
    check(not visible(b, KEYBOARD), "in error, its keyboard is not there to press")
    b.js("ROOMGL.pc.error = false")

    # ---- a visit that left it on finds it on
    load(b, base, "", keys=False)
    check(b.js("ROOMGL.pc.state") == "ready" and b.js("sessionStorage.getItem('pc:on')") == "1", "a new visit of the same session finds it on, at its prompt")

    # ---- an address that says the computer is off beats the session's word that it is on
    load(b, base, "&pc=0", keys=False)
    check(b.js("ROOMGL.pc.state") == "off", "?pc=0 is off, whatever the session says")

    # ---- a fried computer: the glass cracked, the top scorched, smoke when it comes up; it does not start: pressed, its screen burns red a moment and dies; no keyboard button
    b.js("localStorage.setItem('pc:fried', '1')")
    load(b, base, "&pc=1", keys=False)
    st = b.js("ROOMGL.broken.state()")
    check(st["cracked"] and st["scorched"], f"a fried computer has its glass cracked and its top scorched ({st})")
    check(bool(until(b, "ROOMGL.broken.state().puffs > 0", 4)), "and it smokes from its vents as the room comes up")
    check(b.js("(() => { const m = ROOMGL.objects.pc.getObjectByName('note').material; return !!m.map && m.map.image !== ROOMGL.broken.noteOriginal; })()"), "and its note is scorched (another picture on it)")
    check(b.js("ROOMGL.pc.state") == "off" and b.js("sessionStorage.getItem('pc:on')") is None, "it is off, and the session does not say it is on")
    check(not visible(b, KEYBOARD), "and its keyboard is not there to press")
    time.sleep(7)
    b.js("ROOMGL.pc.power(true)")
    time.sleep(0.4)
    check(b.js("ROOMGL.pc.halted") and b.js("ROOMGL.light.sources.screen") is True, "switched on, its screen burns (the tube is lit, red)")
    check(bool(until(b, "ROOMGL.broken.state().puffs > 0", 3)), "and it smokes")
    check(b.js("ROOMGL.pc.state") == "off" and b.js("sessionStorage.getItem('pc:on')") is None, "it does not start: not on, and the session does not say so")
    check(bool(until(b, "!ROOMGL.pc.halted && ROOMGL.light.sources.screen === false", 5)), "after a moment it is dead again, the tube dark")
    check(not visible(b, KEYBOARD), "and still no keyboard button")
    # (the glass dark and not lit when it is off: the tube's light is out)
    check(b.js("ROOMGL.light.sources.screen") is False, "off, the cracked glass gives no light")
    b.js("localStorage.removeItem('pc:fried')")
    load(b, base, "&pc=0", keys=False)
    st = b.js("ROOMGL.broken.state()")
    check(not st["cracked"] and not st["scorched"], "a computer that is not fried has its glass whole")
    check(b.js("ROOMGL.objects.pc.getObjectByName('note').material.map.image === ROOMGL.broken.noteOriginal"), "and its note whole")

    # ---- a fried computer under reduced motion: it burns a moment too, and is dead again (no motion, no smoke)
    b.js("localStorage.setItem('pc:fried', '1')")
    load(b, base, "&pc=0", reduced=True, keys=False)
    b.js("ROOMGL.pc.power(true)")
    time.sleep(0.4)
    check(b.js("ROOMGL.pc.halted"), "under reduced motion a fried computer burns when switched on")
    check(bool(until(b, "!ROOMGL.pc.halted && ROOMGL.light.sources.screen === false", 5)), "and is dead again after a moment, though nothing ticks the screen")
    check(b.js("ROOMGL.broken.state().puffs") == 0, "with no smoke")
    b.js("localStorage.removeItem('pc:fried')")

    # ---- reduced motion: the page just opens, with no keys
    load(b, base, "&pc=1", reduced=True)
    b.js("%s.click()" % KEYBOARD)
    check(bool(until(b, "location.pathname.endsWith('terminal.html')", 6)), "under reduced motion the console just opens")
finally:
    b.close()

print("\nfinished" if not failures else f"\n{len(failures)} failed")
sys.exit(1 if failures else 0)
