// The back wall with its window, the sill, and the cat's perch hung under it on two chains (issue #160, ticket 05). The window is
// 600 by 380 px in a frame 22 px wide with a mullion each way; behind its glass lies a sky (the day's or the night's, with the weather's clouds, fog, rain,
// snow and storm, as the light says, gl/lighting.js; by the colour scheme where nothing does) and the roofs and trees of the town, drawn anew on every
// visit as the CSS room does.
// The set's origin is on the wall's face, at the window's middle (css x = 720, y = -200), x east, y north (the wall is behind it, at
// y from 0 to 24), z up from the mat: the room puts it down at (80, 640, 0) of the scene.

import { THREE, mesh, tint, pal, scheme, roundedBox, roundedRect, onFace, paint, pillow, warp, noiseTexture } from "./kit.js";

const FAR = -3200 - 720, // the wall's west end, from the window's middle
  EAST = 1374 - 720; // and its east end, past the right wall's face
const WALL = { bottom: -560, top: 2440 };
const WIN = { w: 600, h: 380, top: 660 }; // the window's outer size and its top edge
const FRAME = 22;
const INNER = { w: WIN.w - 2 * FRAME, h: WIN.h - 2 * FRAME };

const std = (key, roughness = 0.7, extra) => tint(new THREE.MeshStandardMaterial({ roughness, ...extra }), key);

// the town in the window, as one picture 556 by 336: the roofs and the trees (apart, so that the wind can lean them), each a list of what to draw
function town(w, h, r) {
  const roofs = [],
    trees = [];
  let x = -10;
  while (x < w + 10) {
    const bw = 40 + r() * 90;
    if (r() < 0.3) {
      const th = 60 + r() * 70,
        cr = 22 + r() * 26;
      trees.push({ x: x + bw / 2, th, cr });
    } else {
      const top = h - (50 + r() * (r() < 0.25 ? 200 : 110)),
        gable = r() < 0.6 ? 22 + r() * 26 : 0;
      roofs.push({ x, bw, top, gable, chimney: r() < 0.35 });
    }
    x += bw + r() * 18;
  }
  return { roofs, trees };
}
const drawRoofs = (g, h, roofs) => {
  for (const { x, bw, top, gable, chimney } of roofs) {
    g.beginPath();
    if (gable) {
      g.moveTo(x, h);
      g.lineTo(x, top);
      g.lineTo(x + bw / 2, top - gable);
      g.lineTo(x + bw, top);
      g.lineTo(x + bw, h);
    } else g.rect(x, top, bw, h - top);
    g.fill();
    if (chimney) g.fillRect(x + bw * 0.7, top - 34, 10, 34);
  }
};
const drawTrees = (g, h, trees) => {
  for (const { x, th, cr } of trees) {
    g.fillRect(x - 4, h - th, 8, th);
    g.beginPath();
    g.arc(x, h - th, cr, 0, Math.PI * 2);
    g.fill();
  }
};

