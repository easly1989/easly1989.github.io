// The debug panel: buttons for trying the room from the page itself (issue #160, ticket 10 on), for whoever builds the room, in accordion sections (Light, Old computer,
// Opening moves, Physics and toys, Photos, Projector's way out, Links). Light, the first section: the room's light, the
// weather by day and night, the sources (the computer's screen, the radio with its projector, the pager's screen), the neon's strike, the camera's flash and
// the first load's dark again. It is for the owner's tests and opens only on request (`?debug`, kept in this browser as `room-debug` = 1; `?debug=0` puts it away), and only on the owner's machine (gl/gate.js): a reader never sees it.
// What it does is what the checks' ?weather=, ?light=, ?pc= and ?radio= do, through ROOMGL.light.

import { LOOKS } from "./weather.js";

export function debugPanel(light, linkLayer, pc, mv, snaps, getPhys) {
  const box = document.createElement("div");
  box.className = "room-debug";
  box.style.cssText = "position:fixed;left:8px;top:8px;z-index:20;font:12px/1.3 system-ui,sans-serif;color:#eee;background:rgba(20,22,28,.88);border:1px solid #556;border-radius:6px;max-width:300px;max-height:calc(100vh - 16px);overflow:auto";
  const head = document.createElement("button");
  head.type = "button";
  head.textContent = "Debug";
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
  // the controls are in sections, each an accordion that is closed until opened; which are open is kept in this browser
  let into = body,
    named = "";
  const opened = (() => {
    try {
      return new Set(JSON.parse(localStorage.getItem("room-debug-open") || "[]"));
    } catch (e) {
      return new Set();
    }
  })();
  const section = (name) => {
    const d = document.createElement("details");
    d.style.cssText = "margin-top:6px;border-top:1px solid #445;padding-top:4px";
    d.open = opened.has(name);
    const s = document.createElement("summary");
    s.textContent = name;
    s.style.cssText = "cursor:pointer;font-weight:700";
    const c = document.createElement("div");
    d.append(s, c);
    body.append(d);
    into = c;
    named = name;
    d.addEventListener("toggle", () => {
      d.open ? opened.add(name) : opened.delete(name);
      try {
        localStorage.setItem("room-debug-open", JSON.stringify([...opened]));
      } catch (e) {}
    });
  };
  const row = (title) => {
    const r = document.createElement("div");
    r.style.cssText = "margin-top:6px";
    if (title !== named) {
      const t = document.createElement("div");
      t.textContent = title;
      t.style.cssText = "opacity:.7;font-size:11px";
      r.append(t);
    }
    into.append(r);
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
  section("Light");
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
  // the old computer: its switch, its power light's error colour, a read of its disk; its speaker is the site's sound
  if (pc) {
    section("Old computer");
    const rc = row("Old computer");
    button(rc, "Power", () => pc.power(!pc.on), () => pc.on);
    button(rc, "Red light (error)", () => (pc.error = !pc.error), () => pc.error);
    button(rc, "Disk read", () => (pc.diskUntil = performance.now() + 600));
    button(rc, "Fried (cracked, scorched, smokes, will not start)", () => {
      try {
        if (pc.fried()) localStorage.removeItem("pc:fried");
        else localStorage.setItem("pc:fried", "1");
      } catch (e) {}
      if (pc.fried() && pc.on && !pc.halted) pc.power(false);
      window.ROOMGL.broken?.refresh();
      window.ROOMGL.broken?.puff();
    }, () => pc.fried());
    button(rc, "Use it (type tty, open the console)", () => window.ROOMGL.moves?.enterConsole()); // (once it waits at its prompt)
    // the console's screens, as they are and without changing the session (terminal.html reads ?debug= on the owner's machine only, gl/gate.js), and Willy's letters at its prompt
    const rs = row("Console screens");
    for (const [label, name] of [["Prompt", "prompt"], ["Red FATAL screen", "fatal"], ["Willy's greeting", "meow"]]) button(rs, label, () => (location.href = "terminal.html?debug=" + name));
    button(rs, "Willy types six letters", () => {
      for (let i = 0; i < 6; i++) pc.pawKey("abcdefghijklmnopqrstuvwxyz"[Math.floor(Math.random() * 26)]);
    });
    // the console's screens that open only with their own words: the owner keeps those words in gl/debug.local.js, which git ignores (`export const SCREENS = [["label", "words"], ...]`), so none is ever in the repo
    const rl = row("Screens behind words (gl/debug.local.js)");
    rl.hidden = true;
    import("./debug.local.js").then(
      (m) => {
        for (const [label, words] of m.SCREENS || []) {
          button(rl, label, () => (location.href = "terminal.html?debug=type&cmd=" + encodeURIComponent(words)));
          rl.hidden = false;
        }
      },
      () => {}, // (no such file: nothing to add)
    );
    button(rc, "Speaker: cut or mend the cable (all sound)", () => pc.toggleSound(), () => pc.soundOn());
    // (the speaker's cones and box, played at a level of their own, or back to what is heard)
    for (const [label, v] of [["Cones: loud", 0.95], ["Cones: quiet", 0.25], ["Cones: what is heard", null]]) button(rc, label, () => window.ROOMGL.speaker?.setLevel(v));
  }
  // the opening moves: one to play without leaving, and the way back
  if (mv) {
    section("Opening moves");
    const rm = row("Opening moves");
    const pick = document.createElement("select");
    pick.style.cssText = "max-width:100%;margin:2px 0;font:inherit";
    for (const s of linkLayer.specs.filter((x) => x.move && mv.can(x.id) && !x.id.startsWith("photo-"))) pick.append(new Option(s.name, s.id));
    rm.append(pick);
    button(rm, "Play it (stay)", () => mv.play(pick.value));
    button(rm, "Put it back", () => mv.undo(pick.value));
    button(rm, "Leave for its page", () => linkLayer.specs.find((s) => s.id === pick.value).el.click());
  }
  // the room held while a page covers it (gl/frames.js): no frame of any loop runs until it is let go
  section("Suspended");
  const rz = row("Held, as under a page");
  button(rz, "Suspend", () => window.ROOMGL.suspend());
  button(rz, "Resume", () => window.ROOMGL.resume());
  // a page opened over the room, and put away (gl/shell.js; only with ?shell)
  const rp = row("Page over the room (?shell)");
  button(rp, "Open CloudBank", () => window.ROOMSHELL?.open("cloudbank.html"));
  button(rp, "Close it", () => window.ROOMSHELL?.close());
  // what moves by physics (ticket 13): a ball dropped, a ball rolled at the mug, the odds and ends pushed, the balls taken away
  if (getPhys) {
    const live = () => getPhys(); // (made once the room is up)
    section("Physics and toys");
    const yr = row("Physics");
    const balls = [];
    const ball = (x, y, z, vel) => {
      const T = window.ROOMGL.THREE,
        m = new T.Mesh(new T.SphereGeometry(28, 24, 16), new T.MeshStandardMaterial({ color: "#c0392b", roughness: 0.4 }));
      m.position.set(x, y, z);
      m.castShadow = m.receiveShadow = true;
      window.ROOMGL.scene.add(m);
      live()?.add(m, { shape: { ball: 28 }, name: "ball" });
      live()?.push(m, vel);
      balls.push(m);
    };
    button(yr, "Drop a ball", () => ball(-300 + Math.random() * 600, -100 + Math.random() * 200, 280, [0, 0, 0]));
    button(yr, "Roll a ball at the mug", () => ball(-100, -265, 30, [900, 0, 0]));
    button(yr, "Push the odds and ends", () => {
      for (const [n, o] of Object.entries(window.ROOMGL.objects)) if (n.startsWith("loose-")) live()?.push(o, [(Math.random() - 0.5) * 900, (Math.random() - 0.5) * 900, 150], [Math.random(), Math.random(), Math.random()]);
    });
    // Willy's toys (slice B of ticket 13): each pressed as the reader's click would, the yarn wound back, the treats cleared
    button(yr, "Clear the balls", () => {
      for (const m of balls.splice(0)) {
        live()?.drop(m);
        m.removeFromParent();
      }
      live()?.run(); // (a frame, to draw the room without them)
    });
    const ty = row("Willy's toys");
    for (const k of ["yarn", "ball", "mouse", "bag", "paper"]) button(ty, "Press the " + k, () => window.ROOMGL.toys?.touch(k));
    button(ty, "Wind the yarn back to nothing", () => window.ROOMGL.toys?.rewind());
    button(ty, "Eat the treats", () => window.ROOMGL.toys?.treats().forEach((t) => window.ROOMGL.toys.eat(t)));
  }
  // Willy (ticket 13, slice C): one of his actions at his next frame, by name, and an odd put near the desk's front edge for him to push off
  if (window.ROOMGL) {
    section("Willy plays");
    const wr = row("Willy plays");
    for (const [label, name] of [["Play with a toy", "play with a toy"], ["Roll with the yarn", "roll with the yarn"], ["Eat a treat", "eat a treat"], ["Push something off", "push something off"], ["Tap the mug or the jar", "tap the mug"], ["Sniff the mug", "sniff the mug"], ["Bring a leaf", "bring a leaf"], ["Knock the plant off", "knock the plant off"]]) button(wr, label, () => window.ROOMGL.willy?.act(name));
    // (he watches a fly only when the sun shines in at the window, as in the CSS room: with the real weather overcast the button would do nothing, so it makes it a clear day first)
    button(wr, "Watch a fly (clear day)", () => {
      const R = window.ROOMGL;
      R.light.force("clear-day");
      R.willy?.act("watch a fly");
    });
    button(wr, "Put an odd by the front edge", () => {
      const o = window.ROOMGL.willy?.desk?.things()[0];
      if (o) window.ROOMGL.physics?.place(o, [-330, -545, 0]);
    });
    button(wr, "Spill the treat bag", () => window.ROOMGL.toys?.touch("bag", "willy"));
  }
  // the camera's photos (#192): all of them pinned in their places, none, the next one taken without leaving, the one About showed landing again
  if (snaps && window.PHOTOS) {
    section("Photos");
    const pr = row("Photos");
    button(pr, "Pin all", () => {
      window.PHOTOS.setOut(window.PHOTOS.all.map((p) => p.id));
      snaps.land();
    });
    button(pr, "Clear all", () => {
      window.PHOTOS.setOut([]);
      snaps.land();
    });
    button(pr, "Take the next (stay)", () => snaps.take());
    button(pr, "Land the last one", () => {
      const p = window.PHOTOS.current();
      window.PHOTOS.setOut(window.PHOTOS.out().filter((id) => id !== p.id));
      window.PHOTOS.setShown(p.id);
      snaps.land();
    });
  }
  // how the radio's projector comes out of it: the three ways, each played again from the radio off
  section("Projector's way out");
  const rp = row("Projector's way out");
  for (const [label, name] of [["First look", "now"], ["Spring", "spring"], ["Turret", "turret"]])
    button(rp, label, () => {
      ROOMGL.objects.shelf.getObjectByName("radio").userData.controls.projectorStyle(name);
      light.source("radio", false);
      setTimeout(() => light.source("radio", true), 1400);
    });
  // the link layer: its elements in the Tab order, one to point at or to give the keyboard's ring, and the boxes they sit in
  if (linkLayer) {
    section("Links");
    const r6 = row("Elements, in the Tab order");
    const pick = document.createElement("select");
    pick.style.cssText = "max-width:100%;margin:2px 0;font:inherit";
    for (const s of linkLayer.specs) pick.append(new Option(`${s.name}  [${s.kind}]`, s.id));
    r6.append(pick);
    const r7 = row("Try it on the one above");
    button(r7, "Point at it", () => linkLayer.setHover(pick.value));
    button(r7, "Keyboard ring", () => linkLayer.ring(pick.value));
    button(r7, "Clear", () => {
      linkLayer.setHover(null);
      linkLayer.ring(null);
    });
    let on = false;
    button(r7, "Show the boxes", () => linkLayer.boxes((on = !on)), () => on);
  }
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
