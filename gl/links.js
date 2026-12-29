// The link layer of the scene (issue #160, ticket 11): every link and control of the former CSS room has a real, invisible element here, focusable, with the name,
// the role and the order it had there, placed over where its object is drawn (from the object's own bounds, each frame it changes); what is under the pointer
// is what is picked in the scene itself (not an element), so a thing in front of another hides it as it does for the eye. Pointing at an object, or focusing it
// with the keyboard, lifts it, and shows a paper tag with its name; focused with the keyboard, it has a yellow outline along its shape, drawn in the scene
// (OutlinePass). The names, addresses and tags are read from the bench's own markup (index.html, `.room-data`), the one place they are written.
//
// What a click does here: a link goes to its page (the object's move into the page is ticket 12), the switch puts the light on or off, the neon name strikes
// all the neon and changes colour, a word of the menu strikes alone and then goes, the radio plays (radio.js) and tunes, the projector's lens is capped or
// uncapped. Willy's toys have a button each (gl/toys.js). What is not in the scene yet (the computer's controls, the contact sheet, the weather link) comes with its ticket.

import { THREE } from "./kit.js";
import { KINDS } from "./toys.js";

const reduced = () => (window.reducedMotion ? window.reducedMotion() : matchMedia("(prefers-reduced-motion: reduce)").matches);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const LIFT = 18; // px an object rises when pointed at (the CSS room's --lift)
const TR = "opacity .2s,translate .25s cubic-bezier(.2,.8,.2,1)";
const TAG = "position:fixed;left:0;top:0;z-index:12;pointer-events:none;opacity:0;translate:0 6px;rotate:-2deg;transition:" + TR + ";" +
  "background:var(--paper,#fbfbf6);color:var(--paper-ink,#1d211f);border-radius:3px 3px 3px 12px;padding:6px 12px 7px;box-shadow:0 6px 14px rgba(0,0,0,.35);" +
  "font:700 1.05rem/1.2 'Bricolage Grotesque',sans-serif;white-space:nowrap";

