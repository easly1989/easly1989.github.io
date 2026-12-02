// The shelf on the right wall with its brackets, the potted plant and the radio with its little projector (issue #160, ticket 05).
// The set's origin is on the right wall's face at the shelf's north end (css x = 1350, y = 520), x east (the wall is at x = 0 and
// beyond), y north (the shelf runs south, to negative y), z up from the mat: the room puts it down at (710, -80, 0) of the scene.
// The shelf is 112 deep and 700 long, its board 18 thick with its top 170 up, on three brackets; the plant stands at its north end
// (a blue glazed pot 56 square and 58 high), the radio at its south end (84 by 210 and 120 high, in beige) with a projector on it.

import { THREE, mesh, tint, roundedBox, roundedRect, extrude, paint, noiseTexture } from "./kit.js";

const std = (key, roughness = 0.7, extra) => tint(new THREE.MeshStandardMaterial({ roughness, ...extra }), key);
// the shelf's own px (css x, y) to the set's frame
const sx = (x) => x - 1350;
const sy = (y) => -(y - 520);

// a leaf: a blade lofted from its base up and out, `len` long, `wid` across at its widest, bending over by `bend` radians, folded along
// its middle, drawn double-sided; it lies in the x-z plane, rising from the origin along +x as it bends
function leaf(len, wid, bend, material) {
  const N = 18,
    COLS = [-1, -0.5, 0, 0.5, 1];
  const pos = [],
    uv = [],
    idx = [];
  let x = 0,
    z = 0,
    a = 0.12; // (the angle from upright)
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    a += (bend / N) * (0.4 + t * 1.2);
    if (i) {
      x += Math.sin(a) * (len / N);
      z += Math.cos(a) * (len / N);
    }
    const w = wid * Math.min(1, t / 0.14) * Math.pow(1 - t, 0.5) * (1 + 0.18 * Math.sin(t * 9)); // (widest near the base, to a point, a little wavy)
    for (const s of COLS) {
      // a fold along the middle (the midrib stands up, the edges droop and curl), the blade's own width across
      pos.push(x, s * w * 0.5, z + (1 - Math.abs(s)) * w * 0.16 - s * s * w * 0.1);
      uv.push((s + 1) / 2, t);
    }
  }
  for (let i = 0; i < N; i++)
    for (let k = 0; k < COLS.length - 1; k++) {
      const a0 = i * COLS.length + k,
        b0 = (i + 1) * COLS.length + k;
      idx.push(a0, b0, a0 + 1, a0 + 1, b0, b0 + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return mesh(g, material);
}
// the veins of a leaf as a picture, a pale midrib and side veins slanting up from it, to be the leaf's colour map and bump
function veins(renderer) {
  const cv = document.createElement("canvas");
  cv.width = 128;
  cv.height = 512;
  const g = cv.getContext("2d");
  g.fillStyle = "#e4eadc";
  g.fillRect(0, 0, 128, 512);
  g.strokeStyle = "rgba(255,255,255,0.9)";
  g.lineWidth = 6;
  g.beginPath();
  g.moveTo(64, 0);
  g.lineTo(64, 512);
  g.stroke();
  g.strokeStyle = "rgba(120,140,110,0.55)";
  g.lineWidth = 2;
  for (let y = 20; y < 512; y += 26) {
    g.beginPath();
    g.moveTo(64, y);
    g.quadraticCurveTo(96, y - 14, 126, y - 44);
    g.moveTo(64, y);
    g.quadraticCurveTo(32, y - 14, 2, y - 44);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return t;
}

export async function plant(renderer) {
  const group = new THREE.Group();
  // the pot: a square body in blue glaze, a rim standing out round its mouth, a foot ring
  const glaze = tint(new THREE.MeshPhysicalMaterial({ roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.12 }), "pot");
  // (the pot whole, and what grows in it, are groups of their own: the pot breaks into pieces and the rest goes with the big one, gl/pot.js)
  const whole = new THREE.Group();
  whole.name = "pot-whole";
  group.add(whole);
  whole.add(mesh(roundedBox(56, 56, 52, 8, 4), glaze));
  const lip = new THREE.ExtrudeGeometry(roundedRect(60, 60, 9, roundedRect(46, 46, 6)), { depth: 4, bevelEnabled: true, bevelThickness: 1, bevelSize: 1, bevelSegments: 3, curveSegments: 8 });
  lip.translate(0, 0, 53);
  whole.add(mesh(lip, glaze));
  whole.add(mesh(roundedBox(50, 50, 3, 2, 2), glaze)); // (its foot: the pot's own base, set in)
  const foliage = new THREE.Group();
  foliage.name = "foliage";
  group.add(foliage);
  // the soil in its mouth, rough, with a few pebbles on it
  const soilMat = std("soil", 1);
  soilMat.bumpMap = noiseTexture(renderer, 128, 3, [2, 2]);
  soilMat.bumpScale = 3;
  const soil = mesh(roundedBox(45, 45, 4, 2, 2), soilMat);
  soil.name = "soil";
  soil.position.z = 51;
  foliage.add(soil);
  let seed = 31;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const stone = new THREE.MeshStandardMaterial({ color: "#8a8478", roughness: 0.8 });
  for (let i = 0; i < 7; i++) {
    const p = mesh(new THREE.IcosahedronGeometry(1.6 + rnd() * 1.6, 1), stone);
    p.scale.z = 0.6;
    p.name = "pebble";
    p.position.set((rnd() - 0.5) * 38, (rnd() - 0.5) * 38, 55.4);
    foliage.add(p);
  }
  // thirteen leaves in four greens, with their veins, round the base: tall ones in the middle, longer ones arching out, a few low
  const tex = veins(renderer);
  const greens = ["#4f8a3c", "#5a9a44", "#447a34", "#66a24c"].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.5, side: THREE.DoubleSide, map: tex, bumpMap: tex, bumpScale: 0.6 }));
  const spec = [[0, 96, 0.8], [28, 110, 1.0], [55, 84, 0.9], [83, 102, 1.1], [110, 78, 0.7], [138, 106, 1.0], [166, 90, 0.85], [195, 112, 1.2], [222, 88, 0.95], [250, 100, 1.05], [277, 76, 0.75], [305, 108, 1.1], [333, 92, 0.9]];
  spec.forEach(([deg, len, bend], i) => {
    const l = leaf(len, 20 + (i % 3) * 2, bend, greens[i % greens.length]);
    l.rotation.z = (deg * Math.PI) / 180;
    l.position.set(Math.cos((deg * Math.PI) / 180) * 3, Math.sin((deg * Math.PI) / 180) * 3, 54);
    l.name = "leaf";
    foliage.add(l);
  });
  group.userData.apart = true; // (a body of the physics once it is up, not a collider of the shelf: gl/physics.js)
  group.userData.glaze = glaze;
  group.userData.soilMat = soilMat;
  return { group, height: 58 + 110 };
}

