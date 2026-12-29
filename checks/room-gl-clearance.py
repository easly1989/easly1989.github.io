"""Nothing clips through the desk, a wall or another object in any of the opening moves (gl/moves.js), out or back. For each object with a move (the ledger, the agenda, the cards, the pager, the envelope,
the jar, the camera, the mug, the rack's unit) the move is played and put back, and at every frame the points of what moves (a sample of the vertices of its meshes, and of what the move adds to the room: the print, the
idea, the puddle) are tested against the desk's top and the two walls, and against every mesh of every other object (its box in the world, shrunk by a pixel): how deep a point goes in is measured, and it
must not be deeper than at rest (the books sit 1.8 px into the mat, the envelope lies on the computer) by more than DEPTH px. Prints the worst of each. A visible window; about a minute, on a real GPU."""
import json
import sys
import time

from cdp import Browser
from serve import serve

DEPTH = 3  # px a point may go into a neighbour, beyond what it does at rest
WALL = 0.5  # px past a wall's face, beyond rest
SAMPLE = """(async (id, name, part) => {
  const T = ROOMGL.THREE, O = ROOMGL.objects, scene = ROOMGL.scene, V = new T.Vector3();
  const own = part ? O[name].getObjectByName(part) : O[name];  // (the rack's move takes a part of it, which is tested against the rest of it too)
  const subject = () => [own, ...scene.children.filter((c) => !start.has(c) && c.isObject3D && !c.isLight)].filter(Boolean);
  const start = new Set(scene.children);
  const skip = new Set([name, 'cable', 'hifi', 'volume']);
  // every other object's meshes, as boxes (the room's own walls, floor and desk are planes below)
  const others = [];
  const inOwn = (m) => { while (m && m !== own) m = m.parent; return !!m; };
  for (const [k, v] of Object.entries(O)) if (v && v.isObject3D && (!skip.has(k) || (part && k === name))) v.traverse((m) => { if (m.isMesh && m.geometry && m.visible && !inOwn(m)) { const b = new T.Box3().setFromObject(m); if (isFinite(b.min.x)) others.push([k, b.expandByScalar(-Math.min(1, Math.max(0, Math.min(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z) / 4)))]); } });
  const points = (roots) => { const out = []; for (const r of roots) r.traverse((m) => { if (!m.isMesh || !m.geometry || !m.visible) return; const p = m.geometry.attributes.position; if (!p) return; const step = Math.max(1, Math.floor(p.count / 120)); m.updateWorldMatrix(true, false);
    for (let i = 0; i < p.count; i += step) out.push(V.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld).toArray()); }); return out; };
  const depthIn = (pt, [, b]) => { const dx = Math.min(pt[0] - b.min.x, b.max.x - pt[0]), dy = Math.min(pt[1] - b.min.y, b.max.y - pt[1]), dz = Math.min(pt[2] - b.min.z, b.max.z - pt[2]); const d = Math.min(dx, dy, dz); return d > 0 ? d : 0; };
  const measure = () => { const worst = { desk: 0, wallx: -1e9, wally: -1e9, hit: {} }; const roots = subject();
    // (what this object touches at rest does not count against it: tested only for what is deeper than at rest)
    for (const pt of points(roots)) { worst.desk = Math.min(worst.desk, pt[2]); worst.wallx = Math.max(worst.wallx, pt[0]); worst.wally = Math.max(worst.wally, pt[1]);
      for (const o of others) { const d = depthIn(pt, o); if (d > (worst.hit[o[0]] || 0)) worst.hit[o[0]] = d; } }
    return worst; };
  const rest = measure();
  if (!isFinite(rest.desk) || rest.wallx < -1e8) throw new Error('nothing of ' + name + ' to measure');
  const out = { rest: { desk: +rest.desk.toFixed(1), wallx: +rest.wallx.toFixed(1), wally: +rest.wally.toFixed(1), hit: rest.hit }, worst: { desk: rest.desk, wallx: rest.wallx, wally: rest.wally, hit: {} }, frames: 0 };
  let go = true;
  const rec = () => { const w = measure(); out.frames++; out.worst.desk = Math.min(out.worst.desk, w.desk); out.worst.wallx = Math.max(out.worst.wallx, w.wallx); out.worst.wally = Math.max(out.worst.wally, w.wally);
    for (const [k, d] of Object.entries(w.hit)) out.worst.hit[k] = Math.max(out.worst.hit[k] || 0, d); if (go) requestAnimationFrame(rec); };
  requestAnimationFrame(rec);
  await ROOMGL.moves.play(id); await new Promise((r) => setTimeout(r, 250));
  await ROOMGL.moves.undo(id); go = false; await new Promise((r) => setTimeout(r, 150));
  const fix = (v) => +v.toFixed(1);
  return { rest: out.rest, frames: out.frames, desk: fix(out.worst.desk), wallx: fix(out.worst.wallx), wally: fix(out.worst.wally), hit: Object.fromEntries(Object.entries(out.worst.hit).map(([k, d]) => [k, fix(d)])) }; })"""
MOVES = (("ledger", "ledger"), ("agenda", "agenda"), ("cards", "cards"), ("pager", "pager"), ("envelope", "post"), ("jar", "jar"), ("camera", "camera"), ("mug", "mug"), ("rack", "rack", "rack-unit"))
failures = []


def check(ok, what):
    print(("ok    " if ok else "FAIL  ") + what)
    if not ok:
        failures.append(what)


base = serve()
b = Browser(1440, 900, headless=False)
try:
    b.media(prefers_color_scheme="light", prefers_reduced_motion="no-preference")
    b.size(1440, 900)
    b.nav(base + "/index.html", 0.3)
    b.js("localStorage.setItem('site:room','1');sessionStorage.setItem('room-light','on')")
    b.js("sessionStorage.removeItem('room-gl-failed')")
    b.nav(base + "/index.html", 0.5)
    t = time.time()
    while time.time() - t < 90:
        try:
            if b.js("!!(window.ROOMGL && window.ROOMGL.ready)"):
                break
        except RuntimeError:
            pass
        time.sleep(0.3)
    time.sleep(3)
    for id_, name, *part in MOVES:
        r = b.js(f"{SAMPLE}('{id_}', '{name}', '{part[0] if part else ''}')")
        rest = r["rest"]
        check(r["frames"] > 20, f"{id_}: measured at {r['frames']} frames")
        hits = {k: d for k, d in r["hit"].items() if d > rest["hit"].get(k, 0) + DEPTH}
        check(r["desk"] >= rest["desk"] - WALL - (2.5 if id_ == "mug" else 0), f"{id_}: never below where it lies at rest (lowest point {r['desk']} against {rest['desk']}{'; the mug may tip its rim 2.5 px into the desk' if id_ == 'mug' else ''})")
        check(r["wallx"] <= max(rest["wallx"], 709.5) + WALL and r["wally"] <= max(rest["wally"], 639.5) + WALL, f"{id_}: never past the right or the back wall (x to {r['wallx']}, y to {r['wally']})")
        check(not hits, f"{id_}: never into another object by more than {DEPTH} px beyond rest ({hits or 'none'}; {r['frames']} frames)")
        time.sleep(0.5)
finally:
    b.close()
sys.exit(1 if failures else 0)
