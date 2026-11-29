// node checks/willy-paths.test.mjs: Willy's ways round a made-up room, with no page. He is a
// box 120 x 40; a wall stands across the desk with a gap at its back; a perch is up behind.
import assert from "node:assert/strict";
import { planner, arc, airOf, AIR } from "../willy-paths.js";

const desk = { name: "desk", z: 0, x0: 0, y0: 0, x1: 1000, y1: 600 };
const perch = { name: "perch", z: 300, x0: 300, y0: -200, x1: 700, y1: -40 };
const WALL = { x0: 450, x1: 550, y0: 110, y1: 600, z1: 200 };
const BODY = { x0: -60, x1: 60, y0: -20, y1: 20, h: 80 };

function corners(x, y, h) {
  const r = (h * Math.PI) / 180,
    f = [Math.cos(r), -Math.sin(r)],
    l = [-Math.sin(r), -Math.cos(r)];
  return [[BODY.x0, BODY.y0], [BODY.x1, BODY.y0], [BODY.x1, BODY.y1], [BODY.x0, BODY.y1]].map(([a, b]) => [x + f[0] * a + l[0] * b, y + f[1] * a + l[1] * b]);
}
// separating axes, for the body against the wall's box
function hitsWall(q, z) {
  if (z >= WALL.z1 || z + BODY.h <= 0) return false;
  const W = [[WALL.x0, WALL.y0], [WALL.x1, WALL.y0], [WALL.x1, WALL.y1], [WALL.x0, WALL.y1]];
  return ![q, W].some((P) =>
    P.some((u, i) => {
      const v = P[(i + 1) % 4],
        n = [v[1] - u[1], u[0] - v[0]];
      const span = (S) => S.map((p) => p[0] * n[0] + p[1] * n[1]);
      const a = span(q),
        b = span(W);
      return Math.max(...a) <= Math.min(...b) || Math.max(...b) <= Math.min(...a);
    }),
  );
}
const fits = (x, y, z, h, clip, { on: s } = {}) => {
  const q = corners(x, y, h);
  if (s && !q.every(([a, b]) => a >= s.x0 && a <= s.x1 && b >= s.y0 && b <= s.y1)) return false;
  return !hitsWall(q, z);
};
const jumps = [{ a: "desk", b: "perch", to: [550, -120], heading: 180 }];
const P = planner({ surfaces: [desk, perch], jumps, fits });

// every point of a walk, every few px, fits where it is, facing as the room walks him: from
// one point's heading to the next's
function walked(s, pts) {
  for (let i = 1; i < pts.length; i++) {
    const [a, b] = [pts[i - 1], pts[i]];
    const d = ((((b[2] - a[2] + 180) % 360) + 360) % 360) - 180;
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 3), Math.abs(d));
    for (let k = 0; k <= n; k++) assert.ok(fits(a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n, s.z, a[2] + (d * k) / n, "walk", { on: s }), "walks into something at " + a + " to " + b);
  }
}

// how long a walk takes to find, in ms, on a planner of its own (nothing remembered), and the
// longest the work held the thread at a time: the tick below runs whenever it is let (not on a
// timer, which on Windows waits 15 ms whatever it is asked)
async function timed(f) {
  let last = performance.now(),
    held = 0,
    on = true;
  (function tick() {
    const t = performance.now();
    held = Math.max(held, t - last);
    last = t;
    if (on) setImmediate(tick);
  })();
  const t = performance.now();
  const out = await f(planner({ surfaces: [desk, perch], jumps, fits }));
  on = false;
  return { out, ms: performance.now() - t, held: Math.max(held, performance.now() - last) };
}

// round the wall, through the gap behind it, soon, and never holding the thread long
const across = await timed((P) => P.walk("desk", [100, 400, 0], [900, 400]));
const w = across.out;
assert.ok(w, "finds a way round the wall");
walked(desk, w);
assert.ok(w.some((p) => p[0] > 400 && p[0] < 600 && p[1] < 110), "goes through the gap");
assert.deepEqual(w[w.length - 1].slice(0, 2), [900, 400]);
assert.ok(across.ms < 80, "finds the way across in " + Math.round(across.ms) + " ms");
assert.ok(across.held < 12, "holds the thread for " + Math.round(across.held) + " ms at a time");

