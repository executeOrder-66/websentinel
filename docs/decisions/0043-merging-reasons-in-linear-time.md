# WebSentinel — Merging Reasons Without Comparing Each to All (F33)

**Date:** 2026-11-28
**Status:** Accepted 2026-12-01 by the maintainer ("proceed with A"): the
set, and nothing else (§3 A). Next in decision 0034 §5's order after F17.

**What's open.** Flag F33 in `docs/integration-review.md`: "A very large
page can take longer to scan than the popup waits." A synthetic page of
12,000 links with 1,000-character download names took 5.4 seconds from Scan
Page to the answer, over a third of decision 0035's 15-second limit, and
"where the 5.4 seconds go (the content script's scan, the message,
detection) wasn't measured."

**Why it needs a decision:** it changes detection's code, though not what
it finds.

---

## 1. What was measured

On 2026-11-28, in headed Brave 1.98.62 with `main`'s extension (a throwaway
profile), on synthetic pages served to this machine only
(`d0036/names-server.mjs`): each scanner timed inside WebSentinel's own
isolated world, the size of what the scan sends, and the popup's whole round
trip (Scan Page from inside the real popup):

| Page | The page's scan | What it sends | Round trip |
| --- | --- | --- | --- |
| 12,000 links, 1,000-character names | 238 ms | 21.8 MB | 5,070 ms |
| 12,000 links, 10-character names | 212 ms | 9.95 MB | 1,749 ms |
| 2,000 links, 1,000-character names | 40 ms | 3.66 MB | 210 ms |
| dailymail.co.uk's front page (1,076 links) | 49 ms | 1.5 MB | 85 ms |

The page's own scan is a quarter of a second at most. The rest is the
worker's. Timed in Node (the same V8) on observations shaped like the
12,000-link pages, sizes included:
- copying the observations (`structuredClone`): about 100 ms;
- `collectFindings()`: **4,852 and 5,048 ms** with 1,000-character names,
  1,992 and 2,078 ms with 10-character ones;
- the risk score and the record: under 1 ms.

**Why:** `detection/aggregate-findings.js` merges the findings of one type
and keeps each distinct reason once, by checking each new reason against
every reason already kept (`existing.reasons.includes(reason)`). With
12,000 distinct reasons that's about 72 million comparisons, and these
reasons share their first thousand-odd characters ("The suggested file name
"xxx..."), so each comparison is long too. The work grows with the square of
the number of reasons, times their length.

**With a set of the reasons kept,** beside the list, in a scratch copy:
`collectFindings()` took 243 and 154 ms with 1,000-character names, 120 and
116 ms with 10-character ones, and gave the same 2 findings, the same 12,002
reasons in the same order, and a record of the same size (25,918 and 4,758
bytes).

## 2. The change

`aggregateFindings()` keeps, for each type, a `Set` of the reasons it has
kept, and asks it instead of the list. A reason is kept the first time it
appears, in the order it appears, exactly as now: `Set.has` and
`Array.includes` compare by the same rule (SameValueZero). Nothing else
changes: the rules, the count, the level, the score, the record, the 15-second
limit.

## 3. The choice

- **A (recommended): the set, as §2.** The 12,000-link page's round trip
  should fall from about 5 seconds to under 1 (the scan, the copy and the
  rules, measured above), well inside 15. F33 is resolved if Brave shows it.
- **B: the set, and a longer limit for Scan Page,** say 30 seconds, for
  pages larger still. Nothing measured needs it: the page's own scan of
  12,000 links took a quarter of a second, and its message size grows with
  the page.
- **C: accept it as a limit.** The page is synthetic: dailymail.co.uk's
  front page answered in 85 ms.

## 4. Hard boundaries

No change to any of the four: the same findings, from the same reads.

## 5. Testing

- **Node:** the merge keeps the same reasons in the same order as before
  for duplicates, repeats across findings, and odd values; and 20,000
  distinct 1,000-character reasons merge in well under the time the old way
  takes (a generous bound, so a slow machine doesn't fail it; the old way
  takes many seconds there). Every fixture page's findings, unchanged, as
  their tests already check.
- **Predictions hashed first,** a control on `main`'s files (the bound
  test should fail there), and a mutant that puts `includes` back.
- **Measured again** in headed Brave: the four pages of §1, the round trip.
- **Brave:** Scan Page on the 12,000-link page, from the popup.

## 6. Not in it

- **How much the scan sends** (21.8 MB for the 12,000-link page): the
  copy took about 100 ms, so it isn't the cost.
- **Other work that grows with two lists:** the overlay rule matches each
  overlay against the hit tests (12,002 by 1,004 here, inside the 154 ms).
  A page with many thousands of controls in view wasn't measured.
- F18 after Part 12, and F14 (Chrome), next in decision 0034 §5's order.

## Build notes, 2026-12-01

- **As §2:** `detection/aggregate-findings.js` keeps a `Set` of each type's
  kept reasons beside the list and asks it. Nothing else changed.
- **Tests:** 3 new in `tests/aggregate-findings.test.js`: the first of each
  reason kept in the order seen across findings (a finding's own list still
  copied whole, as before), odd values kept by the same rule as before, and
  20,000 distinct reasons sharing a 1,000-character start merged in under
  3 seconds.
- **Predictions, and what went wrong with them:** the session's scratch
  space had been cleared between the decision and the build, with the
  measurement scripts, the synthetic-page server and the other decisions'
  scratch files. So the predictions file couldn't be written before the
  first run of the suite: that run gave 1889 of 1889, the figure in the
  command that failed to write it, but it wasn't hashed first. The rest
  were (SHA-256 beginning `b719c2dc`, 2026-12-01 10:56:48 UTC):
  - **positive control** (`main`'s whole tree, this branch's tests): exactly
    the bound test failed, as predicted; the old merge took 11,679 ms;
  - **mutation checks:** `includes` put back failed the bound test; the set
    not told of a newly kept reason failed the order test; each as
    predicted.
- **Measured again** in headed Brave 1.98.62 with the built extension (a
  throwaway profile, Scan Page from inside the real popup, two runs each;
  the synthetic pages from a server written again in the scratch space,
  the same as decision 0036's):

  | Page | Before (§1) | Now |
  | --- | --- | --- |
  | 12,000 links, 1,000-character names | 5,070 ms | 795 and 590 ms |
  | 12,000 links, 10-character names | 1,749 ms | 602 and 581 ms |
  | 2,000 links, 1,000-character names | 210 ms | 110 and 107 ms |
  | dailymail.co.uk's front page | 85 ms | 297 and 76 ms |

  The findings were the same as before on each page. As predicted, the
  12,000-link page answered in under 1,000 ms. I'd predicted the other
  pages "under that"; the 10-character page took about the same as the
  1,000-character one, and dailymail.co.uk's first run took 297 ms, its
  second 76.
- **Not verified:** the Brave check; Chrome.

## Brave check, 2026-12-01

By the maintainer, in Brave with this branch's extension reloaded, from
screenshots:
- **`names?n=12000&len=1000`:** Scan Page gave "Highest severity: Medium",
  "Risk score: 50/100.", "Unusual link address" and "Download with a
  misleading file name", each "Medium · 12000 parts of the page", as
  predicted.
- **bbc.com:** no findings, 0/100.
- **How long the scan took** isn't in a screenshot, and wasn't reported. The
  duration rests on the headed measurement in the build notes (590 and 795
  ms, from 5,070), made with the same built code.
- **Not seen:** Chrome.
