// The opening moves of the scene (issue #160, ticket 12): picking a project object lifts it clear of the desk, turns it to face the reader, flies the camera in on it (it fills about
// half the window, the rest of the room dims), and hands over to its page through a cross-document view transition, as the former CSS room did: the object's own pixels,
// drawn alone into a picture and laid over where it is, carry the pair's `view-transition-name`, and the page's counterpart morphs from them. Coming back is the reverse: the new
// document starts with the object raised and the camera in, names that picture, and when the transition is over the object goes down and the camera out. Under reduced motion (and
// with a modified click, or a browser without cross-document view transitions) the link just opens, as it did in the CSS room.
// The pairs' names and which object has which move are in `MOVES`. The jar, the camera, the mug and the rack have a move of their own, the bin's papers bounce and the tie comes undone and falls.

import { THREE } from "./kit.js";

// object id (gl/links.js) -> its page, the pair's name, and how it faces the reader: the local axis of the face to show and the one that is its up
export const MOVES = {
  ledger: { page: "cloudbank.html", name: "cloudbank", object: "ledger", normal: [0, 0, 1], up: [0, 1, 0] },
  agenda: { page: "nutreek.html", name: "nutreek", object: "agenda", normal: [0, 0, 1], up: [0, 1, 0] },
  // (the cards come off the wall: they are pulled out of it along its normal, not up, and their tape stays on it)
  cards: { page: "social-contacts-sync.html", name: "scs", object: "cards", normal: [0, 0, 1], up: [0, 1, 0], out: true, tape: true },
  pager: { page: "asf-plugins.html", name: "asf", object: "pager", normal: [0, 0, 1], up: [0, 1, 0] },
  envelope: { page: "cupid.html", name: "cupid", object: "post", normal: [0, 0, 1], up: [0, 1, 0] },
  // (the rack stays: the unit that sticks out slides out of it, and is what rises)
  rack: { page: "homelab-control.html", name: "hlc", object: "rack", custom: "pull" },
  // (the mug spills instead of rising: it tips over, and its coffee floods the view)
  mug: { page: "donate.html", name: "puddle", object: "mug", custom: "spill" },
  // the camera ejects its print and the print is what rises; the jar's idea comes out of the glass and unfolds
  camera: { page: "about.html", name: "photo", object: "camera", custom: "shoot" },
  jar: { page: "planora.html", name: "planora", object: "jar", custom: "idea", ms: 1250 }, // (the idea comes out and unfolds: not to be hurried)
  // the note on the computer peels off its case and the sheet to write to Carlo opens on it (no page: the sheet is a dialog, site.js)
  note: { name: "sheet", object: "note", custom: "sheet" },
};
const FROM = "room:from"; // sessionStorage: the object the reader left by, for the way back
const ZOOM_FILL = 0.68; // how much of the window's height the object fills
const reduced = () => (window.reducedMotion ? window.reducedMotion() : matchMedia("(prefers-reduced-motion: reduce)").matches);
const ease = (k) => (k < 0.5 ? 2 * k * k : 1 - 2 * (1 - k) ** 2);
const smooth = (k) => k * k * (3 - 2 * k);
const clamp = (k) => Math.max(0, Math.min(1, k));
const file = (url) => new URL(url, location.href).pathname.split("/").pop() || "index.html";

