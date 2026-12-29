// The small things of the desk and the wall (issue #160, ticket 07), as the former CSS room had them in size, place and look: ASF Plugins' pager, the post
// that lies on top of the old computer (a letter, an envelope and Cupid's sealed envelope), and Social Contacts Sync's cards taped to the right wall;
// and Homelab Control's rack, which the CSS room did not have.
// Each has its own origin, said at its head, and is put in the room by room-gl.js.

import { THREE, mesh, roundedBox, roundedRect, paint, warp, onFace } from "./kit.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

const std = (color, roughness = 0.6, extra) => new THREE.MeshStandardMaterial({ color, roughness, ...extra });
const decal = (map, extra) => new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, ...extra });
// a plane lying on a face, `w` east and `d` north (the canvas's top is north)
const lying = (w, d, material, z) => {
  const m = mesh(new THREE.PlaneGeometry(w, d), material, { cast: false });
  m.position.z = z;
  return m;
};
// a paper sheet: w by d by t, its top face (+z) with the picture, the rest its own colour
const sheet = (w, d, t, map, edge) => {
  const e = std(edge, 0.9);
  return mesh(new THREE.BoxGeometry(w, d, t), [e, e, e, e, std("#ffffff", 0.85, { map }), e]);
};
const loadImg = async (src) => {
  const img = new Image();
  img.src = src;
  await Promise.race([img.decode().catch(() => {}), new Promise((r) => setTimeout(r, 3000))]); // (a picture that never comes must not hold the room back)
  return img;
};
const safeDraw = (g, img, ...a) => {
  try {
    g.drawImage(img, ...a);
  } catch {} // (a picture that did not load leaves its place empty: the thing still stands)
};
// text wrapped to `maxW` at the context's font: its lines
const wrapLines = (g, text, maxW) => {
  const lines = [];
  let line = "";
  for (const word of text.split(" ")) {
    const t = line ? line + " " + word : word;
    if (g.measureText(t).width > maxW && line) {
      lines.push(line);
      line = word;
    } else line = t;
  }
  lines.push(line);
  return lines;
};

