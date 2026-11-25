# WebSentinel — Presses on Frames While Inspecting (F28)

**Date:** 2026-11-25
**Status:** Accepted 2026-11-25 by the maintainer ("approved, and go with
the choices you've recommended"): option A, a clear WebSentinel layer over
each frame while Inspect Mode is on, redrawn every animation frame (§3),
and §4's option A, the replaced line.

**What was found.** With Inspect Mode on, a press inside a frame reaches
the frame's page. On bbc.com, an Inspect press on the advertisement above
the header activated the ad (the maintainer, 2026-11-25). On the frames
fixture, `u5`'s and `u6`'s frame link took the tab to another page
(decision 0018's step 5 check). That's flag F28 in
`docs/integration-review.md`. Inspect Mode exists to "Inspect the element
without activating the element" (Lesson 10.7.3 §2), and on real sites
advertisements are usually frames. The maintainer: the gap shouldn't be
left as it is.

**Why it needs a decision:** it changes extension files and adds
WebSentinel elements to the page while Inspect Mode is on. It also changes
what decision 0007 §10 leaves out: a press on a frame is no longer the
frame page's.

---

## 1. What happens now

Inspect Mode's press guard runs in the top document only (no
`all_frames`). A press over a frame is the frame's own document's event, so
the guard never sees it: the frame's page gets it, nothing is selected, and
the frame takes focus (decision 0023 then gives focus back). Decision
0023 §4 added a line to the panel's opening instructions saying so.

## 2. What was measured

Headless Brave 156 (Chromium 156.0.8078.74), the extension's real content
scripts in an isolated world behind a stub `chrome`, on the frames fixture
from the maintainer's server (read only), 2026-11-25. A prototype in the
scratchpad added the layers. The press was a trusted mouse press at each
state's aim (the frame's middle, Button A under `f4` to `f9`'s frame, or
the link inside `u5`'s and `u6`'s frame). The page counted the frame's
"clicked" messages and the window's `blur` (focus going into a frame), and
the tab's address was read after 800 ms.

| State | Inspect Mode off | On, as built | On, with the layers |
| --- | --- | --- | --- |
| `v4`, `f4`, `f6`, `f9` | the frame reported the click | the frame reported the click; nothing selected | no click reached the frame, no `blur`; the frame element selected |
| `v5`, `f8` (no script to report) | focus went into the frame | the same; nothing selected | no `blur`; the frame element selected |
| `u5`, `u6` (a link to the top) | the tab left for the landing page | the tab left | the tab stayed; the frame element selected |

**Frames that change while Inspect Mode is on,** on `v4`:

| Case | Layers redrawn on hover, scroll and resize | Layers redrawn every animation frame |
| --- | --- | --- |
| The page scrolled 60 px | caught, frame selected | caught, frame selected |
| A frame added after Inspect Mode started (pressed 1.2 s later) | the frame got the press | caught, the new frame selected |
| The frame moved 520 px (a CSS transform), pressed 1.2 s later | the frame got the press | caught, frame selected |

With redraws on hover only, a pause of 150 or 400 ms between moving the
pointer onto the frame and pressing didn't help: the top document got no
hover event when the pointer went straight onto the frame (the redraw
count didn't change), so nothing moved the layer. Redrawn every animation
frame, the prototype redrew about 60 times a second while Inspect Mode was
on.

**Not measured:**
- the cost on a heavy page;
- scrolling with the wheel over a layer;
- frames inside a shadow root;
- frames in the browser's top layer (a modal dialog, full screen);
- Brave with real presses;
- real advertisements.

## 3. The change (option A, as chosen)

A new classic script, `inspect/frame-shields.js`, in the manifest entry
before `inspect/inspect-controller.js`, which starts and stops it:

1. **While Inspect Mode is on,** each `<iframe>`, `<frame>`, `<object>` and
   `<embed>` in the top document gets a layer:
   - an empty `<div>` appended to the document element and registered as
     WebSentinel's own (`markExtensionElement()`), so scans, hover,
     "Under this spot" and the hit tests leave it out, as they leave out
     the panel (decision 0020);
   - over the frame's box, transparent and taking presses
     (`pointer-events: auto`), with inline `!important` styles as the
     highlights have;
   - placed one below the highlights and the panel, so they stay on top.
2. **Redrawn every animation frame** while Inspect Mode is on (§2's
   measurement). Each frame:
   - the frame elements are read (live element lists);
   - each one's box is read;
   - a layer is moved only when its frame's box changed;
   - a removed frame takes its layer with it.

   When Inspect Mode stops, the layers go and the loop ends. Outside
   Inspect Mode nothing runs.
3. **A press on a layer** is cancelled like every press, by the press
   guard. What it selects is what the browser's hit test finds at that
   point, leaving out WebSentinel's own elements (`pageElementAt()`,
   decision 0020). Usually that's the frame element itself. Where the
   page puts something over the frame, it's that. Hover is mapped the
   same way. The panel then shows the frame as it already can: "A different
   site", its address, its findings (decision 0007 §10's "Selecting an
   iframe inspects the iframe element").
