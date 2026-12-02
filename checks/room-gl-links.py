"""The link layer of the scene (#160, ticket 11): every link and control of the CSS room that the scene has is a real element with its name, role and place in
the Tab order (the same as the CSS room's), Tab walks them in that order with the keyboard's focus shown (the object's tag, and its outline in the scene), what is
under the pointer is what is highlighted (the object lifts and its tag shows, and goes when the pointer leaves), and a click does what the CSS room's does: a link goes
to its page, the switch puts the light on and off, the neon name strikes, the radio's knob tunes. Under reduced motion the lift is at once. The look is judged on a
real GPU beside the CSS room (checks/README.md)."""
import sys
import time

from cdp import Browser
from serve import serve

failures = []


def check(ok, what):
    print(("ok    " if ok else "FAIL  ") + what)
    if not ok:
        failures.append(what)


# the elements of the CSS room that the scene has, in the CSS room's Tab order: role (a or button) and accessible name, exactly as the room writes them
EXPECTED = [
    ("A", "Plain version of this site"), ("A", "Projects"), ("A", "About"), ("A", "Donate"), ("A", "GitHub"),
    ("A", "Plain version of this site: the professional home"), ("A", "Archive: projects I no longer maintain"),
    ("B", "Change the neon's colour"), ("A", "Social Contacts Sync, profile photos for Google Contacts"),
    ("B", "Radio"), ("B", "Next station"), ("B", "Projector"), ("B", "Room light"),
    ("A", "About me: take a photo"), ("A", "CloudBank, a personal finance manager. Open the ledger"), ("A", "Planora, a shared activity planner for groups"),
    ("A", "Nutreek, a weekly nutrition planner. Open the agenda"), ("A", "ASF Plugins, plugins for ArchiSteamFarm: ASF-Notifier reports to a Matrix room"),
    ("A", "Buy me a coffee: ways to support my work"), ("A", "Cupid, a management system for matchmaking agencies"),
    ("B", "Write to me: a project, a licence, or just to talk shop"), ("B", "Sound effects"), ("B", "Volume"), ("B", "Old computer's power switch"),
]
READY = "!!(window.ROOMGL && window.ROOMGL.ready && window.ROOMGL.links)"
KEYS = "localStorage.setItem('site:room','1');localStorage.setItem('room-gl','1');sessionStorage.setItem('room-light','on')"


def wait(b, limit=40):
    t = time.time()
    while time.time() - t < limit:
        try:
            if b.js(READY):
                time.sleep(1.5)
                return True
        except RuntimeError:
            pass
        time.sleep(0.3)
    return False


def load(b, base, motion="reduce"):
    b.media(prefers_color_scheme="light", prefers_reduced_motion=motion)
    b.nav(base + "/index.html", 0.5)
    b.js(KEYS)
    b.call("Page.navigate", url=base + "/index.html?room&weather=clear-day&radio=0&toys=none")  # (no toys: they have their own check, room-gl-toys.py)
    return wait(b)


def key(b, k, code, vk):
    for t in ("keyDown", "keyUp"):
        b.call("Input.dispatchKeyEvent", type=t, key=k, code=code, windowsVirtualKeyCode=vk)
    time.sleep(0.15)


def mouse(b, x, y, kind="mouseMoved", button="none"):
    b.call("Input.dispatchMouseEvent", type=kind, x=x, y=y, button=button, clickCount=1 if kind != "mouseMoved" else 0)


def click(b, x, y):
    mouse(b, x, y)
    mouse(b, x, y, "mousePressed", "left")
    mouse(b, x, y, "mouseReleased", "left")
    time.sleep(0.4)


def centre(b, ident):
    x, y, w, h = b.js(f"ROOMGL.links.specs.find((s) => s.id === '{ident}').box")
    return x + w / 2, y + h / 2


