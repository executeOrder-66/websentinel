# WebSentinel — Controlled Test Environment Phase

**Date:** 2026-11-03
**Status:** Accepted 2026-11-03 by the maintainer ("approve"), as drafted:
brand names kept as link text only, `tests/serve.js` on all pages, and the
scenario pages one lesson at a time.

**Why this is a decision of its own.** Chapter 11 ("Controlled Test
Environment") is six Foundation lessons:
- **Lesson 11.1.1** builds a local test environment: a folder of pages, a
  server that keeps them on this machine, and a guard that no page points
  anywhere it shouldn't;
- **Lessons 11.2.1 to 11.2.5** build scenario pages for links, overlays,
  deceptive controls, forms and notification wording, then advertisements,
  frames, navigation and downloads.

Each scenario lesson runs its pages against the course's code, with
predictions written first and mutants to show the tables can fail. Each
ends with a table of what the extension doesn't say, kept for Part 12's
evaluation.

The lessons change no extension file, and neither would this phase. But
this repository already has a test folder, 14 fixture pages with their
Node tests (`tests/fixtures/`), and its own rules. So adapting the chapter
means choosing what to adopt. Reading the lessons against our fixtures
also found a problem in the fixtures themselves (§2).

---

## 1. What carries over, and what's already here

| The lessons build | Here |
| --- | --- |
| Pages beside the extension, never inside it (11.1.1 §1) | **Already so:** `tests/fixtures/`, a sibling of `extension/` |
| A destination guard over every page (11.1.1 §2) | **Not here.** §2 shows why it's needed |
| A server bound to loopback (11.1.1 §4) | **Here, as a command:** `python3 -m http.server 8000 --bind 127.0.0.1` |
| The same server checking the `Host` header, with a second origin on port 8001 and `Cache-Control: no-store` (11.1.1 §4, 11.2.1 §5) | **Not here.** Our second "site" is a `*.localhost` name on the same port |
| Expected values written before the run | **Already so:** each fixture's Node test runs the real code, and each page states its predictions (decision 0016's fixture checks them) |
| Mutants that show a table can fail | **Already so,** for every phase |
| Scenario pages, 173 states in all (45 link records, 22 overlay, 28 control, 45 form and wording, 33 frame and download) | **Partly here:** smoke, base, overlay, inspect, new-tab, notification, download and release fixtures cover many (§4) |
| A "what the extension doesn't say" table per lesson | **Partly here:** the integration review's register (decision 0016) |

**Many of the lessons' gaps are the course's, not ours:**
- the course's Inspect Mode has no button, and its scans make no findings;
- it doesn't observe notification requests;
- it records same-tab navigations, which this extension doesn't (decision
  0004).

**Our rules also differ** where the lessons measure the course's:
- the form rule compares sites, not origins;
- a `visibility: hidden` layer isn't flagged (decision 0003 §5);
- a layer that draws nothing counts, when the hit test confirms it (§5a);
- the press guard is registered at `document_start`.

So each scenario page here must be predicted from our code, not copied from
the lesson's tables.

---

## 2. What the lessons' guard finds in our fixtures

Lesson 11.1.1 §2's guard was run, as a scratch script, over
`tests/fixtures/` on 2026-11-03. Leaving out non-network addresses
(`brave://`, `chrome-extension://`) and a template filled with
`*.localhost` names, it found these real-world destinations:

| Fixture | Address | What it's there for |
| --- | --- | --- |
| `smoke-page.html` | `https://example.com/…` (5 links and a form action) | ordinary cross-origin links, `:443`, a form |
| `smoke-page.html` | `https://a.b.c.d.e.f.example.com/`, `https://this-is-…example.com/` | the deep and long hostname signals |
| `smoke-page.html` | `https://xn--80ak6aa92e.com/login` | the punycode signal, using a real `.com` lookalike name |
| `smoke-page.html` | `http://192.168.1.5:8080/…` | the numeric-address signal, using a home-network address |
| `smoke-page.html` | `https://chase.com/login` as **link text**, going to `evil.example` | the text-mismatch rule |
| `dashboard-page.html`, `report-page.html` | `https://example.org/sign-in` | the destination of a "paypal.com" link |
| `inspect-cases.js` | `https://192.0.2.10:8443/…`, `https://example.net/offer` | an IP link and a button inside a link |
| `scan-report-cases.js` | `http://192.168.0.1:8080/admin` | the numeric address, a common router address |
| `hiding-benchmark.html` | `https://example.com/item/…`, built at run time | the hiding benchmark's links |

**Why it matters:**
- **No scan requests these;** only a click or a submit would.
- **Several are a real server someone else runs.** Lesson 11.1.1 §2 warns
  that `example.com`, `.org` and `.net` are answered by IANA's server, so
  a click sends it a real request.
- **The two `192.168.` addresses are on your own home network,** where a
  click reaches a device, often the router.
- **`xn--80ak6aa92e.com`** is a real `.com` lookalike name, which the lesson
  puts under "Never".

**The fix:** each address moves to a reserved name, and each fixture's test
must still give the same results:
- `example.com/org/net` become `*.example` or `*.test` names;
- the punycode case uses `xn--80ak6aa92e.test`;
- the numeric cases use `127.0.0.1` with a port nothing listens on;
- the long and deep hostnames are rebuilt under `.example` and checked
  against their signals' thresholds.

**Brand names as link text stay.** "paypal.com" and "chase.com", as the
words a link shows, are exactly what the text-mismatch rule looks for. Its
list of top-level domains is IANA's, which has no `.test` or `.example`.
So the real brand name stays as text only, never as an address, and the
guard is told which text is allowed. This is the one place this proposal
keeps a real name, and it's for you to approve.

---

## 3. The test environment (Lesson 11.1.1, adapted)

