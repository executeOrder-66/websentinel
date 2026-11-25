# WebSentinel — Esc After a Press Inside a Frame (F26)

**Date:** 2026-11-25
**Status:** Accepted 2026-11-25 by the maintainer ("Approved 3 and 4B"):
the fix in §3, and §4's option B, the line in the opening instructions.
§3a, for Inspect Mode started while a frame holds focus, proposed
2026-11-25 after the first Brave check and accepted the same day, option A
("3a: go with A (recommended)"). §4's line was replaced by decision 0025
§4 (2026-11-25), when presses on frames stopped reaching their pages.

**What was found.** In the Brave check of decision 0018's step 5
(2026-11-24 and 2026-11-25), after an Inspect press over a frame on the
frames fixture (`v4`, `v5`, `f4`, `f6`, `f8`, `f9`, `u5`, `u6`), Esc no
longer stopped Inspect Mode, in all 8 states. The panel's "Stop inspecting"
still did. The panel's instruction says "Press Esc to stop." With Inspect
Mode on, the link inside `u5`'s and `u6`'s frame could also be followed. That's
flag F26 in `docs/integration-review.md`.

**Why it needs a decision:** it changes an extension file, and a fault
found in a Brave check gets its own flag, decision and branch, as F25
(0022) did.

---

## 1. What happens now

- **Esc** is decision 0007's (§2, "Stop: Esc, the panel's 'Stop
  inspecting' button, or the popup's button again"). No lesson covers it:
  Lessons 10.7.1 to 10.9.3 don't mention Esc. Lesson 10.7.3 §11 ("Document
  Boundaries: Iframes and Shadow DOM") leaves frames as future work, and
  decision 0007 §10 keeps them out of scope.
- **The listener** is the press guard's `keydown`, on the top window, in
  the capture phase (`inspect/press-guard.js`). WebSentinel's scripts run
  in the top frame only: the manifest has no `all_frames`.
- **A key goes to whatever has focus.** MDN's `keydown` page: "The event
  target of a key event is the currently focused element which is
  processing the keyboard activity." A press inside a frame gives the
  frame's document focus (§2), so Esc is dispatched there, in a document
  none of WebSentinel's listeners are in. Only the panel's button or the
  popup can stop Inspect Mode then.
- **The press itself** reaches the frame's page, which may act on it (the
  `u5` and `u6` links). That's decision 0007 §10's known gap, not this
  fault (§8).

## 2. What was measured

**Sources.** MDN's `keydown` event (above). MDN's `HTMLElement.blur()`:
"removes keyboard focus from the current element". MDN's `Window: blur`
event "fires when the window has lost focus, for example when the user
moves focus from the page to the address bar". MDN's `Document.hasFocus()`
returns "whether the document or any element inside the document has
focus". None of the four pages says what happens with frames, so that was
measured.

**Measured, 2026-11-25,** in a throwaway headless Brave (Chrome/156.0.8078.74,
its own profile and port, no extension), on the frames fixture read from
the maintainer's server on 8000 and 8001 (read only). The listeners were in
an isolated world, as a content script's are. A trusted press through
DevTools went inside the frame (`u5`: the strip's right end, away from its
link), then a trusted Escape.

- **In every case,** the top window got a `blur` event as the press went
  in. By then the top document's `activeElement` was the `<iframe>`, and
  `document.hasFocus()` was `true`. The frames' own pages got the press:
  `v4` and `f4` wrote "a frame reported a click", as the step 5 fixture
  predicts.
- **With no change, the fault repeats in all five:** the Escape never
  reached the top window.
- **Four ways of giving focus back,** each run on that `blur`, gave the
  same result in all five frames (`u5` same origin; `v4` another origin;
  `v5` sandboxed `srcdoc`; `f4` another origin, over the window; `f8`
  sandboxed `srcdoc`, over the window):

| Way | Focus after it | Escape reached the top window |
| --- | --- | --- |
| no change | the `<iframe>` | **no**, in all five |
| `activeElement.blur()`, next task | the body | yes, in all five |
| an element of our own focused, next task | our element | yes, in all five |
| `window.focus()`, next task | the body | yes, in all five |
| `activeElement.blur()` inside the `blur` handler | **still the `<iframe>`** | **no**, in all five |

**A first run was wrong, and why.** The first run sent one Escape before
the press, to check the listener. That key made headless Brave send later
keys to the top window for the four frames in another process: Escape
seemed to reach it with no change, and `window.focus()` seemed to fail. The
draft of this decision said so. Run again without that key, all five
frames behaved as in the table, as Brave with real keys did in the step 5
check (all 8).