// ---- the pager: 120 by 78 and 16 high in the asf colour, a screen and a paper label on its top, a belt clip down its west side, two keys on its east ----
// The origin is the middle of its foot; the room puts it down turned 7 degrees counterclockwise from above.
export async function pager(renderer) {
  const group = new THREE.Group();
  const W = 120,
    D = 78,
    H = 16;
  const body = new THREE.ExtrudeGeometry(roundedRect(W - 3, D - 3, 9.5), { depth: H - 3, bevelEnabled: true, bevelThickness: 1.5, bevelSize: 1.5, bevelSegments: 3, curveSegments: 14 });
  body.translate(0, 0, 1.5);
  group.add(mesh(body, std("#b45309", 0.5)));
  // the belt clip: down the west side, from under the face to just over the mat
  const clip = mesh(roundedBox(7, 46, 10, 2, 2), std("#2b2f2e", 0.5));
  clip.position.set(-61.5, 0, 3);
  group.add(clip);
  // the two keys on the east side
  [15, -3].forEach((y) => {
    const key = mesh(roundedBox(6, 12, 7, 1.5, 2), std("#0a524c", 0.5));
    key.position.set(60, y, 5);
    group.add(key);
  });
  // the screen: 102 by 28, dark green glass in a darker frame, its message in faint green letters that glow a little. The message is one of the ones ASF-Notifier sends
  // (some of them errors, in red or amber), a new one now and then; a message longer than the window runs to its end and back, as the CSS room's did (index.html)
  const MESSAGES = [
    ["bot1 login failed (TwoFactorCodeMismatch), ASF stopped the bot", "#ff8f80"],
    ["bot3 needs input, ASF stopped the bot", "#ff8f80"],
    ["bot1 disconnected for 5 minutes (NoConnection)", "#f5c26b"],
    ["bot1 reconnected after 12 minutes", "#9fd8a0"],
    ["bot2 farming finished", "#9fd8a0"],
    ["bot2 started farming", "#9fd8a0"],
    ["bot2 farming stopped", "#9fd8a0"],
    ["bot3 stopped", "#9fd8a0"],
    ["ASF updated since the last start", "#9fd8a0"],
    ["test message, sent with !notifytest", "#9fd8a0"],
  ];
  const FONT = '500 11.5px "IBM Plex Mono", ui-monospace, monospace',
    WIN = 92; // (the width of the glass the letters run in)
  const st = { n: 4, x: 0, run: 0, leg: 0, t0: 0, nextAt: 0, drawn: "" };
  function drawLcd(g, emit, still) {
    const [text, color] = MESSAGES[st.n];
    if (!emit) {
      g.fillStyle = "#0b1510";
      g.beginPath();
      g.roundRect(0, 0, 102, 28, 4);
      g.fill();
      g.fillStyle = "#14211a";
      g.beginPath();
      g.roundRect(2, 2, 98, 24, 3);
      g.fill();
    } else {
      g.fillStyle = "#000";
      g.fillRect(0, 0, 102, 28);
    }
    g.save();
    g.beginPath();
    g.rect(5, 2, WIN, 24);
    g.clip();
    g.fillStyle = color;
    g.font = FONT;
    g.textBaseline = "middle";
    if (emit) {
      g.shadowColor = color;
      g.shadowBlur = 3;
    }
    let shown = text;
    if (still && g.measureText(text).width > WIN) {
      // (under reduced motion nothing runs: one message, cut short)
      while (shown.length > 1 && g.measureText(shown + "\u2026").width > WIN) shown = shown.slice(0, -1);
      shown += "\u2026";
    }
    st.run = Math.max(0, g.measureText(text).width - WIN);
    g.fillText(shown, 5 + st.x, 14.5);
    g.restore();
  }
  const screen = (emit) => paint(renderer, 102, 28, (g) => drawLcd(g, emit, true), { k: 6 }); // (cut short with a dots, as under reduced motion: where nothing runs it, the workbench's, it stays so)
  const mapTex = await screen(false),
    emitTex = await screen(true);
  const lcd = lying(102, 28, new THREE.MeshStandardMaterial({ map: mapTex, emissiveMap: emitTex, emissive: "#ffffff", emissiveIntensity: 0.45, roughness: 0.25, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), H + 0.1);
  lcd.position.set(0, 39 - 22, H + 0.1);
  group.add(lcd);
  // its paper label, "ASF Plugins", 106 by 23 below the screen
  const tag = await paint(renderer, 106, 23, (g) => {
    g.fillStyle = "#fbfbf6";
    g.beginPath();
    g.roundRect(0, 0, 106, 23, 3);
    g.fill();
    g.fillStyle = "#1d211f";
    g.font = '700 15.2px "Bricolage Grotesque", sans-serif';
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("ASF Plugins", 53, 12.2);
  }, { k: 8 });
  const label = lying(106, 23, decal(tag), H + 0.1);
  label.position.set(0, 39 - 47 - 11.5, H + 0.1);
  group.add(label);
  group.userData.lcd = lcd.material; // (its green letters glow more in the dark: gl/lighting.js)
  // the message and where it has run to, drawn again when either changes. Returns 0 when it has, for a frame at once (gl/lighting.js), else the ms till it should look
  // again (the line is held at its ends, the next message is some seconds off), or null when nothing will change (reduced motion)
  const redraw = (still) => {
    for (const tex of [mapTex, emitTex]) {
      const g = tex.image.getContext("2d"),
        k = tex.image.width / 102;
      g.setTransform(k, 0, 0, k, 0, 0);
      g.clearRect(0, 0, 102, 28);
      drawLcd(g, tex === emitTex, still);
      tex.needsUpdate = true;
    }
  };
  const smoothstep = (x) => x * x * (3 - 2 * x);
  group.userData.lcdTick = (now, still) => {
    let changed = false;
    if (still) {
      if (st.drawn !== "still:" + st.n) {
        st.x = 0;
        st.drawn = "still:" + st.n;
        redraw(true);
        return 0;
      }
      return null;
    }
    if (!st.t0 || st.drawn.startsWith("still")) {
      st.t0 = now;
      st.nextAt = now;
      st.drawn = "";
    }
    if (now >= st.nextAt && !document.hidden) {
      // a new message, from the start of its line, never before the last has run there and back
      let n;
      do n = Math.floor(Math.random() * MESSAGES.length);
      while (n === st.n);
      st.n = n;
      st.x = 0;
      st.t0 = now;
      redraw(false);
      st.leg = st.run ? Math.max(4, st.run / 22 / 0.6) : 0;
      st.nextAt = now + Math.max(8000 + Math.random() * 17000, 2 * st.leg * 1000 + 1500);
      changed = true;
    }
    if (st.run) {
      const ph = ((now - st.t0) / (st.leg * 1000)) % 2,
        u = ph <= 1 ? ph : 2 - ph,
        x = -st.run * smoothstep(Math.min(1, Math.max(0, (u - 0.2) / 0.6)));
      if (Math.abs(x - st.x) > 0.02) {
        st.x = x;
        redraw(false);
        changed = true;
      }
    }
    if (changed) return 0;
    if (document.hidden) return 2000;
    let wait = st.nextAt - now;
    if (st.run) {
      // (held at its start and its end: the time to where it moves again)
      const ph = ((now - st.t0) / (st.leg * 1000)) % 2;
      const hold = ph < 0.2 ? 0.2 - ph : ph < 0.8 ? 0 : ph < 1.2 ? 1.2 - ph : ph < 1.8 ? 0 : 2.2 - ph;
      wait = Math.min(wait, hold * st.leg * 1000);
    }
    return Math.max(30, wait);
  };
  return { group, height: H };
}

// ---- the rack: Homelab Control's, a small 10" open rack, 125 by 115 and 180 high, with six 1U units as its page has them, the fourth from the bottom in the project's colour and pulled out 26 px ----
// The origin is the middle of its foot; the front is -y. The unit that is pulled out is a group of its own, "rack-unit": it is what the opening move takes (gl/moves.js).
export async function rack(renderer) {
  const group = new THREE.Group();
  const metal = std("#22272a", 0.42, { metalness: 0.55 }),
    dark = std("#0c0f11", 0.7),
    steel = std("#aab1b6", 0.3, { metalness: 1 }),
    rubber = std("#17191a", 0.9);
  const led = (color) => std(color, 0.35, { emissive: color, emissiveIntensity: 0.7 });
  const green = led("#6fce8c"),
    amber = led("#ffbe4d");
  const box = (w, d, h, r, x, y, z) => roundedBox(w, d, h, r, 2).translate(x, y, z);
  const merged = (parts, material) => mesh(mergeGeometries(parts), material, { cast: false });
  // the frame: rubber feet, the bottom and top plates (slots in the top), four posts with their rail holes on the sides
  for (const x of [-50, 50]) for (const y of [-45, 45]) group.add(mesh(box(14, 14, 4, 1.5, x, y, 0), rubber));
  for (const z of [4, 172]) group.add(mesh(box(125, 115, 8, 2.5, 0, 0, z), metal));
  group.add(merged([-30, -20, -10, 0, 10, 20, 30].map((x) => box(4, 62, 0.6, 0.3, x, 4, 179.8)), dark));
  for (const x of [-56.5, 56.5])
    for (const y of [-47.5, 52.5]) {
      group.add(mesh(box(10, 10, 160, 1.8, x, y, 12), metal));
      group.add(merged([0, 1, 2, 3, 4, 5].map((i) => box(0.6, 3.6, 3.6, 0.3, x + Math.sign(x) * 4.9, y, 24 + 26.5 * i)), dark));
    }
  // the units, bottom to top: a front plate with its ears over the posts, two screws in each, two LEDs, the vent slots, and the case behind it
  const plate = new THREE.ExtrudeGeometry(roundedRect(119.4, 22.4, 2), { depth: 3.4, bevelEnabled: true, bevelThickness: 0.8, bevelSize: 0.8, bevelSegments: 2, curveSegments: 8 });
  plate.translate(0, 0, 0.8);
  for (let i = 0; i < 6; i++) {
    const accent = i === 3,
      back = accent ? -78.5 : -52.5, // (where the back of its front plate is: at the posts' front, the pulled one 26 px further out)
      face = back - 5;
    const unit = new THREE.Group();
    unit.position.z = 13.75 + 26.5 * i;
    unit.add(mesh(onFace(plate.clone(), "front", [0, back, 12]), std(accent ? "#1c6c8f" : "#39434a", 0.45, { metalness: 0.05, ...(accent && { emissive: "#1c6c8f", emissiveIntensity: 0.35 }) })));
    unit.add(mesh(box(96, 92, 21, 1.5, 0, back + 46, 1.5), std(accent ? "#10475f" : "#2b3338", 0.5, { metalness: 0.4 })));
    const screws = [];
    for (const x of [-55.5, 55.5]) for (const z of [5, 19]) screws.push(new THREE.CylinderGeometry(1.9, 1.9, 1.4, 14).translate(x, face - 0.3, z));
    unit.add(merged(screws, steel));
    [-44, -35].forEach((x, n) => {
      const lamp = mesh(new THREE.SphereGeometry(2.5, 14, 10).scale(1, 0.55, 1), accent && n === 0 ? amber : green, { cast: false });
      lamp.position.set(x, face - 0.2, 12);
      unit.add(lamp);
    });
    if (!accent) unit.add(merged([0, 1, 2, 3, 4, 5, 6, 7].map((n) => box(2.6, 0.8, 13, 0.35, -4 + 6 * n, face, 5.5)), dark));
    if (accent) {
      unit.name = "rack-unit";
      // (the project's name where its vents would be: the other objects on the desk say what they are)
      const map = await paint(renderer, 80, 16, (g) => {
        g.fillStyle = "#ffffff";
        g.font = '700 9.5px "Bricolage Grotesque", sans-serif';
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.fillText("Homelab Control", 40, 8.5, 78);
      }, { k: 6 });
      unit.add(mesh(onFace(new THREE.PlaneGeometry(80, 16), "front", [11, face - 0.15, 12]), decal(map, { emissive: "#ffffff", emissiveMap: map, emissiveIntensity: 0.6 }), { cast: false }));
    }
    group.add(unit);
  }
  plate.dispose();
  return { group, height: 180 };
}

// ---- the post on the old computer: a letter, an envelope, and on them Cupid's sealed envelope (736 by 192 on its page, here 0.4 of that) ----
// The origin is the middle of Cupid's envelope on the computer's top (at z = 320); the room puts it there. The letter and the envelope lie
// under it, turned as the CSS room had them.
export async function post(renderer) {
  const group = new THREE.Group();
  // the letter: cream, a fold down at 58%, ruled lines in its left part
  const letterMap = await paint(renderer, 230, 150, (g) => {
    g.fillStyle = "#f5eedc";
    g.fillRect(0, 0, 230, 150);
    g.fillStyle = "rgba(0,0,0,0.15)";
    g.fillRect(230 * 0.58, 0, 1, 150);
    g.fillStyle = "rgba(0,0,0,0.1)";
    for (let y = 40 + 22; y < 150; y += 23) g.fillRect(0, y, 230 * 0.55, 1);
  }, { k: 6 });
  const letter = sheet(230, 150, 0.7, letterMap, "#e9e1cb");
  letter.position.set(-15.4, 12.1, 0.35);
  letter.rotation.z = (-2 * Math.PI) / 180;
  group.add(letter);
  // the plain envelope: tan, the two lines of its flap crossing at its middle
  const envMap = await paint(renderer, 240, 120, (g) => {
    g.fillStyle = "#e7dcc4";
    g.fillRect(0, 0, 240, 120);
    g.strokeStyle = "rgba(0,0,0,0.08)";
    g.lineWidth = 1;
    [[160, 1], [20, 1]].forEach(([deg]) => {
      const a = ((deg - 90) * Math.PI) / 180; // (a line across the picture, at right angles to a CSS gradient of that angle)
      const dx = Math.cos(a + Math.PI / 2) * 300,
        dy = Math.sin(a + Math.PI / 2) * 300;
      g.beginPath();
      g.moveTo(120 - dx, 60 - dy);
      g.lineTo(120 + dx, 60 + dy);
      g.stroke();
    });
  }, { k: 6 });
  const env = sheet(240, 120, 0.7, envMap, "#d9ceb5");
  env.position.set(26.1, -14.9, 1.05);
  env.rotation.z = (21 * Math.PI) / 180;
  group.add(env);

  // Cupid's envelope, closed, as its page draws it at 736 by 192 and 1 rem = 16 px: the pocket, the flap folded down, the seal on its point,
  // the address, and the stamp with the logo
  const img = await loadImg("cupid.svg");
  const cupid = await paint(renderer, 736, 192, (g) => {
    const lg = g.createLinearGradient(0, 0, 736 * 0.17, 192);
    lg.addColorStop(0, "#f6e8eb");
    lg.addColorStop(1, "#ead3d9");
    g.fillStyle = lg;
    g.fillRect(0, 0, 736, 192);
    g.strokeStyle = "rgba(120,40,70,0.14)";
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(0, 192);
    g.lineTo(368, 0);
    g.moveTo(736, 192);
    g.lineTo(368, 0);
    g.stroke();
    g.fillStyle = "#e2c3cb"; // (the flap, folded down over the pocket to a point at its middle)
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(736, 0);
    g.lineTo(368, 112);
    g.closePath();
    g.fill();
    g.fillStyle = "#060203";
    g.font = '400 16px "Atkinson Hyperlegible", sans-serif';
    g.textBaseline = "alphabetic";
    g.fillText("To the agency,", 32, 133.4);
    g.fillText("with the whole workflow inside", 32, 159);
    // the stamp: white, a pink square in it with the logo
    g.save();
    g.shadowColor = "rgba(0,0,0,0.2)";
    g.shadowBlur = 4;
    g.shadowOffsetY = 2;
    g.fillStyle = "#fff";
    g.fillRect(736 - 24 - 67.2, 192 - 22.4 - 80, 67.2, 80);
    g.restore();
    g.fillStyle = "#fbe8ee";
    g.fillRect(736 - 24 - 67.2 + 5.6, 192 - 22.4 - 80 + 5.6, 56, 68.8);
    safeDraw(g, img, 736 - 24 - 67.2 + 5.6, 192 - 22.4 - 80 + 5.6 + (68.8 - 56) / 2, 56, 56);
  }, { k: 4 });
  const cupidSheet = sheet(294.4, 76.8, 0.7, cupid, "#e3cdd3");
  cupidSheet.position.z = 1.75;
  cupidSheet.rotation.z = (16 * Math.PI) / 180;
  group.add(cupidSheet);
  // the seal on the flap's point: a wax dome, 23 across and 1.8 high, a heart pressed in it (centre 368, 112 of the 736 by 192)
  const sealMap = await paint(renderer, 57.6, 57.6, (g) => {
    const rg = g.createRadialGradient(57.6 * 0.4, 57.6 * 0.35, 0, 57.6 * 0.4, 57.6 * 0.35, 57.6 * 0.7);
    rg.addColorStop(0, "#e35b8a");
    rg.addColorStop(1, "#a8234f");
    g.fillStyle = rg;
    g.beginPath();
    g.arc(28.8, 28.8, 28.8, 0, Math.PI * 2);
    g.fill();
    g.save();
    g.translate(14.4, 14.4);
    g.scale(1.2, 1.2);
    g.fillStyle = "rgba(255,255,255,0.55)";
    g.fill(new Path2D("M12 21s-7.5-4.6-9.6-9.2C.9 8.4 3 4.5 6.7 4.5c2.2 0 3.6 1.3 5.3 3.3 1.7-2 3.1-3.3 5.3-3.3 3.7 0 5.8 3.9 4.3 7.3C19.5 16.4 12 21 12 21z"));
    g.restore();
  }, { k: 8 });
  const R = 11.52;
  const dome = warp(new THREE.PlaneGeometry(2 * R, 2 * R, 36, 36), (v) => {
    const q = (v.x * v.x + v.y * v.y) / (R * R);
    v.z = 1.8 * Math.max(0, 1 - q) ** 0.6;
  });
  const seal = mesh(dome, new THREE.MeshStandardMaterial({ map: sealMap, transparent: true, alphaTest: 0.5, roughness: 0.35 }), { cast: false });
  // (the flap's point is 16 css px under the envelope's middle, 6.4 scene px to its south, turned with it)
  const a = (16 * Math.PI) / 180;
  seal.position.set(6.4 * Math.sin(a), -6.4 * Math.cos(a), 2.1);
  seal.rotation.z = a;
  group.add(seal);
  return { group, height: 4 };
}

// ---- the cards pinned on the right wall: three contact cards, fanned and taped, the front one with its face ----
// The origin is the middle of the front card's place on the wall's face; x runs along the wall as a reader of it reads (south), y up, z out into the
// room, so that the card's picture reads from the room; the room turns the whole to the wall and puts it at (706, 240.56, 170.33).
export async function cards(renderer) {
  const holder = new THREE.Group();
  const group = new THREE.Group();
  holder.add(group);
  const W = 390,
    H = 180;
  const paper = "#fbfbf6";
  const draw = (face, g, bars = [0.8, 0.55]) => {
    g.fillStyle = paper;
    g.beginPath();
    g.roundRect(0, 0, 260, 120, 10);
    g.fill();
    g.save();
    g.beginPath();
    g.arc(18 + 29, 31 + 29, 29, 0, Math.PI * 2); // (the face: a disc, with its head and shoulders when it has one)
    g.clip();
    g.fillStyle = face ? "#5b4cf0" : "#d6d3cc";
    g.fillRect(18, 31, 58, 58);
    if (face) {
      g.fillStyle = "#ffd9b8";
      g.beginPath();
      g.arc(47, 31 + 13 + 11, 11, 0, Math.PI * 2);
      g.fill();
      g.beginPath();
      g.ellipse(47, 31 + 38 + 15, 22, 15, 0, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
    const maxW = 260 - 18 - 90;
    if (face) {
      g.fillStyle = "#1d211f";
      g.font = '700 18.4px "Bricolage Grotesque", sans-serif';
      const tl = wrapLines(g, "Social Contacts Sync", maxW);
      g.font = '400 13.6px "Atkinson Hyperlegible", sans-serif';
      const sl = wrapLines(g, "Every contact gets a face", maxW);
      const th = tl.length * 22.1 + sl.length * 17.7;
      let y = (120 - th) / 2;
      g.font = '700 18.4px "Bricolage Grotesque", sans-serif';
      tl.forEach((l) => {
        g.fillText(l, 90, y + 14.8);
        y += 22.1;
      });
      g.fillStyle = "#555b57";
      g.font = '400 13.6px "Atkinson Hyperlegible", sans-serif';
      sl.forEach((l) => {
        g.fillText(l, 90, y + 12.8);
        y += 17.7;
      });
    } else {
      g.fillStyle = "#d6d3cc";
      [[49, bars[0]], [63, bars[1]]].forEach(([y, f]) => {
        g.beginPath();
        g.roundRect(90, y, maxW * f, 8, 4);
        g.fill();
      });
    }
  };
  const makeCard = async (face, bars) => {
    const map = await paint(renderer, 260, 120, (g) => draw(face, g, bars), { k: 6 });
    map.repeat.set(1 / (W - 0.6), 1 / (H - 0.6)); // (the card's top face has the outline's own px for uv)
    map.offset.set(0.5, 0.5);
    const g = new THREE.ExtrudeGeometry(roundedRect(W - 0.6, H - 0.6, 14.7), { depth: 0.4, bevelEnabled: true, bevelThickness: 0.3, bevelSize: 0.3, bevelSegments: 1, curveSegments: 10 });
    g.translate(0, 0, 0.3);
    const top = std("#ffffff", 0.8, { map }),
      edge = std(paper, 0.9);
    return mesh(g, [top, edge]);
  };
  // back to front: each a little nearer the room, as the CSS room's order stacked them; their places and turns measured on it (px of the wall, x south, y up)
  for (const [x, y, deg, face, z, bars] of [[-21.6, -13.8, 12, false, -1.4, [0.8, 0.55]], [18.2, 5.4, -2, false, -0.7, [0.7, 0.45]], [0, 0, 3, true, 0]]) {
    const c = await makeCard(face, bars);
    c.position.set(x, y, z);
    c.rotation.z = (deg * Math.PI) / 180;
    group.add(c);
  }
  // the two strips of tape that hold them, 6 px nearer the room than the front card: translucent, a pale straw, turned as the CSS room had them
  for (const [x, y, deg] of [[-171.1, 92.4, 38], [251.9, 62.6, -32]]) {
    const t = mesh(new THREE.BoxGeometry(120, 36, 0.5), new THREE.MeshStandardMaterial({ color: "#f0e7cc", transparent: true, opacity: 0.85, roughness: 0.9 }), { cast: false });
    t.position.set(x, y, 6);
    t.rotation.z = (deg * Math.PI) / 180;
    t.name = "tape"; // (the cards' move leaves them stuck to the wall: gl/moves.js)
    group.add(t);
  }
  // (the wall's own frame: x runs south, y up, z out of the wall into the room, which is west)
  const basis = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(-1, 0, 0));
  holder.quaternion.setFromRotationMatrix(basis);
  return { group: holder, height: H };
}
