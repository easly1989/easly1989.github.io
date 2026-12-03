"""Willy types on the old computer's keyboard in the scene (willy-life.js "sit on the keyboard", gl/pc.js `pawKey`, willy-gl.js): with the computer on at its prompt, his paws type lowercase letters at random, a few
at a time, which show at its prompt and are kept for the console (sessionStorage `pc:willy`: only a-z, at most 24, gone when the computer goes off); a key that is not a lowercase letter, or one pressed while the
computer is off, is refused; with the computer off he sits on the keyboard and types nothing. Asked for by name (`ROOMGL.willy.act`). A real GPU, a few minutes (checks/README.md)."""
import sys
import time

from cdp import Browser
from serve import serve

failures = []


def check(ok, what):
    print(("ok    " if ok else "FAIL  ") + what)
    if not ok:
        failures.append(what)


KEYS = "localStorage.setItem('site:room','1');sessionStorage.setItem('room-light','on');sessionStorage.removeItem('pc:on');sessionStorage.removeItem('pc:willy')"
READY = "!!(window.ROOMGL && ROOMGL.ready && ROOMGL.willy && ROOMGL.willy.actions && ROOMGL.pc)"
HOOKS = """window.__live = [];
document.querySelectorAll('.willy-live').forEach((el) => new MutationObserver(() => __live.push(el.textContent)).observe(el, { childList: true, characterData: true, subtree: true }));"""
WILLY = "sessionStorage.getItem('pc:willy')"


def load(b, base):
    b.media(prefers_color_scheme="light", prefers_reduced_motion="no-preference")
    b.size(1440, 900)
    b.nav(base + "/index.html", 0.5)
    b.js(KEYS)
    b.call("Page.navigate", url=base + "/index.html?room&willy&weather=clear-day&radio=0&toys=none")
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
    t = time.time()
    while time.time() - t < limit:
        p = b.js("ROOMGL.willy.now()")
        if p["z"] == 0 and not p["clip"].startswith("jump"):
            return True
        time.sleep(0.5)
    return False


def do(b, act, text, limit=120, again=35):
    t = time.time()
    last = 0
    while time.time() - t < limit:
        if time.time() - last > again and on_desk(b, 40):
            b.js(f"ROOMGL.willy.act({act!r})")
            last = time.time()
        time.sleep(1)
        if said(b, text):
            return True
    return False


base = serve()
b = Browser(1440, 900, headless=False)
try:
    load(b, base)
    check(b.js("ROOMGL.pc.state") == "off", "the computer starts off")
    check(b.js("ROOMGL.pc.pawKey('a')") is False and b.js(WILLY) is None, "a key pressed while it is off is refused")
    b.js("ROOMGL.pc.power(true)")
    t = time.time()
    while time.time() - t < 15 and b.js("ROOMGL.pc.state") != "ready":
        time.sleep(0.5)
    check(b.js("ROOMGL.pc.state") == "ready", "switched on, it waits at its prompt")
    check(b.js("ROOMGL.pc.pawKey('q')") is True and b.js(WILLY) == "q" and b.js("ROOMGL.pc.typed") == "q", "a lowercase letter shows at the prompt and is kept for the console")
    check(all(b.js(f"ROOMGL.pc.pawKey({c!r})") is False for c in ("Q", "1", ";", " ", "ab")) and b.js(WILLY) == "q", "a capital, a digit, punctuation, a space and two letters at once are refused")
    n = b.js("(() => { let n = 0; for (let i = 0; i < 40; i++) if (ROOMGL.pc.pawKey('z')) n++; return n; })()")
    check(n == 23 and len(b.js(WILLY)) == 24, f"at most 24 letters are kept ({n + 1})")
    b.js("ROOMGL.pc.power(false)")
    check(b.js(WILLY) is None and b.js("ROOMGL.pc.typed") == "", "switched off, they are gone")
    # ---- he types, with the computer on
    b.js("ROOMGL.pc.power(true)")
    t = time.time()
    while time.time() - t < 15 and b.js("ROOMGL.pc.state") != "ready":
        time.sleep(0.5)
    check(do(b, "sit on the keyboard", "Willy sits on the keyboard, and types", 240), "with the computer on, he sits on the keyboard and types (the live line)")
    time.sleep(5)
    kept = b.js(WILLY) or ""
    check(1 <= len(kept) <= 24 and kept.isalpha() and kept.islower(), f"his letters are lowercase, a few and at most 24 ({kept!r})")
    check(b.js("ROOMGL.pc.typed") == kept, "and they are what shows at the prompt")
    # ---- and with the computer off he only sits
    b.js("ROOMGL.pc.power(false)")
    b.js("window.__live = []")
    check(do(b, "sit on the keyboard", "Willy sits on the keyboard.", 240) and b.js(WILLY) is None, "with the computer off he sits on the keyboard and types nothing")
finally:
    b.close()
sys.exit(1 if failures else 0)
