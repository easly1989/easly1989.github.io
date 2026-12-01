"""The hanging speaker of the scene (#160, #195: gl/hifi.js): a wooden speaker hung in the corner of the back and right walls, in the frame, inside the walls, with the cable that runs down
from it, the site's sound switch in place of the red slash on the old computer's speaker. Pressed (a click or Enter) it cuts the cable (sparks, the sound goes), pressed again it is mended
with tape (the sound is back), and cut again it breaks at the same spot, the tape on the upper end; a press while it is at it is not answered; the cable is where the mute was kept (pc:mute); under
reduced motion it is cut and mended at once, with no sparks, and nothing runs. The look is judged on a real GPU (checks/README.md)."""
import sys
import time

from cdp import Browser
from serve import serve

failures = []


def check(ok, what):
    print(("ok    " if ok else "FAIL  ") + what)
    if not ok:
        failures.append(what)


READY = "!!(window.ROOMGL && window.ROOMGL.ready && window.ROOMGL.hifi && window.CRT)"
CLICK = "ROOMGL.links.specs.find((s) => s.id === 'speaker').el.click()"


def wait(b, expr, limit=60):
    t = time.time()
    while time.time() - t < limit:
        try:
            if b.js(expr):
                return True
        except RuntimeError:
            pass
        time.sleep(0.2)
    return False


def load(b, base, motion, muted):
    b.media(prefers_color_scheme="light", prefers_reduced_motion=motion)
    b.nav(base + "/index.html", 0.5)
    b.js(f"localStorage.setItem('site:room','1');localStorage.setItem('room-gl','1');sessionStorage.setItem('room-light','on');localStorage.setItem('pc:mute','{1 if muted else 0}')")
    b.call("Page.navigate", url=base + "/index.html?room&weather=clear-day&radio=0&toys=none")
    ok = wait(b, READY)
    time.sleep(2)
    return ok


def state(b):
    return b.js("(() => { const h = ROOMGL.hifi, p = h.points(); return { joined: h.joined, taped: h.taped, sparks: h.sparks, muted: CRT.muted(), at: h.cutAt, up: p[h.cutAt], down: p[h.cutAt + 1], pressed: document.querySelector('.room-link[aria-label=\"Sound effects\"]').getAttribute('aria-pressed') }; })()")


def key(b, k, code, vk):
    for t in ("keyDown", "keyUp"):
        b.call("Input.dispatchKeyEvent", type=t, key=k, code=code, windowsVirtualKeyCode=vk)
    time.sleep(0.15)


def mouse(b, kind, x, y, button="none", **extra):
    b.call("Input.dispatchMouseEvent", type=kind, x=x, y=y, button=button, clickCount=1 if kind in ("mousePressed", "mouseReleased") else 0, **extra)


def gap(s):
    return sum((a - c) ** 2 for a, c in zip(s["up"], s["down"])) ** 0.5


