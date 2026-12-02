// The old computer when it is broken (issue #160, ticket 14, the second part): someone reached the console without the computer on, and it was fried (`pc:fried`, which terminal.html sets). The glass is cracked, the top of
// the case is scorched, and it smokes a little, from its vents, when the room comes up broken and whenever its switch is pressed (gl/pc.js `halt`: the screen burns red a moment, FATAL, and dies). The cracks are
// the CSS room's own (gl/crack.js: index.html `.pc .crack`), laid over the glass, which is dark and gives no light when it is off. The smoke is three puffs, again and again, each growing as it rises
// and drifts away from the vents on the case's side, and fading (the CSS room's `puff`: 2.6 s, three times, a puff 0.7 s after the one before). Under reduced motion there is none.

import { THREE, mesh } from "./kit.js";
import { CRACK } from "./crack.js";

const CYCLE = 2.6, // s of a puff
  DELAYS = [0, 0.7, 1.4],
  TIMES = 3;

export function broken({ objects, pc, invalidate, wake, reduced, scene }) {
  const glass = objects.pc.getObjectByName("screen-glass");
  const body = glass.parent; // (the case)
  // ---- the cracks, drawn from the CSS room's paths on a canvas that is laid over the glass
  const cv = document.createElement("canvas");
  cv.width = 512;
  cv.height = 384;
  const g = cv.getContext("2d");
  g.scale(cv.width / 100, cv.height / 75);
  g.lineJoin = g.lineCap = "round";
  const px = (n) => n / (cv.width / 100); // (a line n px wide, on the 100 by 75 grid)
  for (const c of CRACK) {
    const p = new Path2D(c.d);
    if (c.kind === "edge") {
      g.strokeStyle = "rgba(0,0,0,0.6)";
      g.lineWidth = px(4.1);
      g.stroke(p);
    } else if (c.kind === "main" || c.kind === "fine") {
      g.strokeStyle = c.kind === "main" ? "rgba(235,240,235,0.78)" : "rgba(235,240,235,0.58)";
      g.lineWidth = px(c.kind === "main" ? 3.7 : 2.6);
      g.stroke(p);
    } else {
      g.fillStyle = `rgba(235,240,235,${c.opacity ?? 0.45})`;
      g.fill(p);
    }
  }
  const crackTex = new THREE.CanvasTexture(cv);
  crackTex.colorSpace = THREE.SRGBColorSpace;
  crackTex.anisotropy = 8;
  const cracks = new THREE.Mesh(glass.geometry, new THREE.MeshStandardMaterial({ map: crackTex, transparent: true, roughness: 0.25, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  cracks.position.copy(glass.position);
  cracks.quaternion.copy(glass.quaternion);
  cracks.scale.copy(glass.scale);
  cracks.userData.noAO = true;
  body.add(cracks);
  // ---- the top of the case, scorched: a dark smudge on it, as the CSS room's
  const sc = document.createElement("canvas");
  sc.width = sc.height = 128;
  const sg = sc.getContext("2d");
  const grd = sg.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, "rgba(40,30,20,0.55)");
  grd.addColorStop(0.7, "rgba(40,30,20,0)");
  sg.fillStyle = grd;
  sg.fillRect(0, 0, 128, 128);
  const scorchTex = new THREE.CanvasTexture(sc);
  scorchTex.colorSpace = THREE.SRGBColorSpace;
  const H = body.userData.height ?? 320;
  const scorch = new THREE.Mesh(new THREE.PlaneGeometry(250, 225), new THREE.MeshStandardMaterial({ map: scorchTex, transparent: true, roughness: 1, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
  scorch.position.set(-15, 0, H + 0.2);
  scorch.userData.noAO = true;
  body.add(scorch);
  // ---- the note, scorched along the edge by the vents: its picture drawn again with a charred, ragged edge and a brown halo inside it (the sheet itself stays whole); the original comes back when it is not broken
  const noteMesh = objects.pc.getObjectByName("note"),
    noteMat = noteMesh.material,
    noteOrig = noteMat.map;
  let noteBurned = null;
  function burnedNote() {
    if (noteBurned) return noteBurned;
    const src = noteOrig.image,
      w = src.width,
      h = src.height,
      c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const x = c.getContext("2d");
    x.drawImage(src, 0, 0);
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    // (the burn spreads in from the edge by the vents, the one towards the back, and the foot, where the note curls: a brown halo, then char, in blotches along a ragged line)
    const burn = (reach, col, a) => {
      for (let i = 0; i < 90; i++) {
        const along = rnd() * h,
          depth = reach * (0.5 + rnd() * 0.7) * (0.5 + 0.9 * Math.pow(along / h, 1.2)),
          r = 6 + rnd() * 14,
          px = depth * 0.55 - rnd() * 6,
          g2 = x.createRadialGradient(px, along, 0, px, along, r);
        g2.addColorStop(0, col.replace("A", a));
        g2.addColorStop(1, col.replace("A", "0"));
        x.fillStyle = g2;
        x.fillRect(px - r, along - r, r * 2, r * 2);
      }
    };
    burn(95, "rgba(120,70,20,A)", "0.6"); // (scorched brown)
    burn(62, "rgba(60,32,12,A)", "0.85");
    burn(36, "rgba(22,14,8,A)", "1"); // (char)
    // (and the foot, which curls off the case: charred too)
    for (let i = 0; i < 60; i++) {
      const px = rnd() * w,
        py = h - rnd() * 26 * (0.4 + px / w),
        r = 5 + rnd() * 11,
        g2 = x.createRadialGradient(px, py, 0, px, py, r);
      g2.addColorStop(0, "rgba(30,20,10,0.9)");
      g2.addColorStop(1, "rgba(30,20,10,0)");
      x.fillStyle = g2;
      x.fillRect(px - r, py - r, r * 2, r * 2);
    }
    noteBurned = new THREE.CanvasTexture(c);
    noteBurned.colorSpace = noteOrig.colorSpace;
    noteBurned.anisotropy = noteOrig.anisotropy;
    return noteBurned;
  }
  // ---- the smoke: three puffs of grey that grow as they rise out of the vents on the case's west side (eight slots along it, 96 up, round the middle of the side) and thin out
  const pc2 = document.createElement("canvas");
  pc2.width = pc2.height = 64;
  const pg = pc2.getContext("2d");
  const pgr = pg.createRadialGradient(32, 32, 0, 32, 32, 32);
  pgr.addColorStop(0, "rgba(96,96,94,1)");
  pgr.addColorStop(0.55, "rgba(110,110,108,0.6)");
  pgr.addColorStop(1, "rgba(120,120,118,0)");
  pg.fillStyle = pgr;
  pg.fillRect(0, 0, 64, 64);
  const puffTex = new THREE.CanvasTexture(pc2);
  puffTex.colorSpace = THREE.SRGBColorSpace;
  const puffs = DELAYS.map((delay, i) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTex, transparent: true, depthWrite: false, opacity: 0 }));
    s.userData = { delay, y: [52, 72, 90][i] }; // (the slots beside the note, towards the back: the note covers the rest)
    s.visible = false;
    s.userData.noAO = true;
    scene.add(s); // (in the scene, not in the case: what measures the case, Willy's top and the solids, would take them in)
    return s;
  });
  const west = glass.parent.userData.west ?? -184,
    vents = { x: west - 10, z: 236 }; // (the upper end of the slots)
  let until = 0,
    raf = 0,
    t0 = 0;
  function frame(now) {
    const t = (now - t0) / 1000;
    let live = false;
    for (const s of puffs) {
      const u = (t - s.userData.delay) / CYCLE;
      if (u < 0 || u >= TIMES) {
        s.visible = u < 0 && !reduced();
        s.material.opacity = 0;
        continue;
      }
      live = true;
      const k = u % 1;
      s.visible = true;
      s.material.opacity = k < 0.2 ? (0.95 * k) / 0.2 : 0.95 * (1 - (k - 0.2) / 0.8);
      const size = 34 + 100 * k; // (grows from 0.4 to 2.4 of its size)
      s.scale.set(size, size, 1);
      s.position.copy(body.localToWorld(new THREE.Vector3(vents.x - 60 * k, s.userData.y + 40 * k, vents.z + 140 * k)));
    }
    wake(); // (a frame of the smoke: no shadow moves)
    if (live || t < DELAYS[DELAYS.length - 1] + 0.01) raf = requestAnimationFrame(frame);
    else api.stop();
  }
  const api = {
    // whether it is broken as the session says: the glass cracked, the top scorched (the room comes up so, and is set right again coming back from the console)
    refresh() {
      const on = pc.fried();
      cracks.visible = scorch.visible = on;
      noteMat.map = on ? burnedNote() : noteOrig;
      noteMat.needsUpdate = true;
      if (!on) api.stop();
      invalidate();
    },
    // a few puffs, from now (not under reduced motion)
    puff() {
      if (reduced() || !pc.fried()) return;
      cancelAnimationFrame(raf);
      t0 = performance.now();
      until = t0 + (DELAYS[DELAYS.length - 1] + CYCLE * TIMES) * 1000;
      raf = requestAnimationFrame(frame);
    },
    stop() {
      cancelAnimationFrame(raf);
      for (const s of puffs) {
        s.visible = false;
        s.material.opacity = 0;
        s.position.set(0, 0, 0);
        s.scale.set(1, 1, 1);
      }
      until = 0;
    },
    noteOriginal: noteOrig.image, // (for checks)
    // for checks: whether the glass is cracked, and how many puffs are showing
    state: () => ({ cracked: cracks.visible, scorched: scorch.visible, puffs: puffs.filter((s) => s.visible && s.material.opacity > 0.01).length, smoking: performance.now() < until }),
  };
  api.refresh();
  if (pc.fried()) api.puff(); // (it comes up smoking)
  return api;
}
