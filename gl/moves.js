// The opening moves of the scene (issue #160, ticket 12): picking a project object lifts it clear of the desk, turns it to face the reader, flies the camera in on it (it fills about
// half the window, the rest of the room dims), and hands over to its page through a cross-document view transition, as the CSS room's morph.js does: the object's own pixels,
// drawn alone into a picture and laid over where it is, carry the pair's `view-transition-name`, and the page's counterpart morphs from them. Coming back is the reverse: the new
// document starts with the object raised and the camera in, names that picture, and when the transition is over the object goes down and the camera out. Under reduced motion (and
// with a modified click, or a browser without cross-document view transitions) the link just opens, as it does in the CSS room.
// The pairs are morph.js's PAIRS; which object has which move is `MOVES`. What is not here yet: the moves of the jar, the camera, the mug, the bin and the tie (12b).

import { THREE } from "./kit.js";

// object id (gl/links.js) -> its page, the pair's name, and how it faces the reader: the local axis of the face to show and the one that is its up
export const MOVES = {
  ledger: { page: "cloudbank.html", name: "cloudbank", object: "ledger", normal: [0, 0, 1], up: [0, 1, 0] },
  agenda: { page: "nutreek.html", name: "nutreek", object: "agenda", normal: [0, 0, 1], up: [0, 1, 0] },
  cards: { page: "social-contacts-sync.html", name: "scs", object: "cards", normal: [0, 0, 1], up: [0, 1, 0] },
  pager: { page: "asf-plugins.html", name: "asf", object: "pager", normal: [0, 0, 1], up: [0, 1, 0] },
  envelope: { page: "cupid.html", name: "cupid", object: "post", normal: [0, 0, 1], up: [0, 1, 0] },
};
const FROM = "room:from"; // sessionStorage: the object the reader left by, for the way back
const ZOOM_FILL = 0.68; // how much of the window's height the object fills
const reduced = () => (window.reducedMotion ? window.reducedMotion() : matchMedia("(prefers-reduced-motion: reduce)").matches);
const ease = (k) => (k < 0.5 ? 2 * k * k : 1 - 2 * (1 - k) ** 2);
const smooth = (k) => k * k * (3 - 2 * k);
const clamp = (k) => Math.max(0, Math.min(1, k));
const file = (url) => new URL(url, location.href).pathname.split("/").pop() || "index.html";