export function links({ scene, cam, canvas, objects, light, outline, invalidate, pc, snaps }) {
  const bench = document.querySelector(".room-data"); // (index.html: what the room says of its objects, hidden)
  const layer = document.createElement("div");
  layer.className = "room-links";
  layer.style.cssText = "position:fixed;inset:0;z-index:10;pointer-events:none";
  const tags = document.createElement("div");
  tags.setAttribute("aria-hidden", "true");
  tags.style.cssText = "position:fixed;inset:0;z-index:12;pointer-events:none";
  document.body.append(layer, tags);

  // ---- what each says, from the bench's markup
  const said = (el) => {
    const l = el && el.querySelector(".label");
    const first = l && [...l.childNodes].find((n) => n.nodeType === 3 && n.textContent.trim());
    return { name: first ? first.textContent.trim() : "", small: (l && l.querySelector("small") && l.querySelector("small").textContent.trim()) || "" };
  };
  const plainHome = () => {
    try {
      localStorage.setItem("site:room", "0");
      sessionStorage.removeItem("room");
    } catch (e) {}
  };

  // ---- the boxes: the screen rectangle of what is drawn of an object (its own meshes, not the glows that only add light)
  const box = new THREE.Box3(),
    corner = new THREE.Vector3();
  const meshes = (obj) => {
    const out = [];
    obj.traverse((o) => {
      if (o.isMesh && o.visible && !o.userData.noAO && !o.userData.proxy) out.push(o);
    });
    return out;
  };
  const screenOf = (b) => {
    let x0 = 1e9,
      y0 = 1e9,
      x1 = -1e9,
      y1 = -1e9;
    for (const x of [b.min.x, b.max.x])
      for (const y of [b.min.y, b.max.y])
        for (const z of [b.min.z, b.max.z]) {
          corner.set(x, y, z).project(cam);
          const px = ((corner.x + 1) / 2) * innerWidth,
            py = ((1 - corner.y) / 2) * innerHeight;
          x0 = Math.min(x0, px);
          x1 = Math.max(x1, px);
          y0 = Math.min(y0, py);
          y1 = Math.max(y1, py);
        }
    return [x0, y0, x1, y1];
  };
  const rectOf = (obj) => {
    obj.updateWorldMatrix(true, true);
    box.makeEmpty();
    for (const m of meshes(obj)) box.expandByObject(m);
    return screenOf(box);
  };
  const rectAt = (obj, [ax, ay, az], [bx, by, bz]) => {
    obj.updateWorldMatrix(true, false);
    box.makeEmpty();
    box.expandByPoint(obj.localToWorld(V(ax, ay, az)));
    box.expandByPoint(obj.localToWorld(V(bx, by, bz)));
    return screenOf(box);
  };

  // ---- the elements, in the order of the CSS room's Tab
  const specs = [];
  const add = (s) => {
    specs.push(s);
    return s;
  };
  const radioOf = objects.shelf.getObjectByName("radio");
  const knob = (n) => radioOf.getObjectByName(n);
  // the plain home first, as the CSS room's skip link
  add({ id: "skip", kind: "a", href: "index.html", name: "Plain version of this site", rect: () => [0, 0, 1, 1], before: plainHome });
  // the menu: its four words, a link each, which strike alone and then go (under reduced motion at once)
  const words = objects.nav.userData.glows.words;
  [...bench.querySelectorAll("header.bar a")].forEach((a, i) => {
    add({
      id: "nav-" + a.textContent.trim().toLowerCase(),
      kind: "a",
      href: a.getAttribute("href"),
      name: a.textContent.trim(),
      current: a.getAttribute("aria-current"),
      rel: a.getAttribute("rel"),
      object: objects.nav,
      focusOn: () => [objects.nav.userData.glows.tubes[i]],
      rect: () => rectAt(objects.nav, [-350 + words[i][0] - 6, -30, 0], [-350 + words[i][0] + words[i][1] + 6, 22, 14]),
      word: i + 1,
    });
  });
  add({
    id: "tie",
    kind: "a",
    href: "index.html",
    name: "Plain version of this site: the professional home",
    object: objects.tie,
    tag: { name: "Plain version", small: "" },
    rect: () => rectOf(objects.tie),
    before: () => {
      plainHome();
      if (!reduced() && api.moves) api.moves.untieTie();
    },
    wait: 1300,
    sway: true,
  });
  const thing = (cls, object, opts = {}) => {
    const el = bench.querySelector(".thing." + cls);
    if (!el || !object) return null;
    const t = said(el);
    return add({
      id: cls,
      kind: el.tagName === "A" ? "a" : "button",
      href: el.getAttribute("href"),
      name: el.getAttribute("aria-label") || t.name,
      object,
      tag: t,
      rect: () => rectOf(object),
      ...opts,
    });
  };
  // the bin: the papers in it bounce, and the archive follows (reduced motion: it just goes)
  thing("bin", objects.bin, { rock: true, before: () => !reduced() && api.moves && api.moves.bounceBin(), wait: 850 });
  add({
    id: "neon",
    kind: "button",
    name: "Change the neon's colour",
    object: objects.sign,
    focusOn: () => objects.sign.userData.glows.tubes,
    rect: () => rectOf(objects.sign),
    run: () => light.strike(true),
  });
  thing("cards", objects.cards, { lift: V(-12, 0, 0), move: true });
  add({
    id: "radio-power",
    kind: "button",
    name: "Radio",
    object: knob("knob-power"),
    pressed: () => !!light.sources.radio,
    rect: () => rectOf(knob("knob-power")),
    run: () => (window.RADIO ? window.RADIO.power(!window.RADIO.state().on) : light.source("radio", !light.sources.radio)),
  });
  add({
    id: "radio-tune",
    kind: "button",
    name: "Next station",
    object: knob("knob-tune"),
    rect: () => rectOf(knob("knob-tune")),
    run: () => {
      radioOf.userData.controls.tune();
      if (window.RADIO) window.RADIO.next();
    },
  });
  add({
    id: "projector",
    kind: "button",
    name: "Projector",
    object: radioOf.userData.projector,
    pressed: () => !!light.sources.projector,
    rect: () => rectAt(radioOf, [-30, 40, 120], [30, 100, 170]),
    run: () => light.source("projector", !light.sources.projector),
  });
  add({
    id: "switch",
    kind: "button",
    name: "Room light",
    object: objects.switch,
    pressed: () => light.on && !light.dawn,
    rect: () => rectOf(objects.switch),
    run: () => light.set(!light.on),
  });
  // the camera: its flash goes off, and the page after a moment (the print comes out of it with the photos, gl/photos.js)
  thing("camera", objects.camera, { lift: V(0, 0, LIFT), move: true, before: (e) => {
      if (!e || !(e.ctrlKey || e.metaKey || e.shiftKey)) snaps.take(); // (a click that means a new tab takes nothing, as in the CSS room)
      return !reduced() && light.flash();
    }, wait: 500 });
  thing("ledger", objects.ledger, { lift: V(0, 0, LIFT), move: true });
  thing("jar", objects.jar, { lift: V(0, 0, LIFT), move: true });
  thing("agenda", objects.agenda, { lift: V(0, 0, LIFT), move: true });
  thing("pager", objects.pager, { lift: V(0, 0, LIFT), move: true });
  thing("rack", objects.rack, { lift: V(0, 0, LIFT), move: true });
  thing("mug", objects.mug, { lift: V(0, 0, LIFT), move: true });
  thing("envelope", objects.post, { move: true });
  // the yellow note on the computer: it peels off the case and the sheet to write to Carlo opens on it (the bench's own note opens the sheet: site.js); under reduced motion the sheet just opens
  const note = objects.pc.getObjectByName("note");
  if (note)
    add({
      id: "note",
      kind: "button",
      name: "Write to me: a project, a licence, or just to talk shop",
      object: note,
      tag: { name: "Write to me", small: "A project, a licence, or just to talk shop." },
      rect: () => rectOf(note),
      move: true,
      sheet: true,
      run: () => bench.querySelector(".thing.sticky")?.click(),
    });
  // the photos the camera took, where they are pinned: each opens About on itself (only while it is out; the others are not there to reach)
  for (const g of snaps ? snaps.list : [])
    add({
      id: "photo-" + g.userData.photo,
      kind: "a",
      href: "about.html",
      name: g.userData.label,
      object: g,
      rect: () => rectOf(g),
      lift: g.userData.normal.clone().multiplyScalar(6),
      move: true,
      before: (e) => (!e || !(e.ctrlKey || e.metaKey || e.shiftKey)) && window.PHOTOS.choose(g.userData.photo),
      off: () => !g.visible || g.userData.landing,
    });
  // the speaker hung in the corner: it silences every sound of the site (gl/pc.js), its cable cut or mended (gl/hifi.js); then the old computer's power switch
  add({
    id: "speaker",
    kind: "button",
    name: "Sound effects",
    object: objects.hifi.userData.box, // (the speaker: its cable runs down to the floor and is not what the box, the tag and the outline are drawn round)
    tag: { name: "Room sounds", small: "Turn them on or off", at: "right" }, // (to the right of the speaker, clear of its cable)
    pressed: () => (pc.pendingMute === null ? pc.soundOn() : !pc.pendingMute),
    rect: () => rectOf(objects.hifi.userData.box),
    run: () => pc.toggleSound(),
  });
  // the volume: a thumbwheel by the speaker, a slider in the Tab order (the arrow keys), dragged or scrolled with the pointer (gl/hifi.js `volume` binds what it does once the room is up)
  const volumeSpec = add({
    id: "volume",
    kind: "button",
    name: "Volume",
    slider: {},
    off: () => !volumeSpec.slider.impl, // (not there to reach until what it does is bound)
    object: objects.volume,
    tag: { name: "Volume", small: () => (volumeSpec.slider.impl ? volumeSpec.slider.impl.tip() : "Drag up or down") },
    rect: () => rectOf(objects.volume),
  });
  // the old computer's power switch, the rocker at the foot of its case (its keyboard's and speaker's controls are ticket 14's)
  add({
    id: "pc-power",
    kind: "button",
    name: "Old computer's power switch",
    object: objects.pc.getObjectByName("power-switch"), // (the switch and its hit area: not the case, the screen, the keyboard)
    focusOn: () => [objects.pc.userData.rocker],
    pressed: () => pc.on,
    rect: () => rectOf(objects.pc.userData.rocker),
    run: () => pc.power(!pc.on),
  });
  // the old computer's keyboard: once it waits at its prompt (on, and not broken or in error) it takes you in (a few keys go down, then the screen takes the whole window: gl/moves.js `enterConsole`,
  // terminal.html). The screen does not: only the keyboard does
  {
    const o = objects.pc.getObjectByName("keyboard");
    add({
      id: "pc-keyboard",
      kind: "button",
      name: "Use the old computer, at its keyboard",
      object: o,
      tag: { name: "The old computer's keyboard", small: "Type at it: it opens its console" },
      off: () => pc.state !== "ready" || pc.error || pc.fried() || !!(api.moves && api.moves.entering), // (not there to use until it waits at its prompt)
      rect: () => rectOf(o),
      run: () => (api.moves ? api.moves.enterConsole() : (location.href = "terminal.html")),
    });
  }

  // Willy's toys, a button on each, last in the order as in the CSS room: pressed, a toy shows what it does (gl/toys.js). They lie and roll by physics, so none rises when pointed at
  for (const n of Object.keys(objects))
    if (n.startsWith("toy-"))
      add({
        id: n,
        kind: "button",
        name: "Play with the " + KINDS[n.slice(4)].name,
        object: objects[n],
        rect: () => rectOf(objects[n]),
        off: () => !api.toys || !objects[n].parent, // (not there to press before the controller is, or once taken out of the room for falling out of the frame)
        run: () => api.toys && api.toys.touch(n.slice(4), "reader"),
      });

  // ---- the elements themselves: invisible, real, in that order
  let navEl = null;
  for (const s of specs) {
    const el = document.createElement(s.kind);
    el.className = "room-link";
    el.style.cssText = "position:fixed;margin:0;padding:0;border:0;background:none;opacity:0;pointer-events:none;overflow:hidden;font:inherit";
    el.setAttribute("aria-label", s.name);
    if (s.kind === "a") {
      el.href = s.href;
      if (s.rel) el.rel = s.rel;
      if (s.current) el.setAttribute("aria-current", s.current);
    } else {
      el.type = "button";
      if (s.pressed) el.setAttribute("aria-pressed", String(!!s.pressed()));
    }
    if (s.slider) {
      // (a slider: 0 to 100, set by the arrow keys, page keys, Home and End)
      el.setAttribute("role", "slider");
      el.setAttribute("aria-valuemin", "0");
      el.setAttribute("aria-valuemax", "100");
      el.setAttribute("aria-valuenow", "60");
      el.addEventListener("keydown", (e) => {
        const i = s.slider.impl;
        const by = { ArrowUp: 0.05, ArrowRight: 0.05, ArrowDown: -0.05, ArrowLeft: -0.05, PageUp: 0.1, PageDown: -0.1 };
        if (!i || e.ctrlKey || e.metaKey || e.altKey) return;
        let v = null;
        if (e.key in by) v = i.get() + by[e.key];
        else if (e.key === "Home") v = 0;
        else if (e.key === "End") v = 1;
        if (v === null) return;
        e.preventDefault();
        i.set(v);
      });
    }
    el.addEventListener("click", (e) => {
      // an object with a move: it plays (gl/moves.js) and the page follows; not under reduced motion, with a modified click or without cross-document view transitions, where the link just opens
      if (s.move && api.moves && !reduced() && (s.kind === "a" || s.sheet) && e.button === 0 && !e.ctrlKey && !e.metaKey && !e.shiftKey && (s.sheet || "onpagereveal" in window) && api.moves.can(s.id)) {
        e.preventDefault();
        api.moves.leave(s, s.href);
        return;
      }
      if (s.before) s.before(e);
      if (s.run) {
        e.preventDefault();
        s.run();
        sync(); // (what a click changes that the light does not tell: the sound)
        return;
      }
      // (a plain click: the neon strikes and the tie swings for a moment first, unless motion is reduced or the click means a new tab)
      if (s.kind === "a" && (s.word || s.wait) && !reduced() && !e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) {
        e.preventDefault();
        if (s.word) light.strike(false, s.word);
        setTimeout(() => (location.href = s.href), s.wait || 500);
      }
    });
    el.addEventListener("focus", () => {
      s.focused = true;
      s.keyboard = el.matches(":focus-visible");
      show(s);
    });
    el.addEventListener("blur", () => {
      s.focused = false;
      s.keyboard = false;
      show(s);
    });
    s.el = el;
    if (s.id === "skip") {
      // (the keyboard's first stop: unseen until it has the focus, as the CSS room's)
      el.textContent = s.name;
      const hide = el.style.cssText;
      el.addEventListener("focus", () => (el.style.cssText = "position:fixed;left:12px;top:12px;z-index:30;padding:10px 16px;background:var(--paper,#fbfbf6);color:var(--paper-ink,#1d211f);font:700 1rem sans-serif;border-radius:6px;outline:3px solid var(--focus,#ffd84a);outline-offset:3px;box-shadow:0 0 0 3px #1d211f,0 0 0 9px #1d211f"));
      el.addEventListener("blur", () => (el.style.cssText = hide));
    }
    if (s.id.startsWith("nav-")) {
      if (!navEl) {
        navEl = document.createElement("nav"); // (the menu is a landmark, as the CSS room's nav.plexi)
        navEl.setAttribute("aria-label", "Site");
        layer.append(navEl);
      }
      navEl.append(el);
    } else layer.append(el);
    if (s.tag && (s.tag.name || s.tag.small)) {
      const t = document.createElement("span");
      t.style.cssText = TAG;
      const b = document.createElement("b");
      b.textContent = s.tag.name;
      t.append(b);
      if (s.tag.small) {
        const sm = document.createElement("small");
        sm.textContent = typeof s.tag.small === "function" ? s.tag.small() : s.tag.small; // (a tooltip that says where something stands is asked again: `refresh`)
        s.tagSmall = sm;
        sm.style.cssText = "display:block;white-space:pre-line;font:400 .9rem/1.3 'Atkinson Hyperlegible',sans-serif;color:var(--paper-ink-2,#555b57)";
        t.append(sm);
      }
      tags.append(t);
      s.tagEl = t;
    }
    if (s.object) {
      s.base = s.object.position.clone();
      s.rot = s.object.rotation.clone();
    }
    s.k = 0;
  }

  // ---- placing: each element over its object's box, the tags above them
  let dirty = true,
    pcState = pc.state,
    goingSeen = false,
    errorSeen = pc.error;
  function place() {
    for (const s of specs) {
      if (s.id === "skip") continue; // (it shows itself where it likes, while it has the focus)
      if (s.off) {
        const off = s.off();
        s.el.style.display = off ? "none" : "";
        if (s.tagEl) s.tagEl.style.display = off ? "none" : "";
        if (off) continue;
      }
      const [x0, y0, x1, y1] = s.rect();
      const w = Math.max(4, x1 - x0),
        h = Math.max(4, y1 - y0);
      Object.assign(s.el.style, { left: x0 + "px", top: y0 + "px", width: w + "px", height: h + "px" });
      s.box = [x0, y0, w, h];
      if (s.tagEl) {
        if (s.tag.at === "right") {
          // (beside the object: the speaker's cable hangs below it and is cut and mended in front of the eye)
          const tw = s.tagEl.offsetWidth || 190;
          s.tagEl.style.left = (x1 + 14 + tw > innerWidth - 8 ? Math.max(8, x0 - 14 - tw) : x1 + 14) + "px"; // (and to its left where the window is too narrow)
          s.tagEl.style.top = Math.max(8, y0 + h * 0.5 - 24) + "px";
        } else {
          let y = y0 + h * 0.3 - 86;
          if (y < 8) y = y1 + 10; // (above, and below where there is no room)
          s.tagEl.style.left = x0 + w * 0.5 - 18 + "px";
          s.tagEl.style.top = y + "px";
        }
      }
    }
    dirty = false;
  }

  // ---- what is shown: pointed at or focused, the object rises and its tag appears; with the keyboard, its outline too
  let hovered = null,
    outlined = null;
  const showing = (s) => s === hovered || s.focused;
  function show(s) {
    if (s.tagEl) {
      const on = showing(s) && !(s.hideTag && s.hideTag()); // (a tag that would cover what its object is doing is not shown meanwhile)
      s.tagEl.style.opacity = on ? "1" : "0";
      s.tagEl.style.translate = on ? "0 0" : "0 6px";
      s.tagEl.style.transition = reduced() ? "none" : TR; // (asked each time)
    }
    if (showing(s) && s.sway && !reduced()) s.swayAt = performance.now();
    if (showing(s) && s.rock && !reduced()) s.swayAt = performance.now();
    if (s.id === "nav-donate") light.hoverDonate(showing(s));
    const key = specs.find((x) => x.focused && x.keyboard);
    if (key !== outlined) {
      outlined = key || null;
      const list = outlined ? (outlined.focusOn ? outlined.focusOn() : [outlined.object]) : [];
      outline.selectedObjects = list.flatMap((o) => (o ? meshes(o) : []));
      outline.enabled = outline.selectedObjects.length > 0;
    }
    invalidate();
  }
  for (const s of specs) if (s.el && s.kind === "button" && s.pressed) s.el.setAttribute("aria-pressed", String(!!s.pressed()));
  const sync = () => {
    for (const s of specs) if (s.hideTag) show(s);
    for (const s of specs) if (s.pressed) s.el.setAttribute("aria-pressed", String(!!s.pressed()));
  };
  light.onChange(sync);

  // ---- the lift and the sway, eased; true while anything is moving
  let last = performance.now();
  function tick(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    let busy = false;
    for (const s of specs) {
      if (!s.object || !s.base || s.frozen) continue; // (a frozen one is moved by gl/moves.js)
      const target = showing(s) ? 1 : 0;
      if (reduced()) s.k = target;
      else s.k += (target - s.k) * (1 - Math.exp(-dt / 0.1));
      if (Math.abs(target - s.k) < 0.002) s.k = target;
      else busy = true;
      if (s.lift) s.object.position.copy(s.base).addScaledVector(s.lift, s.k);
      if (s.swayAt) {
        const u = (now - s.swayAt) / 1400;
        if (u >= 1 || reduced()) {
          s.swayAt = 0;
          s.object.rotation.copy(s.rot);
        } else {
          s.object.rotation.z = s.rot.z + 0.09 * Math.exp(-3.2 * u) * Math.sin(u * 14);
          busy = true;
        }
      }
    }
    const going = !!(api.moves && api.moves.entering);
    if (pc.state !== pcState || going !== goingSeen || pc.error !== errorSeen) (pcState = pc.state), (goingSeen = going), (errorSeen = pc.error), (dirty = true); // (the screen and the keyboard are there to press only when the computer waits at its prompt, and not on the way into the console)
    if (busy || dirty) dirty = true;
    return busy;
  }

  // ---- the pointer: what is under it, as the scene has it
  const ray = new THREE.Raycaster(),
    ndc = new THREE.Vector2(),
    pickable = [...Object.values(objects), ...(snaps ? snaps.list : [])];
  function pick(e) {
    ndc.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2);
    ray.setFromCamera(ndc, cam);
    const hit = ray.intersectObjects(pickable, true).find((h) => shown(h.object) && !h.object.userData.noAO);
    if (!hit) return null;
    const mine = specs.filter((s) => s.object && s.object.getObjectById(hit.object.id));
    if (!mine.length) return null;
    // (the menu's words are one board: the word is the one the point is over)
    if (mine[0].object === objects.nav) {
      const x = objects.nav.worldToLocal(hit.point.clone()).x + 350;
      return mine.find((s) => s.word && x > words[s.word - 1][0] - 12 && x < words[s.word - 1][0] + words[s.word - 1][1] + 12) || null;
    }
    return mine[0];
  }
  const shown = (o) => {
    for (let a = o; a; a = a.parent) if (!a.visible) return false;
    return true;
  };
  let frame = 0,
    ev = null;
  canvas.addEventListener("pointermove", (e) => {
    if (api.hold) return; // (something is being dragged: what is pointed at stays)
    ev = e;
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      const s = ev && pick(ev);
      if (s === hovered) return;
      const was = hovered;
      hovered = s;
      canvas.style.cursor = s ? "pointer" : "";
      if (was) show(was);
      if (s) show(s);
    });
  });
  canvas.addEventListener("pointerleave", () => {
    ev = null; // (a move waiting for its frame is not to bring the highlight back)
    cancelAnimationFrame(frame);
    frame = 0;
    const was = hovered;
    hovered = null;
    canvas.style.cursor = "";
    if (was) show(was);
  });
  let down = null;
  canvas.addEventListener("pointerdown", (e) => (down = [e.clientX, e.clientY]));
  canvas.addEventListener("pointerup", (e) => {
    // (a click: the main button, let go where it was pressed)
    if (e.button !== 0 || !down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return;
    const s = pick(e);
    if (!s) return;
    if (e.ctrlKey || e.metaKey || e.shiftKey) {
      if (s.kind === "a") window.open(s.href, "_blank", "noopener");
      return;
    }
    s.el.click(); // (the element's own click: what a keyboard's Enter does)
  });
  addEventListener("resize", () => (dirty = true));

  const api = {
    moves: null, // (gl/moves.js, once it is made)
    hold: null, // (the id of what is being dragged: it stays the one pointed at)
    // a slider's controls (gl/hifi.js): what it gets and sets (0 to 1), its words, and its tooltip's; and its aria and tooltip said again
    bindSlider(id, impl) {
      const s = specs.find((x) => x.id === id);
      if (!s) return;
      s.slider.impl = impl;
      api.refresh(id);
    },
    refresh(id) {
      const s = specs.find((x) => x.id === id);
      if (!s) return;
      const i = s.slider && s.slider.impl;
      if (i) {
        s.el.setAttribute("aria-valuenow", String(Math.round(i.get() * 100)));
        s.el.setAttribute("aria-valuetext", i.text());
      }
      if (s.tagSmall && typeof s.tag.small === "function") s.tagSmall.textContent = s.tag.small();
    },
    toys: null, // (gl/toys.js, once the physics is up)
    rectOf,
    project: (v) => {
      const p = v.clone().project(cam);
      return [((p.x + 1) / 2) * innerWidth, ((1 - p.y) / 2) * innerHeight]; // (a point of the scene, on the screen)
    },
    freeze(id, on) {
      const s = specs.find((x) => x.id === id);
      if (s) {
        s.frozen = on;
        if (on) s.k = 0;
      }
    },
    base: (id) => specs.find((x) => x.id === id)?.base,
    rot: (id) => specs.find((x) => x.id === id)?.rot,
    specs,
    pickAt: (x, y) => pick({ clientX: x, clientY: y })?.id ?? null, // (for the checks: what is under a point)
    sync,
    place,
    tick,
    get dirty() {
      return dirty;
    },
    // for the debug panel and the checks
    setHover(id) {
      const was = hovered;
      hovered = specs.find((s) => s.id === id) || null;
      if (was) show(was);
      if (hovered) show(hovered);
    },
    focus: (id) => specs.find((s) => s.id === id)?.el.focus(),
    // the keyboard's ring and tag on one element without the keyboard (the debug panel's), or on none
    ring(id) {
      for (const s of specs) {
        if (s.forced) {
          s.forced = s.focused = s.keyboard = false;
          show(s);
        }
      }
      const s = specs.find((x) => x.id === id);
      if (s) {
        s.forced = s.focused = s.keyboard = true;
        show(s);
      }
    },
    boxes(on) {
      for (const s of specs) {
        s.el.style.opacity = on ? "0.7" : "0";
        s.el.style.outline = on ? "1px dashed #0ff" : "";
        s.el.style.background = on ? "rgba(0,255,255,.12)" : "none";
      }
    },
    mark: dirtyNow,
  };
  return api;
  function dirtyNow() {
    dirty = true;
  }
}
