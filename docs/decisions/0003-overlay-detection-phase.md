# WebSentinel — Overlay Detection Phase

**Date:** 2026-10-10
**Status:** Accepted 2026-10-10 by the maintainer, as written, with the
hit-test step (§2) included.
**Amends:** decision 0002, "Scope for this build pass", which defers
"Overlay/clickjacking detection and inspect mode (Lessons 10.6–10.8)".

This record proposes taking **one** item out of that deferral, hidden-overlay
detection as Lessons 10.6.1–10.6.4 teach it, and leaving the rest deferred.
Lesson citations are to the copies in `curriculum/`, read in full on
2026-10-10.

---

## 1. Why now

- **The MVP pass is done.** Every rule built so far has been compared with the
  lessons that cover it and recalibrated, the popup ↔ service worker ↔ content
  script path has been reviewed against Lessons 9.3–9.4, and the popup has a
  summary and a full report (`docs/phases.md`, through 2026-10-10).
- **Real sites show what's missing.** On 2026-10-09 six real sites scored
  0/100, including ones the maintainer reports as ad-heavy, opening new tabs
  on ordinary clicks. The current rules read markup: link and form
  destinations, file names, link text. A click-hijacking layer is a
  *styling and geometry* pattern the current scanners never look at.
- **It needs nothing the extension doesn't already have.** See §4.

What this phase does **not** promise: that those particular sites will now be
caught. Which mechanism they use was never inspected (`docs/phases.md`,
2026-09-30 and 2026-10-09). A page-wide click *listener* leaves no overlay to
find (§6).

---

## 2. What gets built

The lesson's pipeline (Lesson 10.6.3 §1), fitted to this repo's layout:

| Stage | Lesson | Here |
| --- | --- | --- |
| Observation | `scanOverlayCandidates()` in `scanner/overlayScanner.js` | `scanner/overlay-scanner.js`, a content script. For each element with a non-zero box: `tagName`, computed `opacity` and `pointer-events`, and its `getBoundingClientRect()` box. Plus the viewport size on the page observation. |
| Signals | `analyzeOverlaySignals()` in `analyzer/overlayAnalyzer.js` | `analyzer/overlay-analyzer.js`, an ES module run in the service worker beside `detection/`, as every rule here already is (`docs/lesson-map.md`). |
| Rule | `detectClickInterception()` in `detection/overlayDetectionRule.js` | `detection/click-interception-rule.js`, finding type `possible-click-interception`. |

**The signals and thresholds are the lesson's** (Lesson 10.6.2 §2), as named
constants, not inline numbers (§4):

| Signal | Definition | Threshold |
| --- | --- | --- |
| `nearlyTransparent` | `opacity < 0.1` | 0.1 |
| `acceptsPointerEvents` | `pointer-events` isn't `none` | — |
| `coversMostViewport` | box area ÷ viewport area `> 0.7` | 0.7 |

Both thresholds are the lesson's starting values, which it calls "a heuristic
design decision, not a universal security boundary".

**The rule needs all three.** One signal alone isn't evidence (Lesson 10.5.1
§4; Lesson 10.6.1 §7 lists modals, cookie banners, menus and tooltips as the
common, legitimate overlays). Medium severity, as in Lesson 10.6.3 §4.

**Then, as a second step, the lesson's stretch exercise** (Lesson 10.6.3 §8;
10.6.2 §3): for a candidate that already has all three signals, check with
`document.elementFromPoint()` whether the browser would actually deliver a
click at an interactive element's centre (a link, button or form control) to
the candidate rather than to the control. If it would, severity becomes high.
I recommend including this step, because without it a transparent layer
*underneath* the page content would match the three signals but intercept
nothing. It lands as its own commit and smoke test, after the basic rule.

**Wired into Scan Page.** In the lesson, `scanForOverlayFindings()` has no
caller (Lesson 10.11.3 §5 says so). Here it runs with every other rule, and
its finding appears in the popup summary and the full report like the others.

