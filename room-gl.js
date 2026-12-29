// The room as a three.js scene (issue #160, ticket 02): the walls, the floor, the desk and the mat
// seen from the camera of the former CSS room, drawn with a depth buffer, so that nothing is sorted by cutting
// it along something else's plane, and no seam can show. The room of a reader who chose it (index.html's head decides),
// and never without WebGL 2.
//
// The world is the former CSS room's, in its pixels, with the stage's middle (640, 440, 0) as the origin,
// x east, y NORTH (the CSS room's y ran south, which would make the scene a mirror) and z up. Its camera
// is the former CSS room's: orthographic, looking along (1, 1, -1) from the south-west and above, the room's
// framing as the CSS room made it (a scale of at most 1.15 and at least 0.7 that fits the box of what can be
// used, which is frozen here as the numbers it measured: until the links exist, in ticket 11, there is
// nothing to measure it from). Its look is real materials (wood with a grain, a matt mat) lit by a sun
// with soft shadows and by an environment, with ambient occlusion: the owner picked it over the room's
// flat palette on 2026-11-27.

import { frames } from "./gl/frames.js"; // (first: the gate every loop of the room asks its frames through)
import { THREE, pal, scheme, renderer as makeRenderer, ratio, addLight, grain, matTexture } from "./gl/kit.js";
import { createLight } from "./gl/light.js";
import { lighting } from "./gl/lighting.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { GTAOPass } from "three/addons/postprocessing/GTAOPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { OutlinePass } from "three/addons/postprocessing/OutlinePass.js";
import { links } from "./gl/links.js";
import { unlocked, search, param } from "./gl/gate.js";
import { createPc } from "./gl/pc.js";
import { broken } from "./gl/broken.js";
import { moves } from "./gl/moves.js";
import { photos } from "./gl/photos.js";

// ---- the room's own numbers (the former CSS room's), in px, with y running south ---------------------------------
const MAT = 4; // the mat's thickness: its top is z = 0, where everything stands
const DESK = { x: -560, y: -150, w: 1890, d: 1180, t: 46 };
const BACK = -200; // the face of the wall behind the desk
const RIGHT = 1350; // the face of the wall to its right
const FLOOR = -560;
const FAR = -3200;
const DEEP = 4200;
const WALL_H = 3000;
const MIDDLE = { x: 640, y: 440 }; // the stage's middle, the scene's origin

// ---- the room's framing (the former CSS room's frame(), as it measured it) ----------------------------------------
const ZOOM = 0.72;
const MARGIN = 16;
const MAX = 1.15;
const MIN = 0.7;
const FIT_TOP = 17.59; // where the frame starts on the page, and it ends 64 px above the window's foot
const FIT_FOOT = 64;
// what has to be inside the frame, at a scale of 1 (px of the CSS room, at its zoom of 0.72): its size,
// and where its middle lies from the stage's middle (measured on the CSS room at five window sizes)
const BOX = { w: 1595.5723, h: 884.6808 };
const BOX_MIDDLE = { x: -120.918 * ZOOM, y: -89.457 * ZOOM };

// (motion.js's answer, or the browser's where it never ran; asked each time something is decided, never kept)
const reduced = () => (window.reducedMotion ? window.reducedMotion() : matchMedia("(prefers-reduced-motion: reduce)").matches);

const FLOOR_BOARDS = ["#8a6a4c", "#7d5f43", "#8f6f50", "#7a5c41"]; // the boards' colours across the room, as the CSS gradient had them
// anything failing: the professional home, for this visit (the head reads the flag), and the reason said; with
// no way to keep the flag, no reload, or it would never end
function fail(e) {
  console.warn("[room-gl] no room", e);
  try {
    sessionStorage.setItem("room-gl-failed", "1");
    if (sessionStorage.getItem("room-gl-failed") === "1") location.reload();
  } catch (err) {}
}

