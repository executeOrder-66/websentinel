# WebSentinel

An explainable browser-security extension. Instead of asking "is this website
malicious?", WebSentinel asks **"what is likely to happen if I click this?"** — and,
after the fact, **"what just happened?"**

It analyzes individual webpage interactions (links, buttons, forms) and produces
plain-language, evidence-backed findings: where an element leads, whether that's
internal or external, whether it opens a new tab, whether it looks download-related —
and why that combination is or isn't worth a second look.

WebSentinel is **not** an antivirus replacement and does not claim to make risky
websites safe. See `docs/decisions/` for the reasoning behind that boundary and
others.

## Status

Built in reviewed phases, each smoke-tested in Brave before it was merged
(`CLAUDE.md` lists them; `docs/phases.md` records each check). Popup ↔
service worker ↔ content script messaging works end to end. The content script runs a full
observation-only page scanner — links, buttons, forms, and iframes — with
zero verdicts, per `docs/models.md`'s Observation contract. Link and form
destinations are parsed, classified (same-origin/cross-origin/special-scheme/
invalid), and checked against a small set of explainable URL structure
heuristics (IP-address hostname, explicit port, long/deep hostname,
punycode, special scheme). Eleven detection rules (`extension/detection/`)
turn link, form, overlay, new-tab, notification and download observations
into explainable `Finding`s:

- suspicious URL structure
- link text that names a different host than the link goes to
- download links whose file name hides a program behind a document-style
  extension (`invoice.pdf.exe`)
- new-tab links that give the opened page a `window.opener` reference back
- forms whose action resolves to unencrypted `http:`: from an `https:`
  page, or from any page when the form declares a password, payment-card
  or one-time-code field
- forms declaring one of those fields whose action resolves to a different,
  unrelated host
- a nearly invisible element that is set to take clicks and is about as
  large as the visible page (a possible click-catching layer), rated higher
  when the browser's own hit test sends a link's or button's click to it
- a new tab opened from the page within a second of a plain press on it
  that wasn't on a link or form control (medium), or was on a link that
  opens in the same tab (low). The finding is built from the timing and
  what was pressed, never from the new tab's address
- the page asking to show notifications (the call behind the browser's
  "wants to show notifications" prompt), saying when: before any click, or
  how soon after a click on what. Medium when it was right after a click on
  an "Allow" button with "to continue", "verify you're human" or "download"
  wording beside it, low otherwise. It says whether the site already has
  permission. Seeing the call takes a small script in the page's own world,
  which the page can detect (decision 0011)
- in Inspect Mode only, an "Allow" button with that wording beside it
  (low; medium when the page asked right after it was pressed). The text is
  read and matched in the page and dropped; only which wording matched is
  kept
- with download checks turned on, a finished download that arrived as a
  program, script, shortcut or disk image where its address or the first
  extension of its name suggested a document, image, audio/video file or
  archive (medium)

It also blocks network requests that match the EasyList (ads) and
EasyPrivacy (trackers) filter lists, bundled as converted Chrome rules, and
hides the page elements those lists name, so blocked ads don't leave empty
boxes (`extension/blocking/`, licence in `LICENSE-filter-lists.md`). The
popup says how many requests each list blocked on the page, and has a
per-site off switch for both. A tab the page opens to an address on
EasyList's pop-up list is closed after it opens, and the popup counts those
too. The tab's request has already been sent by then, so this cleans up
after a pop-up rather than preventing it (decision 0009).

