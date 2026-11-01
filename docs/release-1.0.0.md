# WebSentinel 1.0.0

Decision 0016 §5, after Lesson 10.18.3 ("MVP Release").

**Release date:** 2026-11-01. The tag is made on the merge commit, after the
maintainer approves the merge.

**What 1.0.0 means:**
- **the extension as built, with its limits named** (§2). It doesn't mean
  every line of the proposal's MVP list is met (§3);
- **checked in Brave,** the agreed verification browser (decision 0002
  §1), **and never in Chrome;**
- **a local label:** the extension is installed unpacked and isn't
  distributed (decision 0002 §3). The repository has no remote, and
  nothing is pushed.

The version had read `0.1.0` since Phase 2 (2026-09-22). Chrome's manifest
reference allows "One to four dot-separated integers", each "between 0 and
65535" (read 2026-10-31). `tests/release-fixture.test.js` checks `1.0.0`
against those rules.

---

## 1. The files

`git ls-files extension` at this release: **111 files.**
- 100 written by hand;
- 9 written by the filter-list converter (`tools/filter-lists/convert.js`),
  marked `*`;
- 2 written by Brave when it loads the extension, marked `!`. They are
  tracked by mistake (`docs/integration-review.md`, F1).

```text
extension/
├── _metadata/
│   └── generated_indexed_rulesets/
│       ├── _ruleset1 !
│       └── _ruleset2 !
├── activity/
│   └── activity-record.js
├── analyzer/
│   └── overlay-analyzer.js
├── background/
│   └── service-worker.js
├── blocking/
│   ├── hiding/
│   │   ├── exception-sites.json *
│   │   ├── generic-indexed.css *
│   │   ├── generic-unindexed.css *
│   │   └── sites.json *
│   ├── rules/
│   │   ├── easylist.json *
│   │   └── easyprivacy.json *
│   ├── LICENSE-filter-lists.md
│   ├── allow-rules.json *
│   ├── blocked-sites-store.js
│   ├── blocked-sites.js
│   ├── conversion-report.json *
│   ├── hiding.js
│   ├── popup-rules.js
│   ├── popup-rules.json *
│   ├── site-switch.js
│   └── summary.js
├── content/
│   ├── content.js
│   └── hiding-request.js
├── dashboard/
│   ├── dashboard-actions.js
│   ├── dashboard-data.js
│   ├── dashboard-sections.js
│   ├── dashboard-summaries.js
│   ├── dashboard-view.js
│   ├── dashboard.css
│   ├── dashboard.html
│   ├── dashboard.js
│   ├── export-controls.js
│   ├── open-dashboard.js
│   ├── report-builders.js
│   ├── report-formats.js
│   ├── report-pdf.js
│   ├── report-preview.js
│   └── reports-section.js
├── detection/
│   ├── aggregate-findings.js
│   ├── allow-pretext-rule.js
│   ├── click-interception-rule.js
│   ├── collect-findings.js
│   ├── create-finding.js
│   ├── download-indicator-rule.js
│   ├── download-type-mismatch-rule.js
│   ├── element-words.js
│   ├── file-types.js
│   ├── form-submissions.js
│   ├── host-relations.js
│   ├── new-tab-after-press-rule.js
│   ├── new-tab-opener-rule.js
│   ├── notification-request-rule.js
│   ├── notification-words.js
│   ├── sensitive-fields.js
│   ├── sensitive-form-other-host-rule.js
│   ├── text-destination-mismatch-rule.js
│   ├── top-level-domains.js
│   ├── unencrypted-form-rule.js
│   └── url-structure-rule.js
├── downloads/
│   └── download-watch.js
├── inspect/
│   ├── element-observation.js
│   ├── highlight.js
│   ├── inspect-analysis.js
│   ├── inspect-controller.js
│   ├── panel.js
│   ├── press-guard.js
│   └── selection.js
├── models/
│   ├── activity-event.js
│   ├── page-text.js
│   └── report.js
├── popup/
│   ├── blocked-sites-line.js
│   ├── blocking-panel.js
│   ├── dashboard-button.js
│   ├── downloads-line.js
│   ├── inspect-button.js
│   ├── popup.css
│   ├── popup.html
│   ├── popup.js
│   └── presentation.js
├── report/
│   ├── report-export.js
│   ├── report.css
│   ├── report.html
│   └── report.js
├── risk/
│   └── risk-engine.js
├── scanner/
│   ├── allow-control-scanner.js
│   ├── button-scanner.js
│   ├── destination-classifier.js
│   ├── document-reads.js
│   ├── download-press-reply.js
│   ├── extension-ui.js
│   ├── form-scanner.js
│   ├── iframe-scanner.js
│   ├── link-scanner.js
│   ├── new-tab-observer.js
│   ├── notification-request-hook.js
│   ├── notification-request-observer.js
│   ├── overlay-scanner.js
│   ├── scanner.js
│   ├── url-heuristics.js
│   └── url-utils.js
├── settings/
│   ├── download-setting.js
│   ├── settings.css
│   ├── settings.html
│   └── settings.js
├── storage/
│   ├── activity-store.js
│   └── scan-store.js
├── warning/
│   ├── warning-view.js
│   ├── warning.css
│   ├── warning.html
│   └── warning.js
└── manifest.json
```