base = serve()
b = Browser(1440, 900, headless=False)
try:
    b.size(1440, 900)
    check(load(b, base), "the scene is up with its link layer")
    got = b.js("[...document.querySelectorAll('.room-link')].filter((e) => e.getClientRects().length).map((e) => [e.tagName[0], e.getAttribute('aria-label')])")
    check(got == [list(e) for e in EXPECTED], f"every element is there, a link or a button as in the CSS room, named as it names it, in its order ({len(got)} of {len(EXPECTED)})")
    if got != [list(e) for e in EXPECTED]:
        print("   got:", got)
    check(b.js("document.querySelector('.room-link[aria-label=\"Projects\"]').getAttribute('aria-current')") == "page", "the menu's own page is marked as the current one")
    check(b.js("[...document.querySelectorAll('button.room-link[aria-label=\"Radio\"], button.room-link[aria-label=\"Projector\"], button.room-link[aria-label=\"Room light\"]')].every((e) => e.getAttribute('aria-pressed') !== null)"), "the radio, the projector and the light's switch say whether they are on")
    boxes = b.js("ROOMGL.links.specs.filter((s) => s.id !== 'speaker').map((s) => s.box).filter(Boolean)")  # (the hanging speaker goes up past the top of the frame, as the real ones go up to the ceiling: room-gl-speaker.py)
    check(all(w > 3 and h > 3 for (_, _, w, h) in boxes) and all(0 <= x < 1440 and 0 <= y < 900 for (x, y, _, _) in boxes), "each element lies over its object, inside the window")

    # ---- Tab walks them in that order, each with the keyboard's focus shown
    b.js("document.activeElement && document.activeElement.blur()")
    order, shown = [], []
    for _ in EXPECTED:
        key(b, "Tab", "Tab", 9)
        order.append(b.js("document.activeElement.getAttribute('aria-label')"))
        shown.append(b.js("(() => { const s = ROOMGL.links.specs.find((x) => x.el === document.activeElement); return !!s && s.keyboard && (!s.tagEl || s.tagEl.style.opacity === '1'); })()"))
    check(order == [n for _, n in EXPECTED], "Tab reaches every control, once, in the CSS room's order")
    check(all(shown), "each has the keyboard's focus shown (its tag, when it has one)")
    # an object's tag says what the CSS room's says, and the outline is drawn while the keyboard is on it
    b.js("ROOMGL.links.focus('mug')")
    s = b.js("(() => { const s = ROOMGL.links.specs.find((x) => x.id === 'mug'); return [s.tagEl.textContent, s.tagEl.style.opacity]; })()")
    check(s[0] == "Buy me a coffeeIt keeps the bench open", f"the mug's tag: {s[0]!r}")

    # ---- the pointer: what is under it is what rises, with its tag; and it goes when the pointer leaves
    b.js("document.activeElement.blur()")  # (the keyboard is off the mug)
    x, y = centre(b, "mug")
    base_z = b.js("ROOMGL.links.specs.find((s) => s.id === 'mug').base.z")
    mouse(b, 5, 5)
    mouse(b, x, y)
    time.sleep(0.8)
    st = b.js("(() => { const s = ROOMGL.links.specs.find((x) => x.id === 'mug'); return [s.tagEl.style.opacity, ROOMGL.objects.mug.position.z]; })()")
    check(st[0] == "1" and abs(st[1] - base_z - 18) < 0.5, f"pointing at the mug shows its tag and lifts it 18 px at once, under reduced motion ({st})")
    mouse(b, 5, 5)
    time.sleep(0.8)
    st = b.js("(() => { const s = ROOMGL.links.specs.find((x) => x.id === 'mug'); return [s.tagEl.style.opacity, ROOMGL.objects.mug.position.z]; })()")
    check(st[0] == "0" and abs(st[1] - base_z) < 0.5, f"leaving it takes the tag away and puts it down ({st})")
    mouse(b, 700, 40)  # (the wall, nothing there)
    time.sleep(0.4)
    check(b.js("ROOMGL.links.specs.every((s) => !s.tagEl || s.tagEl.style.opacity === '0')"), "pointing at nothing shows no tag")

    # ---- the clicks
    x, y = centre(b, "switch")
    click(b, x, y)
    check(b.js("ROOMGL.light.on") is False and b.js("document.querySelector('.room-link[aria-label=\"Room light\"]').getAttribute('aria-pressed')") == "false", "a click on the switch puts the light off, and it says so")
    click(b, x, y)
    check(b.js("ROOMGL.light.on") is True, "and on again")
    hue = b.js("ROOMGL.light.hue")
    x, y = centre(b, "neon")
    click(b, x, y)
    check(b.js("ROOMGL.light.hue") != hue, "a click on the neon name changes its colour")
    rot = b.js("ROOMGL.objects.shelf.getObjectByName('knob-tune').rotation.x")
    x, y = centre(b, "radio-tune")
    click(b, x, y)
    check(abs(b.js("ROOMGL.objects.shelf.getObjectByName('knob-tune').rotation.x") - rot) > 0.5, "a click on the tuning knob turns it")
    x, y = centre(b, "pc-power")
    click(b, x, y)
    power_label = "document.querySelector('.room-link[aria-label=\"Old computer\\'s power switch\"]').getAttribute('aria-pressed')"
    check(b.js("ROOMGL.light.sources.screen") is True and b.js(power_label) == "true", "a click on the old computer's power switch turns it on, and it says so")
    # the computer's screen and the speaker are not the switch: a click on the glass leaves it on, and the speaker has a target of its own
    sx, sy = b.js("(() => { const T = ROOMGL.THREE, pc = ROOMGL.objects.pc, q = pc.localToWorld(pc.userData.glass.clone()), p = ROOMGL.project(q.x + 640, 440 - q.y, q.z); return p; })()")
    click(b, sx, sy)
    time.sleep(1.2)
    # (it waits at its prompt: the screen takes you into the console, and does not work the switch; coming back, the computer is still on: room-gl-console.py checks the rest)
    check(b.js("location.pathname.endsWith('terminal.html')"), "a click on the computer's screen, once it waits at its prompt, takes you into its console")
    b.js("history.back()")
    for _ in range(40):
        time.sleep(0.5)
        try:
            if b.js("!!(window.ROOMGL && ROOMGL.ready && !location.pathname.endsWith('terminal.html'))"):
                break
        except RuntimeError:
            pass
    time.sleep(1.0)
    check(b.js("ROOMGL.light.sources.screen") is True, "and it is on still when you are back: the screen did not work its power switch")
    was = b.js("ROOMGL.light.sources.screen")
    # (the speaker hangs high in the corner and its cable runs down from it: its element is tall, so the point to click is the middle of the speaker itself)
    x, y = b.js("(() => { const T = ROOMGL.THREE, c = new T.Box3().setFromObject(ROOMGL.objects.hifi.userData.box).getCenter(new T.Vector3()); return ROOMGL.links.project(c); })()")
    sound = b.js("document.querySelector('.room-link[aria-label=\"Sound effects\"]').getAttribute('aria-pressed')")
    click(b, x, y)
    after = b.js("document.querySelector('.room-link[aria-label=\"Sound effects\"]').getAttribute('aria-pressed')")
    check(after != sound and b.js("ROOMGL.light.sources.screen") == was, f"a click on the speaker turns the site's sound off or on, not the computer ({sound} then {after})")
    click(b, x, y)
    b.js("ROOMGL.links.focus('skip')")
    wd = b.js("document.querySelector('.room-link[aria-label=\"Plain version of this site\"]').getBoundingClientRect().width")
    b.js("document.activeElement.blur()")
    check(wd > 100, f"the skip link shows itself whole while it has the focus ({wd:.0f} px wide)")
    check(b.js("document.querySelectorAll('.room-links nav[aria-label=\"Site\"] a').length") == 4, "the menu's four links are in a navigation landmark, as the CSS room's")
    x, y = centre(b, "mug")
    click(b, x, y)
    time.sleep(1)
    check(b.js("location.pathname").endswith("donate.html"), f"a click on the mug goes to its page ({b.js('location.pathname')})")

    # ---- with motion allowed, the lift is eased (not at once)
    check(load(b, base, "no-preference"), "again with motion allowed")
    x, y = centre(b, "mug")
    base_z = b.js("ROOMGL.links.specs.find((s) => s.id === 'mug').base.z")
    mouse(b, 5, 5)
    mouse(b, x, y)
    time.sleep(0.05)
    early = b.js("ROOMGL.objects.mug.position.z") - base_z
    time.sleep(1)
    late = b.js("ROOMGL.objects.mug.position.z") - base_z
    check(0 <= early < 17 and abs(late - 18) < 0.5, f"it rises in a moment, not at once ({early:.1f} px, then {late:.1f})")
    # the camera's click sets off its flash, and goes to its page after a moment
    x, y = centre(b, "camera")
    click(b, x, y)
    check(b.js("performance.now() - ROOMGL.light.flashAt") < 1500, "a click on the camera sets off its flash")
finally:
    b.close()
sys.exit(1 if failures else 0)
