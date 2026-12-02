// The plant's pot on the shelf (issue #160, ticket 13, slice D): a body of the physics that stands asleep on the shelf until Willy butts it off (willy-gl.js, gl/play.js `tipPlant`). Where it
// lands on the desk it breaks in two pieces along a crack, the big one keeping the soil and the leaves, the other a piece of the pot, and the soil spills out of its mouth in clumps that
// roll and lie. The pieces are bodies of their own, and the room's boxes know them (gl/room-api.js `pot-`). Under reduced motion nothing pushes it, so it stays whole where it is.

import { THREE, mesh } from "./kit.js";

const SHELF_TOP = 170; // (the shelf's top, in the scene's px: where the pot stands)
const CRACK = [[-28, 0], [-20, -3], [-12, 2], [-4, -3.5], [4, 3], [12, -2], [20, 3], [28, 0]]; // ([y, x of the crack], from the pot's south face to its north)
const CLUMPS = 18;

// n points of the arc of radius r about (cx, cy), from angle a to angle b (radians)
const arc = (cx, cy, r, a, b, n = 6) => Array.from({ length: n + 1 }, (_, i) => [cx + r * Math.cos(a + ((b - a) * i) / n), cy + r * Math.sin(a + ((b - a) * i) / n)]);
const shape = (pts) => new THREE.Shape(pts.map((p) => new THREE.Vector2(p[0], p[1])));

// one half of the pot, along the crack: `s` -1 for the half at x < crack and +1 for the other. A wall 4 thick round a floor, and the soil that fills it, which shows at the crack: the pot is full of it, not solid
function half(s, glaze, soilMat) {
  const g = new THREE.Group(),
    h = Math.PI / 2;
  // (the outer face, from the crack at the south round to the crack at the north)
  const outer = [[0, -28], ...arc(s * 20, -20, 8, -h, s > 0 ? 0 : -2 * h), ...arc(s * 20, 20, 8, s > 0 ? 0 : 2 * h, h), [0, 28]];
  // (the inner face, 4 in, from the north to the south)
  const inner = [[0, 24], ...arc(s * 20, 20, 4, h, s > 0 ? 0 : 2 * h), ...arc(s * 20, -20, 4, s > 0 ? 0 : 2 * h, s > 0 ? -h : 3 * h), [0, -24]];
  const ext = (pts, depth, z, mat) => {
    const geo = new THREE.ExtrudeGeometry(shape(pts), { depth, bevelEnabled: false, curveSegments: 8 });
    geo.translate(0, 0, z);
    g.add(mesh(geo, mat));
  };
  ext([...outer, ...inner], 52, 0, glaze); // (the wall)
  ext(outer, 4, 0, glaze); // (the floor)
  ext([...inner, ...CRACK.filter(([y]) => Math.abs(y) <= 20).map(([y, x]) => [x, y])], 48, 4, soilMat); // (the soil, cut along the crack)
  // (the rim, 60 across and 4 thick, round the mouth: a C on this half, cut straight)
  const o = s * 30,
    i = s * 23,
    lip = [[0, -30]];
  lip.push(...arc(o - s * 9, -21, 9, -h, s > 0 ? 0 : -2 * h));
  lip.push(...arc(o - s * 9, 21, 9, s > 0 ? 0 : 2 * h, h));
  lip.push([0, 30], [0, 23]);
  lip.push(...arc(i - s * 6, 17, 6, h, s > 0 ? 0 : 2 * h));
  lip.push(...arc(i - s * 6, -17, 6, s > 0 ? 0 : 2 * h, s > 0 ? -h : 3 * h));
  lip.push([0, -23]);
  const rim = new THREE.ExtrudeGeometry(shape(lip), { depth: 2, bevelEnabled: true, bevelThickness: 1, bevelSize: 1, bevelSegments: 2, curveSegments: 8 });
  rim.translate(0, 0, 53);
  g.add(mesh(rim, glaze));
  return g;
}

