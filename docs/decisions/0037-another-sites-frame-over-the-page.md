# WebSentinel — Another Site's Frame Over the Page (F9, frames)

**Date:** 2026-11-27
**Status:** Accepted 2026-11-27 by the maintainer ("approved, go with A for
3a, 3b, 3c and 3d"): more than 70% of the window, Medium, the hit test
required, and Inspect Mode too. The maintainer had asked for F9's frames
next ("commit & go with F9 frames"), to close MVP line 10.

**What's open.** Flag F9 in `docs/integration-review.md`: "No rule reads the
button or iframe observations … It's behind two MVP lines." Release 1.0.0's
checklist (`docs/release-1.0.0.md` §3), line 10, "Basic suspicious iframe
analysis": "Not met. The scanner records iframes; no rule reads them."
Decision 0034 §5 put "F9's first half: a check for embedded frames, closing
MVP line 10" fourth in the agreed order. This decision is that check.

**Why it needs a decision:** a new finding, new facts in the scan, and new
words in the popup and the reports.

---

## 1. What WebSentinel sees of frames now

- **The frame list** (`scanner/iframe-scanner.js`, Lesson 10.3.4 §3
  ("`scanner/iframeScanner.js`")): for each `<iframe>`, its address without
  credentials, query or fragment, its title, its sandbox tokens and whether
  it has `srcdoc`. No rule reads it. It's the markup, not what's on the
  screen: a hidden frame reads the same as a shown one (`docs/test-cases.md`,
  the frames rows, after Lesson 11.2.5 §3 ("Large Hidden Iframes")).
- **The overlay rule already counts a frame as a layer.** A nearly
  transparent frame (opacity under 0.1) as large as most of the window is
  "Possible click interception", Medium, and High when the browser's hit
  test sends a link's, button's or field's click to it. In the frames
  fixture, `f4` and `f8` are High and `f5` Medium.
- **Nothing inside a frame is read, and this keeps it so.** Another site's
  frame is its own document, closed to the page, and WebSentinel's content
  script runs only in the top frame.
- **What no rule sees.** Lesson 11.2.5 §3: "`f6` is what the rule cannot
  see: a full-viewport frame at full opacity takes every click." Our
  fixture has two such states, and neither is reported:
  - `f6`: the frame's page is visible, so it fills the window;
  - `f9` (added): the frame's page draws nothing, so the buttons show
    through it, and every press goes to the frame.

  From outside the frame, the two look the same.

## 2. What was measured

On 2026-11-27, in headed Brave 1.98.62:
- a throwaway profile, with WebSentinel loaded (its blocking on) and
  Brave's Shields as they come;
- the front pages of 15 sites, each read 9 seconds after loading, at 1,400
  by 713;
- for each frame: its box inside the window, its styles, and which element
  the browser's hit test gives at the 81 points of a 9-by-9 grid.

| What | Found |
| --- | --- |
| Pages with no frame | 7: amazon.com, en.wikipedia.org, stackoverflow.com, weather.com, espn.com (which went to espn.in), dailymail.co.uk (which went to dailymail.com), booking.com |
| Pages with frames | 8: bbc.com 3, theguardian.com 2, edition.cnn.com 6, nytimes.com 2, reddit.com 2, youtube.com 2, forbes.com 7, imdb.com 1 |
| Frames hidden or tiny (not drawn, `display: none`, or 2 px or less on a side) | 23 of those 25, on all 8 pages |
| Frames covering 30% of the window or more | 1: theguardian.com's consent dialog, from `sourcepoint.theguardian.com`, 98.9% of the window, opacity 1, taking all 81 grid points |

So:
- **A frame over most of the window was rare:** 1 page in 15. That one
  is the site's own, on a subdomain, which our host comparison counts as
  the same site (`detection/host-relations.js`, as the form rule uses it).
- **Hidden and tiny frames are common:** 23, on 8 pages of 15. Lesson
  11.2.5 §3 found not flagging its hidden frames was right ("Not flagging
  the four others is right"): none of them can take a click.
- **Not measured:**
  - pages past the front page, and pages behind a sign-in;
  - other regions' consent dialogs (this machine is outside the EU);
  - ad interstitials, which the blocking may have removed;
  - Chrome.

## 3. The change, and the maintainer's choices

**The frame list gains facts** (scanner only):
- each frame's box;
- its computed opacity, visibility and pointer-events;
- the tags of the controls whose clicks the browser's hit test sends to it,
  from the overlay scanner's existing hit tests.

Its address is kept as now, and nothing inside it is read.

**A new finding, "Another site's frame covers this page"** (detection).
A frame is reported when all of these hold:
- **another site:** its address is http(s), on a host that isn't the
  page's, a subdomain of it, or its parent (`host-relations.js`). A frame
  the page writes itself (`srcdoc`, `about:blank`, `data:`) isn't another
  site;
- **it covers most of the window** (3a), measured inside the window. So a
  frame placed off-screen, like `f5`, covers nothing;
- **it isn't nearly transparent:** opacity 0.1 or more. Below that it's
  the overlay rule's, so no frame gets both findings;
- **it can take clicks:** it isn't `visibility: hidden`, and it doesn't
  have `pointer-events: none`;
- **(3c) the hit test confirms it sits on this page's controls.**

Proposed words (decision 0008), with Medium as 3b recommends:
- **Label:** "Another site's frame covers this page".
- **Reasons:** "A frame from consent.example covers 99% of the window."
  and "The browser sends clicks on 2 buttons and 30 links of this page to
  it instead." Here "from" names the address the page gave the frame. The
  frame may have moved to another page since, which WebSentinel can't see.
- **Context:** "Cookie and sign-in dialogs from other services often look
  like this. A page can also use one to show another site's page, or an
  invisible one, where you expect this page. WebSentinel can't see inside
  the frame."

**Unchanged:** the overlay rule, hidden frames, and how the frame's address
is kept.

The choices:
- **3a, how much of the window "most" is:**
  - **A (recommended): 70%,** the overlay rule's own threshold (Lesson
    10.6.2 §4, "Avoiding Magic Numbers"), counted inside the window;
  - **B: 50%.** This reports more large frames, still only over this
    page's controls (3c A).
- **3b, the level:**
  - **A (recommended): Medium.** From outside, WebSentinel can't tell a
    visible page from another site (`f6`) from an invisible one (`f9`);
  - **B: High,** as the overlay rule when the hit test confirms. This
    treats every such frame as `f9`, including a third-party consent
    dialog;
  - **C: Low.**
- **3c, the hit test:**
  - **A (recommended): required.** At least one of this page's links,
    buttons or fields sends its click to the frame. A big video or map
    beside the controls isn't reported. Neither is a page that is only a
    frame (frame forwarding: the address bar shows one site, the window
    another), since it has no controls of its own under the frame;
  - **B: not required.** Size alone is enough, so both of those are
    reported too.
- **3d, Inspect Mode:**
  - **A (recommended): the same check** for a frame selected in Inspect
    Mode (decision 0025), with its own hit tests, as an overlay already
    gets (decision 0007 §4);
  - **B: the page scan only.**

## 4. Hard boundaries

1. **Secrets:** nothing inside a frame is read. The new facts are a box,
   three styles and control tags.
2. **Local-first:** nothing is sent.
3. **Permissions:** none: no `all_frames`, and no new host access.
4. **Claims:** the finding states the address the frame was given, how much
   of the window it covers, and where the browser sends clicks. It says
   nothing of what the frame shows, since WebSentinel can't see inside it,
   and "covers" is measured inside the window.

## 5. Testing

- **Node:**
  - the scanner's new facts, on the fake DOM;
  - the rule at each edge: 70% and just under, opacity 0.1 and just
    under, a related host, `srcdoc`, no hit test, off-screen, `visibility:
    hidden` and `pointer-events: none`.
- **The frames fixture:**
  - `f6` and `f9` stay without the new finding. Their frames are on
    `elsewhere.localhost`, which our host comparison counts as a subdomain
    of `localhost`, as the forms fixture found (`docs/test-cases.md`);
  - new states with a frame from `127.0.0.1:8001`: opaque over the
    buttons (reported), drawing nothing over them (reported), beside them
    (not reported), covering 60% of the window over them (not reported),
    and each in Inspect Mode;
  - predictions hashed first, a control on `main`'s files, and mutation
    checks.
- **Measured again** with the built code, on the same 15 front pages: no
  new finding expected but on a page measured to have such a frame.
- **Brave:**
  - the new states, by page scan and in Inspect Mode;
  - `f4` to `f9` as before;
  - theguardian.com and bbc.com without the new finding.

## 6. Not in it

- **Hidden or tiny frames** (§2; Lesson 11.2.5 §3).
- **Reading inside frames, or presses inside them:** out of scope
  (`CLAUDE.md`).
- **`<frame>` and `<frameset>`:** the scanner reads `<iframe>` only. A
  frameset page has no controls of its own under its frames anyway.
- **A frame's sandbox or `srcdoc` as a signal:** a sandbox limits a frame,
  and `srcdoc` is the page's own text.
- **Buttons:** F9's second half, later in the agreed order.

## Build notes, 2026-11-27

- **The change, as §3** (3a A, 3b A, 3c A, 3d A):
  - `scanner/iframe-scanner.js`: `observeIframe()` adds each frame's box
    (`getBoundingClientRect()`), its computed opacity, visibility and
    pointer-events, and `coveredControls`. The page scan takes those from
    the overlay scanner's own hit tests (`scanOverlays()` returns a lookup,
    `controlsCovering`, which holds the page's elements and is never sent);
    nothing is hit-tested twice. A hidden frame has a box of nothing;
  - `detection/frame-over-page-rule.js`, in a new list, `FRAME_RULES`
    (`detection/collect-findings.js`). `CONTROL_KINDS` and
    `describeControls()` moved from the overlay rule to
    `detection/element-words.js`, so both rules count controls the same
    way;
  - Inspect Mode: a selected frame's observation, with its own hit tests
    (`inspect/element-observation.js`); the worker gets the rule's inputs
    only, not the frame's title or sandbox tokens
    (`inspect/inspect-analysis.js`), and checks the list holds at most one
    (`isInspectionReport()`);
  - `popup/presentation.js`: the label and context line, as §3 proposed.
- **Three changes from §3's wording:**
  - "most of the window" is more than 70%, as the overlay rule compares
    (`>`): exactly 70% isn't reported. §5 had said "70% and just under";
    the tests check 70% exactly (not reported) and just over (reported);
  - the percentage is rounded down, so the reason never says more of the
    window than was measured (99.9% reads "99%"). The overlay rule rounds;
  - the second reason is the overlay rule's form, "Clicking the middle of 2
    buttons on this page would hit the frame instead.", not "The browser
    sends clicks on 2 buttons ... to it". The hit test checks each
    control's centre only, so the proposed words claimed more than it
    tests.
- **Two limits, not in §3:**
  - the box is the frame's own. A parent that clips it (overflow, a clip
    path) isn't taken into account, so a clipped frame's share could be
    overstated; the hit test still has to find the frame over a control.
    Not measured;
  - opacity isn't inherited. A frame at opacity 1 inside a nearly
    transparent wrapper gets the frame finding, and the overlay rule
    reports the wrapper, which the hit test names too: two findings, each
    true of its own element. A test pins it (added after the predictions).
