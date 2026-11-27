# WebSentinel — Long Reasons Shortened in the Middle (F10)

**Date:** 2026-11-28
**Status:** Accepted 2026-11-28 by the maintainer ("proceed with A in both
cases"): a long reason is shortened in the middle (3a A), in the reports and
in the stored scan (3b A). Eighth in decision 0034 §5's order (F10, after
F9).

**What's open.** Flag F10 in `docs/integration-review.md`: "A long reason
cut at 300 loses its own words" (decision 0015's build notes). The saved
reports prepare each reason as page text (`models/page-text.js`): odd
characters become codes, addresses are defanged, and the result is cut to
300 characters, ending in "...". A rule writes the page's own words (a file
name, link text, a site) in the middle of a reason and its explanation at
the end, so a long name pushes the explanation out. Decision 0015's own
fixture, a 400-character file name, keeps only `The suggested file name
"aaa...`, with no ".exe" and nothing about what that means.

**Why it needs a decision:** it changes what the reports, and with 3b A the
stored scan, keep of a reason.

---

## 1. Where reasons are cut now

- **The saved reports** (Page Scan Report; decision 0015 §3): each reason
  prepared, then cut at 300 characters, ending in "...". The reports' note
  says "anything longer than 300 characters is cut short, ending in three
  dots."
- **The stored scan** (decision 0036): each reason cut at 1,000 characters,
  ending in "...", before the full report page or a report reads it. A name
  longer than about 900 characters loses the explanation there too.
- **Not cut:** the popup (no reasons), and the finding's name, level and
  plain explanation, which every surface shows beside the reasons.

## 2. What was measured

On 2026-11-28, in headed Brave 1.98.62 with WebSentinel 1.0.4 (a throwaway
profile, each scan from inside the real popup, the stored records read from
the worker), the 25 front pages of decision 0038 §2. Each stored reason was
prepared with the reports' own `preparePageText()`:

| What | Found |
| --- | --- |
| Reasons | 37, on 8 pages |
| Prepared length | median 82, longest 207 (a "Link lets the new tab redirect this page" reason) |
| Over 300, so cut | 0 |

So on ordinary pages nothing is cut. It takes page text a page chose to be
long, which is what a page wanting to hide a reason's point would choose.
**Not measured:** pages past the front page, and download names on real
sites.

## 3. The change, and the maintainer's choices

