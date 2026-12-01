// The hanging speaker (issue #195, #160): a vintage wooden hi-fi speaker hung in the corner where the back and right walls meet, turned on its diagonal and held by a steel bracket on
// both walls, with a cable that runs down from it behind the desk. It is the switch of the site's sound, in place of the red slash on the old computer's speaker: pressed, it cuts the
// cable (sparks, a short crackle and then silence); pressed again, the cable is mended with a turn of insulating tape and the sound is back; from then on it breaks at the same spot, over
// the tape. The cable is a real one (gl/physics.js): a chain of beads held by rope joints, hung from the speaker and fixed on the floor behind the desk, which swings and falls as it
// is cut and is drawn up and joined as it is mended. Which it is, cut or whole, is the site's mute (`pc:mute`, crt.js), read when the room comes up; under reduced motion it is shown
// cut or mended at once, still.

import { THREE, mesh, roundedBox, paint } from "./kit.js";

const std = (color, roughness = 0.6, extra) => new THREE.MeshStandardMaterial({ color, roughness, ...extra });
const CORNER = { x: 710, y: 640 }; // the faces of the right and back walls
const BOX = { w: 96, d: 70, h: 150, z: 235 }; // the speaker: its width, its depth, its height, and its foot's height
const TURN = -Math.PI / 4; // (its front faces the room's diagonal, to the south west)
const SEG = 8; // px between beads
const CUT_AT = 12; // the bead the cable parts after: 96 px under the speaker, in the open above the desk
const BEAD = 0x0002fff9; // (a bead's groups, as the yarn's thread: it meets the room, not the other beads)