- **The fixture:** `o1` to `o4` in `tests/fixtures/frames-page.html` and
  `frames-cases.js`, each with the two buttons and a frame from
  `127.0.0.1:8001` at opacity 1. `o3` and `o4` are bands across the
  window's width (25% to 100%, 0% to 60% of its height), so their share is
  the same in any window: the last Brave check's window was 1430 by 669,
  where fixed boxes would have given other shares. The page prints, for
  each frame at opacity 0.1 or more, every condition of the rule in the
  real window, and whether that predicts the finding.
- **Tests:** 43 new: the rule (16, one added after the predictions), the
  scanner (4), Inspect Mode (3, and the list of what goes to the worker),
  the worker (1, and the malformed list), and the frames fixture (3, and 16
  for `o1` to `o4`).
- **Predictions,** hashed before the first run (SHA-256 of the predictions
  beginning `92059ebf`, 2026-11-27 10:34 UTC):
  - **with the change:** 1847 tests, all predicted to pass; 1846 passed.
    The miss: `tests/report-builders.test.js` counts the finding types
    ("12 finding types since decision 0032"), so its section now has 78
    facts, not 73. The count was updated to 13. With the wrapper test,
    1848 pass;
  - **positive control** (`main`'s whole tree, this branch's tests): the
    19 predicted tests failed, and the count test, updated after the
    predictions; nothing else;
  - **mutation checks,** each on a scratch copy: 20 of 20 caught. 18
    failed exactly the predicted tests. The label removed failed 7, not 6:
    the count test again. The mutant meant to send the worker the whole
    frame observation was written wrong: its shorthand properties named
    variables that no longer existed, so it threw for every selected frame
    and failed 29 tests. Rewritten (its prediction written first), it
    failed the 1 predicted test;
  - one run of the whole suite on a mutant stopped making progress for 11
    minutes, with the test runner at full CPU and no test file running.
    Run again, it finished in 6 seconds with the predicted failure. Not
    explained; the remaining runs had a 3-minute limit, which none
    reached.
