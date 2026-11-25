# WebSentinel — Waiting for the Tabs' Answers When a Download Starts (F27)

**Date:** 2026-11-25
**Status:** Accepted 2026-11-25 by the maintainer ("approved both F27 and
F28"), for the change proposed with F27: the worker waits up to 2,000 ms
for each tab's answer instead of 500 ms.

**What was found.** In the Brave check of decision 0018's step 5
(2026-11-24), the page's own scan after `w1`, `w4`, `w5` and `w8`'s
downloads on the frames fixture lacked "Downloaded file doesn't match its
name or address", which the popup's Downloads section had. The worker had
kept every such finding with no page. That's flag F27 in
`docs/integration-review.md`.

**Why it needs a decision:** it changes an extension file and a number
decision 0012 §4a set, and a fault found in a Brave check gets its own flag,
decision and branch.

---

## 1. What was measured

In the worker's console, in headed Brave 1.98.62 (Chromium 156.0.8078.74),
2026-11-25:
- **When a download had just been created,** every tab took 550 to 561 ms
  to answer the worker's question (two downloads, three tabs each). Tabs
  with no WebSentinel script, which can only refuse, took as long.
- **With no download,** the same question took 1 to 2 ms.
- **The page got the question within about 41 ms,** so the delay is on the
  way back to the worker.
- **The worker waits 500 ms** for each answer (`TAB_REPLY_TIMEOUT_MS` in
  `downloads/download-watch.js`). So it heard no press, and placed
  nothing.
- **Headless Brave of the same build,** with the same timing code,
  answered in 2 to 12 ms and placed all three downloads.

Not known: why Brave delays the answers, whether Chrome does, and how
much the delay varies from one machine or download to the next.

## 2. Where 500 ms came from, and where the lesson stops

Decision 0012 §4a took it from Lesson 10.13.2 §7 ("Keeping the Result"):
`TAB_REPLY_TIMEOUT_MS = 500`. The lesson timed the question at 1 to 40 ms
for 1 to 50 tabs, and a tab that never answers at "the 500 ms timeout",
with a fake `chrome`. Its §10 ("Sources and Verification") says it was
measured headless, on Linux, in Chromium 141, and lists "Headed Chrome" as
not verified. The headed measurement above is past the lesson's number.
That's a gap in the lesson's evidence, not a disagreement with MDN or
developer.chrome.com, which give no time for `tabs.sendMessage`.

## 3. The change

In `downloads/download-watch.js`, `TAB_REPLY_TIMEOUT_MS` becomes 2000.
Nothing else changes: the same question, to the same tabs, with the same
answer and the same rule for placing a download (exactly one tab with a
press in the 5 seconds before).

- **Why 2,000 ms:** a little over 3.5 times the slowest answer measured
  (561 ms). It's a judgment from two downloads on one machine, not a
  measured bound.
- **What it costs:** the tabs are asked all at once (`Promise.all`), so the
  wait is for the slowest tab, not one wait per tab. When every tab
  answers, nothing changes. When a tab never answers (a hung page), the
  download is placed, or not, after 2 seconds instead of half a second.
  That decision happens in the worker, after the download has started.
  Lesson 10.13.2 §7 says the wait isn't added to the download, "because
  the handler only listens", and that it didn't time a download with and
  without the handler; nor has WebSentinel. A download that finishes
  sooner waits in the worker's queue,
  so its finding is kept up to 1.5 seconds later. A scan in that time
  wouldn't show it yet.
- **The press's age** is measured by the page when it gets the question, so
  a slower answer doesn't make a press look older.

## 4. Hard boundaries

1. **Secrets:** nothing new is read. The answer is still a press's age,
   kind, tag name and the page's start time.
2. **Local only:** nothing is sent; the question stays inside the browser.
3. **No permission** and no manifest change.
4. **Claims:** none change. The placed finding keeps its timing wording,
   not cause (decision 0008 rule 3).

## 5. Testing

- **Node** (`tests/download-watch.test.js`): the tests of a late answer
  run on Node's mock timers, so they don't wait in real time. An answer
  after 1,900 ms counts. None by 2,100 ms is no answer, and the question
  ends then. A tab that can't be reached is no answer at once. The
  existing late-answer test moves from the real clock (under 1.5 s) to the
  mock timers, since a 2-second wait no longer fits it.
- **Mutation checks,** hashed first: the wait at 500, 1,500 and 2,500 ms,
  and no wait at all.
- **No headless check:** headless answers in 2 to 12 ms, so it can't show
  the difference.
- **Brave,** with the downloads permission granted: the frames fixture's
  `w1`, `w4`, `w5` and `w8`, each downloaded by pressing its control, then
  Scan Page on the same tab. The scan should show "Downloaded file doesn't
  match its name or address", with its timing reason. The popup's
  Downloads section is as before.

## 6. Alternatives

- **1,000 ms:** under twice the slowest answer measured, with two
  downloads on one machine as the evidence.
- **No limit:** a hung tab would hold the worker's download queue, and
  every later download with it.
- **Ask again after the wait,** or ask at `onChanged`: the press would
  then be older than 5 seconds for a slow download, and the rule's window
  would need to change.
- **Measure the delay's cause first:** it's in the browser, after the page
  answered, so WebSentinel can't change it. The wait is what it controls.

## 7. Still out of scope

- Why Brave delays the answers, and Chrome (decision 0002 §1).
- Placing a download that no single tab's press explains (decision 0012
  §4a).

---

## Build notes, 2026-11-25

- **The change, as §3 describes:** `TAB_REPLY_TIMEOUT_MS` in
  `downloads/download-watch.js` is 2000, with a comment giving the
  measurement, and the file's opening comment says the answers get up to
  2 seconds.
- **Predictions,** written before the first run and hashed with the test
  file (SHA-256 of the predictions beginning `4e612050`, 2026-11-25
  16:06:11 UTC):
  - **positive control:** with the wait at 500 ms, as on `main`, the 1,900
    ms answer and the 2,000 ms end failed, and the other 1,647 passed, as
    predicted;
  - **with the change,** 1649 of 1649 pass (1647 before: one test
    replaced by three);
  - **mutation checks,** each on a scratch copy: 5 of 5 caught, each
    failing exactly the predicted tests (500 ms: 2; 1,500 ms: 2; 2,500 ms:
    1; no wait: 1; the tabs asked one after another: 1).
- **Not verified:** the Brave check; how much the headed delay varies;
  Chrome.

## Brave check, 2026-11-25

The maintainer, Brave, WebSentinel reloaded, the downloads permission on,
on the frames fixture (screenshots of the popup, its Downloads section and
the full report for each):
- **`w1`:** 50/100, "Download with a misleading file name" and
  "Downloaded file doesn't match its name or address", with "It started
  within 610 ms of a click on a link on this page."
- **`w4`:** 50/100, the same two, "within 607 ms of a click on a link".
- **`w5`:** 25/100, the download finding, "within 624 ms of a click on a
  button"; the report counts 1 button and 1 embedded frame.
- **`w8`:** 25/100, the download finding, "within 3528 ms of a click on
  some text".
- **The popup's Downloads section** counted 1, 2, 3 and 4 checked
  downloads in turn, each with its finding, as before.

All four were placed on their page, as predicted. The ages are the
press's age when the page got the question. They were 607 to 624 ms here,
against 53 to 55 ms in the headless check of decision 0018's step 5.
F27's delay was on the answer's way back, and this one is before the page
got the question, so they aren't the same measurement. Why headed Brave's
ages are longer wasn't measured. F27 is resolved.