4. **What it reads:** the frame elements' boxes, in the top document only.
   Nothing inside a frame. Nothing is kept or sent.

**Choice: how often to redraw.**
- **Every animation frame (recommended):** measured to catch frames added
  or moved after Inspect Mode starts.
- **On hover, scroll and resize only:** less work, but measured to miss
  both cases.

## 4. The panel's line (the maintainer's choice)

Decision 0023 §4's sentence, "Clicks inside a frame (a page shown within
this page) aren't stopped: that page still gets them.", would no longer be
true.

- **A (recommended), replace it:** "A click on a frame (a page shown within
  this page) inspects the frame, not the page inside it." It says what
  happens, and that the frame's contents aren't inspected.
- **B, drop it:** "Click an element to inspect it. Press Esc to stop." The
  person isn't told that a frame's contents can't be inspected.

## 5. What changes for the person

- **With Inspect Mode on,** a press on an advertisement or any other
  frame selects the frame, and the frame's page gets nothing: no
  activation, no navigation, no focus.
- **A frame drawn nearly invisible over the page** (`f8`, opacity 0.02)
  becomes what a press selects, where the browser would send the click,
  and "Under this spot" still lists the controls beneath. That is the case
  Inspect Mode most needs to show.
- **While inspecting,** a frame's page doesn't react to the pointer: no
  hover effects, and scrolling over it is expected to scroll the page
  instead (not measured).
- **Inspect Mode off:** nothing changes.

**Known gaps** (none measured):
- a frame inside a shadow root gets no layer, since the element lists
  don't reach into shadow roots;
- a frame in the browser's top layer is drawn above every layer;
- a frame that moves is uncovered until the next animation frame;
- the page can see the layers, as it sees the panel (F6).

## 6. Hard boundaries

1. **Secrets:** nothing is read from a frame or a field; only frame
   elements' boxes.
2. **Local only:** nothing is stored, logged or sent.
3. **No permission,** no `all_frames`, no script in frames. The manifest
   changes only to list the new file in the existing entry. The permission
   ledger is unchanged.
4. **Claims:** §4's line says what Inspect Mode does, not what a frame
   does.

## 7. Testing

- **Node:**
  - the content-script sandbox gets frame elements with boxes and an
    animation-frame queue the test runs by hand;
  - tests: a layer for each frame tag when Inspect Mode starts; none
    outside it; the layers removed when it stops; a moved frame's layer
    moved on the next frame, and an unmoved one not rewritten; an added
    frame covered, a removed one uncovered;
  - a press on a layer selects the page's hit-test answer, and the
    page's listeners hear nothing;
  - hover over a layer highlights the hit-test answer;
  - the layers are left out of scans, hit tests and "Under this spot".
- **The frames fixture:** the 8 states where an Inspect press reaches a
  frame (`v4`, `v5`, `f4`, `f6`, `f8`, `f9`, `u5`, `u6`) change their
  Inspect predictions, from "goes to the frame" to "selects the frame".
  They're written before the first run and hashed, with
  `tests/frames-page.test.js`. The page's explanation lines change with
  them. This is a change of behaviour the decision makes, not an edit to
  make a state pass.
- **Mutation checks,** hashed first: no layers; layers without
  `pointer-events`; a press on a layer selecting the layer; redraw on
  scroll only; layers left after Inspect Mode stops.
