// The room as Willy knows it (issue #160, ticket 09): what willy-paths.js, willy-moves.js, willy-life.js and willy.js ask of `window.ROOM`, made from
// the scene instead of from the CSS room's elements. Everything here is in the CSS room's own px (the scene's x is the stage's less 640, its y is 440
// less the stage's, z up from the mat), so what Willy plans, walks and says is the same in the scene as it was. His walking surfaces are the desk, the
// cushion on the perch, the shelf and the computer's top; what he keeps out of, or walks over (what is no higher than 50 on the desk), is each thing's
// footprint turned as it stands, measured on the objects of the scene, apart from what he has no business with (the odds and ends, the cards on the wall).
// Its lights, the weather and what holds the first load's dark are gl/light.js's. The toys are the scene's too (gl/toys.js); the room has no mouse for him (`mouse` is null).

import { THREE } from "./kit.js";

// (the former CSS room's constants)
const DESK = { x: -560, y: -150, w: 1890, d: 1180, t: 46 };
const BACK = -200;
const RIGHT = 1350;
const FLOOR = -560;
const MAT = 4;
const NEST = { h: 90, t: 6 };
const PERCH = { x: 540, w: 360, d: 190, z: 304 };
const SHELF = { y: 520, d: 700, z: 170, w: 112 };
const RAD = { y: SHELF.y + SHELF.d - 220 };
const WIN = { along: 420, top: 660, w: 600, h: 380 };
const LOW = 50;
// the floor he may walk, in room px: all of it from the left of the desk to the right wall, from the back wall to a good way in front of the desk (the frame
// shows a part of it, and he is mostly somewhere it does not: the room goes on past the frame)
const FLOOR_AREA = { x0: -760, y0: BACK + 60, x1: RIGHT - 30, y1: DESK.y + DESK.d + 560 };

// ---- the geometry ---------------------------------------------------------------------------------------------------
function plansMeet(a, b, g) {
  return a.x0 < b.x1 - g && a.x1 > b.x0 + g && a.y0 < b.y1 - g && a.y1 > b.y0 + g;
}
// two convex footprints are apart when some edge of either separates them by more than g
function apart(P, Q, g) {
  return [P, Q].some((poly) =>
    poly.some((u, i) => {
      const v = poly[(i + 1) % poly.length];
      const nx = v[1] - u[1],
        ny = u[0] - v[0],
        len = Math.hypot(nx, ny);
      if (len < 1e-6) return false;
      const proj = (s) => {
        let lo = 1e9,
          hi = -1e9;
        for (const q of s) {
          const d = (q[0] * nx + q[1] * ny) / len;
          lo = Math.min(lo, d);
          hi = Math.max(hi, d);
        }
        return [lo, hi];
      };
      const a = proj(P),
        b = proj(Q);
      return a[1] < b[0] + g || b[1] < a[0] + g;
    }),
  );
}
// whether two boxes meet: their plans and heights, and then part by part, since a turned thing's box is bigger than it is
function overlap(a, b) {
  const g = 1;
  if (!plansMeet(a, b, g) || !(a.z0 < b.z1 - g && a.z1 > b.z0 + g)) return false;
  return a.parts.some((p) => plansMeet(p, b, g) && b.parts.some((q) => plansMeet(p, q, g) && !apart(p.q, q.q, g)));
}
// the convex hull of points, in order round it
function hull(pts) {
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower = [],
    upper = [];
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
    lower.push(p);
  }
  for (const p of pts.slice().reverse()) {
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
    upper.push(p);
  }
  return lower.slice(0, -1).concat(upper.slice(0, -1));
}

// a convex outline with no more than n vertices: the one whose corner adds least to the area is dropped, again and again (a subset of the corners of a
// convex outline is convex, a little inside it)
function simplify(h, n) {
  const area = (a, b, c) => Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / 2;
  while (h.length > n) {
    let k = 0,
      least = Infinity;
    for (let i = 0; i < h.length; i++) {
      const a = area(h[(i + h.length - 1) % h.length], h[i], h[(i + 1) % h.length]);
      if (a < least) (least = a), (k = i);
    }
    h.splice(k, 1);
  }
  return h;
}

