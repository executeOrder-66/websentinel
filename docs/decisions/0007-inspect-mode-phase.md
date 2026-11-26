# WebSentinel — Inspect Mode Phase

**Date:** 2026-10-17
**Status:** Accepted 2026-10-17 by the maintainer, as written; changes to follow from testing.
**Amends:** decision 0002, "Scope for this build pass", which defers "inspect
mode (Lessons 10.6–10.8)" and the element panel (Lessons 10.7–10.9).

This record proposes Inspect Mode as Lessons 10.7.1–10.9.3 teach it: the
person points at one element, and WebSentinel says what it can observe about
it and which of its checks match. It follows the lessons' pipeline. It
departs from them in four places, each argued in §3–§6. Lesson citations are
to the copies in `curriculum/`, all nine read in full on 2026-10-17.

---

## 1. Why now

- **It is the project's core question.** The README opens with "what is
  likely to happen if I click this?" Automated scans answer a page-wide
  question. Inspect Mode answers it for one element, which is what makes
  WebSentinel different from a blocker (Lesson 10.7.1 §1).
- **It reuses what exists.** Lesson 10.7.1 §2 calls it "a second entry point
  into" the existing architecture, "not a second detector". The scanners,
  rules and wording already built are what it runs.
- **The blocking work is done** (Phases 10–12), and the course's remaining
  main track is Chapters 10.7–10.9.

---

## 2. What gets built

The lessons' pipeline (Lesson 10.8.3 §1), fitted to this repo:

```text
Popup "Inspect an element" → content script: inspect mode on
Hover → highlight (no analysis)
Press → select without activating → observe that one element
      → service worker: the same rule lists the page scan uses → findings
      → in-page panel: element, findings, destination, observations
Esc, the panel's Stop button, or the popup → inspect mode off
```

| Part | Lessons | Here |
| --- | --- | --- |
| Controller and state | 10.7.1 §3, 10.7.2 §8 | `inspect/inspect-controller.js`, a content script: off, selecting, showing a result |
| Highlight | 10.7.2 | `inspect/highlight.js`: one extension-owned `div`, `pointer-events: none`, positioned from `getBoundingClientRect()` through `Element.prototype` |
| Selection | 10.7.3 | `inspect/selection.js`: raw target and selected target, nearest interactive ancestor, WebSentinel's own UI excluded. Without activation: §3 |
| Element observation | 10.8.1–10.8.2 | `inspect/element-observation.js`: the profile, the destination carrier, and the observations the rules take, from the scanners' own per-element functions (§4) |
| Analysis | 10.8.3 | In the service worker, not the content script (§4) |
| Panel | 10.9.1–10.9.2 | `inspect/panel.js`: a closed shadow root (§5), rendered with `textContent`. Since decision 0026: `inspect/side-panel.html` in the browser's side panel, drawn by `inspect/side-panel-view.js`, sent its view by `inspect/panel-link.js` |
| Exclusions | 10.9.3 | `scanner/extension-ui.js`: `isExtensionElement()` through `Element.prototype.closest`, used by the overlay scan, the hit tests, hover and selection |

**Starting and stopping.**
- **Start:** the popup gains an "Inspect an element" button. Its message
  goes to the service worker, popup-only like the blocking switch, and on
  to the active tab's top frame.
- **On start, the panel opens** with an instruction: "Click an element to
  inspect it. Press Esc to stop."
- **Stop:** Esc, the panel's "Stop inspecting" button, or the popup's
  button again. Each removes the highlight and the panel, and the page
  behaves normally again.

---

## 3. Selecting without activating (departs from Lesson 10.7.3 §3 and §8)

Lesson 10.7.3 §2's principle is "**Inspect the element without activating
the element.**" Its code doesn't meet it on a hostile page.

- **Its listener runs too late.** It listens for `click` on `document`, in
  the bubble phase, and calls `preventDefault()`. By then the page's own
  `pointerdown`, `mousedown` and target-phase `click` handlers have run.
- **The Pirate Bay case.** That page opens its pop-under from a
  `mousedown` handler on `document` (`docs/phases.md`, 2026-10-12), so
  selecting any element there would open the tab.
