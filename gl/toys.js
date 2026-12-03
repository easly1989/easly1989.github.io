// Willy's toys in the scene (issue #160, ticket 13, slice B), as the former CSS room had them: the yarn, the crinkle ball, the catnip mouse, the treat bag and,
// now and then, the paper bag. Two to four of them lie on the desk on each visit (all of them with `?toys`, those named with `?toys=yarn,bag`), put where they go into nothing like the
// odds and ends (room-gl.js), each a body of the physics (gl/physics.js): a ball rolls, the mouse is a capsule, the bags are boxes that tip. Pressed (a click, Enter; the link layer has a
// button on each) a toy shows what it does: the yarn is sent off at random and pays out a real thread (gl/rope.js) as far as it goes, of a length of its own each time, and a second press
// sends it on, or winds it back when there is no thread left; the crinkle ball hops and crinkles; the mouse spins; the treat bag tips over and spills up to three treats, which fall and
// roll as they will; the paper bag rustles. What the toy meets it meets for real: a book, the mug, the desk's edge. Under reduced motion nothing moves: the yarn is shown out on its thread,
// the treats lie round the bag. Said on a live line, and told to whoever listens ("toytouch": Willy, slice C).

import { THREE, mesh, roundedBox, paint } from "./kit.js";
import { search as gateSearch } from "./gate.js";
import { rope } from "./rope.js";

const std = (color, roughness = 0.7, extra) => new THREE.MeshStandardMaterial({ color, roughness, ...extra });
const LONG = 2600; // ms an effect lasts
const MAX_TREATS = 3;
const REACH = 250; // px the yarn is meant to have room to roll
const DESK = { x0: -1160, x1: 650, y0: -550, y1: 550 };

// what each is: its name, what it does, how it moves (physics.add), and its size
export const KINDS = {
  yarn: { name: "yarn", line: "The yarn rolls out on its thread.", shape: { ball: 26 }, center: [0, 0, 26], friction: 0.6, restitution: 0.3, density: 0.5 },
  ball: { name: "crinkle ball", line: "The crinkle ball crinkles.", shape: { ball: 21 }, center: [0, 0, 21], friction: 0.5, restitution: 0.35, density: 0.3 },
  mouse: { name: "catnip mouse", line: "The catnip mouse spins round.", shape: { capsule: [16.4, 17.6] }, center: [0, 0, 17.6], friction: 0.7, restitution: 0.1, density: 0.8 },
  bag: { name: "treat bag", line: "The treat bag tips over and spills some treats.", friction: 0.6, restitution: 0.1, density: 0.6 },
  paper: { name: "paper bag", line: "The paper bag rustles.", friction: 0.7, restitution: 0.05, density: 0.3 },
};

// the toys of this visit: two to four, the paper bag now and then (all with ?toys, those named with ?toys=yarn,bag)
export function chosen(search = gateSearch()) {
  if (/[?&]review\b/.test(search)) return [];
  let text = "";
  try {
    text = decodeURIComponent(search);
  } catch (e) {} // (a stray % in the address)
  const ask = text.match(/[?&]toys(?:=([a-z,]*))?(?:&|$)/);
  if (ask) {
    const listed = ask[1] ? ask[1].split(",").filter((k, i, all) => KINDS[k] && all.indexOf(k) === i) : null;
    return listed || Object.keys(KINDS);
  }
  const pool = Object.keys(KINDS).filter((k) => k !== "paper");
  if (Math.random() < 0.2) pool.push("paper");
  return pool.sort(() => Math.random() - 0.5).slice(0, 2 + Math.floor(Math.random() * 3));
}

