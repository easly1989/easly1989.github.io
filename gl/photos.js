// The photos the camera takes, in the scene (issue #192): seven instant prints (photos.js), each with its place, on the back wall round the name and the poster or stuck on the old
// computer's side round the note, as the CSS room has them (room.js, SNAP_SPOTS). The camera takes the next one each time it is used, About shows it, and back in the room it lands in
// its place; taken again it leaves its place; picked up, it opens About on itself, developed. What is out lasts for the visit (photos.js keeps it in sessionStorage).
// A print is 84 by 102: its white border, the picture 72 by 74 (a thumbnail, cut to fit), and what is written on its bottom edge in a hand; on the wall a strip of tape holds it.

import { THREE, mesh } from "./kit.js";

const W = 84,
  H = 102;
// the CSS room's places, in px of its frame: on the back wall, where the print's top left corner is (along the wall and the height of its top); on the computer, where it is in the note's
// own frame (right and down from the note's top left corner); and how far each is turned, clockwise as seen
const SPOTS = [
  { along: -150, z: 860, r: -4 },
  { pc: [-92, 30], r: -6 },
  { along: 320, z: 452, r: 5 },
  { pc: [96, 168], r: 7 },
  { along: 380, z: 200, r: -6 },
  { along: 170, z: 90, r: 8 },
  { pc: [-58, 176], r: -4 },
];
// the hands: a typeface, an ink, and a size that evens out the faces' different heights (photos.js has the same)
const HANDS = {
  blue: { font: '"Caveat", cursive', ink: "#24346a", size: 1 },
  black: { font: '"Nanum Pen Script", cursive', ink: "#1f1f24", size: 1.22 },
  pencil: { font: '"Reenie Beanie", cursive', ink: "#5d5b57", size: 1.18 },
};
const HEART = "M20 31C7 22 1 14 5.5 7 9.5 1.5 17 3 20 9.5 23 3 30.5 1 34.5 6.5 39 13 33 22 21 30.6l-2.4-1.8";
const FONTS = "https://fonts.googleapis.com/css2?family=Caveat:wght@500&family=Nanum+Pen+Script&family=Reenie+Beanie&display=swap";

// the same small wobble for a photo every time it is drawn (photos.js's)
function wobble(seed) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

