// What Willy's box has been through (issue #160, a follow-up of ticket 08): packing tape across it with the logos of the owner's apps on it, a little
// the worse for wear (ragged ends, a curling corner, scuffs), and the claw marks and torn board inside, where he has scratched at it. Each is a decal, a
// picture on a plane just over a face of the box (a face's own picture and the board's, apart), drawn at 4 px to each px of the room, from a seeded
// random hand so that it is the same on every visit. The tape is one branded strip all round the box.

import { THREE, mesh, paint, onFace } from "./kit.js";

const LOGOS = ["logo.svg", "nutreek.svg", "cupid.svg", "planora.svg", "social-contacts-sync.svg", "asf-notifier.svg"];

const rngOf = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const loadImg = async (src) => {
  const img = new Image();
  img.src = src;
  let timer;
  await Promise.race([img.decode().catch(() => {}), new Promise((r) => (timer = setTimeout(r, 3000)))]);
  clearTimeout(timer);
  return img;
};
const safe = (g, img, ...a) => {
  try {
    g.drawImage(img, ...a);
  } catch {}
};

// a piece of tape at (cx, cy) w by h, turned by ang (radians), the ends ragged, drawn in `fill` at `alpha`, a lit band along it, a few lines on it as it has been
// scraped; `peel` puts a lifted, curled corner at one end. What is printed on it (logos, words) is drawn by `print`, in the piece's own frame, x along it.
function tape(g, rng, cx, cy, w, h, ang, { fill, alpha = 0.88, peel = 0, print }) {
  g.save();
  g.translate(cx, cy);
  g.rotate(ang);
  const notch = (x0, dir) => {
    const pts = [];
    for (let y = -h / 2; y <= h / 2 + 0.1; y += 2.5) pts.push([x0 + dir * (rng() * 3.2), y]);
    return pts;
  };
  const L = notch(-w / 2, 1),
    R = notch(w / 2, -1);
  g.beginPath();
  g.moveTo(-w / 2 + 1, -h / 2);
  g.lineTo(w / 2 - 1, -h / 2);
  R.forEach(([x, y]) => g.lineTo(x, y));
  g.lineTo(-w / 2 + 1, h / 2);
  L.slice().reverse().forEach(([x, y]) => g.lineTo(x, y));
  g.closePath();
  g.save();
  g.globalAlpha = alpha;
  g.fillStyle = fill;
  g.fill();
  g.restore();
  g.clip();
  // the light along it, the edges a little darker, where it has been rubbed lighter
  const lg = g.createLinearGradient(0, -h / 2, 0, h / 2);
  lg.addColorStop(0, "rgba(255,255,255,0.05)");
  lg.addColorStop(0.3, "rgba(255,255,255,0.28)");
  lg.addColorStop(0.6, "rgba(255,255,255,0.04)");
  lg.addColorStop(1, "rgba(0,0,0,0.14)");
  g.fillStyle = lg;
  g.fillRect(-w / 2, -h / 2, w, h);
  if (print) print(g, w, h);
  // scuffs and creases
  g.lineWidth = 0.7;
  for (let i = 0; i < 6; i++) {
    g.strokeStyle = rng() < 0.5 ? "rgba(255,255,255,0.5)" : "rgba(60,40,10,0.3)";
    const x = (rng() - 0.5) * w,
      y = (rng() - 0.5) * h;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + (rng() - 0.5) * 26, y + (rng() - 0.5) * 6);
    g.stroke();
  }
  if (peel) {
    // a corner lifted and curling: lighter, with its shadow under it
    const s = peel,
      x = w / 2;
    g.fillStyle = "rgba(60,40,10,0.35)";
    g.beginPath();
    g.moveTo(x - s, -h / 2);
    g.lineTo(x, -h / 2);
    g.lineTo(x, -h / 2 + s * 1.1);
    g.closePath();
    g.fill();
    g.fillStyle = "rgba(255,255,255,0.7)";
    g.beginPath();
    g.moveTo(x - s * 0.9, -h / 2);
    g.lineTo(x - 0.5, -h / 2 + s);
    g.lineTo(x - 0.5, -h / 2);
    g.closePath();
    g.fill();
  }
  g.restore();
}

// claw marks: four lines side by side, a little curved, lighter than the board (the fibres bared) with a thin shadow beside each
function claws(g, rng, x, y, len, ang) {
  g.save();
  g.translate(x, y);
  g.rotate(ang);
  g.lineCap = "round";
  for (let i = 0; i < 4; i++) {
    const o = (i - 1.5) * 4.2 + (rng() - 0.5) * 1.2,
      l = len * (0.8 + rng() * 0.25),
      bend = (rng() - 0.5) * 8;
    g.strokeStyle = "rgba(70,42,12,0.35)";
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(o + 1, 0);
    g.quadraticCurveTo(o + bend + 1, l / 2, o + 1, l);
    g.stroke();
    g.strokeStyle = "rgba(246,226,176,0.9)";
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(o, 0);
    g.quadraticCurveTo(o + bend, l / 2, o, l);
    g.stroke();
  }
  g.restore();
}