base = serve()
b = Browser(1440, 900, headless=False)
try:
    b.size(1440, 900)
    check(load(b, base, "no-preference", False), "the scene is up with the hanging speaker")
    s = state(b)
    check(s["joined"] and not s["taped"] and s["muted"] is False and s["pressed"] == "true", f"the cable is whole and the sound on at the start ({s['joined']}, {s['pressed']})")
    check(b.js("!ROOMGL.objects.pc.getObjectByName('speaker') && !!ROOMGL.objects.pc.getObjectByName('grille')"), "the old computer's speaker is a grille: no button, no slash")
    box = b.js("(() => { const T = ROOMGL.THREE, bx = new T.Box3().setFromObject(ROOMGL.objects.hifi.userData.box); return [bx.min.x, bx.min.y, bx.min.z, bx.max.x, bx.max.y, bx.max.z]; })()")
    check(box[3] <= 711 and box[4] <= 641 and box[5] > 150, f"it hangs in the corner and inside the walls (to x {round(box[3])}, y {round(box[4])}, up to z {round(box[5])})")
    r = b.js("(() => { const r = document.querySelector('.room-link[aria-label=\"Sound effects\"]').getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; })()")
    check(r[0] >= 0 and r[2] <= 1440 and r[3] > 40 and -300 < r[1] < 40, f"it is high in the corner, the frame cutting its top as if it went up to the ceiling ({[round(v) for v in r]})")
    pts = b.js("ROOMGL.hifi.points()")
    check(all(p[0] <= 712 and p[1] <= 642 for p in pts), "no bead of the cable is in a wall")
    mid = b.js("(() => { const T = ROOMGL.THREE, c = new T.Box3().setFromObject(ROOMGL.objects.hifi.userData.box).getCenter(new T.Vector3()); return ROOMGL.links.project(c); })()")
    check(mid[1] > 0 and b.js("ROOMGL.links.pickAt(%d, %d)" % (mid[0], mid[1])) == "speaker", "the speaker is what is under the pointer over it")

    # ---- cut
    b.js("window.__gl = 0; addEventListener('gl-sound', () => window.__gl++)")
    b.js(CLICK)
    time.sleep(0.25)
    s = state(b)
    check(not s["joined"] and s["sparks"], "pressed, the cable is cut at once, with sparks")
    TAG = "ROOMGL.links.specs.find((s) => s.id === 'speaker').tagEl.style.opacity"
    b.js("ROOMGL.links.setHover('speaker')")
    check(b.js(TAG) == "1", "and its tag stays up while it is at it")
    tr = b.js("(() => { const t = ROOMGL.links.specs.find((s) => s.id === 'speaker'); const r = t.tagEl.getBoundingClientRect(), e = t.el.getBoundingClientRect(); return [r.left, e.right]; })()")
    check(tr[0] >= tr[1], f"it stands to the right of the speaker, clear of its cable ({round(tr[0])} from {round(tr[1])})")
    b.js(CLICK)
    check(b.js("window.__gl") == 1 and not state(b)["joined"], "a press while it is at it is not answered: one cut, not two")
    check(state(b)["pressed"] == "false", "and the button already says what the sound will be")
    time.sleep(0.6)
    s = state(b)
    check(s["muted"] is True and s["pressed"] == "false", "and the sound is gone once the crackle is over")
    b.js("ROOMGL.links.setHover(null)")
    time.sleep(2.5)
    s = state(b)
    check(gap(s) > 15, f"the two ends have come apart ({round(gap(s))} px)")
    check(s["up"][2] < 235 and s["down"][2] < s["up"][2] - 5, "the upper part hangs from the speaker and the lower one has fallen")
    check(wait(b, "ROOMGL.physics.state().running === false", 25), "and it settles: nothing keeps running")

    # ---- mended with tape
    time.sleep(0.5)
    b.js(CLICK)
    time.sleep(0.4)
    check(b.js("ROOMGL.hifi.taped") is True and not state(b)["joined"], "pressed again, the tape is put on while the lower end is drawn up")
    wait(b, "ROOMGL.hifi.joined && CRT.muted() === false", 10)
    time.sleep(0.6)
    s = state(b)
    check(s["joined"] and s["muted"] is False and s["pressed"] == "true", "then the cable is whole and the sound is back")
    check(gap(s) < 14, f"the ends are one bead apart ({round(gap(s))} px)")
    check(b.js("ROOMGL.hifi.tape.visible") is True and b.js("ROOMGL.hifi.tape.children.length") >= 6, "with a patch of tape, turn over turn and a loose end, over the break")

    # ---- cut again, at the same spot
    time.sleep(1)
    b.js(CLICK)
    wait(b, "!ROOMGL.hifi.joined", 5)
    time.sleep(2.5)
    s2 = state(b)
    check(not s2["joined"] and s2["at"] == s["at"] and s2["taped"], "cut again it breaks at the same bead, the tape still on")
    tp = b.js("ROOMGL.hifi.tape.position.toArray()")
    check(sum((a - c) ** 2 for a, c in zip(tp, s2["up"])) ** 0.5 < 14, "the tape is round the end of the upper part")

    # ---- the key
    time.sleep(1.5)
    b.js("document.querySelector('.room-link[aria-label=\"Sound effects\"]').focus()")
    for t in ("keyDown", "keyUp"):
        b.call("Input.dispatchKeyEvent", type=t, key="Enter", code="Enter", windowsVirtualKeyCode=13, text="\r" if t == "keyDown" else "")
    time.sleep(2.8)
    check(state(b)["joined"], "Enter on its button mends the cable, as a click does")

    # ---- the volume wheel: a slider by the speaker, dragged, scrolled, moved with the keys, kept in this browser; its tooltip says how to use it and where it stands
    vol = "document.querySelector('.room-link[aria-label=\"Volume\"]')"
    check(b.js(vol + ".getAttribute('role')") == "slider" and b.js(vol + ".getAttribute('aria-valuenow')") == "60", "the volume is a slider in the Tab order, at the 60 % the site has always played at")
    tip = b.js("ROOMGL.links.specs.find((s) => s.id === 'volume').tagEl.textContent")
    check("Drag" in tip and "60 %" in tip, f"its tooltip says how to use it and where it stands ({tip!r})")
    wx, wy = b.js("(() => { const T = ROOMGL.THREE, p = ROOMGL.objects.volume.getWorldPosition(new T.Vector3()); p.y -= 8; return ROOMGL.links.project(p); })()")
    check(b.js("ROOMGL.links.pickAt(%d, %d)" % (wx, wy)) == "volume", "the wheel is what is under the pointer over it")
    turn0 = b.js("ROOMGL.objects.volume.userData.spin.rotation.x")
    mouse(b, "mouseMoved", wx, wy)
    mouse(b, "mousePressed", wx, wy, "left")
    for k in range(1, 7):
        mouse(b, "mouseMoved", wx, wy - 10 * k, "left")
        time.sleep(0.03)
    check(b.js("ROOMGL.links.specs.find((s) => s.id === 'volume').tagEl.style.opacity") == "1", "while it is dragged the tooltip stays")
    mouse(b, "mouseReleased", wx, wy - 60, "left")
    time.sleep(0.2)
    now = int(b.js(vol + ".getAttribute('aria-valuenow')"))
    check(82 <= now <= 86 and abs(b.js("CRT.volume()") * 100 - now) < 1 and abs(float(b.js("localStorage.getItem('pc:volume')")) * 100 - now) < 1, f"dragged up 60 px it is louder, and kept ({now} %)")
    check(b.js("ROOMGL.objects.volume.userData.spin.rotation.x") < turn0 - 2, "and the wheel has turned")
    mouse(b, "mouseMoved", wx, wy)
    mouse(b, "mousePressed", wx, wy, "left")
    for k in range(1, 11):
        mouse(b, "mouseMoved", wx, wy + 10 * k, "left")
        time.sleep(0.03)
    mouse(b, "mouseReleased", wx, wy + 100, "left")
    time.sleep(0.2)
    now = int(b.js(vol + ".getAttribute('aria-valuenow')"))
    check(42 <= now <= 46, f"dragged down 100 px it is quieter ({now} %)")
    mouse(b, "mouseMoved", wx, wy)
    mouse(b, "mouseWheel", wx, wy, deltaX=0, deltaY=-120)
    time.sleep(0.2)
    check(int(b.js(vol + ".getAttribute('aria-valuenow')")) == now + 3, "scrolled over, it goes up by 3")
    b.js(vol + ".focus()")
    key(b, "ArrowDown", "ArrowDown", 40)
    check(int(b.js(vol + ".getAttribute('aria-valuenow')")) == now - 2, "the arrow key moves it by 5")
    key(b, "End", "End", 35)
    check(int(b.js(vol + ".getAttribute('aria-valuenow')")) == 100 and b.js("CRT.volume()") == 1, "End is full")
    key(b, "Home", "Home", 36)
    check(int(b.js(vol + ".getAttribute('aria-valuenow')")) == 0, "Home is silence")
    b.js("ROOMGL.volume.set(0.37)")
    # ---- the cones follow the bass of what is heard, to the beat, and are still when it stops; the box does not move
    b.js("window.__rest = ROOMGL.speaker.box.position.clone()")
    b.js("ROOMGL.speaker.setLevel(0.95)")
    dev = b.js("new Promise((r) => { let m = 0; const t0 = performance.now(), f = () => { const p = ROOMGL.speaker.box.position, q = window.__rest; m = Math.max(m, Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z)); performance.now() - t0 < 700 ? requestAnimationFrame(f) : r(m); }; f(); })")
    pump = b.js("Math.max(...ROOMGL.speaker.drivers.map((d) => Math.abs(d.g.position.y - d.y0)))")
    check(pump > 0.3, f"a heavy sound pumps the cones ({pump:.2f} px)")
    check(dev == 0, f"and the box itself does not move ({dev:.2f} px)")
    b.js("ROOMGL.speaker.setLevel(0)")
    time.sleep(1.6)
    check(b.js("ROOMGL.speaker.drivers.every((d) => Math.abs(d.g.position.y - d.y0) < 0.01)"), "and they are still when it stops")
    b.js("ROOMGL.speaker.setLevel(null)")

    # ---- the cable is cut where the sound was kept off
    check(load(b, base, "no-preference", True), "the scene is up with the sound kept off")
    check(b.js(vol + ".getAttribute('aria-valuenow')") == "37" and abs(b.js("ROOMGL.objects.volume.userData.spin.rotation.x") + 0.37 * 4 * 3.14159265) < 0.05, "the volume was kept for the next visit (37 %), the wheel at its place")
    s = state(b)
    check(not s["joined"] and s["pressed"] == "false" and s["muted"] is True and gap(s) > 15 and s["taped"], f"the cable is cut from the start, with the tape it was mended with in this visit on its upper end ({round(gap(s))} px)")

    # ---- reduced motion: cut and mended at once, nothing moves
    check(load(b, base, "reduce", False), "the scene is up under reduced motion")
    b.js(CLICK)
    time.sleep(0.15)
    s = state(b)
    check(not s["joined"] and not s["sparks"] and s["muted"] is True and gap(s) > 15, "cut at once, with no sparks")
    check(wait(b, "ROOMGL.physics.state().running === false", 10), "and nothing runs")
    b.js(CLICK)
    time.sleep(0.15)
    s = state(b)
    check(s["joined"] and s["taped"] and s["muted"] is False and gap(s) < 14, "mended at once")
    b.js("ROOMGL.speaker.setLevel(0.95)")
    time.sleep(0.5)
    check(b.js("ROOMGL.speaker.drivers.every((d) => d.g.position.y === d.y0)"), "and under reduced motion the cones are still, whatever is heard")
finally:
    b.close()

print("\nfinished" if not failures else f"\n{len(failures)} failed")
sys.exit(1 if failures else 0)
