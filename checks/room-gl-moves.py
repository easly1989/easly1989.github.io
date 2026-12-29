"""The opening moves of the scene (#160, ticket 12): picking the ledger (or the agenda, the cards, the pager, the envelope) lifts it, turns it to face the reader and brings the
camera in on it, then goes to its page within the former CSS room's 1.7 s, the body inert from the click and a second click ignored; coming back, the room starts with the object raised
and the camera in, and puts it down; the back/forward cache brings the room back as it was left (not inert, object down, camera out); under reduced motion the link just opens, with
no move and nothing inert; a click with a modifier key opens its page in a new tab and moves nothing. The look and the morph into the page are judged on a real GPU
(checks/README.md); headless Chrome skips view transitions at random."""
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
KEYS = "localStorage.setItem('site:room','1');sessionStorage.setItem('room-light','on')"
OBJECTS = [("ledger", "CloudBank", "/cloudbank.html"), ("agenda", "Nutreek", "/nutreek.html"), ("cards", "Social Contacts Sync", "/social-contacts-sync.html"),
           ("pager", "ASF Plugins", "/asf-plugins.html"), ("post", "Cupid", "/cupid.html")]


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


def load(b, base, motion):
    b.media(prefers_color_scheme="light", prefers_reduced_motion=motion)
    b.nav(base + "/index.html", 0.5)
    b.js(KEYS)
    b.call("Page.navigate", url=base + "/index.html?room&weather=clear-day&radio=0&toys=none")
    ok = wait(b, READY)
    time.sleep(2)
    return ok


def link(b, name):
    return f"document.querySelector('.room-link[aria-label^=\"{name}\"]')"


