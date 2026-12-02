// A fly, by day (issue #160, ticket 13, the fly): it comes in at the window and about the room and goes out again, while Willy follows it with his eyes and swats at it (willy-life.js `watchFly`).
// The CSS room's was a dot with wings drawn over it (willy-room.js `desk.fly`); here it is a small fly in the scene: a dark body with a head and two wings that beat, which turns the way it goes
// and casts its shadow on what is below it. Its path is the CSS room's: points [x, y, z] in the CSS room's px, given at times (s from its start), a Catmull-Rom curve through them with a flutter on it,
// but it is laid out before it flies so that it keeps off every solid thing of the room and inside its walls: it comes out from under the window's sill, a blind spot, and goes back there, and where the
// curve would go through something it goes round (it is pushed out of it, and the path smoothed).

import { THREE, mesh } from "./kit.js";

const X0 = 640,
  Y0 = 440;

// (made once, with the first fly: the materials are shared by every one that comes after)
let M = null;
const materials = () =>
  (M ||= {
    dark: new THREE.MeshStandardMaterial({ color: "#1d1b1a", roughness: 0.45, metalness: 0.2 }),
    eye: new THREE.MeshStandardMaterial({ color: "#7a2a22", roughness: 0.4 }),
    glass: new THREE.MeshStandardMaterial({ color: "#e8eef2", roughness: 0.2, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false }),
  });

function build() {
  const g = new THREE.Group();
  const { dark, eye: eyeMat, glass } = materials();
  const body = mesh(new THREE.SphereGeometry(1, 12, 8), dark);
  body.scale.set(5, 2.6, 2.4); // (nose along +x)
  g.add(body);
  const head = mesh(new THREE.SphereGeometry(1.9, 10, 8), dark);
  head.position.x = 5.6;
  g.add(head);
  for (const s of [-1, 1]) {
    const eye = mesh(new THREE.SphereGeometry(0.9, 8, 6), eyeMat);
    eye.position.set(6.4, s * 1.1, 0.5);
    g.add(eye);
  }
  const wings = [-1, 1].map((s) => {
    const pivot = new THREE.Group(); // (hinged on the body's back, beating about the body's own axis)
    pivot.position.set(1.2, s * 1.6, 2);
    const w = mesh(new THREE.CircleGeometry(1, 14), glass, { cast: false });
    w.scale.set(6.5, 2.6, 1);
    w.position.set(-2.5, s * 2.4, 0);
    w.userData.noAO = true; // (it is not a solid thing: the ambient occlusion leaves it out)
    pivot.add(w);
    pivot.userData.side = s;
    g.add(pivot);
    return pivot;
  });
  g.userData.wings = wings;
  return g;
}

const R = 8, // px it keeps from a solid thing
  DT = 0.025; // s between the samples of its path (at its fastest it goes less far than a board is thick)

