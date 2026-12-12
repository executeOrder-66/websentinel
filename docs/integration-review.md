# WebSentinel — Integration Review, 2026-10-31

Decision 0016 §3, after Lesson 10.18.1 ("Integrating Modules"). A static
review of this repository at version 1.0.0. It records:
- where each file runs;
- how messages and stored data move between files;
- which code uses each permission;
- what doesn't connect.

**Nothing found here is fixed in this review.** Each finding is a flag in §7,
with the decision it would need. It's a dated snapshot: `docs/architecture.md`
and `docs/models.md` stay the living descriptions.

---

## 1. Method

The checks were scripts run from the scratchpad and not committed, as
Lesson 10.18.1's were. Each was first run against a copy of `extension/`
with a seeded defect, to show it can fail (§7 of that lesson).

| Check | Seeded defect | Caught | Result on the extension |
| --- | --- | --- | --- |
| Every file parses (classic scripts as scripts, modules as modules) | a syntax error in `risk/risk-engine.js` | yes | 88 of 88: 30 classic, 58 modules |
| Repeated top-level names in each classic-script world | a second `scanPage` in `content/content.js` | yes | none (§2) |
| Message types made and never read, or read and never made | a `seeded-orphan` sent by the popup | yes | none, after triage (§3) |
| Functions nothing else in `extension/` mentions | a `seededUncalled()` | yes | 1: `describeHeadline()` (§7, F2) |
| Modules no entry point imports | none seeded | n/a | none: the 9 module entry points reach all 58 modules |

**What these don't show:**
- **A name check isn't a load-order check** (Lesson 10.18.1 §8). The test
  sandbox loads the scanner files by directory, not in the manifest's
  order, so the order is proven only by the Brave passes.
- **The message check matches `type: "x"` against comparisons with
  `.type`.** It also reported event types, field types and rule actions,
  which were set aside by hand. Types held in constants (the warning page's,
  the new-tab observer's) were matched by reading the code.
- **Nothing here ran in a browser.** Decision 0016's Brave pass does that.

---

## 2. Where code runs

| Place | What loads it | Files |
| --- | --- | --- |
| The page's own world | `content_scripts`, `"world": "MAIN"`, `document_start`, top frame | `scanner/notification-request-hook.js`, wrapped in a function: 0 top-level names, so none can collide with the page's |
| The extension's isolated world in each top frame | two `content_scripts` entries: 7 files at `document_start`, then 18 at `document_idle` | 25 classic scripts sharing one scope: 97 top-level names, none repeated |
| The service worker | `background/service-worker.js`, `"type": "module"` | 35 modules through its imports |
| The popup | `popup/popup.html` | 4 classic scripts (57 top-level names, none repeated), then 3 modules (6 files) |
| The full report page | `report/report.html`, with a `<meta>` CSP (`connect-src 'none'`) | 2 classic scripts, then 1 module (14 files) |
| The dashboard | `dashboard/dashboard.html`, with the same CSP | `popup/presentation.js`, then 1 module (25 files) |
| The settings page | `settings/settings.html` | 2 modules (4 files) |
| The warning page | `warning/warning.html` | 1 module (3 files) |

**Consequences:**
- **The isolated world is one scope per frame,** so a repeated `const`
  would stop the second file (Lesson 10.18.1 §2). None is repeated.
- **The worker is a module.** A broken import fails the whole worker, which
  was never tried in a browser (§7, F7).
- **No page loads a file that registers listeners at its top level.** The
  dashboard imports `downloads/download-watch.js` for one constant
  (`MAX_DOWNLOAD_FINDINGS`). That module registers its listeners only
  inside `startDownloadChecks()`, which only the worker calls. So the
  dashboard hears no broadcast, but it does evaluate the worker's download
  module for one number.

**WebSentinel's own elements are left out of a scan.** Inspect Mode's
highlight and panel host are kept in a `WeakSet` the page can't reach
(`scanner/extension-ui.js`). So, unlike in the course's tree (Lesson
10.18.1 §6, item 9), the element count doesn't grow when Inspect Mode is
on.

---

## 3. Messages

Every `onMessage` listener returns nothing for a type that isn't its own. A
listener that answers later returns `true`, for its own types only.

| Type | From → to | Reply | Handler | Who it answers |
| --- | --- | --- | --- | --- |
| `scan-page` | popup → worker → the active tab's top frame | worker: `scan-response` (a summary) or `scan-error` with a fixed sentence; content script: `scan-response` (observations) | `answerScan`, then `content/content.js` | the popup (`isFromPopup`: no `tab`, popup URL by scheme, host and path) |
| `inspect-toggle` | popup → worker → tab | `inspect-state`, `inspect-unavailable` or `inspect-error` | `answerInspectToggle`, then `content.js` | the popup |
| `inspect-element` | content script → worker | `inspect-result` or `inspect-error` | `answerInspection` | this extension, top frame, a real tab |
| `hiding-request` | content script → worker | none; the worker inserts the site's hiding rules | `answerHiding` | this extension, top frame, a real tab |
| `page-host` | worker → tab | `page-host` (hostname, page start time) | `content.js` | the extension's own contexts |
| `blocking-state`, `set-blocking` | popup → worker | `blocking-state`, `blocking-unavailable` or `blocking-error` | `answerBlocking` | the popup |
| `download-checks` | popup or dashboard → worker | `download-checks` or `download-checks-error` | `answerDownloadChecksTo` | the popup, or the dashboard (`isFromDashboard`: this extension, frame 0, dashboard URL) |
| `clear-activity` | dashboard → worker | `activity-cleared` or `activity-clear-error` | the worker's listener | the dashboard only |
| `blocked-site-warning` | warning page → worker | the request's result | `answerWarning` | this extension, top frame, the warning page's URL |
| `tab-opened-from-here`, `opened-tab-closed` | worker → the opener tab's top frame | none | `scanner/new-tab-observer.js` | the extension's own contexts |
| `download-press` | worker → up to 50 tabs | `download-press` (the last press, or none) | `scanner/download-press-reply.js` | `sender.id` is this extension's |

There are 4 `onMessage` registration sites: 1 in the worker and 3 in the
isolated world. The worker also registers:
- `tabs.onRemoved`, `onCreated` and `onUpdated`;
- `runtime.onInstalled` and `onStartup`;
- `storage.onChanged`;
- through `startDownloadChecks()`, `downloads.onCreated`, `onChanged`, and
  `permissions.onAdded` and `onRemoved`.