// what is written on the print's bottom edge, 70 by 18: letter by letter, each leaning and sitting a little off the line, the pressure of the pen coming and going; or the heart
function caption(p) {
  const K = 8,
    cv = document.createElement("canvas");
  cv.width = 70 * K;
  cv.height = 18 * K;
  const g = cv.getContext("2d");
  g.scale(K, K);
  g.save();
  g.translate(2, 9);
  g.rotate(((p.tilt || 0) * Math.PI) / 180);
  if (p.heart) {
    g.translate(0, -6.5);
    g.scale(15 / 40, 13 / 34);
    g.strokeStyle = "#d0313f";
    g.lineWidth = 3;
    g.lineCap = g.lineJoin = "round";
    g.stroke(new Path2D(HEART));
  } else if (p.caption) {
    const hand = HANDS[p.hand] || HANDS.blue,
      r = wobble(p.id),
      base = 12 * hand.size * (p.size || 1);
    g.font = `500 ${base}px ${hand.font}`;
    // (a long caption is written smaller, so that it stays on the print's edge)
    const px = Math.min(base, (base * 64) / Math.max(1, g.measureText(p.caption).width));
    g.font = `500 ${px}px ${hand.font}`;
    g.fillStyle = hand.ink;
    g.textBaseline = "middle";
    let x = 0;
    for (const c of p.caption) {
      const w = g.measureText(c).width;
      if (c !== " ") {
        // (in photos.js's order, so that a letter leans the same on About's print: the turn, then how far off the line, then the pressure)
        const lean = ((r() - 0.5) * 9 * Math.PI) / 180,
          off = (r() - 0.5) * 0.1 * px;
        g.save();
        g.globalAlpha = 0.78 + r() * 0.22;
        g.translate(x + w / 2, off);
        g.rotate(lean);
        g.fillText(c, -w / 2, 0);
        g.restore();
      }
      x += w;
    }
  }
  g.restore();
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export async function photos({ scene, objects, invalidate, reduced }) {
  const PH = window.PHOTOS;
  if (!PH) return { list: [], print: () => null, take: () => null, land() {}, onChange: null };
  // the hands' typefaces, in before anything is drawn in them
  let sheet = Promise.resolve();
  if (!document.querySelector("link[data-photo-fonts]")) {
    const l = Object.assign(document.createElement("link"), { rel: "stylesheet", href: FONTS });
    l.dataset.photoFonts = "";
    sheet = new Promise((r) => {
      l.onload = l.onerror = r;
      setTimeout(r, 2500);
    });
    document.head.append(l);
  }
  await sheet; // (the faces are only known once the stylesheet is in: loading them before would resolve at once, and the captions would be drawn in a stand-in)
  await Promise.race([Promise.all(['500 12px "Caveat"', '12px "Nanum Pen Script"', '12px "Reenie Beanie"'].map((f) => document.fonts.load(f))).catch(() => {}), new Promise((r) => setTimeout(r, 2500))]);

  const loader = new THREE.TextureLoader(),
    tape = new THREE.MeshStandardMaterial({ color: "#f0e7cc", transparent: true, opacity: 0.85, roughness: 0.9 }),
    cardMat = new THREE.MeshStandardMaterial({ color: "#fbfbf8", roughness: 0.8 });
  tape.userData.shared = cardMat.userData.shared = true; // (the prints' own, kept when a print for the camera is taken away: gl/moves.js)
  // a print, centred, facing +z, its up +y
  function make(p, onWall) {
    const g = new THREE.Group();
    g.add(mesh(new THREE.BoxGeometry(W, H, 0.8), cardMat, { cast: false }));
    g.children[0].position.z = 0.4;
    const pic = new THREE.MeshStandardMaterial({ color: "#2a2925", roughness: 0.5 });
    const img = mesh(new THREE.PlaneGeometry(72, 74), pic, { cast: false });
    img.position.set(0, 8, 0.85);
    g.add(img);
    loader.load(p.thumb, (t) => {
      t.colorSpace = THREE.SRGBColorSpace;
      const a = t.image.width / t.image.height,
        pa = 72 / 74;
      if (a > pa) {
        t.repeat.x = pa / a;
        t.offset.x = (1 - t.repeat.x) / 2;
      } else {
        t.repeat.y = a / pa;
        t.offset.y = (1 - t.repeat.y) / 2;
      }
      pic.map = t;
      pic.color.set("#ffffff");
      pic.needsUpdate = true;
      invalidate();
    });
    const pen = mesh(new THREE.PlaneGeometry(70, 18), new THREE.MeshStandardMaterial({ map: caption(p), transparent: true, roughness: 0.6, depthWrite: false }), { cast: false });
    pen.position.set(0, -40, 0.86);
    g.add(pen);
    if (onWall) {
      const t = mesh(new THREE.BoxGeometry(32, 14, 0.3), tape, { cast: false });
      t.position.set(0, 52, 1.1);
      t.rotation.z = (3 * Math.PI) / 180;
      g.add(t);
    }
    return g;
  }

  // the frames the places are laid out in: the back wall (x east, up, out of it to the south), and the old computer's note (its own right and out, from its geometry)
  const wall = { o: new THREE.Vector3(-640, 635.5, 0), u: new THREE.Vector3(1, 0, 0), n: new THREE.Vector3(0, -1, 0) };
  let side = null;
  const note = objects.pc.getObjectByName("note");
  if (note) {
    objects.pc.updateWorldMatrix(true, true);
    const pos = note.geometry.attributes.position,
      nor = note.geometry.attributes.normal,
      m = objects.pc.matrixWorld,
      n = new THREE.Vector3(nor.getX(0), nor.getY(0), nor.getZ(0)).transformDirection(m);
    const o = new THREE.Vector3(pos.getX(0), pos.getY(0), pos.getZ(0)),
      u = new THREE.Vector3(pos.getX(12) - o.x, pos.getY(12) - o.y, pos.getZ(12) - o.z).transformDirection(m);
    // (a hair off the case: the note itself stands 1.5 off it, and goes over the prints)
    side = { o: o.applyMatrix4(m).addScaledVector(n, -0.8), u, n };
  }
  const at = (spot) => {
    const f = spot.pc ? side : wall;
    const sx = spot.pc ? spot.pc[0] : spot.along,
      sy = spot.pc ? spot.pc[1] : 0;
    const up = new THREE.Vector3().crossVectors(f.n, f.u),
      r = (spot.r * Math.PI) / 180;
    // the top left corner, and the middle of the print once it is turned about that corner (clockwise as seen: the CSS room's)
    const tl = spot.pc ? f.o.clone().addScaledVector(f.u, sx).addScaledVector(up, -sy) : new THREE.Vector3(spot.along - 640, f.o.y, spot.z);
    const cx = (W / 2) * Math.cos(r) - (H / 2) * Math.sin(r),
      cy = (W / 2) * Math.sin(r) + (H / 2) * Math.cos(r);
    const centre = tl.clone().addScaledVector(f.u, cx).addScaledVector(up, -cy);
    const q = new THREE.Quaternion()
      .setFromRotationMatrix(new THREE.Matrix4().makeBasis(f.u, up, f.n))
      .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -r));
    return { centre, q, n: f.n };
  };

  const placed = []; // (each a print of its own in the scene, so that it can be lifted and turned like an object: gl/moves.js)
  PH.all.forEach((p, i) => {
    const spot = SPOTS[i];
    if (!spot || (spot.pc && !side)) return;
    const g = make(p, !spot.pc),
      a = at(spot);
    g.position.copy(a.centre);
    g.quaternion.copy(a.q);
    g.name = "snap-" + p.id;
    g.userData = { photo: p.id, label: "About me, with this photo: " + p.alt, normal: a.n.clone(), landing: false };
    g.visible = PH.out().includes(p.id);
    scene.add(g);
    placed.push(g);
  });
  const byId = (id) => placed.find((g) => g.userData.photo === id);

  const api = {
    list: placed,
    onChange: null,
    link: null, // (the link layer, once it is made: room-gl.js)
    changed() {
      invalidate();
      if (api.onChange) api.onChange();
    },
    // a print for the camera to put out: the photo taken, a little smaller than it is on the wall
    print(p) {
      const g = make(p, false);
      g.scale.setScalar(0.69);
      const holder = new THREE.Group();
      holder.add(g);
      return holder;
    },
    // the camera is used: the next photo, which leaves its place if it is out
    take() {
      const p = PH.shoot();
      const out = PH.out();
      if (out.includes(p.id)) {
        PH.setOut(out.filter((id) => id !== p.id));
        const g = byId(p.id);
        if (g) g.visible = false;
        api.changed();
      }
      return p;
    },
    // the photo About showed goes to its place (however the reader came back), and what is out stays out
    land() {
      for (const g of placed) g.visible = PH.out().includes(g.userData.photo);
      const shown = PH.shown();
      if (shown) {
        PH.setShown("");
        const g = byId(shown.id);
        if (g) {
          const out = PH.out();
          if (!out.includes(shown.id)) PH.setOut(out.concat(shown.id));
          g.visible = true;
          let came = false; // (by its own move: the room is playing the way back to it)
          try {
            came = JSON.parse(sessionStorage.getItem("room:from")).id === "photo-" + shown.id;
          } catch (e) {}
          if (!reduced() && !came) {
            // it comes to its place from out in the room, as a print is pinned: a little bigger and off the wall, and settling
            const p0 = g.position.clone(),
              s0 = 1.7,
              back = g.userData.normal.clone().multiplyScalar(70),
              t0 = performance.now();
            g.userData.landing = true;
            api.link?.freeze("photo-" + shown.id, true); // (its hover's lift is not to fight the landing)
            const step = (now) => {
              const k = Math.min(1, (now - t0) / 650),
                e = 1 - (1 - k) ** 3;
              g.position.copy(p0).addScaledVector(back, 1 - e);
              g.scale.setScalar(1 + (s0 - 1) * (1 - e));
              invalidate();
              if (k < 1) requestAnimationFrame(step);
              else {
                g.position.copy(p0);
                g.scale.setScalar(1);
                g.userData.landing = false;
                api.link?.freeze("photo-" + shown.id, false);
                api.changed();
              }
            };
            requestAnimationFrame(step);
          }
        }
      }
      api.changed();
    },
  };
  return api;
}