export function moves({ scene, cam, renderer, canvas, objects, linkLayer, camera, invalidate, ratio, light, snaps, pc }) {
  // the photos pinned in the room: picked up, each rises and goes to About on itself (its picture morphs into About's photo)
  for (const g of snaps ? snaps.list : [])
    MOVES["photo-" + g.userData.photo] = { page: "about.html", name: "photo", object: "photo-" + g.userData.photo, obj: g, normal: [0, 0, 1], up: [0, 1, 0], out: true, before: () => window.PHOTOS.choose(g.userData.photo) };
  const dim = document.createElement("div");
  dim.className = "room-dim";
  dim.setAttribute("aria-hidden", "true");
  dim.style.cssText = "position:fixed;inset:0;z-index:9;pointer-events:none;opacity:0;background:radial-gradient(ellipse at center,rgba(0,0,0,0) 22%,rgba(0,0,0,.72) 100%)";
  document.body.append(dim);
  // the sheet the note opens (site.js builds it; the scene does not load styles.css, which has its look on the other pages)
  document.head.append(Object.assign(document.createElement("link"), { rel: "stylesheet", href: "gl/sheet.css" }));
  let proxy = null; // (the picture of the object, over it, that carries the pair's name)
  let last = null; // (the move the reader left by, as it was posed: what the way back from a page of this document puts back)
  let busy = false,
    arrivedAt = 0, // (when a way back began: for the checks)
    arrives = 0; // (which way back is the latest: an older one stops)
  const state = new Map(); // object id -> where it stands at rest

  const camDir = () => cam.position.clone().normalize();
  const screenUp = () => {
    const d = camDir();
    return cam.up.clone().addScaledVector(d, -cam.up.dot(d)).normalize();
  };
  // where an object ends up: lifted clear of the desk and turned so that its face, normal `n`, looks at the camera with its up on the screen's up
  function target(m) {
    const o = m.obj || objects[m.object];
    if (!m.rest && !state.has(m.object)) {
      linkLayer.freeze(m.id, true); // (its hover's lift is not to fight the move)
      state.set(m.object, { p: linkLayer.base(m.id).clone(), q: new THREE.Quaternion().setFromEuler(linkLayer.rot(m.id)) });
    }
    const rest = m.rest || state.get(m.object);
    o.position.copy(rest.p);
    o.quaternion.copy(rest.q);
    o.updateWorldMatrix(true, true);
    const box = new THREE.Box3();
    o.traverse((c) => c.isMesh && c.visible && !c.userData.noAO && !c.userData.proxy && box.expandByObject(c));
    const c0 = box.getCenter(new THREE.Vector3()),
      size = box.getSize(new THREE.Vector3());
    const n = new THREE.Vector3(...m.normal).applyQuaternion(rest.q).normalize(),
      u0 = new THREE.Vector3(...m.up).applyQuaternion(rest.q),
      b = u0.addScaledVector(n, -u0.dot(n)).normalize(),
      a = new THREE.Vector3().crossVectors(b, n);
    const d = camDir(),
      u = screenUp(),
      a2 = new THREE.Vector3().crossVectors(u, d);
    const src = new THREE.Matrix4().makeBasis(a, b, n),
      dst = new THREE.Matrix4().makeBasis(a2, u, d);
    const R = new THREE.Quaternion().setFromRotationMatrix(dst.multiply(src.transpose()));
    // rise by half its diagonal and a little more, so that turning it clears the desk and what stands beside it
    const lift = Math.hypot(size.x, size.y, size.z) / 2 + 24 + (m.extraLift || 0);
    // (the cards leave the wall out and up, so that they turn clear of the jar and what stands on the desk below them)
    return { rest, R, c0, lift, o, dir: m.out ? n.clone().add(new THREE.Vector3(0, 0, 0.8)).normalize() : new THREE.Vector3(0, 0, 1) };
  }
  // the cards' tape: it comes off the cards and stays on the wall, with a few torn bits of the sheets under it (put back when the cards are)
  let held = null;
  function tape(off) {
    const holder = objects.cards;
    if (!holder) return;
    if (off) {
      if (held) return;
      holder.updateWorldMatrix(true, false);
      const stay = new THREE.Group();
      holder.matrixWorld.decompose(stay.position, stay.quaternion, stay.scale);
      scene.add(stay);
      const strips = [];
      holder.traverse((c) => c.name === "tape" && strips.push(c));
      const torn = [[-14, -9], [-3, -12], [10, -10], [16, -1], [9, 3], [11, 11], [-2, 8], [-9, 13], [-17, 4], [-12, -2]];
      const shape = new THREE.Shape(torn.map(([x, y]) => new THREE.Vector2(x, y)));
      strips.forEach((t, i) => {
        stay.attach(t);
        for (const [dx, dy, a] of [[-26, 3, 0.4], [24, -2, 2.4]]) {
          const bit = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshStandardMaterial({ color: "#fbfbf6", roughness: 0.9, side: THREE.DoubleSide }));
          bit.position.set(t.position.x + dx * Math.cos(t.rotation.z) - dy * Math.sin(t.rotation.z), t.position.y + dx * Math.sin(t.rotation.z) + dy * Math.cos(t.rotation.z), 4.4);
          bit.rotation.z = a + i;
          bit.receiveShadow = true;
          stay.add(bit);
        }
      });
      held = { stay, strips, home: holder.children[0] };
    } else if (held) {
      for (const t of held.strips) held.home.attach(t);
      held.stay.traverse((c) => {
        c.geometry?.dispose();
        c.material?.dispose?.();
      });
      held.stay.removeFromParent();
      held = null;
      invalidate();
    }
  }
  // the object at progress p (0 rest, 1 posed): the rise in the first half, the turn in the second, as the CSS room's
  function pose(m, p) {
    const t = target(m), // (first: it puts the object back at rest, which is where its tape is left)
      rise = smooth(clamp(p / 0.5)),
      turn = smooth(clamp((p - 0.4) / 0.6));
    if (m.tape && p > 0) tape(true);
    const q = new THREE.Quaternion().slerpQuaternions(new THREE.Quaternion(), t.R, turn);
    const c1 = t.c0.clone().addScaledVector(t.dir, t.lift * rise);
    // (turned about its own middle)
    t.o.quaternion.copy(q).multiply(t.rest.q);
    t.o.position.copy(t.rest.p).sub(t.c0).applyQuaternion(q).add(c1);
    t.o.updateWorldMatrix(true, true);
    return t;
  }
  // the camera in on it: measured once, with the object posed, as the point that goes to the middle of the window and how far in the object fills ZOOM_FILL of its height
  function measure(m) {
    camera.reset();
    pose(m, 1);
    const [x0, y0, x1, y1] = linkLayer.rectOf(m.obj || objects[m.object]);
    const z = Math.min((ZOOM_FILL * innerHeight) / Math.max(1, y1 - y0), (0.6 * innerWidth) / Math.max(1, x1 - x0));
    return { z: Math.max(1, z), P: [(x0 + x1) / 2, (y0 + y1) / 2] };
  }
  const applyView = (v, p) => camera.set(1 + (v.z - 1) * p, v.P, p);
  const tween = (ms, step) =>
    new Promise((resolve) => {
      const t0 = performance.now();
      const frame = (now) => {
        const k = clamp((now - t0) / ms);
        step(k);
        invalidate();
        if (k < 1) requestAnimationFrame(frame);
        else resolve();
      };
      requestAnimationFrame(frame);
    });

  // ---- the picture of the object alone, with nothing behind it (a half-float target, read back and laid out in sRGB)
  function picture(m) {
    const o = m.obj || objects[m.object],
      rect = linkLayer.rectOf(o).map((v, i) => (i < 2 ? Math.floor(v) : Math.ceil(v)));
    const k = ratio(),
      W = Math.round(innerWidth * k),
      H = Math.round(innerHeight * k);
    const rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: 4 });
    const hidden = [];
    scene.children.forEach((c) => {
      if (c !== o && !c.isLight && !c.isLightProbe && c.visible) {
        c.visible = false;
        hidden.push(c);
      }
    });
    const bg = scene.background,
      was = renderer.getClearAlpha(),
      col = renderer.getClearColor(new THREE.Color());
    scene.background = null;
    renderer.setClearColor(0x000000, 0);
    const x = Math.max(0, Math.round(rect[0] * k)),
      y = Math.max(0, Math.round(rect[1] * k)),
      w = Math.min(W - x, Math.round((rect[2] - rect[0]) * k)),
      h = Math.min(H - y, Math.round((rect[3] - rect[1]) * k));
    let raw;
    try {
      renderer.setRenderTarget(rt);
      renderer.clear();
      renderer.render(scene, cam);
      renderer.setRenderTarget(null);
      raw = new Uint16Array(w * h * 4);
      renderer.readRenderTargetPixels(rt, x, H - y - h, w, h, raw);
    } finally {
      // (whatever fails, the room is left as it was found)
      renderer.setRenderTarget(null);
      scene.background = bg;
      renderer.setClearColor(col, was);
      for (const c of hidden) c.visible = true;
      rt.dispose();
    }
    const img = new ImageData(w, h),
      enc = (c) => 255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
    // (the box of what was drawn: an object's bounds, turned to face the reader, are larger than the object, and the picture is what its page's counterpart morphs from)
    let x0 = w,
      y0 = h,
      x1 = 0,
      y1 = 0;
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        const s = ((h - 1 - j) * w + i) * 4,
          d = (j * w + i) * 4,
          a = THREE.DataUtils.fromHalfFloat(raw[s + 3]);
        if (a > 0.02) {
          x0 = Math.min(x0, i);
          y0 = Math.min(y0, j);
          x1 = Math.max(x1, i + 1);
          y1 = Math.max(y1, j + 1);
        }
        // (read back premultiplied by the alpha it was drawn with: undone for the canvas)
        for (let c = 0; c < 3; c++) img.data[d + c] = a > 0.001 ? Math.min(255, enc(THREE.DataUtils.fromHalfFloat(raw[s + c]) / a)) : 0;
        img.data[d + 3] = 255 * Math.min(1, a);
      }
    if (x1 <= x0 || y1 <= y0) (x0 = 0), (y0 = 0), (x1 = w), (y1 = h);
    const cv = document.createElement("canvas");
    cv.width = x1 - x0;
    cv.height = y1 - y0;
    cv.getContext("2d").putImageData(img, -x0, -y0, x0, y0, x1 - x0, y1 - y0);
    cv.style.cssText = `position:fixed;left:${(x + x0) / k}px;top:${(y + y0) / k}px;width:${(x1 - x0) / k}px;height:${(y1 - y0) / k}px;pointer-events:none;z-index:11`;
    return cv;
  }
  // the object as posed, once more (the way back from its page morphs into it: gl/shell.js)
  const repicture = (id) => putPicture(last && last.id === id ? last : { ...MOVES[id], id });
  // the coffee that floods the view is the spill's picture (it carries the pair's name); the page has it, and the mug stays tipped
  const dropCover = () => {
    if (spilled && spilled.cover) {
      spilled.cover.remove();
      spilled.cover = null;
    }
  };
  // the way back from a move of its own (the print, the idea): the posed thing comes down, the camera goes out, and what the move made is taken away
  async function down() {
    const mm = last;
    last = null;
    if (!mm || mm.custom === "spill") return false;
    await back(mm);
    refill();
    return true;
  }
  function putPicture(m) {
    removePicture();
    proxy = picture(m);
    proxy.style.viewTransitionName = m.name;
    document.body.append(proxy);
  }
  function removePicture() {
    if (proxy) proxy.remove();
    proxy = null;
  }

  // ---- the mug: it tips over towards the reader about the back edge of its foot (0.55 s, gathering speed), a puddle spreads where it lies, and a circle of coffee spreads over the
  // whole view from the puddle (0.7 s), which carries the pair's name: Donate's page shows it shrinking into its spill
  let spilled = null; // (what the spill put in the room, to take away again)
  async function spill() {
    const o = objects.mug;
    linkLayer.freeze("mug", true);
    const p0 = linkLayer.base("mug").clone(),
      q0 = new THREE.Quaternion().setFromEuler(linkLayer.rot("mug"));
    const d = new THREE.Vector3(0.15, 1, 0).normalize(), // (it goes over away from the reader, its mouth to the back: what is in it is not seen, as it is not poured out of it)
      Rm = 62;
    const pivot = p0.clone().addScaledVector(d, Rm); // (the edge of its foot it tips over, on the side it falls to: the rest of it goes up and over)
    pivot.z = 0;
    const axis = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 0, 1), d).normalize();
    // the coffee: it spreads in a puddle under the mouth that is not a circle (its edge wavers, and it is glossy, as a liquid is)
    const coffee = new THREE.MeshPhysicalMaterial({ color: "#3d200d", roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05, transparent: true, opacity: 0.94 });
    const blob = new THREE.CircleGeometry(1, 48),
      bp = blob.attributes.position;
    for (let i = 1; i < bp.count; i++) {
      const a = Math.atan2(bp.getY(i), bp.getX(i)),
        wob = 1 + 0.2 * Math.sin(a * 3 + 1.3) + 0.12 * Math.sin(a * 5 + 0.4) + 0.07 * Math.sin(a * 9 + 2.2);
      bp.setXY(i, bp.getX(i) * wob, bp.getY(i) * wob);
    }
    const puddle = new THREE.Mesh(blob, coffee);
    puddle.position.copy(p0).addScaledVector(d, Rm + 70);
    puddle.position.z = 0.7;
    puddle.scale.setScalar(0.01);
    puddle.userData.noAO = true;
    puddle.rotation.z = Math.random() * 6.28;
    scene.add(puddle);
    spilled = { puddle };
    await tween(850, (k) => {
      const fall = clamp(k / 0.6) ** 2,
        q = new THREE.Quaternion().setFromAxisAngle(axis, (Math.PI / 2) * fall);
      o.quaternion.copy(q).multiply(q0);
      o.position.copy(p0).sub(pivot).applyQuaternion(q).add(pivot);
      puddle.scale.setScalar(Math.max(0.01, 92 * smooth(clamp((k - 0.4) / 0.6))));
    });
    // the coffee over the view, from the puddle's middle
    const [px, py] = linkLayer.project ? linkLayer.project(puddle.position) : [innerWidth / 2, innerHeight / 2];
    const cover = document.createElement("div");
    cover.className = "coffee-cover";
    cover.setAttribute("aria-hidden", "true");
    cover.style.cssText = `position:fixed;inset:0;z-index:90;pointer-events:none;background:radial-gradient(circle at ${px}px ${py}px,#6b3d20,#4a2a16 55%,#3a2010);filter:brightness(${document.documentElement.classList.contains("lights-off") ? 0.4 : 1})`;
    document.body.append(cover);
    spilled.cover = cover;
    await cover.animate([{ clipPath: `circle(0px at ${px}px ${py}px)` }, { clipPath: `circle(${Math.hypot(innerWidth, innerHeight)}px at ${px}px ${py}px)` }], { duration: 600, delay: 50, easing: "cubic-bezier(.55,0,.8,.4)", fill: "forwards" }).finished;
    cover.style.viewTransitionName = "puddle";
  }
  // ---- the camera: its flash goes off and a print slides out of its front; the print is what then rises, turns and flies in on
  let made = []; // (what a move put in the room, to take away again)
  function makePrint() {
    const g = new THREE.Group(),
      card = new THREE.Mesh(new THREE.BoxGeometry(58, 72, 1.2), new THREE.MeshStandardMaterial({ color: "#f6f3ea", roughness: 0.8 })),
      photo = new THREE.Mesh(new THREE.PlaneGeometry(48, 46), new THREE.MeshStandardMaterial({ color: "#26302c", roughness: 0.4 }));
    photo.position.set(0, 6, 0.65);
    g.add(card, photo);
    return g;
  }
  async function shoot(m) {
    const cam3 = objects.camera;
    cam3.updateWorldMatrix(true, false);
    light.flash();
    window.CRT?.shutter?.();
    setTimeout(() => window.CRT?.eject?.(0.5), 200);
    const shot = snaps && snaps.take(); // (the next photo, which leaves its place if it is out)
    const print = (shot && snaps.print(shot)) || makePrint();
    const from = cam3.localToWorld(new THREE.Vector3(0, -62, 14)),
      to = cam3.localToWorld(new THREE.Vector3(0, -134, 3));
    print.position.copy(from);
    print.quaternion.copy(cam3.getWorldQuaternion(new THREE.Quaternion()));
    scene.add(print);
    made.push(print);
    // (out of its slot straight, at the slot's height, and down to rest only once it is clear of the case)
    await tween(700, (k) => {
      const out = smooth(clamp(k / 0.7)),
        down = smooth(clamp((k - 0.7) / 0.3));
      print.position.set(from.x + (to.x - from.x) * out, from.y + (to.y - from.y) * out, from.z + (to.z - from.z) * down);
    });
    return { ...m, obj: print, rest: { p: print.position.clone(), q: print.quaternion.clone() }, normal: [0, 0, 1], up: [0, 1, 0], extraLift: 60 };
  }
  // ---- the note on the computer: it peels off the case (out and up, the camera in on it), and is put back when the sheet it opened is closed
  let noteHome = null;
  function peelNote(m) {
    const note = objects.pc.getObjectByName("note");
    noteHome = note.parent;
    scene.attach(note); // (where it is in the room, now a thing of its own)
    note.userData.away = true; // (the fan leaves it alone: gl/lighting.js)
    const n = note.geometry.attributes.normal;
    return { ...m, obj: note, rest: { p: note.position.clone(), q: note.quaternion.clone() }, normal: [n.getX(0), n.getY(0), n.getZ(0)], up: [0, 0, 1], out: true };
  }
  function noteBack() {
    if (!noteHome) return;
    const note = objects.pc.getObjectByName("note") || scene.getObjectByName("note");
    noteHome.add(note);
    note.position.set(0, 0, 0);
    note.quaternion.identity();
    note.userData.away = false;
    noteHome = null;
    invalidate();
  }
  // a slip of paper that was folded small and put in a jar: a little crumpled, its creases catching the light (a few waves and sharp folds, laid in its thickness)
  // `x0` is where the middle of this piece is along the whole slip (the hinge at 0): the two halves are one sheet, so what is done to a place depends on where it is on the
  // slip and not on which half it is on, and they meet without a seam; the end with the name (at -96 to -50) is smoothed out, so that it reads, and the rest is crumpled
  function crumpled(w, h, d, x0) {
    const NX = 15,
      NY = 5,
      geo = new THREE.BoxGeometry(w, h, d, NX, NY, 1),
      p = geo.attributes.position;
    // (random, but the same for the same place, so that the vertices a face and its edge share stay together)
    const rnd = (x, y, k) => {
      const v = Math.sin(x * 12.9898 + y * 78.233 + k * 37.719) * 43758.5453;
      return v - Math.floor(v) - 0.5;
    };
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i),
        y = p.getY(i);
      const gx = x + x0,
        k = 0.18 + 0.82 * smooth(clamp((gx + 70) / 70)),
        edge = Math.abs(x) > w / 2 - 0.01 || Math.abs(y) > h / 2 - 0.01,
        oy = y;
      if (!edge) {
        // the grid shaken: no two facets alike
        x += (w / NX) * 0.8 * k * rnd(gx, oy, 1);
        y += (h / NY) * 0.8 * k * rnd(gx, oy, 2);
      }
      // a fold or two across it, running where they please, and the rest each place's own
      const fold = (a, b, c) => Math.abs(Math.sin((gx * a + oy * b) * 0.1 + c)) - 0.5;
      const z = 1.6 * fold(0.9, 0.5, 0.7) + 1.2 * fold(-0.4, 1.1, 2.1) + 3.2 * rnd(gx, oy, 3) + 1.4 * rnd(Math.round(gx / 12), Math.round(oy / 9), 4);
      p.setXYZ(i, x, y, p.getZ(i) + z * 0.8 * k);
    }
    const flat = geo.toNonIndexed(); // (so each facet has its own normal: creases, not a swell)
    flat.computeVertexNormals();
    geo.dispose();
    return flat;
  }
  // ---- the jar: its idea, folded among the slips, is taken out (above the glass), turned to face the reader, and unfolds
  function idea(m) {
    const mesh = objects.jar.getObjectByName("idea");
    mesh.updateWorldMatrix(true, false);
    const hinge = new THREE.Matrix4().multiplyMatrices(mesh.matrixWorld, new THREE.Matrix4().makeTranslation(48, 0, 0)),
      p = new THREE.Vector3(),
      q = new THREE.Quaternion();
    hinge.decompose(p, q, new THREE.Vector3());
    const g = new THREE.Group(),
      half = (material, x0) => new THREE.Mesh(crumpled(96, 32, 1.4, x0), material),
      a = half(mesh.material, -48);
    a.position.set(-48, 0, 0);
    const pivot = new THREE.Group(),
      b = half(new THREE.MeshStandardMaterial({ color: "#fbf6e8", roughness: 0.85 }), 48); // (the colour of the face the other half has)
    b.position.set(48, 0, 0);
    pivot.add(b);
    g.add(a, pivot);
    g.position.copy(p);
    g.quaternion.copy(q);
    mesh.visible = false;
    scene.add(g);
    made.push(g);
    const during = (pr) => {
      const th = Math.PI * (1 - smooth(clamp((pr - 0.4) / 0.5)));
      pivot.rotation.y = th;
      pivot.position.z = -1.4 * (th / Math.PI);
    };
    during(0);
    return { ...m, obj: g, rest: { p: g.position.clone(), q: g.quaternion.clone() }, normal: [0, 0, 1], up: [0, 1, 0], extraLift: 200, during };
  }
  // ---- the rack: the unit that sticks out slides forward out of it (0.35 s), in a group of its own, and is what then rises, out and up, clear of the rack; back, it slides in again
  let pulled = null; // (the unit out of the rack: its group, and where in the rack it goes back)
  async function pull(m) {
    stow();
    linkLayer.freeze("rack", true);
    objects.rack.position.copy(linkLayer.base("rack")); // (pointed at, it had risen)
    const unit = objects.rack.getObjectByName("rack-unit");
    unit.updateWorldMatrix(true, false);
    const g = new THREE.Group();
    unit.getWorldPosition(g.position);
    unit.getWorldQuaternion(g.quaternion);
    scene.add(g);
    pulled = { g, unit, home: unit.parent, at: unit.position.clone(), q: unit.quaternion.clone() };
    g.attach(unit);
    const from = g.position.clone(),
      to = new THREE.Vector3(0, -100, 0).applyQuaternion(g.quaternion).add(from); // (100 px: the back of its case is then well clear of the rack's front)
    const slide = (a, b) => tween(350, (k) => g.position.lerpVectors(a, b, smooth(k)));
    await slide(from, to);
    return { ...m, obj: g, rest: { p: to, q: g.quaternion.clone() }, normal: [0, -1, 0], up: [0, 0, 1], out: true, extraLift: 60, after: () => slide(to, from) };
  }
  // the unit back in the rack, at once
  function stow() {
    if (!pulled) return;
    const { g, unit, home, at, q } = pulled;
    pulled = null;
    home.add(unit);
    unit.position.copy(at);
    unit.quaternion.copy(q);
    g.removeFromParent();
    linkLayer.freeze("rack", false);
    invalidate();
  }
  // the room as it was: the mug up, the puddle and the coffee gone
  function refill() {
    noteBack();
    stow();
    const i = objects.jar.getObjectByName("idea");
    const free = (o) =>
      o.traverse((c) => {
        c.geometry?.dispose();
        for (const mat of [].concat(c.material || []))
          if (mat !== i?.material && !mat.userData.shared) {
            // (the idea's own paper is the jar's, and the photos' card and tape are every print's)
            mat.map?.dispose();
            mat.dispose();
          }
      });
    for (const o of made) {
      o.removeFromParent();
      free(o);
    }
    made = [];
    if (i) i.visible = true;
    if (!spilled) return;
    spilled.puddle.removeFromParent();
    free(spilled.puddle);
    spilled.cover?.remove();
    spilled = null;
    const o = objects.mug;
    o.position.copy(linkLayer.base("mug"));
    o.quaternion.setFromEuler(linkLayer.rot("mug"));
    linkLayer.freeze("mug", false);
    invalidate();
  }

  // the object (made, for the camera's print and the jar's idea) up, turned, the camera in and the room dimmed (0.7 s); what it is, for the picture
  async function rise(id) {
    const m = MOVES[id];
    let mm = { ...m, id };
    if (m.custom === "shoot") mm = await shoot(mm);
    else if (m.custom === "idea") mm = idea(mm);
    else if (m.custom === "sheet") mm = peelNote(mm);
    else if (m.custom === "pull") mm = await pull(mm);
    mm.during?.(1);
    const v = measure(mm);
    mm.during?.(0);
    pose(mm, 0);
    await tween(m.ms || 700, (k) => {
      const p = ease(k);
      mm.during?.(p);
      pose(mm, p);
      applyView(v, p);
      dim.style.opacity = String(0.8 * p);
    });
    mm.v = v; // (how far the camera is in, for the way back from the sheet)
    return mm;
  }

  // ---- the old computer's console: while it waits at its prompt, a few keys go down ("tty", each with its click), then the screen takes the whole window: a picture of the glass, as it is, is laid over
  // it carrying the pair's name (`crt`), and terminal.html's screen morphs from it, as the CSS room's did. Under reduced motion, or without cross-document view transitions, the page just opens.
  let entering = false,
    keys = [];
  // the room as it was, the way in over (the page came back from the cache, or did not open): nothing typed, nothing inert, no picture, the button reachable again
  function stayed() {
    keys.forEach(clearTimeout);
    keys = [];
    entering = false;
    busy = false;
    document.body.inert = false;
    removePicture();
    pc.resync();
    linkLayer.mark();
    invalidate();
  }
  // the glass's picture: the canvas of the screen put on the glass as the reader sees it, its four corners where they are on the window (the picture is the box round them, the rest clear)
  function screenPicture() {
    const glass = objects.pc.getObjectByName("screen-glass");
    glass.geometry.computeBoundingBox();
    const bb = glass.geometry.boundingBox,
      y = (bb.min.y + bb.max.y) / 2,
      at = (x, z) => linkLayer.project(glass.localToWorld(new THREE.Vector3(x, y, z))),
      tl = at(bb.min.x, bb.max.z),
      tr = at(bb.max.x, bb.max.z),
      bl = at(bb.min.x, bb.min.z),
      br = at(bb.max.x, bb.min.z);
    const xs = [tl[0], tr[0], bl[0], br[0]],
      ys = [tl[1], tr[1], bl[1], br[1]],
      x0 = Math.max(0, Math.min(...xs)),
      y0 = Math.max(0, Math.min(...ys)),
      x1 = Math.min(innerWidth, Math.max(...xs)),
      y1 = Math.min(innerHeight, Math.max(...ys)),
      k = Math.min(ratio(), 2);
    const cv = document.createElement("canvas");
    cv.width = Math.max(1, Math.round((x1 - x0) * k));
    cv.height = Math.max(1, Math.round((y1 - y0) * k));
    const g = cv.getContext("2d");
    // (the screen's canvas, W by H, to the glass: the affine map from its top left, top right and bottom left corners)
    const W = pc.canvas.width,
      H = pc.canvas.height;
    g.setTransform((k * (tr[0] - tl[0])) / W, (k * (tr[1] - tl[1])) / W, (k * (bl[0] - tl[0])) / H, (k * (bl[1] - tl[1])) / H, k * (tl[0] - x0), k * (tl[1] - y0));
    g.drawImage(pc.canvas, 0, 0);
    cv.style.cssText = `position:fixed;left:${x0}px;top:${y0}px;width:${x1 - x0}px;height:${y1 - y0}px;pointer-events:none;z-index:11;view-transition-name:crt`;
    return cv;
  }
  async function enterConsole() {
    if (busy || entering || pc.state !== "ready" || pc.error || pc.fried()) return;
    if (reduced() || !("onpagereveal" in window)) {
      location.href = "terminal.html";
      return;
    }
    entering = true;
    busy = true;
    focused = document.activeElement;
    document.body.inert = true;
    "tty".split("").forEach((c, i) =>
      keys.push(
        setTimeout(() => {
          if (!entering) return;
          pc.type(c);
          window.CRT?.key?.();
          invalidate();
        }, 60 * i),
      ),
    );
    await new Promise((r) => setTimeout(r, 300));
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); // (the last key drawn)
    if (!entering) return;
    removePicture();
    proxy = screenPicture();
    document.body.append(proxy);
    location.href = "terminal.html";
    // (the page did not open, cancelled or refused: the room is as it was, and still there to use)
    setTimeout(() => entering && !document.hidden && (stayed(), focused?.isConnected && focused.focus({ preventScroll: true })), 4000);
  }

  // ---- the way out
  let focused = null; // (what had the focus, for when the room comes back from the cache)
  async function leave(spec, href) {
    const m = MOVES[spec.id];
    if (busy) return;
    window.dispatchEvent(new CustomEvent("room-leave", { detail: { id: spec.id, href, name: m.name } })); // (the shell loads the page while the move plays: gl/shell.js)
    if (m.custom === "sheet") return sheet();
    m.before?.(); // (a photo picked up: it developed long ago)
    busy = true;
    focused = document.activeElement;
    document.body.inert = true;
    try {
      sessionStorage.setItem(FROM, JSON.stringify({ id: spec.id, at: Date.now() }));
    } catch (e) {}
    const guard = setTimeout(() => (location.href = href), 2400); // (whatever happens)
    last = null;
    if (m.custom === "spill") {
      await spill();
      clearTimeout(guard);
      location.href = href;
      return;
    }
    const mm = await rise(spec.id);
    last = mm;
    invalidate();
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); // (a frame drawn with it posed)
    putPicture(mm);
    clearTimeout(guard);
    location.href = href;
  }

  // the pencil of the sheet's buttons (gl/sheet.css): strokes laid in each, new ones at random each time it is pointed at or has the focus (a row at a time, back and forth, each its own
  // length, slant, strength and moment)
  function pencil(root) {
    root.querySelectorAll(".btn, .close").forEach((btn) => {
      if (btn.querySelector(".pencil")) return;
      const rows = btn.classList.contains("close") ? 6 : 8,
        p = document.createElement("span");
      p.className = "pencil";
      p.setAttribute("aria-hidden", "true");
      p.style.setProperty("--n", rows);
      const strokes = [];
      for (let k = 0; k < rows; k++) strokes.push(p.appendChild(document.createElement("i")));
      const lay = () =>
        strokes.forEach((s, k) => {
          const rnd = Math.random;
          s.style.cssText = `--k:${k};--r:${(rnd() * 5 - 2.5).toFixed(2)}deg;--d:${Math.round((k + rnd() * 3) * 45)}ms;--w:${(0.86 + rnd() * 0.2).toFixed(2)};--o:${(0.78 + rnd() * 0.22).toFixed(2)};--from:${rnd() < 0.5 ? "left" : "right"}`;
        });
      lay();
      btn.addEventListener("pointerenter", lay);
      btn.addEventListener("focus", lay);
      btn.prepend(p);
    });
  }
  // the sheet is built by site.js each time it is opened (from this note, from the reduced-motion link, from `#write`): the strokes go into its buttons whenever it is
  function watchSheet() {
    const d = document.querySelector(".sheet-dialog"),
      inner = d && d.querySelector(".sheet");
    if (!inner) return false;
    new MutationObserver(() => pencil(d)).observe(inner, { childList: true });
    pencil(d);
    return true;
  }
  if (!watchSheet()) addEventListener("DOMContentLoaded", watchSheet);
  // ---- the note's way out: it peels off and rises, and its picture morphs into the sheet (a view transition in this document, as the CSS room's note did), which opens on the room;
  // closing the sheet, however it is closed, puts the note back on the computer and the camera out
  async function sheet() {
    busy = true;
    focused = document.activeElement;
    document.body.inert = true;
    const dlg = document.querySelector(".sheet-dialog"),
      opener = document.querySelector(".thing.sticky");
    let mm;
    try {
      mm = await rise("note");
      invalidate();
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      putPicture(mm);
    } catch (e) {
      document.body.inert = false;
      busy = false;
      noteBack();
      throw e;
    }
    if (!opener || !dlg) return back(mm);
    const paper = () => dlg.querySelector(".sheet");
    const open = () => {
      if (proxy) {
        proxy.style.viewTransitionName = "";
        proxy.style.visibility = "hidden";
      }
      document.body.inert = false;
      opener.click(); // (site.js opens the sheet)
      if (!dlg.open) back(mm); // (and if it did not, the room is not left zoomed)
      if (paper()) paper().style.viewTransitionName = "sheet";
    };
    dlg.addEventListener("close", () => back(mm), { once: true });
    // (the handwriting is in before the sheet is drawn in the transition, or it would jump when it came)
    await Promise.race([document.fonts.load("700 1em Caveat"), new Promise((r) => setTimeout(r, 500))]).catch(() => {});
    proxy.style.viewTransitionName = "sheet";
    if (document.startViewTransition) {
      const t = document.startViewTransition(open);
      t.finished.finally(() => paper() && (paper().style.viewTransitionName = ""));
    } else open();
  }
  async function back(mm) {
    removePicture();
    await tween(700, (k) => {
      const p = 1 - ease(k);
      pose(mm, p);
      applyView(mm.v, p);
      dim.style.opacity = String(0.8 * p);
    });
    await mm.after?.(); // (the rack's unit slides in again)
    camera.reset();
    noteBack();
    dim.style.opacity = "0";
    busy = false;
    document.body.inert = false;
    if (focused?.isConnected) focused.focus({ preventScroll: true });
    focused = null;
    invalidate();
  }

  // ---- the way back: the new document starts with the object posed and the camera in, names its picture, and puts it down when the transition is over
  // `by`, the object's id, when the page was a frame of this document (gl/shell.js) and there was no other document to come from
  function arrive(by, hold = 500) {
    if (reduced() || !("navigation" in window)) return false;
    const from = !by && navigation.activation && navigation.activation.from;
    let left = by ? { id: by } : null;
    if (!by)
      try {
        left = JSON.parse(sessionStorage.getItem(FROM));
      } catch (er) {}
    if (!by && (!from || !left || Date.now() - left.at > 3600000)) return false;
    const m = MOVES[left.id];
    if (!m || m.custom || (!by && file(from.url) !== m.page)) return false; // (the customs are made again by the click, not on the way back)
    const mm = { ...m, id: left.id };
    arrivedAt = performance.now();
    const run = ++arrives; // (a later arrival or restore() makes this one stop: the room is kept now, and comes back more than once)
    const v = measure(mm);
    applyView(v, 1);
    dim.style.opacity = "0.8";
    invalidate();
    busy = true; // (a click on another object while it plays would start its move on top of this one)
    document.body.inert = true;
    // (the room is drawn like that, with nothing between the page it came from and it; after a moment the object goes down and the camera out)
    setTimeout(async () => {
      if (run !== arrives) return;
      await tween(700, (k) => {
        if (run !== arrives) return;
        const p = 1 - ease(k);
        pose(mm, p);
        applyView(v, p);
        dim.style.opacity = String(0.8 * p);
      });
      if (run !== arrives) return;
      camera.reset();
      pose(mm, 0);
      if (mm.tape) tape(false);
      linkLayer.freeze(mm.id, false);
      busy = false;
      document.body.inert = false;
      invalidate();
    }, hold);
    return true;
  }
  // the back/forward cache brings the room back as it was left: the object down, the camera out, the page not inert
  function restore() {
    arrives++;
    stayed(); // (what went down at the prompt on the way into the console is not there when the room comes back, and the room is as the console left it)
    refill();
    camera.reset();
    restoreTie();
    binRunning = false;
    binRun++;
    for (const o of [objects.bin]) o.traverse((c) => c.name === "paper" && c.userData.z0 !== undefined && (c.position.z = c.userData.z0));
    // (once the buttons are laid out again: the one that had the focus may have been hidden while the way in played)
    const was = focused;
    setTimeout(() => was?.isConnected && was.focus({ preventScroll: true }), 80);
    focused = null;
    for (const [id, m] of Object.entries(MOVES))
      if (!m.custom && state.has(m.object)) {
        pose({ ...m, id }, 0);
        if (m.tape) tape(false);
        linkLayer.freeze(id, false);
      }
    dim.style.opacity = "0";
    invalidate();
  }

  // ---- the bin: the papers in it jump and bounce, each its own height and moment, and settle (gravity, and a bounce that keeps less than half of its speed)
  let binRunning = false,
    binRun = 0; // (a run's own number: a loop that is not the latest stops, as one left running while the page was in the cache would)
  function bounceBin() {
    if (binRunning) return; // (a second click on the way out would start the loop again from the height of the first)
    binRunning = true;
    const run = ++binRun;
    const papers = [];
    objects.bin.traverse((o) => o.name === "paper" && papers.push({ o, z0: (o.userData.z0 ??= o.position.z), v: 160 + Math.random() * 190, z: 0, at: Math.random() * 0.12, done: false }));
    const g = 1100;
    let last = performance.now();
    const t0 = last;
    const step = (now) => {
      if (run !== binRun) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      let moving = false;
      for (const p of papers) {
        if (p.done || (now - t0) / 1000 < p.at) {
          moving = moving || !p.done;
          continue;
        }
        p.v -= g * dt;
        p.z += p.v * dt;
        if (p.z <= 0) {
          p.z = 0;
          p.v = Math.abs(p.v) > 60 ? -p.v * 0.45 : 0;
          if (!p.v) p.done = true;
        }
        p.o.position.z = p.z0 + p.z;
        p.o.rotation.x += 0.04 * Math.sign(p.v);
        moving = true;
      }
      invalidate();
      if (moving) requestAnimationFrame(step);
      else {
        for (const p of papers) p.o.position.z = p.z0;
        binRunning = false;
      }
    };
    requestAnimationFrame(step);
  }

  // ---- the tie: the knot runs out and flattens, and the tie slides off the armrest and falls to the floor, turning over to lie flat, with a small bounce
  // a knot comes undone by running out: it stretches down the cloth and flattens into the ribbon it is made of (its top stays where the neck comes out; 0 is done up, 1 undone)
  const loosen = (knot, u) => {
    const sz = 1 + 1.4 * u,
      sy = 1 - 0.7 * u;
    knot.scale.set(1 - 0.15 * u, sy, sz);
    knot.position.set(0, 27 * (sy - 1), 14 * (sz - 1));
  };
  let tieOff = false,
    tieRun = 0;
  function restoreTie() {
    if (!tieOff) return;
    tieOff = false;
    tieRun++;
    const t = objects.tie;
    t.position.copy(linkLayer.base("tie"));
    t.quaternion.setFromEuler(linkLayer.rot("tie"));
    loosen(t.getObjectByName("knot"), 0);
    linkLayer.freeze("tie", false);
    invalidate();
  }
  function untieTie() {
    if (tieOff) return;
    tieOff = true;
    const run = ++tieRun;
    linkLayer.freeze("tie", true); // (the sway of a pointer that has just left it would turn it while it falls)
    const t = objects.tie,
      knot = t.getObjectByName("knot");
    const p0 = linkLayer.base("tie").clone(),
      q0 = new THREE.Quaternion().setFromEuler(linkLayer.rot("tie")),
      floor = -560 + 4; // (the floor's height)
    const out = new THREE.Vector3(1, -1, 0).normalize(), // (away from the chair, towards the reader's side, as it hangs on the outer side of the arm)
      axis = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 0, 1), out).normalize();
    let vz = 0,
      z = 0,
      d = 0,
      turn = 0,
      landed = false;
    const t0 = performance.now();
    let last = t0;
    const step = (now) => {
      if (run !== tieRun) return;
      const dt = Math.min(0.05, (now - last) / 1000),
        el = (now - t0) / 1000;
      last = now;
      if (el < 0.4) {
        // (the knot runs out down the cloth, and the tie shivers)
        loosen(knot, smooth(el / 0.4));
        t.rotation.z += Math.sin(el * 60) * 0.004;
      } else {
        loosen(knot, 1);
        vz -= 1500 * dt;
        z += vz * dt;
        d += 70 * dt;
        turn = Math.min(Math.PI / 2, turn + (1.6 + Math.abs(vz) / 500) * dt);
        // (the origin of it, at the arm, lands on the floor only when it lies flat: the blade is 262 long)
        const lowest = p0.z + z - (1 - turn / (Math.PI / 2)) * 262;
        if (lowest <= floor) {
          z = floor + (1 - turn / (Math.PI / 2)) * 262 - p0.z;
          if (Math.abs(vz) > 120) vz = -vz * 0.3;
          else {
            vz = 0;
            landed = true;
          }
        }
        t.position.set(p0.x + out.x * d, p0.y + out.y * d, p0.z + z);
        t.quaternion.copy(new THREE.Quaternion().setFromAxisAngle(axis, turn)).multiply(q0);
      }
      invalidate();
      if (!landed || turn < Math.PI / 2) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
    // ((the page is left on 1.3 s after: the tie put back by the way back, a fresh room)
  }

  return {
    untieTie,
    bounceBin,
    get arrivedAt() {
      return arrivedAt;
    },
    leave,
    enterConsole,
    get entering() {
      return entering;
    },
    arrive,
    restore,
    removePicture,
    repicture,
    dropCover,
    down,
    // for the debug panel: a move without leaving, and the way back
    async play(id) {
      if (MOVES[id].custom === "spill") return spill();
      if (MOVES[id].custom) return rise(id);
      const m = { ...MOVES[id], id },
        v = measure(m);
      pose(m, 0);
      await tween(700, (k) => {
        pose(m, ease(k));
        applyView(v, ease(k));
        dim.style.opacity = String(0.8 * ease(k));
      });
    },
    async undo(id) {
      if (MOVES[id].custom) {
        refill();
        camera.reset();
        dim.style.opacity = "0";
        invalidate();
        return;
      }
      const m = { ...MOVES[id], id },
        v = measure(m);
      await tween(700, (k) => {
        pose(m, 1 - ease(k));
        applyView(v, 1 - ease(k));
        dim.style.opacity = String(0.8 * (1 - ease(k)));
      });
      camera.reset();
      pose(m, 0);
      if (m.tape) tape(false);
      linkLayer.freeze(id, false);
      invalidate();
    },
    can: (id) => !!MOVES[id],
  };
}