This is a snapshot. `docs/architecture.md` keeps the living layout.

---

## 2. Known limitations

For a person who installs the extension. Each limitation says what you'll
notice, then where it's recorded.

**What WebSentinel can't tell you:**

1. **No finding doesn't mean a page is safe.** A finding means one of
   WebSentinel's checks matched. A page can be harmful in ways no check
   covers. The popup, the report and the panel all say so (decision 0008).
2. **Some things aren't checked at all:**
   - shortened links aren't recognised;
   - what happens inside an embedded frame isn't analysed;
   - a press inside an embedded frame isn't seen;
   - only "Allow"-style buttons are checked, and only in Inspect Mode;
   - a link with a user name or password in its address is noted in the
     panel, but isn't a finding (integration review F4, F9 and F13;
     decisions 0004 and 0011).
3. **A link that opens a new tab isn't flagged by itself.** Only a tab that
   opens right after a press, or a link that lets the new tab redirect this
   page, is reported. A plain new-tab link is ordinary (`README.md`).
4. **Navigation inside the same tab isn't tracked.** Only new tabs are
   paired with the press before them (decision 0004).

**What blocking does and doesn't do:**

5. **Ad and tracker blocking uses lists bundled with the extension.**
   EasyList and EasyPrivacy, converted on 2026-10-20. They are updated
   only when a maintainer refreshes them, never by the extension (decision
   0005 §6).
6. **A pop-up is closed after it opens.** Its request has already gone
   out by then (decision 0009).
7. **Only sites you add are blocked** with WebSentinel's warning page.
   WebSentinel never adds a site itself (decision 0010).

**What Inspect Mode can and can't hide:**

8. **A page can tell you're inspecting it.** The panel and the highlight
   are placed in the page, where its scripts can find them by their
   classes. What the panel says is inside a closed shadow root: in the
   Brave pass, the page could read neither its inside nor its words
   (integration review F6).
9. **Inspect Mode stops the page from receiving your presses** while it's
   on. Press Esc or "Stop inspecting" to give the page its presses back
   (decision 0007).

**Downloads, records and reports:**

10. **Download checks are off until you turn them on in Settings,** which
    asks for the downloads permission. They look at a download after it
    finishes, and never open, cancel or delete one (decision 0012).
11. **Records last one browser session.** The activity record and each
    tab's newest scan are kept in memory and cleared when the tab closes or
    the browser restarts. Only your blocked sites and your settings are
    kept on disk (decisions 0010 and 0013).
12. **Reports quote what the page chose.** The Page Scan Report holds the
    site's name and the names and file names its findings quote, with dots
    in square brackets and hidden characters written as codes. A reason
    longer than 300 characters is cut, which can drop its own explanation
    (decision 0015).
13. **Many open tabs with very large pages** could fill the browser's
    session storage. This was never measured. A scan that can't be saved
    says so in the popup (integration review F3).

**Testing:**

14. **Tested in Brave on macOS, not in Chrome,** and not on other systems,
    with screen readers, or in private windows beyond what each phase's
    record says (`docs/phases.md`).

---

## 3. The MVP checklist

The 23 lines of the proposal's §25.1 ("Essential MVP Features"), scored as
Lesson 10.18.3 §5 does:
- **Met:** built, reachable without a console, and checked in Brave;
- **Met in part:** the same, but it does less than the line says;
- **Not met:** no code does it.

The lesson's fourth status, "Built, console only", doesn't arise: every
feature here is reached from the popup, the dashboard or the settings page.
Each line names the phase and date of its recorded Brave check
(`docs/phases.md`). The release pass re-checks the lines its steps touch.