export async function radio(renderer) {
  const group = new THREE.Group();
  // the case: 84 wide (x), 210 long (y) and 120 high, its edges rounded, standing on the shelf
  group.add(mesh(roundedBox(84, 210, 120, 12, 4), std("radio", 0.55)));
  // its face, the side towards the room (west): a dial of cream with its ticks and a red needle at the north end, a grille of slats to the
  // south, a lamp; painted 210 by 120 and laid on the case's side (u runs south from the north end)
  const face = await paint(renderer, 210, 120, (g) => {
    g.fillStyle = "#f3ead2";
    g.beginPath();
    g.roundRect(10, 10, 190, 34, 4); // (the tuning dial takes the whole length of the face, 190 px)
    g.fill();
    g.fillStyle = "#8d8169";
    for (let x = 16; x < 196; x += 9) g.fillRect(x, 30, 1, 12);
    g.fillStyle = "#5a4a36";
    g.beginPath();
    g.roundRect(100, 48, 100, 64, 8);
    g.fill();
    g.fillStyle = "#8a7556";
    for (let x = 103; x < 198; x += 7) g.fillRect(x, 50, 4, 60);
  });
  // the dial is lit from behind by the radio's lamp when it plays: what glows is only the dial's cream (with its ticks darker and its needle red), as an emissive
  // map; its strength is `userData.dial.emissiveIntensity`, which gl/lighting.js sets
  const glowMap = await paint(renderer, 210, 120, (g) => {
    g.fillStyle = "#000";
    g.fillRect(0, 0, 210, 120);
    g.fillStyle = "#fff";
    g.beginPath();
    g.roundRect(10, 10, 190, 34, 4);
    g.fill();
    g.fillStyle = "#6f6246";
    for (let x = 16; x < 196; x += 9) g.fillRect(x, 30, 1, 12);
  });
  const faceMat = new THREE.MeshStandardMaterial({ map: face, emissive: "#ffd9a0", emissiveMap: glowMap, emissiveIntensity: 0, roughness: 0.6, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  group.userData.dial = faceMat;
  const faceMesh = mesh(new THREE.PlaneGeometry(210, 120), faceMat, { cast: false });
  // (its basis: x runs south, y up, normal west)
  faceMesh.geometry.applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(-1, 0, 0)));
  faceMesh.position.set(-42.2, 0, 60);
  group.add(faceMesh);
  // the needle, which slides along the dial with the station, and the red lamp that says the radio is on: parts of their own, in front of the face (u runs south from
  // the dial's north end, 105 at the face's middle; the dial is 33 down from the face's middle)
  const onFace = (geo) => geo.applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(-1, 0, 0)));
  const part = (geo, color, emissive) => {
    const m = mesh(onFace(geo), new THREE.MeshStandardMaterial({ color, emissive, emissiveIntensity: 0, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), { cast: false });
    group.add(m);
    return m;
  };
  const needle = part(new THREE.PlaneGeometry(4.5, 32), "#c0392b", "#ff3b20");
  const NEEDLE = { from: 16, span: 177 }; // (where it stands, from the dial's north end, for the first station and the last)
  needle.position.set(-42.7, 105 - (NEEDLE.from + 0.4 * NEEDLE.span), 93);
  const lamp = part(new THREE.CircleGeometry(4.5, 20), "#4a2a22", "#ff2a1a");
  lamp.position.set(-42.7, 105 - 18, 60 + 60 - 66);
  group.userData.needle = needle.material;
  group.userData.led = lamp.material;
  // the two knobs, 34 across and 8 proud, below the dial, each with a notch, turned differently
  const knobMat = new THREE.MeshStandardMaterial({ color: "#3b3027", roughness: 0.5 });
  const notch = new THREE.MeshStandardMaterial({ color: "#e8dcc0", roughness: 0.6 });
  [28, 70].forEach((u, i) => {
    const k = new THREE.Group();
    const cap = mesh(new THREE.CylinderGeometry(17, 17, 8, 32), knobMat);
    cap.rotation.z = Math.PI / 2;
    k.add(cap);
    const n = mesh(new THREE.BoxGeometry(1.5, 3, 11), notch);
    n.position.set(-4.2, 0, 6);
    k.add(n);
    k.rotation.x = i ? 0.5 : -1.0;
    k.name = i ? "knob-tune" : "knob-power"; // (the link layer's: gl/links.js)
    k.position.set(-46, 105 - u, 31);
    group.add(k);
  });
  // the projector on top: a toothed wheel 84 across and 8 thick, and on it a wedge 52 by 60, 32 high at the room's side and 14 at the wall's,
  // turned 45 degrees (the CSS room's `rotateZ(-45deg)`) when it is out. Off, it is not there: it sinks into the radio, turning, through a
  // round slot in the top (the case's top, z = 120, clips it), and comes out the same way when the radio plays. setOn(on) does it, in 0.8 s,
  // or at once under reduced motion; it asks for a frame each step ("gl-redraw", which the room and the workbench listen to).
  const slotMat = new THREE.MeshStandardMaterial({ color: "#2a2218", roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const slot = mesh(new THREE.CircleGeometry(36, 48), slotMat, { cast: false }); // (as wide as the wheel: the case's top is rounded over the last 12 px, so out there it lies a hair under the slot)
  slot.position.set(0, 65, 120.3);
  group.add(slot);
  const clip = new THREE.Plane(new THREE.Vector3(0, 0, 1), -120);
  const projMat = (m = std("radio", 0.5)) => {
    m.clippingPlanes = [clip];
    m.clipShadows = true;
    return m;
  };
  const wheel = mesh(new THREE.CylinderGeometry(36, 36, 8, 48), projMat(new THREE.MeshStandardMaterial({ color: "#6f5e4c", roughness: 0.5 }))); // (a brown plate, as the CSS room's wheel)
  wheel.rotation.x = Math.PI / 2;
  wheel.position.set(0, 0, -4);
  const wedgeGeo = extrude([[0, 0], [52, 0], [52, 14], [0, 32]], 60, 0.8);
  wedgeGeo.rotateX(Math.PI / 2); // (its outline stands up, its depth runs south)
  wedgeGeo.translate(-26, 30, 0);
  const projector = new THREE.Group();
  projector.add(wheel, mesh(wedgeGeo, projMat()));
  group.add(projector);
  const OUT = { z: 128, turn: (45 * Math.PI) / 180 },
    IN = { z: 84, turn: (-135 * Math.PI) / 180 }; // (down in the radio, half a turn and a quarter back)
  let t = 0, // 0 in, 1 out
    on = false,
    raf = 0;
  // How it comes out (the owner picks, with the panel's buttons): the first look (rising and turning together, smooth), a spring (it overshoots and settles), or a turret
  // (it rises straight up first, then turns to its aim with a little overshoot, and nods once as it stops)
  const smooth = (k) => k * k * (3 - 2 * k);
  const back = (k) => 1 + 2.70158 * (k - 1) ** 3 + 1.70158 * (k - 1) ** 2;
  const clamp = (k) => Math.max(0, Math.min(1, k));
  let style = "turret";
  const pose = () => {
    let rise = smooth(t),
      turn = rise,
      nod = 0;
    if (style === "spring") {
      rise = back(t);
      turn = back(clamp((t - 0.1) / 0.9));
    } else if (style === "turret") {
      rise = smooth(clamp(t / 0.5));
      turn = back(clamp((t - 0.4) / 0.6));
      nod = t > 0.85 ? Math.sin(((t - 0.85) / 0.15) * Math.PI) * 0.06 : 0;
    }
    projector.position.set(0, 65, IN.z + (OUT.z - IN.z) * rise);
    projector.rotation.z = IN.turn + (OUT.turn - IN.turn) * turn;
    projector.rotation.x = nod;
    projector.visible = t > 0.001;
    clip.constant = -group.localToWorld(new THREE.Vector3(0, 0, 120)).z; // (the case's top, wherever the radio stands)
    window.dispatchEvent(new Event("gl-redraw"));
  };
  const reduced = () => (window.reducedMotion ? window.reducedMotion() : matchMedia("(prefers-reduced-motion: reduce)").matches);
  const api = {
    setOn(next) {
      on = !!next;
      cancelAnimationFrame(raf);
      if (reduced()) {
        t = on ? 1 : 0;
        return pose();
      }
      let last = null; // (the first frame's own time, which may be before now: a step is never a negative one)
      const step = (now) => {
        t = Math.max(0, Math.min(1, t + ((on ? 1 : -1) * (now - (last ?? now))) / 800));
        last = now;
        pose();
        if (t !== (on ? 1 : 0)) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    },
    isOn: () => on,
    // where it is: how far out (0 to 1), its height and its turn
    pose: () => ({ out: t, z: projector.position.z, turn: projector.rotation.z, visible: projector.visible }),
  };
  group.userData.radio = api;
  group.userData.projector = projector;
  // what turns and slides when the radio is switched on and tuned (the link layer, gl/links.js): the power knob a sixth of a turn, the tuning knob a sixth more at each
  // press, the needle to its station (0 to 1 along the dial); eased in 0.35 s, at once under reduced motion
  const rafs = {};
  const tween = (key, set, from, to) => {
    cancelAnimationFrame(rafs[key]); // (a new press takes over from the last)
    const t0 = performance.now();
    const step = (now) => {
      const k = reduced() ? 1 : Math.min(1, (now - t0) / 350);
      set(from + (to - from) * (k * k * (3 - 2 * k)));
      window.dispatchEvent(new Event("gl-redraw"));
      if (k < 1) rafs[key] = requestAnimationFrame(step);
    };
    rafs[key] = requestAnimationFrame(step);
  };
  let tuneTo = null;
  const power = group.getObjectByName("knob-power"),
    tune = group.getObjectByName("knob-tune"),
    off = power.rotation.x;
  group.userData.controls = {
    projectorStyle: (name) => (style = name),
    setPower: (on) => tween("power", (v) => (power.rotation.x = v), power.rotation.x, off + (on ? Math.PI / 3 : 0)),
    tune: () => {
      tuneTo = (tuneTo ?? tune.rotation.x) + Math.PI / 3; // (on the sixth-of-a-turn grid however fast it is pressed)
      tween("tune", (v) => (tune.rotation.x = v), tune.rotation.x, tuneTo);
    },
    setStation: (f) => tween("needle", (v) => (needle.position.y = v), needle.position.y, 105 - (NEEDLE.from + f * NEEDLE.span)),
  };
  // (the clip follows where the radio stands, set again before each of the projector's two meshes is drawn)
  const follow = () => {
    clip.constant = -group.localToWorld(new THREE.Vector3(0, 0, 120)).z;
  };
  wheel.onBeforeRender = follow;
  projector.children[1].onBeforeRender = follow;
  pose();
  return { group, height: 160 };
}

export async function shelf(renderer) {
  const group = new THREE.Group();
  const board = mesh(roundedBox(112, 700, 18, 2, 2), std("sill", 0.6));
  board.position.set(sx(1238) + 56, sy(520) - 350, 152);
  board.name = "shelf-board";
  group.add(board);
  for (const y of [560, 850, 1160]) {
    const bracket = mesh(roundedBox(60, 14, 60, 2, 2), std("skirting", 0.7));
    bracket.position.set(sx(1290) + 30, sy(y) - 7, 92);
    bracket.name = "bracket";
    group.add(bracket);
  }
  const p = await plant(renderer);
  p.group.position.set(sx(1270) + 28, sy(530) - 28, 170);
  p.group.name = "plant";
  group.add(p.group);
  const r = await radio(renderer);
  r.group.position.set(sx(1254) + 42, sy(1000) - 105, 170);
  r.group.name = "radio";
  group.add(r.group);
  group.userData.radio = r.group.userData.radio;
  return { group, height: 330 };
}