// a patch where the top layer of the board is torn off, the corrugation showing: lighter, its flutes drawn, a dark rim
function torn(g, rng, x, y, w, h) {
  const pts = [];
  const n = 14;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    pts.push([x + Math.cos(a) * (w / 2) * (0.7 + rng() * 0.4), y + Math.sin(a) * (h / 2) * (0.7 + rng() * 0.4)]);
  }
  const path = () => {
    g.beginPath();
    pts.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py)));
    g.closePath();
  };
  path();
  g.fillStyle = "rgba(60,36,10,0.35)";
  g.save();
  g.translate(0.8, 1);
  path();
  g.fill();
  g.restore();
  path();
  g.fillStyle = "#e3c78e";
  g.fill();
  g.save();
  path();
  g.clip();
  g.strokeStyle = "rgba(120,80,30,0.45)";
  g.lineWidth = 0.8;
  for (let k = -h; k < h; k += 3) {
    g.beginPath();
    g.moveTo(x - w, y + k);
    g.lineTo(x + w, y + k + 2);
    g.stroke();
  }
  g.restore();
}

// scuffs, grime lower down, a frayed top edge: what a face of the box has had done to it, `top` which edge is its top
function weather(g, rng, w, h, bottomDark = 0.18) {
  const gl = g.createLinearGradient(0, 0, 0, h);
  gl.addColorStop(0, "rgba(70,45,15,0)");
  gl.addColorStop(0.6, "rgba(70,45,15,0.02)");
  gl.addColorStop(1, `rgba(70,45,15,${bottomDark})`);
  g.fillStyle = gl;
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 26; i++) {
    g.strokeStyle = rng() < 0.6 ? "rgba(246,228,186,0.28)" : "rgba(60,38,12,0.16)";
    g.lineWidth = 0.6 + rng();
    const x = rng() * w,
      y = rng() * h;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + (rng() - 0.5) * 30, y + (rng() - 0.5) * 8);
    g.stroke();
  }
}

