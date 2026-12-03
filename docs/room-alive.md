# The room stays alive between pages (design note)

Status: proposal, waiting for the owner's answers (the questions at the end). No production code yet.

## The problem

A link from the room to a page, and back, are two document loads. The scene (renderer, shaders, physics, Willy, radio) is built again
on every return: 4.5 to 6.6 s on a cold start, about 2.0 s on a warm return, with nothing of the room on the screen. The interim
(`navigation.traverseTo` from a page to the room's own history entry, so the back/forward cache brings the kept room back) makes the
return 0.03 s, but it depends on the browser keeping the entry. Unverified, to be measured in slice 2: Chrome is said to drop a cached
page after some minutes and under memory pressure, so a long read of CloudBank would end in a rebuild. What is certain: the cache is no help to a
page opened straight, to a reload, to a way back that is not one step, or to a first visit of the page, and the radio's audio still restarts on every page. The goal is one document that never
rebuilds: the room stays, the pages open over it and close without a reload.

## Two choices, not three

"Fetch and mount", "iframe" and "Navigation API" are not three alternatives. Any in-document design needs both of:

- **Mount**: how the page's content lives next to the scene. Light DOM (the page's markup in the room's document), shadow DOM, or an iframe.
- **Routing**: who owns the address and the history. The Navigation API (`navigate` event, `intercept`) where it exists, otherwise a click
  handler with `history.pushState` and `popstate`; with neither, today's real links.

## Evidence (this PC: Chrome on an RTX 3070 Ti, 1440×900, localhost, a visible window; scripts in the owner's notes folder)

**Baselines.** A is `main` (a real navigation each way). B is the interim (`traverseTo`). Cold is a fresh profile (3 runs), warm a second visit (4 runs).

| | A, main | B, interim |
|---|---|---|
| Cold start, to the room ready | 5.3 s (4.5 to 6.6) | 5.35 s (5.3 to 5.4) |
| Click on the ledger to the page painted | 0.91 s: the move 0.79 s, then 0.10 to 0.15 s | 0.92 s, the same |
| Click on the page's link home to the room ready | 2.00 s (1.64 to 2.20) | 0.034 s |
| ... to the way-back animation starting | 0.96 s (0.77 to 1.09) | 0.012 s |
| GPU process, room idle / after one round trip | 1.6 GB / 3.4 GB (old contexts linger) | 1.7 GB / 1.9 GB |

**What a covered, live room costs, and what pausing it saves.** The room with Willy, a CloudBank page over it (prototype: an iframe, then
the room's frames held), 10 s windows:

| The room underneath | Main thread busy | Room frames in 10 s | GPU use | Scroll gap p95 / max (CloudBank, 3 s) |
|---|---|---|---|---|
| Running as is | 94% | 886 | 93% | 11.2 / 16.8 ms |
| `draw()` gated only | 27% | 0 | 18% | 5.7 / 50 ms |
| Every `requestAnimationFrame` the room asked for held | 1% | 0 | 0% of a core, 18% (the desktop's) | 5.6 / 11.9 ms |
| (the page alone, no room) | | | | 5.7 / 272 ms (the first frame decoding images; once) |

So gating the draw is not enough: Willy, the physics, the fly and the light's timers all run on `requestAnimationFrame`
(37 call sites in 15 files). Pausing has to stop all of them and let them start again on a fresh clock. After 45 s held the first frame
came 27 ms after the page closed and the room looked as it did (a 0.9% patch moved: Willy). A WebGL context lost and restored with a
page open: the room was back in 23 ms and drew. The GPU process keeps about 1.6 GB while paused, the same as the interim does.

**The page appears** (CloudBank). Not the same thing measured: a real navigation is timed from its start, after the move has ended, to the page's first paint (96 to 148 ms);
the iframe and the mount are timed from the moment they are asked for, with the room already paused: iframe 69 ms (433 ms the first time, the page not yet cached), a page fetched and mounted 25 ms.
In the shell the frame loads during the 0.79 s move instead, which hides it: with the page loading, the room's frames during the move were as even as without (p95 16.7 ms both; slowest frame
of each run 22 to 56 ms against 44 to 89 ms; 5 runs each). The move itself stalls up to 89 ms with nothing loading (the picture it reads back): a separate matter, in the room today.

**The morph, by spike** (a named box in the old state, a named element in the new one, `document.startViewTransition`):

| New element lives | Pairs with the old one? |
|---|---|
| In the room's document (light DOM) | Yes: the box grows from 120×90 to 400×260 |
| Inside a shadow root | **No**: only `::view-transition-old(x)` exists, nothing pairs |
| Inside an iframe, the iframe named | It pairs, but with the whole frame (the box grows to the window): not the object into its counterpart |
| Inside an iframe, a wrapper named, cut to the counterpart's rectangle (the frame offset inside it) | The pair's geometry is right: 120×90 to 400×260, from the page's own pixels |

So shadow DOM is out. The page names its counterpart in its own CSS (`#ledger { view-transition-name: cloudbank }`), so the shell finds it
generically (the element whose computed `viewTransitionName` is the pair's) and measures its rectangle.

**The whole transition, on the real room and CloudBank** (frames paused at 0, 150, 300, 450 and 600 ms; pictures in the owner's notes folder, `frames/sheet.png`).
Today's cross-document transition runs the pair and the cross-fade of the rest of the page together. With one iframe and a clipped wrapper the rest of the page cannot be in the
picture while the pair moves (one frame cannot be drawn in two places): the pair arrives on an empty mat, and the label sheet, bar and tabs come in after, a sequence where today it is one
movement. **Not the same as today.** With two frames of the page during the 0.6 s (a full one in the cross-fade with a hole where the counterpart will land, the clipped one for the pair,
the full one dropped when it ends) the frames match today's at every moment checked. That costs a second load of the page and its scripts for that long.

**Light DOM and the page's stylesheet.** With `styles.css` merely loaded in the room's document, 17,502 pixels of the room (1.35%) change, and
the link layer's boxes go from content-box to border-box and take the page's font and colour: the sheet sets `*`, `html`, `body`, `a`, `button`,
`:focus-visible`, `.sheet`, `.close`, `.btn`. A light-DOM mount must scope it (`@scope`, or the sheet rewritten rule by rule), and the 9 pages' inline
styles and scripts with it.

## The mounts compared

| | Light DOM, scoped | Shadow DOM | Same-origin iframe (recommended) |
|---|---|---|---|
| Morph object to page, and back | Native, pairs | Does not pair (measured) | Matches today's frames with two frames of the page for the 0.6 s (measured), a sequential reveal with one; the way back is the room's own animation |
| What changes in the pages | Their CSS scoped, and their scripts (`site.js`, five inline ones, `radio.js`) given a `mount(root)`/dispose shape | The same, and more (`getElementById`, anchors, `:where(html:not(.motion-ok))`, none work across the root) | Small and the same on all nine: `radio.js` defers to the room's radio, `site.js` starts the books on the shell's signal instead of a 750 ms guess; the shell owns the frame's clicks (below) |
| Page looks as it does standalone | By tests only | By tests only | By construction |
| `terminal.html` (sealed, rewritten outside the repo) | Cannot be mounted | Cannot | Could be framed; stays a real navigation for now |
| Isolation from the room's CSS and scripts, and the other way | Needs care in both directions | Full | Full |
| Scroll, `scroll-padding`, `#fragment`, `scrollIntoView` | The window's, as today | Anchors do not cross the root | The frame's own, as today |
| Page open time, room paused, asked for to painted (a real navigation: 96 to 148 ms) | 25 ms | 25 ms | 69 ms, and hidden in the move |
| Page to page inside the shell | Same-document morph | Same | The frame navigates: no morph unless the shell does it (to test) |
| Keyboard and screen readers | One document; focus and `inert` managed by the shell | Same | A frame with a title; focus enters it; the room is `inert` |
| Memory, besides the room's | One document's | One | A second document (same process, one more heap) |

## Recommendation

**Same-origin iframe over the live room, two frames of the page and a clipped wrapper for the object-to-page morph, and a router in the room's document built on the
Navigation API (`navigate` intercept, one history entry per page, `popstate` where it is missing, real links where neither), with the room
suspended while a page covers it.** The pages stay exactly as they are as static documents at their own URLs: with scripts off, to a crawler, in a new tab,
reloaded, and in the professional home (which loads nothing of this). The mount sits behind one function, `open(href)` / `close()`, so a light-DOM
mount could replace it later if the iframe's page-to-page loss matters.

What stays as a real navigation: `terminal.html`, the professional pages, the plain-home tie, any modified click, any browser without the Navigation
API, a window that stops fitting the room (reload to the page at its own address). The interim `traverseTo` stays for those, and for a page opened straight.
A page opened straight, or reloaded, is a plain page: its "Back to the bench" link is the interim's, then a rebuild if the browser kept nothing.

## The room suspended while a page covers it

One `suspend()`/`resume()`: `draw()` and every room loop stop (the frames all go through one gate, `requestAnimationFrame` replaced by the room's own in the 15 files),
the weather and light's timers wait, Willy's logic and the physics are held and start on a fresh clock (a clamped first step), the fly is put out, the audio goes on
(the radio is the same object all along, no seek, no seam). Resumed after 60 s: no step larger than a normal one, no object thrown. Under reduced motion nothing moves anyway.

## Cross-cutting rules

- **Reduced motion** (`docs/motion.md`): the page just opens, no wrapper morph, the room's way back is skipped as today; the resting state is the visible one, the frame shows at once; the shell asks `reducedMotion()`.
- **Focus and a11y**: the room's link layer is `inert` and the page's frame takes the focus (the page's first heading); closing puts the focus back on the object that opened it; the frame has a `title`; `document.title` follows the page; Escape is not taken (it is the sheet's).
- **History**: opening is `navigation.navigate(url, { history: "push" })` intercepted (`scroll` and `focusReset` manual); Back closes, Forward opens again; Reload loads the page standalone; an external link in a page leaves the document and Back brings it back from the cache or loads the page standalone.
- **`index.html`'s resize handler** reloads when the window stops fitting; with a page open it reloads the page's own address.
- **Speculation rules** prefetch navigations only: the shell's `fetch` of a page needs its own hover prefetch (the frame's load is 69 ms warm).
- **Radio**: one instance. In a frame `radio.js` hands its bar widget to the room's `RADIO` and does not build its own audio.
- **The frame's clicks belong to the shell.** A link in a framed page navigates the frame itself, which is wrong for most of them: a GitHub link (no `target`) would load a site that refuses framing into a blank frame, and "Projects", "Back to the bench" or the bar's `index.html` would build a second room inside the frame. The shell listens to clicks on the frame's document (same origin, capture phase): "Projects" and "Back to the bench" close the page (the way back plays when it is the page the room opened); another playful page swaps the frame (`location.replace` or a fresh frame, never a new joint-history entry, which would fight the router's own); any other origin, and `mailto:`, is sent to the top window, as it leaves the page today; modified clicks, `#fragments` and `target="_blank"` are left alone. A fragment that the page pushes itself (its tabs, the books' contents) adds entries to the joint history inside the frame, so Back undoes those first, as on the page standalone.
- **Memory**: one WebGL context for the visit, where each round trip of today lets the old ones linger (3.4 GB after one). The covered room's 1.6 GB stays: freeing the shadow maps and targets while covered is a later measure.

## Slices (each a small PR, reviewed live, never merged by me)

1. **Suspend/resume** in the room, with its check (frames and CPU about zero while suspended; resume after 60 s; context loss). No visible change.
2. **The shell with one page**: frame, router and history, focus, reduced motion, `radio.js` and `site.js` changes, CloudBank only, behind `?shell` (localhost) until slice 4 made it the default; no morph yet (a cross-fade).
3. **The morphs**: all nine objects and their pages, the wrapper pairing, the way back; terminal stays a navigation.
4. **Links inside pages, deep links, reload, back and forward, fallbacks**; the shell on by default; docs (`docs/homes.md`, `docs/pages.md`).
5. **Retire the interim** only where the new path covers it (it stays for the console and for pages opened straight).

Each slice: new checks in `checks/` and `checks/README.md`, the existing ones green (the known flaky ones named and compared with `main`), pixels compared with
`main` as PR 210 did, and a before/after table taken with the same scripts.

## Tests

`checks/room-shell.py`, on a real GPU: a click opens the page in the frame and the room draws no frame; the address is the page's; Back closes and the way back plays; Forward
opens again; Reload gives the standalone page; a page opened straight is a plain page; reduced motion opens without a morph; focus goes in and comes back; `navigator` without
`navigation` leaves real links; the radio's audio element is the same one across an open and a close, its `currentTime` never goes back; the morph pairs (the
`::view-transition-new(<name>)` animations exist); a frame of the page and the standalone page are the same pixels at 1440×900 in both schemes; scroll gaps over a suspended room against the
page alone; a WebGL context lost with a page open and the room back after. The measures use the same CDP scripts as above.

## Questions for the owner

1. Willy and the physics while a page covers the room: **freeze** (recommended: no CPU or GPU, the page scrolls as if alone, he carries on when you come back) or keep simulating (the room's frames at 94% of the main thread under CloudBank, scroll gaps twice as long).
2. A page opened straight (a typed address, a reload) in a visit to the room: leave it as a plain page, **leaving the rebuild to the interim** (recommended), or build the room behind it at idle so the way back is instant (about 5 s of work and 1.6 GB of GPU while you read).
3. The way back: **keep today's** (the object comes down, the camera goes out; recommended for slice 3) or also a true reverse morph from the page into the object, which a live room allows (a visible change: a screen recording first, then your pick).
4. The mount: **the iframe** (recommended: the pages' look is the page's own by construction, three small script changes shared by all nine, the console can follow; the morph matches today's only with a second frame of the page for 0.6 s, and a move from one page to another inside the shell has no native morph) or the light-DOM mount (native morph, in the same document, page to page too; but the stylesheet scoped, the nine pages' scripts rewritten, checked page by page against pixels, and the console left out).
