// The state of the room's light (issue #160, ticket 10), as the former CSS room kept it: whether the room's own light is on (and kept in the
// session, "room-light", for the loads that follow), the first load of a visit in the dark until the switch clicks it on, the weather outside
// the window and the light it lets in, what else gives light (the computer's screen, the radio's lamp, its projector), and the neon's colour and
// strike. It draws nothing: gl/lighting.js does, and whoever listens (Willy, who lights himself by it) hears of every change.

import { loadWeather, forced, look, windowLight } from "./weather.js";
import { search } from "./gate.js";

const NEON = ["#ff4fa0", "#3fd2ff", "#7dff6a", "#ffb43f", "#b77dff", "#ff5a4e"];
const STRIKE = 1100; // ms
const OUT = [[0.08, 0.14], [0.22, 0.46], [0.52, 0.62], [0.7, 0.78]]; // the parts of the strike the tube is out
const WIN = { along: 420, top: 660, w: 600, h: 380 }; // the window, in the CSS room's px
const BACK = -200; // the back wall's face
const HIGH = 1.2; // tan of the sun's and the moon's height above the horizon
const NEAR = BACK + (WIN.top - WIN.h) / HIGH,
  FAR = BACK + WIN.top / HIGH;
// (motion.js's answer, or the browser's where it never ran)
const reduced = () => (window.reducedMotion ? window.reducedMotion() : matchMedia("(prefers-reduced-motion: reduce)").matches);

