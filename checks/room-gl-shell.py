"""A page opened over the live room (gl/shell.js, slice 2: CloudBank, with ?shell on the owner's machine): a click on the ledger plays the object's move and CloudBank opens in a frame over the
room, without the document being left (what the room held in memory is still there), one history entry, its address and title the page's; the room is held (no frame drawn, parts inert) and
the frame has the focus; the page is the page: its books open once it is seen, its bar carries the one radio there is (the room's), a link to another origin is sent to the top window, and the
page looks as the page opened alone does (pixels, both schemes). "Back to the bench" in the page, and Back, close it and the way back plays; Forward opens it again; Reload gives the page as a
document of its own. Under reduced motion the link just opens it. Without ?shell a click is a real navigation. Opens a visible window (a hidden one throttles its frames); about two minutes, on a real GPU."""
import os
import sys
import tempfile
import time

from PIL import Image, ImageChops
import numpy as np

from cdp import Browser
from serve import serve

READY = "!!(window.ROOMGL && window.ROOMGL.ready && (window.ROOMSHELL || !/[?&]shell/.test(location.search)))"
KEYS = "localStorage.setItem('site:room','1');sessionStorage.setItem('room-light','on')"
LEDGER = "document.querySelector('.room-links a[href$=cloudbank\\\\.html]')"
FRAME = "document.querySelector('.room-page iframe')"
OPEN = "!!(window.ROOMSHELL && ROOMSHELL.page && ROOMGL.frames.suspended)"
GAPS = "window.__gaps = []; (() => { let last = performance.now(), t0 = last; const t = (n) => { __gaps.push(n - last); last = n; if (n - t0 < 1800) requestAnimationFrame(t); }; requestAnimationFrame(t); })()"
GAP = 120  # ms: the slowest gap between frames in the 1.8 s after the page's way back begins (checks/README.md, room-gl-suspend.py: a few frames after a long hold the driver can take 40 to 95 ms)

failures = []
PICS = tempfile.mkdtemp(prefix="shell-")  # (the pictures compared: thrown away with the check)


def check(ok, what):
    print(("ok    " if ok else "FAIL  ") + what)
    if not ok:
        failures.append(what)


def wait(b, expr, limit=30):
    t = time.time()
    while time.time() - t < limit:
        try:
            if b.js(expr):
                return True
        except RuntimeError:
            pass
        time.sleep(0.1)
    return False


def up(b, base, query, scheme="light", motion="no-preference"):
    b.media(prefers_color_scheme=scheme, prefers_reduced_motion=motion)
    b.nav(base + "/index.html", 0.3)
    b.js(KEYS)
    b.js("sessionStorage.removeItem('room-gl-failed')")
    b.nav(base + "/index.html" + query, 0.5)
    return wait(b, READY, 90)


