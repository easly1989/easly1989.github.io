// The room's light in the scene (issue #160, ticket 10): what gl/light.js says (whether the room's own light is on, the first load's dark, the weather and the
// light it lets in, the sources that are on) drawn with lights and emissive materials. All of it is there from the start, only its strength changes, so that no
// shader is ever built again once the room is up.
//   the room's light, by day: the sun and the sky of the scene (gl/kit.js addLight), as the room was first judged;
//   the window's, a spot far out behind the wall, shining through the window only (the wall's slabs cast) and shadowed by the frame and the mullions: the sun's
//   by day, the moon's by night, as strong as the sky lets it be, softer under cloud;
//   with the room's light off: only a dark blue ambient, the window's light and its daylight, and the sources: the neon's wash on the walls round the sign and
//   the navigation, the switch's plate, the computer's screen (unsteady, as an old CRT's), the radio's lamp.
// The former CSS room's numbers (DAY, NIGHT, DAYLIT) were in shares of what a white face takes; this scene's are tuned by eye against it.

import { THREE } from "./kit.js";

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const DARK = new THREE.Color("rgb(40, 46, 80)"), // (what the former CSS room multiplied the room by with its light off)
  WHITE = new THREE.Color(0xffffff);
const BASE = { hemi: 1.1, sun: 0.9, env: 0.2 }; // (the room's light on, by day: the look the owner picked)
const DECAY = 1.7; // (the neon's wash falls off with the distance as this power: wider than a lamp's square)
const NIGHT_AMBIENT = 1.2; // (the dark blue of the room's night, as many times the day's sky: it is DARK in the colour, which is very little of it)
const DAY_AMBIENT = 0.8; // (and the daylit room's, with its light off: its words must still read, checks/room-gl-light.py)
const NAV_SHARE = 0.8; // (the navigation's words: fainter, to be read)
const SHARE = 1.6; // (the neon's wash, as a share of a white face at the board's own distance)
const G = 1; // how much of a share of the CSS room's is one of this scene's
const WIN_ON = 0.6, // the window's light with the room's light on, by day (DAY.window)
  WIN_OFF = 0.5; // and with it off (NIGHT.window is 1: this scene's night is fainter, as the patch of moon on the desk was in the CSS room)
const COLD = new THREE.Color("#dbe6ff"); // (what lightning lets in)
const TO_SCENE = ([x, y, z]) => V(x - 640, 440 - y, z);
// the screen's flicker, as the former CSS room's keyframes had the CRT's over 3.3 s
const CRT = [[0, 1], [0.06, 0.9], [0.08, 1], [0.31, 0.95], [0.33, 0.82], [0.35, 0.97], [0.58, 0.92], [0.74, 1], [0.76, 0.86], [0.78, 0.99], [1, 1]];
function crt(t) {
  const u = (t / 3300) % 1,
    i = CRT.findIndex((c) => c[0] > u);
  const [a, va] = CRT[i - 1],
    [b, vb] = CRT[i];
  return va + ((vb - va) * (u - a)) / (b - a);
}

