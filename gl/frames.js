// One gate for every frame the room asks for (issue: the room stays alive between pages). Every loop of the scene (the draw, Willy, the physics, the fly, the tweens, the light's and the
// speaker's) runs on requestAnimationFrame; while a page covers the room none of them should run. Importing this file replaces the window's requestAnimationFrame and
// cancelAnimationFrame with ones that, once `suspend()` has been called, keep the callbacks they are given instead of passing them to the browser; `resume()` hands them over,
// all at once, for the next frame. Each loop clamps its own step (the draw's, Willy's, the physics', the fly's: 0.05 to 0.1 s), so what resumes goes on from where it stopped on a
// normal step, with no jump. A frame already asked for when the room is suspended runs once more and then holds, as its loop asks again. The pages, which are in a frame of their own,
// have their own requestAnimationFrame. A held callback is never run twice and never lost; cancelAnimationFrame takes one back.
const ask = window.requestAnimationFrame.bind(window);
const drop = window.cancelAnimationFrame.bind(window);
let held = null; // id -> callback, while suspended
const given = new Map(); // the id a held callback was given -> the browser's, once it has been released (until it runs), so that a cancel after the resume still takes it back
let ids = 0x40000000; // (far above the browser's own)
window.requestAnimationFrame = (f) => {
  if (!held) return ask(f);
  held.set(++ids, f);
  return ids;
};
window.cancelAnimationFrame = (id) => {
  if (held && held.delete(id)) return;
  if (given.has(id)) {
    drop(given.get(id));
    given.delete(id);
  } else drop(id);
};
export const frames = {
  suspend() {
    held ||= new Map();
  },
  resume() {
    if (!held) return;
    const was = held;
    held = null;
    for (const [id, f] of was)
      given.set(
        id,
        ask((t) => {
          given.delete(id);
          f(t);
        }),
      );
  },
  get suspended() {
    return !!held;
  },
  get held() {
    return held ? held.size : 0;
  },
};
