# Lesson-to-code map

How this repo relates to the WebSentinel course lessons in `curriculum/`
(gitignored; see `curriculum/README.md`).

**Decision (2026-10-01): the repo keeps its own structure.** The lessons decide
*what* to build and the principles it follows. They don't decide file names,
file locations, or build order. The course is still being revised, with
dated corrections to published lessons through 2026-10-01 in its correction
log, and realigning the repo after every revision isn't worth the churn. This
map is what keeps the two traceable instead.

**Citations.** Code and docs cite a lesson as `Lesson X.Y.Z §N ("Section
title")`. The title is there because sections get renumbered: the repo's
earlier citations pointed at sections up to §46 in lessons that now have 11.
Every citation in `extension/`, `tests/`, and `docs/models.md` was re-checked
against the lesson text on **2026-10-01**. Entries in `docs/phases.md` older
than that are history and keep their original section numbers.

## Structural differences

| Course (current lessons) | This repo | Why |
| --- | --- | --- |
| camelCase files: `scanner/urlUtils.js`, `scanner/pageScanner.js`, `risk/riskEngine.js`, `models/finding.js` | kebab-case: `scanner/url-utils.js`, `scanner/scanner.js`, `risk/risk-engine.js`, `detection/create-finding.js` | The repo's convention from its first phases. Kept under the decision above. |
| The risk engine is loaded as a content script, beside the scanners (Lesson 10.5.2 §5) | Detection and risk run in the service worker as ES modules | Phase 7: keeps the content script to DOM access, and makes `detection/` and `risk/` pure modules testable under Node (`docs/phases.md`) |
| First detection rule: overlay detection, Chapter 10.6 (Lesson 10.5.2 intro) | First rule: URL structure (Phase 6), then text/destination mismatch, downloads, new-tab opener access, and two form rules | Built before the course rewrite moved rules later |
| Finding: `{ type, severity, score, reasons }` (Lesson 7.2.1; Lesson 10.5.3 §2) | The same, plus `count`, and findings merged one per type | Lesson 10.5.3 §6 names double-counting and defers deduplication ("a later concern"). See `detection/aggregate-findings.js`. |
| `parseUrl()` returns a `URL`; `describeUrl()` stores a sanitized `href` (Lesson 10.4.1 §6) | `toUrl()` returns a `URL`; `parseUrl()` returns the plain object; `sanitizedHref()` does the sanitizing, also used for form actions and iframe `src` | Names differ; same behavior since 2026-10-01 |
| `readDomProperty()` walks the prototype chain to read form properties (Lesson 10.4.1 §7) | `readFormProperty()` uses `HTMLFormElement.prototype` directly | Same defence against named-control clobbering |
| The lesson's scanners call `document.querySelectorAll` and read `document.baseURI` directly (Lesson 10.4.1 §7) | `scanner/document-reads.js` reads both, and `elementFromPoint`, through the prototypes (2026-10-12) | **Hardening beyond the course.** A named `<img>` or `<form>` shadows `document`'s members in the page's world (HTML Standard, `[LegacyOverrideBuiltIns]`). In Brave it didn't reach the isolated world (2026-10-12), so the lesson's direct reads work there; ours don't depend on that |

## Lessons implemented here

"Checked" means the lesson was read against the code on 2026-10-01.
"Mapped by title" means only the lesson's title was matched to the files. The
code hasn't been compared with its text yet.