**Blocked sites** (popup → Settings, or "Block <site>" in the popup's
"Blocked sites" for the page you're on, with Undo) is a list of sites you
never want to open. The browser stops a listed site before its request
leaves and shows WebSentinel's warning page instead, with Go back, Open it
once, and Stop blocking this site. A listed site inside another site's frame
is blocked too. You add every entry yourself; WebSentinel never adds one
(decision 0010).

**Download checks** are off until you turn them on, in the popup's Downloads
section or in settings (your browser may first ask you to let WebSentinel
"Manage your downloads"). When a download
finishes, WebSentinel compares the file that arrived with its address and
name. A program where a document, image, audio/video file or archive was
suggested (a link to `video.mp4` that saves `player.exe`, or a file saved as
`report.pdf.exe`) is listed in the popup's Downloads section, with "Show in
folder", and in the page's scan when it started right after a click on that
page. It never opens, cancels or deletes a download, and keeps no file name
or address (decision 0012).

**The file check** (popup or dashboard → Downloads → "Check a file") reads
a file you choose, or drop on its page, on this computer. It says how the
file starts, or how a Mac disk image ends, and reports a document's name on
a program's bytes. For
a ZIP it lists what's inside without unpacking it, and reports a file inside
with a misleading name or a password. For an Office file it reports a macro
project. A ZIP archive joined to the end of a photo or document is found
and listed (decision 0049). It also recognises installers, disk images,
Java and Android apps and scripts
by their contents, and names many everyday kinds of file (decision 0048). It shows the file's SHA-256 fingerprint, which you can search for
on VirusTotal yourself; WebSentinel sends nothing there or anywhere, and
keeps nothing (decision 0047).

**The dashboard** (popup → "Open dashboard") answers "what just happened?":
the scans you ran, the elements you inspected and the findings they
produced, per tab, in a timeline, with this session's download checks and
your settings. It keeps counts and fixed labels only, in memory, no
addresses or page text, and you can clear it (decision 0013). Its Reports
section turns that record into a short report for the session or one tab,
as plain text, Markdown or PDF, to copy or save as a file. WebSentinel
sends it nowhere (decision 0014). A third report, the Page Scan Report,
is one tab's newest scan with its site name and reasons. Text from the
page shows hidden characters as their code and site names as
`example[.]org`, so readers are unlikely to turn them into links
(decision 0015).

**Inspect Mode** (popup → "Inspect an element") lets you point at one element
and see what WebSentinel observes about it: its destination, which of the
page scan's checks match it, and its layout. Presses don't reach the page
while you inspect, so selecting a link or button doesn't activate it. The
results show in the browser's side panel, beside the page, so they cover
nothing; the page is narrower while the panel is open (decision 0026).

Findings are aggregated to one per type. A tested risk engine
(`extension/risk/`) combines them into a bounded 0–100 score with its full
evidence trail. The popup shows a short summary: which page was scanned, the
highest severity found, the score, and one line per finding type. Its
**Open full report** button opens a tab with every finding's reasons, the
page counts, and how the score adds up. The report is kept in session memory
until its tab closes (`storage` permission; never on disk, never for
incognito tabs). That page can copy or save it as the Page Scan Report.

Each phase was smoke-tested in Brave (Chromium-based) on its own fixture
page, and on real sites where one showed the pattern; the first pass was on
2026-09-29 and the latest on 2026-11-01. Brave is the verification browser
for this phase; the code itself targets Chrome's extension platform (see
`docs/decisions/0002-constraint-envelope.md` §1). Each pass, and what it did
not cover, is recorded in `docs/phases.md`.

Deliberately not built: a standalone "external destination" finding, and a
plain "opens a new tab" finding. Both describe ordinary links rather than
evidence; see `docs/models.md`. Not yet done: no rule consumes the button
observations the scanners already collect.

**Version 1.0.6** is 1.0.5 (`docs/release-1.0.5.md`) with nine decisions
since, chief among them the file check, a Settings button and download
switch in the popup, and a blocked address's user name and password left
out of the warning page and the browser's history (`docs/release-1.0.6.md`).
It's checked in Brave, and once in Chrome 158 on macOS (decision 0046), and
installed unpacked. Of the proposal's
23 essential MVP lines, 17 are met and 6 in part (`docs/release-1.0.4.md`;
1.0.0's checklist is in `docs/release-1.0.0.md`).

## Known limitations

The full list, with sources, is in `docs/release-1.0.0.md`. In short:

- **No finding doesn't mean a page is safe.** A finding means one of
  WebSentinel's checks matched, nothing more.
- **Not checked:**
  - what happens inside embedded frames;
  - same-tab navigations;
  - buttons other than "Allow"-style ones (in Inspect Mode).
- **Blocking uses lists bundled with the extension,** updated only by a
  maintainer. A pop-up is closed after it opens.
- **Short links are recognised only by a public list** of link-shortening
  services, bundled and updated only by a maintainer. WebSentinel never
  opens one to see where it leads, and a service missing from the list
  isn't recognised.
- **A page can tell you're inspecting it:** WebSentinel's outlines and its
  layers over frames are on the page, and the page gets narrower. The panel
  itself is beside the page, out of the page's reach.
- **Download checks are off until you turn them on,** and look only at
  finished downloads.
- **The file check reads only a file you give it,** and only what it is,
  never what it does: it doesn't unpack archives (beyond listing a ZIP's
  files) or run anything, so finding nothing doesn't mean a file is safe.
  A file over 256 MB gets no fingerprint. A few kinds aren't recognised,
  such as Apple icons and Safari web archives, and an `.msi` installer
  reads only as "an older Office document or other compound file".
- **Records last one browser session.** Only your blocked sites and
  settings are kept on disk.
- **Checked in Brave, and once in Chrome** (158, on macOS; decision 0046),
  not on other systems.

## Scope (current build pass)

The core MVP (link/button/form scanning → URL and destination analysis →
explainable detection and risk scoring → popup UI), and what decisions 0003
to 0015 added to it: click-catching layers, new tabs after a press,
filter-list blocking and hiding, Inspect Mode, plain-language wording,
pop-up blocking, blocked sites, notification requests, download checks,
the activity record with its dashboard, reports from it, and a report of
a page's full scan. Decisions 0037 and 0038 added another site's frame
over the page and short links, and decision 0047 the file check.