1. **A destination guard as a committed test,**
   `tests/fixture-destinations.test.js`. Over every file in
   `tests/fixtures/`, every `scheme://host` and `//host` must be one of:
   - `localhost`, `127.0.0.1`, or a name ending in `.localhost`, `.test`,
     `.example` or `.invalid` (the lesson's allow-list);
   - a non-network address: `brave://`, `chrome://`,
     `chrome-extension://`, `about:`, `mailto:`.

   **Two differences from the lesson:**
   - a user name before the host is allowed only on a reserved host. The
     release fixture's credentials link exists to show the scanner drops
     them;
   - link text naming a real brand, as in §2, is listed by file and
     phrase.

   As the lesson says, the guard can't see an address built at run time.
   Its seeded defects are tested first.
2. **A served environment,** `tests/serve.js`, replacing the
   `python3 -m http.server` command on all 14 pages, the README and
   `CLAUDE.md`. It does what Lesson 11.1.1 §4 and 11.2.1 §5's `serve.py`
   does:
   - serves `tests/fixtures/` on `127.0.0.1` only, on port 8000 and port
     8001 (a second origin);
   - answers only a `Host` of `localhost`, `127.0.0.1` or a `*.localhost`
     name, with the right port;
   - stays inside the folder;
   - sends `Cache-Control: no-store`.

   **Two changes from the lesson's:**
   - **Node, not Python:** this repository's tools and tests are Node, so
     its tests can start the server and check it;
   - **the `Host` check comes first for every method.** The lesson measured
     that its server answered any POST with 501 before checking the `Host`
     (11.2.4 §1).

   It has no redirect routes yet; they come with the link pages (§4).
3. **A note on `file://`.** Brave's Details page for WebSentinel shows
   "Allow access to file URLs" switched on, as Lesson 11.1.1 §5 measured in
   Chromium. So the content scripts run on a page opened from disk. That's
   recorded in the release's limitations, and the fixtures stay served.

---

## 4. The scenario pages (Lessons 11.2.1 to 11.2.5), one lesson at a time

The lessons' pages hold 173 states. Many already exist in our
fixtures, and the rest must be predicted from our code. **I recommend one
lesson per step**, each its own small phase with a Brave check, in this
order:

| Step | Lesson | What's new for us | Already covered by |
| --- | --- | --- | --- |
| 1 | 11.2.1 links | named targets, `_BLANK`, `<base target>`, a label naming another address under a non-TLD host, a local short-link redirect (`go.localhost`, a fixed route table the server checks against the guard) | `smoke-page`, `base-page`, `new-tab-page` |
| 2 | 11.2.2 overlays | `inert`, a layer mostly off-screen, opacity on a parent, a fade-in, the native `<dialog>`, stacked layers | `overlay-page`, `inspect-page ?overlay` |
| 3 | 11.2.3 controls | "Download", play and close controls built five ways, role-based controls, a veil over a small control | `inspect-page`, `download-page` |
| 4 | 11.2.4 forms and wording | `formaction`, image inputs, an outside button, a `fetch` sender, field declarations, the Allow rule's limits (depth, 600 characters, `::after`) | `smoke-page`, `clobber-page`, `notification-page`, `release-page` |
| 5 | 11.2.5 ads, frames, downloads | frames hidden eight ways, a click inside a frame, delayed navigations, double extensions | `download-page`, `new-tab-page` |

**Each step adds:**
- one fixture page with its Node test, which predicts every state from the
  real code;
- the cases' rows in a new `docs/test-cases.md`;
- the step's gap rows.

**`docs/test-cases.md` is our version of the course's Test Case
Registry.** One row per case, with how it's built, what our code does, and
an empty "should be flagged" column that Part 12 fills, as the registry
leaves it.

---

## 5. Hard boundaries, data and permissions

1. **Secrets:** no change. The scenario pages keep using markers made of
   letters only, and their tests search every store and report for them.
2. **Local only:** this phase *strengthens* it for the test environment:
   - no fixture links anywhere but this machine or a name that can't be
     registered;
   - the server answers only local names.
3. **Minimum data and permissions:** no extension file changes, and no
   permission is added.
4. **Claims:** the scenario pages are labelled fictional, and their wording
   describes markup, never intent, as the lessons require.

---

## 6. Testing

- **The guard:** seeded defects first, some caught and some not, the
  lesson's list:
  - caught: a real address in `href`, `src`, `srcset`, `action`, CSS
    `url()` and a script string; a user name; an upper-case scheme;
    `ws://`;
  - not caught: a split string.

  Then the guard runs over every fixture.
- **The fixtures after §2's changes:** every fixture test passes unchanged,
  and the guard passes.
- **The server:** started by its test on spare ports. Checks:
  - the three kinds of allowed `Host` answer;
  - five bad ones get 403, for GET and POST alike;
  - five encodings of `..` get 404;
  - every answer says `no-store`;
  - the listener is bound to `127.0.0.1`.
- **Mutation checks** on the guard's allow-list and the server's checks.
- **Brave:**
  - serve with `node tests/serve.js`;
  - run one step of each of three fixtures whose addresses changed;
  - open `http://elsewhere.localhost:8001/release-page.html` to show the
    second origin.

---

## 7. Alternatives

- **B, keep `python3 -m http.server`** and add only the guard. It's less
  churn, but it leaves no second origin and no `Host` check, which the
  scenario pages need.
- **C, the lesson's Python `serve.py` as printed.** It works, but our
  tests couldn't run it without Python, and it skips the `Host` check on a
  POST.
- **D, all five scenario lessons in one phase.** That would mean 173 states
  and one very long Brave check. One lesson per step keeps each
  check short.
- **E, port the course's pages as they are.** Their expected values come
  from the course's code, not ours, so about half the rows would be wrong
  here.

---

## 8. Still out of scope

- Any change to the extension. Gaps found go to the register and Part 12,
  as the lessons have it.
- Labels in `docs/test-cases.md` ("should be flagged"), which are Part
  12's.
- A real shortening service, ad network, brand page or program file. The
  download names stay one-line text files written by a script, as in
  Lesson 11.2.5.

---

## Build notes, Stage 1 (§2 and §3), 2026-11-03

- **§2's moves, as built:**
  - `example.com`, `.org` and `.net` became `other.example`,
    `partner.example`, `shop.example` and `evil.example`;
  - the punycode case is `xn--80ak6aa92e.test`;
  - the three numeric cases (`192.168.1.5`, `192.0.2.10`, `192.168.0.1`)
    are `127.0.0.1` with ports 8080 and 8443, where nothing listens;
  - the deep hostname is `a.b.c.d.e.f.g.example` (8 labels, as before);
    the long one keeps its first label under `.example`, 63 characters
    where the signal needs over 50.

  Each still trips exactly its one signal, checked by a new test in
  `tests/smoke-page.test.js`.
- **Two smoke-page controls moved out, not renamed:** "www.example.com" and
  "google.com" (to `mail.google.com`). Each needs a real site name on both
  sides, as link text and as the address, and no reserved name passes the
  text-mismatch rule's IANA list. `tests/text-destination-mismatch-rule.test.js`
  already covers both, and the page now says so. The page has 40 links,
  not 42; every other fixture test passed unchanged.
- **The guard,** `tests/fixture-destinations.test.js`:
  - it parses each host as the browser would (WHATWG `URL`), so
    `user@host` is judged by the host after the `@`;
  - `mailto:` and `about:` need no entry: neither has `//` after the
    scheme, so the guard never reads them;
  - its two exceptions are the `chase.com` link text, checked to be the
    text of a link to `evil.example`, and `blocked-sites-cases.js`'s
    template, checked to be given only reserved names. A test shows each
    check failing on a broken copy, and the guard fails if either goes
    unused;
  - seeded defects: 20 refused, 10 clean twins pass, and the split string
    passes, as the lesson says.
- **The server,** `tests/serve.js`:
  - the `Host` check, then the method, then the file;
  - 405 for any method but GET and HEAD, with `Allow: GET, HEAD`;
  - 500 on a read error, and the server keeps serving;
  - the content types `python3 -m http.server` sent for these files, with
    a UTF-8 charset added to text types.

  A request with no `Host` gets 400 from Node's HTTP server itself, before
  the handler sees it.
- **`localhost-server.md`,** the restart guide, now starts `node
  tests/serve.js` and checks ports 8000 and 8001.
- **Tests:** 918 pass. Mutation checks: 16 of 17 caught.
  - **Three survivors from the first run were test gaps**, now closed:
    - an exception whose check was never run;
    - an allowed suffix matched without its dot (`notlocalhost`,
      `contest`, `myexample`);
    - a deep-hostname mutant too small to change the signal. It now cuts
      the name to 3 labels.
  - **The fourth is equivalent:** a HEAD answer sent with its body.
    Node's HTTP server drops the body of a HEAD answer itself, so no
    test can tell them apart. Checked on a raw socket, Node 22.16: 0
    bytes after the headers, with and without the mutation.
- **The Brave check, 2026-11-05,** passed (`docs/phases.md`):
  - the smoke, dashboard and scan-report pages gave the results they
    predict, with the new addresses;
  - `elsewhere.localhost:8001` was served as a second origin;
  - a `Host` of `evil.test:8000` got 403.

  It also found that the full report page lets a right-to-left override
  in a reason reverse the rest of the line. That's flag F20 in
  `docs/integration-review.md`, for a decision of its own: this phase
  changes no extension file (§8).

---

## Build notes, step 1 (Lesson 11.2.1, links), 2026-11-05

- **The fixture:**
  - `links-page.html` with `links-cases.js`, one group per address:
    internal, base-href, external, new-tab, base-target and short;
  - the lesson's 45 links and its one button, as written, with
    `leaf.html` renamed `links-landing.html`;
  - every link lands on `links-landing.html`, which writes the lesson's
    arrival line: the opener, the sender's relation, the window name, and
    the navigation's type and redirect count. It reads no address.
- **Four cases added,** n12 to n14 and m3. The lesson's opener cases are
  all same-origin, where our opener rule never fires (a same-origin page
  can already reach this one). The added cases are the cross-origin ones:
  - `_blank` with `rel="opener"`;
  - `_BLANK` with `rel="opener"`;
  - a named target;
  - `rel="opener"` under `<base target="_blank">`.
- **How it differs from the lesson's pages:**
  - the two base groups add their `<base>` with a script, before any link
    is built, as the new-tab fixture's `base-blank` case does. The lesson's
    pages wrote it in the markup;
  - the page's own `?group=` query shows in i06 to i08, which keep a query
    the lesson's page didn't have;
  - our scanner keeps a label whole (i15), records `rel` and runs the URL
    heuristics on every link. The lesson's did none of these.
- **The routes,** `ROUTES` in `tests/serve.js`: the lesson's five, on any
  name the server answers.
  - Four redirect (302) to fixed addresses, and `/s/a5` serves the landing
    page directly, so s4's arrival line shows too. The lesson's answered a
    page with no script.
  - The table is literal text. A query such as `?next=` changes nothing,
    and routes come after the Host and method checks.
  - **Stricter than the lesson:** a target must be this machine. That's a
    path on this server, or an `http:` address, written as the browser
    writes it, on a name and port the server answers. The lesson allowed
    any name on the guard's list, `.test` included. `startServer()`
    refuses a table with any other target, so `node tests/serve.js` exits
    1 with the route named.
- **The new-tab fixture** gained two press cases, `named-target` and
  `upper-blank`, the lesson's n05 and n08. A press on either reports
  nothing: the press observer already matches keywords in any case, and a
  named target opens a tab.
- **`docs/test-cases.md`,** the registry: 50 rows and the step's gaps.
  The rows were generated from `links-cases.js` and the real scan, and the
  label column is empty.
- **Predictions:** every record of the 49 links and each group's findings
  and score held on the first run. One count was wrong: my test asked for
  45 cases where the lesson has 45 links and a button.
- **Tests:** 951 pass. Mutation checks: 14 of 14 caught.
  - for the code: keyword case, named targets, a host-only classifier,
    resolving against the page instead of the base, a query kept, and
    `_BLANK` matched by the opener rule;
  - for the routes: a Location from the request, routes before the Host
    check, the direct route ignored, a target not as the browser writes
    it, any port, `//` taken as a path, a user name allowed, and the table
    never checked.

  With the table never checked, the suite hung: the test's server started
  and was never closed. The test now closes a server that starts by
  mistake, so it fails instead.
- **The Brave check, 2026-11-14,** passed (`docs/phases.md`):
  - the six groups' popups, as predicted;
  - no route requested by a scan;
  - all 13 clicked landing lines, as predicted.

  The three cases no measurement backed, n13, n14 and m3, each opened a
  cross-origin tab with an opener and no finding. They are the opener
  rule's gaps in `docs/test-cases.md`, for Part 12. No extension file
  changes here (§8).

---

## Build notes, step 2 (Lesson 11.2.2, overlays), 2026-11-14

- **The fixture:**
  - `overlay-states-page.html` with `overlay-states-cases.js`, one state
    per address: `?case=t4`, and `&at=<ms>` for a fade;
  - the lesson's 22 rows, with m2 at 50 and 200 ms and no m6, and two
    states added, m6 at 100 and 110 ms, either side of the 0.1 opacity
    line the lesson's own sweep found;
  - each state is a tree of nodes the page builds over two buttons, with
    the lesson's styles; a fade is stopped at the state's time with the Web
    Animations API, so a scan sees the same opacity each time;
  - the page's status line says where the browser sends a click at each
    button and whether that is as predicted, and gives the opacity,
    pointer-events, visibility and share of the window of every element the
    state added.
- **Predicted from our rule, not the lesson's.** Four things make a row
  differ from the lesson's table:
  - the rule reads `visibility` (decision 0003 §5), so m3 isn't reported;
  - a layer that draws nothing counts when the hit test confirms it takes a
    click (§5a), so t4 is reported;
  - a hit test that sends a button's click to the layer makes the finding
    high, and without one it is medium, so t7 and n5 are medium;
  - findings merge by type, so p1 and p3 are one finding with a count and a
    score of 40, where the lesson's were 50 and 100.

  Over the lesson's 22 rows the rule reports 16 elements in 11 states, the
  same counts as the lesson's rule gave (m3 out, t4 in): 8 high and 8 medium.
- **How it differs from the lesson's pages:**
  - one page, not four, and the real extension through the Node test, not
    a stand-in of eight files;
  - the dialog's card is centred, where the lesson put it 340 px from the
    left. In a 2000-pixel-wide window Button A is under the lesson's card
    (measured, see the page check below);
  - the lesson's third answer, a screenshot difference, isn't repeated: it
    needs a browser driver this repository doesn't have;
  - the Node test also runs each element the way Inspect Mode would, through
    the scanner's own calls for one selected element, as the lesson's probe
    did.
- **What Node can't answer** is where a click at each button goes. Each
  state predicts it (`hits`), from the CSS and the lesson's Chromium 141
  measurements, and the test uses it as the hit-test result. Nine of the 24
  states depend on it for their finding (m2 at 50 ms, m6 at 100 ms, t1, t3,
  t4, t6, n4, p1 and p3), and the Brave check measures it.
- **Page check, 2026-11-14, not the smoke test.** The page alone (no
  extension) was loaded from `file://` in a second, throwaway headless Brave
  156.1.98.62 over DevTools, never the maintainer's browser or profile. Its
  status line read "as predicted" for all 24 states at 1000 by 800,
  1280 by 720, 2000 by 900, 800 by 600 and 700 by 600, with no page error.
  With the lesson's card position (340 px from the left, 320 px from the
  top), five states failed at 2000 by 900, where a click at Button A went to
  the card's Close button, and all held at 1000 by 800 and 1728 by 1000.
  That is the browser's hit test for these pages. It says nothing about what
  the extension reports, which the Brave smoke test checks.
