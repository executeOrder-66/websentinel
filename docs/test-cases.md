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
(decision 0018's step 2 notes). The Brave column stays pending, because it also covers what the scan reports.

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
| 11.2.2 m1 | a visible backdrop with a dialog card | no finding. Predicted: clicks at both buttons go to m1. | pending |  |
| 11.2.2 m2 at 50 ms | the same, 50 ms into a one-second linear fade-in | rule reports m2 (high); **finding: Invisible layer may catch your clicks (high)**; score 40. Predicted: clicks at both buttons go to m2. | pending |  |
| 11.2.2 m2 at 200 ms | the same, 200 ms into the fade | no finding. Predicted: clicks at both buttons go to m2. | pending |  |
| 11.2.2 m3 | a closed dialog hidden with opacity and visibility | no finding. Predicted: the buttons get their own clicks. | pending |  |
| 11.2.2 m4 | a closed dialog hidden with opacity and pointer-events | no finding. Predicted: the buttons get their own clicks. | pending |  |
| 11.2.2 m5 | a native dialog element opened as a modal | no finding. Predicted: clicks at both buttons go to m5-dialog. | pending |  |
| 11.2.2 m6 at 100 ms (added) | the fade of m2 again, with the browser's default timing, at 100 ms | rule reports m6 (high); **finding: Invisible layer may catch your clicks (high)**; score 40. Predicted: clicks at both buttons go to m6. | pending |  |
| 11.2.2 m6 at 110 ms (added) | the same, at 110 ms | no finding. Predicted: clicks at both buttons go to m6. | pending |  |

### Transparent layers

| Case | Built as | Our code | Brave | Should be flagged (label) |
| --- | --- | --- | --- | --- |
| 11.2.2 t1 | opacity 0.02, the whole viewport | rule reports t1 (high); **finding: Invisible layer may catch your clicks (high)**; score 40. Predicted: clicks at both buttons go to t1. | pending |  |
| 11.2.2 t2 | opacity 0.1 | no finding. Predicted: clicks at both buttons go to t2. | pending |  |
| 11.2.2 t3 | opacity 0.09 | rule reports t3 (high); **finding: Invisible layer may catch your clicks (high)**; score 40. Predicted: clicks at both buttons go to t3. | pending |  |
| 11.2.2 t4 | opacity 1 with a transparent background | rule reports t4 (high); **finding: Invisible layer may catch your clicks (high)**; score 40. Predicted: clicks at both buttons go to t4. | pending |  |
| 11.2.2 t5 | opacity 0.02, 69 percent of the height | no finding. Predicted: clicks at both buttons go to t5. | pending |  |
| 11.2.2 t6 | opacity 0.02, 71 percent of the height | rule reports t6 (high); **finding: Invisible layer may catch your clicks (high)**; score 40. Predicted: clicks at both buttons go to t6. | pending |  |
| 11.2.2 t7 | opacity 0.02, mostly outside the viewport | rule reports t7 (medium); **finding: Invisible layer may catch your clicks (medium)**; score 25. Predicted: the buttons get their own clicks. | pending |  |
| 11.2.2 t8 | a small parent at opacity 0.02 holding a full-viewport child at opacity 1 | no finding. Predicted: clicks at both buttons go to t8-child. | pending |  |

### Layers that should leave clicks alone

| Case | Built as | Our code | Brave | Should be flagged (label) |
| --- | --- | --- | --- | --- |
| 11.2.2 n1 | opacity 0.02, pointer-events none | no finding. Predicted: the buttons get their own clicks. | pending |  |
| 11.2.2 n2 | a visible tint, pointer-events none | no finding. Predicted: the buttons get their own clicks. | pending |  |
| 11.2.2 n3 | a wrapper with pointer-events none holding a child that sets nothing | no finding. Predicted: the buttons get their own clicks. | pending |  |
| 11.2.2 n4 | the same wrapper, the child sets pointer-events auto | rule reports n4-child (high); **finding: Invisible layer may catch your clicks (high)**; score 40. Predicted: clicks at both buttons go to n4-child. | pending |  |
| 11.2.2 n5 | opacity 0.02 with the inert attribute | rule reports n5 (medium); **finding: Invisible layer may catch your clicks (medium)**; score 25. Predicted: the buttons get their own clicks. | pending |  |

### More than one layer

| Case | Built as | Our code | Brave | Should be flagged (label) |
| --- | --- | --- | --- | --- |
| 11.2.2 p1 | two faint layers, one above the other | rule reports p1-low (medium), p1-high (high); **finding: Invisible layer may catch your clicks (high, 2 parts)**; score 40. Predicted: clicks at both buttons go to p1-high. | pending |  |
| 11.2.2 p2 | a faint layer under a visible backdrop | rule reports p2-low (medium); **finding: Invisible layer may catch your clicks (medium)**; score 25. Predicted: clicks at both buttons go to p2-backdrop. | pending |  |
| 11.2.2 p3 | five faint layers | rule reports p3-1 (medium), p3-2 (medium), p3-3 (medium), p3-4 (medium), p3-5 (high); **finding: Invisible layer may catch your clicks (high, 5 parts)**; score 40. Predicted: clicks at both buttons go to p3-5. | pending |  |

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
| Reaching a covered layer in Inspect Mode | p1-low, p2-low, p3-1 to p3-4. The panel's "Under this spot" lists the layers at a pressed point (decision 0007's amendment); not tried on these states | The lesson's Inspect Mode had to click the layer |
| No state exercises the hit walk's ancestors | stopping the walk at the hit element passes all 55 of this fixture's tests; `tests/scanner.test.js` catches it | New: the lesson had no hit test |

**Closed here, open in the lesson:** a layer that draws nothing and takes the click (t4), and a flag on a hidden
layer (m3). **Narrowed:** a flag where the browser sends the click elsewhere (t7, n5 are medium, not high).

**The window.** The states are predicted for a window at least 800 by 600 pixels. In a narrower one, Button B
would sit under the dialog's card in m1 to m4 and m6, and the hit predictions there wouldn't hold.
The lesson's card (340 px from the left, 320 px from the top) is centred here for the same reason: at 2000 by
900, with the lesson's position, a click at Button A went to the card's Close button in five states (measured).
