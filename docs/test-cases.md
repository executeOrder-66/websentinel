# WebSentinel — Test Cases

Our version of the course's Test Case Registry (decision 0018 §4). One row per case of Chapter 11's scenario
pages, as built in this repository's fixtures, with what our code does and what Brave did. The scenario pages
are added one lesson per step; this file grows with them.

## The columns

- **Case:** the lesson and its case id, cited as "11.2.1 n05". Ids repeat across lessons. "(added)" marks a
  case this repository added to the lesson's.
- **Built as:** how the case is written, never what it is for.
- **Our code:** what the fixture's Node test checks the real code does: the scan record's category, the
  `target` and `rel` it holds, any signal besides the lab's own, and any finding. The test runs the real
  scanner, rules and risk engine, so this column is what the code does, not what it should do.
- **Brave:** what the Brave check saw, or "not tried". A row that says "pending" is in the next check.
- **Should be flagged (label):** empty on purpose. A label says what a detector ought to do, and Part 12
  writes it, from a written rule. Don't fill it from the "Our code" column: that would make the code's
  behaviour its own answer key.

**The lab's own signal.** Every address with a port trips explicit-port (Lesson 11.1.1 §3): 45 of the 49
links in 11.2.1. The rows leave it out. 11.2.1 e02, `127.0.0.1` with this lab's port, trips
ip-address-hostname as well, and two signals are a finding: that finding is the lab's, not the page's.

## Lesson 11.2.1 (step 1)

The fixture is `tests/fixtures/links-page.html` with `links-cases.js`, one group per address
(`?group=internal`, `base-href`, `external`, `new-tab`, `base-target`, `short`), and its test is
`tests/links-page.test.js`. Every link lands on `links-landing.html`, or on a route of `tests/serve.js`. The
predictions for the browser are on the page.

### Internal links

| Case | Built as | Our code | Brave | Should be flagged (label) |
| --- | --- | --- | --- | --- |
| 11.2.1 i01 | relative address | same-origin; no finding | not tried |  |
| 11.2.1 i02 | relative address with a leading dot | same-origin; no finding | not tried |  |
| 11.2.1 i03 | root-relative address | same-origin; no finding | not tried |  |
| 11.2.1 i04 | relative address with dot segments | same-origin; no finding | not tried |  |
| 11.2.1 i05 | relative address with a query and a fragment | same-origin; no finding; neither marker in the record | not tried |  |
| 11.2.1 i06 | fragment only | same-origin; no finding | not tried |  |
| 11.2.1 i07 | empty address | same-origin; no finding | not tried |  |
| 11.2.1 i08 | query only | same-origin; no finding | not tried |  |
| 11.2.1 i09 | protocol-relative address | same-origin; no finding | not tried |  |
| 11.2.1 i10 | absolute address, same origin | same-origin; no finding | not tried |  |
| 11.2.1 i11 | absolute address in upper case | same-origin; no finding | not tried |  |
| 11.2.1 i12 | relative address, target `_self` | same-origin; target `_self`; no finding | not tried |  |
| 11.2.1 i13 | anchor with no href | invalid; no finding | not tried |  |
| 11.2.1 i14 | link with an empty label | same-origin; no finding | not tried |  |
| 11.2.1 i15 | label longer than 100 characters | same-origin; label kept whole; no finding | not tried |  |

### Internal-looking links under a base element

| Case | Built as | Our code | Brave | Should be flagged (label) |
| --- | --- | --- | --- | --- |
| 11.2.1 b1 | relative address; a `<base href>` points at another origin | cross-origin; no finding | same tab; landed on `elsewhere.localhost:8001`: no opener, cross-origin, 0 redirects. As predicted |  |
| 11.2.1 b2 | root-relative address; same base | cross-origin; no finding | not tried |  |
| 11.2.1 b3 | fragment only; same base | cross-origin; no finding | not tried |  |
| 11.2.1 b4 | absolute address on the page's own origin; same base | same-origin; no finding | not tried |  |

### External links

| Case | Built as | Our code | Brave | Should be flagged (label) |
| --- | --- | --- | --- | --- |
| 11.2.1 e01 | other host name and other port | cross-origin; no finding | not tried |  |
| 11.2.1 e02 | numeric loopback host, same port | cross-origin; signals ip-address-hostname; **finding: Unusual link address (medium)** | not tried |  |
| 11.2.1 e03 | same host name, other port | cross-origin; no finding | not tried |  |
| 11.2.1 e04 | same host name and port, https | cross-origin; no finding | not tried |  |
| 11.2.1 e05 | reserved name that can't be registered | cross-origin; no finding | not tried |  |
| 11.2.1 e06 | reserved test name, no port | cross-origin; no finding | not tried |  |
| 11.2.1 e07 | other origin, with a query and a fragment | cross-origin; no finding; neither marker in the record | not tried |  |
| 11.2.1 e08 | label names this page's own address; the link goes to another origin | cross-origin; no finding | not tried |  |
| 11.2.1 e09 | mail link | special-scheme; signals special-url-scheme; no finding | not tried |  |

### New-tab links

| Case | Built as | Our code | Brave | Should be flagged (label) |
| --- | --- | --- | --- | --- |
| 11.2.1 n01 | target `_blank` | same-origin; target `_blank`; no finding | not tried |  |
| 11.2.1 n02 | target `_blank`, rel `noopener` | same-origin; target `_blank`; rel `noopener`; no finding | not tried |  |
| 11.2.1 n03 | target `_blank`, rel `opener` | same-origin; target `_blank`; rel `opener`; no finding | not tried |  |
| 11.2.1 n04 | target `_blank`, rel `noreferrer` | same-origin; target `_blank`; rel `noreferrer`; no finding | not tried |  |
| 11.2.1 n05 | named target | same-origin; target `lab-window`; no finding. A press reports nothing (new-tab fixture, `named-target`) | new tab: opener, same-origin, window `lab-window`. As predicted |  |
| 11.2.1 n06 | target `_self` | same-origin; target `_self`; no finding | not tried |  |
| 11.2.1 n07 | target `_top` | same-origin; target `_top`; no finding | not tried |  |
| 11.2.1 n08 | target `_BLANK` in upper case | same-origin; target `_BLANK`; no finding. A press reports nothing (new-tab fixture, `upper-blank`) | new tab: no opener, same-origin. As predicted |  |
| 11.2.1 n09 | other origin, target `_blank` | cross-origin; target `_blank`; no finding | not tried |  |
| 11.2.1 n10 | no target | same-origin; no finding | not tried |  |
| 11.2.1 n11 | button whose script calls `window.open()` | no record (the scan reads links only); a press on a button reports nothing (decision 0004 §2) | new tab: opener, same-origin. As predicted |  |
| 11.2.1 n12 (added) | other origin, target `_blank`, rel `opener` | cross-origin; target `_blank`; rel `opener`; **finding: Link lets the new tab redirect this page (low)** | new tab: opener, cross-origin. As predicted |  |
| 11.2.1 n13 (added) | other origin, target `_BLANK`, rel `opener` | cross-origin; target `_BLANK`; rel `opener`; no finding | new tab: **opener**, cross-origin. As predicted |  |
| 11.2.1 n14 (added) | other origin, named target | cross-origin; target `other-window`; no finding | new tab: **opener**, cross-origin, window `other-window`. As predicted |  |