base = serve()
b = Browser(1440, 900, headless=False)
try:
    b.size(1440, 900)
    check(up(b, base, "?shell"), "the room comes up with the shell")
    time.sleep(3)
    n0 = b.js("navigation.entries().length")
    b.js("window.__alive = 'kept'")
    b.js(f"{LEDGER}.focus(); {LEDGER}.click()")
    check(wait(b, OPEN, 20), "a click on the ledger plays its move and CloudBank opens over the room")
    time.sleep(1)
    check(b.js("location.pathname.endsWith('/cloudbank.html') && window.__alive === 'kept'"), "its address is the page's, and the document is the room's still (what it held is there)")
    check(b.js("navigation.entries().length") == n0 + 1, "one new history entry")
    check(b.js("document.title.startsWith('CloudBank') && " + FRAME + ".title.startsWith('CloudBank')"), "the title is the page's, and the frame is named by it")
    check(b.js(f"document.querySelectorAll('iframe').length === 1 && {FRAME}.contentDocument.querySelector('#ledger').getBoundingClientRect().width > 200"), "one frame, with the page drawn in it")
    d0 = b.js("ROOMGL.drawn")
    time.sleep(2)
    check(b.js("ROOMGL.drawn") == d0 and b.js("ROOMGL.frames.held") > 0, "the room under it is held: no frame drawn")
    check(b.js("!document.body.inert && !document.querySelector('.room-page').inert && [...document.body.children].some((c) => c.inert)"), "the room's parts are inert and the page is not")
    check(b.js(f"document.activeElement === {FRAME}"), "the frame has the focus")
    check(b.js(f"{FRAME}.contentWindow.RADIO === window.RADIO && !!{FRAME}.contentDocument.querySelector('header.bar .page-radio')"), "the page's bar carries the room's radio, the only one")
    check(wait(b, f"!{FRAME}.contentDocument.querySelector('.book').classList.contains('closed')", 10), "its book opens once the page is seen")
    # a link to another origin goes to the top window; the click is cancelled after, for the check
    check(b.js(f"""(() => {{ const d = {FRAME}.contentDocument, a = d.querySelector('a[href^="https://github.com"]'); d.addEventListener('click', (e) => e.preventDefault(), true); a.click(); return a.target; }})()""") == "_top", "a link to another origin is sent to the top window")
    b.js(f"{FRAME}.contentDocument.querySelector('.crumb').click()")
    b.js(GAPS)
    check(wait(b, "!ROOMSHELL.page", 10), "\"Back to the bench\" closes it")
    time.sleep(0.3)
    check(b.js("location.pathname.endsWith('/index.html') || location.pathname === '/'") and b.js("window.__alive") == "kept" and b.js("document.querySelectorAll('iframe').length") == 0, "the room it was, and no frame")
    check(b.js("ROOMGL.frames.suspended") is False, "the room's frames go on again")
    check(b.js("navigation.entries().length") == n0 + 1 and b.js("navigation.canGoForward"), "it was a step back in the history, with the page ahead of it")
    check(b.js("ROOMGL.moves.arrivedAt") > 0, "the object's way back plays")
    time.sleep(2.2)
    gaps = b.js("__gaps")[2:]
    check(max(gaps) <= GAP, f"the room's frames in the 1.8 s after are even (slowest gap {max(gaps):.0f} ms, at most {GAP} ms)")
    check(b.js("!document.body.inert && ![...document.body.children].some((c) => c.inert) && document.title.startsWith('Carlo')"), "the room can be used, and the title is the room's")
    check(b.js("document.activeElement.getAttribute('href')") == "cloudbank.html", "the focus is back on the ledger")
    # Forward opens it again, Back closes it
    b.js("history.forward()")
    check(wait(b, OPEN, 15) and b.js("location.pathname.endsWith('/cloudbank.html')"), "Forward opens the page again")
    b.js(GAPS)
    b.js("history.back()")
    check(wait(b, "!ROOMSHELL.page && !ROOMGL.frames.suspended", 10) and b.js("window.__alive") == "kept", "Back closes it, in the same document")
    time.sleep(2)
    b.js("history.forward()")
    wait(b, OPEN, 15)
    b.js("location.reload()")
    ok = wait(b, "window.__alive === undefined && location.pathname.endsWith('/cloudbank.html') && document.readyState === 'complete'", 15)
    check(ok and b.js("!window.ROOMGL && window.parent === window"), "Reload gives the page as a document of its own, with no room")

    # the page as it is alone, and in the frame: the same pixels
    for scheme in ("light", "dark"):
        up(b, base, "?shell", scheme)
        time.sleep(3)
        b.js(f"{LEDGER}.click()")
        wait(b, OPEN, 20)
        time.sleep(3.5)
        b.shot(os.path.join(PICS, f"shell-{scheme}.png"))
        b.nav(base + "/cloudbank.html", 3.5)
        b.shot(os.path.join(PICS, f"alone-{scheme}.png"))
        # (but for the scrollbar's column: in the dark scheme the frame's is a darker grey, 139 against 159, the browser's own)
        d = np.asarray(ImageChops.difference(Image.open(os.path.join(PICS, f"shell-{scheme}.png")).convert("RGB"), Image.open(os.path.join(PICS, f"alone-{scheme}.png")).convert("RGB"))).astype(int).sum(axis=2)[:, :-16]
        share = 100 * (d > 30).mean()
        check(share < 0.5, f"{scheme}: the page in the frame and the page alone are the same picture ({share:.2f}% of the pixels differ, the scrollbar's column apart)")

    # without ?shell a click is a real navigation
    up(b, base, "")
    time.sleep(2)
    b.js(f"{LEDGER}.click()")
    ok = wait(b, "location.pathname.endsWith('/cloudbank.html') && document.readyState === 'complete'", 20)
    check(ok and b.js("!window.ROOMGL && !document.querySelector('iframe')"), "without ?shell the click is a real navigation, to a page of its own")

    # reduced motion: the link just opens, and closes
    up(b, base, "?shell", "light", "reduce")
    time.sleep(2)
    b.js(f"{LEDGER}.click()")
    check(wait(b, OPEN, 15) and b.js("ROOMGL.moves.arrivedAt") == 0, "under reduced motion the page opens with no move")
    b.js(f"{FRAME}.contentDocument.querySelector('.crumb').click()")
    check(wait(b, "!ROOMSHELL.page && !ROOMGL.frames.suspended && !document.body.inert", 10), "and closes, the room usable")
finally:
    b.close()
    import shutil

    shutil.rmtree(PICS, ignore_errors=True)
sys.exit(1 if failures else 0)
