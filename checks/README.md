# Checks

Scripts that load the built site in a real Chrome and check what a reader would see. There is
no build and no test runner; each check is one Python file that serves the repo itself, drives
Chrome through the DevTools protocol, prints one line per check and exits non-zero if any
failed.

Run them before merging a change to the room (`room.js`, `room.css`, or the home's switch in
`index.html`):

```bash
pip install websocket-client
python checks/framing.py
python checks/fps.py
python checks/contrast.py
python checks/moves.py
python checks/photos.py
python checks/radio.py
python checks/dark.py
python checks/peek.py
python checks/willy-flips.py
python checks/willy-pet.py
python checks/willy-gl.py
python checks/willy-way.py
python checks/willy-props.py
python checks/willy-fall.py
python checks/willy-push.py
python checks/willy-prop-actions.py
python checks/willy-box.py
python checks/willy-fly.py
python checks/willy-sound.py
python checks/willy-plant.py
python checks/willy-toys.py
python checks/motion.py
python checks/data.py
```

`contrast.py` also needs `pip install pillow numpy`.

A long-lived Chrome may report `prefers-reduced-motion: reduce` (Remote Desktop can leave one
that way until it is fully quit), so every check sets the motion it means, with `b.media(...)`: a check
of motion that forgets it measures a room in which Willy only sleeps.

- `framing.py` — a first visit to the home gets the professional page, with its way into the
  room; "Step into the room" shows the room and the choice holds on the next visit; every link,
  button and word in the room is inside the window at 1280×720, 1366×768, 1440×900, 1920×1080
  and 2560×1080, and the walls and floor fill it to the corners; a window too small for the room
  and a phone get the professional page, with no way in; `?room=0` turns the room off and
  `?room` back on; `?room` leaves a clean address, and the tie on the chair opens the professional
  home at one, which a reload keeps; nothing on the desk moves when the fonts arrive after the
  first frame.
  Headless. The other checks reach the room through `?room`, which chooses it.