// ---- drawn
export async function build(renderer) {
  const root = new THREE.Group();
  // the middle of the box: its back face, half its width from the corner along the diagonal, has its two ends on the walls
  const k = Math.SQRT1_2;
  const mid = { x: CORNER.x - (BOX.w / 2 + BOX.d / 2) * k, y: CORNER.y - (BOX.w / 2 + BOX.d / 2) * k };
  const box = new THREE.Group();
  box.position.set(mid.x, mid.y, BOX.z);
  box.rotation.z = TURN;
  root.add(box);
  const wood = await paint(
    renderer,
    64,
    170,
    (g) => {
      g.fillStyle = "#7a4a24";
      g.fillRect(0, 0, 64, 170);
      for (let i = 0; i < 60; i++) {
        g.fillStyle = `rgba(${i % 2 ? "40,20,6" : "170,110,60"},${0.06 + Math.random() * 0.1})`;
        g.fillRect(Math.random() * 64, 0, 0.6 + Math.random() * 1.6, 170);
      }
    },
    { k: 4 },
  );
  // (the body is 10 shallower than the speaker, at its back: the frame of the front stands out from it and makes a tray, which the grille and the drivers are set in)
  const body = mesh(roundedBox(BOX.w, BOX.d - 10, BOX.h, 4, 3), std("#ffffff", 0.62, { map: wood }));
  body.position.y = 5;
  box.add(body);
  // the front, built in depth: a wooden frame standing proud of the box with a gold lip inside it, a cloth grille set back in it with a hole for each driver, and the drivers
  // down in them, each a real cone (a roll, a cone going in, a dust cap), over a dark baffle
  const front = -BOX.d / 2, // (the frame's outer face)
    tray = front + 10; // (the body's own face, the bottom of the tray)
  const gold = std("#d9b44a", 0.3, { metalness: 0.85 });
  const w = BOX.w - 16,
    h = BOX.h - 20,
    cz = BOX.h / 2;
  const light = std("#8b5a2d", 0.55);
  const bar = (sx, sz, px, pz, mat, deep = 10.4) => {
    const m = mesh(roundedBox(sx, deep, sz, 0.9, 2), mat);
    m.position.set(px, front + deep / 2 - 0.2, pz - sz / 2);
    box.add(m);
  };
  const fr = 7; // the frame's width
  bar(w + 2 * fr, fr, 0, cz + h / 2 + fr, light);
  bar(w + 2 * fr, fr, 0, cz - h / 2, light);
  bar(fr, h, -w / 2 - fr, cz + h / 2, light);
  bar(fr, h, w / 2, cz + h / 2, light);
  // (the gold lip just inside it, thinner and not as far out)
  bar(w, 1.6, 0, cz + h / 2, gold, 3.4);
  bar(w, 1.6, 0, cz - h / 2 + 1.6, gold, 3.4);
  bar(1.6, h, -w / 2, cz + h / 2, gold, 3.4);
  bar(1.6, h, w / 2 - 1.6, cz + h / 2, gold, 3.4);
  const cloth = await paint(
    renderer,
    w,
    h,
    (g) => {
      g.fillStyle = "#a88f5a";
      g.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 1.5) {
        g.fillStyle = Math.floor(y / 1.5) % 2 ? "rgba(255,240,200,.16)" : "rgba(50,32,8,.2)";
        g.fillRect(0, y, w, 0.75);
      }
      for (let x = 0; x < w; x += 1.5) {
        g.fillStyle = Math.floor(x / 1.5) % 2 ? "rgba(255,240,200,.1)" : "rgba(50,32,8,.14)";
        g.fillRect(x, 0, 0.75, h);
      }
    },
    { k: 6 },
  );
  // (the drivers' places: the big one low, the small one high)
  const holes = [{ x: 0, z: -h / 2 + 40, r: 30 }, { x: 0, z: h / 2 - 24, r: 10.5 }]; // (in the grille's own frame: z runs from -h/2 to h/2)
  const shape = new THREE.Shape([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([x, y]) => new THREE.Vector2(x, y)));
  for (const o of holes) {
    const c = new THREE.Path();
    c.absarc(o.x, o.z, o.r + 2, 0, Math.PI * 2, true);
    shape.holes.push(c);
  }
  const clothGeo = new THREE.ShapeGeometry(shape, 24);
  const uv = clothGeo.attributes.uv,
    ps = clothGeo.attributes.position;
  for (let q = 0; q < uv.count; q++) uv.setXY(q, (ps.getX(q) + w / 2) / w, (ps.getY(q) + h / 2) / h);
  clothGeo.rotateX(Math.PI / 2);
  const grille = mesh(clothGeo, std("#ffffff", 1, { map: cloth, bumpMap: cloth, bumpScale: 0.7 }), { cast: false });
  grille.position.set(0, front + 3.6, cz);
  box.add(grille);
  const baffle = mesh(new THREE.PlaneGeometry(w, h).rotateX(Math.PI / 2), std("#120f0b", 0.9), { cast: false });
  baffle.position.set(0, tray - 0.2, cz);
  box.add(baffle);
  const driver = (r, x, z, depth) => {
    const g = new THREE.Group();
    const dark = std("#27221c", 0.5, { side: THREE.DoubleSide });
    // (the roll of the cone at the rim, the cone going in to the dust cap, the cap a dome)
    const pts = [[r + 2.4, 1.2], [r + 1, 1.7], [r - 1.4, 1.2], [r - 2.6, -0.4], [r * 0.34, -depth + 1], [r * 0.3, -depth]].map(([a, b]) => new THREE.Vector2(a, b));
    g.add(mesh(new THREE.LatheGeometry(pts, 40).rotateX(Math.PI / 2), dark, { cast: false }));
    g.add(mesh(new THREE.TorusGeometry(r - 1, 1.1, 8, 40).rotateX(Math.PI / 2), std("#15120e", 0.5), { cast: false }));
    const cap = mesh(new THREE.SphereGeometry(r * 0.3, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI), std("#3a332a", 0.35, { metalness: 0.3 }), { cast: false });
    cap.position.set(0, depth, 0);
    g.add(cap);
    g.position.set(x, front + 3.4, z);
    box.add(g);
  };
  driver(30, holes[0].x, cz + holes[0].z, 5.5);
  driver(10.5, holes[1].x, cz + holes[1].z, 3);
  // the bracket: a steel shelf under it, and a plate on each wall behind it
  const steel = std("#44484e", 0.4, { metalness: 0.7 });
  const shelf = mesh(roundedBox(BOX.w - 16, BOX.d - 10, 4, 1, 1), steel);
  shelf.position.set(0, 0, -4);
  box.add(shelf);
  const wallPlate = (x, y, sx, sy) => {
    const p = mesh(roundedBox(sx, sy, 46, 1, 1), steel);
    p.position.set(x, y, BOX.z - 8);
    root.add(p);
  };
  wallPlate(CORNER.x - 1.5, CORNER.y - BOX.w * k + 6, 3, 30);
  wallPlate(CORNER.x - BOX.w * k + 6, CORNER.y - 1.5, 30, 3);
  // where the cable comes out, under it at the back, and where it ends, on the floor behind the desk
  const top = new THREE.Vector3(CORNER.x - 52, CORNER.y - 50, BOX.z - 6);
  const bottom = new THREE.Vector3(CORNER.x - 40, CORNER.y - 12, -552);
  const grommet = mesh(new THREE.CylinderGeometry(3.4, 3.4, 3, 12).rotateX(Math.PI / 2), std("#1a1a1a", 0.5), { cast: false });
  grommet.position.copy(top).add(new THREE.Vector3(0, 0, 2));
  root.add(grommet);
  root.userData = { box, top, bottom };
  return { group: root, top, bottom };
}

