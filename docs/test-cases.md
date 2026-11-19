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

### New-tab links set by a base element

| Case | Built as | Our code | Brave | Should be flagged (label) |
| --- | --- | --- | --- | --- |
| 11.2.1 m1 | link with no target under `<base target="_blank">` | same-origin; no target in the record; no finding | new tab: no opener, same-origin. As predicted |  |
| 11.2.1 m2 | target `_self` under the same base | same-origin; target `_self`; no finding | not tried |  |
| 11.2.1 m3 (added) | other origin, no target, rel `opener`, under the same base | cross-origin; no target in the record; rel `opener`; no finding | new tab: **opener**, cross-origin. As predicted |  |

### Shortened address simulation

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
| The opener rule matches only the exact `_blank` | n13: Brave gave the new tab an opener (2026-11-14), and no finding | The lesson had no opener rule |
| A named target keeps the opener with no `rel` | n14: Brave gave the new tab an opener (2026-11-14), and no finding | The lesson measured it same-origin (n05) |
| The opener rule reads the link's own `target`, not the effective one | m3 under `<base target="_blank">`: no target in the record, and Brave gave the new tab an opener (2026-11-14). The press observer does resolve the effective target (decision 0004) | The lesson recorded no `rel` at all |
| A tab opened by a script has no link record | n11 | The same |
| No signal for a shortened address, and no resolution | s1 to s4. Scanning made no request to a route (the server's log, 2026-11-14); only a click did | The same |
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
