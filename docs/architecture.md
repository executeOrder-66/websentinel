# WebSentinel — Architecture Notes

This file is the running record of structural decisions — where things live and why.
It complements `docs/decisions/` (which records *scope and product* decisions) with
*code organization* decisions.

## Directory layout decision

The curriculum introduces two directory-architecture lessons that describe slightly
different structures:

- **Lesson 1.2.2 (Initial Project Structure)** establishes, at repo setup time:
  `extension/`, `src/`, `tests/`, `docs/` at the project root, with `extension/`
  described as "browser-extension-specific material" and `src/` as "main
  implementation/source code" — while explicitly noting the exact relationship
  between the two "will become clearer later."
- **Lesson 7.3.1 (Directory Architecture)** and **Lesson 10.1.1 (Creating the
  Manifest, "Common Mistake: Wrong Extension Root")** clarify it: `manifest.json`
  and everything it references (`popup/`, `content/`, `background/`) must live
  together at the directory Chrome loads via *Load unpacked* — and by the time
  detection logic exists, that same tree gains responsibility-oriented directories:
  `scanner/`, `analyzer/`, `detection/`, `risk/`, `models/`, `storage/`.

**Decision:** this build resolves the ambiguity 1.2.2 leaves open by not creating a
separate `src/`. WebSentinel has no non-extension source code — every module that
isn't documentation or a test is either the manifest, an extension entry point
(popup/content/background), or logic that entry point imports. Splitting that into
"extension files" and "source files" would be organizing by a distinction the project
doesn't have, which Lesson 7.3.1 §32–36 names directly as a mistake ("Directory Names
Should Have Meaning," "Mistake: Duplicate Responsibilities").

So:

```text
WebSentinel/                  (repo root)
├── extension/                 ← Chrome "Load unpacked" points here
│   ├── manifest.json
│   ├── popup/
│   ├── report/                 (full-report page, opened from the popup; Copy and Save of its Page Scan Report, since Phase 22)
│   ├── content/
│   ├── background/
│   ├── scanner/
│   ├── analyzer/               (overlay signals, since Phase 8)
│   ├── detection/
│   ├── risk/
│   ├── models/
│   ├── storage/
│   ├── inspect/                (Inspect Mode: press guard, highlights, selection, layers over frames, controller, observation, analysis, the link to its panel, and the panel's page in the browser's side panel; since Phases 13–15, layers since Phase 32, the side panel since Phase 33)
│   ├── warning/                (the blocked-sites warning page, since Phase 17)
│   ├── settings/               (the settings page: blocked sites, since Phase 17; download checks, since Phase 19)
│   ├── downloads/              (the worker's download checks, since Phase 19)
│   ├── models/                 (the activity event, since Phase 20; the report, since Phase 21; page text, since Phase 22)
│   ├── activity/               (what the activity record keeps from a scan or an inspection, since Phase 20)
│   ├── file-check/             (the file check page, its reader and its opener, since Phase 54)
│   ├── dashboard/              (the dashboard page, since Phase 20; its Reports section and the report writers, since Phase 21;
│                                the Page Scan Report and the export controls both pages share, since Phase 22)
│   └── blocking/               (filter-list rulesets and the per-site switch, since Phase 10;
│                                element-hiding stylesheets and data in hiding/, since Phase 11)
├── tools/                     (developer scripts, not loaded by Chrome: the filter-list converter)
├── tests/
├── curriculum/                (course lesson docs, local only — gitignored except README)
└── docs/
    └── decisions/
```

Per Lesson 7.3.1 §27 ("Avoid Creating Directories Too Early") and Lesson 1.2.2's own
rule ("create a directory when there is a meaningful responsibility for it"), each
subdirectory under `extension/` is created in the phase that first puts a real file
in it — not upfront. `tests/` is created when Phase 6 (detection + risk engine) adds
its first test file, since that's the first module worth unit-testing in isolation
from the DOM.

## Pipeline

```text
Webpage DOM
     │
     ▼
scanner/        — collects observations only (no verdicts)
     │
     ▼
(analyzer/)     — interprets observations into signals, if that layer earns its keep
     │
     ▼
detection/      — applies heuristics to signals/observations → Findings
     │
     ▼
risk/           — combines Findings into an overall assessment
     │
     ▼
popup/          — presents a summary to the user
report/         — presents the full scan (read from storage/)
```

Since 2026-10-06 the service worker also keeps each tab's latest scan in
`chrome.storage.session` (`storage/scan-store.js`) for the full-report page.
The popup gets a summary message; the report page reads the record itself.
Both present, and neither scans, scores, or detects. Shapes are in
`docs/models.md` ("Scan record and popup summary").