| Lesson | Repo files | Status |
| --- | --- | --- |
| 10.1.1 Creating the Manifest | `extension/manifest.json` | Mapped by title |
| 10.1.2 Creating the Initial Components | `popup/`, `content/`, `background/` | Mapped by title |
| 10.2.1 Building the Popup Interface | `popup/popup.html`, `popup.css`, `popup.js` | Mapped by title |
| 10.2.2 Popup to Page Communication | `popup/popup.js`, `background/service-worker.js`, `content/content.js` | Mapped by title |
| 10.3.1 Scanner Architecture | `scanner/scanner.js` (course: `pageScanner.js`) | Mapped by title |
| 10.3.2 Link Scanner | `scanner/link-scanner.js` | Mapped by title |
| 10.3.3 Button Scanner | `scanner/button-scanner.js` | Mapped by title |
| 10.3.4 Form and Iframe Scanner | `scanner/form-scanner.js`, `scanner/iframe-scanner.js` | Checked (§2–§4) |
| 10.4.1 JavaScript URL API | `scanner/url-utils.js` | Checked (§3, §6, §7). Sanitized `href` implemented 2026-10-01. |
| 10.4.2 Destination Classification | `scanner/destination-classifier.js` | Checked (§2, §3, §6, §7). Since 2026-10-04 the scanners also compare against `location.href`, as the lesson's `scanLinks()` does; they had used `document.baseURI` (`docs/phases.md`). |
| 10.4.3 Suspicious URL Heuristics | `scanner/url-heuristics.js` | Checked (§1–§6, §8). Same detectors, same order. |
| 10.5.1 Detection Engineering Fundamentals | principles across `detection/` | Checked (§3–§6). See the open tension below. |
| 10.5.2 Risk Scoring | `risk/risk-engine.js` | Checked in full |
| 10.5.3 Creating Findings | `detection/create-finding.js`, `detection/collect-findings.js` | Checked (§1–§6) |
| 9.3.1 Popup | `popup/` | Checked in full 2026-10-06. Matches: presents only, extension-relative `default_popup`, calibrated wording. |
| 9.3.2 Content Scripts | `content/content.js`, manifest `content_scripts` | Checked in full 2026-10-06. Matches; `run_at` is omitted, and Chrome's reference gives `document_idle`, the lesson's value, as the default. |
| 9.3.3 Service Workers | `background/service-worker.js` | Checked in full 2026-10-06. Matches: event-driven, no in-memory state between events, no DOM access. |
| 9.4.1 Message Passing | popup ↔ service worker ↔ content script | Checked in full 2026-10-06. Two trust-boundary gaps fixed (`docs/phases.md`). Same type name (`scan-page`) on both hops, where the lesson uses `inspect-page` then `scan-page`; harmless, not changed. |
| 10.6.1 Understanding Click Overlays | concepts behind `scanner/overlay-scanner.js` and the rule | Checked in full 2026-10-10 |
| 10.6.2 Overlay Detection Signals | `analyzer/overlay-analyzer.js` | Checked in full 2026-10-10. Same three signals, same thresholds (0.1, 0.7), named constants, measured values kept. |
| 10.6.3 Building the Overlay Detector | `scanner/overlay-scanner.js`, `analyzer/overlay-analyzer.js`, `detection/click-interception-rule.js` | Checked in full 2026-10-10. **Differences:** the analyzer and rule run in the service worker (repo layout); the rule is wired into Scan Page, where the lesson's `scanForOverlayFindings()` has no caller; reasons state measured values, worded "has N% of the visible page's area" because the lesson's ratio uses the whole box; `visibility` is recorded and `hidden` elements aren't reported, since Brave showed they let clicks through (the lesson's scanner leaves visibility out). **Hit-test stretch exercise, built 2026-10-11:** the scanner hit-tests every interactive element's centre, not only those behind suspicious-looking candidates (that pre-selection would be analysis in the scanner), and records which overlays the click would go to. A confirmed hit makes the finding high, as the lesson says. The lesson's overlap signal is implied by the hit and not computed separately. |
| 10.6.4 Testing Overlay Detection | `tests/fixtures/overlay-page.html`, `overlay-cases.js`, `tests/overlay-page.test.js`, analyzer/rule tests | Checked in full 2026-10-10. Six-row matrix plus varied, zero-opacity, clobbering, `visibility: hidden`, underlay and off-screen cases; boundaries in Node. |
| 7.1.1 What Is Software Architecture | the scanner/detection/risk/UI split | Checked (§4) |
| 7.2.1 Findings | Finding shape, empty-state wording | Checked (§6) |

## Repo rules the course also covers

The repo built these before the course reached them. They were compared
with the lessons on 2026-10-04: 10.11.1–10.11.3, 10.13.1, 10.13.2 and
10.14.1 read in full, 10.14.2 only where it covers openers and new tabs.
Differences are listed with what is planned for each; "planned" means
proposed to the user, not yet done.