- **Measured again** with the built code (headed Brave 1.98.62, Chromium
  156, a copy of the working tree's extension, a throwaway profile, at 1400
  by 710; each scan asked for from inside the real popup, and the stored
  record read from the worker), as predicted:
  - **the 15 front pages of §2:** none has the new finding. theguardian.com
    showed its consent dialog again (98.9% of the window, opacity 1, from
    `sourcepoint.theguardian.com`): not reported, its host being part of
    the page's. No other page had a frame over 30% of the window at scan
    time. en.wikipedia.org and dailymail.com had "Unusual link address"
    (High), from the link rules, unchanged by this decision; amazon.com
    served a page of 39 elements, not its front page;
  - **the frames fixture,** from the maintainer's server (read only): `o1`
    and `o2` gave "Another site's frame covers this page", Medium, 25/100,
    with the two reasons word for word; `o3`, `o4`, `f6` and `f9` none, 0/100;
    `f4` High, 40/100, as before. Every status line on the seven pages said
    "as predicted" (9 a page). The frame lines read 100.0% for `o1`, `o2`,
    `f6` and `f9`, 75.0% for `o3` and 60.0% for `o4`, with 2, 2, 2, 2, 0 and 2
    controls under the frame; `f6` and `f9` "not another site".
- **Not verified:** the Brave check; Inspect Mode on a frame in Brave; a
  frame clipped by its parent; pages past the front page, consent dialogs
  shown in other regions, and ad interstitials; Chrome.

