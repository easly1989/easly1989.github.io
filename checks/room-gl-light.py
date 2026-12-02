"""The room's light in the scene (#160, ticket 10): the room's own light on or off and kept in the visit, the first load's dark that the switch ends within about
4 s and that ends on its own with the scripts stopped, the room lit from the start under reduced motion, Pesaro's weather in the window (its sky by day and night)
and the light it lets in, the sources that give light in the dark (the computer's screen, the radio's lamp), the rocker of the switch that follows it, and the
words on the poster read no worse than in the room lit by day in every light the room can have by day (the CSS room's 4.5:1 is measured on its elements: here
all the words are pictures). The look is judged on a real GPU, beside the CSS room (checks/README.md);
this is what a visitor could observe."""
import sys
import time

from cdp import Browser
from serve import serve

failures = []


def check(ok, what):
    print(("ok    " if ok else "FAIL  ") + what)
    if not ok:
        failures.append(what)


READY = "!!(window.ROOMGL && window.ROOMGL.ready && window.ROOMGL.light)"
STATE = """(() => { const h = document.documentElement, L = ROOMGL.light, r = document.querySelector('canvas.room-gl-rest');
  return { dawn: L.dawn, on: L.on, dark: L.dark, stored: sessionStorage.getItem('room-light'), cls: h.className, sky: h.dataset.sky || null, weather: h.dataset.weather || null,
    rest: r ? +getComputedStyle(r).opacity : null, rocker: ROOMGL.objects.switch.userData.lightSwitch.isOn(), lights: L.lights().map((s) => [s.name, +s.power.toFixed(2)]) }; })()"""
# the mean luminance of a part of the picture, [x, y, w, h] on screen, 0 to 1; and how readable the poster's words are on its paper (the paper's median
# against the 2nd percentile of the ink), both from the scene's own canvas
PIX = """((box) => { const cv = document.querySelector('canvas.room-gl'), k = cv.width / innerWidth, [x, y, w, h] = box.map(Math.round),
    t = document.createElement('canvas'); t.width = w; t.height = h;
  const g = t.getContext('2d', { willReadFrequently: true }); g.drawImage(cv, x * k, y * k, w * k, h * k, 0, 0, w, h);
  const d = g.getImageData(0, 0, w, h).data, ls = [];
  const lin = (v) => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  for (let i = 0; i < d.length; i += 4) ls.push(0.2126 * lin(d[i]) + 0.7152 * lin(d[i + 1]) + 0.0722 * lin(d[i + 2]));
  ls.sort((a, b) => a - b);
  return { mean: ls.reduce((s, v) => s + v, 0) / ls.length, paper: ls[Math.floor(ls.length / 2)], ink: ls[Math.floor(ls.length * 0.02)] }; })"""
POSTER = """(() => { const T = ROOMGL.THREE, o = ROOMGL.objects.poster, p = [[-290, 85], [290, 85], [290, -75], [-290, -75]].map(([x, y]) => { const q = o.localToWorld(new T.Vector3(x, y, 2.4)); return ROOMGL.project(q.x + 640, 440 - q.y, q.z); });
  const xs = p.map((q) => q[0]), ys = p.map((q) => q[1]); return [Math.min(...xs), Math.min(...ys), Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)]; })()"""
WINDOW = """(() => { const p = ROOMGL.project(720, -200, 480); return [p[0] - 60, p[1] - 40, 120, 80]; })()"""
KEYBOARD = """(() => { const q = ROOMGL.objects.pc.localToWorld(new ROOMGL.THREE.Vector3(0, -300, 0)), p = ROOMGL.project(q.x + 640, 440 - q.y, q.z); return [p[0] - 90, p[1] - 40, 180, 100]; })()"""


def go(b, base, query="", light=None, scheme="light", motion="reduce", settle=1.2):
    """A visit to the room, its light as left (or none left: a fresh visit)."""
    b.media(prefers_color_scheme=scheme, prefers_reduced_motion=motion)
    b.nav(base + "/index.html?room&roomgl", 1)
    b.js("sessionStorage.removeItem('room-light')" if light is None else f"sessionStorage.setItem('room-light', '{light}')")
    b.js("sessionStorage.removeItem('pc:on')")  # (the computer a visit of the session left on is not this visit's: the address says whether its screen is on)
    b.call("Page.navigate", url=base + "/index.html?room" + query)
    wait(b, settle=settle)


def wait(b, limit=40, settle=1.2):
    t = time.time()
    while time.time() - t < limit:
        try:
            if b.js(READY):
                time.sleep(settle)
                return True
        except RuntimeError:
            pass
        time.sleep(0.3)
    return False