export function lighting({ scene, rig, objects, light, reduced, pc, wake = () => {} }) {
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
    // the sky's own light, diffuse, from the same place: a wider cone, shadowed very softly (the frame and the mullions hardly show), so that where the sun's
    // beam is none (a sky all cloud, fog, rain, snow, a storm) the daylight still comes in through the window, faintly, and falls on the sill and the desk by it
    const d = new THREE.SpotLight(0xffffff, 0, 0, (20 * Math.PI) / 180, 1, 0);
    d.position.copy(from);
    d.target.position.copy(mid);
    d.castShadow = true;
    d.shadow.mapSize.set(1024, 1024);
    Object.assign(d.shadow.camera, { near: 600, far: 3600 });
    d.shadow.bias = -0.0004;
    d.shadow.normalBias = 1.5;
    d.shadow.radius = 16;
    scene.add(d, d.target);
    lamps.skylight = d;
  }
  // ---- the neon's wash on the wall round the sign and the navigation: a point light in front of each tube's board, in its colour
  const neon = (obj, at, color) => {
    const l = new THREE.PointLight(color, 0, 0, DECAY);
    l.position.copy(objects[obj].localToWorld(V(...at)));
    scene.add(l);
    return l;
  };
  lamps.sign = neon("sign", [0, 0, 120], light.neon);
  // (one for each word, at its middle, in its colour: the words strike alone)
  const WORDS = objects.nav.userData.glows.words;
  lamps.nav = WORDS.map(([x, w], i) => neon("nav", [-350 + x + w / 2, 0, 90], i ? "#3fd2ff" : "#ff4fa0"));
  lamps.switch = neon("switch", [0, 0, 60], "#fff1dc");
  // ---- the computer's screen, out of the glass at the keyboard, and its glow on the case round it
  const radio = objects.shelf.getObjectByName("radio");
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
    // (and a soft point of the same light just in front of the glass, for the bezel and the case: the tube lights the thing it is in)
    lamps.screenGlow = new THREE.PointLight("#b4ffc4", 0, 0, DECAY);
    lamps.screenGlow.position.copy(at).addScaledVector(out, 34);
    scene.add(lamps.screenGlow);
  }
  // ---- the radio's lamp: behind the tuning dial, as a bulb fixed behind a pane, lighting that cream rectangle with its ticks and its red needle (the dial's own
  // emissive map, gl/shelf.js) and a soft glow round it; and out of the dial into the room, a little
  {
    const dial = radio.localToWorld(V(-46, 0, 93)),
      way = V(-1, 0, -0.45).normalize();
    const r = new THREE.SpotLight("#ffcd96", 0, 450, Math.PI * 0.3, 0.9, 0);
    r.position.copy(dial);
    r.target.position.copy(dial).addScaledVector(way, 100);
    scene.add(r, r.target);
    lamps.radio = r;
    light.at.radio = [dial.x + 640, 440 - dial.y, dial.z];
    // the glow round the dial: its rectangle, blurred (a plane in the dial's own, facing west, as the neon's glows are)
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 96;
    const g = c.getContext("2d");
    g.shadowColor = "rgba(255,205,150,0.9)"; // (the rectangle's shadow alone, off the canvas, as the neon's glows are drawn: a canvas filter is not in every browser)
    g.shadowBlur = 18;
    g.shadowOffsetX = 2000;
    g.fillStyle = "#000";
    g.fillRect(24 - 2000, 28, 208, 40);
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(240, 90), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0, side: THREE.DoubleSide }));
    halo.geometry.applyMatrix4(new THREE.Matrix4().makeBasis(V(0, -1, 0), V(0, 0, 1), V(-1, 0, 0)));
    halo.position.copy(dial).add(V(-1, 0, 0));
    halo.renderOrder = 2;
    scene.add(halo);
    lamps.radioHalo = halo;
  }
  // ---- the projector on the radio: its light comes from the lens, wherever it is while the projector turns and comes out of the radio, and is on only once it is
  // out: a soft beam from the lens to the right wall, and there the words and a wave in a pool that fades out at its edges, and a spot on what is in the way
  const radioApi = radio.userData.radio,
    projector = radio.userData.projector;
  const lensAt = () => {
    projector.updateWorldMatrix(true, false);
    return projector.localToWorld(V(0, 0, 23)); // (the middle of the slope that is its lens)
  };
  let beamAt = null;
  {
    const lens = lensAt(),
      wall = 709, // (the right wall's face, less a px: the words lie on it)
      pool = V(wall, radio.localToWorld(V(0, 65, 150)).y + 100, radio.localToWorld(V(0, 65, 150)).z + 160); // (the CSS room's: 100 px further back than the lens when it is out, 230 up from it, the words 260 by 140 under their top)
    light.at.projector = [lens.x + 640, 440 - lens.y, lens.z];
    const W = 260,
      H = 140,
      K = 3;
    const cv = document.createElement("canvas");
    cv.width = W * K;
    cv.height = H * K;
    const projectionMap = new THREE.CanvasTexture(cv);
    projectionMap.colorSpace = THREE.SRGBColorSpace;
    // the pool, soft all the way to its edge (an ellipse of the picture's own size), the words (a track and its author: the radio's, when it is in the scene), the wave
    const paint = () => {
      const g = cv.getContext("2d");
      g.setTransform(K, 0, 0, K, 0, 0);
      g.clearRect(0, 0, W, H);
      g.save();
      g.translate(W / 2, H / 2);
      g.scale(1, H / W);
      const ground = g.createRadialGradient(0, 0, 0, 0, 0, W / 2);
      ground.addColorStop(0, "rgba(255,230,192,0.2)");
      ground.addColorStop(0.5, "rgba(255,230,192,0.12)");
      ground.addColorStop(1, "rgba(255,230,192,0)");
      g.fillStyle = ground;
      g.fillRect(-W / 2, -W / 2, W, W);
      g.restore();
      g.fillStyle = "#ffe6c0";
      g.textAlign = "center";
      g.font = '800 20px "Bricolage Grotesque", sans-serif';
      g.fillText(light.track.title, W / 2, 38);
      g.font = '400 13px "Atkinson Hyperlegible", sans-serif';
      g.fillText(light.track.author, W / 2, 58);
      // the wave: two waves tapering to nothing at the ends, swelling with the music's loudness, 220 by 44 under the words
      g.strokeStyle = "rgba(255,240,214,0.95)";
      g.lineWidth = 3;
      g.lineJoin = g.lineCap = "round";
      g.beginPath();
      for (let i = 0; i <= 80; i++) {
        const f = i / 80,
          v = (0.7 * Math.sin(f * Math.PI * 6 + wave.phase) + 0.3 * Math.sin(f * Math.PI * 14 - wave.phase * 1.7)) * Math.sin(f * Math.PI),
          y = 112 - v * (0.15 + 0.85 * Math.min(1, wave.amp)) * 18;
        if (i) g.lineTo(20 + f * 220, y);
        else g.moveTo(20, y);
      }
      g.stroke();
      projectionMap.needsUpdate = true;
    };
    // (measured against the loudest of the last few seconds, so that every track fills it; still, at mid height, under reduced motion or before the music can be read)
    const wave = { loud: 0.02, amp: 0.5, phase: 0 };
    lamps.wave = () => {
      const bins = !reduced() && window.RADIO && window.RADIO.wave();
      if (bins) {
        let sq = 0;
        for (let k = 0; k < bins.length; k++) sq += ((bins[k] - 128) / 128) ** 2;
        const rms = Math.sqrt(sq / bins.length);
        wave.loud = Math.max(rms, wave.loud * 0.995, 0.01);
        wave.amp = wave.amp * 0.6 + (rms / wave.loud) * 0.4;
        wave.phase += 0.12;
      }
      paint();
    };
    paint();
    lamps.repaint = () => {
      paint(); // (the radio's track changed: light.track)
      window.dispatchEvent(new Event("gl-redraw"));
    };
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
    // the beam: cones from the lens to ellipses on the wall, nested, the widest a third wider than the words (all of them are in the light), each faint and fading
    // to nothing at the lens, so that there is no point at it and the steps between them are too small to see: its edge is soft
    const SCALES = [...Array(14)].map((_, i) => 1.35 - i * 0.075),
      N = 32,
      pos = new Float32Array(SCALES.length * N * 9),
      col = [];
    for (let i = 0; i < SCALES.length * N; i++) for (const a of [0, 0.011, 0.011]) col.push(1, 0.9, 0.75, a);
    const bg = new THREE.BufferGeometry();
    bg.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    bg.setAttribute("color", new THREE.Float32BufferAttribute(col, 4));
    const ring = SCALES.map((k) =>
      [...Array(N)].map((_, i) => {
        const t = (i / N) * Math.PI * 2;
        return V(wall, pool.y + Math.cos(t) * (W / 2) * k, pool.z + Math.sin(t) * (H / 2) * k * 1.05);
      }),
    );
    beamAt = (from) => {
      ring.forEach((r, c) => {
        for (let i = 0; i < N; i++) {
          const a = r[i],
            b = r[(i + 1) % N];
          pos.set([from.x, from.y, from.z, a.x, a.y, a.z, b.x, b.y, b.z], (c * N + i) * 9);
        }
      });
      bg.attributes.position.needsUpdate = true;
    };
    beamAt(lens);
    const beam = new THREE.Mesh(bg, new THREE.MeshBasicMaterial({ vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide, opacity: 0 }));
    beam.renderOrder = 2;
    beam.frustumCulled = false;
    scene.add(beam);
    lamps.beam = beam;
    const l = new THREE.SpotLight("#ffe6c0", 0, 400, 0.5, 1, 0); // (penumbra all the way: no edge to its cone)
    l.position.copy(lens);
    l.target.position.copy(pool);
    scene.add(l, l.target);
    lamps.projector = l;
  }
  // ---- the pager's little screen (ASF Plugins): its letters glow, and a little light round it, in the dark
  lamps.pager = neon("pager", [0, 17, 30], "#a8ffb4"); // (a battery's screen: its letters bright, but little light round it)
  const lcd = objects.pager.userData.lcd;
  // ---- the camera's flash, when it goes off: a white light at its flash window, gone in a third of a second
  lamps.flash = neon("camera", [30, -90, 100], "#ffffff");
  // (what only adds light, the halos and the beam and the words, is left out of the ambient occlusion pass, room-gl.js: it would darken the room in their shape)
  for (const o of [lamps.radioHalo, lamps.words, lamps.beam]) o.userData.noAO = true;
  const tube = objects.pc.userData.glassMaterial,
    screenOff = objects.pc.userData.screenOff,
    pcLed = objects.pc.userData.led,
    rocker = objects.pc.userData.rocker;
  const sign = objects.sign.userData.glows,
    nav = objects.nav.userData.glows,
    plate = objects.switch.userData.lightSwitch;
  for (const g of [sign, nav]) for (const h of g.halos) h.userData.noAO = true;
  nav.gold.halo.userData.noAO = nav.gold.glitter.userData.noAO = true; // (Donate's gold: a glow and glitter, which cast nothing and are not picked)

  let pagerWake = 0,
    noteWake = 0;
  // ---- the fan: while the computer runs, now and then (9 to 30 s, never as hard twice) a breath from its vents lifts the foot of the note, turning it about its stuck top edge, and lets it fall
  // back over 2 s, fluttering; not while the note is away (its move), nor under reduced motion
  const noteMesh = objects.pc.getObjectByName("note"),
    notePivot = (() => {
      noteMesh.geometry.computeBoundingBox();
      const b = noteMesh.geometry.boundingBox;
      return new THREE.Vector3((b.min.x + b.max.x) / 2, (b.min.y + b.max.y) / 2, b.max.z);
    })(),
    gust = { from: 0, next: 0, k: 0 },
    qNote = new THREE.Quaternion(),
    yAxis = new THREE.Vector3(0, 1, 0);
  const calm = () => {
    gust.from = 0;
    noteMesh.quaternion.identity();
    noteMesh.position.set(0, 0, 0);
  };
  // 0: it moves (a frame now); a number: ms till it should look again; null: nothing will happen
  function fan(now) {
    if (noteMesh.userData.away) return null;
    if (reduced() || !pc.on) {
      if (gust.from) {
        calm();
        return 0;
      }
      gust.next = 0;
      return null;
    }
    if (!gust.next) gust.next = now + 9000 + Math.random() * 21000;
    if (!gust.from) {
      if (now < gust.next) return gust.next - now;
      gust.from = now;
      gust.k = 0.45 + Math.random() * 0.55;
    }
    const u = (now - gust.from) / 2000;
    if (u >= 1) {
      calm();
      gust.next = now + 9000 + Math.random() * 21000;
      return 0;
    }
    qNote.setFromAxisAngle(yAxis, 0.32 * gust.k * Math.sin(Math.PI * u) * (1 + 0.35 * Math.sin(u * 22)));
    noteMesh.quaternion.copy(qNote);
    noteMesh.position.copy(notePivot).sub(notePivot.clone().applyQuaternion(qNote));
    return 0;
  }
  let coloured = null;
  const lensWas = new THREE.Vector3(1e9, 0, 0);
  // the strengths now
  function apply() {
    const out = light.outside(),
      dark = light.dark,
      fill = out.fill,
      now = performance.now();
    if (dark) {
      hemi.color.copy(DARK).lerp(WHITE, fill);
      hemi.groundColor.copy(hemi.color);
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
    // lightning: the window lets a cold white in, on the room as on the sky, for a moment (not much: the beam of an overcast sky is none, and this is not the sun)
    const bolt = light.lightningK(now);
    win.flash(bolt);
    lamps.window.color.lerp(COLD, bolt);
    lamps.window.intensity = Math.PI * G * ((dark ? WIN_OFF : WIN_ON) * w.power + 0.7 * bolt);
    hemi.intensity *= 1 + 0.25 * bolt;
    lamps.window.shadow.radius = 4 + 8 * out.soft; // (softer under cloud)
    // the daylight that comes in where the beam does not: by the daylight there is (fill) and as much as the beam lacks
    lamps.skylight.color.set("#e8f0ff");
    lamps.skylight.intensity = Math.PI * G * (dark ? 0.5 : 0.32) * fill * (1 - out.beam);
    win.set({ day: out.day, look: light.look(), wind: !!light.weather && light.weather.wind >= 25 }, now, reduced());
    // the neon: its tubes lit, out between the flickers of its strike (the name's, each word's); its wash only in the dark, where it is the light of the room.
    // The name's tubes and halos are stronger then; the navigation's, which are small letters to read, are not, and their halos are softer
    const col = light.neon,
      k0 = light.tube(0, now),
      glare = dark ? 1.6 : 1;
    if (col !== coloured) objects.sign.userData.neon.setColor((coloured = col)); // (the halo is drawn again: not on every frame of a strike)
    lamps.sign.color.set(col);
    sign.tubes[0].userData.lit(k0 * glare);
    sign.halos[0].material.opacity = 0.85 * k0;
    sign.halos[0].material.color.setScalar(glare);
    // (a share of SHARE of a white face at the board's own distance, falling with the distance to DECAY)
    lamps.sign.intensity = Math.PI * SHARE * 120 ** DECAY * (dark ? k0 : 0);
    nav.tubes.forEach((t, i) => {
      const k = light.tube(i + 1, now);
      t.userData.lit(k);
      nav.halos[i].material.opacity = (dark ? 0.5 : 0.85) * k;
      lamps.nav[i].intensity = Math.PI * NAV_SHARE * 90 ** DECAY * (dark ? k : 0);
    });
    paintGold(now);
    lamps.switch.intensity = Math.PI * 0.5 * 60 ** DECAY * (dark ? 1 : 0);
    plate.glow(dark ? 1 : 0);
    if (plate.isOn() === dark) plate.setOn(!dark); // (the rocker is pressed in while the light is on)
    // the sources, in the dark only, as strong as the CSS room's night gave them (NIGHT: screen 1.8, radio 0.6, projector 3.4) and lost in the daylight that fills it
    const src = (n) => (dark && light.sources[n] ? 1 - fill : 0);
    lamps.radio.intensity = Math.PI * G * 0.2 * src("radio");
    lamps.radioHalo.material.opacity = 0.4 * src("radio");
    radio.userData.dial.emissiveIntensity = 0.65 * src("radio");
    D = dark;
    F = fill;
    updatePc(now); // (the screen, its power light, its rocker)
    // and the radio's red lamp and its needle's backlight, which come on with it
    const rm = radio.userData;
    rm.led.emissiveIntensity = light.sources.radio ? 1.6 : 0;
    rm.needle.emissiveIntensity = 1.4 * src("radio");
    // the projector, by day too (DAY: 1.2), fainter, from the lens where it is now, and only once it is out: the light fades in over the last tenth of the way
    // and out over the first tenth of the way back
    if (radioApi.isOn() !== !!light.sources.radio) radioApi.setOn(light.sources.radio);
    const reach = radioApi.pose().out,
      there = Math.min(1, Math.max(0, (reach - 0.9) / 0.1)),
      pj = (light.sources.projector ? (dark ? 1 - 0.8 * fill : 0.35) : 0) * there;
    const lens = lensAt();
    lamps.projector.position.copy(lens);
    if (!lens.equals(lensWas)) {
      beamAt(lens);
      lensWas.copy(lens);
      light.at.projector = [lens.x + 640, 440 - lens.y, lens.z]; // (where Willy finds it)
    }
    light.there = there; // (Willy reads it each time he asks)
    proj.I = Math.PI * G * (dark ? 3.4 : 1.2) * (light.sources.projector ? (dark ? 1 - fill : 1) : 0) * there;
    proj.op = pj;
    flickProjector(now);
    // the pager's letters, and the camera's flash
    lamps.pager.intensity = Math.PI * 0.12 * 50 ** DECAY * (dark ? 1 : 0);
    lcd.emissiveIntensity = dark ? 2.4 : 0.45;
    lamps.flash.intensity = Math.PI * 2.5 * 250 ** DECAY * light.flashK(now);
  }
  // The old computer's screen and the projector are old technology, not LEDs: they flicker, and the light they throw with them (the CRT's curve of the former CSS room, 3.3 s, and a
  // slower unsteadiness over it; the projector's lamp less). The screen's letters and lines are gl/pc.js's; its power light changes colour (green, yellow for the disk, red for
  // an error, out when it is off) and flickers as it starts. Steady under reduced motion.
  let D = false,
    F = 0;
  const src = (n) => (D && light.sources[n] ? 1 - F : 0);
  const proj = { I: 0, op: 0 };
  // (the CRT's slow curve, a quick unsteadiness over it, and now and then, about once in three seconds, a dip of a tenth of a second: noticed, not tiring)
  let dipUntil = 0;
  const flickScreen = (now) => {
    if (reduced()) return 1;
    if (now > dipUntil && Math.random() < 0.012) dipUntil = now + 70 + Math.random() * 90;
    return crt(now) * (0.93 + 0.07 * crt(now * 2.3 + 500)) * (0.94 + 0.06 * Math.random()) * (now < dipUntil ? 0.62 : 1);
  };
  let projDip = 0;
  function updatePc(now) {
    pc.step(now);
    const on = pc.on;
    const want = on ? pc.texture : screenOff;
    if (tube.map !== want) tube.map = tube.emissiveMap = want;
    if (on) pc.paint(now);
    const f = on ? flickScreen(now) : 1;
    // (red while a fried machine burns: the glass, the light it throws and the glow round it)
    tube.emissive.set(pc.halted ? "#ff8a80" : "#b4ffc4");
    lamps.screen.color.set(pc.halted ? "#ff6a5a" : "#c8ffd2");
    lamps.screenGlow.color.set(pc.halted ? "#ff6a5a" : "#b4ffc4");
    tube.emissiveIntensity = on ? (D ? 0.9 * (1 - F) : 0.45) * f : 0;
    lamps.screen.intensity = Math.PI * G * 1.8 * src("screen") * f;
    lamps.screenGlow.intensity = Math.PI * 0.55 * 70 ** DECAY * src("screen") * f;
    const led = pc.led(now);
    pcLed.emissive.set(led.color);
    pcLed.emissiveIntensity = 1.4 * led.k;
    rocker.rotation.x = on ? -0.14 : 0.14;
  }
  function flickProjector(now) {
    // (a lamp's: softer than the screen's, a dip now and then)
    if (!reduced() && now > projDip && Math.random() < 0.006) projDip = now + 100 + Math.random() * 120;
    const f = reduced() ? 1 : (0.9 + 0.1 * crt(now * 1.1 + 300)) * (0.96 + 0.04 * Math.random()) * (now < projDip ? 0.75 : 1);
    lamps.projector.intensity = proj.I * f;
    lamps.words.material.opacity = proj.op * f;
    lamps.beam.material.opacity = proj.op * f;
  }
  // what moves: the strike, the screen's flicker, the flash, what falls in the window; true while anything does
  function tick(now = performance.now()) {
    let busy = 0;
    const flashing = light.flashK(now) > 0;
    const out = radioApi.pose().out,
      moved = out !== lastOut; // (the projector, turning and coming out or going in, and once more where it stops)
    lastOut = out;
    const bolt = light.lightning(now);
    if (light.striking(now) || flashing || wasFlashing || moved || bolt || wasBolt) {
      apply(); // (once more when the flash is out, for its last frame)
      busy = 2;
    }
    wasFlashing = flashing;
    wasBolt = bolt;
    busy = Math.max(busy, win.tick(now));
    if (updateGold(now)) busy = 2;
    const pg = objects.pager.userData.lcdTick(now, reduced()); // (the pager's message runs, and changes now and then)
    const fn = fan(now);
    if (fn === 0) busy = 2;
    else if (fn !== null && !noteWake) noteWake = setTimeout(() => ((noteWake = 0), wake()), fn);
    if (pg === 0) busy = 2;
    else if (pg !== null && !pagerWake) pagerWake = setTimeout(() => ((pagerWake = 0), wake()), pg); // (nothing else may be asking for frames: it asks itself)
    if (pc.on && !reduced()) {
      updatePc(now); // (the picture, the flicker, the power light)
      busy = 2;
    }
    if (proj.op > 0 && !reduced()) {
      flickProjector(now);
      if (window.RADIO && window.RADIO.state().on) lamps.wave(); // (the wave moves with the music)
      busy = 2;
    }
    return busy; // (0 nothing moves, 1 only the clouds and the fog, which want few frames, 2 the rest)
  }
  // Donate pointed at: its tube, its glow and its wash go from blue to gold over 0.5 s, glitter twinkling along its letters while it is gold; going away they go back over
  // 0.6 s, and the tube strikes (the word alone). Under reduced motion the colour just changes.
  const GOLD = new THREE.Color(nav.gold.color),
    BLUE = new THREE.Color(nav.gold.from);
  let goldAt = 0;
  function paintGold(now) {
    const k = light.gold,
      w = nav.gold.word,
      c = BLUE.clone().lerp(GOLD, k),
      lit = light.tube(w + 1, now);
    nav.tubes[w].userData.setColor(c);
    lamps.nav[w].color.copy(c);
    // (gold is brighter than the blue it came from: a steady glow, stronger the more it has turned, with the tube over-lit and the wash on the board stronger)
    nav.tubes[w].userData.lit(lit * (1 + 0.7 * k));
    lamps.nav[w].intensity = Math.PI * NAV_SHARE * 90 ** DECAY * (D ? lit : 0) * (1 + 1.2 * k);
    nav.gold.halo.material.opacity = Math.min(1, (D ? 0.8 : 1) * k * lit);
    nav.gold.halo.material.color.setScalar(1 + 0.6 * k);
    nav.halos[w].material.opacity = (D ? 0.5 : 0.85) * (1 - k) * lit;
    // (the glitter: a slow shimmer along the letters, never a flicker)
    const g = nav.gold.glitter;
    g.material.opacity = k * (0.65 + 0.2 * Math.sin(now / 800));
    g.material.size = 2.4 + 0.5 * Math.sin(now / 1100);
    g.visible = k > 0;
  }
  function updateGold(now) {
    const dt = Math.min(0.1, (now - goldAt) / 1000);
    goldAt = now;
    const was = light.gold;
    if (reduced()) light.gold = light.goldTo;
    else light.gold += Math.sign(light.goldTo - light.gold) * Math.min(Math.abs(light.goldTo - light.gold), dt / (light.goldTo > light.gold ? 0.5 : 0.6));
    paintGold(now);
    // back to blue: the strike
    if (was > 0 && light.gold === 0) light.strike(false, nav.gold.word + 1);
    return light.gold > 0 && (light.gold < 1 || !reduced());
  }
  let wasFlashing = false,
    wasBolt = false,
    lastOut = 0;
  apply();
  return { apply, tick, lamps };
}
