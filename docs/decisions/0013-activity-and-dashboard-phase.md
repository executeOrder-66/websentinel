# WebSentinel — Activity Record and Dashboard Phase ("what just happened?")

**Date:** 2026-10-26
**Status:** Accepted 2026-10-26 by the maintainer ("approve"), as drafted.

It rests on Lessons 10.10.1–10.10.3 (the activity timeline) and
10.16.1–10.16.3 (the dashboard), read in full 2026-10-26.
- **Lessons 10.10.1–10.10.3** defined a labels-only activity event,
  recorded it, and kept it per tab in session storage.
- **Lessons 10.16.1–10.16.3** built a dashboard page to read it, and the
  course's other records.

The lessons measured both in Chromium 141. They are authoritative for what
they measured. This repository already differs from the course in where
findings are made, and §3 says how the design follows from that. Nothing
here has been measured in Brave yet.

---

## 1. What it is

The README names three questions, and WebSentinel answers two:
- **"What is likely to happen if I click this?"** Scans and Inspect Mode.
- **"What just happened?"** Nothing answers it yet. The popup shows the
  last scan of the page in front of you and forgets it when the tab
  closes.

This phase adds two things:
1. **An activity record.** For each open tab: the scans you ran, the
   elements you inspected, and the findings they produced, in order. It's
   counts and fixed labels only, held in memory, and gone when the tab
   closes or the browser restarts.
2. **A dashboard page,** opened from the popup in its own tab. It shows
   the activity record, this session's download checks and the settings,
   in sections. It can clear the activity record in two steps, and does
   nothing else that writes.

**It's a record of what WebSentinel did when you asked.** It doesn't log
the pages you visit (§3, page loads).

---

## 2. What the lessons measured, which this rests on

Chromium 141, headless:
- **The event model** (Lesson 10.10.1):
  - four fields, `type`, `level`, `timestamp` and `details`;
  - a closed list of types, each with its own allowed details: counts,
    or labels of at most 64 characters;
  - no message, address, text, id or class name;
  - `level` is `routine` or `notable`, never a finding's `severity`. An
    object with a `severity` is scoreable by the risk engine: two
    ordinary events scored 20.
- **Session storage** (Lesson 10.10.3):
  - a content script couldn't read or write it;
  - extension pages could;
  - 200 events per tab measured at 121,600–137,600 bytes against the
    10,485,760-byte quota;
  - a tab's list is removed on `tabs.onRemoved`, which wakes a stopped
    worker;
  - writes run through one queue, or two at once lose an event.
- **The dashboard page** (Lesson 10.16.1):
  - a web page couldn't fetch or frame it;
  - a `<meta>` Content Security Policy in the page blocked its own
    `fetch()` and image loads, which Chrome's documentation doesn't
    mention, so it's a measurement;
  - an extension page hears content scripts' messages, so the page must
    not listen;
  - opening it twice in a row made two tabs unless a Web Lock and a wait
    for `getContexts()` to list it were both used (20 of 20, against 0 to
    9 of 20 without the wait).
- **Reading and drawing** (Lessons 10.16.1–10.16.2):
  - every stored label goes through a fixed table, and unknown ones show
    as "Other …";
  - a refresh drops keyboard focus unless each control carries a focus
    key;
  - the refresh is coalesced, not debounced, so a busy tab still updates;
  - a 320-pixel screen overflows unless tables scroll in their own
    region.
- **Clearing** (Lesson 10.16.2):
  - the page clearing storage itself lost the race with the worker's
    queue in 7 of 40 trials;
  - the worker clearing inside its queue lost 0 of 40;
  - a sender check on the extension's id alone let a content script clear
    everything.
- **No risk word on the overview** (Lesson 10.16.2 §4): finding events
  aren't deduplicated, so a number built from them counts clicks.

**Read 2026-10-26, Chrome for Developers:**
- **`runtime.getContexts()`:** "Chrome 116+ MV3+", with no permission
  named.
- **Session storage:** "holds data in memory while an extension is loaded
  … cleared if the extension is disabled, reloaded, updated, and when the
  browser restarts. By default, it's not exposed to content scripts".

---

## 3. Where this differs from the lessons, and why

