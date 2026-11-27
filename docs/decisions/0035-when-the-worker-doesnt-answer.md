# WebSentinel — When the Worker Doesn't Answer (F32)

**Date:** 2026-11-27
**Status:** Accepted 2026-11-27 by the maintainer ("approved, commit and go
with F7", given for this decision, the fix F7 found).

**What was found.** Trying flag F7 (`docs/integration-review.md`), the
extension's pages were run against two broken copies of the extension in
headless Brave 1.98.62, with a throwaway profile, the popup, dashboard and
warning pages opened as tabs:

| Worker | What the pages did |
| --- | --- |
| Its import broken, so it never starts (M1) | Nothing settled in 5½ minutes. The popup stayed on "Sending scan request..." and "Checking…" for downloads and blocking; the dashboard and the warning page stayed blank. No error in any page's console |
| It starts, and its listener never answers (M2) | Between 10 and 45 seconds, the browser closed each request: "A listener indicated an asynchronous response by returning true, but the message channel closed before a response was received". The pages then said what's below |

After M2's requests closed:
- **Scan Page:** "Unable to request a scan." Vague, but not false.
- **Inspect an element:** "This page can't be inspected. The browser's own
  pages can't be changed." The page was ordinary; the worker failed.
- **Blocking:** "Blocking can't be switched for this page. The browser's own
  pages can't be changed." The same.
- **The warning page:** "This page was opened without a site to show". It
  was given one; the worker didn't answer.
- **Downloads line:** "WebSentinel couldn't read its download checks." True.
- **The dashboard:** showed its record, without download checks. Fine.

No page that asks the worker has a time limit. Lesson 10.18.2 §4 ("Testing
the Popup") measured the same in the course's tree: "A person cannot tell
'slow' from 'broken'." That's flag F32.

**Why it needs a decision:** it changes extension files and what pages say.

---

## 1. The change

- **A time limit on every request to the worker,** from the popup (Scan
  Page, Inspect an element, blocking, downloads), the dashboard (download
  checks, clearing the record) and the warning page (opening, and its
  three buttons), through one small shared helper. When the limit passes
  with no answer, or the request fails, the page says so in the same
  words everywhere.
- **The limit:** measured before building. The slowest healthy answers are
  read in headed Brave on the heaviest fixture pages and on a large real
  site, and the limit is set well above them. Proposed: 15 seconds, raised
  if a measured answer comes within a third of it.
- **The words** (decision 0008), when the worker doesn't answer:
  "WebSentinel didn't answer. Reloading it from the browser's extensions
  page may help." Shown:
  - in the popup's status for Scan Page, in place of "Unable to request a
    scan." and "No response from page.";
  - in Inspect Mode's and blocking's lines, in place of the "browser's own
    pages" sentence, which stays for the case it's true: the worker
    answered that the page can't be reached;
  - on the warning page, in place of "opened without a site to show",
    which stays for a warning page truly opened with no address. "Go
    back" stays available;
  - the downloads line and the dashboard keep their own "couldn't read
    its download checks" wording, and the dashboard shows its record after
    the limit instead of staying blank.
- **Unchanged:** every answer the worker gives, and what each page does
  with it.

## 2. Hard boundaries

1. **Secrets:** nothing new is read.
2. **Local-first:** nothing is sent.
3. **Permissions:** none.
4. **Claims:** this fixes two claims the evidence didn't support, that an
   ordinary page is one of the browser's own, and that a warning page had
   no address. The new sentence says only what WebSentinel knows: it
   didn't answer.

## 3. Testing

- **Measured first:** the healthy answer times above, which set the limit.
- **Node:** each page's request with a worker that never answers (a fake
  that never resolves, under Node's mock timers) shows the new sentence
  after the limit, and not before; a failed request shows it at once; a
  worker's own "unavailable" answer keeps its own sentence; a slow answer
  inside the limit is shown as now. Predictions hashed first, a control on
  `main`'s files, and mutation checks.
- **The two broken copies again,** headless, as in the check: every page
  settles within the limit, with the new sentence where it applies.
- **Brave:** with the extension's import broken on purpose in a copy the
  maintainer loads, the popup, dashboard and warning page each settle
  with the sentence; and whether Brave's card shows "Errors" for a worker
  that didn't start, which headless can't show.

## 4. Not in it

- Retrying a request automatically: the page says what happened, and the
  person decides.
- Reloading the extension from the page (`chrome.runtime.reload()`): a
  worker that failed to load would fail again, and what a reload does to
  the extension's open pages wasn't measured. The sentence says how the
  person can reload instead.

## Build notes, 2026-11-27

- **Measured first** (headed Brave 1.98.62, the real extension copied, a
  throwaway profile, each request timed from inside the real popup, the
  dashboard and the warning page): Scan Page took at most 23 ms on the
  fixture pages, 43 ms on bbc.com and 480 ms on a synthetic page of about
  26,000 elements (4,000 links, 400 forms, 1,500 buttons, 40 frames, 30
  layers); every other request at most 16 ms. 15 seconds is about 30 times
  the slowest, so §1's limit stands. Not timed: the blocking switch, which
  reloads the page, and the warning page's three buttons.
- **The change, as §1:**
  - `popup/ask-worker.js` (new): `requestFromWorker()`, `WORKER_TIME_LIMIT_MS`
    (15,000) and `WORKER_NO_ANSWER_TEXT`, a classic script loaded first by
    `popup.html`, `dashboard.html` and `warning.html`. It resolves `{
    answered, reply }`, never rejects, counts no reply as no answer, and
    logs a failure as an error. It isn't called `askWorker`, which
    `blocking-panel.js` already names in the popup's shared scope;
  - the popup's Scan Page, Inspect an element, blocking and downloads, the
    dashboard's two requests and the warning page's opening and buttons go
    through it. The "browser's own pages" sentences and "opened without a
    site to show" stay only for the worker's own answers. The warning page
    gains a state of its own, `no-answer` ("WebSentinel didn't answer",
    Go back, no address shown); its old "couldn't do that" sentence is
    gone, replaced by the shared one;
  - the side panel's one message is sent without waiting, so it's left as
    it was.
- **Tests set up first,** run before the predictions and recorded: the
  eight page tests' sandboxes load the helper (`tests/helpers/ask-worker.js`),
  five existing tests changed to the new wording for no answer, and one
  warning test was added for it. Each page's test helper takes a manual
  clock.
- **Predictions,** hashed with eleven test files (SHA-256 of the
  predictions beginning `5856bcfd`, 2026-11-26 20:25:07 UTC, 2026-11-27 on
  this machine's clock zone):
  - **with the change:** 1785 of 1785 pass on the first run, as predicted
    (14 new: 8 for the helper, and one 15-seconds-and-not-before test for
    each of the popup's Scan Page, blocking, Inspect and downloads, the
    dashboard and the warning page);
  - **positive control:** on `main`'s files the 9 test files that load the
    helper failed to load, as predicted. That shows only that they depend
    on it; the mutation checks carry the rest;
  - **mutation checks,** each on a scratch copy: 8 of 8 caught, each
    failing exactly the predicted tests (the limit at 150 seconds: 8; no
    reply counted as an answer: 2; the timer not cleared: 3; blocking's,
    Inspect's and the warning page's old sentences for no answer: 2 each;
    a direct request from another page: 1; Scan Page's old sentence: 2).
- **The two broken copies again,** headless as in the F7 check: with the
  import broken and with the listener never answering, every page still
  waited at 10 seconds and had settled by 17: the popup's three lines
  said "WebSentinel didn't answer. …", the downloads line "couldn't read
  its download checks", the dashboard showed its record, and the warning
  page "WebSentinel didn't answer" with Go back. With the silent listener,
  the 15-second limit came before the browser's own cut-off.
- **Not verified:** the Brave check, including whether Brave's card shows
  "Errors" for a worker that didn't start; the blocking switch's and the
  warning buttons' timing; Chrome.

## Brave check, 2026-11-27

The maintainer, Brave, screenshots:
- **The real WebSentinel, reloaded,** on `smoke-page.html`: the popup's
  lines filled at once ("On for localhost.", "No requests on this page
  matched the filter lists.", "1 site on your list.", "This page's address
  can't be added to the list.", Downloads "Off. …"); Scan Page gave
  "Highest severity: High", 100/100 and the six findings; the dashboard's
  Overview showed the scan's counts (1 scan, 6 finding events: high 2,
  medium 3, low 1), with "Loaded at …" at the foot of the page. Inspect
  Mode and a blocked site's warning page weren't shown.
- **A copy whose worker fails to load** (its import broken on purpose),
  loaded unpacked beside the real one, which was off:
  - **its card showed an Errors button**, and the Errors view read
    "Service worker registration failed. Status code: 3" and "An unknown
    error occurred when fetching the script.", which headless Brave
    couldn't show;
  - **its popup** first showed "Checking…" for blocking, blocked sites and
    downloads; after the wait, blocking said "WebSentinel didn't answer.
    Reloading it from the browser's extensions page may help.", Downloads
    "WebSentinel couldn't read its download checks.", and Blocked sites
    "None yet. Add sites you never want to open." and "WebSentinel can't
    tell which site this page is on.";
  - **Scan Page** showed "Sending scan request...", then the sentence, with
    Current Page "Not scanned"; **Inspect an element** showed the sentence
    under its button, and no side panel opened;
  - **Open dashboard** opened a tab that showed the copy's empty record
    ("The activity record is empty. …"), "Loaded at …" at its foot.

  The wait itself wasn't timed in Brave; the headless run timed it (settled
  between 10 and 17 seconds).
- **One line not in the decision:** with no answer, the Blocked sites line
  says "WebSentinel can't tell which site this page is on." It reads the
  same reply as blocking, and it's true then: without the worker it can't.
  Left as it is.

As predicted. F32 is resolved.