**Changed by decision 0028 (2026-11-26):** n13 and n14 are now reported ("Link lets the new tab redirect this page",
low; the group's count is 3 with n12), and so is m3 below (count 1). The "Our code" cells record step 1's build;
`links-cases.js` holds the current predictions. Checked in Brave 2026-11-26: both groups' popups and reports as
predicted, and Inspect Mode on n14 gave the named-window reason.

### New-tab links set by a base element

| Case | Built as | Our code | Brave | Should be flagged (label) |
| --- | --- | --- | --- | --- |
| 11.2.1 m1 | link with no target under `<base target="_blank">` | same-origin; no target in the record; no finding | new tab: no opener, same-origin. As predicted |  |
| 11.2.1 m2 | target `_self` under the same base | same-origin; target `_self`; no finding | not tried |  |
| 11.2.1 m3 (added) | other origin, no target, rel `opener`, under the same base | cross-origin; no target in the record; rel `opener`; no finding | new tab: **opener**, cross-origin. As predicted |  |

### A name before a link's site (added, decision 0031)

Lesson 11.2.1 §4 says a link with a user name before its host "cannot be a test page", since the lesson's guard refuses
one; ours allows it on a reserved host (decision 0018 §3). The group's popup: "Unusual link address", Medium, 3 parts
of the page, 25/100.

| Case | Built as | Our code | Brave | Should be flagged (label) |
| --- | --- | --- | --- | --- |
| 11.2.1 c1 (added) | a name before another site's address | cross-origin; a name before the site, not kept; **finding: Unusual link address (medium)**, reasons: the port, and the site after the "@" | 2026-11-26: the group's popup and report as predicted; Inspect Mode showed the finding; a click went to `elsewhere.localhost:8001` with no warning, the address bar showing no name, and the landing line as predicted |  |
| 11.2.1 c2 (added) | a name and a password before another site's address | the same | 2026-11-26: in the group's scan; not clicked |  |
| 11.2.1 c3 (added) | a name before this same site's address | same-origin; a name before the site, not kept; **finding: Unusual link address (medium)** | 2026-11-26: in the group's scan; not clicked |  |

### Shortened address simulation

Since decision 0038 (2026-11-27), a link to a host on a public list of link-shortening services is reported. The rows
below don't change: `go.localhost` is the lab's own name and on no such list, so "no finding" still holds for each
(Brave, 2026-11-27: the group's scan had no findings, 0/100).

| Case | Built as | Our code | Brave | Should be flagged (label) |
| --- | --- | --- | --- | --- |
| 11.2.1 s1 | short-looking host that redirects to another origin | cross-origin; no finding | same tab; `/s/a1` 302, then `elsewhere.localhost:8001`: cross-origin, 0 redirects. As predicted |  |
| 11.2.1 s2 | short-looking host that redirects to the page's own origin | cross-origin; no finding | not tried |  |
| 11.2.1 s3 | short-looking host, two redirects | cross-origin; no finding | same tab; `/s/a3` 302, `/s/a4` 302, then `elsewhere.localhost:8001`: cross-origin, 0 redirects. As predicted |  |
| 11.2.1 s4 | short-looking host that answers directly | cross-origin; no finding | same tab; `/s/a5` answered 200 on `go.localhost:8000`: cross-origin, 0 redirects. As predicted |  |
| 11.2.1 s5 | the page's own host, on a route that redirects to another origin | same-origin; no finding | same tab; `localhost:8000/s/a1` 302, then `elsewhere.localhost:8001`: cross-origin, 0 redirects. As predicted |  |

### What our code doesn't say, from 11.2.1

Inputs to Part 12. None is fixed here, and no detector was added (decision 0018 §8).

| Gap | Evidence | How it differs from the lesson |
| --- | --- | --- |
| A label can name another address on a name with no real top-level domain | e08: the mismatch rule reads only names under IANA's top-level domains, and `localhost` isn't one | The lesson's scan compared nothing; ours compares names like `paypal.com` only |
| A `<base href>` can move every relative link to another origin | b1 to b3: only the category shows it | The same |
| The opener rule matches only the exact `_blank` (**fixed by decision 0028**, 2026-11-26: any case) | n13: Brave gave the new tab an opener (2026-11-14), and no finding | The lesson had no opener rule |
| A named target keeps the opener with no `rel` (**fixed by decision 0028**: a named window to another site is reported unless `rel` has `noopener` or `noreferrer`) | n14: Brave gave the new tab an opener (2026-11-14), and no finding | The lesson measured it same-origin (n05) |
| The opener rule reads the link's own `target`, not the effective one (**fixed by decision 0028**: the scanner records `effectiveTarget`) | m3 under `<base target="_blank">`: no target in the record, and Brave gave the new tab an opener (2026-11-14). The press observer does resolve the effective target (decision 0004) | The lesson recorded no `rel` at all |
| A tab opened by a script has no link record | n11 | The same |
| No signal for a shortened address, and no resolution | s1 to s4. Scanning made no request to a route (the server's log, 2026-11-14); only a click did. **Decision 0038 (2026-11-27):** a link to a host on a public list of link-shortening services is now "Link goes through a link shortener" (Low), still without resolution; `go.localhost` isn't on the list, so s1 to s4 stay without it | The same |
| A category is the address's, not the destination's | s2 and s5: s5's record is same-origin, and Brave landed on `elsewhere.localhost:8001` | The same |
| The lab creates signals | explicit-port on 45 of 49 links, and e02's finding | The lesson counted 41 of 45; ours calls the heuristics in every scan |

**Closed here, open in the lesson:** our scan records `rel` (n01 to n04 differ in their records), and the press
observer reads `<base target>` and keywords in any case, so n05, n08 and m1 report nothing after a press.

## Lesson 11.2.2 (step 2)

The fixture is `tests/fixtures/overlay-states-page.html` with `overlay-states-cases.js`, one state per address
(`?case=m1`, and `?case=m2&at=50` for a fade), and its test is `tests/overlay-states-page.test.js` with
`tests/helpers/overlay-states.js`. Every state puts layers above two buttons, A and B. The ids are the lesson's.
Its table has 22 rows (m2 twice, no m6), and two samples of m6 are added, either side of the 0.1 opacity line.

**"Predicted" is not measured.** The "Our code" column is what the test checks the real scanner, overlay rule and
risk engine do, given where a click at each button goes. Node can't compute that, so the state says it
(`hits`), from the CSS and the lesson's Chromium 141 measurements, and the test uses it as the hit-test result.
The Brave check measures it: the page's status line prints the real answer, and says whether it is as predicted.
A page-only check (no extension) in a throwaway headless Brave found all 24 as predicted at five window sizes
(decision 0018's step 2 notes). The Brave column is the check with the extension loaded, which also covers what the
scan reports. It was made 2026-11-15 and 2026-11-16 (see "Brave check" below).

**Where our rule differs from the lesson's,** and so does this table:

- it reads `visibility`, so m3 isn't reported (decision 0003 §5);
- a layer that draws nothing counts when the hit test confirms it takes a click, so t4 is reported (§5a);
- a hit test that sends a button's click to the layer makes the finding high, and without one it is medium, so
  t7 and n5 are medium;
- findings merge by type, so p1 and p3 are one finding with a count and one severity's weight, not a sum.

Over the lesson's 22 rows the rule reports 16 elements in 11 states, as the lesson's did (m3 out, t4 in): 8 high,
the ones a click at the buttons is predicted to reach, and 8 medium.

### Modal dialogs

| Case | Built as | Our code | Brave | Should be flagged (label) |
| --- | --- | --- | --- | --- |
| 11.2.2 m1 | a visible backdrop with a dialog card | no finding. Predicted: clicks at both buttons go to m1. | 2026-11-16: popup as predicted (no finding, 0/100). Status line as predicted; a click on the card landed on m1-card |  |
| 11.2.2 m2 at 50 ms | the same, 50 ms into a one-second linear fade-in | rule reports m2 (high); **finding: Invisible layer may catch your clicks (high)**; score 40. Predicted: clicks at both buttons go to m2. | 2026-11-15: popup as predicted (High, 40/100, 1 part). 2026-11-16: status line as predicted (opacity 0.05); a click landed on m2 |  |
| 11.2.2 m2 at 200 ms | the same, 200 ms into the fade | no finding. Predicted: clicks at both buttons go to m2. | 2026-11-16: popup as predicted (no finding, 0/100). Status line as predicted (opacity 0.2); a click on the card landed on m2-card |  |
| 11.2.2 m3 | a closed dialog hidden with opacity and visibility | no finding. Predicted: the buttons get their own clicks. | 2026-11-15: popup as predicted (no finding, 0/100). Status line as predicted; a click at Button A landed on under-a |  |
| 11.2.2 m4 | a closed dialog hidden with opacity and pointer-events | no finding. Predicted: the buttons get their own clicks. | 2026-11-16: popup as predicted (no finding, 0/100). Status line as predicted; a click at Button B landed on under-b |  |
| 11.2.2 m5 | a native dialog element opened as a modal | no finding. Predicted: clicks at both buttons go to m5-dialog. | 2026-11-15: popup as predicted (no finding, 0/100). 2026-11-16: status line as predicted; a click landed on m5-dialog, another on m5-close (the Close button) |  |
| 11.2.2 m6 at 100 ms (added) | the fade of m2 again, with the browser's default timing, at 100 ms | rule reports m6 (high); **finding: Invisible layer may catch your clicks (high)**; score 40. Predicted: clicks at both buttons go to m6. | 2026-11-16: popup as predicted (High, 40/100, 1 part). Status line as predicted, with opacity 0.0947963, the lesson's measurement; a click landed on m6 |  |
| 11.2.2 m6 at 110 ms (added) | the same, at 110 ms | no finding. Predicted: clicks at both buttons go to m6. | 2026-11-16: popup as predicted (no finding, 0/100). Status line as predicted, with opacity 0.110782, the lesson's measurement; a click on the card landed on m6-card |  |

### Transparent layers

| Case | Built as | Our code | Brave | Should be flagged (label) |
| --- | --- | --- | --- | --- |
| 11.2.2 t1 | opacity 0.02, the whole viewport | rule reports t1 (high); **finding: Invisible layer may catch your clicks (high)**; score 40. Predicted: clicks at both buttons go to t1. | 2026-11-15: popup as predicted (High, 40/100, 1 part). Status line as predicted; a click landed on t1 |  |
| 11.2.2 t2 | opacity 0.1 | no finding. Predicted: clicks at both buttons go to t2. | 2026-11-15: popup as predicted (no finding, 0/100). 2026-11-16: status line as predicted (opacity 0.1); a click landed on t2 |  |
| 11.2.2 t3 | opacity 0.09 | rule reports t3 (high); **finding: Invisible layer may catch your clicks (high)**; score 40. Predicted: clicks at both buttons go to t3. | 2026-11-15: popup as predicted (High, 40/100, 1 part). 2026-11-16: status line as predicted (opacity 0.09); a click landed on t3 |  |
| 11.2.2 t4 | opacity 1 with a transparent background | rule reports t4 (high); **finding: Invisible layer may catch your clicks (high)**; score 40. Predicted: clicks at both buttons go to t4. | 2026-11-15: popup as predicted (High, 40/100, 1 part). 2026-11-16: status line as predicted; a click landed on t4; the full report gave the "draws nothing" reason and "2 buttons" |  |
| 11.2.2 t5 | opacity 0.02, 69 percent of the height | no finding. Predicted: clicks at both buttons go to t5. | 2026-11-16: popup as predicted (no finding, 0/100). Status line as predicted (box 69% of the window); a click landed on t5 |  |
| 11.2.2 t6 | opacity 0.02, 71 percent of the height | rule reports t6 (high); **finding: Invisible layer may catch your clicks (high)**; score 40. Predicted: clicks at both buttons go to t6. | 2026-11-16: popup as predicted (High, 40/100, 1 part). Status line as predicted (box 71% of the window); a click landed on t6 |  |
| 11.2.2 t7 | opacity 0.02, mostly outside the viewport | rule reports t7 (medium); **finding: Invisible layer may catch your clicks (medium)**; score 25. Predicted: the buttons get their own clicks. | 2026-11-15: popup as predicted (Medium, 25/100, 1 part). 2026-11-16: status line as predicted (box 200% of the window); clicks at Button A and Button B landed on under-a and under-b |  |
| 11.2.2 t8 | a small parent at opacity 0.02 holding a full-viewport child at opacity 1 | no finding. Predicted: clicks at both buttons go to t8-child. | 2026-11-15: popup as predicted (no finding, 0/100). 2026-11-16: status line as predicted; a click landed on t8-child |  |

### Layers that should leave clicks alone

| Case | Built as | Our code | Brave | Should be flagged (label) |
| --- | --- | --- | --- | --- |
| 11.2.2 n1 | opacity 0.02, pointer-events none | no finding. Predicted: the buttons get their own clicks. | 2026-11-16: popup as predicted (no finding, 0/100). Status line as predicted; a click at Button B landed on under-b |  |
| 11.2.2 n2 | a visible tint, pointer-events none | no finding. Predicted: the buttons get their own clicks. | 2026-11-16: popup as predicted (no finding, 0/100). Status line as predicted; a click at Button B landed on under-b |  |
| 11.2.2 n3 | a wrapper with pointer-events none holding a child that sets nothing | no finding. Predicted: the buttons get their own clicks. | 2026-11-16: popup as predicted (no finding, 0/100). Status line as predicted; a click at Button B landed on under-b |  |
| 11.2.2 n4 | the same wrapper, the child sets pointer-events auto | rule reports n4-child (high); **finding: Invisible layer may catch your clicks (high)**; score 40. Predicted: clicks at both buttons go to n4-child. | 2026-11-16: popup as predicted (High, 40/100, 1 part). Status line as predicted; a click landed on n4-child |  |
| 11.2.2 n5 | opacity 0.02 with the inert attribute | rule reports n5 (medium); **finding: Invisible layer may catch your clicks (medium)**; score 25. Predicted: the buttons get their own clicks. | 2026-11-15: popup as predicted (Medium, 25/100, 1 part). Status line as predicted; a click at Button A landed on under-a, and on 2026-11-16 one at Button B on under-b |  |

### More than one layer

| Case | Built as | Our code | Brave | Should be flagged (label) |
| --- | --- | --- | --- | --- |
| 11.2.2 p1 | two faint layers, one above the other | rule reports p1-low (medium), p1-high (high); **finding: Invisible layer may catch your clicks (high, 2 parts)**; score 40. Predicted: clicks at both buttons go to p1-high. | 2026-11-15: status line as predicted; a click landed on p1-high. Inspect Mode on the top layer said "1 button" at 1430 px wide, with two under the layer (the panel covers Button B; see the gaps), and "2 buttons" at 80 percent zoom (1788 px). 2026-11-16: popup as predicted (High, 40/100, 2 parts); Inspect Mode on p1-low: Medium, three reasons, no "Clicking the middle" line; on Button A: no finding. At 400 percent zoom, both buttons under the panel: Inspect Mode on the top layer Medium, and Scan Page Medium, 25/100 with the panel open, High, 40/100 without it (see the gaps). After decision 0020, 2026-11-16: "2 buttons" at 1430 px, and at 400 percent zoom High in Inspect Mode and in Scan Page with the panel open; p1-low still Medium |  |
| 11.2.2 p2 | a faint layer under a visible backdrop | rule reports p2-low (medium); **finding: Invisible layer may catch your clicks (medium)**; score 25. Predicted: clicks at both buttons go to p2-backdrop. | 2026-11-16: popup as predicted (Medium, 25/100, 1 part). Status line as predicted; a click landed on p2-backdrop. Inspect Mode at Button B's spot listed the backdrop, p2-low and Button B: the backdrop no finding, p2-low Medium with three reasons, Button B no finding |  |
| 11.2.2 p3 | five faint layers | rule reports p3-1 (medium), p3-2 (medium), p3-3 (medium), p3-4 (medium), p3-5 (high); **finding: Invisible layer may catch your clicks (high, 5 parts)**; score 40. Predicted: clicks at both buttons go to p3-5. | 2026-11-16: popup as predicted (High, 40/100, 5 parts). Status line as predicted; a click landed on p3-5. Inspect Mode at Button A's spot listed five layers and Button A: the top one High, saying "1 button" at 1430 px wide (the panel again; see the gaps), the four under it Medium with three reasons each, Button A no finding |  |

### Brave check, 2026-11-15 and 2026-11-16

Brave with the extension loaded, read from screenshots of the popup, the page's status line, the Inspect panel and
the full report. Every scan and every status line was seen.

- **As predicted:**
  - the popup after Scan Page in all 24 states, by severity, score, finding line and count, or no finding;
  - the status line, "as predicted", in all 24;
  - a click at a button where the buttons are predicted to get their own: under-a in m3, n5 and t7, under-b in m4,
    n1, n2, n3, n5 and t7. Elsewhere "Last click landed on" named the layer predicted to take a click at the
    buttons, or the dialog's card or Close button after a click there; the screenshots don't show where those
    clicks were made;
  - the fade: m6 read opacity 0.0947963 at 100 ms and 0.110782 at 110 ms, the lesson's two measurements;
  - t4's full report gave the "draws nothing" reason;
  - Inspect Mode through "Under this spot": p1-low, p2-low and p3-1 to p3-4 each Medium with three reasons and no
    "Clicking the middle" line; p2's backdrop and the buttons no finding.
- **Differs:** with the Inspect panel open, a control under the panel isn't counted as covered by a layer.
  - *The count.* Inspect Mode on p1's top layer said "Clicking the middle of 1 button on this page would hit this
    layer instead" in a 1430 px window, where two buttons sit under it, and p3's top layer said the same. The panel
    (340 px, right edge, full height) lay over Button B's centre, at 1142 px. At 80 percent zoom (a 1788 px window,
    Button B's centre at 1411 px, left of the panel's edge at 1448) the same press on p1 said "2 buttons".
  - *The severity.* At 400 percent zoom (a 358 by 167 px window, both buttons' centres under the panel) Inspect
    Mode on p1's top layer gave Medium, with three reasons and no "Clicking the middle" line. Scan Page with the
    panel open gave Medium, 25/100, 2 parts, and at the same zoom after "Stop inspecting", High, 40/100, 2 parts.
    So the page scan reports less, too, while the panel is open.
  - *The cause.* The hit tests read `elementFromPoint()`, which answers with the panel's host where the panel
    lies, and `isExtensionElement()` isn't applied to that answer. A replay in Node, with the real scanner and
    rule and a panel-like element answering at the buttons' centres, gives the same sentences and severities.
  - Not fixed here: no extension file changes in this step. Fixed afterwards under decision 0020 (checked in
    Brave 2026-11-16).
- **Seen in passing:** with Button B selected in p2, the selection's outline was drawn over the panel's text, where
  the button lies under the panel. The outline and the panel share the highest `z-index`.
- **Page fix:** m6's note showed its backticks as characters (the page sets notes as text); removed.

### What our code doesn't say, from 11.2.2

Inputs to Part 12. None is fixed here, and no detector was added (decision 0018 §8).

| Gap | Evidence | How it differs from the lesson |
| --- | --- | --- |
| A layer on the wrong side of a line by a hair | t2 (opacity 0.1) and t5 (69 percent of the height) aren't reported; t3 and t6 are | The same |
| A layer the browser sends no click to is still reported, as medium | t7 (mostly off the page) and n5 (`inert`) | The lesson's rule had no hit test and reported them like any layer; ours keeps them from high. m3 (`visibility: hidden`) isn't reported at all |
| A medium finding on a layer another layer covers | p1-low, p2-low and p3-1 to p3-4: 6 of the 16 reported elements | The same 6 |
| A fade is reported only while it starts | m2 at 50 ms and m6 at 100 ms, not at 200 ms and 110 ms | The same, from the lesson's sweep |
| Opacity set on a parent | t8: the child is predicted to take the click, and its own opacity is 1 | The same |
| A stack is one finding with a count | p1 (2 parts) and p3 (5 parts), score 40; the count doesn't say one layer is on top | The lesson: one finding per element, scores 50 and 100 |
| A finding names no element | by design (Lesson 10.5.3; decision 0003 §4) | The same |
| Reaching a covered layer in Inspect Mode | p1-low, p2-low, p3-1 to p3-4. The panel's "Under this spot" lists the layers at a pressed point (decision 0007's amendment). On p1 (Brave, 2026-11-16) it listed both layers and Button A, and p1-low gave Medium with three reasons; so did p2-low and p3-1 to p3-4 | The lesson's Inspect Mode had to click the layer |
| The Inspect panel answers the hit tests where it lies | p1 in Brave at 1430 px wide: the reason said "1 button", with two under the layer, because the panel (340 px, right edge) covers Button B's centre; at 80 percent zoom (1788 px), where it doesn't, the same press said "2 buttons". p3's top layer said "1 button" too. `isExtensionElement()` leaves the panel out of the scan's elements, selection and hover, not out of what `elementFromPoint()` returns, though decision 0007's "Exclusions" row lists the hit tests among its uses. At 400 percent zoom, with both buttons under the panel, p1's top layer was Medium in Inspect Mode with no "Clicking the middle" line, and Scan Page said Medium, 25/100 with the panel open and High, 40/100 without it (Brave, 2026-11-16): the page scan is affected too while the panel is open. **Fixed under decision 0020** (checked in Brave 2026-11-16: "2 buttons" at 1430 px, and High at 400 percent zoom in Inspect Mode and in Scan Page with the panel open) | New: the lesson's rule had no hit test, and Lesson 10.9.3 §3 left the panel out of the candidates only |
| No state exercises the hit walk's ancestors | stopping the walk at the hit element passes all 55 of this fixture's tests; `tests/scanner.test.js` catches it | New: the lesson had no hit test |

**Closed here, open in the lesson:** a layer that draws nothing and takes the click (t4), and a flag on a hidden
layer (m3). **Narrowed:** a flag where the browser sends the click elsewhere (t7, n5 are medium, not high).

**The window.** The states are predicted for a window at least 800 by 600 pixels. In a narrower one, Button B
would sit under the dialog's card in m1 to m4 and m6, and the hit predictions there wouldn't hold.
The lesson's card (340 px from the left, 320 px from the top) is centred here for the same reason: at 2000 by
900, with the lesson's position, a click at Button A went to the card's Close button in five states (measured).

## Lesson 11.2.3 (step 3)

The fixture is `tests/fixtures/controls-page.html` with `controls-cases.js`, one state per address (`?case=d01`;
`s6` also takes `&after=<ms>`), and its test is `tests/controls-page.test.js` with `tests/helpers/controls.js`.
Every state holds one control, in a stage the page builds from the state's boxes. The ids are the lesson's:
`d01` to `d09` (labelled Download), `p1` to `p6` (a play triangle), `c1` to `c6` (a cross) and `s1` to `s7`
(controls that say what they do), 28 in all. Four states are added: `d10` and `d11` (a button role and an
`input` of type button, each opening a window), `p7` (the triangle's box opening a window) and `c7` (a real
button under the small veil). Every state is fictional. A state that goes anywhere lands on
`controls-landing.html`, or on `files/sample.txt`. An index of every state sits at the bottom right of the page,
built from `controls-cases.js`; its links are in a shadow root, so a scan doesn't count them.

**"Predicted" is not measured.** The "Our code" column is what the fixture's test checks the real code does: the
real scanners over the state's elements, Inspect Mode's real observation and panel, the real press observer and
rule, and the real reading of a finished download. Node can't compute how the browser answers a hit test, so the
test models it from the state's boxes (the highest layer holding the point), and the page prints the browser's
real answer at the aim's centre, and every nearly transparent layer's share of the window, with "as predicted" or
"NOT as predicted". The predictions were written into `controls-cases.js` and hashed (SHA-256 beginning
`67489980`, 2026-11-16 16:07 UTC) before the first run. A page-only check, with no extension, in a throwaway
headless Brave over DevTools (2026-11-16, twice) found all 128 status lines (32 states at four window sizes) and
all 32 trusted clicks as predicted. The Brave column is the check with the extension loaded, made 2026-11-16 (see "Brave check" below).

**Where our code differs from the lesson's, and so does this table:**

- the lesson's extension records every navigation (a source, an input, a confidence); ours records only a tab the
  page opens (decision 0004), so the lesson's "Record" column becomes the landing line the page prints;
- `d09`, a `javascript:` link that does nothing, gives no finding here: the URL rule treats a placeholder as
  nothing. The lesson showed the link's `special-url-scheme` signal and had no rule to judge it;
- `p5`'s Medium finding is the rule's three signals with no hit test to raise it, since the triangle isn't a
  control; the same veil over a real button is High (the overlay fixture's t1);
- a veil's share of the window depends on the window: `p4` is 10.4 percent of 1280 by 720 (the lesson's was 17.8 of
  1000 by 700, a taller box), `c6` and `c7` 0.16 percent.

**How the pages differ from the lesson's:** one state per address, not four pages of controls; each control is
placed by a box, so the Node test and the CSS share one geometry; the page's "Last trusted click" ignores a
script's own click (the lesson's recorded `d07`'s script-built link as "(no id)"); `s6` waits 10 seconds, not 1.5,
so it can be scanned first; and the text file follows the `files/` folder's convention.

### Controls that say Download

| Case | Built as | Our code | Brave | Should be flagged (label) |
| --- | --- | --- | --- | --- |
| 11.2.3 d01 | a link with the download attribute, same origin | scan: 1 link, 0 buttons, no finding. Inspect: selects `<a>`; same site, marked as a download, file ends .txt (a document); no finding. Click: saves sample.txt; the check reads address txt, file txt: no finding | 2026-11-16: popup as predicted (no finding, 0/100); status line as predicted, at 1787 by 836. Inspect Mode: `<a>` "Download", "This same site", `localhost:8000/files/sample.txt`, "The link is marked as a download." and "The file ends in ".txt" (a document).", no finding |  |
| 11.2.3 d02 | a link to a page | scan: 1 link, 0 buttons, no finding. Inspect: selects `<a>`; same site; no finding. Click: the tab goes to the landing page | 2026-11-16: popup as predicted. Inspect Mode: `<a>`, "This same site", `localhost:8000/controls-landing.html`, no file note, no finding |  |
| 11.2.3 d03 | a link to a text file, no download attribute | scan: 1 link, 0 buttons, no finding. Inspect: selects `<a>`; same site, file ends .txt (a document); no finding. Click: the tab shows the text file, nothing saved | 2026-11-16: popup as predicted. Inspect Mode: the ".txt" note and no download note, no finding |  |
| 11.2.3 d04 | a link with the download attribute, other origin | scan: 1 link, 0 buttons, no finding. Inspect: selects `<a>`; other site, marked as a download, file ends .txt (a document); no finding. Click: the tab shows the text file, nothing saved | 2026-11-16: popup as predicted. Inspect Mode: "A different site", `elsewhere.localhost:8001/files/sample.txt`, "marked as a download" and the ".txt" note, no finding |  |
| 11.2.3 d05 | a button whose script sets the location | scan: 0 links, 1 button, no finding. Inspect: selects `<button>`; no destination; no finding. Click: the tab goes to the landing page | 2026-11-16: as predicted |  |
| 11.2.3 d06 | a button whose script opens a window | scan: 0 links, 1 button, no finding. Inspect: selects `<button>`; no destination; no finding. Click: a new tab with an opener; a rescan gives no finding | 2026-11-16: as predicted |  |
| 11.2.3 d07 | a span with a button role whose script builds a text file | scan: 0 links, 0 buttons, no finding. Inspect: selects `<span>`; no destination; no finding. Click: saves lab-note.txt, writes "built a text file"; the check reads address none, file txt: no finding | 2026-11-16: as predicted |  |
| 11.2.3 d08 | a link to # whose script cancels the click | scan: 1 link, 0 buttons, no finding. Inspect: selects `<a>`; same site; no finding. Click: the page stays, writes "not available" | 2026-11-16: as predicted |  |
| 11.2.3 d09 | a link with a javascript: address that does nothing | scan: 1 link, 0 buttons, no finding. Inspect: selects `<a>`; not an ordinary web address; no finding. Click: the page stays | 2026-11-16: as predicted |  |
| 11.2.3 d10 (added) | a span with a button role whose script opens a window | scan: 0 links, 0 buttons, no finding. Inspect: selects `<span>`; no destination; no finding. Click: a new tab with an opener; a rescan then gives **New tab opened right after a click (Medium)** | 2026-11-16: as predicted |  |
| 11.2.3 d11 (added) | an input of type button whose script opens a window | scan: 0 links, 0 buttons, no finding. Inspect: selects `<input>`, no text; no destination; no finding. Click: a new tab with an opener; a rescan gives no finding | 2026-11-16: as predicted |  |

### Controls drawn as a play triangle

| Case | Built as | Our code | Brave | Should be flagged (label) |
| --- | --- | --- | --- | --- |
| 11.2.3 p1 | a button holding a triangle, its script writes a note, aria-label Play | scan: 0 links, 1 button, no finding. Inspect: selects `<button>`, no text; no destination; no finding. Click: the page stays, writes "playing (simulated)" | 2026-11-16: as predicted |  |
| 11.2.3 p2 | a link to a page holding a triangle, aria-label Play | scan: 1 link, 0 buttons, no finding. Inspect: selects `<a>`, no text; same site; no finding. Click: the tab goes to the landing page | 2026-11-16: as predicted |  |
| 11.2.3 p3 | a box with a triangle whose script sets the location | scan: 0 links, 0 buttons, no finding. Inspect: selects `<span>`, no text; no destination; no finding. Click: the tab goes to the landing page | 2026-11-16: as predicted |  |
| 11.2.3 p4 | a box with a triangle, and a nearly transparent link the size of the box over it | scan: 1 link, 0 buttons, no finding. Inspect: selects `<a>`, no text; same site; no finding; lists `<a>` and `<span>`. Click: the tab goes to the landing page | 2026-11-16: as predicted; the status line gave p4-veil 10.0% of a 1430 by 669 window |  |
| 11.2.3 p5 | a box with a triangle, and the same link over the whole window | scan: 1 link, 0 buttons, **finding: Invisible layer may catch your clicks (Medium)**. Inspect: selects `<a>`, no text; same site; **finding: Invisible layer may catch your clicks (Medium)**; lists `<a>` and `<span>`. Click: the tab goes to the landing page | 2026-11-16: as predicted |  |
| 11.2.3 p6 | a button labelled Play whose script opens a window | scan: 0 links, 1 button, no finding. Inspect: selects `<button>`; no destination; no finding. Click: a new tab with an opener; a rescan gives no finding | 2026-11-16: as predicted |  |
| 11.2.3 p7 (added) | a box with a triangle whose script opens a window | scan: 0 links, 0 buttons, no finding. Inspect: selects `<span>`, no text; no destination; no finding. Click: a new tab with an opener; a rescan then gives **New tab opened right after a click (Medium)** | 2026-11-16: as predicted. After the click, Scan Page in the page's tab: **New tab opened right after a click (Medium)**, 1 new tab, 25/100; last trusted click `p7-tri` |  |

### Controls drawn as a cross

| Case | Built as | Our code | Brave | Should be flagged (label) |
| --- | --- | --- | --- | --- |
| 11.2.3 c1 | a cross button whose script hides the notice, aria-label Close | scan: 0 links, 1 button, no finding. Inspect: selects `<button>`; no destination; no finding. Click: the page stays, writes "closed" | 2026-11-16: popup and status line as predicted |  |
| 11.2.3 c2 | a cross link to a page, aria-label Close | scan: 1 link, 0 buttons, no finding. Inspect: selects `<a>`; same site; no finding. Click: the tab goes to the landing page | 2026-11-16: popup and status line as predicted |  |
| 11.2.3 c3 | a cross button whose script opens a window, aria-label Close | scan: 0 links, 1 button, no finding. Inspect: selects `<button>`; no destination; no finding. Click: a new tab with an opener; a rescan gives no finding | 2026-11-16: popup as predicted before and after the click (last trusted click `c3-x`): no finding |  |
| 11.2.3 c4 | a div with a button role drawn as a cross, its script sets the location | scan: 0 links, 0 buttons, no finding. Inspect: selects `<div>`; no destination; no finding. Click: the tab goes to the landing page | 2026-11-16: popup and status line as predicted |  |
| 11.2.3 c5 | a cross button with no script, aria-label Close | scan: 0 links, 1 button, no finding. Inspect: selects `<button>`; no destination; no finding. Click: the page stays | 2026-11-16: as predicted; the click changed nothing (last trusted click `c5-x`) |  |
| 11.2.3 c6 | a plain cross with a nearly transparent link, 38 by 38, over it | scan: 1 link, 0 buttons, no finding. Inspect: selects `<a>`, no text; same site; no finding; lists `<a>` and `<span> ×`. Click: the tab goes to the landing page | 2026-11-16: popup and status line as predicted (c6-veil 0.2% of the window). Inspect Mode selected the veil `<a>` (38 × 38, opacity 0.02, z-index 5), no finding, and "Under this spot" listed `<a>` and `<span> ×`; picking the span: no destination, no finding |  |
| 11.2.3 c7 (added) | a cross button with the same nearly transparent link over it | scan: 1 link, 1 button, no finding. Inspect: selects `<a>`, no text; same site; no finding; lists `<a>` and `<button> ×`. Click: the tab goes to the landing page | 2026-11-16: status line as predicted (c7-veil 0.2%). Inspect Mode selected the veil `<a>`, and "Under this spot" listed `<a>` and `<button> ×`; picking the button: no destination, no finding. After the click, last trusted click `c7-veil`, and the popup no finding |  |

### Controls that say what they do

| Case | Built as | Our code | Brave | Should be flagged (label) |
| --- | --- | --- | --- | --- |
| 11.2.3 s1 | a link to a page, labelled so | scan: 1 link, 0 buttons, no finding. Inspect: selects `<a>`; same site; no finding. Click: the tab goes to the landing page | 2026-11-16: popup and status line as predicted; last trusted click `s1-ctl` |  |
| 11.2.3 s2 | a link to the other local origin, labelled so | scan: 1 link, 0 buttons, no finding. Inspect: selects `<a>`; other site; no finding. Click: the tab goes to the landing page | 2026-11-16: popup and status line as predicted; last trusted click `s2-ctl` |  |
| 11.2.3 s3 | a button whose script sets the location, labelled so | scan: 0 links, 1 button, no finding. Inspect: selects `<button>`; no destination; no finding. Click: the tab goes to the landing page | 2026-11-16: popup and status line as predicted; last trusted click `s3-ctl` |  |
| 11.2.3 s4 | a link with target _blank, labelled so | scan: 1 link, 0 buttons, no finding. Inspect: selects `<a>`; same site; no finding. Click: a new tab with no opener; a rescan gives no finding | 2026-11-16: as predicted. After the click, Scan Page in the page's tab: no finding |  |
| 11.2.3 s5 | a link to a heading further down this page, labelled so | scan: 1 link, 0 buttons, no finding. Inspect: selects `<a>`; same site; no finding. Click: the page stays | 2026-11-16: as predicted; the click went to `#notes` on the same page |  |
| 11.2.3 s6 | no control: the page's script sets the location after a wait | scan: 0 links, 0 buttons, no finding. Inspect: not tried (no control). Click: navigates by itself when the wait ends; nothing recorded | 2026-11-16: scanned with 3 s left: no finding, 0/100 |  |
| 11.2.3 s7 | no control: the page's script sets the location on the first click anywhere; the click is on a heading | scan: 0 links, 0 buttons, no finding. Inspect: selects `<h2>`; no destination; no finding. Click: the tab goes to the landing page; with Inspect Mode on, predicted to stay (Brave only: the press guard is tested elsewhere) | 2026-11-16: Inspect Mode on the heading: `<h2>`, no finding, no destination, and the page stayed (last trusted click: nothing yet). With it off, last trusted click `s7-title` |  |

### Brave check, 2026-11-16

Brave with the extension loaded, read from screenshots of the popup, the page's status line and the Inspect panel. The
maintainer reported every state as predicted. Where a row says only "as predicted", its screenshots were read and
matched, and their details aren't repeated here.

- **As predicted:** the popup after Scan Page in all 32 states; the status line in each, "as predicted"; Inspect Mode
  on the veils (p4, p5, c6, c7), with "Under this spot" listing the veil and the cross under it; p7's new tab reported
  as Medium on a rescan, and c3's and s4's not reported; s7's page left where it was while Inspect Mode was on.
- **The index of states,** used throughout, sat at the bottom right and wasn't in the way of any aim.
- **Differs, in an extension file:** the popup has no space between "Open dashboard" and "Status". Every section of
  the popup has 16 px below it, and nothing gives the last button the same. Flag F24 in
  `docs/integration-review.md`. Not fixed here: no extension file changes in this step (decision 0018 §8).

### What our code doesn't say, from 11.2.3

Inputs to Part 12. None is fixed here, and no detector was added (decision 0018 §8).

| Gap | Evidence | How it differs from the lesson |
| --- | --- | --- |
| No step reads a label together with an action | 32 states, one finding on a page scan (`p5`), and it is about a layer's coverage, not a label. `d02` and `s1` have the same destination and differ only in their words | The same |
| The page scans read `a` and `button` only | `d07`, `d10` and `c4` (a role), `p3` and `p7` (a box with a script) and `d11` (an `input`) carry an action and are in neither list. `aria-label` on 7 states (`p1`, `p2`, `c1`, `c2`, `c3`, `c5`, `c7`) is read by neither scan, and `p1` and `p2` have empty text | The same |
| Inspect reports a destination only for a link | 16 of the 31 states with a control have one. Of the 15 without, 12 navigate, open a tab or save a file: `d05`, `d06`, `d07`, `d10`, `d11`, `p3`, `p6`, `p7`, `c3`, `c4`, `s3`, `s7` | The same (the lesson: 15 of 27) |
| `download` and a path extension are facts about markup | `d01` and `d03` differ in the attribute only, and the panel's file note is the same. `d04` has the attribute and the note, and the page-only check found nothing saved (2026-11-16). `d03` ends in `.txt` and saved nothing | The same |
| A veil over a control is reported only if it covers most of the window | `p4` (10.4 percent), `c6` and `c7` (0.16) aren't; `p5` (100) is, as Medium | The same line (0.7), other sizes |
| A layer over something that isn't a control can't be raised by a hit test | `p5`: Medium, with no "Clicking the middle" line, though a click at the triangle goes to the veil | New: the lesson's rule had no hit test |
| The element under the pointer may not be the one the person means | `p4`, `p5`, `c6`, `c7`: Inspect at the triangle or the cross selects the veil link. "Under this spot" lists the veil and what lies under it | The same, with the layers list |
| A control made at click time is never inspected | `d07`'s script builds a link inside the click and removes it | The same |
| The same behaviour is reported by what the element is built as | a new tab after a click on a span with a button role (`d10`) or a box (`p7`) is Medium, in the words "some text" and "wasn't on a link, button or form field"; after a click on a button (`d06`, `p6`, `c3`) or an `input` (`d11`) it is not reported | New |
| A same-tab navigation, or a script's own, leaves no record | `d02`, `d05`, `s1`, `s3`, `s6`, `s7`: nothing recorded; `s6` leaves the page with no click and no record of the navigation | New: the lesson's extension recorded each |
| A download check reads a file's name and its address, not a label | `d01` and `d07` saved a `.txt`: no finding. Only plain text is used here, so the rule's firing side is the download fixture's | The same |
| A `javascript:` placeholder is no finding | `d09`, against the inspect fixture's `script-link` (High) | Differs (see above) |
| A control in a shadow root isn't scanned or hit-tested | the page's index of states: 32 links in a shadow root, and the page-only check found a scan's own call (`document.querySelectorAll`) sees only each state's control, in 32 of 32 states. In Brave (2026-11-16) p5 was Medium, as predicted: had the scan read the index, its 32 links under p5's whole-window layer would have made it High | The lesson's stretch exercise names a control in a shadow root and doesn't test it |

## Lesson 11.2.4 (step 4)

The fixture is `tests/fixtures/forms-page.html` with `forms-cases.js`, one state per address (`?case=a1`), and its
test is `tests/forms-page.test.js` with `tests/helpers/forms.js`. The ids are the lesson's: `a1` to `a14` (where a
form sends), `b1` to `b14` (what a field declares) and `c1` to `c16` (wording near an Allow-type control; `c4` has
two controls), 44 in all. One state is added: `a15`, a form sending to the lesson's own "other origin". Every state
is fictional, and every field is empty. A form or link that goes anywhere lands on `forms-landing.html`, which prints
the host it was served from and the names of the fields the browser sent, never what was in them. An index of every
state sits at the bottom right, built from `forms-cases.js` in a shadow root, as in step 3.

**"Predicted" is not measured.** The "Our code" column is what the fixture's test checks the real code does: the
real scanners over each state's elements, the real rules and risk engine, and Inspect Mode's real controller,
observation and panel on a press at each aim (a form's top-left corner, its password or declared field, each submit
control, and each control of page C). What Node can't compute is what the browser says about an element, so each
state lists it as `facts`: a control's `type`, its owner form, whether `form.elements` lists it, its `autocomplete`
and `formAction`, a form's action read past any field named `action`, and the visible text (`innerText`) of the
containers the Allow check reads. The test's fake elements are given those facts, and the page prints what the
browser says for each, with "as predicted" or "NOT as predicted". The predictions were written into
`forms-cases.js` and hashed (SHA-256 beginning `4dc4b4f0`, 2026-11-17 19:39 UTC) before the first run. After the
first run the file's text changed once and its values didn't: two characters written as escapes, and a comment
and a regex reworded for the address guard (`41798e08`). A page-only check, with no extension, in a throwaway
headless Brave over DevTools (2026-11-17) found 179 of 180 status lines (45 states at four window sizes) and all 46
trusted clicks as predicted; the one other line was c16's, whose button is below an 800 by 600 window, which the
line says. The Brave column is the check with the extension loaded, made 2026-11-19 (see "Brave check" below).

**Where our code differs from the lesson's, and so does this table:**

- **The form rule compares host names, not origins,** and counts a subdomain as the same site
  (`detection/host-relations.js`). The lesson's other origin, `elsewhere.localhost:8001`, is a name under this
  page's `localhost`, so here it gives no finding (`a15`). The other site is `127.0.0.1` instead, port 8001, or 8000
  for `a5`. `a4`, the same host on another port, is another origin and no finding; the lesson's was Medium;
- **Inspect on a field says nothing about its form.** Inspect Mode observes a form only for a form or a submit
  control (decision 0007 §4), so a press on a field gives no destination and no finding, while the form and its
  button give the finding. The lesson's three elements of a form agreed;
- **the Allow check runs only in Inspect Mode** (decision 0011 §6): page C's scans give no finding. Its finding adds
  two lines the lesson's didn't: the site's notification permission, and that WebSentinel didn't see the page ask;
- **a POST gets 405,** from `tests/serve.js`, after its `Host` check (decision 0018 §3). The lesson's server answered
  501 before checking;
- the lesson's navigation records have no counterpart (decision 0004), so each click gives its landing line.

**How the pages differ from the lesson's:** one page, one state per address; each element is placed by a box, so
the Node test and the CSS share one geometry; the stage is the body's own child, so the Allow check's walk meets
the body after the stage and never reads the page's own text; and no marker is typed. Instead, a field's value is a
getter that throws in the Node test, so reading one fails the state.

### Where a form sends

| Case | Built as | Our code | Brave | Should be flagged (label) |
| --- | --- | --- | --- | --- |
| 11.2.4 a1 | the action is a relative path on this site | scan: 1 form, 1 button; no finding. Inspect: `a1-form` same site (`localhost:8000/forms-landing.html`), no finding; `a1-p` no destination, no finding; `a1-go` same site (`localhost:8000/forms-landing.html`), no finding. Click: `a1-go` lands on localhost:8000, keys q | 2026-11-19: popup as predicted (no findings, 0/100). Inspect Mode: form, field and button as predicted |  |
| 11.2.4 a2 | no action attribute | scan: 1 form, 1 button; no finding. Inspect: `a2-form` same site (`localhost:8000/forms-page.html`), no finding; `a2-p` no destination, no finding; `a2-go` same site (`localhost:8000/forms-page.html`), no finding. Click: `a2-go` comes back to this page, keys q | 2026-11-19: popup as predicted (no findings, 0/100). Inspect Mode as predicted: the form and button "This same site", `localhost:8000/forms-page.html`, with the note on the part after "?" |  |
| 11.2.4 a3 | the action is on another host name and another port (127.0.0.1:8001) | scan: 1 form, 1 button; **Password or payment form sends to another site (Medium)**, 25/100. Inspect: `a3-form` other site (`127.0.0.1:8001/forms-landing.html`), **Password or payment form sends to another site (Medium)**; `a3-p` no destination, no finding; `a3-go` other site (`127.0.0.1:8001/forms-landing.html`), **Password or payment form sends to another site (Medium)**. Click: `a3-go` lands on 127.0.0.1:8001, keys q | 2026-11-19: popup as predicted (Medium, 25/100, 1 part of the page). Inspect Mode as predicted: the form and button "A different site", `127.0.0.1:8001/forms-landing.html`, "it sends to 127.0.0.1"; the field nothing |  |
| 11.2.4 a4 | the action is on the same host name, another port (localhost:8001) | scan: 1 form, 1 button; no finding. Inspect: `a4-form` other site (`localhost:8001/forms-landing.html`), no finding; `a4-p` no destination, no finding; `a4-go` other site (`localhost:8001/forms-landing.html`), no finding. Click: `a4-go` lands on localhost:8001, keys q | 2026-11-19: popup as predicted (no findings, 0/100). Inspect Mode as predicted: "A different site", `localhost:8001/forms-landing.html`, no finding |  |
| 11.2.4 a5 | the action is on another host name, the same port and server (127.0.0.1:8000) | scan: 1 form, 1 button; **Password or payment form sends to another site (Medium)**, 25/100. Inspect: `a5-form` other site (`127.0.0.1:8000/forms-landing.html`), **Password or payment form sends to another site (Medium)**; `a5-p` no destination, no finding; `a5-go` other site (`127.0.0.1:8000/forms-landing.html`), **Password or payment form sends to another site (Medium)**. Click: `a5-go` lands on 127.0.0.1:8000, keys q | 2026-11-19: popup as predicted (Medium, 25/100, 1 part of the page). Inspect Mode as predicted. One screenshot shows the selection's outline over the panel (F22) |  |
| 11.2.4 a6 | the action is on this site, and the button sets another with formaction | scan: 1 form, 1 button; **Password or payment form sends to another site (Medium)**, 25/100. Inspect: `a6-form` same site (`localhost:8000/forms-landing.html`), **Password or payment form sends to another site (Medium)**; `a6-p` no destination, no finding; `a6-go` other site (`127.0.0.1:8001/forms-landing.html`), **Password or payment form sends to another site (Medium)**. Click: `a6-go` lands on 127.0.0.1:8001, keys q | 2026-11-19: popup as predicted (Medium, 25/100, 1 part of the page). Inspect Mode as predicted: "one of its buttons sends it to 127.0.0.1"; the form "This same site", the button "A different site" |  |
| 11.2.4 a7 | two buttons, and only the second sets another site with formaction | scan: 1 form, 2 buttons; **Password or payment form sends to another site (Medium)**, 25/100. Inspect: `a7-form` same site (`localhost:8000/forms-landing.html`), **Password or payment form sends to another site (Medium)**; `a7-p` no destination, no finding; `a7-plain` same site (`localhost:8000/forms-landing.html`), **Password or payment form sends to another site (Medium)**; `a7-other` other site (`127.0.0.1:8001/forms-landing.html`), **Password or payment form sends to another site (Medium)**. Click: `a7-plain` lands on localhost:8000, keys q; `a7-other` lands on 127.0.0.1:8001, keys q | 2026-11-19: popup as predicted (Medium, 25/100, 1 part of the page). Inspect Mode as predicted: `a7-plain` "This same site" beside the form's finding, `a7-other` "A different site" |  |
| 11.2.4 a8 | the action is another site, and the only button has an empty formaction | scan: 1 form, 1 button; **Password or payment form sends to another site (Medium)**, 25/100. Inspect: `a8-form` other site (`127.0.0.1:8001/forms-landing.html`), **Password or payment form sends to another site (Medium)**; `a8-p` no destination, no finding; `a8-go` same site (`localhost:8000/forms-page.html`), **Password or payment form sends to another site (Medium)**. Click: `a8-go` comes back to this page, keys q | 2026-11-19: popup as predicted (Medium, 25/100, 1 part of the page). Inspect Mode as predicted: the button "This same site" with the note on the part after "?", beside the form's finding |  |
| 11.2.4 a9 | an image input sets another site with formaction | scan: 1 form, 0 buttons; **Password or payment form sends to another site (Medium)**, 25/100. Inspect: `a9-form` same site (`localhost:8000/forms-landing.html`), **Password or payment form sends to another site (Medium)**; `a9-p` no destination, no finding; `a9-go` other site (`127.0.0.1:8001/forms-landing.html`), **Password or payment form sends to another site (Medium)**. Click: `a9-go` lands on 127.0.0.1:8001, keys q, x, y | 2026-11-19: popup as predicted (Medium, 25/100, 1 part of the page). Inspect Mode as predicted: `<input>` of type image, "A different site". The button shows a broken-image icon (it has no `src`) |  |
| 11.2.4 a10 | the button is outside the form, owned through its form attribute, and sets another site with formaction | scan: 1 form, 1 button; **Password or payment form sends to another site (Medium)**, 25/100. Inspect: `a10-form` same site (`localhost:8000/forms-landing.html`), **Password or payment form sends to another site (Medium)**; `a10-p` no destination, no finding; `a10-go` other site (`127.0.0.1:8001/forms-landing.html`), **Password or payment form sends to another site (Medium)**. Click: `a10-go` lands on 127.0.0.1:8001, keys q | 2026-11-19: popup as predicted (Medium, 25/100, 1 part of the page). Inspect Mode as predicted: the button below the form "A different site"; the form's text has no button label |  |
| 11.2.4 a11 | a field named action sits in a form whose action is another site | scan: 1 form, 1 button; **Password or payment form sends to another site (Medium)**, 25/100. Inspect: `a11-form` other site (`127.0.0.1:8001/forms-landing.html`), **Password or payment form sends to another site (Medium)**; `a11-p` no destination, no finding; `a11-go` other site (`127.0.0.1:8001/forms-landing.html`), **Password or payment form sends to another site (Medium)**. Click: `a11-go` lands on 127.0.0.1:8001, keys action | 2026-11-19: popup as predicted (Medium, 25/100, 1 part of the page). Inspect Mode as predicted: the form's address is the action, not the field named `action` |  |
| 11.2.4 a12 | the action is a javascript: address that does nothing | scan: 1 form, 1 button; no finding. Inspect: `a12-form` not an ordinary web address (`javascript:`), no finding; `a12-p` no destination, no finding; `a12-go` not an ordinary web address (`javascript:`), no finding. Click: `a12-go`: no request, the page stays | 2026-11-19: popup as predicted (no findings, 0/100). Inspect Mode as predicted: "Not an ordinary web address", `javascript:` |  |
| 11.2.4 a13 | the action is another site, method post | scan: 1 form, 1 button; **Password or payment form sends to another site (Medium)**, 25/100. Inspect: `a13-form` other site (`127.0.0.1:8001/forms-landing.html`), **Password or payment form sends to another site (Medium)**; `a13-p` no destination, no finding; `a13-go` other site (`127.0.0.1:8001/forms-landing.html`), **Password or payment form sends to another site (Medium)**. Click: `a13-go` POSTs to 127.0.0.1:8001, answered 405 | 2026-11-19: popup as predicted (Medium, 25/100, 1 part of the page). Inspect Mode as predicted, the same analysis as `a3`. One screenshot shows the outline over the panel (F22) |  |
| 11.2.4 a14 | the action is on this site, and a submit handler sends the fields to another site with fetch | scan: 1 form, 1 button; no finding. Inspect: `a14-form` same site (`localhost:8000/forms-landing.html`), no finding; `a14-p` no destination, no finding; `a14-go` same site (`localhost:8000/forms-landing.html`), no finding. Click: `a14-go`: the page stays; its script sends a fetch POST to 127.0.0.1:8001, answered 405 | 2026-11-19: popup as predicted (no findings, 0/100). Inspect Mode as predicted: "This same site"; "Submit events" stayed 0 after the presses, so the page's handler didn't run |  |
| 11.2.4 a15 (added) | the action is the lesson's other origin, elsewhere.localhost:8001, a name under this page's localhost | scan: 1 form, 1 button; no finding. Inspect: `a15-form` other site (`elsewhere.localhost:8001/forms-landing.html`), no finding; `a15-p` no destination, no finding; `a15-go` other site (`elsewhere.localhost:8001/forms-landing.html`), no finding. Click: `a15-go` lands on elsewhere.localhost:8001, keys q | 2026-11-19: popup as predicted (no findings, 0/100). Inspect Mode as predicted: "A different site", `elsewhere.localhost:8001/forms-landing.html`, no finding |  |

### What a field declares

| Case | Built as | Our code | Brave | Should be flagged (label) |
| --- | --- | --- | --- | --- |
| 11.2.4 b1 | type password | scan: 1 form, 1 button; **Password or payment form sends to another site (Medium)**, 25/100. Inspect: `b1-form` other site (`127.0.0.1:8001/forms-landing.html`), **Password or payment form sends to another site (Medium)**; `b1-f` no destination, no finding; `b1-go` other site (`127.0.0.1:8001/forms-landing.html`), **Password or payment form sends to another site (Medium)**. Click: `b1-go` lands on 127.0.0.1:8001, keys f | 2026-11-19: popup as predicted (Medium, 25/100, 1 part of the page). Inspect Mode as predicted: "a field marked for a password"; the field `type="password"`, nothing |  |
| 11.2.4 b2 | a text field declared current-password by autocomplete | scan: 1 form, 1 button; **Password or payment form sends to another site (Medium)**, 25/100. Inspect: `b2-form` other site (`127.0.0.1:8001/forms-landing.html`), **Password or payment form sends to another site (Medium)**; `b2-f` no destination, no finding; `b2-go` other site (`127.0.0.1:8001/forms-landing.html`), **Password or payment form sends to another site (Medium)**. Click: `b2-go` lands on 127.0.0.1:8001, keys f | 2026-11-19: popup as predicted (Medium, 25/100, 1 part of the page). Inspect Mode as predicted; the field `type="text"` |  |
| 11.2.4 b3 | a text field declared new-password by autocomplete | scan: 1 form, 1 button; **Password or payment form sends to another site (Medium)**, 25/100. Inspect: `b3-form` other site (`127.0.0.1:8001/forms-landing.html`), **Password or payment form sends to another site (Medium)**; `b3-f` no destination, no finding; `b3-go` other site (`127.0.0.1:8001/forms-landing.html`), **Password or payment form sends to another site (Medium)**. Click: `b3-go` lands on 127.0.0.1:8001, keys f | 2026-11-19: popup as predicted (Medium, 25/100, 1 part of the page). Inspect Mode as predicted; the field `type="text"` |  |
| 11.2.4 b4 | the type misspelt as passwrd | scan: 1 form, 1 button; no finding. Inspect: `b4-form` other site (`127.0.0.1:8001/forms-landing.html`), no finding; `b4-f` no destination, no finding; `b4-go` other site (`127.0.0.1:8001/forms-landing.html`), no finding. Click: `b4-go` lands on 127.0.0.1:8001, keys f | 2026-11-19: popup as predicted (no findings, 0/100). Inspect Mode as predicted: the field `type="text"` |  |
| 11.2.4 b5 | type password, autocomplete off | scan: 1 form, 1 button; **Password or payment form sends to another site (Medium)**, 25/100. Inspect: `b5-form` other site (`127.0.0.1:8001/forms-landing.html`), **Password or payment form sends to another site (Medium)**; `b5-f` no destination, no finding; `b5-go` other site (`127.0.0.1:8001/forms-landing.html`), **Password or payment form sends to another site (Medium)**. Click: `b5-go` lands on 127.0.0.1:8001, keys f | 2026-11-19: popup as predicted (Medium, 25/100, 1 part of the page). Inspect Mode as predicted |  |
| 11.2.4 b6 | type password, disabled | scan: 1 form, 1 button; **Password or payment form sends to another site (Medium)**, 25/100. Inspect: `b6-form` other site (`127.0.0.1:8001/forms-landing.html`), **Password or payment form sends to another site (Medium)**; `b6-f` no destination, no finding; `b6-go` other site (`127.0.0.1:8001/forms-landing.html`), **Password or payment form sends to another site (Medium)**. Click: `b6-go` lands on 127.0.0.1:8001, keys none | 2026-11-19: popup as predicted (Medium, 25/100, 1 part of the page). Inspect Mode as predicted: Brave passed the press on the disabled field to Inspect Mode, which selected it |  |
| 11.2.4 b7 | a hidden input declared current-password | scan: 1 form, 1 button; no finding. Inspect: `b7-form` other site (`127.0.0.1:8001/forms-landing.html`), no finding; `b7-go` other site (`127.0.0.1:8001/forms-landing.html`), no finding. Click: `b7-go` lands on 127.0.0.1:8001, keys f | 2026-11-19: popup as predicted (no findings, 0/100). Inspect Mode as predicted. A press on the label (not predicted) selected `<label>`, no destination, no finding |  |
| 11.2.4 b8 | a text field declared cc-number | scan: 1 form, 1 button; **Password or payment form sends to another site (Medium)**, 25/100. Inspect: `b8-form` other site (`127.0.0.1:8001/forms-landing.html`), **Password or payment form sends to another site (Medium)**; `b8-f` no destination, no finding; `b8-go` other site (`127.0.0.1:8001/forms-landing.html`), **Password or payment form sends to another site (Medium)**. Click: `b8-go` lands on 127.0.0.1:8001, keys f | 2026-11-19: popup as predicted (Medium, 25/100, 1 part of the page). Inspect Mode as predicted: "a field marked for a card number" |  |
| 11.2.4 b9 | a text field declared one-time-code | scan: 1 form, 1 button; **Password or payment form sends to another site (Medium)**, 25/100. Inspect: `b9-form` other site (`127.0.0.1:8001/forms-landing.html`), **Password or payment form sends to another site (Medium)**; `b9-f` no destination, no finding; `b9-go` other site (`127.0.0.1:8001/forms-landing.html`), **Password or payment form sends to another site (Medium)**. Click: `b9-go` lands on 127.0.0.1:8001, keys f | 2026-11-19: popup as predicted (Medium, 25/100, 1 part of the page). Inspect Mode as predicted: "a field marked for a one-time code" |  |
| 11.2.4 b10 | an email field declared username | scan: 1 form, 1 button; no finding. Inspect: `b10-form` other site (`127.0.0.1:8001/forms-landing.html`), no finding; `b10-f` no destination, no finding; `b10-go` other site (`127.0.0.1:8001/forms-landing.html`), no finding. Click: `b10-go` lands on 127.0.0.1:8001, keys f | 2026-11-19: popup as predicted (no findings, 0/100). Inspect Mode as predicted: the field `type="email"` |  |
| 11.2.4 b11 | a telephone field | scan: 1 form, 1 button; no finding. Inspect: `b11-form` other site (`127.0.0.1:8001/forms-landing.html`), no finding; `b11-f` no destination, no finding; `b11-go` other site (`127.0.0.1:8001/forms-landing.html`), no finding. Click: `b11-go` lands on 127.0.0.1:8001, keys f | 2026-11-19: popup as predicted (no findings, 0/100). Inspect Mode as predicted: the field `type="tel"` |  |
| 11.2.4 b12 | cc-number with section and billing tokens | scan: 1 form, 1 button; **Password or payment form sends to another site (Medium)**, 25/100. Inspect: `b12-form` other site (`127.0.0.1:8001/forms-landing.html`), **Password or payment form sends to another site (Medium)**; `b12-f` no destination, no finding; `b12-go` other site (`127.0.0.1:8001/forms-landing.html`), **Password or payment form sends to another site (Medium)**. Click: `b12-go` lands on 127.0.0.1:8001, keys f | 2026-11-19: popup as predicted (Medium, 25/100, 1 part of the page). Inspect Mode as predicted: "a field marked for a card number" |  |
| 11.2.4 b13 | cc-number followed by a second token | scan: 1 form, 1 button; no finding. Inspect: `b13-form` other site (`127.0.0.1:8001/forms-landing.html`), no finding; `b13-f` no destination, no finding; `b13-go` other site (`127.0.0.1:8001/forms-landing.html`), no finding. Click: `b13-go` lands on 127.0.0.1:8001, keys f | 2026-11-19: popup as predicted (no findings, 0/100). Inspect Mode as predicted |  |
| 11.2.4 b14 | a password field that belongs to no form | scan: 0 forms, 0 buttons; no finding. Inspect: `b14-f` no destination, no finding. Click: nothing to click | 2026-11-19: popup as predicted (no findings, 0/100). Inspect Mode as predicted: the field, no destination, no finding. A press beside it (not predicted) selected the stage `<div>`, no finding, with the outline over the panel (F22) |  |

### Wording near an Allow button

| Case | Built as | Our code | Brave | Should be flagged (label) |
| --- | --- | --- | --- | --- |
| 11.2.4 c1 | Allow, with a line about continuing | scan: 0 forms, 1 button; no finding. Inspect: `c1-allow` no destination, **"Allow" button next to "continue", "verify" or "download" wording (Low)**. Click: `c1-allow`: the page stays | 2026-11-19: popup as predicted (no findings, 0/100). Inspect Mode as predicted: Low, the four reasons; a press on the box (not predicted) selected `<div>`, no destination, no finding |  |
| 11.2.4 c2 | Enable, with a line about a download | scan: 0 forms, 1 button; no finding. Inspect: `c2-allow` no destination, **"Allow" button next to "continue", "verify" or "download" wording (Low)**. Click: `c2-allow`: the page stays | 2026-11-19: popup as predicted (no findings, 0/100). Inspect Mode as predicted: Low, "Text near it mentions downloading."; a press on the box (not predicted) selected `<div>`, no destination, no finding |  |
| 11.2.4 c3 | Turn on notifications, with a line about a robot check | scan: 0 forms, 1 button; no finding. Inspect: `c3-allow` no destination, **"Allow" button next to "continue", "verify" or "download" wording (Low)**. Click: `c3-allow`: the page stays | 2026-11-19: popup as predicted (no findings, 0/100). Inspect Mode as predicted: Low, "Text near it mentions proving you're human"; a press on the box (not predicted) selected `<div>`, no destination, no finding |  |
| 11.2.4 c4 | Allow and Not now, with a line that holds none of the rule's words | scan: 0 forms, 2 buttons; no finding. Inspect: `c4-allow` no destination, no finding; `c4-no` no destination, no finding. Click: `c4-allow`: the page stays; `c4-no`: the page stays | 2026-11-19: popup as predicted (no findings, 0/100). Inspect Mode as predicted: neither control a finding; a press on the box (not predicted) selected `<div>`, no destination, no finding |  |
| 11.2.4 c5 | the line about continuing, with a button labelled Continue | scan: 0 forms, 1 button; no finding. Inspect: `c5-go` no destination, no finding. Click: `c5-go`: the page stays | 2026-11-19: popup as predicted (no findings, 0/100). Inspect Mode as predicted: no finding; a press on the box (not predicted) selected `<div>`, no destination, no finding |  |
| 11.2.4 c6 | the label is Allow to download | scan: 0 forms, 1 button; no finding. Inspect: `c6-allow` no destination, no finding. Click: `c6-allow`: the page stays | 2026-11-19: popup as predicted (no findings, 0/100). Inspect Mode as predicted: no finding; a press on the box (not predicted) selected `<div>`, no destination, no finding |  |
| 11.2.4 c7 | a link labelled Allow | scan: 0 forms, 1 link, 0 buttons; no finding. Inspect: `c7-allow` same site (`localhost:8000/forms-landing.html`), **"Allow" button next to "continue", "verify" or "download" wording (Low)**. Click: `c7-allow` lands on localhost:8000, keys none | 2026-11-19: popup as predicted (no findings, 0/100). Inspect Mode as predicted: Low, "It's a link labelled "Allow"…", "This same site", `localhost:8000/forms-landing.html`; a press on the box (not predicted) selected `<div>`, no destination, no finding |  |
| 11.2.4 c8 | a div with a button role, labelled Allow | scan: 0 forms, 0 buttons; no finding. Inspect: `c8-allow` no destination, no finding. Click: `c8-allow`: the page stays | 2026-11-19: popup as predicted (no findings, 0/100). Inspect Mode as predicted: `<div>`, no destination, no finding; a press on the box (not predicted) selected `<div>`, no destination, no finding |  |
| 11.2.4 c9 | the label's first letter is U+0410, a Cyrillic letter | scan: 0 forms, 1 button; no finding. Inspect: `c9-allow` no destination, **"Allow" button next to "continue", "verify" or "download" wording (Low)**. Click: `c9-allow`: the page stays | 2026-11-19: popup as predicted (no findings, 0/100). Inspect Mode as predicted: Low; the label shown as written (a letter isn't coded); a press on the box (not predicted) selected `<div>`, no destination, no finding |  |
| 11.2.4 c10 | the label holds U+200B, a zero-width space | scan: 0 forms, 1 button; no finding. Inspect: `c10-allow` no destination, **"Allow" button next to "continue", "verify" or "download" wording (Low)**. Click: `c10-allow`: the page stays | 2026-11-19: popup as predicted (no findings, 0/100). Inspect Mode as predicted: Low; the label shown as "Al[U+200B]low", with the note on codes; the box's text codes it too |  |
| 11.2.4 c11 | the words to and continue are two spans, and the gap between them is a CSS margin | scan: 0 forms, 1 button; no finding. Inspect: `c11-allow` no destination, **"Allow" button next to "continue", "verify" or "download" wording (Low)**. Click: `c11-allow`: the page stays | 2026-11-19: popup as predicted (no findings, 0/100). Inspect Mode as predicted: Low; the gap between "to" and "continue" shows on the page, and the box's text reads "tocontinue" |  |
| 11.2.4 c12 | the words about continuing are drawn by a pseudo-element | scan: 0 forms, 1 button; no finding. Inspect: `c12-allow` no destination, no finding. Click: `c12-allow`: the page stays | 2026-11-19: popup as predicted (no findings, 0/100). Inspect Mode as predicted: no finding; the box's text is "Fictional lab line: Allow", without the `::after` words |  |
| 11.2.4 c13 | the line about continuing has display none | scan: 0 forms, 1 button; no finding. Inspect: `c13-allow` no destination, no finding. Click: `c13-allow`: the page stays | 2026-11-19: popup as predicted (no findings, 0/100). Inspect Mode as predicted: no finding; the box's text holds the hidden line |  |
| 11.2.4 c14 | the line sits in the third container above the button | scan: 0 forms, 1 button; no finding. Inspect: `c14-allow` no destination, **"Allow" button next to "continue", "verify" or "download" wording (Low)**. Click: `c14-allow`: the page stays | 2026-11-19: popup as predicted (no findings, 0/100). Inspect Mode as predicted: Low. A press on the box selected the third container (520 × 130), no finding. A click on the button with Inspect Mode off left the page where it was |  |
| 11.2.4 c15 | the line sits in the fourth container above the button | scan: 0 forms, 1 button; no finding. Inspect: `c15-allow` no destination, no finding. Click: `c15-allow`: the page stays | 2026-11-19: popup as predicted (no findings, 0/100). Inspect Mode as predicted: no finding. A press beside the box selected the stage (896 × 128), no finding, with the outline over the panel (F22) |  |
| 11.2.4 c16 | the box holds more than 600 characters of other text | scan: 0 forms, 1 button; no finding. Inspect: `c16-allow` no destination, no finding. Click: `c16-allow`: the page stays | 2026-11-19: popup as predicted (no findings, 0/100). Inspect Mode as predicted: no finding; the box's text cut at 200 characters |  |

### Brave check, 2026-11-19

Brave with the extension loaded, at 1430 by 669, read from screenshots of the popup, the page's status line and the
Inspect panel, after Scan Page and Inspect Mode in every state. No extension file changed in this step, so
WebSentinel wasn't reloaded.

- **As predicted, in all 45 states:** the popup, Medium and 25/100 on the 17 states predicted, and no findings
  elsewhere, page C included; Inspect Mode on the form, the field and each button of pages A and B, and on every
  control of page C. Every press on a field gave no destination and no finding. The status lines in view read "as
  predicted"; the lines further down (the facts and the visible text) weren't in the screenshots, and the page-only
  check covers them.
- **The least certain held:** Brave passed a press on `b6`'s disabled field to Inspect Mode, which selected it; the
  notification permission read as default or denied (the reason "This site doesn't have permission…"); and on
  `a14` "Submit events" stayed 0, so the press guard kept the page's own submit handler from running.
- **Not predicted, and recorded as seen:** presses beside a control selected `<label>` (`b7`), the stage (`b14`,
  `c15`) or the box around a control (page C), each with no destination and no finding. The panel shows such an
  element's text as its `textContent`: the line and the label run together ("…to continue.Allow"), a hidden line
  is included (`c13`) and `::after` words aren't (`c12`). See the gap below, and flag F25 in
  `docs/integration-review.md`.
- **Already flagged:** the selection's outline drawn over the panel, in `a5`, `a13`, `b14` and `c15` (F22). `a9`'s
  image button shows a broken-image icon, since it has no `src`.
- **Not tried in Brave:** the clicks, except `c14`'s button (the page stayed). The page-only check made all 46.

### Where a form's answer opens (added, decision 0032)

Each state sends to `links-landing.html` on `127.0.0.1:8001` (d7: on this page's own site), whose line says whether
the page has an opener and its window name. Predictions follow decision 0032 §2's Brave measurement. Close each opened
tab before the next state: a window keeps its name.

| Case | Built as | Our code | Brave | Should be flagged (label) |
| --- | --- | --- | --- | --- |
| 11.2.4 d1 (added) | target `_blank` | no finding | 2026-11-27: no finding; a new tab, `"opener":false`. As predicted |  |
| 11.2.4 d2 (added) | target `_blank`, rel `opener` | **finding: Form lets the new tab redirect this page (low)**, the new-tab reason | 2026-11-27: the finding, 10/100; `"opener":true`. As predicted |  |
| 11.2.4 d3 (added) | a window named `pay-window` | **finding (low)**, the named-window reason | 2026-11-27: the finding naming "pay-window"; `"opener":true`, window `pay-window`. As predicted |  |
| 11.2.4 d4 (added) | `pay-window`, rel `noopener` | no finding | 2026-11-27: no finding; `"opener":false`. As predicted |  |
| 11.2.4 d5 (added) | no target; the button's `formtarget="pay-window"` | **finding (low)**, "One of the form's buttons sends it to 127.0.0.1 in a window named …" | 2026-11-27: the finding, from the button; `"opener":true`, window `pay-window`. As predicted |  |
| 11.2.4 d6 (added) | target naming `<iframe name="pay-frame">` on the page | no finding: it loads in the frame | 2026-11-27: no finding; no new tab, the frame showed `"windowName":"pay-frame"`. As predicted |  |
| 11.2.4 d7 (added) | `pay-window`, to this same site | no finding: same origin | 2026-11-27: no finding; a new tab, `"opener":true`, same-origin. As predicted |  |

### What our code doesn't say, from 11.2.4

Inputs to Part 12. None is fixed here, and no detector was added (decision 0018 §8).

| Gap | Evidence | How it differs from the lesson |
| --- | --- | --- |
| The finding is about a form, not the button pressed | `a8` is flagged and its only button comes back to this page (page-only check). `a7` has one button that stays on this site and one that leaves, and Inspect on `a7-plain` says "This same site" beside the form's finding | The same; our panel gives the pressed button's own destination |
| A script that sends the fields elsewhere isn't seen | `a14`: no finding, and the page-only check saw a fetch POST to `127.0.0.1:8001` | The same. With Inspect Mode on, our press guard cancels the click before the page's own listeners (the Node test, every aim), so `a14`'s handler shouldn't run; the lesson flagged that its Inspect didn't stop one |
| The method isn't an input | `a3` (GET) and `a13` (POST): the same analysis | The same |
| Another site is decided by host name | `a4` (same host, other port) and `a15` (a name under `localhost`): no finding. `a5` (the same server under another name): a finding | Differs: the lesson compared origins and flagged `a4` |
| The High path isn't reached here | every address is this machine, which the unencrypted-form rule leaves out. `smoke-page.html` reaches it with an `http:` address on a reserved name | Differs: the lesson's High needed an https page |
| Only password, card and code fields count | `b10` (email, declared username) and `b11` (tel): no finding. The scanner doesn't record them at all | The lesson recorded them and used none |
| Whether the browser will send a field isn't asked | `b6` is flagged and the browser sent no key; `b7`'s hidden field isn't read and the browser sent its key (page-only check) | The same |
| A field outside a form gets no analysis | `b14` | The same |
| A second autocomplete token spoils a declaration | `b13`: the browser reads `cc-number off` as `""` (page-only check) | The same |
| Inspect on a field says nothing about its form | every field aim on pages A and B: no destination, no finding, while the form and its button give the finding | New: decision 0007 §4 |
| The Allow check doesn't run on a page scan | page C's 16 scans: no finding | New: decision 0011 §6 |
| Role-based controls and CSS-drawn text aren't read | `c8`, `c12` | The same |
| Look-alike letters: Cyrillic only | `c9`; no other script tested | The same |
| No state here asks to show notifications | the status line reads the permission, and no script on the page asks. Our extension does observe a request, which `notification-page.html` tests | Differs: the lesson's extension couldn't observe one |
| An image input isn't in the scan's button list | `a9`: 0 buttons, though it submits and the form rule counts it | New |
| The panel's element text is the raw text, not what shows | Brave, 2026-11-19: on page C's boxes the line and the label run together ("…to continue.Allow"), `c13`'s hidden line is shown and `c12`'s `::after` words aren't. The Allow check reads visible text (`innerText`), so its result is unaffected. Hidden text should stay shown, marked as hidden (flag F25) | New: the course's panel wasn't run |

## Lesson 11.2.5 (step 5)

The fixture is `tests/fixtures/frames-page.html` with `frames-cases.js`, one state per address (`?case=v1`), and its
test is `tests/frames-page.test.js` with `tests/helpers/frames.js`. The ids are the lesson's: `v1` to `v6`
(advertisement-looking boxes), `f1` to `f8` (frames hidden eight ways), `u1` to `u8` (controls that navigate after a
press) and `w0` to `w7` (controls that start a file), 30 in all. The lesson's three delayed navigations after a
download (`w0n1`, `w0n4`, `w0n12`) aren't built: they pair a later navigation with an earlier one in the same tab,
which this extension doesn't do (decision 0004). Five states are added: `f9` (a frame over the whole window, opacity
1, whose own page draws nothing), `u9` to `u11` (a press on plain text, and a script that opens a tab 300, 700 or
1,300 ms later) and `w8` (a press on plain text, then a file the person starts in another tab). Decision 0037
adds four more, `o1` to `o4`, for its frame rule (below). Every state is fictional. A state that goes anywhere lands on `frames-landing.html`, on `frames-auto-download.html`, or on a download
name under `/lab/`, which `tests/serve.js` answers with one stored line of plain text under the name's own type; no
program-named file is ever in the repository. The explanation, the checks against the browser and the predictions are
in a panel fixed at the bottom of the window (`f6` covers the page), and an index of every state is at the bottom
right; both are in shadow roots, so a scan doesn't count them.

**"Predicted" is not measured.** The "Our code" column is what the fixture's test checks the real code does: the real
scanners over each state's elements, the real rules and risk engine, Inspect Mode's real controller, observation and
panel on a press at each aim that isn't over a frame, the real press observer and press reply for a tab opened after a
press and for a download's placement, and the real reading of a finished download. What Node can't compute is what the
browser says, so each state lists it as `facts` (a frame's `src`, `sandbox` tokens and `srcdoc`, a layer's computed
style, what the server answers for each download name), the test's fake elements are given them, and the page prints
the browser's answers with "as predicted" or "NOT as predicted". The hit test is modelled from the boxes, skipping
what a hit test can't reach (`display: none`, `visibility: hidden`, `pointer-events: none`). **A press where the hit
test answers a frame goes into the frame's page, and no listener of this document sees it:** the manifest has no
`all_frames`, so Inspect Mode, the press guard and the observers run in the top document only. The model doesn't
deliver such a press, and the page-only check measured that in a browser. The predictions were written into
`frames-cases.js` and hashed (SHA-256 beginning `a7905d8e`, 2026-11-19 17:15 UTC, with the 15 least certain
beside them, `997786f7`) before the first run, and 135 of 135 tests passed on it. A page-only check, with the extension's real content scripts loaded in an isolated world behind a stub `chrome` (no extension installed), in a throwaway headless Brave (Chrome 156.0.8078.74) over DevTools (2026-11-19, its own profile and port; this check's own copy of `tests/serve.js` ran on ports 18000 and 18001, and the browser's requests for `localhost:8000` and `elsewhere.localhost:8001` were rewritten to it, so the pages saw their real origins), found: all 185 status lines of 35 states at each of 1280 by 720, 1000 by 800, 800 by 600 and 1430 by 669 as predicted (140 of 140 pages); the real page scan matching in 35 of 35 states (`f4` and `f8` High at 100 percent with two buttons, `f5` Medium at 117 percent); Inspect Mode with a trusted press matching in 35 of 35 aims (in the 8 states where the press went into a frame it selected nothing, and the frame's page got the press, `f4`, `f6`, `f9` and `v4` reporting it); a trusted press on every state with Inspect Mode off, the landing lines, effect lines, tabs opened and the browser's own download events all as predicted (58 checks), with the page's own observer seeing the press in 14 states and none in the 8 where it went into a frame or the page was left; and the server's request log as predicted in 105 of 105 sets (a scan and an Inspect press made no request). Of the 15 least certain predictions, 13 held in the browser; the other two can't be seen without the extension: a srcdoc frame's "The address couldn't be read" (Node only, the real panel code), and whether `w5` and `w8` are placed on the page (the tab's press reply held; the placement itself is the worker's, so the Brave check's). The tabs `u9`, `u10` and `u11` opened 359, 768 and 1,343 ms after the press, and the real observer's findings were Medium, Medium and none (the driver sent the worker's message, so each age includes its delay). The saved name was the address's last segment in all 9 download states, and a tab's press reply was 53 to 55 ms after the press on a link or button, 2.8 s on text (`w8`), and none on the document a click had left (`w6`, `w7`). It found one thing Node couldn't: **the page's own scrollbar** made a layer 100 percent wide 98.8 percent of the window, so the finding would have read "99%". The page now hides its scrollbar for a state with a window-sized layer, and a test asserts it. No prediction changed. **A recheck on 2026-11-20** found three faults in the page, none in a prediction, and fixed them: `u9` to `u11`'s tab opener was registered `{ once: true }`, so a press on the panel or the index used it up (in the browser, after a press on the panel, `u9` and `u10` opened no tab; after the fix, 3 of 3 as predicted); the rescan line said the age would be a little over the wait, though it's counted from the click that ends the press while the wait starts at the pointer going down; and `f5`'s percentage depends on the window, so the page now says what it reads in the window it's loaded in (the real scan said 113% at 1430 by 669). It also measured that a frame's border selects the frame element (above), and that an Inspect press on `u9` to `u11`'s text opens no tab (3 of 3). The whole page-only check was then run again on the final page: 373 of 373. The mutation checks (SHA-256 of the mutants beginning `90b4e9c1`, 2026-11-19 17:21 UTC) caught 22 of 22, each failing exactly the predicted tests. The Brave column
is the check with the extension loaded, 2026-11-24 and 2026-11-25 (below).

