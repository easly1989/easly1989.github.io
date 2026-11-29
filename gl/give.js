// Soft things give under what lies on them: the fleece on the perch and the chair's seat take a dent under Willy as he sits, lies or sleeps there, which grows
// as he settles and goes as he gets up, and he sinks into it as far as it goes. A dent is a bump, taken from the top of the mesh (the vertices high on it, the
// more the higher), under the middle of the room his pose takes, as wide as that and as deep as the thing is soft; the mesh is as the scene made it, and the
// dent is worked out from a copy of its first shape, so that it comes out as it went in.
import { THREE } from "./kit.js";

// what he is doing that puts his weight on what he is on (and not getting up: sit-from, lie-from, wake)
const LYING = /^(sit|sit-idle|sit-paw-left|sit-paw-right|groom|chatter|lie|lie-idle|loaf|knead-lie|pet-sit|pet-lie|sleep|sleep-idle|curl|roll-over)$/;
const EASE = 0.28; // s: how long the dent takes to come (and go), nearly

// things: [{ surface, mesh, depth, from, to }]: the mesh, on that surface of the room (its z), how far it gives under him at most, and from what height of the
// mesh itself (its z, in its own frame) a point moves, to what height it moves all of the way
export function giver(things, size, toStage) {
  const soft = things.map((t) => {
    const p = t.mesh.geometry.attributes.position,
      base = Float32Array.from(p.array),
      weight = new Float32Array(p.count),
      baseNormals = Float32Array.from(t.mesh.geometry.attributes.normal.array),
      group = new Int32Array(p.count),
      seen = new Map();
    let groups = 0;
    for (let i = 0; i < p.count; i++) {
      const k = [0, 1, 2].map((a) => Math.round(base[i * 3 + a] * 50)).join();
      if (!seen.has(k)) seen.set(k, groups++);
      group[i] = seen.get(k);
      const u = Math.min(1, Math.max(0, (base[i * 3 + 2] - t.from) / (t.to - t.from)));
      weight[i] = u * u * (3 - 2 * u);
    }
    return { ...t, base, baseNormals, weight, group, groups, k: 0, at: null, shown: 0, key: "" };
  });
  const tmp = new THREE.Vector3();

  // the dent's footprint, in the room's px: its middle and its radii, along and across the way he faces
  const footprint = (p) => {
    const s = size[p.clip];
    if (!s) return null;
    const r = (p.h * Math.PI) / 180,
      ahead = [Math.cos(r), -Math.sin(r)],
      left = [-Math.sin(r), -Math.cos(r)],
      mx = (s.x0 + s.x1) / 2,
      my = (s.y0 + s.y1) / 2;
    return { cx: p.x + ahead[0] * mx + left[0] * my, cy: p.y + ahead[1] * mx + left[1] * my, ahead, left, rx: ((s.x1 - s.x0) / 2) * 0.85, ry: ((s.y1 - s.y0) / 2) * 0.85 };
  };

  function shape(s) {
    const p = s.mesh.geometry.attributes.position,
      n = s.mesh.geometry.attributes.normal,
      f = s.at;
    s.mesh.updateMatrixWorld(true);
    const m = s.mesh.matrixWorld;
    for (let i = 0; i < p.count; i++) {
      let dz = 0;
      if (f && s.k > 0.001 && s.weight[i] > 0) {
        tmp.set(s.base[i * 3], s.base[i * 3 + 1], s.base[i * 3 + 2]).applyMatrix4(m);
        const [sx, sy] = toStage(tmp.x, tmp.y),
          dx = sx - f.cx,
          dy = sy - f.cy,
          u = (dx * f.ahead[0] + dy * f.ahead[1]) / f.rx,
          v = (dx * f.left[0] + dy * f.left[1]) / f.ry,
          e = u * u + v * v;
        if (e < 1) dz = -s.depth * s.k * s.weight[i] * (1 - e) * (1 - e);
      }
      p.setXYZ(i, s.base[i * 3], s.base[i * 3 + 1], s.base[i * 3 + 2] + dz);
    }
    p.needsUpdate = true;
    if (s.k === 0) {
      // (back as it was: the normals as the mesh had them, not made again)
      n.array.set(s.baseNormals);
      n.needsUpdate = true;
      s.mesh.geometry.computeBoundingSphere();
      return;
    }
    // the normals made again, and averaged across the seams of the mesh, where its points lie in one place, as the mesh had them
    s.mesh.geometry.computeVertexNormals();
    const sum = new Float32Array(s.groups * 3);
    for (let i = 0; i < p.count; i++) for (let a = 0; a < 3; a++) sum[s.group[i] * 3 + a] += n.array[i * 3 + a];
    for (let g = 0; g < s.groups; g++) {
      const l = Math.hypot(sum[g * 3], sum[g * 3 + 1], sum[g * 3 + 2]) || 1;
      for (let a = 0; a < 3; a++) sum[g * 3 + a] /= l;
    }
    for (let i = 0; i < p.count; i++) for (let a = 0; a < 3; a++) n.array[i * 3 + a] = sum[s.group[i] * 3 + a];
    n.needsUpdate = true;
    s.mesh.geometry.computeBoundingSphere();
  }

  return {
    // one frame: where he is (p: x, y, z, h, clip) and how long it was, s; snap, no easing (he is there from the first frame). Whether any thing changed.
    update(p, dt, snap = false) {
      let changed = false;
      for (const s of soft) {
        const on = p && Math.abs(p.z - s.z()) < 0.5 && LYING.test(p.clip);
        const f = on ? footprint(p) : null;
        const want = f ? 1 : 0;
        if (f) s.at = f;
        const k = snap ? want : s.k + (want - s.k) * (1 - Math.exp(-dt / EASE));
        s.k = Math.abs(k - want) < 0.002 ? want : k;
        const key = s.k.toFixed(3) + (f ? [f.cx, f.cy, f.rx, f.ry, p.h / 5].map((v) => Math.round(v)).join() : "");
        if (key !== s.key && (s.k > 0 || s.shown !== 0)) {
          s.key = key;
          shape(s);
          s.shown = s.k;
          changed = true;
        }
      }
      return changed;
    },
    // how far down he is let by what he lies on at z (the whole dent: he lies in it)
    sink(x, y, z) {
      return soft.reduce((d, s) => (Math.abs(z - s.z()) < 0.5 ? Math.max(d, s.depth * s.k) : d), 0);
    },
  };
}
