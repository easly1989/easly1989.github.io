// What Willy has to play with on the desk of the scene (issue #160, ticket 13, slice C): the `desk` that willy-life.js's actions are given (the former CSS room's was made by its own script, and
// answered in the CSS room's px: x east, y south, z up from the desk's top). Here it is made from the scene's own things: the physics (gl/physics.js: what lies on the desk, what falls,
// his paw), the toys (gl/toys.js: his toys and their treats) and the room's boxes (gl/room-api.js). The scene's px are the CSS room's moved: x - 640 and 440 - y.
// The plant on the shelf (its leaf, its pot: slice D, gl/pot.js) and the fly (gl/fly.js) are here too.

import { THREE } from "./kit.js";
import { fly } from "./fly.js";

const X0 = 640,
  Y0 = 440;
const cx = (x) => x + X0,
  cy = (y) => Y0 - y;
// a flick that takes v px/s to slide a thing d px in the CSS room is sent harder here: the mat grips (friction .8 against .45), and a thing slides about 0.43 of the way (gl/physics.js)
const GRIP = 1.55;

const UP = new THREE.Vector3(0, 0, 1),
  YAW = new THREE.Quaternion(),
  LAID = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 2 - 0.35, 0)).multiply(new THREE.Quaternion().setFromAxisAngle(UP, Math.PI / 2)); // (a leaf grows up from its base: laid along the way he faces, a little drooping, then rolled a quarter)
let carried = null, leafN = 0; // (the leaf in his mouth, and how many he has brought)
const cx_ = (x) => x - X0,
  cy_ = (y) => Y0 - y;