- **Predictions:** the flagged elements, the finding, the score and the hits
  of all 24 states were written into the cases file before the first run
  (SHA-256 beginning `5f9df3e8`, 2026-11-13 18:55 UTC). All held: 55 of 55
  tests on the first run. The card's position changed afterwards (above),
  from a calculation and not a result, and no prediction changed with it.
  The test's own model of CSS's `ease` gives 0.0947963 at 100 ms and
  0.110782 at 110 ms, the two numbers the lesson measured in Chromium.
- **`docs/test-cases.md`:** 24 rows, the Brave column pending, the label
  column empty, and the step's gaps.
- **Tests:** 1006 pass. Mutation checks: 12 of 13 caught, each failing
  exactly the states predicted before the run:
  - for the rule: `<` read as `<=`, pointer-events ignored, coverage
    clipped to the viewport, `visibility` ignored, the draws-nothing branch
    off, hit tests ignored, the coverage line at 0.65 and at 0.75, the
    opacity line at 0.12 and at 0.09, and coverage no longer required;
  - for the findings: not merged by type.

  One survived, as predicted: a hit walk that stops at the hit element and
  ignores its ancestors. No state clicks a child of a layer the rule reports.
  `tests/scanner.test.js` catches it. No extension file changed.
- **The Brave check, 2026-11-15 and 2026-11-16,** passed (`docs/phases.md`):
  - all 24 states' popups, as predicted;
  - all 24 status lines, "as predicted", with the clicks at the buttons;
  - Inspect Mode on the six covered layers, medium, as predicted.

  It found one fault in an extension file. While the Inspect panel is open,
  the hit tests take the panel for the page, so a control under it isn't
  counted as covered by a layer: p1's top layer said "1 button" for two,
  and at 400 percent zoom was medium, in Inspect Mode and in the page scan,
  where the scan without the panel says high. It is a gap in
  `docs/test-cases.md`, left for its own decision. No extension file
  changes here (§8).