Still deferred (see `docs/decisions/`): the credential hygiene advisor,
pairing same-tab navigations with presses, presses inside iframes, fetching
list updates in the extension, extended and procedural hiding rules,
scriptlets, and blocking or answering notification prompts. Blocking from WebSentinel's own
findings stays out: only the lists and the person's own entries block
anything.

## Constraints

- **Chrome only**, Manifest V3, no MV2 fallback.
- **Local/unpacked install only** — no Chrome Web Store submission in this phase.
- **Local-first**: no browsing activity is transmitted anywhere. No telemetry.
- **Never reads or stores credentials.**
- **Minimum necessary permissions** — every permission in `manifest.json` is
  justified in `docs/architecture.md`'s permission ledger.
- Findings say what was seen, in plain words ("Unusual link address",
  "Asked to show you notifications"), with the evidence each is based on —
  never unqualified "safe" or "malicious" claims (decision 0008).

Full reasoning: `docs/decisions/0001-mvp-scope-decisions.md` and
`docs/decisions/0002-constraint-envelope.md`.

## Development

Load unpacked in Brave, the verification browser for this phase (decision
0002 §1):

```text
brave://extensions → Developer mode → Load unpacked → select extension/
```

The same steps work in Chrome at `chrome://extensions`.

No build step. Plain JavaScript, loaded as-is.

Every stage has automated tests (scanner, detection rules, aggregation,
risk engine, service-worker messaging, and popup), run with:

```text
node --test "tests/**/*.test.js"
```

No npm install needed — this uses Node's built-in test runner. See
`docs/architecture.md` for why (including why the glob is necessary —
`node --test tests` looks similar but does not work).

For the browser smoke test, serve the fixture page and scan it with the
extension loaded:

```text
node tests/serve.js   # serves tests/fixtures/ on localhost:8000 and :8001, to this machine only
# then open http://localhost:8000/smoke-page.html and press Scan Page
# and http://localhost:8000/base-page.html, a page with a <base href>
# and http://localhost:8000/overlay-page.html?case=transparent (one overlay case per address)
# and http://localhost:8000/new-tab-page.html?case=page-wide (one new-tab case per address)
# and http://localhost:8000/clobber-page.html, a page that shadows document's members
# and http://localhost:8000/blocking-page.html (turn Brave Shields off for it first)
# and http://localhost:8000/hiding-benchmark.html (run with blocking on, then off)
# and http://localhost:8000/inspect-page.html (Inspect Mode; ?overlay for the overlay case)
# and http://localhost:8000/popup-page.html (pop-up blocking; Shields off)
# and http://localhost:8000/blocked-sites-page.html (blocked sites, on *.localhost names)
# and http://localhost:8000/notification-page.html (notification requests)
# and http://localhost:8000/download-page.html (download checks)
# and http://localhost:8000/dashboard-page.html (the activity record and dashboard)
# and http://localhost:8000/report-page.html (reports: copy and save)
# and http://localhost:8000/scan-report-page.html (the Page Scan Report)
# and http://localhost:8000/release-page.html (the whole extension, decision 0016)
# and http://localhost:8000/links-page.html?group=internal (Lesson 11.2.1's link cases, one group per address)
# and http://localhost:8000/overlay-states-page.html?case=t1 (Lesson 11.2.2's overlay states, one per address)
# and http://localhost:8000/controls-page.html?case=d01 (Lesson 11.2.3's control states, one per address)
# and http://localhost:8000/forms-page.html?case=a1 (Lesson 11.2.4's form and wording states, one per address)
# and http://localhost:8000/frames-page.html?case=v1 (Lesson 11.2.5's advertisement, frame, navigation and download states, one per address)
# and http://localhost:8000/file-check-page.html (the file check's 13 sample files)
```

Each page lists the output to expect, and its own test asserts the same
under Node: `tests/smoke-page.test.js`, `tests/base-page.test.js`,
`tests/overlay-page.test.js`, `tests/new-tab-page.test.js`,
`tests/clobber-page.test.js`, `tests/blocking-page.test.js`,
`tests/hiding-benchmark.test.js`, `tests/inspect-page.test.js`,
`tests/popup-page.test.js`, `tests/blocked-sites-page.test.js`,
`tests/notification-page.test.js`, `tests/download-page.test.js`,
`tests/dashboard-fixture.test.js`, `tests/report-fixture.test.js`,
`tests/scan-report-fixture.test.js`, `tests/release-fixture.test.js` and
`tests/file-check-page.test.js`.

## Project structure

See `docs/architecture.md` for the directory layout and the reasoning behind it.

## Build plan

This codebase is being built in reviewable phases rather than all at once — each
phase is small enough to read in one sitting before the next is built on top of it.
See `CLAUDE.md` for the current phase status and the review workflow, and
`docs/phases.md` for the full narrative history of each phase.
