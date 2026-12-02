// The office chair, the tie that hangs on it, and the wire wastebasket (issue #160, ticket 05), as the former CSS room had them in size and place,
// built as real things. Each has its origin at the middle of its foot on the floor (the floor is z = -560 in the room), x east, y
// north, z up; the room puts the chair down turned 300 degrees clockwise from above (the CSS room's `rotateZ(28deg)`, turned to show the seat).
// The chair is 340 by 320 on its casters and 1020 high with its headrest; the basket stands in a square 110 across, 200 high, its
// foot 46 across the middle and its rim 60.

import { THREE, mesh, tint, roundedBox, extrude, warp } from "./kit.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";

const std = (key, roughness = 0.6, extra) => tint(new THREE.MeshStandardMaterial({ roughness, ...extra }), key);
const at = (m, x, y, z = 0) => {
  m.position.set(x, y, z);
  return m;
};
// the CSS chair's own px (x east and y south, from its top left corner, the element 340 by 320) to the chair's frame
const cx = (x) => x - 170;
const cy = (y) => 160 - y;

// a weave of fine threads, drawn once as a bump map (and a colour map for the mesh of the chair's back); `step` px a thread
function weave(renderer, repeat, light, dark, step = 8) {
  const cv = document.createElement("canvas");
  cv.width = cv.height = 64;
  const g = cv.getContext("2d");
  g.fillStyle = dark;
  g.fillRect(0, 0, 64, 64);
  g.fillStyle = light;
  for (let y = 0; y < 64; y += step)
    for (let x = 0; x < 64; x += step) {
      if (((x + y) / step) % 2) g.fillRect(x + 0.5, y + 0.5, step - 1.5, step - 1.5);
      else {
        g.fillRect(x + 0.5, y + 0.5, step - 1.5, step / 2 - 1);
        g.fillRect(x + 0.5, y + step / 2 + 0.5, step - 1.5, step / 2 - 1);
      }
    }
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(...repeat);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return t;
}
// a closed outline of points, filled in so that no two are more than `step` apart
function densify(pts, step) {
  const out = [];
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % pts.length],
      n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / step));
    for (let k = 0; k < n; k++) out.push([p[0] + ((q[0] - p[0]) * k) / n, p[1] + ((q[1] - p[1]) * k) / n]);
  });
  return out;
}
// a rounded rectangle's outline as points (corner radius r), for a piping to follow
function outline(w, d, r, n = 10) {
  const pts = [];
  [[w / 2 - r, d / 2 - r, 0], [-(w / 2 - r), d / 2 - r, 90], [-(w / 2 - r), -(d / 2 - r), 180], [w / 2 - r, -(d / 2 - r), 270]].forEach(([x, y, a0]) => {
    for (let i = 0; i <= n; i++) {
      const a = ((a0 + (i / n) * 90) * Math.PI) / 180;
      pts.push([x + Math.cos(a) * r, y + Math.sin(a) * r]);
    }
  });
  return pts;
}

// a box, centred, its edges rounded by r, made of a fine grid (6 px) so that a warp can bend its faces: every point of a box of squares is pushed
// to the radius r from the inner box (RoundedBoxGeometry's flat faces are one quad each, which cannot bend)
function softBox(w, d, h, r, step = 6) {
  r = Math.min(r, w / 2, d / 2, h / 2) - 0.01;
  const g = new THREE.BoxGeometry(w, d, h, Math.ceil(w / step), Math.ceil(d / step), Math.ceil(h / step));
  const p = g.attributes.position,
    v = new THREE.Vector3(),
    c = new THREE.Vector3(),
    hx = w / 2 - r,
    hy = d / 2 - r,
    hz = h / 2 - r;
  const cl = (x, m) => Math.max(-m, Math.min(m, x));
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    c.set(cl(v.x, hx), cl(v.y, hy), cl(v.z, hz));
    v.sub(c).setLength(r).add(c);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  return warp(g, () => {}); // (its normals made, welded across the seams between faces)
}