| Repo rule | Lessons | Differences |
| --- | --- | --- |
| `unencrypted-form-submission`, `sensitive-form-other-host` (was `password-form-other-host`), submit-button overrides | 10.11.1–10.11.3 | **Fixed 2026-10-04:** destinations were classified against the base URL (see 10.4.2 above). **Done 2026-10-06:** fields with `autocomplete="current-password"`/`"new-password"` count as password fields (10.11.2 §5); reasons and popup titles say "declares" and "resolves to" (10.11.3 §5); on an http: page a plain-http form with no password field is no longer reported (10.11.3 §4). **Done 2026-10-09:** payment-card (`cc-…`) and one-time-code fields count alongside password fields in both rules (10.11.3 §5), and the other-host rule was renamed to say so. **Differs on purpose:** a sensitive form over plain http is still reported on an http: page, which the lesson's rule wouldn't flag (its insecure signal needs an https: page), because what's typed would travel unencrypted. **Not adopted:** the submitter cap (10.11.3 §2). The lesson counts every button before capping its examples; our rules read the recorded list, and a cap tried on 2026-10-09 let decoy buttons hide a form's real destination (`docs/phases.md`). **Kept on purpose:** hosts compared with `hostsAreRelated()`, where the lesson flags any other origin. |
| `download-indicator-link` | 10.13.1–10.13.2 | **Recalibrated 2026-10-05:** only a double extension is reported, at medium, using 10.13.2 §4's extension table and its promise/risky split; a lone executable, archive or `download` attribute no longer is (10.13.2 §11). **Differences kept:** the lesson's rule runs on the finished download (it needs the `downloads` permission) and reads the saved name; ours reads the link, so a name only the server supplies is invisible. `com` and `app` are left out of the table because a path ending in a domain name would match. **Built 2026-10-26 (decision 0012):** the lesson's check of the finished download, as `download-type-mismatch`, with an optional `downloads` permission. The promise comes from the download's own address (`DownloadItem.url`), not from the lesson's page-side recorder; the lesson's tab question places a finding on a page; its context labels aren't collected; records are kept only for findings, at `complete` only, and shown in the popup. The file-type table is shared (`detection/file-types.js`). |
| `new-tab-opener-access` | 10.14.1 §6 | Consistent: a bare `target="_blank"` link leaves `window.opener` `null` (measured in Chromium 141). Chapter 10.14 doesn't cover `rel="opener"` otherwise and creates no finding. Lesson 10.4.2 §7 supports the narrowing: for `target="_blank"`, "Record the string; don't flag it." |
| `text-destination-mismatch` | none found | 10.13 doesn't cover it. |

## Course chapters not built here

