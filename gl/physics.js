// What moves in the room by physics (issue #160, ticket 13, slice A): a Rapier world (vendor/rapier: Rust compiled to WebAssembly, joints, convex hulls, continuous collision
// detection) in which the room is still and its small things are bodies. The room: the floor, the back and right walls, the desk and the mat, and every object of the scene (each mesh
// a convex hull in world space; the open ones, Willy's box and the wastebasket, as their own triangles, so that things go into them). The small things: the odds and ends on the
// desk, which are bodies from the start, asleep until something pushes them (a push, Willy's paw), and which roll, tip, slide and fall by their shapes, meet what is in their way,
// wake what they meet and sleep once still. A body is drawn where it is: its object is moved, and the scene is asked for a frame (shadows too) while anything moves.
// The API is the CSS room's `fall` (room-fall.js), with the scene's objects for its elements and scene px (x east, y north, z up from the desk's top) for its room px, so that Willy's
// actions find the same words here: push, flick, paw, tip, where, state, rebox. Under reduced motion nothing moves.
// The toys (slice B, gl/toys.js) are bodies of it, and the yarn's thread (gl/rope.js) is built on `world`, `body`, `onStep` and `onFrame`; the plant's pot (slice D, gl/pot.js) builds on `add` too.

import { THREE } from "./kit.js";
import RAPIER from "rapier";

const U = 100; // px in a world unit: the desk is 1890 px, about 1.4 m, so a unit is about 7 cm
const G = 130; // 9.8 m/s² in units/s²
const STEP = 1 / 120;
const PAW = 12; // px, the paw's radius
const BELOW = -20; // px under the desk's top: what is lower has fallen off it
const FLOOR = -560;
const DESK = { x0: -1200, x1: 690, y0: -590, y1: 590, top: -4, t: 46 }; // (scene px: the desk's top, 4 under the mat's)
const MAT = { x0: -680, x1: 680, y0: -480, y1: 480 };
const BACK = 640,
  RIGHT = 710; // (the faces of the back and right walls)
// what is not a solid thing of the desk or the floor: on the walls, drawn only, or a body of its own
const SKIP = /^(sign|poster|nav|cards|switch|window|cable|loose-|toy-|pot-|hifi|volume)/;
// the open things, which are met as their own triangles
const OPEN = new Set(["nest", "bin"]);
// what each small thing is, for the way it moves: the axis of a cylinder (it rolls), or a box (it slides and tips)
const SHAPES = { pencil: { cylinder: "x" }, coin: { cylinder: "z" }, "bottle-cap": { cylinder: "z" } };