export async function chair(renderer) {
  const group = new THREE.Group();
  const seatZ = 300; // from the floor (the CSS room's FLOOR + 300)
  const plastic = std("chairLeg", 0.55);
  // cloth, its weave about 4 px a thread on a face of the given size (uv runs 0 to 1 over a face of a box)
  const cloth = (rx, ry) => {
    const m = std("chair", 0.92);
    m.bumpMap = weave(renderer, [rx, ry], "#c4c4c4", "#6e6e6e");
    m.bumpScale = 0.8;
    return m;
  };
  const piping = std("chair", 0.75);
  const netting = std("chairMesh", 0.95);
  netting.map = weave(renderer, [1 / 32, 1 / 32], "#ffffff", "#8a8a8a", 8); // (the panel's uv is in px: a tile 32 px across, threads 4 px)
  netting.bumpMap = netting.map;
  netting.bumpScale = 1.5;
  netting.side = THREE.DoubleSide;
  const chrome = new THREE.MeshStandardMaterial({ color: "#b9c0c6", roughness: 0.18, metalness: 1 });
  const rubber = new THREE.MeshStandardMaterial({ color: "#23272a", roughness: 0.8 });
  const rbox = (w, d, h, seg, r) => softBox(w, d, h, r); // (centred)

  // the base: five tapering arms, each with a swivel caster of two wheels on its end, a hub, and the gas lift under its ribbed cover
  for (let a = 0; a < 5; a++) {
    const r = ((a * 72 + 18) * Math.PI) / 180,
      dx = Math.cos(r),
      dy = -Math.sin(r); // (the CSS angle runs clockwise from east, with y south)
    const arm = mesh(extrude([[0, -17], [150, -10], [176, -8], [182, 0], [176, 8], [150, 10], [0, 17]], 14, 3), plastic);
    arm.position.set(cx(170), cy(150), 30);
    arm.rotation.z = -r;
    group.add(arm);
    const cast = new THREE.Group();
    cast.position.set(cx(170) + dx * 172, cy(150) + dy * 172, 0);
    cast.rotation.z = -r;
    const post = mesh(new THREE.CylinderGeometry(5.5, 5.5, 18, 16), chrome);
    post.rotation.x = Math.PI / 2;
    post.position.z = 34;
    cast.add(post);
    for (const side of [-1, 1]) {
      const plate = mesh(roundedBox(22, 2.6, 22, 1, 2), rubber);
      plate.position.set(0, side * 9, 17);
      cast.add(plate);
      const wheel = mesh(new THREE.CylinderGeometry(13.5, 13.5, 6.5, 28), rubber);
      wheel.position.set(0, side * 4.4, 13.5);
      cast.add(wheel);
      const cap = mesh(new THREE.CylinderGeometry(6, 6, 7.4, 16), chrome);
      cap.position.set(0, side * 4.4, 13.5);
      cast.add(cap);
    }
    const axle = mesh(new THREE.CylinderGeometry(2.2, 2.2, 20, 10), chrome);
    axle.position.z = 13.5;
    cast.add(axle);
    group.add(cast);
  }
  const hub = mesh(new THREE.CylinderGeometry(24, 40, 22, 40), plastic);
  hub.rotation.x = Math.PI / 2;
  group.add(at(hub, cx(170), cy(150), 41));
  const cover = mesh(new THREE.CylinderGeometry(20, 24, 150, 32), plastic);
  cover.rotation.x = Math.PI / 2;
  group.add(at(cover, cx(170), cy(150), 127));
  for (let i = 0; i < 9; i++) group.add(at(mesh(new THREE.TorusGeometry(22.4 - i * 0.2, 2.2, 8, 32), plastic), cx(170), cy(150), 62 + i * 16));
  // (the gas lift ends in the seat: 198 to 278, not through the cloth, which he lies on, nor through it dented)
  const lift = mesh(new THREE.CylinderGeometry(14, 14, 80, 28), chrome);
  lift.rotation.x = Math.PI / 2;
  group.add(at(lift, cx(170), cy(150), 238));
  group.add(at(mesh(roundedBox(140, 120, 18, 8, 3), plastic), cx(170), cy(150), 252)); // (the seat's mechanism, and its lever)
  const lever = mesh(new THREE.CylinderGeometry(2.4, 2.4, 70, 10), chrome);
  lever.rotation.z = Math.PI / 2;
  group.add(at(lever, cx(170) + 90, cy(150) + 10, 258));

  // the seat: 320 by 290, 32 thick, its edges rounded, its top domed 5 px (so that its highest point is at 300, as the CSS room's flat one), a piping at its edge
  const seat = warp(rbox(320, 290, 32, 10, 28), (v) => {
    if (v.z > 4) v.z += 5 * Math.max(0, 1 - (v.x / 165) ** 2) * Math.max(0, 1 - (v.y / 150) ** 2);
  });
  seat.translate(0, 0, 16);
  const seatMesh = mesh(seat, cloth(10, 9));
  seatMesh.name = "seat";
  group.add(at(seatMesh, cx(170), cy(145), seatZ - 37));
  const ring = new THREE.CatmullRomCurve3(outline(308, 278, 12).map(([x, y]) => new THREE.Vector3(x, y, 0)), true, "centripetal");
  const pipingMesh = mesh(new THREE.TubeGeometry(ring, 240, 2, 8, true), piping, { cast: false });
  pipingMesh.name = "seat-piping";
  group.add(at(pipingMesh, cx(170), cy(145), seatZ - 8));

  // the armrests: a post and a padded rest each, the pad soft and rounded on top
  for (const x of [15, 315]) {
    group.add(at(mesh(roundedBox(22, 22, 150, 6, 3), plastic), cx(x), cy(131), seatZ));
    const pad = warp(rbox(42, 190, 24, 8, 11), (v) => {
      if (v.z > 4) v.z += 2.5 * Math.max(0, 1 - (v.x / 21) ** 2);
    });
    pad.translate(0, 0, 12);
    group.add(at(mesh(pad, std("chairLeg", 0.65)), cx(x), cy(135), seatZ + 146));
  }

  // the back: a curved panel of netting in a frame, its sides coming round the sitter, 300 wide and 420 to 520 high; a lumbar pad on it
  const arc = (x) => (x * x) / 370; // (how far the panel's sides come forward)
  const top = (x) => 520 - 60 * (x / 150) ** 2 * 1.8; // (its top edge, lower at the sides)
  group.add(at(mesh(roundedBox(44, 26, 110, 5, 3), plastic), cx(170), cy(288), seatZ - 20));
  const outlinePts = [[-150, 0], [150, 0]];
  for (let i = 0; i <= 24; i++) outlinePts.push([150 - (300 * i) / 24, top(150 - (300 * i) / 24)]);
  // the netting: a sheet on a grid, from the foot to the top edge at every x, bowed forward by arc(x); its uv in px
  const NX = 50,
    NZ = 40,
    pp = [],
    pu = [],
    pi = [];
  for (let j = 0; j <= NZ; j++)
    for (let i = 0; i <= NX; i++) {
      const x = -150 + (300 * i) / NX,
        z = (top(x) * j) / NZ;
      pp.push(x, arc(x) - 2, z);
      pu.push(x + 150, z);
    }
  for (let j = 0; j < NZ; j++)
    for (let i = 0; i < NX; i++) {
      const k = j * (NX + 1) + i;
      pi.push(k, k + 1, k + NX + 1, k + 1, k + NX + 2, k + NX + 1);
    }
  const panel = new THREE.BufferGeometry();
  panel.setAttribute("position", new THREE.Float32BufferAttribute(pp, 3));
  panel.setAttribute("uv", new THREE.Float32BufferAttribute(pu, 2));
  panel.setIndex(pi);
  panel.computeVertexNormals();
  const bx = cx(170),
    by = cy(298) - 2,
    BZ = seatZ + 70; // (its foot)
  group.add(at(mesh(panel, netting), bx, by + 2, BZ));
  const rail = densify(outlinePts, 14); // (the frame round it: a rod along its edge)
  const frame = new THREE.CatmullRomCurve3(rail.map(([x, z]) => new THREE.Vector3(x, arc(x) - 2, z)), true, "centripetal");
  group.add(at(mesh(new THREE.TubeGeometry(frame, rail.length * 3, 5, 10, true), plastic), bx, by + 2, BZ));
  const lumbar = warp(rbox(220, 20, 70, 8, 9), (v) => {
    v.y += arc(v.x) * 0.9 + (v.y > 0 ? 2 * Math.max(0, 1 - (v.x / 110) ** 2) : 0);
  });
  lumbar.translate(0, 0, 35);
  group.add(at(mesh(lumbar, cloth(7, 2.2)), bx, by + 10, seatZ + 150));
  // the headrest on its stem: padded, curved with the back, 88 thick (high) so that its dome reaches 1020
  group.add(at(mesh(roundedBox(20, 14, 40, 3, 2), chrome), cx(170), cy(299), seatZ + 70 + 520));
  const head = warp(rbox(210, 34, 88, 10, 15), (v) => {
    v.y += (v.x * v.x) / 900;
    if (v.z > 20) v.z += 2 * Math.max(0, 1 - (v.x / 105) ** 2);
  });
  head.translate(0, 0, 44);
  const headMesh = mesh(head, cloth(6.5, 2.7));
  headMesh.name = "head";
  group.add(at(headMesh, cx(170), cy(297), seatZ + 110 + 520));
  return { group, height: 1020 };
}

