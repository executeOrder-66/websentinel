# WebSentinel — How Much a Scan Record Keeps (F3)

**Date:** 2026-11-27
**Status:** Accepted 2026-11-27 by the maintainer ("approved, go with A for
3a, 3b and 3c"): 25 reasons, 1,000 characters, no tab limit.

**What's open.** Flag F3 in `docs/integration-review.md`: "No cap on tabs or
on a scan record. A record keeps every distinct reason (decision 0015 §2),
and nothing caps the number of tabs. The session quota's use was never
measured here. A failed write is handled (§4). *Decision:* measure the worst
case, then choose whether to cap." This decision is that measurement and
the choice.

**Why it needs a decision:** it changes what the stored scan holds, which
the full report page and the reports read.

---

## 1. What's kept now

In `chrome.storage.session`, per tab: the newest scan (`scan:<tabId>`, the
findings with every distinct reason, whole), the activity record (at most
200 events), and pop-up closures (at most 100). The download checks keep at
most 20 of each list. Nothing caps a scan record's size or the number of
tabs. A write that fails is caught: the popup says "The full report couldn't
be kept for this scan. Scan again to try once more.", and an activity write
is dropped.

## 2. What was measured

On 2026-11-27, headed Brave 1.98.62, the real extension copied, a throwaway
profile, each scan asked for from inside the real popup, and the browser's
own count of bytes in use (`chrome.storage.session.getBytesInUse`):

| What | Bytes |
| --- | --- |
| The quota (`QUOTA_BYTES`) | 10,485,760 (10 MB) |
| A scan record: bbc.com, release fixture, smoke fixture | 896; 2,960; 8,032 |
| An activity event | about 530 (7 events, 3,712) |
| One tab's activity at its 200-event cap (30 scans of the smoke fixture) | 105,952 |
| A page of 100 links, each with a distinct 300-character download name | 50,400 |
| 2,000 links with 1,000-character names | 2,370,400 |
| 6,000 links with 1,000-character names, in a second tab | 7,106,400: the session then held 9.5 MB |
| A third tab's smoke-fixture scan after that | 8,032, saved: 9.5 MB was still under the quota |
| 12,000 links with 1,000-character names, in a fourth tab | not saved: the popup said so; the scan took 5 seconds |
| **One link whose download name is 3,000,000 characters** | **3,002,576** |

So:
- **Ordinary use is far from the quota.** A typical record is under 10 KB,
  and a tab's activity can't pass about 106 KB.
- **One page can take most of it.** A page with many long, distinct
  download names, or one huge name, makes a record of megabytes. While that
  tab stays open, other tabs' reports aren't kept (the popup says so) and
  their activity is dropped (the dashboard doesn't say so). The reasons
  that grow are the download rule's, which quote the page's suggested file
  name whole. A page can make one on purpose.
- **Not measured:** how many bytes a non-ASCII character takes in storage
  (ASCII measured about one each), and Chrome.

## 3. The change, and the maintainer's choices

A scan record keeps fewer reasons, and shorter ones, as it's built
(`storage/scan-store.js`, `buildScanRecord()`). Detection, the popup's
summary and the score are unchanged: they use the findings before they're
stored. A finding whose reasons were cut keeps a count of the ones left out,
and the full report page says so under its reasons: "WebSentinel kept the
first 25 reasons. 1,975 more like these weren't kept." The Page Scan Report
shows at most 10 reasons and says how many more there are, counted from the
stored list (`dashboard/report-builders.js`); it adds the ones left out, so
its count stays right.

- **3a, reasons kept per finding:**
  - **A (recommended): 25.** The full report page shows more than the
    reports' 10, and a finding's record is bounded;
  - **B: 10,** what the reports show. The full report page then shows no
    more than the reports;
  - **C: no limit on the number,** only on length (3b). The 2,000-name page
    would still keep about 2 MB.
- **3b, each reason's length:**
  - **A (recommended): 1,000 characters,** cut with "…". Each rule's own
    sentence is a few hundred characters at most (read from the rules, not
    measured); only the page text it quotes, a file name, a window name or
    a site name, can make it longer. So ordinary reasons are kept whole,
    and the 3-million-character name becomes 1,000;
  - **B: 300,** the cut the reports already make (`models/page-text.js`).
    The full report page would then match the reports, and lose the end of
    a few long ordinary reasons.
- **3c, the number of tabs:**
  - **A (recommended): no limit.** With 3a A and 3b A one tab keeps at most
    about 0.3 MB of scan record and 0.1 MB of activity, so filling 10 MB
    takes about 25 tabs, each of which the person scanned on such a page.
    A failed write is already handled, and closing a tab frees its share;
  - **B: keep the scans of the 50 most recently scanned tabs,** removing
    the oldest. It bounds the total, at the cost of an older tab's report
    disappearing while the tab is open.

## 4. Hard boundaries

1. **Secrets:** less page text is kept.
2. **Local-first:** unchanged.
3. **Permissions:** none.
4. **Claims:** the note says what was left out and why; no finding, level
   or score changes.

## 5. Testing

- **Node:** `buildScanRecord()` keeps the first 25 reasons of a finding with
  more, with the count of the rest; cuts a reason over 1,000 characters to
  1,000 with "…"; leaves ordinary records unchanged (every fixture's stored
  record, byte for byte); the full report page shows the note only when
  something was left out; the Page Scan Report's "more" count uses the
  finding's whole number. Predictions hashed first, a control on `main`'s
  files, and mutation checks.
- **The measurement again,** headed, with the built code: the 2,000-name,
  6,000-name and 3,000,000-character pages, each record's bytes, and a
  smoke-fixture scan in another tab afterwards, saved.
- **Brave:** the 2,000-name page's popup, its full report with the note, and
  an ordinary page's full report unchanged.

## 6. Not in it

- The activity record's silent drop when the quota is full: its sections
  already say what the record holds, not what happened (decision 0013).
- Capping the observations a content script sends: the worker reads them
  once and keeps none.

## Build notes, 2026-11-27

- **The change, as §3** (3a A, 3b A, 3c A):
  - `storage/scan-store.js`: `buildScanRecord()` stores a copy of each
    finding with its first 25 reasons (`MAX_REASONS_KEPT`), each at most
    1,000 characters (`MAX_REASON_LENGTH`), and `reasonsNotKept`, the number
    left out, only when there are any. A cut doesn't split a character
    written as two code units. An ordinary finding's copy is the same, key
    for key, and the findings the worker goes on to use aren't changed.
    Neither the popup's summary nor the activity record reads reasons
    (`summaryFor()`, `eventsForScan()`), so neither changes;
  - **one change from §3b's wording:** a cut reason ends in three ASCII
    dots, "...", not "…". The full report page writes every character
    outside printable ASCII as its code (decision 0019), so "…" would have
    shown as "[U+2026]", with the note saying the page's characters were
    coded, which wouldn't have been true. "..." is the reports' own cut
    (`models/page-text.js`);
  - `report/report.js`: under a finding's reasons, when `reasonsNotKept` is
    a whole number above 0, "WebSentinel kept the first 25 reasons. 1,975
    more like these weren't kept." ("wasn't" for one). The number has
    commas; the count line above it ("Found on 2000 parts of this page.")
    doesn't, as no other count in WebSentinel does. Left as it is;
  - **one change from §3's account of the Page Scan Report:** it keeps its
    note on the reasons the full report page shows and it doesn't ("15 more
    reasons are shown on the full report page."), and adds the page's own
    sentence on the ones left out, as a second note. One summed count
    couldn't say "shown on the full report page": those left out aren't on
    it either. `readScanRecord()` reads `reasonsNotKept` as a whole number
    of 0 or more, else 0 (`dashboard/dashboard-summaries.js`,
    `dashboard/report-builders.js`).
- **Tests:** 20 new: `tests/scan-store.test.js` (11, new: the two limits,
  the cut, the surrogate pair, the input unchanged, odd findings passed on,
  and every fixture page's record keeping its findings byte for byte), the
  report page (4), the Page Scan Report (4, one checking the two pages give
  the same sentence) and one scan through the worker (30 reasons kept as
  25, with 5 left out, and the popup's line "count 30").
- **Predictions,** hashed with the four test files (SHA-256 of the
  predictions beginning `71074062`, 2026-11-27 07:42:05 UTC, 13:27 on this
  machine's clock):
  - **with the change:** 1805 of 1805 pass on the first run, as predicted;
  - **positive control:** on `main`'s files, as predicted: the two test
    files importing new names failed to load, two of the report page's
    four new tests failed, and the worker's new test. My first control
    copied only `extension/` from `main`, and 8 test files that read
    `tools/`, `docs/` or the root failed for that; rerun with `main`'s
    whole tree, as above;
  - **mutation checks,** each on a scratch copy: 11 of 11 caught. 10 failed
    exactly the predicted tests (the limit at 26: 4; no count kept: 3; no
    cut: 3; a cut ending in "…": 4; the pair split: 1; the page's note
    gone: 3; a note for any value above 0: 1; the report's note gone: 2;
    the reader's count always 0: 3; the finding changed in place: 1). The
    11th, `reasonsNotKept: 0` added to every finding, failed 4, not the
    predicted 3: the 1,000-character test also checks that a cut adds no
    count, which I missed.
- **The measurement again** (headed Brave 1.98.62, the built code copied, a
  throwaway profile, each scan from inside the real popup, the browser's
  count of bytes in use), each page in its own tab:

  | Page | Before | Now |
  | --- | --- | --- |
  | 2,000 links with 1,000-character names | 2,370,400 | 28,464, saved |
  | 6,000 such links | 7,106,400 | 28,464, saved |
  | 12,000 such links | not saved | 28,464, saved; the scan took 5.4 seconds |
  | One link whose name is 3,000,000 characters | 3,002,576 | 3,440, saved |
  | `smoke-page.html` | 8,032 | 8,032, saved |
  | `release-page.html` | 2,960 | 2,960, saved |

  The session held 100,272 bytes after the six tabs. Each large page's
  "Unusual link address" finding kept its 2 reasons whole; its download
  finding kept 25 of 2,000, 6,000 and 12,000, each reason 1,000
  characters. **Predictions missed:** I predicted one finding per
  synthetic page, but there were two (its links name a port), and byte
  ranges of 25,000 to 27,500 for the large pages and under 2,500 for the
  3,000,000-character one. The browser's count isn't the record's JSON
  length: the 2,000-link record was 25,800 characters and counted 28,464;
  the smoke fixture's 3,678 counted 8,032. What the browser counts per
  value wasn't looked into. In the first run the smoke fixture's popup
  didn't open; the second run's did.
- **Seen, not in this decision:** the 12,000-link page (12 MB of names) took
  5.4 seconds to scan, before and after this change. That's more than a
  third of decision 0035's 15-second limit, which was set from ordinary
  pages (480 ms at most). A page made larger still could take longer than
  15 seconds, and the popup would then say "WebSentinel didn't answer"
  while the worker was still working. Not tried.
- **Not verified:** the Brave check; how many bytes a non-ASCII character
  takes; a page whose many kinds of finding each keep 25 long reasons (§3c's
  "about 0.3 MB" is read from the rules, not measured); Chrome.

## Brave check, 2026-11-27

The maintainer, Brave, screenshots and the reports made:
- **The 2,000-name page** (`/names?n=2000&len=1000`, served from the
  scratchpad on 127.0.0.1:19311): the popup showed "Highest severity:
  Medium", "Risk score: 50/100.", "Unusual link address" and "Download with
  a misleading file name", each "Medium · 2000 parts of the page", and
  "Open full report".
- **Its Page Scan Report**, as plain text and as PDF (data read 08:08:39
  UTC): 2005 parts of the page, 2000 links. The download finding showed 10
  reasons, each cut to 300 characters with "..." by the report's own cut,
  then "15 more reasons are shown on the full report page." and
  "WebSentinel kept the first 25 reasons. 1,975 more like these weren't
  kept." (wrapped in the plain text, as predicted). "Unusual link address"
  had its 2 reasons and no such note.
- **`smoke-page.html`:** the popup gave "Highest severity: High", 100/100
  and the six findings; its Page Scan Report (PDF) listed every reason (4,
  5, 3, 2, 8 and 2) and no "kept the first" note.
- **The 2,000-name page's full report** (a later screenshot): the download
  finding's last reasons, each a run of x's ending in "...", then
  "WebSentinel kept the first 25 reasons. 1,975 more like these weren't
  kept." under them, and "How the score adds up" next, with no note about
  codes between them. Only the end of the finding was shown, not all 25
  reasons.

As predicted. F3 is resolved. The 5.4-second scan seen in the build notes
is recorded as flag F33 ("yes, record it as F33").