## Build notes, step 3 (Lesson 11.2.3, deceptive controls), 2026-11-16

- **The fixture:**
  - `controls-page.html` with `controls-cases.js`, one state per address:
    `?case=d01`, and `&after=<ms>` for `s6`;
  - the lesson's 28 states (d01 to d09, p1 to p6, c1 to c6, s1 to s7) and
    four added: d10 and d11 (a span with a button role, and an `input` of
    type button, each opening a window), p7 (the triangle's box opening a
    window) and c7 (a real button under the small veil);
  - each state's elements are placed by `box`es, so the Node test and the
    page's CSS share one geometry; the page's status line says where the
    browser sends a click at the aim's centre, and each nearly transparent
    layer's share of the window, with "as predicted" or "NOT as predicted";
  - an index of every state, at the bottom right, built from
    `controls-cases.js` so no address is typed twice. Its links sit in a
    shadow root, because a link in the page's own tree would be scanned:
    every state would count 32 more links than it predicts, and over p5's
    whole-window layer the hit tests would turn its Medium finding into
    High. The scan reads `document.querySelectorAll`, which doesn't go into
    a shadow root;
  - `controls-landing.html` prints the arrival line of step 1's landing
    page (opener, sender, window name, navigation type, redirect count), and
    `files/sample.txt` is the one served file, written in the `files/`
    folder's convention.
