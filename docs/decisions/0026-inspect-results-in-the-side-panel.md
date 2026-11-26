# WebSentinel — Inspect Mode's Results in the Browser's Side Panel (F29)

**Date:** 2026-11-26
**Status:** Accepted 2026-11-26 by the maintainer ("approved, go with A for
4a, 4b and 4c"), after option A was measured first ("go with A, measure it
first", §2). Built 2026-11-26, with §3 as the measurements before building
(§2a) shaped it; the Brave check is next.

**What was found.** The Inspect panel is a 340 px element fixed to the
page's right edge, drawn over the page (Lesson 10.9.1 §3, "Building the
Panel Container"). While Inspect Mode is on, nothing under it can be seen
or pressed. When a selected element lies under it, the element's outline
and light fill are drawn over the panel's text (F22). Decision 0025 made
this more common: advertisements can now be selected, and they're often
wide enough to reach under the panel (bbc.com, decision 0025's Brave
check). That's flag F29 in `docs/integration-review.md`. The maintainer
(2026-11-26): the outline is a symptom, and the panel blocking the right
side of the page is the central issue.

**Why it needs a decision:** it adds a permission (`"sidePanel"`), adds a
new extension page and removes the in-page panel. It also replaces what
Lessons 10.9.1 to 10.9.3 built.

---

## 1. What happens now

- **The panel is in the page.** It's a closed shadow root on an element
  appended to the page (decision 0007 §5), 340 px wide, fixed to the
  right edge, full height, at the highest `z-index`.
- **What it covers:** the right 340 px of the window, for as long as
  Inspect Mode is on. What's there can't be pressed for inspection,
  because a press there lands on the panel.
- **What else follows from it being in the page:**
  - F22: a selection's outline is drawn over the panel;
  - F23: a modal `<dialog>` makes the panel inert, under its backdrop;
  - F6: the page can see the panel's host element;
  - decision 0007 §5: the page can cover, remove or imitate the panel;
  - F21 (resolved by decision 0020): the hit tests have to skip the panel.

## 2. What was measured

On 2026-11-26, Brave 1.98.62 (Chromium 156.0.8078.74), with a throwaway
scratch extension that asked only for `"sidePanel"`. Each run used its own
throwaway profile and debugging port 19302, and a page served from
`127.0.0.1:19311`. The maintainer's server and profile weren't touched.

**Headless:** `chrome.sidePanel` is there, with `open`, `close`,
`setOptions`, `getOptions`, `getLayout`, `onOpened` and `onClosed`.

**Headed, a window 1430 px wide:**

| What was done | Result |
| --- | --- |
| `open()` from the service worker, with no press | Refused: "`sidePanel.open()` may only be called in response to a user gesture." The page stayed 1430 px wide |
| A press in the extension's popup: look up the tab, set the tab's options, then `open({ tabId })` | Opened for that tab (`onOpened` gave its id). The page narrowed from 1430 to 1012 px, and an element fixed to its right edge moved to 1012. 14 resize events while it opened |
| The same, waiting for `setOptions()` to finish before `open()` (a second press, in the popup still open from the first) | Opened for that tab, 1012 px, 21 resize events |
| A press in the page, sent by a content script to the worker, which calls `open({ tabId })`, before any tab options were set | Opened, but for the whole window (`onOpened` gave no tab id), 1012 px. `close({ tabId })` then refused: "No active tab-specific side panel for tabId" |
| A press on an extension page in another tab, with the tab's options set, then that tab made active | Opened for the tab, 1012 px |
| The side panel's own page | 417 px wide, on the right (`getLayout()`: `"side": "right"`) |
| Focus after a press in the popup or the page opened it | The side panel's page had focus, and the page didn't (`document.hasFocus()`) |
| Another tab made active | That tab was 1430 px wide: the panel was hidden there. Back on the first tab, it was shown again, 1012 px |
| `close({ tabId })` from the worker, with no press | Closed. The page went back to 1430 px. `onClosed` fired with the tab's id |

So in Brave the side panel sits beside the page and the page narrows. The
page isn't covered. This matches Chrome's reference, which says it hosts
content "alongside the main content of a webpage" but doesn't say whether
the page narrows. The reference names no browser but Chrome.

**Not measured:**
- what the person sees: these runs read the page's width, and no
  screenshot shows the browser's own UI;
- a real profile, where Brave's own sidebar shares the side of the window;
- whether the person can drag the panel wider or narrower in Brave;
- whether the popup closes when the panel opens (in these runs the
  window wasn't the active one on screen, and the popup stayed open);
- whether a press in the page gives focus back to it, so that the page's
  Esc works again;
- a side panel path with a query string (`?tab=…`);
- a tab-specific panel when the manifest names no default side panel;
- Chrome.

### 2a. Measured before building

On 2026-11-26, the same Brave, with a fourth throwaway extension: a popup,
a content script on `127.0.0.1:19311`, and a panel page that reads its tab
from its address and opens a port to the tab's top frame.

| What was done | Result |
| --- | --- |
| No `side_panel` key in the manifest | `getOptions({})` gave `{}`. A tab's panel set with `setOptions({ tabId, path, enabled: true })` opened |
| A path with `?tab=N` | The panel page read N from its own address |
| A press in the popup: Inspect Mode switched on through the worker, a round trip to the page, then `setOptions()` and `open()` in the popup | Opened, 1012 px |
| A press in the page: the content script asks the worker, which waits for the page's reply and `setOptions()`, then calls `open()` | Refused: "`sidePanel.open()` may only be called in response to a user gesture." Earlier, with no wait, the worker's call opened it (§2): the worker's own waits lose the press, the popup's didn't |
| The panel page's `chrome.tabs.connect(tab, { name, frameId: 0 })` | The content script's `onConnect` got it, with this extension's id and the panel page's address, `?tab=` included, and no tab. Messages went both ways |
| Another tab made active, then back | The panel page stayed, and its port stayed open |
| The worker switching the tab's panel off (`setOptions({ tabId, enabled: false })`), with or without `close()` first | Closed at once: the page went back to 1430 px, `onClosed` fired with the tab's id, the panel page was gone and the content script's port closed |
| The worker's `close({ tabId })` alone | Answered "closed", but 2 seconds later the page was 1297 px wide, the panel page was still there and `onClosed` hadn't fired |
| The panel page's own `close({ tabId })` | Answered "closed", and nothing changed within 1.5 seconds |
| The tab loading another page while the panel was open | The panel stayed open and the page stayed 1012 px. The panel page's port closed: "The page keeping the extension port is moved into back/forward cache, so the message channel is closed." |

The test window wasn't the active window on the screen in these runs:
`chrome.action.openPopup()` sometimes answered "Could not find an active
browser window." The half-done `close()` may come from that. Switching the
panel off closed it every time, so stopping does that.

---

## 3. The change (option A)

- **A new extension page, `inspect/side-panel.html`,** is shown in the
  browser's side panel, for the inspected tab only. It shows what the
  in-page panel shows now, in the same order and the same words:
  - the opening instructions;
  - the element;
  - "Under this spot";
  - "What WebSentinel found";
  - the destination;
  - the observations;
  - "Stop inspecting".

  It's written with `popup/presentation.js`, as the in-page panel and the
  popup are, with text only and no HTML from the page. It gets the
  dashboard's CSP, and `tests/page-policy.test.js` checks it.
- **Starting** (as §2a measured it): the popup's Inspect button asks the
  worker to switch Inspect Mode on, as now. When it's on, the worker sets
  the tab's side panel to `inspect/side-panel.html?tab=<id>` and answers
  with the tab, and the popup, still in the person's press, opens the
  panel. If the panel can't be set or opened, Inspect Mode is switched off
  again and the popup says "WebSentinel couldn't open its inspection panel,
  so Inspect mode is off." The manifest names no default side panel, so
  WebSentinel is in the side panel only for a tab being inspected.
- **Results:** the panel page opens a port to its tab's top frame
  (`inspect/side-panel.js`), and the content script
  (`inspect/panel-link.js`) answers only a port from that page, by name,
  this extension's id and the page's address. Over it goes a view, copied
  field by field: the element's profile, the layers' labels, the
  findings' type, severity and reasons, and the destination's host, path
  and flags. The page's text in it is coded when it's drawn (decisions 0019
  and 0022). Nothing goes by runtime message, which the worker would also
  hear, so the element's own text stays out of the worker (decision 0011
  §7). Nothing is stored, and the activity record is unchanged.
- **"Under this spot":** the side panel lists the layers by their labels.
  Picking one sends its position back over the port. The elements
  themselves stay in the content script.
- **Stopping:**
  - Esc in the page (as now), Esc in the side panel, "Stop inspecting" in
    the side panel, or the popup's button stops Inspect Mode. The content
    script tells the panel, and asks the worker to close it
    (`inspect-stopped`); the worker switches the tab's panel off, which
    closes it at once (§2a). The popup's button switching it off closes
    it too;
  - closing the side panel with the browser's own close button stops
    Inspect Mode: the worker's `onClosed` sends `inspect-stop` to the tab,
    and the panel's port closing stops it too;
  - leaving the page (`pagehide`) stops Inspect Mode, so a page kept in the
    back/forward cache comes back with it off. The panel page, its port
    closed, asks the worker to close it (`inspect-panel-closed`; the worker
    takes the tab from the page's own address).
- **Switching tabs:** the panel hides and comes back with its tab
  (measured). Inspect Mode stays on in its tab, as now.
- **What stays in the page:**
  - the highlights;
  - decision 0025's layers over frames;
  - the press guard;
  - decision 0020's hit-test skip, which the layers still need.
- **What goes:** `inspect/panel.js` and its closed shadow root, and
  `popup/presentation.js` from the content scripts, which only the panel
  used there. The panel page loads it instead.
- **The permission:** `"sidePanel"`, recorded in
  `docs/architecture.md`'s permission ledger. No host permission changes.

## 4. Choices for the maintainer

- **4a. The in-page panel:**
  - **A (recommended):** remove it. There's one place for results, and
    F22 and F23 go with it;
  - **B:** keep it as a fallback when the side panel can't open. That
    keeps two renderers and their tests, for a case Brave and Chrome
    don't have.
- **4b. Closing the side panel with the browser's close button:**
  - **A (recommended):** it stops Inspect Mode. With no panel there's
    nowhere to show a result;
  - **B:** Inspect Mode stays on, with highlights and selections but no
    results shown.
- **4c. A line about the narrower page:**
  - **A (recommended):** the opening text adds "While this panel is open,
    the page is narrower, so its layout may change." A page laid out for
    narrower windows changes when Inspect Mode starts;
  - **B:** no line.

## 5. What changes for the person

- **Nothing is covered.** The page narrows by the side panel's width:
  418 px in the measurement, the browser's own default. The page lays
  itself out again. A page that changes its layout for narrower windows
  shows that layout while inspecting, and Inspect Mode reports on what's
  shown.
- **The panel is outside the page:**
  - the page can't cover, remove or read it;
  - a modal dialog shouldn't grey it out (F23, expected, not measured);
  - a selection's outline can't cross it (F22);
  - the page no longer sees a panel element, but it still sees the
    highlights and the layers over frames (F6), and a resize.
- **Focus moves to the side panel when it opens** (measured), so Esc works
  there too.
- **Inspect Mode off:** nothing changes.

## 6. Hard boundaries

1. **Secrets:** the side panel gets what the in-page panel gets now. That
   never includes a field's value: decision 0022 leaves a field's text
   out.
2. **Local-first:** results move between the extension's own pages by
   message. Nothing is sent anywhere and nothing is stored.
3. **Permissions:** one added, `"sidePanel"`, traced to Inspect Mode's
   results in the ledger, in the same commit.
4. **Claims:** the panel uses the same words as now. The new line in 4c
   says what may happen to the layout, not what the page does.

## 7. Testing

- **Measured first, before building:** the measurements in §2 that weren't
  made, as far as a throwaway extension can make them. That means a path
  with a query string, a tab panel with no manifest default, and the
  popup's own order (Inspect Mode switched on, then the panel opened, in
  one press).
- **Node:**
  - the side panel page in the `node:vm` sandbox, as the popup is tested:
    it renders a result, ignores another tab's result, and sends a stop
    on Esc and a layer's position on a pick;
  - the worker with a fake `chrome.sidePanel`: the popup's start, closing
    on stop, stopping on `onClosed`, closing when the tab loads another
    page;
  - the content script: results go out by message, and no panel element
    is put in the page.
- **Fixtures:** the pages' Inspect predictions keep their words. Tests that
  read the in-page panel read the side panel page instead.
- **Mutation checks,** hashed first.
- **A headed check like §2,** in a throwaway profile: the real extension,
  a press in the popup, the page narrowed, a result in the side panel,
  "Under this spot", Esc in either place, the close button, a tab switch.
- **Brave, by the maintainer:**
  - what the panel looks like beside the page, with Brave's own sidebar;
  - the fixtures' Inspect states;
  - `m5`'s modal dialog (F23);
  - bbc.com's advertisements, including the one that ran under the old
    panel;
  - a page that changes layout when narrower.

## 8. Alternatives

- **B. A panel the person moves:** dock it left or right, or collapse it to
  a tab. It's small and needs no permission, but it moves the covering
  rather than ending it, and F22, F23 and F6 stay. It's the fallback if
  the Brave check finds the side panel unusable.
- **C. A panel that moves itself** to the side away from the selection. It
  jumps while the person works, a wide element is covered on either side,
  and it doesn't help before something is selected.
- **D. Narrowing the page ourselves,** by changing its layout to leave
  room. That rewrites the page, breaks elements fixed to the window, and
  the page can see it.
- **Keeping both panels:** §4a B.

## 9. Still out of scope

- inspecting inside a frame (decision 0025 §9);
- setting the side panel's width: the API has no width option;
- the Chrome pass (decision 0002 §1).

## Build notes, 2026-11-26

- **The change, as §3 describes:**
  - `inspect/side-panel.html`, `side-panel.css` and `side-panel.js` (new):
    the panel page, with the dashboard's CSP. A tab id is read from
    `?tab=` as digits only, since `Number()` reads a missing or empty value
    as tab 0;
  - `inspect/side-panel-view.js` (new): the in-page panel's drawing, moved
    from `inspect/panel.js` with its words unchanged, and §4c's sentence
    added to the opening text;
  - `inspect/panel-link.js` (new), in the content scripts in place of
    `popup/presentation.js` and `inspect/panel.js` (removed);
  - `background/service-worker.js`: the tab's panel set when Inspect Mode
    turns on, switched off when it stops, `onClosed`, and two messages,
    `inspect-stopped` from a tab's top frame and `inspect-panel-closed`
    from the panel page;
  - `content/content.js`: `inspect-stop`;
  - `popup/inspect-button.js`: opens the panel inside the press;
  - the manifest: `"sidePanel"`, with its ledger row (Chrome's
    permissions list shows no warning for it, read 2026-11-26).
- **Tests, set up first:** the content-script sandbox keeps the content
  script's `onConnect` listeners and gives a fake panel port
  (`connectPanel()`), and draws a view with the panel page's renderer
  (`renderPanelView()`, `panelText()`). The four fixture helpers read the
  panel's text that way instead of from an element in the page. The
  release fixture's Inspect step now names the classes the page sees
  (`websentinel-frame-shield` and `websentinel-inspect-highlight`) and no
  panel element, a change of behaviour this decision makes.
- **Predictions,** hashed with the 14 test and fixture files (SHA-256 of
  the predictions beginning `f115567e`, 2026-11-25 20:16:41 UTC, which was
  2026-11-26 on this machine's clock zone):
  - **with the change:** 1688 tests, as predicted. On the first run 3
    failed, each a fault of the test: `content-script.test.js`'s stand-in
    controller had no `stop()`; the view's field check expected `zIndex`,
    which the fake page leaves undefined and a JSON copy drops; and the
    panel page test compared an object from the sandbox's realm. Fixed in
    the tests. A fourth assertion was wrong in its claim: the worker does
    get a link's text, as a rule input in the link observations (for "Link
    text names a different site"), as it always has. Decision 0011 §7 keeps
    the element's own text, its profile, out of the worker; the test now
    checks that with a button. Then 1688 of 1688 pass;
  - **positive control:** the new tests on `main`'s extension files: as
    predicted, 22 of 24 panel tests failed (the 2 predicted to pass did),
    the panel page's and the release fixture's tests didn't load, and the
    worker's 6, the popup button's 2, the content script's 1 and the page
    list's 1 failed. In the four fixture files every failure, 196, was an
    assertion on the panel's text, as predicted without a count;
  - **mutation checks,** each on a scratch copy: 16 of 16 caught, each
    failing exactly the predicted tests.
- **The headed check** (as §2), the real extension copied, in a throwaway
  profile, on the maintainer's server read only, `frames-page.html?case=f4`:
  - the popup's press opened the panel and closed the popup, and the page
    went from 1430 to 1012 px. The panel page's address carried the tab;
  - a press at Button A: the frame's page got nothing (its effect line
    stayed "none"), and the panel showed `<iframe>`, "Under this spot"
    with `<iframe>` and `<button> Button A`, and "Invisible layer may
    catch your clicks" (High);
  - picking `<button> Button A` in the panel inspected it, unpressed;
  - another tab was 1430 px wide; back, 1012 px, with the panel;
  - Esc in the panel closed it, the page went back to 1430 px, and a
    press at Button A then reached the frame ("a frame reported a click");
  - started again, then the tab loaded another page: the panel closed,
    1430 px;
  - started again, Esc in the page: the panel closed, 1430 px.

  `chrome.action.openPopup()` sometimes refused with "Could not find an
  active browser window." until the page was brought to the front.
- **Not verified:**
  - the Brave check: what the panel looks like beside the page, with
    Brave's own sidebar in a real profile;
  - the browser's own close button (only `onClosed` from the API's own
    closing was measured, §2a);
  - focus coming back to the page after a press in it, for the page's
    Esc;
  - F23's modal dialog;
  - real advertisements, and a page that changes layout when narrower;
  - Chrome.