Since Phase 22 (decision 0015) the same record is also read by the
dashboard, for its Page Scan Report, and by `report/report-export.js`, which
offers that report from the full-report page. Both build it with
`dashboard/report-builders.js` and present it as text, Markdown or PDF;
neither re-scans or re-scores. A dated review of how every part connects, as of
version 1.0.0, is `docs/integration-review.md` (decision 0016). The report's page text (site names, link
text, file names) is prepared by `models/page-text.js` before any format
sees it.

Since Phase 54 (decision 0047) one page keeps the pipeline inside itself:
the file check (`file-check/file-check.html`). A file the person gives it can
reach no other part of the extension, so the page imports the stages as
modules: `file-check/file-reader.js` observes (how the file starts, an
archive's list of files, a fingerprint), the rules in `detection/` produce
Findings (`detection/file-findings.js`), and `file-check/file-check.js`
presents. That last file reads no bytes, which `tests/file-check.test.js`
checks. No risk score: the findings belong to no page. It sends, stores and
records nothing, and needs no permission.

`analyzer/` was listed as optional: Lesson 7.3.1 introduces it conceptually, but the
MVP's detection rules (Lessons 10.5.1–10.5.3) operate directly on scanner output plus
URL/destination analysis (Lessons 10.4.1–10.4.3). It was created in Phase 8, when the
overlay lessons gave it a job: Lesson 10.6.2 computes signals in an analyzer and
leaves the decision to the rule. `analyzer/overlay-analyzer.js` is an ES module run in
the service worker beside `detection/`.

## Tooling

No Node.js/npm build step for the extension itself (Lesson 1.2.1, "Mistake 7").
Plain JavaScript, loaded as-is by Chrome.

**Generated data (decided in Phase 10, decision 0005):** the filter-list
rulesets in `extension/blocking/rules/` are made by
`tools/filter-lists/convert.js` from the lists pinned in
`tools/filter-lists/sources/`, run by hand, with no dependency. The output
and its `conversion-report.json` are committed, so Chrome still loads plain
files, and a reviewer sees what ships. `tests/blocking-rulesets.test.js`
fails if the committed rules aren't exactly what the converter makes from
the committed sources.

**The list of link-shortening services (decision 0038)** is generated the
same way: `extension/detection/shortener-hosts.js` is made by
`tools/shortener-list/convert.js` from PeterDaveHello/url-shorteners'
list, pinned in `tools/shortener-list/sources/url-shorteners.txt`, and
`tools/shortener-list/refresh.js` downloads a newer one on the maintainer's
machine. The extension never fetches it. `tests/shortener-list.test.js`
fails if the committed module isn't exactly what the converter makes from
the committed source. Its licence is in
`extension/detection/LICENSE-shortener-hosts.md`.

**Test runner (decided in Phase 6):** Node's built-in `node:test` and
`node:assert/strict` modules — no npm dependency, no `package.json`, no
test framework to install. `risk/` and `detection/` are pure functions over
plain data with no DOM dependency, so they run directly under Node without
a browser. `scanner/` and `popup/` can't be imported (they're classic
scripts that expect a DOM), so their tests load the real files into a
`node:vm` sandbox with a minimal fake DOM. `tests/helpers/content-script-sandbox.js`
reads the load order from `manifest.json` so it can't drift from what the
browser does. The fake DOM is deliberately not an HTML parser; its header
lists exactly what it handles. `background/service-worker.js` is an ES module,
but it registers a `chrome.runtime` listener as it loads, so
`tests/service-worker.test.js` installs a fake `chrome` global before
importing it. Node runs each test file in its own process, so that fake
doesn't leak into other files. Run the suite with:

```text
node --test "tests/**/*.test.js"
```

Use the glob, not `node --test tests` (no trailing glob/slash makes a
difference either). That shorter form looks like it should work — the
directory exists and contains test files — but it fails in this project's
Node 22 environment with `Cannot find module '.../tests'`, because without
a glob or explicit file list Node's test runner falls through to requiring
`tests` as if it were a module path, rather than scanning it as a
directory. This was verified directly (both forms run side by side, one
passing 10/10, the other failing to resolve) rather than assumed from
Node's docs — see the Phase 6 commit this note was added in.

`tests/` mirrors `extension/`'s module layout (`tests/risk-engine.test.js`
tests `extension/risk/risk-engine.js`) rather than a separate parallel
structure, so a given module's tests are easy to find. Two subdirectories
break that pattern on purpose: `tests/helpers/` (shared sandbox code, not
tests) and `tests/fixtures/` (the smoke-test pages, each both a manual
browser test and the input to its own test file). `tests/serve.js` isn't a
test either: it's the server for those pages, to this machine only
(decision 0018 §3), with its own test. This is a
testing-only dependency on Node, not a build step for the extension itself
— Chrome still loads `extension/` as plain, unbundled JavaScript.

