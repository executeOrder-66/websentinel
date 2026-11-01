# WebSentinel — v1.0 Integration and Release Phase

**Date:** 2026-10-31
**Status:** Accepted 2026-10-31 by the maintainer ("approved"), as
drafted: version 1.0.0, and a Brave pass on a new profile.

**Why this is a decision of its own.** Chapter 10.18 ("v1.0 Integration")
closes Part 10 in three lessons:
- **Lesson 10.18.1** reviews how the extension's parts connect;
- **Lesson 10.18.2** tests the whole extension in a browser;
- **Lesson 10.18.3** releases it as version 1.0.0.

All three work on the course's own tree, rebuilt from the lessons' code
blocks. This repository isn't that tree (`docs/lesson-map.md`, decided
2026-10-01). Its worker is an ES module, a scan makes findings, Inspect
Mode has a popup button, and it has features no lesson built. So most of
the lessons' findings don't carry over. What carries over is the method:
- review before testing;
- write predictions before running anything;
- give every check a control that can fail;
- record what wasn't observed;
- fix nothing inside the review.

**The version number is also a claim.** Lesson 10.18.3 §1 ("Why This
Lesson Changes a File, and What "v1.0.0" Will Mean") applies the "no claims
beyond the evidence" rule to the version label itself, and so does this
decision.

---

## 1. What it is

Three parts, as in the chapter:

1. **The review** (Lesson 10.18.1). A static review of this repository,
   written up as `docs/integration-review.md`. It covers:
   - where each file runs;
   - how messages and stored data move between files;
   - which feature uses each permission;
   - a register of what doesn't connect.
2. **The whole-extension test** (Lesson 10.18.2). One Brave pass, on a
   fresh profile, through everything a person can reach, on a new fixture
   page. Predictions are written on the page before the run.
3. **The release** (Lesson 10.18.3):
   - the version;
   - an annotated Git tag;
   - the final file tree;
   - known limitations, written for a person who installs the extension;
   - the proposal's MVP checklist, scored line by line;
   - one end-to-end scenario.

These go into `docs/release-1.0.0.md`, with a short "Known limitations"
section in the README.

**Nothing found is fixed in this phase.** Each finding becomes a flag in the
register, and fixing one is a decision of its own, as Lesson 10.18.1 §1
("Why This Lesson Reviews and Does Not Build") and Lesson 10.18.2 §8 ("The
Findings Register") have it. The one exception is a sentence in our own
docs that the review shows to be wrong. That is corrected, and the
correction is recorded.

---

## 2. What carries over from the lessons, and what doesn't

| The lessons found, in their tree | Here |
| --- | --- |
| Inspect Mode has no entry point (10.18.1 §6, item 1) | **Doesn't apply.** The popup has had "Inspect an element" since Phase 13 (decision 0007). Lesson 10.19.1 later adds the same to the course. |
| A scan makes no findings, and the risk engine has no caller (items 2 and 3) | **Doesn't apply.** The scan runs every rule in the worker, and the popup shows the score (Phase 7). |
| A page's own click handler can beat Inspect Mode (10.18.2 §6, three hostile pages, 5 of 5 each) | **To measure.** Ours selects on `pointerdown`, behind a capture guard that starts at `document_start` (decision 0007). The lesson's three pages are run against it. |
| A page can read the panel through an open shadow root (10.18.2 §6) | **To measure.** Ours is closed (decision 0007). Whether a page script can still find the panel's text is checked. |
| The popup has no timeout, and a broken worker import stays silent (10.18.2 §3 and §4) | **To check.** `popup/popup.js` has no timeout. The review checks what the popup shows when the worker never answers. |
| The element count includes WebSentinel's own UI (10.18.1 §6, item 9) | **To check**, with Inspect Mode on and off. |
| A `javascript:` or `data:` address keeps its payload in the scan result (10.18.2 §5) | **To check.** `url-utils.js` strips credentials, query and fragment, and the review checks the path of special schemes. |
| No store caps the number of tabs (10.18.1 §5) | **To check** against our session stores: scans, activity, pop-up records, download checks. |

---

## 3. The review (Lesson 10.18.1, adapted)

**Where code runs.** From `manifest.json`, to be confirmed by the review:
- one script in the page's own world (`"world": "MAIN"`, at `document_start`);
- seven content scripts at `document_start`;
- eighteen at `document_idle`;
- the ES-module service worker;
- five extension pages: popup, report, dashboard, settings and warning.

**What it records,** as tables in `docs/integration-review.md`:
- **each place:** what loads it, and in what order;
- **each message type:** sender and receiver, its reply, its handler, and
  the sender check;
- **each stored key:** its area, writer, reader, limit, and what clears
  it;
- **each data path:** from observation to finding to what's shown or
  stored.

The permission ledger stays in `docs/architecture.md`. The review checks
the ledger against the code rather than copying it.

**How.** The checks are scripts in the scratchpad, used as instruments and
not committed, as the lesson's were:
- a parse of every file;
- repeated top-level names in each classic-script world;
- message types sent with no handler, and handlers with no sender;
- functions nothing calls.

Each check gets a seeded defect first, to show it can fail (Lesson
10.18.1 §7, "Sources and Verification"). The lesson found that a name
check isn't a load-order check, so the review doesn't claim one.

**The register** lists each flag with its evidence and the decision it
would need. Flags already on record go in with their source:
- no rule reads the button or iframe observations (`CLAUDE.md`, Phase 6);
- a long reason cut at 300 loses its own words (decision 0015's open
  flag);
- the full report page says "by severity" where reports say "by level"
  (Phase 22's record).

---

## 4. The whole-extension test (Lesson 10.18.2, adapted)

**A new fixture, `tests/fixtures/release-page.html`,** adapted from Lesson
10.18.2 §5's test page ("Testing Scanning"). Every secret on it is a
marker string, so a leak can be searched for:
- `PW9`, `QSECRET` and `FSECRET` in a link's credentials, query and
  fragment;
- `PAYLOAD-123` and `PAYLOAD-456` in a `javascript:` and a `data:`
  address;
- `PREFILLED-77` as a prefilled value;
- a password field to type `TYPED-SECRET-5` into.

It also holds:
- a form with clobbering children;
- an Allow button after "Click Allow to continue";
- a near-invisible layer;
- the lesson's three hostile links: one stops propagation, one has a
  capture-phase window listener, and one navigates on `mousedown`.

The page's expected counts come from its own `querySelectorAll`, which
shares no code with the scanner.

**Its Node test** (`tests/release-fixture.test.js`) runs the real scanner,
rules and stores on the page. It checks that no marker appears in:
- the scan record;
- the activity events;
- the findings;
- any report, in any of the three formats.

A positive control plants a marker and must be caught.

**The Brave pass,** by the maintainer, on a new Brave profile so that no
blocked site, setting or record is left over:
1. load the extension;
2. use the popup;
3. scan;
4. inspect a form after typing the marker into its password field;
5. inspect each hostile link three times;
6. check whether a page script can find the panel;
7. compare the dashboard against a tally kept by hand;
8. save every report;
9. visit one blocked site.

I scan the saved files for the markers by script. Each step has its
prediction on the page, so a wrong prediction is recorded as one.

---

## 5. The release (Lesson 10.18.3, adapted)

**The version.** The manifest has read `0.1.0` since Phase 2
(2026-09-22), and no phase moved it. This phase changes that one line.

**Recommended: `1.0.0`,** meaning "the extension as built, with every limit
named", as Lesson 10.18.3 §1 reads it. It is a local label. Decision 0002
§3 keeps the extension local and unpacked, and §1 makes a pass in Chrome
itself a gate before any distribution. A tag doesn't distribute anything.
The alternative is in §9.

**The tag.** An annotated `v1.0.0` on the merge commit, made after the
maintainer approves the merge. Its message says:
- "as built";
- that it was verified in Brave and not in Chrome;
- the unmet MVP lines.

This repository has no remote, so nothing is pushed. Later changes get a
new tag, and `v1.0.0` is never moved (Lesson 10.18.3 §4, "The Git Tag").

**The tree.** It's printed in `docs/release-1.0.0.md` from `git ls-files
extension` at the tagged commit, with counts: 111 files today (corrected
in the build: 100 written by hand, 9 by the filter-list converter, and 2
by Brave, which the review flags). It's a dated snapshot, not kept up to date
afterwards; `docs/architecture.md` keeps the living layout.

**Known limitations** are written for a person who installs the extension.
Each says what that person sees, then its source. The README gets a short
list, and `docs/release-1.0.0.md` the full one. Already on record:
- tested in Brave only, never in Chrome (decision 0002 §1);
- the filter lists are bundled and only updated by a maintainer
  (decision 0005 §6);
- pop-up blocking reacts after the tab opens (decision 0009);
- same-tab navigations aren't paired with presses, and presses inside
  iframes aren't seen (decision 0004);
- download checks need an optional permission (decision 0012);
- the activity record lasts one browser session (decision 0013).

The review and the Brave pass add to the list. Nothing goes in that
nothing supports.

**The MVP checklist.** The 23 lines of the proposal's §25.1 ("Essential MVP
Features"), with the lesson's statuses: Met, Met in part, Not met. The
lesson's fourth status, "Built, console only", shouldn't arise here, but
it's kept in case the review finds a use for it. A line counts as met only
if a person can reach it without a console and a Brave check is on record
(Lesson 10.18.3 §5, "The MVP Checklist").

**What I checked today** (a provisional reading, not the score):
- **Not met:**
  - *Shortened URL detection.* No code does it. The text-mismatch rule
    names link shorteners only in a comment, as an innocent cause of a
    mismatch.
  - *Basic suspicious iframe analysis.* The iframe scanner records
    iframes, and no rule analyses them. Inspect Mode only names one ("an
    embedded frame"), and the overlay check counts one as a layer that
    draws its own content.
- **In part:**
  - *Page, incident, and session reports.* There's no incident report.
  - *Basic unexpected navigation recording.* Only new tabs after a press
    (decision 0004).
  - *Fake or misleading button heuristics.* One rule, for Allow buttons,
    in Inspect Mode only (decision 0011).

I haven't checked the other 18 yet. The build scores each line with its
evidence.

**The end-to-end scenario** is the lesson's six steps on this extension:
1. load;
2. open the fixture and scan;
3. inspect a form;
4. read the dashboard;
5. export a report;
6. visit a blocked site.

It runs as part of the Brave pass in §4, once through, and again from the
failed step if one fails.

---

## 6. Hard boundaries, data and permissions

1. **Secrets:**
   - no change to what's read;
   - the new leak test makes the rule a check: no typed, prefilled or
     address-borne marker reaches storage or a report.
2. **Local only:**
   - no change;
   - no remote and no push.
3. **Minimum data and permissions:**
   - no permission is added or removed;
   - the manifest's one changed line is `version`;
   - the review checks each permission against the ledger.
4. **Claims:**
   - the version's meaning, the tag message, the limitations and the
     checklist are all user-facing claims, and each is checked against
     the evidence;
   - a line not reached and observed isn't ticked.

---

## 7. Testing

- **Unit:** the release fixture's leak test with its positive control, and
  the fixture's own counts against its `querySelectorAll` oracle.
- **The review's instruments:** each with a seeded defect that fails, and
  the result recorded.
- **Mutation checks** on the leak test: a marker let through in each place
  it searches must fail it.
- **Brave:** §4's pass, with predictions first, and counts as "k of n".

---

## 8. Open questions, settled by measurement in Brave

- **Hostile pages:** does a page's own `stopPropagation()`, a capture-phase
  listener on `window`, or a `mousedown` navigation beat Inspect Mode's
  `pointerdown` selection?
- **The closed panel:** can a page script find the panel's text?
- **No hang:** what does the popup show when a scan gets no answer?
- **Counts:** do the dashboard's counts match a tally kept by hand?
- **Exports:** do the saved files hold any marker?
- **The version:** does the extensions page show `1.0.0`?

**Results, 2026-11-01** (two passes, `docs/phases.md`):
- **Hostile pages:** none beat the selection. In 9 presses, 3 on each
  link, "Navigations on this page" stayed 0.
- **The closed panel:** the page saw WebSentinel's elements and their
  classes. It could read neither the panel's inside nor its words.
- **No hang:** scanning `brave://newtab` gave "Couldn't reach this
  page..." at once. A worker that never answers wasn't tried (review F7).
- **Counts:** the dashboard's 6 scans, 29 inspections and 25 findings
  match what was pressed, once the saved reports are broken down. The
  prediction assumed one press per step.
- **Exports:** none of the 9 saved reports holds a marker, and the PDFs
  hold no annotations.
- **The version:** the card read "WebSentinel 1.0.0".

Two predictions were wrong, both from the fixture or its test, and were
fixed and re-run:
- the second Allow button shared a box with the first one's wording;
- the veil had no control inside the window, so it stayed Medium, as
  decision 0003 has it.

---

## 9. Alternatives

- **B, hold at `0.9.0`** until shortened-URL detection and iframe analysis
  are built, or until a Chrome pass. That's just as honest, and it costs
  nothing. It's not recommended, because the label would then wait on
  features the course places later. The limits and the checklist say
  what's missing, in the release notes and the tag.
- **C, drive Brave by script** over the DevTools protocol, with a fresh
  profile per run, for repeat counts like the lessons'. Not tried here:
  whether Brave loads an unpacked extension from the command line would
  need checking first, and it adds a tool. It's worth its own decision if
  manual repeats become the bottleneck.
- **D, fix flags in this phase.** Rejected: a fix made inside a review
  hides what the review found (Lesson 10.18.1 §8, "Common Mistakes").
- **E, release without the review.** Rejected: the review is what makes
  the limitations list complete.

---

## 10. Still out of scope

- Pushing, publishing, the Chrome Web Store, and the Chrome pass itself
  (decision 0002).
- Fixing any flag the review or the test raises.
- New detection: shortened URLs, iframe analysis, more button rules.
- Lesson 10.19.1 ("Inspect Mode Entry Point"), beyond mapping it in
  `docs/lesson-map.md` to the popup button that already exists. It's read
  in full first.

---

## Build notes, 2026-10-31

- **The review found 8 new flags,** fixed in none
  (`docs/integration-review.md` §7). The first is Brave's own indexed
  rulesets, tracked in git since 2026-10-13.
- **The fixture's steps carry their predictions,** taken from the real
  rules by `tests/release-fixture.test.js`. That test fails if the page and
  the code disagree. One draft prediction was wrong before any run: step 7
  first said Sign in would also show "Form sends information unencrypted".
  The rule exempts loopback addresses such as the fixture's 127.0.0.1.
- **§5's file count was wrong in the draft:** "6 of them the generated
  filter-list data" counted two folders. The converter writes 9 files, and
  Brave 2 more. Corrected in §5.
- **Lesson 10.19.1** ("Inspect Mode Entry Point") was read in full. Its
  button, closed root and capture-phase listener exist here since Phase 13.
  Its §7 measured that a page's earlier `window` listener and a
  `mousedown` navigation beat its listener, and named registering at
  `document_start` as the remedy, which is our press guard. The fixture's
  step 8 measures whether it holds.
- **Tests:** 897 pass, and the leak test caught 7 of 7 mutants.

---

## Sources

- **The curriculum:**
  - Lesson 10.18.1, §1 ("Why This Lesson Reviews and Does Not Build"), §5
    ("Storage Flow"), §6 ("The Integration Gaps"), §7 ("Sources and
    Verification") and §8 ("Common Mistakes");
  - Lesson 10.18.2, §3 ("Loading the Extension"), §4 ("Testing the
    Popup"), §5 ("Testing Scanning"), §6 ("Testing Inspect Mode") and §8
    ("The Findings Register");
  - Lesson 10.18.3, §1, §4 ("The Git Tag") and §5 ("The MVP Checklist").
- **`WebSentinel_Revised_Project_Proposal.docx`, §25.1** ("Essential MVP
  Features"), read from `curriculum/` on 2026-10-31.
- **This repository, read 2026-10-31:**
  - `extension/manifest.json`;
  - `git log` for the version line;
  - `git ls-files extension`;
  - `git remote` (none);
  - a search of `extension/` for shortened-URL code;
  - `detection/` for iframe rules;
  - `popup/popup.js` for a timeout.
- **Decisions** 0002 §1 and §3, 0004, 0005 §6, 0007, 0009, 0011, 0012,
  0013, 0015.