- **Predicted from our code, not the lesson's.** The lesson's "Record"
  column has no counterpart: its extension records every navigation, and
  ours records only a tab the page opens (decision 0004). Each state gives
  its landing line instead. The other differences:
  - `d09`, a `javascript:` link that does nothing, gives no finding (the URL
    rule's placeholder case);
  - `p5` is Medium, 25/100, with no "Clicking the middle" line: the
    triangle isn't a control, so no hit test can raise it;
  - `p4`, `c6` and `c7` are no finding: their veils cover 10.4, 0.16 and
    0.16 percent of a 1280 by 720 window;
  - a new tab after a click on a span with a button role (d10) or on a box
    (p7) is Medium, in the words "some text"; on a button (d06, p6, c3) or
    an `input` (d11) it isn't reported.
- **How the Node test works:** the real scanner files, Inspect Mode's real
  controller, observation, worker-side rules and panel (a press goes
  through every listener and stops where the press guard stops it), the real
  press observer and rule for a click that opens a tab, and the real
  reading of a finished download (`observeDownload`). A field's value is a
  getter that throws, so reading one fails the state. The hit test is
  modelled from the boxes. `s7` with Inspect Mode on is Brave-only.
- **Predictions:** written into `controls-cases.js` and hashed before the
  first run (SHA-256 `6748998061b8b231c0db85361649204cccf745301f18f80d99f92cca0726acbd`,
  2026-11-16 16:07 UTC). The file hasn't changed since. What held, and what
  didn't, with the build's own errors:
  - 128 of the first 132 tests passed. The four that failed were a bug in
    the test's helper (an array made inside the sandbox's realm, which
    `deepStrictEqual` calls different), not a prediction;
  - the first full run found `download-page.test.js` failing: every file in
    `files/` must start "WebSentinel download fixture:". `sample.txt` now
    does. The cases file doesn't hold its text;
  - c7's hit test (the button's click goes to the veil, and that alone is no
    finding) was in the plan and not asserted. Planning the mutants found
    it, and the test was added after the first run, not in the hashed file.
- **Tests:** 1170 pass (1035 before, 135 new). Mutation checks on a scratch
  copy, each mutant's failing tests written down and hashed first
  (`bb38e134…`, 16:11 UTC): 14 of 14 caught, each failing exactly the
  predicted tests.
  - for the code: the overlay's coverage line 0.7 to 0.1 (p4), a press on a
    form control reported (d06, d11, p6, c3), selection not walking up to
    the control (p1, p2), `hasDownloadAttribute` always false (d01, d04),
    the file-type note removed (d01, d03, d04), the hit test naming no
    covering layer (c7), the press guard not stopping a press (all 31
    states with an aim), the download reading dropping the address (d01) or
    keeping the file name (d01, d07), a `javascript:` placeholder treated as
    code (d09), a span no longer "some text" (d10, p7), layers' ancestors
    not dropped (all 31), and the medium weight 25 to 30 (p5);
  - for the cases: the cross veil moved off the cross (c6, c7);
  - for the index (added afterwards, predictions hashed first, `432ad341…`,
    16:35 UTC), four more: the links in the page's own tree, caught by the
    Node test and by the browser check; the index under the whole-window
    layer, which the Node test can't see and the browser check catches (the
    click-through from p5 fails, the other two pass); only the first state
    of each group linked, also the browser check's alone (the index holds 4
    of 32 links); and a link in the page's own markup, caught by the Node
    test and by the browser check (every state counts one link too many).
    The first run of the two that end the browser check early (the links in
    the page's tree, the partial index) crashed it before it printed its
    counts, so those numbers weren't compared. The driver then recorded a
    missing index as a failed check, and the two reruns gave the counts
    predicted at that point, after seeing the crash and before the numbers.
- **A page-only check,** not the smoke test. The page alone, no extension,
  in a throwaway headless Brave 156.1.98.62 over DevTools (its own profile
  and port, reading the maintainer's running server and never touching it),
  run twice, and twice more after the index was added: all 128 status lines (32 states at 1280 by 720, 1000 by
  800, 800 by 600 and 1430 by 669) "as predicted", and all 32 trusted clicks as
  predicted: the landing lines (opener, sender, window name), d01 and d07
  saving a file, d03 and d04 showing the text with nothing saved, and every
  stay, new tab and navigation. With the index: what a scan reads
  (`document.querySelectorAll` for links and buttons, and for other fields
  and frames) is each state's own control in 32 of 32 states, the index
  holds all 32 links, in order, with the current state marked, and a trusted
  click on a link goes to its state (d01 to c7, p5 to d01 over the
  whole-window layer, c7 to s6). The first attempt stopped at the first
  click state, and the cause wasn't found (the driver hid the page's
  exception; it now reports it); all four later runs passed. That is the
  browser's behaviour for these pages. It says nothing about what the
  extension reports, which the Brave smoke test checks.
- **`docs/test-cases.md`:** 32 rows, the Brave column pending, the label
  column empty, and the step's gaps. The rows were generated from the real
  scan and Inspect runs.
- **The Brave check, 2026-11-16,** passed (`docs/phases.md`): the popup
  and the status line in all 32 states as predicted, Inspect Mode on the
  veils with the layers listed, p7's new tab Medium on a rescan, and s7
  left where it was under Inspect Mode. It found one fault in an extension
  file, the popup's missing space above "Status" (F24 in
  `docs/integration-review.md`), for a decision of its own. No extension
  file changes here (§8).
- **Not verified:** the extension's scan leaving the index out, except
  through p5 (Medium, where the index's links under its layer would have
  made it High), the popup's and the panel's
  text as drawn, the Downloads count, `s7` with Inspect Mode on, a rescan
  after d10 and p7, Chrome, and any other window size than the four above.
  No extension file changes here (§8).

## Build notes, step 4 (Lesson 11.2.4, forms and wording), 2026-11-17

- **The fixture:**
  - `forms-page.html` with `forms-cases.js`, one state per address
    (`?case=a1`): the lesson's 44 (`a1` to `a14`, `b1` to `b14`, `c1` to
    `c16`, where `c4` has two controls) and `a15` added, a form sending to
    the lesson's own other origin;
  - each state's elements are placed by boxes, as in step 3. The stage is
    the body's own child, so the Allow check's walk up from a control meets
    the stage and then the body, and never reads the page's own text;
  - the page's status line says what the browser reports about each element
    and where a press at each aim lands, with "as predicted" or "NOT as
    predicted": a control's `type`, owner form, `form.elements`,
    `autocomplete` and `formAction`; a form's action read past a field named
    `action`; the visible text of the containers above an Allow-type
    control; and, on page C, the notification permission;
  - `forms-landing.html` prints the host it was served from, the names of the
    fields the browser sent (never their values), the sender's relation and
    the navigation type. A form that sends to the page itself (`a2`, `a8`)
    comes back to it with no state, and the page prints the same line;
  - the index of states, as in step 3, in a shadow root.
