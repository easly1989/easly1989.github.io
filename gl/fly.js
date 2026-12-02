// A fly, by day (issue #160, ticket 13, the fly): it comes in at the window and about the room and goes out again, while Willy follows it with his eyes and swats at it (willy-life.js `watchFly`).
// The CSS room's was a dot with wings drawn over it (willy-room.js `desk.fly`); here it is a small fly in the scene: a dark body with a head and two wings that beat, which turns the way it goes
// and casts its shadow on what is below it. Its path is the CSS room's: points [x, y, z] in the CSS room's px, given at times (s from its start), a Catmull-Rom curve through them with a flutter on it.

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

export function fly({ scene, redraw, reduced }) {
  let on = null; // { obj, points, times, t, last, raf }
  // where it is at time t, [x, y, z] in the CSS room's px (the flutter on it too)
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
  const tmp = new THREE.Vector3(),
    to = new THREE.Vector3();
  function frame(now) {
    if (!on) return;
    // (on the show's clock: a frame counts for 0.05 s at most, as it does for him, so that the two stay together)
    on.t += Math.max(0, Math.min(0.05, (now - on.last) / 1000));
    on.last = now;
    if (on.t > on.times[on.times.length - 1]) return api.stop();
    const p = place(on.points, on.times, on.t),
      q = place(on.points, on.times, on.t + 0.05);
    on.obj.position.set(p[0] - X0, Y0 - p[1], p[2]);
    to.set(q[0] - X0, Y0 - q[1], q[2]);
    tmp.copy(to).sub(on.obj.position);
    if (on.t + 0.05 < on.times[on.times.length - 1] && tmp.lengthSq() > 1e-4) {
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
      const obj = build();
      obj.position.set(points[0][0] - X0, Y0 - points[0][1], points[0][2]);
      scene.add(obj);
      on = { obj, points, times, t: 0, last: performance.now(), raf: 0 };
      on.raf = requestAnimationFrame(frame);
    },
    // where it is now in the room (CSS px), or null when none flies
    at: () => (on ? place(on.points, on.times, on.t) : null),
    stop() {
      if (!on) return;
      cancelAnimationFrame(on.raf);
      on.obj.removeFromParent();
      on.obj.traverse((o) => o.geometry && o.geometry.dispose());
      on = null;
      redraw();
    },
    // for checks: whether it flies, and where it is in the scene
    state: () => (on ? { t: on.t, at: on.obj.position.toArray(), wings: on.obj.userData.wings.length } : null),
  };
  return api;
}
