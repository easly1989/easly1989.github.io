// Where Willy can go in the room, and how he gets there. He walks a surface round whatever
// stands on it, on a grid of steps and turns, and goes from one surface to another by one of
// the jumps the room names. What is solid is asked of fits(), so this needs no page and is
// checked on its own (checks/willy-paths.test.mjs).
//
// In room px. A surface is { name, z, x0, y0, x1, y1 }. A jump { a, b, to, heading } goes from
// surface a up to the spot to on surface b, landing facing heading; and back down the other
// way. fits(x, y, z, heading, clip, { on, at, past }) says whether he can be there in that
// clip: clear of everything solid (but what makes the surfaces named in past), wholly on the
// surface on when one is given, at the moment at (0 to 1) of the clip or at all of them. A
// heading is in degrees, 0 along the room's x, 90 towards the back wall (room -y).

const STEP = 20; // the grid
const DIRS = 16; // the headings he walks at on it
const ARC = 360 / DIRS;
const TURN_COST = 8; // a turn of one ARC on the spot costs as much as this much ground
const BEND_COST = 3; // and turning it as he steps, as a cat mostly turns, this much
const LIMIT = 10000; // states looked at before giving up on a walk (a walk on the desk takes 50 to 2000)
const PATIENCE = 1000; // and before being led round things (no walk on the desk takes 700)
const GREED = 2; // how much more the way left counts than the way come: a good way, found soon
const SLICE = 8; // ms of searching in a frame, before letting the page paint it
// the grid points next to one, and every one a step of his reaches (two along, two along and
// one across, one and one): each step joins two of them, so where these cannot get, he cannot
const AROUND = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1], [2, 0], [-2, 0], [0, 2], [0, -2], [2, 1], [2, -1], [-2, 1], [-2, -1], [1, 2], [1, -2], [-1, 2], [-1, -2]];
export const AIR = 0.42; // seconds in the air
const LIFT = 40; // how far the arc rises over the higher end, at most

const rad = (d) => (d * Math.PI) / 180;
const ahead = (h) => [Math.cos(rad(h)), -Math.sin(rad(h))];
const toward = (a, b) => (Math.atan2(-(b[1] - a[1]), b[0] - a[0]) * 180) / Math.PI;
const norm = (d) => ((((d + 180) % 360) + 360) % 360) - 180;

// How long a jump takes in the air: the same, over steps and ledges; longer for a long fall or climb, as there is further to go
export const airOf = (j) => (j.long ? AIR * (1 + Math.max(0, Math.abs(j.to[2] - j.from[2]) - 300) / 700) : AIR);
const FAR = 200; // a jump of the long kind (j.long) over this much in height, as off a desk to the floor, is shaped differently (below)

// the point of a jump at f (0 to 1) of the way: x, y, z and heading. A curve through a point
// above the higher end: going up he rises first and comes over the edge from above; going
// down he leaps out and falls. Over a long way, he stays above the higher end until he is half
// way over, as off a desk's edge he must be to clear it, and falls from there (up, the same
// curve the other way round).
export function arc(j, f) {
  const up = j.to[2] > j.from[2];
  if (j.long && Math.abs(j.to[2] - j.from[2]) > FAR) {
    const u = up ? 1 - f : f,
      [hi, lo] = up ? [j.to, j.from] : [j.from, j.to],
      a = 3 * (1 - u) * (1 - u) * u,
      b = 3 * (1 - u) * u * u,
      k = a * 0.35 + b * 0.7 + u * u * u;
    return [hi[0] + (lo[0] - hi[0]) * k, hi[1] + (lo[1] - hi[1]) * k, hi[2] + 100 * (a + b) + (lo[2] - hi[2]) * u * u * u, j.h0 + norm(j.h1 - j.h0) * f];
  }
  const kk = up ? 0.2 : 0.5;
  const c = [j.from[0] + (j.to[0] - j.from[0]) * kk, j.from[1] + (j.to[1] - j.from[1]) * kk, Math.max(j.from[2], j.to[2]) + LIFT * (up ? 2 : 1)];
  const b = (i) => (1 - f) * (1 - f) * j.from[i] + 2 * f * (1 - f) * c[i] + f * f * j.to[i];
  return [b(0), b(1), b(2), j.h0 + norm(j.h1 - j.h0) * f];
}