- **The headless page-only check** again, with the built code: §2's two
  tables.
- **Brave:**
  - the 8 states with Inspect Mode on: nothing reaches the frame, and the
    frame is selected;
  - `u5` and `u6`: the tab stays;
  - Esc still stops Inspect Mode (decision 0023);
  - "Under this spot" on `f4`;
  - Inspect Mode off: unchanged;
  - bbc.com: a press on an ad selects the ad's frame and doesn't
    activate it.

## 8. Alternatives

- **B, one layer over the whole window:** every press and hover would
  need a hit test. Selection would lose the page's open shadow roots
  (`composedPath()`), and the page's own scroll areas wouldn't scroll
  while inspecting.
- **C, the press guard in every frame** (`all_frames`): a script in every
  third-party frame, always, against "minimum necessary", and messages
  between frames.
- **D, `pointer-events: none` on frames:** it changes the page's styles,
  and frames vanish from the hit tests the overlay rule depends on.
- **Within A, watching for added nodes and resizes** instead of every
  frame: a `MutationObserver` and a `ResizeObserver` don't see a frame
  move without changing size, as the transform did in §2.

Lesson 10.7.3 §3 asks for "the least intrusive mechanism that achieves the
goal, and only while Inspect Mode is actually enabled". The layers exist
only while Inspect Mode is on, change none of the page's elements, and are
the only option measured to stop the press without a script in frames.

## 9. Still out of scope

- **Inspecting inside a frame:** its contents stay unreachable from the
  top document (decision 0007 §10; Lesson 10.7.3 §11).
- **Frames in shadow roots and in the top layer** (§5).
- **Keyboard activation while inspecting** (decision 0007 §10).

---

## Build notes, 2026-11-25

- **The change, as §3 and §4 A describe:**
  - `inspect/frame-shields.js` (new) lays the layers while Inspect Mode is
    on, from live lists of the four tags. It redraws them every animation
    frame, writes a layer only when its frame's box changed, and places
    it as the highlights are placed (on the page, or fixed in a
    fixed-position ancestor);
  - `inspect/inspect-controller.js` starts and stops the layers with
    Inspect Mode. It counts a layer as the page, not WebSentinel's UI, for
    the press guard, and maps a press or hover on a layer to
    `pageElementAt()` at that point;
  - `inspect/press-guard.js` passes the hover point;
  - `inspect/panel.js`'s line is §4 A's;
  - the manifest lists the file before the controller. The prototype
    measured in §2 had used the controller's hooks instead; the
    controller calls the layers directly, so it loads before.