export async function physics({ scene, objects, invalidate, reduced, project, zoomed = () => false }) {
  await RAPIER.init();
  const world = new RAPIER.World({ x: 0, y: 0, z: -G });
  world.integrationParameters.dt = STEP;
  const events = new RAPIER.EventQueue(true);
  const v = (x, y, z) => ({ x: x / U, y: y / U, z: z / U });

  // ---- the room, still
  const still = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  let fixedColliders = [];
  const owners = new Map(); // (collider -> the name of what it is part of: for checks, and for what a contact is with)
  let owner = "room";
  const solid = (desc, friction = 0.5, restitution = 0.25) => {
    const c = world.createCollider(desc.setFriction(friction).setRestitution(restitution), still);
    fixedColliders.push(c);
    owners.set(c.handle, owner);
    return c;
  };
  const slab = (x0, x1, y0, y1, z0, z1, friction, restitution) =>
    solid(RAPIER.ColliderDesc.cuboid((x1 - x0) / 2 / U, (y1 - y0) / 2 / U, (z1 - z0) / 2 / U).setTranslation((x0 + x1) / 2 / U, (y0 + y1) / 2 / U, (z0 + z1) / 2 / U), friction, restitution);
  // a mesh in world space: its points, or its triangles
  const worldPoints = (m) => {
    m.updateWorldMatrix(true, false);
    const p = m.geometry.attributes.position,
      out = new Float32Array(p.count * 3),
      t = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      t.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld);
      out.set([t.x / U, t.y / U, t.z / U], i * 3);
    }
    return out;
  };
  const shownUp = (m, root) => {
    for (let a = m; a; a = a.parent) {
      if (!a.visible) return false;
      if (a === root) break;
      if (a.userData.apart) return false; // (a thing of its own on the shelf, the plant: a body, not part of what it stands on)
    }
    return true;
  };
  const meshesOf = (o) => {
    const list = [];
    o.traverse((m) => {
      if (!m.isMesh || !shownUp(m, o) || m.userData.noAO || m.userData.proxy || !m.geometry.attributes.position) return;
      const mat = [].concat(m.material || [])[0];
      if (mat && (mat.blending === THREE.AdditiveBlending || mat.visible === false)) return; // (glows, hit areas)
      list.push(m);
    });
    return list;
  };
  function build() {
    for (const c of fixedColliders) {
      world.removeCollider(c, false);
      owners.delete(c.handle); // (the room's only: a thread's beads keep the name they were given)
    }
    fixedColliders = [];
    owner = "room";
    // the floor, the back and right walls, the desk (bare wood), the mat on it (rubber: it grips)
    slab(-4000, 4000, -4000, 4000, FLOOR - 200, FLOOR, 0.6, 0.2);
    slab(-4000, 4000, BACK, BACK + 200, FLOOR, 4000, 0.5, 0.2);
    slab(RIGHT, RIGHT + 200, -4000, 4000, FLOOR, 4000, 0.5, 0.2);
    slab(DESK.x0, DESK.x1, DESK.y0, DESK.y1, DESK.top - DESK.t, DESK.top, 0.5, 0.25);
    slab(MAT.x0, MAT.x1, MAT.y0, MAT.y1, DESK.top, 0, 0.8, 0.15);
    let n = 0;
    for (const [name, o] of Object.entries(objects)) {
      if (SKIP.test(name) || !o || !o.isObject3D) continue;
      owner = name;
      const ms = meshesOf(o);
      if (OPEN.has(name)) {
        // (its own triangles: what is thrown at it can go in)
        for (const m of ms) {
          const g = m.geometry,
            idx = g.index ? Uint32Array.from(g.index.array) : Uint32Array.from({ length: g.attributes.position.count }, (_, i) => i);
          if (idx.length < 3) continue;
          solid(RAPIER.ColliderDesc.trimesh(worldPoints(m), idx));
          n++;
        }
        continue;
      }
      for (const m of ms) {
        const box = new THREE.Box3().setFromObject(m),
          s = box.getSize(new THREE.Vector3());
        if (Math.min(s.x, s.y, s.z) < 1.5 && Math.max(s.x, s.y, s.z) < 30) continue; // (a mark, a decal)
        const d = RAPIER.ColliderDesc.convexHull(worldPoints(m));
        if (d) {
          solid(d);
          n++;
        }
      }
    }
    return n;
  }
  let solids = build();

  // ---- the small things: bodies, each by its object
  const bodies = new Map(); // object -> { b, c, off (the body's middle in the object's frame), half, shown, fell }
  const removed = [],
    fell = [];
  const listeners = {};
  const emit = (name, detail) => (listeners[name] || []).forEach((f) => f(detail));
  const tmp = new THREE.Vector3(),
    q = new THREE.Quaternion();
  // `shape`: { cylinder: "x" | "y" | "z" } (it rolls about it), { ball: r px }, { capsule: [half length, radius] px, along y } or a box of its own size; `center` is where its middle is in the
  // object's own frame, where it is not the middle of what is drawn (a tail, a thread); `friction` and `restitution` for a thing that grips or bounces more than the rest
  function add(o, { shape, density = 1.2, name, center, size: given, friction = 0.45, restitution = 0.25 } = {}) {
    if (bodies.has(o)) return bodies.get(o);
    o.updateWorldMatrix(true, true);
    // (measured with no turn: its size in its own axes, and where its middle is)
    const turn = o.quaternion.clone();
    o.quaternion.identity();
    o.updateWorldMatrix(true, true);
    const box = new THREE.Box3().setFromObject(o),
      size = given ? new THREE.Vector3(...given) : box.getSize(new THREE.Vector3()), // (`size`: for a thing whose body is only part of what is drawn, a pot with its leaves)
      mid = box.getCenter(new THREE.Vector3());
    o.quaternion.copy(turn);
    o.updateWorldMatrix(true, true);
    const off = center ? new THREE.Vector3(...center) : mid.clone().sub(o.position), // (the middle, from the object's origin, in its own frame before the turn)
      c0 = o.position.clone().add(off.clone().applyQuaternion(turn));
    const b = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(c0.x / U, c0.y / U, c0.z / U)
        .setRotation({ x: turn.x, y: turn.y, z: turn.z, w: turn.w })
        .setLinearDamping(0.05)
        .setAngularDamping(shape ? 2 : 0.1) // (what rolls loses some of its roll to the desk, or it would never stop)
        .setCcdEnabled(true)
        .setCanSleep(true),
    );
    const hx = Math.max(size.x, 3) / 2 / U,
      hy = Math.max(size.y, 3) / 2 / U,
      hz = Math.max(size.z, 3) / 2 / U;
    let desc;
    if (shape && shape.ball) desc = RAPIER.ColliderDesc.ball(shape.ball / U);
    else if (shape && shape.capsule) desc = RAPIER.ColliderDesc.capsule(shape.capsule[0] / U, shape.capsule[1] / U); // (its axis is y, as the mouse's)
    else if (shape && shape.cylinder) {
      // (Rapier's cylinder stands on y: turned to lie on the axis asked)
      const ax = shape.cylinder;
      const half = ax === "x" ? hx : ax === "y" ? hy : hz,
        r = ax === "x" ? Math.min(hy, hz) : ax === "y" ? Math.min(hx, hz) : Math.min(hx, hy); // (the smaller half of its section, so that it lies on the desk by its own base)
      desc = RAPIER.ColliderDesc.cylinder(half, r);
      const rot = new THREE.Quaternion().setFromEuler(new THREE.Euler(ax === "z" ? Math.PI / 2 : 0, 0, ax === "x" ? -Math.PI / 2 : 0));
      desc.setRotation({ x: rot.x, y: rot.y, z: rot.z, w: rot.w });
    } else desc = RAPIER.ColliderDesc.cuboid(hx, hy, hz);
    desc.setDensity(density).setFriction(friction).setRestitution(restitution).setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS);
    const c = world.createCollider(desc, b);
    b.sleep();
    const rec = { b, c, off: off.clone(), half: { x: size.x / 2, y: size.y / 2 }, shown: false, fell: false, name: name || o.name };
    bodies.set(o, rec);
    byCollider.set(c.handle, rec);
    return rec;
  }
  const byCollider = new Map();
  // what runs with the loop: after each step of the world (a rope pays its thread out), and each frame (what it draws); each returns whether it still has frames to ask for
  const stepHooks = new Set(),
    frameHooks = new Set();
  const drop = (o) => {
    const r = bodies.get(o);
    if (!r) return;
    world.removeRigidBody(r.b);
    byCollider.delete(r.c.handle);
    bodies.delete(o);
  };

  // ---- the paw: moved by Willy, not by what it meets; in the world only while he paws
  let paw = null,
    pawing = false,
    flicking = null,
    flicked = null;
  const pawBody = () => {
    if (paw) return paw;
    const b = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicVelocityBased());
    const c = world.createCollider(RAPIER.ColliderDesc.ball(PAW / U).setFriction(0.2).setRestitution(0).setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS), b);
    return (paw = { b, c });
  };

  // ---- the loop: a fixed step, objects moved to their bodies, a frame asked for while anything moves
  let running = false,
    last = 0,
    acc = 0;
  function sync(o, r) {
    const t = r.b.translation(),
      rot = r.b.rotation();
    q.set(rot.x, rot.y, rot.z, rot.w);
    tmp.copy(r.off).applyQuaternion(q);
    o.quaternion.copy(q);
    o.position.set(t.x * U - tmp.x, t.y * U - tmp.y, t.z * U - tmp.z);
    o.updateMatrixWorld(true);
  }
  function gone(o, r) {
    const t = r.b.translation();
    if (t.z * U < FLOOR - 250 || Math.abs(t.x * U) > 3000 || Math.abs(t.y * U) > 3000) return true;
    if (!project || zoomed()) return false; // (not while the camera is zoomed in on an object: the frame is not the room's)
    const [x, y] = project(tmp.set(t.x * U, t.y * U, t.z * U));
    return x < -300 || x > innerWidth + 300 || y < -300 || y > innerHeight + 300;
  }
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    acc += dt;
    let steps = 0;
    while (acc >= STEP && steps++ < 8) {
      world.step(events);
      acc -= STEP;
      for (const f of stepHooks) {
        try {
          f();
        } catch (e) {
          console.warn("[physics] a step hook failed", e);
        }
      }
      events.drainCollisionEvents((h1, h2, started) => {
        if (!started || !flicking) return;
        const a = paw && (h1 === paw.c.handle ? h2 : h2 === paw.c.handle ? h1 : null);
        if (a !== null && a !== undefined && byCollider.get(a) === flicking.rec) (flicked = flicking), (flicking = null);
      });
      if (flicked) {
        flicked.rec.b.setLinvel(flicked.vel, true);
        flicked.rec.b.setAngvel(flicked.spin, true);
        flicked = null;
      }
    }
    if (acc > STEP * 8) acc = 0;
    let awake = false;
    for (const [o, r] of bodies) {
      const asleep = r.b.isSleeping();
      if (asleep && !r.shown) continue;
      r.shown = !asleep;
      awake ||= !asleep;
      sync(o, r);
      // (off the desk: said once, for the live line)
      if (!r.fell && r.b.translation().z * U < BELOW) {
        r.fell = true;
        fell.push(r.name);
        emit("knocked", { object: o, name: r.name });
      }
      if (gone(o, r)) {
        drop(o);
        o.removeFromParent();
        removed.push(r.name);
      }
    }
    // (a hook that fails is not to stop the world: said, and the loop goes on)
    for (const f of frameHooks) {
      try {
        awake = f() || awake;
      } catch (e) {
        console.warn("[physics] a frame hook failed", e);
      }
    }
    invalidate();
    if (awake || pawing) requestAnimationFrame(frame);
    else running = false;
  }
  function run() {
    if (running) return;
    running = true;
    last = performance.now();
    acc = 0;
    requestAnimationFrame(frame);
  }
  const wake = (r) => {
    r.b.wakeUp();
    r.shown = true;
  };

  const api = {
    ready: true,
    RAPIER,
    world,
    U,
    get solids() {
      return solids; // (how many colliders the room has)
    },
    add,
    drop,
    // the record of a body of ours: its Rapier body and collider (for what is built on them)
    body: (o) => bodies.get(o),
    // a collider that is not a thing of the room or of the small things, named for what a query of `touching` says it is (a thread's bead)
    own(c, name) {
      owners.set(c.handle, name);
      return () => owners.delete(c.handle); // (forgets it)
    },
    onStep(f) {
      stepHooks.add(f);
      return () => stepHooks.delete(f);
    },
    onFrame(f) {
      frameHooks.add(f);
      return () => frameHooks.delete(f);
    },
    on(name, f) {
      (listeners[name] ||= []).push(f);
    },
    run,
    // what the room has at p, as a ball of radius r px would meet it: the names (for checks)
    touching(p, r) {
      const out = new Set();
      world.updateSceneQueries(); // (what was built since the last step)
      world.intersectionsWithShape(v(...p), { x: 0, y: 0, z: 0, w: 1 }, new RAPIER.Ball(r / U), (c) => (out.add(owners.get(c.handle) || "a body"), true));
      return [...out];
    },
    // the room's things measured again (what was put down since): the room's colliders are built again
    rebox() {
      return (solids = build());
    },
    // the thing o put at p (its origin, in scene px), still: to set a place up, as a toy put down
    place(o, p) {
      const r = bodies.get(o);
      if (!r) return false;
      // (set down upright, as it was made, turned only about z as it is now: a thing that had rolled over is not put down on its back, half in the desk)
      const rot = r.b.rotation();
      q.set(rot.x, rot.y, rot.z, rot.w);
      q.setFromEuler(new THREE.Euler(0, 0, new THREE.Euler().setFromQuaternion(q, "ZYX").z));
      r.b.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true);
      tmp.copy(r.off).applyQuaternion(q);
      r.b.setTranslation(v(p[0] + tmp.x, p[1] + tmp.y, p[2] + tmp.z), true);
      r.b.setLinvel({ x: 0, y: 0, z: 0 }, true);
      r.b.setAngvel({ x: 0, y: 0, z: 0 }, true);
      wake(r);
      run();
      return true;
    },
    // push the thing o: its middle given a velocity in px/s, and a spin in turns/s round each axis; whether it was
    push(o, vel, spin = [0, 0, 0]) {
      if (reduced()) return false;
      const r = bodies.get(o);
      if (!r) return false;
      wake(r);
      r.b.setLinvel(v(...vel), true);
      r.b.setAngvel({ x: spin[0] * 2 * Math.PI, y: spin[1] * 2 * Math.PI, z: spin[2] * 2 * Math.PI }, true);
      run();
      return true;
    },
    // Willy's paw at p, [x, y, z] in scene px, as he is drawn now (dt s since he last was); or null, put away. It moves towards p over the next step, at the speed that takes it there
    // (a body moved to a place is as fast as the way it goes), so what it meets is pushed as hard as it moves
    paw(p, dt = 1 / 60) {
      if (!p) {
        if (pawing && paw) {
          world.removeRigidBody(paw.b);
          paw = null;
        }
        pawing = false;
        flicking = null;
        return;
      }
      if (reduced()) return;
      const w = pawBody();
      const pawTo = v(...p);
      if (!pawing) {
        w.b.setTranslation(pawTo, true);
        w.b.setLinvel({ x: 0, y: 0, z: 0 }, true);
        pawing = true;
        run();
        return;
      }
      // (at the speed that takes it there in dt: what it meets is pushed as hard as it moves)
      const here = w.b.translation(),
        k = 1 / Math.max(1 / 240, dt);
      w.b.setLinvel({ x: (pawTo.x - here.x) * k, y: (pawTo.y - here.y) * k, z: (pawTo.z - here.z) * k }, true);
      for (const r of bodies.values()) {
        const t = r.b.translation();
        if (r.b.isSleeping() && Math.hypot(t.x - pawTo.x, t.y - pawTo.y, t.z - pawTo.z) < (PAW + Math.max(r.half.x, r.half.y)) / U) wake(r);
      }
    },
    // the next time his paw touches the thing o (while he paws), it is flicked: given the velocity vel, px/s, and a spin in turns/s; whether it can be
    flick(o, vel, spin = [0, 0, 0]) {
      if (reduced()) return false;
      const rec = bodies.get(o);
      if (!rec) return false;
      flicking = { rec, vel: v(...vel), spin: { x: spin[0] * 2 * Math.PI, y: spin[1] * 2 * Math.PI, z: spin[2] * 2 * Math.PI } };
      return true;
    },
    // where the thing o lies: its middle in px, its half sizes along its own x and y, its turn about z (radians), whether it still lies on the desk; or null, gone
    where(o) {
      const r = bodies.get(o);
      if (!r) return o.parent ? { x: o.position.x, y: o.position.y, z: o.position.z, hx: 0, hy: 0, yaw: o.rotation.z, still: true, fell: false } : null;
      const t = r.b.translation(),
        rot = r.b.rotation();
      q.set(rot.x, rot.y, rot.z, rot.w);
      const up = new THREE.Vector3(0, 0, 1).applyQuaternion(q),
        e = new THREE.Euler().setFromQuaternion(q, "ZYX");
      return { x: t.x * U, y: t.y * U, z: t.z * U, hx: r.half.x, hy: r.half.y, yaw: e.z, up: [up.x, up.y, up.z], still: r.b.isSleeping(), fell: r.fell };
    },
    // for checks: each body, where it is (px), whether it sleeps; those taken out of the room, and those that fell off the desk
    state() {
      return {
        bodies: [...bodies].map(([o, r]) => {
          const t = r.b.translation();
          return { name: r.name, x: t.x * U, y: t.y * U, z: t.z * U, asleep: r.b.isSleeping() };
        }),
        removed: removed.slice(),
        fell: fell.slice(),
        running,
        pawing,
      };
    },
    // a thing of the scene made a body: the odds and ends, each by its shape
    addOdds() {
      for (const [name, o] of Object.entries(objects)) if (name.startsWith("loose-")) add(o, { shape: SHAPES[name.slice(6)], name: name.slice(6) });
    },
    reduced,
  };
  api.addOdds();
  return api;
}