- **Predicted from our code, not the lesson's:**
  - the form rule compares host names and counts a subdomain as the same
    site (`detection/host-relations.js`). The lesson's other origin,
    `elsewhere.localhost:8001`, is a name under the page's `localhost`, so
    `a15`, which keeps it, is no finding, and the other site here is
    `127.0.0.1`. `a4`, the same host on another port, is no finding;
  - a press on a field gives no form analysis: Inspect Mode observes a form
    only for a form or a submit control (decision 0007 §4);
  - the Allow check runs only in Inspect Mode (decision 0011 §6), and its
    finding adds the permission and "didn't see this page ask" lines;
  - `a13`'s POST and `a14`'s fetch get 405 from `tests/serve.js`.

  Over the lesson's 44, the page scan reports the form rule in 17 states (9
  on page A, 8 on page B), all Medium, and Inspect Mode the Allow rule on 8
  controls, all Low. The lesson's rules gave 18 and 8: `a4` is the
  difference.
- **How the Node test works:** the real scanners, rules and risk engine on
  the page scan; Inspect Mode's real controller, observation, worker-side
  rules and panel on a press at each aim, after which the click is checked
  to be cancelled before any page listener. The facts are the fake
  elements' properties, so the test runs on exactly what the page checks in
  the browser. Visible text is modelled from the nodes (a node with a box is
  a block) and compared with the facts. A field's value is a getter that
  throws.
- **Predictions:** written into `forms-cases.js` and hashed before the first
  run (SHA-256 `4dc4b4f0e1f565a90ef5d2899c11c54f19a810783921be5726d7d5e0784359f5`,
  2026-11-17 19:39 UTC), with the least certain listed and hashed beside
  them. What held, and what didn't, with the build's own errors:
  - 244 of the first 303 tests passed. The 59 that failed were one error in
    the test's helper, not a prediction: page C's buttons have no control
    facts, and the helper required them (58 tests, and the well-formed test).
    The helper now takes a page C button's type from its markup;
  - the full suite then failed twice on the cases file's text: two
    characters written raw rather than as `\u` escapes (U+0410 and U+200B,
    turned raw by the tool that wrote the file), and two strings the address
    guard read as addresses (an address followed by a full stop in a
    comment, and a regex). Fixed in the text only. The file's values are
    identical to the hashed ones, checked by evaluating both, and its new
    hash begins `41798e08`;
  - all 303 then passed;
  - after the first page-only check, a screenshot showed `c11` with no gap
    between "to" and "continue": the page's reset (`#stage * { margin: 0 }`)
    outranked the margin the state is about. The rule now sits under
    `#stage`, and the gap shows. No prediction depends on it (`innerText`
    ignores a margin, and still reads "tocontinue"), and the page-only
    check gave the same results after the change.