**Every scan answers the popup.** Each path of `answerScan` calls
`sendResponse`: no tab, an unreachable page, an unreadable reply, a failed
analysis, and success. The two awaited calls after analysis
(`recordActivity`, `keepReport`) catch their own errors. So the popup,
which has no timeout of its own (Lesson 10.18.2 §4 flags that in the
course's tree), gets an answer or a rejected request, and both are worded.
A worker that never answers was not tried (§7, F7).

---

## 4. Stored data

| Key | Area | Written by | Read by | Limit | Cleared when |
| --- | --- | --- | --- | --- | --- |
| `scan:<tabId>` | session | the worker (`storage/scan-store.js`) | report page (`report.js`, `report-export.js`), dashboard | one per tab; 25 reasons per finding, each at most 1,000 characters (decision 0036, F3) | the tab closes; the browser restarts or the extension reloads |
| `activity:<tabId>` | session | the worker (`storage/activity-store.js`, one queue) | dashboard | 200 events per tab | the tab closes; the dashboard's Clear, carried out by the worker |
| `popups:<tabId>` | session | the worker | the worker, for the popup's summary | 100 closures per tab | the tab closes |
| `downloads:checked`, `downloads:pending`, `downloads:findings` | session | the worker (`downloads/download-watch.js`, one queue) | the worker, for the popup and dashboard | a count; 20; 20 | the `downloads` permission is removed |
| `blockedSites`, `blockedSiteAction` | local, locked to extension pages and the worker (`setAccessLevel`, `TRUSTED_CONTEXTS`) | the settings page; the popup's Block button; the worker, for the warning page's "Stop blocking" | the same, and the dashboard (a count) | 50 sites | by the person |

The browser holds the rest of the state:
- **the two bundled rulesets** (EasyList, EasyPrivacy);
- **dynamic rules,** for the per-site switch and the blocked sites;
- **the registered hiding stylesheets.**

The worker keeps two things in memory only:
- the tabs a page opened, for at most 30 seconds, to close pop-ups
  (decision 0009 §3);
- the compiled pop-up rules.

**No store caps the number of tabs** (§7, F3; kept so by decision 0036
§3c). A write that fails is caught: the popup says the report wasn't
saved, and an activity write is dropped.

---

## 5. Permissions

Each permission is used where `docs/architecture.md`'s ledger says:

| Permission | Used by |
| --- | --- |
| `storage` | the five session keys and the local list above |
| `declarativeNetRequest` | the rulesets, the switch's and blocked sites' dynamic rules, the badge count (worker, `blocking/summary.js`) |
| `activeTab` | `getMatchedRules()` for the popup's blocking summary |
| `scripting` | the hiding stylesheets (`blocking/hiding.js`) |
| `host_permissions: <all_urls>` | `scripting` on the pages it styles; the blocked-sites redirects; reading a page-opened tab's address for pop-up blocking |
| `downloads` (optional) | the download checks, and "Show in folder" in the popup and dashboard |

The ledger needed no change.

---

## 6. The paths data takes

1. **A scan:**
   - the popup asks the worker;
   - the worker asks the top frame;
   - `scanPage()` returns observations;
   - the worker runs every rule, scores the findings and builds a record
     with counts, findings and reasons only;
   - it stores the record and the activity events, and answers the popup
     with a summary.

   A `javascript:` link's code, up to 100 characters, travels in the
   observations, because detection needs it (decided 2026-10-03). It isn't
   stored. `tests/release-fixture.test.js` checks both.
2. **An inspection:** a press, then the observation of the pressed element,
   then the worker's rules. The panel shows the result; the activity record
   keeps labels and counts.
3. **A new tab:**
   - the worker's `tabs.onCreated` tells the opener's observer;
   - the opener logs its last press;
   - the next scan reports it.
4. **A notification request:** the page-world hook signals the call, the
   observer keeps it, and the next scan reports it.
5. **A download:**
   - with the optional permission, the worker reduces a finished download
     to file-type extensions;
   - it asks tabs for a recent press;
   - it keeps a finding.
6. **Blocking:** the browser applies the rulesets, the dynamic rules and
   the hiding stylesheets, and the worker closes pop-ups that match
   EasyList's `$popup` rules. A block itself writes no event.
7. **Reports:** the dashboard and the report page read storage and build
   text. They run no rule.

---

## 7. The register

Each flag gives its evidence and the decision it would need. **None is
fixed.**

**New in this review:**

- **F1. Browser output is tracked in git.** *Resolved 2026-11-03: untracked
  and ignored (`docs/phases.md`, post-release fixes).*
  `extension/_metadata/generated_indexed_rulesets/_ruleset1` and
  `_ruleset2` (about 4.6 MB, binary) were committed on 2026-10-13 and
  2026-10-20 with Brave-check records. Brave rewrites them when it loads
  the extension: on disk they were rewritten at 09:43 on 2026-10-31, when
  the extension was reloaded, while the rule files hadn't changed since
  2026-10-20, and the folder has the browser's private permissions. No
  document says they were meant to be kept. *Decision:* untrack them and
  add `extension/_metadata/` to `.gitignore`.
- **F2. `describeHeadline()`** in `popup/presentation.js` has had no
  caller since 2026-10-18, when the popup's headline became a badge. Its
  comment says it "stays the plain-text form", but nothing uses it, not
  even a test. *Decision:* remove it, or use it. Decision 0027, built
  2026-11-26: removed. **Resolved:** checked in Brave 2026-11-26: the popup
  and the full report drew as before.
- **F3. No cap on tabs or on a scan record.** A record keeps every
  distinct reason (decision 0015 §2), and nothing caps the number of tabs.
  The session quota's use was never measured here. A failed write is
  handled (§4). *Decision:* measure the worst case, then choose whether to
  cap. **Measured 2026-11-27** (decision 0036 §2): the quota is 10 MB; a
  typical record is under 10 KB and a tab's activity at most about 106 KB;
  but one page with many long download names made a 7.1 MB record, and one
  3,000,000-character name a 3 MB record. Decision 0036, built
  2026-11-27: a record keeps each finding's first 25 reasons, each at most
  1,000 characters, and the number left out; no tab limit. Measured again,
  those two pages keep 28,464 and 3,440 bytes. **Resolved:** checked in
  Brave 2026-11-27: on a page of 2,000 such names, the full report page
  and the Page Scan Report said "WebSentinel kept the first 25 reasons.
  1,975 more like these weren't kept.", and the smoke fixture's reports
  were as before.
- **F4. A link's embedded credentials give no finding.** The scanner
  records only whether a link's address holds a user name or password
  (`hasUrlCredentials`), and Inspect Mode's panel shows a note about it.
  No scan rule reports it, although `https://trusted.example@other.example/`
  is a known way to put a trusted name before the real host.
  *Decision:* a rule, through the detection process. Decision 0031,
  built 2026-11-26: "Unusual link address" reports a name before an
  http(s) link's site on its own, at Medium, and never shows the name.
  **Resolved:** checked in Brave 2026-11-26: the links fixture's
  `credentials` group and the release fixture's "Address with secrets"
  gave the finding, with no name or password in any reason.
- **F5. Three pages have no page-level CSP.** *Resolved 2026-11-03
  (decision 0017 C).* The dashboard and the
  report page add a `<meta>` policy with `connect-src 'none'`. The popup,
  the settings page and the warning page have only the MV3 default for
  extension pages. *Decision:* add the same policy to all three, with a
  Brave check.
- **F6. A page can tell Inspect Mode is on.** The panel's host and the
  highlights are elements in the page's own DOM, with `websentinel-`
  classes. The closed shadow root hides only the panel's contents.
  Measured in decision 0016's Brave pass (the fixture's readout).
  *Decision:* accept it as the cost of an on-page panel, or move the panel
  out of the page. Decision 0026 (built 2026-11-26, F29) moved the panel
  out of the page. The page still sees the highlights, the layers over
  frames (decision 0025) and a narrower window, so it can still tell; the
  release fixture's readout names those classes now. **Closed, accepted
  limit (decision 0034, 2026-11-27):** each is part of how Inspect Mode
  works, and a content script shares the page's document. The page learns
  that it's being inspected, not what WebSentinel found. Reopen if the
  browser offers a way to draw over a page from outside its document.