export function pot({ phys, scene, objects, reduced, between = ([a, b]) => a + Math.random() * (b - a) }) {
  const shelf = objects.shelf;
  let plant = null;
  shelf?.traverse((o) => o.name === "plant" && (plant = o));
  if (!plant) return null;
  const glaze = plant.userData.glaze,
    soilMat = plant.userData.soilMat;
  scene.attach(plant); // (a body is drawn where it is: its object a child of the scene, the shelf's colliders without it, gl/physics.js `apart`)
  objects["pot-plant"] = plant;
  phys.add(plant, { name: "plant", size: [60, 60, 58], center: [0, 0, 29], density: 1.5, friction: 0.5, restitution: 0.12 });

  const state = { broken: false, left: false, listeners: {} };
  const emit = (k, d) => (state.listeners[k] || []).forEach((f) => f(d));
  const foliage = plant.children.find((c) => c.name === "foliage"),
    whole = plant.children.find((c) => c.name === "pot-whole");
  const leaves = () => foliage.children.filter((c) => c.name === "leaf" && c.visible);

  // ---- landing: it fell off the shelf, and the speed it had is gone in one step
  let prev = 0;
  const watch = () => {
    if (state.broken) return;
    const r = phys.body(plant);
    if (!r || r.b.isSleeping()) return (prev = 0);
    const t = r.b.translation(),
      v = r.b.linvel(),
      speed = Math.hypot(v.x, v.y, v.z) * phys.U;
    if (t.z * phys.U < SHELF_TOP - 20) state.left = true;
    if (state.left && prev - speed > 400) breakUp(r);
    prev = speed;
  };
  phys.onStep(watch);

  function breakUp(r) {
    state.broken = true;
    const t = r.b.translation(),
      rot = r.b.rotation(),
      v = r.b.linvel(),
      av = r.b.angvel(),
      U = phys.U;
    const at = plant.position.clone(),
      turn = plant.quaternion.clone();
    phys.drop(plant);
    plant.removeFromParent();
    delete objects["pot-plant"];
    const big = new THREE.Group(),
      small = new THREE.Group();
    big.add(half(-1, glaze, soilMat));
    small.add(half(1, glaze, soilMat));
    big.add(foliage); // (the leaves stay with the big one, its soil the pot's halves hold)
    foliage.position.set(0, 0, 0);
    foliage.children.find((c) => c.name === "soil").visible = false;
    for (const p of foliage.children.filter((c) => c.name === "pebble" && c.position.x > 0)) small.add(p); // (the pebbles on the other half's soil stay on it)
    for (const [name, g, cx] of [["pot-big", big, -14], ["pot-small", small, 14]]) {
      g.position.copy(at);
      g.quaternion.copy(turn);
      scene.add(g);
      g.updateMatrixWorld(true);
      objects[name] = g;
      phys.add(g, { name: "pot", size: [30, 60, 58], center: [cx, 0, 29], density: 1.5, friction: 0.5, restitution: 0.12 });
      const away = new THREE.Vector3(Math.sign(cx), 0, 0).applyQuaternion(turn).multiplyScalar(110);
      phys.push(g, [v.x * U + away.x, v.y * U + away.y, Math.max(v.z * U * -0.25, 120) + away.z], [av.x / (2 * Math.PI), av.y / (2 * Math.PI), av.z / (2 * Math.PI) + Math.sign(cx) * 0.4]);
    }
    // the soil, out of its mouth
    const up = new THREE.Vector3(0, 0, 1).applyQuaternion(turn),
      mouth = new THREE.Vector3(0, 0, 50).applyQuaternion(turn).add(at);
    const dirt = new THREE.MeshStandardMaterial({ color: "#4b3626", roughness: 1 });
    for (let k = 0; k < CLUMPS; k++) {
      const rad = 2.4 + Math.random() * 2.6,
        c = mesh(new THREE.IcosahedronGeometry(rad, 1), dirt);
      c.scale.set(1, 1, 0.7);
      // (out of the mouth, along the way it points, whichever way it lies, and above the desk)
      c.position.copy(mouth).addScaledVector(up, 6 + Math.random() * 12).add(new THREE.Vector3((Math.random() - 0.5) * 30, (Math.random() - 0.5) * 30, 0).applyQuaternion(turn));
      c.position.z = Math.max(c.position.z, 6);
      scene.add(c);
      objects["pot-soil-" + k] = c;
      phys.add(c, { shape: { ball: rad * 0.8 }, name: "soil", density: 1, friction: 0.9, restitution: 0.08 });
      const a = Math.random() * Math.PI * 2,
        sp = 90 + Math.random() * 260;
      phys.push(c, [v.x * U * 0.3 + Math.cos(a) * sp, v.y * U * 0.3 + Math.sin(a) * sp, 120 + Math.random() * 260]);
    }
    phys.run();
    emit("broken", { at: mouth });
  }

  return {
    state,
    plant,
    on: (k, f) => (state.listeners[k] ||= []).push(f),
    // whether it still stands on the shelf with a leaf on it to take
    standing: () => !state.broken && !!phys.body(plant) && !state.left && leaves().length > 0,
    leaves,
    // butted off the shelf: sent along it towards its north end hard enough for its middle to pass the edge, a little away from the wall; whether it was
    tip() {
      if (state.broken || state.left || reduced() || !phys.body(plant)) return false;
      return phys.push(plant, [-80, 900, 0], [0.3, 0, between([-0.4, 0.4])]);
    },
    // a leaf off it, one the size he carries, for his mouth; or null
    take() {
      const l = leaves().pop();
      if (!l) return null;
      l.visible = false;
      const c = l.clone();
      c.visible = true;
      c.scale.setScalar(0.4);
      c.userData.from = l;
      scene.add(c);
      return c;
    },
    // put back, the show cut short
    putBack(c) {
      if (c.userData.from) c.userData.from.visible = true;
      c.removeFromParent();
    },
    SHELF_TOP,
  };
}