// What the window shows (room.css, "Pesaro's weather in it"): the colours of its sky, its roofs and its clouds, by day or night and by the weather's look
// (clear, partly, overcast, fog, rain, snow, storm): a sky all cloud is grey by day and loses its stars and moon by night, a storm's is the darkest
const grey = (l) => l === "overcast" || l === "fog" || l === "rain" || l === "snow";
function colours(day, look) {
  if (day) {
    if (look === "storm") return { top: "#4c5662", low: "#7c8692", roofs: "#4a5763", cloud: "#616b77", fog: "rgba(226, 231, 235, 0.9)", drops: "#5f707e" };
    if (grey(look)) return { top: "#a9b3bc", low: "#d6dce1", roofs: "#8796a1", cloud: "#c3cad1", fog: "rgba(226, 231, 235, 0.9)", drops: "#5f707e" };
    return { top: "#8fc8ec", low: "#e4f3fb", roofs: "#7f97a8", cloud: "#f6f8fa", fog: "rgba(226, 231, 235, 0.9)", drops: "#5f707e" };
  }
  const roofs = "#10172b",
    fog = "rgba(58, 64, 82, 0.9)",
    drops = "#99a7c4";
  if (look === "clear" || look === "partly") return { top: "#0b1433", low: "#2a3863", roofs, cloud: "#3b4563", fog, drops };
  return { top: "#141924", low: "#252c3b", roofs, cloud: "#2c3445", fog, drops };
}
// two clouds, each a few round lobes on a flat foot (circles: radius, then where, as a share of the window)
const CLOUDS = [[26, 0.17, 0.33], [36, 0.24, 0.27], [24, 0.31, 0.33], [78, 0.24, 0.37, 16], [32, 0.62, 0.41], [44, 0.7, 0.34], [28, 0.78, 0.41], [96, 0.7, 0.46, 18]];
const STARS = [[0.18, 0.22, 1.5], [0.63, 0.14, 1], [0.82, 0.34, 1.2], [0.4, 0.4, 1], [0.3, 0.1, 1], [0.9, 0.12, 1.1], [0.52, 0.28, 0.9]];
// the tile of what falls, 60 by 60: slanting drops, or flakes
function tile(g, kind, c) {
  if (kind === "snow") {
    g.fillStyle = "#fff";
    g.strokeStyle = "#8e9ca8";
    g.lineWidth = 0.7;
    for (const [x, y, r] of [[8, 9, 2], [33, 24, 1.6], [52, 7, 2.3], [20, 43, 1.8], [45, 49, 2]]) {
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
      g.stroke();
    }
    return;
  }
  g.strokeStyle = c;
  g.lineWidth = 1.4;
  g.lineCap = "round";
  g.beginPath();
  for (const [x, y] of [[9, 3], [31, 21], [51, 6], [19, 39], [43, 43]]) {
    g.moveTo(x, y);
    g.lineTo(x - 2, y + 11);
  }
  g.stroke();
}

