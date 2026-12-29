// The room stays alive between pages (docs/room-alive.md, slice 2): a page the room leads to opens over the room, in a same-origin frame, and closes again, without the document being left, so the scene,
// Willy, the physics and the radio are never built again. The address and the history are the page's own: opening is a navigation the Navigation API lets this document answer itself
// (`navigate` event, `intercept`), one history entry; Back closes, Forward opens again, Reload loads the page as the document it is. Without the Navigation API, or for a page the shell does not
// take yet, a link is a link, as ever. The room is held (gl/frames.js) while the page covers it, and its frames start again as the page goes. The page stays a static document at its own address:
// the frame loads it as it is (radio.js and site.js notice they are framed here: `ROOMSHELL`). On for every reader who has the room; ?shell=0 on the owner's machine turns it off (gl/gate.js).
// The object morphs into the page's counterpart and back, a page that is a book closes it first; from one page to another it is a cross-fade.

const PAGES = { "cloudbank.html": true, "nutreek.html": true, "social-contacts-sync.html": true, "asf-plugins.html": true, "cupid.html": true, "about.html": true, "planora.html": true, "donate.html": true, "homelab-control.html": true };
const HOME = new URL(location.href); // (the room's own address: a page's is judged against its folder)
const here = (f) => new URL(f, HOME).pathname;
const DIR = HOME.pathname.replace(/[^/]*$/, "");
const isRoom = (u) => u.pathname === HOME.pathname || u.pathname === DIR || u.pathname === DIR + "index.html"; // (the room's own address, however it is written)
const reduced = () => (window.reducedMotion ? window.reducedMotion() : matchMedia("(prefers-reduced-motion: reduce)").matches);