- **Tests, set up first:** the sandbox's fake document gained
  `getElementsByTagName` (the browser's `Document` has it). Without it,
  the change made 259 tests fail on the missing method. The change was
  written before the tests, and none of the new or changed tests ran
  before the predictions were hashed.
- **Predictions,** hashed with the seven test and fixture files
  (SHA-256 of the predictions beginning `f44ffd1a`, 2026-11-25 17:41:09
  UTC):
  - **positive control:** on `main`'s extension files, 19 failed (10 of
    the 12 new layer tests, the panel's line, the 8 frame states), and
    1650 passed, as predicted;
  - **with the change,** 1669 of 1669 pass (1649 before; 12 new in
    `tests/inspect-frame-shields.test.js` and 8 in
    `tests/frames-page.test.js`). The frames fixture's 8 states changed
    their Inspect predictions, from "goes to the frame" to "selects the
    frame", with "Under this spot" (`<iframe>`, and `<button> Button A`
    under `f4` to `f9`'s frame). Names changed on 21 tests whose checks
    didn't;
  - **mutation checks,** each on a scratch copy: 11 of 11 caught, each
    failing exactly the predicted tests (no layers: 18; layers passing
    clicks through: 12; a press selecting the layer: 11; no redraw loop:
    2; layers left after stopping: 2; layers counted as WebSentinel's UI:
    12; hover not mapped: 1; every layer rewritten every frame: 1; a
    removed frame keeping its layer: 1; the layers at the panel's
    z-index: 2; the layers not registered as WebSentinel's: 5).
- **The headless page-only check** (as §2), the built code against
  `main`'s:
  - in `v4`, `v5`, `f4`, `f6`, `f8`, `f9`, `u5` and `u6`, with the built
    code, an Inspect press reached no frame: no message, no window
    `blur`, the tab stayed. The frame element was selected, and Esc then
    stopped Inspect Mode. With `main`'s code, each frame got the press;
  - on `v4`, a frame added, the frame moved and the page scrolled after
    Inspect Mode started were all caught, and the frame selected.
- **The changed fixture page,** loaded headless from the maintainer's
  server: no script error. `v4`, `f4`, `f8` and `u5` print the new
  Inspect line ("Under this spot" lists `<iframe>` and `<button> Button
  A` on `f4`). `f1` and `f3` keep their Button A line and the frame
  element's Node-only line.
- **Not verified:**
  - the Brave check;
  - real advertisements;
  - the cost on a heavy page;
  - scrolling over a layer;
  - frames in shadow roots or the top layer;
  - Chrome.

## Brave check, 2026-11-26

The maintainer, Brave, WebSentinel reloaded, Inspect Mode started from the
popup each time (screenshots of the panel and the page):
- **The 8 frame states, Inspect Mode on:** each press selected the frame
  element. The page's effect line stayed "none" and its "last click" line
  "nothing yet":
  - `v4`: "A different site", `elsewhere.localhost:8001/frames-note.html`,
    no findings;
  - `v5`: "The address couldn't be read", no findings;
  - `f4` and `f8`: "Invisible layer may catch your clicks" (High) with its
    four reasons, and "Under this spot" listing `<iframe>` (inspecting)
    and `<button> Button A`. `f4` says "A different site", `f8` "The
    address couldn't be read";
  - `f9`: "A different site", `elsewhere.localhost:8001/frames-blank.html`,
    no findings, and the same "Under this spot";
  - `f6`: "A different site", no findings. A first press, where only the
    frame lay, gave no "Under this spot". A second, over the page's
    opening text under the frame, listed `<iframe>` (inspecting) and
    `<code> node tests/serve.js`, and picking the `<code>` inspected it
    (178 × 18, no findings) without a press reaching the page. The opaque
    frame hides Button A, so neither press was at Button A's spot, where
    `f9` listed `<iframe>` and `<button> Button A`;
  - `u5` and `u6`: the tab stayed. "This same site",
    `localhost:8000/frames-top.html`, and "A different site",
    `elsewhere.localhost:8001/frames-top.html`.
- **Button A, picked under "Under this spot"** on `f4`, `f8` and `f9`:
  inspected (`<button> Button A`, no findings, "Clicking this doesn't lead
  anywhere WebSentinel can tell.") and not pressed: the effect line stayed
  "none".
- **Esc** stopped Inspect Mode in every case tried.
- **Inspect Mode off:** on `v4`, `f4` and `f9`, a press made the page write
  "a frame reported a click", as before. On `u5` the frame's link took the
  tab to the landing page, whose line was as predicted: no opener, a
  same-origin referrer, no window name, `navigate`, no redirect.
- **bbc.com:** an Inspect press on the advertisement above the header
  selected its frame (`<iframe>`, 970 × 250, "A different site", a
  `safeframe.googlesyndication.com` address, no findings), and the tab
  stayed on bbc.com. Before this decision the same press activated the ad.
  A frame is selected only when the press lands on WebSentinel's layer,
  which the press guard cancels, so the ad's page didn't get it. An
  advertisement lower on the page: `<iframe>`, 970 × 250, "The address
  couldn't be read".
- **Scrolling** with the pointer over an ad scrolled the page, before and
  after the press on its frame, as §5 expected. An ad's frame doesn't
  usually scroll its own page, so a frame that does wasn't tried: over
  one, the page is expected to scroll, not the frame.
- **F22, seen again:** the selected ad on bbc.com runs under the panel,
  and the selection's outline and its light fill are drawn over the
  panel's text. On `f9` the hover's outline crosses the panel's edge too.
  Wide advertisements can now be selected, so this happens more often.

The panel's opening text read "Click an element to inspect it. Press Esc
to stop. A click on a frame (a page shown within this page) inspects the
frame, not the page inside it.", as §4 A. Not shown: `f6`'s list at
Button A's spot. F28 is resolved.