export function moves({ scene, cam, renderer, canvas, objects, linkLayer, camera, invalidate, ratio }) {
  const dim = document.createElement("div");
  dim.className = "room-dim";
  dim.setAttribute("aria-hidden", "true");
  dim.style.cssText = "position:fixed;inset:0;z-index:9;pointer-events:none;opacity:0;background:radial-gradient(ellipse at center,rgba(0,0,0,0) 22%,rgba(0,0,0,.72) 100%)";
  document.body.append(dim);
  let proxy = null; // (the picture of the object, over it, that carries the pair's name)
  let busy = false,
    arrivedAt = 0; // (when a way back began: for the checks)
  const state = new Map(); // object id -> where it stands at rest

  const camDir = () => cam.position.clone().normalize();
  const screenUp = () => {
    const d = camDir();
    return cam.up.clone().addScaledVector(d, -cam.up.dot(d)).normalize();
  };
  // where an object ends up: lifted clear of the desk and turned so that its face, normal `n`, looks at the camera with its up on the screen's up
  function target(m) {
    const o = objects[m.object];
    if (!state.has(m.object)) {
      linkLayer.freeze(m.id, true); // (its hover's lift is not to fight the move)
      state.set(m.object, { p: linkLayer.base(m.id).clone(), q: new THREE.Quaternion().setFromEuler(linkLayer.rot(m.id)) });
    }
    const rest = state.get(m.object);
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
    const lift = Math.hypot(size.x, size.y, size.z) / 2 + 24;
    return { rest, R, c0, lift, o };
  }
  // the object at progress p (0 rest, 1 posed): the rise in the first half, the turn in the second, as the CSS room's
  function pose(m, p) {
    const t = target(m),
      rise = smooth(clamp(p / 0.5)),
      turn = smooth(clamp((p - 0.4) / 0.6));
    const q = new THREE.Quaternion().slerpQuaternions(new THREE.Quaternion(), t.R, turn);
    const c1 = t.c0.clone().add(new THREE.Vector3(0, 0, t.lift * rise));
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
    const [x0, y0, x1, y1] = linkLayer.rectOf(objects[m.object]);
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
    const o = objects[m.object],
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
    renderer.setRenderTarget(rt);
    renderer.clear();
    renderer.render(scene, cam);
    renderer.setRenderTarget(null);
    scene.background = bg;
    renderer.setClearColor(col, was);
    for (const c of hidden) c.visible = true;
    const x = Math.max(0, Math.round(rect[0] * k)),
      y = Math.max(0, Math.round(rect[1] * k)),
      w = Math.min(W - x, Math.round((rect[2] - rect[0]) * k)),
      h = Math.min(H - y, Math.round((rect[3] - rect[1]) * k));
    const raw = new Uint16Array(w * h * 4);
    renderer.readRenderTargetPixels(rt, x, H - y - h, w, h, raw);
    rt.dispose();
    const cv = document.createElement("canvas");
    cv.width = w;
    cv.height = h;
    const img = new ImageData(w, h),
      enc = (c) => 255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        const s = ((h - 1 - j) * w + i) * 4,
          d = (j * w + i) * 4,
          a = THREE.DataUtils.fromHalfFloat(raw[s + 3]);
        // (read back premultiplied by the alpha it was drawn with: undone for the canvas)
        for (let c = 0; c < 3; c++) img.data[d + c] = a > 0.001 ? Math.min(255, enc(THREE.DataUtils.fromHalfFloat(raw[s + c]) / a)) : 0;
        img.data[d + 3] = 255 * Math.min(1, a);
      }
    cv.getContext("2d").putImageData(img, 0, 0);
    cv.style.cssText = `position:fixed;left:${rect[0]}px;top:${rect[1]}px;width:${rect[2] - rect[0]}px;height:${rect[3] - rect[1]}px;pointer-events:none;z-index:11`;
    return cv;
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

  // ---- the way out
  async function leave(spec, href) {
    const m = MOVES[spec.id];
    if (busy) return;
    busy = true;
    document.body.inert = true;
    try {
      sessionStorage.setItem(FROM, JSON.stringify({ id: spec.id, at: Date.now() }));
    } catch (e) {}
    const guard = setTimeout(() => (location.href = href), 2400); // (whatever happens)
    const mm = { ...m, id: spec.id },
      v = measure(mm);
    pose(mm, 0);
    await tween(700, (k) => {
      const p = ease(k);
      pose(mm, p);
      applyView(v, p);
      dim.style.opacity = String(0.8 * p);
    });
    invalidate();
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); // (a frame drawn with it posed)
    putPicture(mm);
    clearTimeout(guard);
    location.href = href;
  }

  // ---- the way back: the new document starts with the object posed and the camera in, names its picture, and puts it down when the transition is over
  function arrive() {
    if (reduced() || !("navigation" in window)) return false;
    const from = navigation.activation && navigation.activation.from;
    let left = null;
    try {
      left = JSON.parse(sessionStorage.getItem(FROM));
    } catch (er) {}
    if (!from || !left || Date.now() - left.at > 3600000) return false;
    const m = MOVES[left.id];
    if (!m || file(from.url) !== m.page) return false;
    const mm = { ...m, id: left.id };
    arrivedAt = performance.now();
    const v = measure(mm);
    applyView(v, 1);
    dim.style.opacity = "0.8";
    invalidate();
    // (the room is drawn like that, with nothing between the page it came from and it; after a moment the object goes down and the camera out)
    setTimeout(async () => {
      await tween(700, (k) => {
        const p = 1 - ease(k);
        pose(mm, p);
        applyView(v, p);
        dim.style.opacity = String(0.8 * p);
      });
      camera.reset();
      pose(mm, 0);
      linkLayer.freeze(mm.id, false);
      invalidate();
    }, 500);
    return true;
  }
  // the back/forward cache brings the room back as it was left: the object down, the camera out, the page not inert
  function restore() {
    document.body.inert = false;
    busy = false;
    removePicture();
    camera.reset();
    for (const [id, m] of Object.entries(MOVES))
      if (state.has(m.object)) {
        pose({ ...m, id }, 0);
        linkLayer.freeze(id, false);
      }
    dim.style.opacity = "0";
    invalidate();
  }

  return {
    get arrivedAt() {
      return arrivedAt;
    },
    leave,
    arrive,
    restore,
    // for the debug panel: a move without leaving, and the way back
    async play(id) {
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
      const m = { ...MOVES[id], id },
        v = measure(m);
      await tween(700, (k) => {
        pose(m, 1 - ease(k));
        applyView(v, 1 - ease(k));
        dim.style.opacity = String(0.8 * (1 - ease(k)));
      });
      camera.reset();
      pose(m, 0);
      linkLayer.freeze(id, false);
      invalidate();
    },
    can: (id) => !!MOVES[id],
  };
}