// The tie, a thing of its own (the way back to the professional home): thrown over the chair's near armrest, over the pad, as a tie is thrown over the arm of a
// chair that is sat on and left, which holds it: the narrow end down the inner side, over the pad, and the knot and the blade, 58 wide and 262 long counted from
// the pad, cut to a point, down the outer side. Its origin is the middle of the pad's top, x along the pad (east), y across it (north), the outer side to the south,
// z up; the room puts it on the chair at (-155, 25, 472.5) of the chair's frame, turned a quarter back of the chair's turn. It is silk: a ribbon of fine cloth
// that follows the pad and hangs from it, bowed across and rippled a little, repp stripes on the slant with a twill in them, and a sheen that moves
// with the light.
function silkTexture(renderer) {
  const cv = document.createElement("canvas");
  cv.width = cv.height = 128;
  const g = cv.getContext("2d");
  // (the repp: broad ribs on the slant, one a little lighter than the next, the colour of the tie being the material's)
  g.fillStyle = "#c9c9c9";
  g.fillRect(0, 0, 128, 128);
  g.fillStyle = "#f1f1f1";
  for (let k = -8; k < 16; k++) {
    g.beginPath();
    g.moveTo(k * 16, 0);
    g.lineTo(k * 16 + 8, 0);
    g.lineTo(k * 16 + 8 + 128, 128);
    g.lineTo(k * 16 + 128, 128);
    g.closePath();
    g.fill();
  }
  const map = new THREE.CanvasTexture(cv);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = renderer.capabilities.getMaxAnisotropy();
  // (the twill: fine diagonal threads, as a bump)
  const bv = document.createElement("canvas");
  bv.width = bv.height = 64;
  const b = bv.getContext("2d");
  b.fillStyle = "#808080";
  b.fillRect(0, 0, 64, 64);
  b.strokeStyle = "#bdbdbd";
  b.lineWidth = 1.2;
  for (let k = -64; k < 128; k += 4) {
    b.beginPath();
    b.moveTo(k, 0);
    b.lineTo(k + 64, 64);
    b.stroke();
  }
  const bump = new THREE.CanvasTexture(bv);
  bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
  bump.anisotropy = map.anisotropy;
  return { map, bump };
}