// `room`: the room as Willy knows it (gl/room-api.js: `boxes()` of the solid things and `walls`), `extra`: boxes of what the room does not know (CSS px), `between` for chance
export function fly({ scene, redraw, reduced, room = () => null, extra = () => [], between = ([a, b]) => a + Math.random() * (b - a) }) {
  let on = null; // { obj, path, T, t, last, raf }
  // where the curve through the points is at time t, [x, y, z] in the CSS room's px (the flutter on it too)
  const place = (points, times, t) => {
    const T = times;
    t = Math.min(t, T[T.length - 1]);
    let i = 0;
    while (i < T.length - 2 && t > T[i + 1]) i++;
    const u = (t - T[i]) / (T[i + 1] - T[i]),
      at = (k) => points[Math.max(0, Math.min(points.length - 1, k))];
    const q = [0, 1, 2].map((d) => {
      const [a, b, c, e] = [at(i - 1)[d], at(i)[d], at(i + 1)[d], at(i + 2)[d]];
      return 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - e) * u * u + (3 * b - a - 3 * c + e) * u * u * u);
    });
    return [q[0] + Math.sin(t * 9) * 8, q[1] + Math.cos(t * 7) * 8, q[2] + Math.sin(t * 13) * 6];
  };
  // the path laid out: a sample every DT s, out of the solid things (each box of the room and a wall of its volume pushes a sample out by the way that is the shortest), smoothed, and the ends under the sill
  function route(points, times) {
    const R_ = room(),
      boxes = [...(R_ ? R_.boxes() : []), ...extra()],
      walls = R_ ? R_.walls : null;
    // (a blind spot to come out of and go back to: under the window's sill; and out from under it, in front of its edge, before it goes up: the curve starts and ends there, not at the window's glass)
    const sill = boxes.find((b) => b.name === "the sill");
    if (sill) {
      const w = sill.x1 - sill.x0,
        z = sill.z0 - 18,
        under = () => [(sill.x0 + sill.x1) / 2 + between([-0.3, 0.3]) * w, (sill.y0 + sill.y1) / 2, z],
        front = (u) => [u[0], sill.y1 + R + 16, z];
      const a = under(),
        c = under(),
        T0 = times[times.length - 1];
      points = [a, front(a), ...points.slice(1, -1), front(c), c];
      times = [0, 0.6, ...times.slice(1, -1), T0 - 0.6, T0];
    }
    const T = times[times.length - 1],
      n = Math.ceil(T / DT);
    // (a sample inside a solid thing, or past a wall, is moved out by the shortest way that leaves it in the open: along x, y or z, either side of any box it is in)
    const hits = (p) => boxes.filter((b) => p[0] > b.x0 - R && p[0] < b.x1 + R && p[1] > b.y0 - R && p[1] < b.y1 + R && p[2] > b.z0 - R && p[2] < b.z1 + R);
    const past = (p) => walls && (p[1] < walls.back + R + 2 || p[0] > walls.right - R - 2);
    const free = (q) => !hits(q).length && !past(q);
    const waysOf = (q) =>
      hits(q).flatMap((b) => [[0, b.x0 - R - q[0]], [0, b.x1 + R - q[0]], [1, b.y0 - R - q[1]], [1, b.y1 + R - q[1]], [2, b.z0 - R - q[2]], [2, b.z1 + R - q[2]]]);
    const out = (p, prev = null) => {
      if (walls) {
        p[1] = Math.max(p[1], walls.back + R + 2);
        p[0] = Math.min(p[0], walls.right - R - 2);
      }
      if (free(p)) return p;
      // (the way out is the nearest place in the open, by one move along an axis or by a few, round a corner; of those, the one nearest where the path was a moment before, so that it goes round a thing on the
      // side it came to it by, and does not jump across it)
      const dist = (q) => Math.hypot(q[0] - (prev || p)[0], q[1] - (prev || p)[1], q[2] - (prev || p)[2]);
      let level = [p.slice()];
      for (let depth = 0; depth < 4; depth++) {
        const found = [],
          next = [];
        for (const q of level)
          for (const [d, by] of waysOf(q)) {
            const r = q.slice();
            r[d] += by;
            (free(r) ? found : next).push(r);
          }
        if (found.length) {
          const best = found.reduce((m, r) => (dist(r) < dist(m) ? r : m));
          best.forEach((v, i) => (p[i] = v));
          return p;
        }
        level = next.sort((a, c) => dist(a) - dist(c)).slice(0, 20);
      }
      return p; // (shut in: left where it is)
    };
    // whether the straight way from a to b is in the open all along
    const clear = (a, b) => {
      const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]),
        m = Math.max(1, Math.ceil(len / 5));
      for (let i = 1; i < m; i++) if (!free([0, 1, 2].map((d) => a[d] + ((b[d] - a[d]) * i) / m))) return false;
      return true;
    };
    // the way round from a to b where the straight one is shut: A* on a grid of the room between them (cells of C px, 26 ways to go), the cells that are in the open, and the way straightened where it can be
    function detour(a, b) {
      const C = 16,
        pad = 240,
        lo = [0, 1, 2].map((d) => Math.min(a[d], b[d]) - pad),
        dim = [0, 1, 2].map((d) => Math.ceil((Math.max(a[d], b[d]) + pad - lo[d]) / C) + 1),
        key = (c) => (c[0] * dim[1] + c[1]) * dim[2] + c[2],
        pos = (c) => c.map((v, d) => lo[d] + v * C),
        cell = (p) => p.map((v, d) => Math.max(0, Math.min(dim[d] - 1, Math.round((v - lo[d]) / C)))),
        memo = new Map();
      const ok = (c) => {
        const k = key(c);
        if (!memo.has(k)) memo.set(k, free(pos(c)));
        return memo.get(k);
      };
      const s0 = cell(a),
        g0 = cell(b),
        h = (c) => Math.hypot(c[0] - g0[0], c[1] - g0[1], c[2] - g0[2]);
      const best = new Map([[key(s0), 0]]),
        from = new Map(),
        heap = [[h(s0), s0]];
      const push = (n) => {
        heap.push(n);
        let i = heap.length - 1;
        while (i > 0 && heap[(i - 1) >> 1][0] > heap[i][0]) [heap[(i - 1) >> 1], heap[i]] = [heap[i], heap[(i - 1) >> 1]], (i = (i - 1) >> 1);
      };
      const pop = () => {
        const top = heap[0],
          last = heap.pop();
        if (heap.length) {
          heap[0] = last;
          let i = 0;
          for (;;) {
            const l = 2 * i + 1,
              r = l + 1;
            let m = i;
            if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
            if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
            if (m === i) break;
            [heap[m], heap[i]] = [heap[i], heap[m]];
            i = m;
          }
        }
        return top;
      };
      let goal = null;
      for (let guard = 0; heap.length && guard < 60000; guard++) {
        const [, c] = pop();
        if (c[0] === g0[0] && c[1] === g0[1] && c[2] === g0[2]) {
          goal = c;
          break;
        }
        const cost = best.get(key(c));
        for (let dx = -1; dx <= 1; dx++)
          for (let dy = -1; dy <= 1; dy++)
            for (let dz = -1; dz <= 1; dz++) {
              if (!dx && !dy && !dz) continue;
              const n = [c[0] + dx, c[1] + dy, c[2] + dz];
              if (n.some((v, d) => v < 0 || v >= dim[d]) || (!ok(n) && !(n[0] === g0[0] && n[1] === g0[1] && n[2] === g0[2]))) continue; // (the goal's cell is where it is going, in the open as it is, whatever its middle is)
              const k = key(n),
                nc = cost + Math.hypot(dx, dy, dz);
              if (best.has(k) && best.get(k) <= nc) continue;
              best.set(k, nc);
              from.set(k, c);
              push([nc + h(n), n]);
            }
      }
      if (!goal) return null;
      const way = [];
      for (let c = goal; c; c = from.get(key(c))) way.unshift(c.length ? pos(c) : c);
      way[0] = a.slice();
      way[way.length - 1] = b.slice();
      // (straightened: from each point, the farthest that is in the open straight on)
      const out_ = [way[0]];
      for (let i = 0; i < way.length - 1; ) {
        let j = way.length - 1;
        while (j > i + 1 && !clear(way[i], way[j])) j--;
        out_.push(way[j]);
        i = j;
      }
      return out_.slice(1, -1);
    }
    // (the points it is to pass through are in the open first: one past a wall, or in a shelf, is brought into the room)
    points = points.map((p, i) => (i === 0 || i === points.length - 1 ? p : out(p.slice())));
    const pts = [];
    for (let k = 0; k <= n; k++) pts.push(out(place(points, times, Math.min(T, k * DT)), pts[k - 1]));
    pts[0] = place(points, times, 0);
    pts[n] = place(points, times, T);
    // (smoothed, and out of the solid things again)
    for (let pass = 0; pass < 2; pass++) for (let k = 1; k < n; k++) for (let d = 0; d < 3; d++) pts[k][d] = pts[k - 1][d] * 0.25 + pts[k][d] * 0.5 + pts[k + 1][d] * 0.25;
    for (let k = 1; k < n; k++) out(pts[k], pts[k - 1]);
    // (and where a stretch between two samples is shut, the way round it is put between them, in the time of the one: it is quick there)
    const path = [{ t: 0, p: pts[0] }];
    for (let k = 1; k <= n; k++) {
      const a = path[path.length - 1],
        t = Math.min(T, k * DT);
      if (!clear(a.p, pts[k])) {
        const via = detour(a.p, pts[k]) || [];
        via.forEach((v, i) => path.push({ t: a.t + ((t - a.t) * (i + 1)) / (via.length + 1), p: v }));
      }
      path.push({ t, p: pts[k] });
    }
    return path;
  }
  // where the laid-out path is at time t
  const sample = (path, t) => {
    let lo = 0,
      hi = path.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (path[mid].t <= t) lo = mid;
      else hi = mid;
    }
    const a = path[lo],
      b = path[Math.min(lo + 1, path.length - 1)],
      u = b.t > a.t ? Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t))) : 0;
    return [0, 1, 2].map((d) => a.p[d] * (1 - u) + b.p[d] * u);
  };
  const tmp = new THREE.Vector3(),
    to = new THREE.Vector3();
  function frame(now) {
    if (!on) return;
    // (on the show's clock: a frame counts for 0.05 s at most, as it does for him, so that the two stay together)
    on.t += Math.max(0, Math.min(0.05, (now - on.last) / 1000));
    on.last = now;
    if (on.t > on.T) return api.stop();
    const p = sample(on.path, on.t),
      q = sample(on.path, on.t + 0.05);
    on.obj.scale.setScalar(Math.max(0.05, Math.min(1, on.t / 0.6, (on.T - on.t) / 0.6))); // (it comes out of its blind spot small, and goes back as it was)
    on.obj.position.set(p[0] - X0, Y0 - p[1], p[2]);
    to.set(q[0] - X0, Y0 - q[1], q[2]);
    tmp.copy(to).sub(on.obj.position);
    if (on.t + 0.05 < on.T && tmp.lengthSq() > 1e-4) {
      // (nose along its way: turned about z to the heading, tipped up or down as it climbs or dives, a little banked)
      const yaw = Math.atan2(tmp.y, tmp.x),
        pitch = Math.atan2(tmp.z, Math.hypot(tmp.x, tmp.y));
      on.obj.rotation.set(Math.sin(on.t * 5) * 0.25, -pitch, yaw, "ZYX");
    }
    const beat = Math.sin(on.t * 150) * 0.9 + 0.5; // (a fly's wings beat 200 times a second: here a blur of it)
    for (const w of on.obj.userData.wings) w.rotation.x = w.userData.side * beat;
    redraw();
    on.raf = requestAnimationFrame(frame);
  }
  const api = {
    // points [[x, y, z]...] in the CSS room's px at times, s from its start
    start(points, times) {
      api.stop();
      if (reduced()) return;
      const obj = build(),
        path = route(points, times);
      obj.position.set(path[0].p[0] - X0, Y0 - path[0].p[1], path[0].p[2]);
      obj.scale.setScalar(0.05);
      scene.add(obj);
      on = { obj, path, T: times[times.length - 1], t: 0, last: performance.now(), raf: 0 };
      on.raf = requestAnimationFrame(frame);
    },
    // where it is now in the room (CSS px), or null when none flies
    at: () => (on ? sample(on.path, on.t) : null),
    stop() {
      if (!on) return;
      cancelAnimationFrame(on.raf);
      on.obj.removeFromParent();
      on.obj.traverse((o) => o.geometry && o.geometry.dispose());
      on = null;
      redraw();
    },
    // for checks: the path laid out for points and times (CSS px, a sample every DT s)
    plan: route,
    // for checks: whether it flies, and where it is in the scene
    state: () => (on ? { t: on.t, at: on.obj.position.toArray(), wings: on.obj.userData.wings.length } : null),
  };
  return api;
}