export function roomApi({ objects, project, light }) {
  const stage = (sx, sy) => [sx + 640, 440 - sy];

  // the footprints of picks (parts of group, or group) as they stand, in the stage's px, and the heights they span: `{ parts, z0, z1 }`. Each footprint is the
  // outline of the thing itself, the convex hull of its own vertices seen from above (a round thing is round, a turned one is turned, a wedge is a wedge),
  // not the box round it: what Willy keeps out of is what is there.
  function measure(group, picks = [group]) {
    group.updateMatrixWorld(true);
    const pos = group.position.clone(),
      quat = group.quaternion.clone(),
      turn = group.rotation.z;
    group.position.set(0, 0, 0);
    group.quaternion.identity();
    group.updateMatrixWorld(true);
    const v = new THREE.Vector3();
    const shapes = picks.map((o) => {
      const pts = [];
      let z0 = Infinity,
        z1 = -Infinity;
      o.updateMatrixWorld(true);
      o.traverse((m) => {
        if (!m.isMesh || !m.visible || !m.geometry.attributes.position) return;
        const p = m.geometry.attributes.position,
          step = Math.max(1, Math.floor(p.count / 1500));
        for (let i = 0; i < p.count; i += step) {
          v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld);
          pts.push([v.x, v.y]);
          z0 = Math.min(z0, v.z);
          z1 = Math.max(z1, v.z);
        }
      });
      return { pts, z0, z1 };
    });
    group.position.copy(pos);
    group.quaternion.copy(quat);
    group.updateMatrixWorld(true);
    const c = Math.cos(turn),
      s = Math.sin(turn);
    const parts = shapes.map(({ pts }) => {
      const q = simplify(hull(pts), 28).map(([x, y]) => stage(pos.x + x * c - y * s, pos.y + x * s + y * c));
      const xs = q.map((p) => p[0]),
        ys = q.map((p) => p[1]);
      return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys), q };
    });
    return { parts, z0: pos.z + Math.min(...shapes.map((b) => b.z0)), z1: pos.z + Math.max(...shapes.map((b) => b.z1)) };
  }
  const solidBox = (m) => ({
    x0: Math.min(...m.parts.map((p) => p.x0)),
    x1: Math.max(...m.parts.map((p) => p.x1)),
    y0: Math.min(...m.parts.map((p) => p.y0)),
    y1: Math.max(...m.parts.map((p) => p.y1)),
    z0: m.z0,
    z1: m.z1,
    parts: m.parts,
  });
  const rect = (x0, y0, x1, y1) => ({ x0, y0, x1, y1, q: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]] });

  // ---- what he stands on ------------------------------------------------------------------------------------------
  const SURFACES = [
    { name: "desk", z: 0, x0: DESK.x, y0: DESK.y, x1: DESK.x + DESK.w, y1: DESK.y + DESK.d, under: true },
    { name: "perch", z: PERCH.z + 26, x0: PERCH.x, y0: BACK, x1: PERCH.x + PERCH.w, y1: BACK + PERCH.d, of: "perch" },
    { name: "shelf", z: SHELF.z, x0: RIGHT - SHELF.w, y0: SHELF.y, x1: RIGHT, y1: SHELF.y + SHELF.d, of: "shelf" },
  ];
  const pc = objects.pc;
  let caseTop = null;
  const surfaceTop = () => {
    // the computer's top, square to the room though the case stands a little turned: half way between its corners, so that at them he hangs over its edge a
    // little, as a cat on a monitor does; it hides him behind it though he stands on it (cover)
    const m = measure(pc, [pc.children[0]]);
    // (with Cupid's letter on it, which he lies on: the top of the post)
    const post = objects.post ? measure(objects.post) : null;
    // (the four corners of the case's top, turned as the case stands: from its box in its own frame, not the outline of its rounded edges)
    const pos = pc.position.clone(),
      quat = pc.quaternion.clone();
    pc.position.set(0, 0, 0);
    pc.quaternion.identity();
    pc.updateMatrixWorld(true);
    const lb = new THREE.Box3().setFromObject(pc.children[0]);
    pc.position.copy(pos);
    pc.quaternion.copy(quat);
    pc.updateMatrixWorld(true);
    const tc = Math.cos(pc.rotation.z),
      ts = Math.sin(pc.rotation.z);
    const q = [[lb.min.x, lb.min.y], [lb.max.x, lb.min.y], [lb.max.x, lb.max.y], [lb.min.x, lb.max.y]].map(([x, y]) => stage(pos.x + x * tc - y * ts, pos.y + x * ts + y * tc));
    const xs = q.map((p) => p[0]).sort((a, b) => a - b),
      ys = q.map((p) => p[1]).sort((a, b) => a - b);
    return { name: "top", z: Math.round(Math.max(m.z1, post ? post.z1 : 0)), x0: Math.round((xs[0] + xs[1]) / 2), y0: Math.round((ys[0] + ys[1]) / 2), x1: Math.round((xs[2] + xs[3]) / 2), y1: Math.round((ys[2] + ys[3]) / 2), of: "top", cover: true };
  };
  if (pc) SURFACES.push((caseTop = surfaceTop()));
  // the floor is his too
  SURFACES.push({ name: "floor", z: FLOOR, ...FLOOR_AREA });
  // and the chair's seat: what of it lies between its arms and in front of its back (in the chair's frame 244 across and 262 deep: the cloth's edge, the piping and
  // the arms are outside it), as a rectangle turned as the chair is, `q` its corners, and the box round it for the places a surface is looked for in. The arms
  // and the back, which he does not meet on it, are lax to him there.
  let seatTop = null;
  const surfaceSeat = () => {
    const g = objects.chair,
      seat = g.getObjectByName("seat");
    if (!seat) return null;
    g.updateMatrixWorld(true);
    const m = measure(g, [seat]);
    const q = [[-122, -112], [122, -112], [122, 150], [-122, 150]].map(([x, y]) => {
      const p = g.localToWorld(new THREE.Vector3(x, y, 0));
      return stage(p.x, p.y).map(Math.round);
    });
    const xs = q.map((p) => p[0]),
      ys = q.map((p) => p[1]);
    return { name: "seat", z: Math.round(m.z1), x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys), q, of: "seat", short: true };
  };
  if (objects.chair) {
    seatTop = surfaceSeat();
    if (seatTop) {
      // (and where its back is, the face of the lumbar pad, and the way from the seat to it, for him to scratch it)
      const g = objects.chair;
      g.updateMatrixWorld(true);
      const o = g.localToWorld(new THREE.Vector3(0, 0, 0)),
        f = g.localToWorld(new THREE.Vector3(0, -120, 0)),
        [bx, by] = stage(f.x, f.y);
      seatTop.back = { x: Math.round(bx), y: Math.round(by), heading: (Math.round((Math.atan2(f.y - o.y, f.x - o.x) * 180) / Math.PI) + 360) % 360 };
      SURFACES.push(seatTop);
    }
  }
  const JUMPS = [180, 0]
    .map((h) => ({ a: "desk", b: "perch", to: [PERCH.x + PERCH.w / 2, BACK + PERCH.d / 2], heading: h }))
    // onto the shelf between the plant and the radio, along it, either way
    .concat([90, 270].map((h) => ({ a: "desk", b: "shelf", to: [RIGHT - SHELF.w / 2, (SHELF.y + 66 + RAD.y) / 2], heading: h })));
  // up onto the computer's top, from beside it, from in front of it or from behind it
  if (caseTop) for (const h of [180, 90, 270]) JUMPS.push({ a: "desk", b: "top", to: [(caseTop.x0 + caseTop.x1) / 2, (caseTop.y0 + caseTop.y1) / 2], heading: h });
  // Down off the desk's front edge to the floor, and back up (a jump names the lower surface first, and where it lands on the upper): he lands on the desk
  // facing in (90) and leaps off facing out (270). His tail trails 194 behind him, which must not hang over the edge, so he is that far in. The planner finds
  // which of these are free (the mug, the shelf, the chair and the wastebasket take some).
  for (let x = -500; x <= 1180; x += 80) JUMPS.push({ a: "floor", b: "desk", to: [x, DESK.y + DESK.d - 205], heading: 90, off: 270 });
  if (seatTop) {
    // the seat: down onto it off the desk's front edge, over the edge as to the floor, and back up; and up onto it from the floor, from each side
    const mid = [(seatTop.x0 + seatTop.x1) / 2, (seatTop.y0 + seatTop.y1) / 2];
    for (let x = Math.round(mid[0] / 40) * 40 - 280; x <= mid[0] + 280; x += 40) JUMPS.push({ a: "seat", b: "desk", to: [x, DESK.y + DESK.d - 205], heading: 90, off: 270 });
    // (long: 300 px up, as the desk's are, so that he comes up over the cloth's edge from above, not through it)
    for (const h of [0, 90, 180, 270]) JUMPS.push({ a: "floor", b: "seat", to: mid, heading: h, long: true });
  }

  // ---- what he keeps out of, and what he walks over --------------------------------------------------------------
  let solids = null,
    lows = null;
  const find = (g, name) => {
    let r = null;
    g.traverse((o) => {
      if (!r && o.name === name) r = o;
    });
    return r;
  };
  const findAll = (g, name) => {
    const r = [];
    g.traverse((o) => o.name === name && r.push(o));
    return r;
  };
  function measureAll() {
    const all = [];
    const add = (name, group, picks, of, lax) => {
      if (!group || (picks && picks.some((p) => !p))) return;
      all.push({ b: solidBox(measure(group, picks)), name, of: of || undefined, lax: lax || undefined, e: null });
    };
    if (pc) {
      add("the computer", pc, [pc.children[0]], "top");
      add("the keyboard", pc, [pc.children[1]]);
    }
    add("CloudBank", objects.ledger);
    add("Nutreek", objects.agenda);
    add("About me", objects.camera);
    add("Planora", objects.jar);
    add("Buy me a coffee", objects.mug);
    add("ASF Plugins", objects.pager);
    add("Homelab Control", objects.rack);
    add("Archive", objects.bin);
    if (objects.chair) {
      // (the chair part by part, each with its own height: as one solid it would fill the room above the seat and below it, between its arms and under its
      // back, where he goes on the floor)
      // (the seat's own cloth and piping are what he stands on: of "seat")
      // (and what stands above the seat, its arms, back and headrest: solid to him sitting or standing there, but one he may leap past, his tail over the back
      // as he goes, the way his box is much bigger than he is: lax)
      const parts = objects.chair.children,
        up = parts.indexOf(parts.find((c) => c.name === "seat-piping")) + 1;
      parts.forEach((c, i) => add("the chair", objects.chair, [c], c.name === "seat" || c.name === "seat-piping" ? "seat" : undefined, i >= up ? "seat" : undefined));
    }
    // the desk itself, a slab under the mat, which is what is under him when he is under the desk (a jump from its top to the floor goes out over its edge,
    // not through it: `under`, ROOM.surfaces)
    {
      const r = rect(DESK.x, DESK.y, DESK.x + DESK.w, DESK.y + DESK.d);
      all.push({ b: { ...r, z0: -MAT - DESK.t, z1: -MAT, parts: [r] }, name: "the desk", of: "desk", e: null });
    }
    if (objects.nest) add("Willy's box", objects.nest, objects.nest.children.slice(0, 4));
    // his toys, where they lie now (they roll: measured again by `refresh`): solid to him, whatever their height, he goes round them
    for (const [n, o] of Object.entries(objects)) if (n.startsWith("toy-") && o.parent) all.push({ b: solidBox(measure(o)), name: "the " + (o.userData.name || n.slice(4)), e: null, toy: true });
    // the plant's pot, whole on the shelf, or its pieces where they lie (gl/pot.js): solid to him, whatever their height
    for (const [n, o] of Object.entries(objects)) if (n.startsWith("pot-") && !n.startsWith("pot-soil") && o.parent) all.push({ b: solidBox(measure(o)), name: "the plant", e: null, toy: true });
    // the desk's legs
    for (const [x, y] of [[30, 30], [DESK.w - 100, 30], [30, DESK.d - 100], [DESK.w - 100, DESK.d - 100]]) {
      const r = rect(DESK.x + x, DESK.y + y, DESK.x + x + 70, DESK.y + y + 70);
      all.push({ b: { ...r, z0: FLOOR, z1: -MAT - DESK.t, parts: [r] }, name: "a leg of the desk", e: null });
    }
    // the window's sill and the perch, the shelf, its brackets, the plant and the radio (not the perch's chains: thin, he brushes past them)
    const w = objects.window,
      sh = objects.shelf;
    if (w) {
      add("the sill", w, [find(w, "sill")]);
      add("the perch", w, [find(w, "perch-board")], "perch");
      add("the perch", w, [find(w, "fleece")], "perch");
    }
    if (sh) {
      add("the shelf", sh, [find(sh, "shelf-board")], "shelf");
      for (const br of findAll(sh, "bracket")) add("the shelf", sh, [br], "shelf");
      add("the radio", sh, [find(sh, "radio")]);
    }
    // (standing on the desk, not under it; the keyboard's feet are a hair into it)
    lows = all.filter((o) => !o.of && !o.toy && Math.abs(o.b.z0) < 3 && o.b.z1 <= LOW);
    solids = all.filter((o) => !lows.includes(o));
  }
  const solid = () => {
    if (!solids) measureAll();
    return solids;
  };
  const ground = (x, y, z) => {
    solid();
    return lows.reduce((h, o) => (z === 0 && x >= o.b.x0 && x <= o.b.x1 && y >= o.b.y0 && y <= o.b.y1 ? Math.max(h, o.b.z1) : h), z);
  };
  const hit = (shape, past) => solid().filter((o) => !(past && (past.includes(o.of) || past.includes(o.lax))) && overlap(shape, o.b));

  // ---- what hides him, on the screen: the outlines of the solid things in front of a box w ------------------------
  const depth = (b) => -(b.x0 + b.x1) / 2 + (b.y0 + b.y1) / 2 + (b.z0 + b.z1) / 2;
  const facesOf = (o) =>
    (o.faces ??= o.b.parts.flatMap((p) => {
      const { z0, z1 } = o.b,
        q = p.q;
      const n = q.length;
      const side = (i) => [[q[i][0], q[i][1], z0], [q[(i + 1) % n][0], q[(i + 1) % n][1], z0], [q[(i + 1) % n][0], q[(i + 1) % n][1], z1], [q[i][0], q[i][1], z1]];
      return [...Array(n).keys()].map(side).concat([q.map((c) => [c[0], c[1], z1])]);
    }));
  const before = (w) =>
    solid()
      .filter((o) => {
        const b = o.b;
        // (what he stands on hides nothing of him, but the computer's case, which he is on only at its top)
        if (o.of && !(SURFACES.some((s) => s.name === o.of && s.cover) && b.z1 > w.z0 + 1)) return false;
        const front = b.x1 <= w.x0 || b.y0 >= w.y1 || b.z0 >= w.z1,
          behind = b.x0 >= w.x1 || b.y1 <= w.y0 || b.z1 <= w.z0;
        return front && behind ? depth(b) > depth(w) : front;
      })
      .flatMap((o) => facesOf(o).map((f) => hull(f.map((c) => project(c[0], c[1], c[2])))));

  // ---- the props: boxes by kind, for what he does with the room's other things ------------------------------------
  function props() {
    const out = {};
    const put = (k, group, picks) => {
      if (!group) return;
      const b = solidBox(measure(group, picks));
      out[k] = { x0: b.x0, y0: b.y0, z0: b.z0, x1: b.x1, y1: b.y1, z1: b.z1, el: null };
    };
    put("ledger", objects.ledger);
    put("agenda", objects.agenda);
    put("camera", objects.camera);
    put("mug", objects.mug);
    put("jar", objects.jar);
    put("pager", objects.pager);
    put("envelope", objects.post);
    put("nav", objects.nav);
    // (the window's opening, on the back wall)
    out.window = { x0: WIN.along, x1: WIN.along + WIN.w, y0: BACK, y1: BACK + 2, z0: WIN.top - WIN.h, z1: WIN.top, el: null };
    if (objects.nest) {
      put("nest", objects.nest, objects.nest.children.slice(0, 4));
      // (what is inside its walls: the four walls' box less their thickness)
      out.nest.inside = { x0: out.nest.x0 + NEST.t, x1: out.nest.x1 - NEST.t, y0: out.nest.y0 + NEST.t, y1: out.nest.y1 - NEST.t, h: NEST.h };
    }
    return out;
  }

  const api = {
    gl: true,
    surfaces: SURFACES,
    jumps: JUMPS,
    ready: Promise.resolve(),
    landed: () => Promise.resolve(),
    // the room's light, as gl/light.js has it: the sources and how strong they are, who hears of them changing, whether the sun or the moon falls on a point
    // through the window, and what keeps the first load's dark
    holdLight: light.hold,
    onLights: light.onChange,
    lights: light.lights,
    moonlit: light.moonlit,
    glows: () => [],
    mouse: null,
    night: null,
    toScreen: (x, y, z) => project(x, y, z),
    before,
    ground,
    floor: FLOOR,
    desk: DESK,
    walls: { back: BACK, right: RIGHT },
    boxes: () => {
      solid();
      return solids.concat(lows).filter((o) => o.name !== "the chair").map((o) => ({ name: o.name, el: null, x0: o.b.x0, y0: o.b.y0, z0: o.b.z0, x1: o.b.x1, y1: o.b.y1, z1: o.b.z1 }));
    },
    // measured again, from where things lie now
    refresh: () => {
      solids = lows = null;
    },
    props,
    // what is low enough to walk over, each by name, how high and where on the desk
    lows: () => {
      solid();
      return lows.map((o) => ({ name: o.name, z: Math.round(o.b.z1), x0: o.b.x0, y0: o.b.y0, x1: o.b.x1, y1: o.b.y1, el: null }));
    },
    // whether a shape, in willy.js's form, goes into nothing solid, but what makes the surfaces named in past; or what it goes into
    clear: (shape, past) => !hit(shape, past).length,
    into: (shape, past) => hit(shape, past).map((o) => o.name),
  };
  return api;
}