- **F7. Never tried in a browser:**
  - a broken worker import;
  - a worker that never answers.

  The code paths answer (§3). *Decision:* a seeded-defect check in Brave,
  if wanted. **Tried 2026-11-27,** headless Brave 1.98.62, a throwaway
  profile, the popup, dashboard and warning pages opened as tabs, on two
  scratch copies:
  - **the worker's import broken (M1):** no worker started, and nothing
    settled in 5½ minutes: the popup stayed on "Sending scan request..."
    and "Checking…", the dashboard and the warning page stayed blank, with
    no error in any page's console;
  - **the worker's listener never answering (M2):** between 10 and 45
    seconds the browser closed each request ("the message channel closed
    before a response was received"). The popup then said "Unable to
    request a scan.", blamed "The browser's own pages" for Inspect Mode and
    for blocking, the warning page said it "was opened without a site to
    show", and the dashboard showed its record.

  F7 is done; what it found is F32.
- **F8. `content/content.js` logs "WebSentinel content script loaded."**
  into every page's console. Page scripts can't read it, but anyone with
  DevTools open learns the extension is installed, and it's noise.
  *Decision:* remove the log. Decision 0027, built 2026-11-26: removed
  (Lesson 9.3.2 §3 adds it as a load check). **Resolved:** checked in
  Brave 2026-11-26: a fixture page's console was empty in the page's
  context and in WebSentinel's.

**Found in decision 0016's Brave pass, 2026-11-01:**

- **F15. The Overview's "Findings" counts events.** *Resolved 2026-11-03
  (decision 0017 A).* Each scan or
  inspection records its findings again. So a page scanned 5 times counts
  each of its findings 5 times, and the row reads like a count of
  problems. A note under the table says it isn't, and the reports already
  call these "Finding events". *Decision:* rename the Overview's rows, and
  perhaps add the kinds of finding in each tab's newest scan.
- **F16. Tabs are picked by number** *(resolved 2026-11-03, decision 0017 B)* ("Tab 864431367, 40 events"), which
  doesn't tell a person which tab it is. The activity record keeps no
  address by design (decision 0013), but a tab's stored scan holds its
  site's name. *Decision:* label a tab by the site of its newest scan
  where there is one, or by order.
- **F17. The settings page is plain:** the blocked list and the other
  options aren't visually set apart. *Decision:* a styling pass, in a
  later phase. **Resolved 2026-11-28, checked in Brave** (decision 0042,
  Phase 49): a header band, each setting in a card, the dashboard's
  blue for actions, and the download state a pill reading "On" or "Off",
  with contrast measured from the stylesheet.
- **F18. The Allow rule reads up to three containers,** so a neighbour's
  "to continue" wording in a small shared box counts for a plain Allow
  button. That's Lesson 10.12.2's walk, measured on the fixture's first
  layout. *Decision:* none needed now; it bears on false positives in
  Part 12's evaluation. **Closed 2026-12-02, accepted limit (decision
  0045):** Part 12's evaluation (Lesson 12.3.3) says its lab holds no
  ordinary page with an Allow-type control near such words, so it doesn't
  answer this; Lesson 10.12.2 §7 already listed the case, which is why the
  finding is Low, Inspect Mode only, and says "Text near it". On 44 real
  pages in Brave, none of 20,456 links and buttons had an Allow-type
  label. The walk stays three containers: stopping at a box with a second
  Allow button would let a lure repeat its Allow to slip past, and fewer
  containers loses Lesson 12.3.3's c14. Reopen if a measured page shows an
  Allow-type control taking a neighbour's wording, the Allow check runs on
  every control in the page scan, or a later evaluation measures real
  pages. F18 is closed.