**Reasons state measured values,** as Lesson 10.6.2 §6 asks ("lets a later
finding explain itself with the actual measured value"). Draft wording, to be
checked against hard boundary #4 when built:

- "A `div` covers 96% of the visible page."
- "Its opacity is 0.02, so it is nearly invisible."
- "It can receive clicks: its pointer-events value is `auto`."
- (step two) "At the centre of a link on this page, the browser would deliver a
  click to this element instead of the link."

Never "malicious", "hijacks" or "steals": the evidence is a layering pattern,
and Lesson 10.6.1 §1 says so: "An overlay is an observable condition, not
proof of malicious intent."

---

## 3. Testing

Lesson 10.6.4 is the test plan, and it's adopted as written:

- **The six-case matrix** (§3): no overlay; full-viewport transparent overlay
  (flag); visible full-screen modal; decorative transparent element with
  `pointer-events: none`; small transparent overlay; large opaque fixed panel.
  Five of the six must produce nothing.
- **Boundaries** (§4): opacity 0.09 / 0.10 / 0.11 and coverage 0.69 / 0.70 /
  0.71.
- **Varied CSS** (§8) so tests check the pattern, not one set of numbers.
- **Viewport size, scrolling, late insertion, performance** (§9), the last
  with `performance.now()` on a page of a few thousand elements.
- **Clobbering** (Lesson 10.6.3 §2, §9): a form with controls named
  `getBoundingClientRect` and `tagName` must not end the scan. Reads go
  through `Element.prototype`, as `form-scanner.js` already does for forms.

As for every phase: unit tests in Node, a fixture page with its own test, and a
Brave smoke test before merge, plus a rescan of the real sites. The six cases
can't share one page, because two full-viewport layers interfere. So the fixture
would be a single `overlay-page.html` that builds one case at a time from its
address (`?case=transparent`), keeping one file to serve and one test to match.

---

## 4. Permissions and data

**No new permission.** The content script already runs on `<all_urls>`, and
`getComputedStyle()`, `getBoundingClientRect()` and
`document.elementFromPoint()` are ordinary DOM calls available to it. The
permission ledger doesn't change. If implementation finds otherwise, it stops
and comes back here.

**Hard boundaries.**

1. *No secrets:* observations are a tag name, two style values and four
   numbers per element. No text, no attribute values, no field values.
2. *Local-first:* nothing leaves the extension, as now.
3. *Minimum data:* only the fields the rule uses, which is the lesson's own
   scope decision (Lesson 10.6.3 §2: not `position`, `z-index`, `visibility`
   or `display`, unless §5 below shows one is needed).
4. *Calibrated claims:* the reasons above describe layout, not intent.

---

## 5. Open questions, settled during the phase by measurement or docs

**All three settled 2026-10-10 by the step-1 Brave smoke test**
(`docs/phases.md`, eighteenth smoke test):

- *visibility: hidden* — it doesn't catch clicks. With a full-viewport
  `visibility: hidden` layer over the button, the browser targeted the
  button and clicks reached it. So `visibility` is now recorded, and a
  `hidden` element isn't reported. `collapse` wasn't measured and stays
  counted.
- *Raw area or the visible part* — the lesson's raw area is kept. An
  off-screen layer is reported. It doesn't catch clicks while off-screen
  (the browser targeted the button), but it would catch them once scrolled
  to, so reporting it is defensible. The reason says "area", not "covers".
- *Size and speed* — fine as built. On YouTube's home page, `scanPage()` took
  16 ms for 5,256 elements, with 2,621 overlay observations and a 398 KB
  scan. No narrowing.

The questions as originally posed:

- **Does `visibility: hidden` stop an element receiving clicks?** MDN's
  `visibility` page (checked 2026-10-10) says only that a hidden element
  "cannot receive focus", and says nothing about pointer events. If hidden
  elements can't be clicked, the lesson's scanner, which doesn't record
  `visibility`, would flag elements that intercept nothing. To be measured in
  Brave with a fixture case. `visibility` would be recorded only if needed.
- **Coverage: raw area or the part inside the viewport?** The lesson divides
  the box's whole area by the viewport's (Lesson 10.6.1 §4), so a large
  transparent element scrolled off-screen still counts. Follow the lesson
  first, and record the off-screen behaviour as a test.
- **Size and speed on large pages.** One observation per element means about
  4,700 entries on YouTube's home page (4,697 elements in the 2026-10-06 rescan), roughly half a
  megabyte per scan message, by estimate. To be measured. The observation
  list is **not** to be capped or trimmed by position: the 2026-10-09
  submitter-cap test showed a cap ahead of detection lets a page hide the one
  entry that matters. If it's too slow, the fallback is to decide in the
  content script which elements are worth sending, using a rule written down
  and tested as such, not a count limit.

---

## 5a. Amendment, 2026-10-18: layers that draw nothing

Accepted by the maintainer, 2026-10-18, after mangafreak's `div#dontfoid`
(`docs/phases.md`). That layer was fixed to the window, at the highest
stacking order, and took every click. It drew nothing: opacity 1, but a
transparent background, no image, border, shadow, children or text. The
three-signal rule missed it because "nearly transparent" only reads
opacity.

- **New signal, `drawsNothing`:**
  - the element is a plain container (`div`, `span`, `a`, `section` and the
    like; not an image, video, canvas, frame or form control, which draw
    their own content);
  - its background colour has zero alpha, with no background image;
  - it has no border, outline, box shadow or backdrop filter;
  - it has no `::before` or `::after` content;
  - it has no child elements and no text.
- **Reported only when the browser's hit test confirms it** takes clicks
  meant for the page's links, buttons or fields, then at high. An empty
  full-window container is otherwise an ordinary thing. A medium finding
  on that shape alone would mostly be noise.
- **The scanner records the paint facts only for elements the hit tests
  name.** That's a few elements per page, not every one, which keeps the
  observation small and the `::before`/`::after` reads cheap. It's a rule
  tied to what the browser reported, not a count cap.
- **Reason, in decision 0008's style:** "It draws nothing you can see: its
  background is transparent, and it has no image, border, text or other
  content."

## 6. Still out of scope

- **Inspect mode and the element panel** (Lessons 10.7–10.9): still deferred.
- **Click listeners and navigation observation** (Chapter 10.14): a
  `document`-wide click handler that opens a tab leaves no layer to find, and
  observing it needs a `document_start` recorder and a navigation design
  (Lessons 10.14.1–10.14.2). A later phase, with its own record.
  **Amended 2026-10-12:** new tabs opened from a page after a press on it
  are now in scope, per `0004-new-tab-observation-phase.md`. Same-tab
  navigation pairing stays out.
- **Anything inside cross-origin iframes.** The content script runs in the top
  frame only. An ad *iframe* that is itself transparent and full-viewport *is*
  visible to this scanner, because the iframe element belongs to the page.
- **Blocking, removing or disabling an overlay.** Awareness only, as everywhere
  else in this pass.
- **Re-scanning automatically.** A scan is a snapshot taken when the user presses
  Scan Page (Lesson 10.6.3 §7: "Scanning on a timer"). An overlay added on the
  first click, or after the scan, isn't seen until the next scan.

---

## 7. Alternatives considered

- **Stay MVP-only.** Defensible, since 0002 drew the line deliberately. But the
  real-site scans show the current rules can't see the class of trick the
  project's own proposal leads with (proposal §9, "Hidden and Transparent Click
  Overlay Detection").
- **Navigation observation first.** It would see click listeners that overlay
  detection can't. But it needs a new `document_start` content script, a
  departure/arrival design and possibly the `webNavigation` permission, with
  its "Read your browsing history" warning (Lesson 10.14.1 §7). That's a larger
  change, better made with overlay detection already in place.
- **Overlay detection with inspect mode, as Chapter 10.7 continues.** More UI
  surface than this phase needs. The finding fits the existing popup and
  report.

---

## Sources

- Lessons 10.6.1–10.6.4 (`curriculum/`, read in full 2026-10-10); Lesson
  10.11.3 §5 (overlay finding has no caller in the course); Lessons
  10.14.1 §7 and 10.14.2 (navigation observation scope).
- MDN, `visibility` (checked 2026-10-10): https://developer.mozilla.org/en-US/docs/Web/CSS/visibility
- `docs/phases.md`: real-site scans of 2026-09-30 and 2026-10-09; the
  submitter-cap test of 2026-10-09.
- Project proposal §7–§9 (`curriculum/WebSentinel_Revised_Project_Proposal.docx.txt`).