| Chapter | Status in this repo |
| --- | --- |
| 10.6 Overlay detection | In progress since 2026-10-10 (decision 0003); see the 10.6.x rows above. The kind of trick it targets, a nearly invisible layer over the page, is one suspected on the manga sites. Whether those sites use one was never checked (`docs/phases.md`). |
| 10.7 Inspect mode | Built 2026-10-17 to 2026-10-18 (decision 0007), smoke-tested in Brave; selection on `pointerdown` behind a `document_start` capture guard |
| 10.8–10.9 Element profiles, inspection panel | Built 2026-10-17 to 2026-10-18 (decision 0007): rules run in the service worker; closed shadow root; no score in the panel. **Beyond the lessons (decision 0019, 2026-11-05):** Lesson 10.9.2 §3 ("The Element Section") renders the page's text with `textContent`, which stops markup but not a direction override. The panel writes hidden and direction characters in the element's text as codes, and every non-ASCII character in a reason |
| 10.10 Activity events and storage | Built 2026-10-26 (decision 0013): the event model with its fail-closed factory, `routine`/`notable`, 200 per tab in session storage, removed on tab close, the write queue, private windows skipped. **Differences, recorded in decision 0013 §3:** the worker records what it computed, so there's no content-script recorder, forwarder or `activity-event` message; three types, not five (no `page-loaded`, no `scan-started`); `scan-completed` adds the risk score and `finding-created` its source |
| 10.16 Dashboard | Built 2026-10-26 (decision 0013): an extension page with its own CSP, opened with the lesson's lock and wait, text only, no message listener, the label boundary in one reader file, focus keys, the coalesced refresh, and the worker-side two-step clear with the lesson's sender check. **Differences:** seven sections, not eleven (no navigation records, Forms within Findings and Inspections, Reports waits for 10.17, Stored data within Overview); downloads come from the worker's `download-checks` reply; Settings shows this repository's settings as counts; ES modules. Reports arrived with 10.17 as an eighth section |
| 10.17 Reporting system | Built 2026-10-27 (decision 0014): the report model that refuses and never repairs, with the lesson's character list; builders reading only the dashboard's summaries; formatters reading only the report; the "Data read" line in UTC; text at 80 columns; Markdown with italic notes and the `www.` refusal; the preview as text; Copy through `writeText` with no permission; fixed sentences; one save at a time; fixed file names; download checks skipping our own export. **Differences, recorded in decision 0014 §3:** two reports, Session Activity and Tab Activity, not three (no `page-loaded` events to scope a page, no navigation records); Save through an `<a download>` link to a blob, since `downloads` is optional here; the export skipped by its blob origin, not `byExtensionId`; `"` added to the character list; the newest scan's risk score kept; PDF added at the maintainer's request, from the PDF specification, which no lesson covers; ES modules. **Added 2026-10-30 (decision 0015):** a third report, the Page Scan Report, one tab's newest scan with its site name and its findings' reasons, which Lesson 10.17.1 §2 ("What a Report May Say") leaves out. That text is the page's, so it's its own kind in the model: prepared once (codes for characters outside printable ASCII, addresses defanged, cut at 300) and escaped in Markdown. It's also offered from the full report page, with the dashboard's controls |
| 10.18 v1.0 Integration | Built 2026-10-31 and smoke-tested in Brave 2026-11-01 (decision 0016), adapted: the lessons review, test and release the course's own tree, rebuilt from its code blocks, and this repository isn't that tree. **10.18.1** became `docs/integration-review.md`: where each file runs, the messages, the stored keys and the permissions, from scripts each shown to fail on a seeded defect, and a register of flags fixed in none. **10.18.2** became `tests/fixtures/release-page.html`, adapted from its test page, with marker secrets, a leak test over every store and report, and a whole-extension Brave pass on a new profile. **10.18.3** became `docs/release-1.0.0.md`: the version `1.0.0`, the tree, known limitations, the MVP checklist (15 met, 6 in part, 2 not met), and an annotated tag. **Differences:** most of the lessons' gaps don't apply here (Inspect Mode has a button, a scan runs every rule, the risk engine is shown); the hostile pages are measured against our `document_start` press guard; the checklist's "console only" status doesn't arise |
| 10.19 Inspect Mode entry point | Already built in Phase 13 (decision 0007), before the lesson existed: the popup's "Inspect an element" button, a capture-phase guard on `window` and a closed shadow root. **Differences:** our guard is registered at `document_start`, the remedy Lesson 10.19.1 §7 names and leaves, so a page's earlier `window` listener and a `mousedown` navigation are measured in decision 0016's Brave pass; presses are cancelled from `pointerdown`; untrusted presses are ignored, so a page can't add inspections; the panel opens when the mode starts, where the lesson adds a separate indicator; no version bump to 1.0.1 |
| 10.12 Notification scams | Built 2026-10-24 (decision 0011), following Lesson 10.12.2's Allow-button check: `innerText`, the whole-label Allow pattern, three vocabularies, the three-level walk with its caps and read budget, NFKC, zero-width stripping and the 38-letter Cyrillic fold (each letter rechecked against Unicode's `confusables.txt`, 2026-08-06), matching inside the scanner, and the four privacy tests. **Differences, recorded in decision 0011:** the page's own request is observed, through a `"world": "MAIN"` hook, which Lesson 10.12.1 §6 measured and left undecided; it gives a page-scan finding, "Asked to show you notifications", and raises the Allow-button finding to medium when the page asked right after that control was pressed; the site's `Notification.permission` is a reason in both; the Allow-button finding stays in Inspect Mode, as the lesson has it, with its rule in the service worker and no analyzer file |
| Filter-list blocking and element hiding | Built 2026-10-13 to 2026-10-16 (decisions 0005, 0006). No lesson covers broad list-based blocking; the course decided narrow. Rests on Chrome's documentation and Lesson 10.15.1–10.15.2's measurements |
| Pop-up blocking | Built 2026-10-19 (decision 0009). No lesson covers it. Rests on Chrome's documentation, Adblock Plus's `$popup` definition, Lesson 10.14.1 §6 ("New Tabs") and Lesson 10.15.2 §3 and §5, which measured that a reaction comes after the request |
| 10.14 Navigation observation | Built 2026-10-12 (decision 0004), smoke-tested in Brave: new tabs opened after a press only, with its own rule, which the lessons don't build. Same-tab departure/arrival pairing and `webNavigation` not adopted (decision 0004 §1, §6). |
| 10.15 Protection modes, blocking, warning page | Built 2026-10-20 as blocked sites (decision 0010), following Lesson 10.15.3's warning page, Go back, Allow once (here "Open it once"), the start-up rewrite, the storage lock and the Web Lock. **Differences, recorded in decision 0010 §3:** no modes (one setting: warn or stop); "Stop blocking" removes the site instead of a trusted-domains list; listed sites in frames are blocked too; no decision log; three rules grouping every site, not one per site; ES-module pages. Filter-list blocking (decision 0005) is separate |
| 11.1 Controlled test environment | Stage 1 built 2026-11-03 and smoke-tested in Brave 2026-11-05 (decision 0018), Lesson 11.1.1 adapted: its guard is `tests/fixture-destinations.test.js`, and its server is `tests/serve.js`. **Differences:** the guard parses hosts as the browser would, allows a user name only on a reserved host, and has two exceptions checked against their files (the `chase.com` link text, a template given `*.localhost` names). The server is Node, not Python, so its tests can start it; it checks the `Host` before the method, where the lesson's answered a POST with 501 first (Lesson 11.2.4 §1 ("What This Lesson Tests, and What It Does Not")). Our fixtures were the lesson's "test folder" already, and §2 of the decision moved their real-world addresses to reserved names. **11.2 Scenario pages** (11.2.1–11.2.5): planned one lesson per step, not built |
