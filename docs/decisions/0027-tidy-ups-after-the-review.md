# WebSentinel — Tidy-ups After the Integration Review (F2, F8, F19; F11)

**Date:** 2026-11-26
**Status:** Accepted 2026-11-26 by the maintainer ("approved, go with C for
F19 and A for F11"): F2 and F8 as §2 says, F19 logged with `console.info`
(§2 C), and F11 closed as kept (§3 A).

**What's open.** Four small flags from the integration review
(`docs/integration-review.md`, decision 0016):
- **F2:** `describeHeadline()` in `popup/presentation.js` has had no caller
  since 2026-10-18, when the popup's headline became a badge.
- **F8:** `content/content.js` writes "WebSentinel content script loaded."
  into every page's console.
- **F19:** a Scan Page on a page WebSentinel can't reach, such as the
  browser's own settings, is logged with `console.error`, which Brave's
  extension card shows as "Errors".
- **F11:** the full report page says "by severity" and the Page Scan
  Report "by level", in the same sentence about the score.

**Why it needs a decision:** each changes an extension file, and F8
departs from a lesson.

---

## 1. What happens now

- **F2:** `describeHeadline()` (`popup/presentation.js`) is defined, and
  mentioned in `headlineParts()`'s comment ("stays the plain-text form").
  Nothing calls it, not even a test.
- **F8:** line 15 of `content/content.js`. It runs on every page, top frame
  only. Page scripts can't read it, but anyone with the page's developer
  tools open sees that WebSentinel is installed. Lesson 9.3.2 §3
  ("Creating and Registering the Content Script") adds it as a first check
  that the content script loads, and §4 ("Reading the Page") uses it for
  that.
- **F19:** `answerScan()` in `background/service-worker.js` catches one
  failure for both "no tab" lookups that throw and a tab with no content
  script ("Receiving end does not exist", the browser's own pages), and
  logs it with `console.error`. The popup already says why, in a fixed
  sentence: "Couldn't reach this page. If it's a web page, reload the tab
  and scan again. The browser's own pages, such as settings, can't be
  scanned." Found in decision 0017's Brave check (2026-11-03).
- **F11:** `report/report.js` says "Each kind of finding adds points once,
  by severity: …"; `dashboard/report-builders.js` says "… by level: …".
  Each matches its own surface:
  - **"Severity"** is the badge's word on the popup, the Inspect panel and
    the full report page ("Severity: High", the maintainer's choice,
    2026-10-18);
  - **"Level"** is the dashboard's ("Findings: by name and level", a
    "Level" column) and the reports' ("Level Medium", "The highest level
    was …"), throughout decisions 0013 to 0015.

  Phase 22 recorded the difference as kept: "Each is consistent with
  itself."

## 2. The changes

- **F2:** remove `describeHeadline()`, and its mention in
  `headlineParts()`'s comment.
- **F8:** remove the line. Whether the content script loaded still shows
  where it matters: Scan Page answers only when it has. The lesson map
  records the difference from Lesson 9.3.2.
- **F19,** the maintainer's choice. Chrome's debugging guide (read
  2026-11-26, "Debug content scripts"): "only runtime errors,
  `console.warning` and, `console.error` are recorded on the Extensions
  Management page." The sentence sits under content scripts, so whether it
  holds for a service worker isn't stated; the Brave check shows it.
  - **A:** no log for this failure. The popup's sentence is the record;
  - **B:** `console.warn`, as the flag first suggested. By the guide, a
    warning is likely listed under Errors too, so this probably doesn't
    fix F19;
  - **C (recommended):** `console.info`, with the error's message. The
    guide doesn't list it as recorded, so the card should stay clear, and
    the service worker's own console keeps a trace for whoever debugs a
    normal page whose content script didn't load.

  Either way, the popup's sentence is unchanged, and the scan's other
  failures keep their logs.

## 3. F11, the maintainer's choice

- **A (recommended): close F11 as kept,** as Phase 22 recorded. Each
  surface uses one word throughout, and the badge's "Severity" was chosen
  on purpose.
- **B: one word everywhere,** in a decision of its own: either the
  dashboard and the reports say "severity", or the badges say "level". It
  touches the dashboard's sections, the reports' builders, their tests and
  three fixtures' predictions. It's a wording change, not a tidy-up.
- Changing only the report page's sentence to "by level", or only the
  report's to "by severity", would make that surface disagree with
  itself, so it isn't offered.

## 4. Hard boundaries

1. **Secrets:** nothing read changes.
2. **Local-first:** nothing sent changes.
3. **Permissions:** none added or removed.
4. **Claims:** no user-facing words change. F8 removes a console line, and
   F19 changes only how a failure is logged.

## 5. Testing

- **Node:**
  - `presentation.js` defines no `describeHeadline`;
  - `content/content.js` logs nothing when it loads;
  - a scan of a tab with no content script still answers the popup's
    sentence, and calls neither `console.error` nor `console.warn` (C: one
    `console.info`; A: nothing);
  - the scan's other failures still log as before.
- **Predictions** hashed before the first run, a control on `main`'s files,
  and mutation checks, as in decisions 0025 and 0026.
- **Brave:**
  - with Developer mode on, Scan Page on `brave://settings` shows the
    popup's sentence, and WebSentinel's card shows no "Errors";
  - a page's console no longer shows "WebSentinel content script loaded.";
  - Scan Page on a fixture page works as before.

## 6. Alternatives

- **Leave them all:** each is small, but F8 is in every page, and F19 reads
  as a fault to anyone with Developer mode on.
- **F8 behind a debug switch:** a setting no one asked for, for a line the
  scan already proves.

## Build notes, 2026-11-26

- **The changes, as §2 and §3 decided:**
  - `popup/presentation.js`: `describeHeadline()` removed, and
    `headlineParts()`'s comment says so;
  - `content/content.js`: the console line removed, with a comment saying
    why;
  - `background/service-worker.js`: `answerScan()` logs a page it can't
    reach with `console.info("WebSentinel couldn't reach this page's
    content script:", …)`, the error's message only. The detection
    failure's `console.error` is unchanged;
  - F11 is closed as kept, in `docs/integration-review.md`.
- **Predictions,** hashed with the three test files (SHA-256 of the
  predictions beginning `d50938ed`, 2026-11-26 06:16:00 UTC):
  - **with the change:** 1692 of 1692 pass on the first run, as predicted
    (4 new tests);
  - **positive control:** the new tests on `main`'s extension files: the 3
    predicted failed, and the detection failure's test passed;
  - **mutation checks,** each on a scratch copy: 6 of 6 caught, each
    failing exactly the predicted test (the function put back; the
    console line put back; the unreachable page logged as a warning, as an
    error, or not at all; the detection failure logged as info).
- **Not verified:** the Brave check: whether WebSentinel's card stays
  clear of "Errors" after Scan Page on a browser page, which is the point
  of F19; and Chrome.

## Brave check, 2026-11-26

The maintainer, Brave, WebSentinel reloaded, Developer mode on
(screenshots):
- **F19:** Scan Page on `brave://settings` showed the popup's "Couldn't
  reach this page. If it's a web page, reload the tab and scan again. The
  browser's own pages, such as settings, can't be scanned." Afterwards
  WebSentinel's card on `brave://extensions` (1.0.1, "service worker
  (Inactive)") showed no "Errors".
- **F8:** on the frames fixture's `f4`, the developer tools' Console was
  empty, both in the page's own context ("top") and in WebSentinel's
  ("WebSentinel").
- **Scan Page on `smoke-page.html`** worked as before: "Highest severity:
  High", "Risk score: 100/100.", and the six findings the page lists, with
  their levels and counts. The full report showed them, and its "How the
  score adds up" still says "by severity" (F11, kept).
- **F2** has nothing to see in the browser; the popup and the full report,
  which load `presentation.js`, drew as before.

F2, F8 and F19 are resolved.