**A long reason keeps its start and its end,** with "..." between, in
place of keeping its start only:
- in a report, 148 characters, "...", then the last 149: 300 in all. The
  400-character name's reason would read `The suggested file name
  "aaa...aaa[.]pdf[.]exe" ends in ".exe", which is a program or installer,
  though the ".pdf" before it makes it look like a document.`, with as many
  a's as fit at each end (the dots in the name defanged, as now);
- neither end splits a code (`[U+202E]`) or a defanged dot (`[.]`): the cut
  moves to the bracket's edge, as the end cut does now;
- the reports' note says so: "... and anything longer than 300 characters
  is shortened in the middle, keeping its start and its end, with three
  dots between."

The choices:
- **3a, how:**
  - **A (recommended): shortened in the middle,** as above. No rule
    changes, and it works for every rule, since each puts its explanation
    last;
  - **B: rules keep page text apart** (decision 0015 §9's alternative B):
    each reason a template and values, so only the values are cut. Cleaner,
    but it changes all 14 rules and every place that shows a reason;
  - **C: accept it as a limit,** since no real reason measured was cut, and
    the name, level and plain explanation still show.
- **3b, where (with 3a A):**
  - **A (recommended): both cuts,** the reports' 300 and the stored scan's
    1,000 (498 characters, "...", the last 499; neither end splits a
    character written as two code units). So the full report page keeps
    the explanation too, and a report cut from a stored reason keeps both
    ends through both cuts;
  - **B: the reports only,** leaving decision 0036's cut as it is.

## 4. Hard boundaries

1. **Secrets:** nothing new is kept; a reason keeps fewer of the page's
   words in the middle, not more.
2. **Local-first:** no change.
3. **Permissions:** none.
4. **Claims:** a cut reason still says only what the rule found. The note
   says where it's cut.

## 5. Testing

- **Node:** both cuts at their edges (exactly the limit, one over), each
  rule's reason form with a long page part, codes and defanged dots at
  either edge, a character written as two code units at either edge of the
  stored cut, and the input unchanged; the scan report fixture's long name
  (its prediction changes to keep ".pdf.exe" and the explanation); every
  other fixture's reports unchanged.
- **Predictions hashed first,** a control on `main`'s files, and mutation
  checks.
- **Brave:** the scan report fixture's long-name link, in the Page Scan
  Report (plain text) and on the full report page.

## 6. Not in it

- A rule's own words: unchanged.
- How many reasons are kept (decision 0036's 25, the reports' 10).
- F17 and F33, next in decision 0034 §5's order.

## Build notes, 2026-11-28

- **The change, as §3** (3a A, 3b A):
  - `models/page-text.js`: a prepared text over 300 characters keeps its
    first 148 and last 149, with "..." between. A code or a defanged dot cut
    in two on either side is left out, so the text can be a little shorter;
    a bracket is taken for a cut piece only within 9 characters of the cut
    (the longest piece, `[U+10FFFF]`, less one), so the page's own brackets
    farther away stay. Preparing the result again changes nothing;
  - `storage/scan-store.js`: a stored reason over 1,000 characters keeps its
    first 498 and last 499, with "..." between; a pair of code units cut in
    two on either side is left out;
  - `dashboard/report-builders.js`: the reports' note now ends "anything
    longer than 300 characters is shortened in the middle, keeping its start
    and its end, with three dots between." (285 characters, within the
    reports' 300 for their own words).
- **Tests:** 3 new, and the cut tests of `tests/page-text.test.js` and
  `tests/scan-store.test.js` rewritten for the middle cut; the Page Scan
  Report's expected text re-wrapped for the note; its 5,000-character name
  keeps the end of the name and the explanation; the scan report fixture
  predicts the 400-character name's reason, on its page and in its test.
- **Predictions,** hashed before the first run of the tests (SHA-256
  beginning `a9f90f63`, 2026-11-28 20:02 UTC). The two functions were tried
  by hand on two inputs before that:
  - **with the change:** 1876 of 1876 pass, as predicted;
  - **positive control** (`main`'s whole tree, this branch's tests): 11
    failed, the 10 predicted and "the preview: a third kind, ..." in
    `tests/page-scan-report.test.js`, which compares the same expected
    text, so the note's old words fail it too. I missed that the text is
    used twice;
  - **mutation checks,** each on a scratch copy: 9 of 9 caught, 8 by exactly
    the predicted tests; the note's old words failed the preview test too,
    for the same reason.
- **Not verified:** the Brave check; Chrome.

## Brave check, 2026-11-28

By the maintainer, in Brave with this branch's extension reloaded, from
screenshots and the pasted plain text:
- **`scan-report-page.html`:** the popup gave three findings, all Medium,
  "Download with a misleading file name" on 13 parts, 75/100. The full
  report page showed the 400-character name's reason whole (it's under the
  record's 1,000), ending `.pdf.exe" ends in ".exe", which is a program or
  installer, though the ".pdf" before it makes it look like a document.`
- **Its Page Scan Report, as plain text (pasted):** the long name's reason
  read `The suggested file name "aaa...`, the a's, three dots, more a's, and
  `[.]pdf[.]exe" ends in ".exe", which is a program or installer, though
  the ".pdf" before it makes it look like a document.`, the end of the name
  and the explanation kept. The note under "What this report can't say"
  read "... and anything longer than 300 characters is shortened in the
  middle, keeping its start and its end, with three dots between.", wrapped
  as the test predicts. The other reasons, the ten shown and "3 more", were
  as before.
- **The 3,000,000-character name** (`names?n=1&len=3000000`): Medium, 50/100,
  "Unusual link address" and "Download with a misleading file name". The
  full report page's download reason started `The suggested file name "xxx`,
  had `...` among the x's, and ended `x0.pdf.exe" ends in ".exe", which is a
  program or installer, though the ".pdf" before it makes it look like a
  document.`
- **Not seen:** the Markdown and PDF formats; Chrome.

## Sources

- Decision 0015 §3 and §9, and its build notes; decision 0036.
- `extension/models/page-text.js`, `extension/storage/scan-store.js`.
- The measurement script and its output in the session's scratch space
  (`d0041/reasons.mjs`, `reasons.txt`).