- `wip.py` — while the room is rebuilt (#160): a reader who chose the room, in a window that holds it,
  gets the work-in-progress page (a heading, what is done, "Back to the plain version") and not the
  room; the way back shows the professional home and takes the choice back; `?roomdev` keeps the way to
  the room being built (`room-dev` in `localStorage`, which every other check sets for itself through
  `cdp.py`; `?roomdev=0` takes it away); a phone gets the professional page. Headless.
- `room-gl.py` — the room as a three.js scene (#160, ticket 02), reached with `?roomgl` (`room-gl` in
  `localStorage`; `?roomgl=0` takes it away): it
  starts and draws, and the CSS room does not; eleven points of the room (the mat's, the desk's, the walls',
  the floor's, a chair's) land within 1 px of where the CSS room puts them at 1280×720, 1366×768, 1440×900,
  1920×1080 and 2560×1080 (and at 1200×1000, bound by width, and at 2560×1440, the largest scale), and again
  after a resize; the old computer, its keyboard and its mouse (#164) are where the CSS room has them,
  nine points of their own frame within 1.5 px at each size, and the chair, the tie on its headrest, the
  window, the shelf, the plant, the radio, the wastebasket, the two books, the mug, the jar, the camera, the pager, the cards and the post (#165 to #167) at theirs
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
  The camera, the jar, the mug and the bin go to their pages within the time each takes, and back the room is as it was.
  The morph into the page and the look are judged on a real GPU (headless skips view transitions at random).
- `room-gl-physics.py` — what moves by physics in the scene (#160, ticket 13, slice A): the room is built as colliders; the odds and
  ends on the desk are bodies, asleep and not run until pushed; a ball dropped on the mat comes to rest on it and sleeps; one rolled at the
  agenda does not pass through it; one dropped over Willy's box goes into it; a pencil pushed over the desk's edge falls to the floor and
  `knocked` is said; his paw pushes what it meets; under reduced motion a push moves nothing. The look is judged on a real GPU.
- `willy-gl-play.py` — Willy plays in the scene (#160, ticket 13, slice C): he has a desk to play on; his toys are solid to him and each has a place
  beside it where he can stand; he goes up to a toy, notices it and bats it, and it shows its effect; he rolls onto his back by the yarn; eats
  a treat the bag spilled; pushes one of the odds and ends near the desk's front edge off it, and it falls; taps the mug or the jar, which rocks;
  a toy the reader presses he comes to. What the CSS room's
  willy-toys.py, willy-fall.py, willy-push.py and willy-prop-actions.py check stays checked there. A few minutes, on a real GPU.
- `room-gl-console.py` — the old computer's console in the scene (#160, ticket 14, the way in): its keyboard (not its screen) is a button only once it waits at its prompt, on, not broken and not in error; pressed,
  "tty" goes down at the prompt a key at a time, a picture of the glass named `crt` is laid over the room, and terminal.html opens and finds the computer on (not its red FATAL
  screen); coming back, nothing is typed, nothing inert and no picture; in error it is not there; a new visit of the session finds the computer on; under reduced motion the page just
  opens, with no keys; a fried computer is cracked, scorched and smoking, will not start, burns red a moment when its switch is pressed and has no keyboard button. A few minutes, on a real GPU.
- `willy-gl-fly.py` — the fly in the scene (#160, ticket 13, the fly): by day, asked for, a fly comes in at the window and flies about the room, drawn all
  the while, on the screen and moving, with its two wings, while he follows it and swats at it and misses, said on the live line; it goes out and none is
  left in the scene; a new visit has none; none by night; under reduced motion nothing of it happens. A few minutes, on a real GPU.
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
- `room-gl-bench.py` — the modelling workbench (#160, ticket 03), `?roomgl&bench=<name>`: an object of the room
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
- `fps.py` — the room keeps pace with a 60 Hz display while Willy walks, in both schemes, with
  its light on and off, with the radio playing and with the computer on; he rests between walks, so a sample is taken
  again until he has walked through enough of it. It draws without vsync, so it measures what a
  frame costs. It opens a visible window, since a hidden one throttles its frames: leave it in
  front until it closes; a few minutes. The white square crossing the desk in that window is the check's own, there
  so every frame is drawn again; the site has no such thing.
- `contrast.py` — with the room's light on, every text the reader can see clears 4.5:1 against
  what is really behind it, in both schemes; with the light off, the night is a view the reader
  chose and only the neon navigation has to. It measures pixels, drawing each text with and
  without its ink at four times the density. Then the professional home and every page in
  `pro/`, whole, in both schemes, failing a page that shows nothing to measure, and each page's
  accent-bordered buttons and Donate's services at 3:1 against the ground, and each service's
  icon at 3:1 against its colour. Headless; about four minutes.

- `moves.py` — each project object is clicked with the mouse, and a second click lands
  elsewhere mid-move: the first click's page opens within about 1.6 s and at 60 fps or more,
  the pair's name is on both pages and no name is used twice, and back on the room the object
  is put down and the page answers. Ctrl-click and reduced motion play no move. A visible
  window, like `fps.py`, drawing without vsync, so the frame rate it reports is what the frames
  cost and not the display's own: on a 90 Hz display a 12 ms frame would read as 45 fps. It
  also comes back by a link, not the cache, where the room is shown while it still loads, and
  no frame of that morph or of the put-down after it takes over 100 ms.
- `photos.py` — the camera takes a photo, never the same twice running, and About shows it
  developing; back in the room it lands in its place with the morph, by the cache and by a
  link; picked up it opens About on itself, developed, and lands in the same place; taken
  again it leaves its place; under reduced motion it still goes there; About reached another
  way shows the visit's last photo; a pinned photo is a labelled link with a focus ring; and
  with all seven out, each is inside the window and clear of the name, the poster's words and
  the window at every size. A visible window, like `moves.py`.

- `radio.py` — the radio is off at first with nothing fetched; outside a visit to the room the
  pages carry no radio, and in one every page's bar carries it, off; switched on by its knob in
  the room it plays the tuned station at 0.4 and its projector shows the track on the wall; the
  next station is fetched only once tuned in; on the next page it carries on where it would be
  by now; in the console it is quiet and back out it carries on from where it stopped; the radio
  in a page's bar stops it, starts it and changes station; About credits every track; every
  station's words on the wall are inside the window at every size; clicking the projector caps
  it for the visit; out of the room while it plays, every page still carries the radio that
  stops it. A visible window with autoplay allowed.
- `dark.py` — the first load of a visit is dark, the neon name striking, the room busy and its
  switch off, until the switch clicks the light on within about 4 s, in both schemes; later
  loads show the room at once with its light as left; the switch pressed in the dark puts the
  light on at once; under reduced motion it is lit from the
  start; and with whatever holds the light never letting go and the page's scripts stopped
  once the room is up, the dark still ends on its own. A visible window.

- `peek.py` — Willy peeking in on the professional home: a mouse turns his eyes and head; close
  to his face or onto "Step into the room" he swats once, then not for 5 s and not again while
  the mouse stays; a click through the raised paw still opens the room; the keyboard focus on the
  link gets one swat and no eye-following; under reduced motion, for a touch and on a phone
  nothing of him moves; at 1120×740, the smallest window that holds the room, he shows, and
  at 960×800 and on a phone in landscape (915×412, touch) he does not. Headless; about half a minute.

- `willy-flips.py` — Willy never flips over: his body turns at most 45 degrees between two frames
  and he leans at most 35, on the desk, on the books and the pager he walks over and across their
  edges. First a sweep on the review page at 60 fps, in the middle of each of those and at the
  middle of each edge, facing along it and across: he turns on the spot both ways, lies down, sits
  and sleeps and gets up again, and walks over the edge and back. The sweep is the gate: it is the
  same every run. Then 90 s of the room as a reader sees it (`python checks/willy-flips.py 600`
  watches ten minutes), on a clock that moves 1/60 s a frame however slowly the browser draws,
  every frame measured and each failing frame printed with its clip and where he was. Whether he
  comes upon a book there is chance, so a pass there proves little; a browser that cannot show
  that much of it in four times as long prints `slow`, too slow to judge, and does not fail.
  Headless; about five minutes.

- `willy-pet.py` — petting Willy: his button is labelled "Willy. You can pet him!", Tab reaches
  him as the last stop and the next Tab leaves the page's stops; under reduced motion he stays
  still and silent until petted, Enter on him and a click on him are answered by the polite live
  line, a click elsewhere is not, and his label never changes; with the choice to animate anyway
  he is petted four times mid-action, the line speaks each time and nothing throws. Headless; about
  a minute.

- `willy-gl.py` — Willy in the scene (#169, `?roomgl&willy`): no canvas of his own (the page's one canvas
  is the scene's); the computer hides him where it stands in front of him (not one px of him changed
  in its outline), he covers it where he stands in front; his shadow darkens the desk and nothing
  lightens; his surfaces are the scene's (desk, cushion, shelf, the computer's top, the floor, the chair's seat); under reduced
  motion he sleeps on the cushion, in the dent it has taken, and his button, labelled, is round where he lies, last in the Tab
  order, and Enter on him is answered by the live line; with motion he moves about, is always on
  a surface or over a low thing, and never goes into anything solid (the outlines of the scene's own
  things); he goes from the desk to the floor and back by jumps whose feet never go under the desk, and
  explores the floor keeping out of the chair, the wastebasket and the legs; he gets up on the chair's seat by a jump, sleeps on it
  (it gives under him and comes back up once he has gone), and stands against the back to sharpen his claws, facing it, a paw's reach from it. The toys, what falls, the plant, the old computer's keyboard and sounds, the objects that
  are links and "never flips" on a clock of 1/60 s a frame are not yet in the scene: their checks
  (`willy-toys.py`, `willy-fall.py`, `willy-push.py`, `willy-plant.py`, `willy-prop-actions.py`,
  `willy-fly.py`, `willy-way.py`, `willy-props.py`, `willy-sound.py`, `willy-flips.py`, `willy-box.py`)
  stay as they are and keep checking the CSS room until the scene is the room. Headless; about two minutes.

- `willy-way.py` — Willy never in the way: sent to sit on the CloudBank ledger (through the
  room's `willy` hook, as he would go on his own), it is said on the live line and a click on him
  there reaches the ledger's link; focusing the ledger gets him up at once and off it, three times
  of three, and while it has focus he never settles on it; the pointer resting on it moves him off
  at least twice in six (seven in ten, by chance); clicked three times in 5 s he moves away, and
  clicked five times he leaps off the desk's front edge to the floor, goes out of the window and
  is back on the desk after more than 15 s, each said on the line. Headless; about three minutes.

- `willy-props.py` — Willy and the computer and the desk's front edge, each action asked of him
  through the room's `willy` hook (`act`), as he would choose it on his own: with the computer
  never on he stays off its top; on, he sleeps on its warm top and gets down again by himself;
  on the keyboard his paws type after the prompt only punctuation and spaces, 24 at most, and
  when the reader uses the computer the prompt shows only what the reader types; behind the
  monitor, focused, his focus ring goes round only what shows of him; at the front edge he sits
  along it, no more than 120 px from it, the last bone of his tail below the edge on the screen.
  Each is said on the live line. Headless; about four minutes.

- `willy-fall.py` — what falls in the room: cannon-es is in `vendor/` with its licence, under
  100 KB gzipped; each visit draws three to five of the seven odds and ends, and `?odds` shows all
  seven; before a push the physics does not run and every body sleeps; the eraser pushed over the
  desk's front edge falls, its element following its body by `matrix3d`, and is taken out of the
  room once out of the frame, while the coin stays where it was, asleep, and the physics stops;
  under reduced motion a push is refused and nothing falls; nothing throws. Through the room's
  `fall` hook (`push`, `state`), as Willy will push things in 72-B. Headless; about a minute.
- `willy-push.py` — Willy pushes things (#72-B), each action asked of him through the room's `willy`
  hook: he paws an odd or end towards the desk's edge until it goes over, and the live line says so
  (with a look at the reader first now and then); he taps the mug or the jar, which wobbles and
  stays where it is; he brings a leaf off the plant, which then lies on the desk among the odds and
  ends, once a visit; three things at most go over the edge in a visit; under reduced motion
  nothing is pushed. A visit whose odds and ends lie nowhere near an edge has nothing for him to
  push, so the check opens a new visit, up to eight times. Headless; several minutes.
- `willy-prop-actions.py` — Willy and the room's props (#70-E), each action asked of him through the
  room's `willy` hook and said on the live line: he sniffs the mug and dips his face in it, paws at
  a page of the ledger or the agenda, lies down on a book, lies against the camera, naps where the
  sun falls on the desk (by day), and stares up at the neon sign from the shelf. A visit may have
  no room for one, so each is asked up to three times, with a new visit between; under reduced
  motion none of it happens; nothing throws. Headless; several minutes.
- `willy-box.py` — Willy's box (#70-E): a cardboard box stands open on the desk, solid to the odds
  and ends and to what falls, but not low enough to walk over, with none of them inside it. Asked
  for, he goes up to it from the side, hops over its wall and sits in it (`sit in his box`) or lies
  in it (`lie in his box`), facing the reader, says "Willy hops into his box.", then hops out and
  walks off; under reduced motion none of it happens; nothing throws. Headless; several minutes.
- `willy-fly.py` — the fly and the fur (#70-E): by day, asked for (`watch a fly`), a fly comes in at
  the window and flies about the room, drawn over it on the screen all the while and always on it,
  moving, while Willy follows it and swats at it and misses, said on the live line; then it goes out
  and none is left. None by night. Asked to loaf, he leaves a little fur where he lies down; a new
  visit has none, and no fly. Under reduced motion none of it happens; nothing throws. Headless;
  a few minutes.
- `willy-sound.py` — the room's sound effects (#72-C): the old computer has a labelled speaker button
  that mutes them, in the console's own setting (`pc:mute`) and kept by a new visit, with the radio
  left to its own switch; Willy's mew and the thud of something fallen off the desk go through the
  same effects (each counted as it is asked for, not heard), which wait until the reader has pressed
  or typed; under reduced motion he makes none; nothing throws. Headless; a minute or two.
- `willy-toys.py` — his toys (#70-C): two to four a visit (`?toys` for all five, `?toys=yarn,bag` for
  those), each a labelled button inside the window, none on another, round which he walks and not over;
  pressed, by a click or by Enter, each shows its effect for a moment and says so on the live line, the
  treat bag spills three treats where he can come to them; asked to, he bats a toy, rolls on his back
  with the yarn and eats a treat; a toy the reader presses he may come to; under reduced motion the
  effect is shown, still; nothing throws. Headless; several minutes.
- `willy-plant.py` — the plant knocked off the shelf (#72-C): asked to, he butts it off its end; the pot
  lands on the desk with a crack, comes to rest on its side with its leaves on it, spills its soil, and
  is one of the room's solids where it lies (his routes are measured again); no leaf can be brought from
  a plant that has gone; under reduced motion it stays on the shelf; nothing throws. Headless; a few
  minutes.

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
  goes through the choice. A visible window, like `fps.py`; about three minutes.

- `data.py` — no browser, and run it after any change to `data/projects/` or to a page's
  facts: every page is what `python tools/sync.py` would write from the data, every data file
  has its fields and they are well formed (plain text without tags or entities, only the
  inline tags in the markup fields, no unknown placeholder, accents in `:root`, marks and
  screenshots on disk at their real size, one primary link on each label sheet), every page
  has each block it is meant to have, once, and the facts still written by hand agree with the
  data: the licence in each page's prose, the stack tables, a data screenshot's alt, size and
  caption (shown on its own page unless `pro_only`), CloudBank's fallback version, the links
  beyond the label sheet, and the room's jar label. A version GitHub publishes (`release`) has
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