export function shell({ api, mv }) {
  if (!("navigation" in window)) return null;
  document.head.append(
    Object.assign(document.createElement("style"), {
      // (the transitions as the playful pages have them, styles.css: the pair 0.6 s, the rest of the room fading out and the page in; only while the shell's own transition runs, so as not to change the note's sheet)
      textContent:
        ".room-page{position:fixed;inset:0;z-index:60;background:#12352d}.room-page iframe{display:block;width:100%;height:100%;border:0}" +
        ":root.shell-vt::view-transition-group(*){animation-duration:.6s;animation-timing-function:cubic-bezier(.2,.8,.2,1)}" +
        ":root.shell-vt::view-transition-old(root){animation:.28s ease both shell-out}:root.shell-vt::view-transition-new(root){animation:.45s ease .12s both shell-in}" +
        "@keyframes shell-out{to{opacity:0}}@keyframes shell-in{from{opacity:0}}" +
        // (an object whose counterpart has another shape, the letter and its envelope, the cards and their sheet, the rack's unit and its: both pictures fill the moving box, cropped rather than stretched, and the one swaps for the other at the start, as styles.css has it)
        ":root.shell-vt::view-transition-old(cupid),:root.shell-vt::view-transition-new(cupid),:root.shell-vt::view-transition-old(scs),:root.shell-vt::view-transition-new(scs),:root.shell-vt::view-transition-old(planora),:root.shell-vt::view-transition-new(planora),:root.shell-vt::view-transition-old(hlc),:root.shell-vt::view-transition-new(hlc){height:100%;object-fit:cover;object-position:50% 0;animation-duration:.2s}",
    }),
  );
  let page = null, // the page that is open: { file, box, frame, ready, opener, title, by }
    pre = null, // the page being loaded ahead (the object's move takes longer than the frame does)
    leaving = null, // the object the reader is leaving by (gl/moves.js tells)
    held = [],
    loading = null, // the page being waited for (an open or a swap)
    closing = false, // (from the moment a close begins until it is done: the page is still on show, and a Back, a Forward or a click in it is not a new close)
    line = Promise.resolve(), // (opening and closing one at a time: a Back and a Forward in a frame's time would run over each other)
    real = null; // (the page the shell gave up on: its navigation is a real one)
  const queue = (fn) => (line = line.then(fn, fn));
  const fade = (change) => {
    if (reduced() || !document.startViewTransition) return (change(), Promise.resolve());
    const root = document.documentElement;
    root.classList.add("shell-vt");
    return document.startViewTransition(change).finished.catch((e) => console.warn("[shell] a transition failed:", e)).finally(() => root.classList.remove("shell-vt"));
  };

  function build(f, withTwin, url = f) {
    const box = document.createElement("div");
    box.className = "room-page";
    box.style.visibility = "hidden";
    const frame = document.createElement("iframe");
    frame.src = url;
    frame.title = f;
    let stop;
    const cancel = new Promise((r) => (stop = r)); // (a page given up on stops being waited for)
    const ready = new Promise((res) =>
      frame.addEventListener("load", () => {
        try {
          const w = frame.contentWindow,
            d = frame.contentDocument;
          frame.title = d.title;
          d.addEventListener("click", own, true);
          // (the fonts in and a frame drawn, so that it is the page that is shown and not its first paint)
          (d.fonts ? d.fonts.ready : Promise.resolve()).then(() => w.requestAnimationFrame(() => w.requestAnimationFrame(() => res(true))));
        } catch (e) {
          res(false); // (an error page in the frame, which is not ours to read)
        }
      }, { once: true }),
    );
    box.append(frame);
    document.body.append(box);
    return { file: f, box, frame, ready, cancel, stop, twin: withTwin && morphs() ? twinOf(url) : null };
  }
  // (a second frame of the page: it shows only the pair's rectangle of it, so that the pair can move on its own while the rest of the page, which is the first frame, fades in or out
  // under it, as one cross-document transition does; one frame cannot be drawn in two places)
  function twinOf(f) {
    const wrap = document.createElement("div");
    wrap.style.cssText = "position:fixed;overflow:hidden;z-index:62;inset:0;visibility:hidden;pointer-events:none";
    const frame = document.createElement("iframe");
    frame.src = f;
    frame.tabIndex = -1;
    frame.setAttribute("aria-hidden", "true");
    frame.style.cssText = "position:absolute;left:0;top:0;width:100%;height:100%;border:0";
    wrap.append(frame);
    document.body.append(wrap);
    const ready = new Promise((res) =>
      frame.addEventListener("load", () => {
        try {
          const w = frame.contentWindow;
          (w.document.fonts ? w.document.fonts.ready : Promise.resolve()).then(() => w.requestAnimationFrame(() => w.requestAnimationFrame(() => res(true))));
        } catch (e) {
          res(false);
        }
      }, { once: true }),
    );
    return { wrap, frame, ready };
  }
  const morphs = () => !reduced() && !!document.startViewTransition;
  const settled = (w) => new Promise((r) => w.requestAnimationFrame(() => w.requestAnimationFrame(r)));
  // the element the page names for the pair, and its rectangle if it is on the screen
  function pairOf(p) {
    const w = p.frame.contentWindow,
      d = p.frame.contentDocument,
      el = p.name && [...d.querySelectorAll("*")].find((e) => w.getComputedStyle(e).viewTransitionName === p.name);
    const r = el && el.getBoundingClientRect();
    return r && r.width > 20 && r.height > 20 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth ? r : null;
  }
  async function shut(d) {
    const k = d.querySelector(".book");
    if (!k || !k.go || matchMedia("(max-width: 900px)").matches) return;
    k.cancelOpen?.(); // (a book that has not opened yet, because the page was only just seen, is not to open now)
    if (k.classList.contains("closed")) return;
    // (go is refused while a page is turning: asked again until the book is shut)
    for (let i = 0; i < 100 && !k.classList.contains("closed"); i++) {
      k.go(0);
      await new Promise((r) => setTimeout(r, 50));
    }
    await new Promise((r) => setTimeout(r, 950)); // (the book slides to the middle as it closes)
  }
  // the second frame shows only the pair's rectangle, and the first has a hole there
  function cut(p, r) {
    p.twin.wrap.style.cssText = `position:fixed;overflow:hidden;z-index:62;left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;visibility:hidden;pointer-events:none`;
    p.twin.frame.style.cssText = `position:absolute;left:${-r.left}px;top:${-r.top}px;width:${innerWidth}px;height:${innerHeight}px;border:0`;
    p.frame.style.clipPath = `polygon(evenodd,0 0,100% 0,100% 100%,0 100%,0 0,${r.left}px ${r.top}px,${r.left}px ${r.bottom}px,${r.right}px ${r.bottom}px,${r.right}px ${r.top}px,${r.left}px ${r.top}px)`;
  }
  // a link in the framed page navigates the frame, which is wrong for most of them: the way back to the room closes the page; another origin, and mailto, go to the top window, as they leave
  // the page today (a site that refuses framing would be a blank frame); another page of this site is a navigation of this document (swapped in here if the shell has it, a real one if not);
  // modified clicks, downloads, new tabs and a fragment of the page itself are the browser's
  function own(e) {
    const a = e.target.closest && e.target.closest("a[href]");
    if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.hasAttribute("download") || a.target === "_blank") return;
    if (typeof a.href !== "string") return; // (an SVG anchor)
    const u = new URL(a.href, a.ownerDocument.baseURI);
    if (u.origin !== location.origin || !/^https?:$/.test(u.protocol)) return void (a.target = "_top");
    if (u.pathname === a.ownerDocument.location.pathname && u.hash) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (isRoom(u)) return back();
    location.assign(u.href);
  }
  // away from the page: the step back in the history that opened it, or, where there is none, to the room's address
  function back() {
    if (closing) return;
    // (the room's own entry, however many pages of the shell lie between: a step to it, not a new entry)
    const all = navigation.entries();
    for (let i = navigation.currentEntry.index - 1; i >= 0; i--) if (isRoom(new URL(all[i].url))) return void navigation.traverseTo(all[i].key).finished.catch(() => {});
    navigation.navigate(HOME.href);
  }
  const inert = (on) => {
    if (on) {
      held = [...document.body.children].filter((c) => c !== page.box && !c.inert && !/^(SCRIPT|STYLE|LINK)$/.test(c.tagName));
      held.forEach((c) => (c.inert = true));
    } else {
      held.forEach((c) => (c.inert = false));
      held = [];
    }
  };

  async function open(f, url) {
    if (page && page.file === f) return;
    const p = pre && pre.file === f && url === f ? pre : build(f, false, url);
    pre = null;
    page = Object.assign(p, { opener: (leaving && leaving.opener) || document.activeElement, title: document.title, by: leaving && here(leaving.href) === here(f) ? leaving.id : null, name: leaving && here(leaving.href) === here(f) ? leaving.name : null });
    leaving = null;
    loading = p;
    // (a page that does not come in 10 s, or comes as an error page, is left to the browser: a real navigation, as before the shell)
    const ok = await Promise.race([p.ready, p.cancel, new Promise((r) => setTimeout(() => r(false), 10000))]);
    if (p.cancelled) return;
    loading = null;
    if (!ok) {
      if (page !== p) return;
      page = null;
      p.box.remove();
      p.twin?.wrap.remove();
      document.body.inert = false;
      real = here(f);
      return void location.assign(f);
    }
    if (page !== p) return; // (closed while it loaded)
    document.title = p.frame.contentDocument.title;
    document.body.inert = false; // (the move holds the whole body: from here the room's own parts are inert and the page is not)
    inert(true);
    // the object morphs into the page's counterpart (the element the page names): the second frame is the pair, the first fades in round it
    let pair = null;
    p.twinOk = !!(p.by && p.twin && (await Promise.race([p.twin.ready, new Promise((r) => setTimeout(() => r(false), 3000))])));
    if (p.twinOk) {
      pair = pairOf(p);
      if (pair) cut(p, pair);
    }
    await fade(() => {
      p.box.style.visibility = "";
      mv.removePicture(); // (it is the old side of the pair; the page's counterpart is the new)
      mv.dropCover(); // (the spill's coffee, which is the mug's)
      if (pair) {
        p.twin.wrap.style.viewTransitionName = p.name;
        p.twin.wrap.style.visibility = "visible";
      }
    });
    if (pair && page === p) {
      p.twin.wrap.style.viewTransitionName = "";
      p.twin.wrap.style.visibility = "hidden"; // (kept, for the pair on the way back)
      p.frame.style.clipPath = "";
    }
    if (page !== p) return;
    api.suspend(); // (the page's frame is drawn: the room under it is held)
    p.frame.contentWindow.__reveal?.(); // (the books open now that it is seen)
    if (p.twinOk) p.twin.frame.contentWindow.__reveal?.(); // (and in step in the second)
    p.frame.contentWindow.focus();
  }
  // from one page to another (a link in the page, the bar's About, a Back or a Forward in the shell's history): the new page is loaded behind the old, and then the old goes as the new comes (a cross-fade);
  // the room under them, which is held, is put as it was before the first page took it (no object stands posed), and what the first page was opened by is forgotten: the last page closes with a fade
  // a Back (or the tie) while a page is still loading: the page is given up on, and the room is as it was before the click (the move left it posed and inert)
  function abandon() {
    const p = loading;
    if (!p) return false;
    loading = null;
    p.cancelled = true;
    p.stop(false);
    p.box.remove();
    p.twin?.wrap.remove();
    if (page === p) {
      page = null;
      mv.removePicture();
      mv.dropCover();
      mv.restore();
      document.body.inert = false;
    }
    return true;
  }
  async function swap(f, url) {
    const old = page,
      p = build(f, false, url);
    loading = p;
    const ok = await Promise.race([p.ready, p.cancel, new Promise((r) => setTimeout(() => r(false), 10000))]);
    if (p.cancelled) return;
    loading = null;
    if (page !== old) return void p.box.remove(); // (closed while it loaded)
    if (!ok) {
      p.box.remove();
      real = here(f);
      return void location.assign(f);
    }
    page = Object.assign(p, { opener: old.opener, title: old.title, by: null, name: null });
    await fade(() => {
      // (the new page is shown whatever else fails: a room that is inert under a hidden page is the worst of it)
      try {
        old.box.remove();
        old.twin?.wrap.remove();
        inert(false);
        mv.removePicture();
        mv.dropCover();
        mv.restore();
      } finally {
        inert(true);
        p.box.style.visibility = "";
        document.title = p.frame.contentDocument.title;
      }
    });
    if (page !== p) return;
    p.frame.contentWindow.__reveal?.();
    p.frame.contentWindow.focus();
  }
  async function close() {
    const p = page;
    if (!p) return;
    page = null;
    closing = true;
    try {
      await closeOf(p);
    } finally {
      closing = false;
    }
  }
  async function closeOf(p) {
    api.resume(); // (the room's frames start while the page goes: its first frame after a long hold is under that motion)
    let played = false;
    // the way back is the reverse morph: the page's counterpart, where it is now, goes into the object, which stands posed as it was left; then the object comes down
    // a page that is a book closes it first (the page turning, as long as it takes), in both frames, so that what goes into the object is the closed cover
    if (p.by && p.by !== "mug" && p.twinOk && morphs()) await Promise.all([shut(p.frame.contentDocument), shut(p.twin.frame.contentDocument)]);
    const pair = p.by && p.by !== "mug" && p.twinOk && morphs() ? pairOf(p) : null; // (the mug's coffee has no picture to go back into: the page fades, and the mug stands up)
    if (pair) {
      p.twin.frame.contentWindow.scrollTo(0, p.frame.contentWindow.scrollY);
      await settled(p.twin.frame.contentWindow);
      cut(p, pair);
      p.twin.wrap.style.viewTransitionName = p.name;
      p.twin.wrap.style.visibility = "visible";
      await fade(() => {
        p.box.remove();
        p.twin.wrap.remove();
        inert(false);
        document.title = p.title;
        mv.repicture(p.by);
      });
      mv.removePicture();
      played = !!mv.arrive(p.by, 60) || (await mv.down()); // (the camera's print and the jar's idea come down by their own way)
      if (!played) mv.restore();
      if (!played) document.body.inert = false;
      api.snaps?.land(); // (the photo About showed goes to its place, as when the room comes back from the cache)
      setTimeout(() => p.opener && p.opener.isConnected && p.opener.focus({ preventScroll: true }), played ? 1400 : 0);
      return;
    }
    p.twin?.wrap.remove();
    if (api.snaps) setTimeout(() => api.snaps.land(), 0);
    await fade(() => {
      p.box.remove();
      inert(false);
      document.title = p.title;
      mv.removePicture();
      played = !!(p.by && mv.arrive(p.by)); // (the object comes down and the camera out, as on a way back from another document)
      if (p.by && !played) mv.restore();
    });
    if (!played) document.body.inert = false;
    // (the focus goes back to what opened the page, once the way back is over and the room can take it)
    setTimeout(() => p.opener && p.opener.isConnected && p.opener.focus({ preventScroll: true }), played ? 1400 : 0);
  }

  navigation.addEventListener("navigate", (e) => {
    if (!e.canIntercept || e.navigationType === "reload" || e.hashChange || e.downloadRequest != null || e.formData) return;
    const u = new URL(e.destination.url);
    if (u.origin !== location.origin) return;
    if (real === u.pathname) return void (real = null);
    const f = Object.keys(PAGES).find((k) => here(k) === u.pathname);
    const opts = { scroll: "manual", focusReset: "manual" };
    if (f) {
      const url = f + u.search + u.hash;
      e.intercept({ ...opts, handler: () => queue(() => (page && page.file !== f ? swap(f, url) : open(f, url))) });
    } else if (isRoom(u) && (page || (closing && e.navigationType === "traverse"))) {
      // (while a page closes, a Back is not another close, and a push to the room, the tie's, is a real navigation)
      e.intercept({
        ...opts,
        handler: () => {
          const openPending = loading && page === loading;
          abandon();
          return openPending ? undefined : queue(() => close());
        },
      });
    }
  });
  // (a page the shell has, linked from another: `own` hands it to the navigation, whose handler above swaps it in)
  // the object's move has begun (gl/moves.js): its page is loaded while it plays
  addEventListener("room-leave", (e) => {
    const f = Object.keys(PAGES).find((k) => here(k) === new URL(e.detail.href, HOME).pathname);
    leaving = { ...e.detail, opener: document.activeElement }; // (what has the focus now: the move makes the room inert, which takes it away)
    if (pre && pre.file !== f) (pre.box.remove(), pre.twin?.wrap.remove(), (pre = null)); // (another page's, still waiting)
    if (f && !page && !(pre && pre.file === f)) pre = build(f, true);
    // (a move that never gets to its page leaves nothing behind)
    const mine = pre,
      lv = leaving;
    setTimeout(() => {
      if (mine && pre === mine) (pre.box.remove(), pre.twin?.wrap.remove(), (pre = null));
      if (leaving === lv) leaving = null;
    }, 6000);
  });
  const api2 = {
    open: (f) => navigation.navigate(f),
    close: back,
    get page() {
      return page && { file: page.file, frame: page.frame };
    },
  };
  window.ROOMSHELL = api2;
  return api2;
}
