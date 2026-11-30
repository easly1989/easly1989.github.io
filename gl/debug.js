// A panel of buttons for trying the room's light states from the page itself (issue #160, ticket 10), for whoever builds the room: the room's light, the
// weather by day and night, the sources (the computer's screen, the radio with its projector, the pager's screen), the neon's strike, the camera's flash and
// the first load's dark again. It is in the scene while the room is rebuilt (the room is only reached with `room-dev` set) and goes with the CSS room at #175.
// What it does is what the checks' ?weather=, ?light=, ?pc= and ?radio= do, through ROOMGL.light.

import { LOOKS } from "./weather.js";

export function debugPanel(light) {
  const box = document.createElement("div");
  box.className = "room-debug";
  box.style.cssText = "position:fixed;left:8px;top:8px;z-index:20;font:12px/1.3 system-ui,sans-serif;color:#eee;background:rgba(20,22,28,.88);border:1px solid #556;border-radius:6px;max-width:300px";
  const head = document.createElement("button");
  head.type = "button";
  head.textContent = "Light";
  head.setAttribute("aria-expanded", "true");
  head.style.cssText = "all:unset;cursor:pointer;display:block;padding:5px 9px;font-weight:700";
  const body = document.createElement("div");
  body.style.cssText = "padding:0 9px 8px";
  head.addEventListener("click", () => {
    const open = head.getAttribute("aria-expanded") !== "true";
    head.setAttribute("aria-expanded", String(open));
    body.hidden = !open;
  });
  box.append(head, body);
  const btns = [];
  // a toggle or a choice: its look follows `on()`, which is asked again after every change of the light
  const button = (parent, label, run, on) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = label;
    b.style.cssText = "margin:2px 3px 2px 0;padding:3px 7px;font:inherit;color:#eee;background:#2d3340;border:1px solid #667;border-radius:4px;cursor:pointer";
    b.addEventListener("click", () => {
      run();
      sync();
    });
    if (on) btns.push([b, on]);
    parent.append(b);
    return b;
  };
  const row = (title) => {
    const r = document.createElement("div");
    r.style.cssText = "margin-top:6px";
    const t = document.createElement("div");
    t.textContent = title;
    t.style.cssText = "opacity:.7;font-size:11px";
    r.append(t);
    body.append(r);
    return r;
  };
  // the weather is a look and a time of day (and a wind), forced together
  let look = "clear",
    day = true,
    wind = false,
    forcing = false;
  const weather = () => {
    forcing = true;
    light.force(`${look}-${day ? "day" : "night"}`, wind);
  };
  const r1 = row("Room's light");
  button(r1, "On", () => light.set(true), () => light.on && !light.dawn);
  button(r1, "Off", () => light.set(false), () => !light.on && !light.dawn);
  button(r1, "First load's dark again", () => {
    try {
      sessionStorage.removeItem("room-light");
    } catch (e) {}
    location.reload();
  });
  const r2 = row("Weather in the window");
  button(r2, "Real (Pesaro)", () => {
    forcing = false;
    light.force(null);
  }, () => !forcing);
  const r3 = row("Look");
  for (const l of [...new Set(LOOKS.map((n) => n.split("-")[0]))])
    button(r3, l, () => {
      look = l;
      weather();
    }, () => forcing && look === l);
  const r4 = row("Outside");
  button(r4, "Day", () => {
    day = true;
    weather();
  }, () => forcing && day);
  button(r4, "Night", () => {
    day = false;
    weather();
  }, () => forcing && !day);
  button(r4, "Wind", () => {
    wind = !wind;
    weather();
  }, () => forcing && wind);
  const r5 = row("What gives light");
  for (const [label, name] of [["Computer screen", "screen"], ["Radio + projector", "radio"]]) button(r5, label, () => light.source(name, !light.sources[name]), () => light.sources[name]);
  button(r5, "Cap the projector's lens", () => light.source("projector", !light.sources.projector), () => light.sources.radio && !light.sources.projector);
  button(r5, "Neon strike (all, new colour)", () => light.strike(true));
  for (const [i, w] of ["Projects", "About", "Donate", "GitHub"].entries()) button(r5, "Strike " + w, () => light.strike(false, i + 1));
  button(r5, "Camera flash", () => light.flash());
  button(r5, "Lightning", () => light.thunder());
  // (it hears of every change, so that what a click does elsewhere shows here too)
  function sync() {
    for (const [b, on] of btns) b.setAttribute("aria-pressed", String(!!on()));
    for (const [b] of btns) b.style.background = b.getAttribute("aria-pressed") === "true" ? "#3d5a8a" : "#2d3340";
  }
  light.onChange(sync);
  sync();
  document.body.append(box);
  return box;
}