## Brave check, 2026-11-27

By the maintainer, in Brave with this branch's extension reloaded, at 1430 by
703 (1012 by 703 with the side panel open), read from screenshots:

- **`o1`:** with Inspect Mode off, every status line as predicted, the frame's
  "100.0% of the window inside it ... 2 controls whose middle goes to it".
  The popup: "Highest severity: Medium", "Risk score: 25/100.", "Another
  site's frame covers this page", "Medium · 1 part of the page". The full
  report: "Checked 27 parts of the page, including 0 links, 2 buttons, 0
  forms and 1 embedded frame.", the context line, and the two reasons word
  for word. Inspect Mode, a press on Button A: `<iframe>`, "Under this spot"
  `<iframe>` (inspecting) and `<button> Button A`, the finding (Medium) with
  both reasons, "A different site" `127.0.0.1:8001/frames-note.html`, 1012 ×
  703 px, fixed to the window. Picking `<button> Button A` in "Under this
  spot": the button, no finding, no destination. With Inspect Mode off, a
  click on Button A: "a frame reported a click", and "last click" "nothing
  yet".
- **`o2`:** the same, with `frames-blank.html`; the buttons showed through the
  frame.
- **`o3`:** no findings, 0/100; the frame line "75.0% ... 0 controls ... no
  finding is expected: as predicted". Inspect Mode, a press on Button A: the
  button, no finding. A click: "last click" `under-a`.
- **`o4`:** no findings, 0/100; the frame line "60.0% ... 2 controls ... no
  finding is expected: as predicted". Inspect Mode, a press on Button A:
  `<iframe>`, 1012 × 422 px, "A different site", no finding.
- **`f4`, `f6` and `f9`:** as predicted, by the maintainer's account; no
  screenshots.
- **Seen, as decision 0026's check recorded:** while Inspect Mode was on, the
  page's own hit-test line read `"<div>"`: NOT as predicted on `o1`, `o2` and
  `o4`. The `<div>` is WebSentinel's clear layer over the frame (decision
  0025). With Inspect Mode off, the line was as predicted.
- **theguardian.com and bbc.com:** no findings, 0/100. WebSentinel's ad and
  tracker blocking was off for both in this profile, so their ads loaded.
  The Guardian's consent dialog didn't show (its "Support the Guardian"
  banner is a `<div>`), so §2's consent frame was seen only in the headed
  measurement above. Inspect Mode on other sites' frames: Google's ad
  frames (`safeframe.googlesyndication.com`, 970 × 250) on both pages and a
  `piano.io` frame (965 × 64) on the BBC's: no finding, as the share of the
  window predicts.
- **Not seen:** the Page Scan Report of `o1` (optional); Chrome.