**What it settles:**
- `blur()` has to wait for the next task. Called inside the `blur`
  handler, it changed nothing;
- `activeElement.blur()`, focusing an element of our own and
  `window.focus()` each return focus to the top document, and Esc to the
  guard, in every frame kind tried.

## 3. The change

All in `inspect/press-guard.js`, beside its Esc listener:

1. **A listener for the window's `blur`,** on `window`, in the capture
   phase, registered after the `keydown` listener. Outside Inspect Mode it
   does nothing. Inside, for a trusted `blur` of the window itself (not an
   element's), it schedules one check for the next task (`setTimeout(…, 0)`).
2. **The check** gives focus back when all of these hold:
   - Inspect Mode is still on;
   - `document.hasFocus()` is `true`. It's `false` when the person moved
     to another window, the address bar, DevTools or WebSentinel's popup,
     and then nothing is done;
   - `document.activeElement` is an `<iframe>`, `<frame>`, `<object>` or
     `<embed>`. These are the elements that can hold another page; only
     `<iframe>` was measured.

   It calls `HTMLElement.prototype.blur.call(activeElement)`, through the
   prototype so a page can't replace `blur` on the element. Every read goes
   through a prototype too, as the scanners' do.
3. **What it reads:** whether the tab has focus, and the focused element's
   tag name, in the top document only. Nothing is kept or sent.

**What changes for the person:** after a press inside a frame, Esc stops
Inspect Mode again. While Inspect Mode is on, a frame can't keep the
keyboard: typing in a frame's field waits until Inspect Mode stops.
Outside Inspect Mode nothing changes. A frame's own script could take
focus back. Then Esc fails there again, and "Stop inspecting" still works
(not measured).

## 3a. Inspect Mode started while a frame holds focus (accepted 2026-11-25, option A)

**What the first Brave check found** (2026-11-25, below): §3 works when
the press inside the frame comes after Inspect Mode starts. When the
person pressed inside the frame first, with Inspect Mode off, and then
started it from the popup, Esc didn't stop it, and switching windows or
opening the popup didn't help. §3 reacts only to the window's `blur`, and
the window had lost focus before Inspect Mode started.

**Measured** (headless Brave 156, the real content scripts in an isolated
world, as §6's page-only check; `u5`, `v4`, `v5`, `f4`, `f8`; a press in
the frame with Inspect Mode off, then Inspect Mode started):
- **This build:** focus stayed in the `<iframe>` and Esc didn't stop
  Inspect Mode, in 5 of 5. A press on the page's heading selected it in
  `u5`, `v4` and `v5`, but focus stayed in the frame (the guard cancels
  the press, so the browser doesn't move focus), and Esc still failed. In
  `f4` and `f8` that press went into the frame, which covers the page.
- **§3's check run once, one task after Inspect Mode starts:** focus back
  on the body and Esc stopped Inspect Mode, in 5 of 5.
- **§3's check run on each hover and press the guard handles:** 3 of 5.
  In `f4` and `f8` the frame covers the page, so neither reaches the guard.
- **Not reproduced:** in headless Brave the tab never loses focus (with
  another window made active, `document.hasFocus()` stayed `true`), so the
  popup holding focus as Inspect Mode starts couldn't be reproduced.

**What the standard says** (HTML Standard §6.6, "Focus", read
2026-11-25): "the currently focused area of a top-level traversable" begins
"If traversable does not have system focus, then return null", so the
tab's focus chain is empty while the popup has the keyboard. `blur()` runs
the unfocusing steps, which stop at "If old focus target is not one of the
entries in old chain, then return." So by the standard, `blur()` does
nothing while the popup holds focus. And the popup always holds it when
Inspect Mode starts: it closes itself only after the page has answered
(`popup/inspect-button.js`). Whether Brave follows the standard here wasn't
measured. MDN's `blur()` page says nothing about frames or a window
without focus.

**The change (option A, recommended),** in `inspect/press-guard.js`:
1. When Inspect Mode starts, §3's check runs one task later: Inspect Mode
   on, the tab has focus, and a frame element holds the page's focus, then
   `blur()` through the prototype.
2. If the tab doesn't have focus yet and a frame element holds the page's
   focus, the check runs again every 100 ms, at most 50 times (5 seconds).
   It stops as soon as focus is given back, focus is no longer on a frame
   element, or Inspect Mode stops. Nothing is given back while the tab
   doesn't have focus, as in §3.

The popup closes as soon as the page answers, so 5 seconds is room to
spare. Neither number was measured. If the person moves to another
window within that time and stays there, the checks stop. When they come
back, Esc fails as now, and "Stop inspecting" still works.

**Option B:** one check when Inspect Mode starts, giving focus back
whether or not the tab has focus. There are no repeats, but by the
standard it does nothing at the one moment it runs. Only the Brave check
would show whether Brave differs.

**Not chosen:** the check on each hover and press (3 of 5 above); the
popup closing before it asks (it couldn't then say "This page can't be
inspected"); and checks repeated for as long as Inspect Mode stays on,
which would run 10 times a second in a tab the person has left.

**Testing:**
- **Node:** with a frame focused and the tab focused, `blur()` once the
  start timer runs. With the tab not focused, no `blur()`, and a 100 ms
  check follows. When the tab gets focus, `blur()`. After 50 checks
  without focus, none follow. Nothing happens with Inspect Mode stopped,
  or with the body, a link or nothing focused.
- **Mutation checks:** as §6, hashed first.
- **Headless:** the page-only check in the order above, frame press first,
  in the five kinds (the repeat can't be shown there).
- **Brave:** the first check's failing order in the 8 states, then a
  window switch, and the real site again.

## 4. A line in the panel (the maintainer's choice)

The person isn't told that Inspect Mode can't hold a press inside a frame.
In the step 5 check it showed: a frame's link was followed with Inspect
Mode on. Three options:

- **B (recommended), a line in the opening instructions,** shown before
  anything is selected: "Click an element to inspect it. Press Esc to stop.
  Clicks inside a frame (a page shown within this page) aren't stopped:
  that page still gets them." It's always true, and needs no detection.
- **A, a note when focus moves into a frame.** It's more pointed, but the
  `blur` check can't tell a click from a Tab press or the page's own
  script focusing a frame. So the note couldn't say "your click", and
  anything vaguer reads as a warning about nothing.
- **None:** the instructions stay as they are.

Plain-language wording (decision 0008) applies to either. The line says
what WebSentinel can't do, not what a frame did.

## 5. Hard boundaries

1. **Secrets:** nothing is read from inside a frame (the top document
   can't), and no field.
2. **Local only:** nothing is stored, logged or sent, and no message is
   added.
3. **No permission,** no manifest change, and no script in frames.
4. **Claims:** §4's line says what Inspect Mode doesn't do. It makes no
   claim about any page.

## 6. Testing

- **Node** (`tests/inspect-mode.test.js`, the content-script sandbox): the
  fake window gets `blur` events, and the sandbox gets a timer the test
  runs by hand. With focus in a frame, `blur()` is called, through the
  prototype, only once the timer runs. It isn't called when Inspect Mode is
  off, when it stopped before the timer ran, when `hasFocus()` is `false`,
  when the focused element is the body or a link, for an untrusted `blur`,
  or for an element's `blur`. All four tags are covered. The listener-order
  test gains `blur` after `keydown`. If §4 is approved, the panel test
  checks its text.
- **Mutation checks,** each written down with the tests it should fail and
  hashed first:
  - `blur()` called at once instead of next task;
  - no `hasFocus()` check;
  - no tag check;
  - no Inspect-on check when the timer runs;
  - `blur` called on the element directly, not through the prototype.
- **A headless page-only check,** with the real content scripts in an
  isolated world behind a stub `chrome`, as decision 0018's step 5 did: on
  `u5`, `v4`, `v5`, `f4` and `f8`, an Inspect press in the frame and then
  Escape stop Inspect Mode, with focus back in the top document after the
  press. Before the change, they don't (the positive control).
- **Brave,** after reloading WebSentinel:
  - on the frames fixture's 8 frame states, Inspect Mode on, a press inside
    the frame, then Esc: Inspect Mode stops (the panel and the highlight
    go);
  - switch to another window and back while inspecting, then Esc: it still
    stops;
  - Inspect Mode off: nothing changes on those pages;
  - one real site with ad frames.

  The step 5 fixture is unchanged: its predictions are hashed, and none of
  them is about Esc.

## 7. Alternatives

- **B, a small Esc listener in every frame** (`all_frames: true`): a
  script in every frame of every page, third-party ad frames included,
  always running, for one key while inspecting. It works against
  "minimum necessary", and the frame would have to message the top frame.
- **C, inject that listener into the tab's frames while Inspect Mode is
  on** (`scripting.executeScript` with `allFrames`): the worker takes part,
  a frame added later is missed, and script goes into other sites' frames.
  More moving parts than the problem needs.
- **D, focus the panel** instead of `blur()`: measured to work as well. But
  it puts focus on WebSentinel's UI (a focus ring, and a screen reader
  would announce it) on every press inside a frame. `blur()` changes
  less.
- **E, `window.focus()`:** works as well (§2; the draft said it didn't,
  from the first run's artifact). `blur()` was kept: it acts only on the
  element that holds focus.
- **F, keep presses out of frames** while inspecting: a clear layer over
  the page, or `pointer-events: none` on frames. That would also stop the
  press itself, and let a press anywhere on a frame select it. But it
  changes what every hit test and "Under this spot" see, and changes the
  page's own styles. That's a scope change for decision 0007 §10, not a
  fix for F26.
- **G, leave it, and change the instruction** to "Press Esc or Stop
  inspecting to stop": Esc stays broken after the first press in a frame.

## 8. Still out of scope

- **Presses inside frames** still reach the frame's page (decision 0007
  §10). §4 can say so; nothing stops them.
- **Keyboard activation** while inspecting (decision 0007 §10).
- **A frame whose script takes focus back** (§3).

---

## Build notes, 2026-11-25

- **The change, as §3 and §4 B describe:**
  - `inspect/press-guard.js` gains a capture listener for the window's
    `blur`, after its Esc listener. For a trusted `blur` of the window
    itself while Inspect Mode is on, it schedules one check for the next
    task. The check calls `HTMLElement.prototype.blur` on the focused
    element when Inspect Mode is still on, `document.hasFocus()` is `true`
    and that element is an `<iframe>`, `<frame>`, `<object>` or `<embed>`.
    `hasFocus`, `activeElement`, `tagName` and `blur` are read through
    their prototypes;
  - `inspect/panel.js`'s opening instructions gain "Clicks inside a frame
    (a page shown within this page) aren't stopped: that page still gets
    them."
- **Checked before writing it:** in an isolated world in headless Brave 156,
  `Document.prototype` has `hasFocus` and an `activeElement` getter,
  `Element.prototype` a `tagName` getter and `HTMLElement.prototype`
  `blur`. The guard reads them as it loads, so a missing one would have
  stopped Inspect Mode from loading at all. On the clobber fixture, with an
  `<img name="hasFocus">` and an `<img name="activeElement">` added, the
  page's own world saw `document.hasFocus` as an element and
  `activeElement` as the `<img>`; the isolated world saw neither, as
  `scanner/document-reads.js` records for its reads. The prototypes are
  hardening.
- **Predictions,** written before the first run and hashed with the three
  test files (SHA-256 of the predictions beginning `e063abf0`, 2026-11-25
  09:57:02 UTC): the new tests, the positive control, each mutant's failing
  tests, and the headless check.
  - **Positive control:** on the files before the change, 4 of the 11 new
    tests failed (the listener's order, the frame given up, the four tags,
    the panel's line), and the other 1,634 passed, as predicted;
  - **with the change,** 1638 of 1638 pass (1627 before, 10 new in
    `tests/inspect-mode.test.js` and 1 in `tests/inspect-panel.test.js`).
    No existing test changed outcome;
  - **mutation checks,** each on a scratch copy: 9 of 9 caught, each
    failing exactly the predicted tests (`blur()` at once: 2; no
    `hasFocus()` check: 1; no tag check: 1; no Inspect-on check at the
    timer: 1; `blur` on the element, not the prototype: 1; no `isTrusted`
    check: 1; no window-target check: 1; the instructions without the new
    sentence: 1; the `blur` listener before the Esc one: 2).
- **The headless page-only check,** with the 25 isolated content scripts in
  manifest order in an isolated world behind a stub `chrome`, on the frames
  fixture from the maintainer's server (read only), an Inspect press in
  the frame, then Escape:
  - **before the change** (`main`'s files): in `u5`, `v4`, `v5`, `f4` and
    `f8`, focus stayed in the `<iframe>`, and Inspect Mode was still on
    after Escape;
  - **after it:** in all five, focus was back on the page's body after the
    press, Inspect Mode still on and nothing selected, and Escape stopped
    it.

  Predicted for `v4`, `v5`, `f4` and `f8`: focus back. That Esc also failed
  before the change in those four wasn't predicted, since the first run of
  §2 had said headless couldn't show it. The rerun without its stray key
  explains it.
- **Not verified:** Esc in Brave with real keys (the Brave check); Inspect
  Mode started while a frame already holds focus (when the popup closes,
  focus may go straight back into the frame, with no `blur` on the page to
  react to); a frame whose own script takes focus back; `<frame>`,
  `<object>` and `<embed>` in a browser (Node only); Chrome.

## Brave check, 2026-11-25 (first)

The maintainer, Brave, WebSentinel reloaded, on the frames fixture:
- **The instructions:** the panel opened with the new sentence.
- **Inspect Mode on, then a press inside the frame, then Esc:** Inspect
  Mode stopped on those pages, as predicted (screenshots after Esc on
  `v4`, `f8` and `u6`). After switching windows, or opening and closing
  the popup, Esc still stopped it.
- **A press inside the frame with Inspect Mode off, then Inspect Mode
  started, then Esc:** Inspect Mode didn't stop, and switching windows or
  opening the popup didn't help. That was the case listed under "Not
  verified". It's §3a.
- **Inspect Mode off:** as before, as predicted.
- **bbc.com, Inspect Mode on:** a press on the advertisement above the
  header activated the ad (the maintainer's words); one on the
  advertisement near the footer did nothing visible. Neither selected anything: both went to the ad's own
  page (decision 0007 §10), as the new sentence says. Hovering showed the
  frame's highlight. Esc then stopped Inspect Mode (the maintainer, after
  the first report). The gap is flag F28, for its own decision.

## Build notes for §3a, 2026-11-25

- **The change, as §3a option A describes:** `inspect/press-guard.js`'s
  `enable()` schedules a check for the next task. With the tab focused, it
  is §3's check (`takeFocusBack()`). Without focus, while a frame element
  holds the page's focus, it comes back every 100 ms, at most 50 times.
  It stops when Inspect Mode stops or starts again (a count of starts).
  The frame test is shared with §3 (`frameHoldingFocus()`).
- **Tests, set up before the predictions:** the content-script sandbox
  gets the real `setTimeout` by default, as the browser has. §3a calls it
  when Inspect Mode starts, and the panel, analysis and page tests give
  none. §3's tests start Inspect Mode through `startInspecting()`, which
  runs the start check with nothing focused, so each sees only its own
  blur's timer. On the §3 build: 1638 of 1638 pass.
- **Predictions,** written before the first run and hashed with the test
  files (SHA-256 of the predictions beginning `daf0d1f3`, 2026-11-25
  11:58:01 UTC):
  - **positive control:** on the §3 build, 5 of the 9 new tests failed
    (given up at start, the 100 ms wait, the four tags, the 51 checks, a
    check from an earlier start), and 1642 passed, as predicted;
  - **with the change:** 1647 of 1647 pass. No earlier test changed
    outcome;
  - **mutation checks,** each on a scratch copy: 10 of 10 caught. Nine
    failed exactly the predicted tests (no start check: 5; no repeat: 4;
    option B's `blur()` without focus: 5; no limit: 1; 49 repeats: 1; no
    start count: 1; a 0 ms repeat: 2; the check at once: 3; no Inspect-on
    check: 1). The tenth, a repeat without the frame test, failed the 2
    predicted tests and 4 of §3's that weren't predicted: `startInspecting()`
    starts with the fake tab unfocused, its default, so a repeat stayed
    pending into those tests.
- **The headless page-only check** (as §6's), on `u5`, `v4`, `v5`, `f4`
  and `f8`:
  - **frame first** (a press in the frame with Inspect Mode off, then
    Inspect Mode started, then Escape): on the §3 build, focus stayed in
    the `<iframe>` and Inspect Mode stayed on, in 5 of 5. With §3a, focus
    was on the body once Inspect Mode started, and Escape stopped it, in 5
    of 5;
  - **Inspect Mode first** (§3's order): Escape stopped it in 5 of 5 with
    both builds.

  One run stopped on a DevTools timeout after `v4`. The §3a build was
  run again in full, and the table above is from that rerun.
- **Not verified:** the repeat in a browser (headless never takes focus
  from the tab); whether Brave follows the standard's `blur()` while the
  tab lacks focus (option A doesn't depend on it); a frame whose own
  script takes focus back; Chrome.

## Brave check of §3a, 2026-11-25

The maintainer, Brave, WebSentinel reloaded: Esc stopped Inspect Mode in
every case the check listed (the maintainer: "in all the cases you
specified, including the multiple v4 cases"):
- the order that failed: a press inside the frame with Inspect Mode off,
  then Inspect Mode started from the popup, then Esc, in `v4`, `v5`, `f4`,
  `f6`, `f8`, `f9`, `u5` and `u6` (screenshots after Esc on `v4`, `f8` and
  `u6`, with no panel);
- the same with a press inside the frame after Inspect Mode started;
- on `v4`, with a window switch before Esc, and in §3's order;
- bbc.com, after a press on an ad with Inspect Mode off.

On `v4`, the page wrote "a frame reported a click" for the press made with
Inspect Mode off, as before. Not checked: typing in a frame with Inspect
Mode off. F26 is resolved.