export function glDesk({ GL, ROOM, phys, toys, announce, effect, fur, between }) {
  const objects = GL.objects;
  // ---- the odds and ends: each object its own name, and "connected" while it is in the scene (what willy-life.js asks of a DOM element)
  const made = new WeakSet();
  const thing = (name, o) => {
    if (!made.has(o)) {
      made.add(o);
      o.userData.kind = name.slice(6).replace(/-\d+$/, ""); // (loose-plant-leaf-3 is a plant-leaf)
      Object.defineProperty(o, "isConnected", { get: () => !!o.parent });
    }
    return o;
  };
  const odds = new Set([...Object.keys(objects).filter((n) => n.startsWith("loose-")).map((n) => n.slice(6)), "plant-leaf"]);
  const loose = () =>
    Object.entries(objects)
      .filter(([n, o]) => n.startsWith("loose-") && o && o.parent)
      .map(([n, o]) => thing(n, o));
  // where a thing lies, in the CSS room's px (its middle, its half sizes along its own x and y, its turn, whether it is still), or null if it is gone
  const where = (o) => {
    const p = phys.where(o);
    if (!p) return null;
    return { ...p, x: cx(p.x), y: cy(p.y), yaw: -p.yaw, up: p.up && [p.up[0], -p.up[1], p.up[2]] };
  };
  // the box of an object, in the CSS room's px
  const box3 = new THREE.Box3();
  const css = (o) => {
    o.updateWorldMatrix(true, true);
    box3.setFromObject(o);
    return { x0: cx(box3.min.x), x1: cx(box3.max.x), y0: cy(box3.max.y), y1: cy(box3.min.y), z0: box3.min.z, z1: box3.max.z };
  };
  const chairX = (() => {
    const c = objects.chair;
    if (!c) return null;
    const b = css(c);
    return [b.x0 - 80, b.x1 + 80];
  })();

  // the pot lands and breaks (gl/pot.js): the crack, and the line
  GL.pot?.on("broken", () => {
    effect((crt) => (crt.crack(), setTimeout(() => crt.thud(), 120)));
    announce("The plant's pot hits the desk and cracks.", true);
  });
  let aimed = null; // the thing he is pawing at, and what the line says once it falls
  phys.on("knocked", (e) => {
    if (e.name === "soil") return; // (a clump of soil that rolls off is not a thud of its own)
    setTimeout(() => effect((crt) => crt.thud()), 350); // (out of sight, on the floor)
    if (aimed && e.object === aimed.el) announce(aimed.line, true), (aimed = null);
  });

  // ---- the mug and the jar rock on their foot, away from a paw that came from dir ([x, y] in the CSS room's px)
  const rocking = new WeakMap(); // (the loop of each: one at a time, a second tap takes over)
  const wobble = (o, [dx, dy]) => {
    const n = Math.hypot(dx, dy) || 1,
      axis = new THREE.Vector3(dy / n, dx / n, 0), // (the push is (dx, -dy) in the scene: the axis is up x push)
      id = {},
      t0 = performance.now(),
      q = new THREE.Quaternion(),
      laid = new THREE.Quaternion(); // (what it has laid on the thing so far, taken off before the next: whatever else turns the thing is left as it is)
    const undo = () => o.quaternion.premultiply(laid.clone().invert());
    if (rocking.has(o)) rocking.get(o).stop();
    rocking.set(o, { stop: () => ((id.stopped = true), undo(), laid.identity()) });
    const step = (now) => {
      if (id.stopped) return;
      const t = (now - t0) / 1000;
      undo();
      if (t > 0.9) {
        laid.identity();
        rocking.delete(o);
        GL.redraw();
        return;
      }
      q.setFromAxisAngle(axis, 0.09 * Math.exp(-4 * t) * Math.sin(t * 17));
      laid.copy(q);
      o.quaternion.premultiply(q);
      GL.redraw();
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };

  // ---- his toys, as the former CSS room listed them (its element is the object; `spot` carries whether it is busy)
  const toy = {
    list: () => toys.list().filter((t) => t.object.parent && !t.fell).map((t) => ({ kind: t.kind, name: t.name, el: t.object, ...css(t.object), spot: t.spot })),
    touch: (spot, by = "willy") => toys.touch(spot.kind, by),
    treats: () => toys.treats().map((t) => ({ el: t.object, x: cx(t.x), y: cy(t.y) })),
    eat: (el) => toys.eat(el),
    // each toy put where he can come to it and where it is seen: one with no place beside it to stand at is put somewhere that has (a few tries; where there is none, it stays)
    async settle(can, go, from, changed) {
      const D = ROOM.desk;
      for (const t of toy.list()) {
        const need = t.kind === "yarn" ? ["lie", "roll-over", "lie-from"] : [],
          far = t.kind === "yarn" ? 300 : 180,
          half = Math.max(t.x1 - t.x0, t.y1 - t.y0) / 2;
        // (not on top of him either: where he starts, a toy within 150 px of him leaves him no way out)
        const near = (x, y) => from && Math.hypot(x - from.x, y - from.y) < 150;
        if (!near((t.x0 + t.x1) / 2, (t.y0 + t.y1) / 2) && can((t.x0 + t.x1) / 2, (t.y0 + t.y1) / 2, half, need, far).length) continue;
        for (let tries = 0; tries < 30; tries++) {
          const x = Math.round(between([D.x + 120, D.x + D.w - 120])),
            y = Math.round(between([D.y + 120, D.y + D.d - 120])),
            sx = x - X0,
            sy = Y0 - y,
            z = Math.abs(sx) < 680 && Math.abs(sy) < 480 ? 0 : -4; // (the mat's top, or the bare desk's)
          if (phys.touching([sx, sy, z + half + 6], half + 8).some((n) => n !== "room")) continue;
          const [px, py] = GL.project(x, y, z);
          if (px < 60 || px > innerWidth - 60 || py < 60 || py > innerHeight - 60) continue;
          if (near(x, y) || !can(x, y, half, need, far).length) continue;
          phys.place(t.el, [sx, sy, z]);
          ROOM.refresh();
          break;
        }
        changed();
      }
      ROOM.refresh(); // (the toys are bodies of the physics, not colliders of the room: what falls meets them where they lie, and nothing is built again, which would wake what lies still)
    },
  };

  return {
    // a little of his fur where he has lain down, on the desk
    fur: (at) => {
      if (at.surface !== "desk") return;
      const bare = (x, y) => ROOM.ground(x, y, 0) < 1; // (not on a book or in a mug: it would be under it)
      fur(at, true, bare);
      fur(at, true, bare);
    },
    things: loose,
    // his paw at p ([x, y, z] in the scene's px), as it moves, or null, put away (gl/physics.js)
    paw: (p, dt) => phys.paw(p, dt),
    toys: toy,
    where,
    // (only the odds and ends he knocks off: a yarn or a treat that rolls off is not one of his three)
    fallen: () => phys.state().fell.filter((n) => odds.has(n)).length,
    byChair: (x) => !!chairX && x > chairX[0] && x < chairX[1],
    // what he paws at now, the line once it falls, and, for a flick, how fast it is sent off (CSS px/s, [x, y, z])
    aim(el, line, flick = null) {
      aimed = { el, line };
      if (flick) phys.flick(el, [flick[0] * GRIP, -flick[1] * GRIP, flick[2]], [0, 0, between([-1.5, 1.5])]);
    },
    pots: () => {
      const p = ROOM.props();
      return ["mug", "jar"].filter((n) => p[n] && objects[n]).map((n) => ({ name: n, el: objects[n], x0: p[n].x0, x1: p[n].x1, y0: p[n].y0, y1: p[n].y1 }));
    },
    wobble,
    // where the pot's pieces lie (to measure what he fits among again when they have come to rest)
    lay: () =>
      Object.entries(objects)
        .filter(([n, o]) => n.startsWith("pot-") && !n.startsWith("pot-soil") && o.parent)
        .map(([n, o]) => [n, Math.round(o.position.x / 4), Math.round(o.position.y / 4)].join())
        .join(";"),
    // whether a point on the desk's top shows: not where the computer stands in front of it (only the leaf asks)
    seen: (x, y) => {
      const pc = objects.pc;
      if (!pc) return true;
      const r = css(pc),
        [px, py] = GL.project(x, y, 0),
        c = [r.x0, r.x1].flatMap((a) => [r.y0, r.y1].flatMap((b) => [r.z0, r.z1].map((z) => GL.project(a, b, z)))), // (the case's eight corners, as the reader sees them)
        xs = c.map((p) => p[0]),
        ys = c.map((p) => p[1]);
      return px < Math.min(...xs) - 20 || px > Math.max(...xs) + 20 || py < Math.min(...ys) - 20 || py > Math.max(...ys) + 20; // (not behind the computer's case)
    },
    // the plant on the shelf (its pot, gl/pot.js): where it is while it stands there with a leaf on it, else none; and butted off
    plant: () => {
      const P = GL.pot;
      return P && P.standing() ? { x: cx(P.plant.position.x), y: cy(P.plant.position.y), z: P.SHELF_TOP + 120 } : null;
    },
    tipPlant: () => !!GL.pot && GL.pot.tip(),
    leaf: {
      // off the plant and into his mouth (carried where it is held: `carry`)
      take() {
        carried = GL.pot?.take() || null;
      },
      // put back, if the show he carried it in was cut short
      lose() {
        if (!carried) return;
        GL.pot.putBack(carried);
        carried = null;
        GL.redraw();
      },
      // and out of it, onto the desk below his mouth: one of the odds and ends from now on
      drop() {
        if (!carried) return;
        const o = carried;
        carried = null;
        o.quaternion.setFromEuler(new THREE.Euler(0, 0, o.rotation.z));
        objects["loose-plant-leaf-" + ++leafN] = o;
        phys.add(o, { name: "plant-leaf", density: 0.3, friction: 0.9, restitution: 0.05 });
        phys.push(o, [0, 0, 0]);
      },
      // where his mouth is now (CSS px, [x, y, z]), the way he faces (heading in degrees): the leaf hangs from it
      carry(at, heading) {
        if (!carried) return;
        carried.position.set(cx_(at[0]), cy_(at[1]), at[2]);
        // (a leaf grows up from its base: laid along the way he faces, a little drooping, its base in his mouth)
        carried.quaternion.copy(YAW.setFromAxisAngle(UP, (heading * Math.PI) / 180)).multiply(LAID); // (turned as he is; its flat side up)
        GL.redraw();
      },
    },
    // the fly, by day (gl/fly.js)
    // (it keeps off the room's solid things, and the speaker hung in the corner, which the room does not list)
    fly: fly({
      scene: GL.scene,
      redraw: GL.redraw,
      reduced: phys.reduced,
      room: () => ROOM,
      extra: () => (objects.hifi ? [{ name: "the speaker", ...css(objects.hifi.userData.box || objects.hifi) }] : []),
      between,
    }),
  };
}