base = serve()
b = Browser(1440, 900, headless=False)
try:
    b.size(1440, 900)
    check(load(b, base, "no-preference"), "the scene is up with its moves")
    # ---- out and back, for each object with a move
    for obj, name, page in OBJECTS:
        p0 = b.js(f"ROOMGL.objects.{obj}.position.toArray()")
        away = lambda: b.js(f"Math.hypot(...ROOMGL.objects.{obj}.position.toArray().map((v, i) => v - {p0}[i]))")  # (how far it is from where it rests: up for the desk's, out for the cards on the wall)
        b.js(f"{link(b, name)}.click()")
        time.sleep(0.45)
        mid = [away(), b.js("document.body.inert")]
        b.js(f"{link(b, name)}.click()")  # (a second click mid-move)
        t0 = time.time()
        while time.time() - t0 < 4 and b.js("location.pathname") != page:
            time.sleep(0.05)
        took = time.time() - t0 + 0.45
        check(b.js("location.pathname") == page and took <= 1.7 + 0.6, f"{name}: it goes to its page ({took:.2f} s after the click)")
        check(mid[0] > 40 and mid[1] is True, f"{name}: half way it is raised and the room is inert ({mid[0]:.0f} px off)")
        time.sleep(1.5)
        b.js("document.querySelector('a.crumb') ? document.querySelector('a.crumb').click() : history.back()")
        t0 = time.time()
        while time.time() - t0 < 8:
            try:
                if b.js("location.pathname") == '/index.html' and b.js(READY):
                    break
            except RuntimeError:
                pass
            time.sleep(0.05)
        arrived = b.js("ROOMGL.moves.arrivedAt") > 0
        early = None
        t1 = time.time()
        while arrived and time.time() - t1 < 1.5 and not (early or 0) > 40:  # (the room is back at once, kept; the object is raised as the way back starts)
            early = away()
            time.sleep(0.03)
        time.sleep(2)
        late = away()
        check(arrived and early is not None and early > 40 and late < 1, f"{name}: back, the room starts with it raised and it goes down ({'' if early is None else round(early)} px off, then {late:.1f})")
    # ---- the moves that make their own objects or spill: they go to their page within the former CSS room's 1.7 s (the camera's flash and print, the jar's idea, the mug's coffee), and the bin's papers bounce first
    for name, page, limit in [("About me: take a photo", "/about.html", 2.3), ("Planora", "/planora.html", 2.3), ("Buy me a coffee", "/donate.html", 2.3), ("Homelab Control", "/homelab-control.html", 2.3), ("Archive", "/archive.html", 1.8)]:
        b.js(f"{link(b, name)}.click()")
        t0 = time.time()
        while time.time() - t0 < 5 and b.js("location.pathname") != page:
            time.sleep(0.05)
        took = time.time() - t0
        check(b.js("location.pathname") == page and took <= limit, f"{name}: it goes to its page ({took:.2f} s after the click)")
        time.sleep(1.5)
        b.js("document.querySelector('a.crumb') ? document.querySelector('a.crumb').click() : history.back()")
        wait(b, "location.pathname === '/index.html' && !!(window.ROOMGL && ROOMGL.moves)", 10)
        time.sleep(2)
        check(not b.js("document.body.inert") and not b.js("document.querySelector('.coffee-cover')"), f"{name}: back, the room is as it was (not inert, no coffee over it)")
    # ---- the rack's unit: out of the rack while its move is posed, back in its place (nothing left in the scene) once it is undone, or the room restored
    UNIT = "(() => { const u = ROOMGL.objects.rack.getObjectByName('rack-unit'); return [u ? u.position.toArray() : null, ROOMGL.scene.children.length]; })()"
    home = b.js(UNIT)
    for put_back in ("ROOMGL.moves.undo('rack')", "ROOMGL.moves.restore()"):
        b.js("void ROOMGL.moves.play('rack'); 0")
        time.sleep(1.6)
        out = b.js(UNIT)
        b.js(f"void {put_back}; 0")
        time.sleep(1.2)
        now = b.js(UNIT)
        check(home[0] is not None and out[0] is None and out[1] == home[1] + 1 and now == home, f"the rack's unit comes out of it and is back after {put_back} ({home} -> {out} -> {now})")
    # ---- the back/forward cache: as it was left
    before = b.js("[ROOMGL.objects.ledger.position.z, ROOMGL.camera.left]")
    b.js("window.__cached = 1")  # (a mark a fresh document would not have)
    b.js(f"{link(b, 'CloudBank')}.click()")
    wait(b, "location.pathname === '/cloudbank.html'", 6)
    time.sleep(1.5)
    b.js("history.back()")
    time.sleep(2.5)
    st = b.js("[document.body.inert, ROOMGL.objects.ledger.position.z, ROOMGL.camera.left, window.__cached === 1]")
    check(b.js("location.pathname") == "/index.html" and st[3] is True, "back by the history, it is the room from the cache, not a new one")
    check(st[0] is False and abs(st[1] - before[0]) < 1 and abs(st[2] - before[1]) < 1, f"and it is as it was left: not inert, the ledger down, the camera out ({st})")
    # ---- a click with a modifier key opens a new tab and moves nothing: the link layer's own rule (gl/links.js) and the move's both ask
    z0 = b.js("ROOMGL.objects.ledger.position.z")
    b.js("window.__tabs = []; window.open = (u) => __tabs.push(u);")
    x, y = b.js("(() => { const s = ROOMGL.links.specs.find((s) => s.id === 'ledger'); return [s.box[0] + s.box[2] / 2, s.box[1] + s.box[3] / 2]; })()")
    b.call("Input.dispatchMouseEvent", type="mouseMoved", x=x, y=y)
    b.call("Input.dispatchMouseEvent", type="mousePressed", x=x, y=y, button="left", clickCount=1, modifiers=2)
    b.call("Input.dispatchMouseEvent", type="mouseReleased", x=x, y=y, button="left", clickCount=1, modifiers=2)
    time.sleep(0.8)
    got = [b.js("location.pathname"), b.js("document.body.inert"), b.js("__tabs"), b.js(f"ROOMGL.links.pickAt({x}, {y})"), [x, y]]
    check(got[0] == "/index.html" and not got[1] and len(got[2]) == 1, f"a click with a modifier key opens a new tab and the room does not move ({got})")
    # ---- the tie comes undone and falls, and the room from the cache has it back; the bin's second click does not stack
    b.js("void ROOMGL.moves.untieTie(); void ROOMGL.moves.untieTie(); void ROOMGL.moves.bounceBin(); void ROOMGL.moves.bounceBin(); 0")
    time.sleep(2.2)
    tie = b.js("(() => { const t = ROOMGL.objects.tie; return [t.position.z, t.getObjectByName('knot').scale.z, ROOMGL.links.specs.find((s) => s.id === 'tie').base.z]; })()")
    check(tie[0] < tie[2] - 100 and tie[1] > 2, f"the tie is untied (its knot run out, not gone) and on the floor ({tie})")
    b.js("void ROOMGL.moves.restore(); 0")
    time.sleep(0.3)
    tie = b.js("(() => { const t = ROOMGL.objects.tie; return [t.position.z, t.getObjectByName('knot').scale.z, ROOMGL.links.specs.find((s) => s.id === 'tie').base.z]; })()")
    check(abs(tie[0] - tie[2]) < 1 and tie[1] == 1, f"and the room from the cache has it back on the chair ({tie})")
    # ---- the cards' tape is left on the wall while they are away, and is back as it was (not a strip more, not moved, even after the cards were hovered first)
    TAPE = "(() => { const g = ROOMGL.objects.cards.children[0]; return g.children.filter((c) => c.name === 'tape').map((c) => c.position.toArray().map((v) => Math.round(v * 10) / 10)); })()"
    tape0 = b.js(TAPE)
    sx, sy = b.js("(() => { const s = ROOMGL.links.specs.find((s) => s.id === 'cards'); return [s.box[0] + s.box[2] / 2, s.box[1] + s.box[3] / 2]; })()")
    b.call("Input.dispatchMouseEvent", type="mouseMoved", x=sx, y=sy)  # (a real pointer lifts them before the click)
    time.sleep(0.4)
    for _ in range(2):
        b.js("void ROOMGL.moves.play('cards'); 0")
        time.sleep(1.0)
        away = b.js("ROOMGL.objects.cards.children[0].children.filter((c) => c.name === 'tape').length")
        b.js("void ROOMGL.moves.undo('cards'); 0")
        time.sleep(1.2)
    check(away == 0 and b.js(TAPE) == tape0 and len(tape0) == 2, f"the cards' tape stays on the wall while they are away, and is back where it was after two moves ({tape0} -> {b.js(TAPE)})")
    # ---- a tie or a bin run that was left going when the page went to the cache stops when the room comes back
    b.js("void ROOMGL.moves.untieTie(); void ROOMGL.moves.bounceBin(); 0")
    time.sleep(0.3)
    b.js("void ROOMGL.moves.restore(); 0")
    time.sleep(1.5)
    tie = b.js("(() => { const t = ROOMGL.objects.tie; return [t.position.z, ROOMGL.links.specs.find((s) => s.id === 'tie').base.z]; })()")
    check(abs(tie[0] - tie[1]) < 1, f"a fall left running when the page was cached does not go on once the room is back ({tie})")
    # ---- the note on the computer peels off and the sheet opens; closing the sheet puts the note back and the camera out
    cam0 = b.js("ROOMGL.camera.left")
    b.js("document.querySelector('.room-link[aria-label^=\"Write to me\"]').click()")
    t0 = time.time()
    while time.time() - t0 < 4 and not b.js("document.querySelector('.sheet-dialog').open"):
        time.sleep(0.05)
    took = time.time() - t0
    mid = b.js("[document.body.inert, ROOMGL.camera.left, !!ROOMGL.objects.pc.getObjectByName('note')]")
    check(took < 2.0 and mid[0] is False and mid[1] != cam0 and mid[2] is False, f"the note peels off and the sheet opens on it ({took:.2f} s), the room not inert, the note off the computer ({mid})")
    b.js("document.querySelector('.sheet-dialog').close()")
    time.sleep(1.4)
    back = b.js("[document.body.inert, ROOMGL.camera.left, ROOMGL.objects.pc.getObjectByName('note').quaternion.length(), ROOMGL.objects.pc.getObjectByName('note').position.length()]")
    check(back[0] is False and abs(back[1] - cam0) < 0.01 and back[3] == 0, f"closing the sheet puts the note back on the computer and the camera out ({back})")
    # ---- Donate's gold: it comes gradually, and goes gradually (the strike after is the neon's own)
    b.js("ROOMGL.light.hoverDonate(true)")
    time.sleep(0.25)
    mid = b.js("ROOMGL.light.gold")
    time.sleep(0.9)
    full = b.js("ROOMGL.light.gold")
    b.js("ROOMGL.light.hoverDonate(false)")
    time.sleep(0.25)
    back = b.js("ROOMGL.light.gold")
    time.sleep(1.0)
    check(0.05 < mid < 0.95 and full > 0.99 and 0.05 < back < 0.95 and b.js("ROOMGL.light.gold") < 0.01, f"Donate turns gold and back gradually ({mid:.2f}, {full:.2f}, {back:.2f})")
    # ---- reduced motion: the link just opens
    check(load(b, base, "reduce"), "again under reduced motion")
    b.js("sessionStorage.removeItem('room:from')")  # (left by the trips above)
    b.js("document.querySelector('.room-link[aria-label^=\"Write to me\"]').click()")
    time.sleep(0.2)
    check(b.js("document.querySelector('.sheet-dialog').open") and not b.js("document.body.inert") and b.js("!!ROOMGL.objects.pc.getObjectByName('note')") and b.js("!!document.querySelector('.sheet-dialog .btn .pencil') && !!document.querySelector('.sheet-dialog .close .pencil')"), "under reduced motion the note's sheet just opens, the note stays on the computer, the buttons have their pencil")
    b.js("document.querySelector('.sheet-dialog').close()")
    b.js(f"{link(b, 'CloudBank')}.click()")
    time.sleep(0.15)
    check(not b.js("document.body.inert") and b.js("sessionStorage.getItem('room:from')") is None, "under reduced motion there is no move and nothing is inert")
    wait(b, "location.pathname === '/cloudbank.html'", 6)
    check(b.js("location.pathname") == "/cloudbank.html", "and the page opens")
finally:
    b.close()
sys.exit(1 if failures else 0)
