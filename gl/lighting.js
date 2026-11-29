// The room's light in the scene (issue #160, ticket 10): what gl/light.js says (whether the room's own light is on, the first load's dark, the weather and the
// light it lets in, the sources that are on) drawn with lights and emissive materials. All of it is there from the start, only its strength changes, so that no
// shader is ever built again once the room is up.
//   the room's light, by day: the sun and the sky of the scene (gl/kit.js addLight), as the room was first judged;
//   the window's, a spot far out behind the wall, shining through the window only (the wall's slabs cast) and shadowed by the frame and the mullions: the sun's
//   by day, the moon's by night, as strong as the sky lets it be, softer under cloud;
//   with the room's light off: only a dark blue ambient, the window's light and its daylight, and the sources: the neon's wash on the walls round the sign and
//   the navigation, the switch's plate, the computer's screen (unsteady, as an old CRT's), the radio's lamp.
// The CSS room's numbers (room-light.js: DAY, NIGHT, DAYLIT) are in shares of what a white face takes; this scene's are tuned by eye against it.

import { THREE } from "./kit.js";

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const DARK = new THREE.Color("rgb(40, 46, 80)"), // (what the CSS room multiplies the room by with its light off)
  WHITE = new THREE.Color(0xffffff);
const BASE = { hemi: 1.1, sun: 0.9, env: 0.2 }; // (the room's light on, by day: the look the owner picked)
const DECAY = 1.7; // (the neon's wash falls off with the distance as this power: wider than a lamp's square)
const NIGHT_AMBIENT = 1.2; // (the dark blue of the room's night, as many times the day's sky: it is DARK in the colour, which is very little of it)
const DAY_AMBIENT = 0.8; // (and the daylit room's, with its light off: its words must still read, checks/room-gl-light.py)
const SHARE = 1.6; // (the neon's wash, as a share of a white face at the board's own distance)
const G = 1; // how much of a share of the CSS room's is one of this scene's
const WIN_ON = 0.6, // the window's light with the room's light on, by day (DAY.window)
  WIN_OFF = 0.5; // and with it off (NIGHT.window is 1: this scene's night is fainter, as the patch of moon on the desk is in the CSS room)
const TO_SCENE = ([x, y, z]) => V(x - 640, 440 - y, z);
// the screen's flicker, as room.css's keyframes have the CRT's over 3.3 s
const CRT = [[0, 1], [0.06, 0.9], [0.08, 1], [0.31, 0.95], [0.33, 0.82], [0.35, 0.97], [0.58, 0.92], [0.74, 1], [0.76, 0.86], [0.78, 0.99], [1, 1]];
function crt(t) {
  const u = (t / 3300) % 1,
    i = CRT.findIndex((c) => c[0] > u);
  const [a, va] = CRT[i - 1],
    [b, vb] = CRT[i];
  return va + ((vb - va) * (u - a)) / (b - a);
}

