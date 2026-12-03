"""The console and Willy's keyboard: what Willy typed before it opened (sessionStorage `pc:willy`, kept by the room) is at its prompt; Enter on exactly those letters plays his greeting (his head rises, a paw waves,
"willy> Meow" is typed, he sinks, the prompt is back), and any edit takes the greeting away; other words are the console's as ever. Under reduced motion the greeting is one still picture and the line. For the owner
(on localhost, gl/gate.js) `?debug=fatal|prompt|meow` shows a screen as it is without changing the session (no `pc:fried`), and `?debug=type&cmd=<words>` types words at the prompt; anywhere else the address changes nothing."""
import sys
import time

from cdp import Browser
from serve import serve

failures = []


def check(ok, what):
    print(("ok    " if ok else "FAIL  ") + what)
    if not ok:
        failures.append(what)


def key(b, name, code, vk, text=None):
    extra = {"text": text} if text else {}
    b.call("Input.dispatchKeyEvent", type="keyDown", key=name, code=code, windowsVirtualKeyCode=vk, **extra)
    b.call("Input.dispatchKeyEvent", type="keyUp", key=name, code=code, windowsVirtualKeyCode=vk)


def enter(b):
    key(b, "Enter", "Enter", 13, "\r")


def open_console(b, base, query="", letters=None, on=True, motion="no-preference"):
    b.media(prefers_color_scheme="dark", prefers_reduced_motion=motion)
    b.size(1440, 900)
    b.nav(base + "/index.html", 0.5)
    b.js("localStorage.removeItem('pc:fried'); sessionStorage.clear();" + ("sessionStorage.setItem('pc:on','1');" if on else "") + (f"sessionStorage.setItem('pc:willy', '{letters}');" if letters else ""))
    b.nav(base + "/terminal.html" + query, 1.5)


LINE = "document.querySelector('.line input').value"
TYPED = "document.querySelector('.typed').textContent.trim()"
LOG = "document.querySelector('.log').innerText"
ART = "!!document.querySelector('.log p:not(:empty)') && [...document.querySelectorAll('.log p')].some((p) => /\\(\\s*o\\.o\\s*\\)/.test(p.textContent))"


base = serve()
b = Browser(1440, 900, headless=True)
try:
    # ---- his letters are at the prompt, and Enter on them is his greeting
    open_console(b, base, letters="qwertz")
    check(b.js(LINE) == "qwertz" and "qwertz" in b.js(TYPED), "what Willy typed is at the console's prompt, as if typed")
    enter(b)
    time.sleep(1.0)
    check(b.js(ART), "Enter on exactly his letters: his head is on the screen")
    time.sleep(0.7)
    check(b.js("[...document.querySelectorAll('.log p')].some((p) => /,-\\./.test(p.textContent) && /\\(o o\\)/.test(p.textContent))"), "and a paw waves")
    time.sleep(3.6)
    log = b.js(LOG)
    check("willy> Meow" in log and not b.js(ART), "then he says willy> Meow and sinks again")
    check(b.js("sessionStorage.getItem('pc:willy')") is None and not b.js("document.querySelector('.line').classList.contains('busy')"), "his letters are used up and the prompt is back")
    # ---- any edit takes it away
    open_console(b, base, letters="qwertz")
    key(b, "x", "KeyX", 88, "x")
    time.sleep(0.3)
    check(b.js("sessionStorage.getItem('pc:willy')") is None, "typing anything of one's own takes his letters away")
    enter(b)
    time.sleep(1.5)
    check("willy> Meow" not in b.js(LOG) and not b.js(ART), "and Enter then is the console's own")
    # ---- a reader who never saw him type has the console as it is
    open_console(b, base)
    check(b.js(LINE) == "", "with no letters kept the prompt is empty")
    # ---- reduced motion: one still picture and the line
    open_console(b, base, letters="asdfgh", motion="reduce")
    enter(b)
    time.sleep(0.8)
    check("willy> Meow" in b.js(LOG) and b.js(ART), "under reduced motion it is one still picture and the line")
    # ---- switched off from its own button, the glass stays black where the picture shrinks away (not the case's colour behind it)
    open_console(b, base)
    b.js("document.querySelector('.power').click()")
    check(b.js("getComputedStyle(document.body, '::before').backgroundColor") == "rgb(0, 0, 0)" and b.js("getComputedStyle(document.body, '::before').position") == "fixed", "switched off, the glass behind the shrinking picture is black")
    # ---- the owner's screens
    open_console(b, base, query="?debug=fatal", on=True)
    check(b.js("document.documentElement.classList.contains('fatal')") and b.js("localStorage.getItem('pc:fried')") is None and b.js("sessionStorage.getItem('pc:on')") == "1", "?debug=fatal shows the red screen and changes nothing of the session")
    open_console(b, base, query="?debug=prompt", on=False)
    check(not b.js("document.documentElement.classList.contains('fatal')") and b.js("!!document.querySelector('.line input')"), "?debug=prompt shows the prompt even without the computer on")
    open_console(b, base, query="?debug=type&cmd=help", on=True)
    time.sleep(3.5)
    check("carlo@bench:~$ help" in b.js(LOG), "?debug=type types the words at the prompt and presses Enter")
    open_console(b, base, query="?debug=meow", on=True)
    time.sleep(2.6)
    check(b.js(ART) and b.js("localStorage.getItem('pc:fried')") is None, "?debug=meow plays the greeting")
    time.sleep(4.5)
    check("willy> Meow" in b.js(LOG), "and ends with willy> Meow")
finally:
    b.close()
live = base.replace("127.0.0.1", "live.test")  # (a host that is not local, mapped to the same server in the browser)
r = Browser(1440, 900, headless=True, flags=("--host-resolver-rules=MAP live.test 127.0.0.1",))
try:
    open_console(r, live, query="?debug=fatal", on=True)
    check(not r.js("document.documentElement.classList.contains('fatal')"), "on the live host ?debug=fatal changes nothing")
    open_console(r, live, query="?debug=meow", on=True)
    time.sleep(3.5)
    check(not r.js(ART) and "willy> Meow" not in r.js(LOG), "and nor does ?debug=meow")
    open_console(r, live, query="?debug=type&cmd=help", on=True)
    time.sleep(3)
    check("help" not in r.js(LOG).split("Type help")[-1], "and nor does ?debug=type")
finally:
    r.close()
sys.exit(1 if failures else 0)