- **A page can also stop the click before it arrives.** A `click` handler
  that calls `stopPropagation()` keeps the event from ever reaching that
  `document` listener, so a link would navigate.

**Proposed.** A small interceptor is registered at `document_start` on
`window`, in the capture phase: the first listener any press reaches.
Lesson 10.14.2 §3 measured that a `document_start` listener on `window`
runs before the page's own. It does nothing while Inspect Mode is off.
While Inspect Mode is on, for `pointerdown`, `pointerup`, `mousedown`,
`mouseup`, `click`, `auxclick`, `dblclick` and `contextmenu`:

- **WebSentinel's own UI** passes through untouched, so the panel's buttons
  work. It's recognised on the event's composed path, which with a closed
  root stops at the host.
- **Anything else** gets `preventDefault()` and `stopImmediatePropagation()`.
  Selection happens on `click`.

This is more intrusive than the lessons advise: Lesson 10.7.3 §3 and Lesson
10.9.1 §5 say to avoid `stopImmediatePropagation()`. But it applies only while
the person has asked to inspect, and it's the only way the lesson's own
principle holds. Outside Inspect Mode nothing changes. Hover events aren't
stopped, because `mouseover` can't grant the user activation a
`window.open()` needs. Keyboard activation isn't intercepted, except Esc to
stop (§9).

**One consequence.** While Inspect Mode is on, the page receives no presses.
So the panel's close button **ends Inspect Mode**, rather than only closing
the panel as Lesson 10.9.3 §5 has it. Otherwise a closed panel would leave
the page silently unclickable.

---

**Build notes, 2026-10-17.** Changes from the text above, found while
building:

- **Selection happens on `pointerdown`,** the press's first event, not on
  `click`. It no longer depends on later events still firing once this one
  is cancelled.
- **WebSentinel's UI is recognised by identity,** in a WeakSet in the
  isolated world, not by class as Lesson 10.9.3 §2 does. A page could
  otherwise put `websentinel-ui` on its own overlay and hide it from the
  scans.
- **Presses on WebSentinel's UI are cancelled too,** so the page never sees
  them. On Pirate Bay a press on the panel would otherwise reach the
  page's `mousedown` handler. The controller hands the click to the panel,
  which finds its button with the shadow root's own `elementFromPoint()`.
- **Two highlights:** dashed for hover, solid for the selection, so the
  selection stays visible while choosing another element.
- **A submit button carries its form's destination**, its own `formaction`
  first: Lesson 10.8.2's stretch exercise. Without it, the panel said "no
  destination" for a button that sends a form elsewhere.
- **`popup/presentation.js` is also a content script,** so the panel names
  findings as the popup does. None of its names clash with the scanners'.

**Amendment, 2026-10-18: looking underneath.** Accepted by the
maintainer. On mangafreak a click-catching layer covered the page, so every
click in Inspect Mode selected it and nothing beneath could be reached.
- **What's listed:** at the press point the controller reads the stack of
  elements the browser would hit (`Document.prototype.elementsFromPoint`).
  It keeps one entry per separate layer, dropping each entry's ancestors.
- **What the panel shows,** when there's more than one layer: "Under this
  spot", listing them top first, and you can click one to inspect it. It's
  normalised to its nearest link, button or field, as any selection is.
- **What it doesn't change:** the top layer stays the default selection,
  since it's what a real click would hit.
- **What each entry shows:** only the tag and the first 40 characters of
  the element's text.

**Amendment, 2026-11-16 (decision 0020): the hit tests.** The table's
"Exclusions" row lists the hit tests among the places that leave
WebSentinel's UI out. Until decision 0020 they didn't: the panel answered
the hit test where it lay, and a control under it wasn't counted as
covered (F21). They now look past it. The same row's
`Element.prototype.closest` was already replaced by the build notes
above: the UI is recognised by identity.

## 4. Observing one element; analysing in the worker (departs from Lesson 10.8.3 §6)

The lessons run `analyzeElement()` and the detection rule in the content
script. Here the rules run in the service worker as ES modules
(`docs/lesson-map.md`), so the split is:

- **Content script:** builds the selected element's observations in the
  shapes the scanners already produce. The scanners' per-element logic is
  factored out of `scanLinks()`, `scanForms()` and `scanOverlays()`, as
  `observeLink(link)`, `observeForm(form)` and `observeOverlay(element)`,
  and the page scans call the same functions. That is what Lesson 10.7.1 §6
  asks for: Inspect Mode and the page scan can't disagree about an element.
- **What is observed:**
  - **The profile:** tag, the first 200 characters of text with
    `isTruncated` (Lesson 10.8.1 §4), geometry, opacity, position, z-index,
    pointer-events.
  - **The destination carrier:** the element itself, or the link around it
    (Lesson 10.8.2 §2).
  - **Rule inputs:**
    - a link observation when the carrier is a link;
    - a form observation when the element is a form or a submit control in
      one;
    - the selected element's overlay observation, with hit tests of the
      page's controls against it, so the overlay rule can say whether this
      element would take their clicks.
- **Service worker:** a new message from the tab's top frame,
  `inspect-element`.
  - The reply is validated as scan replies are.
  - It runs `LINK_RULES`, `FORM_RULES` and `OVERLAY_RULES` on those
    observations and replies with the findings.
  - Nothing is stored.
  - A compromised page could send made-up observations, and would only get
    findings about them in its own tab's panel.

**Never read:** a field's value (hard boundary #1), a full URL (destinations
are stored in their `describeUrl()` form), or more than 200 characters of
text.

---

## 5. The panel's shadow root is closed (departs from Lesson 10.9.1 §2)

**Superseded 2026-11-26 by decision 0026:** the panel is no longer in the
page. It's an extension page in the browser's side panel, beside the page,
so there's no shadow root, and the page can't cover, remove or read it. This
section is kept as the record of the in-page panel.

Lesson 10.9.1 §2 chooses `"open"`: it reasons that the page "is never a peer
whose access to the extension's own injected structure needs hiding". For
WebSentinel that's the wrong threat model. The page being inspected is the
party whose behaviour the panel reports on, and with an open root its
scripts can read `host.shadowRoot` and rewrite what WebSentinel says, for
example replacing "High" with "No findings".

- **Closed.** MDN: with `"closed"`, the host's "shadowRoot property is set to
  `null`", and only code that "stor[es] the value returned by the function"
  can reach it. WebSentinel calls `attachShadow()` from its isolated world,
  so the page's own scripts can't patch that call to capture the reference.
- **What it doesn't stop:**
  - **Removal:** the page can still remove the host. The panel then
    re-attaches it, or ends Inspect Mode, whichever proves simpler.
  - **Covering:** the page can cover the host with its own drawing.
  - **Fakes:** the page can draw a fake panel at any time, with or without
    WebSentinel.

  The page-proof surface is the extension's own popup (§8).
- **The rest of Lesson 10.9.1 stands:**
  - position and size as inline styles on the host;
  - an explicit typography baseline;
  - nodes built with `createElement` and `textContent`, never `innerHTML`;
  - the `websentinel-ui` class.

---

## 6. What the panel says (follows Lesson 10.9.2, one departure)

Four sections, as Lesson 10.9.2 lays them out: Element, Findings, Destination,
Observations.

- **Findings:**
  - each finding's label and severity, from `popup/presentation.js` so the
    panel and the popup word a finding identically;
  - its reasons;
  - with none: "None of WebSentinel's checks matched this element. That is
    not the same as the element being safe."
- **No risk score** (departs from Lesson 10.9.2 §4, which shows
  `calculateRisk()` over the element's findings). A 0–100 number next to
  one element invites reading it as the page's score, which the popup
  already shows on its own terms. Severity says what the score would.
- **Destination:**
  - the category in Lesson 10.9.2 §5's flat wording;
  - a note when the destination belongs to a link around the element;
  - host and path only for an `http(s)` destination. Otherwise only the
    scheme, the `isHttp` gate that keeps a `javascript:` or `data:`
    payload off screen (Lesson 10.9.2 §5);
  - "Query string and fragment not shown." when there was one;
  - download indicators as booleans and a path extension.
- **Observations:** size, position on screen, opacity, CSS position,
  z-index, pointer-events (Lesson 10.9.2 §6).

---

## 7. Permissions and data

**No new permission.** The content scripts already run in every page's top
frame. The popup→worker→tab path is the blocking switch's. `activeTab` is
already held.

**Hard boundaries.**

1. *No secrets:* no field value is read. A fixture prefills a password field,
   and a test fails if any value reaches an observation.
2. *Local-first:* observations go from the content script to the service
   worker and back, inside the browser.
3. *Minimum data:* 200 characters of text, destinations in `describeUrl()`
   form, nothing stored.
4. *Calibrated claims:* the panel describes, never "safe" or "malicious",
   and says what an empty result doesn't mean.

---

## 8. Open questions, to settle while building

- **Does Brave let a press through anywhere** the interceptor should have
  stopped? The fixture's Pirate Bay case (a `document` `mousedown` handler
  that calls `window.open()`) must open no tab while inspecting.