export function createLight() {
  const html = document.documentElement,
    heard = new Set(),
    holds = [];
  const q = new URLSearchParams(search()); // (the owner's: gl/gate.js)
  let weather = loadWeather((w) => {
    real = w;
    if (pinned) return; // (one the panel forced stays)
    weather = w;
    sky();
    changed();
  });
  let pinned = false,
    real = weather; // (the real one, or the one forced in the address: what force(null) goes back to)
  // the light as the last load left it; none left, and motion allowed, is the first load of a visit: dark until the switch clicks on
  let was = null;
  try {
    was = sessionStorage.getItem("room-light");
  } catch (e) {}
  if (q.get("light") === "on" || q.get("light") === "off") was = q.get("light");
  const dawn = was === null && !reduced();
  if (!dawn) {
    // (a load that skips the dark leaves the light as it is, as the CSS room's did: a later load in the visit does not play the dark)
    try {
      sessionStorage.setItem("room-light", was === "off" ? "off" : "on");
    } catch (e) {}
  }
  const changed = () => {
    for (const f of heard) f();
  };
  // the window's sky, for the checks and the page's own styles
  function sky() {
    const d = html.dataset;
    if (!weather) {
      storm();
      delete d.sky;
      delete d.weather;
      delete d.wind;
      return;
    }
    storm();
    d.sky = windowLight(weather).day ? "day" : "night";
    d.weather = look(weather);
    if (weather.wind >= 25) d.wind = "high"; // (about a fresh breeze: the trees lean, the clouds drift)
    else delete d.wind;
  }
  // the next lightning, while the sky is a storm's
  let stormTimer = 0;
  function storm() {
    clearTimeout(stormTimer);
    if (!weather || look(weather) !== "storm" || reduced()) return;
    stormTimer = setTimeout(() => {
      light.thunder(); // (asked again, since the timer may have been armed before motion was reduced)
      storm();
    }, 60000 + Math.random() * 240000);
  }
  const show = () => {
    html.classList.toggle("dawn", light.dawn);
    html.classList.toggle("lights-off", !light.on && !light.dawn);
  };

  const light = {
    on: !dawn && was !== "off",
    dawn,
    hue: 0,
    struck: [-1e9, -1e9, -1e9, -1e9, -1e9], // (when each tube last struck, performance.now(): the name, then the navigation's four words)
    sources: { screen: q.get("pc") === "1", radio: q.get("radio") === "1", projector: q.get("radio") === "1" }, // (the projector plays with the radio)
    at: { screen: [0, 0, 0], radio: [0, 0, 0], projector: [0, 0, 0] }, // (in the CSS room's px, set by whoever builds them: gl/lighting.js)
    get weather() {
      return weather;
    },
    // whether the room is dark: its light off, or the first load's dark
    get dark() {
      return !light.on || light.dawn;
    },
    // the window's light now: Pesaro's, or, without it, as it always was: the moon in the dark scheme or with the room's light off, the sun
    // otherwise, and no daylight in the room. The first load's dark has none either: it is the room before its light comes on.
    outside() {
      const o = weather ? windowLight(weather) : { day: !(light.dark || matchMedia("(prefers-color-scheme: dark)").matches), beam: 1, fill: 0, soft: 0 };
      if (!weather) o.colour = o.day ? "#ffe4a0" : "#b9c8fa";
      if (light.dawn) o.fill = 0;
      return o;
    },
    look: () => (weather ? look(weather) : "clear"),
    // the switch (and the first load's dark, which it ends)
    set(on) {
      light.dawn = false;
      light.on = !!on;
      try {
        sessionStorage.setItem("room-light", on ? "on" : "off");
      } catch (e) {}
      show();
      changed();
    },
    // the computer's screen, the radio's lamp, its projector: on or off (the projector with the radio: its lens uncapped, as the CSS room had it)
    source(name, on) {
      if (light.sources[name] === !!on && (name !== "radio" || light.sources.projector === !!on)) return;
      light.sources[name] = !!on;
      if (name === "radio") light.sources.projector = !!on;
      changed();
    },
    // the weather as one of the forced looks ("rain-night"), a wind or not; none: the real one again (the debug panel's)
    force(name, wind = false) {
      pinned = !!name;
      weather = name ? forced(name, wind) : real;
      sky();
      changed();
    },
    // the words the projector throws: the radio's track and its author, when the radio is in the scene
    track: { title: "Now playing", author: "Station and track" },
    // a storm's lightning, at random, one to five minutes apart, each of one to three flashes a fifth of a second or so from each other; weak ones, a flash is
    // 0 to 1 and what the window and the room do with it is gl/lighting.js's. None under reduced motion.
    flashes: [],
    thunder() {
      if (reduced()) return;
      const n = 1 + Math.floor(Math.random() * 3);
      let t = performance.now();
      light.flashes = [];
      for (let i = 0; i < n; i++) {
        light.flashes.push(t);
        t += 180 + Math.random() * 320;
      }
      changed();
    },
    // whether a flash is yet to come or still going (the frames go on till then)
    lightning: (now = performance.now()) => light.flashes.length > 0 && now < Math.max(...light.flashes) + 450,
    lightningK(now = performance.now()) {
      let k = 0;
      for (const t of light.flashes) {
        const u = (now - t) / 450; // (up in a tenth of that, and down)
        if (u >= 0 && u < 1) k = Math.max(k, u < 0.1 ? u / 0.1 : (1 - (u - 0.1) / 0.9) ** 2);
      }
      return k;
    },
    // Pointing at Donate turns it gold, gradually; going away it turns back gradually, and then strikes (gl/lighting.js eases `gold` towards `goldTo`)
    gold: 0,
    goldTo: 0,
    hoverDonate(on) {
      light.goldTo = on ? 1 : 0;
      changed();
    },
    // the camera's flash: a white light that is gone in a third of a second
    flashAt: -1e9,
    there: 0, // (how far out the radio's projector is, 0 to 1: gl/lighting.js; it throws its light only once it is out)
    flash() {
      light.flashAt = performance.now();
      changed();
    },
    flashK(now = performance.now()) {
      const u = (now - light.flashAt) / 350;
      return u >= 0 && u < 1 ? (1 - u) ** 2 : 0;
    },
    // each source as it is now, as the former CSS room's lights() gave them: where (in its px), its colour, how strong (0 when off), how far it reaches
    // (0, everywhere); Willy lights himself by them
    lights() {
      const sky = light.outside(),
        s = light.sources;
      return [
        { name: "room", at: [-560 + 200, BACK + 250, 1600], color: "#fff1dc", power: light.dark ? 0 : 1, reach: 0 },
        // (and the daylight it lets in, fill, and how soft its shadows are: windowLight())
        { name: "window", at: [WIN.along + WIN.w / 2, BACK - 1000, WIN.top - WIN.h / 2 + 1000 * HIGH], color: sky.colour, power: (light.dark ? 1 : 0.35) * sky.beam, reach: 0, fill: sky.fill, soft: sky.soft, day: !!sky.day },
        { name: "screen", at: light.at.screen, color: "#c8ffd2", power: s.screen ? 1 : 0, reach: 700 },
        { name: "radio", at: light.at.radio, color: "#ffcd96", power: s.radio ? 1 : 0, reach: 450 },
        { name: "projector", at: light.at.projector, color: "#ffe6c0", power: s.projector ? light.there : 0, reach: 400 },
      ];
    },
    // whether the moon or the sun, through the window, falls on x, y at height z: the ray through it lands that much nearer the wall the higher
    // the point (the mullions' shadows aside)
    moonlit(x, y, z) {
      const w = y + z / HIGH;
      return x >= WIN.along - 30 && x <= WIN.along + WIN.w + 30 && w >= NEAR && w <= FAR;
    },
    // keeps the first load's dark until p settles
    hold: (p) => holds.push(p),
    // f is called whenever a light changes
    onChange(f) {
      heard.add(f);
    },
    // the neon's colour now, and how lit it is (0 to 1): out while it strikes, between its flickers
    get neon() {
      return NEON[light.hue];
    },
    // how lit tube i is (0 the name, 1 to 4 the navigation's words): out while it strikes, between its flickers
    tube(i = 0, now = performance.now()) {
      const u = (now - light.struck[i]) / STRIKE;
      return u >= 0 && u < 1 && OUT.some(([a, b]) => u >= a && u < b) ? 0 : 1;
    },
    striking: (now = performance.now()) => light.struck.some((t) => now - t < STRIKE),
    // a tube flickers out and back: all of them (the name, the navigation) or one, the navigation's word `which` (1 to 4); the name's colour changes when asked
    // (the neon colour is the name's: the words keep their own); under reduced motion the colour just changes
    strike(change, which = null, now = performance.now()) {
      const all = which === null;
      if (now - light.struck[all ? 0 : which] < STRIKE) return;
      const next = () => {
        if (change) light.hue = (light.hue + 1) % NEON.length;
        changed();
      };
      if (reduced()) return next();
      for (let i = 0; i < light.struck.length; i++) if (all || i === which) light.struck[i] = now;
      changed();
      setTimeout(next, 420);
      for (const [a, b] of OUT) for (const p of [a, b]) setTimeout(changed, p * STRIKE);
      setTimeout(changed, STRIKE);
    },
    // the first load's dark ends, the light on, once everything that holds it is ready and the name has struck (4 s at most)
    begin() {
      show();
      if (!light.dawn) return;
      const at = performance.now();
      light.strike(false, null, at);
      const end = () => light.dawn && light.set(true);
      setTimeout(end, 4000);
      // (a hold taken while it waits is waited for too: Willy takes his as he loads)
      const settle = () => {
        const n = holds.length;
        Promise.all(holds).catch(() => {}).then(() => { // (one that fails holds nothing)
          if (holds.length !== n) return settle();
          const left = 1600 - (performance.now() - at);
          if (left > 0) setTimeout(() => (holds.length !== n ? settle() : end()), left);
          else end();
        });
      };
      settle();
    },
  };
  sky();
  // the reader's choice of motion changes: the lightning, and what moves in the scene, follow
  addEventListener("motion-change", () => {
    storm();
    changed();
  });
  return light;
}