// ---- drawn: each on z = 0, its origin the middle of its plan, as the CSS room's sizes have them
export async function build(kind, renderer) {
  const group = new THREE.Group();
  if (kind === "yarn") {
    // (wound in bands of two reds, tilted ring by ring, so that it is seen to turn as it rolls)
    const tex = await paint(
      renderer,
      128,
      64,
      (g) => {
        for (let j = 0; j < 8; j++) {
          g.fillStyle = j % 2 ? "#e2574a" : "#b8402f";
          g.fillRect(0, j * 8, 128, 8);
          g.strokeStyle = j % 2 ? "#ee8a7a" : "#8f2a1f";
          g.lineWidth = 1.2;
          for (let x = -64; x < 192; x += 6) {
            g.beginPath();
            g.moveTo(x + (j % 2 ? 0 : 8), j * 8);
            g.lineTo(x + (j % 2 ? 8 : 0), j * 8 + 8);
            g.stroke();
          }
        }
      },
      { k: 4, repeat: true },
    );
    const pivot = new THREE.Group();
    pivot.position.z = 26;
    pivot.add(mesh(new THREE.SphereGeometry(26, 36, 24), std("#ffffff", 0.95, { map: tex })));
    group.add(pivot);
    group.userData.pivot = pivot;
  } else if (kind === "ball") {
    const g = new THREE.IcosahedronGeometry(21, 2);
    const p = g.attributes.position,
      t = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      t.fromBufferAttribute(p, i).normalize();
      // (crumpled: a smooth wobble of the radius by direction, so that the faces meet without cracks)
      const k = 0.88 + 0.12 * (0.5 + 0.5 * Math.sin(t.x * 9 + 1.3) * Math.sin(t.y * 7 + 0.4) * Math.sin(t.z * 8 + 2.1)) + 0.04 * Math.sin(t.x * 17 + t.y * 13);
      p.setXYZ(i, t.x * 21 * k, t.y * 21 * k, t.z * 21 * k);
    }
    g.computeVertexNormals();
    const pivot = new THREE.Group();
    pivot.position.z = 21;
    pivot.add(mesh(g, std("#e9edf2", 0.4, { metalness: 0.4, flatShading: true })));
    group.add(pivot);
    group.userData.pivot = pivot;
  } else if (kind === "mouse") {
    // (its head to the south, the reader's side: ears, eyes and a pink nose; a tail lying behind it)
    const fur = std("#b9b2cc", 0.95),
      pink = std("#f0b3ab", 0.9);
    const body = mesh(new THREE.SphereGeometry(22, 28, 18), fur);
    body.scale.set(0.95, 1.55, 0.8);
    body.position.z = 17.6;
    group.add(body);
    for (const s of [-1, 1]) {
      const ear = mesh(new THREE.SphereGeometry(8.5, 16, 12), pink);
      ear.scale.set(1, 0.45, 1);
      ear.position.set(s * 15, -26, 21);
      const eye = mesh(new THREE.SphereGeometry(2.6, 10, 8), std("#1b1b1b", 0.3));
      eye.position.set(s * 7, -31, 21);
      group.add(ear, eye);
    }
    const nose = mesh(new THREE.SphereGeometry(4, 12, 8), std("#e0707d", 0.5));
    nose.position.set(0, -38, 10);
    group.add(nose);
    const tail = new THREE.CatmullRomCurve3([[0, 30, 1.6], [11, 40, 1.6], [-3, 48, 1.6], [8, 54, 1.6]].map((a) => new THREE.Vector3(...a)));
    group.add(mesh(new THREE.TubeGeometry(tail, 20, 1.5, 6), std("#6e6785", 0.9)));
  } else if (kind === "bag") {
    group.add(mesh(roundedBox(40, 28, 50, 3), std("#e8c15a", 0.6)));
    const fold = mesh(roundedBox(34, 22, 8, 1.5), std("#b98f2e", 0.7));
    fold.position.z = 50;
    group.add(fold);
    const fish = await paint(renderer, 40, 50, (g) => {
      g.fillStyle = "rgba(255,255,255,.94)";
      g.beginPath();
      g.moveTo(8, 25);
      g.quadraticCurveTo(20, 14, 30, 25);
      g.quadraticCurveTo(20, 36, 8, 25);
      g.moveTo(30, 25);
      g.lineTo(37, 19);
      g.lineTo(37, 31);
      g.fill();
      g.fillStyle = "#1b1b1b";
      g.beginPath();
      g.arc(13, 23.5, 1.6, 0, 7);
      g.fill();
    });
    const label = mesh(new THREE.PlaneGeometry(40, 50), new THREE.MeshStandardMaterial({ map: fish, transparent: true, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -1 }), { cast: false });
    label.geometry.rotateX(Math.PI / 2);
    label.position.set(0, -14.05, 25);
    group.add(label);
  } else if (kind === "paper") {
    // (lying on its side, its mouth to the west)
    group.add(mesh(roundedBox(68, 36, 34, 3), std("#d2a572", 0.95)));
    const ring = mesh(new THREE.CircleGeometry(15, 28), std("#b98a52", 0.95), { cast: false });
    const hole = mesh(new THREE.CircleGeometry(12, 28), std("#3b2a18", 1), { cast: false });
    for (const [m, z] of [[ring, 0], [hole, 0.05]]) {
      m.geometry.rotateY(-Math.PI / 2);
      m.position.set(-34.05 - z, 0, 17);
      group.add(m);
    }
  }
  group.userData.name = KINDS[kind].name; // (what the room's boxes call it: gl/room-api.js)
  return { group, height: { yarn: 52, ball: 42, mouse: 36, bag: 58, paper: 34 }[kind] };
}