- **Tests:** 1473 pass (1170 before, 303 new). Mutation checks on a scratch
  copy, each mutant's failing tests written down and hashed first
  (`bd9d133e…`, 19:42 UTC): 16 of 16 caught, each failing exactly the
  predicted tests.
  - for the code: a form's properties read from the form itself (`a11`),
    image inputs not counted as submit controls (`a9`), a submitter required
    inside its form (`a10`), no autofill modifier tokens (`b12`), hidden
    inputs read for declarations (`b7`), a password field by its type only
    (`b2`, `b3`), the form rule comparing origins (`a4`, `a15`), related
    hosts required equal (`a15`), Inspect ignoring a button's `formaction`
    (`a6`, `a7`, `a8`, `a9` and `a10`'s buttons), the Allow check reading
    four containers (`c15`), its text cap at 800 (`c16`), zero-width
    characters kept (`c10`), no look-alike fold (`c9`), its label not
    anchored at the end (`c6`), and the press guard letting the click's
    default through (all 102 aims);
  - for the page: the stage inside the page's own text, caught by the Node
    test and by the browser check, where the walk line failed in exactly
    the 14 predicted states (15 controls) at four window sizes, while an
    unmutated copy passed 180 of 180.
- **A page-only check,** not the smoke test. The page alone, no extension, in
  a throwaway headless Brave 156.1.98.62 over DevTools (its own profile and
  port, reading the maintainer's running server and never touching it):
  179 of 180 status lines (45 states at 1280 by 720, 1000 by 800, 800 by 600
  and 1430 by 669) "as predicted". The other was `c16` at 800 by 600, whose
  button is below the window, as the line says. All 46 trusted clicks were as
  predicted: each landing line, `a2` and `a8` back on the page without their
  state, `a9` sending `q`, `x` and `y`, `b6` sending no key, `a12` sending
  nothing, `a13`'s POST answered 405 (and then a favicon request, 404), and
  `a14` staying while its script's fetch POST was answered 405. What a scan's
  own calls read was each state's own elements in 45 of 45 states, the index
  held all 45 links in 45 of 45, and 3 of 3 clicks through it arrived. The
  least certain facts held: `b13`'s `autocomplete` reads `""`, `b7`'s reads
  `current-password`, and `c11` reads "tocontinue", with no space. That is
  the browser's behaviour for these pages. It says nothing about what the
  extension reports, which the Brave smoke test checks.
- **`docs/test-cases.md`:** 45 rows, generated from the real scan and
  Inspect runs, the Brave column pending, the label column empty, and the
  step's gaps.
- **The Brave check, 2026-11-19,** passed (`docs/phases.md`): the popup in
  all 45 states, and Inspect Mode on the form, field and buttons of pages A
  and B and on every control of page C, as predicted. Brave passed a press
  on `b6`'s disabled field to Inspect Mode, and on `a14` the page's own
  submit handler didn't run. Presses beside a control, which weren't
  predicted, selected a label, the stage or a box, each with no finding. The
  panel shows such an element's text as its raw text: a line and a label run
  together, a hidden line shows, unmarked, and `::after` words don't. That's
  flag F25 in `docs/integration-review.md`, for a decision of its own; what
  the rules decide is unaffected. No extension file changes here (§8).
- **Not verified:** a granted notification permission; a typed value (no
  field is typed into, and the Node test's throwing getter stands for
  reading one); keyboard submission; the clicks in Brave with the extension
  loaded (the page-only check made them); Chrome; `c16` in an 800 by 600
  window, where its button is below the window.

## Build notes, step 5 (Lesson 11.2.5, advertisements, frames, navigation and downloads), 2026-11-19

- **The fixture:**
  - `frames-page.html` with `frames-cases.js`, one state per address
    (`?case=f4`): the lesson's `v1` to `v6` (advertisement-looking boxes),
    `f1` to `f8` (frames hidden eight ways), `u1` to `u8` (controls that
    navigate after a press) and `w0` to `w7` (controls that start a file), 30
    states, and five added: `f9`, `u9`, `u10`, `u11` and `w8`;
  - the lesson's three delayed navigations after a download (`w0n1`, `w0n4`,
    `w0n12`) aren't built. They test pairing a later navigation with an
    earlier one in the same tab, which this extension doesn't do (decision
    0004);
  - each state's elements are placed by boxes, as in steps 3 and 4. The
    stage is the first thing in the body, with no margin, so the Node model
    and the CSS share one set of coordinates, and a layer 100 percent wide
    and high is the window's size;
  - the explanation, the checks against the browser and the predictions are
    in a panel fixed at the bottom of the window, and the index is at the
    bottom right, both in shadow roots (a scan doesn't count them). This
    differs from steps 3 and 4, which put the text under the stage: `f6` and
    `f9` put a frame over the whole window, which would cover it;
  - `frames-landing.html` prints the arrival line of step 3's landing page
    (opener, sender's relation, window name, navigation type, redirect
    count). `frames-note.html` (opaque, tells the parent page when pressed),
    `frames-blank.html` (transparent, the same), `frames-top.html` (a link
    with `target="_top"`) and `frames-auto-download.html` (starts a file by
    itself, by its address fragment) are the frames' pages and the landing
    page of `w6` and `w7`.
- **The download names, `LAB_FILES` in `tests/serve.js`:**
  - `tests/download-page.test.js` refuses a program's extension in `files/`,
    and the lesson's states need links and frames whose address ends
    `.pdf.exe`, `.exe`, `.iso` and `.jpg.iso`. Five fixed names under `/lab/`
    each serve the one stored text file (`files/sample.txt`), under the type
    the name gives (what Python 3.14.7's `mimetypes` guesses on this machine;
    the lesson's Linux server sent `application/x-msdos-program` for `.exe`). No
    program-named file is ever on disk or in git;
  - the table is literal text, like `ROUTES`. A name the request makes up
    gets 404, the `Host` and method checks come first, and `startServer()`
    refuses a table that names anything but a stored text file or a name
    outside `/lab/`.
- **Predicted from our code, not the lesson's.** Where this differs from the
  lesson's table:
  - the lesson's navigation records have no counterpart (decision 0004), so a
    state that navigates gives its landing line. The lesson's 5-second input
    window has none either; the nearest thing observed is the new-tab rule's
    1,000 ms window, which `u9` (300 ms), `u10` (700 ms) and `u11` (1,300 ms)
    test;
  - the overlay rule reads `visibility` and runs hit tests: `f4` and `f8` are
    High (the hit test sends both buttons' clicks to the frame; the lesson's
    were Medium), `f5` is Medium (a frame wholly left of the window: no
    button is under it), and `f2`, `f6` and `f9` aren't flagged. An `<iframe>`
    is never "drawing nothing" (`analyzer/overlay-analyzer.js`);
  - a press inside a frame never reaches this extension's scripts: the
    manifest has no `all_frames`, and an event in a frame's document doesn't
    reach the embedding one. With Inspect Mode on, a press over `f4` goes into
    the frame's page, selects nothing, and isn't stopped by the press guard;
  - the page scan counts the frames in the markup, not the case: `f1`, `f3`,
    `f6` and `f7` read "1 frame" like a frame that is shown;
  - `w1` and `w4` are flagged by the link rule at scan time, before any
    press; the lesson's stand-in had no such finding. The finished download
    is read by its extensions, and it is placed on a page's own scan only when
    exactly one tab had a press in the 5 seconds before it started, which
    gives `w1` to `w5` and `w8`, and not `w6` and `w7` (the press was on a page
    the person has left);
  - our own element hiding and blocking lists act on ad-looking names, so the
    lesson's "nothing knows what an advertisement is" isn't ours to assume. A
    test checks that no id or class the page uses is on EasyList's generic
    hiding list, and that no blocking rule of EasyList or EasyPrivacy applies
    to a request these states make.
- **How the Node test works:** the real scanner files, rules and risk engine on
  the page scan; Inspect Mode's real controller, observation and panel on a
  press at each aim that isn't over a frame; the real press observer and press
  reply for a tab opened after a press and for a download's placement; and the
  real download watch and rule on a finished download. The facts are the fake
  elements' properties (a frame's `src`, `sandbox` and `srcdoc`, a layer's
  computed style, the hit test), which the page checks in the browser. A press
  where the hit test answers a frame isn't delivered to this document at all.
  What Inspect Mode would say about a frame element itself (the lesson's
  probe) is run too. A press inside a frame can't select it, but a press on
  its border can (measured in the recheck): `v4`, `v5`, `u5` and `u6` have a
  1-pixel border, and the `f` frames none. The cases file's comment says the
  Brave check can't make this one; it's hashed, so it stays, and this
  corrects it.
- **Predictions:** written into `frames-cases.js` and hashed before the first
  run (SHA-256 `a7905d8e09181ec7539517348b6a8c9906c053ea1e29c99e1f5aa3ddf5a8a049`,
  2026-11-19 17:15:44 UTC), with the 15 least certain listed and hashed beside
  them (`997786f7…`). What held, and what didn't, with the build's own errors:
  - 135 of 135 tests passed on the first run (17:19:31 UTC), and the file
    hasn't changed since. No prediction missed in Node;
  - **the page-only check found one thing the Node model couldn't:** the
    headless page had a scrollbar, so a layer 100 percent wide was 98.8
    percent of the window and the finding would have read "99%", not
    "100%". The page now hides its own scrollbar for a state with a
    window-sized layer, and a test asserts the line. No prediction changed.
- **A recheck, 2026-11-20,** found three faults in the page and none in a
  prediction (the cases file is unchanged, `a7905d8e…`):
  - `u9` to `u11`'s tab opener was registered `{ once: true }`, so a press on
    the panel or the index used it up. In the browser, after one press on
    the panel, `u9` and `u10` opened no tab; with a flag instead, 3 of 3 as
    predicted. A test asserts it;
  - the rescan line said a tab's age would be a little over the page's wait.
    The age is counted from the click that ends the press, and the wait from
    the pointer going down, so it is the wait, less the time the button is
    held, plus the messaging time. Reworded;
  - `f5`'s percentage depends on the window (1,200 by 900 over the window's
    area): the page now says what it reads in the window it's loaded in. The
    real scan at 1430 by 669 said 113%, where the hashed prediction is 117% at
    1280 by 720.

  It also measured two things: a press exactly on a frame's 1-pixel border
  selects the frame element, with the predicted destination and no finding
  (`v4`, `v5`, `u5`, `u6`); and an Inspect press on `u9` to `u11`'s text
  opens no tab (3 of 3: the press guard stops `mousedown` too). The page now
  says which frames can be selected that way. The rows' press ages (120 ms,
  2,000 ms) are now marked as the Node model's, and "the 15 least certain
  held" is now 13, with the two the browser can't show without the extension.