// On a short surface, a chair's seat, that has room for him sitting, lying or curled up but not standing, stepping or getting down and up: each of those is asked
// the room the cat takes at rest, his tail hanging over its edge as a cat's does
const SHORT = { walk: "sit-idle", idle: "sit-idle", turn: "sit-idle", "jump-up": "sit-idle", "jump-land": "sit-idle", sit: "sit-idle", "sit-from": "sit-idle", lie: "loaf", "lie-from": "loaf", sleep: "sleep-idle", wake: "sleep-idle" };
export const shortOf = (s, clip) => (s.short && SHORT[clip]) || clip;

export function planner({ surfaces, jumps, fits }) {
  const named = Object.fromEntries(surfaces.map((s) => [s.name, s]));
  // what fits() said, by surface and clip, at each whole px and degree (a number for a key: a
  // string, built on every ask, cost more than most of what fits() does)
  const memo = {};
  const fit = (s, x, y, h, clip) => {
    clip = shortOf(s, clip);
    const m = ((memo[s.name] ??= {})[clip] ??= new Map());
    const k = ((Math.round(x) + 8192) * 16384 + Math.round(y) + 8192) * 360 + ((Math.round(h) % 360) + 360) % 360;
    let r = m.get(k);
    if (r === undefined) m.set(k, (r = fits(x, y, s.z, h, clip, { on: s })));
    return r;
  };

  // whether a straight line can be walked, looking along it, or with his heading going from h0
  // to h1 as he goes, as the room walks him through a step that bends: every 10 px, and every 2
  // degrees as he turns, when his nose and tail sweep much further than his feet go
  function line(s, a, b, h0 = toward(a, b), h1 = h0) {
    const d = norm(h1 - h0),
      n = Math.ceil(Math.max(Math.hypot(b[0] - a[0], b[1] - a[1]) / (STEP / 2), Math.abs(d) / 2));
    // from the far end, where a step that fails mostly does
    for (let i = n; i >= 0; i--) if (!fit(s, a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n, h0 + (d * i) / n, "walk")) return false;
    return true;
  }
  // whether he can turn on the spot from one heading to another, the short way round, in the
  // room a turn takes ("turn" to fits: his paws step out as he goes round)
  function turn(s, p, h0, h1) {
    // (on a short surface, a seat, he pivots about where he stands, and is asked the room of his rest where he stands or ends, not of the turn: the walk's own checks)
    if (s.short) return true;
    const d = norm(h1 - h0),
      n = Math.ceil(Math.abs(d) / 5);
    for (let i = 0; i <= n; i++) if (!fit(s, p[0], p[1], h0 + (d * i) / n, "turn")) return false;
    return true;
  }

  // a walk on s from [x, y, heading] to [x, y] (facing heading, if one is given): the points
  // he passes, each with the way he faces there; a point repeated with another heading is a
  // turn on the spot. null if there is no way. A promise: the search lets the page draw its
  // frames as it goes.
  async function walk(s, from, to) {
    const dir = (h) => ((Math.round(h / ARC) % DIRS) + DIRS) % DIRS;
    const d0 = dir(from[2]);
    // the grid starts where he is: on a narrow surface, a grid of its own could leave him no
    // line to walk along
    const gi = Math.round((to[0] - from[0]) / STEP),
      gj = Math.round((to[1] - from[1]) / STEP);
    const gd = to[2] == null ? null : dir(to[2]);
    const at = (i, j) => [from[0] + i * STEP, from[1] + j * STEP];
    const cell = (i, j) => (i + 1024) * 2048 + j + 1024;
    const key = (i, j, d) => cell(i, j) * DIRS + d;
    // whether he can stand at a point of the grid facing some way; where he is, he is,
    // whatever he is doing there
    const stood = new Map();
    const stands = (i, j) => {
      const k = cell(i, j);
      let ok = stood.get(k);
      if (ok === undefined) {
        const p = at(i, j);
        ok = i === 0 && j === 0;
        for (let d = 0; d < DIRS && !ok; d++) ok = fit(s, p[0], p[1], d * ARC, "walk");
        stood.set(k, ok);
      }
      return ok;
    };
    // unless he is there already: no room to walk off from where he is, or nowhere to stand at
    // the end, so no way there
    const end = at(gi, gj);
    if ((gi || gj) && !fit(s, from[0], from[1], from[2], "walk")) return null;
    // (a goal where he stands, on a short surface, where a turn is not looked at: the heading he ends facing is
    if (s.short && !(gi || gj) && gd != null && gd !== d0 && !fit(s, from[0], from[1], gd * ARC, "walk")) return null;
    if (!stands(gi, gj) || (gd != null && (gi || gj) && !fit(s, end[0], end[1], gd * ARC, "walk"))) return null;

    // How far the end is from a point of the grid, round whatever is in the way: a search back
    // from the end, over the points he can stand on facing some way, taken only as far as it is
    // asked. Infinity where it cannot get to. When the search below is long, it is in a pocket,
    // or there is no way at all, and this leads it out, or says so; on an open desk it costs
    // more than it saves, so until then the search heads for the end as the crow flies.
    const far = new Map([[cell(gi, gj), 0]]),
      settled = new Set(),
      ring = [{ i: gi, j: gj, f: 0 }];
    // now and then, out of the way of the page's frame
    let since = performance.now();
    async function breathe() {
      if (performance.now() - since < SLICE) return;
      await pause();
      since = performance.now();
    }
    async function away(i, j) {
      const k = cell(i, j);
      while (!settled.has(k) && ring.length) {
        await breathe();
        const c = pop(ring),
          ck = cell(c.i, c.j);
        if (settled.has(ck)) continue;
        settled.add(ck);
        for (const [di, dj] of AROUND) {
          const ni = c.i + di,
            nj = c.j + dj,
            nk = cell(ni, nj),
            f = c.f + STEP * Math.hypot(di, dj);
          if (settled.has(nk) || far.get(nk) <= f || !stands(ni, nj)) continue;
          far.set(nk, f);
          push(ring, { i: ni, j: nj, f });
        }
      }
      return settled.has(k) ? far.get(k) : Infinity;
    }
    // (on a short surface, where he can only move along a line or two, a goal on a cell the grid's straight steps skip, a step in two, is as good as reached from a cell
    // next to it: the last of the way is taken straight, if it can be)
    const slack = s.short ? 1.5 : 0;
    const open = [{ i: 0, j: 0, d: d0, g: 0, f: 0 }];
    const best = new Map([[key(0, 0, d0), 0]]);
    const back = new Map();
    let seen = 0,
      led = false;
    while (open.length && seen++ < LIMIT) {
      await breathe();
      if (!led && seen > PATIENCE) {
        // led from here on, from the start again (what fits() said is kept)
        led = true;
        if ((await away(0, 0)) === Infinity) return null;
        open.splice(0, open.length, { i: 0, j: 0, d: d0, g: 0, f: 0 });
        best.clear();
        best.set(key(0, 0, d0), 0);
        back.clear();
      }
      const c = pop(open);
      if (c.g > best.get(key(c.i, c.j, c.d))) continue;
      if (((c.i === gi && c.j === gj) || (Math.hypot(c.i - gi, c.j - gj) <= slack && line(s, at(c.i, c.j), [to[0], to[1]], c.d * ARC))) && (gd == null || c.d === gd)) {
        // pulled straight, or as the grid went, from the way he faces (the grid's first heading
        // is the nearest to it); or, if he cannot take that as the room walks him, no way
        const grid = trace(back, c, at, key);
        const smoothed = await smooth(s, grid.map((p) => p.slice()), from, to, breathe);
        grid[0][2] = from[2];
        return (await walkable(s, smoothed, breathe)) ? smoothed : (await walkable(s, grid, breathe)) ? grid : null;
      }
      // a step ahead lands on the grid point nearest two steps along his heading; a step may
      // bend one ARC either way, along the heading between; or he turns on the spot
      const step = (h) => ahead(h).map((x) => Math.round(2 * x));
      const v = step(c.d * ARC);
      const next = [
        { i: c.i + v[0], j: c.j + v[1], d: c.d, cost: STEP * Math.hypot(v[0], v[1]) },
        { i: c.i, j: c.j, d: (c.d + 1) % DIRS, cost: TURN_COST },
        { i: c.i, j: c.j, d: (c.d + DIRS - 1) % DIRS, cost: TURN_COST },
      ];
      for (const e of [1, -1]) {
        const u = step((c.d + e / 2) * ARC);
        next.push({ i: c.i + u[0], j: c.j + u[1], d: (c.d + e + DIRS) % DIRS, cost: STEP * Math.hypot(u[0], u[1]) + BEND_COST, bend: e });
      }
      for (const n of next) {
        const p = at(n.i, n.j);
        // the step as the room walks him through it: his heading going from this one to the next
        if ((n.i !== c.i || n.j !== c.j) && !line(s, at(c.i, c.j), p, c.d * ARC, (c.d + (n.bend || 0)) * ARC)) continue;
        if (n.d !== c.d && !n.bend && !turn(s, p, c.d * ARC, n.d * ARC)) continue; // and the turn's sweep
        const g = c.g + n.cost,
          k = key(n.i, n.j, n.d),
          left = !led ? STEP * Math.hypot(gi - n.i, gj - n.j) : settled.has(cell(n.i, n.j)) ? far.get(cell(n.i, n.j)) : await away(n.i, n.j);
        if (left === Infinity || (best.has(k) && best.get(k) <= g)) continue;
        best.set(k, g);
        back.set(k, c);
        push(open, { ...n, g, f: g + GREED * left });
      }
    }
    return null;
  }

  // whether every step of a walk can be taken as the room takes it: each turn on the spot, and
  // each line with his heading going from one end's to the other's (breathe lets the page have
  // its frames, as the search does)
  async function walkable(s, pts, breathe) {
    for (let i = 1; i < pts.length; i++) {
      await breathe();
      const [a, b] = [pts[i - 1], pts[i]];
      if (a[0] === b[0] && a[1] === b[1] ? !turn(s, a, a[2], b[2]) : !line(s, a, b, a[2], b[2])) return false;
    }
    return true;
  }

  // the grid's zig-zags pulled straight wherever a straight line can be walked
  async function smooth(s, pts, from, to, breathe) {
    const end = [to[0], to[1], to[2] == null ? pts[pts.length - 1][2] : to[2]];
    if (line(s, pts[pts.length - 1], end)) pts.push(end);
    const out = [[from[0], from[1], from[2]]];
    let k = 0;
    while (k < pts.length - 1) {
      let m = pts.length - 1;
      const was = out[out.length - 1][2];
      const ok = (m) => pts[k][0] === pts[m][0] && pts[k][1] === pts[m][1] ? turn(s, pts[k], was, pts[m][2]) : line(s, pts[k], pts[m]) && turn(s, pts[k], was, toward(pts[k], pts[m]));
      for (; m > k + 1; m--) {
        await breathe();
        if (ok(m)) break;
      }
      const a = pts[k],
        b = pts[m];
      // a step the grid took on the spot is a turn; otherwise the line, looking along it
      const h = a[0] === b[0] && a[1] === b[1] ? b[2] : toward(a, b);
      if (norm(h - was) !== 0) out.push([a[0], a[1], h]);
      if (a[0] !== b[0] || a[1] !== b[1]) out.push([b[0], b[1], h]);
      k = m;
    }
    const last = out[out.length - 1];
    if (norm(last[2] - end[2]) !== 0) out.push([last[0], last[1], end[2]]);
    return out;
  }

  // The jumps from surface a to surface b, each as it goes that way, if he can make it. A
  // jump the room names lands at a spot on its upper surface, facing a way; where he takes off
  // from is found: behind the spot, off to either side, near or far, wherever he fits and the
  // air between is clear; and the spot may slide a little along the way he faces, so that it
  // fits too. Down he leaps off from the same spot, ahead of him. Worked out once for each pair.
  const found = new Map();
  function hops(a, b) {
    const k = a.name + ">" + b.name;
    if (!found.has(k)) found.set(k, jumps.flatMap((j) => (j.a === a.name && j.b === b.name ? hop(j, a, b, true) : j.b === a.name && j.a === b.name ? hop(j, b, a, false) : [])));
    return found.get(k);
  }
  // the same, a jump at a time, the page having its frames between (a room of many jumps takes a second to work out)
  let gone = 0; // forget()s so far: a search that began before one is of a room that has changed
  async function hopsLater(a, b) {
    const k = a.name + ">" + b.name,
      then = gone;
    if (!found.has(k)) {
      const out = [];
      for (const j of jumps) {
        const down = j.b === a.name && j.a === b.name;
        if (!down && !(j.a === a.name && j.b === b.name)) continue;
        await pause();
        out.push(...(down ? hop(j, b, a, false) : hop(j, a, b, true)));
      }
      if (then !== gone) return out;
      found.set(k, out);
    }
    return found.get(k);
  }
  function hop(j, lo, hi, up) {
    const lead = j.off ?? j.heading,
      long = j.off !== undefined || !!j.long; // (a jump that names how he leaps off is one of the long ones, off the desk's edge: shaped for the fall; or one the room says is)
    // (down, first a landing he can turn all the way round in: one he fits only as he lands, as
    // in a corner by the computer's case, is a pocket no walk leaves; then any, as before)
    for (const open of up ? [false] : [true, false])
      for (let n = 0; n <= 18; n++) {
        const slide = (n % 2 ? -5 : 5) * Math.ceil(n / 2); // 0, -5, 5, -10 ... to 45 either way
        const f = ahead(j.heading);
        const top = [j.to[0] + f[0] * slide, j.to[1] + f[1] * slide, hi.z];
        if (!fit(hi, top[0], top[1], j.heading, "idle")) continue;
        // (and a walk ends there, or starts from there: the way he goes on from the upper surface, or comes to leap off it)
        // (only where the jump names how he leaps off, as the desk's edge does: a box's wall, which he sits down inside, has no walk in it)
        if (j.off !== undefined && !fit(hi, top[0], top[1], up ? j.heading : lead, "walk")) continue;
        // (far and wide last: round what stands in front of a shelf against the wall)
        for (const d of [240, 280, 200, 320, 160, 360, 120, 400, 440])
          for (const turn of [30, -30, 45, -45, 60, -60, 75, -75, 90, -90, 15, -15, 105, -105, 120, -120, 135, -135, 150, -150]) {
            // up, he comes from behind the way he lands facing; down, he leaps off ahead, the way he faces
            // (j.off, if the jump names one: off the front edge of the desk he lands facing in, and leaps out)
            const g = ahead((up ? j.heading + 180 : lead) + turn);
            const bottom = [top[0] + g[0] * d, top[1] + g[1] * d, lo.z];
            if (up) {
              const one = { a: lo.name, b: hi.name, from: bottom, to: top, h0: toward(bottom, top), h1: j.heading, long };
              if (works(one, lo, hi, up)) return [one];
            } else if (!open || [...Array(DIRS).keys()].every((k) => fit(lo, bottom[0], bottom[1], k * ARC, "turn")))
              // and he may twist in the air, landing facing some other way than he flew
              for (const twist of [0, 30, -30, 60, -60, 90, -90]) {
                const one = { a: hi.name, b: lo.name, from: top, to: bottom, h0: lead, h1: toward(top, bottom) + twist, long };
                if (works(one, lo, hi, up)) return [one];
              }
          }
      }
    return [];
  }
  function works(j, lo, hi, up) {
    const [A, B] = up ? [lo, hi] : [hi, lo];
    // standing at either end he is on the surface, and on the lower one he walks to it or off
    // it, so there he fits walking; crouched to go or stretched to land, he may reach out over
    // its edge, into the air, but into nothing solid
    if (!fit(A, j.from[0], j.from[1], j.h0, up ? "walk" : "idle") || !fit(B, j.to[0], j.to[1], j.h1, up ? "idle" : "walk")) return false;
    if (!fits(j.from[0], j.from[1], A.z, j.h0, shortOf(A, "jump-up")) || !fits(j.to[0], j.to[1], B.z, j.h1, shortOf(B, "jump-land"))) return false;
    // in between, clear air, sampled, but the edges of the two surfaces, which he clears; and he is not under a surface that is solid below (a desk), the
    // point he leaps from being his feet, which the box he fits in is not fine enough to say
    for (let f = 0.05; f < 0.96; f += 0.05) {
      const p = arc(j, f);
      if ([A, B].some((s) => s.under && p[0] > s.x0 && p[0] < s.x1 && p[1] > s.y0 && p[1] < s.y1 && p[2] < s.z - 2)) return false;
      if (!fits(p[0], p[1], p[2], p[3], "jump-air", { at: f, past: [A.name, B.name] })) return false;
    }
    return true;
  }

  const length = (pts) => pts.reduce((n, p, i) => (i ? n + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0);

  // Every way from `from` to `to`, on another surface, each { legs, cost }: a walk to a take-off, a jump, and on, from where it lands: to the target on the
  // surface the jump lands on, or by another jump, on a surface he has not been on yet. A jump straight to the target's surface is looked at in every way
  // there is; one to a surface between, in the few nearest (each of those costs a search for every way on from it).
  const NEAREST = 3; // take-offs looked at to a surface between
  const SURFACES_AT_MOST = 4; // a way over so many surfaces at the most
  const next = new Map();
  for (const j of jumps) for (const [x, y] of [[j.a, j.b], [j.b, j.a]]) next.set(x, (next.get(x) || new Set()).add(y));
  async function waysTo(from, to, seen) {
    const a = named[from.surface],
      out = [];
    for (const name of next.get(a.name) || []) {
      const last = name === to.surface;
      if (seen.includes(name) || (!last && seen.length + 1 >= SURFACES_AT_MOST)) continue;
      // (and a surface between must lead on to one he has not been on, or looking at its jumps is for nothing)
      if (!last && ![...next.get(name)].some((n) => n !== a.name && !seen.includes(n))) continue;
      const b = named[name];
      let list = await hopsLater(a, b);
      if (!last) list = list.slice().sort((p, q) => Math.hypot(p.from[0] - from.x, p.from[1] - from.y) - Math.hypot(q.from[0] - from.x, q.from[1] - from.y)).slice(0, NEAREST);
      for (const hop of list) {
        const w1 = await walk(a, [from.x, from.y, from.heading], [hop.from[0], hop.from[1], hop.h0]);
        if (!w1) continue;
        const span = Math.hypot(hop.to[0] - hop.from[0], hop.to[1] - hop.from[1]),
          lands = { surface: name, x: hop.to[0], y: hop.to[1], heading: hop.h1 };
        if (last) {
          const w2 = await walk(b, [hop.to[0], hop.to[1], hop.h1], [to.x, to.y, to.heading]);
          if (w2) out.push({ legs: [{ walk: w1 }, { jump: hop }, { walk: w2 }], cost: length(w1) + length(w2) + span });
        } else
          for (const r of await waysTo(lands, to, [...seen, name])) out.push({ legs: [{ walk: w1 }, { jump: hop }, ...r.legs], cost: length(w1) + span + r.cost });
      }
    }
    return out;
  }

  return {
    // what fits() said, and the jumps worked out from it: the room has changed
    forget() {
      Object.keys(memo).forEach((k) => delete memo[k]);
      found.clear();
      gone++;
    },
    walk: (s, from, to) => walk(named[s], from, to),
    // from { surface, x, y, heading } to { surface, x, y, heading? }: a list of legs, each
    // { walk: points } or { jump: hop }, or null. Between surfaces, the shorter ways are the
    // likelier, not certain: rand() picks. A promise, as walk is.
    async route(from, to, rand = Math.random) {
      if (from.surface === to.surface) {
        const w = await walk(named[from.surface], [from.x, from.y, from.heading], [to.x, to.y, to.heading]);
        return w && [{ walk: w }];
      }
      const ways = await waysTo(from, to, [from.surface]);
      if (!ways.length) return null;
      const weight = ways.map((w) => 1 / (w.cost * w.cost + 1));
      let r = rand() * weight.reduce((x, y) => x + y);
      for (let i = 0; i < ways.length; i++) if ((r -= weight[i]) <= 0) return ways[i].legs;
      return ways[ways.length - 1].legs;
    },
    // somewhere on the surface he fits in that clip: [x, y, heading], or null
    spot(s, clip, rand = Math.random, headings = null) {
      const S = named[s];
      for (let n = 0; n < 400; n++) {
        const x = S.x0 + rand() * (S.x1 - S.x0),
          y = S.y0 + rand() * (S.y1 - S.y0);
        const h = headings ? headings[Math.floor(rand() * headings.length)] : Math.round(rand() * 24) * 15;
        if (fit(S, x, y, h, clip)) return [Math.round(x), Math.round(y), h];
      }
      return null;
    },
    hops: (a, b) => hops(named[a], named[b]),
  };
}

// out of the way of the page's frame: on again once it is painted (setImmediate is Node's, for
// the check, which has no frames)
const pause = () => new Promise((r) => (globalThis.requestAnimationFrame ? requestAnimationFrame(() => setTimeout(r)) : setImmediate(r)));

function trace(back, c, at, key) {
  const out = [];
  for (let n = c; n; n = back.get(key(n.i, n.j, n.d))) out.unshift([...at(n.i, n.j), n.d * ARC]);
  return out;
}

// a binary heap on f
function push(h, x) {
  h.push(x);
  for (let i = h.length - 1; i > 0; ) {
    const p = (i - 1) >> 1;
    if (h[p].f <= h[i].f) break;
    [h[p], h[i]] = [h[i], h[p]];
    i = p;
  }
}
function pop(h) {
  const top = h[0],
    last = h.pop();
  if (h.length) {
    h[0] = last;
    for (let i = 0; ; ) {
      const l = 2 * i + 1,
        r = l + 1;
      let m = i;
      if (l < h.length && h[l].f < h[m].f) m = l;
      if (r < h.length && h[r].f < h[m].f) m = r;
      if (m === i) break;
      [h[m], h[i]] = [h[i], h[m]];
      i = m;
    }
  }
  return top;
}