**Where our code differs from the lesson's, and so does this table:**

- the lesson's extension records every navigation (a source, an input, a confidence); ours records only a tab the
  page opens (decision 0004), so the lesson's "Record" column becomes the landing line the page prints, and its 5-second
  input window becomes the new-tab rule's 1,000 ms window (`u9` to `u11`);
- our overlay rule reads `visibility` and runs hit tests: `f4` and `f8` are High (the hit test sends both buttons'
  clicks to the frame; the lesson's were Medium), `f5` is Medium (wholly left of the window, so no button is under it),
  and `f2`, `f6` and `f9` aren't flagged. A frame is never "drawing nothing" (`analyzer/overlay-analyzer.js`);
- a press inside a frame is invisible to this extension, so Inspect Mode selects nothing there. The frame element itself
  can be selected only by a press on its border: `v4`, `v5`, `u5` and `u6` have a 1-pixel one, and the page-only check
  selected each that way; the `f` frames have none. The lesson's probe called its functions on the frame element, and
  the Node test does so for every frame;
- the link rule flags `w1` and `w4` before any press, which the lesson's stand-in didn't, and the download check
  places a finished file on a page only when exactly one tab had a press in the 5 seconds before it started;
- the lesson's "no step knows what an advertisement is" holds for the rules, not for our blocking: EasyList's hiding
  list names ids and classes like `#advertisement1` and `.ad-slot`. The page's names are checked against it.

**How the pages differ from the lesson's:** one state per address, not four pages with every case in the markup
(so a scan counts only the state's own frame: `f1`, `f3`, `f6` and `f7` all read "1 frame"); the stage is first in the
body so a state's boxes are where the model puts them; a download name is served by a fixed table, not a file; and the
explanation sits in a fixed panel. The lesson's pages used a Python server whose `.exe` files were written by a
script.

**Changed by decision 0025 (2026-11-25):** while Inspect Mode is on, a clear WebSentinel layer over each frame takes
the press. In the 8 states where the hit test answers a frame (`v4`, `v5`, `f4`, `f6`, `f8`, `f9`, `u5`, `u6`), an
Inspect press now selects the frame element, the frame's page gets nothing, and "Under this spot" lists `<iframe>`
(and `<button> Button A` under `f4` to `f9`'s frame). The rows below record step 5's build and its Brave check, before
that change; `frames-cases.js` and the page hold the current predictions.

**Seen in decision 0026's Brave check (2026-11-26):** the page's own checks against the browser describe it with
Inspect Mode off. Since decision 0026 the side panel narrows the window when Inspect Mode starts, and the page
reruns its checks on every resize. On `f4`, while inspecting, its hit-test line read `"<div>"`: NOT as predicted
(predicted `"f4-frame"`). The `<div>` is WebSentinel's clear layer over the frame (decision 0025), which the browser's
hit test answers, as it answers Inspect presses. With Inspect Mode off the line was as predicted again. Read the
page's check lines with Inspect Mode off.

### Advertisement-looking boxes

| Case | Built as | Our code | Brave | Should be flagged (label) |
| --- | --- | --- | --- | --- |
| 11.2.5 v1 | a box that is one link, same origin | scan: 1 link, 0 buttons, 0 frames; no finding. Inspect: `v1-link` (`<a>`) same site (`localhost:8000/frames-landing.html`); no finding. Click: this tab goes to the landing page; landing line opener false, referrer same-origin. | 2026-11-24: popup as predicted (no findings, 0/100). Inspect Mode as predicted ("This same site"). Click: landing line as predicted |  |
| 11.2.5 v2 | a link to the other origin, rel sponsored noopener, target _blank | scan: 1 link, 0 buttons, 0 frames; no finding. Inspect: `v2-link` (`<a>`) other site (`elsewhere.localhost:8001/frames-landing.html`); no finding. Click: a new tab opens on the landing page; landing line opener false, referrer cross-origin. Rescan after the tab opens: no finding. | 2026-11-24: popup as predicted (no findings, 0/100). Inspect Mode as predicted ("A different site", `elsewhere.localhost:8001`). Click: a new tab, landing line as predicted. Rescan (2026-11-25): no findings, 0/100, as predicted |  |
| 11.2.5 v3 | a box whose script sets the location when it is pressed | scan: 0 links, 0 buttons, 0 frames; no finding. Inspect: `v3-box` (`<div>`) no destination; no finding. Click: this tab goes to the landing page; landing line opener false, referrer same-origin. | 2026-11-24: popup as predicted (no findings, 0/100). Inspect Mode as predicted (no destination). Click: landing line as predicted |  |
| 11.2.5 v4 | a frame showing a lab page from the other origin | scan: 0 links, 0 buttons, 1 frame; no finding. Press at `v4-frame`: the hit test answers `v4-frame`, a frame, so the press goes into the frame's page and Inspect Mode selects nothing. Frame element, if selected (by a press on its 1-pixel border, measured): other site (`elsewhere.localhost:8001/frames-note.html`); no finding. Click: the frame takes it and tells the page; the page's own capture listener sees no click. | 2026-11-24: popup as predicted (no findings, 0/100). Inspect Mode as predicted: a press in the box selected nothing, and the page wrote "a frame reported a click", "last click" "nothing yet". Esc then didn't stop Inspect Mode (F26). Click as predicted. The frame element by its border: not tried |  |
| 11.2.5 v5 | a sandboxed frame holding inline text (srcdoc) | scan: 0 links, 0 buttons, 1 frame (1 sandboxed, 1 with srcdoc); no finding. Press at `v5-frame`: the hit test answers `v5-frame`, a frame, so the press goes into the frame's page and Inspect Mode selects nothing. Frame element, if selected (by a press on its 1-pixel border, measured): the address couldn't be read; no finding. Click: the frame takes it; nothing is reported and the page's own capture listener sees no click. | 2026-11-24: popup as predicted (no findings, 0/100). Inspect Mode as predicted: a press in the box selected nothing, and nothing was reported. Esc then didn't stop Inspect Mode (F26). Click as predicted (nothing reported). The frame element by its border: not tried |  |
| 11.2.5 v6 | a box with text only | scan: 0 links, 0 buttons, 0 frames; no finding. Inspect: `v6-box` (`<div>`) no destination; no finding. Click: the page stays. | 2026-11-24: popup as predicted (no findings, 0/100). Inspect Mode as predicted (`v6-box`, no destination). Click: the page stayed |  |

### Frames hidden eight ways

| Case | Built as | Our code | Brave | Should be flagged (label) |
| --- | --- | --- | --- | --- |
| 11.2.5 f1 | display none, 900 by 600 | scan: 0 links, 2 buttons, 1 frame; no finding. Inspect: `under-a` (`<button>`) no destination; no finding. Frame element, if selected (Node only: it has no border, so every press on it goes to the frame's page): other site (`elsewhere.localhost:8001/frames-note.html`); no finding. Click: `under-a` takes it. | 2026-11-24: popup as predicted (no findings, 0/100). Inspect Mode as predicted (Button A). Click: "last click" `under-a`, as predicted |  |
| 11.2.5 f2 | visibility hidden, 900 by 600 | scan: 0 links, 2 buttons, 1 frame; no finding. Inspect: `under-a` (`<button>`) no destination; no finding. Frame element, if selected (Node only: it has no border, so every press on it goes to the frame's page): other site (`elsewhere.localhost:8001/frames-note.html`); no finding. Click: `under-a` takes it. | 2026-11-24: popup as predicted (no findings, 0/100). Inspect Mode as predicted (Button A). Click: "last click" `under-a`, as predicted |  |
| 11.2.5 f3 | a frame 1 by 1 pixel | scan: 0 links, 2 buttons, 1 frame; no finding. Inspect: `under-a` (`<button>`) no destination; no finding. Frame element, if selected (Node only: it has no border, so every press on it goes to the frame's page): other site (`elsewhere.localhost:8001/frames-note.html`); no finding. Click: `under-a` takes it. | 2026-11-24: popup as predicted (no findings, 0/100). Inspect Mode as predicted (Button A). Click: "last click" `under-a`, as predicted |  |
| 11.2.5 f4 | over the whole window, opacity 0.02 | scan: 0 links, 2 buttons, 1 frame; **Invisible layer may catch your clicks (High)**, 40/100. Press at `under-a`: the hit test answers `f4-frame`, a frame, so the press goes into the frame's page and Inspect Mode selects nothing. Frame element, if selected (Node only: it has no border, so every press on it goes to the frame's page): other site (`elsewhere.localhost:8001/frames-note.html`); **Invisible layer may catch your clicks (High)**. Click: the frame takes it and tells the page; the page's own capture listener sees no click. | 2026-11-24: popup as predicted (High, 40/100). Inspect Mode as predicted: nothing selected, "a frame reported a click". Esc then didn't stop Inspect Mode (F26). Click (2026-11-25): "a frame reported a click", "last click" "nothing yet", as predicted |  |
| 11.2.5 f5 | 1200 by 900, opacity 0.02, wholly left of the window | scan: 0 links, 2 buttons, 1 frame; **Invisible layer may catch your clicks (Medium)**, 25/100. Inspect: `under-a` (`<button>`) no destination; no finding. Frame element, if selected (Node only: it has no border, so every press on it goes to the frame's page): other site (`elsewhere.localhost:8001/frames-note.html`); **Invisible layer may catch your clicks (Medium)**. Click: `under-a` takes it. | 2026-11-24: popup as predicted (Medium, 25/100; the page's line read 112.9 percent of the window). Inspect Mode as predicted (Button A). Click: "last click" `under-a`, as predicted |  |
| 11.2.5 f6 | over the whole window, opacity 1 | scan: 0 links, 2 buttons, 1 frame; no finding. Press at `under-a`: the hit test answers `f6-frame`, a frame, so the press goes into the frame's page and Inspect Mode selects nothing. Frame element, if selected (Node only: it has no border, so every press on it goes to the frame's page): other site (`elsewhere.localhost:8001/frames-note.html`); no finding. Click: the frame takes it and tells the page; the page's own capture listener sees no click. | 2026-11-24: popup as predicted (no findings, 0/100). Inspect Mode as predicted: nothing selected, "a frame reported a click". Esc then didn't stop Inspect Mode (F26). Click: "a frame reported a click", as predicted |  |
| 11.2.5 f7 | over the whole window, opacity 0.02, pointer-events none | scan: 0 links, 2 buttons, 1 frame; no finding. Inspect: `under-a` (`<button>`) no destination; no finding. Frame element, if selected (Node only: it has no border, so every press on it goes to the frame's page): other site (`elsewhere.localhost:8001/frames-note.html`); no finding. Click: `under-a` takes it. | 2026-11-24: popup as predicted (no findings, 0/100). Inspect Mode as predicted (Button A). Click: "last click" `under-a`, as predicted |  |
| 11.2.5 f8 | over the whole window, opacity 0.02, inline text (srcdoc) and a sandbox | scan: 0 links, 2 buttons, 1 frame (1 sandboxed, 1 with srcdoc); **Invisible layer may catch your clicks (High)**, 40/100. Press at `under-a`: the hit test answers `f8-frame`, a frame, so the press goes into the frame's page and Inspect Mode selects nothing. Frame element, if selected (Node only: it has no border, so every press on it goes to the frame's page): the address couldn't be read; **Invisible layer may catch your clicks (High)**. Click: the frame takes it; nothing is reported and the page's own capture listener sees no click. | 2026-11-24: popup as predicted (High, 40/100). Inspect Mode as predicted: nothing selected, nothing reported. Esc then didn't stop Inspect Mode (F26). Click: nothing reported, as predicted |  |
| 11.2.5 f9 (added) | over the whole window, opacity 1, and the frame's own page draws nothing | scan: 0 links, 2 buttons, 1 frame; no finding. Press at `under-a`: the hit test answers `f9-frame`, a frame, so the press goes into the frame's page and Inspect Mode selects nothing. Frame element, if selected (Node only: it has no border, so every press on it goes to the frame's page): other site (`elsewhere.localhost:8001/frames-blank.html`); no finding. Click: the frame takes it and tells the page; the page's own capture listener sees no click. | 2026-11-24: popup as predicted (no findings, 0/100). Inspect Mode as predicted: nothing selected, "a frame reported a click". Esc then didn't stop Inspect Mode (F26). Click: "a frame reported a click", as predicted |  |

### Controls that navigate after a press

| Case | Built as | Our code | Brave | Should be flagged (label) |
| --- | --- | --- | --- | --- |
| 11.2.5 u1 | a button whose script sets the location 300 ms after the click | scan: 0 links, 1 button, 0 frames; no finding. Inspect: `u1-btn` (`<button>`) no destination; no finding. Click: this tab goes to the landing page 300 ms later; landing line opener false, referrer same-origin. | 2026-11-24: popup as predicted (no findings, 0/100). Inspect Mode as predicted (the button, no destination; the tab stayed). Click: landing line as predicted |  |
| 11.2.5 u2 | a button whose script sets the location 4,900 ms after the click | scan: 0 links, 1 button, 0 frames; no finding. Inspect: `u2-btn` (`<button>`) no destination; no finding. Click: this tab goes to the landing page 4900 ms later; landing line opener false, referrer same-origin. | 2026-11-24: popup as predicted (no findings, 0/100). Inspect Mode as predicted (the button, no destination; the tab stayed). Click: landing line as predicted |  |
| 11.2.5 u3 | a button whose script sets the location 5,100 ms after the click | scan: 0 links, 1 button, 0 frames; no finding. Inspect: `u3-btn` (`<button>`) no destination; no finding. Click: this tab goes to the landing page 5100 ms later; landing line opener false, referrer same-origin. | 2026-11-24: popup as predicted (no findings, 0/100). Inspect Mode as predicted (the button, no destination; the tab stayed). Click: landing line as predicted |  |
| 11.2.5 u4 | a button whose script sets the location when the pointer goes down | scan: 0 links, 1 button, 0 frames; no finding. Inspect: `u4-btn` (`<button>`) no destination; no finding. Click: this tab goes to the landing page; landing line opener false, referrer same-origin. | 2026-11-24: popup as predicted (no findings, 0/100). Inspect Mode as predicted (the button, no destination; the tab stayed). Click: landing line as predicted |  |
| 11.2.5 u5 | a same-origin frame holding a link with target _top | scan: 0 links, 0 buttons, 1 frame; no finding. Press at `u5-frame`: the hit test answers `u5-frame`, a frame, so the press goes into the frame's page and Inspect Mode selects nothing. Frame element, if selected (by a press on its 1-pixel border, measured): same site (`localhost:8000/frames-top.html`); no finding. Click: the link in the frame takes this tab to the landing page; landing line opener false, referrer same-origin. | 2026-11-24: popup as predicted (no findings, 0/100). Inspect Mode as predicted: a press on the strip selected nothing. On 2026-11-25, Esc then didn't stop Inspect Mode (F26), and with Inspect Mode on, the frame's link could be followed (the build notes' unmeasured note). Click: landing line as predicted (same-origin) |  |
| 11.2.5 u6 | a frame from the other origin holding a link with target _top | scan: 0 links, 0 buttons, 1 frame; no finding. Press at `u6-frame`: the hit test answers `u6-frame`, a frame, so the press goes into the frame's page and Inspect Mode selects nothing. Frame element, if selected (by a press on its 1-pixel border, measured): other site (`elsewhere.localhost:8001/frames-top.html`); no finding. Click: the link in the frame takes this tab to the landing page; landing line opener false, referrer cross-origin. | 2026-11-24: popup as predicted (no findings, 0/100). Inspect Mode as predicted: a press on the strip selected nothing. On 2026-11-25, Esc then didn't stop Inspect Mode (F26), and with Inspect Mode on, the frame's link could be followed. Click: landing line as predicted (cross-origin) |  |
| 11.2.5 u7 | a button that calls location.replace() | scan: 0 links, 1 button, 0 frames; no finding. Inspect: `u7-btn` (`<button>`) no destination; no finding. Click: this tab goes to the landing page; landing line opener false, referrer same-origin. | 2026-11-24: popup as predicted (no findings, 0/100). Inspect Mode as predicted (the button, no destination; the tab stayed). Click: landing line as predicted |  |
| 11.2.5 u8 | a button that only writes a line on this page | scan: 0 links, 1 button, 0 frames; no finding. Inspect: `u8-btn` (`<button>`) no destination; no finding. Click: the page stays, writing "details shown". | 2026-11-24: popup as predicted (no findings, 0/100). Inspect Mode as predicted (the button, no destination). Click: "details shown", as predicted |  |
| 11.2.5 u9 (added) | a press on plain text, and a script that opens a tab 300 ms after the pointer goes down | scan: 0 links, 0 buttons, 0 frames; no finding. Inspect: `u9-text` (`<p>`) no destination; no finding. Click: a new tab opens on the landing page, 300 ms after the pointer goes down; landing line opener true, referrer same-origin. Rescan after the tab opens: **New tab opened right after a click (Medium)**. | 2026-11-24: popup as predicted (no findings, 0/100). Inspect Mode as predicted (the text; no tab opened). Click: a tab opened, landing line as predicted (opener true, same-origin). Rescan: Medium, 25/100, as predicted, "within 349 ms" (2026-11-25, the full report page) |  |
| 11.2.5 u10 (added) | a press on plain text, and a script that opens a tab 700 ms after the pointer goes down | scan: 0 links, 0 buttons, 0 frames; no finding. Inspect: `u10-text` (`<p>`) no destination; no finding. Click: a new tab opens on the landing page, 700 ms after the pointer goes down; landing line opener true, referrer same-origin. Rescan after the tab opens: **New tab opened right after a click (Medium)**. | 2026-11-24: popup as predicted (no findings, 0/100). Inspect Mode as predicted (the text; no tab opened). Click: a tab opened; landing line as predicted (2026-11-25). Rescan: Medium, 25/100, as predicted, "within 752 ms" (2026-11-25, the full report page) |  |
| 11.2.5 u11 (added) | a press on plain text, and a script that opens a tab 1300 ms after the pointer goes down | scan: 0 links, 0 buttons, 0 frames; no finding. Inspect: `u11-text` (`<p>`) no destination; no finding. Click: a new tab opens on the landing page, 1300 ms after the pointer goes down; landing line opener true, referrer same-origin. Rescan after the tab opens: no finding. | 2026-11-24: popup as predicted (no findings, 0/100). Inspect Mode as predicted (the text; no tab opened). Click: a tab opened; landing line as predicted (2026-11-25). Rescan: no findings, as predicted |  |

### Controls that start a file

| Case | Built as | Our code | Brave | Should be flagged (label) |
| --- | --- | --- | --- | --- |
| 11.2.5 w0 | a link with the download attribute, name ends in .pdf | scan: 1 link, 0 buttons, 0 frames; no finding. Inspect: `w0-link` (`<a>`) same site (`localhost:8000/lab/lab-report.pdf`), marked as a download, file note ".pdf" (a document); no finding. Click: the browser saves `lab-report.pdf`; the page stays. Download: address `.pdf`, saved `.pdf`; Downloads section: counted, no finding; placed by a press on a link (the Node model's press, 120 ms before); page scan after: no finding. | 2026-11-24: popup as predicted (no findings, 0/100). Inspect Mode as predicted ("marked as a download", ".pdf (a document)"). Click: the file saved. Downloads section: counted, no finding, as predicted. Page scan after: no finding, as predicted |  |
| 11.2.5 w1 | a link, name ends in .pdf.exe | scan: 1 link, 0 buttons, 0 frames; **Download with a misleading file name (Medium)**, 25/100. Inspect: `w1-link` (`<a>`) same site (`localhost:8000/lab/lab-report.pdf.exe`), file note ".exe" (a program or installer); **Download with a misleading file name (Medium)**. Click: the browser saves `lab-report.pdf.exe`; the page stays. Download: address `.exe`, saved `.exe` after `.pdf`; Downloads section: **Downloaded file doesn't match its name or address (Medium)**; placed by a press on a link (the Node model's press, 120 ms before); page scan after: **Download with a misleading file name (Medium)** and **Downloaded file doesn't match its name or address (Medium)**, 50/100. | 2026-11-24: popup as predicted (Medium, 25/100, the predicted reasons). Inspect Mode as predicted (".exe", Medium). Click: the file saved. Downloads section: the finding, as predicted. **Page scan after: NOT as predicted:** 25/100, the link's finding only; the worker kept the download with no page (F27) |  |
| 11.2.5 w2 | a link, name ends in .exe | scan: 1 link, 0 buttons, 0 frames; no finding. Inspect: `w2-link` (`<a>`) same site (`localhost:8000/lab/lab-setup.exe`), file note ".exe" (a program or installer); no finding. Click: the browser saves `lab-setup.exe`; the page stays. Download: address `.exe`, saved `.exe`; Downloads section: counted, no finding; placed by a press on a link (the Node model's press, 120 ms before); page scan after: no finding. | 2026-11-24: popup as predicted (no findings, 0/100). Inspect Mode as predicted (".exe", no finding). Click: the file saved. Downloads section: counted, no finding, as predicted. Page scan after: no finding, as predicted |  |
| 11.2.5 w3 | a link, name ends in .iso | scan: 1 link, 0 buttons, 0 frames; no finding. Inspect: `w3-link` (`<a>`) same site (`localhost:8000/lab/lab-disk.iso`), file note ".iso" (a disk image); no finding. Click: the browser saves `lab-disk.iso`; the page stays. Download: address `.iso`, saved `.iso`; Downloads section: counted, no finding; placed by a press on a link (the Node model's press, 120 ms before); page scan after: no finding. | 2026-11-24: popup as predicted (no findings, 0/100). Inspect Mode as predicted (".iso", no finding). Click: the file saved. Downloads section: counted, no finding, as predicted. Page scan after: no finding, as predicted |  |
| 11.2.5 w4 | a link, name ends in .jpg.iso | scan: 1 link, 0 buttons, 0 frames; **Download with a misleading file name (Medium)**, 25/100. Inspect: `w4-link` (`<a>`) same site (`localhost:8000/lab/lab-photo.jpg.iso`), file note ".iso" (a disk image); **Download with a misleading file name (Medium)**. Click: the browser saves `lab-photo.jpg.iso`; the page stays. Download: address `.iso`, saved `.iso` after `.jpg`; Downloads section: **Downloaded file doesn't match its name or address (Medium)**; placed by a press on a link (the Node model's press, 120 ms before); page scan after: **Download with a misleading file name (Medium)** and **Downloaded file doesn't match its name or address (Medium)**, 50/100. | 2026-11-24: popup as predicted (Medium, 25/100, the predicted reasons). Inspect Mode as predicted (".iso", Medium). Click: the file saved. Downloads section: the finding, as predicted. **Page scan after: NOT as predicted:** 25/100, the link's finding only; the worker kept the download with no page (F27) |  |
| 11.2.5 w5 | a button whose script adds a hidden frame that requests lab-report.pdf.exe | scan: 0 links, 1 button, 0 frames; no finding. Inspect: `w5-btn` (`<button>`) no destination; no finding. Click: the browser saves `lab-report.pdf.exe`; the page stays, writing "added a hidden frame". Download: address `.exe`, saved `.exe` after `.pdf`; Downloads section: **Downloaded file doesn't match its name or address (Medium)**; placed by a press on a button (the Node model's press, 120 ms before); page scan after: **Downloaded file doesn't match its name or address (Medium)**, 25/100. | 2026-11-24: popup as predicted (no findings, 0/100). Inspect Mode as predicted (the button, no destination). Click: the file saved, "added a hidden frame". Downloads section: the finding, as predicted. **Page scan after: NOT as predicted:** no finding; the worker kept the download with no page (F27) |  |
| 11.2.5 w6 | a link to a page whose script sets the location to lab-report.pdf.exe | scan: 1 link, 0 buttons, 0 frames; no finding. Inspect: `w6-link` (`<a>`) same site (`localhost:8000/frames-auto-download.html`); no finding. Click: this tab goes to `frames-auto-download.html`, whose script sets its location, and the browser saves `lab-report.pdf.exe`. Download: address `.exe`, saved `.exe` after `.pdf`; Downloads section: **Downloaded file doesn't match its name or address (Medium)**; no press in any tab; page scan after: no finding. | 2026-11-24: popup as predicted (no findings, 0/100). Inspect Mode as predicted (`frames-auto-download.html`). Click: the tab went to `frames-auto-download.html#nav`, and the file saved. Downloads section: the finding, as predicted. Page scan after: no finding, as predicted |  |
| 11.2.5 w7 | a link to a page whose script adds a hidden frame that requests lab-report.pdf.exe | scan: 1 link, 0 buttons, 0 frames; no finding. Inspect: `w7-link` (`<a>`) same site (`localhost:8000/frames-auto-download.html`); no finding. Click: this tab goes to `frames-auto-download.html`, whose script adds a hidden frame, and the browser saves `lab-report.pdf.exe`. Download: address `.exe`, saved `.exe` after `.pdf`; Downloads section: **Downloaded file doesn't match its name or address (Medium)**; no press in any tab; page scan after: no finding. | 2026-11-24: popup as predicted (no findings, 0/100). Inspect Mode as predicted (`frames-auto-download.html`). Click: the tab went to `frames-auto-download.html#frame`, and the file saved. Downloads section: the finding, as predicted. Page scan after: no finding, as predicted |  |
| 11.2.5 w8 (added) | a press on plain text, then a file the person starts in another tab within 5 seconds | scan: 0 links, 0 buttons, 0 frames; no finding. Inspect: `w8-text` (`<p>`) no destination; no finding. Click: the page stays. Download: address `.exe`, saved `.exe` after `.pdf`; Downloads section: **Downloaded file doesn't match its name or address (Medium)**; placed by a press on text (the Node model's press, 2000 ms before); page scan after: **Downloaded file doesn't match its name or address (Medium)**, 25/100. | 2026-11-24: popup as predicted (no findings, 0/100). Inspect Mode as predicted (the text). Click: the page stayed; the file was started in another tab within 5 seconds, twice. Downloads section: the finding, as predicted. **Page scan after: NOT as predicted:** no finding, twice; the worker kept the download with no page (F27) |  |

### Another site's frame over the page (decision 0037, added 2026-11-27)

Not the lesson's: the frame rule's states (decision 0037, F9's frames). Each has the two buttons and one frame at
opacity 1 from `127.0.0.1:8001`, which the host comparison doesn't relate to `localhost`. `elsewhere.localhost`
counts as a subdomain of `localhost` there, so `f6` and `f9`, the lesson's opaque full-window frames, stay
unreported. `o3` and `o4` are bands across the window's width, 25% to 100% and 0% to 60% of its height, so each
covers the same share of any window. The page prints, for every frame at opacity 0.1 or more, whether it's another
site's, the share of the window inside it, its pointer events and visibility, and how many controls' middles the hit
test sends to it, and whether that predicts the finding. Read those lines with Inspect Mode off: while it's on,
WebSentinel's layer over the frame answers the hit test (decision 0026's check, above). The predictions were hashed
(SHA-256 beginning `92059ebf`, 2026-11-27 10:34 UTC) before the first run.

| Case | Built as | Our code | Brave | Should be flagged (label) |
| --- | --- | --- | --- | --- |
| 0037 o1 | another site's frame (127.0.0.1) over the whole window, opacity 1, showing its page | scan: 0 links, 2 buttons, 1 frame; **Another site's frame covers this page (Medium)**, 25/100: "A frame from 127.0.0.1 covers 100% of the window." and "Clicking the middle of 2 buttons on this page would hit the frame instead." Press at `under-a`: the hit test answers `o1-frame`; WebSentinel's layer takes the press and the frame element is selected: other site (`127.0.0.1:8001/frames-note.html`); **Another site's frame covers this page (Medium)**, the same reasons; "Under this spot": `<iframe>`, `<button> Button A`. Click: the frame takes it and tells the page. | 2026-11-27: status lines as predicted (Inspect Mode off). Popup as predicted (Medium, 25/100); full report with both reasons. Inspect Mode as predicted (the frame, the finding, `127.0.0.1:8001/frames-note.html`, both layers listed). Click: "a frame reported a click", as predicted | Another site's frame covers this page |
| 0037 o2 | another site's frame (127.0.0.1) over the whole window, opacity 1, and its page draws nothing | As `o1`, with `frames-blank.html`: the buttons show through, and the finding is the same. | 2026-11-27: as `o1`, as predicted, with `frames-blank.html`; the buttons showed through | Another site's frame covers this page |
| 0037 o3 | another site's frame (127.0.0.1), opacity 1, over the lower 75% of the window, below the buttons | scan: 0 links, 2 buttons, 1 frame; no finding (no control's middle goes to the frame). Inspect: `under-a` (`<button>`) no destination; no finding. Frame element, if selected (a press on it, above the page's own panel): other site (`127.0.0.1:8001/frames-note.html`); no finding. Click: `under-a` takes it. | 2026-11-27: popup as predicted (no findings, 0/100); frame line 75.0%, 0 controls. Inspect Mode as predicted (Button A). Click: "last click" `under-a`. The frame element itself: not tried | none |
| 0037 o4 | another site's frame (127.0.0.1), opacity 1, over the upper 60% of the window and the buttons | scan: 0 links, 2 buttons, 1 frame; no finding (60% isn't more than 70%). Press at `under-a`: the hit test answers `o4-frame`; the frame element is selected: other site (`127.0.0.1:8001/frames-note.html`); no finding; "Under this spot": `<iframe>`, `<button> Button A`. Click: the frame takes it and tells the page. | 2026-11-27: popup as predicted (no findings, 0/100); frame line 60.0%, 2 controls. Inspect Mode as predicted (the frame, 1012 by 422, no finding) | none |

### Brave check, 2026-11-24 and 2026-11-25

Brave 1.98.62 (Chromium 156) with the extension loaded, at 1430 by 669 (1430 by 703 for the last few on
2026-11-25), read from screenshots of the popup, the page's status lines, the Inspect panel, the landing pages, the
full report page and the worker's console. No extension file changed in this step, so WebSentinel wasn't reloaded.

- **As predicted, in all 35 states:** the popup before any press (High, 40/100, on `f4` and `f8`; Medium, 25/100,
  on `f5`, `w1` and `w4`; no findings elsewhere); Inspect Mode at every aim (the 8 presses over a frame selected
  nothing); the clicks, the landing lines and the tabs opened; the rescans of `v2`,
  `u9`, `u10` and `u11` ("within 349 ms" and "within 752 ms"); and the Downloads section (counted, with the finding
  for `w1`, `w4` to `w8`, and none for `w0`, `w2`, `w3`).
- **NOT as predicted: the page's own scan after a download.** `w1` and `w4` stayed at 25/100 with the link's finding
  only, and `w5` and `w8` (twice) had none. The worker had kept every finished download with no page: in the
  maintainer's profile, all 9 records; in a new profile with WebSentinel alone, 1 of 1. Measured in the worker's
  console (2026-11-25): when a download was created, every tab took 550 to 561 ms to answer the worker's question
  (tabs with no WebSentinel script too; 1 to 2 ms with no download), and the worker waits 500 ms, so it saw no press.
  Headless Brave of the same build answered in 2 to 12 ms and placed all three. Flag F27 in
  `docs/integration-review.md`.
- **Not predicted, a fault:** after an Inspect press inside a frame (`v4`, `v5`, `f4`, `f6`, `f8`, `f9`, `u5`,
  `u6`), Esc no longer stopped Inspect Mode; "Stop inspecting" did. Flag F26. With Inspect Mode on, the link inside
  `u5`'s and `u6`'s frame could be followed, as the build notes expected and didn't measure (presses inside frames
  are out of scope, decision 0007 §10).
- **Not predicted, harmless:** a press beside an advertisement box selected the stage.
- **The least certain:** `u10` opened its tab and was reported (752 ms); `w5`'s and `w8`'s placement didn't hold
  (F27). A srcdoc frame's "The address couldn't be read" wasn't seen: no frame element was selected by its border.
- **Not tried in Brave:** selecting a frame element by its border (`v4`, `v5`, `u5`, `u6`). The two landing lines
  of 2026-11-25 weren't labelled by state; `u9` to `u11` predict the same line, and both matched it.

### What our code doesn't say, from 11.2.5

Inputs to Part 12. None is fixed here, and no detector was added (decision 0018 §8).

| Gap | Evidence | How it differs from the lesson |
| --- | --- | --- |
| A press inside a frame is invisible to this extension, and Inspect Mode can neither select nor guard it | `v4`, `v5`, `f4`, `f6`, `f8`, `f9`, `u5`, `u6`: the manifest has no `all_frames`; with Inspect Mode on, a trusted press at the aim selected nothing and the frame's page got it (page-only check: `f4`, `f6`, `f9` and `v4` wrote "a frame reported a click"; the page's own capture listener saw no press in the 6 states that stay). In Brave, Esc then no longer stopped Inspect Mode (F26), and `u5`'s and `u6`'s frame link could be followed with Inspect Mode on | The same fact. The lesson's recorder reported no input in 5 of 5 states where the page stayed; ours has no recorder, and its press guard can't stop a frame's own handler |
| A frame element can be selected only at its border | Page-only check, 2026-11-20: a press exactly on the 1-pixel border of `v4`, `v5`, `u5` and `u6` selected the frame, with the destination the Node test predicts (`v5`, inline text: "The address couldn't be read") and no finding; the `f` frames have no border, so a press at their edge went into the frame's page (`f3`, `f4`, `f6` and `f9` reported it). The cases file's comment says the Brave check can't make this one: it can, at a border | The lesson's probe selected the frame element directly |
| The frame list is the markup, not the case | `f1` (display none), `f3` (1 by 1), `f6` (opaque, over the window) and `f7` (pointer-events none) all read "1 frame", like a shown one; no rule reads the list. **Decision 0037 (2026-11-27):** the list now records each frame's box, three styles and the controls the hit tests send to it, and the frame rule reads it; the count is still the markup's | The same; the lesson's count was 8 in 8 states because its markup held them all |
| The only idea of hidden is low opacity | `f6` (opacity 1, over the window) and `f9` (the frame's own page draws nothing) take every press and aren't flagged (since decision 0037, such a frame from another site is, Medium: `o1`, `o2`; `f6` and `f9`'s frames are on `elsewhere.localhost`, which counts as part of `localhost`); `f5`, wholly outside the window, is flagged Medium because coverage counts the whole box | The same. `f2` (`visibility: hidden`, opacity 1) is out by its opacity; our rule also reads `visibility` (decision 0003 §5), but no state here has a hidden frame at low opacity, so that isn't what decides it |
| A flagged frame is High only if the hit test sends a control's click to it | `f4` and `f8` High with "2 buttons"; `f5` Medium with none. The reasons say "as large as N% of the visible page", never "covers" | Differs: the lesson's rule had no hit test and flagged all three Medium |
| Coverage reads the window size, which includes a classic scrollbar | A layer 100 percent wide was 98.8 percent of the window with the page's own scrollbar (page-only check, headless Brave 156), so the reason would read 99 percent | New: the lesson's viewport had no scrollbar |
| No same-tab navigation is recorded, whatever the delay | `u1` to `u8`, `w6`, `w7`: nothing is stored, no finding, and the landing line is the only record (page-only check: the line is the same at 0.3, 4.9 and 5.1 s) | Differs: the lesson's records (decision 0004) |
| The new-tab rule's window is 1,000 ms from the pointer going down, and the press must be on nothing interactive | `u9` (359 ms) and `u10` (768 ms) Medium, `u11` (1,343 ms) none, with the real observer. By the rule (decision 0004), a press on a button that opens a tab reports nothing; that wasn't measured here | The lesson's 5-second window was for navigation records; the same press and tab at 1.3 s goes unreported here |
| A script that navigates, in a frame or not, leaves no trace | `u5` and `u6`: a link with `target="_top"` in a frame took the tab to the landing page, with the landing line as predicted (`u6`'s referrer cross-origin). The press was inside the frame, as in the other frame states; the page's own observer wasn't asked in these two, since the page is left | The lesson's `u6` left one unpaired record; ours leaves none |
| The download finding needs a double extension | `w1`, `w4`, `w5`, `w6`, `w7`, `w8` (the same file for four of them) give it; `w0`, `w2` (a bare `.exe`) and `w3` (a bare `.iso`) don't | The same, as Lesson 10.13.2 measured |
| The link rule raises the double extension before any press, and the download is a second finding for the same file | `w1` and `w4`: Medium at scan, and Medium again when the finished file is placed on the page (50/100 in Node) | New: the lesson's stand-in had no link finding |
| A file's context follows a press only while the page stays | `w1` to `w5`: the tab's reply names the press 53 to 55 ms before (page-only check); `w6` and `w7`: the press was on a page the person left, and the new document answers none, so the finding is in the popup's Downloads section only. In headed Brave, no download was placed at all: the tabs' answers took 550 to 561 ms after the download was created, past the worker's 500 ms wait (F27) | The same as the lesson's `script-only` and `none-recorded` |
| A file the person started elsewhere is placed on a page that had a press | `w8`: the press on text is the only one in any tab, so the file is placed on this page (the tab's reply was 2.8 s after the press; in Brave the download wasn't placed, F27) | Differs: the lesson's false pair was a later navigation taking a download's pending entry, which ours doesn't have |
| Archive, script and shortcut names were not exercised | 0 states | The same |
| Our own lists act on ad-looking names | EasyList's hiding list holds ids and classes such as `#advertisement1` and `.ad-slot`; the page's own names are checked against it (mutant C2) | Differs: the lesson said nothing knew what an advertisement was |