| The lessons | Recommended here | Why |
| --- | --- | --- |
| Events are built in the **content script** and forwarded to the worker, which rebuilds each one, because a page could forge them | The **worker records what it computed itself.** Here a scan's observations and an inspection's observations already come to the worker, which runs every rule (decision 0007 §4) | No new content script and no new message. With no `activity-event` message, there's nothing for a page to forge |
| Five types, with **`page-loaded`** and **`scan-started`** | **Three:** `scan-completed`, `element-inspected`, `finding-created` | `page-loaded` would record every page load in every tab, a log of browsing WebSentinel didn't act on (hard boundary 3). `scan-started` only marks failed scans, which the popup already reports |
| `scan-completed` holds five counts | **Five counts and the scan's risk score** | The score is what the popup showed for that scan, from the scan's own aggregated findings, so it isn't the deduplication problem the lesson avoided |
| `finding-created` holds a type and a severity | **And where it came from:** `scan` or `inspect` | So the timeline can say "a scan found …" or "an inspection found …" |
| Eleven sections | **Seven:** Overview, Scans, Findings, Inspections, Activity, Downloads, Settings | Navigation events: there's no navigation record (decision 0004 §1). Forms: Findings and Inspections already show them. Reports: Chapter 10.17, and a menu item leading nowhere is the dead end Lesson 10.16.3 flagged. Stored data becomes a table in Overview |
| The dashboard reads every record from storage directly | **The same, except downloads,** which it asks the worker for with the popup's existing `download-checks` message | The download rule runs in the worker (decision 0012), and the page must not run rules (CLAUDE.md: pages present) |
| Classic scripts sharing globals | **ES modules,** as the settings and warning pages are | The same files load in the worker and in Node tests |
| The settings section shows protection modes and a decision log | **Counts and states only:** how many blocked sites, warn or stop, whether download checks are on, and an Open settings button | Those are this repository's settings (decisions 0010, 0012). No hostname appears, as in the lesson |

**Kept from the lessons as they are:**
- the event model and its fail-closed factory;
- `routine` and `notable`;
- session storage, 200 events per tab, removed when the tab closes;
- the write queue;
- private-window tabs skipped;
- the page's CSP, text only, no message listener;
- the lock and the wait when opening;
- fixed-table labels and "Other …";
- focus keys;
- the coalesced refresh;
- the worker-side clear with its sender check, two steps, focus on
  Cancel;
- no risk word on Overview.

---

## 4. What's recorded

**Where:** the worker, after it has the result. Only for a tab that isn't
in a private window.

