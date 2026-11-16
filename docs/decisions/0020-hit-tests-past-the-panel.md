# WebSentinel — Hit Tests Past WebSentinel's Own Panel (F21)

**Date:** 2026-11-16
**Status:** Accepted 2026-11-16 by the maintainer ("Approve decision
0020"), as drafted. The maintainer had chosen the approach in conversation
the same day ("go ahead": its own branch, and a fix in the scanner that
changes nothing on the page), and the build and its Brave check came
before the approval of this text.

**What was found.** In the Brave check of decision 0018's step 2
(2026-11-15 and 2026-11-16), on the overlay fixture's p1, two see-through
layers over two buttons:

- **In a 1430 px window,** Inspect Mode on the top layer said "Clicking the
  middle of 1 button on this page would hit this layer instead." Two
  buttons sit under that layer. At 80 percent zoom the same press said "2
  buttons".
- **At 400 percent zoom,** Inspect Mode on the top layer said Medium, with
  no "Clicking the middle" line. Scan Page said Medium, 25/100 while the
  panel was open, and High, 40/100 after "Stop inspecting".

The Inspect panel is 340 px wide, at the right edge, as tall as the window.
In the first case it lay over Button B, and in the second over both
buttons. That's flag F21 in `docs/integration-review.md`.

**Why it needs a decision:**
- it changes an extension file, which decision 0018 kept out (§8);
- decision 0007's table says the hit tests leave WebSentinel's own UI out.
  They didn't.

---

## 1. What happens

- **The hit test** (`scanner/overlay-scanner.js`, decision 0003 §2) asks
  the browser, at the centre of each link, button and field, which element
  a click there would go to: `document.elementFromPoint()`.
- **The panel's host** is an element in the page, fixed, with the highest
  `z-index` and `pointer-events: auto`, because it has to take clicks
  (`inspect/panel.js`). So where the panel lies, the browser answers with
  the host.
- **The scanner then walks up from the host.** The host isn't a recorded
  element, and its parent, `<html>`, contains the control, so the walk
  stops. The hit test says `coveredBy: []`: "the click reaches the
  control". That's true while the panel is there. It isn't true of the
  page.
- **The rule** (`detection/click-interception-rule.js`) makes a layer high
  only when a hit test names it, and counts the controls for its last
  reason. So a control under the panel is left out of the count, and when
  every covered control is under the panel, the layer drops to medium.
- **A layer that draws nothing** (decision 0003 §5a) is reported only when
  a hit test names it. By the code, and in the Node test with the fix
  taken out, the fixture's t4 isn't reported at all with the panel over
  both buttons. That wasn't tried in Brave.

**Who is affected:**
- every inspection, since the panel is always open in Inspect Mode;
- a page scan made while Inspect Mode is on.

A page scan with Inspect Mode off is not affected.

---

## 2. Where WebSentinel's own UI is left out

Checked against the code on 2026-11-16. `isExtensionElement()`
(`scanner/extension-ui.js`) recognises the panel's host and the two
highlights by identity (decision 0007's build notes).

| Place | Leaves WebSentinel's UI out |
| --- | --- |
| The page scan's elements (`scanner/scanner.js`) | Yes |
| The Allow-button scan (`scanner/allow-control-scanner.js`) | Yes |
| Hover and selection (`inspect/inspect-controller.js`) | Yes |
| The layers under a pressed point (`inspect/selection.js`) | Yes |
| **The hit tests** (`scanner/overlay-scanner.js`) | **No** |

The highlights set `pointer-events: none`, so they never answer a hit
test. Only the panel does.

---

## 3. The design

1. **One function, `pageElementAt(x, y)`,** in
   `scanner/overlay-scanner.js`, where the hit tests ask the browser:
   - it takes `elementFromPoint()`'s answer, as now;
   - if that answer is WebSentinel's own, it reads
     `document.elementsFromPoint()` and takes the first element that
     isn't.
2. **By identity, not class,** through `isExtensionElement()`. A page can
   put `websentinel-ui` on its own layer, and that layer still counts.
3. **Asked only when needed.** A scan with no panel over a control makes
   no extra call.
4. **Null when nothing else is under the point,** which the model already
   reads as "the browser returned nothing", not as "clear".
5. **Read through `Document.prototype`,** in `scanner/document-reads.js`,
   as the other reads of `document` are.
6. **Nothing else changes:** not the hit test's shape (`docs/models.md`),
   the rule, the score, the popup or the panel. Nothing on the page is
   changed either: the scanner still only reads.

**What it rests on.**
- MDN says of `elementsFromPoint()`: "The elements are ordered from the
  topmost to the bottommost box of the viewport." And of
  `elementFromPoint()`: "Elements with pointer-events set to none will be
  ignored, and the element below it will be returned."
- Neither MDN page says the list holds only elements a click could reach,
  or that its first element is `elementFromPoint()`'s answer. The fix needs
  both, so they were measured (below).
- **Measured, 2026-11-16,** in a second, throwaway headless Brave
  156.1.98.62, with no extension: on each of the overlay fixture's 24
  states, a stand-in for the panel (a fixed host with a closed shadow root,
  the panel's own styles, over the whole window) was added, and at both
  buttons' centres three answers were compared:
  - `elementFromPoint()` with no stand-in;
  - `elementFromPoint()` with it;
  - the first element of `elementsFromPoint()` that isn't the stand-in.

  The first and third agreed in 24 of 24 states. Those states include a
  layer with `pointer-events: none`, one with `visibility: hidden`, one
  with `inert`, and a modal `<dialog>`: the list left each of the first
  three out, as the hit test does.

---

## 4. Hard boundaries, data and permissions

1. **Secrets:** no change. Nothing new is read from an element.
2. **Local only:** nothing is sent.
3. **Minimum data and permissions:**
   - no permission is added;
   - the new call names the elements under points the scanner already
     asked about. Only positions in `overlays` leave the scanner, as now;
   - nothing stored changes.
4. **Claims:** no wording changes. "Clicking the middle of 2 buttons on
   this page would hit this layer instead" is now about the page, with or
   without the panel.

---

## 5. Testing

- **The scanner** (`tests/scanner.test.js`), with one of WebSentinel's own
  elements answering the hit test:
  - the element under it is used, and the panel isn't recorded;
  - the scan's hit tests equal those of the same page with no panel;
  - an element inside the panel is looked past too;
  - a page's own layer with WebSentinel's class is not looked past, and
    the list isn't read for it;
  - with only WebSentinel's UI under the point, the hit test is untested.
- **The overlay fixture's 24 states** (`tests/overlay-states-page.test.js`),
  each with a stand-in panel over both buttons: the rule's findings, the
  reasons, Inspect Mode's answers, the score and the recorded elements are
  those of the state with no panel.
- **Mutation checks:**
  - the first answer used as it is;
  - own UI recognised by class;
  - the list's second element taken, whatever it is;
  - the panel returned when nothing else is there;
  - the list read for every control;
  - only the marked element counted as WebSentinel's, not what is inside
    it.
- **Brave,** on the overlay fixture's p1, after reloading WebSentinel:
  - in a window about 1430 px wide, Inspect Mode on the top layer: "2
    buttons";
  - at 400 percent zoom, Inspect Mode on the top layer: High, with the
    "Clicking the middle of 2 buttons" line; and Scan Page with the panel
    open: High, 40/100;
  - p1-low through "Under this spot": still Medium, three reasons.

---

## 6. Alternatives

- **B, switch the panel's `pointer-events` off for the length of a scan.**
  The browser would give the page's own answer with one call. But the
  scanner would be changing WebSentinel's UI, which the pipeline keeps
  apart (scanners observe). A scan that threw would leave the panel
  unclickable, and the page could see the style change.
- **C, close or hide the panel during a page scan.** It changes what the
  person sees, and an inspection needs the panel open.
- **D, move or narrow the panel.** Wherever it lies, it covers something.
- **E, take the panel out of the page,** into the browser's side panel.
  That answers F6 too, but it needs the `sidePanel` permission and a
  rebuilt panel. A later phase's question.
- **F, test another point of the control,** one the panel doesn't cover. A
  control wholly under the panel has none, and the centre is what the hit
  test means (decision 0003 §2).
- **G, leave it, and say in the panel that controls under it aren't
  counted.** The scan would still report less than is there.

---

## 7. Still out of scope

- **The selection's outline is drawn over the panel** where the selected
  element lies under it (F22). Cosmetic.
- **The panel under a page's modal dialog** (F23). In the measurement
  above, the stand-in panel was never the hit test's answer while the
  fixture's modal `<dialog>` was open. Whether the real panel can be
  clicked then wasn't tried. *Tried in Brave later on 2026-11-16: it
  can't, and Esc still stops Inspect Mode (F23 in the register).*
- **What else a page can tell from the panel** (F6).
- **A release.** The version isn't changed here, as it wasn't for
  decision 0019.

---

## Build notes, 2026-11-16

- **`scanner/document-reads.js`** gained `documentElementsAt()`, read
  through `Document.prototype`. **`scanner/overlay-scanner.js`** gained
  `pageElementAt()`, and `scanHitTests()` calls it. 12 lines of code, with
  their comments.
- **No name clashes:** 107 top-level names in the 25 isolated-world files,
  none repeated, recounted after the change.
- **`tests/helpers/`:** the fake document takes an `elementsFromPoint`
  stand-in, and `scanState()` takes `{ panel: true }`.
- **Tests:** 1035 pass, 29 of them new. Mutation checks: 6 of 6 caught,
  each mutant's failing tests written down before the run.
  - Five failed exactly the tests predicted (the last one also failed an
    Inspect Mode test, which its prediction allowed for).
  - For the first, the fix taken out, 13 failing tests were predicted and
    21 failed. The 8 missed are fixture states where a layer takes the
    click and isn't reported (m1, m2 at 200 ms, m5, m6 at 110 ms, t2, t5,
    t8, p2). With the panel over the buttons and no fix, their layers lose
    the `paint` facts, which are read only for elements a hit test names,
    and the test compares the recorded elements.
- **The real content scripts, in a browser, 2026-11-16.** In a throwaway
  headless Brave 156.1.98.62 with the extension loaded, on p1 from the
  fixture server, `scanPage()` was run in the extension's own world with
  Inspect Mode off and on, and the rules and risk engine in Node over each
  result. No popup and no worker, so it isn't the smoke test.
  - Before the fix, with Inspect Mode on: "1 button" at 1430 by 669, and
    Medium, 25/100 at 358 by 167 (the window of 400 percent zoom). That is
    what the maintainer's check saw.
  - After it, both scans equal the scan with Inspect Mode off: High,
    40/100, 2 parts, "Clicking the middle of 2 buttons…".
- **The Brave check, 2026-11-16,** passed (`docs/phases.md`), on the
  overlay fixture after reloading WebSentinel:
  - p1 in a 1430 px window: Inspect Mode on the top layer said "Clicking
    the middle of 2 buttons…", where it had said "1 button";
  - p1 at 400 percent zoom: the top layer was High, with that line, and
    Scan Page with the panel open said High, 40/100, 2 parts, where both
    had said Medium;
  - p1-low through "Under this spot": Medium, three reasons, at both
    sizes;
  - n5 with Inspect Mode on: Scan Page still Medium, 25/100, 1 part.

---

## Sources

- **MDN,** "Document: elementsFromPoint() method" (last modified
  2024-07-19) and "Document: elementFromPoint() method" (last modified
  2025-06-03), read 2026-11-16.
- **CSSOM View Module,** Editor's Draft of 2026-11-05, the two methods'
  definitions. The fetch tool returned that part of the page as a summary,
  not its text, so nothing here is quoted from it or rests on it.
- **Brave 156.1.98.62,** headless, the measurement in §3, 2026-11-16.
- **Brave,** the check of decision 0018's step 2, 2026-11-15 and
  2026-11-16 (`docs/phases.md`, `docs/test-cases.md`).
- **This repository:** decision 0003 §2 and §5a, decision 0007 (the
  "Exclusions" row and the build notes), and the files in §2, read
  2026-11-16.
- **The curriculum:** Lesson 10.9.3 §3 ("Scanner Exclusions"), which
  leaves the panel out of the scan's candidates. Its rule had no hit test.
