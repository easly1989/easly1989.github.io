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
# the pair's boxes of each transition the shell makes: where the group of the pair starts and ends (window.__pairs)
WATCH = """(() => { const orig = document.startViewTransition.bind(document); window.__pairs = [];
  document.startViewTransition = (cb) => { const t = orig(cb); t.ready.then(() => { const g = document.getAnimations().find((a) => a.effect && a.effect.pseudoElement === '::view-transition-group(cloudbank)');
    window.__pairs.push(g ? g.effect.getKeyframes().map((k) => [parseFloat(k.width), parseFloat(k.height), k.transform]) : null); }); return t; }; })()"""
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
    b.js(WATCH)
    b.js(f"{LEDGER}.focus(); {LEDGER}.click()")
    check(wait(b, OPEN, 20), "a click on the ledger plays its move and CloudBank opens over the room")
    time.sleep(1)
    check(b.js("location.pathname.endsWith('/cloudbank.html') && window.__alive === 'kept'"), "its address is the page's, and the document is the room's still (what it held is there)")
    check(b.js("navigation.entries().length") == n0 + 1, "one new history entry")
    check(b.js("document.title.startsWith('CloudBank') && " + FRAME + ".title.startsWith('CloudBank')"), "the title is the page's, and the frame is named by it")
    check(b.js(f"document.querySelectorAll('.room-page iframe').length === 1 && {FRAME}.contentDocument.querySelector('#ledger').getBoundingClientRect().width > 200"), "one frame for the page, with the page drawn in it (and the second, for the pair, hidden from everything)")
    check(b.js("[...document.querySelectorAll('iframe')].filter((f) => !f.closest('.room-page')).every((f) => f.getAttribute('aria-hidden') === 'true' && f.tabIndex === -1)"), "the second frame is out of the tab order and the screen reader's reach")
    # the object morphs into the page's counterpart: the pair's box ends where the counterpart is, as large as it, and the two have the shape the other has (coherent, not stretched)
    fw = b.js("window.__pairs[0]")
    cover = b.js(f"(() => {{ const r = {FRAME}.contentDocument.querySelector('#ledger').getBoundingClientRect(); return [r.width / 2, r.height]; }})()")  # (the cover is half of the book, standing, whatever its leaf is doing)
    check(bool(fw) and abs(fw[-1][0] - cover[0]) < 2 and abs(fw[-1][1] - cover[1]) < 2, f"forward: the pair ends as large as the page's counterpart ({fw and fw[-1][:2]} against {cover})")
    check(bool(fw) and abs(fw[0][0] / fw[0][1] - fw[-1][0] / fw[-1][1]) / (fw[-1][0] / fw[-1][1]) < 0.2, f"forward: and has its shape from the start ({fw and round(fw[0][0] / fw[0][1], 2)} against {fw and round(fw[-1][0] / fw[-1][1], 2)})")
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
    check(wait(b, "document.querySelectorAll('iframe').length === 0", 10), "the book closes first, then the pair goes into the object, and the frames are gone")
    check(b.js("(location.pathname.endsWith('/index.html') || location.pathname === '/') && window.__alive") == "kept", "the room it was")
    check(b.js("ROOMGL.frames.suspended") is False, "the room's frames go on again")
    check(b.js("navigation.entries().length") == n0 + 1 and b.js("navigation.canGoForward"), "it was a step back in the history, with the page ahead of it")
    wait(b, "window.__pairs.length > 1", 10)
    rv = b.js("window.__pairs[1]")
    check(bool(rv) and abs(rv[0][0] / rv[0][1] - rv[-1][0] / rv[-1][1]) / (rv[-1][0] / rv[-1][1]) < 0.5, f"back: the page's counterpart morphs into the object ({rv and [round(x) for x in rv[0][:2]]} to {rv and [round(x) for x in rv[-1][:2]]})")
    check(wait(b, "ROOMGL.moves.arrivedAt > 0", 5), "the object's way back plays")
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

    # Back while the page is still loading (a slow connection): it is given up on, the room is as it was before the click and can be used, and a second Back does not leave it
    up(b, base, "?shell")
    time.sleep(2)
    n0 = b.js("navigation.entries().length")
    b.call("Network.enable")
    b.call("Network.emulateNetworkConditions", offline=False, latency=6000, downloadThroughput=-1, uploadThroughput=-1)
    b.js(f"window.__alive = 'kept'; {LEDGER}.focus(); {LEDGER}.click()")
    wait(b, "location.pathname.endsWith('/cloudbank.html')", 10)
    b.js("history.back()")
    check(wait(b, "!document.querySelector('.room-page') && !document.body.inert && !ROOMSHELL.page", 6) and b.js("window.__alive") == "kept", "Back while the page is still loading gives it up: the room can be used, with no frame left")
    b.call("Network.emulateNetworkConditions", offline=False, latency=0, downloadThroughput=-1, uploadThroughput=-1)
    time.sleep(1)
    check(b.js("location.pathname.endsWith('/index.html') || location.pathname === '/'") and b.js("navigation.entries().length") == n0 + 1, "and it is the room's own entry, the page ahead of it")
    b.js(f"{LEDGER}.focus(); {LEDGER}.click()")
    check(wait(b, OPEN, 20), "the object can be picked up again, and opens its page")
    b.js(f"{FRAME}.contentDocument.querySelector('.crumb').click()")
    wait(b, "!ROOMSHELL.page && !ROOMGL.frames.suspended", 15)
    time.sleep(2)

    # from one page to another: a link in the page swaps it for the other one, in the same document; Back goes to the first, and Back again closes
    up(b, base, "?shell")
    time.sleep(2)
    n0 = b.js("navigation.entries().length")
    b.js("window.__alive = 'kept'")
    b.js(f"{LEDGER}.focus(); {LEDGER}.click()")
    wait(b, OPEN, 20)
    time.sleep(1)
    b.js(f"{FRAME}.contentDocument.querySelector('header.bar a[href$=\"about.html\"]').click()")
    check(wait(b, "ROOMSHELL.page && ROOMSHELL.page.file === 'about.html' && document.querySelectorAll('.room-page iframe').length === 1", 15) and b.js("window.__alive") == "kept", "a link to another page opens it in place of this one, in the same document, one frame")
    check(b.js("navigation.entries().length") == n0 + 2 and b.js("document.title.startsWith('About')"), "a new history entry, and the title is the new page's")
    b.js("history.back()")
    check(wait(b, "ROOMSHELL.page && ROOMSHELL.page.file === 'cloudbank.html' && document.querySelectorAll('.room-page iframe').length === 1", 15), "Back swaps the first page back")
    b.js("history.back()")
    check(wait(b, "!ROOMSHELL.page && !ROOMGL.frames.suspended && !document.body.inert", 15) and b.js("window.__alive") == "kept", "and Back again closes it: the room, with nothing posed, usable")
    b.js(f"{LEDGER}.focus(); {LEDGER}.click()")
    wait(b, OPEN, 20)
    time.sleep(1)
    b.js(f"{FRAME}.contentDocument.querySelector('header.bar a[href$=\"about.html\"]').click()")
    wait(b, "ROOMSHELL.page && ROOMSHELL.page.file === 'about.html'", 15)
    time.sleep(1)
    b.js(f"{FRAME}.contentDocument.querySelector('.crumb').click()")
    check(wait(b, "!ROOMSHELL.page && !ROOMGL.frames.suspended", 15) and b.js("(location.pathname.endsWith('/index.html') || location.pathname === '/') && window.__alive") == "kept", "\"Back to the bench\" from the second page goes to the room itself, however many pages lie between")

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

    # the other pages whose object is a plain one: each opens over the room with its pair, the book (where there is one) closes, and the object comes down
    for href, name, what in (("nutreek.html", "nutreek", "the agenda"), ("social-contacts-sync.html", "scs", "the cards"), ("asf-plugins.html", "asf", "the pager"), ("cupid.html", "cupid", "the envelope"), ("about.html", "photo", "the camera"), ("planora.html", "planora", "the jar"), ("donate.html", "puddle", "the mug"), ("homelab-control.html", "hlc", "the rack")):
        up(b, base, "?shell")
        time.sleep(2)
        own = {"about.html": "camera", "planora.html": "jar", "donate.html": "mug", "homelab-control.html": "rack"}.get(href)  # (the objects with a move of their own: the link layer's element by the object's id)
        link = f"ROOMGL.links.specs.find((s) => s.id === '{own}').el" if own else f"document.querySelector('.room-links a[href$=\"{href}\"]')"
        b.js(WATCH.replace("cloudbank", name))
        n0 = b.js("ROOMGL.scene.children.length")
        b.js(f"{link}.focus(); {link}.click()")
        check(wait(b, OPEN, 20) and b.js(f"location.pathname.endsWith('/{href}')"), f"{what}: its page opens over the room")
        time.sleep(1.5)
        fw = b.js("window.__pairs[0]")
        check(bool(fw), f"{what}: the object morphs into the page's counterpart ({fw and [round(x) for x in fw[0][:2]]} to {fw and [round(x) for x in fw[-1][:2]]}; the shapes differ where the page's counterpart is a sheet or a strip, and the pictures are cropped, not stretched, styles in shell.js)")
        b.js(f"{FRAME}.contentDocument.querySelector('.crumb').click()")
        check(wait(b, "!ROOMSHELL.page && !ROOMGL.frames.suspended", 15), f"{what}: it closes")
        wait(b, "window.__pairs.length > 1", 12)
        rv = b.js("window.__pairs[1]")
        check(bool(rv) or href == "donate.html", f"{what}: its counterpart morphs into the object" + (" (not the mug's: its coffee has no picture to go back into, the page fades and the mug stands up)" if href == "donate.html" else ""))
        if own:  # (a move of its own: the print, the idea, the spill's puddle are put away, the rack's unit is back in it, the camera out)
            check(wait(b, f"ROOMGL.scene.children.length === {n0}", 8), f"{what}: what its move made is put away, the object comes down")
        else:
            check(wait(b, "ROOMGL.moves.arrivedAt > 0", 6), f"{what}: the object comes down")
        time.sleep(1.5)
        check(wait(b, "!document.body.inert && ![...document.body.children].some((c) => c.inert)", 6), f"{what}: and the room is the room's again")

    # ?shell=0 (and the checks' own room-shell = 0) is the real navigation, to a page of its own
    up(b, base, "?shell=0")
    time.sleep(2)
    b.js(f"{LEDGER}.click()")
    ok = wait(b, "location.pathname.endsWith('/cloudbank.html') && document.readyState === 'complete'", 20)
    check(ok and b.js("!window.ROOMGL && !document.querySelector('iframe')"), "with ?shell=0 the click is a real navigation, to a page of its own")

    # reduced motion: the link just opens, and closes
    up(b, base, "?shell", "light", "reduce")
    time.sleep(2)
    b.js(f"{LEDGER}.click()")
    check(wait(b, OPEN, 15) and b.js("ROOMGL.moves.arrivedAt") == 0, "under reduced motion the page opens with no move")
    b.js(f"{FRAME}.contentDocument.querySelector('.crumb').click()")
    check(wait(b, "!ROOMSHELL.page && !ROOMGL.frames.suspended && !document.body.inert", 10), "and closes, the room usable")
    # a reader's room has the shell by default: no switch in the address, none in the storage (what the checks set is taken away again)
    b.call("Page.addScriptToEvaluateOnNewDocument", source="try { localStorage.removeItem('room-shell'); } catch (e) {}")
    up(b, base, "", "light", "no-preference")
    time.sleep(2)
    b.js(f"{LEDGER}.focus(); {LEDGER}.click()")
    check(wait(b, OPEN, 20) and b.js("!!window.ROOMGL"), "by default, with no switch, a click opens the page over the room")
    # without the Navigation API the shell is not made: a click is a real navigation, as ever
    b.call("Page.addScriptToEvaluateOnNewDocument", source="try { delete window.navigation; } catch (e) {}")
    b.nav(base + "/index.html", 0.3)
    check(b.js("!('navigation' in window)"), "(the Navigation API is taken away for the next load)")
    b.nav(base + "/index.html", 0.5)
    wait(b, "!!(window.ROOMGL && window.ROOMGL.ready)", 90)
    time.sleep(2)
    check(b.js("!window.ROOMSHELL"), "without the Navigation API there is no shell")
    b.js(f"{LEDGER}.focus(); {LEDGER}.click()")
    ok = wait(b, "location.pathname.endsWith('/cloudbank.html') && document.readyState === 'complete'", 20)
    check(ok and b.js("!window.ROOMGL && !document.querySelector('iframe')"), "and a click on an object is a real navigation, to a page of its own")
finally:
    b.close()
    import shutil

    shutil.rmtree(PICS, ignore_errors=True)
sys.exit(1 if failures else 0)