## Brave check, 2026-11-26

The maintainer, Brave, WebSentinel reloaded, Inspect Mode started from the
popup each time (screenshots of the page and the panel):
- **The panel opened beside the page,** on the right, and the page
  narrowed: the frames fixture's window line read "Window: 1012 by 703."
  The opening text ended "While this panel is open, the page is narrower,
  so its layout may change."
- **`f4`:** a press at Button A showed `<iframe>`, "Under this spot" with
  `<iframe>` (inspecting) and `<button> Button A`, "Invisible layer may
  catch your clicks" (High) with its four reasons, and "A different site",
  `elsewhere.localhost:8001/frames-note.html`, 1012 × 703 px. Picking
  `<button> Button A` in the panel inspected it ("Clicking this doesn't
  lead anywhere WebSentinel can tell."). The page's effect line stayed
  "none" throughout. With Inspect Mode off, a press there made the page
  write "a frame reported a click", at 1430 px wide.
- **The fixture's own hit-test line,** while inspecting, read `"<div>"`:
  NOT as predicted (predicted `"f4-frame"`), and "as predicted" again with
  Inspect Mode off. The page reruns its checks on every resize, and the
  narrower window made it recheck while decision 0025's clear layer lay
  over the frame; the browser's hit test answers that layer. The page's
  checks describe it with Inspect Mode off. Not a fault, and the page
  wasn't changed; recorded in `docs/test-cases.md`.
- **Esc and "Stop inspecting"** stopped Inspect Mode in every case listed.
- **Switching tabs** hid the panel, and coming back showed it again with
  its findings.
- **`m5`** (F23): with the modal dialog open, the panel wasn't greyed.
  Presses on the dialog's text and its Close button inspected them
  (`<p>` "Example dialog (fictional)", `<button>` "Close") without
  closing the dialog, and "Stop inspecting" worked.
- **bbc.com:** three advertisements' frames were selected, at 970 × 250
  px, each beside the panel: the selection's outline didn't cross it
  (F22). The page kept its layout at the narrower width, with the header's
  "Register" and "Sign In" in view.

- **Brave's own close button on the panel, the popup's Inspect button, and
  loading another page while inspecting** each closed the panel (the
  maintainer, reported after the screenshots). After the close button,
  whether Inspect Mode was off in the page (a press reaching it) wasn't
  reported; the Node tests cover that path (`onClosed`).

F29, F22 and F23 are resolved.