// nowhere he can stand: no way, found out at once
const wall = await timed((P) => P.walk("desk", [100, 400, 0], [500, 400]));
assert.equal(wall.out, null);
assert.ok(wall.ms < 10, "gives up on a spot in the wall in " + Math.round(wall.ms) + " ms");

// no room to walk off: his tail is in the wall, though a step away from it is clear
assert.ok(!fits(395, 300, 0, 180, "walk", { on: desk }) && fits(355, 300, 0, 180, "walk", { on: desk }));
assert.equal(await P.walk("desk", [395, 300, 180], [100, 300]), null);

// facing a given way at the end
const f = await P.walk("desk", [100, 400, 0], [200, 400, 90]);
assert.equal(f[f.length - 1][2], 90);
walked(desk, f);

// round the wall and back, from many places, every walk taken as the room takes it
let seed = 5;
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
for (let n = 0; n < 12; n++) {
  const a = P.spot("desk", "walk", rand),
    b = P.spot("desk", "walk", rand);
  const p = await P.walk("desk", a, b);
  if (p) walked(desk, p);
}

// up onto the perch: a walk to the take-off, the jump, a walk on the perch
const r = await P.route({ surface: "desk", x: 100, y: 400, heading: 0 }, { surface: "perch", x: 400, y: -120, heading: 180 });
assert.deepEqual(r.map((l) => Object.keys(l)[0]), ["walk", "jump", "walk"]);
walked(desk, r[0].walk);
walked(perch, r[2].walk);
assert.equal(r[1].jump.h1, 180);
assert.ok(r[1].jump.from[1] > -40, "takes off from the desk, in front of the perch");
assert.ok(arc(r[1].jump, 0.8)[2] > 300, "the arc comes over the perch's edge from above");
// and down again
assert.ok(await P.route({ surface: "perch", x: 400, y: -120, heading: 180 }, { surface: "desk", x: 100, y: 400, heading: 0 }));

// a spot on the perch fits
const sp = P.spot("perch", "sleep", Math.random, [0, 180]);
assert.ok(sp && fits(sp[0], sp[1], 300, sp[2], "sleep", { on: perch }));

// shut in: a desk cut in two by a wall right across has no way over
const shut = planner({ surfaces: [{ ...desk }], jumps: [], fits: (x, y, z, h, c, o) => fits(x, y, z, h, c, o) && Math.abs(x - 500) > 60 + 20 });
assert.equal(await shut.walk("desk", [100, 400, 0], [900, 400]), null);

