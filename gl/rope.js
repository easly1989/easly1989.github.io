// A real thread (issue #160, ticket 13, slice B): the yarn's. A chain of small beads, each held to the next by a rope joint (Rapier's: it limits how far apart two points go
// and lets them come together), the first fixed on the desk where the thread begins and the last held to the yarn ball by one more, a little longer. The ball is sent off and
// pays the thread out as it goes: whenever it is further from the last bead than its leash, a new bead is added between, so the thread is as long as the ball has gone, and no
// longer than `budget` beads. The beads lie on the desk, meet what is in their way and are met by it (a book, a mug, the desk's edge, which the thread goes over and the ball
// hangs from), do not meet one another or the ball. The ball grows smaller as it gives thread up (the volume of what is left). Pulled in, it winds the thread back.
// What is drawn is a tube along the beads, made again each frame that anything of it moves.

import { THREE } from "./kit.js";

const SEG = 8; // px between beads
const NODE = 2.5; // px, a bead's radius
const THREAD = 1.6; // px, the thread's
const BEAD = 0x0002fff9; // (a bead's groups: of group 2, meets all but group 2 and 4)
const BALL = 0x0004ffff; // (the ball's: of group 4, meets all)

export function rope(phys, { scene, ball, from, budget, color = "#e2574a", radius = 26, onShrink = () => {} }) {
  const { RAPIER, world, U } = phys;
  const rec = phys.body(ball);
  const v = (x, y, z) => ({ x: x / U, y: y / U, z: z / U });
  rec.c.setCollisionGroups(BALL);
  const R0 = radius;
  let r = R0; // the ball's radius now
  const join = (a, b, length) => world.createImpulseJoint(RAPIER.JointData.rope(length / U, { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }), a, b, true);
  const nodes = []; // { b, c, j } each bead, j the joint to the one before
  const first = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(...Object.values(v(from[0], from[1], NODE))));
  nodes.push({ b: first, c: null, j: null });
  let leash = join(first, rec.b, r + SEG / 2); // the last bead to the ball
  let state = "out"; // "out", paying thread; "in", winding it back
  let best = null,
    progress = 0; // (winding: the nearest the ball has been to the last bead, and when it last got nearer)
  const material = new THREE.MeshStandardMaterial({ color, roughness: 0.9 });
  let tube = null;
  const group = new THREE.Group();
  scene.add(group);

  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) * U;
  const frac = () => (nodes.length - 1) / budget;
  const shrink = () => {
    r = R0 * Math.cbrt(1 - 0.55 * frac());
    rec.c.setRadius(r / U);
    onShrink(r / R0);
  };
  // one more bead, SEG px from the last, towards the ball
  function append() {
    const last = nodes[nodes.length - 1].b,
      lp = last.translation(),
      bp = rec.b.translation();
    let dx = bp.x - lp.x,
      dy = bp.y - lp.y;
    const m = Math.hypot(dx, dy) || 1;
    dx /= m;
    dy /= m;
    const lv = rec.b.linvel();
    const b = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(lp.x + (dx * SEG) / U, lp.y + (dy * SEG) / U, NODE / U)
        .setLinvel(lv.x * 0.3, lv.y * 0.3, 0)
        .setLinearDamping(3)
        .setAngularDamping(10)
        .setCcdEnabled(true),
    );
    const c = world.createCollider(RAPIER.ColliderDesc.ball(NODE / U).setMass(0.002).setFriction(0.7).setRestitution(0).setCollisionGroups(BEAD), b);
    const forget = phys.own(c, "thread");
    const j = join(last, b, SEG);
    world.removeImpulseJoint(leash, true);
    nodes.push({ b, c, j, forget });
    shrink();
    leash = join(b, rec.b, r + SEG / 2);
  }
  // the last bead taken in: the ball is held to the one before
  function takeIn() {
    const n = nodes.pop();
    n.forget();
    world.removeImpulseJoint(leash, true);
    world.removeRigidBody(n.b); // (and its joint with it)
    shrink();
    leash = join(nodes[nodes.length - 1].b, rec.b, r + SEG / 2);
  }
  // (the ball is taken out of the room when it is out of the frame or off the world: the thread goes with it)
  const alive = () => phys.body(ball) === rec;
  const off = phys.onStep(() => {
    if (!alive()) return;
    if (state === "out") {
      for (let n = 0; n < 4 && nodes.length - 1 < budget; n++) {
        if (dist(nodes[nodes.length - 1].b.translation(), rec.b.translation()) < r + SEG / 2 - 1.5) break; // (the joint holds it at the leash: taut is as far as it goes)
        append();
      }
    } else if (nodes.length > 1) {
      // (the ball goes back along the thread, to the last bead, which it takes in; where something is in its way it gives up after a moment and the thread stays out)
      const lp = nodes[nodes.length - 1].b.translation(),
        bp = rec.b.translation(),
        d = Math.hypot(lp.x - bp.x, lp.y - bp.y) * U,
        now = performance.now();
      if (best === null || d < best - 2) (best = d), (progress = now);
      if (now - progress > 1500) {
        state = "out";
        best = null;
      } else if (d < 14) {
        takeIn();
        best = null;
        progress = now;
      } else {
        const lv = rec.b.linvel();
        rec.b.setLinvel({ x: (((lp.x - bp.x) * U) / d) * (350 / U), y: (((lp.y - bp.y) * U) / d) * (350 / U), z: lv.z }, true);
      }
    } else if (state !== "done") {
      state = "done"; // (all wound: the ball is let go, the thread taken away)
      queueMicrotask(dispose);
    }
  });

  // ---- drawn
  const pts = [];
  function redraw() {
    pts.length = 0;
    for (const n of nodes) {
      const t = n.b.translation();
      pts.push(new THREE.Vector3(t.x * U, t.y * U, t.z * U));
    }
    const t = rec.b.translation();
    pts.push(new THREE.Vector3(t.x * U, t.y * U, t.z * U));
    const clean = pts.filter((p, i) => !i || p.distanceTo(pts[i - 1]) > 0.2);
    tube?.geometry.dispose();
    if (clean.length < 2) {
      if (tube) tube.visible = false;
      return;
    }
    const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(clean, false, "centripetal"), Math.max(8, clean.length * 3), THREAD, 5, false);
    if (!tube) {
      tube = new THREE.Mesh(g, material);
      tube.castShadow = tube.receiveShadow = true;
      tube.frustumCulled = false;
      group.add(tube);
    } else tube.geometry = g;
    tube.visible = true;
  }
  const offFrame = phys.onFrame(() => {
    if (!alive()) return dispose(), false;
    const moving = nodes.slice(1).some((n) => !n.b.isSleeping()) || !rec.b.isSleeping() || state === "in"; // (the first bead is fixed: it is never asleep)
    if (moving || !tube) redraw();
    return moving;
  });
  redraw();
  let dead = false;
  function dispose() {
    if (dead) return;
    dead = true;
    off();
    offFrame();
    const here = alive();
    for (const n of nodes.slice(1)) {
      n.forget();
      world.removeRigidBody(n.b);
    }
    if (here) {
      world.removeImpulseJoint(leash, false);
      rec.c.setRadius(R0 / U); // (the ball is whole again)
    }
    world.removeRigidBody(first);
    tube?.geometry.dispose();
    material.dispose();
    group.removeFromParent();
  }

  return {
    group,
    get beads() {
      return nodes.length - 1;
    },
    budget,
    get left() {
      return budget - (nodes.length - 1);
    },
    get state() {
      return state;
    },
    // the thread's length out, px
    get length() {
      return (nodes.length - 1) * SEG;
    },
    // where each bead lies, scene px (for checks)
    points: () => nodes.map((n) => ((t) => [t.x * U, t.y * U, t.z * U])(n.b.translation())),
    out: () => (state = "out"),
    // the ball winds the thread back
    wind() {
      state = "in";
      best = null;
      progress = performance.now();
      rec.b.wakeUp();
      phys.run();
    },
    redraw,
    get dead() {
      return dead;
    },
    dispose,
  };
}