export function lighting({ scene, rig, objects, light, reduced }) {
  const { hemi, sun } = rig; // (gl/kit.js addLight)
  scene.updateMatrixWorld(true); // (where things are, for what is lit from them)
  const win = objects.window.userData.outside;
  const lamps = {};
  // ---- the window's light: a spot from far out, through the window's middle, its cone just wide enough for the opening
  {
    const s = light.lights().find((l) => l.name === "window"),
      from = TO_SCENE(s.at),
      mid = TO_SCENE([720, -200, 470]);
    const l = new THREE.SpotLight(0xffffff, 0, 0, (13 * Math.PI) / 180, 0, 0);
    l.position.copy(from);
    l.target.position.copy(mid);
    l.castShadow = true;
    l.shadow.mapSize.set(2048, 2048);
    Object.assign(l.shadow.camera, { near: 600, far: 3600 });
    l.shadow.bias = -0.0004;
    l.shadow.normalBias = 1.5;
    scene.add(l, l.target);
    lamps.window = l;
  }
  // ---- the neon's wash on the wall round the sign and the navigation: a point light in front of each tube's board, in its colour
  const neon = (obj, at, color) => {
    const l = new THREE.PointLight(color, 0, 0, DECAY);
    l.position.copy(objects[obj].localToWorld(V(...at)));
    scene.add(l);
    return l;
  };
  lamps.sign = neon("sign", [0, 0, 120], light.neon);
  lamps.navPink = neon("nav", [-246, 0, 110], "#ff4fa0");
  lamps.navBlue = neon("nav", [110, 0, 110], "#3fd2ff");
  lamps.switch = neon("switch", [0, 0, 60], "#fff1dc");
  // ---- the computer's screen, out of the glass at the keyboard; the radio's lamp, out of its dial into the room and down onto the desk below the shelf
  {
    const pc = objects.pc;
    const at = pc.localToWorld(pc.userData.glass.clone()),
      out = V(0, -1, -0.15).transformDirection(pc.matrixWorld);
    const l = new THREE.SpotLight("#c8ffd2", 0, 700, Math.PI * 0.42, 0.9, 0);
    l.position.copy(at);
    l.target.position.copy(at).addScaledVector(out, 100);
    scene.add(l, l.target);
    lamps.screen = l;
    light.at.screen = [at.x + 640, 440 - at.y, at.z];
    const radio = objects.shelf.getObjectByName("radio"),
      dial = radio.localToWorld(V(-46, 0, 93)),
      way = V(-1, 0, -0.45).normalize();
    const r = new THREE.SpotLight("#ffcd96", 0, 450, Math.PI * 0.3, 0.9, 0);
    r.position.copy(dial);
    r.target.position.copy(dial).addScaledVector(way, 100);
    scene.add(r, r.target);
    lamps.radio = r;
    light.at.radio = [dial.x + 640, 440 - dial.y, dial.z];
    // and its glow in the air, over the dial: a soft warm round, added to what is behind it
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const g = c.getContext("2d"),
      fade = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    fade.addColorStop(0, "rgba(255,205,150,0.9)");
    fade.addColorStop(0.45, "rgba(255,205,150,0.35)");
    fade.addColorStop(1, "rgba(255,205,150,0)");
    g.fillStyle = fade;
    g.fillRect(0, 0, 128, 128);
    // (a plane in the dial's own, facing west, as the neon's glows are: a sprite drew a black square round it)
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(130, 130), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0, side: THREE.DoubleSide }));
    halo.geometry.applyMatrix4(new THREE.Matrix4().makeBasis(V(0, -1, 0), V(0, 0, 1), V(-1, 0, 0)));
    halo.position.copy(dial).add(V(-6, 0, 0));
    halo.renderOrder = 2;
    scene.add(halo);
    lamps.radioHalo = halo;
  }
  // ---- the projector on the radio: from its lens a beam up to the right wall, and there the words and a wave over a soft pool; its light on what is in the way
  const radioApi = objects.shelf.userData.radio;
  {
    const radio = objects.shelf.getObjectByName("radio"),
      lens = radio.localToWorld(V(0, 65, 150)),
      wall = 709, // (the right wall's face, less a px: the words lie on it)
      pool = V(wall, lens.y + 100, lens.z + 160); // (the CSS room's: 100 px further back than the lens, 230 up from it, the words 260 by 140 under their top)
    light.at.projector = [lens.x + 640, 440 - lens.y, lens.z];
    const W = 260,
      H = 140,
      K = 3;
    const cv = document.createElement("canvas");
    cv.width = W * K;
    cv.height = H * K;
    const projectionMap = new THREE.CanvasTexture(cv);
    projectionMap.colorSpace = THREE.SRGBColorSpace;
    // the pool, the words (a track and its author: the radio's, when it is in the scene), the wave
    const paint = () => {
      const g = cv.getContext("2d");
      g.setTransform(K, 0, 0, K, 0, 0);
      g.clearRect(0, 0, W, H);
      const ground = g.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, W / 2);
      ground.addColorStop(0, "rgba(255,230,192,0.14)");
      ground.addColorStop(0.4, "rgba(255,230,192,0.12)");
      ground.addColorStop(1, "rgba(255,230,192,0)");
      g.fillStyle = ground;
      g.fillRect(0, 0, W, H);
      g.fillStyle = "#ffe6c0";
      g.textAlign = "center";
      g.font = '800 20px "Bricolage Grotesque", sans-serif';
      g.fillText(light.track.title, W / 2, 38);
      g.font = '400 13px "Atkinson Hyperlegible", sans-serif';
      g.fillText(light.track.author, W / 2, 58);
      for (let i = 0; i < 44; i++) {
        const h = 10 + 28 * Math.abs(Math.sin(i * 0.55) * Math.sin(i * 0.17 + 1));
        g.fillRect(20 + i * 4.5, 112 - h / 2, 2.5, h);
      }
      projectionMap.needsUpdate = true;
    };
    paint();
    document.fonts.ready.then(() => {
      paint();
      window.dispatchEvent(new Event("gl-redraw"));
    });
    const words = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ map: projectionMap, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0, side: THREE.DoubleSide }));
    words.geometry.applyMatrix4(new THREE.Matrix4().makeBasis(V(0, -1, 0), V(0, 0, 1), V(-1, 0, 0))); // (on the right wall, read from the west)
    words.position.copy(pool);
    words.renderOrder = 2;
    scene.add(words);
    lamps.words = words;
    // the beam: from the lens out to the words' four corners, faint at the lens and a little less at the wall's edge
    const rim = [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([u, v]) => V(wall, pool.y - u * (W / 2), pool.z + v * (H / 2)));
    const pos = [],
      col = [];
    for (let i = 0; i < 4; i++)
      for (const [p, a] of [[lens, 0.02], [rim[i], 0.07], [rim[(i + 1) % 4], 0.07]]) {
        pos.push(p.x, p.y, p.z);
        col.push(1, 0.9, 0.75, a);
      }
    const bg = new THREE.BufferGeometry();
    bg.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    bg.setAttribute("color", new THREE.Float32BufferAttribute(col, 4));
    const beam = new THREE.Mesh(bg, new THREE.MeshBasicMaterial({ vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide, opacity: 0 }));
    beam.renderOrder = 2;
    beam.frustumCulled = false;
    scene.add(beam);
    lamps.beam = beam;
    const l = new THREE.SpotLight("#ffe6c0", 0, 400, 0.5, 0.9, 0);
    l.position.copy(lens);
    l.target.position.copy(pool);
    scene.add(l, l.target);
    lamps.projector = l;
  }
  // ---- the pager's little screen (ASF Plugins): its letters glow, and a little light round it, in the dark
  lamps.pager = neon("pager", [0, 17, 40], "#a8ffb4");
  const lcd = objects.pager.userData.lcd;
  // ---- the camera's flash, when it goes off: a white light at its flash window, gone in a third of a second
  lamps.flash = neon("camera", [30, -90, 100], "#ffffff");
  // (what only adds light, the halos and the beam and the words, is left out of the ambient occlusion pass, room-gl.js: it would darken the room in their shape)
  for (const o of [lamps.radioHalo, lamps.words, lamps.beam]) o.userData.noAO = true;
  const tube = objects.pc.userData.glassMaterial;
  const sign = objects.sign.userData.glows,
    nav = objects.nav.userData.glows,
    plate = objects.switch.userData.lightSwitch;
  for (const g of [sign, nav]) for (const h of g.halos) h.userData.noAO = true;

  let coloured = null;
  // the strengths now
  function apply() {
    const out = light.outside(),
      dark = light.dark,
      fill = out.fill,
      now = performance.now();
    if (dark) {
      const c = DARK.clone().lerp(WHITE, fill);
      hemi.color.copy(c);
      hemi.groundColor.copy(c);
      hemi.intensity = BASE.hemi * (NIGHT_AMBIENT + (DAY_AMBIENT - NIGHT_AMBIENT) * fill);
      sun.intensity = 0;
    } else {
      hemi.color.set(0xffffff);
      hemi.groundColor.set(0xd8ccbc);
      hemi.intensity = BASE.hemi;
      sun.intensity = BASE.sun;
    }
    scene.environmentIntensity = dark ? BASE.env * fill * 0.5 : BASE.env;
    const w = light.lights().find((l) => l.name === "window");
    lamps.window.color.set(out.colour);
    lamps.window.intensity = Math.PI * G * (dark ? WIN_OFF : WIN_ON) * w.power;
    lamps.window.shadow.radius = 4 + 8 * out.soft; // (softer under cloud)
    win.set({ day: out.day, look: light.look(), wind: !!light.weather && light.weather.wind >= 25 }, now, reduced());
    // the neon: its tubes lit, out between the flickers of its strike; its wash only in the dark, where it is the light of the room: its tubes and halos stronger
    const k = light.tube(now),
      col = light.neon,
      wash = dark ? k : 0,
      glare = dark ? 1.6 : 1;
    if (col !== coloured) objects.sign.userData.neon.setColor((coloured = col)); // (the halo is drawn again: not on every frame of a strike)
    lamps.sign.color.set(col);
    for (const g of [sign, nav]) {
      for (const t of g.tubes) t.userData.lit(k * glare);
      for (const h of g.halos) {
        h.material.opacity = 0.85 * k;
        h.material.color.setScalar(glare);
      }
    }
    // (a share of SHARE of a white face at the board's own distance, falling with the distance to DECAY)
    lamps.sign.intensity = Math.PI * SHARE * 120 ** DECAY * wash;
    lamps.navPink.intensity = Math.PI * SHARE * 110 ** DECAY * wash;
    lamps.navBlue.intensity = Math.PI * SHARE * 110 ** DECAY * wash;
    lamps.switch.intensity = Math.PI * 0.5 * 60 ** DECAY * (dark ? 1 : 0);
    plate.glow(dark ? 1 : 0);
    if (plate.isOn() === dark) plate.setOn(!dark); // (the rocker is pressed in while the light is on)
    // the sources, in the dark only, as strong as the CSS room's night gave them (NIGHT: screen 1.8, radio 0.6, projector 3.4) and lost in the daylight that fills it
    const src = (n) => (dark && light.sources[n] ? 1 - fill : 0);
    lamps.screen.userData.full = Math.PI * G * 1.8 * src("screen");
    lamps.screen.intensity = lamps.screen.userData.full * (reduced() ? 1 : crt(now));
    lamps.radio.intensity = Math.PI * G * 0.6 * src("radio");
    lamps.radioHalo.material.opacity = 0.45 * src("radio");
    tube.emissiveIntensity = 0.6 * src("screen");
    // the projector, by day too (DAY: 1.2), fainter; the wedge comes out of the radio when it plays
    const pj = light.sources.projector ? (dark ? 1 - 0.8 * fill : 0.35) : 0;
    lamps.projector.intensity = Math.PI * G * (dark ? 3.4 : 1.2) * (light.sources.projector ? (dark ? 1 - fill : 1) : 0);
    lamps.words.material.opacity = pj;
    lamps.beam.material.opacity = pj;
    if (radioApi.isOn() !== !!light.sources.radio) radioApi.setOn(light.sources.radio);
    // the pager's letters, and the camera's flash
    lamps.pager.intensity = Math.PI * 0.35 * 70 ** DECAY * (dark ? 1 : 0);
    lcd.emissiveIntensity = dark ? 1.4 : 0.45;
    lamps.flash.intensity = Math.PI * 2.5 * 250 ** DECAY * light.flashK(now);
  }
  // what moves: the strike, the screen's flicker, the flash, what falls in the window; true while anything does
  function tick(now = performance.now()) {
    let busy = false;
    const flashing = light.flashK(now) > 0;
    if (light.striking(now) || flashing || wasFlashing) {
      apply(); // (once more when the flash is out, for its last frame)
      busy = true;
    }
    wasFlashing = flashing;
    if (win.tick(now)) busy = true;
    if (lamps.screen.userData.full > 0 && !reduced()) {
      lamps.screen.intensity = lamps.screen.userData.full * crt(now);
      busy = true;
    }
    return busy;
  }
  let wasFlashing = false;
  apply();
  return { apply, tick, lamps };
}