// a floor far below the desk, off its front edge: he lands on the desk facing in (90) and leaps off facing out (270); and a stool between, a step down, so that
// there are two ways to the floor, and from the floor to the perch there are two jumps over the desk
const floor = { name: "floor", z: -600, x0: -200, y0: 500, x1: 1200, y1: 1200 };
const stool = { name: "stool", z: -250, x0: 700, y0: 650, x1: 950, y1: 850 };
const deskTall = { ...desk, under: true };
const down = planner({
  surfaces: [deskTall, perch, floor, stool],
  jumps: [
    { a: "desk", b: "perch", to: [550, -120], heading: 180 },
    { a: "floor", b: "desk", to: [300, 395], heading: 90, off: 270 },
    { a: "stool", b: "desk", to: [800, 395], heading: 90, off: 270 },
    { a: "floor", b: "stool", to: [825, 750], heading: 0 },
  ],
  fits: (x, y, z, h, clip, o) => fits(x, y, z, h, clip, o),
});
const out = down.hops("desk", "floor");
assert.ok(out.length, "a way down off the front edge");
assert.equal(Math.round(out[0].h0), 270, "he leaps off facing out");
assert.equal(out[0].from[1] < 600 && out[0].to[1] > 600, true, "and lands past the edge");
// (feet over the desk are never under it, along the long arc)
for (const j of out) for (let q = 0.05; q < 0.96; q += 0.05) {
  const a = arc(j, q);
  assert.ok(!(a[0] > desk.x0 && a[0] < desk.x1 && a[1] > desk.y0 && a[1] < desk.y1 && a[2] < desk.z - 2), "the long arc stays above the desk until it is clear of it: " + a);
}
// up the other way, and the arc comes over the edge from above
const up = down.hops("floor", "desk");
assert.ok(up.length);
assert.ok(arc(up[0], 0.95)[2] > up[0].to[2] + 5, "lands from above");
assert.ok(airOf(up[0]) > AIR, "and a long jump takes longer in the air");
// from the floor to the perch: up to the desk, directly or by the stool, and up again
const far = await down.route({ surface: "floor", x: 300, y: 900, heading: 90 }, { surface: "perch", x: 400, y: -120, heading: 180 });
assert.ok(far, "a way from the floor to the perch");
const jumpsOf = far.filter((l) => l.jump).map((l) => l.jump.a + ">" + l.jump.b);
assert.ok(jumpsOf.length >= 2 && jumpsOf[0].startsWith("floor>") && jumpsOf.at(-1) === "desk>perch", "over two surfaces or three: " + jumpsOf);
// and from the desk to the stool and the floor beyond it: another way down, the long way round
const longer = await down.route({ surface: "desk", x: 700, y: 300, heading: 270 }, { surface: "floor", x: 100, y: 900, heading: 270 });
assert.ok(longer && longer.some((l) => l.jump));
// (rand picks among the ways: some pick goes by the stool, and some goes straight down)
const via = new Set();
for (let r = 0; r < 1; r += 0.1) for (const l of (await down.route({ surface: "desk", x: 700, y: 300, heading: 270 }, { surface: "floor", x: 100, y: 900, heading: 270 }, () => r)) || []) if (l.jump) via.add(l.jump.a + ">" + l.jump.b);
assert.ok(via.has("desk>stool") && via.has("stool>floor") && via.has("desk>floor"), "by the stool and straight down: " + [...via]);
// a jump that does not name how he leaps off is not of the long kind, whatever its height (the perch, 300 over the desk): the arc and the time in the air are what they were
const perchHop = down.hops("desk", "perch")[0];
assert.ok(perchHop && !perchHop.long && airOf(perchHop) === AIR, "a jump over the desk to the perch is as it was");

// a short surface, a seat: 200 by 61, where he fits facing along it but not across, and could not turn on the spot between (his box would sweep out of it).
// Asked for the room of his rest, not of his gait; free to pivot where he stands; and a goal a cell off the grid's straight steps is reached
const asked = new Set();
const seatFits = (x, y, z, h, clip, o) => {
  if (o && o.on && o.on.name === "seat") asked.add(clip);
  return fits(x, y, z, h, clip, o);
};
const seat = { name: "seat", z: -260, x0: 100, y0: 700, x1: 300, y1: 761 };
const there = [200, 730];
const bare = planner({ surfaces: [seat], jumps: [], fits: seatFits });
assert.equal(await bare.walk("seat", [...there, 0], [...there, 180]), null, "a seat that is not short has no room to turn on");
const shortSeat = { ...seat, short: true };
const sh = planner({ surfaces: [shortSeat], jumps: [], fits: seatFits });
asked.clear();
const pivot = await sh.walk("seat", [...there, 0], [...there, 180]);
assert.ok(pivot, "on a short seat he pivots where he stands");
assert.ok(asked.has("sit-idle") && !asked.has("walk") && !asked.has("turn"), "asked the room of his rest: " + [...asked]);
// (and a goal off the grid's even cells, 20 px along, is reached to within a cell, and taken straight)
const along = await sh.walk("seat", [...there, 0], [there[0] + 20, there[1], 0]);
assert.ok(along && Math.hypot(along.at(-1)[0] - (there[0] + 20), along.at(-1)[1] - there[1]) < 1, "a goal a cell off is reached");
// (and the heading he ends facing at a pivot is one he fits in: a seat where only heading 0 fits has no way to face 90 where he stands)
const facing = planner({ surfaces: [shortSeat], jumps: [], fits: (x, y, z, h, c, o) => seatFits(x, y, z, h, c, o) && Math.round(h) % 180 === 0 });
assert.equal(await facing.walk("seat", [...there, 0], [...there, 90]), null, "no pivot to a heading he does not fit in");

console.log("willy-paths: ok");
