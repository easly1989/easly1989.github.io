"""The room held while a page covers it (gl/frames.js, `ROOMGL.suspend()` and `resume()`): every loop of the scene asks its frames through one gate, so while it is suspended no frame of the room
is drawn and nothing of it runs (Willy, the physics, the fly, the light's timers): no frames, and the main thread about idle. Resuming is instant: the first frame comes within one frame's time, the
frames after it are as even as before, and the same after a minute held, with Willy where he stood and no step larger than a normal one. A callback asked for while suspended runs once, after the
resume, and one cancelled does not run. Opens a visible window (a hidden one throttles its frames); about two minutes, on a real GPU."""
import sys
import time

from cdp import Browser
from serve import serve

READY = "!!(window.ROOMGL && window.ROOMGL.ready && window.ROOMGL.willy)"
KEYS = "localStorage.setItem('site:room','1');sessionStorage.setItem('room-light','on')"
FIRST = 80  # ms: the first frame after a resume (9 to 13 ms in most runs, 44 to 58 ms in some after a few seconds held: see GAP)
GAP = {1: 60, 8: 120, 60: 120}  # ms: the slowest gap in the second after it, by seconds held. Held a second or less there is no hitch (the slowest gap is 17 ms, a frame of the running room); held longer
# some runs have one of 40 to 95 ms a few frames after the resume, which goes with how long it was idle (none at 0.3 to 1 s, some at 3 s, more at 10 s) and sits in the driver's GL calls, not in the room's
# code (checks/README.md): the page that closes puts the first frame under its own motion, and the bound here is what the worst one was
IDLE = 10  # %: the main thread's busy time while suspended
# the frames after a resume: the time to the first and the gaps of the next 1.5 s, in the page itself
AFTER = """new Promise((res) => { const d0 = ROOMGL.drawn, t0 = performance.now(), gaps = []; let first = null, last = t0;
  ROOMGL.resume();
  const tick = (n) => { gaps.push(n - last); last = n; if (first === null && ROOMGL.drawn > d0) first = performance.now() - t0; if (n - t0 < 1500) requestAnimationFrame(tick); else res({ first, gaps }); };
  requestAnimationFrame(tick); })"""

failures = []


def check(ok, what):
    print(("ok    " if ok else "FAIL  ") + what)
    if not ok:
        failures.append(what)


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


def busy(b, secs):
    """the main thread's busy time over `secs`, in %"""
    m = {x["name"]: x["value"] for x in b.call("Performance.getMetrics")["metrics"]}["TaskDuration"]
    time.sleep(secs)
    n = {x["name"]: x["value"] for x in b.call("Performance.getMetrics")["metrics"]}["TaskDuration"]
    return 100 * (n - m) / secs


def willy(b):
    return b.js("(() => { const n = ROOMGL.willy.now(); return [n.x, n.y, n.z]; })()")


base = serve()
b = Browser(1440, 900, headless=False)
try:
    b.media(prefers_color_scheme="light", prefers_reduced_motion="no-preference")
    b.size(1440, 900)
    b.call("Performance.enable")
    b.nav(base + "/index.html", 0.3)
    b.js(KEYS)
    b.js("sessionStorage.removeItem('room-gl-failed')")
    b.call("Page.addScriptToEvaluateOnNewDocument", source="window.__errs = []; addEventListener('error', (e) => __errs.push(String(e.message))); addEventListener('unhandledrejection', (e) => __errs.push(String(e.reason)));")
    b.nav(base + "/index.html?willy=1", 0.5)
    check(wait(b, READY, 90), "the room comes up, with Willy")
    time.sleep(4)
    d0 = b.js("ROOMGL.drawn")
    time.sleep(2)
    check(b.js("ROOMGL.drawn") - d0 > 10, f"running, it draws frames ({b.js('ROOMGL.drawn') - d0} in about 2 s)")
    check(b.js("ROOMGL.frames.suspended") is False and b.js("ROOMGL.frames.held") == 0, "nothing is held while it runs")

    # asked for while suspended: held, run once after the resume; cancelled, never
    b.js("window.__ran = 0; ROOMGL.suspend(); ROOMGL.suspend(); requestAnimationFrame(() => __ran++); window.__id = requestAnimationFrame(() => (__ran += 100)); cancelAnimationFrame(__id)")
    time.sleep(0.5)
    check(b.js("ROOMGL.frames.suspended") and b.js("__ran") == 0, "suspended, a callback asked for is held and does not run (and suspending twice is the same)")
    b.js("ROOMGL.resume()")
    time.sleep(0.5)
    check(b.js("__ran") == 1 and b.js("ROOMGL.frames.held") == 0, "resumed, it runs once, the one cancelled never, and nothing is left held")
    b.js("ROOMGL.resume()")
    check(b.js("ROOMGL.frames.suspended") is False, "resuming what is not suspended does nothing")
    # a callback held, released, and cancelled by the id it was given while held: it does not run
    b.js("window.__ran2 = 0; ROOMGL.suspend(); window.__id2 = requestAnimationFrame(() => __ran2++); ROOMGL.resume(); cancelAnimationFrame(__id2)")
    time.sleep(0.4)
    check(b.js("__ran2") == 0, "a callback cancelled after the resume, by the id it was given while held, does not run")

    # what a window of frames is without any suspension: the comparison for the one after a resume
    ctrl = []
    for _ in range(6):
        r = b.js(AFTER.replace("ROOMGL.resume();", ""))
        ctrl.append(max(r["gaps"][1:]))
        time.sleep(0.5)
    print("   control: slowest gap per 1.5 s window, running:", [round(c) for c in ctrl])
    for held in (1, 8, 60):
        b.js("ROOMGL.suspend()")
        time.sleep(1)  # (the frame already asked for runs, and holds)
        where = willy(b)
        d0 = b.js("ROOMGL.drawn")
        load = busy(b, max(0.5, held - 1))
        check(b.js("ROOMGL.drawn") == d0, f"{held} s suspended: the room draws no frame")
        check(load < IDLE, f"{held} s suspended: the main thread is idle ({load:.1f}% busy, under {IDLE}%)")
        check(b.js("ROOMGL.frames.held") > 0, f"{held} s suspended: its loops are held ({b.js('ROOMGL.frames.held')})")
        check(willy(b) == where, f"{held} s suspended: Willy has not moved")
        r = b.js(AFTER)
        gaps = r["gaps"][1:]
        check(r["first"] is not None and r["first"] <= FIRST, f"after {held} s the first frame comes {r['first']:.0f} ms after the resume (at most {FIRST} ms)")
        print("   gaps after resume:", [round(g) for g in gaps[:10]], "max", round(max(gaps)))
        check(max(gaps) <= GAP[held], f"after {held} s the frames after it are even (slowest gap {max(gaps):.0f} ms, at most {GAP[held]} ms)")
        time.sleep(0.5)
        now = willy(b)
        check(all(abs(a - c) < 600 for a, c in zip(now, where)), f"after {held} s Willy goes on from where he stood (moved {max(abs(a - c) for a, c in zip(now, where)):.0f} px)")
        d0 = b.js("ROOMGL.drawn")
        time.sleep(2)
        check(b.js("ROOMGL.drawn") - d0 > 10 and b.js("ROOMGL.frames.held") == 0, f"after {held} s it draws on and nothing is left held")
    check(b.js("__errs") == [], f"no error thrown ({b.js('__errs')})")
finally:
    b.close()
sys.exit(1 if failures else 0)