- **F19. A page that can't be scanned is logged as an error.**
  `answerScan` calls `console.error` when the tab has no content script,
  as on the browser's own pages. With Developer mode on, Brave shows it as
  an Errors entry on the card, which reads as a fault. The popup already
  says why in a fixed sentence. *Decision:* log it as a warning, or not at
  all (found in decision 0017's Brave check, 2026-11-03). Decision 0027,
  built 2026-11-26: logged with `console.info`, since Chrome's debugging
  guide says warnings are recorded on the extensions page too.
  **Resolved:** checked in Brave 2026-11-26: after Scan Page on
  `brave://settings`, WebSentinel's card showed no "Errors".
- **F20. The full report page shows a reason's page text as it is.**
  *Resolved 2026-11-05 (decision 0019): reasons on the full report page
  and in the panel write every character outside printable ASCII as its
  code, and the panel's element and layer text code hidden and direction
  characters. Checked in Brave 2026-11-05.* A
  file name holding a right-to-left override (U+202E) reverses the rest
  of its reason, WebSentinel's own words included: the scan-report
  fixture's "report…cod.pdf.exe" line read "report"fdp. eht hguoht
  ,rellatsni ro margorp a si hcihw…". A lookalike letter shows as the
  letter it imitates. The saved reports write both as codes (decision
  0015 §3); the page doesn't. The Inspect panel renders reasons the same
  way (`inspect/panel.js`), but wasn't tried. *Decision:* needed, since
  it changes what extension pages show (found in decision 0018's Brave
  check, 2026-11-05).
- **F21. The open Inspect panel hides controls from the hit tests.**
  *Resolved 2026-11-16 (decision 0020): the hit tests look past
  WebSentinel's own panel, to the element the page would hit. Checked in
  Brave 2026-11-16.* The
  panel is an element in the page that takes clicks, so
  `elementFromPoint()` answers with it where it lies, and a control under
  it wasn't counted as covered by a layer. On the overlay fixture's p1 the
  panel's reason said "1 button" for two, and at 400 percent zoom, with
  both buttons under the panel, the layer was Medium in Inspect Mode and
  in a page scan made with the panel open, where the scan without it says
  High. Decision 0007's table said the hit tests left WebSentinel's UI
  out (found in the Brave check of decision 0018's step 2, 2026-11-15 and
  2026-11-16).
- **F22. The selection's outline is drawn over the panel** where the
  selected element lies under it. The outline and the panel share the
  highest `z-index`, and the outline is added later. Cosmetic.
  *Decision:* none needed now (seen in the same check, and again in
  decision 0020's). Seen again in decision 0025's check (2026-11-26): on
  bbc.com a selected advertisement runs under the panel, and the outline
  and the box's light fill cross the panel's text. Since decision 0025 a
  frame can be selected, and advertisements are often wide, so this
  happens more often. Decision 0026 (built 2026-11-26, F29) takes the panel
  out of the page, so the outline has nothing to cross. **Resolved:**
  checked in Brave 2026-11-26: three bbc.com advertisements' outlines lay
  beside the panel.
- **F23. The Inspect panel can't be clicked while a page's modal dialog
  is open.** *Measured in Brave 2026-11-16, on the overlay fixture's m5.*
  A modal `<dialog>` makes the rest of the page inert and is drawn above
  it. So:
  - the panel shows greyed, under the dialog's backdrop;
  - a press on the panel goes through to the dialog. Pressing in the
    panel, "Stop inspecting" included, selected the `<dialog>` for
    inspection;
  - what the dialog holds can still be inspected: its Close button was
    selected, and not activated;
  - Esc stopped Inspect Mode and left the dialog open;
  - the page saw none of the presses ("Last click landed on: nothing
    yet").

  On m1, whose backdrop is an ordinary `<div>`, "Stop inspecting" worked.
  The "Under this spot" list is out of reach for the same reason, and the
  popup's button wasn't tried. The panel's first line already says "Press
  Esc to stop." *Decision:* none needed now. Keeping the panel clickable
  there needs its own look, since everything outside a modal dialog is
  inert (first seen as a stand-in panel in decision 0020's measurement).
  Decision 0026 (built 2026-11-26, F29) moves the panel to the browser's
  side panel, outside the page, which a dialog can't make inert.
  **Resolved:** checked in Brave 2026-11-26 on `m5`: with the dialog open
  the panel wasn't greyed, the dialog's text and Close button were
  inspected without closing it, and "Stop inspecting" worked.
- **F24. The popup has no space between "Open dashboard" and "Status".**
  *Seen in Brave 2026-11-16, in every screenshot of decision 0018's step 3
  check.* In `popup/popup.css` every `section` has 16 px below it, and the
  buttons only 6 px above each other, so the Status section starts right
  under the last button, where "Current Page" has 16 px before Scan Page.
  Cosmetic. *Decision:* 0021, one rule in `popup/popup.css`, built
  2026-11-17 (16 px above "Status", measured). **Resolved:** checked in
  Brave 2026-11-17, on a real site and on the controls fixture's p5.
- **F25. The panel shows an element's raw text, and doesn't say which of
  it is hidden.** *Seen in Brave 2026-11-19, in decision 0018's step 4
  check.* The panel's element text is the element's `textContent`, cut at
  200 characters (`profileOf()` in `inspect/element-observation.js`). So,
  on the forms fixture's page C:
  - a line and a label in separate blocks run together: a box reads
    "…to continue.Allow";
  - a line hidden with `display: none` is shown (`c13`), with nothing to
    say it isn't on screen;
  - words drawn by CSS (`::after`) aren't shown (`c12`), though a person
    sees them.

  Inspect Mode should keep showing hidden text (the maintainer,
  2026-11-19): it's text the page holds and a person can't see. The fault
  is that the panel doesn't tell it apart from visible text, and joins
  separate blocks. The Allow check reads visible text (`innerText`), so no
  finding changes. *Decision:* 0022, built 2026-11-19: the element's text
  is what the browser draws, and the text it holds and doesn't draw shows
  on its own line, "Hidden on the page:", with a note. CSS-drawn text stays
  out (decision 0022 §6). **Resolved:** checked in Brave 2026-11-19, on the
  Inspect fixture's 13 new cases and the forms fixture's `c1`, `c12` and
  `c13`.
- **F26. Esc doesn't stop Inspect Mode after a press inside a frame.**
  *Seen in Brave 2026-11-24 and 2026-11-25, in decision 0018's step 5
  check.* After an Inspect press over a frame (`v4`, `v5`, `f4`, `f6`, `f8`,
  `f9`, `u5`, `u6` on the frames fixture), Esc no longer stopped Inspect
  Mode, in all 8; "Stop inspecting" still did. The panel's instruction says
  "Press Esc to stop." The Esc listener is the press guard's `keydown` on
  the top window (`inspect/press-guard.js`). A press inside a frame moves
  keyboard focus into the frame's document (measured headless, 2026-11-24),
  whose keys don't reach the top window, and WebSentinel's scripts don't run
  in frames (no `all_frames`). With Inspect Mode on, `u5`'s and `u6`'s frame
  link could also be followed: that is the known gap (decision 0007 §10),
  not this fault, but the panel says nothing about it. *Decision:* 0023,
  built 2026-11-25: while Inspect Mode is on, focus that one of the page's
  frames takes is given back one task later (`blur()`), so Esc reaches the
  guard; and the panel's opening instructions say that clicks inside a
  frame aren't stopped. Brave check 2026-11-25: works when the press in the
  frame comes after Inspect Mode starts; not when a frame already holds
  focus as it starts. §3a (approved, option A) built 2026-11-25: when
  Inspect Mode starts, focus is given back from a frame once the tab has
  focus. **Resolved:** checked in Brave 2026-11-25, on the frames
  fixture's 8 frame states in both orders and on bbc.com.
- **F27. A finished download isn't placed on the page that started it, in
  headed Brave.** *Seen in Brave 2026-11-24, in decision 0018's step 5
  check, and measured 2026-11-25.* The page's own scan after `w1`, `w4`, `w5`
  and `w8`'s downloads lacked "Downloaded file doesn't match its name or
  address", which the Downloads section had. The worker had kept every such
  finding with no page (all 9 in the maintainer's profile, and 1 of 1 in a
  new profile with WebSentinel alone). Measured in the worker's console:
  - when a download had just been created, every tab took 550 to 561 ms to
    answer the worker's question (two downloads, three tabs each, tabs with
    no WebSentinel script too), against 1 to 2 ms with no download;
  - the page got the question within about 41 ms, so the delay is on the
    way back;
  - the worker waits 500 ms per tab (`TAB_REPLY_TIMEOUT_MS` in
    `downloads/download-watch.js`; decision 0012 §4a, from Lesson 10.13.2
    §7 ("Keeping the Result"), measured headless on Linux in Chromium 141,
    whose §10 ("Sources and Verification") lists headed Chrome as not
    verified), so it saw no press and placed nothing;
  - headless Brave of the same build (1.98.62, Chromium 156.0.8078.74), with
    the same timing code, answered in 2 to 12 ms and placed all three.

  Phase 19's check placed downloads on 2026-10-26, on the build before
  2026-10-30's. Not known: why Brave delays the answers, whether Chrome
  does, and how much the delay varies. The Downloads section and every
  other finding are unaffected. *Decision:* 0024, built 2026-11-25: the
  worker waits up to 2,000 ms for the answers, from 500. **Resolved:**
  checked in Brave 2026-11-25: `w1`, `w4`, `w5` and `w8` were placed on
  their page.
- **F28. With Inspect Mode on, a press inside a frame reaches the frame's
  page.** *Seen in Brave 2026-11-25, in decision 0023's check.* On bbc.com,
  an Inspect press on the advertisement above the header activated the ad,
  and selected nothing. On the frames fixture, `u5`'s frame link was
  followed (decision 0018's step 5 check). Inspect Mode's press guard runs
  in the top document only (no `all_frames`), so the press never reaches
  it (decision 0007 §10). Since decision 0023 the panel's instructions say
  so, but nothing stops the press, and Inspect Mode exists to inspect "the
  element without activating the element" (Lesson 10.7.3 §2). On real
  sites advertisements are usually frames. The maintainer (2026-11-25):
  the gap shouldn't be left as it is. Changing it changes decision 0007
  §10's scope. *Decision:* 0025, built 2026-11-25: while Inspect Mode is
  on, a clear WebSentinel layer over each frame, redrawn every animation
  frame, takes the press, and the frame element is selected; the panel's
  line says so. **Resolved:** checked in Brave 2026-11-26: in the 8 frame
  states and on two bbc.com advertisements, an Inspect press selected the
  frame and the frame's page got nothing, and Esc stopped Inspect Mode.
- **F41. An unread port error shows as "Errors" on the extensions page**
  (decision 0026, `inspect/side-panel.js`). *Found 2026-12-09 by the
  maintainer in Chrome, after the Chrome pass (decision 0046).*
  - **What happens:** WebSentinel's card showed an Errors button, with
    "Unchecked runtime.lastError: The page keeping the extension port is
    moved into back/forward cache, so the message channel is closed.",
    from `inspect/side-panel.html`. When a tab leaves a page while Inspect
    Mode is on, the browser closes the side panel's port with that error.
    The panel's `onDisconnect` listener closes the panel but never reads
    `chrome.runtime.lastError`, so the browser reports it.
  - **What the person sees:** only the Errors button. The panel closes and
    Inspect Mode stops, as decision 0026 has it.
  - **Measured:** Chrome 158 in 2 runs of 4, Brave in 0 of 3. It's a race
    with the panel closing itself. With the panel kept open, both browsers
    showed it in 3 of 3. Reading the error showed it in 0 of 3.

  *Decision:* **resolved by decision 0052**, accepted 2026-12-09 (A for
  both choices) and built the same day. The panel's close listener reads
  the error. The release page, the Chrome pass's checklist and the review
  workflow now end by looking for an Errors button. Checked by the
  maintainer 2026-12-12: no Errors button in Brave or Chrome.
- **F40. "Reloading the page…" stays after the page has reloaded**
  (decision 0005 §2's build note of 2026-10-17, `popup/blocking-panel.js`).
  *Found 2026-12-09 in the maintainer's Brave check of decision 0050.*
  - **What happens:** after the popup's "Turn off for this site" or "Turn
    on for this site", the worker reloads the tab and the popup says
    "Reloading the page…". The page reloads, but the line stays until the
    popup is closed and opened again. The count of blocked requests stays
    hidden with it.
  - **Why:** the panel draws once, when the worker answers the switch.
    Nothing tells it the reload finished.

  *Decision:* 0051, accepted and built 2026-12-09, with the maintainer's
  other two requests of the same day (download checks' On and Off in the
  popup, and one Settings button). After a switch, the panel asks for the
  state again once its tab has finished a load that started after the
  press, whichever comes last of that and the worker's answer. It reads the
  tab's id and loading status only. Measured in headed Brave: the line
  went 1 to 4 ms after each load finished, and stayed 1.5 seconds on a
  slow page until it had. **Resolved:** checked in Brave 2026-12-12 by the
  maintainer, all checks passing. On a real site, the count for the
  reloaded page showed, with no "Reloading the page…".
- **F39. The settings page names Brave in Chrome.** *Found 2026-12-07, in
  the Chrome pass (decision 0046). Recorded first as F34, in `98cc305`, and
  renumbered at the merge into `main` (2026-12-09), since F34 and F35 had
  been given meanwhile on the file check's branch to two flags the
  maintainer raised earlier.* The Downloads card says 'Brave will ask
  to let WebSentinel "Manage your downloads".' (`settings/settings.html`),
  and in Chrome it's Chrome that asks. Chrome's prompt read
  '"WebSentinel" has requested additional permissions. It could: Manage
  your downloads', so the quoted words hold in both browsers and only the
  name is wrong. It's the extension's only user-facing "Brave"; the rest
  are code comments. *Decision:* the maintainer chose a neutral wording,
  "Your browser will ask ...", over a browser-name variable (2026-12-07):
  a variable needs per-browser detection, which decision 0002 §1 rules out
  ("No Brave-specific code"), and a wrong guess would name the wrong
  browser. To be built under its own decision and branch, approved first.

  **Built under decision 0050, 2026-12-09** ("approve", A for all three):
  drafting it found that "will ask" is wrong too, since the browser
  doesn't ask again after WebSentinel gives the permission back. The
  sentence is now "Turning this on asks your browser to let WebSentinel
  "Manage your downloads". Your browser may ask you to allow it." A test
  keeps every WebSentinel page free of browser names. **Resolved:**
  checked in Brave 2026-12-09: the new sentence, no prompt when the checks
  were turned on again, and the prompt, in Chrome's words, on a new
  profile's first turn-on.
- **F38. "File doesn't match its name" said WebSentinel read the file's
  first bytes when its evidence came from elsewhere** (decision 0047
  §4.4). *Found 2026-12-08 in the maintainer's Brave check of decision
  0049.*
  - **What happened:** the finding's last reason was always "WebSentinel
    read the file's first bytes. It didn't run the file or check what it
    does."
  - **Where that was wrong:**
    - `manual2.pdf`, known by its last 512 bytes, a DMG's trailer. The
      finding said "it ends the way a macOS disk image (DMG) does", then
      that WebSentinel read the file's first bytes;
    - `photo2.jpg`, an Android app known by its archive's list of files,
      which a ZIP keeps at its end;
    - a Java app, known the same way, since decision 0048.
  - **What's affected:** that sentence only. Which files get the finding
    doesn't change.

  *Decision:* **resolved by decision 0049 §3.2a, 2026-12-08.** At the
  maintainer's request ("fix it"), the last reason names the part read:
  the file's first bytes, its last bytes, the archive's list of files, or
  two of them. Measured in headed Brave, and rechecked by the maintainer
  2026-12-08 on `manual2.pdf`, `photo2.jpg` and `photo.jpg`.
- **F37. Many kinds of file aren't recognised by the file check, and a
  few are named wrongly** (decision 0047 §4.3). *Found 2026-12-08, when
  the maintainer asked after F36.*

  **How it was measured.** 84 sample files were made on this Mac (macOS
  26.6.2) with its own tools and Homebrew's `ffmpeg`: `sips`, `textutil`,
  `hdiutil`, `pkgbuild`, bsdtar 3.7.4, `javac` and `cc`. Each was read by
  the file check's own reader and rules, beside macOS's `file` command.
  The scripts and files were in the session's scratch space and weren't
  kept.

  **Kinds that run or install software, shown "not recognised":**
  - `.dmg`, both compressed and blank;
  - `.iso`: its "CD001" marker is at byte 32,769, past the 4,096 bytes
    read;
  - `.pkg`;
  - old Office files: `.doc` starts `D0 CF 11 E0`, which the table doesn't
    hold;
  - scripts (`.sh`, `.command`, `.js`, `.bat`, `.ps1`, `.py`), which are
    plain text.

  A `.jar` is shown as "a ZIP archive". Each of these, renamed
  `invoice.pdf`, gave no "File doesn't match its name". Only the two real
  programs did. Windows Installer (`.msi`) files couldn't be made here, and
  the table has no entry for them.

  **Everyday kinds shown "not recognised":**
  - **Archives:** RAR 5, `.7z`, `.tar`, `.bz2`, `.xz`, `.zst`, `.cpio`, an
    empty ZIP. RARLAB gives RAR 5's start as "0x52 0x61 0x72 0x21 0x1A
    0x07 0x01 0x00", and the table holds only RAR 4.x's. WinRAR 7.00's
    notes say "Creating archives in RAR 4.x format isn't supported
    anymore."
  - **Audio and video:** `.mkv` and `.mka`, `.flac`, an MP3 without an ID3
    tag, `.aac`, `.ac3`, `.caf`, `.wma`, `.wmv`, `.asf`, `.flv`, `.mpg`,
    `.ts`.
  - **Images:** `.tiff`, `.psd`, `.jp2`, `.icns`, `.tga`, `.svg`.
  - **Text and documents:** `.rtf`, `.html`, `.xml`, `.json`, `.csv`,
    `.txt`, `.webarchive`.

  **Named wrongly:**
  - **A Java `.class` file** starts as a macOS universal program does
    (`CA FE BA BE`). So it's "a macOS program", in "File doesn't match its
    name" too.
  - **A text file that starts "BM"** is "a BMP image".
  - **`.docx`, `.odt` and `.epub`** are "a ZIP archive", with their parts
    counted as files.

  **Hidden tails:** an archive joined to the end of a JPEG is read as a
  JPEG, and the archive's list isn't read.

  **The name table** (`detection/file-types.js`, shared by the page scan,
  the download check and the file check) doesn't list:
  - **ones that run or install:** `msix`, `appx`, `appinstaller`, `dll`,
    `cpl`, `jnlp`, `chm`, `url`, `scf`, `command`, `tool`, `scpt`, `xll`,
    `one`, `vhd`, `vhdx`;
  - **documents:** `docm`, `xlsm`, `pptm`, `odt`, `epub`, `html`, `svg`;
  - **images:** `heic`, `avif`, `tiff`;
  - **audio and video:** `m4v`, `flac`, `aac`, `wmv`, `3gp`, `mpg`;
  - **archives:** `tar`, `gz`, `tgz`, `bz2`, `xz`, `cab`.

  So `photo.heic.exe` or `invoice.pdf.vhd` gives no double-extension
  finding. `com` and `app` are left out on purpose: they're also endings
  of web addresses.

  *Decision:* **partly resolved by decision 0048, 2026-12-08:** the name
  table, the kinds that run or install, and the everyday kinds. The 84
  samples go from 52 not recognised to 15. **Still open:**
  - hidden tails;
  - DMG, VHD, `.msi` and APK;
  - Windows Media, AAC, AC-3, MPEG streams, JPEG 2000, icons, TGA and
    `cpio`;
  - scripts without "#!", which now read as text.

  **Resolved by decision 0049, 2026-12-08:**
  - **Recognised:** hidden ZIP archives; Mac disk images by their
    trailer; VHDs; Android apps; Windows Media, AAC, AC-3, MPEG streams,
    JPEG 2000 and `cpio`. The 84 samples go from 15 not recognised to 5.
  - **Closed as accepted limits,** each with its reopen condition in
    decision 0049 §3.4: `.msi` versus old Office, Apple icons, TGA,
    Safari web archives, a PDF with bytes before its header, and scripts
    without "#!".

  F37 is closed.
- **F36. An ordinary MP4 video isn't recognised by the file check**
  (decision 0047 §4.3). *Found 2026-12-07 in the maintainer's Brave check.*
  - **What happened:** a 276 MB `.mp4` of the maintainer's showed
    "WebSentinel doesn't recognise how it starts."
  - **Its first 32 bytes** (`xxd`): an `ftyp` box of 24 bytes, major brand
    `isom`, minor version 0x200, compatible brands `isom` and `iso2`, then a
    `moov` box.
  - **Why:** the file check follows WHATWG MIME Sniffing §6.2.1, which
    recognises MP4 only when "mp4" begins the major brand or a compatible
    brand. So the code did what the standard says.
  - **What the brands are:** the MP4 Registration Authority's list (read
    2026-12-07) registers `isom` as "All files based on the ISO Base Media
    File Format", and `iso2` as its 2004 edition (ISO/IEC 14496-12).
  - **Why a wider rule needs a table:** the same box starts HEIF and AVIF
    images (`heic`, `mif1`, `msf1`, `avif` on the same list), so `ftyp`
    alone doesn't mean a video.
  - **What's affected:** only the page's "It starts the way ... does."
    line. No rule reads a media kind.

  *Decision:* **resolved by decision 0047 §4.3a, 2026-12-07.** At the
  maintainer's request ("go with A, fix F36 now"), an `ftyp` box is
  recognised by its brands, from the MP4 Registration Authority's list:
  - image brands (HEIF, AVIF, MIAF) first, as "a HEIF or AVIF image";
  - then base-format, MP4, QuickTime, iTunes, 3GPP, DASH and CMAF brands,
    as "a video or audio file in the MP4 family".

  Measured in headed Brave, and rechecked by the maintainer 2026-12-08.
- **F35. A blocked address's user name and password are kept in the
  browser's history** (decision 0010 §5). *Measured 2026-11-05 by the
  Build Track (its flag 86; `curriculum/build-track/evidence/lesson-checks/P17.2-history.mjs`
  and its output), raised here 2026-12-04 by the maintainer.* The redirect
  puts the whole requested address in the warning page's fragment
  (`regexSubstitution` `#\0`, `blocking/blocked-sites.js`), so the page can
  show it. Decision 0010 §5 expected the address "may appear in the
  browser's history" and left it to measure; credentials weren't
  considered. Measured in headless Brave 156.1.98.62, the extension of
  `4ff487e`, a throwaway profile: History kept the warning page's address
  with the whole blocked address after `#`, and with a user name and a
  password in it, kept them there
  (`warning.html#http://user:pass@blocked…`). The blocked address's own
  row, and an unblocked address with the same parts, had them stripped,
  so the redirect is what keeps them. The query and fragment are kept in
  History as for any navigation, and the session files held the
  credentials in all three cases, the unblocked one included.
  WebSentinel's own code stores none of it, but its redirect causes a
  password-bearing address to be written to disk, which touches hard
  boundary 1. Not checked: headed Brave, a click on a link, the history
  page itself, Chrome. The redirect is unchanged at `main`. The Build
  Track suggested a `regexFilter` with capture groups that leaves the user
  name and password out of the substitution, at the price of the warning
  page no longer saying they were there; whether the query and fragment
  should go too belongs to the same decision.

  *Decision:* drafted as 0053, 2026-12-12, for the maintainer's choices.
  Measured first in headed Brave and Chrome 158, for a typed address and
  a clicked link:
  - the warning page's history row held the user name and password, and
    the browser's own row for the blocked address didn't;
  - a second rule that leaves them out, and marks that they were there,
    left none in History.

  Accepted 2026-12-12 (A for all three choices) and built the same day:
  rule 900004, the warning page's reworded note, and the two buttons
  opening the address without them. Measured in headed Brave and Chrome:
  - no blocked user name or password was left in History;
  - "Open it once" sent none when the site asked for one.

  **Resolved:** checked in Brave 2026-12-12 by the maintainer.
  - The warning tab's full address held no user name or password.
  - History search for the case's user name found nothing, and the search
    does look at addresses.
- **F34. No incident report** (MVP line 22, "Page, incident, and session
  reports", met in part; `docs/release-1.0.0.md` §3). *Raised 2026-12-03
  by the maintainer, to be built later.* The dashboard makes Session
  Activity, Tab Activity and Page Scan reports (decisions 0014 and 0015).
  Decision 0014 left out the course's Interaction Incident Report (§3,
  §9 F) because it reads navigation records, which WebSentinel doesn't
  keep: recording page loads would be "a log of browsing WebSentinel
  didn't act on" (decision 0013 §3, hard boundary 3). So it can't be built
  the course's way. A report built from what WebSentinel already keeps
  (findings, among them a new tab opened right after a press; closed
  pop-ups; download checks) needs its own decision that defines an
  incident from those, with counts and fixed labels and no page addresses
  (decision 0014 §10, decision 0015 §10). *Decision:* open, to be built
  later; not yet placed in decision 0034 §5's order.
- **F33. A very large page can take longer to scan than the popup waits.**
  *Found 2026-11-27, measuring again for decision 0036.* In headed Brave, a
  synthetic page of 12,000 links, each with a 1,000-character download
  name (about 12 MB of HTML), took 5.4 seconds from Scan Page to the
  answer, before decision 0036 and after it. That's more than a third of
  decision 0035's 15-second limit, set from ordinary pages (480 ms at most,
  on about 26,000 elements; bbc.com 43 ms). A page larger still could pass
  15 seconds, and the popup would then say "WebSentinel didn't answer.
  Reloading it from the browser's extensions page may help." while the
  worker was still working, and reloading wouldn't help. Not tried: no page
  was made to pass 15 seconds, and where the 5.4 seconds go (the content
  script's scan, the message, detection) wasn't measured. *Decision:* open;
  placed 2026-11-27 by the maintainer with F9's buttons half, F10 and F17,
  after release 1.0.4 (decision 0034 §5). **Resolved 2026-12-01, checked in
  Brave** (decision 0043, Phase 50): measured, nearly all of it was
  detection, which merged each type's reasons by checking each new one
  against every one kept (about 5 seconds for 12,000 long reasons). With a
  set, the page's Scan Page took 590 to 795 ms.
- **F32. A worker that fails or doesn't answer leaves the pages stuck or
  wrong.** *Found 2026-11-27, trying F7.* No page that asks the worker has
  a time limit (Lesson 10.18.2 §4, "Testing the Popup", measured the same
  in the course's tree: "A person cannot tell 'slow' from 'broken'"). With
  a worker that doesn't start, the popup, the dashboard and the warning
  page wait for good. With one that doesn't answer, the browser ends the
  wait after 10 to 45 seconds, and three pages then say something the
  evidence doesn't support: Inspect Mode's and blocking's "The browser's own
  pages can't be changed." about an ordinary page, and the warning page's
  "opened without a site to show" for an address it was given. *Decision:*
  0035, built 2026-11-27: every page's request to the worker has a
  15-second limit, after which it says "WebSentinel didn't answer.
  Reloading it from the browser's extensions page may help."; the old
  sentences stay only for the worker's own answers. **Resolved:** checked
  in Brave 2026-11-27 with a copy whose worker fails to load: the card
  showed "Errors" ("Service worker registration failed. Status code: 3"),
  and the popup and the dashboard settled with the new sentences and the
  record.
- **F31. The panel's view carries a `javascript:` link's code.** *Found
  2026-11-26, preparing release 1.0.2's leak test (decision 0029 §3 A).*
  Decision 0026's `panel-link.js` copies a destination's path into the view
  for every scheme, and a `javascript:` link's path is its script. The
  panel draws only the scheme for such a link, so the view holds more than
  the panel draws, against decision 0026 §3. It stays inside the extension
  and is stored nowhere; the worker already gets it as a rule input.
  *Decision:* 0030, built 2026-11-26: a non-web address in the view is
  its scheme alone. **Resolved:** checked in Brave 2026-11-26, in release
  1.0.2's pass: the release fixture's script link showed "Not an ordinary
  web address" and `javascript:` only, as before.
- **F30. A form's target isn't checked for opener access.** *Recorded
  2026-11-26, in decision 0028.* The HTML Standard's "get an element's
  noopener" covers forms as it covers links: a form sent to another site
  in a named window, or with `_blank` and `rel="opener"`, gives that site
  access back to the page. The opener rule reads links only. The form
  scanner records a form's `target`, but not its `rel` or each submit
  button's `formtarget`, which overrides it, and no fixture state has a
  form targeting another site, so Brave's behaviour is unmeasured. Forms
  also often target a named frame on the same page, such as a payment
  check, where a check that doesn't look at the page's frame names would
  say "a window named" wrongly. *Decision:* its own, with fixture states
  and a Brave measurement first (the maintainer, 2026-11-26). Decision
  0032, built 2026-11-26, after the measurement (Brave treats forms as the
  standard says, like links): "Form lets the new tab redirect this page",
  Low, and a target naming a frame on the page, form or link, isn't
  reported. **Resolved:** checked in Brave 2026-11-27: the forms fixture's
  d1 to d7 gave the predicted findings, and each opened page reported the
  predicted opener.
- **F29. The Inspect panel covers the right side of the page.** *Seen in
  Brave 2026-11-26, in decision 0025's check.* The panel is a 340 px
  element fixed to the page's right edge, over the page (Lesson 10.9.1
  §3). While Inspect Mode is on, what's under it can't be seen or pressed,
  and a selected element under it has its outline drawn over the panel's
  text (F22). Advertisements and other wide elements often reach under
  it. The maintainer (2026-11-26): the covering is the central issue, not
  the outline. *Decision:* 0026, built 2026-11-26: the results in an
  extension page in the browser's side panel, beside the page, which
  narrows; measured in headed Brave first. **Resolved:** checked in Brave
  2026-11-26: the panel opened beside the page, which narrowed to 1012 px,
  and bbc.com's advertisements were selected beside it.
- **F6 is now measured.** The page saw WebSentinel's elements and their
  classes, and could read neither the panel's inside nor its words.

**Already on record, carried here:**

- **F9. No rule reads the button or iframe observations** (`CLAUDE.md`,
  Phase 6). It's behind two MVP lines (`docs/release-1.0.0.md`).
  **Frames, measured 2026-11-27** (decision 0037 §2): on 15 front pages in
  Brave, 23 of 25 frames were hidden or tiny, and one covered most of the
  window (theguardian.com's consent dialog, from its own subdomain).
  **Frames done 2026-11-27, smoke-tested in Brave** (decision 0037, Phase
  44): "Another site's frame covers this page", Medium, for a frame on
  another site's address with more than 70% of the window inside it,
  opacity 0.1 or more, over at least one of the page's links, buttons or
  fields by the hit test; Inspect Mode runs it on a selected frame. MVP
  line 10 is met. **Buttons closed 2026-11-28, accepted limit (decision
  0040):** a page scan sees a control's words and kind, not what its script
  does, and no signal it can see told a misleading control from an
  ordinary one: not in Lessons 13.2.1 and 13.2.2's labs, which chose
  display only for that reason, and not on 25 front pages, where the one
  off-site close mark was a social link named "X". MVP line 11 stays met in
  part, by the Allow rule. Reopen if Part 12's evaluation, or the course's
  display-only play and close sections once built, show signals that
  separate misleading controls on measured pages, or a control's action
  becomes visible without pressing it. F9 is closed.
- **F10. A long reason cut at 300 loses its own words** (decision 0015's
  build notes). **Resolved 2026-11-28, checked in Brave** (decision 0041,
  Phase 48): a long reason is shortened in the middle, keeping its
  start and its end, in the reports (300 characters) and in the stored scan
  (1,000), so the rule's explanation, which comes last, stays. Measured
  first: no reason on 25 front pages reached 300.
- **F11. "by severity" on the full report page, "by level" in reports**
  (`docs/phases.md`, Phase 22). *Closed 2026-11-26, kept* (decision 0027
  §3 A): each surface uses one word throughout. "Severity" is the badge's
  word on the popup, the Inspect panel and the full report page; "level"
  is the dashboard's and the reports'.
- **F12. Pop-up blocking reacts after the tab opens,** and its request
  has already gone out (decision 0009). **Closed, accepted limit (decision
  0034, 2026-11-27):** `declarativeNetRequest` has no pop-up type,
  blocking `webRequest` isn't available, and a page-world wrapper is a
  scriptlet. Reopen if Chrome adds a way to match a pop-up, or scriptlets
  come into scope.
- **F13. Same-tab navigations aren't paired with presses, and presses
  inside iframes aren't seen** (decision 0004). **Closed, accepted as out
  of scope (decision 0034, 2026-11-27):** same-tab pairing is where Lesson
  10.14.2 measured most false pairs and would likely need `webNavigation`;
  presses in frames need observers in every frame. Reopen by a decision
  bringing either into scope.
- **F14. Tested in Brave only, never in Chrome** (decision 0002 §1).
  **Built 2026-12-02, awaiting the maintainer's pass in Chrome** (decision
  0046, Phase 53): a checklist, `docs/chrome-pass.md`, for one pass of the
  whole extension in Chrome 158, one page per feature. My scripted run in
  headed Chrome gave what each page predicts, and the same kinds of
  finding as Brave on 23 of 25 front pages; on the other two, Chrome was
  served a different page. **Resolved 2026-12-07, checked in Chrome**
  (decision 0046): the maintainer's pass of the checklist in Chrome 158 on
  macOS gave what each page predicts, but for one unexplained count on the
  release page (13 elements inspected, not 15). It found one fault, F39,
  and one stale line on the download page.

**Not flags, checked and as designed:**
- the report page keeps its own `"scan:"` prefix, because a classic script
  can't import (decision 0015 §5);
- the content-side listeners answer only the extension's own contexts;
- the warning, Inspect Mode and hiding requests check `sender.id`,
  `frameId` 0 and a real tab;
- no scanner or Inspect Mode file reads a field's `.value`. They read link
  and button text, and a selected element's `textContent`, which for a
  `<textarea>` is the text the page wrote, not what was typed.