## Manifest permission ledger

Every permission in `manifest.json` must trace to an implemented feature. This file
tracks that trace so a reviewer doesn't have to reverse-engineer it from the manifest
alone.

| Permission | Added in phase | Feature that requires it |
|---|---|---|
| `activeTab` | Phase 12, the popup's blocking summary (decision 0005 §2 and §4, 2026-10-16) | `declarativeNetRequest.getMatchedRules()` is "only available to extensions with the `"declarativeNetRequestFeedback"` permission or having the `"activeTab"` permission granted for the `tabId`". Opening the popup on a tab is expected to grant it, which the Brave check confirms or not. It lasts through the switch's reload, so the popup can count again after it (decision 0051): Chromium keeps it "across same-origin navigations on standard web origins" (`active_tab_permission_granter.cc`). The matches carry a rule, a ruleset, a tab and a time, never an address, so the summary counts by list. Chrome's permissions list shows no warning for it. Not requested: `declarativeNetRequestFeedback`, whose warning is "Read your browsing history." Remove it and the summary says it couldn't count. |
| `declarativeNetRequest` | Phase 10, filter-list blocking (decision 0005, 2026-10-13) | The bundled EasyList and EasyPrivacy rulesets (`blocking/rules/`, declared under `declarative_net_request`) block matching network requests, and the popup's per-site switch adds or removes one `allowAllRequests` dynamic rule (`blocking/site-switch.js`). Chrome's install warning is "Block content on any page." (Lesson 10.15.2 §5). Block and allow rules need no host permissions with it. No `declarativeNetRequestFeedback`: its warning is "Read your browsing history." Remove it and nothing is blocked. |
| `scripting` | Phase 11, element hiding (decision 0006, 2026-10-14) | Registers the two generic hiding stylesheets (`blocking/hiding/generic-*.css`) as content scripts that skip switched-off and exception sites, and inserts a page's site-specific hiding rules (`blocking/hiding/sites.json`) when its content script asks. Chrome's permissions list shows no install warning for it. Host permissions are not added unless Brave refuses without them (decision 0006 §3). Remove it and blocked ads leave empty boxes. |
| `host_permissions: ["<all_urls>"]` | Phase 11, element hiding (decision 0006 §3, 2026-10-16) | `chrome.scripting` needs host access to the pages it styles. Without it, Brave registered the generic hiding stylesheets but applied them to no page, and refused `insertCSS` with "Cannot access contents of the page. Extension manifest must request permission to access the respective host." (Brave check, 2026-10-16). The content scripts' `<all_urls>` match doesn't count. Lesson 10.15.2 §5 measured no added install-warning line alongside that match. **Capability it adds:** tab objects carry `url`, `pendingUrl` and `title` for every tab. **Since Phase 16 (decision 0009 §3, 2026-10-19), pop-up blocking uses it:** the worker reads `pendingUrl` and `url` of a tab opened from another, from when it opens until its first web page loads (at most 30 seconds), and the opener's `url` once. Each is matched against the lists' `$popup` rules in memory and dropped. `tests/service-worker.test.js` fails if a new tab's `title` or `favIconUrl` is read, or if an address reaches storage or the console. Remove it and no element hiding applies, and pop-up blocking can't read the addresses it matches. |
| `sidePanel` | Phase 33, Inspect Mode's panel in the browser's side panel (decision 0026, 2026-11-26) | Inspect Mode's results show in WebSentinel's own page (`inspect/side-panel.html`) in the browser's side panel, beside the page, instead of a panel drawn over the page's right edge (flag F29). The worker sets the inspected tab's panel with `chrome.sidePanel.setOptions()` and switches it off when Inspect Mode stops, and listens to `onClosed`; the popup opens it with `open()` inside the person's press. The manifest names no default side panel, so WebSentinel is in the side panel only for a tab being inspected. Chrome's permissions list shows no install warning for it (read 2026-11-26). Measured in Brave 1.98.62 before building (decision 0026 §2). Remove it and Inspect Mode has nowhere to show a result. |
| `storage` | Summary popup + full report (2026-10-06) | `chrome.storage.session` keeps each tab's latest scan (`storage/scan-store.js`) so the full-report page (`report/report.html`) can show it. Held in memory only; removed when the tab closes, and cleared when the extension reloads or the browser restarts; incognito tabs are never stored. Since Phase 16 (decision 0009 §3) it also keeps, per opening tab, the times of tabs closed as pop-ups and the list that named them, never an address, for the popup's summary. Chrome shows no install warning for `storage` (permissions list, checked 2026-10-06). Remove it and the "Open full report" button has nothing to show. **Since Phase 17 (decision 0010 §5), `chrome.storage.local`** holds the blocked sites and their one setting: hostnames the person typed, nothing else. The worker locks that area to extension pages and itself (`setAccessLevel`, `TRUSTED_CONTEXTS`) at install and every start, so no content script can read or change it. It's never synced. |