async function start() {
  // the workbench: one object alone, to be looked at up close (gl/bench.js), when ?bench= is in the address
  const benchName = param("bench");
  if (benchName !== null) return (await import("./gl/bench.js")).bench(benchName);
  const canvas = document.createElement("canvas");
  canvas.className = "room-gl";
  canvas.setAttribute("aria-hidden", "true");
  document.body.prepend(canvas);
  const renderer = makeRenderer(canvas);
  renderer.shadowMap.autoUpdate = false; // (drawn when something that casts moves: render())
  renderer.setPixelRatio(ratio());

  let hard = true, // (whether the shadows are drawn again in the next frame)
    dirty = false,
    pending = false,
    compiled = false, // (once the scene's shaders are linked: draw() waits for it)
    drawn = 0;
  const scene = new THREE.Scene();
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 500, 7000);
  const DIST = 5000;
  cam.up.set(0, 0, 1);
  cam.position.set(-1, -1, 1).normalize().multiplyScalar(DIST);
  cam.lookAt(0, 0, 0);

  // the CSS room's point (x, y, z), as the scene has it
  const at = (x, y, z) => new THREE.Vector3(x - MIDDLE.x, MIDDLE.y - y, z);

  // ---- light ---------------------------------------------------------------------------------------
  // up, to the west and the south: what the camera sees of a box is lit as the CSS room lights it
  const rig = addLight(scene, renderer, at(-700, 1100, 2100));
  // whether it is on, the weather outside, what else gives light (gl/light.js); drawn with the lights of gl/lighting.js, once the objects are in
  const light = createLight();
  let lights = null,
    rest = null; // (the picture of the room lit that the first load's dark lies over: below)

  // ---- materials: the room's colours, on surfaces with a grain and a gloss ------------------------
  const mat = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.62, metalness: 0 });
  const M = {
    wall: mat("#fff"),
    skirting: mat("#fff"),
    desk: mat("#fff"),
    leg: mat("#fff"),
    floor: mat("#fff"),
    matEdge: mat("#fff"),
    matTop: mat("#fff"),
  };

  M.desk.map = grain(renderer, true);
  M.leg.map = grain(renderer, false);
  M.floor.map = grain(renderer, false);
  M.desk.roughness = 0.5;
  M.floor.roughness = 0.7;

  // a box standing on z, w along x, d along y, h up, as the CSS room's box() has it
  const box = (x, y, z, w, d, h, material, radius = 0) => {
    const g = radius ? new RoundedBoxGeometry(w, d, h, 3, radius) : new THREE.BoxGeometry(w, d, h);
    const m = new THREE.Mesh(g, material);
    m.position.copy(at(x + w / 2, y + d / 2, z + h / 2));
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
    return m;
  };

  // the walls and the floor run well past the frame at every size the room shows at
  // (the back wall, with its window in it, is gl/window.js, below)
  box(RIGHT, BACK - 24, FLOOR, 24, DEEP + 24, WALL_H, M.wall).castShadow = false;
  box(FAR, BACK, FLOOR, RIGHT - FAR, 8, 40, M.skirting);
  box(RIGHT - 8, BACK, FLOOR, 8, DEEP, 40, M.skirting);

  // the desk, its edge rounded, on four legs
  box(DESK.x, DESK.y, -MAT - DESK.t, DESK.w, DESK.d, DESK.t, M.desk, 5);
  for (const [px, py] of [[30, 30], [DESK.w - 100, 30], [30, DESK.d - 100], [DESK.w - 100, DESK.d - 100]]) box(DESK.x + px, DESK.y + py, FLOOR, 70, 70, -MAT - DESK.t - FLOOR, M.leg, 2);

  // the floor: boards 120 px across and 600 long, each its own colour from the CSS room's gradient, a hair apart
  const BW = 120,
    BL = 600,
    nx = Math.ceil((RIGHT - FAR) / BW),
    ny = DEEP / BL;
  const boards = new THREE.InstancedMesh(new RoundedBoxGeometry(BW - 2, BL - 2, 12, 2, 1.5), M.floor, nx * ny);
  boards.castShadow = false;
  boards.receiveShadow = true;
  scene.add(boards);
  {
    const m4 = new THREE.Matrix4(),
      tint = new THREE.Color(),
      stops = FLOOR_BOARDS.map((c) => new THREE.Color(c)),
      at3 = [0, 0.3, 0.6, 1];
    let i = 0;
    for (let ix = 0; ix < nx; ix++)
      for (let iy = 0; iy < ny; iy++) {
        const cx = FAR + ix * BW + BW / 2,
          cy = BACK + iy * BL + BL / 2,
          t = (ix * BW) / (RIGHT - FAR);
        m4.setPosition(at(cx, cy, FLOOR - 6 + 0));
        boards.setMatrixAt(i, m4);
        let k = 0;
        while (k < 2 && t > at3[k + 1]) k++;
        tint.copy(stops[k]).lerp(stops[k + 1], (t - at3[k]) / (at3[k + 1] - at3[k]));
        const r = Math.sin(ix * 12.9898 + iy * 78.233) * 43758.5453;
        tint.multiplyScalar(0.93 + 0.14 * (r - Math.floor(r))); // (each board a little different)
        boards.setColorAt(i, tint);
        i++;
      }
  }

  // the mat: its top 4 px thick, its corners round, the grid of the CSS room printed on it
  const shape = new THREE.Shape();
  const MW = 1360,
    MD = 960,
    MR = 6;
  shape.moveTo(-MW / 2 + MR, -MD / 2);
  shape.lineTo(MW / 2 - MR, -MD / 2);
  shape.absarc(MW / 2 - MR, -MD / 2 + MR, MR, -Math.PI / 2, 0, false);
  shape.lineTo(MW / 2, MD / 2 - MR);
  shape.absarc(MW / 2 - MR, MD / 2 - MR, MR, 0, Math.PI / 2, false);
  shape.lineTo(-MW / 2 + MR, MD / 2);
  shape.absarc(-MW / 2 + MR, MD / 2 - MR, MR, Math.PI / 2, Math.PI, false);
  shape.lineTo(-MW / 2, -MD / 2 + MR);
  shape.absarc(-MW / 2 + MR, -MD / 2 + MR, MR, Math.PI, Math.PI * 1.5, false);
  const matGeo = new THREE.ExtrudeGeometry(shape, { depth: MAT, bevelEnabled: false, curveSegments: 6 });
  {
    // (texture coordinates over the top: the whole mat, once)
    const p = matGeo.attributes.position,
      uv = matGeo.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + MW / 2) / MW, (p.getY(i) + MD / 2) / MD);
  }
  const matMesh = new THREE.Mesh(matGeo, [M.matTop, M.matEdge]);
  matMesh.position.set(0, 0, -MAT);
  matMesh.castShadow = matMesh.receiveShadow = true;
  scene.add(matMesh);
  let matMap = null;
  function paintMat() {
    if (matMap) matMap.dispose();
    matMap = matTexture(renderer, pal(), MW, MD);
    M.matTop.map = matMap;
    M.matTop.needsUpdate = true;
  }

  // ---- the colours of the scheme -------------------------------------------------------------------
  function paint() {
    const p = pal();
    M.wall.color.set(p.wall);
    M.skirting.color.set(p.skirting);
    M.desk.color.set(p.desk);
    M.leg.color.set(p.leg);
    M.matEdge.color.set(p.matEdge);
    M.floor.color.setRGB(p.floor, p.floor, p.floor, THREE.SRGBColorSpace); // (the CSS room dimmed the sRGB values)
    M.matTop.color.set("#fff");
    paintMat();
    scene.background = new THREE.Color(p.back);
    lights?.apply(); // (the window's sky follows the scheme where there is no weather)
    invalidate();
  }

  // ---- the objects, as the CSS room put them (gl/objects.js, each judged on the workbench first) ----------------
  // the old computer with its keyboard and mouse, turned 12 degrees (the CSS room's `rotateZ(-12deg)`, counterclockwise from above),
  // its case's middle at (-907.46, 76.17) of the scene, measured on the CSS room, and then brought 170 px forward (the way its screen faces, towards the
  // desk's front edge, where the chair is) because the owner finds a computer nearer the edge more real; the post on its top goes with it
  const objects = {};
  let hifiParts = null; // (the hanging speaker, gl/hifi.js)
  const api_loose = { names: [], toys: [], solids: [] }; // (what the checks ask: which of the seven were drawn, and the solids they keep clear of)
  const PC_FORWARD = 170,
    shifts = { pc: [PC_FORWARD * Math.sin((12 * Math.PI) / 180), -PC_FORWARD * Math.cos((12 * Math.PI) / 180)] };
  shifts.post = shifts.pc;
  shifts.nest = [-930 + 343, 270 - 457]; // (Willy's box, moved behind the computer, at the owner's word)
  {
    const { OBJECTS } = await import("./gl/objects.js");
    const pc = await OBJECTS.pc.build(renderer);
    pc.group.position.set(-907.46 + shifts.pc[0], 76.17 + shifts.pc[1], 0);
    pc.group.rotation.z = (12 * Math.PI) / 180;
    scene.add(pc.group);
    objects.pc = pc.group;
    // each of the others at the CSS room's place (px, as the scene has them: x east, y north, from the stage's middle): the back wall with its
    // window, sill and perch; the shelf on the right wall with the plant and the radio; the chair, turned 300 degrees clockwise from above (the CSS room's
    // was 28: here it faces the room's left and a little towards the reader, its back to the right wall, so that its seat shows and Willy is seen on it),
    // on the floor, and its tie; the wastebasket, on the floor
    const put = async (name, x, y, z, turn = 0) => {
      const o = await OBJECTS[name].build(renderer);
      o.group.position.set(x, y, z);
      if (turn) o.group.rotation.z = turn; // (not for a thing that comes turned already, the cards on the wall)
      scene.add(o.group);
      objects[name] = o.group;
    };
    await put("window", 80, 640, 0);
    await put("shelf", 710, -80, 0);
    const turn = (-300 * Math.PI) / 180;
    await put("chair", 90, -800, FLOOR, turn);
    // the tie is thrown over the chair's near armrest (the one nearer the reader), over the middle of its pad, at (-155, 25, 472.5) of the chair's frame,
    // turned as the chair is and a quarter back, so that its blade hangs on the outer side of the arm, and the narrow end on the inner
    const onChair = new THREE.Vector3(-155, 25, 472.5).applyAxisAngle(new THREE.Vector3(0, 0, 1), turn).add(new THREE.Vector3(90, -800, FLOOR));
    await put("tie", onChair.x, onChair.y, onChair.z, turn - Math.PI / 2);
    await put("bin", 625, -635, FLOOR);
    // the books on the desk, measured on the CSS room: the ledger 4 degrees clockwise, the agenda 4 degrees counterclockwise, from above
    await put("ledger", -29, 183, 0, (-4 * Math.PI) / 180);
    await put("agenda", -42, -199, 0, (4 * Math.PI) / 180);
    // the mug, the jar, the camera and the pager on the mat, the post on the computer's top, the cards taped to the right wall: measured on the CSS room
    // (the mug, the jar, the camera and the pager are rotated as the CSS room's `rotateZ` has them: 0, 0, 12 and -7 degrees)
    await put("mug", 325, -265, 0);
    await put("jar", 365, 295, 0);
    await put("camera", -400, -195, 0, (-12 * Math.PI) / 180);
    await put("pager", 550, 21, 0, (7 * Math.PI) / 180);
    await put("rack", -380, 415, 0, (-14 * Math.PI) / 180); // (at the desk's back, left of the ledger, on the mat, clear of the way Willy takes past the ledger; the CSS room had no such thing)
    await put("post", -908.76 + shifts.post[0], 79.94 + shifts.post[1], 320);
    await put("cards", 706, 240.56, 170.33);
    // what is on the walls and under the desk, measured on the CSS room: the neon name and the poster on the back wall (2 px proud of its face, at y = 638),
    // the light switch beside them, the navigation on the right wall (at x = 708); Willy's box at the desk's back left; the cable from the computer's back
    // (it goes with the computer, ROOMGL.shifts) over the desk's back edge to the socket
    await put("sign", -701.5, 638, 592);
    await put("poster", -678.29, 638, 206.12);
    await put("switch", -1078, 638, 250);
    await put("nav", 708, -20, 337);
    // the speaker hung in the corner where the walls meet, with the cable that runs down from it (gl/hifi.js; the cable is made once the physics is up)
    {
      const h = await (await import("./gl/hifi.js")).build(renderer);
      scene.add(h.group);
      objects.hifi = h.group;
      scene.add(h.wheel);
      objects.volume = h.wheel; // (the volume wheel beside it)
      hifiParts = h;
    }
    await put("nest", -930, 270, 0); // (the CSS room had it at (-343, 457), at the desk's back left; behind the computer it leaves that part of the mat free: shifts.nest)
    {
      const cb = await (await import("./gl/desk.js")).cable(renderer, { shift: [shifts.pc[0], shifts.pc[1]] });
      cb.group.position.set(-399.5 - 640, 440 + 152, 0);
      scene.add(cb.group);
      objects.cable = cb.group;
    }
    // the odds and ends, a few of the seven on each visit, put where they go into nothing (all seven with ?odds)
    await scatter(objects, scene, renderer);
  }
  const pc = createPc(light);
  // the photos the camera takes, pinned in their places (gl/photos.js)
  const snaps = await photos({ scene, objects, invalidate, reduced });
  lights = lighting({ scene, rig, objects, light, reduced, pc, wake: () => soft() });
  // The link layer (gl/links.js): the real, invisible elements over the objects, what is under the pointer, the lift, the tags, and the outline a focus draws along an
  // object's shape (a pass of its own, off while nothing has the keyboard's focus).
  const outline = new OutlinePass(new THREE.Vector2(innerWidth, innerHeight), scene, cam);
  Object.assign(outline, { edgeStrength: 6, edgeGlow: 0, edgeThickness: 2, enabled: false });
  outline.visibleEdgeColor.set("#ffd84a");
  outline.hiddenEdgeColor.set("#ffd84a");
  const linkLayer = links({ scene, cam, canvas, objects, light, outline, invalidate, pc, snaps });
  snaps.onChange = () => linkLayer.mark();
  snaps.link = linkLayer;
  addEventListener("gl-redraw", () => linkLayer.sync()); // (the sound's state, once the cable is cut or mended: the speaker's button says it)
  // The opening moves (gl/moves.js): the camera is zoomed about a point and put back by it.
  const placeCamera = () => {
    frame();
    linkLayer.mark(); // (where everything is on the screen has changed: the link layer's elements)
    soft(); // (a frame: the shadows are the same)
  };
  const camera = {
    set(z, P, k) {
      view.z = z;
      view.P = P;
      view.k = k;
      placeCamera();
    },
    reset() {
      view.z = 1;
      view.k = 0;
      placeCamera();
    },
  };
  const mv = moves({ scene, cam, renderer, canvas, objects, linkLayer, camera, invalidate, ratio, light, snaps, pc });
  linkLayer.moves = mv;
  const bk = broken({ objects, pc, invalidate, wake: () => soft(), reduced, scene }); // (the glass cracked, the top scorched, the vents smoking, if the computer was fried)
  let phys = null; // (what moves by physics, gl/physics.js: made once the room is up, below)
  // the room's sounds (crt.js: the switch's clack, the floppy's seek) and the speaker's mute, which the radio hears of too
  {
    const s = document.createElement("script");
    s.src = "crt.js";
    s.onload = () => {
      if (window.RADIO) window.RADIO.mute(window.CRT.muted());
      linkLayer.sync(); // (the speaker says whether the sound is on)
    };
    document.head.append(s);
  }
  // the radio's own code, for what it plays: its power and tuning are the radio's, and the lamp and the projector follow them
  {
    const s = document.createElement("script");
    s.src = "radio.js";
    s.onload = () => {
      const sync = () => {
        if (!/[?&]radio=/.test(search())) light.source("radio", window.RADIO.state().on); // (the address forces it for a check)
        const t = window.RADIO.track();
        light.track = { title: t.title, author: t.author };
        lights.lamps.repaint();
        const c = objects.shelf.getObjectByName("radio").userData.controls; // (its knob and its needle follow it)
        c.setPower(window.RADIO.state().on);
        c.setStation(window.RADIO.stations > 1 ? window.RADIO.state().station / (window.RADIO.stations - 1) : 0.5);
      };
      window.RADIO.onChange(sync);
      window.RADIO.onChange(linkLayer.sync);
      if (window.CRT) window.RADIO.mute(window.CRT.muted());
      sync();
    };
    document.head.append(s);
  }
  // the panel of buttons for the owner's tests (gl/debug.js) opens only on request, and only on the owner's machine (gl/gate.js): ?debug keeps it in this browser (room-debug = 1) and ?debug=0 puts it
  // away. On the live site the address asks for nothing and a reader never sees it
  try {
    const d = param("debug");
    if (d !== null) localStorage.setItem("room-debug", d === "0" ? "0" : "1");
  } catch (e) {}
  if (unlocked() && localStorage.getItem("room-debug") === "1") import("./gl/debug.js").then((m) => m.debugPanel(light, linkLayer, pc, mv, snaps, () => phys));
  light.onChange(() => {
    if (!light.dawn && rest) {
      rest.remove(); // (the dark has ended: the canvas is lit itself)
      rest = null;
    }
    lights.apply();
    invalidate();
  });

  // ---- where the loose things go, on every visit (the former CSS room's put, faults, tallOnes) ----------------------------------
  // Three to five of the seven (all of them with ?odds), anywhere on the desk where they go into no solid thing and are not hidden, on the screen,
  // behind the computer, the jar, the mug or the rack; a turn up to 40 degrees either way; the next is judged against the ones before it.
  async function scatter(objects, scene, renderer) {
    const { LOOSE } = await import("./gl/loose.js");
    const names = Object.keys(LOOSE);
    const keep = /[?&]odds\b/.test(search()) ? names.length : 3 + Math.floor(Math.random() * 3);
    while (names.length > keep) names.splice(Math.floor(Math.random() * names.length), 1);
    const DESK = { x0: -1200, x1: 690, y0: -590, y1: 590 }; // (the desk's top, scene px: css x -560 to 1330, y -150 to 1030)
    const MAT = { x0: -680, x1: 680, y0: -480, y1: 480 };
    // the solid things on the desk, as plan boxes with the heights they stand between; and the tall ones' boxes on the screen (a fixed isometric
    // projection: right = (1,-1,0), up = (1,1,2)): the computer, the jar, the mug
    const solids = [];
    const rectOf = (g, name) => {
      const b = new THREE.Box3().setFromObject(g);
      return { name, x0: b.min.x, x1: b.max.x, y0: b.min.y, y1: b.max.y, z0: b.min.z, z1: b.max.z, box: b };
    };
    for (const n of ["pc", "ledger", "agenda", "camera", "jar", "mug", "pager", "rack", "nest"]) if (objects[n]) solids.push(rectOf(objects[n], n));
    // where the mug lies once it has tipped and its coffee has spread (gl/moves.js, `spill`): it falls away from the reader, its puddle 92 px across beyond it; nothing is put there (a toy or an odd thing under it would be gone through)
    if (objects.mug) {
      const m = rectOf(objects.mug, "mug-spill");
      solids.push({ ...m, name: "mug-spill", x0: m.x0 - 20, x1: m.x1 + 40, y1: m.y1 + 170, z1: 1 });
    }
    const scr = (x, y, z) => [(x - y) / Math.SQRT2, (x + y + 2 * z) / Math.sqrt(6)];
    const screenBox = (b) => {
      const o = { l: 1e9, r: -1e9, t: 1e9, b: -1e9 };
      for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) {
        const [u, v] = scr(x, y, z);
        o.l = Math.min(o.l, u);
        o.r = Math.max(o.r, u);
        o.t = Math.min(o.t, v);
        o.b = Math.max(o.b, v);
      }
      return o;
    };
    const tall = solids.filter((s) => ["pc", "jar", "mug", "rack", "nest"].includes(s.name)).map((s) => screenBox(s.box));
    const placed = [];
    // one thing put down: anywhere it goes into nothing, in the room's key and not hidden; the next is judged against it
    const lay = async (o, key, name, into) => {
      const local = new THREE.Box3().setFromObject(o.group);
      let ok = false;
      for (let tries = 0; tries < 200 && !ok; tries++) {
        const x = DESK.x0 + 40 + Math.random() * (DESK.x1 - DESK.x0 - 80),
          y = DESK.y0 + 40 + Math.random() * (DESK.y1 - DESK.y0 - 80),
          turn = ((Math.random() * 80 - 40) * Math.PI) / 180;
        // (its plan box turned: the four corners of the local one)
        const c = Math.cos(turn),
          s = Math.sin(turn);
        const xs = [],
          ys = [];
        for (const px of [local.min.x, local.max.x]) for (const py of [local.min.y, local.max.y]) {
          xs.push(x + px * c - py * s);
          ys.push(y + px * s + py * c);
        }
        const r = { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
        if (r.x0 < DESK.x0 || r.x1 > DESK.x1 || r.y0 < DESK.y0 || r.y1 > DESK.y1) continue;
        if (solids.some((q) => r.x0 < q.x1 - 1 && r.x1 > q.x0 + 1 && r.y0 < q.y1 - 1 && r.y1 > q.y0 + 1)) continue;
        const [u, v] = scr(x, y, 4);
        if (tall.some((t) => u > t.l - 14 && u < t.r + 14 && v > t.t - 14 && v < t.b + 14)) continue;
        const onMat = r.x0 > MAT.x0 && r.x1 < MAT.x1 && r.y0 > MAT.y0 && r.y1 < MAT.y1;
        const touchesMat = r.x0 < MAT.x1 && r.x1 > MAT.x0 && r.y0 < MAT.y1 && r.y1 > MAT.y0;
        if (touchesMat && !onMat) continue; // (not across the mat's edge: half of it would be under the mat's top)
        o.group.position.set(x, y, onMat ? 0 : -4); // (on the bare desk, 4 lower than the mat's top)
        o.group.rotation.z = turn;
        scene.add(o.group);
        objects[key] = o.group;
        solids.push({ name, ...r, z0: 0, z1: o.height });
        into.push(name);
        ok = true;
      }
      if (!ok) console.warn("[room-gl] no free place for", name);
    };
    for (const name of names) await lay(await LOOSE[name](renderer), "loose-" + name, name, placed);
    // Willy's toys, two to four (gl/toys.js), after the odds and ends, which they keep clear of
    // (and not where the chair hides them: it is not one of the solids, but its screen box is judged as the tall ones' are)
    if (objects.chair) tall.push(screenBox(new THREE.Box3().setFromObject(objects.chair)));
    const { build: toy, chosen } = await import("./gl/toys.js");
    for (const kind of chosen()) await lay(await toy(kind, renderer), "toy-" + kind, kind, api_loose.toys);
    api_loose.names = placed;
    api_loose.solids = solids.map(({ name, x0, x1, y0, y1 }) => ({ name, x0, x1, y0, y1 }));
  }

  // ---- the frame: the former CSS room's, with the box it measured --------------------------------------------
  let C = { x: 0, y: 0 },
    S = 1,
    s = 1;
  // the camera in on something (gl/moves.js): zoomed z times about the screen point P, which goes k of the way to the middle of the window
  const view = { z: 1, P: [0, 0], k: 0 };
  function frame() {
    const W = innerWidth,
      H = innerHeight,
      A = { l: 0, t: FIT_TOP, r: W, b: FIT_TOP + H - FIT_FOOT },
      aw = A.r - A.l,
      ah = A.b - A.t;
    s = Math.max(MIN, Math.min(MAX, (aw - 2 * MARGIN) / BOX.w, (ah - 2 * MARGIN) / BOX.h));
    S = s * ZOOM;
    // the stage's middle lies where the box's middle is put, in the middle of the frame
    C = { x: (A.l + A.r) / 2 - (S / ZOOM) * BOX_MIDDLE.x, y: (A.t + A.b) / 2 - (S / ZOOM) * BOX_MIDDLE.y };
    let Cx = C.x,
      Cy = C.y,
      Sz = S;
    if (view.z !== 1) {
      const qx = view.P[0] + (W / 2 - view.P[0]) * view.k,
        qy = view.P[1] + (H / 2 - view.P[1]) * view.k;
      Cx = qx - (view.P[0] - C.x) * view.z;
      Cy = qy - (view.P[1] - C.y) * view.z;
      Sz = S * view.z;
    }
    Object.assign(cam, { left: -Cx / Sz, right: (W - Cx) / Sz, top: Cy / Sz, bottom: -(H - Cy) / Sz });
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    if (view.z === 1) try {
      // what the head reads, to decide before anything is drawn whether the window holds the room
      localStorage.setItem("room-box", JSON.stringify({ w: BOX.w, h: BOX.h, dw: W - aw, dh: H - ah }));
    } catch (e) {}
  }

  // ---- drawing: a pass of ambient occlusion over the scene, soft at the edges -----------------------
  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, target);
  composer.addPass(new RenderPass(scene, cam));
  let ao = null;
  if (param("ao") !== "0") {
    try {
      ao = new GTAOPass(scene, cam, innerWidth, innerHeight);
      ao.output = GTAOPass.OUTPUT.Default;
      ao.updateGtaoMaterial({ radius: 60, distanceExponent: 1, thickness: 10, scale: 1, samples: 16, distanceFallOff: 1, screenSpaceRadius: false });
      // (what only adds light, marked noAO by gl/lighting.js, is not seen by it)
      const hide = ao._overrideVisibility.bind(ao);
      ao._overrideVisibility = () => {
        hide();
        scene.traverse((o) => {
          if (o.userData.noAO && o.visible) {
            o.visible = false;
            ao._visibilityCache.push(o);
          }
        });
      };
      composer.addPass(ao);
    } catch (e) {
      console.warn("[room-gl] no ambient occlusion", e);
    }
  }
  composer.addPass(outline);
  composer.addPass(new OutputPass());

  function resize() {
    renderer.setPixelRatio(ratio());
    renderer.setSize(innerWidth, innerHeight, false);
    composer.setPixelRatio(ratio());
    composer.setSize(innerWidth, innerHeight);
    frame();
    invalidate();
  }

  // drawn when something asks for it (a frame at most per frame of the screen), not all the time; what is in hooks runs just before and just after
  // each frame (Willy is moved to where he stands only while a frame is drawn: willy.js)
  const hooks = { before: [], after: [] };
  // (what moves in the light, the neon's strike, the screen's flicker, rain: a frame after a frame while it does)
  hooks.before.push(() => {
    if (linkLayer.tick(performance.now())) setTimeout(invalidate, 16); // (what is lifted or swaying)
    const m = lights.tick(performance.now());
    if (m) setTimeout(soft, m > 1 ? 30 : 100); // (some thirty frames a second for rain, the screen's flicker, a strike; ten for drifting clouds)
  });
  hooks.after.push(() => {
    if (linkLayer.dirty) linkLayer.place(); // (the elements over their objects, where they are now)
  });
  function render() {
    for (const f of hooks.before) f();
    renderer.shadowMap.needsUpdate = hard;
    hard = false;
    try {
      composer.render();
    } finally {
      for (const f of hooks.after) f();
    }
  }
  function draw() {
    pending = false;
    if (!dirty || !compiled) return; // (nothing is drawn before the shaders are: that frame would hold the page while they link)
    dirty = false;
    try {
      render();
    } catch (e) {
      return fail(e);
    }
    drawn++;
    api.drawn = drawn;
  }
  // A frame for what only changes light (a flicker, the weather): the shadow maps are not drawn again, which is most of a frame's cost; anything that moves a thing that casts
  // a shadow asks with invalidate() and has them drawn.
  function soft() {
    dirty = true;
    if (!pending) {
      pending = true;
      requestAnimationFrame(draw);
    }
  }
  function invalidate() {
    hard = true;
    dirty = true;
    if (!pending) {
      pending = true;
      requestAnimationFrame(draw);
    }
  }

  // ---- what the checks and the later tickets ask of it ----------------------------------------------
  const api = {
    snaps,
    physics: null, // (once it is made)
    toys: null, // (Willy's toys, once the physics is up)
    pot: null, // (the plant's pot, with it)
    speaker: null, // (the hanging speaker's cones, gl/hifi.js `react`)
    volume: null, // (its volume wheel's controls, `volume`)
    ready: false,
    drawn: 0,
    scene,
    camera: cam,
    THREE,
    objects,
    // the room's light: whether it is on, the weather, the sources (gl/light.js); what draws it (gl/lighting.js)
    light,
    pc,
    broken: bk,
    // the link layer (gl/links.js)
    links: linkLayer,
    moves: mv,
    view: camera, // (zoom the camera about a point: set(z, [x, y], k), reset(): gl/moves.js, and the checks)
    get lights() {
      return lights;
    },
    // where the scene is not the CSS room's on purpose: how far an object was moved, [x, y], from the place the CSS room gave it
    shifts,
    loose: api_loose,
    // the CSS room's point, where it is on the screen, px
    project(x, y, z) {
      const v = at(x, y, z).project(cam);
      return [((v.x + 1) / 2) * innerWidth, ((1 - v.y) / 2) * innerHeight];
    },
    frame: () => ({ s, S, C: { ...C } }),
    // the colour drawn at a px of the window, [r, g, b]
    pixel(x, y) {
      const r = renderer.getPixelRatio(),
        cv = document.createElement("canvas");
      cv.width = cv.height = 1;
      const g = cv.getContext("2d", { willReadFrequently: true });
      g.drawImage(canvas, x * r, y * r, 1, 1, 0, 0, 1, 1);
      return [...g.getImageData(0, 0, 1, 1).data].slice(0, 3);
    },
    redraw: invalidate,
    // while a page covers the room: every loop of it (the draw, Willy, the physics, the fly, the tweens) is held and none is run, and `resume()` lets them go on, from the next frame, with a frame for the light
    // at once; the audio goes on (gl/frames.js)
    suspend: () => frames.suspend(),
    resume: () => (frames.resume(), soft()),
    frames,
    // what Willy is drawn into (willy.js, `host`): the scene and its camera, the frame hooks, a frame on request, where the window's canvas is, how many
    // screen px a px of the scene is, and the CSS room's point (x east, y south, from the stage's top left) as the scene has it
    host: {
      scene,
      camera: cam,
      hooks,
      invalidate,
      compile: () => renderer.compileAsync(scene, cam),
      rect: () => ({ left: 0, top: 0, width: innerWidth, height: innerHeight }),
      k: () => innerWidth / ((cam.right - cam.left) / cam.zoom),
      toScene: (x, y, z, out) => out.set(x - 640, 440 - y, z),
    },
  };
  window.ROOMGL = api;

  scheme.addEventListener("change", paint);
  addEventListener("gl-redraw", invalidate); // (an object that moves by itself, as the radio's projector, asks for frames)
  addEventListener("resize", resize);
  canvas.addEventListener("webglcontextlost", (e) => e.preventDefault());
  canvas.addEventListener("webglcontextrestored", invalidate);
  // (a page kept for Back and Forward keeps its context: only one that is going away lets it go)
  addEventListener("pagehide", (e) => {
    if (e.persisted) return;
    renderer.dispose();
    renderer.forceContextLoss();
  });

  paint();
  resize();
  // What the room asks for once it is up (the physics engine, Willy's code and his model) is asked for now, while the shaders link, which needs no network: the files are there when they are wanted.
  const physicsCode = import("./gl/physics.js");
  physicsCode.catch(() => {}); // (said where it is used)
  for (const [rel, href, as] of [
    ["modulepreload", "willy-gl.js"],
    ["modulepreload", "willy.js"],
    ["modulepreload", "willy-paths.js"],
    ["modulepreload", "willy-moves.js"],
    ["modulepreload", "willy-life.js"],
    ["modulepreload", "gl/room-api.js"],
    ["modulepreload", "gl/give.js"],
    ["modulepreload", "gl/play.js"],
    ["preload", "assets/willy.glb", "fetch"],
  ]) {
    const link = Object.assign(document.createElement("link"), { rel, href });
    if (as) (link.as = as), (link.crossOrigin = "anonymous");
    document.head.append(link);
  }
  // The scene's shaders are compiled before anything is drawn, all together and without holding the page (drawn first, each stopped it until the driver had linked it: some 11 s on a cold
  // start, the page empty). Into the buffer the first pass draws into, so that these are the programs the passes ask for; an extra: where it fails, or takes over 20 s, the first frame
  // compiles them as before. (compileAsync asks for the programs at once, then waits for them: the target and the materials swapped in are only needed for the asking.)
  const ahead = [],
    swapped = [];
  try {
    renderer.setRenderTarget(composer.readBuffer);
    ahead.push(renderer.compileAsync(scene, cam));
    // and what the passes draw besides: the scene again in the occlusion pass's normal material (each mesh holds it for the asking), and the passes' own full-screen materials, the last
    // one, which draws to the screen, with no target
    if (ao) {
      scene.traverse((o) => o.isMesh && (swapped.push([o, o.material]), (o.material = ao.normalMaterial)));
      ahead.push(renderer.compileAsync(scene, cam));
      for (const [o, m] of swapped) o.material = m;
    }
    const full = (passes) => {
      const quads = new THREE.Scene(),
        plane = new THREE.PlaneGeometry(2, 2);
      for (const p of passes) for (const v of Object.values(p)) if (v?.isMaterial && v !== ao?.normalMaterial) quads.add(new THREE.Mesh(plane, v));
      return renderer.compileAsync(quads, new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1));
    };
    ahead.push(full(composer.passes.slice(0, -1)));
    renderer.setRenderTarget(null);
    ahead.push(full(composer.passes.slice(-1)));
  } catch (e) {
    console.warn("[room-gl] shaders not compiled ahead:", e);
  } finally {
    for (const [o, m] of swapped) o.material = m;
    renderer.setRenderTarget(null);
  }
  await Promise.race([Promise.all(ahead).catch((e) => console.warn("[room-gl] shaders not compiled ahead:", e)), new Promise((done) => setTimeout(done, 20000))]);
  compiled = true;
  invalidate();
  // the hanging speaker's cones, which move to the sound that is heard, and the volume wheel beside it (gl/hifi.js)
  try {
    const hf = await import("./gl/hifi.js");
    api.speaker = hf.react(hifiParts, { invalidate, reduced, soundOn: () => pc.soundOn() });
    api.volume = hf.volume(hifiParts, { canvas, linkLayer, invalidate });
  } catch (e) {
    console.warn("[room-gl] no speaker sound or volume:", e); // (an extra: the room comes up without them)
  }
  snaps.land(); // (the photo About showed goes to its place)
  // What moves by physics: the odds and ends on the desk, the room's solid things round them. An extra, made once the room is up: if the engine cannot load, or one of the room's
  // meshes does not suit it, the room stays as it is.
  physicsCode
    .then((m) => m.physics({ scene, objects, invalidate, reduced, project: (p) => linkLayer.project(p), zoomed: () => view.z !== 1 }))
    .then(async (p) => {
      api.physics = phys = p;
      // the plant's pot on the shelf: a body, butted off by Willy, broken where it lands (gl/pot.js); first, since Willy waits for the toys and wants the pot there (an extra: the room comes up without it)
      try {
        const { pot } = await import("./gl/pot.js");
        api.pot = pot({ phys: p, scene, objects, reduced });
      } catch (e) {
        console.warn("[room-gl] no pot:", e);
      }
      // Willy's toys: bodies of the physics, which the link layer's buttons press (gl/toys.js); the buttons follow them while anything moves
      const { toys } = await import("./gl/toys.js");
      api.toys = linkLayer.toys = toys({ phys: p, objects, scene, invalidate });
      linkLayer.mark(); // (the buttons are there to press now)
      // the speaker's cable, whole or cut as the site's sound is (the mute is the reader's, kept by crt.js)
      const { wire } = await import("./gl/hifi.js");
      let muted = false;
      try {
        muted = localStorage.getItem("pc:mute") === "1";
      } catch (e) {}
      api.hifi = wire(hifiParts, p, { scene, invalidate, reduced, muted });
      linkLayer.mark();
      p.onFrame(() => (linkLayer.mark(), false));
    })
    .catch((e) => ((api.physics = false), console.warn("[room-gl] no physics:", e))); // (false, not null: what waits for it can stop waiting)
  mv.arrive(); // (coming back from a page: the object posed and the camera in, before the first frame; it goes down when the room is up)
  // The first load of a visit is dark. The dark is the canvas's, with the lights down; over it lies a picture of the room lit, which CSS keeps hidden for
  // the dark's 4 s and then shows (index.html), so that it ends lit on its own even if nothing runs.
  if (light.dawn) {
    // (drawn as the room is with its light on: the window's sky and beam too, which go by the state)
    light.dawn = false;
    light.on = true;
    lights.apply();
    render();
    rest = document.createElement("canvas");
    rest.className = "room-gl-rest";
    rest.setAttribute("aria-hidden", "true");
    rest.width = canvas.width;
    rest.height = canvas.height;
    rest.getContext("2d").drawImage(canvas, 0, 0);
    canvas.after(rest);
    light.dawn = true;
    light.on = false;
    lights.apply();
  }
  light.begin();
  render(); // (the first frame, before anything is said to be ready)
  drawn++;
  api.drawn = drawn;
  dirty = false;
  // on for every reader who has the room (without the Navigation API the shell is not there and the links are links); on the owner's machine ?shell=0, or room-shell = 0 in the browser's storage, turns it off (the checks of the real navigations set it), and ?shell turns it on
  let shellOn = true;
  try {
    shellOn = !(unlocked() && localStorage.getItem("room-shell") === "0");
  } catch (e) {}
  if (param("shell") !== null) shellOn = param("shell") !== "0";
  // (made before the room is said to be ready, so that no click on an object comes before it)
  if (shellOn) await import("./gl/shell.js").then((m) => m.shell({ api, mv })).catch((e) => console.warn("[room-gl] no shell:", e));
  api.ready = true;
  document.documentElement.classList.add("gl-ready");
  setTimeout(() => document.querySelector(".room-loader")?.remove(), 700); // (the outline has faded out: index.html)
  // pages that open over the room without leaving it (gl/shell.js)

  // this history entry is the room's: a page the room led to takes a link to the home back to it (site.js), and the browser brings the room it kept
  try {
    navigation.updateCurrentEntry({ state: { ...(navigation.currentEntry.getState() || {}), room: 1 } });
  } catch (e) {} // (no Navigation API: the links stay links)
  // from the back/forward cache, the room as it was left (gl/moves.js), and then, if it was a page of its own object that it came back from, the way back, as on a fresh load
  addEventListener("pageshow", (e) => e.persisted && !(window.ROOMSHELL && window.ROOMSHELL.page) && (mv.restore(), snaps.land(), mv.arrive())); // (not under a page of the shell: the page is still on show)
  // Willy (willy-gl.js), drawn into this scene, once the room is up. ?willy=0 leaves him out (the checks that look at the room alone set room-willy to 0 in the browser's storage: an address that says
  // ?willy comes first)
  const asked = param("willy");
  let without = false;
  try {
    without = unlocked() && localStorage.getItem("room-willy") === "0";
  } catch (e) {}
  if (asked === null ? !without : asked !== "0") {
    try {
      const { roomApi } = await import("./gl/room-api.js");
      window.ROOM = roomApi({ objects, project: api.project, light });
      import("./willy-gl.js").catch((e) => console.warn("No Willy:", e));
    } catch (e) {
      console.warn("No Willy:", e); // (nothing of his is a reason to lose the room)
    }
  }
}

start().catch(fail);
