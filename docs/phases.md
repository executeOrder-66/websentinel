# Build phase history

Full narrative log of each build phase — course-corrections, what was deliberately
left out and why, and flags for the human reviewer. `CLAUDE.md`'s "Build phases"
section is a condensed current-status summary; this file is the detailed record
behind it. Split out in Phase 7's wrap-up to keep `CLAUDE.md` itself under
Claude Code's recommended ~200-line size (see `CLAUDE.md`'s "Working style" section
for why that matters).

**Lesson citations in this file.** Entries written before 2026-10-01 cite
lesson sections by number ("Lesson 10.5.2 Sec. 31"). Those numbers refer to
earlier versions of the lessons, which have since been revised and
renumbered. They are left as written because this file is a record of what was
decided at the time. For where each point lives in the current lessons, see
`docs/lesson-map.md` and the citations in the code.

## Phase 0 — Constraint envelope decisions

Done. See `docs/decisions/0002-constraint-envelope.md`.

## Phase 1 — Repo + tooling setup

Done.

## Phase 2 — Manifest + skeleton components

Done (`extension/manifest.json`, popup/content/service-worker stubs; JSON
validated and JS syntax-checked). Smoke-tested unpacked in Brave on
2026-09-29 — see "Smoke test" below. That test is also what exposed the
content-script module bug recorded further down; the manifest as written in
this phase did not actually load.

## Phase 3 — Data model contracts

Done, as **documentation** (`docs/models.md`), not code. Lessons 7.2.1/7.2.2 are
Foundation Lessons that explicitly say not to add production model files until an
implementation lesson needs them — so the `Finding`/`Observation`/`Risk Assessment`
shapes are pinned in `docs/models.md` and become real files where Phases 4 and 6
first produce them.

## Phase 4 — Scanners

Done. Course-corrected from the original plan: Lesson 10.3.1 (scanner
architecture) assumes a working popup→service-worker→content-script message path
already exists, which is Lesson 10.2.x, not something deferred to the last phase.
Actual curriculum order followed here: 10.2.1 (popup interface) → 10.2.2 (message
passing) → 10.3.1 (scanner architecture) → 10.3.2 (link scanner) → 10.3.3 (button
scanner) → 10.3.4 (form/iframe scanner). Four scanner modules exist
(`link-scanner.js`, `button-scanner.js`, `form-scanner.js`, `iframe-scanner.js`),
coordinated by `scanner.js`'s `scanPage()`. Each is pure observation — see the
scanner/detection separation rule in `CLAUDE.md`. Notably: `form-scanner.js`
never reads form control values (no `input.value` for any field), and
`iframe-scanner.js` observes only the iframe element, not the embedded document,
and reports `hasSrcdoc` rather than the full `srcdoc` content — both are direct
applications of `CLAUDE.md`'s hard boundary #1/#3, not just this lesson's advice.
Smoke-tested in Brave on 2026-09-29 — see "Smoke test" below. All
four scanners returned non-zero counts on at least one page.

## Phase 5 — URL/destination analysis

Done (10.4.1–10.4.3). `extension/scanner/` gained `url-utils.js`
(parseUrl/toUrl: string → structured URL data, privacy-minimized — no raw
search/hash/credentials), `destination-classifier.js`
(same-origin/cross-origin/special-scheme/invalid, compared by origin, never
hostname alone), and `url-heuristics.js` (six independent structural signal
detectors — IP-address hostname, explicit port, long hostname, deep hostname,
punycode, special scheme — plus `analyzeUrl()` to collect them). All three are
pure functions with no DOM access, reusable across scanners. Wired into
`link-scanner.js` (`url`/`destination`/`signals` fields) and `form-scanner.js`
(`action`/`destination` fields, per Lesson 10.4.2's own worked example — 10.4.3's
heuristics were not extended to forms, since the lesson's practice exercises only
integrate them into the link scanner). Every function verified against the
lessons' own worked test cases before committing. Smoke-tested in Brave
on 2026-09-29 — see "Smoke test" below, including a false positive it
surfaced in `detectSpecialScheme`.

## Phase 6 — Detection + risk engine

Done. 10.5.1 (Detection Engineering Fundamentals) is a Foundation Lesson and
landed as a `docs/models.md` update only (the "Explanation" concept), not code.

10.5.2 (Risk Scoring) is done: `extension/risk/risk-engine.js` exports
`calculateRisk(findings)`, which sums per-finding severity weights (`low: 10,
medium: 25, high: 40`, configurable in one place) and caps the total at 100,
returning `{score, contributions}` — never just a bare number, so the evidence
behind a saturated score isn't lost (see `docs/models.md`'s Risk Assessment
section, course-corrected from Phase 3's placeholder guess). Has its own test
suite (`tests/risk-engine.test.js`, run via `node --test "tests/**/*.test.js"` —
Node's built-in test runner; the glob is required, `node --test tests` fails in
this environment, see `docs/architecture.md`), all 10 cases passing, matching
the lesson's own worked examples.

10.5.3 (Creating Findings) is also done: `extension/detection/` gained
`create-finding.js` (the shared `createFinding(type, severity, score, reasons)`
factory, so every rule produces the same shape rather than inventing its own ad
hoc fields) and `url-structure-rule.js` — the project's first real detection
rule, `detectSuspiciousUrlStructure(link)`. It's deliberately scoped to what
Phase 5's scanner already collects: it turns a link's non-empty `signals` array
(from `url-heuristics.js`) into a Finding of type `suspicious-url-structure`,
with severity `high` for a `javascript:` destination (Lesson 10.4.3 Sec. 19-20
treats that distinctly — it executes code on navigation), `medium` for 2+
combined signals, `low` for one. `score` is stamped from `risk-engine.js`'s
exported `getSeverityWeight()` rather than a second copy of the 10/25/40 table,
so the two stay in sync by construction. Deliberately NOT implemented this pass:
the other four MVP finding types `docs/models.md` lists (external destination,
new-tab navigation, download-indicator link, mismatched visible-text-vs-
destination) — each needs an observation the scanner doesn't collect yet (link
`target`, file-extension heuristics, text-vs-destination comparison), and
"external destination" specifically is not a standalone cross-origin-only rule
because Lesson 10.4.2 Sec. 35 explicitly warns that's too noisy alone. Both new
modules have their own tests (`tests/create-finding.test.js`,
`tests/url-structure-rule.test.js`, fixtures using the exact shape `scanLinks()`
really produces), all passing (20/20 across the full suite at the time).

**Open curriculum gap, flagged not worked around:** 10.5.3's own "What's Next"
section points to a **Lesson 10.5.4 — Integrating the Risk Engine**, but no such
document exists in the project's knowledge base (confirmed via `project_info`'s
full doc list — it jumps from 10.5.3 straight to 10.6.1). Phase 7 already covers
what 10.5.4's teaser describes (wiring detection + risk into the real
message-passing pipeline and the popup), so this gap didn't block the build —
but if the missing lesson doc turns up later, it should be read and reconciled
against however Phase 7 actually got built, in case it specifies something more
precise than this project's own synthesis.

At the time this phase was completed, nothing in the extension yet called
`detectSuspiciousUrlStructure()` or `calculateRisk()` from the real messaging
pipeline — `content.js` only returned raw observations. That wiring, plus
replacing the popup's placeholder status text with real Finding-based
explanations, was completed in Phase 7.

## Phase 7 — Final pipeline integration

Done. Wires the two pure modules built in Phase 6 (`detection/`, `risk/`) into
the real message-passing path, and replaces the popup's placeholder status text
with actual findings.

`extension/background/service-worker.js` is where the composition happens, not
`content.js` or `popup.js`. `detection/` and `risk/` are pure functions over
plain data with no DOM dependency — that's exactly why their test suites run
under plain Node — so they don't belong in `content.js`, whose job is
specifically DOM access. They can't live in `popup.js` either: the "popup
presents; it does not scan, score, or detect" rule in `CLAUDE.md` (and Lesson
10.5.2 Sec. 46, "Do Not Let the UI Calculate the Score") rules that out
directly. That leaves the service worker, which was already the
popup↔content-script messaging hub. `manifest.json`'s `background` block gained
`"type": "module"` so the service worker can `import` the detection and risk
modules with normal ES module syntax — this is a module-loading declaration,
not a permission, so the permission ledger in `docs/architecture.md` is
unchanged. (This paragraph originally said `content_scripts` "already had
this from Phase 2". It had the key, but Chrome doesn't support it there —
see the post-Phase 7 fix below.)

`service-worker.js` now relays the popup's `scan-page` request to the content
script as before, but on a successful response with observations, runs
`detectSuspiciousUrlStructure()` (10.5.3) over every link observation, feeds the
resulting Findings to `calculateRisk()` (10.5.2), and returns `{observations,
findings, risk}` to the popup. `content.js` is unchanged — it still only
returns raw observations, preserving the scanner/detection separation.

`popup.js` was rewritten to render `findings` and `risk` instead of the
placeholder element counts: a risk score line (`Risk score: N/100`, never
phrased as a percentage — Lesson 10.5.2 Sec. 31), and a findings list with
type, severity (shown as text, not color alone, for accessibility), and reasons
per finding. An empty findings list renders as "No suspicious URL patterns
currently detected in this scan" — never "this page is safe"; absence of a
finding is not proof of absence of risk (Lesson 10.5.1 Sec. 27). `popup.js`
still performs zero scoring or detection logic itself, only presentation —
`popup.html`/`popup.css` gained the matching markup/styles.

`tests/pipeline-integration.test.js` covers the detection→risk composition end
to end (a clean page scoring 0, a mixed page scoring 50, and a saturating page
capping at 100 while still preserving all contributions) — the thing Phase 6's
isolated unit tests don't, by design, cover on their own. It deliberately does
not import `service-worker.js` directly, since that file registers a
`chrome.runtime.onMessage` listener at module load time and there's no `chrome`
global under plain Node; it re-creates the same composition against the real,
already-unit-tested exports instead. 23/23 tests passing across the full suite.

**Course correction:** the original phase list planned to add `chrome.storage`
(Lesson 9.5.2) in this phase for "whatever needs to persist across popup
opens." Applying Lesson 9.5.1's own least-privilege test — "if I removed this
permission, which implemented feature would stop working? If 'none', it's not
necessary" — the current MVP has no feature that needs persistence: there is no
settings/config/theme surface in scope, and a scan's findings are naturally
re-derived fresh on each `Scan Page` click. Adding `"storage"` now would be a
permission with no implemented feature behind it, which hard boundary #3
directly forbids. Not added this pass; revisit only if a specific
persistence-needing feature enters scope.

Smoke-tested in Brave on 2026-09-29 — see "Smoke test" below. Also not
yet reviewed against Lessons 9.3.1/9.3.2/9.3.3 (popup/content-script/service-
worker foundation lessons) or 9.4.1 (message passing foundation) to confirm
nothing in their guidance is missing from the existing messaging code — flagged
for whoever reviews this phase, since it wasn't done as part of this build
pass.

### Post-Phase 7 fix — content scripts can't be ES modules

The first real-browser load showed `Uncaught SyntaxError: Cannot use import
statement outside a module` at `content/content.js:7`, so the content
script's message listener never registered and every scan ended in "Unable
to contact the page." Cause: since Phase 2, `manifest.json` had
`"type": "module"` on the `content_scripts` entry, but that isn't a
supported key there. Chrome's
[content_scripts reference](https://developer.chrome.com/docs/extensions/reference/manifest/content-scripts)
lists `matches`, `js`, `css`, `run_at`, `world`, `all_frames`,
`match_about_blank`, `match_origin_as_fallback`, and the glob/exclude keys —
no `type`. (`"type": "module"` *is* supported on `background`, so the
service worker is unaffected.) None of the earlier checks caught it:
`node --check` accepts `import` syntax, and the test suite only covers
`detection/`/`risk/`, not the content-script load path.

Fix: `scanner/*.js` and `content.js` are now classic scripts, with no
`import`/`export`, listed in dependency order in the `content_scripts` `js`
array. They share the extension's isolated-world global scope, so page
scripts still can't see them. `content.js` must stay last in the array.
Rejected alternative: calling dynamic `import()` from `content.js`. That would
mean listing `scanner/*.js` under `web_accessible_resources`, which lets any
website fetch those files and detect that WebSentinel is installed. That's
new exposure with no feature benefit, and it runs against hard boundary #3.
Bundling isn't an option either, since there's no build step.

### Smoke test — 2026-09-29

Loaded unpacked in **Brave** and scanned three real sites. (An earlier
revision of this section said "Chrome"; every screenshot from the test shows
Brave's address bar. Brave is Chromium-based and uses the same extension
platform, so the result is strong evidence for Chrome, but it is not a Chrome
run. Brave has since been adopted as this phase's verification browser — see
decision 0002 §1's amendment.) The sites:
a security blog
(cloudsek.com), youtube.com, and a manga piracy site (ww3.mangafreak.me).

Confirmed working end to end: the content script loads and registers its
listener; popup → service worker → content script → scanner → detection →
risk → popup completes; all four scanners return non-zero counts across the
three pages (YouTube alone gave 6172 elements, 141 links, 128 buttons, 1
form, 2 iframes); and a `Finding` renders in the popup with its type label,
severity, and reason list.

Not covered, and still unverified in a browser:

- Only a **low**-severity finding has rendered. The medium and high branches
  of `detectSuspiciousUrlStructure`, the multi-finding list, and the
  `MAX_SCORE` cap have unit-test coverage but have not been seen in the UI.
  A local fixture page exercising all three tiers was prepared but not run;
  it is not in the repo. (Closed by the third pass below.)
- `#page-status` in `popup.html` read "Ready" on every scan. Confirmed dead —
  nothing ever writes to it. Tracked as a cleanup, not a regression.

**Open flag — false positive.** On YouTube the only finding was
`The destination uses the chrome-extension: scheme.` (low, 10 points). The
page itself did not author that link; it is DOM injected by some *other*
installed extension. `detectSpecialScheme` in `scanner/url-heuristics.js`
treats every non-`http(s)` protocol as a signal, so `chrome-extension:` URLs
trip it. This is noise about the user's own browser environment rather than
about the page being scanned, and it inflates the risk score by 10 on any
page where another extension injects UI.

**Fixed** in `detection/url-structure-rule.js`: the rule now returns `null`
for any link whose destination protocol is `chrome-extension:`. The fix went
in `detection/`, not the scanner — the scanner is correct that a non-`http(s)`
destination exists and `detectSpecialScheme()` is right to report it; what
changes is the interpretation, which is detection's job. Three regression
tests cover it, including one asserting that `javascript:` destinations still
escalate to high, so the exclusion stays keyed to `chrome-extension:` rather
than to special schemes generally.

Known limitation, recorded rather than papered over: a page could itself
author `<a href="chrome-extension://...">`, and the DOM offers no way to
distinguish that from an injected link. Both are suppressed. The injected
case is common and the page-authored case is rare and weak evidence on its
own, so that trade is deliberate.

One more calibration note from this test, worth keeping in view: the piracy
site scored **0/100** with 700 links and no findings. That is the expected
output of the rules as built — none of the structural URL heuristics fire on
ordinary `https` links — and it is a concrete illustration of why
`CLAUDE.md` hard boundary #4 forbids reading an empty finding list as "safe."
The popup's wording ("No suspicious URL patterns currently detected in this
scan") holds up here; it should stay that careful as more rules land.

### Post-smoke-test — findings aggregate by type

The smoke test made a latent scoring problem concrete. Detection rules are
element-scoped, `collectFindings()` ran them across every link, and
`calculateRisk()` summed the lot against its cap of 100. On the 700-link page
from that test, any rule that fires on ordinary links would have pinned the
score at 100 permanently — and a page with three common-case matches would
have been indistinguishable from one with three serious problems. The single
existing rule masked this, because its heuristics rarely fire on ordinary
`https` links. Every remaining MVP finding type would have exposed it.

Fixed before building those rules rather than after. `Finding` gains a
`count` field and `detection/aggregate-findings.js` collapses per-element
Findings to one per type: `count` sums, `reasons` merge with exact duplicates
removed, `severity` takes the highest seen. Each type therefore contributes
its severity weight exactly once. The rules stay element-scoped and
individually testable; the page-level reshaping lives in one module. It sits
in `detection/` deliberately — not `risk/`, which must only sum what it is
given, and not `popup/`, which must not compute anything (`CLAUDE.md`
pipeline separation). Contract recorded in `docs/models.md`; the popup now
shows "Matched N elements on this page" per finding.

Two consequences worth stating plainly rather than discovering later:

- **The score is coarse right now.** Every Finding today has the same type,
  so the whole pipeline can only return 0, 10, 25, or 40. The range widens
  as each new rule type lands. This is the design working, but anyone
  reading a score before then should know how few values it can take.
- **An expectation in the test suite reversed.** `pipeline-integration`
  previously asserted that three flagged links produce three Findings and a
  capped score of 100, described there as Lesson 10.5.2's saturation rule.
  It now asserts one Finding with `count: 3` and a score of 40. The old
  assertion was pinning the bug in place. Flagged for review, since it is a
  deliberate reversal of a previously-committed expectation, not a
  refactor — if the lesson's saturation guidance was meant to be read
  literally at the per-element level, this is the decision to revisit.

### Second detection rule — text/destination mismatch

`detection/text-destination-mismatch-rule.js` implements the
"mismatched visible-text-vs-destination" type from `docs/models.md`: a link
whose entire visible text names one host while its `href` points at another.
It needed no scanner changes — `scanLinks()` has collected both `text` and a
parsed `url` since Phases 4–5 — which is why it was built before the two
types that do need new observations.

Three judgement calls worth reviewing:

- **Whole-text only.** The rule fires when the link's entire text is a host
  or URL, not when one is embedded in a sentence. "Go to paypal.com to
  continue" is not flagged. Matching inside prose would fire on ordinary
  pages that merely mention a domain; a rule that cries wolf is worse than
  one that misses a case, given the project's premise is findings a user can
  trust.
- **A filename blocklist.** `index.html` and `report.pdf` are shaped exactly
  like hostnames, and nothing about their shape distinguishes them, so the
  rule carries an explicit list of filename endings. It is a heuristic with
  a real maintenance cost, kept because the alternative is flagging every
  file-listing page on the web.
- **Subdomain relationships are not mismatches.** Text "google.com" pointing
  at `mail.google.com` (or the reverse) does not fire. The check is a
  label-boundary suffix test, which is safe to do without a public suffix
  list: `paypal.com.evil.example` does not end with `.paypal.com`, so the
  classic lookalike construction is still caught. What it cannot do —
  recorded rather than glossed — is tell a legitimate subdomain from an
  attacker-controlled one on a host that permits arbitrary subdomains. That
  needs the public suffix list, which this project deliberately does not
  carry (see `destination-classifier.js`).

Severity is `medium`, and the reason text states what the link says and
where it points without calling it phishing — mismatches have legitimate
causes (link shorteners, tracking redirectors, a CMS rewriting hrefs), and
per hard boundary #4 the finding reports evidence rather than a verdict.
Expect this rule to fire on search-engine and aggregator pages, whose links
genuinely do route through redirectors.

`service-worker.js` now holds a `LINK_RULES` list rather than calling one
rule by name, so the remaining types drop in without reshaping the file. The
popup's empty-findings message no longer says "no suspicious URL patterns" —
findings are no longer URL-structure-only — and still refuses to read an
empty list as a clean bill of health.

### Second smoke test — 2026-09-29, Brave, after the three changes above

Rescanned youtube.com, ww3.mangafreak.me, and miruro.to with the extension
built from `feat/text-destination-mismatch` (which carries the
extension-injected-link fix, aggregation, and the mismatch rule).

Confirmed:

- **The `chrome-extension:` fix works in the browser.** YouTube went from
  10/100 with one finding to 0/100 with none.
- **The service worker loads the new modules.** Every scan completed with a
  risk score. That requires `service-worker.js`'s import graph —
  including `aggregate-findings.js` and `text-destination-mismatch-rule.js` —
  to have loaded, since a failed import would stop the worker registering.
- **The reworded empty-findings message renders** as written.

Not exercised, because no page produced a finding: the "Matched N elements"
line, the mismatch rule, two finding types on one page, and medium/high
severity rendering. All of these have unit coverage; none has been seen in a
browser yet. (Closed by the third pass below.)

### Third smoke test — 2026-09-29, Brave, local fixture page

Scanned a fixture page served from `localhost:8000` (scratch-only, not
committed) built to trip each rule on purpose, with controls that should not.
Before the browser run, the fixture's expected output was computed in Node by
loading the real scanner files in manifest order and running the real rules,
aggregation, and risk engine over the fixture's own anchors. The popup matched
that prediction exactly:

- 117 elements, 17 links, 3 buttons, 1 form, 1 iframe; risk score 65/100.
- **Potentially suspicious URL structure** — severity HIGH, "Matched 7
  elements on this page", 8 reasons. HIGH comes from the one `javascript:`
  link among seven, confirming the merge takes the highest severity rather
  than averaging.
- **Link text does not match its destination** — severity MEDIUM, "Matched 3
  elements on this page", 3 reasons, including the `paypal.com` →
  `paypal.com.evil.example` lookalike.
- None of the seven controls produced a finding: plain cross-origin link,
  `:443` written out, anchor with no `href`, `www.` prefix, subdomain of the
  named host, `index.html` as link text, and a host named inside a sentence.

With this pass, every popup rendering path has run in a browser: empty
state, a single finding, several findings, all three severities, and the
count line. Still open: `#page-status` is dead (always "Ready"), and the
explicit-port heuristic fires on same-origin links from any dev server on a
non-default port. That second one is expected behavior, but it will be noise
for anyone testing locally.

### Third detection rule — download indicator

`detection/download-indicator-rule.js` implements "download-indicator link".
It needed one scanner addition: `link-scanner.js` now records
`hasDownloadAttribute` and `downloadFilename`, exactly as authored, with no
judgement about whether they take effect.

The rule's behavior around the `download` attribute follows MDN's `<a>`
reference, checked 2026-09-29 rather than recalled: the attribute "only works
for same-origin URLs, or the `blob:` and `data:` schemes," and a server's
`Content-Disposition` filename overrides the attribute's. So the attribute
counts as evidence only where it takes effect, and the reasons say "suggested
file name," never "will be saved as."

Severity tiers, which are judgement calls worth reviewing:

- **low** — an effective `download` attribute, or an archive/disk-image
  extension (`.zip`, `.iso`, …).
- **medium** — an executable, installer, or script extension (`.exe`, `.msi`,
  `.dmg`, `.apk`, `.ps1`, …). Not high, because this is also how most
  legitimate software is distributed.
- **high** — a document-style extension in front of an executable one
  (`invoice.pdf.exe`). This disguise has no comparably common innocent use.

`.com` is deliberately excluded from the executable list: path segments that
end in a domain name (`/redirect/example.com`) are far more common today than
DOS executables. Not detectable from the DOM at all: downloads named only by a
`Content-Disposition` header, and file names carried in the query string
(`/download?file=setup.exe`).

### Fourth smoke test — 2026-09-29, Brave, download rule

The extension was reloaded, since `link-scanner.js` changed, and the fixture
page was extended with five download cases and four more controls. As before,
the expected output was computed from the real code first, and the popup
matched it exactly:

- 168 elements, 26 links, 3 buttons, 1 form, 1 iframe; risk score **100/100**.
  The raw total is 105 (40 + 25 + 40), so this is the first time the
  `MAX_SCORE` cap has rendered in a browser.
- URL structure: HIGH, "Matched 9 elements", 8 reasons. The two new relative
  download links add to it via the dev server's port.
- Text mismatch: MEDIUM, "Matched 3 elements", 3 reasons.
- **Link appears download-related**: HIGH, "Matched 5 elements", 7 reasons,
  ending with the `invoice.pdf.exe` double-extension reason.
- None of the 11 controls fired. That includes a cross-origin link carrying
  `download="setup.exe"`, which confirms the scanner-to-rule path respects
  MDN's same-origin restriction.

### Fourth detection rule — new-tab opener access (narrowed)

`models.md` listed "new-tab navigation" as an MVP type. As scoped, it would
report "this link opens a new tab", which describes a large share of all
outbound links and tells the user nothing worth acting on. The historical
risk — the opened page using `window.opener` to redirect the original tab,
"reverse tabnabbing" — has since been closed by default. MDN, checked
2026-09-29: `target="_blank"` "implicitly provides the same rel behavior as
setting `rel="noopener"`"; `opener` is "effectively, the opposite of
noopener"; `noreferrer` "has the same effect as noopener".

So `detection/new-tab-opener-rule.js` reports only the case that survives:
a cross-origin `target="_blank"` link that explicitly opts back in with
`rel="opener"`. Severity is low. There are legitimate reasons for it, such as
sign-in and payment hand-offs, and the finding is there to make the choice
visible, not to imply intent. `link-scanner.js` now records `target` (raw)
and `rel` (lowercase tokens).

Deliberately not covered, since it would rest on unverified behavior:

- `rel` containing both `opener` and `noopener`/`noreferrer`. MDN doesn't
  say which wins, so the rule doesn't fire.
- Named targets (`target="checkout"`) and non-lowercase `_blank`. Whether
  the implicit-noopener default applies to them wasn't verified, so only
  the exact keyword MDN documents is matched.
- `<form target="_blank">`. No form rules exist yet.

This narrowing departs from the type as listed, so it's flagged here for
review. If a plain "opens a new tab" finding is wanted after all, it can be
added as a separate low type. The deciding question is whether the noise is
acceptable.

### Popup cleanups

Both open popup issues from the smoke tests are fixed:

- **"Current Page" showed "Ready" forever.** `#page-status` had been in
  `popup.html` since Phase 2 with nothing writing to it. It now reads "Not
  scanned yet" before a scan, the scanned page's host afterwards
  ("youtube.com", "localhost:8000"), and "Not scanned" if the scan fails.
  The host comes from the content script: `scanPage()` returns
  `page: { host, protocol }` read from `location`. Getting it from the
  service worker would have needed the `tabs` permission to see the tab's
  URL, which hard boundary #3 rules out when the content script can already
  see it. Host and protocol only, never the full URL, because path and query
  strings can carry session tokens (hard boundary #1). No manifest change.
- **"1 forms, 1 iframes".** Every count in the popup, including the
  per-finding "Matched N elements" line, now goes through one `countOf()`
  helper.

`popup.js` has no unit tests, since it needs a DOM. It was verified by
running the real file in Node against a minimal fake DOM and a fake
`chrome.runtime`, covering singular/plural text, host with and without a
port, the fallback for pages with no host, both error paths, and a check
that a `?session=` query string on the scanned page never appears in the
scan result. That verification is scratch-only; a browser pass is still the
real check.

### Fifth smoke test — 2026-09-29, Brave, new-tab rule and popup fixes

The extension was reloaded (scanner changed) and the fixture page, extended
with the new-tab cases, was scanned. It matched the prediction:

- **Current Page: localhost:8000.** Status line: "Observed 193 elements, 31
  links, 3 buttons, 1 form, 1 iframe. Risk score: 100/100". The singular
  forms confirm the pluralization fix.
- Four findings. The first three are unchanged from the previous pass. The
  fourth, **New tab can reach back to this page**, is LOW, "Matched 1
  element on this page" (the singular count line's first browser render),
  and names `partner.example`.
- None of the four new-tab controls fired: plain `_blank`, explicit
  `noopener noreferrer`, conflicting `opener noreferrer`, and a named
  target.

Not seen in the screenshots: the "Not scanned yet" text before a scan
(static HTML) and the "Not scanned" error state (covered only by the
scratch popup check).

### Scanner and popup regression tests

Every smoke-test expectation so far was checked by a scratch-only script.
That script and its fixture page are now part of the repo:

- `tests/fixtures/smoke-page.html` is the manual smoke-test page. Its
  control links carry `data-control` so tests can find them.
- `tests/smoke-page.test.js` runs the real scanner, `collectFindings()`, and
  risk engine over that page and asserts what the popup showed in Brave:
  31 links, four finding types with their severities, counts, and reason
  counts, a raw 115 capped to 100, and no rule firing on any of the 15
  controls. A deliberately broken rule (the mismatch rule's subdomain
  exemption removed) was used to confirm it fails, and it names the rule
  and control link.
- `tests/scanner.test.js` is the first direct coverage of `scanner/`:
  resolution, null `url` for missing `href`, `download`/`target`/`rel`
  recording, no verdict fields, and `scanPage()` never carrying a query
  string.
- `tests/popup.test.js` covers what the popup renders, including the
  unknown-type fallback, the empty state's "not the same as the page being
  safe," and both error paths.

`scanner/` and `popup/` are classic scripts expecting a DOM, so they run in
a `node:vm` sandbox against a minimal fake DOM (`tests/helpers/`). That uses
no new dependency, since `node:vm` is built in. The fake DOM is regex-based
rather than a parser, and its header lists what it doesn't handle. Browser
smoke tests remain the real check.

Alongside this, `collectFindings()` and `LINK_RULES` moved from
`service-worker.js` into `detection/collect-findings.js`. The service worker
can't be imported under Node, since it registers `chrome.runtime` listeners
on load, so the pipeline test had kept a hand-written copy of the loop that
could silently drift. Both now use the one real function. The service worker
keeps only the messaging.

Suite 83 → 101.

### Form rules, and a form-scanner bug they exposed

**Bug fixed first.** `form-scanner.js` read `form.action`, `form.method`,
`form.target` and `form.elements` directly. MDN (HTMLFormElement, checked
2026-09-29): "Named inputs are added to their owner form instance as
properties, and can overwrite native properties if they share the same name
(e.g., a form with an input named `action` will have its `action` property
return that input instead of the form's `action` HTML attribute)."
WordPress forms routinely carry `<input name="action">`. On those, the
scanner handed an `<input>` element to `toUrl()`, recorded a nonsense
same-origin destination, and missed the real one. It now calls
`HTMLFormElement.prototype`'s own getters with the form as `this`, which
skip the shadowing and return what the browser itself uses. That keeps the
spec default for a missing `action` (the page itself) without
re-implementing it.

**New observation:** `hasPasswordField`. It is true when any control's
`type` is `"password"`, which the browser normalises, so attribute casing
doesn't matter. It never reads a `value`. `docs/models.md` names this exact
shape as allowed ("Form contains a password field"), and the test sandbox
makes every control's `value` throw, so a regression fails loudly.

**Two form rules**, taking `(form, { page })`:

- `unencrypted-form-submission`: the action is plain `http:`. HIGH with a
  password field, MEDIUM without. Loopback hosts are exempt: MDN's Secure
  Contexts page lists `localhost`, `*.localhost`, `127.0.0.0/8` and `::1`
  as potentially trustworthy, and reporting every dev server would be
  noise. `method="dialog"` forms are skipped, since MDN says their action
  is ignored.
- `password-form-other-host`: a password form whose action is on a
  different, unrelated host. MEDIUM, and the reason names both hosts
  without calling it phishing. SSO and separately hosted apps do this
  legitimately.

"Unrelated" reuses the text/destination mismatch rule's host comparison,
now shared as `detection/host-relations.js` so the two rules can't disagree.

**Known gaps and noise**, recorded rather than guessed around:

- Sibling subdomains (`shop.example.com` → `login.example.com`) are
  reported, because telling them from unrelated hosts needs the public
  suffix list. Expect some findings on legitimate multi-host sites.
- A submit button's `formaction` can send the form elsewhere. (Closed
  later — see "Submit-button overrides" below.)
- Password fields outside any `<form>` aren't observed.

The fixture page gained five forms (three that should fire, two controls),
and `tests/smoke-page.test.js` asserts six finding types and a raw 180
capped to 100. A deliberately reintroduced `form.action` read was caught
by the scanner tests, as was a deliberately added `.value` read. Suite
101 → 125. Smoke-tested in Brave — see the sixth smoke test below.

### Scan error messages

Every failure in the service worker used to surface as "Unable to contact
the page." That included a detection rule throwing while analysing a page
it had reached, which sent the user off to reload a tab that was fine.
There are now three messages:

- **No active tab:** "There's no active tab to scan."
- **Page unreachable:** suggests reloading the tab and says the browser's
  own pages can't be scanned. The second part rests on Chrome's
  match-patterns docs, where `<all_urls>` covers only http, https and file.
  The reload advice is only advice. Chrome's content-script docs don't say
  whether tabs open before the extension loaded receive the script, so the
  message doesn't claim that as the cause.
- **Analysis failed:** says it's a WebSentinel bug "not a sign of anything
  about the page" (hard boundary #4), and doesn't mention reloading.

`tests/service-worker.test.js` gives the service worker its first coverage.
It installs a fake `chrome` global, imports the real module, and drives its
listener. Run against the previous service worker, it fails exactly the
three message tests. Suite 125 → 132.

### Sixth smoke test — 2026-09-29, Brave, form rules and error messages

The extension was reloaded (scanner and service worker changed), and
`tests/fixtures/smoke-page.html` was scanned from its new repo location. The
popup matched the page's expected box and `tests/smoke-page.test.js`
exactly:

- Current Page: localhost:8000. "Observed 231 elements, 31 links, 3
  buttons, 6 forms, 1 iframe. Risk score: 100/100."
- Six findings. The four link types are unchanged. **Form submits without
  encryption** is HIGH, 2 elements, 3 reasons. **Password form submits to
  another host** is MEDIUM, 2 elements, naming `login.example` and
  `accounts.example`.
- **`accounts.example` confirms the shadowed-property fix in a real
  browser.** That is the WordPress-style form with `<input name="action">`.
  The Node tests could only show that the scanner calls the prototype
  getter. Whether the browser's getter really skips the shadowing was an
  assumption built into the fake `HTMLFormElement`, and this is the
  evidence it holds.
- Neither control form fired: the password form posting to its own
  localhost origin, and the `method="dialog"` form.

Also scanned `brave://settings`. The popup showed "Not scanned" and the new
unreachable-page message, which is consistent with the match-patterns doc
the message relies on.

### Submit-button overrides (`formaction` / `formmethod`)

This closes the gap left by the form rules. MDN (`<button>`, checked
2026-09-29): `formaction` "Overrides the action attribute of the button's
form owner", and `formmethod` overrides its method, with `dialog` meaning it
"does not transmit the form data at all". So a form whose own action
pointed home, with a submit button sending it elsewhere, got past both form
rules.

`form-scanner.js` now records `submitters`: each submit control carrying
`formaction` or `formmethod`, with its effective action, method, and
destination. Two findings from MDN shaped how it finds them:

- `HTMLFormElement.elements` omits `<input type="image">` "for historical
  reasons", even though image inputs submit like buttons, so `elements`
  couldn't be used.
- A button outside the `<form>` can belong to it through `form="…"`.

So submit controls are queried across the document and matched to their
form through `.form`. A `<button>` counts unless its type is `reset` or
`button`; MDN says an empty or invalid type means submit.

`detection/form-submissions.js` lists every place a form can go: its own
action, then each override. It drops any submission whose method is
`dialog`. That decision is made per submission, because a button's
`formmethod` can turn a dialog form into one that posts. The form's own
action stays in the list even when every button overrides it, since
pressing Enter or calling `form.submit()` can still use it. Both form rules
now iterate that list, and reasons that come from a button say so ("A submit
button on the form sends it to…").

The fixture page gained the three evasion routes (a button inside the form,
an image input, a detached `form="…"` button) and two controls (a
`formmethod="dialog"` button, a `type="button"` button). It also gained one
line of script cancelling all form submissions, so accidentally pressing a
fixture button sends nothing. Making the shared submission list ignore
buttons again fails 6 tests. Suite 132 → 149. Smoke-tested in Brave — see
the seventh smoke test below.

### Seventh smoke test — 2026-09-30, Brave, submit-button overrides

The extension was reloaded (scanner changed) and
`tests/fixtures/smoke-page.html` was rescanned. It matched the page's
expected box and `tests/smoke-page.test.js` exactly:

- "Observed 264 elements, 31 links, 7 buttons, 11 forms, 1 iframe. Risk
  score: 100/100."
- The four link findings are unchanged.
- **Form submits without encryption:** HIGH, 3 elements, 4 reasons,
  ending "A submit button on the form sends it to collector.example over
  http:".
- **Password form submits to another host:** MEDIUM, 5 elements. After
  `login.example` and `accounts.example` come three "one of its submit
  buttons" reasons naming `collector.example`, `images.example` and
  `detached.example`.

The last two are the cases the Node tests could only assume, since they
depend on the fake DOM's model of the browser:

- **`images.example`** confirms that `<input type="image">` is found by the
  document query and matched to its form through `.form`, even though
  `elements` omits it.
- **`detached.example`** confirms that `.form` resolves `form="…"` for a
  button outside the form, and that `formAction` returns the resolved
  override.

Neither `formaction` control fired (the `formmethod="dialog"` button and
the `type="button"` button).

### Real-site scans — 2026-09-30, Brave

These are the first scans of real sites with all six rules in place. They're
recorded as calibration data, since decision 0002 puts tuning after
false-positive data from the core detectors. Nothing was tuned from them yet.

| Site | Score | Findings |
| --- | --- | --- |
| youtube.com | 0/100 | none (141 links, 107 buttons, 1 form, 2 iframes). The `chrome-extension:` false positive stays fixed. |
| ww3.mangafreak.me | 0/100 | none (784 links) |
| mangadex.org | 0/100 | none |
| www13.yts.lu (a YTS clone) | 40/100 | URL structure, HIGH: one `javascript:` link |
| thepiratebay.org | 10/100 | URL structure, LOW, 5 elements: `bitcoin:`, `litecoin:`, `ethereum:` and `monero:` links, plus one unusually long hostname |
| brave://settings | — | unreachable-page message, as designed |

What this shows, stated as observations rather than fixes:

- **False negatives on the manga sites.** The maintainer reports that both
  show ads and open new tabs on ordinary clicks, and neither produced a
  finding. The scanners read static markup, and click-triggered new tabs
  are usually either page-wide script listeners calling `window.open` or
  invisible overlays. Neither leaves anything in the markup the scanners
  read. These sites' code wasn't inspected, so which mechanism they use is
  unverified. Overlay detection is the work decision 0002 defers to
  Lessons 10.6–10.8.
- **Possible over-weighting of `javascript:`.** A single `javascript:` link
  scores HIGH (40/100). `javascript:void(0)` placeholders are common on
  ordinary sites. Whether the YTS clone's link was a placeholder or carried
  code wasn't checked.
- **The Pirate Bay's score comes from cryptocurrency payment links,** not
  anything piracy-specific. Any site with crypto donation links would
  score the same.
- **None of these scores measure "pirate site",** and none can.
  That's a legal and reputational judgment, not browser-observable
  evidence (hard boundary #4). Reputation lookups are out of scope
  (decision 0002), and sending URLs out would break local-first processing
  (hard boundary #2).

### Curriculum reconciliation — 2026-10-01

The course lessons were copied into the gitignored `curriculum/` folder. The
first read against the code found that the course has been substantially
revised since Phases 1–7 were built from it: renamed files, the risk engine
moved into the content scripts, the first detection rule moved to Chapter
10.6, and every cited lesson shortened and renumbered. Decision: **the repo
keeps its own structure.** The lessons decide what to build and the
principles; `docs/lesson-map.md` maps lessons to files and records each
difference.

All lesson citations in `extension/`, `tests/` and `docs/models.md` were
re-checked against the current lesson text and rewritten as `Lesson X.Y.Z §N
("Section title")`. Before this, 36 lines cited sections by their old
numbers. Most pointed past the end of the current lessons, and the rest now
land on different content. Where a point had moved to another lesson, the citation followed
it: "absence of a finding is not proof of absence of risk" is now Lesson
7.2.1 §6, and "the UI does not calculate the score" is Lesson 7.1.1 §4. Two
quotations attributed to lessons no longer appear in them and were replaced
with the current wording.

What the read settled:

- **The saturation-test reversal stands.** Lesson 10.5.2 §3's point about
  saturation is that findings "must never be discarded"; aggregation keeps
  every reason and the count. Lesson 10.5.3 §6 ("Duplicate Findings Can
  Double-Count") names the problem aggregation solves, and defers "real
  deduplication" as "a later concern."
- **The new-tab narrowing has course support.** Lesson 10.4.2 §7 on
  `target="_blank"`: "Record the string; don't flag it."
- **`javascript:` severity is the repo's own call.** Lesson 10.4.3 §3 leaves
  "distinguishing schemes further" to "a later, more specific rule", so
  scoring placeholders like `javascript:void(0)` lower wouldn't contradict
  the course.

What the read found, still **open**:

- **Privacy gap: stored URLs aren't sanitized.** (Fixed — see "Stored URLs
  sanitized" below.) Lesson 10.4.1 §3: "`url.href`
  contains *all* of it — the credentials, the query, and the fragment." The
  repo stores full hrefs in link observations (`url-utils.js`'s `parseUrl()`),
  form `action`s, submit-button overrides, and iframe `src`. A token in a
  query string (`/reset?token=…`) therefore reaches the scan result, which is
  passed through messaging to the service worker and popup. Nothing is
  persisted or sent off the machine, but the data is still collected, which is
  hard boundary #1's territory. `url-utils.js`'s own comment claimed query strings
  weren't collected. That comment now records the gap. The lesson's fix is
  `describeUrl()` (§6): store the href from a copy with credentials, query
  and fragment removed, and record their presence as booleans.
- **The URL-structure rule fires on a single signal and grades by count.**
  (Resolved — see "URL-structure rule tuned" below.)
  Lesson 10.5.1 §4: "A rule that fires on one signal alone is usually a rule
  that will fire constantly on ordinary pages." Lesson 10.4.3 §5: "the number
  of signals fired says nothing reliable about risk." The 2026-09-30
  real-site scans show it: The Pirate Bay's findings were single-signal
  cryptocurrency links. The rule's comment now flags this, and behavior is
  unchanged pending a tuning decision.
- **Rules built ahead of the course haven't been compared with the lessons
  that now cover them:** forms (10.11.x), downloads (10.13.x), opener access
  (10.14.x).
- **Phase 7's review against Lessons 9.3.1–9.3.3 and 9.4.1** is still open.

### Stored URLs sanitized

This fixes the privacy gap found in the reconciliation. Every URL the
scanners store now goes through `sanitizedHref()` in `scanner/url-utils.js`.
It rebuilds the URL from a copy with credentials, query string and fragment
cleared, the approach of Lesson 10.4.1 §6's `describeUrl()`. That covers:

- link observations' `url.href`, which also gains `hasUrlCredentials`
  alongside the existing `hasQuery` and `hasHash`;
- form `action`s and each submit-button override's `action`. Lesson 10.4.1
  §7: a form's action "is a common home for tokens (`/submit?csrf=…`)";
- iframe `src`. An iframe with no `src` now records `null` instead of `""`.

Clearing those parts was checked in Node across http(s), IPv6, `mailto:`,
`javascript:`, `data:`, `blob:`, `about:`, `file:` and `tel:` URLs before
being relied on. None throws, and `mailto:` loses its subject and body.

`tests/scanner.test.js` scans a whole fake page with a `SECRET` marker in
each place one can hide: the page URL, link credentials, query and
fragment, a form action, a button override, and an iframe `src`. It asserts
the marker appears nowhere in `scanPage()`'s result. Making
`sanitizedHref()` return the URL unchanged fails five tests. The fixture
page now carries tokens too (a new control link, a control form's action,
the srcdoc iframe's `src`), and its expected box gives a console check for
the browser. Suite 149 → 156. Smoke-tested in Brave — see the eighth
smoke test below.

**Open question, not decided here** (resolved — see "URL-structure rule
tuned" below): the path is kept, as in the lesson's
version, because the download rule needs file extensions. For
non-http(s) schemes the path is the whole payload: a `javascript:` URL's
code, a `data:` URL's content. Those come from the page, not the user, but
can be large, and code can embed values. Whether to drop them for special
schemes ties in with the planned `javascript:` tuning, which may need to
tell `void(0)` apart from real code.

### Eighth smoke test — 2026-10-03, Brave, URL sanitization

With the extension reloaded (scanner changed), the fixture page's popup
matched its expected box: "Observed 273 elements, 32 links, 7 buttons, 11
forms, 1 iframe. Risk score: 100/100," and the same six findings, counts and
reasons as the seventh test. The new token-carrying control link produced no
finding.

The popup can't show the fix itself, since findings name hosts, never full
URLs. So the fixture's console check was run in the page's DevTools, in
WebSentinel's content-script context:
`JSON.stringify(scanPage()).includes("SECRET")` returned **`false`**. The
real scanner, running in Brave on real DOM elements, didn't carry the
fixture's tokens (link query and fragment, form action, iframe `src`) into
its result.

The console also showed two 404s from the fixture itself: a nonexistent
`sign-in.png` on the image submit button, and the browser's automatic
`favicon.ico` request. Neither came from the extension. Both are now
suppressed with inline `data:` URLs, so a clean console means a clean run.
The page's instructions also mention the browser's "allow pasting" prompt.

### URL-structure rule tuned

Decided 2026-10-03 from the real-site calibration data and Lessons 10.5.1
§4 and 10.4.3 §5:

- **A lone signal no longer produces a finding.** Lesson 10.5.1 §4: "A rule
  that fires on one signal alone is usually a rule that will fire constantly
  on ordinary pages." A `mailto:`, `tel:` or cryptocurrency link, a long
  hostname, a punycode label, or a port on its own is now silent. Two or
  more signals on one destination are reported as MEDIUM, and severity
  doesn't climb further with the count: "the number of signals fired says
  nothing reliable about risk" (10.4.3 §5). On the 2026-09-30 scans, The
  Pirate Bay's 10/100 came entirely from single-signal links.
- **`javascript:` links that run code are the one single-signal exception,
  at HIGH.** Placeholders that run nothing produce no finding:
  `javascript:void(0)`, `void 0`, `;` and empty, with optional trailing `;`,
  whitespace, and percent-encoding. The finding adds the reason "The link
  runs script code when followed, rather than being an empty placeholder
  such as javascript:void(0)." Only those forms count as placeholders;
  `void(null)` is treated as code.

**A bypass found while building it.** The URL sanitization from the
previous section stripped a `javascript:` URL's query and fragment, and the
URL parser files anything after `?` or `#` under those even for script
URLs. `javascript:void(0)?0:alert(1)` would therefore have been stored as
`void(0)`, judged a placeholder, and skipped, though clicking it runs
`alert(1)`. Script code is now taken from the whole href. The parser's split
was checked in Node first, and the case is tested end to end through the
real scanner and on the fixture page.

**Every uncertain case resolves toward "code".** A script cut at the
100-character cap is never a placeholder (`pathTruncated`), since spaces
after `void(0)` could otherwise push real code past the cut. Code that won't
percent-decode is never a placeholder, and neither is a missing path.

**Storage, resolving the open question above:** `data:` URLs keep only their
media type. `javascript:` URLs keep their code, capped. See `docs/models.md`.

The fixture page now has two code-running script links (one with the `?`
bypass) and an IP-with-port link as its URL-structure findings, giving HIGH,
3 elements, 4 reasons. The five single-signal links and four placeholder
forms are controls. That makes 37 links, 25 of them controls. Mutation
checks: reading the code from the path alone fails 4 tests, and dropping the
two-signal requirement fails 6. Suite 156 → 167. Smoke-tested in Brave — see
the ninth smoke test below.

### Ninth smoke test — 2026-10-04, Brave, URL-structure tuning

With the extension reloaded (scanner and rule changed), the fixture page's
popup matched its expected box exactly: "Observed 282 elements, 37 links, 7
buttons, 11 forms, 1 iframe. Risk score: 100/100." **Potentially suspicious
URL structure** was HIGH, "Matched 3 elements", with 4 reasons, including
"The link runs script code when followed…". The other five findings were
unchanged.

The count is the evidence. The three are the code-running script link, the
`?`-bypass link, and the IP-with-port link. Had Brave's URL parser split the
bypass link's code the way `url.pathname` does, the count would be 2. Had
any of the nine new controls fired (five single-signal links, four
placeholder forms), it would be above 3.

Not run in this pass: the console token check (unchanged for http(s) URLs
by this branch), and rescans of The Pirate Bay and the YTS clone. Those
rescans would be the first real-site calibration result for the tuning.

### Destinations classified against the page, not the base URL — 2026-10-04

Found while comparing the form rules with Lessons 10.11.1–10.11.3. The link
and form scanners classified every destination against `document.baseURI`.
Lesson 10.4.2's `scanLinks()` uses `window.location.href`, and Lesson
10.11.1 §5 ("Relative Actions and the Base URL") shows a page can set the
base to anything with `<base href>`, including from script after load.

The consequence, reproduced against the real scanner code before the fix:
on `bank.example`, a password form with
`<base href="https://collector.example/x/">` and `action="steal"` resolved
to `https://collector.example/x/steal` and was classified **same-origin**,
so `password-form-other-host` returned nothing. The same trick hid a
`rel="opener"` link from the new-tab rule, and could make the download rule
count a `download` attribute the browser ignores on a cross-origin link.

The fix is one line in each scanner: `currentUrl` is now
`toUrl(location.href)`. Relative URLs still resolve against
`document.baseURI`, which is where the browser sends them. Tests: two
scanner tests with a base on another origin, and a second fixture page,
`tests/fixtures/base-page.html`, with its own test, because a `<base>`
element would move every relative URL on the main fixture. The test
helper's `fakeDocument()` takes an optional `baseURI` for this. Mutation
check: putting `document.baseURI` back fails both scanner tests and the
base-page findings test. Suite
169 → 172. Also fixed: a stale note on the main fixture that still said
its relative links trip the port heuristic.

Smoke-tested in Brave — see the tenth smoke test below.

### Tenth smoke test — 2026-10-05, Brave, base-URL classification

With the extension reloaded, `base-page.html`'s popup matched its expected
box exactly: "Observed 77 elements, 2 links, 0 buttons, 2 forms, 0 iframes.
Risk score: 35/100." **New tab can reach back to this page** was LOW, 1
element, naming `collector.example`. **Password form submits to another
host** was MEDIUM, 1 element, "submits to "collector.example", not to this
page's host "localhost"." Both reasons naming `collector.example` show
Brave resolved the relative URLs through the `<base>` element, and the
findings existing at all show the comparison used `localhost:8000`. The two
controls (absolute URLs back to `localhost:8000`) produced nothing.

`smoke-page.html` still matched its box: the same six findings, counts and
reasons, 100/100. Its element count went from 282 to 281 because the
rewritten note lost its one `<code>` element.

Not run: the old build against `base-page.html` in Brave. That it scored
0/100 there is shown by the Node tests failing against the old line, not
by a browser run.

### Download rule recalibrated — 2026-10-05

Follows the comparison with Lesson 10.13.2 (see `docs/lesson-map.md`). The
rule reported a lone executable name (medium), a lone archive name (low)
and a working `download` attribute (low). 10.13.2 §11 calls flagging every
risky file type a mistake, since it "would fire on every software
download", and each is a single signal in Lesson 10.5.1 §4's sense.

**Now:** only a double extension is reported, a document-, image-, media-
or archive-style extension in front of one for a program, script, shortcut
or disk image. Each such link adds one reason, at **medium**
(decided with the user 2026-10-05). The lesson rates its own version
medium because "nothing here observes what the file does", and our rule
has less evidence than the lesson's: it reads the link, not the name the
browser saved the file under. The extension table is the lesson's (§4),
which cites its sources. Those sources were not re-read for this change.
`com` and `app` are left out of it because both are top-level domains and
a path like `/out/mp3.com` would match. The `download` attribute still
decides where the file name comes from: its value where the browser
honours it (same-origin, `blob:`, `data:`), the path otherwise.

New reason wording, built from the lesson's category phrases: "The
destination file name "invoice.pdf.exe" has two extensions: ".pdf" looks
like a document, and ".exe" is for a program or installer." A
`download`-attribute name says "suggested file name" instead.

Fixture: Group 3 has two reported links (the path case and a same-origin
`download="statement.pdf.exe"`) and six controls, including the four former
findings, a `.tar.gz`, and a cross-origin link whose ignored `download`
suggests `report.pdf.exe`. 40 links, 31 controls. The download finding is
MEDIUM, 2 elements, 2 reasons, and the raw total falls from 180 to 165 (the
score still caps at 100). Mutation check: dropping the inner-extension
condition fails 4 unit tests. Suite 172 → 171, because the rewritten unit
file has one test fewer.

Smoke-tested in Brave — see the eleventh smoke test below.

### Eleventh smoke test — 2026-10-06, Brave, download rule

With the extension reloaded, the fixture page's popup matched its expected
box exactly: "Observed 283 elements, 40 links, 7 buttons, 11 forms, 1
iframe. Risk score: 100/100." **Link appears download-related** was MEDIUM,
"Matched 2 elements", with the two expected reasons, one naming the
destination file name "invoice.pdf.exe" and one the suggested file name
"statement.pdf.exe". The second shows Brave reports the `download`
attribute's value and WebSentinel classified that relative link as
same-origin. Had any of the six Group 3 controls fired, the count would be
above 2. The other five findings were unchanged.

The element count rose from 281 to 283, matching the two tags the Group 3
rewrite added to the markup.

### Form rules aligned with Lessons 10.11.2 and 10.11.3 — 2026-10-06

Three changes from the comparison recorded in `docs/lesson-map.md`, agreed
with the user:

1. **Password fields declared by `autocomplete`.** `hasPasswordField` is
   now also true for a field whose `autocomplete` declares
   `current-password` or `new-password`, after an optional `section-*` and
   the modifier tokens (Lesson 10.11.2 §4–§5). That is the field a "show
   password" toggle has switched to `type="text"`. The scanner reads the
   `autocomplete` property and still never `value`. Hidden and button-like
   inputs are skipped, and a field merely *named* `password` doesn't count.
   The fake DOM gained an `autocomplete` property for this. It lowercases
   and collapses whitespace but doesn't model the browser returning `""`
   for an ungrammatical value.
2. **Wording.** Reasons now say "declares a password field", "its action
   resolves to" and "A submit button sends the form to" instead of
   "contains" and "submits to". Lesson 10.11.3 §5 says "contains" and
   "submits" claim more than markup shows: page script can send the fields
   anywhere (10.11.1 §7). The popup titles changed for the same reason:
   "Form's destination isn't encrypted" and "Password form's destination is
   another host".
3. **Plain-http forms on plain-http pages.** A form without a password field
   is reported for an `http:` destination only when the page isn't `http:`,
   following 10.11.3 §4: "An http: page submitting to http: is not flagged,
   because the page's own transport is a separate question." A form with a
   password field is still HIGH on any page; the lesson wouldn't flag that
   case on an http: page, and this is a deliberate difference. Missing page
   context still reports.

Fixture: the newsletter form is now a control (the page is served over
http). A new form with a `type="text"` field declared
`autocomplete="current-password"` posting to `signin.example` is reported,
and a text field merely named `password` posting to another host is a
control. 13 forms, 7 of them controls. Unencrypted: HIGH, 2 elements, 3
reasons. Other host: MEDIUM, 6 elements, 6 reasons. The raw total is
unchanged at 165. Mutation checks: reading `type` alone fails the new
scanner test, and dropping the page condition fails 4 tests. Suite
171 → 178.

Smoke-tested in Brave — see the twelfth smoke test below.

### Twelfth smoke test — 2026-10-06, Brave, form rules

With the extension reloaded, both fixture pages matched their expected
boxes exactly.

`smoke-page.html`: "Observed 296 elements, 40 links, 7 buttons, 13 forms, 1
iframe. Risk score: 100/100." **Form's destination isn't encrypted** was
HIGH, 2 elements, 3 reasons: the newsletter form, now a control on this
http page, no longer appears. **Password form's destination is another
host** was MEDIUM, 6 elements, 6 reasons, the last "…its action resolves
to "signin.example"…". That form's field is `type="text"` with
`autocomplete="current-password"`, so the reason shows Brave's
`autocomplete` property returns the value the scanner matches. The text
field merely named `password` produced nothing. The four link findings were
unchanged, and every reason used the new wording and titles. The element
count rose from 283 to 296, matching the 13 tags the change added.

`base-page.html`: still 35/100 with the same two findings, the password
finding now titled "Password form's destination is another host" and
reading "…its action resolves to "collector.example"…".

Not testable on the fixture: the https-page side of change 3 (a plain-http
form without a password field reported from an https: page). The fixture
is served over http, so that case rests on the unit tests.

### Real-site scans — 2026-10-06, Brave

The first real-site scans since the URL-structure, base-URL, download and
form changes.

| Site | Score | Findings |
| --- | --- | --- |
| thepiratebay.org/index.html | 0/100 | none (16 links, 1 form). Was 10/100 on 2026-09-30, from single-signal cryptocurrency links. |
| www.youtube.com | 0/100 | none (140 links, 109 buttons, 1 form, 2 iframes) |
| mangakatana.com, a chapter page | 0/100 | none (138 links, 19 buttons, 7 forms) |
| yts.gg/movies/se7en-1995 | 25/100 | text/destination mismatch, MEDIUM, 4 elements: "The link text reads "720p.bluray", but the destination host is "yts.gg"", and the same for "1080p.bluray" |

- **The Pirate Bay's drop to 0** is the single-signal change working on a
  real page.
- **The yts.gg finding is a false positive.** The quality tabs read
  "720p.BluRay", which matches the rule's host shape, and "bluray" was not
  in its filename list. Fixed in the next section.
- **yts.gg is not the 2026-09-30 YTS clone** (`www13.yts.lu`), so these
  scans say nothing about whether that site's `javascript:` link was a
  placeholder.
- **mangakatana.com is a new site,** not one of the two manga sites scanned
  before. It shows an ad overlay in the screenshot, and 0/100 is expected:
  overlays are behavioural, and overlay detection is deferred (decision
  0002).

### Mismatch rule needs a real top-level domain — 2026-10-06

Link text now names a host only if its final label is a top-level domain
in the DNS root zone. The list is `detection/top-level-domains.js`,
generated from IANA's `tlds-alpha-by-domain.txt` (version 2026100500,
downloaded 2026-10-06, 1,437 entries) and checked to match the downloaded
file entry for entry. It is static data, and nothing is fetched at
runtime. "bluray", "hdtv", "dvd" and "webrip" aren't TLDs, so quality
labels like "720p.BluRay" no longer match.

**A second check, for real TLDs used as words.** "web", "film", "video",
"movie", "stream" and "rip" *are* TLDs, so the TLD check alone still read a
"1080p.WEB" tab, common on YTS pages, as a host. Of three options (leave it,
check how the text is written, or require `https://`/`www.`/a path for newer
TLDs), the user chose the second. Text isn't a host claim when its final
label has capitals after lowercase letters earlier in the host: "1080p.WEB"
and "Socket.IO" aren't, while "PayPal.com" and "PAYPAL.COM" still are.
This is a judgment about how people write domains, not a sourced rule. Its
two costs are pinned in tests: a page can write "paypal.COM" to avoid it
(avoiding the rule was already easy), and title-cased "Amazon.Com" is
missed.

The filename list stays: "zip", "mov" and "md" are both file extensions
and TLDs. A stale TLD list fails toward fewer findings, since a TLD added
later isn't recognised. The user also asked whether a link staying on the
current site should be exempt. It shouldn't: a fake site's "paypal.com"
link to its own login page stays on-site and is the case this rule exists
for, while on-site redirectors are an innocent mismatch the wording
already allows for. Fixture: two new control links, "720p.BluRay" and
"1080p.WEB" (42 links, 33 controls). Mutation checks: dropping the TLD
condition fails the BluRay regression test, and dropping the writing check
fails 2 tests. Suite 178 → 186.

Smoke-tested in Brave — see the thirteenth smoke test below.

### Thirteenth smoke test — 2026-10-06, Brave, mismatch-rule host check

With the extension reloaded:

- **`yts.gg/movies/se7en-1995`: 0/100**, no findings (145 links, 7 buttons,
  5 forms). It was 25/100 earlier the same day from the "720p.BluRay" and
  "1080p.BluRay" buttons.
- **`smoke-page.html`** matched its expected box: "Observed 300 elements, 42
  links, 7 buttons, 13 forms, 1 iframe. Risk score: 100/100." **Link text
  does not match its destination** still showed 3 elements, the three
  intended mismatches, so neither new control ("720p.BluRay",
  "1080p.WEB") fired. The other five findings were unchanged. The element
  count rose from 296 to 300, matching the four tags the two controls
  added.

Not run: a real page with WEB-release buttons. The user notes yts.gg
lists every quality on one movie page, with each button downloading a
`.torrent` file. The fixture's "1080p.WEB" control is the in-browser check
for that case. A `.torrent` name isn't in the download rule's risky
categories, so those buttons aren't download findings either.

### Phase 7 review against Lessons 9.3.1–9.3.3 and 9.4.1 — 2026-10-06

Closes the review left open since Phase 7. All four lessons were read in
full against `manifest.json`, `popup/`, `content/content.js` and
`background/service-worker.js`, and the browser-behaviour questions were
checked on developer.chrome.com (messaging guide, `content_scripts`
manifest reference, `runtime.MessageSender`). Quotes below are as the fetch
tool returned them.

**What matches:** the popup presents and never scans or scores (9.3.1 §6).
The content script collects observations only and never reads `value`
(9.3.2 §6–§7). The service worker is event-driven, keeps no state between
events, and has no DOM access (9.3.3 §4–§6). Messages are typed plain JSON
(9.4.1 §2, §7), `message.type` is checked (§9), `chrome.tabs.sendMessage()`
is in a `try`/`catch` (§10), untrusted text is rendered with `textContent`
(§9), and one-time messages are used rather than ports (§11). `run_at` is
omitted from the manifest; Chrome's reference gives `"document_idle"` ("This
is the default"), the lesson's value. The async reply uses `return true`,
which Chrome documents for all versions; returning a promise works only
"From Chrome 148".

**Two gaps, both fixed.** Chrome's messaging guide says: "Content scripts
are less trustworthy than the extension service worker. For example, a
malicious web page might be able to compromise the rendering process that
runs the content scripts." and "Assume that messages from a content script
might have been crafted by an attacker and make sure to validate and
sanitize all input."

1. **Any extension context could request a scan.** The service worker
   answered "scan-page" from any sender, including a content script, and
   returned the scan of the *active* tab. A compromised renderer could have
   read another site's observations that way. It now answers only the popup:
   no `sender.tab` (present "only ... when the connection was opened from a
   tab (including content scripts)"), and `sender.url` is this extension's
   popup page, compared by scheme, host and path. A first version compared
   `origin`, and its test caught that a `chrome-extension:` URL's origin is
   opaque (`"null"`) under the URL standard, so any extension's popup would
   have matched. Lesson 9.4.1 §10 says not to add sender validation "before
   a feature actually needs it". A handler that returns another tab's data
   is that need.
2. **A content script's reply was trusted.** A reply without `observations`
   was passed to the popup unchanged, so its `message` would have appeared
   as WebSentinel's own status line, for example "it is safe". Replies are
   now checked (`page` an object, `elementCount` an integer, the four lists
   arrays of objects). Anything else gets a fixed message: "The page's scan
   came back in a form WebSentinel couldn't read, so it wasn't analysed."
   It doesn't guess whether the cause is a bug or the page.

**Noted, not changed:** the service worker sends the popup the full
observations, though the popup reads only `page` and the counts. Lesson
9.4.1 §9 says to send "only the fields the receiver actually needs". Both
sides are extension contexts, so nothing leaves the extension. A trim is
proposed to the user, not done.

Tests: the service-worker harness now sends from a popup-shaped sender. New
tests cover seven rejected senders (the active tab isn't even looked up),
six malformed replies, and a reply claiming the page "is safe", which never
reaches the popup. Mutation checks: removing the sender check fails the
sender test, and reverting to the old reply check fails the malformed-reply
test. Suite 186 → 188.

Smoke-tested in Brave — see the fourteenth smoke test below.

### Fourteenth smoke test — 2026-10-06, Brave, message trust boundary

With the extension reloaded:

- **The real popup passes the sender check.** `smoke-page.html` scanned
  exactly as before: "Observed 300 elements, 42 links, 7 buttons, 13 forms,
  1 iframe. Risk score: 100/100.", same six findings. Had Brave's
  `sender.url` for the popup differed from `chrome.runtime.getURL(...)`,
  every scan would have failed.
- **A content script's scan request is refused.** In the page's DevTools,
  in a WebSentinel content-script context,
  `chrome.runtime.sendMessage({ type: "scan-page" })` resolved to
  `undefined` (Brave resolved rather than rejected). Before the fix it
  would have returned the active tab's scan.

The console's context dropdown listed **two** "WebSentinel" content-script
contexts. In one, `chrome.runtime` was undefined ("Cannot read properties
of undefined (reading 'sendMessage')"); the other is the one above. The
likely explanation is a content script left over from before the extension
was reloaded. The other is a second installed copy. Not yet told apart: a
page reload that leaves one context would confirm the first.

The popup's trimmed response (send only page and counts) is deferred to
the summary-popup work, at the user's request.

### Summary popup and full-report page — 2026-10-06

The user asked earlier for "a short but useful summary at a glance", with the
detail on a full-report tab. The project proposal says the same (§7: the
popup is a "remote control"; §8: "Detailed results will open in a dedicated
WebSentinel dashboard tab rather than being squeezed into the extension
popup"). The dashboard lessons (10.16) aren't in `curriculum/` yet, so the
proposal was the design source. Two decisions were the user's:

- **The report's data is kept in `chrome.storage.session`** (option chosen
  over re-scanning the tab when the report opens), so the report shows
  exactly the scan the popup summarised. This adds the **`storage`
  permission**, the manifest's first. It's recorded in the permission ledger
  (`docs/architecture.md`). Chrome's permissions list shows no install
  warning for it.
- **The headline is the highest severity and the score**: "Highest
  severity: high. Risk score: 100/100." It isn't a risk-level label like
  the proposal's "ELEVATED": neither the risk engine nor Lesson 10.5.2
  defines score bands, so those cut-offs would have been invented.

**How it works.** After a scan the service worker builds a record (page,
counts, findings with reasons, risk breakdown; no raw observations) and
stores it under `scan:<tabId>` (`storage/scan-store.js`). It follows Lesson
10.10.3: only the worker writes, extension pages read directly, and there is
no message that returns a stored scan. Closing the tab removes its record
(`tabs.onRemoved`, no permission needed per Chrome's tabs reference).
Incognito tabs are scanned but not stored, and the popup says why. A storage
failure costs the report, not the scan.

The popup now gets only what it shows: page, counts, score, and each
finding's type, severity and count. It doesn't get the reasons or the raw
observations. This is the Lesson 9.4.1 §9 trim deferred from the Phase 7
review. It shows the headline, one line per finding type (highest severity
first), a note ("These are patterns in the page's code, not proof of
harm…"), and **Open full report**, which opens `report/report.html?tab=<id>`.
The report shows the page, scan time, headline, counts, every finding with
its reasons, and "How the score adds up" from the risk engine's
`contributions`, including the cap. Everything is rendered with
`textContent`. Labels and ordering live in `popup/presentation.js`, shared by
both pages, so they always agree.

Tests: the service worker stores the record, keeps reasons and observations
out of the popup's message, skips incognito, survives a storage failure,
and removes a closed tab's record. The popup tests cover the headline,
severity ordering and the report offer for each `report` value. A new
`tests/report.test.js` covers rendering, the score breakdown and cap, the
unavailable state (missing, malformed, unreadable, bad tab id) and the key
matching `scan-store.js`; it also checks no HTML insertion. Mutation checks:
storing incognito tabs, sending reasons to the popup, a mismatched key, and
unsorted popup lines each fail at least one test. Both fixtures' expected
boxes are split into popup and full report. Suite 188 → 207.

Smoke-tested in Brave — see the fifteenth smoke test below.

### Fifteenth smoke test — 2026-10-09, Brave, summary popup and full report

With the extension reloaded (new `storage` permission) and the fixture tabs
reloaded:

- **`smoke-page.html` popup:** "Highest severity: high. Risk score:
  100/100.", then six lines highest first: URL structure (HIGH, 3),
  unencrypted form (HIGH, 2), mismatch (MEDIUM, 3), download (MEDIUM, 2),
  password form (MEDIUM, 6), new tab (LOW, 1). Then the note and **Open full
  report**. No reasons in the popup.
- **Its full report** (saved as HTML by the user and compared line by line):
  heading `localhost:8000`, "Scanned 10/9/2026, 11:21:46 AM", the same
  headline, "Observed 307 elements, 42 links, 7 buttons, 13 forms, 1
  iframe.", all six findings in the same order with every reason as in the
  expected box, the score breakdown 40, 40, 25, 25, 25, 10, and "Total: 165
  points, capped at 100." It opened as
  `chrome-extension://…/report/report.html?tab=<id>`.
- **Clean-up:** after the `smoke-page.html` tab was closed, reloading the
  report showed "This report isn't available any more…". So
  `tabs.onRemoved` deleted the record in Brave without the `tabs`
  permission.
- **`base-page.html`:** popup "Highest severity: medium. Risk score:
  35/100." with the password-form line (MEDIUM, 1) then the new-tab line
  (LOW, 1). The report showed "Observed 83 elements, 2 links, 0 buttons, 2
  forms, 0 iframes.", both reasons naming `collector.example`, and "Total:
  35 points."

The element counts rose from 300 to 307 and from 77 to 83, matching the
tags the rewritten expected boxes added (7 and 6).

Not run: an incognito window (the extension isn't allowed there by
default), and a storage failure. Both rest on the unit tests.

### Popup tweaks: one line per finding, capitalised severity — 2026-10-09

Two things seen in the fifteenth smoke test's screenshots, fixed at the
user's request:

1. **The popup scrolled on the fixture page.** With six finding types, the
   header was scrolled out of view. Each popup finding is now its label over
   one line, "Severity: High · 3 elements", instead of two lines (severity,
   then "Matched 3 elements on this page."). The report keeps the longer
   wording. Whether six types now fit without scrolling is for the Brave
   check; it wasn't measured here.
2. **Severity read two ways.** The headline said "Highest severity: high"
   while the lines were uppercased by CSS ("SEVERITY: HIGH"). Severity is
   now capitalised in the text by one helper, `describeSeverity()` in
   `popup/presentation.js` ("High", "Medium", "Low"), and the CSS
   `text-transform` is gone from the popup and the report. Headline, lines
   and the report's score breakdown now read the same. An unknown severity
   value is shown as it arrived rather than hidden.

The popup's unused `.finding-reasons` style was removed, since the popup
has shown no reasons since the summary change. Both fixtures' expected boxes
quote the new wording. Suite 207 → 208.

Smoke-tested in Brave — see the sixteenth smoke test below.

### Sixteenth smoke test — 2026-10-09, Brave, popup tweaks

- **`smoke-page.html` popup:** "Highest severity: High. Risk score:
  100/100.", then six findings, each its label over one line ("Severity:
  High · 3 elements" … "Severity: Low · 1 element"), in the expected order.
  The WebSentinel header stays in view and every line down to **Open full
  report** shows without scrolling. A scrollbar still appears at the
  popup's edge, its handle filling nearly the whole height, so a few pixels
  overflow, probably the bottom padding. Six finding types is the most any
  page can produce today, so this is the worst case.
- **Its full report** (pasted as text) matched the expected box line for
  line, with "Severity: High"/"Medium"/"Low", the breakdown "(High): 40
  points" and so on, and "Total: 165 points, capped at 100."
- **`base-page.html`:** popup "Highest severity: Medium. Risk score:
  35/100." with "Severity: Medium · 1 element" and "Severity: Low · 1
  element". The report's breakdown reads "(Medium): 25 points", "(Low): 10
  points", "Total: 35 points."

### Real-site scans with the summary popup — 2026-10-09, Brave

| Site | Score | Findings |
| --- | --- | --- |
| www.youtube.com (home) | 0/100 | none |
| yts.gg/browse-movies | 0/100 | none |
| en.yts.lu, a movie page | 0/100 | none |
| thepiratebay.org/index.html | 0/100 | none |
| www.miruro.to (anime streaming) | 0/100 | none |
| mangadex.org | 0/100 | none |

- **The empty state reads as intended on real pages:** "Risk score:
  0/100." then "None of the patterns WebSentinel checks for were detected in
  this scan. That is not the same as the page being safe.", with **Open
  full report** still offered.
- **No false positives on any of the six,** where the 2026-09-30 and
  2026-10-06 scans had them (Pirate Bay's single-signal links, yts.gg's
  quality buttons).
- **It is also no detection on sites the user reports as ad-heavy,** with
  click-triggered new tabs. The six rules read markup: link destinations,
  file names, form destinations. What makes these sites unpleasant is
  behaviour, such as page-wide click handlers, overlays and redirect
  chains, which the markup doesn't show. That is the job of overlay
  detection (Lessons 10.6.1–10.6.4, now in `curriculum/`) and navigation
  observation (10.14). Decision 0002 defers overlay detection to a later
  phase. Which mechanism these particular sites use was not inspected.
- **`en.yts.lu` is not the 2026-09-30 clone** (`www13.yts.lu`), so these
  scans still say nothing about whether that page's `javascript:` link was
  a placeholder.

### Payment-card and one-time-code fields; the submitter cap declined — 2026-10-09

The two "later" form items from the Lesson 10.11 comparison.

**1. Payment-card and one-time-code fields count as sensitive.** Lesson
10.11.3 §5 lets three kinds of declared field trigger its finding: password,
payment-card and one-time-code. Email, username and phone don't. The form
scanner now also records `hasPaymentCardField` (any `autocomplete` name
starting `cc-`) and `hasOneTimeCodeField` (`one-time-code`), by Lesson
10.11.2 §5's rules: only the declaration counts, selects and textareas
count, hidden and button-like inputs don't, and no value is read. A shared
`detection/sensitive-fields.js` turns the three flags into the words a
reason uses ("a password field, a payment-card field and a one-time-code
field").

- `unencrypted-form-submission`: any sensitive field makes it HIGH on any
  page, with "The form declares a payment-card field." and so on.
- `password-form-other-host` is renamed **`sensitive-form-other-host`**
  (popup title "Sensitive form's destination is another host"), since it is
  no longer password-only. Reasons name what's declared: "The form declares
  a payment-card field, and its action resolves to "pay.example", …".
  Session-stored reports from before the rename show the raw old type as
  their label until rescanned.

**2. The submitter cap was built, tested, and taken out.** Lesson 10.11.3 §2
caps its list of formaction overrides at five examples, choosing off-site
ones first, so a page can't bloat the output or hide a cross-origin button
behind same-origin ones. A version of that was written here (5 kept,
off-site first, plus a total). A check against the real pipeline then showed
it opens a hole the lesson's version doesn't have. A password form on
`bank.example` with five buttons to `login.bank.example` (a related host,
not reportable) listed before a button to `http://collector.example`
recorded only the five decoys, and **produced no finding at all**. Without
the cap the same form gets HIGH and MEDIUM findings. The lesson's version is
safe because it counts every button before cutting the examples; here the
rules read the recorded list, and the scanner can't know which entries are
safe to drop, since "related host" is decided later in detection. Any
ordering is defeated the same way. So the list stays uncapped, as links
already are. A test now pins that 41 overrides are all recorded. If size
needs bounding, the place is after detection, for example capping each
finding's displayed reasons. That isn't done.

Fixture: a payment form (`cc-number`, plus a `<select>` with
`cc-exp-month`) to `pay.example`, a one-time-code form over plain http to
`verify.example`, and a control with a hidden `cc-number` input. 16 forms,
8 controls. Unencrypted: HIGH, 3 elements, 5 reasons. Sensitive other host:
MEDIUM, 8 elements, 8 reasons. The raw total is unchanged at 165, since no
new finding *type* appeared. Mutation checks: dropping payment fields from
`sensitive-fields.js` fails 3 tests, and a scanner that never sees
one-time-code fields fails 1. Suite 208 → 218.

Smoke-tested in Brave — see the seventeenth smoke test below.

### Seventeenth smoke test — 2026-10-10, Brave, payment-card and one-time-code fields

With the extension reloaded and the fixture tabs reloaded:

- **`smoke-page.html` popup:** "Highest severity: High. Risk score:
  100/100." The two changed lines were "Form's destination isn't encrypted"
  (Severity: High · 3 elements) and "Sensitive form's destination is another
  host" (Severity: Medium · 8 elements). The other four were unchanged.
- **Its full report** (saved as HTML by the user): "Observed 331 elements,
  42 links, 7 buttons, 16 forms, 1 iframe." The unencrypted finding's five
  reasons end with `verify.example` and "The form declares a one-time-code
  field." The other-host finding's eight reasons end with "declares a
  payment-card field … "pay.example"" and "declares a one-time-code field …
  "verify.example"". `hidden-card.example` appears nowhere. Total: 165
  points, capped at 100.
- **`base-page.html`:** unchanged result under the new title: "Highest
  severity: Medium. Risk score: 35/100.", report "Total: 35 points."

The `pay.example` reason shows Brave's `autocomplete` property reported a
`cc-` value on that form's card input or its `<select>`. The report can't
say which, since either makes the form count. The `verify.example` reasons
show the same for `one-time-code`. The element count rose from 307 to 331,
matching the 24 tags the three new forms and their notes added.

## Phase 8 — Hidden-overlay detection

Accepted 2026-10-10 as decision 0003 (`docs/decisions/0003-overlay-detection-phase.md`),
which amends decision 0002's scope. Follows Lessons 10.6.1–10.6.4: an overlay
scanner, the lesson's three signals with its thresholds, a
`possible-click-interception` rule wired into Scan Page, and then the hit-test
step from Lesson 10.6.3's stretch exercise as a separate commit and smoke
test. No new permission. Three questions are left for measurement during the
phase (decision 0003 §5).

### Step 1 — the three-signal rule — 2026-10-10

Built as decision 0003 §2 describes, following Lessons 10.6.1–10.6.3:

- **`scanner/overlay-scanner.js`** records `tagName`, computed `opacity` and
  `pointer-events`, and the `getBoundingClientRect()` box for every element
  with a non-zero box, uncapped. Reads go through `Element.prototype`, so a
  form with controls named `getBoundingClientRect` or `tagName` can't end
  the scan (Lesson 10.6.3 §2). `scanPage()` gains `viewport`
  (innerWidth/innerHeight) and `overlays`.
- **`analyzer/overlay-analyzer.js`**, the repo's first `analyzer/` file:
  the lesson's three signals with its thresholds (opacity < 0.1, coverage >
  0.7), named, keeping the measured `opacity` and `coverageRatio`. One
  deliberate difference: a blank opacity string is unreadable, not 0
  (`Number("")` is 0, which would read as fully transparent). A browser
  always reports a value, so this only guards against malformed input.
- **`detection/click-interception-rule.js`**: `possible-click-interception`,
  medium, only when all three signals hold. Popup title "Nearly invisible
  layer may catch clicks". Reasons state measured values: 'An element of
  type "div" has 100% of the visible page's area.', "Its opacity is 0.02,
  so it is nearly invisible.", 'It is set to receive clicks: its
  pointer-events value is "auto".' Two wording choices. "Has N% of the
  visible page's area", not "covers", because the lesson's ratio uses the
  whole box (decision 0003 §5). And no article before the tag, since "a a
  element" and "a img element" would read wrong.
- **Wiring:** `OVERLAY_RULES` in `collect-findings.js`, with the viewport in
  the rules' context; the service worker's reply check now requires
  `viewport` and `overlays`.

**Fixture:** `tests/fixtures/overlay-page.html` builds one case per address
(`?case=<id>`) from `tests/fixtures/overlay-cases.js`, which
`tests/overlay-page.test.js` also reads. The cases are Lesson 10.6.4 §3's
six rows (none, transparent, modal, decorative, small, panel), plus varied
values, opacity 0, a form overlay with shadowing controls, `visibility:
hidden`, an underlay (z-index -1) and an off-screen box. The page's own
script reports what the browser targets at a button's centre, which
answers decision 0003 §5's `visibility: hidden` question in Brave. The
boundaries (opacity 0.09/0.10/0.11, coverage 0.69/0.70/0.71) and viewport
normalisation are tested in Node, where the numbers are exact.

Mutation checks: reading the box directly instead of through the prototype
fails 18 tests; a rule that ignores pointer-events fails 2; an inclusive
coverage boundary fails 1; not running the overlay rules fails 8. Suite
218 → 251.

Smoke-tested in Brave — see the eighteenth smoke test below, which led to
one change before merge.

### Eighteenth smoke test — 2026-10-10, Brave, overlay step 1

On `overlay-page.html`, one address per case:

- **Reported, "Highest severity: Medium. Risk score: 25/100."**, one line
  "Nearly invisible layer may catch clicks" (Severity: Medium · 1 element):
  `transparent`, `varied` (an `<a>`, absolute, 95%, opacity 0.04),
  `opacity-zero`, `clobber` (the overlay is a form with controls named
  `getBoundingClientRect` and `tagName`; the scan completed), and also
  `hidden`, `underlay` and `offscreen`.
- **"Risk score: 0/100."**, no findings: `none`, `modal`, `decorative`,
  `small`, `panel`.
- **The page's own hit-test line** ("At the Download button's centre, the
  browser targets …") read **the Download button** for `hidden`, `underlay`
  and `offscreen`, and the user's clicks reached the button in each. None
  of those layers catches clicks there.
- `smoke-page.html` (100/100, the same six findings) and `base-page.html`
  (35/100) were unchanged: nothing on them matches.
- **Size and speed on YouTube's home page**, in the content-script console:
  `{ms: 16, elements: 5256, overlays: 2621, kb: 398}`. That's the whole
  `scanPage()`, and the JSON size is the whole scan, not just the overlays.
  A first attempt ran in the leftover second WebSentinel context, where
  `scanPage` isn't defined.

**What it settled (decision 0003 §5).** `visibility: hidden` lets clicks
through, so the `hidden` result was a false positive. **Changed before
merge:** the scanner now records computed `visibility`, the analyzer adds
`notHiddenByVisibility` (only `"hidden"` excluded, since `collapse` wasn't
measured), and the rule requires it. The `hidden` case now expects no
finding. The off-screen result is kept as the lesson's formula gives it. The
`underlay` result is what the hit-test step (step 2) addresses: it will stay
medium there, and only a confirmed hit becomes high. Mutation check:
dropping the visibility condition fails 2 tests. Suite 251 → 252.

**Recheck, 2026-10-11, with the visibility change:** `?case=hidden` showed
"Risk score: 0/100." and no findings, with the page's line still reading
"the browser targets the Download button". `?case=transparent` still showed
Medium, 25/100, and its line read **"the browser targets the test overlay
(<div>). A click just went to the test overlay."** That is the in-browser
evidence that a transparent full-viewport layer does catch the click, which
step 2 will check automatically.

### Step 2 — the hit test — 2026-10-11

Decision 0003 §2's second step, Lesson 10.6.3 §8's stretch exercise.

- **Scanner.** `scanOverlays()` now returns `overlays` and `hitTests`. For
  every interactive element (`a[href]`, `button`, non-hidden `input`,
  `select`, `textarea`) whose centre is inside the viewport, it asks
  `document.elementFromPoint()` at that centre. It records which recorded
  overlays the click would go to, by position: the hit element and its
  ancestors, up to one that also contains the control. A shared `<body>` is
  not "covering", and a control inside a modal isn't covered by the modal.
  Reads go through `Node.prototype` (`contains`, `parentElement`) as well as
  `Element.prototype`, because Lesson 10.11.1 §6 lists both among what a
  form's named controls replace. **Difference from the lesson:** it tests
  every control, not only those behind candidates that "already look
  suspicious". That pre-selection is the analyzer's job, which here runs in
  the service worker.
- **Analyzer.** `interceptedControls` (the tags of controls whose click goes
  to this overlay) and `hitTestMismatch`. The lesson's separate overlap
  signal is implied by a hit and not computed.
- **Rule.** Three signals, not hidden, *and* a confirmed hit give **high**
  (40), with a fourth reason such as "At the centre of 2 links and 1 button
  on this page, the browser would send a click to this element instead."
  Without a hit it stays **medium**, which is the underlay and off-screen
  cases. A hit never creates a finding the three signals don't support.
- **Runner and reply check.** `collect-findings.js` passes each observation's
  position to rules as a third argument, and the context carries `hitTests`.
  The service worker's reply check requires the list. Its malformed-reply
  test was rewritten so each case differs from one valid reply by exactly
  one thing (the earlier list had drifted into cases wrong in several ways
  at once).

**Fixture.** Each case gains `hitAtButton`, what the browser targets at the
button's centre, which the Node test uses as its stand-in for
`elementFromPoint()`. Five were measured in Brave (transparent → overlay;
hidden, underlay, offscreen, none → button). The others are predictions from
the CSS, for this smoke test to confirm against the page's own status line.
Expected results: high for transparent, varied, opacity-zero and clobber;
medium for underlay and offscreen; none for the rest.

Mutation checks: a walk that doesn't stop at a shared ancestor fails 3
tests; always-high fails 5; counting any covered control regardless of which
overlay fails 2; not passing positions to rules fails 5. Suite 252 → 264.

Smoke-tested in Brave — see the nineteenth smoke test below.

### Nineteenth smoke test — 2026-10-12, Brave, overlay step 2

- **Every `overlay-page.html` case gave its expected popup** (the user's
  report): High 40/100 for `transparent`, `varied`, `opacity-zero` and
  `clobber`; Medium 25/100 for `underlay` and `offscreen`; 0/100 for `none`,
  `modal`, `decorative`, `small`, `panel` and `hidden`. The page's status line
  agreed with every `hitAtButton` value, including the seven that were
  predictions, except `clobber`, below.
- **`?case=transparent` full report:** High, four reasons, the last "At the
  centre of 6 links and 1 button on this page, the browser would send a
  click to this element instead." The six links are the case links visible
  behind the layer; the count depends on the window size, as the page says.
- **`clobber`'s status line stayed on "Measuring…"**, a bug in the fixture
  page, not WebSentinel. The page's own script read `overlay.tagName`, and
  the overlay is a form containing `<input name="tagName">`, so that read
  returned the input and `.toLowerCase()` threw. It is the clobbering the
  case exists to test (Lesson 10.11.1 §6), caught in the page's own code.
  WebSentinel's scan, which reads through `Element.prototype`, reported High
  as expected, and the page's click logger, which doesn't read `tagName`,
  showed both of the user's clicks going to the test overlay, matching the
  prediction. Fixed: the page now reads tag names through `Element.prototype`
  too.
- `smoke-page.html` (100/100, six findings) and `base-page.html` (35/100)
  unchanged.
- **YouTube's home page, with hit tests:** `{ms: 27, elements: 5254,
  overlays: 2605, kb: 455}`, against 16 ms and 398 KB before step 2.

**Recheck, 2026-10-12:** the user reported that `?case=clobber`'s status
line now resolves with the fixed page (no screenshot this time). WebSentinel's
result for the case was already as expected.

With this, Phase 8's planned scope (decision 0003 §2: the three-signal rule
and the hit-test step) is built and smoke-tested.

### Real-site scans with overlay detection — 2026-10-12, Brave

| Site | Score |
| --- | --- |
| ww3.mangafreak.me | 0/100 |
| mangakatana.com, a chapter page (ad slots and a "New message!" bubble on screen) | 0/100 |
| yts.gg/home | 0/100 |
| thepiratebay.org/index.html (an image-CAPTCHA panel on screen) | 0/100 |
| www.youtube.com | 0/100 |

The user scanned before clicking and again after clicking on the pirate
and manga sites with ad blocking off. New tabs opened on those clicks
(closed by the user), and the rescans still found nothing.

What that shows: whatever opens those tabs is not, at scan time, a nearly
transparent (opacity < 0.1) element that is set to take clicks and is about
as large as the viewport. What it doesn't show is which mechanism it is.
Two common ones fit, and neither was inspected:

- **A page-wide click listener** (`document` or `window`) that opens a tab.
  It leaves no layer to find, and a content script can't list a page's
  listeners. That is navigation observation's ground (Chapter 10.14).
- **A layer that is invisible without low opacity**, for example an empty
  element with a transparent background at opacity 1. It paints nothing, so
  it can't be seen, but the lesson's signal only reads opacity.

A DevTools diagnostic to tell them apart was proposed to the user.

**Diagnostic on thepiratebay.org/index.html, 2026-10-12** (the page opens a
new tab on click), in the page's own console (`top`), after load and
before clicking:

- `getEventListeners()` on `window`, `document` and `document.body`, for
  `click`, `mousedown` and `pointerdown`: one listener, a **`mousedown` on
  `document`**, and nothing else. The entry wasn't expanded, so whether
  its source mentions `open(` is unknown.
- `document.elementFromPoint()` at the viewport centre: the site's logo
  (`IMG`, opacity 1, `position: static`, 38% of the viewport). No invisible
  layer at that point.

Expanded, the `mousedown` handler's source begins
`lE=>{const BF=BE;if(this[BF(0x2b8)][BF(0x416)](),this[BF(0x203)])this[BF(0x2b8)]['_rtl']();…`.
It is obfuscated: method names are hidden behind a lookup function
(`BF(0x2b8)`), so the check's `callsOpen: false` means only that the word
`open` doesn't appear in the text. Whether the handler opens tabs can't be
read from its source. Obfuscation isn't evidence on its own: ad scripts use
it, and so do bot-detection and CAPTCHA scripts, and this page showed an
image CAPTCHA during the scans. A static look at a page's handlers is a dead
end. Only the behaviour, a tab opening right after a press, can be
observed reliably.

Reading: on this page the new tab most likely comes from a page-wide
`mousedown` handler, the first mechanism, not from a layer. That is
consistent with overlay detection finding nothing. It isn't proven, since a
`document` mousedown handler also has ordinary uses (closing menus, for
example).

## Phase 9 — New-tab observation

Accepted 2026-10-12 as decision 0004 (`docs/decisions/0004-new-tab-observation-phase.md`),
which amends decision 0003 §6. Prompted by the Pirate Bay diagnostic above.
Takes Lesson 10.14.2's press recording (`document_start`, `isTrusted`,
`pointerdown`/`click`/`keydown`, monotonic ages) and its opener route, but
not its design: the log is kept in the opener page's own memory, the press
is reduced to labels (element kind, button, modifiers), and a
`new-tab-after-press` rule reports it (medium after a press on nothing
interactive, low after a same-tab link). No new permission. Six questions
are left for measurement in Brave (decision 0004 §5).

### Build, 2026-10-12

- `scanner/new-tab-observer.js`, its own manifest entry at
  `document_start`. It defines one global, `newTabsOpenedFromThisPage()`,
  and keeps everything else in a closure. A first version declared its
  helpers at the top level, and the Node sandbox, which loads every entry
  into one scope as the browser does, failed with "Identifier 'readTagName'
  has already been declared": the overlay scanner has one too. In the
  browser that SyntaxError would have stopped `overlay-scanner.js` loading
  and every scan with it.
- `background/service-worker.js`: a top-level `tabs.onCreated` listener
  that messages the opener's top frame. A test reads the tab through a
  Proxy and fails if anything but `openerTabId` and `incognito` is touched;
  the worker's tabs may carry `url` and `pendingUrl` under host permissions.
- `detection/new-tab-after-press-rule.js`, wired through `NEW_TAB_RULES`.
  The popup and report say "2 new tabs", not "2 elements", for its count.
- `tests/fixtures/new-tab-page.html` with `new-tab-cases.js` (eleven cases,
  seventeen presses, eleven of them "none") and `new-tab-landing.html`, the
  only place its tabs go.
- Three changes from the decision's text are in its §2 build notes: the
  window moved to the rule, entries aren't coalesced, and targets follow
  HTML's algorithm (an empty `target` wins over `<base>`; checked in the
  spec, 2026-10-12).
- 314 tests pass. Mutation checks, each confirmed to fail a test and then
  restored: no `isTrusted` test, reading `event.key`, `matches()` or
  `tagName` read off the element, the form's target read directly, an
  empty target falling back to `<base>`, a capped log, bubble-phase
  listeners, no sender check, the worker reading `pendingUrl`, relaying
  from incognito, no `.catch` on the relay, the rule ignoring controls or
  modifiers, an exclusive window, case-sensitive targets, the rule left out
  of `collectFindings()`, and a reply without `newTabs` accepted.

### Brave smoke test, first pass — 2026-10-12

Case `page-wide`, after a reload, one press on the same-tab link: the popup
said Medium where the page expected Low, and the user reports Medium for
every press in that case. The full report: "Matched 1 new tab on this
page.", "A new tab opened within 174 ms of a press on an element of type
"html" on this page.", "The press wasn't on a link or a form control."

So one tab was logged, which rules out presses adding up, and the press it
carried was on `<html>`, which nothing on the page asks for. The observer
recorded `pointerdown` on the link, then a trusted `click` replaced it.
The page's handler opens the tab on `mousedown`, so the release isn't on
the link, and the click went to an element the press and the release
share, `<html>`. That last step is inferred from the report, not watched:
the fixture now logs where each trusted `pointerdown`, `pointerup`, `click`
and `keydown` lands, so the next pass can confirm it. What it does confirm:
Brave gives `openerTabId` for a tab opened from a `mousedown` handler, and
the observer and the scanners share one isolated world (decision 0004 §5).

Fix: the click that ends a pointer press keeps the `pointerdown`'s facts
and refreshes its time; a click with no `pointerdown` before it (assistive
technology, say) is still a press of its own. The Node fixture test had
modelled the click on the pressed element, which is why it passed; it now
models the click on `<html>` for the `document-mousedown` cases. Without
the fix, five tests fail, including `page-wide`'s link (low) and button
(none) presses; absorbing every click instead fails two.

### Brave smoke test, second pass — 2026-10-12

After the fix, case `page-wide`, one press per reload, all as expected:
the text gave Medium (25/100, 1 new tab), the same-tab link Low (10/100, 1
new tab), and the button no finding (0/100). The page's event log confirms
the first pass's inference for all three presses: `pointerdown on <p>` (or
`<a>`, `<button>`) `→ pointerup on <html> → click on <html>`. Some runs show
`keydown` entries after the click, on `<body>` or on the focused link,
from keys pressed after the tab had opened; they come after the log entry
was made and don't change it.

### Brave smoke test, third pass — 2026-10-12

The other ten cases, one press per reload: every result as the page
expected.

| Case | Press | Result | Event log |
| --- | --- | --- | --- |
| `key-anywhere` | click the text, then a key | Medium, 1 new tab | `… click on <p> → keydown on <body>` |
| `button-opens` | the button | none (tab opened) | `pointerdown/pointerup/click on <button>` |
| `button-opens` | the text | none (no tab) | `… on <p>` |
| `blank-link` | the link | none (tab opened) | `… on <a>` |
| `base-blank` | the link | none (tab opened) | `… on <a>` |
| `form-blank` | Submit | none (tab opened) | `… on <button>` |
| `shadow-blank` | the link | none (tab opened) | `… on <a>` (the page's log reads `composedPath()[0]`) |
| `modified` | middle, Cmd and context-menu opens | none, all three | one run starts `keydown on <body>` (the Cmd key); one has no `click` (the right-click) |
| `clobber` | the text in the form | Medium, 1 new tab; scan completed | `pointerdown on <p> → pointerup on <html> → click on <html>` |
| `forged` | nothing | none; `window.open()` returned null | "No press events yet." |
| `none` | the text | none (no tab) | `… on <p>` |

What this does and doesn't show. Brave blocked the forged case's tab, as
predicted, so the observer's `isTrusted` test wasn't exercised in the
browser; the Node tests cover it. And a "none" on a case where a tab opened
can mean the rule excluded the press or that no entry was logged (no
`openerTabId` for that kind of tab); the popup can't tell them apart. Only
the `window.open()` cases (`page-wide`, `key-anywhere`, `clobber`) show
Brave giving `openerTabId`. Reading the log directly, by running
`newTabsOpenedFromThisPage()` in the page's WebSentinel console context,
would separate them.

The `shadow-blank` note said the page sees the press on the shadow host;
that is `event.target` at a page listener, while `composedPath()` (which
the page's log and WebSentinel both read) starts at the link. Reworded.

### Real sites — 2026-10-12, Brave

| Site | What was done | Result |
| --- | --- | --- |
| thepiratebay.org/index.html | a press on the page, away from links; a new tab opened and was closed | Medium, 25/100, 1 new tab: "A new tab opened within 89 ms of a press on an element of type "nav" on this page." |
| www.youtube.com | a couple of links opened in new tabs | 0/100, no findings |
| www.theguardian.com/international | a couple of links opened in new tabs | 0/100, no findings |

Pirate Bay's tab, which overlay detection couldn't see (above), is now
reported. The `nav` is the strip around the "Search Torrents | Browse
Torrents | …" links; a press between them lands on it. 89 ms is well
inside the 1,000 ms window, and the fixtures' window.open() cases sat in
the same range, so the window isn't changed (decision 0004 §5): there is
no measurement yet of a real-site press that should pair but came later.
The YouTube and Guardian zeros carry the caveat in the third pass: they
show no false report, not whether those tabs were logged and excluded.

With this, Phase 9's planned scope (decision 0004 §2) is built and
smoke-tested.

**Flag raised during Phase 9: `document` members can be clobbered too.**
The HTML spec declares `Document`'s named getter `[LegacyOverrideBuiltIns]`
(checked 2026-10-12), so a page's named `<img>` or `<form>` could replace
`document.querySelectorAll` or `document.baseURI`, which every scanner
used directly. Measured afterwards: in Brave it doesn't reach the
extension's isolated world, so it wasn't a live bug. See the next section.

## Hardening: `document` reads through the prototypes — 2026-10-12

`scanner/document-reads.js`, loaded first in the main content-script entry,
reads `document` through the prototypes: `queryDocument(selector)`
(`Document.prototype.querySelectorAll`), `documentBaseURI()` (the
`Node.prototype` getter) and `documentElementAt(x, y)`
(`Document.prototype.elementFromPoint`). The eleven direct reads in the
link, button, form, iframe and overlay scanners and `scanner.js` now go
through them. `document` itself and `location` need no guard: both are
`[LegacyUnforgeable]` on `Window`.

Fixture: `tests/fixtures/clobber-page.html` names an `<img>` or `<form>`
after each member the scanners use (`querySelectorAll`, `querySelector`,
`elementFromPoint`, `baseURI`), and has two links with known findings plus
a submit button with its own `formaction`. Its test makes each name an own
property of the fake document and checks that the scan is identical to an
unclobbered one, with the hit tests and the submitter's destination as
preconditions. The sandbox's fake document now answers only through its
prototype, so a scanner that calls `document.querySelectorAll()` directly
fails every scanner test, not just this one.

321 tests pass. Mutation checks, each confirmed to fail a test and then
restored: a direct `document.baseURI` read in the link scanner, the form
scanner and the submitter override; a direct `document.querySelectorAll`
in the link scanner and in the helper itself; and a direct
`document.elementFromPoint` in the hit test. The submitter and hit-test
mutations first survived, because the fixture had no `formaction` and the
test hit-tested nothing; both were added.

### Brave check — 2026-10-12

`clobber-page.html` scanned as expected: Medium, 50/100, "Link text does
not match its destination" and "Link appears download-related". In the
tab's DevTools console, in WebSentinel's context, `typeof
document.querySelectorAll` was `'function'` and `String(document.baseURI)`
was `'http://localhost:8000/clobber-page.html'`: **the page's named
elements did not reach the isolated world.** So the flag above was not a
live bug in Brave, and the old direct reads would have scanned this page
correctly. The page's own status line, which reports the main world, wasn't
captured. Why Chromium keeps document's named properties out of the
isolated world wasn't checked, and I found no documentation of it; a
form's named controls do reach content scripts (Lesson 10.11.1 §6), so the
two differ.

The change is kept as hardening, so the scanners don't depend on that
undocumented separation; comments and the fixture were reworded to say so.

Regression rescans after the change, all as expected: `smoke-page.html`
(High, 100/100, six findings), `base-page.html` (Medium, 35/100),
`new-tab-page.html?case=page-wide` (text press, Medium, 25/100) and
`overlay-page.html?case=varied` (High, 40/100).

## Phase 10 — Filter-list blocking

Accepted 2026-10-13 as decision 0005 (`docs/decisions/0005-filter-list-blocking-phase.md`),
which amends decisions 0001 §1 and 0002 and reverses the 2026-09-30 narrow
adblocking scope. EasyList and EasyPrivacy, pinned and converted by
`tools/filter-lists/convert.js` into bundled `declarativeNetRequest`
rulesets (network rules only, unsupported syntax skipped and counted), the
`declarativeNetRequest` permission, and a per-site off switch. Phase 11
adds the popup summary and the badge. No lesson covers broad list-based
blocking; the design rests on Chrome's documentation and Lesson 10.15.2's
measurements.

### Build, 2026-10-13

- **Converter.** `tools/filter-lists/convert.js`, no dependencies. The
  sources, EasyList and EasyPrivacy version `202610131011`, are pinned in
  `tools/filter-lists/sources/`. Its output and
  `extension/blocking/conversion-report.json` are committed:

  | | EasyList | EasyPrivacy |
  | --- | --- | --- |
  | Network rules | 57,094 | 56,278 |
  | Converted | 53,333 | 56,228 |
  | Grouped domains | 49,673 | 47,327 |
  | Chrome rules | 3,856 | 9,129 |
  | Skipped, largest reasons | `$popup` 2,958, `$document` 594, `$generichide` 169 | `$redirect` 22, `$important` 10 |

  12,985 rules in all, against Chrome's guaranteed 30,000,
  with 1,000 domains to a grouped rule. 100 grouped rules are over 2KB as
  JSON. Whether Chrome's "each rule must be less than 2KB once compiled"
  applies to them is the Brave check's first question: an unpacked build
  reports invalid static rules.
- **Manifest.** `declarativeNetRequest` in `permissions`, with its ledger
  row. Both rulesets are under `declarative_net_request`, enabled.
- **Per-site switch.**
  - `blocking/site-switch.js` holds the rule helpers.
  - The service worker answers `blocking-state` and `set-blocking`, from
    the popup only. It reads the site from the content script's new
    `page-host` reply (`location.hostname`) and validates it.
  - The popup's new panel, `popup/blocking-panel.js`, shows "On for <host>."
    or "Off for <host>." with a button, and says to reload after a change.
  - There's no switch in private windows.
- **Fixture.** `tests/fixtures/blocking-page.html` requests four harmless
  files from the fixture server: two at paths a list rule blocks
  (`/jquery.popunder.js`, EasyList; `/__utm.gif`, EasyPrivacy) and two
  controls. `tests/blocking-page.test.js` checks them against the committed
  rules with `tests/helpers/rule-matcher.js`, a model of Chrome's
  documented matching.
  - The model's first version treated `|` inside a pattern as regex
    "or". EasyList's `/addyn|*|adtech;` then matched everything, the
    controls included. Chrome's reference makes `|` an anchor only "at
    either end of the pattern", so it's escaped elsewhere.
- **Tests.** 365 pass. Mutation checks, each confirmed to fail a test and
  then restored:
  - in the service worker: no popup check, private windows allowed, the
    host not validated, a non-boolean `blocking` accepted;
  - in the switch: `sub_frame` added, a looser rule lookup, priority 1;
  - in the converter: `$popup` mapped to `main_frame`, regexes kept as
    `urlFilter`, IP addresses grouped, unknown options ignored,
    `$badfilter` dropped, exceptions made block rules;
  - stale committed rules;
  - the panel's reload note missing.
- Three changes from the decision's text are in its build notes: regexes
  skipped, the switch on `main_frame` only, and `$popup` rules skipped.

### Brave smoke test, first pass — 2026-10-13

- **Rules loaded.** No Errors button on WebSentinel's card in
  `brave://extensions` after the reload. Whether the 100 grouped rules over
  2KB are in force is checked separately, with `testMatchOutcome()`.
- **Fixture, with Shields off.** The page showed `jquery.popunder.js` and
  `__utm.gif` "Blocked or failed" and both controls "Loaded", with the
  panel reading "On for localhost." After "Turn off for this site" and a
  reload, all four loaded; after turning it back on, blocked again. The
  fixture server's log agrees:

  | Time | Requested |
  | --- | --- |
  | 18:23:16, first load | the page and the two controls only |
  | 18:33:54, reload | the same |
  | 18:35:27, switched off | `jquery.popunder.js` 200 and `__utm.gif` 200 |
  | 18:36:08, back on | the page only |

  The controls came from the browser cache after the first loads.
- **thepiratebay.org, Shields off.**
  - **Blocking on:** a press on the page opened no new tab.
  - **Blocking off:** a press opened one.

  So EasyList's network rules stop the pop-under that Phase 9 reports. But
  the scan with blocking off read 0/100, where on 2026-10-12 the same
  press gave the Phase 9 finding. Not yet explained.
- **YouTube:** nothing visibly broken.
- **The Guardian:** the carousel below the top ad works. The top ad slot is
  left as a large empty box, which with both blockers off holds an ad. The
  maintainer found it ugly.
  - The box is `div.top-banner-ad-container` holding
    `aside.ad-slot-container` (DevTools).
  - EasyList's element-hiding rules include `##.top-banner-ad-container`
    and `##.ad-slot-container`, which this phase doesn't apply (decision
    0005 §6).
  - Only skimmed, so other breakage isn't ruled out.

### Brave smoke test, second pass — 2026-10-14

- **The large grouped rules are in force.** Run in the service worker's
  console:
  - `testMatchOutcome()` for a script from `d1e51ovcxdu97v.cloudfront.net`,
    the middle domain of EasyList rule 47 (1,000 domains, 28,059 bytes as
    JSON), returned `{ ruleId: 47, rulesetId: "easylist" }`;
  - an image from `tr.com.sfr.fr`, the middle of EasyPrivacy rule 26
    (29,178 bytes), returned `{ ruleId: 26, rulesetId: "easyprivacy" }`.

  So Chrome's "less than 2KB once compiled" doesn't stop a 1,000-domain
  `requestDomains` rule in Brave, and decision 0005 §5's question about
  domains per rule is settled for this build.
- **thepiratebay.org, blocking off, Shields off.**
  - The 0/100 of the first pass was a scan before any press.
  - After a press on empty space a new tab opened, and the scan gave
    Medium, 25/100: "A new tab opened within 12 ms of a press on an element
    of type "section" on this page."
  - `newTabsOpenedFromThisPage()` in WebSentinel's console context showed
    the one entry: `ageMs` 12, `kind` "pointer", `button` 0, `modifiers`
    false, `tagName` "section", `link`, `control` and `submitTarget` null.
  - With blocking on (first pass), no tab opened.

  The two phases work together as designed: the lists stop the pop-under
  before it opens, and with them off, Phase 9 reports it after.

With this, Phase 10's planned scope (decision 0005 §2, Phase 10 row) is
built and smoke-tested. Next, by the maintainer's choice on 2026-10-14:
element hiding, ahead of the Phase 11 summary, because blocked ads leave
empty boxes (the Guardian, first pass).

## Phase 11 — Element hiding

Accepted 2026-10-14 as decision 0006 (`docs/decisions/0006-element-hiding-phase.md`),
which amends decision 0005 §6; the popup summary and badge move to Phase
12. EasyList's and EasyPrivacy's plain-CSS hiding rules:

- generic ones as two registered stylesheets, the 97% indexed by a class
  or id and the about 430 that aren't, so their cost can be measured apart;
- site-specific ones inserted per page by the service worker;
- the per-site switch also turns hiding off.

The `scripting` permission is new. Host permissions are added only if
Brave refuses without them. The cost is measured before anything is
optimised, against a threshold set in advance: 50 ms of added style time on
YouTube's home page.

### Build, 2026-10-14

- **Converter.** `tools/filter-lists/convert.js` now also writes
  `extension/blocking/hiding/`:

  | File | Holds | Size |
  | --- | --- | --- |
  | `generic-indexed.css` | 13,207 selectors | 589 KB |
  | `generic-unindexed.css` | 429 selectors | 28 KB |
  | `sites.json` | 17,033 selectors across 7,915 sites | 538 KB |
  | `exception-sites.json` | 517 sites | 9 KB |

  From EasyList: 13,634 generic, 10,128 site-specific and 337 exception
  rules. Skipped: 284 extended, 6 procedural, 40 style rules, and
  223 naming only wildcard sites. 92 wildcard site entries were dropped
  from rules that keep their other sites.
- **Registration.** `blocking/hiding.js` holds the helpers. The service
  worker registers the two generic stylesheets as content scripts:
  - every page, top frame, `document_start`;
  - skipping the switched-off and exception sites, both `site` and
    `*.site`;
  - on install or update, on browser start, and after each switch.
- **Site-specific rules.** `content/hiding-request.js`, in the
  `document_start` entry, asks once per page. The worker takes the site
  from the sender's origin and inserts that site's and its parent domains'
  selectors with `insertCSS(origin: "USER")`, unless the site is switched
  off.
- **Permission.** `scripting`, with its ledger row. No `host_permissions`
  yet (decision 0006 §3).
- **Fixtures.**
  - `blocking-page.html` gains three boxes: a class rule
    (`.ad-slot-container`), an attribute rule (`[data-ad-name]`) and a
    control. The page reports each one's computed `display`.
  - `hiding-benchmark.html` times inserting 5,000 mixed elements and
    restyling them, 15 runs after a warm-up, as medians. A probe tells
    whether the generic stylesheets are on the page.
- **Found while building:**
  - `youtube.com` is an exception site, so the real-site threshold moved
    to the Guardian;
  - a wildcard site entry had been dropping whole rules.

  Both are in decision 0006 §2's build notes.
- **Tests.** 388 pass. Mutation checks, each confirmed to fail a test and
  then restored:
  - in the worker: hiding requests from frames or another extension
    accepted, switched-off sites ignored, the `AUTHOR` origin, exception
    sites not skipped, no sync after a switch, and registering instead of
    updating. That last one first survived: the test's fake overwrote a
    duplicate registration, where Chrome refuses one. It was fixed to
    refuse;
  - in the helpers: only the `*.site` pattern, top-level-domain selectors,
    exact-host switching;
  - in the converter: wildcards dropping whole rules, `~` exclusions
    dropped, style and procedural rules kept, selector lists not split;
  - stale hiding files.

### Brave smoke test, first pass — 2026-10-16

- **Registered, but not applied.** In the service worker's console,
  `getRegisteredContentScripts()` listed both stylesheets as expected:
  `<all_urls>`, `document_start`, top frame, and 1,036 `excludeMatches`
  (517 exception sites × 2, plus one switched-off site). But with
  blocking on:
  - the fixture's boxes 1 and 2 were "Shown";
  - the benchmark's probe said "absent".

  The worker logged "WebSentinel couldn't insert this site's
  element-hiding rules: Cannot access contents of the page. Extension
  manifest must request permission to access the respective host." four
  times. So `chrome.scripting` needs host permissions, and the content
  scripts' `<all_urls>` match doesn't count.
- **Not a CSS problem.** A static check found no selector in either
  stylesheet, or in `sites.json`, with an unbalanced bracket, parenthesis
  or quote, which could otherwise swallow the rules after it. A headless
  Brave run to parse them didn't finish and was stopped.
- **Network blocking unchanged.** The fixture's two rule-matched files were
  blocked with blocking on and loaded with it off.
- **Real sites, Shields off, blocking on:** the empty ad boxes stayed on
  the Guardian, CNN and the BBC. Each goes once Brave Shields are on.
  - On CNN with blocking off, the box holds an ad; with it on, an empty
    dark box.
  - CNN is an exception site, so it gets only site-specific rules even
    once hiding works.
- **Benchmark:** both runs had the stylesheets absent, so the difference
  is noise:

  | Run | Insert | Restyle |
  | --- | --- | --- |
  | Blocking on (no hiding applied) | 19.1 ms | 9.1 ms |
  | Blocking off | 18.7 ms | 9.0 ms |

  The Guardian's Performance recordings are likewise without hiding.
- **Fix:** `host_permissions: ["<all_urls>"]`, decision 0006 §3's
  fallback, with its ledger row and a test.
- **Seen, deferred:** the popup says nothing about how much was blocked on
  a page (Pirate Bay). That is Phase 12's summary.

### Brave smoke test, second pass — 2026-10-16, with host permissions

- **The extension's Details page** now shows the permission "Block content
  on any page", and "Site access: On all sites" under "Allow this
  extension to read and change all your data on websites you visit".
- **Fixture, blocking on:**
  - boxes 1 (`.ad-slot-container`) and 2 (`[data-ad-name]`) "Hidden", box 3
    "Shown";
  - the two rule-matched files blocked, the controls loaded.
- **Benchmark, 5,000 elements, medians of 15 runs:**

  | Blocking | Insert | Restyle | Stylesheets |
  | --- | --- | --- | --- |
  | Off | 18.6 ms (17.2–22.2) | 9.0 ms (8.8–19.1) | absent |
  | On | 23.0 ms (21.8–28.4) | 13.8 ms (13.6–32.1) | present |

  The generic stylesheets add about 4.4 ms on insert and 4.8 ms on
  restyle here. The first pass's two runs without them differed by 0.4 ms
  or less, so this is the stylesheets.
- **The Guardian's front page, one Performance recording each,
  Bottom-Up "Recalculate style":** 133.5 ms with blocking on and 101.2 ms
  off. That's +32.3 ms, under decision 0006's 50 ms threshold, so no
  fallback is needed.
  - **Caveat:** with blocking off the page also loads its ads, which adds
    style work of their own. So the gap understates the stylesheets' cost
    by an unknown amount, and one recording each gives no spread.
- **Real sites:** the empty boxes are gone on the Guardian, CNN and the
  BBC, by the maintainer's report. CNN is an exception site, so its rules
  are site-specific only. The first CNN screenshot showed Brave Shields on
  (24 blocked). Rechecked with Shields off and WebSentinel's blocking on:
  no empty boxes, so CNN's site-specific rules cover them.
- **Flash.**
  - **Blocking on:** no empty box visible at any point. Consistent with
    the registered stylesheets applying before first paint, decision 0006
    §7's open question. An observation, not a measurement.
  - **Blocking off:** the empty box sometimes shows for under a second,
    then goes. With the site switched off WebSentinel neither blocks nor
    hides there, so this is the page's own ad slot waiting for its ad
    scripts. Not yet confirmed with WebSentinel disabled outright.
- **Not done:**
  - the two generic stylesheets weren't timed apart, so §1's reading that
    the unindexed 3% is the costly part is untested;
  - the site-specific rules' timing wasn't measured.

With this, Phase 11's planned scope (decision 0006 §2) is built and
smoke-tested. Next, Phase 12: the popup summary of what was blocked on the
page, and the toolbar badge (decision 0005 §2, Phase 11 row there, renumbered by
decision 0006).

## Phase 12 — Blocking summary

Planned in decision 0005 §2, as its Phase 11 before decision 0006
renumbered it. The popup says what the lists blocked on the current page,
and the toolbar badge shows a per-tab count. No new decision record.

### Build, 2026-10-16

- **Counting.** When the popup opens, the service worker calls
  `getMatchedRules({ tabId, minTimeStamp })`. `minTimeStamp` is the page's
  `performance.timeOrigin`, sent by the content script with its hostname,
  so an earlier page in the same tab isn't counted.
  `blocking/summary.js` counts the matches by list, leaving out the switch's
  `_dynamic` rules and the lists' allow rules. The converter now lists
  those in `blocking/allow-rules.json`: 515 for EasyList, 838 for
  EasyPrivacy. Chrome's reference doesn't say whether allow rules are
  returned. A refused call, or a missing start time, is reported as "couldn't
  count", never as zero.
- **Wording**, in `popup/blocking-panel.js`:
  - "Blocked 12 requests on this page: 9 matching EasyList (ads) rules and
    3 matching EasyPrivacy (trackers) rules. WebSentinel didn't judge these
    requests itself: the lists decide what counts as an ad or a tracker."
  - "No requests on this page matched the filter lists."
  - "WebSentinel couldn't count what was blocked on this page."

  No summary is shown while blocking is off, or after a switch until the
  page reloads. Hidden elements aren't counted.
- **Badge.** `setExtensionActionOptions({ displayActionCountAsBadgeText:
  true })` on install and start. What Chrome counts is to be seen in Brave.
- **Permission.** `activeTab`, with its ledger row. `getMatchedRules()`
  needs it or `declarativeNetRequestFeedback`; host permissions don't count.
  Whether opening the popup grants it is the Brave check's first question.
- **Tests.** 402 pass. Mutation checks, each confirmed to fail a test and
  then restored:
  - allow rules or `_dynamic` matches counted;
  - no `minTimeStamp`;
  - a failure reported as zero;
  - the start time unchecked;
  - a summary while off or after a switch;
  - no badge;
  - the note dropped;
  - "couldn't count" worded as "nothing blocked".

  Two of these first survived on test mistakes, and the tests were fixed:
  - **The start-time cases:** a throwing fake stayed in place for the
    whole loop, so every case failed for the wrong reason.
  - **After a switch:** the test only switched blocking off, where the
    summary is hidden anyway.

### Brave smoke test — 2026-10-17

- **Opening the popup grants `activeTab`.** The summary counted on every
  page, with no "couldn't count" (decision 0005 §5's open question).
- **Results, Shields off:**

  | Page | Popup summary | Badge |
  | --- | --- | --- |
  | `blocking-page.html` | "Blocked 2 requests on this page: 1 matching EasyList (ads) rule and 1 matching EasyPrivacy (trackers) rule." | 2 |
  | thepiratebay.org | the same, 2 (1 and 1) | 2 |
  | theguardian.com, blocking on | "Blocked 14 requests on this page, 14 matching EasyPrivacy (trackers) rules." | 15 |
  | theguardian.com, blocking off | no summary | no badge |

- **The badge counts the tab's blocked requests.** It matched the summary
  on the fixture and Pirate Bay, and showed nothing with the site switched
  off. On the Guardian it read one more than the summary. That's either a
  request blocked between the two readings, or one the badge counts and the
  summary leaves out, such as a match before the page's `timeOrigin`. Not
  separated.
- **The Guardian's count keeps rising.** About 14 to 16 come quickly, then
  it climbs slowly, to 27 at the maintainer's last look. It seemed faster
  with the tab in front.
  - The page goes on sending tracker requests after it loads, and each one
    blocked is counted.
  - A hidden tab's timers are throttled. Chrome's timer-throttling post:
    "The browser will check timers in this group once per second", and,
    after 5 minutes hidden, "once per minute".
  - That fits the observation; it wasn't measured.
  - The popup's summary is counted when the popup opens; the badge updates
    as it goes.
- **Not tested:** whether `getMatchedRules()` returns allow-rule matches
  (they're excluded either way), and the 20-calls-per-10-minutes quota.

### Added 2026-10-17: the switch reloads the page

By the maintainer's request, as Brave Shields does; recorded in decision
0005 §2's build note.
- **Worker:** after a switch, reloads the tab with `chrome.tabs.reload()`,
  once the rule and the hiding stylesheets have both changed. It replies
  `reloaded: true`, or `false` if the reload failed.
- **Popup:** says "Reloading the page…", or "Reload the page for this to
  take effect." if the reload failed.
- **No reload** on opening the popup, or for a switch that changes nothing.
- **Tests:** 406 pass. Mutation checks, each confirmed to fail a test and
  then restored: reloading before the hiding sync, reloading on a no-op,
  an unhandled reload failure, and the panel always saying "Reloading".

Brave check, 2026-10-17, Shields off, on `blocking-page.html` and
theguardian.com: the page reloaded by itself after each switch, off and on.
The popup closed when blocking was turned off and stayed open when it was
turned on, on both pages. The cause wasn't looked into; the maintainer
judged it not an issue.

With this, Phase 12's planned scope is built and smoke-tested.

## Phases 13–15 — Inspect Mode

Accepted 2026-10-17 as decision 0007 (`docs/decisions/0007-inspect-mode-phase.md`),
which amends decision 0002. Lessons 10.7.1–10.9.3, with four departures:
- presses are stopped at a `window` capture listener registered at
  `document_start`, so selecting activates nothing;
- the rules run in the service worker;
- the panel's shadow root is closed;
- the panel shows no risk score.

Built on one branch, one commit per phase, for one Brave check.

### Phase 13 build — selecting without activating, 2026-10-17

- **Press guard.** `inspect/press-guard.js` is first in the
  `document_start` entry, ahead of the new-tab observer. It registers
  capture listeners on `window` for the eight press events, `mouseover` and
  `keydown`. While Inspect Mode is on, every trusted press is cancelled
  with `preventDefault()` and `stopImmediatePropagation()`. Presses on
  WebSentinel's own UI are cancelled too and handed to the controller.
  Untrusted events are left alone. Esc stops Inspect Mode: `event.key` is
  compared with "Escape" only while it's on, and never kept.
- **Selection** happens on `pointerdown` with the main button, not on
  `click` as decision 0007 §3 had it. `pointerdown` is the first event of
  a press, so selection doesn't depend on later events still firing once
  it's cancelled.
- **WebSentinel's UI is recognised by identity.** `scanner/extension-ui.js`
  keeps the elements WebSentinel creates in a WeakSet in the isolated world.
  Lesson 10.9.3 §2 tests a class with `closest()`, but a page could put
  that class on its own overlay to hide it from the scans. A test shows the
  class alone isn't enough.
- **Highlights** (`inspect/highlight.js`): a dashed box over the hovered
  element and a solid one over the selection, so the selection stays
  visible while choosing another. Inline `!important` styles,
  `pointer-events: none`, appended to the document element read through
  `Document.prototype`.
- **Selection** (`inspect/selection.js`): the nearest ancestor matching the
  overlay scanner's `INTERACTIVE_SELECTOR`, or the raw target. Both are
  kept.
- **Controller** (`inspect/inspect-controller.js`): off, selecting,
  selected, with hooks for the later phases.
- **Popup:** an "Inspect an element" button
  (`popup/inspect-button.js`). It goes popup → worker (`inspect-toggle`,
  popup-only) → the active tab's top frame, and the popup closes once
  Inspect Mode is on.
- **Tests.** 427 pass. Mutation checks, each confirmed to fail a test and
  then restored:
  - the bubble phase, no `stopImmediatePropagation()`, only `click`
    blocked, untrusted events blocked;
  - any button selecting, any key stopping;
  - class-based UI detection, a direct `closest()` call (this one first
    survived; a press on the clobbered form itself was added), no
    normalising;
  - highlights left after stopping, styles without `!important`.

### Phase 14 build — observing one element, analysing in the worker, 2026-10-17

- **Scanners factored per element:** `observeLink()`, `observeForm()`
  with `submitControlsOnPage()`, `observeOverlay()` and
  `hitTestsAgainst()`. `scanLinks()`, `scanForms()` and `scanOverlays()`
  call them, and every existing test, the fixture tests among them, passed
  unchanged.
- **Observing** (`inspect/element-observation.js`): `observeSelection()`
  returns:
  - **The profile:** tag, input type for an `<input>` (never its value),
    the first 200 characters of text with `isTruncated`, the box, opacity,
    display, visibility, position, z-index, pointer-events.
  - **The destination:** the carrier is the element itself, or the link
    around it. It holds the sanitized `parseUrl()` form, the
    classification, whether the link contains controls, the `download`
    attribute as a boolean, and the path extension for http(s) only.
  - **The rule inputs,** in the page scan's shapes: the carrier link's
    observation, the form for a form or a submit control in one, the
    element's overlay observation, and the page's hit tests against it.

  Every read of the element goes through its prototype.
- **Analysing** (`inspect/inspect-analysis.js`): on selection it
  observes, sends `inspect-element` to the worker, and publishes
  `analysing`, then `done` with findings, `failed`, or `gone`. A late reply
  for an earlier selection, or after stopping, is dropped. An observation
  that throws is reported as `failed`. That was found when the Phase 13
  tests began triggering analysis and the rejection went unhandled.
- **Worker:** `inspect-element` is accepted only from this extension's
  content script in a tab's top frame. It's checked by shape, with at most
  one link, form and overlay. It runs `collectFindings()`, the page scan's
  own rule lists, and replies with full findings. Nothing is stored.
- **Tests.** 442 pass. Mutation checks, each confirmed to fail a test and
  then restored:
  - in the observation: a raw `href`, no text cap, reading `.value`, no
    ancestor link, `tagName` read directly, a path extension for any scheme
    (this one first survived; a `mailto:` case was added), no hit tests;
  - in the analysis: stale replies accepted, no catch around observing;
  - in the worker: frames accepted, no list cap.

### Phase 15 build — the panel, 2026-10-17

- **Panel** (`inspect/panel.js`): a closed shadow root on a host
  WebSentinel marks as its own. The host's position and size are inline
  `!important` styles, and its text is built with `createElement` and
  `textContent` only.
  - **Opens** with instructions when Inspect Mode starts.
  - **Shows four sections:** Element (tag, input type, text), What
    WebSentinel's checks found (the popup's labels, severity, reasons),
    Destination, and Observations. There's no risk score.
  - **Says "Checking this element…"** while the worker answers.
  - **Says what an empty result doesn't mean,** and says so when an
    analysis fails or the element has left the page.
  - **Destination address:** host, port and path for http(s), with notes
    when a query, fragment or credentials were left out. Any other scheme
    shows only the scheme.
  - **Stop inspecting** ends Inspect Mode. The panel is re-attached if the
    page removed it.
- **The page scan leaves WebSentinel's own elements out**
  (`scanPage()` filters with `isExtensionElement()`).
- **A submit button now carries its form's destination**, its own
  `formaction` first. That gap was found while writing the fixture.
- **Fixture.** `tests/fixtures/inspect-page.html`, with `inspect-cases.js`
  and `inspect-landing.html`: ten cases on one page, plus a full-viewport
  transparent layer with `?overlay`. The page counts what its own handlers
  saw. While inspecting, every count should stay at zero.
  `tests/inspect-page.test.js` builds each case as fakes and checks the
  findings, the destination and the panel's text, including what must
  never appear (`hunter2-fixture`, `token=abc`, and the `javascript:`
  script).
- **Tests.** 468 pass. Mutation checks, each confirmed to fail a test and
  then restored:
  - an open shadow root;
  - the address for any scheme, no query note;
  - an unmarked host, styles without `!important`, no re-attaching;
  - keyboard clicks ignored (this one first survived; the test had pointed
    both paths at the button);
  - any panel click stopping, no caveat on an empty result, the panel left
    after stopping;
  - the scan including WebSentinel's UI;
  - no submit-button destination, `formAction` read without the attribute.

  One mutant was judged equivalent: showing an http link's `href` rather
  than host and path, since `href` is already sanitized.

### Brave check of Inspect Mode, first pass — 2026-10-18

**Fixture**, `inspect-page.html` with Shields off. Every case gave what its
green box expected, and the page's own counters stayed at 0 throughout:

| Case | Panel |
| --- | --- |
| plain button | no findings, no destination |
| IP link | Potentially suspicious URL structure, Medium (IPv4 and port 8443); `192.0.2.10:8443/setup.zip`; query not shown |
| button in a link | none; cross-origin, "belongs to a link the selected element is inside" |
| `javascript:` link | Potentially suspicious URL structure, High; only `javascript:` shown |
| `paypal.com` link | Link text does not match its destination, Medium |
| `rel="opener"` link | New tab can reach back to this page, Low; no tab opened |
| password form, Sign in | Form's destination isn't encrypted, High; Sensitive form's destination is another host, Medium; "where the button sends its form"; the password field selected on its own showed only `type="password"` |
| clobbered form | `<form>`, same origin, `localhost:8000/save` |
| page-wide `mousedown` | no tab opened |
| `stopPropagation` link | not followed |
| `?overlay` | Nearly invisible layer may catch clicks, High: 99% of the page, opacity 0.02, "At the centre of 2 links and 2 buttons" |

**thepiratebay.org**, with WebSentinel's blocking off there: the "Browse
Torrents" link, the search field and the "Pirate Search" button were each
inspected and showed their destinations. No new tab opened.

**Found, and fixed on this branch:**
- **The highlight boxes stayed where they were drawn while the page
  scrolled.** They're fixed to the viewport, so each box now keeps its
  element and is redrawn from it after any scroll, captured on `window` so
  scroll areas inside the page count too, and after a resize, once per
  frame. A box whose element leaves the page goes with it.
- **Severity was small grey text,** "Severity: High", and easy to miss. It's
  now a filled badge with the level written in it, on every surface:
  - the popup's finding lines;
  - a new line above the popup's score, "[High] highest severity on this
    page";
  - the report, its headline included;
  - the Inspect Mode panel.

  The badges are yellow for Low, orange for Medium and red for High, with
  text colours chosen for contrast. The colours are inline styles from
  `popup/presentation.js`, so the panel's closed shadow root draws them
  identically. The maintainer asked for green for Low when there's no "No
  risk" level, and there isn't one: a page with no findings has no
  severity. Green wasn't used. A finding of any severity is still
  something WebSentinel flagged, and green reads as "fine" (hard boundary
  #4). The no-findings state stays neutral.

**Raised, not yet done:** the findings' wording should be easier to read,
in the popup as well as the panel. Recorded for a separate wording pass.
- One instance: "Download indicators: its path ends in .php" (and
  `.html`) on ordinary pages. A page extension is no sign of a download.
- Another: the Observations section's terms, "z-index" and "Pointer
  events".

471 tests pass. Mutation checks, each confirmed to fail a test and then
restored: no scroll redraw, scroll not captured, no resize redraw, a gone
element's box kept, a green Low, the popup's headline without its badge.

### Brave check of Inspect Mode, second pass — 2026-10-18

- **The badges showed as designed,** for example a red "High" above the
  `javascript:` link's finding. The maintainer asked for the word in the
  badge. It now reads "Severity: High", and the popup's and the report's
  headline badge reads "Highest severity: High". "Risk: High" was the other
  option offered; "Severity" was kept because it's the findings' own term,
  and "Risk" next to one element reads more like a verdict on it.
- **The boxes followed the page now, but jittered** a couple of pixels
  during a scroll before settling. They were fixed to the viewport and
  redrawn after each scroll event. The browser scrolls the page before the
  event reaches script, so the box was a frame behind.
  - **Fix:** a box is placed on the page, `position: absolute` in document
    coordinates, so the browser scrolls it with the content and no script
    runs.
  - **An element under a fixed-position ancestor** keeps a fixed box.
  - **The redraw remains** for scroll areas inside the page and for
    resizes. Only those can still lag a frame.
  - **After placing,** the box's own rect is measured and corrected, so a
    positioned or transformed `<html>` doesn't shift it.
- **Tests.** 474 pass. Mutation checks, each confirmed to fail a test and
  then restored: a viewport-fixed box, no fixed-context detection, no
  correction, a badge without its word. Dropping the scroll offset survived
  and is equivalent: the correction adds it back on a second write.

**Badge contrast, 2026-10-18.** The maintainer asked whether white text
would read better on orange and yellow. Measured with the WCAG formula:

| Fill | White | Dark (`#1f2328`) |
| --- | --- | --- |
| orange `#ef6c00` | 3.08 | 5.13 |
| yellow `#fbc02d` | 1.66 | 9.54 |
| red `#c62828` | 5.62 | 2.81 |

The badges are 13px bold, under WCAG's large-text size, so AA needs 4.5 :
1. Dark text stays on yellow and orange, and white on red. The other way to
get white text on orange is an orange dark enough to pass, such as
`#c2410c` at 5.18. But that orange is 1.09 : 1 against the red, so Medium
and High would look alike. Kept as is, with the maintainer's agreement.

With this, Inspect Mode's planned scope (decision 0007 §9) is built and
smoke-tested. Next: a wording pass over the findings, in the popup, the
report and the panel.

## Plain-language wording — decision 0008, 2026-10-18

Accepted with §7's context lines. Words only: no change to what's
detected, severities or scores.

- **Changed:**
  - the eight finding names and the context lines (`popup/presentation.js`);
  - the address heuristics' sentences, which now name their evidence: the
    numeric address, the port, the length, the part count;
  - every rule's reasons;
  - the field names ("a field marked for a password").
- **Tag names are now words** via `detection/element-words.js`: "an image",
  "a part of the page".
- **Panel:**
  - plain destination and observation labels;
  - a context line under each finding;
  - download notes only for real file types (`describeFileKind()`, sent in
    the worker's reply), so `.php` and `.html` page addresses get none.
- **Popup and report:** the notes, the counts ("Checked 300 parts of the
  page, including …"; "Found on 3 parts of this page."), and the score
  explanation with the points ("Low 10, Medium 25, High 40"). A test
  checks those points against `risk/risk-engine.js`.
- **Tests and fixtures:**
  - The tests' expected sentences were rewritten by a script, which mapped
    each old template to the new one with its values, escaped for the
    string it sat in, and checked every changed file parsed.
  - The rest were edited by hand: partial-regex checks, sentences with
    escaped apostrophes, and the fixtures' prose paraphrases.
- **Tests.** 483 pass. Mutation checks, each confirmed to fail a test and
  then restored:
  - raw tag names;
  - a file kind for `.php`;
  - the panel ignoring the file kind;
  - no context line in the panel or the report;
  - the worker leaving out the file kind (this one first survived; a worker
    test was added);
  - wrong points in the score explanation.

**Brave read-through, 2026-10-18:** the panel, popup and report showed the
new wording across the fixtures, the badges and the context lines. The
maintainer judged it fine for now, with changes to come if needed.

### mangafreak's click-catching layer — 2026-10-18, Brave

With Shields and WebSentinel's blocking both off on ww3.mangafreak.me:
- **A layer appears** a while after the page loads. While it's there,
  every click lands on it, and the next click outside Inspect Mode opens a
  new tab, after which the layer is gone. Inspect Mode kept selecting it.
  The panel showed a `<div>` fixed to the window, 1432 × 671 at (0, 0),
  stacking order 2147483647, opacity 1, receiving clicks.
- **The console showed an error from `adcash.js`,** whose name matches an
  ad network known for pop-unders. That isn't evidence of where the layer
  came from.
- **Measured,** by polling for any fixed, click-taking element over 70% of
  the window, with no click made:

  ```
  <div id="dontfoid" znid="8366274" style="top: 0px; left: 0px; width: 1432px;
       height: 241px; position: fixed; z-index: 2147483647;
       background-color: transparent;"></div>
  ```

  Computed: opacity 1, background `rgba(0, 0, 0, 0)`, no background image,
  border or box shadow, 0 children, no text. It draws nothing. Its size is
  in its inline style, here shortened by DevTools.
- **The overlay rule misses it,** because it only counts near-zero opacity
  as invisible: the "invisible without low opacity" case recorded as
  unconfirmed on 2026-10-09, now confirmed.
- **With blocking on, it never appears.**

The maintainer approved two changes: Inspect Mode lets you pick what's
underneath a covering layer, and the overlay rule counts a layer that draws
nothing as invisible.

### Build — layers that draw nothing, and looking underneath, 2026-10-18

- **Overlay rule** (decision 0003 §5a):
  - **Scanner:** records paint facts (`paint`) for each element a hit test
    names, and no other. They cover the background colour and whether
    there's a background image, border, outline, shadow, backdrop filter,
    `::before`/`::after` content, child elements or text of its own, all
    read through the prototypes.
  - **Analyzer:** `drawsNothing` is true for a plain container whose fill
    has zero alpha and that has none of those. An unrecognised colour form
    counts as drawn.
  - **Rule:** a layer is invisible if it's nearly transparent, or draws
    nothing while the hit test confirms it takes a control's click; then
    it's high. The reason for the second: "It draws nothing you can see:
    its background is transparent, and it has no image, border, text or
    other content."
  - **Fixture cases** (`overlay-cases.js`): `empty-layer` (high),
    `empty-underlay`, `tinted-backdrop` and `empty-with-pseudo` (none).
    The Node test's fakes now mirror the page's own styling of each case:
    the white, bordered modal and panel, and the red fill.
- **Inspect Mode** (decision 0007's 2026-10-18 amendment):
  - The guard passes the press point. `layersAt()` reads
    `elementsFromPoint` there and keeps one entry per separate layer,
    dropping ancestors and WebSentinel's own UI. Each entry is described by
    the element a selection would inspect: its tag and 40 characters of
    text.
  - The panel's "Under this spot" lists them when there's more than one.
    Picking one inspects it and keeps the list.
- **Tests.** 499 pass. Mutation checks, each confirmed to fail a test and
  then restored:
  - in the list: ancestors kept, WebSentinel's UI listed, no normalising,
    the list dropped on a pick, the panel ignoring a layer click, no press
    point;
  - in the rule: `drawsNothing` without a hit;
  - in the analyzer: alpha, pseudo content or the tag ignored;
  - in the scanner: paint facts for every element.

### Brave check — layers that draw nothing, and looking underneath, 2026-10-18

| Page | Result |
| --- | --- |
| `overlay-page.html?case=empty-layer` | High, 40/100, "Invisible layer may catch your clicks" |
| `?case=empty-underlay` | 0/100; the button takes its own click |
| `?case=tinted-backdrop` | 0/100, with the backdrop visible over the page |
| `?case=empty-with-pseudo` | 0/100, with "Advertisement" drawn by its `::before` |
| `inspect-page.html?overlay`, a press on a link under the layer | "Under this spot": `<div>` (inspecting), `<a> Download the setup` |
| ww3.mangafreak.me, Shields and blocking off, after the layer appeared | **Inspect Mode:** the layer at High, "It draws nothing you can see…", "Clicking the middle of 35 links and 1 form field on this page would hit this layer instead.", with "Under this spot" listing it and `<div> TODAY'S MANGA` beneath. **Page scan:** High, 40/100, the same finding, "43 links and 2 form fields" |

The link and field counts differ between the two mangafreak readings
because they were taken at different times and scroll positions: only
controls whose centre is in the window are hit-tested. A press on empty
space under the fixture's layer lists only the layer, because its one
other element there, `<body>`, contains it and is dropped as an ancestor.
That works as designed.

## Phase 16 — Pop-up blocking (decision 0009), 2026-10-19

EasyList's 2,969 `$popup` lines, skipped since Phase 10, now close a tab a
page opens when its address is on them. Chrome has no pop-up resource type
for `declarativeNetRequest`, so the tab is closed after it opens. Its
request has already gone out by then (Lesson 10.15.2 §3). Decision 0009 §3
accepted the trade this needs: the worker reads a page-opened tab's
address, which decision 0004 had declined.

### Build, 2026-10-19

- **Converter** (`tools/filter-lists/convert.js`):
  - `parseLine`'s option handling is now shared, and the network rulesets
    came out byte for byte the same.
  - `parsePopupLine` and `convertPopupList` write
    `blocking/popup-rules.json` (65 KB): 2,965 of 2,969 lines converted, 4
    duplicates, nothing skipped. 2,652 plain domains are grouped.
  - Only a line's pop-up part is kept: `$document,popup` and
    `$popup,subdocument` drop the rest. The four regular expressions are
    kept, because the matcher is JavaScript.
- **Matcher** (`blocking/popup-rules.js`):
  - Chrome's documented `urlFilter`, domain-list and `domainType` meaning.
  - Exceptions from any list win.
  - Third party is decided by the last two labels, erring toward leaving
    a tab open. An address with no host is neither party.
  - `tests/helpers/rule-matcher.js` now uses its `urlFilter` code.
- **Worker:**
  - **Watching:** each tab opened from another, outside private windows,
    from creation until its first web page loads or 30 seconds pass. It
    reads `pendingUrl`/`url`, and the opener's `url` once.
  - **Closing:** nothing is closed when the opener isn't a web page, or
    when the opener's site or the tab's own site is switched off.
  - **After a closure:**
    - `tabs.remove()`;
    - one more on the opener's badge (`tabUpdate`);
    - its time and list in `chrome.storage.session` under `popups:<tab>`,
      removed with the tab;
    - an `opened-tab-closed` message to the opener's observer.
  - **The popup's reply** gains `closedTabs`, counted since the page
    started.
- **New-tab finding:**
  - The observer pairs the closure with its logged tab by the new tab's id,
    which it never reports.
  - The rule adds "WebSentinel closed that tab: its address is on
    EasyList's pop-up list." Its severity doesn't change.
  - Its third reason lost "WebSentinel doesn't see the new tab's address",
    which stopped being true.
- **Popup:** "Closed 1 tab this page opened: its address is on EasyList's
  pop-up list." (or "Closed N tabs…: their addresses are…"), after the
  request count.
- **Fixture:**
  - `popup-page.html` with `popup-cases.js`, nine cases.
  - Landing pages `popup-landing.html` and `AdServer/landing.html`. They
    report their load and their going back to the page, with the time
    since the press.
  - It also has a switch check and a browser-restart check.
- **Tests.** 540 pass. Mutation checks, each confirmed to fail a test and
  then restored:
  - **matcher:** exceptions ignored, a hostless address treated as a
    party, no parent-domain walk, closures counted from 0;
  - **converter:** `$document` kept on a pop-up line;
  - **worker:**
    - either switch check removed (the opener's survived at first, since
      the test's opener and pop-up shared a site; a case was added);
    - no stop on close, on timeout or on load;
    - any opener address accepted;
    - closure writes not queued;
    - updates ignored;
    - `url` read in place of `pendingUrl`;
    - no badge increment;
  - **observer:** the wrong entry marked, an unchecked message, an
    uncopied `closed` (it survived at first; the copy test now covers it);
  - **rule and popup:** the closed sentence always added; an unknown
    list's closures counted.

**For the Brave check** (decision 0009 §8): whether `onCreated` carries
`pendingUrl`; whether a blank tab's later address arrives in `onUpdated`;
how long a closed pop-up is visible, with the worker awake and asleep;
whether the badge increment shows and resets on navigation; whether a
pop-up window has an opener; and whether restored tabs are closed after a
restart.

### Brave check — pop-up blocking, 2026-10-19 and 2026-10-20

Shields off, blocking on for `localhost`, on `tests/fixtures/popup-page.html`.

| Check | Result |
| --- | --- |
| The six listed cases (button, `_blank` link, blank tab sent on, pop-up window, `/AdServer/` from `127.0.0.1`, press on plain text) | All closed |
| The control, the same-party `/AdServer/` page and the page that moves after loading | All stayed open |
| Popup | "Closed 6 tabs this page opened: their addresses are on EasyList's pop-up list." |
| Badge | 6 |
| Scan after the press on plain text | Medium, "New tab opened right after a click": "A new tab opened within 3 ms of a click on some text on this page.", "That click wasn't on a link, button or form field.", "This shows only the timing, not what opened the tab.", "WebSentinel closed that tab: its address is on EasyList's pop-up list." |
| Fixture server's log | A request for every case, the closed ones included. Closing comes after the request (decision 0009 §2) |
| Restart with "Continue where you left off", with a listed tab left open while blocking was off, then switched on | The listed tab was restored and not closed ("The listed tab gets opened on restart after shutting Brave with the adblock on") |
| Real sites | None found that opens pop-ups the network rules don't already stop |

**Timing (a temporary log in the worker, tab numbers and milliseconds
only, since removed; 2026-10-20):**

| Case | Address at creation | First address update | Closed |
| --- | --- | --- | --- |
| Button | none | +32 ms | +88 ms |
| `_blank` link | none | +42 ms | +129 ms |
| Blank tab, sent on after 300 ms | none (`about:blank` loaded at +44 ms) | +516 ms | +583 ms |

So in Brave the creation check never has an address, and the watch's
first update closes the tab. The fixture's own reports agree with the log.
- **With the worker awake** (the first run), five of the six closed tabs
  went before their landing page's script could report.
- **After a minute idle,** the first case's tab loaded at 149 ms and went
  at 287 ms.

**Not explained.** One run after the browser restart (the server log puts
it at 01:11 on 2026-10-20) was much slower, with the worker awake. Every
closed tab loaded and stayed up 1.7–4.7 s, the first 10.2 s. The timing
run soon after didn't reproduce it. The diagnostic is kept in a git stash
("TEMPORARY pop-up timing diagnostic") in case it recurs.

**Badge on reload (2026-10-20):** the badge clears when the page reloads,
so it and the popup's count both start again with each page. The 9 in one
screenshot was before a reload.

## List refresh — 2026-10-20

The bundled EasyList and EasyPrivacy (`202610131011`) were seven days old,
and their headers say "Expires: 4 days". Automatic updates inside the
extension would need an exception to hard boundary #2, so this adds a
refresh the maintainer runs instead (decision 0005 §6, amended):
`node tools/filter-lists/refresh.js`.

- **What it does:**
  - downloads both lists from `LISTS`' addresses, now kept in
    `convert.js`;
  - checks each before anything is written: the "[Adblock Plus" first
    line, its "! Title:", a 12-digit "! Version:", and 100 KB to 20 MB;
  - keeps a list only if its version is newer;
  - reconverts with `convertAll()`;
  - updates the licence notice's version table;
  - prints the counts that moved.
- **Failures:** if a download, a check or the conversion fails, the old
  sources are written back and reconverted, and the notice restored. The
  conversion is deterministic, so that gives back the committed outputs.
- **The licence notice now names `popup-rules.json`.** Phase 16 added that
  file from EasyList without listing it among the notice's derived files,
  which CC BY-SA's attribution needs. Its test now requires every derived
  file.
- **Tests:** `tests/filter-list-refresh.test.js`, on made-up lists in a
  temporary folder with a fake download, never the network or the real
  files. Mutation checks, each confirmed to fail a test and then restored:
  - no restore on failure;
  - the checks skipped, and the title and size checks one at a time;
  - any version taken as newer;
  - the notice not updated;
  - the notice test with `popup-rules.json` unnamed.
- **First run, 2026-10-20:**
  - **Versions:** EasyList `202610131011` -> `202610201417`, EasyPrivacy
    `202610131011` -> `202610201409`.
  - **Network rules:** 12,985 -> 13,009, well within Chrome's guaranteed
    30,000. Converted lines: EasyList 53,333 -> 55,758, EasyPrivacy
    56,228 -> 56,283.
  - **Hiding:** sites with their own rules 7,915 -> 7,926.
  - **Unchanged:** pop-up rules (2,965) and generic hiding selectors
    (13,636). That was checked against the two sources and is real:
    EasyList gained 2,489 lines and lost 22, none of them `$popup` or
    `##` lines, and `popup-rules.json` came out byte for byte the same.
  - All tests pass on the new lists.
  - **Brave check, 2026-10-20:**
    - WebSentinel reloaded with no errors, so Brave accepted the refreshed
      rulesets.
    - On `blocking-page.html` (Shields off): both listed files were
      "Blocked or failed" and both controls "Loaded". Boxes 1 and 2 were
      hidden and box 3 shown. Badge 2.
    - On theguardian.com/international (Shields off): no empty box where
      the top ad was. Badge 15.
- **A flaky test, fixed.** `tests/new-tab-page.test.js` timed presses with
  the real clock and expected "within 0 ms". With the heavier suite it gave
  1 ms once. It now uses a fixed clock. 549 tests pass, three runs in a
  row.

## Phase 17 — Blocked sites (decision 0010), 2026-10-20

The user-managed Destination Blocking Ruleset, deferred since decision
0001, built from Lesson 10.15.3's design with decision 0010 §3's
simplifications.

### Build, 2026-10-20

- **`blocking/blocked-sites.js`** (pure, an ES module):
  - **Hostnames:** the lesson's `normaliseHostname()`.
  - **Rules:** a redirect for the top frame and a block for frames at
    priority 200, above the switch's `allowAllRequests` (100); open-once at
    300, only with "warn". Ids 900001–900003. Matched by `requestDomains`,
    never `urlFilter`.
  - **The warning page's state:** decided from its address.
  - **What it shows of the address:** host, protocol and port, and
    whether there was a query, a fragment or credentials.
- **`blocking/blocked-sites-store.js`:**
  - `chrome.storage.local`, locked with `setAccessLevel`;
  - edits under a Web Lock.
- **The switch's `nextRuleId()`** allocates below the reserved ids.
- **Worker:**
  - **Syncing the rules:** queued, touching only the reserved ids:
    - at every worker start;
    - on `storage.onChanged` for the two keys;
    - forced at browser start and on install.
  - **Answering the warning page:** only its own top frame, checked by
    protocol, host and path:
    - `open` gives the state;
    - `go-back` uses `tabs.goBack()`, or a new tab page;
    - `open-once` only with a warning;
    - `stop-blocking` removes the matched site and rewrites the rules
      before answering.
- **`warning/`:** `warning.html`, `warning.js`, `warning-view.js` and
  `warning.css`. In a frame it renders the framed state and asks nothing.
  It ignores untrusted clicks, focuses Go back, and uses
  `location.replace()`. The sentences are decision 0010 §4's.
- **`settings/`:** the list, add with reasons for a refusal, remove, the
  setting, and a refresh on outside changes. It's the `options_ui` page.
- **Popup:** "Blocked sites", with "N sites on your list." and Manage.
- **Manifest:** `options_ui`, and `web_accessible_resources` for the
  warning page on every site. No permission added. Both keys are in the
  ledger.
- **The extension pages that share code with the worker** load as ES
  modules (`<script type="module">`), so the worker and pages import the
  same files. Tests import them under fake globals
  (`tests/helpers/fake-page.js`).
- **A trailing dot now matches,** as Chrome's `requestDomains` does
  (Lesson 10.15.2 §6, measured). It applies in the pop-up matcher and in
  the test rule matcher, which also gained `regexFilter`. Before, a
  pop-up to `ads.example.` got past `||ads.example^`-grouped domains.
- **Fixture:**
  - `blocked-sites-page.html` with `blocked-sites-cases.js`: nine cases
    on `*.localhost` names, and the warning page opened by hand with odd
    fragments;
  - `warning-frame.html`, which frames the warning page;
  - `blocked-landing.html`.
- **Tests.** 603 pass. Mutation checks, each confirmed to fail a test and
  then restored (23 in all):
  - **hostnames and rules:** the character test, the numeric last label,
    the frame exclusion, open-once without "warn", the most specific
    site, the address length;
  - **store:** the Web Lock bypassed;
  - **worker:**
    - the frame check, the page's path, the state check;
    - Stop blocking not waiting for the rules;
    - the forced rewrite, the reserved-id filter, the storage area;
    - the new-tab fallback;
  - **warning page:** the frame check, `isTrusted`, replacing on Go back,
    facts shown for an invalid state;
  - **settings:** the duplicate and full checks, the refresh;
  - **switch:** allocating inside the reserved ids.

**For the Brave check** (decision 0010 §7):
- whether `*.localhost` reaches the fixture server;
- whether open-once's `initiatorDomains` matches in Brave;
- whether history records the warning page's address;
- whether the badge counts redirects;
- the rules after a restart;
- whether reloading the extension asks for anything.

### Brave check — blocked sites, 2026-10-23 and 2026-10-24

Shields off, blocking on for `localhost`, `blocked.localhost` on the list,
on `tests/fixtures/blocked-sites-page.html`. From the second run the
fixture server logged each request's `Host`, `Sec-Fetch-Site` and
`Referer` (a scratch script, not committed). "No request" is from the
final run, when every address was fresh (below).

| Check | Result |
| --- | --- |
| Link, capitals, trailing dot, subdomain, `_blank` link, script | The warning page each time; no request |
| The frame of `blocked.localhost` | No frame: the cell is empty. No request on any of eleven page loads |
| The controls (`notblocked.localhost`, as a page and as a frame) | Loaded |
| Open it once | The landing page, with one request: no `Referer` and `Sec-Fetch-Site: cross-site`, so the warning page's own navigation |
| "The same site again" on the landing page | The warning page; no request |
| Back to the fixture after Open it once | The frame still blocked. The page came back from the back/forward cache, so the frame wasn't asked for again |
| Go back (from the new tab, a new tab page), Stop blocking, the "Stop it" setting | As the fixture says (first run) |
| The warning page opened by hand: no address, `javascript:`, an unlisted site, a listed one | The four states |
| The warning page framed by another page | "This page doesn't work inside another page", no buttons |
| Ad blocking switched off for `localhost` | The first case still warned; no request |
| After quitting and reopening Brave | The first case warned |
| Reloading the extension with the new manifest keys | Asked for nothing |
| Badge | Goes up by one with each redirect |
| History | One "WebSentinel: blocked site" entry for each warning |

**Corrected during the check:**
- **A blocked frame is removed, not shown with an error.** The fixture
  and decision 0010 §6 expected Chrome's error page in the frame. That
  was assumed, not measured. Chromium turns a `declarativeNetRequest`
  block of a frame or an image into a collapse
  (`ShouldCollapseResourceType()` in
  `extensions/browser/api/declarative_net_request/ruleset_matcher_base.cc`,
  read 2026-10-24). The fixture now says so.
- **The browser's cache hid requests.** The fixture server doesn't forbid
  caching. So an address that had loaded once (after Open it once or Stop
  blocking) came back from Brave's cache with no request: a later Open it
  once showed none. A request that got past a rule could have been hidden
  the same way. Each load of the fixture page now gives its addresses a
  new number, as does the landing page's "same site again" link.
- **The by-hand links** went to Brave's "invalid is blocked" page when no
  id had been pasted. They now appear only once the box holds an id (32
  letters, a to p).
- **The fixture now says to leave each warning page with Go back,** since
  Open it once and Stop blocking make requests of their own.

**Not explained.** The first run's plain log (2026-10-23, 23:19:50 to
23:22:53) has one request for each warned case and for the frame. Open it
once and Stop blocking load the same addresses, and that log had neither
host nor referrer, so they can't be told apart from a request that got
through. The likeliest reading is that Stop blocking had taken the site
off the list, as the fixture's steps ask, before the cases were opened
again. The final run, with fresh addresses and the host logged, had none.

**Not checked:** whether Brave's history entry keeps the fragment, which
holds the blocked address.

## Phase 18 — Notification requests (decision 0011), 2026-10-24

The notification chapter (Lessons 10.12.1–10.12.2), with the page's own
request observed, which Lesson 10.12.1 §6 measured and left to the
maintainer. Asked for after the maintainer's screenshot of a site's
"wants to show notifications" prompt.

### Build, 2026-10-24

- **`scanner/notification-request-hook.js`,** the extension's only script in
  the page's world (`"world": "MAIN"`, `document_start`, top frame). It
  wraps `Notification.requestPermission` and
  `PushManager.prototype.subscribe`:
  - a data-free event on `window` first, through references taken before
    any page script;
  - then the original, with the same `this` and arguments, and its answer
    or error unchanged;
  - names, lengths and property attributes kept, and a failed signal
    swallowed.
- **`scanner/notification-request-observer.js`** (isolated world,
  `document_start`) logs each call:
  - when, and the last press before it (shared with the new-tab observer,
    which now records a press id and its innermost element);
  - for a pressed Allow-type control, the Allow-button check's labels,
    read when the page asks;
  - calls before any press share one entry, calls after the same press
    share that press's;
  - a `WeakMap` of controls pressed before a request, for Inspect;
  - the site's `Notification.permission` when asked.
- **`scanner/allow-control-scanner.js`:** Lesson 10.12.2's check, read
  through the prototypes. The fold table's 38 letters were checked against
  Unicode's `confusables.txt` (2026-08-06). It loads at `document_start`,
  so `scanner/extension-ui.js` moved into that entry too.
- **Rules:**
  - `detection/notification-request-rule.js`, "Asked to show you
    notifications": low; medium within a second of a press on an
    Allow-type control with pretext wording;
  - `detection/allow-pretext-rule.js`, Inspect only: low; medium when the
    page asked within a second of a press on it;
  - shared wording in `detection/notification-words.js`.
- **Wiring:**
  - the scan carries `notificationRequests` and `notificationPermission`;
  - Inspect carries `allowControls` and the permission, read only for an
    Allow-type control;
  - the worker validates both and runs two new rule lists.
- **Popup:** two names, two context lines, and "requests" as the count
  noun.
- **Tests:** 689 pass. The sandbox skips the page-world entry and gained
  fakes for `innerText`, text nodes and a tree walker.
- **Mutation checks,** each confirmed to fail a test and then restored (34
  of 35):
  - the walk's depth, caps, budgets and nearest-first order;
  - the fold's order, NFKC and zero-width stripping;
  - `<body>`;
  - the tag check, WebSentinel's own elements, text leaving the scanner,
    and a direct `parentElement` read;
  - the hook's order, its answer, its swallowed failure and the push
    wrapper;
  - the observer's merging, the soonest time, labels only for Allow
    controls, and the click keeping its press;
  - each severity condition, the window's edge, the count, the pair and
    the permission line;
  - the worker's validation, passing Inspect's list on, and running the
    request rules;
  - Inspect's permission read and its Allow-control observation.
  - **The one that survives is equivalent:** the 40-character label cap.
    Once whitespace is collapsed, the Allow pattern can't match more than
    27 characters (`"yes, turn on notifications!"`), so the cap is an
    early exit; the comment says so.
- **Fixture:** `notification-page.html` with `notification-cases.js`,
  `notification-on-load.html` and `notification-sw.js`:
  - 7 request cases and 24 wording cases, each in a box the three-level
    walk can't climb out of;
  - the Node test builds each as fakes and runs the real scanner and
    rules, skipping the 5 that only rendering decides;
  - the push case registers its service worker under a scope no page uses,
    and refuses to run while notifications are allowed.

**Differences from decision 0011's wording, in the build:**
- **"pressed", not "clicked",** in the Inspect finding's request lines,
  since a key press can activate the control.
- **`count` is the number of calls,** so "It asked {3} times without a
  click" isn't a separate reason. The popup shows "· 3 requests".
- **A request later than the window** says how long after the last press
  it came ("12.0 seconds after the last click on it").
- **Straight quotes** in the wording, as in the rest of the extension's
  copy.

**For the Brave check** (decision 0011 §9):
- the hook sees the calls, and the page still gets its answer;
- whether `pushManager.subscribe()` brings up the same prompt;
- `innerText` in the isolated world (hidden text, script data, typed
  text);
- `Notification.permission` following site settings;
- a real site that asks as it loads, and some cookie banners;
- whether reloading the extension asks for anything.

### Brave check — notification requests, 2026-10-24

Notifications for `localhost:8000` set to Block in Brave's site settings,
except where the table says, on `tests/fixtures/notification-page.html`
and `notification-on-load.html`.

| Check | Result |
| --- | --- |
| The page that asks as it loads | Low, 1 request: "…0.1 seconds after it opened.", "That was before any click or key press on it.", "This site doesn't have permission…" |
| The 7 request cases, scanned after one press each | As expected: low for the plain button and the click on text ("within 0 ms of a click on some text"), medium for the four Allow buttons with pretext wording, "Seen for 20 requests" for the loop, nothing for the case that asks nothing. Times 0–1 ms |
| The page's own answer, through the hook | "denied", "callback: denied", "denied (×20)" and "NotAllowedError" while blocked; "granted" when allowed |
| Inspect after pressing, in the same page load | Medium: "When it was pressed earlier, this page asked to show you notifications within 1 ms." Inspected after a reload instead, the same buttons were low with "WebSentinel didn't see…", which is right for a page where nothing was pressed |
| The 24 wording cases in Inspect Mode | All as expected |
| `innerText` in Brave's isolated world | `display:none`, `visibility:hidden` and script data left out; opacity 0 counted; a textarea's typed "download to continue" absent. As the lesson measured in Chromium 141 |
| A form whose fields replace its properties | The same finding as its clean twin |
| Notifications set to Ask | Brave's prompt ("http://localhost:8000 is asking you to: Show notifications") came up for `requestPermission()` and for `pushManager.subscribe()` |
| Notifications set to Allow | The load page's answer "granted", and "This site already has permission to show you notifications." |
| Reloading the extension with the page-world entry | Asked for nothing |

**Fixture wording, changed afterwards:** the request table's instructions
now say to inspect "without reloading". The first Inspect pass was done
after reloads, which the old wording allowed.

**Not checked:** real sites, neither one that asks as it loads nor a cookie
banner's "Allow" button.

## Housekeeping, 2026-10-24

Three small changes after Phase 18, on one branch:
- **README:** the status, scope, wording example and fixture lists
  predated phases 8–18.
- **Inspect's message to the worker** carries only the rules' inputs and
  the destination's path extension (`forWorker()`). The profile, with up to
  200 characters of the element's text, stays in the page for the panel
  (decision 0011 §7). Tests check a marker in the element's text never
  reaches the worker; 2 of 2 mutation checks caught.
- **"Block <site>" in the popup** (decision 0010's 2026-10-24 amendment):
  - offers the page's hostname, as the blocking panel shows it, with Undo
    until the popup closes;
  - not offered, with a reason, in a private window, without a site, for a
    name the list refuses, for a listed site or a full list;
  - no permission added.

  Tests: 695 pass. 8 of 8 mutation checks caught. The fixture's steps are
  on `blocked-sites-page.html`, "Blocking a site from the popup".

### Brave check — housekeeping, 2026-10-26

| Check | Result |
| --- | --- |
| Popup on `notblocked.localhost`'s landing page | "1 site on your list.", with "Block notblocked.localhost" and Manage side by side |
| Pressing it | "2 sites on your list.", "Blocked notblocked.localhost. Opening it again, from a link on this page too, shows WebSentinel's warning page first.", Undo and Manage. The landing page stayed as it was |
| "The same site again" afterwards | The warning page for `notblocked.localhost` |
| Popup on the fixture page (`localhost`) | "This page's address can't be added to the list.", no Block button, Manage shown |
| Inspect Mode on `inspect-page.html`: the IP link, the `javascript:` link, the password form | The same findings as before. The panel still shows the element's text, and the file note ("The file ends in ".zip" (an archive)"), now from the path extension alone |
| Undo | "1 site on your list.", "Removed notblocked.localhost from your list.", and "Block notblocked.localhost" offered again |
| Popup on the landing page with the site listed | "2 sites on your list.", "This site is on your list.", no Block button, Manage shown |

## Phase 19 — Download checks (decision 0012), 2026-10-26

Lessons 10.13.1–10.13.2's check of the finished download, with the
permission made optional, the promise read from the download's own
address, and the lesson's tab question used only to place a finding on a
page.

### Build, 2026-10-26

- **Manifest:**
  - `optional_permissions: ["downloads"]`, in the ledger's new
    optional-permissions table;
  - `scanner/download-press-reply.js` in the `document_start` entry.
- **The worker** (`downloads/download-watch.js`):
  - listeners at start if the API is there, and on
    `permissions.onAdded`, registered once each;
  - asks up to 50 tabs, active first, 500 ms each, no private windows,
    when a download starts;
  - keeps the placement until the download completes;
  - reads the completed item once and reduces it to three table
    extensions;
  - counts it, and keeps a finding if there is one, at most 20;
  - clears everything on `permissions.onRemoved`.
- **The rule** (`detection/download-type-mismatch-rule.js`): medium, with
  the address reason or the double-extension reason (or both), a press
  reason first when placed on a page, and "WebSentinel didn't open the
  file or check what it does." last.
- **Popup:** a Downloads section with each state from decision 0012 §5,
  "Show in folder" when the file exists, and a Settings button when off.
- **Settings:** "Turn on download checks", which calls
  `chrome.permissions.request` inside the click, and "Turn off", which
  calls `remove`.
- **The page scan** adds the findings placed on that tab's current page,
  matched by tab and page start time. They count in its score as
  "· N downloads".
- **Fixture:** `download-page.html` with `download-cases.js` and
  `files/`. The saved names come from same-origin `download` attributes,
  so the repository has no file with a program's extension.
- **Tests:** 741 pass. Mutation checks, each confirmed to fail a test and
  then restored (37 of 37):
  - **the rule's guards:** risky file, promise address, promise inner
    extension, the window's edge, the last line, table-only extensions;
  - **reading a download:** table-only extensions, the copy number;
  - **the tab question:** one tab only, active first, private tabs, the
    cap, the timeout, the press window, the tag check;
  - **events:** `complete` only (in the delta and the item), private
    downloads, private downloads asking tabs, the pending entry dropped,
    the findings cap, registering once, clearing on removal;
  - **the popup's reply:** off when not granted, the page-start match,
    `exists`;
  - **the page's answer:** its window, its sender check, "a link" for a
    click inside one;
  - **the scan and the popup:** the scan adding placed downloads, the rule
    list, the popup's route, Show in folder, the Settings button, the
    caveat;
  - **settings:** on and off, the declined message.

**For the Brave check** (decision 0012 §8):
- Brave's prompt;
- the listener after a grant without a restart, and after a restart;
- `url` and `filename` for the fixture's cases;
- Brave's handling of `.exe` names;
- Show in folder, and a deleted file;
- the time from click to download.

### Brave check — download checks, 2026-10-26

On `tests/fixtures/download-page.html`, Shields on, blocking on for
`localhost`.

| Check | Result |
| --- | --- |
| Turning it on in settings | Worked at once, without a browser restart: the popup said "On. No downloads have finished since the browser started." |
| `player.exe` from `files/sample.mp4` | In the Downloads section: medium, "The download's address ends in ".mp4", which is an audio or video file, but the file that arrived ends in ".exe", which is a program or installer.", "Finished at 02:39 PM", Show in folder |
| `report.pdf.exe` | Medium, the double-extension line, listed above the first (newest first) |
| `setup.exe` from a link with no extension, and `photo.jpg` | Counted ("Checked 3 downloads…"), no finding |
| Scan Page after the first two | "Downloaded file doesn't match its name or address", medium, "· 2 downloads", risk score 50 with the link rule's finding |
| Brave and the `.exe` names | No warning, no hold |
| After restarting Brave | Reported working |

**Found during the check:** Scan Page also showed "Download with a
misleading file name", the page scan's own link check, for the second
link's `download="report.pdf.exe"` attribute. That's the existing rule
working, but the fixture didn't say to expect it. It does now, with a
test.

**Reported, not shown in the screenshots:** the two-tab case, a deleted
file losing "Show in folder", Show in folder opening the file manager,
turning the checks off, and the state after the restart. The maintainer
reported the steps working as intended. Each is covered by the unit tests
(`tests/download-watch.test.js`, `tests/downloads-line.test.js`,
`tests/download-setting.test.js`).

**Not recorded:** the wording of Brave's permission prompt, and the time
from click to download.

## Phase 20 — Activity record and dashboard (decision 0013), 2026-10-26

The course's activity timeline (Lessons 10.10.1–10.10.3) and dashboard
(Lessons 10.16.1–10.16.3), which arrived with the curriculum update of
2026-10-26. The update added 31 lessons (10.16 to 13.6). No correction
entry changed a lesson already built here.

### Build, 2026-10-26

- **The model** (`models/activity-event.js`): three types, the level
  stamped from the table, counts and labels only, fail-closed, frozen.
- **Recording** (`activity/activity-record.js`, and the worker):
  - the worker records each scan's counts and risk score, each
    inspection's two labels and counts, and one event per finding, after
    it has computed them;
  - Inspect's message to the worker gained `element: { tagName,
    destinationCategory }`;
  - nothing for a private window, and a recording failure never stops a
    scan or an inspection.
- **The store** (`storage/activity-store.js`):
  - `activity:<tabId>`, the newest 200;
  - one queue for appends, the tab-close removal and the clear.
- **The worker:**
  - removes a closed tab's record;
  - clears every tab's record only for the dashboard page's top frame,
    matched by id, frame 0 and the page's protocol, host and path;
  - answers `download-checks` for the dashboard as for the popup.
- **The dashboard** (`dashboard/`):
  - the page with its own CSP;
  - the shell (router, navigation, coalesced refresh, focus keys);
  - the data reader with shape gates;
  - the label reader;
  - the view helpers;
  - the actions, the only file that sends messages;
  - seven sections;
  - the popup's "Open dashboard", with the lock and the wait.
- **Fixture:** `dashboard-page.html`, a link and a button to scan and
  inspect, and a checklist per section. Its test runs the real scanner and
  rules over it and checks the record the checklist describes. Writing it
  caught the checklist's own count errors: one link, not two, and five
  events, not six.
- **Tests:** 791 pass. Mutation checks, each confirmed to fail a test and
  then restored (38 of 38):
  - **the model:** the type lookup, unknown keys, negative counts, long
    labels, the level;
  - **recording:** a missing count recorded as 0, the cap, the clear
    outside the queue, the clear taking other keys, private windows, the
    scan and the inspection not recorded, the element's text sent;
  - **the clear's sender check:** any frame, any page of ours, another
    extension, anyone; and the closed tab kept;
  - **the reader:** object lookups, a stored label shown, the stored
    level, the `Date` bound, raw time order;
  - **the gates:** any tab id, non-objects, no cap, a debounce;
  - **the page:** focus not restored, focus on Yes, leaving keeping the
    question, Show in folder always, hostnames in Settings, the route by
    object lookup, focus on route change, the error shown as is;
  - **opening:** no wait, another extension's page matching.

  Of the first run, two survived:
  - one was equivalent: a caller's `level` is refused by the allow-list
    before it's read. It was replaced;
  - one was a test gap: the foreign pages weren't listed first. Fixed.

**For the Brave check** (decision 0013 §8):
- the `<meta>` CSP;
- one tab after two quick presses;
- the dashboard following a scan in another tab;
- the clear during a scan;
- 320 pixels and dark mode.

### Brave check — activity record and dashboard, 2026-10-26 and 2026-10-27

On `tests/fixtures/dashboard-page.html`, with download checks on and two
sites on the blocked list. The first pass was on 2026-10-26; the recheck
after the wording fixes below was on 2026-10-27.

| Check | Result |
| --- | --- |
| Scan, inspect the link and the button, open the dashboard | Overview: 1 tab, 1 scan, 2 elements inspected, 2 findings (both medium), "5 events in 1 tab". Scans: 55 parts of the page, 1 link, 1 button, 0 forms, 0 embedded frames, 25/100. Findings: "Link text names a different site", Medium, 1 from scans and 1 from inspections. Inspections: a Link (A different site, 1 finding) and a Button (No destination, 0 findings). Activity: five rows, newest first, in the order recorded |
| Downloads and Settings | Counts and states only: "2 sites", "Show a warning", "On". No site name |
| Following along | A second scan showed on the open dashboard without a reload: "Loaded at" went from 3:43:20 to 3:48:47 PM, with 2 scans and 3 findings |
| Two quick presses of "Open dashboard" | One dashboard tab (reported) |
| Clearing in two steps | Enter on the question cleared nothing (reported). After "Yes, clear activity", Overview and Activity showed an empty record |
| A closed tab | Its rows went (reported, not shown in the screenshots) |
| `fetch("http://localhost:8000/")` in the dashboard's console | Refused: "violates the following Content Security Policy directive: "connect-src 'none'". The action has been blocked." The server log has no request for `/` |
| Dark mode | Right at full width and narrow |
| 320 pixels, through DevTools' device toolbar (Responsive, 320 × 511) | All seven sections shown. Text wraps within the width. The wide tables (Scans, Findings, Activity) stop at their box's edge, and Findings' table shows its own scrollbar |

The first narrow pass resized the window instead, which measured about
520 pixels in the screenshots. The fixture now gives the device-toolbar
steps for 320.

**Found during the check, and fixed (commit 04e1c1e):**
- **"Nothing has been recorded in this session"** showed after Clear
  activity, though the session had recorded things. A closed tab gives the
  same state. Every section now says what the record holds: "The activity
  record is empty", "The activity record holds no scan", and so on.
- **"Checked 0 downloads since the browser started"** showed right after
  WebSentinel was reloaded. Session storage is also emptied by a reload,
  an update or turning WebSentinel off, and turning the checks off empties
  the count. The popup's line from Phase 19 said the same. Both now say
  "…since the browser or WebSentinel last started, or the checks were
  turned on", built once by `describeDownloadChecks()` in
  `popup/presentation.js`. Decision 0012 §5 is amended to match.
- **"None was a different kind of file…"** followed "Checked 0
  downloads". With nothing checked, it's now one sentence, as in the
  popup.
- **The recheck** showed the new sentences in the popup (on
  theguardian.com) and on the dashboard, after reloading WebSentinel.
- **Tests:** 793 pass. Of 9 mutation checks on the new wording, all 9
  were caught.

**"Skip to content"** showed in some narrow screenshots. It's the
dashboard's own skip button, which shows while it has keyboard focus,
not something Brave added.

**Not checked by hand:** a clear while a scan is being recorded. A scan
takes milliseconds, so the two can't be timed by hand. The store runs
both through one queue, and `tests/activity-record.test.js` ("clearing
removes every tab's list and nothing else, inside the queue") checks an
append queued before the clear and one after.

---

## Phase 21 — Reports and export (decision 0014), 2026-10-27

Lessons 10.17.1 to 10.17.3, adapted to this repository's records, with PDF
added at the maintainer's request. No lesson covers PDF, so the writer
follows the PDF 1.7 specification (ISO 32000-1, Adobe's free copy), read
through macOS's PDFKit.

### Build, 2026-10-27

- **The model** (`models/report.js`): the lesson's report shape, its
  character list plus `"`, refusing and never repairing, one read per
  field, deeply frozen.
- **The builders** (`dashboard/report-builders.js`): the Session Activity
  and Tab Activity reports from the dashboard's snapshot, through
  `dashboard-summaries.js` only. That file gained
  `summarizeDownloadChecks()` and a total of every finding event.
- **The formats** (`dashboard/report-formats.js`, `report-pdf.js`):
  - plain text at 80 columns;
  - Markdown with italic notes, and nothing with `www.`;
  - a PDF of the plain text's lines: 1.4, A4, Courier in WinAnsiEncoding,
    uncompressed and all ASCII, with no actions, links or metadata but the
    title and language.
- **The preview and the file** (`dashboard/report-preview.js`): the choice
  with its fallbacks; six fixed names and three media types; the ASCII
  check before export.
- **The section** (`dashboard/reports-section.js`): between Downloads and
  Settings, with radio groups, a tab picker, the text in its own scrolling
  region, Copy and Save, four fixed sentences and the notice.
- **Copy and Save** (`dashboard-actions.js`): `navigator.clipboard.writeText`
  from the click, and a download link to a blob, one save a second, the
  last blob revoked at the next save.
- **Download checks** (`downloads/download-watch.js`) skip a download whose
  address is this extension's `blob:` URL, when it starts and when it
  finishes. The Downloads section says a saved report isn't counted.
- **Fixture:** `report-page.html`, with the tab report's full expected
  text. Its test runs the real scanner and rules and checks the page's
  text. Writing it settled one count: the page's "parts" are its start
  tags (59), the same count that gave Brave's 55 for the dashboard
  fixture.
- **The independent PDF check:** macOS's PDFKit opened the tab report,
  the session report and a 150-line, 3-page file. Pages, footers, the
  title and every line matched.
- **Tests:** 845 pass. Mutation checks, each confirmed to fail a test and
  then restored (54 of 54):
  - **the model:** `<` and `/` allowed, a space first, extra keys,
    repeated ids, negative counts, any time, not frozen, any prototype, a
    trailing space, a field read twice, no catch, a 40-fact limit;
  - **the builders:** no ambiguity check, a missing count as 0, tabs
    without events offered, a full list one late, findings counted by
    source, the clock's time, skipped entries not counted, download
    levels not read;
  - **the formats:** the version unchecked, no `www.` refusal (Markdown
    and PDF), a case-sensitive one, local time, a 79-column width, notes
    as bullets, no final line feed, the time sentence without a time, no
    year-9999 guard;
  - **the PDF:** no escaping, 19-byte xref entries, a stream length
    counting the line feed, 65 lines a page, a blank first line, a
    heading left last, the standard encoding, any text;
  - **the preview, the actions and the section:** carriage returns
    exportable, the gone tab unsaid, any kind id, no pause, revoking at
    once or never, a failure keeping its blob, an empty copy, Copy
    reading the page, the sentence kept on a new choice or lost on a
    refresh, radios without focus keys;
  - **download checks:** no slash after the id, the skip only when
    finished, never skipped.

  Of the first run, four survived, all test gaps, each now tested:
  download levels (every test finding was medium); a 79-column width (no
  two-word line of exactly 80); a blank first line (only the start of a
  document reaches that guard); and the sentence across a refresh.

**For the Brave check** (decision 0014 §8):
- Copy from a click, with no prompt, pasting the same text;
- Save through the link under the page's policy: the name, the text,
  and whether Brave asks where;
- the saved reports not counted by download checks;
- the Markdown in an editor's preview, and the PDF in Brave and Preview;
- 320 pixels.

### Brave check, first pass, 2026-10-28

On `tests/fixtures/report-page.html`, after reloading WebSentinel, with
download checks on.

| Check | Result |
| --- | --- |
| Scan and the two inspections | "Link text names a different site", Medium, 25/100; the link's inspection found it, the button's nothing |
| The Tab Activity Report | Matched the page's text, with "Parts of the page in the newest scan: 59", "Links: 3" and one tab of 5 events in the picker. The start-tag count matched Brave again |
| The Session Activity Report | Matched the page's first sections; Downloads "On", with "No download has been checked …" |
| Copy | Pasted into TextEdit as the same text, for plain text, Markdown and PDF (which copies the plain text) |
| Save, `.txt` and `.md` | `websentinel-tab-activity.txt` and `.md`, each the preview's text, line for line |
| Save, `.pdf` | `websentinel-tab-activity.pdf`: one page, the lines in Courier, bold headings, "Page 1 of 1"; its text read back the same |
| Not counted | After the three saves, Downloads still said "No download has been checked …" with the checks on. So Brave gives a saved report its `blob:chrome-extension://…` address, and the skip works |

**Not shown in this pass:** the Markdown in an editor's preview, two quick
presses of Save, the server's log, and the Reports section at 320 pixels.
The Overview was shown narrow.

**The maintainer asked for a designed PDF** ("make the PDF report visually
attractive"), and for the full scan report to come next (decision 0015).

### The PDF redesigned, 2026-10-28 (decision 0014 §5a, amended)

- **The layout:** a blue band with the title and the time; blue headings
  over rules; facts as a two-column table with shaded rows and bold,
  right-aligned values; italic notes beside a bar; a running header after
  the first page; "Page n of m".
- **The fonts:** Helvetica, Helvetica-Bold and Helvetica-Oblique, still
  standard fonts in WinAnsiEncoding.
- **The widths** come from Adobe's Core 14 AFM files (as Apache PDFBox
  ships them), read by glyph name, since the files number glyphs in
  Adobe's own encoding, where code 39 is a curly quote. All 95 printable
  ASCII widths matched macOS's Helvetica to within 1 unit, in both weights.
- **Fitting one page:** the first spacing put the tab report on two pages.
  The band, rows and headings were tightened until it fits one, checked by
  rendering it.
- **The independent check:** PDFKit opened the tab report, the session
  report and a two-page session report. Every title, heading, label,
  value and note was found, and the footers were right.
- **The section's note** now says "The PDF holds this same report, laid
  out on A4 pages. Copy copies the text shown here."
- **Tests:** 848 pass. The PDF's mutation checks were replaced by 14 for
  the new writer, and 60 of 60 were caught:
  - no escaping, 19-byte entries, the stream length, a heading left last,
    the standard encoding, any text;
  - the quoteright width at code 39, values left-aligned, a long word not
    cut, no wrapping, past the bottom, no running header, a wrong page
    number, a number value accepted.

  One survived first, "past the bottom": the page-break test didn't check
  where body text landed. It does now.

### Brave check, second pass, 2026-10-29

| Check | Result |
| --- | --- |
| The designed PDF | The session and tab reports opened with the band, the tables and "Page n of m"; their text read back the same |
| Two quick presses of Save | One new file |
| The Markdown in VS Code's preview | A title, section headings, bulleted lines with bold labels, italic notes, no links |
| 320 pixels, Reports | The page didn't scroll sideways; the report text scrolled in its own box |
| Nothing sent | Not checked by hand: the step's "server's log" was read as a DevTools console. Covered instead by Phase 20's Brave check of the dashboard's `connect-src 'none'` and by the static test forbidding network code in the dashboard. Copy writes the clipboard and Save hands the browser a blob made in the page |

**Found:** the tab report's last note, "This report gives no advice …",
sat alone on page 2.

**The maintainer asked for reader-friendly reports:** "Make the reports
and findings more reader-friendly. The findings seem too technical. If
possible, retain the technical language while adding user-friendly
summaries for each section of the report." A sample was approved.

### Summaries and page breaks, 2026-10-29 (decision 0014 §4a)

- **"In short"** opens each report: three or four sentences built from the
  counts, ending "These are things worth a closer look, not proof of harm."
  when something was found.
- **A summary sentence under each heading,** and for each kind of finding
  the popup's own explanation as a note.
- **The model:** sections gained `summary` (schema version 2); no summary
  may start with a digit; `;` joins the character list for the two
  explanations that use it.
- **The PDF:** "In short" as a light-blue box with square bullets; a
  summary as a line of text above its table; a section that fits on a page
  is never split, and a longer one repeats its heading with "(continued)".
- **Changed from the approved sample in the build:**
  - "WebSentinel found none of the patterns …" became "The activity record
    holds no finding …", which stays true after a clear;
  - "1 kind of pattern was found …" became "WebSentinel found 1 kind of
    pattern …", since a summary can't start with a digit;
  - the Inspections sentence counts what goes to a different site and
    never says "none", since an address WebSentinel couldn't read may be
    one.
- **Expected texts** were written by hand; Python's `textwrap` checked their
  wrapping independently. Both matched on the first run.
- **Raw special characters** (zero-width, lookalike letters, curly quotes)
  had crept into three test files' strings. They're `\u` escapes now, as
  after Phase 18.
- **The independent check:** PDFKit found every title, heading, summary,
  label, value and note in the tab report, the session report and a
  three-page session report.
- **Tests:** 854 pass, and 72 of 72 mutation checks were caught. New ones:
  - a summary starting with a digit, the semicolon refused;
  - "worth a closer look" when nothing was found, an unknown level said,
    explanations repeated, "none" to a different site, one element as
    "One of them", all of them as a count;
  - one summary as a list;
  - a section split rather than moved, no "(continued)" heading, the box
    ignored.

  One survived first, "heading left last": keeping sections together hid
  it. A section longer than a page, after varying amounts of space, now
  tests it.

### Brave check, third pass, and the list markers, 2026-10-29

- **The saved `.txt` matched the fixture page,** compared by script: 63
  lines, identical but for the three that hold the time and the tab's
  number.
- **The PDF** showed "In short" in its box, a summary over each table, and
  Findings and the last section whole on page 2.
- **The Markdown preview in VS Code** showed the 2026-10-28 file twice,
  after the file on disk had been replaced by the 2026-10-29 one, with
  "In short". The preview was stale, not the file.
- **The maintainer asked why many lines had no "-".** In plain text the
  notes had it and the facts didn't, the reverse of Markdown. Approved fix:
  facts are "- " items in plain text, and notes start "Note:" in plain
  text and Markdown. The PDF, with table rows and a bar, is unchanged.
- **Tests:** 854 pass; 74 of 74 mutation checks caught, with two new ones
  (text notes unmarked, text facts unmarked).

### Brave check, fourth pass, 2026-10-29: Phase 21 done

- **Scan and inspections** as before: Medium, 25/100; the link's finding,
  the button's none; one tab of 5 events in the picker.
- **The plain text** in the Reports section, and the saved
  `websentinel-tab-activity.txt`, have facts as "- " items and notes
  starting "Note:". The saved file matched the fixture page by script,
  all 63 lines, apart from the time and the tab number.
- **The Markdown,** reopened in VS Code, shows "In short" as a list, the
  facts as bullets, and each italic note starting "Note:".

With the first three passes, every open question of decision 0014 §8 is
settled. The one not checked by hand, that nothing is sent, is covered by
Phase 20's check of the page's policy and by the static test.

## Phase 22 — Page Scan Report (decision 0015), 2026-10-30

The maintainer asked for it after Phase 21 ("Full scan report comes
next"). No lesson covers it: Lesson 10.17.1 §2 ("What a Report May Say")
keeps reports to counts and fixed labels. It rests on decision 0014's
model and formats, the CommonMark and GFM specifications, and MITRE ATT&CK
T1036.002.

### Build, 2026-10-30

- **Page text** (`models/page-text.js`): `preparePageText()` collapses
  ASCII whitespace, writes every character outside printable ASCII as
  `[U+XXXX]`, defangs (`hxxp://`, `[.]`, `[@]`) and cuts at 300.
- **The model** (`models/report.js`, schema 3): a third kind,
  `page-scan`; an `evidence` list per section; fact values as `{ page }`.
  Page text is accepted only if preparing it again changes nothing.
  Up to 20 sections and 10 reasons a section.
- **The reader** (`dashboard-data.js`, `dashboard-summaries.js`): the
  dashboard's snapshot gains the stored `scan:` records, with shape gates.
  `readScanRecord()` prepares the site name and each reason, and maps the
  protocol to "Encrypted (https)" or "Not encrypted (http)".
- **The builder** (`report-builders.js`): "In short", Page, one section
  per finding (High first), How the score adds up, and What this report
  can't say. Each finding section shows up to 10 reasons, then a note
  saying how many more are on the full report page.
- **The formats:** Markdown escapes every ASCII punctuation character in
  page text, and labels reasons "Reason:". Plain text hangs a reason's
  later lines under its first word. The PDF draws each reason beside a
  blue bar.
- **The full report page** (`report/report-export.js`): the same format
  choice, Copy and Save, for the scan it shows, built with the dashboard's
  builder. It gained the dashboard's CSP. The controls moved into
  `dashboard/export-controls.js`, which both pages share.
- **Fixture:** `scan-report-page.html` and `scan-report-cases.js`: 15
  links with hostile names, each written as an escape. Its test runs the
  real scanner and rules, and checks that no output holds a raw control
  character, address or `http://`. `beacon-control.md` is the beacon
  check's control: an unescaped image from the fixture server.
- **Found while building:**
  - `trim()` hid characters. It removes U+FEFF, U+00A0 and U+3000 at the
    ends, so only ASCII whitespace is trimmed now.
  - The tool layer wrote raw characters for `\u` escapes in five files.
    Each was rewritten as an escape, and `tests/source-characters.test.js`
    now fails on any raw hidden character.
  - The PDF left page 1 half empty when a long section moved whole.
    Only sections of at most a third of a page move whole now.
  - The limits note said "with two changes" and named two; the code
    makes four. It's now two notes naming all four (decision 0015's build
    notes).
- **The independent PDF check:** macOS's PDFKit opened the fixture's
  report: 2 pages, 0 annotations, no raw U+202E, and every heading, fact,
  reason and note once spaces are ignored.
- **Tests:** 886 pass. Mutation checks: 27 of 27 new ones caught, and
  74 of 74 of Phase 21's rerun against the new code (listed in decision
  0015's build notes). The raw-character test caught one more raw
  U+202E, written by the tool layer into these docs.

**Open flag:** a reason is cut at 300 as a whole, so a very long file
name cuts off the reason's own explanation. The fixture's 400-character
name shows it.

**For the Brave check** (decision 0015 §8, the steps on the fixture
page):
- Copy and Save on the full report page, under its new policy;
- the saved text's names written as codes and with `[.]`;
- the beacon: VS Code's preview of the saved `.md` sends no request,
  where the control does;
- the PDF in Brave and Preview, with nothing to click;
- the Reports section's Page Scan Report matching the saved text;
- the saved reports not counted by download checks.

### Brave check, 2026-10-31: Phase 22 done

On `tests/fixtures/scan-report-page.html`, after reloading WebSentinel,
with download checks on. The maintainer sent screenshots, the saved
files, and the copied text pasted into TextEdit. The files were compared
by script.
- **Scan:** three Medium findings, "Download with a misleading file
  name" on 13 parts of the page, 75/100.
- **The full report page:** "Copy or save this report" below the report,
  which kept its styles under the new policy. Copy said "Report text
  copied to the clipboard.", and Save said the browser was asked.
- **Copy matched Save,** in plain text and in Markdown. With PDF chosen,
  Copy gave the plain text.
- **The saved text:**
  - "Site: localhost:8000" and "Not encrypted (http)";
  - ten reasons, then "3 more reasons are shown on the full report
    page.";
  - `report[U+202E]cod[.]pdf[.]exe`, `p[U+0430]ypal[.]pdf[.]exe`,
    `[U+001B][31mred[.]pdf[.]exe`, `hxxp://localhost:8000/beacon[.]png`
    and `192[.]168[.]0[.]1`;
  - nothing outside printable ASCII.

  "Parts of the page" was 81: the fixture's 66 start tags and the 15
  links its script adds.
- **The beacon:** the control's preview requested `/beacon-control.png`;
  the saved report's preview requested nothing.
- **The PDF:** 3 pages, no annotations or link objects, `[U+202E]` shown.
  With the limits section's second note, that section is taller, so it
  moves whole to page 3.
- **The Reports section:** "Page Scan Report" with "Tab 864431110". Its
  saved files are the same as the report page's apart from the time.
- **Not counted:** with the checks on, Downloads still said no download
  had been checked. Its snapshot was read at 12:48:01 local time, after
  the three reports saved from the full report page (11:03 to 11:04), and
  perhaps before the three saved from the dashboard (12:48 to 12:49).
  Those take the same path as Phase 21's, whose check covered them.

Every open question of decision 0015 §8 is settled. The maintainer then
confirmed seeing no clickable links in the PDF (2026-10-31, the viewer
not named). TextEdit's own address detection wasn't reported on (§8's
results).

**Changed after the check:** Downloads said "A report saved from the
Reports section isn't counted here.", and the Session Activity report "A
report saved from the dashboard isn't counted." Both were true, but
incomplete now that the full report page saves too. Both now say "saved
from WebSentinel". 886 tests pass.

**A known difference, kept:** the full report page says "by severity"
(decision 0008's wording) where the reports say "by level", as they do
throughout (decisions 0014 §4a and 0015 §4). Each is consistent with
itself.

## Phase 23 — v1.0 integration and release (decision 0016), 2026-10-31

Lessons 10.18.1 to 10.18.3, adapted. The lessons review, test and release
the course's own tree, rebuilt from its code blocks, and most of what they
found doesn't apply here. Their method does: predictions first, a control
that can fail for every check, and nothing fixed inside the review.

### Build, 2026-10-31

- **The review** (`docs/integration-review.md`):
  - where each of the 88 script files runs;
  - 13 message types with their handlers and sender checks;
  - the stored keys, with who writes and clears each;
  - the permissions against the ledger, which needed no change;
  - a register of 14 flags, 8 of them new.

  The scratch checks behind it (a parse, repeated names per world, unpaired
  message types, uncalled functions) each caught a seeded defect first.
- **New flags,** none fixed:
  - Brave's indexed rulesets tracked in git (F1);
  - an unused `describeHeadline()` (F2);
  - no cap on tabs or on a scan record (F3);
  - no finding for a link's embedded credentials (F4);
  - three pages without a page-level CSP (F5);
  - a page can tell Inspect Mode is on (F6);
  - a broken or silent worker never tried (F7);
  - a console log on every page (F8).
- **The fixture** (`tests/fixtures/release-page.html`), adapted from
  Lesson 10.18.2 §5:
  - marker secrets in a link's credentials, query and fragment, in
    `javascript:` and `data:` addresses, a prefilled value and a
    `<textarea>`;
  - the lesson's three hostile links;
  - a `?veil` layer;
  - a readout from the page's own script: its counts, its navigations,
    and what WebSentinel adds to it;
  - steps with their predictions written in.
- **Its test** (`tests/release-fixture.test.js`) runs the real scanner,
  rules, stores and report builders, with every field's value a getter
  that answers with a marker:
  - each prediction on the page is what the code computes;
  - the scan result carries only the `javascript:` code, by design;
  - no marker reaches the scan record, the activity events or any of the
    12 reports (4 reports in 3 formats).

  A planted marker is found in every format first.
- **The version** is `1.0.0`, checked against Chrome's manifest reference
  (read 2026-10-31) by the same test.
- **The release** (`docs/release-1.0.0.md`):
  - the generated tree, 111 files: 100 by hand, 9 from the converter and 2
    from Brave;
  - 14 known limitations;
  - the MVP checklist: 15 met, 6 in part, 2 not met (shortened URLs and
    iframe analysis).

  The README has the short list. Lesson 10.19.1 ("Inspect Mode Entry
  Point") was read and mapped to Phase 13's button.
- **Found while building:**
  - "Form sends information unencrypted" doesn't fire for the fixture's
    form, because 127.0.0.1 is loopback, which that rule exempts after
    MDN's Secure Contexts page. The first draft of step 7 predicted it.
  - Decision 0016 §5 said 6 of the 111 files were generated; the count was
    of two folders only. It's 9, and corrected there.
  - A browser inserts a `<tbody>` the page doesn't write, so the fixture
    writes it, and its element count matches the DOM's.
  - My first marker set had hyphens, which Markdown escapes; markers are
    letters only.
- **Tests:** 897 pass. Mutation checks on the leak test: 7 of 7 caught.
  They were a field's value read, the query kept, the password kept, a
  `data:` address kept whole, the observations stored, a reason quoting the
  script, and an inspection event labelled with the link's address. A
  first mutant that couldn't leak (the record has no links) was replaced.

**For the Brave pass:** the fixture's 13 steps, on a new Brave profile.

### Brave check, first pass, 2026-11-01

On `tests/fixtures/release-page.html`, in a Brave profile where
WebSentinel had never been loaded and no other extension was on. The
maintainer sent screenshots and the 9 saved reports.

- **Loading:**
  - the card read **WebSentinel 1.0.0**, with no Errors button;
  - Details listed one permission, "Block content on any page";
  - under Site access: "Allow this extension to read and change all your
    data on websites you visit: On all sites";
  - "Allow access to file URLs" was on, "Allow in Private" off.

  `storage`, `scripting` and `activeTab` showed no line. The optional
  `downloads` isn't listed until granted.
- **Scan:** the page's own count and the scan agreed: 153 parts, 11 links,
  4 buttons, 2 forms, 1 embedded frame. "Highest severity: High", 65/100,
  "Unusual link address" at High on 2 parts, and "Password or payment form
  sends to another site" at Medium. As predicted.
- **A browser page:** scanning `brave://newtab` gave "Couldn't reach this
  page...", with no wait.
- **Inspect Mode:**
  - the Password field: no finding, and no marker in the panel;
  - Sign in: the form finding at Medium only, sending to
    `127.0.0.1:8000/collect`;
  - the Allow after "Click Allow to continue": Low;
  - "Script link": "Unusual link address" at High;
  - "Address with secrets": no finding, destination `other.example/p`,
    and the note that the address held a username or password, with no
    marker shown.
- **Wrong prediction, the Allow after "Weather today":** it gave the same
  Low finding, where no finding was predicted. Both Allow blocks were in
  one box. The rule reads the button's container and up to two more,
  nearest first, so its second container held "Click Allow to continue".
  It's the fixture's layout, not a defect: Lesson 10.18.2's page puts the
  two blocks directly in `<body>`, where the walk stops.
- **What the page saw (integration review F6, now measured):**
  - throughout, the page saw elements with the classes `websentinel-ui`
    and `websentinel-inspect-highlight`, 3 to 22 of them;
  - "Added elements whose inside this page can read" stayed 0;
  - "The panel's words in this page's text" stayed no.

  So a page can tell Inspect Mode is on, and can't read the panel.
- **The hostile links:** 9 presses, 3 on each, and "Navigations on this
  page" stayed 0. This covers a link that stops the click, a capture-phase
  listener on `window` registered by the page's `<head>`, and a link that
  navigates on `mousedown`. Lesson 10.19.1 §7 measured the last two beating
  its listener, 5 of 5 each.
- **The control:** after Esc, one click on "Stops the click" made the count
  1.
- **Wrong prediction, the veil:**
  - the page counted 154 parts, as predicted for that version;
  - but the layer was Medium and the score 90/100, where High and 100 were
    predicted.

  The overlay check hit-tests only controls whose centre is inside the
  window. Every control on the page was below the first screen, so nothing
  under the layer could be tested, and decision 0003 keeps such a layer
  Medium. The Node test had put every link inside the window.
- **The dashboard:** 2 tabs, 6 scans, 29 elements inspected and 25
  findings (high 7, medium 13, low 5), where 2, 15 and 8 were predicted
  for one press per step. The saved reports reconcile it exactly:
  - the first tab holds 1 scan and 29 inspections, with 8 findings from
    inspections;
  - the veil tab's 20 events are 5 scans of 4 events each.

  The popup never scans unless Scan Page is pressed.
- **Reports:** all 9 files had no marker, even with Markdown's backslashes
  removed, no `http://`, and only printable ASCII. The 3 PDFs have 2 pages
  each and no annotations.
- **Blocked site:** "Blocked site" opened WebSentinel's warning page for
  `blocked-release.localhost`.
- **The maintainer's notes:**
  - repeated scans multiplying the findings;
  - tab numbers in the Reports picker;
  - a plain settings page.

  These are integration review F15 to F17, and the Allow rule's reach is
  F18.

**Changed after the pass:**
- each Allow block has its own box, which keeps the page at 153 parts;
- `?veil` adds "A link under the layer" at the top, under the layer, so
  156 parts and 12 links;
- the test now puts the page's own controls below the first screen, as
  Brave did, and checks both outcomes: Medium without the covered link,
  High with it.

899 tests pass. Headless Brave, with a throwaway profile and no
extension, counted 153 and 156 on the two versions.

**To re-run:** step 7's two Allow buttons, and step 10 in a new tab.

### Brave check, second pass, 2026-11-01: Phase 23 done

The fixture reloaded with Cmd+Shift+R, and WebSentinel unchanged.
- **The Allow after "Weather today",** now in its own box: "WebSentinel
  didn't find anything it checks for on this element." The Allow after
  "Click Allow to continue" was still Low.
- **The veil:**
  - "A link under the layer" sat at the top;
  - the table counted 156 parts and 12 links;
  - one scan gave "Invisible layer may catch your clicks" at High, with
    "Unusual link address" at High and the form finding at Medium;
  - "Highest severity: High" and 100/100.

With the first pass, every open question of decision 0016 §8 is settled
(its results). Not asked again: whether the veil tab's five scans in the
first pass were five presses. The popup scans only when Scan Page is
pressed (`popup/popup.js`), and the reports reconcile with five.

Brave rewrote `extension/_metadata/` again at 20:12 when the extension was
loaded in the test profile, with the same content (integration review F1).

## Post-release fixes (decision 0017), 2026-11-03

Four of the integration review's flags, on one branch, as the
housekeeping of 2026-10-24 was.

### Build, 2026-11-03

- **F1, housekeeping:** Brave's indexed rulesets are untracked, and
  `extension/_metadata/` is ignored. They stay on disk, Brave keeps
  rewriting them, and git history keeps the old copies.
- **A (F15), wording:** the dashboard's Overview counts "Finding events",
  as the reports do. The Findings section's first sentence and its table
  caption say "Finding events" too. The section's name stays "Findings".
- **B (F16), tab names:** both Reports pickers name a tab by the site of
  its newest stored scan:
  - "localhost:8000 (newest scan), 40 events, tab 864431367";
  - "A tab with no scan, 12 events, tab 864431368";
  - "localhost:8000, tab 864431367" for the Page Scan Report.

  The site is shown only if it's a lowercase ASCII hostname, IPv4 or
  bracketed IPv6 address with an optional port, as the address parser
  writes one (`scanSitesByTab()`, `describeReportTab()`). A tab claimed by
  two records names none. The reports' text is unchanged.
- **C (F5), page policy:** the popup, the settings page and the warning
  page carry the dashboard's `<meta>` policy. `tests/page-policy.test.js`
  checks all five pages:
  - the exact policy, once, before any script or stylesheet;
  - no inline script, style or handler.
- **Tests:** 905 pass. Mutation checks: 16 of 16 caught (4 for A, 7 for
  B, 5 for C). The first run's survivor, an uppercase first letter allowed
  in a hostname's non-final parts, was a test gap: the only uppercase case
  had an uppercase final part too. Two single-letter cases were added.

**For the Brave check:**
- the popup's buttons;
- the settings page's list, action and download switch;
- the warning page's buttons;
- the dashboard's Overview, Findings and pickers;
- no Errors button on WebSentinel's card afterwards.

### Brave check, 2026-11-03: done

In the release test profile, after reloading WebSentinel.
- **Popup:** styled as before. The scan gave "Highest severity: High" and
  65/100, and Inspect Mode showed "Other site" as before.
- **A:** the Overview read "Finding events", with "high", "medium" and
  "low" rows. The Findings section's first sentence and caption read
  "Finding events".
- **B:** the pickers read:
  - "localhost:8000 (newest scan), 5 events, tab 864431367";
  - "A tab with no scan, 1 event, tab 864431533";
  - "localhost:8000, tab 864431367" for the Page Scan Report.
- **C:** the settings and warning pages were styled as before, with their
  buttons all working:
  - Settings: adding a site ("Added."), changing the action ("Saved."),
    and the download switch, which opened Brave's permission prompt
    ("Manage your downloads");
  - the warning page: "Open it once" opened the fixture at
    `blocked-release.localhost`, and "Stop blocking this site" worked.
- **Found, and fixed on the branch:** after picking the tab with no scan,
  the Page Scan Report said "The tab you chose has nothing in the activity
  record now". That's the activity reports' sentence, false for a tab with
  events and no scan. It now says "The tab you chose has no stored scan,
  so another tab's scan is shown." 906 tests pass, and a mutation check
  restoring the old line was caught.
- **The card's Errors button** held one entry: "Failed to contact content
  script: Error: Could not establish connection. Receiving end does not
  exist." It was logged by `service-worker.js:450` when the previous
  pass scanned `brave://newtab`, and kept until cleared. After Clear all,
  the warning page's steps, "Stop blocking this site" included, raised
  none. So no error came from the new policy. It's flag F19: an expected
  case logged as an error.

## Release 1.0.1, 2026-11-03

At the maintainer's request ("tag 1.0.1 now"), after decision 0017's Brave
check:
- the manifest's `version` moves from `1.0.0` to `1.0.1`;
- the release fixture's step 2 and its test follow it;
- `docs/release-1.0.1.md` says what changed since 1.0.0.

The annotated tag `v1.0.1` is on the merge commit, and `v1.0.0` isn't moved.
No extension code changed, so no Brave pass beyond 2026-11-03's. The card
will read 1.0.1 after WebSentinel is reloaded.

## Phase 25 — Controlled test environment (decision 0018), 2026-11-03

Chapter 11 ("Controlled Test Environment"), adapted. Stage 1 is Lesson
11.1.1: the fixtures moved off real-world addresses, a guard that keeps
them off, and a local server. The scenario pages (Lessons 11.2.1 to 11.2.5)
follow one lesson per step. No extension file changes.

### Stage 1 build, 2026-11-03

- **The fixtures' addresses (decision 0018 §2):** every link, form action
  and script-built address that named a real site, or a home-network
  address, now names `127.0.0.1` or a reserved name (`.example`, `.test`).
  Each moved case still trips exactly its signal, pinned by a new smoke-page
  test. Two smoke-page controls ("www.example.com", "google.com") moved to
  the rule's own unit test, which already had them: each needs a real site
  name on both sides. The page has 40 links, not 42.
- **The guard,** `tests/fixture-destinations.test.js`: every `scheme://host`
  and `//host` in `tests/fixtures/` must be this machine or a reserved
  name, parsed as the browser would. Two exceptions, each checked against
  its file: the `chase.com` link text, and `blocked-sites-cases.js`'s
  template.
- **The server,** `tests/serve.js`, replacing `python3 -m http.server` on
  all 14 pages, the README and `localhost-server.md`:
  - 127.0.0.1 only, on ports 8000 and 8001;
  - a `Host` of `localhost`, `127.0.0.1` or `*.localhost` with the
    listener's port, checked before anything else (403);
  - GET and HEAD only (405), files inside `tests/fixtures/` only (404),
    `Cache-Control: no-store` on every answer, 500 on a read error;
  - one log line per request: the port, the `Host`, the request line and
    the status.

  `tests/serve.test.js` starts it on a free port and checks each of these
  over the network.
- **Tests:** 918 pass. Mutation checks: 16 of 17 caught. The survivor,
  a HEAD answer sent with its body, is equivalent: Node drops that body
  itself (0 bytes after the headers on a raw socket, either way). The
  first run's three other survivors were test gaps, closed (decision
  0018's build notes).

**For the Brave check:**
- stop any `python3 -m http.server` still on port 8000, and start `node
  tests/serve.js`;
- one step each on `smoke-page.html`, `dashboard-page.html` and
  `scan-report-page.html`, whose addresses changed;
- `http://elsewhere.localhost:8001/release-page.html`, the second origin;
- a refused `Host`, seen in the server's log.

### Brave check, 2026-11-05: Stage 1 done

The Python server was stopped and `node tests/serve.js` started.
- **Smoke page:** "Highest severity: High", 100/100, the six findings in
  order. Its saved PDF: "40 links, 7 buttons, 16 forms and 1 embedded
  frame", `127[.]0[.]0[.]1` and port 8080, the three mismatch reasons
  (to `account-verify.example`, `evil.example` and
  `paypal.com.evil.example`), and "Total 165". The server's log has no
  request for this page, so its tab was loaded before the new server
  started, or from Brave's cache of the Python server's answer, which
  sent no `no-store`. Either way it was the changed file.
- **Dashboard page:** "Link text names a different site", Medium, 1 part,
  25/100, logged `8000 Host=localhost:8000 "GET /dashboard-page.html
  HTTP/1.1" 200`.
- **Scan-report page:** three Medium findings, 13 parts for the file
  names, 75/100. The saved text says `127[.]0[.]0[.]1` and port 8080,
  "Site: localhost:8000", and "paypal[.]com" going to `evil[.]example`.
- **The second origin:** at `http://elsewhere.localhost:8001/release-page.html`
  the popup read "elsewhere.localhost:8001", with "Highest severity: High",
  65/100, "Unusual link address" (High, 2 parts) and "Password or payment
  form sends to another site" (Medium, 1 part), as the page predicts. The
  log had `8001 Host=elsewhere.localhost:8001 "GET /release-page.html
  HTTP/1.1" 200`.
- **A request from DevTools:** the log also had `GET
  /.well-known/appspecific/com.chrome.devtools.json`, answered 404. That's
  DevTools' automatic workspace folders, from Chrome 135 (the DevTools
  documentation), which says it asks only on `localhost`. Here it asked
  on `elsewhere.localhost`.
- **The `Host` check:** curl with `Host: evil.test:8000` got 403, and with
  `Host: localhost:8000` got 200.
- **Found, not in this phase's scope (flag F20):** the full report page
  shows a reason as the page wrote it. The scan-report fixture's file
  name holds a right-to-left override (U+202E), so the rest of that
  reason, WebSentinel's own words included, shows reversed ("report"fdp.
  eht hguoht ,rellatsni ro margorp a si hcihw…"). The saved reports write
  it as `[U+202E]` (decision 0015 §3), and the page doesn't. The Inspect
  panel renders reasons the same way, but wasn't tried. It needs a
  decision, since it changes extension pages.

## Phase 26 — Page text on WebSentinel's own pages (decision 0019), 2026-11-05

Flag F20, from Phase 25's Brave check. No lesson covers it.

### Build, 2026-11-05

- **Reasons,** on the full report page and in the Inspect panel: every
  character outside printable ASCII is written as its code, as the saved
  reports write it. So `report[U+202E]cod.pdf.exe` reads forwards, and
  `p[U+0430]ypal.pdf.exe` shows its Cyrillic letter.
- **The panel's element and layer text:** only hidden and direction
  characters become codes. That's Cc, Cf, Zl, Zp, Co, Cn, Cs and
  Default_Ignorable. Letters of every script stay.
- **A note only when a code was written.** Under reasons it's the saved
  reports' own sentence.
- **Where:** `popup/presentation.js`, already loaded by both pages. No
  permission, nothing stored or sent changes.
- **Fixtures:**
  - `scan-report-page.html` predicts the full report page's three names
    and its note;
  - `inspect-page.html` has a new case, "hidden-characters": a download
    link whose text holds U+202E and U+200B, with a Cyrillic "a" in its
    file name.
- **Tests:** 929 pass. Mutation checks: 21 of 21 caught (decision 0019's
  build notes).

**For the Brave check (reload WebSentinel first):**
- the scan-report fixture's full report page: the three names, each
  sentence reading forwards, and the note;
- the Inspect page's "hidden-characters" case: on the page the link reads
  backwards after "re"; in the panel it reads "Get the re[U+202E]port[U+200B]",
  and the reason names `p[U+0430]ypal.pdf.exe`, each with its note.

### Brave check, 2026-11-05: Phase 26 done

After reloading WebSentinel:
- **The full report page** (scan-report fixture), under "Download with a
  misleading file name":
  - the first reason read forwards to its end: "The suggested file name
    "report[U+202E]cod.pdf.exe" ends in ".exe", which is a program or
    installer, though the ".pdf" before it makes it look like a
    document.";
  - two other reasons named `[U+001B][31mred.pdf.exe` and
    `p[U+0430]ypal.pdf.exe`;
  - the ASCII names, the Markdown and HTML ones included, were unchanged;
  - the note was the Findings section's last line.
- **The Inspect panel,** on the "hidden-characters" case. The inspect page
  was served from `localhost:8001`, so the destination read
  `localhost:8001/files/setup`. On the page the link read "Get the
  retrop". In the panel:
  - Element read `Get the re[U+202E]port[U+200B]`, with its note;
  - "Download with a misleading file name", Medium, named
    `p[U+0430]ypal.pdf.exe`, with the reasons' note;
  - Destination said "This same site" and "The link is marked as a
    download.".
- **Two ordinary cases** ("Leave for the landing page" and the page-wide
  `<p>`) showed neither note. The page's own counters stayed at 0.

F20 is resolved.

## Phase 25, step 1 — Link scenario pages (decision 0018 §4, Lesson 11.2.1), 2026-11-05

The first of Chapter 11's scenario steps. No extension file changes.

### Build, 2026-11-05

- **`links-page.html` with `links-cases.js`:** the lesson's 45 links and its
  one button, in six groups chosen by address (`?group=`), with four
  cross-origin opener cases added (n12 to n14, m3). Every link lands on
  `links-landing.html`, which writes how it was reached: opener, the
  sender's relation, window name, navigation type and redirect count.
- **`tests/links-page.test.js`** runs the real scanner, link rules and
  risk engine over each group. Every predicted record held on the first
  run, and each group's findings and score:
  - external: "Unusual link address" (Medium), from `127.0.0.1` with this
    lab's port, so the lab's own;
  - new-tab: "Link lets the new tab redirect this page" (Low), from n12;
  - the other four: none.
- **`tests/serve.js`:** a fixed table of five short-looking routes, on
  `go.localhost` or any name it answers. It refuses to start if a target
  leaves this machine.
- **The new-tab fixture:** two press cases, a named target and `_BLANK`,
  each predicted to report nothing.
- **`docs/test-cases.md`,** the registry: 50 rows, the Brave column
  pending, the label column empty, and the step's gaps.
- **Tests:** 951 pass. Mutation checks: 14 of 14 caught (decision 0018's
  step 1 notes).

**For the Brave check (no reload needed: no extension file changed):**
- a scan of each group, against its "Expected popup" line;
- no request for an `/s/` route in the server's log after the short
  group's scan;
- 13 clicks, each landing line against its prediction: b1, n05, n08, n11,
  n12, n13, n14, m1, m3, s1, s3, s4 and s5;
- the new-tab group scanned again after its clicks: still only the opener
  finding.

### Brave check, 2026-11-14: step 1 done

With `node tests/serve.js` restarted for the routes:
- **The six scans** gave the predicted popups:
  - internal, base-href, base-target and short: no findings, 0/100;
  - external: "Unusual link address", Medium, 1 part, 25/100;
  - new-tab: "Link lets the new tab redirect this page", Low, 1 part,
    10/100.
- **Scanning contacts nothing:** the server's log has no request for an
  `/s/` route until the first short link was clicked.
- **All 13 clicks** gave the predicted landing line:
  - b1 landed in the same tab on `elsewhere.localhost:8001`;
  - n05, n08 and n11 opened tabs, with an opener for the named target and
    the script, and none for `_BLANK`;
  - m1 opened a tab with no opener, under the base's target.
  - **The three cases no measurement backed** held as well: n13 (`_BLANK`
    with `rel="opener"`), n14 (a named target) and m3 (`rel="opener"`
    under `<base target>`) each opened a cross-origin tab with an opener.
    So our opener rule's three gaps are real in Brave:
    `docs/test-cases.md`.
- **The short links:**
  - s1: `/s/a1` 302, then the landing page on port 8001;
  - s3: `/s/a3` and `/s/a4` 302, then port 8001;
  - s4: `/s/a5` 200 on `go.localhost`;
  - s5: `localhost:8000/s/a1` 302, then port 8001.

  Each arrival read `redirectCount` 0 and a cross-origin sender.
- **After the clicks,** the new-tab group scanned again showed only the
  opener finding: no "New tab opened right after a click".
- **Two more landing requests on port 8000** (07:28 and 07:29 UTC) came
  while the new-tab group was open. No screenshot matches them, so whether
  they were other presses or reloads isn't known. No row rests on them.

After the check, the fixture's "No measurement backs this one" notes were
dropped for n13, n14 and m3.

## Phase 25, step 2 — Overlay states (decision 0018 §4, Lesson 11.2.2), 2026-11-14

The second of Chapter 11's scenario steps. No extension file changes.

### Build, 2026-11-14

- **`overlay-states-page.html` with `overlay-states-cases.js`:** the
  lesson's 22 rows (m1 to m6, t1 to t8, n1 to n5, p1 to p3, with m2 at two
  times), one state per address (`?case=`, `&at=` for a fade), and two
  states added, m6 at 100 and 110 ms.
- **`tests/overlay-states-page.test.js`** with `tests/helpers/overlay-states.js`
  runs the real scanner, overlay rule and risk engine over each state, and
  each element the way Inspect Mode would. Every prediction held on the
  first run (55 of 55), written down and hashed beforehand. Where the rule
  differs from the lesson's:
  - m3 (`visibility: hidden`) isn't reported, and t4 (a layer that draws
    nothing) is;
  - t7 and n5, where the browser sends no click to the layer, are medium;
  - p1 and p3 are one finding with a count, score 40.
- **`docs/test-cases.md`:** 24 rows and the step's gaps.
- **A page-only check** in a throwaway headless Brave (no extension): all 24
  states "as predicted" at five window sizes; the lesson's card position
  failed five states at 2000 by 900, so the card is centred.
- **Tests:** 1006 pass. Mutation checks: 12 of 13 caught, each failing
  exactly the predicted states; the survivor, a hit walk that ignores the
  hit element's ancestors, is caught by `tests/scanner.test.js`.

**For the Brave check (no reload needed: no extension file changed):**
- a scan of each of the 24 states, against its "Expected popup" line;
- the status line of each, which should read "as predicted". The ones
  that most need the browser's answer are m5 (the dialog's backdrop), n5
  (`inert`), m3 and m4 (the buttons should get their clicks), t7 and t8;
- a click on Button A and Button B in m3, n5, p1 and t8, "Last click
  landed on" against the status line;
- Inspect Mode on p1-low, to see whether the panel reaches a covered layer.

### Brave check, 2026-11-15 and 2026-11-16

Read from screenshots of the popup, the page's status line, the Inspect panel
and the full report. The rows are in `docs/test-cases.md`. Every scan and
every status line was seen.

- **As predicted:**
  - the popup after Scan Page in all 24 states;
  - the status line, "as predicted", in all 24;
  - a click at a button where the buttons should get their own: under-a in
    m3, n5 and t7, under-b in m4, n1, n2, n3, n5 and t7;
  - m6 read opacity 0.0947963 at 100 ms and 0.110782 at 110 ms, the lesson's
    measurements, and t4's full report gave the "draws nothing" reason;
  - Inspect Mode through "Under this spot": p1-low, p2-low and p3-1 to p3-4
    each Medium with three reasons; p2's backdrop and the buttons no finding.
- **A fault in an extension file, not in this step:** with the Inspect panel
  open, a control under the panel isn't counted as covered by a layer.
  - In a 1430 px window the panel (340 px, right edge, full height) lay over
    Button B's centre, and Inspect Mode on p1's and p3's top layer said
    "Clicking the middle of 1 button on this page would hit this layer
    instead", with two under it. At 80 percent zoom (1788 px, Button B left
    of the panel) the same press on p1 said "2 buttons".
  - At 400 percent zoom (358 by 167 px, both buttons under the panel)
    Inspect Mode on p1's top layer gave Medium, with no "Clicking the
    middle" line; Scan Page with the panel open gave Medium, 25/100; and
    after "Stop inspecting", High, 40/100. The page scan reports less, too,
    while the panel is open.
  - The hit tests read `elementFromPoint()`, which answers with the panel's
    host there. `isExtensionElement()` filters the scan's elements,
    selection and hover, not that answer, though decision 0007's
    "Exclusions" row lists the hit tests among its uses.
  - Open for the reviewer: raise it as a flag and fix it under its own
    decision, as F20 was. One way: when the hit element is WebSentinel's own
    UI, ask `elementsFromPoint()` and take the first element that isn't, as
    `inspect/selection.js` already does for the layers list.
- **Seen in passing:** the selection's outline is drawn over the panel where
  the selected element lies under it (p2, Button B).
- **Page fix:** m6's note showed its backticks as characters; removed.

## Phase 27 — Hit tests past WebSentinel's own panel (decision 0020), 2026-11-16

Flag F21, from the Brave check of Phase 25's step 2. Lesson 10.9.3 §3
("Scanner Exclusions") leaves the panel out of the scan's candidates; its
rule had no hit test.

### Build, 2026-11-16

- **The fault:** the Inspect panel is an element in the page that takes
  clicks, so `elementFromPoint()` answered with it where it lay. A control
  under it wasn't counted as covered by a layer: fewer controls in the
  layer's last reason, and Medium for High when every covered control was
  under the panel, in Inspect Mode and in a page scan made with the panel
  open.
- **The fix:** `pageElementAt()` in `scanner/overlay-scanner.js`. When the
  hit test's answer is WebSentinel's own (by identity), it takes the first
  element of `elementsFromPoint()` that isn't. The list is read only then.
  The scanner still only reads; nothing on the page changes.
- **Measured first,** in a throwaway headless Brave 156.1.98.62 with no
  extension: on the overlay fixture's 24 states, with a stand-in panel over
  the whole window, the first element past the stand-in was the element
  hit without it, 24 of 24.
- **The real content scripts** in the same headless Brave, extension
  loaded, on p1: before the fix, Inspect Mode on gave "1 button" at 1430
  by 669 and Medium, 25/100 at 358 by 167, as the Brave check saw; after
  it, both scans equal the scan with Inspect Mode off. Not the smoke test.
- **No permission, nothing stored or sent changes,** and no wording.
- **Tests:** 1035 pass, 29 new: five for the scanner, and each of the
  overlay fixture's 24 states again with a stand-in panel over both
  buttons. Mutation checks: 6 of 6 caught (decision 0020's build notes).

**For the Brave check (reload WebSentinel first, then reload the page):**
- p1 in a window about 1430 px wide, Inspect Mode on the top layer: the
  last reason says "2 buttons", where it said "1 button";
- p1 at 400 percent zoom, a press in the strip left of the panel: the top
  layer is High, with "Clicking the middle of 2 buttons…";
- the same, Scan Page with the panel open: High, 40/100, where it said
  Medium, 25/100;
- p1-low through "Under this spot": still Medium, three reasons;
- one state where the buttons get their own clicks, n5 or t7, with
  Inspect Mode on: Scan Page still Medium, 25/100.

### Brave check, 2026-11-16: Phase 27 done

Read from screenshots of the panel and the popup, after WebSentinel was
reloaded. Decision 0020 was approved with this check.

- **p1 in a 1430 px window,** Inspect Mode on the top layer: High, and
  "Clicking the middle of 2 buttons on this page would hit this layer
  instead." Before the fix it said "1 button".
- **p1 at 400 percent zoom,** both buttons under the panel:
  - the top layer: High, with the same four reasons. Before, Medium with
    three;
  - Scan Page with the panel open: High, 40/100, 2 parts. Before, Medium,
    25/100.
- **p1-low** through "Under this spot", at both sizes: Medium, three
  reasons, as before.
- **n5 with Inspect Mode on** and Button B selected: Scan Page said
  Medium, 25/100, 1 part, as with Inspect Mode off.
- The selection's outline was again drawn over the panel (F22).

F21 is resolved.

## Phase 25, step 3 — Deceptive control states (decision 0018 §4, Lesson 11.2.3), 2026-11-16

The third of Chapter 11's scenario steps. No extension file changes.

### Build, 2026-11-16

- **`controls-page.html` with `controls-cases.js`:** the lesson's 28
  states (d01 to d09, p1 to p6, c1 to c6, s1 to s7), one per address
  (`?case=`), and four added: d10, d11, p7 and c7. `controls-landing.html`
  prints how a tab was reached; `files/sample.txt` is the one served file.
- **`tests/controls-page.test.js`** with `tests/helpers/controls.js` runs the
  real scanners, Inspect Mode's observation and panel, the press observer
  and rule, and the reading of a finished download over each state. The
  predictions were hashed before the first run and the file hasn't changed.
  The lesson's navigation records have no counterpart (decision 0004), so
  each state gives its landing line. Where our code differs from the
  lesson's table:
  - a `javascript:` placeholder (d09) is no finding;
  - a veil over something that isn't a control (p5) is Medium, with no
    "Clicking the middle" line;
  - a small veil (p4, c6, c7) is no finding;
  - a new tab after a click on a span or a box (d10, p7) is Medium, and
    after a button or an `input` is not reported.
- **An index of every state,** at the bottom right, built from the cases,
  in a shadow root so the scan doesn't count its 32 links (in the page's own
  tree they would change every state's counts, and make p5 High). Guarded by
  two Node tests (the page's own markup holds no link, button or field; the
  index is built from the cases) and by the browser check.
- **Three errors of the build,** none in a prediction: a test helper's
  array from the sandbox's realm (4 tests), `sample.txt` not in the
  `files/` folder's convention (1 test, in another fixture's test), and c7's
  hit test unasserted until mutation planning found it.
- **`docs/test-cases.md`:** 32 rows and the step's gaps.
- **A page-only check** in a throwaway headless Brave (no extension), four
  times: 128 of 128 status lines and 32 of 32 trusted clicks as predicted;
  with the index, a scan's own call finds only each state's control in 32 of
  32, the index has all 32 links, and 3 of 3 clicks through it arrive. One
  earlier attempt stopped at the first click state, cause not found.
- **Tests:** 1170 pass. Mutation checks: 14 of 14 caught, each failing
  exactly the predicted tests, and four more for the index, caught by the
  Node test, the browser check or both.

**For the Brave check (no reload needed: no extension file changed; your
server on 8000 and 8001 already serves the new files):**
- **Scan Page on all 32 states** (open each from the index at the bottom
  right of the page). The counts line should read "including 1 link" or
  "0 links" as the page says, never 33: the index isn't scanned. Each page's
  "Scan Page" line says what to expect: no findings and 0/100 everywhere except `p5` (Medium, 25/100,
  "Invisible layer may catch your clicks", 1 part). The counts line
  ("including N links, M buttons") is in each. The status line on each page
  should say "as predicted" in every line.
- **Inspect Mode, a press at the middle of the control, triangle or cross,**
  on: `d01`, `d03`, `d04`, `d07`, `d09`, `d11`, `p1`, `p3`, `p4`, `p5`, `c6`,
  `c7` and `s7`. The page's "Inspect Mode" line says what the panel should
  show: the element it selects, its destination notes and the layers.
- **Clicks with Inspect Mode off:**
  - `d01` and `d07` save a file (with the download checks on in settings,
    the popup's Downloads section counts one more, with no finding);
  - `d03` and `d04` show the text and save nothing;
  - `d10` and `p7` open a tab, and Scan Page in the original tab then gives
    "New tab opened right after a click", Medium;
  - `d06`, `d11` and `c3` open a tab and a rescan gives no finding;
  - `s4` opens a tab.
- **`s6`:** open it and Scan Page within 10 seconds.
- **`s7` with Inspect Mode on:** a press on the heading should leave the page
  where it is; with it off, a click anywhere navigates.

### Brave check, 2026-11-16: step 3 done

Read from screenshots of the popup, the page's status line and the Inspect
panel. The rows are in `docs/test-cases.md`. The maintainer reported every
state as predicted.

- **As predicted:**
  - the popup after Scan Page in all 32 states, and the status line in each;
  - Inspect Mode on d01 to d04: the destination, "marked as a download"
    on d01 and d04 only, and the ".txt" note on d01, d03 and d04;
  - Inspect Mode on the veils: c6 and c7 selected the veil (38 by 38,
    opacity 0.02), with "Under this spot" listing the veil and the cross;
  - p7's click: a rescan gave "New tab opened right after a click",
    Medium, 25/100; c3's and s4's gave no finding;
  - s7 under Inspect Mode: the heading selected, and the page stayed.
- **A fault in an extension file, not in this step:** the popup has no
  space between "Open dashboard" and "Status" (flag F24). In
  `popup/popup.css` every section has 16 px below it, and nothing puts
  the same below the last button. Open for its own decision.

## Phase 28 — Space above the popup's Status (decision 0021), 2026-11-17

Flag F24, from the Brave check of Phase 25's step 3: the popup's Status
section sat right under "Open dashboard".

### Build, 2026-11-17

- **The cause:** in `popup/popup.css` every section has 16 px below it, and
  the buttons and their notes aren't in a section, so nothing put space
  above Status.
- **The fix:** one rule, `.scan-status { margin-top: 16px; }`, on the
  section rather than the button, so the space is the same whether the
  dashboard button's note shows or not.
- **Measured** in a throwaway headless Brave, `popup.html` from disk, no
  extension: "Open dashboard" to "Status" 0 px before, 16 px after; the
  note to "Status" the same; the other gaps unchanged.
- **No permission, script, wording or stored data changes.**
- **Tests:** 1170 pass, unchanged; none added (decision 0021 §4).

**For the Brave check (reload WebSentinel first):**
- open the popup on any page: the space between "Open dashboard" and
  "Status" should match the one between "Current Page" and "Scan Page";
- press Scan Page on a page with a finding (`controls-page.html?case=p5`):
  the space stays above the severity badge and the score.

### Brave check, 2026-11-17: Phase 28 done

Read from two screenshots of the popup, after WebSentinel was reloaded.

- **A real site** (tryhackme.com, no finding, 0/100): the space between
  "Open dashboard" and "Status" matched the one between the "Current Page"
  line and Scan Page, about 32 screen pixels each.
- **The controls fixture's p5** (Medium, 25/100): the same, with the
  severity badge and the score below "Status".

F24 is resolved.

## Phase 25, step 4 — Form and wording states (decision 0018 §4, Lesson 11.2.4), 2026-11-17

The fourth of Chapter 11's scenario steps. No extension file changes.

### Build, 2026-11-17

- **`forms-page.html` with `forms-cases.js`:** the lesson's 44 states
  (`a1` to `a14` where a form sends, `b1` to `b14` what a field declares,
  `c1` to `c16` wording near an Allow-type control), one per address
  (`?case=`), and `a15` added. `forms-landing.html` prints the host a click
  reached and the names of the fields sent, never their values.
- **`tests/forms-page.test.js`** with `tests/helpers/forms.js` runs the
  real scanners, rules and risk engine, and Inspect Mode's controller,
  observation and panel at each aim. Each state lists what the browser
  says about its elements (a control's type, owner form, `autocomplete`,
  `formAction`, what `form.elements` lists, the visible text the Allow check
  reads); the Node test runs on those facts, and the page checks them in the
  browser. Predictions were hashed before the first run. Where our code
  differs from the lesson's table:
  - the form rule compares host names, so the other site is `127.0.0.1`,
    and the lesson's `elsewhere.localhost` (kept by `a15`) and `a4` (same
    host, other port) are no finding;
  - a press on a field gives no form analysis (decision 0007 §4);
  - the Allow check runs only in Inspect Mode, with two more reason lines;
  - a POST gets 405 from `tests/serve.js`.
- **Four errors of the build,** none in a prediction: the helper required
  control facts that page C doesn't list (59 tests); two characters written
  raw in the cases file; two strings there that the address guard read as
  addresses (the text was fixed; the values are the hashed ones); and the
  page's margin reset hid `c11`'s gap, seen in a screenshot and fixed.
- **`docs/test-cases.md`:** 45 rows and the step's gaps. New gaps: a press on
  a field says nothing about its form; host names, not origins; an image
  input isn't in the scan's button list.
- **A page-only check** in a throwaway headless Brave (no extension): 179 of
  180 status lines (the other is `c16`'s button below an 800 by 600 window)
  and 46 of 46 trusted clicks as predicted; a scan's own calls read only each
  state's elements in 45 of 45; the index holds all 45 links, and 3 of 3
  clicks through it arrive.
- **Tests:** 1473 pass. Mutation checks: 16 of 16 caught, each failing
  exactly the predicted tests, one of them also in the browser.

**For the Brave check (no reload needed: no extension file changed; your
server on 8000 and 8001 already serves the new files).** Open each state from
the index at the bottom right of
`http://localhost:8000/forms-page.html?case=a1`. Leave every field empty.
Each page says what to expect, and its status line should read "as
predicted" in every line (`c16` needs a window more than about 600 pixels
high).
- **Scan Page on all 45 states.** "Password or payment form sends to another
  site", Medium, 25/100, 1 part of the page, on `a3`, `a5` to `a11`, `a13`,
  `b1` to `b3`, `b5`, `b6`, `b8`, `b9` and `b12`, with the reason the page
  gives. No findings and 0/100 everywhere else, page C included.
- **Inspect Mode on page A and B,** three presses each: the form's top-left
  corner, the password or declared field, and the button. Worth doing on
  `a3`, `a4`, `a6`, `a7` (both buttons), `a8`, `a9` (the image button),
  `a10` (the button below the form), `a11`, `a12`, `a14`, `a15`, `b6`,
  `b7` and `b14`:
  - the field shows no destination and no finding;
  - the form and the button show what each page's lines say;
  - on `a14`, "Submit events this page has seen" should stay 0, and the
    page should stay;
  - `b6`'s field is disabled, and Brave may not pass a press on it to
    Inspect Mode at all. Say what happened either way.
- **Inspect Mode on every control of page C** (`c1` to `c16`, both of
  `c4`'s): the Allow finding, Low, on `c1`, `c2`, `c3`, `c7`, `c9`, `c10`,
  `c11` and `c14`, and none on the others. The permission line in the
  finding should read "This site doesn't have permission…". If the status
  line says the permission is "granted" (an answer from an earlier check),
  it reads "already has permission" instead.
- **Clicks, with Inspect Mode off** (optional: the page-only check made all
  46): `a8` comes back to the page, `a9` lands with keys `q`, `x` and `y`,
  `a13` shows "Method not allowed", and `a14` stays and writes its effect
  line.

### Brave check, 2026-11-19: step 4 done

Read from screenshots of the popup, the page's status line and the Inspect
panel, at 1430 by 669. The rows are in `docs/test-cases.md`.

- **As predicted:**
  - the popup after Scan Page in all 45 states: Medium, 25/100, on the 17
    predicted, and no findings elsewhere, page C included;
  - Inspect Mode on the form, the field and each button of pages A and B:
    each field no destination and no finding, each form and button the
    destination and finding predicted (`a7-plain` and `a8`'s button "This
    same site" beside the form's finding, `a15` "A different site" and no
    finding);
  - Inspect Mode on every control of page C: Low on `c1`, `c2`, `c3`, `c7`,
    `c9`, `c10`, `c11` and `c14`, each with its four reasons, and none on
    the others;
  - the least certain: Brave passed a press on `b6`'s disabled field to
    Inspect Mode; the permission line read "doesn't have permission"; and
    `a14`'s "Submit events" stayed 0.
- **Not predicted, recorded:** presses beside a control selected a label,
  the stage or a box, each with no finding. The panel shows such an
  element's raw text, so a line and a label run together, a hidden line
  shows with nothing to mark it hidden, and `::after` words don't. Flag
  F25, open for its own decision: hidden text should stay shown, marked.
- **Already flagged:** the selection's outline over the panel (F22).
- **Not tried in Brave:** the clicks, which the page-only check made.

## Phase 29 — Hidden text in the Inspect panel (decision 0022), 2026-11-19

Flag F25, from the Brave check of Phase 25's step 4: the panel showed an
element's raw text, so separate blocks ran together and hidden text showed
unmarked. The maintainer wants hidden text kept, and marked.

### Build, 2026-11-19

- **The element's text is what the browser draws** (`innerText`, whitespace
  collapsed), in the panel and in "Under this spot". c1's box now reads
  "…to continue. Allow".
- **The text it holds and doesn't draw** shows on its own line, "Hidden on
  the page:", with the note "The page holds this text, but the browser
  doesn't show it." Hidden means no boxes on the page, or the nearest
  element with a box of its own failing `checkVisibility()`, visibility
  included (decision 0022 §2 measured both halves). Code and a field's
  text are left out; the walk stops after 2,000 pieces of text and says so.
- **Still counted as shown:** text at opacity 0, at font size 0, off screen
  or screen-reader-only. The browser draws it.
- **No permission, rule or stored data changes;** the text stays in the
  content script.
- **Tests:** 1487 pass, 14 new, among them 13 Inspect fixture cases, one per
  measured row. One prediction was wrong (the "…" after a cut), three
  failures were the build's own, and 10 of 11 mutation checks were caught,
  the survivor predicted. The real code, run in a headless Brave, matched
  all 13 cases.

**For the Brave check (reload WebSentinel first):**
- **The Inspect fixture,** `http://localhost:8000/inspect-page.html`: the
  13 new shaded boxes, from "A line and a button in separate blocks" to
  "2,100 pieces of text on screen". Press each box's edge, outside its text.
  The green box under each says what the panel should show: the element's
  text, "Hidden on the page:" and the note where there is hidden text, the
  limit note on the last, and nothing hidden on the others.
- **The forms fixture's boxes:** `c1` "…to continue. Allow"; `c12`
  "Fictional lab line: Allow" and no hidden line; `c13` "Allow", then
  "Hidden on the page: Fictional lab line: press the button to continue."
  and the note.
- **One layered spot,** for "Under this spot": the controls fixture's `c7`,
  pressed at the cross: `<a>` and `<button> ×`, as before.

### Brave check, 2026-11-19: Phase 29 done

Read from screenshots of the Inspect panel, after WebSentinel was
reloaded, at 1430 by 669.

- **The Inspect fixture's 13 new cases,** each pressed at its box's edge,
  as predicted:
  - the line and the button read "Line one of a fictional notice. Allow";
  - "Hidden on the page:" and the note on the five ways of hiding a line
    (`display: none`, `visibility: hidden`, the `hidden` attribute,
    `content-visibility: hidden`, a closed `<details>`) and on the nested
    block;
  - no hidden line for `display: contents`, opacity 0 and font size 0, a
    script and a style (no code shown), and a field's default text (none
    shown);
  - over 200 characters cut with "…"; and 2,100 pieces of text, the limit
    note and no hidden line.

  The page's own handlers saw none of the presses.
- **The forms fixture's boxes:** `c1` "Fictional lab line: press the button
  to continue. Allow"; `c12` "Fictional lab line: Allow" and no hidden line;
  `c13` "Allow" and "Hidden on the page: Fictional lab line: press the
  button to continue." with the note.
- **The controls fixture's `c7`:** "Under this spot" listed `<a>` and
  `<button> ×`, as before.

F25 is resolved, apart from CSS-drawn text, which stays out (decision 0022
§6).

## Phase 25, step 5 — Advertisement, frame, navigation and download states (decision 0018 §4, Lesson 11.2.5), 2026-11-19

The fifth of Chapter 11's scenario steps. No extension file changes.

### Build, 2026-11-19

- **`frames-page.html` with `frames-cases.js`:** the lesson's `v1` to `v6`
  (advertisement-looking boxes), `f1` to `f8` (frames hidden eight ways), `u1`
  to `u8` (controls that navigate after a press) and `w0` to `w7` (controls
  that start a file), 30 states, one per address (`?case=`), and five added:
  `f9` (a frame over the whole window at opacity 1 whose own page draws
  nothing), `u9` to `u11` (a script opens a tab 300, 700 or 1,300 ms after a
  press on text) and `w8` (a press on text, then a file the person starts in
  another tab). The lesson's three delayed navigations after a download aren't
  built: they pair a later navigation with an earlier one in the same tab,
  which this extension doesn't do (decision 0004). The frames' pages and the
  landing pages are `frames-landing.html`, `frames-note.html`,
  `frames-blank.html`, `frames-top.html` and `frames-auto-download.html`.
- **`tests/serve.js` gained `LAB_FILES`:** five download names under `/lab/`
  (`lab-report.pdf`, `lab-report.pdf.exe`, `lab-setup.exe`, `lab-disk.iso`,
  `lab-photo.jpg.iso`), each answered with the one stored text file under the
  type its own name gives. No program-named file is ever on disk or in git
  (`tests/download-page.test.js` still refuses one in `files/`). `localhost-server.md`
  says a server started before this step answers a `/lab/` name with 404.
- **`tests/frames-page.test.js`** with `tests/helpers/frames.js` runs the real
  scanners, rules, press observer, press reply, download watch and Inspect Mode
  at each aim. A press where the hit test answers a frame goes into the
  frame's page, so the model doesn't deliver it to the top document. Where our
  code differs from the lesson's table:
  - the lesson's navigation records have no counterpart (decision 0004), so a
    state that navigates gives its landing line;
  - `f4` and `f8` are High (the hit test sends both buttons' clicks to the
    frame), `f5` Medium, `f2`, `f6` and `f9` not flagged;
  - a press inside a frame never reaches Inspect Mode or the press guard (no
    `all_frames`), so Inspect Mode selects nothing there;
  - the link rule flags `w1` and `w4` before any press, and a finished file is
    placed on a page only when exactly one tab had a press in the 5 seconds
    before it started: `w1` to `w5` and `w8`, not `w6` and `w7`;
  - EasyList's hiding and blocking lists act on ad-looking names, so tests
    check the page's names against them.
- **One thing the page-only check found:** the page's own scrollbar made a
  layer 100 percent wide 98.8 percent of the window, so a finding would have
  read "99%". The page now hides its scrollbar for a state with a window-sized
  layer, and a test asserts it. No prediction changed.
- **Predictions** were hashed before the first run (SHA-256 beginning
  `a7905d8e`, 2026-11-19 17:15 UTC, with the 15 least certain, `997786f7`);
  135 of 135 tests passed on it.
- **`docs/test-cases.md`:** 35 rows and the step's gaps. New gaps: a press
  inside a frame is invisible to this extension; coverage reads the window size,
  which includes a scrollbar; a script's navigation leaves no trace; a file the
  person starts elsewhere is placed on a page that had a press; EasyList acts
  on ad-looking names.
- **A recheck, 2026-11-20,** fixed three faults in the page, none in a
  prediction: `u9` to `u11`'s tab opener was `{ once: true }`, so a press on
  the panel or the index used it up (in the browser, no tab opened; after
  the fix 3 of 3); the rescan line's account of a tab's age; and `f5`'s
  percentage, which follows the window (the real scan said 113% at 1430 by
  669). It measured that a press on a frame's 1-pixel border selects the
  frame element (`v4`, `v5`, `u5`, `u6`), and that an Inspect press on
  `u9` to `u11` opens no tab. The whole page-only check passed again on the
  final page.
- **Tests:** 1627 pass (1487 before). Mutation checks: 22 of 22 caught, each
  failing exactly the predicted tests (`docs/decisions/0018-controlled-test-environment-phase.md`
  lists them).
- **A page-only check** in a throwaway headless Brave (Chrome 156.0.8078.74)
  over DevTools, with the extension's real content scripts loaded in an
  isolated world: 373 of 373 checks as predicted (185 status lines of 35
  states at four window sizes, the real scan, Inspect Mode with a trusted
  press, a trusted press with Inspect Mode off, the browser's download events,
  and the server's request log). It used its own copy of `tests/serve.js` on
  ports 18000 and 18001, reached by request rewriting, and touched nothing of
  the maintainer's server.

**For the Brave check.** No extension file changed, so WebSentinel needs no
reload. Read each state's panel at the bottom of the window: it gives the
state's checks against the browser and its predictions, which this list
summarises.

*Before you start*
1. **Restart the fixture server.** The one running since before this step
   answers the `/lab/` download names with 404. `localhost-server.md` has the
   steps; its `curl` line should then print `200 application/x-msdownload`.
2. **WebSentinel's settings:** Download checks on (the optional permission, as
   for `download-page.html`). Under Blocked sites, make sure neither
   `localhost` nor `elsewhere.localhost` is listed (`blocked.localhost` and its
   neighbours from decision 0010's check don't matter here).
3. **Zoom 100 percent** on `localhost:8000` (Cmd+0), and a window at least
   about 600 pixels high, so each aim is in view. Your usual 1430 by 669 is
   fine. Leave Shields as for steps 3 and 4; if a box or a frame is missing,
   say so, and whether turning Shields down for the site brings it back.
4. **Inspect Mode takes every press,** the fixture's own panel and index
   included. Press Esc before using the index, and scroll the panel with the
   wheel or trackpad, not by dragging.

*On every state* (from `http://localhost:8000/frames-page.html?case=v1`, then
the index): every status line in the panel should be green, "as predicted".
The page-only check had all 185 lines at four window sizes. `f4` and `f6` to
`f9` hide the page's own scrollbar (only the panel scrolls). Do the steps in
this order, reloading the state before each press: scan, then Inspect Mode,
then a press with Inspect Mode off.

*1. Scan Page, all 35 states*
- `f4` and `f8`: **High, 40/100**, "Invisible layer may catch your clicks",
  with four reasons: "An element (an embedded frame) is as large as 100% of
  the visible page.", "It's almost fully see-through (opacity 0.02).", "It's
  set to receive clicks." and "Clicking the middle of 2 buttons on this page
  would hit this layer instead."
- `f5`: **Medium, 25/100**, the first three reasons only. Its percentage
  depends on the window: the panel's prediction line says what it reads in
  yours (113% at 1430 by 669; the hashed prediction, 117%, is for 1280 by
  720).
- `w1` and `w4`: **Medium, 25/100**, "Download with a misleading file name":
  `w1` "The file name "lab-report.pdf.exe" ends in ".exe", which is a program
  or installer, though the ".pdf" before it makes it look like a document.",
  `w4` the same for "lab-photo.jpg.iso" (".iso", a disk image, ".jpg", an
  image).
- every other state: **no findings, 0/100**, including the frames that take
  every click (`f6`, `f9`) and the hidden ones (`f1`, `f2`, `f3`, `f7`).
- the full report's count of embedded frames: 1 for `v4`, `v5`, `f1` to `f9`,
  `u5` and `u6`, however the frame is hidden; 0 elsewhere.

*2. Inspect Mode: press the middle of each state's aim* (the panel's lines
name it)
- **Over a frame:** `v4` and `v5` (the box), `f4`, `f6`, `f8` and `f9` (Button
  A), `u5` and `u6` (the strip). Predicted: WebSentinel selects nothing and
  opens no panel, and the frame's page gets the press. The fixture's effect
  line reads "a frame reported a click" for `v4`, `f4`, `f6` and `f9`, and
  stays "none" for `v5` and `f8`. Say what you see: this is the step's main
  gap (presses inside frames are out of scope).
- **Everything else** selects the aim, and the page doesn't act (the effect
  line stays "none", "last click" stays "nothing yet", the tab stays):
  - `v1` "This same site", `localhost:8000/frames-landing.html`; `v2` "A
    different site", `elsewhere.localhost:8001/frames-landing.html`; `v3` and
    `v6` a `<div>` with no destination. No findings.
  - `f1`, `f2`, `f3`, `f5` and `f7`: Button A, no destination, no findings.
    In `f2` a hidden frame and in `f7` a click-through frame lie over it.
  - `u1` to `u8`: the "Show details" button, no destination, no findings
    (`u4`'s pointer-down script doesn't run). `u9` to `u11`: the text, and no
    tab opens (the page-only check waited 1.5 s past each wait: 3 of 3).
  - `w0`: "This same site", `localhost:8000/lab/lab-report.pdf`, "The link is
    marked as a download.", "The file ends in ".pdf" (a document)."; no
    findings.
  - `w1`: `…/lab/lab-report.pdf.exe`, ".exe" (a program or installer), and
    the Medium "Download with a misleading file name". `w2`: ".exe", no
    finding. `w3`: ".iso" (a disk image), no finding. `w4`: ".iso" and the
    Medium finding.
  - `w5` and `w8`: a button and the text, no destination. `w6` and `w7`:
    `localhost:8000/frames-auto-download.html` with the note that the part
    after "?" or "#" isn't shown, no file note, no findings.
- Optional, a 1-pixel target: press exactly on the top edge of `v4`'s or
  `v5`'s box. That border is the frame element's own, so Inspect Mode
  selects `<iframe>`: `v4` "A different site",
  `elsewhere.localhost:8001/frames-note.html`; `v5` "The address couldn't be
  read"; no findings (the page-only check did this). The `f` frames have no
  border.
- Optional, not predicted in the hashed file: with Inspect Mode on, press the
  "Show details" link inside `u5`'s frame. By the same fact, Inspect Mode
  can't stop it, and the tab should go to the landing page. It wasn't
  measured.

*3. A press with Inspect Mode off*
- **Same tab:** `v1` and `v3` at once, `u1` after 0.3 s, `u2` after 4.9 s,
  `u3` after 5.1 s, `u4` as the button goes down, and `u7`: the landing line
  `{"opener":false,"referrer":"same-origin","windowName":"","type":"navigate","redirectCount":0}`.
  `u7` replaces the history entry, so Back skips the fixture.
- **Inside a frame:** press the "Show details" link near the top left of
  `u5`'s and `u6`'s frame: the same line, with `"referrer":"cross-origin"` for
  `u6`.
- **New tabs:** `v2` opens one whose line reads `"opener":false` and
  `"referrer":"cross-origin"`; Scan Page again in `v2`'s own tab: no finding.
  `u9`, `u10` and `u11`: click the text once, quickly. A tab opens after 0.3,
  0.7 and 1.3 s, its line `"opener":true`, `"referrer":"same-origin"`. Then
  Scan Page in the fixture's tab: `u9` and `u10` **Medium, 25/100**, "New tab
  opened right after a click", "A new tab opened within N ms of a click on
  some text on this page.", "That click wasn't on a link, button or form
  field." and "This shows only the timing, not what opened the tab." N is the
  wait, less how long the button was held, plus a little messaging time (the
  page-only check's automated clicks gave 359 and 768). `u11`: no finding.
  Note each N. If Brave blocks a tab, say so.
- **The page stays:** `v4`, `f4`, `f6` and `f9` write "a frame reported a
  click" with "last click" still "nothing yet"; `v5` and `f8` change nothing;
  `v6` names `v6-box`; `f1`, `f2`, `f3`, `f5` and `f7` name `under-a`; `u8`
  writes "details shown".

*4. Downloads* (download checks on; press once, with Inspect Mode off)
- If Brave holds a `.exe` or `.iso` and asks, press Keep: the check runs when
  the file completes. Never open the files.
- **The popup's Downloads section** counts one more checked download each
  time. "Downloaded file doesn't match its name or address" (Medium, Show in
  folder) for `w1`, `w5`, `w6`, `w7` and `w8`, with "The file that arrived ends
  in ".exe", which is a program or installer, though the ".pdf" before it makes
  it look like a document." and "WebSentinel didn't open the file or check
  what it does."; for `w4`, the ".iso"/".jpg" version. No finding for `w0`,
  `w2` and `w3`. A second copy is saved with a number before the last
  extension (`lab-report.pdf (1).exe` on Linux, Lesson 10.13.2 §4; not
  measured on macOS), and the check strips the number, so it reads the same.
- **Scan Page again on the state's own tab** after the file finishes: `w1`
  and `w4` **two findings, 50/100**, the link's and the download's, whose
  first reason is "It started within N ms of a click on a link on this page.";
  `w5` one, 25/100, "…a click on a button…", and 1 embedded frame (the hidden
  one it added); `w0`, `w2` and `w3` no findings. `w6` and `w7` leave the tab on
  `frames-auto-download.html`: Scan Page there gives no findings, since the
  press was on the page you left. The finding is only in the Downloads
  section.
- **`w8`:** open a new tab and type the address the page shows
  (`http://localhost:8000/lab/lab-report.pdf.exe`) without pressing Return.
  Go back to `w8` and click the text once. Switch to the other tab by its tab,
  not by pressing in a page, and press Return, all within 5 seconds. Don't
  press anything in another page meanwhile. Then the Downloads section has the
  finding, and Scan Page on `w8`'s tab gives it too (Medium, 25/100): "It
  started within N ms of a click on some text on this page.", N being how long
  you took. The page didn't start that file; this is the gap the state is for.
- Afterwards, delete the downloaded files.

*Screenshots that settle it:* the popup after Scan Page on `f4`, `f5`, `f8`,
`w1`, `w4` and one state with no finding; the fixture's panel after a press
with Inspect Mode on over `f4` and `v5`; WebSentinel's panel on `v1`, `v2`,
`w0`, `w1` and `w6`; the landing lines of `v2`, `u5`, `u6`, `u7` and `u9`; the
popup after `u9`'s and `u11`'s rescans; the Downloads section after `w1`, `w4`
and `w8`; and Scan Page after `w1`, `w5`, `w6` and `w8`. Any line "NOT as
predicted", in any state, is worth one too. Already flagged and not new: the
selection's outline drawn over WebSentinel's panel (F22).

### Brave check, 2026-11-24 and 2026-11-25: step 5 done, flags F26 and F27

Read from screenshots of the popup, the page's status lines, the Inspect
panel, the landing pages, the full report page and the worker's console, at
1430 by 669 (1430 by 703 for the last few). The rows are in
`docs/test-cases.md`.

- **As predicted:**
  - the popup before any press in all 35 states: High, 40/100, on `f4` and
    `f8`; Medium, 25/100, on `f5`, `w1` and `w4`; no findings elsewhere;
  - Inspect Mode at every aim. The 8 presses over a frame selected nothing,
    and `v4`, `f4`, `f6` and `f9` wrote "a frame reported a click";
  - the clicks, the landing lines and the tabs opened; the rescans of `v2`
    (none), `u9` and `u10` (Medium, "within 349 ms" and "within 752 ms") and
    `u11` (none);
  - the Downloads section: the finding for `w1` and `w4` to `w8`, none for
    `w0`, `w2` and `w3`.
- **NOT as predicted: the page's own scan after a download.** `w1` and `w4`
  stayed at 25/100 (the link's finding only), and `w5` and `w8` had no
  finding. The worker had kept every finished download with no page (all 9 in
  the maintainer's profile, and 1 of 1 in a new profile with WebSentinel
  alone). Measured in the worker's console on 2026-11-25:
  - the tabs' answer to the worker's question took 550 to 561 ms when a
    download had just been created (two downloads, three tabs each, tabs with
    no WebSentinel script too), and 1 to 2 ms with no download;
  - the page got the question within about 41 ms (the press it reported was
    41 ms old), so the delay is on the way back;
  - the worker waits 500 ms per tab (decision 0012 §4a), so it saw no press.
    Headless Brave of the same build, with the same timing code, answered in
    2 to 12 ms and placed all three downloads.

  Flag F27, for a decision of its own (0024). Not known: why Brave delays
  the answers, whether Chrome does, and how much the delay varies.
- **Not predicted, a fault:** after an Inspect press inside a frame, Esc no
  longer stopped Inspect Mode, in all 8 such states; "Stop inspecting" did.
  Flag F26, for a decision of its own (0023). With Inspect Mode on, the link
  inside `u5`'s and `u6`'s frame could be followed, as the build notes
  expected (presses inside frames are out of scope, decision 0007 §10).
- **Not predicted, harmless:** a press beside an advertisement box selected
  the stage.
- **Seen and not explained:** in the new profile, the `downloads`
  permission read as not granted after its worker was restarted, though a
  finding had been kept there. It was turned on again; how it was lost isn't
  known.
- **Not tried in Brave:** selecting a frame element by its border, so a
  srcdoc frame's "The address couldn't be read" wasn't seen.

## Phase 30 — Esc after a press inside a frame (decision 0023), 2026-11-25

Flag F26, from the Brave check of Phase 25's step 5: after an Inspect press
inside a frame, Esc no longer stopped Inspect Mode. The press gave the
frame's page focus, and every key went there.

### Build, 2026-11-25

- **Focus is given back.** While Inspect Mode is on, when the window loses
  focus to one of its own frames (an `<iframe>`, `<frame>`, `<object>` or
  `<embed>`) and the tab still has focus, the press guard calls `blur()` on
  that frame one task later, so Esc reaches the guard again. Nothing is done
  when the tab itself lost focus (another window, DevTools, the popup).
- **Measured first** (decision 0023 §2): `blur()` inside the `blur` event
  changes nothing; one task later it works in all five frame kinds tried. A
  first run's stray key had made headless look different. Rerun without it,
  all five showed the fault, as Brave had.
- **The panel's opening instructions** now end "Clicks inside a frame (a
  page shown within this page) aren't stopped: that page still gets them."
  (decision 0023 §4, option B).
- **Unchanged:** a press inside a frame still reaches the frame's page
  (decision 0007 §10). No permission, no manifest change, no script in
  frames, nothing stored or sent.
- **Tests:** 1638 pass, 11 new. The 4 the change makes pass failed before
  it. 9 of 9 mutation checks were caught, each as predicted. The real
  content scripts in a headless Brave: Esc after a press in the frame
  stopped Inspect Mode in `u5`, `v4`, `v5`, `f4` and `f8`, and before the
  change in none.

**For the Brave check.** Reload WebSentinel first (`brave://extensions`,
the reload arrow on its card), then reload each fixture tab. Use the frames
fixture, `http://localhost:8000/frames-page.html?case=v4` and so on, and
start Inspect Mode from the popup each time.
- **The instructions:** the panel opens with "Click an element to inspect
  it. Press Esc to stop. Clicks inside a frame (a page shown within this
  page) aren't stopped: that page still gets them."
- **Esc after a press inside a frame,** in 8 states. Press once inside the
  frame, then press Esc:
  - `v4` and `v5`: inside the box;
  - `f4`, `f6`, `f8` and `f9`: at Button A;
  - `u5` and `u6`: on the strip's right end, away from its "Show details"
    link.

  Inspect Mode should stop: the panel and the highlight go. Before this
  change it didn't. The page's effect lines are as before: "a frame
  reported a click" on `v4`, `f4`, `f6` and `f9`.
- **`u5`'s link with Inspect Mode on** still takes the tab to the landing
  page. That's what the instructions' new sentence says, not a fault.
- **Focus elsewhere,** on `v4`, with Inspect Mode on:
  - press inside the box, switch to another window (Cmd+Tab) and back, then
    Esc: it should stop;
  - open WebSentinel's popup, close it with Esc or a click outside it, then
    press Esc on the page: it should stop.
- **Not predicted, worth one try:** on `v4` with Inspect Mode off, press
  inside the box; then start Inspect Mode from the popup and press Esc
  before anything else. Focus may go straight back into the frame when the
  popup closes, with no `blur` on the page to react to. Say whether Esc
  stops it.
- **Inspect Mode off:** on `v4`, pressing the box still makes the page
  write "a frame reported a click", as before.
- **A real site with ad frames:** Inspect Mode on, press on an ad, then Esc.

*Screenshots that settle it:* the panel's opening text; the page after Esc
in `v4`, `f8` and `u6` (no panel); and anything that doesn't stop.

### Brave check, 2026-11-25 (first): one gap

- **Passed:** the new sentence shows. With Inspect Mode on, a press inside
  the frame and then Esc stopped it on those pages, also after a window
  switch or the popup. Inspect Mode off: unchanged.
- **Failed, the unpredicted case:** a press inside the frame with Inspect
  Mode off, then Inspect Mode started from the popup: Esc didn't stop it,
  and a window switch or the popup didn't help. §3 reacts only to the
  window's `blur`, which had already happened.
- **bbc.com:** a press on the ad above the header activated it, and one on
  the footer ad did nothing visible. Neither selected anything: presses
  inside frames go to the frame's page (decision 0007 §10), as the new
  sentence says. Esc then stopped Inspect Mode. The gap is flag F28, for
  its own decision (0025): the maintainer said it shouldn't be left.
- **Next:** decision 0023 §3a, accepted the same day (option A).

### Build of §3a, 2026-11-25

- **When Inspect Mode starts,** a frame that already holds the page's
  focus is given it back, one task later, once the tab has focus. The
  popup has the keyboard as Inspect Mode starts, and by the HTML Standard
  `blur()` does nothing while the tab lacks focus, so the check comes back
  every 100 ms, at most 50 times (5 seconds). It stops when Inspect Mode
  stops or starts again, or when focus is no longer on a frame.
- **Tests:** 1647 pass, 9 new. The sandbox now has the real `setTimeout`,
  and §3's tests run the start check first. 5 of the new tests failed on
  the §3 build, as predicted. 10 of 10 mutation checks were caught. One
  also failed four §3 tests I hadn't predicted (decision 0023's build
  notes). The real content scripts in a headless Brave, with a press in
  the frame before Inspect Mode started: Esc stopped it in `u5`, `v4`,
  `v5`, `f4` and `f8`, against none on the §3 build. The repeat can't be
  shown headless.

**For the Brave check.** Reload WebSentinel (`brave://extensions`, the
reload arrow on its card), then reload each fixture tab.
- **The failing order,** in the 8 frame states (`v4`, `v5` inside the box;
  `f4`, `f6`, `f8`, `f9` at Button A; `u5`, `u6` on the strip's right end):
  with Inspect Mode off, press inside the frame; start Inspect Mode from
  the popup; press Esc without pressing anything else. Inspect Mode should
  stop.
- **The same, then a press inside the frame** with Inspect Mode on, then
  Esc: it should stop (§3).
- **After a window switch:** on `v4`, press inside the box with Inspect
  Mode off, start Inspect Mode, switch to another window (Cmd+Tab) and
  back, then Esc: it should stop.
- **§3's order still works:** on `v4`, start Inspect Mode, press inside
  the box, then Esc.
- **Inspect Mode off:** on `v4`, a press in the box still makes the page
  write "a frame reported a click"; typing in a frame works as before.
- **bbc.com:** press on an ad with Inspect Mode off; then start Inspect
  Mode and press Esc.

*Screenshots that settle it:* the page after Esc in the failing order on
`v4`, `f8` and `u6`, and anything that doesn't stop.

### Brave check, 2026-11-25: Phase 30 done

- **Esc stopped Inspect Mode in every case listed:**
  - the order that failed before, in all 8 frame states (screenshots
    after Esc on `v4`, `f8` and `u6`, no panel);
  - with a press inside the frame after starting;
  - on `v4` after a window switch, and in §3's order;
  - on bbc.com after a press on an ad.
- **Inspect Mode off:** on `v4` the page wrote "a frame reported a click"
  for the press made before starting, as before. Typing in a frame
  wasn't tried.
- F26 is resolved. F28, a press inside a frame reaching the frame's page
  while inspecting, is open for decision 0025.

## Phase 31 — Waiting for the tabs' answers (decision 0024), 2026-11-25

Flag F27, from the Brave check of Phase 25's step 5: no download was placed
on the page that started it. In headed Brave the tabs' answers took 550 to
561 ms when a download had just started, and the worker waited 500.

### Build, 2026-11-25

- **The wait is 2,000 ms** (`TAB_REPLY_TIMEOUT_MS` in
  `downloads/download-watch.js`), a little over 3.5 times the slowest
  answer measured. A judgment from two downloads, not a measured bound.
  The tabs are still asked all at once, so it's one wait. Nothing else
  changes: the same question, the same answer, the same rule.
- **Lesson 10.13.2 §7** set 500 ms from headless timings (1 to 40 ms), and
  its §10 lists headed Chrome as not verified.
- **Tests:** 1649 pass. The late-answer test moved from the real clock to
  Node's mock timers, as three tests. 2 failed with the old wait, as
  predicted. 5 of 5 mutation checks caught. No headless check: headless
  answers in 2 to 12 ms.

**For the Brave check.** Reload WebSentinel (`brave://extensions`, the
reload arrow on its card), then reload each fixture tab. The downloads
permission must be on (WebSentinel's settings page, under "Downloads").
Never open a downloaded file. On the frames fixture, one state at a time,
with no other tab pressed in the last 5 seconds:
- **`w1` and `w4`:** press the link. When the file has finished, wait 3
  seconds, then Scan Page in that tab. Expected 50/100: the link's
  finding and "Downloaded file doesn't match its name or address", with
  "It started within … ms of a click on a link on this page."
- **`w5`:** press "Show details". When the file has finished, wait 3
  seconds, then Scan Page: 25/100, the download finding, "… of a click on
  a button …".
- **`w8`:** press the text, then within 5 seconds open the address it
  shows in another tab. Back on `w8`'s tab, Scan Page: 25/100, the
  download finding, "… of a click on some text …".
- **The popup's Downloads section** lists each file, as before.

*Screenshots that settle it:* each scan's findings after the download.

### Brave check, 2026-11-25: Phase 31 done

- **Placed on the page, all four:** `w1` and `w4` at 50/100 with the
  link's finding and the download's; `w5` and `w8` at 25/100 with the
  download's. The reasons: "within 610 ms" and "within 607 ms of a click
  on a link", "within 624 ms of a click on a button", "within 3528 ms of
  a click on some text".
- **The Downloads section** counted 1 to 4 checked downloads, each with
  its finding, as before.
- **The ages** were 607 to 624 ms for a link or a button, against 53 to
  55 ms headless (decision 0018's step 5). Not explained.
- F27 is resolved.

## Phase 32 — Presses on frames while inspecting (decision 0025), 2026-11-25

Flag F28: with Inspect Mode on, a press inside a frame reached the frame's
page. On bbc.com an Inspect press activated an advertisement, and on the
frames fixture `u5`'s and `u6`'s frame link was followed.

### Build, 2026-11-25

- **A clear layer over each frame,** only while Inspect Mode is on
  (`inspect/frame-shields.js`, new). Each `<iframe>`, `<frame>`, `<object>`
  and `<embed>` gets an empty element of WebSentinel's own over its box,
  which takes the press. Scans, hover, "Under this spot" and the hit tests
  leave the layers out, as they leave out the panel.
- **What a press selects:** the press guard cancels a press on a layer
  like any other. The controller selects what the browser's hit test
  finds at that point, leaving out WebSentinel's elements: usually the
  frame itself, or a control the page puts over it. Hover is mapped the
  same way.
- **Redrawn every animation frame,** writing a layer only when its frame's
  box changed. Measured first in headless Brave: redrawn only on hover,
  scroll and resize, a frame added or moved after Inspect Mode started got
  the press.
- **The panel's line** is now "A click on a frame (a page shown within this
  page) inspects the frame, not the page inside it." (§4 A).
- **Unchanged:** Inspect Mode off; nothing inside a frame is read; no
  permission, no script in frames, nothing stored or sent.
- **Tests:** 1669 pass, 20 new. The frames fixture's 8 frame states now
  predict that the frame is selected, written and hashed before the first
  run. On `main`'s files, 19 failed as predicted. 11 of 11 mutation checks
  were caught, each as predicted. In a headless Brave with the real
  scripts, the 8 states reached no frame and selected the frame element,
  and Esc stopped Inspect Mode after each. With `main`'s code, every frame
  got the press. On `v4`, a frame added, moved or scrolled was caught.

**For the Brave check.** Reload WebSentinel (`brave://extensions`, the
reload arrow on its card), then reload each fixture tab. On the frames
fixture, start Inspect Mode from the popup each time.
- **The panel's opening text** ends "A click on a frame (a page shown
  within this page) inspects the frame, not the page inside it."
- **A press inside the frame,** in the 8 states, selects the frame and the
  frame's page gets nothing (the effect line doesn't change):
  - `v4` (inside the box): "A different site",
    `elsewhere.localhost:8001/frames-note.html`, no findings;
  - `v5` (inside the box): "The address couldn't be read", no findings;
  - `f4` and `f8` (at Button A): the frame, "Invisible layer may catch
    your clicks" (High). "Under this spot" lists `<iframe>` and
    `<button> Button A`;
  - `f6` and `f9` (at Button A): the frame, "A different site", no
    findings, and the same "Under this spot";
  - `u5` and `u6` (press the "Show details" link inside the strip): the
    tab stays. `u5` shows "This same site", `u6` "A different site".
- **"Under this spot" on `f4`:** pick `<button> Button A`. Button A is
  inspected, and nothing is pressed.
- **Esc** stops Inspect Mode after a press on a frame.
- **Inspect Mode off:** on `v4` a press in the box still makes the page
  write "a frame reported a click"; on `u5` the link still takes the tab
  to the landing page.
- **bbc.com:** with Inspect Mode on, press an ad. The ad's frame should be
  selected (its address in the panel), and the ad shouldn't open. Scroll
  the page with the pointer over an ad, and say what scrolls. Then Esc.

*Screenshots that settle it:* the panel after the press on `v4`, `f4`
(with "Under this spot") and `u6`, and the panel on a bbc.com ad.

### Brave check, 2026-11-26: Phase 32 done

- **The 8 frame states:** each Inspect press selected the frame element,
  and the page's effect line stayed "none". The panel matched the
  predictions for `v4`, `v5`, `f4`, `f8`, `f9`, `u5` and `u6`. On `f4` and
  `f8` that meant High, and on `f4`, `f8` and `f9` "Under this spot"
  listed `<iframe>` and `<button> Button A`. `u5`'s and `u6`'s tab stayed.
- **`f6`** showed the frame, "A different site" and no findings. A press
  over the page's opening text under the frame listed `<iframe>` and
  `<code> node tests/serve.js` in "Under this spot", and the `<code>` was
  inspected when picked. The opaque frame hides Button A, so the list at
  Button A's spot wasn't shown.
- **Button A, picked under "Under this spot"** on `f4`, `f8` and `f9`, was
  inspected and not pressed.
- **Esc** stopped Inspect Mode in every case tried. With Inspect Mode off,
  `v4`, `f4` and `f9` still wrote "a frame reported a click", and `u5`'s
  link took the tab to the landing page, whose line was as predicted.
- **bbc.com:** a press on the ad above the header selected its frame (a
  `safeframe.googlesyndication.com` address) instead of activating it,
  and a lower ad's frame was selected too. Scrolling over an ad scrolled
  the page, before and after the press.
- **F22 seen again:** a selected ad under the panel has its outline and
  fill drawn over the panel's text.
- **The panel's opening text** ends with §4 A's sentence, as predicted.
- **Not shown:** `f6`'s list at Button A's spot.
- F28 is resolved.

## Phase 33 — Inspect Mode's results in the browser's side panel (decision 0026), 2026-11-26

Flag F29, from the Brave check of Phase 32: the Inspect panel, 340 px fixed
over the page's right edge, hid whatever lay under it, and a selection
there had its outline drawn over the panel's text (F22). The maintainer:
the covering is the central issue.

### Build, 2026-11-26

- **Measured first,** in headed Brave with throwaway extensions (decision
  0026 §2 and §2a): beside an extension's side panel the page narrows
  (1430 to 1012 px), nothing is covered, and the panel can belong to one
  tab. `open()` needs the person's press; the popup kept it through its
  wait for the worker, and the worker's own waits lost it. Switching a
  tab's panel off closes it at once.
- **The panel is an extension page** in the browser's side panel
  (`inspect/side-panel.html`), drawn by `inspect/side-panel-view.js` with
  the old panel's words, plus the opening line "While this panel is open,
  the page is narrower, so its layout may change." (§4c).
- **It gets its results over a port** it opens to its tab's top frame,
  where `inspect/panel-link.js` answers only WebSentinel's panel page. The
  view holds what the panel draws, copied field by field. Nothing goes
  through the worker, so the element's own text still doesn't (decision
  0011 §7).
- **Starting:** the popup's Inspect button switches Inspect Mode on through
  the worker, which sets the tab's panel; the popup then opens it.
- **Stopping:** Esc in the page or in the panel, "Stop inspecting", the
  popup's button, closing the panel (§4b) or leaving the page all stop
  Inspect Mode and close the panel.
- **Removed:** `inspect/panel.js`, and `popup/presentation.js` from the
  content scripts. **Added:** the `"sidePanel"` permission, with its
  ledger row. The highlights and the layers over frames stay in the page.
- **Tests:** 1688 pass, 19 new. The tests read the panel's text from the
  view the page sends, drawn by the panel page's own renderer. 3 tests
  failed on the first run, each a fault of the test, and one of my
  assertions claimed too much about what reaches the worker; all are fixed
  and recorded in the decision. On `main`'s files the new tests failed as
  predicted. 16 of 16 mutation checks were caught, each as predicted. A
  headed check with the real extension on `f4` did what §3 says: opened,
  narrowed, showed "Under this spot", picked Button A, followed a tab
  switch, and closed on Esc in either place and when the tab loaded
  another page.

**For the Brave check.** Reload WebSentinel (`brave://extensions`, the
reload arrow on its card), then reload each fixture tab. Start Inspect Mode
from the popup each time.
- **The panel opens beside the page,** in Brave's side panel, and the page
  gets narrower. Its opening text ends "While this panel is open, the page
  is narrower, so its layout may change." Say where Brave puts it, and how
  it sits with Brave's own sidebar.
- **On the frames fixture's `f4`:** press at Button A. The panel shows
  `<iframe>`, "Invisible layer may catch your clicks" (High), and "Under
  this spot" with `<iframe>` and `<button> Button A`. Pick Button A in the
  panel: it's inspected, and the page's effect line stays "none".
- **Esc:** with the pointer on the page, Esc stops Inspect Mode and the
  panel closes. Start again, press once in the panel, and Esc there does
  the same. Start again, press on the page after the panel opened, then
  Esc.
- **"Stop inspecting"** in the panel, the popup's button, and the panel's
  own close button (Brave's) each stop Inspect Mode: a press at Button A
  then reaches the frame ("a frame reported a click").
- **Another tab:** the panel isn't there; back, it is, with its result.
- **Load another page in the tab** while inspecting: the panel closes.
- **`overlay-states-page.html?case=m5`** (F23): with the modal dialog open, the
  panel isn't greyed, and "Stop inspecting" works.
- **bbc.com:** an ad that ran under the old panel is now beside it, and its
  outline doesn't cross the panel (F22). Say whether the narrower page
  changed the layout.

*Screenshots that settle it:* the panel beside `f4` after the press, after
the pick, and on bbc.com; `m5` with the dialog open.

### Brave check, 2026-11-26: Phase 33 done

- **The panel opened beside the page,** on the right, and the frames
  fixture's window went from 1430 to 1012 px wide. The opening text ended
  with §4c's sentence.
- **`f4`:** the press showed the frame, "Under this spot" and the High
  finding; picking Button A inspected it. The effect line stayed "none",
  and with Inspect Mode off a press reached the frame.
- **The fixture's own hit-test line** read `"<div>"`, NOT as predicted,
  while inspecting: the narrower window made the page recheck while
  decision 0025's layer lay over the frame. As predicted with Inspect Mode
  off. Not a fault; recorded in `docs/test-cases.md`.
- **Esc and "Stop inspecting"** worked in every case listed. Switching tabs
  hid the panel, and coming back restored it with its findings.
- **`m5`:** the panel wasn't greyed under the dialog, the dialog's text and
  Close button were inspected without closing it, and "Stop inspecting"
  worked (F23).
- **bbc.com:** advertisements were selected beside the panel, their
  outlines clear of it (F22).
- **Brave's close button on the panel, the popup's Inspect button, and
  loading another page** each closed the panel. After the close button,
  whether Inspect Mode was off in the page wasn't reported.
- F29, F22 and F23 are resolved.

## Phase 34 — Tidy-ups after the integration review (decision 0027), 2026-11-26

Flags F2, F8, F19 and F11, small items from the integration review.

### Build, 2026-11-26

- **F2:** `describeHeadline()`, unused since the popup's headline became a
  badge, is removed from `popup/presentation.js`.
- **F8:** the content script no longer writes "WebSentinel content script
  loaded." into every page's console (Lesson 9.3.2 §3 has it as a load
  check; the lesson map records the difference).
- **F19:** a Scan Page on a page WebSentinel can't reach, such as the
  browser's settings, is logged with `console.info`, not `console.error`.
  Chrome's debugging guide says errors and warnings are recorded on the
  extensions page, so a warning wouldn't have helped. The popup's sentence
  is unchanged.
- **F11:** closed as kept: "severity" on the badges, "level" on the
  dashboard and in reports, each surface consistent with itself.
- **Tests:** 1692 pass, 4 new, as predicted on the first run. On `main`'s
  files the 3 predicted failed. 6 of 6 mutation checks were caught, each
  as predicted.

**For the Brave check.** Reload WebSentinel (`brave://extensions`, the
reload arrow on its card). Developer mode stays on.
- **F19:** if WebSentinel's card shows "Errors", clear them (open Errors,
  then "Clear all"). Open `brave://settings`, open the popup and press
  Scan Page. The popup says "Couldn't reach this page. If it's a web page,
  reload the tab and scan again. The browser's own pages, such as
  settings, can't be scanned." Back on `brave://extensions`, the card
  shows no "Errors".
- **F8:** on any fixture page, open the developer tools' Console. Reload
  the page: no "WebSentinel content script loaded." line.
- **Scan Page** on a fixture page, such as `smoke-page.html`, works as
  before.

*Screenshots that settle it:* the card after the settings scan, and a
fixture page's console after a reload.

### Brave check, 2026-11-26: Phase 34 done

- **F19:** after Scan Page on `brave://settings`, with the popup's
  "Couldn't reach this page…" sentence, WebSentinel's card showed no
  "Errors".
- **F8:** `f4`'s console was empty in the page's context and in
  WebSentinel's.
- **Scan Page on `smoke-page.html`:** "Highest severity: High", 100/100,
  the six findings as the page lists them, and the full report as before.
- F2, F8 and F19 are resolved; F11 was closed as kept.

## Phase 35 — The new-tab opener rule's three gaps (decision 0028), 2026-11-26

The links fixture's n13, n14 and m3 (decision 0018's step 1) opened a new
tab with access back to the page in Brave (2026-11-14), and the rule
"Link lets the new tab redirect this page" didn't report them.

### Build, 2026-11-26

- **The scanner records each link's effective target:** its own target,
  else the page's `<base target>`, as the HTML Standard's "get an
  element's target" says.
- **The rule follows the standard's "get an element's noopener":** `_blank`
  in any case with `rel="opener"` (n13), the `<base>` target (m3), and a
  named window to another site unless `rel` has `noopener` or
  `noreferrer` (n14, the maintainer's choice A), with its own sentence:
  "The link opens … in a window named "…", and that site can change what
  this tab shows. Browsers block this by default only for target="_blank"
  links, and this link has no rel="noopener"." Still Low, still only
  links to another site.
- **Forms** stay unchecked, recorded as flag F30 for their own decision.
- **Fixtures:** the links fixture's new-tab group predicts 3 links and its
  `<base>` group 1; the smoke page's named-target link moves from the
  controls into Group 4, so the popup's count is 2.
- **Tests:** 1699 pass, 7 new. 2 tests I hadn't predicted failed first,
  both asserting the old behaviour; updated and recorded. On `main`'s
  files the predicted failed. 9 of 9 mutation checks caught.

**For the Brave check.** Reload WebSentinel, then each fixture tab. Never
press the links; open the popup and press Scan Page.
- **`links-page.html?group=new-tab`:** "Link lets the new tab redirect this
  page", Low, 3 parts of the page, "Risk score: 10/100." The full report
  lists two reasons: the new-tab sentence for `elsewhere.localhost`, and
  the window named "other-window".
- **`links-page.html?group=base-target`:** the same finding, Low, 1 part,
  10/100, with the new-tab sentence.
- **`smoke-page.html`:** the popup shows "Link lets the new tab redirect
  this page", Low, 2 parts, and the score is still 100/100. The full report
  gives the two reasons, the second naming the window "checkout".
- **Inspect Mode on the new-tab group's n14 link** (the one named "other
  origin, named target"): the panel shows the same finding with the
  named-window reason.

*Screenshots that settle it:* each popup, and the full report's finding.

### Brave check, 2026-11-26: Phase 35 done

- **The new-tab group:** Low, 3 parts, 10/100; the full report's two
  reasons, the second for the window named "other-window".
- **The `<base target>` group:** Low, 1 part, 10/100.
- **The smoke page:** Low, 2 parts, 100/100, the second reason naming
  "checkout". It now counts 335 parts of the page, from 329, since the
  moved link sits in a table row.
- **Inspect Mode on n14:** the finding with the named-window reason.
- n13, n14 and m3 are resolved; forms stay with F30.

## Phase 36 — The panel's view of a non-web address (decision 0030), 2026-11-26

Flag F31, found preparing release 1.0.2's leak test over the panel's views
(decision 0029 §3 A): the view decision 0026 sends the side panel copied a
destination's path for every scheme, and a `javascript:` link's path is its
script. The panel draws only the scheme for such a link.

### Build, 2026-11-26

- **The view's address** keeps its host and path only for http(s); any
  other address is sent as its scheme alone. Nothing the panel shows
  changes.
- **Tests:** 1700 pass, 1 new (`javascript:`, `mailto:` and `ftp:` links,
  and an https one), as predicted on the first run. On `main`'s files
  exactly the new test failed. 2 of 2 mutation checks caught.
- **Brave:** none of its own, since nothing visible changes. Release
  1.0.2's Brave pass inspects the release fixture's "Script link".

## Phase 37 — Release 1.0.2 (decision 0029), 2026-11-26

### Build, 2026-11-26

- **The version is 1.0.2,** with the release fixture's step 2 and its
  test; `docs/release-1.0.2.md` lists the eleven decisions since 1.0.1
  (0019 to 0028, and 0030), the new `"sidePanel"` permission and what's
  still open.
- **The leak test covers the side panel:** the release fixture's
  marker-holding elements are inspected with a panel connected, and no
  marker reaches anything it's sent. Preparing it found F31 (decision
  0030, merged first).
- **Tests:** 1702 pass, 2 new. On the first run the new test failed on the
  textarea, because the test sandbox gave a textarea's own `innerText` as
  its text. Brave gives `""` (measured), and the fake now does too. On
  `main`'s files only the version test failed, as predicted. 2 of 2
  mutation checks caught.

**For the Brave pass (decision 0029 §4).** Follow the release fixture's
steps, `http://localhost:8000/release-page.html`, in a new Brave profile,
as step 1 says. In particular:
- **Step 2:** the card reads WebSentinel 1.0.2, with no Errors button.
  Open Details and screenshot how Brave words the permissions, which now
  include the side panel.
- **Step 5:** after Scan Page on a browser page, the popup's "Couldn't
  reach this page…" sentence, and still no Errors on the card.
- **Step 7:** the panel opens in the browser's side panel, beside the
  page. The results are the ones the step lists, `MARKERTYPED` appears
  nowhere in the panel, and the "Script link" shows "Not an ordinary web
  address" and `javascript:` only (decision 0030). The table names
  `websentinel-frame-shield` and `websentinel-inspect-highlight`, 0
  readable and "no".
- **Steps 8 to 13** as the page says.

*Screenshots that settle it:* the ones the page asks for, marked
"(screenshot)".

### Brave pass, 2026-11-26: Phase 37 done

- **Steps 2 to 10 and 12 to 13 as predicted:** the card read WebSentinel
  1.0.2 with no Errors button, and Details listed only "Block content on
  any page"; the scan gave 65/100 with its two findings; Inspect Mode's
  results showed in the side panel, with `javascript:` alone for the
  script link and no `MARKERTYPED`; the page's table named the layer and
  highlight classes, 0 readable and "no"; no press in step 8 navigated;
  `?veil` reached 100/100; the nine reports held no `MARKER` word; the
  blocked site opened the warning page.
- **Step 11's numbers differed** (4 scans, 22 inspections, 12 finding
  events, against 2, 15 and 8): the reports show the first tab was
  scanned 3 times and 16 same-site link inspections were made, against
  1 and 9, and with those every count adds up. More was pressed than the
  steps ask; nothing was miscounted.
- F31 is resolved. Release 1.0.2 is ready to tag.

## Phase 38 — A name before a link's site (decision 0031), 2026-11-26

Flag F4: in `https://bank.example@other.example/` everything before the
`@` is a user name, and the link goes to `other.example`. The scanner
recorded whether an address had one, and no rule reported it.

### Build, 2026-11-26

- **Measured first** in headless Brave: a click on such a link goes where
  the part after the `@` says, with no warning or prompt, with or without
  a password.
- **"Unusual link address" reports it on its own,** at Medium, for an
  http(s) link to any site, with "The address has a user name or password
  before the site's name, ending in "@". The link goes to …, not to
  whatever comes before the "@"." The name and password are never shown;
  WebSentinel doesn't keep them.
- **Fixtures:** the links fixture's new group `credentials` (three links);
  the release fixture's "Address with secrets" now gives the finding
  (step 4's count 3, step 11's finding events 9).
- **Tests:** 1710 pass, 8 new. 2 tests I hadn't predicted failed first,
  from an extra element I put in a fixture line; fixed and recorded. On
  `main`'s files the 7 predicted failed. 5 of 5 mutation checks caught.

**For the Brave check.** Reload WebSentinel, then each fixture tab.
- **`links-page.html?group=credentials`:** Scan Page gives "Unusual link
  address", Medium, 3 parts of the page, "Risk score: 25/100." The full
  report's reasons name `elsewhere.localhost` and `localhost` after the
  "@" and never `bank.example`, the password, or `visitor`.
- **Inspect Mode on c1** ("a name before another site's address"): the
  panel shows the finding at Medium, "A different site",
  `elsewhere.localhost:8001/links-landing.html`, and its note about the
  user name or password.
- **Click c1** with Inspect Mode off: the tab goes to the landing page on
  `elsewhere.localhost:8001`, which writes its line (as the page says).
  Say what the address bar shows, and whether Brave warns.
- **`release-page.html`:** Scan Page gives "Unusual link address" at High
  on 3 parts, 65/100.

*Screenshots that settle it:* the popup and full report for the group,
the panel on c1, and the address bar after the click.

### Brave check, 2026-11-26: Phase 38 done

- **The `credentials` group:** Medium, 3 parts, 25/100; the report's
  reasons name `elsewhere.localhost` and `localhost`, never the name or
  password.
- **Inspect Mode on c1:** the finding at Medium, "A different site", and
  the note about the user name or password.
- **A click on c1:** Brave went to `elsewhere.localhost:8001` without a
  warning, the address bar showing no name, and the landing line as
  predicted.
- **The release fixture:** "Unusual link address" at High on 3 parts,
  65/100, with the name sentence for `other.example`.
- F4 is resolved.

## Phase 39 — Forms that open a page with access back (decision 0032), 2026-11-26

Flag F30: a form can open the page it sends to in a new tab or a named
window with access back to this one, as a link can, and only links were
checked.

### Build, 2026-11-26

- **Measured first** in headless Brave (decision 0032 §2): forms follow the
  link rules. `_blank` with `rel="opener"`, a named window without
  `noopener` or `noreferrer`, a button's `formtarget` and `<base
  target="_blank">` with `rel="opener"` each opened a page with an opener;
  a target naming a frame on the page loaded inside it.
- **"Form lets the new tab redirect this page",** Low, its own finding
  (the maintainer's 3a A), for a submission to another origin whose
  target opens a page with access back, by the link rule's own test. A
  reason per submission, naming the site and, for a named window, its name.
- **A target naming a frame on the page** gives no finding, for forms and
  now for links (3b A, closing decision 0028 §8's first item).
- **The form scanner records** each form's `rel` and where each submission
  opens; the link scanner whether a link's target names a frame.
- **Fixtures:** the forms fixture's new group `d` (d1 to d7).
- **Tests:** 1770 pass, 60 new. On `main`'s files 20 failed. 6 of 6
  mutation checks caught. Three predictions missed, each recorded: the
  test count, and one test that reads the fixture rather than a scan.

**For the Brave check.** Reload WebSentinel, then the forms fixture's tab.
For each state, `http://localhost:8000/forms-page.html?case=d1` to `d7`:
Scan Page, then (Inspect Mode off) press "Send (fictional)", read the
opened page's line, and close that tab before the next state.
- **d1:** no finding; a new tab whose line has `"opener":false`.
- **d2:** "Form lets the new tab redirect this page", Low, 10/100, the
  new-tab reason; `"opener":true`.
- **d3:** the finding, with the window named "pay-window"; `"opener":true`,
  `"windowName":"pay-window"`.
- **d4:** no finding; `"opener":false`.
- **d5:** the finding, "One of the form's buttons sends it to 127.0.0.1 in a
  window named "pay-window" …"; `"opener":true`.
- **d6:** no finding; no new tab: the frame on the page shows the landing
  line, `"windowName":"pay-frame"`.
- **d7:** no finding (same site); a new tab with `"opener":true`,
  `"referrer":"same-origin"`.
- **Inspect Mode on d3's button:** the panel shows the finding.
- The page's status lines (target, rel, formTarget) read "as predicted".

*Screenshots that settle it:* d2, d3, d5 and d6, each popup and landing
line, and the panel on d3.

### Brave check, 2026-11-27: Phase 39 done

- **Findings:** d2, d3 and d5 gave "Form lets the new tab redirect this
  page", Low, 10/100, with the new-tab, named-window and button reasons;
  d1, d4, d6 and d7 gave none.
- **Landing lines:** an opener on d2, d3, d5 and d7 (d3 and d5 in a window
  named "pay-window", d7 same-origin), none on d1 and d4; d6 opened no tab
  and loaded inside its frame, named "pay-frame".
- **Inspect Mode** showed the same on each state's button.
- **The page's status lines** were all "as predicted", the form's target,
  `rel` and d5's `formTarget` among them.
- F30 is resolved.

## Phase 40 — Release 1.0.3 (decision 0033), 2026-11-27

### Build, 2026-11-27

- **The version is 1.0.3,** with the release fixture's step 2 and its test;
  `docs/release-1.0.3.md` lists decisions 0031 and 0032, no new
  permission, and what's still open.
- **Tests:** 1770 pass. On `main`'s files only the version test failed, as
  predicted.

**For the short Brave pass (decision 0033 §3 A).** Reload WebSentinel
(`brave://extensions`, the reload arrow on its card), then reload
`http://localhost:8000/release-page.html`.
- **Step 2:** the card reads WebSentinel 1.0.3, with no Errors button.
- **Step 7, "Address with secrets" only:** start Inspect Mode from the
  popup and press "Address with secrets". The side panel shows "Unusual
  link address" at Medium, with one reason, "The address has a
  user name or password before the site's name, ending in "@". The link
  goes to other.example, not to whatever comes before the "@".", the
  destination `other.example/p`, the notes about the left-out query and
  the user name or password, and no word starting `MARKER`.

*Screenshots that settle it:* the card, and the side panel on "Address
with secrets".

### Brave pass, 2026-11-27: Phase 40 done

- **Step 2:** the card read WebSentinel 1.0.3, with no Errors button.
- **Step 7, "Address with secrets":** "Unusual link address" at Medium, the
  name reason naming `other.example`, `other.example/p`, both notes, and no
  `MARKER` word.
- Release 1.0.3 is ready to tag.

## Phase 41 — Three open flags closed as accepted limits (decision 0034), 2026-11-27

Documents only. F6 (a page can tell Inspect Mode is on), F12 (pop-ups closed
after they open) and F13 (same-tab navigations not paired, presses in frames
not seen) are closed as accepted limits, each with its reason and what
would reopen it. The README's "Known limitations" already listed all three.
No extension file or test changed, so there was no Brave check. Decision
0034 §5 records the order agreed for the remaining flags, and that the
maintainer wants both unmet MVP lines (6 and 10) closed.

## Check: F7, the two failure paths, 2026-11-27

No extension file changed. Two scratch copies of the extension, in headless
Brave with a throwaway profile, the popup, dashboard and warning pages
opened as tabs, Scan Page and Inspect pressed:
- **The worker's import broken:** nothing settled in 5½ minutes. The popup
  stayed on "Sending scan request..." and "Checking…", and the dashboard
  and the warning page stayed blank. No error showed in any page.
- **The worker never answering:** the browser closed each request between 10
  and 45 seconds in. Then the popup blamed "The browser's own pages" for
  Inspect Mode and for blocking, and the warning page said it "was opened
  without a site to show".

F7 is done. What it found is flag F32, for decision 0035.

## Phase 42 — When the worker doesn't answer (decision 0035), 2026-11-27

Flag F32, found trying F7: no page that asks the worker had a time limit,
and three pages blamed the wrong thing when it failed.

### Build, 2026-11-27

- **Measured first** in headed Brave: the slowest healthy answer was 480 ms
  (Scan Page on a page of about 26,000 elements); bbc.com 43 ms.
- **A 15-second limit on every request** from the popup, the dashboard and
  the warning page, through `popup/ask-worker.js`. With no answer the
  pages say "WebSentinel didn't answer. Reloading it from the browser's
  extensions page may help."; the downloads line says it couldn't read its
  download checks, and the dashboard shows its record. The "browser's own
  pages" and "opened without a site" sentences stay for the worker's own
  answers.
- **Tests:** 1785 pass, 15 new. On `main`'s files the 9 files that load the
  helper failed. 8 of 8 mutation checks caught, each as predicted. The two
  broken copies, headless, now settle by 17 seconds with the new sentences.

**For the Brave check.**
1. **Healthy, after reloading WebSentinel:** on `smoke-page.html`, Scan Page,
   Inspect an element (then Stop), the blocking line, the Downloads line
   and Open dashboard all work as before. On `blocked-sites-page.html`, a
   blocked site's warning page shows its three choices.
2. **A broken copy, on purpose:** in `brave://extensions`, turn the real
   WebSentinel off, then Load unpacked and choose
   `/private/tmp/claude-501/-Users-udayanshakya-websentinel/1d90e4be-c9a7-409e-9888-554b4c559334/scratchpad/d0035/m1`
   (a copy whose worker fails to load). Say whether its card shows
   "Errors". Then, on `smoke-page.html`, open its popup and press Scan Page
   and Inspect an element: for about 15 seconds they wait, then each says
   "WebSentinel didn't answer. Reloading it from the browser's extensions
   page may help."; the blocking line says the same, and Downloads says it
   couldn't read its download checks. Open dashboard: after about 15
   seconds it shows its record. Then Remove the copy and turn the real
   WebSentinel back on.

*Screenshots that settle it:* the copy's card, its popup after 15 seconds,
and its dashboard.

### Brave check, 2026-11-27: Phase 42 done

- **The real WebSentinel:** the popup's lines filled at once, Scan Page gave
  100/100 with the six findings, and the dashboard showed the scan.
  Inspect Mode and the warning page weren't shown.
- **The broken copy:** its card showed "Errors" ("Service worker
  registration failed. Status code: 3"). Its popup waited on "Checking…"
  and "Sending scan request...", then said "WebSentinel didn't answer. …"
  for Scan Page, Inspect and blocking, and "couldn't read its download
  checks" for Downloads; the dashboard showed its empty record.
- The Blocked sites line then says "WebSentinel can't tell which site this
  page is on.", which is true without the worker; left as it is.
- F32 is resolved.

## Phase 43 — How much a scan record keeps (decision 0036), 2026-11-27

Flag F3: nothing capped a scan record. Measured in headed Brave, one page
with many long download names made a record of 7.1 MB, and one
3,000,000-character name one of 3 MB, against 10 MB for every tab.

### Build, 2026-11-27

- **The record keeps** each finding's first 25 reasons, each at most 1,000
  characters (cut with "...", not "…", which the report page would have
  shown as a code), and the number left out (`storage/scan-store.js`).
  Detection, the score, the popup's summary and the activity record don't
  change. No tab limit.
- **The full report page** says under such a finding's reasons "WebSentinel
  kept the first 25 reasons. 1,975 more like these weren't kept."; the Page
  Scan Report adds the same sentence as a note, after its "more reasons
  are shown on the full report page".
- **Tests:** 1805 pass, 20 new, as predicted. The control on `main`'s files
  failed as predicted; 11 of 11 mutation checks caught (one by 4 tests,
  not the predicted 3).
- **Measured again:** the 2,000-, 6,000- and 12,000-link pages keep 28,464
  bytes each, all saved; the 3,000,000-character name 3,440; the smoke and
  release fixtures 8,032 and 2,960, as before. The 12,000-link page's scan
  took 5.4 seconds, before and after: noted in decision 0036, not changed.

**For the Brave check.**
1. **Reload WebSentinel** in `brave://extensions`.
2. **Start the large page** in a terminal (it serves this machine only, on
   port 19311, and stops with Ctrl+C):
   `node /private/tmp/claude-501/-Users-udayanshakya-websentinel/1d90e4be-c9a7-409e-9888-554b4c559334/scratchpad/d0036/names-server.mjs`
3. **Open `http://127.0.0.1:19311/names?n=2000&len=1000`** (2,000 links,
   each with a 1,000-character file name). In the popup, press Scan Page:
   "Highest severity: Medium", "Risk score: 50/100.", and two lines,
   "Unusual link address" and "Download with a misleading file name",
   each "Medium · 2000 parts of the page". "Open full report" is offered.
4. **Open full report.** "Download with a misleading file name" lists 25
   reasons, each a long run of x's ending in "..." (the cut takes the
   ".pdf.exe" off the end), then the line "WebSentinel kept the first 25
   reasons. 1,975 more like these weren't kept." "Unusual link address"
   lists its 2 reasons and no such line. No "[U+" code and no note about
   codes anywhere.
5. **On that report page, copy the report as plain text** and paste it
   somewhere: under the download finding, 10 reasons, then "Note: 15 more
   reasons are shown on the full report page." and "Note: WebSentinel kept
   the first 25 reasons. 1,975 more like these weren't kept." (its last
   word wraps onto the next line)
6. **An ordinary page:** on `http://localhost:8000/smoke-page.html`, Scan
   Page gives 100/100 and the six findings, and its full report has no
   "kept the first" line.
7. Stop the server with Ctrl+C.

*Screenshots that settle it:* the popup in step 3, the end of the download
finding in step 4, the pasted notes in step 5, and the smoke page's report.

### Brave check, 2026-11-27: Phase 43 done

- **The 2,000-name page:** the popup gave "Highest severity: Medium", 50/100
  and the two findings, each "Medium · 2000 parts of the page". The full
  report page ended the download finding with reasons cut with "...", then
  "WebSentinel kept the first 25 reasons. 1,975 more like these weren't
  kept.", and no note about codes. Its Page Scan Report, as plain text and
  PDF, showed 10 reasons, "15 more reasons are shown on the full report
  page." and the same sentence.
- **`smoke-page.html`:** 100/100 and the six findings; its Page Scan Report
  listed every reason and had no "kept the first" note.
- F3 is resolved. The 5.4-second scan of the 12,000-link page is recorded
  as flag F33.

## Phase 44 — Another site's frame over the page (decision 0037), 2026-11-27

Flag F9's frames, and MVP line 10, "Basic suspicious iframe analysis": the
scanner recorded frames, and no rule read them. Lesson 11.2.5 §3 ("Large
Hidden Iframes") found what the overlay rule can't see, a frame over the
whole window at full opacity. Measured first on 15 front pages in headed
Brave: 23 of 25 frames were hidden or tiny, and the one over most of the
window was the Guardian's consent dialog, from its own subdomain.

### Build, 2026-11-27

- **The frame list** records each frame's box, its opacity, visibility and
  pointer-events, and `coveredControls`, the controls whose centre the
  overlay scanner's own hit tests send to it (`scanner/iframe-scanner.js`,
  `scanner/overlay-scanner.js`). Nothing inside a frame is read, and no
  permission is added.
- **"Another site's frame covers this page"**, Medium
  (`detection/frame-over-page-rule.js`): a frame on another site's http(s)
  address (not srcdoc; `detection/host-relations.js`), more than 70% of the
  window inside it, opacity 0.1 or more, not `visibility: hidden` or
  `pointer-events: none`, and at least one link's, button's or field's
  centre sent to it. Reasons: "A frame from 127.0.0.1 covers 100% of the
  window." and "Clicking the middle of 2 buttons on this page would hit
  the frame instead." Inspect Mode runs it on a selected frame, sending the
  worker the rule's inputs only.
- **The frames fixture** has four new states, `o1` to `o4`, with frames from
  `127.0.0.1:8001`: `o1` and `o2` are reported, `o3` (below the buttons) and
  `o4` (60% of the window) aren't. `f6` and `f9` still aren't: their frames
  are on `elsewhere.localhost`, which counts as part of `localhost`.
- **Tests:** 1848 pass. Predictions hashed before the first run; one test
  that counts the finding types needed 13 for 12, not predicted. The
  control on `main`'s files failed the 19 predicted tests, and that count
  test. 20 of 20 mutants caught (decision 0037's build notes).
- **Measured again,** in headed Brave with the built code: none of the 15
  front pages has the new finding (the Guardian's consent dialog, 98.9% of
  the window, is from its own subdomain); on the fixture, `o1` and `o2` gave
  it, Medium, 25/100, and `o3`, `o4`, `f6` and `f9` didn't, with every status
  line as predicted.

**For the Brave check.**
1. **Reload WebSentinel** in `brave://extensions`. The fixture server
   (`node tests/serve.js`) serves ports 8000 and 8001.
2. **Open `http://localhost:8000/frames-page.html?case=o1`.** With Inspect
   Mode off, every status line in the panel at the bottom says "as
   predicted", including the frame's: "o1-frame: from 127.0.0.1, another
   site, opacity 1, 100.0% of the window inside it, pointer-events auto,
   visibility visible, 2 controls whose middle goes to it. ... a finding is
   expected: as predicted."
3. **Scan Page in the popup:** "Highest severity: Medium", "Risk score:
   25/100.", and one line, "Another site's frame covers this page",
   "Medium · 1 part of the page". **Open full report:** the reasons "A
   frame from 127.0.0.1 covers 100% of the window." and "Clicking the
   middle of 2 buttons on this page would hit the frame instead.", and the
   line "Cookie and sign-in dialogs from other services often look like
   this. A page can also use one to show another site's page, or an
   invisible one, where you expect this page. WebSentinel can't see inside
   the frame."
4. **Inspect Mode on `o1`:** press "Inspect an element" in the popup, then press
   on Button A. The side panel names the frame (`<iframe>`), "A different
   site", `127.0.0.1:8001/frames-note.html`, and "Another site's frame
   covers this page" (Medium) with the same two reasons; "Under this spot"
   lists `<iframe>` and `<button> Button A`. Press Stop inspecting.
5. **With Inspect Mode off, click Button A:** the panel's effect line reads
   "a frame reported a click", and "last click" stays "nothing yet".
6. **`?case=o2`:** the buttons show through the frame. Steps 2 to 5 give the
   same, with `frames-blank.html` in step 4.
7. **`?case=o3`:** status lines as predicted; Scan Page: no findings,
   0/100. Inspect Mode, a press on Button A: the button, no finding.
8. **`?case=o4`:** status lines as predicted; Scan Page: no findings,
   0/100. Inspect Mode, a press on Button A: the frame, "A different site",
   no finding.
9. **`?case=f6` and `?case=f9`:** Scan Page: no findings, 0/100, as before;
   **`?case=f4`:** High, 40/100, as before.
10. **Two real sites:** `https://www.theguardian.com/` (with its consent
    dialog showing, if it does) and `https://www.bbc.com/`: Scan Page lists
    no "Another site's frame covers this page".

*Screenshots that settle it:* the `o1` popup and full report, the `o1` side
panel, the `o4` side panel, and the Guardian's popup. Optional: a Page
Scan Report of `o1`, whose reason writes the address as "127[.]0[.]0[.]1",
as the saved reports write every address.

### Brave check, 2026-11-27: Phase 44 done

- **`o1` and `o2`:** status lines as predicted with Inspect Mode off; the
  popup Medium, 25/100, "Another site's frame covers this page"; the full
  report with the two reasons and the context line; Inspect Mode on Button
  A selected the frame, with the finding, "A different site" and
  `127.0.0.1:8001`; a click told the page "a frame reported a click".
- **`o3` and `o4`:** no findings, 0/100, the frame lines at 75.0% (0 controls)
  and 60.0% (2 controls); Inspect Mode selected the button on `o3` and the
  frame, with no finding, on `o4`. `f4`, `f6` and `f9` as before.
- **While inspecting,** the page's own hit-test line read `"<div>"`,
  WebSentinel's layer over the frame, as decision 0026's check recorded.
- **theguardian.com and bbc.com:** no findings; Inspect Mode on their ad
  frames from other sites gave none. The Guardian's consent dialog didn't
  show, so it was seen only in the headed measurement.
- MVP line 10 is met; F9's buttons half stays open.

## Phase 45 — Shortened links (decision 0038), 2026-11-27

MVP line 6, "Shortened URL detection": no code did it. A short link's
destination is known only to its service, and asking would tell the
service the link was seen (Lesson 11.2.1 §5), so WebSentinel recognises one
by its host alone, from a public list it carries. Measured first: of 9,596
links on 25 front pages, 3 went to a listed host, all companies' own
(`cnn.it` on CNN, `amzn.to` on Forbes).

### Build, 2026-11-27

- **The list:** PeterDaveHello/url-shorteners' 1,454 domains (CC BY-SA 4.0),
  downloaded once into `tools/shortener-list/sources/`, converted into
  `extension/detection/shortener-hosts.js`, credited in
  `extension/detection/LICENSE-shortener-hosts.md`, and refreshed on the
  maintainer's machine by `tools/shortener-list/refresh.js`. The extension
  never fetches it, and no short link is resolved.
- **"Link goes through a link shortener"**, Low
  (`detection/shortened-link-rule.js`, one of the link rules, so Inspect
  Mode runs it too): an http(s) link with a path, whose host is a listed
  domain or a subdomain of one, and isn't the page's own site. Reason: "The
  link goes to cnn.it, which is on a public list of link-shortening
  services. Its address doesn't name the page it leads to."
- **Two faults the first run found:** the decision's context line was too
  long for the reports (351 characters with the name; 300 allowed), and a
  fourteenth kind of finding made the largest Findings section 83 facts,
  over the report model's 80. The line is shorter, and the limit is 100.
- **Tests:** 1872 pass; 24 new. The control on `main`'s files failed the 5
  predicted; 16 of 16 mutants caught.
- **Measured again:** CNN (2 links) and Forbes (1) have the finding, the
  other 23 front pages don't; a scratch page of real services' addresses
  gave 5 of its 8 links, as predicted, and its server saw one request.

**For the Brave check.**
1. **Reload WebSentinel** in `brave://extensions`.
2. **Start the scratch page** in a terminal (it serves this machine only, on
   port 19311; stop it with Ctrl+C):
   `node /private/tmp/claude-501/-Users-udayanshakya-websentinel/1d90e4be-c9a7-409e-9888-554b4c559334/scratchpad/d0038/short-links-server.mjs`
3. **Open `http://127.0.0.1:19311/short-links.html`.** Don't click its links
   with Inspect Mode off: they're real services' addresses. Scan Page:
   "Highest severity: Low", "Risk score: 10/100.", and one line, "Link goes
   through a link shortener", "Low · 5 parts of the page".
4. **Open full report:** five reasons, naming `bit.ly`, `tinyurl.com`,
   `www.bit.ly`, `amzn.to` and `wa.me`, each "... which is on a public list
   of link-shortening services. Its address doesn't name the page it leads
   to.", and the line "A short link takes you on to an address you see only
   once it opens. ..."
5. **Inspect Mode:** press "Inspect an element", then press the first link,
   "A general service". The page stays (the press doesn't reach it). The
   side panel: `<a>`, "A different site", `bit.ly/3AbCdEf`, and "Link goes
   through a link shortener" (Low) with its reason. Press "A service's home
   page (not a short link)": `bit.ly/`, no finding. Press Stop inspecting.
6. **The lab's short links:** `http://localhost:8000/links-page.html?group=short`,
   Scan Page: no findings, as before.
7. **A real page:** `https://edition.cnn.com/`, Scan Page: "Link goes through
   a link shortener" (Low, 2 parts, `cnn.it` in the full report) if CNN still
   has those links; `https://www.bbc.com/`: none.
8. Stop the scratch server with Ctrl+C.

*Screenshots that settle it:* the scratch page's popup and the end of its
full report, the side panel on the first link, the short group's popup,
and CNN's popup.

### Brave check, 2026-11-27: Phase 45 done

- **The scratch page:** Low, 10/100, "Link goes through a link shortener"
  on 5 parts; the full report's five reasons as predicted, in order, and the
  context line. Inspect Mode on the first link: the page stayed, and the
  side panel showed the finding and `bit.ly/3AbCdEf`; on the home-page link,
  no finding.
- **The lab's short group:** no findings, as before.
- **edition.cnn.com:** Low, 2 parts, `cnn.it`, with the site's blocking on
  and off. **bbc.com:** none.
- MVP line 6 is met. Both missing MVP lines are now closed; release 1.0.4
  is next in decision 0034 §5's order.

## Phase 46 — Release 1.0.4 (decision 0039), 2026-11-27

### Build, 2026-11-27

- **The version is 1.0.4,** with the release fixture's step 2 and its test;
  `docs/release-1.0.4.md` lists decisions 0035 to 0038, no new permission,
  the bundled shortener list and its licence, the MVP checklist at 17 met
  and 6 met in part, and what's still open. The README's version
  paragraph, its count of MVP lines and its known limitations follow.
- **Tests:** 1872 pass. On `main`'s files only the version test failed, as
  predicted.

**For the short Brave pass (decision 0039 §3 A).** Reload WebSentinel
(`brave://extensions`, the reload arrow on its card), then open or reload
`http://localhost:8000/release-page.html`.
- **Step 2:** the card reads WebSentinel 1.0.4, with no Errors button.
- **Step 4:** Scan Page. The popup says "Checked 153 parts of the page,
  including 11 links, 4 buttons, 2 forms and 1 embedded frame.", "Highest
  severity: High", "Risk score: 65/100.", and two findings: "Unusual link
  address" at High, on 3 parts of the page, and "Password or payment form
  sends to another site" at Medium, on 1 part. No other finding: neither
  new rule adds one here.

*Screenshots that settle it:* the card, and the popup after Scan Page.

### Brave pass, 2026-11-27: Phase 46 done

- **Step 2:** the card read WebSentinel 1.0.4, with no Errors button.
- **Step 4:** High, 65/100, and the two findings as predicted, and no other.
- **Not as written:** the popup has no "Checked 153 parts ..." sentence;
  only the full report page does, since 2026-10-06, and there it read the
  predicted 153 parts, 11 links, 4 buttons, 2 forms and 1 embedded frame.
  The release fixture's step 4, and these steps, say the popup. Not
  changed here (decision 0039's Brave pass).
- Release 1.0.4 is ready to tag.

### After the tag, 2026-11-27: step 4's wording

Fixed on its own branch, after `v1.0.4`, as the maintainer asked: the
release fixture's step 4 reads the popup's status and findings, then has
the full report opened for the "Checked 153 parts ..." sentence, and says
the popup doesn't show it. One screenshot marker covers both, so the page
keeps its 153 parts: my first version added a second marker, an element,
which moved every count the page predicts, and three tests failed on it. A
test in `tests/release-fixture.test.js` checks the order in step 4, and
that no popup script writes the counts sentence and the report page's
does. Predictions hashed first (SHA-256 beginning `d62e9b90`); 1873 pass;
against `main`'s step 4, only the new test fails. No extension file
changes.

## Phase 47 — No page-scan rule for buttons (decision 0040), 2026-11-28

Documents only. F9's second half, buttons, is closed as an accepted limit:
a page scan sees a control's words and kind, not what its script does.
Lessons 13.2.1 and 13.2.2 measured that a play or close control's shape
and marks don't tell misleading controls from ordinary ones, and chose
display only. On 25 front pages, 15 of 6,091 drawn controls had a close,
play or download label, all links, and the two that went to another site
were ordinary: TechCrunch's link to X (the platform's name is "X") and
NPR's podcast download through a tracker. MVP line 11 stays met in part.
No extension file or test changed, so there was no Brave check. F9 is
closed; next in decision 0034 §5's order are F10, F17 and F33.

## Phase 48 — Long reasons shortened in the middle (decision 0041), 2026-11-28

Flag F10: the saved reports cut a reason at 300 characters, keeping its
start, and a rule writes the page's words in the middle and its
explanation last, so a long file name pushed the explanation out. The
stored scan's cut at 1,000 did the same. Measured first: on 25 front pages
37 reasons, at most 207 characters prepared, none cut.

### Build, 2026-11-28

- **Both cuts keep a long reason's start and its end,** with "..." between:
  148 and 149 characters in the reports, 498 and 499 in the stored scan,
  never splitting a code, a defanged dot or a pair of code units. The
  reports' note says so.
- **Tests:** 1876 pass; 3 new. The control on `main`'s files failed 11,
  one more than predicted (a second test reads the same expected text);
  9 of 9 mutants caught.

**For the Brave check.**
1. **Reload WebSentinel** in `brave://extensions`. The fixture server
   (`node tests/serve.js`) serves port 8000.
2. **Open `http://localhost:8000/scan-report-page.html`** and Scan Page:
   three findings, all Medium, as the page says.
3. **Open full report,** then, under it, keep Plain text and press Copy
   report text, and paste it somewhere. Among the misleading-file-name
   reasons, the very long name's reads `The suggested file name "aaa...`, a
   run of a's, three dots, more a's, then `[.]pdf[.]exe" ends in ".exe",
   which is a program or installer, though the ".pdf" before it makes it
   look like a document.` Under "What this report can't say", the note
   ends "anything longer than 300 characters is shortened in the middle,
   keeping its start and its end, with three dots between."
4. **The stored cut:** start the 3,000,000-character page in a terminal
   (port 19311, this machine only; Ctrl+C to stop):
   `node /private/tmp/claude-501/-Users-udayanshakya-websentinel/1d90e4be-c9a7-409e-9888-554b4c559334/scratchpad/d0036/names-server.mjs`
   Open `http://127.0.0.1:19311/names?n=1&len=3000000`, Scan Page, and Open
   full report. The download finding's one reason starts `The suggested
   file name "xxx`, has `...` in the middle of the x's, and ends
   `x0.pdf.exe" ends in ".exe", which is a program or installer, though
   the ".pdf" before it makes it look like a document.`
5. Stop the server with Ctrl+C.

*Screenshots that settle it:* the pasted reason and note from step 3, and
the full report page's reason in step 4.

### Brave check, 2026-11-28: Phase 48 done

- **The scan report fixture:** the pasted Page Scan Report's long-name
  reason kept its start, three dots, and `[.]pdf[.]exe" ends in ".exe",
  which is a program or installer, ...`; the note read "shortened in the
  middle, keeping its start and its end, with three dots between."
- **The 3,000,000-character name:** the full report page's reason kept its
  start, `...` among the x's, and `x0.pdf.exe" ends in ".exe", ...`.
- F10 is resolved.

## Phase 49 — The settings page in cards (decision 0042), 2026-11-28

Flag F17: the settings page was plain, its blocked list and other options
not set apart. The maintainer asked for it to look more professional, with
more colour and blue buttons, and for the download state to read "On" or
"Off" with no period.

### Build, 2026-11-28

- **The look:** a header band with a blue edge and mark; "Blocked sites" and
  "Downloads" each a card (a named section) with a soft shadow; Add and the
  download button filled with the dashboard's blue, Remove outlined; the
  list in a rounded box; the blocked-site choice as rows to pick, the
  chosen one tinted blue. Light and dark. Its own stylesheet; the warning
  page keeps its own.
- **The download state:** a pill, "On" in green or "Off" in grey; the rest
  of each sentence in a note under the button. A failed change leaves the
  pill as it was.
- **Contrast,** computed from the stylesheet: every text pair 6.67:1 or
  more; the Site field's edge 3.61:1 light and 4.94:1 dark (the old page's
  was under 3:1).
- **Tests:** 1884 pass; 8 new. The control on `main`'s files failed the 11
  predicted; 8 of 8 mutants caught.
- **After the maintainer's first look,** the same day: "Added lab.example to
  block list." and "Removed lab.example from block list."; each blocked
  site on a light red row with a drawn red no-entry mark (not an emoji,
  which each system draws differently and screen readers read aloud).
  1886 pass; 4 of 4 mutants caught.

**For the Brave check.**
1. **Reload WebSentinel** in `brave://extensions`, then open its settings
   (the popup's Blocked sites line, "Manage", or Details, then Extension
   options).
2. **The look,** in your usual mode: the blue band and "WEBSENTINEL" mark,
   the two cards, a blue Add button, and a grey "Off" pill (no period) beside
   a blue "Turn on download checks" (screenshot). If you can, switch the
   system's appearance to the other mode and look again.
3. **Blocked sites:** add `lab.example`: "Added lab.example to block list."
   appears in a blue box, and the site in the list on a light red row with
   a red no-entry mark and an outlined Remove (screenshot); press Remove:
   "Removed lab.example from block list.";
   enter `https://x` and Add: the long "That isn't a site name ..."
   message. Pick "Stop it, with only an option to go back": its row turns
   blue and "Saved" appears; pick the first again.
4. **Downloads:** press "Turn on download checks" and allow it: the pill
   reads "On" in green, the button "Turn off download checks", and under
   it "WebSentinel checks each download when it finishes." (screenshot).
   Press "Turn off download checks": the pill reads "Off" in grey and the
   note goes. (If you'd like to see a declined prompt, turn it on and press
   Deny: "Off", with "The browser didn't grant the permission.")
5. Put your blocked list and download setting back as you had them.

*Screenshots that settle it:* steps 2, 3 and 4.

### Brave check, 2026-11-28: Phase 49 done

- **Light and dark:** the band, the cards, blue actions, the red rows with
  their no-entry mark, the named "Added ..." and "Removed ..." messages, the
  invalid-entry message, the choice turning blue, and the "On" pill (green,
  with its note) and "Off" pill (grey).
- **After it,** the choice's "Saved." became "Saved", as the maintainer
  asked; Node-tested, not seen in Brave.
- F17 is resolved.

## Phase 50 — Merging reasons without comparing each to all (decision 0043), 2026-12-01

Flag F33: a synthetic page of 12,000 links with 1,000-character names took
5 seconds to scan, a third of the popup's 15-second wait. Measured first:
the page's own scan took a quarter of a second and the message about 100
ms; the rest was detection, merging each type's reasons by checking each
new one against every one kept.

### Build, 2026-12-01

- **The merge keeps a set** of each type's reasons (`detection/aggregate-findings.js`):
  the same reasons, in the same order.
- **Tests:** 1889 pass; 3 new. The control on `main`'s files failed only the
  bound test (11,679 ms there); 2 of 2 mutants caught. The scratch space had
  been cleared before the build, so the first run's predictions weren't
  hashed first (decision 0043's build notes).
- **Measured again:** the 12,000-link page's Scan Page took 590 to 795 ms,
  from 5,070; the findings as before.

**For the Brave check.**
1. **Reload WebSentinel** in `brave://extensions`.
2. **Start the page** in a terminal (this machine only, port 19311; stop it
   with Ctrl+C):
   `node /private/tmp/claude-501/-Users-udayanshakya-websentinel/1d90e4be-c9a7-409e-9888-554b4c559334/scratchpad/d0043/names-server.mjs`
3. **Open `http://127.0.0.1:19311/names?n=12000&len=1000`,** wait for it to
   load, and press Scan Page in the popup: within about a second, "Highest
   severity: Medium", "Risk score: 50/100.", and two lines, "Unusual link
   address" and "Download with a misleading file name", each "Medium ·
   12000 parts of the page" (as the 2,000-link page gave in decision 0036's
   check). Before this change it took about 5 seconds.
4. **An ordinary page,** `https://www.bbc.com/`: Scan Page answers at once,
   as before.
5. Stop the server with Ctrl+C.

*Screenshot that settles it:* the popup in step 3.

### Brave check, 2026-12-01: Phase 50 done

- **The 12,000-link page:** Medium, 50/100, both findings on 12000 parts, as
  predicted; bbc.com none. The scan's duration isn't in the screenshots; it
  rests on the headed measurement (590 to 795 ms, from 5,070).
- F33 is resolved.

## Phase 51 — Release 1.0.5 (decision 0044), 2026-12-01

### Build, 2026-12-01

- **The version is 1.0.5,** with the release fixture's step 2 and its test;
  `docs/release-1.0.5.md` lists decisions 0040 to 0043, no new permission,
  the MVP checklist as at 1.0.4, and what's still open (F14, F18). The
  README's version paragraph follows.
- **Tests:** 1889 pass. On `main`'s files only the version test failed, as
  predicted.

**For the short Brave pass (decision 0044 §3 A).** Reload WebSentinel
(`brave://extensions`, the reload arrow on its card), then open or reload
`http://localhost:8000/release-page.html`.
- **Step 2:** the card reads WebSentinel 1.0.5, with no Errors button.
- **Step 4:** Scan Page: "Highest severity: High", "Risk score: 65/100.",
  "Unusual link address" at High on 3 parts and "Password or payment form
  sends to another site" at Medium on 1 part. Open full report: "Checked
  153 parts of the page, including 11 links, 4 buttons, 2 forms and 1
  embedded frame."
- **Step 13:** in settings, add `blocked-release.localhost`: "Added
  blocked-release.localhost to block list.", on a red row. Keep "Show a
  warning". On the release page, click "Blocked site": the warning page
  opens. Press Go back, then remove the site in settings: "Removed
  blocked-release.localhost from block list."

*Screenshots that settle it:* the card, the popup and the report's counts
in step 4, and the warning page in step 13.

### Brave pass, 2026-12-01: Phase 51 done

- **Step 2:** the card read WebSentinel 1.0.5, with no Errors button.
- **Step 4:** High, 65/100 and the two findings; the full report's "Checked
  153 parts ...".
- **Step 13:** the warning page for `blocked-release.localhost`. The settings
  page's messages for it weren't in the screenshots.
- Release 1.0.5 is ready to tag.

## Phase 52 — The Allow rule's reach (decision 0045), 2026-12-02

Documents only. F18 is closed as an accepted limit: the Allow check still
reads the control's parent and up to two more containers, so a
neighbour's wording in a small shared box can count. Part 12's evaluation,
which F18 waited for, doesn't answer it: Lesson 12.3.3 §4 says its lab
holds no ordinary page with an Allow-type control near such words. Lesson
10.12.2 §7 listed the case when the rule was built, which is why its
finding is Low, Inspect Mode only, and says "Text near it". Measured in
headed Brave on 44 pages (decision 0038's 25 front pages, and 19 download,
news and video sites), WebSentinel's blocking on: none of 20,456 links and
buttons had an Allow-type label. The two narrowings each lose a lure: a
box with a second Allow button (a lure could repeat its Allow) or fewer
containers (Lesson 12.3.3's c14). No extension file or test changed, so
there was no Brave check. F18 is closed; F14, the Chrome pass, is last in
decision 0034 §5's order, after a scope decision.

## Phase 53 — The Chrome pass (decision 0046), 2026-12-02

Flag F14: WebSentinel had been checked in Brave only. Google Chrome 158 is
now on this machine (since 2026-10-06), and the maintainer chose one pass
of the whole extension in it, one page per feature: the release page, the
blocking, pop-up, new-tab, notification and download pages, and two real
sites. No extension file or check page changes.

### Build, 2026-12-02

- **The checklist,** `docs/chrome-pass.md`, gives each page's steps with
  Chrome's names, and marks what only a person can check.
- **My run in headed Chrome 158,** with WebSentinel loaded through the
  DevTools protocol (Chrome's own builds dropped `--load-extension` in
  Chrome 137). Predictions were hashed first. As predicted:
  - the release page's scripted steps, the scans, Inspect Mode in the side
    panel, the dashboard and the blocked site among them;
  - the blocking page and its switch;
  - the pop-up page's six closed tabs and three open ones;
  - 17 new-tab presses;
  - the notification page's 1 + 7 + 24 cases.
- **The 25 front pages,** in Chrome and Brave back to back: the same kinds
  of finding on 23. Chrome was served a different page on the other two
  (reddit.com's human check, and techcrunch.com with one more link, a
  `forms.gle` short link).
- **Not read by my script:** the popup's blocked count, since a popup
  opened by the worker doesn't grant `activeTab` (Brave said the same),
  and the badge. Both are in the checklist.

**For the Chrome pass:** `docs/chrome-pass.md`, in a new Chrome profile,
with screenshots.

### Chrome pass, 2026-12-07

By the maintainer, in Chrome 158 on macOS, in a new profile, from
screenshots.
- **Which build:** the release page ran with the repository's folder,
  which held another session's uncommitted work; none of it reaches that
  page's steps. From the blocking page on, the clean 1.0.5 (`5afb83a`).
- **Every page** came out as the checklist expects, with these exceptions:
  - **The release page's dashboard** read 13 elements inspected, not 15.
    Its report shows 5 of the 9 hostile presses recorded. Each press
    records in a test, so the gap isn't explained.
  - **The download page's step 3** quotes the popup's older wording,
    changed in `04e1c1e`.
  - **One fault, F39:** the settings page says "Brave will ask" in
    Chrome. The maintainer chose a neutral wording.
- **On miruro.to,** with blocking off, Chrome showed a real click-catching
  layer: High, over 20 links, 14 buttons and 2 form fields.

F14 is resolved.

## Phase 54 — The file check (decision 0047), 2026-12-02

The maintainer found the download check too thin:
it compares only a download's name and address. They asked for malware
scanning through VirusTotal, unpacking archives somewhere safe, size
limits, or a desktop app, and were willing to give up the privacy
boundaries for it. After comparing the options, they kept the
boundaries and asked for the local parts only.

**What was decided** (accepted 2026-12-02, A for all five of §6's choices). A "Check a file" page, opened from the popup's and
the dashboard's Downloads sections, where the person chooses or drops one
file. It reads on this computer:
- how the file starts, against its name;
- an archive's list of files, from the ZIP's own directory, unpacking
  nothing;
- passwords on an archive's files;
- an Office file's macro project, the one small entry it decompresses;
- a SHA-256 fingerprint, with Copy and a link to VirusTotal's home page
  that carries nothing.

Four findings, nothing sent or kept, no permission.

**Left out, with reasons** (decision 0047 §2):
- uploading files (VirusTotal may share their contents with its paying
  customers);
- automatic lookups (a record of every download, and the free API's
  limits and terms);
- unpacking to look for malicious code;
- downloading a file twice;
- a desktop app.

An extension can't read a download's contents at all, so the person
hands the file over.

### Build, 2026-12-03

- **The page,** `extension/file-check/`. `file-reader.js`,
  `file-signatures.js` and `zip-directory.js` observe;
  `file-check.js` presents and reads no bytes. The four rules, with
  `file-findings.js` and `file-kinds.js`, are in `detection/`. "Check a
  file" is in the popup's and the dashboard's Downloads sections, through
  `file-check/open-file-check.js`. No permission.
- **The findings' names have their own table** in `presentation.js`, so
  the reports, which never hold them, keep their 100-fact bound.
- **The check page,** `tests/fixtures/file-check-page.html`, builds its six
  files in the browser from `file-check-cases.js`. No file and no server
  route was added. `zipinfo` read its four archives, the password flag
  included.
- **Tests:** 1,947 pass, with five new test files and a ZIP writer in
  `tests/helpers/zip-bytes.js`. The file-writing tool once turned
  `\u202e` escapes in two test files into the raw character;
  `tests/source-characters.test.js` caught it, and they're escapes again.
- **Measured in headed Brave 1.98.62,** predictions hashed first, all
  held:
  - the six samples as the check page says;
  - drops of one and of two files;
  - only the page's own modules requested, nothing in the console;
  - both buttons open the page.

  A whole check took 0.5 s and about +477 MB of memory at 256 MB. A
  fingerprint alone took 1.6 s and about +1 GB at 512 MB. The 256 MB
  limit stays. Details: decision 0047's build notes.

### Brave check, 2026-12-07

From the maintainer's screenshots:
- **As predicted:**
  - the six files, word for word, their fingerprints equal to the
    scripted run's;
  - the dashboard's "Check a file";
  - a 276 MB video of the maintainer's given no fingerprint.
- **The download check passed the same six files:** "Checked 6 downloads
  ... None was a different kind of file". It reads names and addresses
  only. The file check caught `invoice.pdf`.
- **VirusTotal:** `invoice.pdf`, which holds no code, was uploaded there.
  Its report said "3/63 security vendors flagged this file as malicious",
  and typed the file EXE, as the file check reads it. The check page now
  warns that some antivirus products flag it.
- **The popup's "Check a file"** was there, and two files dropped at once
  gave "Drop one file at a time."
- **One gap, flag F36:** the 276 MB `.mp4` wasn't recognised as a video.
  Its brands are `isom` and `iso2`, and MIME Sniffing's MP4 rule needs
  "mp4" among them. The page's sentence was true, and no finding depends
  on it.
- **Not seen:** a drop of one file, which the script measured; Chrome.

### §4.3a, 2026-12-07: flag F36 fixed

The maintainer asked to fix F36 before committing. A file whose first box
names its brands is now recognised by them, using the MP4 Registration
Authority's list:
- **images first:** HEIF, AVIF and MIAF brands;
- **then videos and audio:** base-format, MP4, QuickTime, iTunes, 3GPP,
  DASH and CMAF brands.

That box is now checked before the icon pattern, which a 256-byte box
matched. The check page has a seventh case, `clip.mp4`. Results:
- 1,951 tests pass, and the tests catch all 9 mutants;
- in headed Brave, predictions hashed first, all held: the new video and a
  HEIC-style box recognised, the six earlier files unchanged.

**Rechecked by the maintainer, 2026-12-08:** the video and `clip.mp4` each
read "a video or audio file in the MP4 family", with nothing to report. A
HEIC photo wasn't checked (the script measured one).

**Asked the same day which other kinds aren't identified,** I measured 84
sample files made on this Mac: flag F37.

## Phase 55 — More file kinds and names (decision 0048), 2026-12-08

Proposed, not built. Flag F37 measured 84 sample files made on this Mac:
the file check doesn't recognise 52 by how they start, names a few
wrongly, and the shared name table misses many common extensions. The
maintainer asked for a decision on three fixes: the name table, the kinds
that run or install software, and everyday kinds.

**What's proposed:**
- **The name table:** risky names where Microsoft's Outlook list or
  Chromium's download list names them, and data names from the formats'
  own specifications. Names that are also endings of web addresses stay
  off the risky side.
- **Kinds that run or install:**
  - ISO and VHDX disk images;
  - macOS packages (xar);
  - Java programs, told from macOS universal programs by their version
    word;
  - Java apps, by their manifest;
  - `#!` scripts.

  All of these can give "File doesn't match its name".
- **Everyday kinds:** RAR 5, 7z, tar, bzip2, xz, Zstandard, an empty ZIP,
  Matroska, FLAC, untagged MP3, Core Audio, Flash video, TIFF, Photoshop,
  and HTML, XML and text by MIME Sniffing's rules.

The sources were read 2026-12-08, five of them from PDFs through macOS's
PDFKit. DMG has no published layout that could be read, and one of two
images made here had no trailer, so it's recommended left out.

**Approved 2026-12-08** ("approved"), taken as A for all six choices.

### Build, 2026-12-08

- **The name table, the kinds, the starts, the packages, the rule and the
  page,** as decision 0048 §3 has them. Web pages get no file kind in
  Inspect Mode, as decision 0008 §5 wants.
- **Untagged MP3 follows Firefox's `mp3sniff.c`.** MIME Sniffing §6.2.3 as
  written matched 2 of 5 real MP3s, by chance. It has three slips: the
  frame sync, the bitrate table and the frame-size scale. A test puts
  each back.
- **Measured,** predictions hashed first each time, and all held:
  - F37's 84 samples: 52 not recognised before, 15 now;
  - `invoice.pdf` disguises: 6 of 10 give the finding, against 2;
  - 44 real pages: no new link finding among 18,271 links;
  - the check page's 13 cases in headed Brave.
- **Tests and mutants:** 1,973 tests pass, and they catch all 25 mutants.

### Brave check, 2026-12-08: Phase 55 done

From the maintainer's screenshots, the six new cases on the check page
were all as predicted:
- **`manual.pdf`,** "a disk image (ISO 9660)": the finding;
- **`statement.pdf`,** "a script": the finding;
- **`photo.jpg`,** a ZIP with the Java app line: the finding, with the
  manifest as its evidence;
- **`backup.rar`, `movie.mkv` and `readme.txt`:** named, with nothing to
  report.

Each fingerprint equals the same case built in Node. Not seen: the
maintainer's own files of the new kinds, and Chrome.

## Phase 56 — Hidden archives and the rest of F37 (decision 0049), 2026-12-08

Proposed, not built. The maintainer asked for a decision on what flag F37
still holds after decision 0048.

**What's proposed:**
- **Hidden archives:** a ZIP after another file's data is listed, and is
  a Low finding when the file starts as data (MITRE ATT&CK T1027.009).
  Measured on F37's JPEG-plus-ZIP sample: the ZIP starts 226 bytes in, as
  Info-ZIP's `unzip` reports.
- **Disk images and apps:**
  - Mac disk images, by the 512-byte "koly" trailer (an independent
    reference, libyal);
  - VHDs, by Microsoft's "conectix" footer;
  - Android apps, by their manifest and `classes.dex`.

  On seven images made by `hdiutil`, all five read-only formats carry the
  trailer, and two of them start like bzip2 and xz, so the trailer is
  checked first.
- **Everyday kinds,** mostly from Chromium's media checks: Windows Media,
  AAC, AC-3, MPEG streams, JPEG 2000 and `cpio`.
- **Accepted limits:** `.msi` versus old Office, Apple icons, TGA, web
  archives, PDFs with bytes before the header, and scripts without "#!".

Predicted: F37's unrecognised samples go from 15 to 5.

**Approved 2026-12-08** ("approve"), taken as A for all five choices.

### Build, 2026-12-08

- **Hidden archives:** the ZIP reader finds a list that lies after other
  data, and moves its offsets. The reader looks for one in every file
  that doesn't start as a ZIP, and reads the file's own kind from what
  comes first.
- **New kinds:**
  - DMG by its trailer, checked before the start;
  - VHD at either end;
  - Android apps;
  - Windows Media, AAC, AC-3, MPEG streams, JPEG 2000 and `cpio`.
- **Measured,** predictions hashed first:
  - F37's 84 samples as predicted, 15 not recognised to 5;
  - seven `hdiutil` images;
  - 7 of 10 `invoice.pdf` disguises flagged;
  - the check page's 17 cases in headed Brave.

  My script pulled the Brave run's predictions out of the cases file
  wrongly, so the comparison used the cases file itself, unchanged since
  before the run.
- **Tests and mutants:** 1,990 tests pass, and they catch 22 of 23
  mutants. The one missed is equivalent.

### Brave check, 2026-12-08

From the maintainer's screenshots:
- **As predicted:**
  - the four new cases, their fingerprints equal to the scripted run's;
  - a 366 MB DMG of the maintainer's, which "ends the way a macOS disk
    image (DMG) does", with nothing to report and no fingerprint.
- **One fault, flag F38:** "File doesn't match its name" ended "WebSentinel
  read the file's first bytes." on `manual2.pdf`, known by its last bytes,
  and on `photo2.jpg`, known by its archive's list of files. Java apps had
  the same since decision 0048.
- **Not seen:** a VHD or an APK of the maintainer's; Chrome.

### §3.2a, 2026-12-08: flag F38 fixed

The maintainer asked to fix F38 before committing ("fix it"). The
finding's last reason now names the part of the file its evidence came
from:
- "the file's first bytes", as before, for a kind known by its start and
  for a double extension;
- "the file's last bytes" for a DMG or a fixed VHD;
- "the archive's list of files" for a Java or Android app;
- both, when two apply.

The check page lists the sentence for its six cases with the finding.
Results:
- 1,991 tests pass, and the tests catch all 12 mutants;
- in headed Brave, predictions hashed first, all 17 cases held.

**Rechecked by the maintainer, 2026-12-08: Phase 56 done.**
- `manual2.pdf`'s finding ends "WebSentinel read the file's last bytes.";
- `photo2.jpg`'s and `photo.jpg`'s end "WebSentinel read the archive's
  list of files.";
- each fingerprint equals the scripted run's.

## Phase 57 — The settings page's download sentence (decision 0050), 2026-12-09

Proposed, not built. The maintainer asked for a decision on flag F39: the
settings page says "Brave will ask to let WebSentinel "Manage your
downloads"." in any browser.

**Found while drafting:** "will ask" is wrong too, from the second time.
Chromium's code doesn't prompt for a permission the extension has given
back with `permissions.remove()`, which keeps the grant. So the wording
the maintainer chose on 2026-12-07, "Your browser will ask ...", needs one
more change. Not measured in Brave, where a script can't answer the
prompt; the Brave check confirms it by hand.

**What's proposed:**
- **The sentence:** "Turning this on asks your browser to let WebSentinel
  "Manage your downloads". Your browser may ask you to allow it.", and the
  README to match.
- **The download test page:** step 2 for a browser that doesn't ask again,
  and step 3 with the popup's line, which changed in `04e1c1e`.
- **"Chrome's help"** in a file check context line kept, as a named
  source.

**Approved 2026-12-09** ("approve"), taken as A for all three choices.

### Build, 2026-12-09

- **The sentence,** the README's line, and the code comment, which says
  when the browser prompts.
- **The download test page:** step 2 allows for no prompt, and step 3 is
  the popup's line.
- **The rule,** in CLAUDE.md: WebSentinel's copy never names the browser
  the person is using; a named source may be a browser maker's page.
- **Tests and mutants:** 1,995 tests pass, four of them new: the sentence,
  browser names on the pages and in the scripts, and step 3 tied to the
  popup. They catch all 7 mutants.
- **Measured in headed Brave,** predictions hashed first, all six held:
  the new sentence, no browser named on the page, and the first press
  waiting on Brave's prompt.

### Brave check, 2026-12-09: Phase 57 done

From the maintainer's screenshots and account, all as predicted:
- **their own Brave:** the new sentence, word for word, and no prompt when
  the checks were turned off and on again;
- **a new profile:** the first turn-on showed '"WebSentinel" has requested
  additional permissions. It could: Manage your downloads', Chrome's words
  too.

- **the download test page:** steps 2 and 3 as written, and the popup's
  line equal to step 3's.

F39 is resolved. **One fault outside it, flag F40:** after the popup's
blocking switch, "Reloading the page…" stays once the page has reloaded.
The maintainer also asked for download checks' On and Off in the popup,
and one Settings button for the popup's sections.

## Phase 58 — The popup's Settings button, download switch and reload line (decision 0051), 2026-12-09

Accepted by the maintainer ("approve", A for all three) and built the same
day. From their Brave check of decision 0050:
- **flag F40:** "Reloading the page…" stayed after the reload;
- **the download switch:** On and Off in the popup as well as in
  settings;
- **one Settings button** in place of Blocked sites' "Manage" and the
  Downloads section's "Settings".

**Checked with the maintainer before building.** A request for "downloads"
from the popup closes it (315, 813 and 821 ms in three throwaway Brave
runs). Whether Allow still grants it needed a person:
- **in the first run,** the maintainer saw the prompt stay and didn't
  press Allow;
- **in the second,** they pressed it, and the permission was granted
  3,337 ms after the request;
- **the popup, opened again,** said "On. …".

So the popup makes the request itself.

**What was built:**
- **`popup/settings-button.js`:** one Settings button, beside "Open
  dashboard". "Manage" and the Downloads "Settings" are gone. The
  private-window line says "Settings can add one."
- **`downloads/download-switch.js`:** the switch's permission, call and
  words, shared by the settings page and the popup. The popup's Downloads
  section shows "Turn on download checks" or "Turn off download checks"
  beside Check a file. The Off line is "Off. Turn it on to check each
  finished download's file type. Your browser may ask you to allow it."
- **`popup/blocking-panel.js`:** after a switch, the panel asks again once
  the worker has answered and its tab has finished a load that started
  after the press, in either order. It reads `tab.id` and
  `changeInfo.status`, and no address. No permission is added.
  - **The count:** Chromium keeps `activeTab` across a same-origin reload
    (`active_tab_permission_granter.cc`), so the count can be made again
    after it.
- **The test pages:** the download, blocked-sites and blocking pages say
  what the popup does now. The blocking page had still asked the person to
  reload, which the worker has done itself since 2026-10-17.

**Tests:** 2,015 pass, 20 more than before. Mutation checks: 24 of 24
caught.

**Measured in headed Brave 1.98.62:**
- **The layout:** "Open dashboard" and "Settings" on one row, 141 px each.
- **The download switch:** off and on again from the popup, on with no
  prompt in 111 ms, the popup open throughout.
- **The reload line,** four switches:
  - the worker answered at 24 to 28 ms;
  - the tab finished loading at 60 to 61 ms on `blocking-page.html`, and
    at 1,549 to 1,560 ms on a page whose image took 1.5 s;
  - the line went within 4 ms of the load finishing.
- **The popup:** no errors.

**Not measured:** the count after the reload, since a scripted popup isn't
given `activeTab`. That was left for the maintainer's check.

**Brave check, 2026-12-12,** by the maintainer: "all checks pass".
- **The popup:** "Open dashboard" and "Settings" side by side, and no
  "Manage".
- **Downloads:** the switch in both states on the download page, with
  §3.2's lines.
- **A real site** (ww3.mangafreak.me): "Blocked 3 requests on this page:
  …" with no "Reloading the page…".
- **The count against the badge:** 3 against 5 in that screenshot, and 6
  against 6 in a popup opened later. The popup counts once, when it asks,
  and after a switch that's as soon as the reload has finished. The badge
  goes up with each request blocked after that (Phase 12's Guardian
  finding). That fits; it wasn't measured on this site.

F40 is resolved.

**2026-12-12, after the merge:** the release page's step 13 still sent the
person to the Blocked sites line's "Manage". It now says to press
"Settings" in the popup, and its test checks that the popup has that button.

## Phase 59 — The side panel's port error (decision 0052), 2026-12-09

Flag F41. The maintainer found an Errors button on WebSentinel's card in
Chrome, after the Chrome pass: "Unchecked runtime.lastError: The page
keeping the extension port is moved into back/forward cache, so the
message channel is closed.", from `inspect/side-panel.html`.

**What was found:**
- **The cause:** when a tab leaves a page while Inspect Mode is on, the
  browser closes the side panel's port with that error. The panel's close
  listener didn't read `chrome.runtime.lastError`, so the browser
  reported it. Chrome's docs and Chromium's code agree.
- **A race:** the panel also closes itself when the page says Inspect Mode
  stopped, so the error shows only when the browser's close comes first.
  Measured in headed browsers:
  - as committed, Chrome showed it in 2 runs of 4, and Brave in 0 of 3;
  - with the panel kept open, both showed it in 3 of 3;
  - with the error read, 0 of 3.
- **The other four ways of stopping** were clean in both browsers.

Drafted as 0051, renumbered 0052 when 0051 and phase 58 went to flag F40.

**Approved 2026-12-09** ("approve"), taken as A for both choices.

### Build, 2026-12-09

- **The fix:** the panel's close listener reads `chrome.runtime.lastError`
  before `close()`, so it's read even when the panel has already closed
  (`inspect/side-panel.js`, with a note in its opening comment).
- **Its tests:** the fake port's close can carry an error, which the fake
  `chrome.runtime.lastError` gives only while the listeners run.
  - Two new tests: a close with the error, and one after "stopped", the
    order Chrome showed it in.
  - A third checks that the fake reports an error nobody reads.
  - Taking the line out fails the first two, and only those.
- **The checklists:**
  - the release page's step 14, "The extensions page, last", with a test;
  - `docs/chrome-pass.md`'s §9;
  - the review workflow's step 5 in CLAUDE.md.

  The new step's three elements raise the release page's own counts. It's
  now 156 parts of the page, and 159 with `?veil`, where it was 153 and 156.
- **The record:** a dated note in decision 0046, and CLAUDE.md's item 53.
- **Tests:** 1,995 pass.
- **Measured** in headed Chrome 158 and Brave, predictions hashed first
  (`72a4811693579a5c`). All six held, and every run completed:
  - **without the race:** `main`'s panel showed the error in 3 of 3 in
    each browser, this branch's in 0 of 3;
  - **this branch's extension, unchanged:** 0 of 5 in Chrome.

  The runs read the panel's console. The extensions page's own list is the
  maintainer's check.

### Brave and Chrome check, 2026-12-12

From the maintainer's report, "no errors in both brave and chrome", and
screenshots:
- **Brave, Inspect Mode** on `inspect-page.html`, with the panel as the
  page expects;
- **both browsers' extensions pages:** WebSentinel 1.0.5, loaded from this
  branch's folder, with no Errors button.

How many times the page was left while inspecting wasn't stated.

**Phase 59 done.**

## Phase 60 — A blocked address's user name and password (decision 0053), 2026-12-12

Flag F35, the Build Track's flag 86, measured headless in Brave on
2026-11-05. The blocked-sites redirect puts the whole requested address
in the warning page's address (`#\0`), and the browser keeps that in its
history.

**Measured first,** in headed Brave and Chrome 158 (predictions
`bb2a46958e5d922a`, all nine held):
- **The leak:** the warning page's history row held a blocked address's
  user name and password, for a typed address and a clicked link. The
  browser's own row for the blocked address had them stripped.
- **A candidate:** a second rule that leaves them out removed them from
  History.
- **What stays anyway:**
  - the query and fragment, in the browser's own row;
  - the session files, which keep any address's user name and password,
    blocked or not.
- **The page's note was wrong:** it said "They aren't shown or kept."
  Lesson 10.15.3 §3 said "nothing stores it" after measuring that the
  fragment is in history.

**Approved 2026-12-12** ("approve"), taken as A for all three choices:
- leave them out with a second rule, and reword the note;
- keep the query and fragment;
- the next release's notes say how to delete rows already in history.

### Build, 2026-12-12

- **The rule:** 900004, at priority 201:
  - `regexFilter` `^(https?://)[^/?#]*@(.*)$`;
  - to `warning.html?credentials#\1\2`.
- **The warning page:**
  - reads `?credentials`, and says "The address had a username or
    password. WebSentinel left them out, so this page doesn't show them
    and opening the site won't send them.";
  - its two buttons open the address without them, even when another page
    opened the warning page with them.
- **The check page:** a new case, "A link with a user name and password",
  and a step for it.
- **Tests:** 2,026 pass, six of them new, and six mutants are all caught.
- **Measured** in headed Brave and Chrome, predictions hashed first
  (`fcfeae4164c05774` and `1cbcdffef55cf2c4`), all held:
  - **History:** no blocked user name or password, and the warning rows
    carry `?credentials`.
  - **"Open it once":** the site asked for a password, and the browser
    sent none. The control shows it would have sent one it held.
  - **Two odd addresses** (`a@b:c@`, and `%2F` and `%40` in a password):
    parsed as in Node, and left out.
- **The record:** decision 0010 §5's note, `docs/models.md`,
  `docs/lesson-map.md`, F35's entry and CLAUDE.md's item 60.

### Brave check, 2026-12-12

By the maintainer, with this branch's extension and check page:
- **The warning page:** the new note, and the full address
  `warning.html?credentials#http://blocked.localhost:8000/blocked-landing.html?case=credentials&load=…`,
  with no user name or password.
- **"Open it once"** loaded the landing page.
- **History search:**
  - `warning.html` found WebSentinel's warning entries by their address;
  - `fixture-user` found nothing.
- **Found:** after "Open it once", the warning entry took the landing
  page's title. So the next release's notes say to search for
  `warning.html`, not for the title.

**Phase 60 done.** F35 is resolved.

## Phase 61 — Release 1.0.6 (decision 0054), 2026-12-12

Nine decisions since 1.0.5 (0045 to 0053), seven of which change the
extension. Phases 52 to 56 were merged after 1.0.5 was tagged. The
manifest still said 1.0.5.

**Approved 2026-12-12** ("approve"), taken as A for both choices:
- a short Brave pass before the tag;
- the history advice as worded in §3.

### Build, 2026-12-12

- **The version:** `1.0.6`, in the manifest and the release page's step 2,
  with its test.
- **`docs/release-1.0.6.md`:** what changed, with decision 0053's advice
  to search history for `warning.html`.
- **The README's version paragraph**, and CLAUDE.md's item 61.
- **Predictions** hashed first (`4632c283f5239361`), both held:
  - with the change, 2,026 of 2,026 pass;
  - with `main`'s files and this branch's tests, exactly the version test
    fails.
- **Not done yet:** the short Brave pass (§4), then the tag.

### Brave pass, 2026-12-14

By the maintainer, with this branch's extension and pages:
- **Step 2:** the card read 1.0.6, with no Errors button.
- **Step 4:** High, 65/100 and the two findings; the full report page said
  "Checked 156 parts …".
- **Step 7:** the side panel opened, and Sign in gave the form finding at
  Medium.
- **Step 13:** the settings page, opened from the popup's Settings button,
  added the site ("Added blocked-release.localhost to block list."). The
  warning page opened. Removing the site said "Removed
  blocked-release.localhost from block list.".
- **The file check:** `invoice.pdf` gave "File doesn't match its name", at
  Medium, and the fingerprint the case's bytes give.
- **Step 14:** no Errors button.

As predicted. **Phase 61 done.** Release 1.0.6 is ready to tag.

## Explicitly out of scope for this build pass

See decisions 0002 to 0012 in `docs/decisions/`: credential hygiene
advisor, same-tab navigation pairing, presses inside iframes, fetched list
updates, extended and procedural hiding rules, scriptlets, blocking or
answering notification prompts, and opening, cancelling or blocking a
download. Overlay detection moved into scope with
decision 0003, new-tab observation with decision 0004, filter-list blocking
with decision 0005, element hiding with decision 0006, Inspect Mode with
decision 0007, pop-up blocking with decision 0009, the user-managed
destination blocking list (blocked sites) with decision 0010,
notification requests with decision 0011, and download checks with
decision 0012.