Optional permissions (`optional_permissions`), asked for at runtime and
absent until the person grants them:

| Permission | Added in phase | Feature that requires it |
|---|---|---|
| `downloads` | Phase 19, download checks (decision 0012, 2026-10-26) | Granted from "Turn on download checks", on the settings page or, since decision 0051, in the popup's Downloads section, inside the press (`chrome.permissions.request`), and given back by "Turn off" (`remove`); both call `downloads/download-switch.js`. From the popup, the prompt closes the popup, and Allow still grants it (checked with the maintainer, decision 0051 §2.1). With it, the worker listens to `chrome.downloads.onCreated` and `onChanged`, and reads a completed download once with `search()`: its address and file name are reduced to three extensions from the file-type table and dropped (`downloads/download-watch.js`). The popup's "Show in folder" calls `show()`. Never `onDeterminingFilename`, `open`, `cancel`, `pause`, `erase`, `removeFile` or `download`. Chrome's warning is "Manage your downloads.", and the permission covers the whole API (Lesson 10.13.1 §4), which is why it's optional: off by default, the install asks for nothing new, and an update that adds an optional permission doesn't disable the extension (Chrome's permissions reference). The browser asks only the first time, or after a refusal: `remove()` keeps the grant, so turning the checks on again isn't asked about (Chromium's code, decision 0050 §2.2). Without it, `chrome.downloads` is undefined and the popup's Downloads section says the checks are off. |

Update these tables in the same commit that adds a permission to the manifest.

Manifest keys that aren't permissions but change what the extension exposes
(Phase 17, decision 0010; Phase 18, decision 0011):

| Key | Added in phase | What it's for, and what it costs |
|---|---|---|
| `web_accessible_resources`: `warning/warning.html`, `matches: ["<all_urls>"]` | Phase 17, blocked sites (2026-10-20) | The blocked-sites redirect sends a top-frame navigation to this page. A page-initiated click lands there only if the entry covers the page the click came from, so it covers every site (Lesson 10.15.3 §3, measured). **Cost:** any site can load the page, so any site can tell WebSentinel is installed, and frame the page. The page refuses to work in a frame, and the worker answers only its top frame (decision 0010 §2). Static, not `use_dynamic_url`, which dropped the fragment that carries the address. Remove it and a blocked site's click ends on Chrome's error page. |
| `options_ui`: `settings/settings.html`, `open_in_tab` | Phase 17, blocked sites (2026-10-20) | The settings page where the person adds and removes blocked sites. Lesson 10.15.3 §3 measured no install-warning line for it. Remove it and the list can't be edited. |
| `content_scripts` entry with `"world": "MAIN"`: `scanner/notification-request-hook.js`, `<all_urls>`, `document_start`, top frame | Phase 18, notification requests (2026-10-24) | WebSentinel's only script in the page's own JavaScript world. It wraps `Notification.requestPermission()` and `PushManager.prototype.subscribe()` and signals each call with a data-free event, because a wrapper in the isolated world never sees the page's call (Lesson 10.12.1 §6, measured). It reads and records nothing; `scanner/notification-request-observer.js`, in the isolated world, logs when. The reference lists no permission for the key. **Cost** (decision 0011 §3): the page can see the wrapper through `toString()`, which is another way a site can tell WebSentinel is installed, and can dispatch the event itself, which only makes WebSentinel report that page asking. A page calling a fresh copy from a frame, or subscribing from its own service worker, isn't seen. Remove it and the "Asked to show you notifications" finding never appears. |

APIs used without a permission, so they don't appear above:
`chrome.tabs.query()`, `sendMessage()`, `create()`, `get()`, `remove()`,
`onRemoved`, `onCreated` and `onUpdated`, and, from Inspect Mode's side
panel page (Phase 33), `connect()` to its own tab's top frame. Chrome's tabs reference says the
`"tabs"` permission concerns only four `Tab` properties (`url`,
`pendingUrl`, `title`, `favIconUrl`). Host permissions also expose those
four on matching tabs. The service worker reads `id`, `incognito` and
(Phase 9, decision 0004 §4) `openerTabId`, and, for pop-up blocking only,
`url` and `pendingUrl` within the limits in the `host_permissions` row
(decision 0009 §3). It never reads `title` or `favIconUrl`. The popup
reads its own tab's `id` (`query()`) and, after a blocking switch,
`onUpdated`'s `status`, to ask again once the reload has finished
(decision 0051 §3.3).
`declarativeNetRequest.setExtensionActionOptions({ tabUpdate })` adds each
closed pop-up to the badge under the `declarativeNetRequest` permission.