// ---- the cable, made once the physics is up
export function wire(parts, phys, { scene, invalidate, reduced, muted }) {
  const { RAPIER, world, U } = phys;
  const { group, top, bottom } = parts;
  const v = (p) => ({ x: p.x / U, y: p.y / U, z: p.z / U });
  const dist = top.distanceTo(bottom);
  const n = Math.ceil((dist * 1.08) / SEG); // (beads: a little more than the way it goes, so that it can be lifted and joined, and the rest lies on the floor)
  const nodes = [];
  const mat = std("#222427", 0.45);
  for (let i = 0; i <= n; i++) {
    const t = Math.min(1, i / n),
      p = top.clone().lerp(bottom, t);
    const fixed = i === 0 || i === n;
    const b = world.createRigidBody((fixed ? RAPIER.RigidBodyDesc.fixed() : RAPIER.RigidBodyDesc.dynamic().setLinearDamping(0.6).setAngularDamping(8).setCcdEnabled(true)).setTranslation(p.x / U, p.y / U, p.z / U));
    if (!fixed) world.createCollider(RAPIER.ColliderDesc.ball(2.5 / U).setMass(0.003).setFriction(0.6).setRestitution(0).setCollisionGroups(BEAD), b);
    nodes.push({ b, j: null });
  }
  const join = (a, b) => world.createImpulseJoint(RAPIER.JointData.rope(SEG / U, { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }), a, b, true);
  for (let i = 1; i <= n; i++) nodes[i].j = join(nodes[i - 1].b, nodes[i].b);
  const pos = (i) => ((t) => new THREE.Vector3(t.x * U, t.y * U, t.z * U))(nodes[i].b.translation());
  const settle = (steps) => {
    for (let s = 0; s < steps; s++) world.step();
  };
  let joined = true,
    taped = false;

  // ---- drawn: a tube along the beads (two when it is cut), and a band of tape over the break
  const tubes = [new THREE.Mesh(), new THREE.Mesh()];
  for (const t of tubes) {
    t.material = mat;
    t.castShadow = t.receiveShadow = true;
    t.frustumCulled = false;
    t.userData.noAO = false;
    group.add(t);
  }
  const tape = mesh(new THREE.CylinderGeometry(4.9, 4.9, 20, 16, 1, true), std("#0e0e10", 0.25, { side: THREE.DoubleSide }));
  tape.visible = false;
  group.add(tape);
  const line = (a, b) => {
    const pts = [];
    for (let i = a; i <= b; i++) pts.push(pos(i));
    return pts.filter((p, i) => !i || p.distanceTo(pts[i - 1]) > 0.1);
  };
  const tubeOf = (t, pts) => {
    t.geometry.dispose();
    t.visible = pts.length > 1;
    if (t.visible) t.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, "centripetal"), Math.max(4, pts.length * 2), 2.5, 6, false);
  };
  const up = new THREE.Vector3(0, 1, 0),
    dir = new THREE.Vector3();
  function redraw() {
    if (joined) {
      tubeOf(tubes[0], line(0, n));
      tubes[1].visible = false;
    } else {
      tubeOf(tubes[0], line(0, CUT_AT));
      tubeOf(tubes[1], line(CUT_AT + 1, n));
    }
    // (the tape: over the break when it is whole, round the end of the upper part when it is cut)
    tape.visible = taped;
    if (taped) {
      const a = pos(CUT_AT),
        b = joined ? pos(CUT_AT + 1) : pos(CUT_AT - 1);
      tape.position.copy(joined ? a.clone().add(b).multiplyScalar(0.5) : a);
      dir.copy(joined ? b.clone().sub(a) : a.clone().sub(b)).normalize();
      tape.quaternion.setFromUnitVectors(up, dir);
    }
  }

  // ---- sparks
  let sparks = null;
  let dotTex = null;
  const dot = () => {
    if (dotTex) return dotTex;
    const cv = document.createElement("canvas");
    cv.width = cv.height = 32;
    const g = cv.getContext("2d"),
      gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, "#fff");
    gr.addColorStop(0.35, "rgba(255,255,255,.8)");
    gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr;
    g.fillRect(0, 0, 32, 32);
    return (dotTex = new THREE.CanvasTexture(cv));
  };
  function spark(at) {
    sparks?.points.removeFromParent();
    const count = 30,
      geo = new THREE.BufferGeometry(),
      p = new Float32Array(count * 3),
      vel = [];
    for (let i = 0; i < count; i++) {
      p.set([at.x, at.y, at.z], i * 3);
      const a = Math.random() * Math.PI * 2,
        s = 120 + Math.random() * 380;
      vel.push([Math.cos(a) * s * 0.7, Math.sin(a) * s * 0.7, 60 + Math.random() * 260]);
    }
    geo.setAttribute("position", new THREE.BufferAttribute(p, 3));
    const m = new THREE.PointsMaterial({ color: "#ffcf70", size: 6, map: dot(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
    const points = new THREE.Points(geo, m);
    points.frustumCulled = false;
    points.userData.noAO = true;
    const halo = mesh(new THREE.SphereGeometry(9, 12, 8), new THREE.MeshBasicMaterial({ color: "#ffb84a", transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), { cast: false, receive: false });
    halo.userData.noAO = true;
    halo.position.copy(at);
    group.add(points, halo);
    sparks = { points, halo, vel, t0: performance.now(), geo, m };
    phys.run();
  }
  function sparkTick(now) {
    if (!sparks) return false;
    const u = (now - sparks.t0) / 850;
    if (u >= 1) {
      sparks.points.removeFromParent();
      sparks.halo.removeFromParent();
      sparks.geo.dispose();
      sparks.m.dispose();
      sparks.halo.material.dispose();
      sparks.halo.geometry.dispose();
      sparks = null;
      return false;
    }
    const p = sparks.geo.attributes.position,
      dt = 1 / 60;
    for (let i = 0; i < sparks.vel.length; i++) {
      const s = sparks.vel[i];
      s[2] -= 2600 * dt;
      p.setXYZ(i, p.getX(i) + s[0] * dt, p.getY(i) + s[1] * dt, p.getZ(i) + s[2] * dt);
    }
    p.needsUpdate = true;
    sparks.m.opacity = 1 - u;
    sparks.halo.material.opacity = Math.max(0, 0.8 - u * 3.2);
    return true;
  }

  // ---- cut and mended
  let tween = null;
  function cut() {
    if (!joined) return;
    joined = false;
    world.removeImpulseJoint(nodes[CUT_AT + 1].j, true);
    nodes[CUT_AT + 1].j = null;
    const end = nodes[CUT_AT].b;
    end.wakeUp();
    if (reduced()) {
      settle(500);
      redraw();
      invalidate();
      return;
    }
    end.setLinvel({ x: (Math.random() - 0.5) * 3, y: (Math.random() - 0.5) * 3, z: 0 }, true);
    spark(pos(CUT_AT));
    phys.run();
  }
  function mend() {
    if (joined || tween) return;
    taped = true;
    const lower = nodes[CUT_AT + 1].b;
    if (reduced()) {
      finish();
      settle(200);
      redraw();
      invalidate();
      return;
    }
    // (the lower end is drawn up to the upper one, and the rest follows on its joints)
    lower.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased, true);
    const from = lower.translation();
    tween = { t0: performance.now(), from: { x: from.x, y: from.y, z: from.z }, ms: 1100 };
    phys.run();
  }
  function tweenTick(now) {
    if (!tween) return false;
    const a = nodes[CUT_AT].b.translation(),
      u = Math.min(1, (now - tween.t0) / tween.ms),
      e = u * u * (3 - 2 * u);
    const to = { x: a.x, y: a.y, z: a.z - SEG / U };
    nodes[CUT_AT + 1].b.setNextKinematicTranslation({ x: tween.from.x + (to.x - tween.from.x) * e, y: tween.from.y + (to.y - tween.from.y) * e, z: tween.from.z + (to.z - tween.from.z) * e });
    if (u >= 1) finish();
    return true;
  }
  // the lower end set down a bead under the upper one, and joined to it
  function finish() {
    const lower = nodes[CUT_AT + 1].b,
      a = nodes[CUT_AT].b.translation();
    lower.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
    lower.setTranslation({ x: a.x, y: a.y, z: a.z - SEG / U }, true);
    lower.setLinvel({ x: 0, y: 0, z: 0 }, true);
    nodes[CUT_AT + 1].j = join(nodes[CUT_AT].b, lower);
    joined = true;
    tween = null;
  }

  phys.onFrame(() => {
    const now = performance.now();
    const moving = nodes.some((q, i) => i && i < n && !q.b.isSleeping()) || tween !== null;
    const sp = sparkTick(now);
    const tw = tweenTick(now);
    if (moving || sp || tw || !tubes[0].visible) redraw();
    return moving || sp || tw;
  });

  // ---- the first look: whole, or cut where the site's sound is off; settled before it is shown
  settle(400);
  if (muted) {
    joined = false;
    world.removeImpulseJoint(nodes[CUT_AT + 1].j, true);
    nodes[CUT_AT + 1].j = null;
    settle(500);
  }
  redraw();
  invalidate();
  addEventListener("gl-sound", (e) => (e.detail.mute ? cut() : mend()));
  return {
    cut,
    mend,
    redraw,
    get joined() {
      return joined;
    },
    get taped() {
      return taped;
    },
    get beads() {
      return n;
    },
    // where each bead lies, scene px (for checks)
    points: () => nodes.map((_, i) => pos(i).toArray()),
    cutAt: CUT_AT,
    tape,
    get sparks() {
      return !!sparks;
    },
  };
}
