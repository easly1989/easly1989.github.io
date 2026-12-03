// The room stays alive between pages (docs/room-alive.md, slice 2): a page the room leads to opens over the room, in a same-origin frame, and closes again, without the document being left, so the scene,
// Willy, the physics and the radio are never built again. The address and the history are the page's own: opening is a navigation the Navigation API lets this document answer itself
// (`navigate` event, `intercept`), one history entry; Back closes, Forward opens again, Reload loads the page as the document it is. Without the Navigation API, or for a page the shell does not
// take yet, a link is a link, as ever. The room is held (gl/frames.js) while the page covers it, and its frames start again as the page goes. The page stays a static document at its own address:
// the frame loads it as it is (radio.js and site.js notice they are framed here: `ROOMSHELL`). For now only CloudBank, and only with ?shell on the owner's machine (gl/gate.js).
// No morph yet: the page fades in over the room as it was left, and the object's way back plays as it goes (the cross-document transition of the other pages is not made).

const PAGES = { "cloudbank.html": true };
const HOME = new URL(location.href); // (the room's own address: a page's is judged against its folder)
const here = (f) => new URL(f, HOME).pathname;
const DIR = HOME.pathname.replace(/[^/]*$/, "");
const isRoom = (u) => u.pathname === HOME.pathname || u.pathname === DIR || u.pathname === DIR + "index.html"; // (the room's own address, however it is written)
const reduced = () => (window.reducedMotion ? window.reducedMotion() : matchMedia("(prefers-reduced-motion: reduce)").matches);

export function shell({ api, mv }) {
  if (!("navigation" in window)) return null;
  document.head.append(
    Object.assign(document.createElement("style"), {
      textContent: ".room-page{position:fixed;inset:0;z-index:60;background:#12352d}.room-page iframe{display:block;width:100%;height:100%;border:0}",
    }),
  );
  let page = null, // the page that is open: { file, box, frame, ready, opener, title, by }
    pre = null, // the page being loaded ahead (the object's move takes longer than the frame does)
    leaving = null, // the object the reader is leaving by (gl/moves.js tells)
    held = [],
    line = Promise.resolve(), // (opening and closing one at a time: a Back and a Forward in a frame's time would run over each other)
    real = null; // (the page the shell gave up on: its navigation is a real one)
  const queue = (fn) => (line = line.then(fn, fn));
  const fade = (change) => (!reduced() && document.startViewTransition ? document.startViewTransition(change).finished.catch(() => {}) : (change(), Promise.resolve()));

  function build(f) {
    const box = document.createElement("div");
    box.className = "room-page";
    box.style.visibility = "hidden";
    const frame = document.createElement("iframe");
    frame.src = f;
    frame.title = f;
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
    return { file: f, box, frame, ready };
  }
  // a link in the framed page navigates the frame, which is wrong for most of them: the way back to the room closes the page; another origin, and mailto, go to the top window, as they leave
  // the page today (a site that refuses framing would be a blank frame); another page of this site is a navigation of this document (taken here if the shell has it, a real one if not);
  // modified clicks, downloads, new tabs and a fragment of the page itself are the browser's
  function own(e) {
    const a = e.target.closest && e.target.closest("a[href]");
    if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.hasAttribute("download") || a.target === "_blank") return;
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
    const prev = navigation.entries()[navigation.currentEntry.index - 1];
    if (prev && isRoom(new URL(prev.url))) navigation.back();
    else navigation.navigate(HOME.href);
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

  async function open(f) {
    if (page && page.file === f) return;
    const p = pre && pre.file === f ? pre : build(f);
    pre = null;
    page = Object.assign(p, { opener: (leaving && leaving.opener) || document.activeElement, title: document.title, by: leaving && here(leaving.href) === here(f) ? leaving.id : null });
    leaving = null;
    // (a page that does not come in 10 s, or comes as an error page, is left to the browser: a real navigation, as before the shell)
    if (!(await Promise.race([p.ready, new Promise((r) => setTimeout(() => r(false), 10000))]))) {
      if (page !== p) return;
      page = null;
      p.box.remove();
      document.body.inert = false;
      real = here(f);
      return void location.assign(f);
    }
    if (page !== p) return; // (closed while it loaded)
    document.title = p.frame.contentDocument.title;
    document.body.inert = false; // (the move holds the whole body: from here the room's own parts are inert and the page is not)
    inert(true);
    await fade(() => (p.box.style.visibility = ""));
    if (page !== p) return;
    api.suspend(); // (the page's frame is drawn: the room under it is held)
    p.frame.contentWindow.__reveal?.(); // (the books open now that it is seen)
    p.frame.contentWindow.focus();
  }
  async function close() {
    const p = page;
    if (!p) return;
    page = null;
    api.resume(); // (the room's frames start while the page goes: its first frame after a long hold is under that motion)
    let played = false;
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
    if (f) e.intercept({ ...opts, handler: () => queue(() => open(f)) });
    else if (page && isRoom(u)) e.intercept({ ...opts, handler: () => queue(() => close()) });
  });
  // the object's move has begun (gl/moves.js): its page is loaded while it plays
  addEventListener("room-leave", (e) => {
    const f = Object.keys(PAGES).find((k) => here(k) === new URL(e.detail.href, HOME).pathname);
    leaving = { ...e.detail, opener: document.activeElement }; // (what has the focus now: the move makes the room inert, which takes it away)
    if (f && !page && !(pre && pre.file === f)) pre = build(f);
    // (a move that never gets to its page leaves nothing behind)
    const mine = pre,
      lv = leaving;
    setTimeout(() => {
      if (mine && pre === mine) (pre.box.remove(), (pre = null));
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