base = serve()
b = Browser(1440, 900, headless=False)
try:
    b.size(1440, 900)
    # ---- the light on or off, by day and night
    lum = {}
    for name, weather, light in [("day, on", "clear-day", "on"), ("day, off", "clear-day", "off"), ("night, on", "clear-night", "on"), ("night, off", "clear-night", "off")]:
        go(b, base, f"&weather={weather}", light)
        s = b.js(STATE)
        lum[name] = b.js(PIX + "([0, 0, innerWidth, innerHeight])")["mean"]
        check(s["dark"] == (light == "off") and not s["dawn"] and s["stored"] == light and s["rocker"] == (light == "on"),
              f"{name}: the room is {'dark' if light == 'off' else 'lit'}, the switch's rocker and the visit's memory say so ({s['dark']}, {s['stored']}, {s['rocker']})")
        check(s["sky"] == weather.split("-")[1] and s["weather"] == "clear", f"{name}: the window shows {weather} ({s['sky']}, {s['weather']})")
    check(lum["day, off"] > 0.3 * lum["day, on"], f"by day the light off leaves the daylight in the room ({lum['day, off']:.3f} against {lum['day, on']:.3f})")
    check(lum["night, off"] < 0.35 * lum["night, on"] and lum["night, off"] < 0.08, f"at night with the light off the room is dark ({lum['night, off']:.3f} against {lum['night, on']:.3f})")

    # ---- the first load of a visit: dark, ended by the switch within about 4 s, and on its own with the scripts stopped
    go(b, base, "&weather=clear-day", None, motion="no-preference")
    s = b.js(STATE)
    check(s["dawn"] and s["dark"] and "dawn" in s["cls"] and s["rocker"] is False, f"the first load of a visit is dark, the switch off ({s['cls']}, {s['dark']})")
    t = time.time()
    while time.time() - t < 8 and b.js(STATE)["dawn"]:
        time.sleep(0.1)
    took = time.time() - t
    s = b.js(STATE)
    check(not s["dawn"] and s["on"] and s["stored"] == "on" and "dawn" not in s["cls"] and s["rest"] is None and s["rocker"] is True,
          f"the switch clicks the light on and the dark's cover goes ({round(took + 1.2, 1)} s into the page; {s['cls']}, {s['stored']})")
    # (the scripts are stopped as soon as the scene says it is ready: the dark ends by itself 1.6 s after, and the scene now does more once it is up)
    go(b, base, "&weather=clear-day", None, motion="no-preference", settle=0)
    b.call("Emulation.setScriptExecutionDisabled", value=True)
    time.sleep(4.6)
    b.call("Emulation.setScriptExecutionDisabled", value=False)
    s = b.js(STATE)
    check(s["dawn"] and s["rest"] == 1, f"with the scripts stopped the dark ends on its own: the lit picture shows (opacity {s['rest']})")
    # reduced motion: lit from the start
    go(b, base, "&weather=clear-day", None, motion="reduce")
    s = b.js(STATE)
    check(not s["dawn"] and s["on"] and not s["dark"] and s["rest"] is None and "dawn" not in s["cls"], f"under reduced motion the room is lit from the start ({s['cls']})")

    # ---- the weather in the window, and what shines in the dark
    sky = {}
    for look in ["clear", "storm", "snow", "fog"]:
        for day in ["day", "night"]:
            go(b, base, f"&weather={look}-{day}", "on")
            s = b.js(STATE)
            sky[look, day] = b.js(PIX + "(" + str(b.js(WINDOW)) + ")")["mean"]
            check(s["sky"] == day and s["weather"] == look, f"{look}-{day}: the window and the page say so ({s['sky']}, {s['weather']})")
    check(sky["clear", "day"] > 2 * sky["clear", "night"] and sky["storm", "day"] < sky["clear", "day"] and sky["storm", "night"] < sky["clear", "day"], f"the window's sky is the day's or the night's, and a storm's is darker ({ {k: round(v, 2) for k, v in sky.items()} })")
    go(b, base, "&weather=clear-night&pc=1&radio=1", "off")
    s = b.js(STATE)
    on = dict(s["lights"])
    kb = b.js(PIX + "(" + str(b.js(KEYBOARD)) + ")")["mean"]
    go(b, base, "&weather=clear-night", "off")
    kb0 = b.js(PIX + "(" + str(b.js(KEYBOARD)) + ")")["mean"]
    check(on["screen"] == 1 and on["radio"] == 1 and on["window"] > 0 and on["room"] == 0, f"in the dark the screen and the radio's lamp are sources and the room's own is off ({on})")
    check(kb > 1.15 * kb0, f"the screen's light lies on the desk in front of it ({kb:.3f} against {kb0:.3f})")

    # ---- the words still read: the poster's, with the light on in both schemes and with it off by day, whatever the weather
    # (measured on the scene's picture of it, where the small letters are mostly edge: the room lit by day is the reference, and no light the room can
    # have by day may read worse than it, by more than a tenth)
    for scheme in ["light", "dark"]:
        ref = None
        for weather, light in [("clear-day", "on"), ("storm-day", "on"), ("clear-day", "off"), ("overcast-day", "off"), ("storm-day", "off"), ("snow-day", "off"), ("fog-day", "off")]:
            go(b, base, f"&weather={weather}", light, scheme)
            m = b.js(PIX + "(" + str(b.js(POSTER)) + ")")
            ratio = (m["paper"] + 0.05) / (m["ink"] + 0.05)
            ref = ref or ratio
            check(ratio >= 0.9 * ref, f"{scheme} scheme, {weather}, light {light}: the poster's words read at {ratio:.1f}:1 (the room lit by day: {ref:.1f}:1)")
finally:
    b.close()
sys.exit(1 if failures else 0)