| # | Line | Status | What it rests on |
| --- | --- | --- | --- |
| 1 | Extension popup with clear controls | Met | Scan Page, Inspect an element, Open dashboard, Open full report, the blocking switch, Block a site, the Downloads line (Phases 7 to 20, last 2026-10-27) |
| 2 | Scan Page | Met | Every rule runs on the page; the popup shows the findings, the highest level and the score (Phase 7, 2026-09-29) |
| 3 | Link and destination analysis | Met | The link rules in every scan, and the panel's Destination section (Phases 5 and 7, 2026-09-29; Phase 15, 2026-10-18) |
| 4 | Internal versus external classification | Met in part | Each link's destination is classified, and the panel shows it ("A different site"). A scan uses it inside its rules, but doesn't list it per link (Phase 15, 2026-10-18) |
| 5 | New-tab indicators | Met in part | "Link lets the new tab redirect this page" and "New tab opened right after a click". A plain new-tab link isn't flagged, by design (Phase 9, 2026-10-12) |
| 6 | Shortened URL detection | Not met | No code does it. The text-mismatch rule names shorteners only in a comment, as an innocent cause |
| 7 | Basic suspicious URL heuristics | Met | "Unusual link address": a numeric address, a port, a `javascript:` link that runs code, and signals that need company (Phase 5, 2026-09-29) |
| 8 | Hidden and transparent interactive element detection | Met | "Invisible layer may catch your clicks", High when the browser's hit test confirms it (Phase 8, 2026-10-12; §5a, 2026-10-18) |
| 9 | Large overlay detection | Met | The same rule requires a layer about as large as the page; the panel lists the layers under a press (Phase 8; 2026-10-18) |
| 10 | Basic suspicious iframe analysis | Not met | The scanner records iframes; no rule reads them (`CLAUDE.md`, Phase 6) |
| 11 | Fake or misleading button heuristics | Met in part | One rule, for an "Allow" button beside "continue"-type wording, in Inspect Mode (Phase 18, 2026-10-24) |
| 12 | Inspect Mode with element highlighting | Met | The popup's button; presses don't reach the page (Phases 13 to 15, 2026-10-18) |
| 13 | Right-side element inspection panel | Met | A closed-shadow panel fixed to the right edge (Phase 15, 2026-10-18) |
| 14 | Basic unexpected navigation recording | Met in part | New tabs after a press, and pop-ups closed; same-tab navigations aren't paired (Phases 9 and 16, 2026-10-12 and 2026-10-20) |
| 15 | Activity timeline | Met in part | The dashboard's timeline of scans, inspections and findings. It records what WebSentinel was asked to do, not page loads or navigations (decision 0013; Phase 20, 2026-10-27) |
| 16 | Selected redirect warning/blocking capability | Met | Blocked sites with a warning page; pop-up blocking; filter lists (Phases 10, 16 and 17, last 2026-10-24) |
| 17 | Sensitive form and password-field awareness | Met | "Password or payment form sends to another site" and "Form sends information unencrypted", in scans and Inspect Mode (Phase 7, 2026-09-29; Phase 15, 2026-10-18) |
| 18 | Form destination transparency | Met | The form findings name the site a form sends to; the panel shows where a submit button sends (Phase 15, 2026-10-18) |
| 19 | Notification-permission manipulation detection | Met | "Asked to show you notifications" and the Allow-button rule (Phase 18, 2026-10-24) |
| 20 | Basic suspicious download awareness | Met | "Download with a misleading file name" in scans; download checks of finished files, with the optional permission (Phase 19, 2026-10-26) |
| 21 | Full dashboard tab | Met | Eight sections (Phase 20, 2026-10-27; Reports, Phase 21) |
| 22 | Page, incident, and session reports | Met in part | Session Activity, Tab Activity and Page Scan reports. There is no incident report (Phases 21 and 22, 2026-10-29 and 2026-10-31) |
| 23 | TXT and Markdown export | Met | Plain text and Markdown, and PDF, to copy or save (Phase 21, 2026-10-29) |

**The count:**
- **Met:** 15 (lines 1, 2, 3, 7, 8, 9, 12, 13, 16, 17, 18, 19, 20, 21 and 23);
- **Met in part:** 6 (lines 4, 5, 11, 14, 15 and 22);
- **Not met:** 2 (lines 6 and 10).

That's 15 + 6 + 2 = 23.

**Not on this list, and deferred on purpose:**
- the proposal's MVP-Plus (§25.2) and later versions (§25.3);
- the credential hygiene advisor (decision 0001);
- blocking from WebSentinel's own findings.

---

## 4. The end-to-end scenario

Lesson 10.18.3 §6's six steps, run on this extension in decision 0016's
Brave pass on `tests/fixtures/release-page.html`:
1. load;
2. open the fixture and scan;
3. inspect a form;
4. read the dashboard;
5. export the reports;
6. visit a blocked site.

The fixture's own steps add a page that can't be scanned, the three hostile
links, the veil and the panel's readability.

**Results, 2026-11-01,** in Brave on macOS, in a profile where
WebSentinel had never been loaded (two passes, `docs/phases.md`):

| Step | Result |
| --- | --- |
| Load | "WebSentinel 1.0.0", no errors. Brave lists "Block content on any page" and site access "On all sites" |
| Open and scan | 153 parts, 11 links, 4 buttons, 2 forms, 1 frame, the same in the page's own count and the scan; two findings, 65/100 |
| Inspect a form | Sign in: "Password or payment form sends to another site", at Medium. The typed `MARKERTYPED` appeared nowhere |
| Dashboard | 2 tabs, and counts matching what was pressed |
| Export | 9 reports: no marker, no `http://`, printable ASCII only, and no links in the PDFs |
| A blocked site | WebSentinel's warning page for `blocked-release.localhost` |

**Also measured:**
- **the hostile links:** 0 navigations in 9 presses;
- **the panel:** the page could tell Inspect Mode was on, and couldn't
  read the panel;
- **the veil:** High and 100/100 with a link under it inside the window,
  and Medium without one, as decision 0003 has it.

---

## 5. The tag

An annotated `v1.0.0`, on the merge commit, made after the maintainer
approves the merge. It's never moved: a later change gets a new tag (Lesson
10.18.3 §4). Its message is written once the Brave pass is in. It will say:
- "as built";
- checked in Brave, not Chrome;
- the MVP count above, and the two lines not met.
