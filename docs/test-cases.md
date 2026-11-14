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