| Event | When | Details |
| --- | --- | --- |
| `scan-completed` | The popup's scan returned a result | `elementCount`, `linkCount`, `buttonCount`, `formCount`, `iframeCount`, `riskScore` |
| `element-inspected` | Inspect Mode analysed a selected element | `tagName`, `destinationCategory` (left out when there's no destination), `urlSignalCount`, `findingCount` |
| `finding-created` | One per finding a scan or an inspection returned | `findingType`, `findingSeverity`, `source` (`scan` or `inspect`) |

**Never recorded:**
- a page's address, host or title;
- an element's text, id or class;
- a field's value;
- a finding's reasons.

A scan finding stands for a type on the page, already aggregated; an
inspection finding stands for one element.

**Kept** under `activity:<tabId>` in `chrome.storage.session`:
- the newest 200 per tab;
- removed when the tab closes (the existing `tabs.onRemoved` listener);
- all cleared by "Clear activity".

---

## 5. The dashboard

**Opening it.** An "Open dashboard" button in the popup:
- opens `dashboard/dashboard.html` in a tab, or brings the open one to the
  front;
- uses a Web Lock and waits for `getContexts()` to list the new tab, as
  Lesson 10.16.1 §3 measured it needs.

**What it's allowed to do:**
- **Its own Content Security Policy** in a `<meta>`, with `default-src
  'none'`, scripts and styles from the extension only, and `connect-src
  'none'`.
- **Text only:** every value goes in with `textContent`.
- **It never listens for messages.** It sends two requests:
  - `download-checks`, answered as for the popup;
  - `clear-activity`, answered only for the top frame of the dashboard
    page itself, matched by protocol, host and path.
- **A static test** fails on HTML sinks, network calls, web storage, a
  storage write, or a new extension call.

**The sections:**

| Section | Shows |
| --- | --- |
| Overview | Counts: tabs with activity, scans, inspections, and findings by severity. A table of what's kept, and links to the others. No risk word |
| Scans | Each tab's newest scan: its counts and risk score, as "Tab 12" |
| Findings | Finding events by name and severity, with how many came from scans and how many from inspections |
| Inspections | Inspections by element kind and destination kind, and the newest 25 |
| Activity | The timeline, newest 100, one fixed sentence per event. A notable-only filter, and "Clear activity" in two steps |
| Downloads | This session's download checks, as the popup shows them |
| Settings | Blocked sites (count, warn or stop), download checks (on or off), Open settings |

**Labels:**
- finding names come from `popup/presentation.js`, so they read the same
  as the popup and the report;
- element and destination kinds come from fixed tables;
- an unknown stored value reads "Other …", and a missing one "Not
  recorded".

**Every page that has data says what it can't say:**
- which page or element;
- that a count of findings isn't a count of problems;
- that no finding doesn't mean safe.

**The layout:** the lesson's sidebar at 720 pixels or wider and a top row
below that, light and dark, tables scrolling in their own region.

---

## 6. Hard boundaries, data and permissions

1. **Secrets:** nothing typed is read or recorded.
2. **Local only:** nothing leaves the browser. The dashboard's policy
   blocks every network call from the page itself.
3. **Minimum data and permissions:**
   - **no permission is added,** since `storage` is already held;
   - **no manifest change,** since an extension page needs none;
   - events hold counts and fixed labels;
   - page loads aren't recorded;
   - everything is in memory, per tab, and ends with the tab or the
     browser.
4. **Claims:**
   - Overview has no risk word;
   - "Notable" is labelled a display hint;
   - the empty states say that nothing recorded doesn't mean safe.

---

## 7. Testing

**Unit tests (Node):**
- **The event factory:**
  - unknown types and keys, `constructor` and `__proto__`;
  - counts that aren't counts;
  - labels cut to 64;
  - frozen output;
  - `level` from the table;
  - the risk engine scores an event 0.
- **Recording:**
  - each event from a scan and from an inspection;
  - nothing for a private-window tab;
  - the cap, the queue and the tab-close removal;
  - a recording failure never breaks the scan or the inspection.
- **The clear:**
  - inside the queue;
  - only `activity:` keys removed;
  - the sender check, against a content script, another extension
    page, a frame and another extension.
- **The reader:**
  - hostile stored entries (markup, `constructor`, `1e21`, a forged
    level, a time past the `Date` range);
  - the timeline's order across tabs;
  - the summaries.
- **The page:**
  - each section's states;
  - focus keys across a refresh;
  - the two-step clear with focus on Cancel;
  - leaving the section cancels it;
  - the router's hostile routes.
- **The static test,** with a defective copy for each rule.

Mutation checks on each guard, as for every phase.

**The fixture:** `tests/fixtures/dashboard-page.html`. It's a page to scan
and inspect, with a checklist of what each dashboard section should then
show.

---

## 8. Open questions, settled by measurement in Brave

- **The `<meta>` CSP:** does Brave enforce it in an extension page?
- **Opening:** does the lock and the wait leave one dashboard tab after
  two quick presses?
- **Refresh:** does a scan in another tab show on the open dashboard
  without a reload?
- **The clear:** does it survive a scan running at the same time?
- **Narrow and dark:** 320 pixels, and Brave's dark mode.

**Measured in Brave, 2026-10-26 and 2026-10-27** (`docs/phases.md` has
the full record):
- **The `<meta>` CSP:** Brave enforces it. A `fetch` from the dashboard's
  console was refused under `connect-src 'none'`, and the server saw no
  request.
- **Opening:** two quick presses left one dashboard tab (reported).
- **Refresh:** a second scan of the fixture showed on the open dashboard
  without a reload.
- **The clear:** not timed by hand, since a scan takes milliseconds. The
  store's queue test covers it.
- **Narrow and dark:** at 320 pixels, through DevTools' device toolbar,
  every section's text wraps and the wide tables scroll in their own box.
  Dark mode is right at both widths.
- **Wording:** three sentences were corrected after the first pass. They
  were the empty record after a clear, the download count's "since the
  browser started", and "None was…" with nothing checked. The count
  change also amends decision 0012 §5.

---

## 9. Alternatives, not recommended

- **B, the lessons' content-script recorder** with a forwarder and a
  rebuilding handler. It's needed where the page makes findings, which
  isn't the case here.
- **C, record page loads too.** It's a log of browsing, and nothing on the
  dashboard needs it.
- **D, a timeline in the existing report page instead of a dashboard.**
  The report is one tab's scan. "What just happened?" spans tabs and
  inspections.

---

## 10. Still out of scope

- **Reports and export** (Chapter 10.17), the next decision.
- **Navigation records** (decision 0004 §1), a forms section, and a
  warning-page decision log.
- **Keeping anything past the session,** or a per-tab clear.
- **Pop-up closures and filter-list counts on the dashboard.** The popup
  has them per page, and they could be added later.

---

## Build notes, 2026-10-26

- **"Notable" reads "Finding" on the page.** The Activity table's last
  column says "Action" or "Finding", and the filter is "Show findings
  only". The lesson's "Notable"/"Routine" needed a note to explain them.
- **Inspect's message gained two labels,** `element: { tagName,
  destinationCategory }`, since the housekeeping change of 2026-10-24 had
  stopped sending the profile. The text still stays in the page.
- **The finding names come from `popup/presentation.js`,** loaded as a
  classic script before the page's module, as the popup does. The reader
  takes them as an argument, so it stays pure.
- **Overview's "What's kept" table** counts the activity record, the scan
  reports and the download findings, each with its limit.
- **Tests:** 791 pass, and 38 of 38 mutation checks were caught.

---

## Sources

- **The curriculum:**
  - Lesson 10.10.1 §2 to §6, Lesson 10.10.2 §2 to §7 and Lesson 10.10.3
    §2 to §7;
  - Lesson 10.16.1 §2 to §7, Lesson 10.16.2 §2 to §8 and Lesson 10.16.3
    §1 to §4 and §7.

  The measurements cited are the lessons' own, in Chromium 141 headless.
- **Chrome for Developers, read 2026-10-26:** the `runtime` reference
  (`getContexts()`, `openOptionsPage()`) and the `storage` reference
  (session storage).
- **Decisions:**
  - 0004 §1 (no navigation records);
  - 0007 §4 (the rules run in the worker);
  - 0008 (wording);
  - 0010 and 0012 (the settings and the download checks).
- **Code read 2026-10-26:**
  - the worker's `answerScan()`, `answerInspection()`, `summaryFor()`
    and the `tabs.onRemoved` listener;
  - `scanner/destination-classifier.js` (the four destination
    categories);
  - `storage/scan-store.js`.