export async function windowSet(renderer) {
  const group = new THREE.Group();
  const wall = std("wall", 0.62); // (as the right wall's)
  // the wall: four slabs round the opening (the frame covers the cut), 24 px thick
  const slab = (x0, x1, z0, z1) => {
    const m = mesh(roundedBox(x1 - x0, 24, z1 - z0, 0.01, 1), wall); // (it casts: the light from outside comes in through the window and nowhere else, gl/lighting.js)
    m.position.set((x0 + x1) / 2, 12, z0);
    group.add(m);
  };
  const ox0 = -INNER.w / 2,
    ox1 = INNER.w / 2,
    oz0 = WIN.top - FRAME - INNER.h,
    oz1 = WIN.top - FRAME;
  slab(FAR, ox0, WALL.bottom, WALL.top);
  slab(ox1, EAST, WALL.bottom, WALL.top);
  slab(ox0, ox1, WALL.bottom, oz0);
  slab(ox0, ox1, oz1, WALL.top);

  // the frame: a ring 22 wide standing 6 px off the wall, with a mullion up the middle and one across, 45% down
  const ring = new THREE.ExtrudeGeometry(roundedRect(WIN.w, WIN.h, 6, roundedRect(INNER.w, INNER.h, 2)), { depth: 14, bevelEnabled: true, bevelThickness: 1, bevelSize: 1, bevelSegments: 2, curveSegments: 6 });
  const sill = std("sill", 0.6);
  group.add(mesh(onFace(ring, "front", [0, 8, WIN.top - WIN.h / 2]), sill));
  const mullionV = mesh(roundedBox(14, 10, INNER.h, 2, 1), sill);
  mullionV.position.set(0, 4, oz0);
  const mullionH = mesh(roundedBox(INNER.w, 10, 14, 2, 1), sill);
  mullionH.position.set(0, 4, oz1 - 0.45 * INNER.h - 7);
  group.add(mullionV, mullionH);

  // what is outside: the sky and the town, one picture, lit by nothing (it is the light outside), 20 px behind the glass
  // The picture is five planes, from the back: the sky (a gradient, with stars and a moon by night), the clouds, the town, what is in front of it
  // (the fog, a storm's bolt) and what falls (rain or snow, a tile that runs down the window for a few seconds and then holds still). set() paints
  // them for a look and a time; the town is the same one, new on each visit.
  const seed = Math.floor(Math.random() * 2147483646) + 1;
  const rng = (() => {
    let s = seed;
    return () => (s = (s * 16807) % 2147483647) / 2147483647;
  })();
  const view = town(INNER.w, INNER.h, rng);
  const MID = (oz0 + oz1) / 2;
  const plane = (y, material, w = INNER.w, h = INNER.h, shear = 0) => {
    const g = new THREE.PlaneGeometry(w, h);
    // (what falls is slanted, the CSS room's skewX: the higher the further east)
    for (let i = 0; i < g.attributes.position.count; i++) g.attributes.position.setX(i, g.attributes.position.getX(i) + shear * g.attributes.position.getY(i));
    const m = mesh(onFace(g, "front", [0, y, MID]), material, { cast: false, receive: false });
    m.renderOrder = 18 - y;
    return m;
  };
  const layer = async (draw) => {
    const tex = await paint(renderer, INNER.w, INNER.h, draw, { k: 2 });
    return { tex, material: new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }) };
  };
  let st = { day: !pal().night, look: "clear", wind: false }; // (what the window shows: until the light says otherwise, by the colour scheme)
  const painters = {
    sky: (g) => {
      const c = colours(st.day, st.look);
      const grd = g.createLinearGradient(0, 0, 0, INNER.h);
      grd.addColorStop(0, c.top);
      grd.addColorStop(1, c.low);
      g.fillStyle = grd;
      g.fillRect(0, 0, INNER.w, INNER.h);
      if (!st.day && (st.look === "clear" || st.look === "partly")) {
        g.fillStyle = "#fff";
        for (const [x, y, r] of STARS) {
          g.beginPath();
          g.arc(x * INNER.w, y * INNER.h, r, 0, Math.PI * 2);
          g.fill();
        }
        g.fillStyle = "#f6f1d0";
        g.beginPath();
        g.arc(0.76 * INNER.w, 0.18 * INNER.h, 18, 0, Math.PI * 2);
        g.fill();
      }
    },
    clouds: (g) => {
      if (st.look === "clear" || st.look === "fog") return;
      const c = colours(st.day, st.look).cloud;
      for (const [r, x, y, ry] of CLOUDS) {
        g.save();
        g.translate(x * INNER.w, y * INNER.h);
        g.scale(1, ry ? ry / r : 1);
        const fill = g.createRadialGradient(0, 0, 0, 0, 0, r);
        fill.addColorStop(0.96, c);
        fill.addColorStop(1, c + "00");
        g.fillStyle = fill;
        g.beginPath();
        g.arc(0, 0, r, 0, Math.PI * 2);
        g.fill();
        g.restore();
      }
    },
    town: (g) => {
      g.fillStyle = colours(st.day, st.look).roofs;
      drawRoofs(g, INNER.h, view.roofs);
      // (the wind leans the trees, about the middle of their foot)
      g.save();
      if (st.wind) {
        g.translate(INNER.w / 2, INNER.h);
        g.transform(1, 0, -Math.tan((7 * Math.PI) / 180), 1, 0, 0);
        g.translate(-INNER.w / 2, -INNER.h);
      }
      drawTrees(g, INNER.h, view.trees);
      g.restore();
    },
    front: (g) => {
      const c = colours(st.day, st.look);
      if (st.look === "fog") {
        const grd = g.createLinearGradient(0, 0, 0, INNER.h);
        grd.addColorStop(0, "rgba(0,0,0,0)");
        grd.addColorStop(0.42, c.fog);
        grd.addColorStop(1, c.fog);
        g.fillStyle = grd;
        g.fillRect(0, 0, INNER.w, INNER.h);
      }
      if (st.look === "storm") {
        g.save();
        g.translate(0.44 * (INNER.w - 46), 0.3 * (INNER.h - 120));
        g.fillStyle = "#fff6cf";
        g.beginPath();
        for (const [x, y] of [[30, 0], [8, 58], [22, 58], [10, 120], [40, 46], [25, 46], [36, 0]]) g.lineTo(x, y);
        g.fill();
        g.restore();
      }
    },
  };
  const L = {};
  for (const name of Object.keys(painters)) L[name] = await layer(painters[name]);
  // the sky's brightening in a storm (once, a load), by the colour of its material
  L.sky.material.transparent = false;
  const fallTex = new THREE.CanvasTexture(document.createElement("canvas"));
  fallTex.image.width = fallTex.image.height = 120;
  fallTex.wrapS = fallTex.wrapT = THREE.RepeatWrapping;
  fallTex.colorSpace = THREE.SRGBColorSpace;
  fallTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const fall = { material: new THREE.MeshBasicMaterial({ map: fallTex, transparent: true, depthWrite: false }), mesh: null, until: 0, at: 0, kind: null };
  const OVER = 70; // (so that even the wind's slant covers the corners, as the CSS room's layer does)
  const planes = {
    sky: plane(18, L.sky.material),
    clouds: plane(17.6, L.clouds.material),
    town: plane(17.2, L.town.material),
    front: plane(16.8, L.front.material),
  };
  group.add(...Object.values(planes));
  let driven = false;
  const sayAll = () => {
    for (const name of Object.keys(painters)) {
      const g = L[name].tex.image.getContext("2d");
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, L[name].tex.image.width, L[name].tex.image.height);
      g.scale(2, 2);
      painters[name](g);
      L[name].tex.needsUpdate = true;
    }
  };
  // the sky as the light has it: { day, look, wind }; `still` (reduced motion) holds all of it. The CSS room's weather ran a few seconds and held still;
  // here it goes on: what falls keeps falling (a tile down in each round), the clouds drift to and fro (faster in a wind), a storm flashes every few seconds,
  // the fog breathes.
  const rnd = () => Math.random();
  const out = {
    moving: false, // (whether anything is moving: the frames go on while it is)
    set(next, now = performance.now(), still = false) {
      driven = true;
      const was = st;
      st = { ...next, still };
      if (was.day === st.day && was.look === st.look && was.wind === st.wind && was.still === st.still) return;
      sayAll();
      // what falls: a tile of drops for rain and storm, of flakes for snow
      const kind = st.look === "rain" || st.look === "storm" ? "rain" : st.look === "snow" ? "snow" : null;
      if (fall.mesh) {
        group.remove(fall.mesh);
        fall.mesh.geometry.dispose();
        fall.mesh = null;
      }
      fall.kind = kind;
      if (kind) {
        const g = fallTex.image.getContext("2d");
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.clearRect(0, 0, 120, 120);
        g.scale(2, 2);
        tile(g, kind, colours(st.day, st.look).drops);
        fallTex.repeat.set((INNER.w + 2 * OVER) / 60, (INNER.h + 2 * OVER) / 60);
        fallTex.needsUpdate = true;
        fall.mesh = plane(16.4, fall.material, INNER.w + 2 * OVER, INNER.h + 2 * OVER, Math.tan(((st.wind ? 18 : 6) * Math.PI) / 180));
        group.add(fall.mesh);
        fall.each = kind === "rain" ? 450 : 3000;
      }
      this.began = now;
      this.flashAt = st.look === "storm" ? now + 1500 : -1;
      this.moving = !still && (!!kind || st.look === "storm" || st.look === "fog" || ["partly", "overcast", "rain", "snow", "storm"].includes(st.look));
      this.tick(now);
    },
    // what moves, at `now`; true while anything does
    tick(now) {
      const t = st.still ? 0 : now - this.began;
      if (fall.mesh) fallTex.offset.y = (t / fall.each) % 1;
      // the clouds drift 20 px to and fro in 40 s (in a wind, 40 px in 16 s)
      planes.clouds.position.x = st.wind ? 40 * Math.sin(t / 2546) : 20 * Math.sin(t / 6366);
      // the fog thickens and thins
      L.front.material.opacity = st.look === "fog" ? 0.88 + 0.12 * Math.sin(t / 2200) : 1;
      // the storm's flash: brighter by half at 30% of 0.7 s, ease-out between its keyframes; the next after 3 to 8 s
      let b = 1;
      if (this.flashAt >= 0 && !st.still) {
        let u = (now - this.flashAt) / 700;
        if (u >= 1) {
          this.flashAt = now + 3000 + 5000 * rnd();
          u = 0;
        }
        if (u > 0) b = 1 + 0.5 * (u < 0.3 ? 1 - (1 - u / 0.3) ** 2 : 1 - (1 - (1 - u) / 0.7) ** 2);
      }
      L.sky.material.color.setScalar(b);
      return this.moving;
    },
  };
  group.userData.outside = out;
  // (on the workbench, where nothing sets it, the colour scheme does)
  scheme.addEventListener("change", () => {
    if (driven) return;
    st = { ...st, day: !pal().night };
    sayAll();
    window.dispatchEvent(new Event("gl-redraw"));
  });
  // the glass: a faint sheen over it, from the upper left
  const sheen = await paint(renderer, INNER.w, INNER.h, (g) => {
    const grd = g.createLinearGradient(0, 0, INNER.w, INNER.h * 0.6);
    grd.addColorStop(0, "rgba(255,255,255,0.28)");
    grd.addColorStop(0.38, "rgba(255,255,255,0)");
    grd.addColorStop(0.62, "rgba(255,255,255,0)");
    grd.addColorStop(1, "rgba(255,255,255,0.12)");
    g.fillStyle = grd;
    g.fillRect(0, 0, INNER.w, INNER.h);
  }, { k: 1 });
  group.add(mesh(onFace(new THREE.PlaneGeometry(INNER.w, INNER.h), "front", [0, 1, (oz0 + oz1) / 2]), new THREE.MeshBasicMaterial({ map: sheen, transparent: true, depthWrite: false }), { cast: false, receive: false }));

  // the sill: 660 wide and 78 deep, 20 thick, its top at the window's bottom edge
  const sillBoard = mesh(roundedBox(660, 78, 20, 3, 2), sill);
  sillBoard.position.set(0, -39, WIN.top - WIN.h - 20);
  sillBoard.name = "sill";
  group.add(sillBoard);

  // the cat's perch: a board 360 by 190 hung over the sill's front on two chains from the wall over the frame, a fleece on it
  const PERCH = { w: 360, d: 190, z: WIN.top - WIN.h + 24, dx: 0 };
  const board = mesh(roundedBox(PERCH.w, PERCH.d, 14, 4, 2), std("perch", 0.6));
  board.position.set(PERCH.dx, -PERCH.d / 2, PERCH.z - 14);
  board.name = "perch-board";
  group.add(board);
  // the fleece: a plump cushion 324 by 164 and 26 high, fuller at its sides, pressed in a little in the middle where the cat lies, its pile a
  // bump map and a sheen on it as of long soft hair
  const dent = (v) => {
    const r = (v.x / 120) ** 2 + (v.y / 52) ** 2;
    if (v.z > 14) v.z -= 4 * Math.max(0, 1 - r);
  };
  const fleeceMat = tint(new THREE.MeshPhysicalMaterial({ roughness: 1, sheen: 1, sheenRoughness: 0.55, sheenColor: new THREE.Color("#ffffff") }), "fleece");
  fleeceMat.bumpMap = noiseTexture(renderer, 256, 1.8, [7, 3.5]);
  fleeceMat.bumpScale = 1.6;
  const fleece = mesh(warp(pillow(162, 82, 26, 3.2, 0.55), dent), fleeceMat);
  fleece.position.set(PERCH.dx, -(PERCH.d - 26) / 2 - 12, PERCH.z);
  fleece.name = "fleece";
  group.add(fleece);
  // the chains: links of a gold wire, 6 px apart, each turned a quarter from the last, from the wall (just over the frame) to the board's front corner
  const gold = new THREE.MeshStandardMaterial({ color: "#c9a24a", roughness: 0.35, metalness: 0.9 });
  for (const x of [-168, 168]) {
    const top = WIN.top + 16;
    const a = new THREE.Vector3(x, -2, top),
      b = new THREE.Vector3(x, -(PERCH.d - 8) - 2, PERCH.z);
    const len = a.distanceTo(b),
      dir = b.clone().sub(a).normalize(),
      n = Math.floor(len / 6);
    const links = new THREE.InstancedMesh(new THREE.TorusGeometry(2.6, 0.9, 8, 14), gold, n);
    links.castShadow = true;
    const m4 = new THREE.Matrix4(),
      q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir),
      turn = new THREE.Quaternion();
    for (let i = 0; i < n; i++) {
      turn.setFromAxisAngle(new THREE.Vector3(0, 1, 0), (i % 2) * (Math.PI / 2));
      m4.compose(a.clone().addScaledVector(dir, i * 6 + 3), q.clone().multiply(turn), new THREE.Vector3(1, 1.7, 1));
      links.setMatrixAt(i, m4);
    }
    group.add(links);
  }
  return { group, height: WIN.top };
}