// a ribbon of cloth along a path in the y-z plane, `path` its points [y, z]; its half width half(p, t) at each; bowed across by bow, and rippled by ripple, the
// further down it hangs (the part against the pad lies flat on it)
function ribbon(path, half, { bow = 0, ripple = 0, nx = 12, ny = 160 }) {
  const curve = new THREE.CatmullRomCurve3(path.map(([y, z]) => new THREE.Vector3(0, y, z)), false, "catmullrom", 0.5),
    L = curve.getLength(),
    pos = [],
    uv = [],
    idx = [];
  for (let i = 0; i <= ny; i++) {
    const t = i / ny,
      p = curve.getPointAt(t),
      tg = curve.getTangentAt(t),
      free = Math.min(1, Math.max(0, (-p.z - 20) / 70)), // (how far from the pad: 0 against it)
      n = [tg.z, -tg.y]; // (the way out from the pad, down the outer side)
    const h = half(p, t);
    for (let j = 0; j <= nx; j++) {
      const u = (j / nx) * 2 - 1,
        d = free * (bow * (1 - u * u) + 1.5 * Math.exp(-(((p.z + 58) / 7) ** 2)) * (1 - u * u) + ripple * Math.sin((t * L) / 13 + u * 1.9) * (1 - 0.4 * u * u) + 0.5 * ripple * Math.sin((t * L) / 5.2 - u * 3.1));
      pos.push(u * h, p.y + n[0] * d, p.z + n[1] * d);
      uv.push(0.5 + (u * h) / 90, (t * L) / 90);
    }
  }
  for (let i = 0; i < ny; i++)
    for (let j = 0; j < nx; j++) {
      const a = i * (nx + 1) + j;
      idx.push(a, a + 1, a + nx + 1, a + 1, a + nx + 2, a + nx + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export async function tie(renderer) {
  const group = new THREE.Group();
  const { map, bump } = silkTexture(renderer);
  bump.repeat.set(5, 5);
  const silk = tint(new THREE.MeshPhysicalMaterial({ roughness: 0.34, sheen: 0.75, sheenRoughness: 0.25, sheenColor: new THREE.Color("#ff9ca8"), clearcoat: 0.3, clearcoatRoughness: 0.3, side: THREE.DoubleSide, map, bumpMap: bump, bumpScale: 0.5 }), "tie");
  // (the cloth's route: from the narrow end on the inner side, up it, over the pad's rounded top, and down the outer side to the point)
  const path = [[26.5, -86], [25.5, -48], [23.8, -16], [19.5, -3.2], [12, 1.5], [0, 2.3], [-12, 1.5], [-19.5, -3.2], [-24.8, -16], [-27, -52], [-28.4, -120], [-29.2, -200], [-29.4, -262]];
  const half = (p) => {
    if (p.y > 0 && p.z < -4) return 10 * Math.min(1, Math.max(0, (p.z + 86) / 12) ** 0.7); // (the narrow end, coming to a point)
    if (p.z > -52) return 10; // (the neck)
    const w = Math.min(1, (-p.z - 52) / 150);
    return -p.z > 214 ? 29 * Math.max(0, (262 - -p.z) / 48) ** 0.85 : 10 + 19 * (w * w * (3 - 2 * w)); // (the blade widening, and the point)
  };
  group.add(mesh(ribbon(path, half, { bow: 3.2, ripple: 0.7 }), silk));
  // the knot, a four-in-hand: a wedge of folded cloth, 38 high, narrow where the neck comes out of the pad's edge, fullest a third of the way down, drawn in
  // again to the neck below, a squarish section, thin at its ends so that the cloth runs into the neck above and the blade below; and on its face the wrap, two
  // creases on the slant, and a skew, as a knot leans
  const NU = 56,
    NT = 44,
    H = 38,
    smooth = (x) => x * x * (3 - 2 * x),
    pos = [],
    uv = [],
    idx = [];
  const width = (t) => (t < 0.3 ? 10.5 + 7.5 * smooth(t / 0.3) : 18 - 8.4 * ((t - 0.3) / 0.7) ** 1.15);
  const thick = (t) => 0.9 + 8.1 * Math.sin(Math.PI * t ** 0.78) ** 0.8;
  for (let k = 0; k <= NT; k++) {
    const t = k / NT,
      w = width(t),
      d = thick(t),
      z = -14 - t * H;
    for (let m = 0; m <= NU; m++) {
      const a = (m / NU) * Math.PI * 2,
        c = Math.cos(a),
        sn = Math.sin(a);
      let x = w * Math.sign(c) * Math.abs(c) ** 0.62,
        y = d * Math.sign(sn) * Math.abs(sn) ** 0.62;
      if (y < 0) {
        // (the face, outwards: the wrap, creases on the slant)
        const f = x / w + 1.1 * (t - 0.5);
        for (const at0 of [-0.32, 0.12]) y += 2.1 * Math.exp(-(((f - at0) / 0.085) ** 2)) * Math.min(1, d / 5);
      }
      x += 3.2 * (t - 0.4);
      pos.push(x, -27 + y, z);
      uv.push(0.5 + x / 90, -z / 90);
    }
  }
  for (let k = 0; k < NT; k++)
    for (let m = 0; m < NU; m++) {
      const a = k * (NU + 1) + m;
      idx.push(a, a + 1, a + NU + 1, a + 1, a + NU + 2, a + NU + 1);
    }
  const knotGeo = new THREE.BufferGeometry();
  knotGeo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  knotGeo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  knotGeo.setIndex(idx);
  knotGeo.computeVertexNormals();
  const knotMesh = mesh(knotGeo, silk);
  knotMesh.name = "knot"; // (the tie's click undoes it: gl/moves.js)
  group.add(knotMesh);
  return { group, height: 2 };
}

// the wastebasket: a black wire-mesh basket, its rim and foot rolled solid, the mesh seen through to the sheets in it
function wireTexture(renderer) {
  const cv = document.createElement("canvas");
  cv.width = 64;
  cv.height = 112;
  const g = cv.getContext("2d");
  g.clearRect(0, 0, 64, 112);
  g.strokeStyle = "#fff";
  g.lineWidth = 5;
  g.lineCap = "square";
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(64, 112);
  g.moveTo(64, 0);
  g.lineTo(0, 112);
  g.stroke();
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  t.generateMipmaps = false; // (a thin wire averaged over a mip level falls under the cut-off and thins out)
  t.minFilter = THREE.LinearFilter;
  return t;
}
// a sheet of paper crumpled into a ball: a sphere pushed in and out by a few folds, seeded so that it is the same each time
function crumple(radius, seed) {
  const g = mergeVertices(new THREE.IcosahedronGeometry(radius, 4).deleteAttribute("normal").deleteAttribute("uv"));
  const p = g.attributes.position;
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const folds = Array.from({ length: 7 }, () => new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize());
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const u = v.clone().normalize();
    let k = 0;
    for (const f of folds) k += Math.abs(Math.sin(u.dot(f) * 6.2)) * 0.12 + Math.max(0, u.dot(f) - 0.82) * -0.5;
    v.copy(u).multiplyScalar(radius * (0.86 + k * 0.5));
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}
export async function bin(renderer) {
  const group = new THREE.Group();
  const R0 = 46,
    R1 = 60,
    H = 200;
  const wire = tint(new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0.4, alphaMap: null, side: THREE.DoubleSide, transparent: false, alphaTest: 0.5 }), "binWire");
  const map = wireTexture(renderer);
  map.repeat.set((2 * Math.PI * 53) / 11, H / 19.5);
  wire.alphaMap = map;
  const shell = new THREE.LatheGeometry([new THREE.Vector2(R0, 0), new THREE.Vector2(R1, H)], 64);
  shell.rotateX(Math.PI / 2);
  group.add(mesh(shell, wire, { cast: true }));
  // the rim and the foot, rolled solid
  const rolled = tint(new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0.5 }), "binWire");
  const rim = mesh(new THREE.TorusGeometry(R1, 3.4, 12, 64), rolled);
  group.add(at(rim, 0, 0, H));
  const foot = mesh(new THREE.TorusGeometry(R0 + 0.6, 3, 12, 64), rolled);
  group.add(at(foot, 0, 0, 3));
  const floor = mesh(new THREE.CircleGeometry(R0 - 2, 48), std("binIn", 0.9));
  group.add(at(floor, 0, 0, 1.2));
  // the sheets in it: five balls, at the CSS room's places (x east, y south from the middle; z the foot of each)
  const paperMat = std("binPaper", 0.9);
  [[-14, 6, 2, 46, 11], [18, -10, 2, 40, 23], [-4, -22, 30, 42, 37], [10, 14, 36, 38, 41], [-16, -6, 64, 36, 53]].forEach(([x, y, z, s, seed]) => {
    const sheet = mesh(crumple((s / 2) * 0.82, seed), paperMat);
    sheet.name = "paper"; // (the bin's click makes them bounce: gl/moves.js)
    group.add(at(sheet, x, -y, z + s / 2));
  });
  return { group, height: H };
}