- **Does the page's removal of the panel need handling**, re-attaching
  versus ending Inspect Mode?
- **Should the popup also show the last inspection's result,** the surface a
  page can't tamper with? Not proposed for this phase. It would need the
  result kept briefly in `chrome.storage.session`.
- **`chrome.sidePanel`** would put the results in extension-owned UI beside
  the page. It needs the `"sidePanel"` permission (Chrome 114+). Whether
  Brave supports it is unverified, so it's recorded as an alternative, not
  proposed. **Taken 2026-11-26** (decision 0026, flag F29): measured in
  Brave 1.98.62, the page narrows beside it.

---

## 9. Phases

| Phase | Builds | Done when |
| --- | --- | --- |
| 13 | The interceptor, controller, highlight and selection; the popup's start/stop button; Esc | In Brave, inspecting the fixture's link, form and Pirate Bay-style page activates nothing, and the highlight follows the pointer |
| 14 | Per-element observation (the scanner refactor) and the worker's `inspect-element` analysis | The fixture's elements give the findings the page scan gives them, in Node and in Brave's console |
| 15 | The closed-shadow panel and its rendering; `isExtensionElement()` in the scans | The panel shows each fixture case as the page lists it; a `javascript:` link's payload never appears; a scan with the panel open doesn't list WebSentinel's own UI |

**Testing.** Node tests for each module, as for every phase, with mutation
checks. Fixture: `tests/fixtures/inspect-page.html` with its test. Cases:

- a plain button;
- a link with URL signals;
- a button inside a link;
- a `javascript:` link;
- a `target="_blank"` link;
- a form with a prefilled password field;
- a form whose controls are named `tagName`, `closest`, `action` and
  `isConnected`;
- a transparent overlay over a button;
- a `document` `mousedown` handler that calls `window.open()`;
- a link whose own `click` handler calls `stopPropagation()`.

---

## 10. Still out of scope

- **Inside iframes.** Selecting an iframe inspects the iframe element (its
  source); its contents aren't reachable from the top frame (Lesson 10.7.3
  §11). **Amended 2026-11-25** (decision 0025): while Inspect Mode is on, a
  clear WebSentinel layer over each frame takes the press, so a press on a
  frame selects the frame element and the frame's page gets nothing. Its
  contents stay out of reach.
- **Selecting by keyboard,** and blocking keyboard activation while
  inspecting.
- **A history of inspections,** or showing them anywhere but the panel.
- **The side panel API** (§8).
- **Activity events, notification-scam rules and the dashboard**
  (Chapters 10.10, 10.12, 10.16). **Amended 2026-10-24** (decision 0011):
  Chapter 10.12's Allow-button rule is now in scope, in Inspect Mode, with
  the page's own notification request seen in the page scan.

---

## Sources

- **Lessons 10.7.1–10.9.3** (`curriculum/`, read in full 2026-10-17);
  Lesson 10.14.2 §3 (listeners registered at `document_start` run first).
- **MDN,** `Element.attachShadow()` (read 2026-10-17):
  https://developer.mozilla.org/en-US/docs/Web/API/Element/attachShadow
- **Chrome for Developers,** `chrome.sidePanel` (read 2026-10-17):
  https://developer.chrome.com/docs/extensions/reference/api/sidePanel
- **This repo:**
  - `docs/phases.md`: the Pirate Bay diagnostic, 2026-10-12;
  - `docs/lesson-map.md`: rules in the service worker;
  - decisions 0002 and 0004.