export async function boxWear(renderer, { W, D, H, T }) {
  const group = new THREE.Group();
  const imgs = await Promise.all(LOGOS.map(loadImg));
  const layer = (map, w, h, face, at, shadow = false) => {
    const m = mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, depthWrite: false }), { cast: false, receive: true });
    onFace(m.geometry, face, at);
    group.add(m);
    return m;
  };
  const K = 4;

  // ---- the outside: the south face and the west face, the two the reader sees ----
  const FACES = { south: { w: W, h: H }, west: { w: D, h: H } };
  const outside = {};
  for (const [name, { w, h }] of Object.entries(FACES)) {
    outside[name] = await paint(renderer, w, h, (g) => {
      const rng = rngOf(name === "south" ? 11 : 23);
      weather(g, rng, w, h);
      // the corner where the two meet, rubbed lighter and frayed
      // (the south picture's x runs east, so the south west corner is its x = 0; the west picture's runs south, so it is its x = w)
      const edge = name === "south" ? 0 : w - 5;
      g.fillStyle = "rgba(240,218,168,0.35)";
      g.fillRect(edge, 0, 5, h);
      for (let y = 0; y < h; y += 4 + rng() * 5) {
        g.fillStyle = "rgba(240,218,168,0.5)";
        g.fillRect(edge + (name === "south" ? 4 : -rng() * 5), y, 2 + rng() * 3, 2 + rng() * 2);
      }
      drawTapes(g, rng, name, w, h);
    }, { k: K });
  }
  function drawTapes(g, rng, name, w, h) {
    const logoAt = (i) => imgs[i % imgs.length];
    const printLogos = (spacing, size, start = 0) => (gg, tw, th) => {
      for (let x = -tw / 2 + spacing / 2 + start, i = 0; x < tw / 2; x += spacing, i++) {
        gg.save();
        gg.globalAlpha = 0.95;
        safe(gg, logoAt(i), x - size / 2, -size / 2, size, size);
        gg.restore();
      }
    };
    // one branded strip all round at the height of the box's middle, its logos every 56 px; on the south face it begins a little in from the west corner and
    // runs east to a lifted end, on the west it comes in at that corner and ends short of the north
    const tw = name === "south" ? w - 12 : w - 26;
    tape(g, rng, name === "south" ? 6 + tw / 2 : w - 4 - tw / 2, 44, tw, 34, name === "south" ? -0.012 : 0.01, { fill: "#b8782a", alpha: 0.96, peel: name === "south" ? 9 : 0, print: printLogos(56, 26, 6) });
    // and a second strip down over the rim, near the corner
    tape(g, rng, name === "south" ? 70 : w - 60, h - 20, 22, 64, name === "south" ? 1.45 : 1.7, { fill: "#b8782a", alpha: 0.92, print: printLogos(56, 16, 8) });
  }
  layer(outside.south, W, H, "front", [0, -D / 2 - 0.12, H / 2]);
  layer(outside.west, D, H, "west", [-W / 2 - 0.12, 0, H / 2]);

  // ---- the inside: the north wall and the east wall, and the floor, scratched and torn where he has been at them ----
  const inside = {
    north: await paint(renderer, W - 2 * T, H, (g) => {
      const rng = rngOf(37);
      weather(g, rng, W - 2 * T, H, 0.1);
      torn(g, rng, 60, 26, 34, 22);
      torn(g, rng, 186, 62, 24, 14);
      for (const [x, y, l, a] of [[30, 18, 56, 0.1], [112, 30, 70, -0.08], [150, 14, 48, 0.2], [214, 34, 60, -0.15], [88, 12, 40, 0.3]]) claws(g, rng, x, y, l, a);
      // the top edge frayed
      for (let x = 0; x < W - 2 * T; x += 3 + rng() * 5) {
        g.fillStyle = "rgba(246,226,176,0.7)";
        g.fillRect(x, 0, 2 + rng() * 3, 1 + rng() * 3);
      }
    }, { k: K }),
    east: await paint(renderer, D - 2 * T, H, (g) => {
      const rng = rngOf(53);
      weather(g, rng, D - 2 * T, H, 0.1);
      torn(g, rng, 150, 40, 40, 26);
      torn(g, rng, 56, 20, 22, 14);
      for (const [x, y, l, a] of [[40, 26, 62, 0.05], [96, 12, 70, -0.12], [196, 30, 54, 0.18], [124, 40, 44, -0.25], [226, 14, 50, 0.1]]) claws(g, rng, x, y, l, a);
      for (let x = 0; x < D - 2 * T; x += 3 + rng() * 5) {
        g.fillStyle = "rgba(246,226,176,0.7)";
        g.fillRect(x, 0, 2 + rng() * 3, 1 + rng() * 3);
      }
    }, { k: K }),
    floor: await paint(renderer, W - 2 * T, D - 2 * T, (g) => {
      const rng = rngOf(71);
      const w = W - 2 * T,
        d = D - 2 * T;
      weather(g, rng, w, d, 0.05);
      // fur, a scratched spot where he turns round, the seam of the board with a strip of tape over it that has come away at one end
      for (const [x, y, l, a] of [[70, 80, 60, 0.9], [160, 150, 48, -0.6], [110, 190, 56, 0.3], [190, 60, 40, 1.4]]) claws(g, rng, x, y, l, a);
      torn(g, rng, 120, 120, 44, 30);
      tape(g, rng, w / 2, d * 0.7, w - 20, 22, 0.02, { fill: "#d7ae62", alpha: 0.85, peel: 10, print: (gg, tw) => { for (let x = -tw / 2 + 26, i = 0; x < tw / 2; x += 52, i++) safe(gg, imgs[i % imgs.length], x - 8, -8, 16, 16); } });
      g.fillStyle = "rgba(244,241,234,0.55)";
      for (let i = 0; i < 16; i++) {
        g.beginPath();
        g.ellipse(rng() * w, rng() * d, 3 + rng() * 4, 1 + rng() * 1.5, rng() * 3, 0, Math.PI * 2);
        g.fill();
      }
    }, { k: K }),
  };
  layer(inside.north, W - 2 * T, H, "front", [0, D / 2 - T - 0.12, H / 2]);
  layer(inside.east, D - 2 * T, H, "west", [W / 2 - T - 0.12, 0, H / 2]);
  layer(inside.floor, W - 2 * T, D - 2 * T, "top", [0, 0, 5.14]);

  // ---- the flap, with its strip of tape across it ----
  const flapMap = await paint(renderer, W - 2 * T, 74, (g) => {
    const rng = rngOf(97);
    weather(g, rng, W - 2 * T, 74, 0.12);
    tape(g, rng, (W - 2 * T) / 2, 34, W - 2 * T - 24, 26, 0.01, { fill: "#d7ae62", alpha: 0.9, peel: 8, print: (gg, tw) => { for (let x = -tw / 2 + 28, i = 0; x < tw / 2; x += 56, i++) safe(gg, imgs[i % imgs.length], x - 11, -11, 22, 22); } });
    claws(g, rng, 60, 8, 40, 0.1);
  }, { k: K });
  return { group, flapMap };
}