// a treat: a little fish, 26 by 12 and 5 high (the geometry and the paint are shared by all of them)
let fish = null;
export function treat() {
  const group = new THREE.Group();
  fish ||= {
    m: std("#e09a55", 0.6),
    body: new THREE.SphereGeometry(8, 14, 10),
    tail: new THREE.ExtrudeGeometry(new THREE.Shape([[5, 0], [12, -6], [12, 6]].map((p) => new THREE.Vector2(...p))), { depth: 2.2, bevelEnabled: false }),
  };
  const body = mesh(fish.body, fish.m);
  body.scale.set(1.15, 0.7, 0.32);
  body.position.set(-3, 0, 2.6);
  const tail = mesh(fish.tail, fish.m);
  tail.position.z = 1.5;
  group.add(body, tail);
  group.userData.treat = true;
  return group;
}

// ---- what they do
export function toys({ phys, objects, scene, invalidate }) {
  const spots = Object.entries(objects)
    .filter(([n]) => n.startsWith("toy-"))
    .map(([n, o]) => ({ kind: n.slice(4), object: o, busy: false, rope: null, still: null }));
  for (const s of spots) {
    const k = KINDS[s.kind];
    phys.add(s.object, { name: s.kind, shape: k.shape, center: k.center, friction: k.friction, restitution: k.restitution, density: k.density });
  }
  const treats = [];
  // the live line
  const voice = document.createElement("div");
  voice.setAttribute("aria-live", "polite");
  voice.style.cssText = "position:fixed;top:0;left:0;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap";
  document.body.append(voice);
  const say = (text) => {
    voice.textContent = "";
    setTimeout(() => (voice.textContent = text), 60);
  };
  const rand = (a, b) => a + Math.random() * (b - a);
  const sign = () => (Math.random() < 0.5 ? -1 : 1);
  const where = (o) => phys.where(o);
  // for a time, each frame: f(0..1)
  const tween = (ms, f) => {
    const t0 = performance.now();
    const step = (now) => {
      const u = Math.min(1, (now - t0) / ms);
      f(u);
      invalidate();
      if (u < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };

  // ---- the yarn
  // a way it can roll, from where it lies: twelve at random, one that ends on the desk (any if none does)
  function way(p) {
    const ways = [...Array(12).keys()].map((i) => (i + Math.random()) * (Math.PI / 6));
    const ok = ways.filter((a) => {
      const x = p.x + Math.cos(a) * REACH,
        y = p.y + Math.sin(a) * REACH;
      return x > DESK.x0 && x < DESK.x1 && y > DESK.y0 && y < DESK.y1;
    });
    const list = ok.length ? ok : ways;
    return list[Math.floor(Math.random() * list.length)];
  }
  function send(s, angle) {
    const p = where(s.object),
      a = angle ?? way(p),
      R = s.rope ? 26 * Math.cbrt(1 - 0.55 * (s.rope.beads / s.rope.budget)) : 26,
      speed = rand(380, 720);
    const v = [Math.cos(a) * speed, Math.sin(a) * speed, 0];
    phys.push(s.object, v, [-v[1] / R / (2 * Math.PI), v[0] / R / (2 * Math.PI), 0]);
  }
  function yarn(s, opts) {
    if (phys.reduced()) return layOut(s);
    if (s.still) return layOut(s); // (laid out when motion was reduced: put back first)
    if (s.rope && (s.rope.state === "done" || s.rope.dead)) (s.rope.dispose(), (s.rope = null));
    if (s.rope && s.rope.left === 0 && s.rope.state === "out") return s.rope.wind(), "The yarn winds back."; // (no thread left to pay out: it winds back)
    if (!s.rope) {
      const p = where(s.object);
      s.rope = rope(phys, { scene, ball: s.object, from: [p.x, p.y], budget: 18 + Math.floor(Math.random() * 35), onShrink: (k) => s.object.userData.pivot.scale.setScalar(k) });
    }
    s.rope.out();
    send(s, opts.angle);
    return true;
  }
  // (reduced motion: the yarn lies out on its thread, still, and goes back the next time)
  function layOut(s) {
    const pivot = s.object.userData.pivot;
    if (s.still) {
      s.object.userData.pivot.scale.setScalar(1);
      phys.place(s.object, s.still.from);
      s.still.line.removeFromParent();
      s.still.line.geometry.dispose();
      s.still = null;
      return true;
    }
    const p = where(s.object);
    // (a place 120 to 220 px away where it goes into nothing: a few tries, any if none does)
    let a, len, end;
    for (let tries = 0; tries < 20; tries++) {
      a = way(p);
      len = rand(120, 220);
      end = [p.x + Math.cos(a) * len, p.y + Math.sin(a) * len];
      if (phys.touching([end[0], end[1], p.z], 30).filter((n) => n !== "room").length === 0) break;
    }
    if (phys.touching([end[0], end[1], p.z], 30).filter((n) => n !== "room").length) return false; // (no place for it)
    const side = [-Math.sin(a), Math.cos(a)];
    const pts = [...Array(7).keys()].map((i) => {
      const u = i / 6,
        w = Math.sin(u * Math.PI * 2) * 16 * (1 - u);
      return new THREE.Vector3(p.x + (end[0] - p.x) * u + side[0] * w, p.y + (end[1] - p.y) * u + side[1] * w, 1.6);
    });
    const line = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 1.6, 5), std("#e2574a", 0.9));
    scene.add(line);
    s.still = { line, from: [p.x, p.y, p.z - 26] };
    pivot.scale.setScalar(0.8);
    phys.place(s.object, [end[0], end[1], p.z - 26]);
    return true;
  }

  // ---- the others
  function crinkle(s) {
    if (phys.reduced()) return false; // (nothing to show that does not move)
    phys.push(s.object, [rand(-90, 90), rand(-90, 90), rand(620, 820)], [rand(-0.6, 0.6), rand(-0.6, 0.6), 0]); // (a hop of 15 to 25 px: gravity here is 13000 px/s²)
    // (it is squeezed and let go: the faces give and come back)
    const pivot = s.object.userData.pivot;
    tween(420, (u) => {
      const k = u < 0.25 ? u / 0.25 : 1 - (u - 0.25) / 0.75;
      const wobble = Math.sin(u * 22) * (1 - u) * 0.05;
      pivot.scale.set(1 + 0.14 * k + wobble, 1 + 0.14 * k - wobble, 1 - 0.28 * k);
    });
    return true;
  }
  function spin(s) {
    if (phys.reduced()) return false;
    const a = rand(0, Math.PI * 2);
    phys.push(s.object, [Math.cos(a) * 90, Math.sin(a) * 90, 0], [0, 0, sign() * rand(1.4, 2.2)]);
    return true;
  }
  function rustle(s) {
    if (phys.reduced()) return false;
    for (let i = 0; i < 6; i++) setTimeout(() => phys.push(s.object, [rand(-160, 160), rand(-160, 160), 280], [rand(-0.3, 0.3), rand(-0.3, 0.3), rand(-0.4, 0.4)]), i * 90);
    return true;
  }
  function tip(s) {
    if (phys.reduced()) return spill(s, 0), true;
    // (turned about its lower edge on the side it falls to: at w rad/s its middle, 29 up and 14 in from that edge, goes at w x 29 sideways and w x 14 up)
    // (to the side that is free, if one is: a bag against the mug does not tip into it)
    const p = where(s.object),
      free = (k) => phys.touching([p.x, p.y + k * 45, p.z], 16).length === 0;
    let d = sign();
    if (!free(d) && free(-d)) d = -d;
    const w = rand(9, 12);
    phys.push(s.object, [0, d * w * 29, w * 14], [(-d * w) / (2 * Math.PI), 0, 0]);
    setTimeout(() => spill(s, d), 380);
    return true;
  }
  // up to three treats round the bag: thrown out of its mouth as it tips (reduced motion: lying where they fall)
  function spill(s, d) {
    const p = where(s.object);
    if (!p) return; // (the bag was taken out of the room)
    for (let i = treats.length; i--; ) if (!treats[i].parent) treats.splice(i, 1); // (those that rolled off the desk are gone, and do not count)
    const n = Math.min(MAX_TREATS - treats.length, 2 + Math.floor(Math.random() * 2));
    for (let i = 0; i < n; i++) {
      const t = treat();
      t.rotation.z = rand(0, Math.PI * 2);
      if (phys.reduced()) {
        // (a bare place on the desk, 50 to 110 px away, where nothing is)
        let at = null;
        for (let tries = 0; tries < 25 && !at; tries++) {
          const a = rand(0, Math.PI * 2),
            r = rand(50, 110),
            q = [p.x + Math.cos(a) * r, p.y + Math.sin(a) * r, 0];
          q[2] = Math.abs(q[0]) < 680 && Math.abs(q[1]) < 480 ? 0 : -4; // (the mat's top, or the bare desk's, 4 lower)
          if (q[0] > DESK.x0 && q[0] < DESK.x1 && q[1] > DESK.y0 && q[1] < DESK.y1 && phys.touching([q[0], q[1], q[2] + 12], 10).length === 0) at = q;
        }
        if (!at) continue;
        t.position.set(...at);
        scene.add(t);
        phys.add(t, { name: "treat" });
      } else {
        t.position.set(p.x + rand(-6, 6), p.y + d * rand(10, 20), p.z + 30 + rand(0, 20));
        scene.add(t);
        phys.add(t, { name: "treat" });
        phys.push(t, [rand(-150, 150), d * rand(150, 350), rand(350, 650)], [rand(-1, 1), rand(-1, 1), rand(-1, 1)]);
      }
      treats.push(t);
    }
    invalidate();
  }

  const DO = { yarn, ball: crinkle, mouse: spin, bag: tip, paper: rustle };
  // press the toy of that kind: what it does, said, and told to whoever listens; false while it is still at it
  // (`said` is what the toy did, true or the line for it; a toy that shows nothing under reduced motion says and tells nothing; `opts.angle`, the yarn's way, for checks)
  function touch(kind, by = "reader", opts = {}) {
    const s = spots.find((x) => x.kind === kind);
    if (!s || s.busy || !s.object.parent) return false; // (one taken out of the room, off the frame, is not there to press)
    s.busy = true;
    let said = false;
    try {
      said = DO[kind](s, opts);
    } catch (e) {
      console.warn("[toys]", kind, e);
    }
    setTimeout(() => (s.busy = false), said ? LONG : 0);
    if (!said) return false;
    if (by === "reader") say(typeof said === "string" ? said : KINDS[kind].line);
    window.dispatchEvent(new CustomEvent("toytouch", { detail: { spot: s.object, kind, by } }));
    phys.run();
    return true;
  }

  return {
    // each toy: its kind, name, object, where it lies, and its thread
    list: () =>
      spots.map((s) => {
        const e = { kind: s.kind, name: KINDS[s.kind].name, object: s.object, rope: s.rope, laid: s.still, ...where(s.object) };
        Object.defineProperty(e, "spot", { value: s }); // (his busy flag: not enumerable, so that a check that reads the list from the page does not carry the whole toy out)
        return e;
      }),
    touch,
    // the treats on the desk, each where it lies
    treats: () => treats.filter((t) => t.parent).map((t) => ({ object: t, ...where(t) })),
    eat(t) {
      const i = treats.indexOf(t.object || t);
      if (i >= 0) {
        const [o] = treats.splice(i, 1);
        phys.drop(o);
        o.removeFromParent();
        invalidate();
      }
    },
    // put the yarn back where it was wound: no thread, the ball whole (for the debug buttons)
    rewind() {
      for (const s of spots) {
        s.rope?.dispose();
        s.rope = null;
        if (s.still) layOut(s);
        s.object.userData.pivot?.scale.setScalar(1);
      }
    },
  };
}
