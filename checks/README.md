# Checks

Scripts that load the built site in a real Chrome and check what a reader would see. There is
no build and no test runner; each check is one Python file that serves the repo itself, drives
Chrome through the DevTools protocol, prints one line per check and exits non-zero if any
failed.

Run them before merging a change to the room (`room-gl.js`, `gl/`, `willy-gl.js`, or the home's switch in
`index.html`):

```bash
pip install websocket-client
python checks/room-gl-fps.py
python checks/contrast.py
python checks/radio.py
python checks/peek.py
python checks/home-choice.py
python checks/willy-gl.py
python checks/motion.py
python checks/data.py
```

`contrast.py` also needs `pip install pillow numpy`.

A long-lived Chrome may report `prefers-reduced-motion: reduce` (Remote Desktop can leave one
that way until it is fully quit), so every check sets the motion it means, with `b.media(...)`: a check
of motion that forgets it measures a room in which Willy only sleeps.

- `gate.py` — where the owner's tools work (`gl/gate.js`): the switches of the address (`?light`, `?odds`, `?bench`...) and the debug panel (`?debug`) work on localhost and are ignored anywhere else. The site is opened as localhost and as a host that is not local (`live.test`, mapped to the same server): on the second the switches change nothing and `?debug` opens no panel and keeps nothing; on the first they work and the panel opens; a panel kept for localhost is not shown on the live host. Headless; about a minute.
- `room-gl.py` — the room as a three.js scene (#160, ticket 02), the room of a reader who chose it: it
  starts and draws; eleven points of the room (the mat's, the desk's, the walls',
  the floor's, a chair's) land within 1 px of where the CSS room put them (`room-gl-reference.json`, taken from it before it was deleted) at 1280×720, 1366×768, 1440×900,
  1920×1080 and 2560×1080 (and at 1200×1000, bound by width, and at 2560×1440, the largest scale), and again
  after a resize; the old computer, its keyboard and its mouse (#164) are where the CSS room has them,
  nine points of their own frame within 1.5 px at each size, and the chair, the tie on its headrest, the
  window, the shelf, the plant, the radio, the wastebasket, the two books, the mug, the jar, the camera, the pager, the cards and the post (#165 to #167) at theirs, the rack at the desk's back and whole in the window
  (the computer and the post on it are brought 170 px forward in the scene, on the owner's word, `ROOMGL.shifts`: the check takes that off);
  three to five of the seven odds and ends are drawn on a visit (all seven with `?odds`), clear of each other, of every solid thing, and on the desk; the box it keeps for the head is the CSS room's; the
  mat, the desk, a wall and the floor are drawn in their own colours, darker in the dark scheme; without
  WebGL 2 the home is the professional page. Headless (software drawing): seams and look are judged in a
  real Chrome with a GPU.
- `room-gl-light.py` — the room's light in the scene (#160, ticket 10): with the light on the room is lit, with it
  off it is dark (by night; by day the daylight stays in it), the switch's rocker and the visit's memory follow;
  the first load of a visit is dark and the switch clicks it on within about 4 s, and with the scripts stopped the
  dark ends on its own; under reduced motion the room is lit from the start; the window shows the weather it is
  given (`?weather=`) by day and night, a storm's darker; in the dark the screen and the radio's lamp are sources,
  and the screen's light lies on the desk; the poster's words read no worse than in the room lit by day, with the
  light on in both schemes and with it off by day, in every weather (the 4.5:1 of `contrast.py` is of elements; here
  all the words are pictures). The look is judged beside the CSS room on a real GPU.
- `room-gl-loader.py` — the room's outline while the scene is built (`gl/loader.js`): in the page from the start of a visit, drawn by an
  animation, or whole and still under reduced motion; gone once the room is up; none of it on the professional home; and the page
  never without a frame for more than 5 s while it builds (the shaders are compiled ahead, `room-gl.js`).
- `room-gl-return.py` — back to the room from a page it led to (`site.js`, `room-gl.js`): a link to the home is taken as the Back
  button is, so the kept room returns at once and plays its way back, with no new history entry; with no room behind the page
  (the professional home, a page opened straight) the link stays a link.
- `room-gl-clearance.py` — nothing clips through the desk, a wall or another object in any of the opening moves, out or back (the ledger, the agenda, the cards, the pager, the envelope, the jar, the camera, the mug): at every frame a sample of the vertices of what moves (and of what the move adds to the room, the print, the idea, the puddle) is tested against the desk's top, the two walls and the box of every mesh of every other object; no point goes lower than where the object lies at rest (the books lie 1.8 px into the mat; the mug may tip its rim 2.5 px into it), past a wall, or into a neighbour by more than 3 px beyond what it does at rest; each object is measured at 20 frames or more. Points, not surfaces: a thin thing passing through a thin thing is not seen. The mug's spill is kept clear of the toys and odds and ends when they are laid out (room-gl.js `scatter`: a toy under the fallen mug was gone through by 18 px). A visible window; about a minute.
- `room-gl-shell.py` — a page opened over the live room (`gl/shell.js`: the shell, with `?shell`): a click on the ledger plays its move and the page opens in a frame, in the same document (what the room held is still there), one history entry, the page's address and title, the object morphs into the page's counterpart (CloudBank's cover: the pair's box ends as large as it, is the shape of the object from the start) and, back, the counterpart morphs into the object, the page's two frames (the second only shows the pair, out of the tab order and the screen reader's reach); the room held (no frame drawn, its parts inert) and the frame focused; the page's book opens once it is seen, its bar carries the room's one radio, a link to another origin is sent to the top window; "Back to the bench" and Back close it with the way back played, the room's frames in the 1.8 s after at most 120 ms apart, the focus back on the ledger; Forward opens it again; Reload loads the page as a document of its own, with no room; the page in the frame and the page alone are the same picture in both schemes (but the scrollbar's column, which the dark scheme draws darker in the frame); without `?shell` a click is a real navigation; under reduced motion the page opens with no move. A visible window, on a real GPU; about two minutes.
- `room-gl-suspend.py` — the room held while a page covers it (`gl/frames.js`, `ROOMGL.suspend()` and `resume()`): suspended, the room draws no frame, its loops (Willy, the physics, the fly, the light) are held, the main thread is idle (under 10% busy), Willy has not moved; a callback asked for meanwhile runs once after the resume and a cancelled one never (also when cancelled after the resume); resumed after 1 s, 8 s and a minute the first frame comes within 80 ms (9 to 13 ms in most runs, 44 to 58 ms in some after a few seconds held), the frames after it are even (the slowest gap at most 60 ms after 1 s held; after 8 s and 60 s at most 120 ms: some runs have one of 40 to 95 ms a few frames after it, which grows with how long it was held and is in the driver's GL calls, not the room's code, with Willy on much more than without), Willy goes on from where he stood, no error is thrown. A visible window, on a real GPU; about two minutes.
- `room-gl-links.py` — the scene's link layer (#160, ticket 11): the 20 elements the scene has of the CSS room's, a link or a
  button, named as it names them, in its Tab order, with the menu's own page marked and the switch, radio and projector saying
  whether they are on; Tab reaches each once in that order with the keyboard's focus shown (its tag); the mug's tag is the CSS
  room's; pointing at an object lifts it 18 px and shows its tag, leaving takes both away, pointing at nothing shows no tag;
  a click puts the light on and off, changes the neon's colour, turns the tuning knob and goes to the mug's page; with motion
  allowed the lift is eased. The look is judged beside the CSS room.
- `room-gl-moves.py` — the scene's opening moves (#160, ticket 12): for the ledger, the agenda, the cards, the pager and the
  envelope, a click raises the object and makes the room inert, goes to the page within the CSS room's 1.7 s, and a second
  click mid-move is ignored; back, the room starts with it raised and puts it down; the back/forward cache brings the room
  back not inert; a click with a modifier key opens a new tab and moves nothing; under reduced motion the link just opens.
  The camera, the jar, the mug, the rack and the bin go to their pages within the time each takes, and back the room is as it was.
  The morph into the page and the look are judged on a real GPU (headless skips view transitions at random).
- `room-gl-physics.py` — what moves by physics in the scene (#160, ticket 13, slice A): the room is built as colliders; the odds and
  ends on the desk are bodies, asleep and not run until pushed; a ball dropped on the mat comes to rest on it and sleeps; one rolled at the
  agenda does not pass through it; one dropped over Willy's box goes into it; a pencil pushed over the desk's edge falls to the floor and
  `knocked` is said; his paw pushes what it meets; under reduced motion a push moves nothing. The look is judged on a real GPU.
- `willy-gl-play.py` — Willy plays in the scene (#160, ticket 13, slice C): he has a desk to play on; his toys are solid to him and each has a place
  beside it where he can stand; he goes up to a toy, notices it and bats it, and it shows its effect; he rolls onto his back by the yarn; eats
  a treat the bag spilled; pushes one of the odds and ends near the desk's front edge off it, and it falls; taps the mug or the jar, which rocks;
  a toy the reader presses he comes to. (The CSS room's willy-toys.py, willy-fall.py, willy-push.py and willy-prop-actions.py went with it; this one and `room-gl-toys.py` and `room-gl-physics.py` check the scene's.) A few minutes, on a real GPU.
- `room-gl-console.py` — the old computer's console in the scene (#160, ticket 14, the way in): its keyboard (not its screen) is a button only once it waits at its prompt, on, not broken and not in error; pressed,
  "tty" goes down at the prompt a key at a time, a picture of the glass named `crt` is laid over the room, and terminal.html opens and finds the computer on (not its red FATAL
  screen); coming back, nothing is typed, nothing inert and no picture; in error it is not there; a new visit of the session finds the computer on; under reduced motion the page just
  opens, with no keys; a fried computer is cracked, scorched and smoking, will not start, burns red a moment when its switch is pressed and has no keyboard button. A few minutes, on a real GPU.
- `willy-gl-fly.py` — the fly in the scene (#160, ticket 13, the fly): by day, asked for, a fly comes in at the window and flies about the room, drawn all
  the while, on the screen and moving, with its two wings, while he follows it and swats at it and misses, said on the live line; it goes out and none is
  left in the scene; a new visit has none; none by night; under reduced motion nothing of it happens. A few minutes, on a real GPU.
- `willy-gl-keys.py` — Willy types on the old computer's keyboard in the scene: with the computer on at its prompt his paws type lowercase letters, a few at a time, which show at its prompt and are kept for the console (`pc:willy`: only a-z, at most 24, gone when the computer goes off); a key that is not a lowercase letter, or one pressed while it is off, is refused; with the computer off he sits on the keyboard and types nothing. A real GPU, a few minutes.
- `console-willy.py` — the console and Willy's keyboard: what Willy typed before it opened (`pc:willy`) is at its prompt as if typed; Enter on exactly those letters does something small, an edit of one's own takes it away, and other words are the console's as ever; under reduced motion it is one still picture and a line. On localhost (`gl/gate.js`) `terminal.html?debug=fatal|prompt|meow` shows a screen as it is without changing the session and `?debug=type&cmd=<words>` types words at the prompt; on the live host the address changes nothing. Switched off from its own button, the glass behind the shrinking picture is black, not the case's colour. Headless; about a minute.
- `willy-gl-plant.py` — the plant's pot in the scene (#160, ticket 13, slice D): it stands on the shelf as a body of its own and is solid to him;
  he takes a leaf off the plant and brings it down to the desk, where it lies among the odds and ends; he butts the pot off the shelf, and it
  lands, breaks in two pieces, spills its soil in clumps, and the pieces lie still on the desk, the leaves on the big one, known to the room's
  boxes; he is back on the desk; nothing throws; under reduced motion it stays whole on the shelf. A few minutes, on a real GPU.
- `room-gl-speaker.py` — the hanging speaker of the scene (#195): it hangs high in the corner, inside the walls and cut by the frame's top; the old
  computer's speaker is a grille with no button and no slash; pressed, the cable is cut at once with sparks, a second press while it is at it is
  not answered, the sound is gone after the crackle, the ends come apart and settle; pressed again, tape goes on and the cable is whole and the
  sound back; cut again it breaks at the same bead, the tape on the upper end; Enter does it too; the cable starts cut where the sound is kept
  off; under reduced motion it is cut and mended at once with no sparks and nothing runs. The tape is a patch of blue turns with a loose end. The
  volume wheel by it is a slider at 60 % that is dragged, scrolled and moved with the keys, keeps its value for the next visit and has a
  tooltip that says how to use it and the level; the cones pump at a heavy level, with the box still, and are still when it stops and under
  reduced motion. The look is judged on a real GPU.
- `room-gl-toys.py` — Willy's toys in the scene (#160, ticket 13, slice B): `?toys=none` has none and `?toys` all five, each a body asleep with a
  button, the last five of the Tab order, under the pointer where it lies; the yarn pays out a real thread of its own length that lies on
  the desk and goes through nothing, is smaller for it, hangs by it over the desk's edge, and is wound back by a press when all of it is
  out; the crinkle ball hops, the mouse spins, the paper bag is shaken, the treat bag tips and spills up to three treats, which come to rest
  and can be eaten; a key presses a toy; under reduced motion nothing moves, the yarn is laid out and the treats lie round the bag. The
  look is judged on a real GPU.
- `room-gl-photos.py` — the camera's photos in the scene (#160, #192): none is out at the start and none is there to reach; each
  click on the camera takes a photo that About shows, never the same one twice in a row, and back in the room it is pinned and
  is a link to About on itself; a photo picked up opens About on itself, developed, and comes back to its place; what is out
  lasts across a reload of the room; under reduced motion the camera just takes a photo and opens About. The look is judged on a real GPU.
- `room-gl-bench.py` — the modelling workbench (#160, ticket 03), `?bench=<name>`: an object of the room
  alone on a piece of the mat, in the room's light, turning (still under reduced motion). For the mug: it
  stands on z = 0 and is 124 px high; the rim is light china, the coffee dark brown, the mat green round
  it; "Buy me a coffee" is printed in dark letters on the side that faces the camera; the handle is there when
  turned to face it; the turntable turns where motion is allowed and no frame is drawn while it rests under
  reduced motion; a name with markup in it is shown as text; an object that is not there is said so, with the
  list of those that are. The old computer (#164): the case is 368 wide, 280 deep and 320 high on its feet, the
  screen a dark tube, the note yellow with "Write to me" and its line in dark ink; the keyboard is 400 by 136 with
  sixty-four keys and a spacebar and its legends painted; the mouse is 68 by 88 with its cord running 114 px west
  and 260 south; the three together stand where the desk has them and the cord meets the case's east side. The two books (#166): the
  ledger 250 by 330 and 30 thick with its blue cover, the logo's white tile and the dark band across it; the
  agenda 220 by 290 and 24 thick with its green cover, its tile, its elastic and the red bookmark on the mat. The camera (#167): 160 wide and 120 high, eyepiece out of the
  back, lens out of the front, a white plate, a dark glass, a red shutter button; the jar 150 across and 200 high with its
  paper label on the glass; the pager 120 by 78 and 16 high with its dark screen, paper label and the asf colour; the post
  thin on the computer with Cupid's red seal on pink paper; the cards thin on the wall's plane with the front card's violet face. The odds and ends (#168): the seven lie flat, none more
  than 12 thick; Willy's box is 262 across and 90 high with its flap folded out; the cable goes over the desk's back edge
  down to the socket; the neon name and the navigation are real tubes (pale cores in coloured glass on dark boards, and the
  name takes another colour when struck); the poster is paper with the six colours at its foot; the switch is a cream plate. Headless.
- `room-gl-fps.py` — the room keeps pace with a 60 Hz display while Willy walks, in both schemes, with
  its light on and off, with the radio playing and with the computer on; he rests between walks, so a sample is taken
  again until he has walked through enough of it. It draws without vsync, so it measures what a
  frame costs. It opens a visible window, since a hidden one throttles its frames: leave it in
  front until it closes; a few minutes. The white square crossing the desk in that window is the check's own, there
  so every frame is drawn again; the site has no such thing.
- `contrast.py` — the professional home and every page in `pro/`, whole, in both schemes, every text
  the reader can see clears 4.5:1 against what is really behind it (it measures pixels, drawing each text with and
  without its ink at four times the density), failing a page that shows nothing to measure, and each page's
  accent-bordered buttons and Donate's services at 3:1 against the ground, and each service's
  icon at 3:1 against its colour. Headless; about four minutes.

- `radio.py` — the radio is off at first with nothing fetched; outside a visit to the room the
  pages carry no radio, and in one every page's bar carries it, off; switched on by its knob in
  the room it plays the tuned station at 0.4; the
  next station is fetched only once tuned in; on the next page it carries on where it would be
  by now; in the console it is quiet and back out it carries on from where it stopped; the radio
  in a page's bar stops it, starts it and changes station; About credits every track; out of the room while it plays, every page still carries the radio that
  stops it. A visible window with autoplay allowed.
- `peek.py` — Willy peeking in on the professional home: a mouse turns his eyes and head; close
  to his face or onto "Step into the room" he swats once, then not for 5 s and not again while
  the mouse stays; a click through the raised paw still opens the room; the keyboard focus on the
  link gets one swat and no eye-following; under reduced motion, for a touch and on a phone
  nothing of him moves; at 1120×740, the smallest window that holds the room, he shows, and
  at 960×800 and on a phone in landscape (915×412, touch) he does not. Headless; about half a minute.

- `home-choice.py` — which home a reader gets: a first visit gets the professional page, with the way into the room;
  Step into the room chooses the room, and it is remembered on the next visit; below the room's smallest scale
  (1100×640), on a phone and with `?room=0` it is the professional page, with no way in; `?room` leaves a clean
  address; the window narrowing gives way to the professional page and widening brings the scene back; the tie
  opens the plain home, which a reload keeps. Headless; about a minute.

- `willy-gl.py` — Willy in the scene (#169, `?willy`): no canvas of his own (the page's one canvas
  is the scene's); the computer hides him where it stands in front of him (not one px of him changed
  in its outline), he covers it where he stands in front; his shadow darkens the desk and nothing
  lightens; his surfaces are the scene's (desk, cushion, shelf, the computer's top, the floor, the chair's seat); under reduced
  motion he sleeps on the cushion, in the dent it has taken, and his button, labelled, is round where he lies, last in the Tab
  order, and Enter on him is answered by the live line; with motion he moves about, is always on
  a surface or over a low thing, and never goes into anything solid (the outlines of the scene's own
  things); he goes from the desk to the floor and back by jumps whose feet never go under the desk, and
  explores the floor keeping out of the chair, the wastebasket and the legs; he gets up on the chair's seat by a jump, sleeps on it
  (it gives under him and comes back up once he has gone), and stands against the back to sharpen his claws, facing it, a paw's reach from it. The toys, what falls, the plant and the fly have their own checks (`room-gl-toys.py`, `room-gl-physics.py`,
  `willy-gl-play.py`, `willy-gl-plant.py`, `willy-gl-fly.py`). The checks of the CSS room's Willy went with it and have no check of the scene's own:
  his box, keeping out of the objects that are links (`willy-way.py`), the old computer's keyboard and the desk's edge,
  his sounds, his pet, and "never flips" on a clock of 1/60 s a frame. Headless; about two minutes.

- `motion.py` — the reader's choice to animate anyway (`motion.js`), under reduced motion: with
  no choice the footer's button offers it and nothing of Willy's peek moves; clicked, it is pressed,
  stored and says so, and he follows the mouse and swats at once; on the next load it is still on,
  and clicked again he is still at once; without reduced motion there is no button and he moves as
  before. The button is 44 px tall, with a focus ring, inside the window, on the home and on the
  professional pages, in both schemes at 1280 and 375 wide. A playful page morphs into the next
  only with the choice; in the room, with it, Willy walks and the cards play their move, and
  without it he sleeps and they just open their page. A choice made in another tab is followed
  at once; where storage refuses it, it holds for the page and says so. With `motion.js` blocked,
  as on a stale cached page, no page throws, `site.js` still runs, there is no button and reduced
  motion holds. And every reduced-motion rule (`:not(.motion-ok)`) and script, in every folder,
  goes through the choice. A visible window, like `room-gl-fps.py`; about three minutes.

- `data.py` — no browser, and run it after any change to `data/projects/` or to a page's
  facts: every page is what `python tools/sync.py` would write from the data, every data file
  has its fields and they are well formed (plain text without tags or entities, only the
  inline tags in the markup fields, no unknown placeholder, accents in `:root`, marks and
  screenshots on disk at their real size, one primary link on each label sheet), every page
  has each block it is meant to have, once, and the facts still written by hand agree with the
  data: the licence in each page's prose, the stack tables, a data screenshot's alt, size and
  caption (shown on its own page unless `pro_only`), CloudBank's fallback version, the links
  beyond the label sheet, and the names the scene's link layer takes from the home's `.room-data`. A version GitHub publishes (`release`) has
  a well-formed source, a `prerelease` flag where `{release}` shows it, and one changelog link;
  `site.js` writes the stage in `sync.py`'s words. A professional page's `facts` are a list of
  `{label, value}`. Every project has its professional page,
  `pro/<id>.html`, with its own title and its curated screenshots, and neither those pages nor
  the professional home link to a playful page, and every link out carries `rel="noopener"`.
  Each has the site's nav, its own page marked. `data/pages/about.json` and `donate.json` are
  well formed, with the photo on disk at its real size; About lists every project once and
  says nothing of the person that the playful About does not; Donate names no project. A second.

The room's window shows Pesaro's weather from Open-Meteo, asked once and kept for 15 minutes
in `sessionStorage` (`weather`). For a check or a screenshot, `?weather=` forces a state without
asking: `<look>-day` or `<look>-night`, the look one of `clear`, `partly`, `overcast`, `fog`,
`rain`, `snow` and `storm` (e.g. `rain-night`), with `&wind=1` for a windy one. It holds
for that load only and is never stored; any other value is ignored and the window asks as usual.
To see the window without weather, as when the service fails, block
`api.open-meteo.com` (`Network.setBlockedURLs`).

`cdp.py` is the driver (Chrome comes from `CHROME`, or the usual Windows path), and
`serve.py` the server: fresh on every load or reload (going back may bring back the page as
it was left), byte ranges, nothing logged.
`python checks/serve.py` serves the site on its own, for looking at it by hand.