- **Tests:** 1627 pass (1487 before, 137 new in `tests/frames-page.test.js`
  and 3 in `tests/serve.test.js`). Mutation checks on a scratch copy, each
  mutant and its predicted failing tests written down and hashed first
  (`90b4e9c1…`, 17:21:28 UTC): 22 of 22 caught, each failing exactly the predicted tests in the two
  new test files, with no survivor. Other tests failed beside them for the
  extension mutants (1 to 17 each; none for the sandbox and frame-address
  ones, so only this fixture pins those).
  - for the code: a frame counted as a plain container that can draw nothing
    (`f6`, `f9`), the box clipped to the window (`f5`), a hit test no longer
    raising a layer to High (`f4`, `f8`), the extension before the last never
    read (`w1`, `w4`, `w5`, `w6`, `w7`, `w8`), the new-tab window 600 ms
    (`u10`) and 1,500 ms (`u11`), a download never placed on a page (7 states),
    a frame's sandbox tokens (`v5`, `f8`) and its `srcdoc` (`v5`, `f8`) never
    recorded, Inspect Mode not taking a frame's address (13 states), the link
    rule reading a file name only from the `download` attribute (`w1`, `w4`:
    scan, Inspect and download each) and the press reply's window 1 second
    (`w8`);
  - for the server: a download name given the stored file's type, served to
    any `Host`, a bad table never found wanting, the server starting with a
    bad table, and a name matched in any letter case;
  - for the page and the cases: the stage built after the intro, the panel
    not in a shadow root, `f4`'s frame ignoring pointer events (3 tests),
    `v1`'s class one EasyList's hiding list names, and EasyList gaining a rule
    that blocks this machine.
- **A page-only check,** not the smoke test. The page alone, no extension, in a throwaway headless Brave
  (Chrome 156.0.8078.74) over DevTools, with the extension's real content
  scripts loaded in an isolated world behind a stub `chrome`, in manifest
  order. Its own profile and port; none of the maintainer's running server was
  touched: this check's own copy of `tests/serve.js` ran on 18000 and 18001,
  and the browser's requests for `localhost:8000` and
  `elsewhere.localhost:8001` were rewritten to it, so the pages saw their real
  origins. (The maintainer's server on 8000 and 8001 is running the code from
  before this step and answers a `/lab/` name with 404 until it is
  restarted.) All 185 status lines of the 35 states at each of 1280 by 720,
  1000 by 800, 800 by 600 and 1430 by 669 were "as predicted" (140 of 140
  pages). The real page scan matched in 35 of 35 states. Inspect Mode with a
  trusted press matched in 35 of 35 aims: where the press went into a frame
  it selected nothing and the frame's page got it. A trusted press on every
  state with Inspect Mode off gave the landing lines, effect lines, tabs
  opened and the browser's own download events as predicted (58 checks), and
  the server's request log as predicted in 105 of 105 sets (a scan and an
  Inspect press made no request). Of the 15 least certain predictions, 13 held in the browser, and two can't be seen there
  without the extension (a srcdoc frame's panel wording, and the placement of `w5` and
  `w8`, whose press replies held); `u10`
  (the least certain) opened its tab 768 ms after the press and was reported,
  `u11` 1,343 ms after and wasn't. The saved name was the address's last
  segment in all 9 download states. Two driver faults were mine and fixed
  before the final run (a tab created with a URL didn't navigate under the
  driver's attach handling, so `w8`'s second tab is a blank tab and a DevTools
  `Page.navigate` standing in for a typed address, as the lesson's was; and a
  download event read before it arrived). The final run of all four parts: 0 of
  373 checks failed, and again on the final page after the recheck
  (2026-11-20). That is the browser's behaviour for these pages. It says
  nothing about what the extension's popup, panel and Downloads section show,
  which the Brave smoke test checks.
- **`docs/test-cases.md`:** 35 rows, generated from the real scan and Inspect
  runs, the Brave column pending, the label column empty, and the step's
  gaps.
- **The Brave check, 2026-11-24 and 2026-11-25** (`docs/phases.md`): the
  popup, Inspect Mode, the clicks, the landing lines, the rescans and the
  Downloads section as predicted in all 35 states. **Not as predicted:** the
  page's own scan after a download. `w1` and `w4` kept only the link's
  finding, and `w5` and `w8` had none, because the worker placed no download
  on a page: when a download had just been created, the tabs took 550 to 561
  ms to answer its question, and it waits 500 ms (measured in the worker's
  console; headless Brave of the same build answered in 2 to 12 ms). That's
  flag F27. And after an Inspect press inside a frame, Esc no longer stopped
  Inspect Mode, in all 8 such states: flag F26. Both are in
  `docs/integration-review.md`, for decisions of their own. The least
  certain: `u10` was reported (752 ms); `w5`'s and `w8`'s placement didn't
  hold. No extension file changes here (§8).
- **Not verified:** a frame element selected by its border in Brave, so a
  srcdoc frame's "The address couldn't be read" (the Node test runs the real
  panel code on it); what the browser saves a file as when it isn't this
  lab's server; Chrome; archive, script and shortcut names; a sandboxed frame
  that starts a file; a frame inside a frame; and any window size but the
  four above and Brave's 1430 by 669 and 703.

## Sources

- **The curriculum:**
  - Lesson 11.1.1, §1 ("Why Controlled Testing Matters"), §2 ("Safe
    Destinations"), §4 ("Test Page Organization") and §5 ("Running the
    Calibration Page Against scanLinks()");
  - Lesson 11.2.1, §5 ("Shortened URL Simulation");
  - Lessons 11.2.2, 11.2.3, 11.2.4 and 11.2.5, read in full, and the
    course's correction log entries for 11.2.4 and 11.2.5;
  - the Test Case Registry (`curriculum/`), read for its shape.
- **This repository, read 2026-11-03:**
  - the guard, run over `tests/fixtures/`;
  - `detection/top-level-domains.js` (IANA's list, no reserved names);
  - the 14 pages that print the server command.
- **Brave,** WebSentinel's Details page (2026-11-01): "Allow access to file
  URLs", on.
