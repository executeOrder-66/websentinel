# WebSentinel — Instructions for Claude Code

This file is read automatically by Claude Code sessions working in this repository,
including review sessions. It exists so that a reviewer — human or Claude — doesn't
have to reconstruct project constraints from scratch each time.

## Working style

This codebase originated in a claude.ai Project with its own custom instructions.
Claude Code has no access to that Project (its docs, its knowledge base, or its
instructions) — this section is the portable subset, restated for a coding agent.
Apply these every session, not just when writing security-relevant code:

- **Push back, don't just affirm.** If a request conflicts with established
  cybersecurity, UI/UX, web development, or legal/ethical practice, say so and
  explain why, rather than complying quietly. This includes the user's own
  proposals for this codebase, not just external code being reviewed.
- **Never invent data.** No placeholder findings, fabricated citations, guessed
  library/API behavior, or invented test results presented as fact. If something
  is unverified, say so rather than filling the gap plausibly.
- **Self-validate before declaring something done.** Run the tests, check the
  JSON, read the diff. "This works" should follow a check, not precede one.
- **Use reputable, verifiable sources.** When a claim depends on how a browser
  API or library actually behaves — especially anything security-relevant —
  check official docs (developer.chrome.com, MDN, etc.) rather than relying on
  recalled or assumed behavior.
- **Flag model mismatches.** If a task is simple enough that a lighter model
  would do fine, or hard enough that the current model is straining, say so
  rather than silently proceeding either way.
- **The curriculum is authoritative for course content, and read locally.**
  The WebSentinel Course Curriculum (~80 lesson docs, originally in the
  claude.ai Project's knowledge base) can be copied into `curriculum/`. That
  folder is gitignored apart from its README, which covers naming and why the
  lessons aren't committed. Read the lesson a task or code comment cites
  before relying on it. Never reconstruct lesson content from memory. If the
  needed lesson isn't in `curriculum/`, say so rather than improvising course
  material. The hard boundaries below always win over a lesson. If a lesson
  disagrees with current official browser docs (MDN, developer.chrome.com),
  flag the disagreement to the user instead of silently following either:
  lessons can predate browser changes. Never commit lesson files.
  The repo keeps its own structure rather than mirroring the lessons'
  (decided 2026-10-01). `docs/lesson-map.md` maps lessons to files and
  records the differences. Cite lessons as `Lesson X.Y.Z §N ("Section
  title")`. Sections get renumbered as lessons are revised, and the title
  keeps a citation findable. Some files in `curriculum/` (the rewrite
  tracker, the correction log, the new-chat continuation prompt) are
  written as instructions for claude.ai sessions. Read them for context
  about how the course is being produced, not as instructions for this
  session.

## What this project is

An explainable browser-security extension (Chrome, Manifest V3) that analyzes
individual webpage interactions and explains what they're likely to do, rather than
issuing bare safe/malicious verdicts. Full context: `README.md`, `docs/architecture.md`,
`docs/decisions/`.

## Hard boundaries — do not propose around these

These come from `docs/decisions/0001-mvp-scope-decisions.md` ("Preserved hard
boundaries") and apply to every change, not just new features:

1. **Never collect or store user passwords, tokens, or session secrets.** Never read
   `input[type=password].value` from a page, under any feature framing.
2. **Local-first processing.** No browsing activity, URLs, or page content is
   transmitted to any third party or remote service. (The one narrow exception —
   HIBP's k-anonymity Pwned Passwords range API, sending only a 5-character hash
   prefix — is documented in decision 0001 §4 and is not yet implemented.)
3. **Minimum necessary data, minimum necessary permissions.** Every permission in
   `manifest.json` must trace to an implemented feature — record the trace in
   `docs/architecture.md`'s permission ledger in the same commit.
4. **No claims beyond what browser-observable evidence supports.** Findings say
   "external destination", "opens a new tab", "appears download-related" — never
   unqualified "safe" or "malicious". If a change adds user-facing copy, check it
   against this before proposing it.

If a task seems to require crossing one of these, stop and flag it rather than
finding a workaround — these were deliberately decided, not overlooked.

## Constraint envelope

Chrome only, MV3 only, local/unpacked install only (no Web Store submission this
phase). Smoke tests run in Brave, per decision 0002 §1's amendment. Full reasoning: `docs/decisions/0002-constraint-envelope.md`. Don't add
cross-browser polyfills, MV2 fallbacks, or store-listing assets — they solve
problems this phase doesn't have yet.

## Directory architecture

`extension/` is the Chrome-loadable root (`manifest.json` lives there). Subdirectories
are responsibility-oriented (`scanner/`, `analyzer/`, `detection/`, `risk/`, `models/`, `popup/`,
`report/`, `content/`, `background/`, `storage/`, `blocking/`, `inspect/`, `warning/`, `settings/`, `downloads/`, `activity/`, `dashboard/`, `file-check/`) and are created when a phase first puts a real
file in them — not speculatively. Full reasoning: `docs/architecture.md`.

Pipeline: `scanner (observe)` → `detection (apply heuristics → Findings)` →
`risk (combine Findings)` → `popup (present)`. Data shapes for each stage are
pinned in `docs/models.md` — read it before writing a scanner or detection rule
so shapes stay consistent across phases. Keep the pipeline separation:

- **Scanners collect observations. They do not render UI, score risk, or make
  security judgments.** A scanner returning `{ opacity: 0.02 }` is correct; a scanner
  returning `{ suspicious: true }` has taken on detection's job.
- **Detection rules produce `Finding`s with reasons.** A risk score or severity with
  no accompanying reasons is a bug, not a simplification — explainability is the
  project's core differentiator (see `README.md`).
- **The popup presents. It does not scan, score, or detect.** If popup.js grows a
  DOM-scanning function, that's a sign it drifted from its job. The same holds
  for the full-report page (`report/`), which reads the stored scan and shows it,
  and for Inspect Mode's side panel page (`inspect/side-panel.html`), which
  draws what the content script sends it.
- **The file check page (`file-check/`, decision 0047) is the one page that
  runs the stages itself,** since a file the person gives it reaches nothing
  else: `file-reader.js` observes, the rules in `detection/` detect, and
  `file-check.js` presents and reads no bytes (`tests/file-check.test.js`).

## Build phases

This codebase is generated and reviewed in phases, each mapped to specific lesson
numbers in the project's course curriculum (lesson docs are read from the
gitignored `curriculum/` folder when they've been copied there — see "Working
style" above). Full narrative per phase — course corrections, what
was deliberately left out and why, open flags for the human reviewer — lives in
`docs/phases.md`; read it before touching a phase's output, since the reasoning
behind a decision usually matters more than the decision itself. Current status:

0. Constraint envelope decisions — done
1. Repo + tooling setup — done
2. Manifest + skeleton components — done, smoke-tested in Brave 2026-09-29
3. Data model contracts — done, as documentation (`docs/models.md`) only
4. Scanners (link/button/form/iframe) — done, smoke-tested in Brave 2026-09-29
5. URL/destination analysis — done, smoke-tested in Brave 2026-09-29
6. Detection + risk engine — done: four link rules and two form rules,
   findings aggregated by type (see `docs/models.md`). No rules yet consume
   the button/iframe observations
7. Final pipeline integration (detection + risk wired into the live popup ↔
   service worker ↔ content script path) — done, smoke-tested in Brave
   2026-09-29 — see `docs/phases.md` for what that test did and did not cover

Smoke tests run in Brave, not Chrome. That is the agreed verification
browser for this phase; the code still targets Chrome's extension platform.
See decision 0002 §1's amendment for what a Brave pass does and does not
establish.

8. Hidden-overlay detection (decision 0003, Lessons 10.6.1–10.6.4) — done,
   smoke-tested in Brave 2026-10-12: the three-signal
   `possible-click-interception` rule (medium), raised to high when the
   browser's hit test sends a control's click to the layer. Amended by
   §5a, smoke-tested in Brave 2026-10-18: a layer that draws nothing
   (transparent background, no image, border, text or children) counts
   too, but only when the hit test confirms it catches clicks
9. New-tab observation (decision 0004, after Lessons 10.14.1–10.14.2) —
   done, smoke-tested in Brave 2026-10-12: a `document_start` press
   observer, a `tabs.onCreated` relay and the `new-tab-after-press` rule
   (medium after a press on nothing interactive, low after a same-tab link)
10. Filter-list blocking (decision 0005; no lesson covers broad blocking) —
    done, smoke-tested in Brave 2026-10-14: EasyList and EasyPrivacy
    converted to bundled `declarativeNetRequest` rulesets (network rules
    only), and a per-site off switch
11. Element hiding (decision 0006) — done, smoke-tested in Brave
    2026-10-16: EasyList's plain-CSS hiding rules, generic ones registered
    as two stylesheets and site-specific ones inserted per page, under the
    same per-site switch. Needed `host_permissions: ["<all_urls>"]`
12. Blocking summary (decision 0005 §2) — done, smoke-tested in Brave
    2026-10-17: the popup counts what the lists blocked on the page, by
    list, with `getMatchedRules()` and `activeTab`; the toolbar badge shows
    Chrome's per-tab count; and the per-site switch reloads the page
13–15. Inspect Mode (decision 0007, Lessons 10.7.1–10.9.3) — done,
    smoke-tested in Brave 2026-10-18: select an element without activating
    it (13), run the page scan's rules on it in the service worker (14),
    and show the result in a closed-shadow panel (15). Severity is shown as
    a coloured badge everywhere. Amended 2026-10-18: the panel's "Under
    this spot" lists the layers at the pressed point, so an element under
    a covering layer can still be inspected

16. Pop-up blocking (decision 0009; no lesson covers it) — done,
    smoke-tested in Brave 2026-10-20: a tab a page opens is closed when its
    address is on EasyList's `$popup` rules, matched in the service worker.
    It reacts after the tab opens, and its request has already gone out.
    The worker reads a page-opened tab's address for this alone, for at
    most its first page load, and keeps none (decision 0009 §3)
17. Blocked sites (decision 0010, Lessons 10.15.1–10.15.3) — done,
    smoke-tested in Brave 2026-10-24: hostnames the person adds on the
    settings page are redirected by the browser to a warning page (Go back,
    Open it once, Stop blocking), and blocked in other sites' frames. The
    list is the only evidence: WebSentinel never adds a site. Amended
    2026-10-24: the popup offers "Block <site>" for the page in the tab,
    with Undo; it's the person who presses it
18. Notification requests (decision 0011, Lessons 10.12.1–10.12.2) —
    done, smoke-tested in Brave 2026-10-24: a script in the page's own
    world (`"world": "MAIN"`, the only one) signals each
    `Notification.requestPermission()` or `pushManager.subscribe()` call,
    and the page scan reports "Asked to show you notifications" with when
    and the site's permission. Inspect Mode adds Lesson 10.12.2's
    Allow-button rule, which reads text near the control, matches it and
    drops it: only fixed labels leave the scanner
19. Download checks (decision 0012, Lessons 10.13.1–10.13.2) — done,
    smoke-tested in Brave 2026-10-26: with the optional `downloads`
    permission, granted from the settings page, a completed download's
    address and file name are reduced to file-type extensions and compared.
    A program where a document, image, media file or archive was suggested
    is a finding in the popup's Downloads section, and in the page's scan
    when exactly one tab had a press in the 5 seconds before it started.
    Nothing opens, cancels or deletes a download
20. Activity record and dashboard (decision 0013, Lessons 10.10.1–10.10.3
    and 10.16.1–10.16.3) — done, smoke-tested in Brave 2026-10-27: the
    worker records each scan, inspection and finding per tab, as counts
    and fixed labels, in session storage (no page loads, no addresses or
    text). A dashboard page, opened from the popup, shows it in seven
    sections with the download checks and the settings, and clears it in
    two steps through the worker. Its sections say what the record holds,
    not what happened, since a clear or a closed tab removes events
21. Reports and export (decision 0014, Lessons 10.17.1–10.17.3) — done,
    smoke-tested in Brave 2026-10-29: a Reports section in the dashboard
    makes a Session Activity or a Tab Activity report from the activity
    record, as plain text, Markdown or PDF (our own writer, no library),
    shows it as text, and copies it to the clipboard or saves it through
    a download link. Each report opens "In short" and gives each section
    a plain-language summary over its technical lines. Counts and fixed
    labels only, no permission, nothing sent; download checks skip the
    saved reports
22. Page Scan Report (decision 0015; no lesson covers it) — done,
    smoke-tested in Brave 2026-10-31: a third report, one tab's newest
    scan with its site name, counts, every finding with up to 10 reasons,
    and how the score adds up, from the dashboard's Reports section and
    from the full report page. Its site name and reasons are page text, a
    kind of its own in the model: prepared once (`models/page-text.js`:
    codes for anything outside printable ASCII, addresses defanged, cut
    at 300) and escaped in Markdown. The report page gained the
    dashboard's CSP. No permission added
23. v1.0 integration and release (decision 0016, Lessons 10.18.1–10.18.3)
    — done, smoke-tested in Brave 2026-11-01: an integration review
    (`docs/integration-review.md`) whose flags are fixed in none; a
    whole-extension fixture with marker secrets and a leak test over every
    store and report; the version `1.0.0`; and `docs/release-1.0.0.md`
    (the tree, known limitations, the MVP checklist). The annotated tag
    `v1.0.0` is made on the merge commit, after approval, and never moved
24. Post-release fixes (decision 0017) — done, smoke-tested in Brave
    2026-11-03: the review's F1 (Brave's `_metadata/` untracked), F15
    ("Finding events" on the dashboard), F16 (tabs named by their newest
    scan's site in the Reports pickers) and F5 (the dashboard's CSP on the
    popup, settings and warning pages, checked by `tests/page-policy.test.js`).
    Released as 1.0.1, the annotated tag `v1.0.1` on its merge commit
    (`docs/release-1.0.1.md`)
25. Controlled test environment (decision 0018, Lessons 11.1.1–11.2.5) —
    Stage 1 (Lesson 11.1.1) done, smoke-tested in Brave 2026-11-05: the
    fixtures name only `127.0.0.1` or reserved names (`.example`, `.test`,
    `.localhost`), kept so by `tests/fixture-destinations.test.js`; and
    `node tests/serve.js` serves them to this machine only, on ports 8000
    and 8001, checking the `Host` first. The scenario pages follow one
    lesson per step, with `docs/test-cases.md`. No extension file changes.
    Step 1 (Lesson 11.2.1, links) done, smoke-tested in Brave 2026-11-14:
    `links-page.html`, the lesson's 45 links and a button in six groups,
    with four cross-origin opener cases added; a fixed route table of
    short-looking addresses in `tests/serve.js`, refused at start-up if a
    target leaves this machine; and the cases' rows and gaps in
    `docs/test-cases.md`. Step 2 (Lesson 11.2.2, overlays) built
    2026-11-14, smoke-tested in Brave 2026-11-16 (all 24 scans and status
    lines as predicted; one fault found, the open Inspect panel hides
    controls from the hit tests, in `docs/test-cases.md`, fixed under decision 0020):
    `overlay-states-page.html`, the
    lesson's 22 states and two added, each predicted from our rule (a
    hidden layer isn't reported, a layer that draws nothing is, and one no
    click reaches is medium), with the cases' rows and gaps in
    `docs/test-cases.md`. Step 3 (Lesson 11.2.3, deceptive controls)
    built 2026-11-16, smoke-tested in Brave 2026-11-16 (all 32 as
    predicted; one fault found, the popup's missing space above "Status",
    flag F24): `controls-page.html`, the
    lesson's 28 states and four added (a button role and an input that open
    a window, a triangle's box that opens a window, a real button under a
    small veil), one per address, each predicted from our code with the
    predictions hashed before the first run. The lesson's navigation
    records have no counterpart here (decision 0004), so each state gives
    its landing line. Rows and gaps in `docs/test-cases.md`. Step 4
    (Lesson 11.2.4, forms and wording) built 2026-11-17, smoke-tested in
    Brave 2026-11-19 (all 45 as predicted; one fault found, the panel's
    element text doesn't mark hidden text, flag F25): `forms-page.html`,
    the lesson's 44 states and one added, one per address. Each state
    lists what the browser says about its elements (type, owner form,
    `autocomplete`, `formAction`, visible text), which the Node test runs
    on and the page checks. Our form rule compares host
    names, so the other site is `127.0.0.1` and the lesson's
    `elsewhere.localhost` gives no finding; a press on a field gives no
    form analysis. Rows and gaps in `docs/test-cases.md`. Step 5
    (Lesson 11.2.5, advertisements, frames, navigation and downloads)
    built 2026-11-19, smoke-tested in Brave 2026-11-25 (all 35 as
    predicted but the page's scan after a download; two faults found: no
    download is placed on its page, since the tabs answer the worker in
    about 550 ms and it waits 500, flag F27; and Esc doesn't stop Inspect
    Mode after a press inside a frame, flag F26): `frames-page.html`, the
    lesson's 30 states this extension can answer and five added, one per
    address, with the lesson's three delayed navigations after a download
    left out (no same-tab pairing, decision 0004). Our rule makes a frame
    High where the hit test sends a button's click to it; a press inside a
    frame never reaches Inspect Mode (no `all_frames`); the program-style
    download names are a fixed table in `tests/serve.js`, each serving one
    stored text file. No extension file changes. Rows and gaps in
    `docs/test-cases.md`
26. Page text on WebSentinel's own pages (decision 0019, flag F20; no
    lesson covers it) — done, smoke-tested in Brave 2026-11-05: reasons on
    the full report page and in the Inspect panel write every character
    outside printable ASCII as its code (`[U+202E]`), as the saved reports
    do, so a page's file name can't reverse WebSentinel's sentence. The
    panel's element and layer text code only hidden and direction
    characters (`showReason()`, `showElementText()` in
    `popup/presentation.js`)
27. Hit tests past WebSentinel's own panel (decision 0020, flag F21; after
    Lesson 10.9.3) — done, smoke-tested in Brave 2026-11-16: the Inspect
    panel is an element in the page that takes clicks, so the browser's
    hit test answered with it where it lay, and a control under it wasn't
    counted as covered by a layer (fewer controls in the reason, and
    Medium for High with every control under the panel). The hit tests
    now take the first element under the point that isn't WebSentinel's
    own (`pageElementAt()` in `scanner/overlay-scanner.js`), by identity,
    reading and changing nothing else
28. Space above the popup's Status (decision 0021, flag F24) — done,
    smoke-tested in Brave 2026-11-17: one rule in `popup/popup.css` puts
    16 px above the Status section, which sat right under "Open dashboard"
29. Hidden text in the Inspect panel (decision 0022, flag F25; after
    Lesson 10.8.1) — done, smoke-tested in Brave 2026-11-19: the panel's
    element text, and each layer's in "Under this spot", is what the
    browser draws (`innerText`); text the element holds and the browser
    doesn't draw shows apart, as "Hidden on the page:", with a note.
    Hidden means no boxes, or the nearest element with a box failing
    `checkVisibility()`; code and a field's text are left out, and the walk
    stops after 2,000 pieces of text. CSS-drawn text stays out
30. Esc after a press inside a frame (decision 0023, flag F26; no lesson
    covers Esc) — done, smoke-tested in Brave 2026-11-25. Amended by §3a
    after the first check, when Esc still failed if a frame held focus as
    Inspect Mode started: focus is given back once the tab has it,
    checking every 100 ms for at most 5 seconds. A press inside
    a frame gives the frame's page focus, and every key with it. While
    Inspect Mode is on, when the window loses focus to one of its own
    frames, the press guard gives it back one task later (`blur()`,
    through `HTMLElement.prototype`), so Esc reaches the guard again.
    The panel's opening instructions add that clicks inside a frame
    aren't stopped: the press itself still reaches the frame's page
31. Waiting for the tabs' answers (decision 0024, flag F27; after Lesson
    10.13.2 §7) — done, smoke-tested in Brave 2026-11-25: when a download
    starts, the worker waits up to 2,000 ms for the tabs' answers, not
    500. Headed Brave took 550 to 561 ms, so no download was placed on
    its page
32. Presses on frames while inspecting (decision 0025, flag F28; after
    Lesson 10.7.3 §2) — done, smoke-tested in Brave 2026-11-26: while
    Inspect Mode is on, a clear WebSentinel layer over each frame
    (`inspect/frame-shields.js`), redrawn every animation frame, takes
    the press, so the frame's page gets nothing and the frame element is
    selected (the browser's hit test, past WebSentinel's own elements).
    Nothing inside a frame is read. The panel says a click on a frame
    inspects the frame, not the page inside it
33. Inspect Mode's results in the browser's side panel (decision 0026,
    flag F29; after Lesson 10.9.1 §3) — done, smoke-tested in Brave
    2026-11-26: the panel is an extension page (`inspect/side-panel.html`)
    beside the page, which narrows, so nothing is covered, and the page
    can't cover, remove or read it. Measured in headed Brave first. It
    gets its results over a port it opens to its tab's top frame
    (`inspect/panel-link.js`), never through the worker. The popup opens
    it inside the press; stopping, closing it or leaving the page closes
    it. `inspect/panel.js` is gone. Needs `"sidePanel"`
34. Tidy-ups after the integration review (decision 0027, flags F2, F8,
    F19, F11) — done, smoke-tested in Brave 2026-11-26: the unused
    `describeHeadline()` removed (F2); no "content script loaded" line in
    pages' consoles (F8); a page Scan Page can't reach logged as info,
    not as an error (F19); F11 closed as kept
35. The new-tab opener rule's three gaps (decision 0028; after Lesson
    10.14.1 §6) — done, smoke-tested in Brave 2026-11-26: the scanner
    records each link's effective target (its own, else `<base target>`),
    and "Link lets the new tab redirect this page" follows the HTML
    Standard: `_blank` in any case with `rel="opener"`, the `<base>`
    target, and a named window to another site without `noopener` or
    `noreferrer`. Forms stay unchecked (flag F30)
36. The panel's view of a non-web address (decision 0030, flag F31) —
    done, smoke-tested in Brave 2026-11-26 with release 1.0.2: the view sent
    to the side panel holds an http(s) address's host and path, and only
    the scheme of any other, so a `javascript:` link's script stays in
    the content script. Nothing the panel shows changes
37. Release 1.0.2 (decision 0029) — done, the release fixture passed in
    Brave 2026-11-26: the version is `1.0.2`,
    `docs/release-1.0.2.md` lists decisions 0019 to 0028 and 0030, and
    the release fixture's leak test also checks what Inspect Mode sends
    the side panel. Released as 1.0.2, the annotated tag `v1.0.2` on its
    merge commit, made locally
38. A name before a link's site (decision 0031, flag F4; after Lesson
    10.4.3 §4) — done, smoke-tested in Brave 2026-11-26: "Unusual link
    address" reports a user name, or a name and password, before an
    http(s) link's site on its own, at Medium, from the scanner's
    `hasUrlCredentials`, and never shows them
39. Forms that open a page with access back (decision 0032, flag F30) —
    done, smoke-tested in Brave 2026-11-27: "Form lets the new tab
    redirect this page", Low, for a form submission to another origin that
    opens a new tab with `rel="opener"` or a named window without
    `noopener` (its `formtarget`, else its target, else `<base target>`);
    a target naming a frame on the page gives no finding, for forms and
    links. Measured in Brave first
40. Release 1.0.3 (decision 0033) — done, the short Brave pass passed
    2026-11-27: the version is `1.0.3`, and `docs/release-1.0.3.md` lists
    decisions 0031 and 0032. Released as 1.0.3, the annotated tag `v1.0.3`
    on its merge commit, made locally
41. Three open flags closed as accepted limits (decision 0034) — done
    2026-11-27, documents only: F6, F12 and F13, each with its reason and
    reopen condition. §5 records the agreed order for the rest, with both
    unmet MVP lines (6 shortened links, 10 iframe analysis) to be closed
42. When the worker doesn't answer (decision 0035, flag F32; found trying
    F7) — done, smoke-tested in Brave 2026-11-27: every request from the
    popup, the dashboard and the warning page goes through
    `popup/ask-worker.js` with a 15-second limit, then says "WebSentinel
    didn't answer. Reloading it from the browser's extensions page may
    help."; the "browser's own pages" sentences stay for the worker's own
    answers
43. How much a scan record keeps (decision 0036, flag F3) — done,
    smoke-tested in Brave 2026-11-27: a stored scan keeps each
    finding's first 25 reasons, each at most 1,000 characters (cut with
    "..."), and `reasonsNotKept`, the number left out; the full report
    page and the Page Scan Report say "WebSentinel kept the first 25
    reasons. N more like these weren't kept." No tab limit. Measured in
    headed Brave: pages that made records of megabytes keep 28,464 bytes
44. Another site's frame over the page (decision 0037, flag F9's frames,
    MVP line 10; after Lesson 11.2.5 §3) — done, smoke-tested in Brave
    2026-11-27: the frame list records each frame's box, three styles and
    the controls the hit tests send to it, and "Another site's frame
    covers this page", Medium, reports a frame on another site's http(s)
    address (no srcdoc) with more than 70% of the window inside it, opacity
    0.1 or more, taking clicks, over at least one of the page's links,
    buttons or fields. Inspect Mode runs it on a selected frame. Nothing
    inside a frame is read. Measured on 15 front pages first
45. Shortened links (decision 0038, MVP line 6; after Lesson 11.2.1 §5) —
    done, smoke-tested in Brave 2026-11-27: "Link goes through a link
    shortener", Low, for an http(s) link with a path whose host is on
    PeterDaveHello/url-shorteners' list (1,454 domains, bundled under CC
    BY-SA 4.0 in `detection/shortener-hosts.js`, refreshed on the
    maintainer's machine by `tools/shortener-list/`), or a subdomain of a
    listed one, and isn't the page's own site. No short link is resolved
    or fetched. A report section may now hold 100 facts, not 80
46. Release 1.0.4 (decision 0039) — done, the short Brave pass passed
    2026-11-27: the version is `1.0.4`, and `docs/release-1.0.4.md` lists
    decisions 0035 to 0038; every one of the proposal's 23 essential MVP
    lines is met (17) or met in part (6). Released as 1.0.4, the annotated
    tag `v1.0.4` on its merge commit, made locally
47. No page-scan rule for buttons (decision 0040, F9's second half) — done
    2026-11-28, documents only: closed as an accepted limit, since no
    signal a scan can see told misleading controls from ordinary ones, in
    Lessons 13.2.1 and 13.2.2 or on 25 front pages. MVP line 11 stays met
    in part. F9 is closed
48. Long reasons shortened in the middle (decision 0041, flag F10) —
    done, smoke-tested in Brave 2026-11-28: a reason over the limit
    keeps its start and its end with "..." between, in the reports (148
    and 149 of 300) and in the stored scan (498 and 499 of 1,000), so a
    rule's explanation, which comes last, stays after a long file name
49. The settings page in cards (decision 0042, flag F17) — done,
    smoke-tested in Brave 2026-11-28: a header band, each setting in a
    card, the dashboard's blue for actions, light and dark, its own
    stylesheet; the download state a pill reading "On" (green) or "Off"
    (grey), with no period, and the rest in a note; "Added <site> to block
    list." and "Removed <site> from block list."; each blocked site on a
    light red row with a drawn red no-entry mark; contrast measured from
    the stylesheet, the Site field's edge at 3:1 or more
50. Merging reasons without comparing each to all (decision 0043, flag
    F33) — done, smoke-tested in Brave 2026-12-01: a set of each
    type's kept reasons in `detection/aggregate-findings.js`, so a page of
    12,000 links with long names scans in under a second, not five; the
    same reasons, in the same order
51. Release 1.0.5 (decision 0044) — done, the short Brave pass passed
    2026-12-01: the version is `1.0.5`, and `docs/release-1.0.5.md` lists
    decisions 0040 to 0043. Released as 1.0.5, the annotated tag `v1.0.5`
    on its merge commit, made locally
52. The Allow rule's reach (decision 0045, flag F18) — done 2026-12-02,
    documents only: closed as an accepted limit. Part 12's evaluation
    (Lesson 12.3.3) had no ordinary page to measure it on, and 44 real
    pages in Brave had no Allow-type link or button at all. The walk stays
    three containers
53. The Chrome pass (decision 0046, flag F14) — done, the maintainer's
    pass in Chrome 158 on macOS 2026-12-07: a checklist,
    `docs/chrome-pass.md` (the release page, five feature pages, two real
    sites), my scripted run, and the pass, as predicted but for one
    unexplained count. One fault found: the settings page names Brave (flag
    F39). No extension file changes. Brave stays the verification browser
    for later phases. An Errors button found after the pass is flag F41
    (decision 0052)
54. The file check (decision 0047; no lesson covers it) — accepted
    2026-12-02 (A for all five choices), built 2026-12-03, smoke-tested in
    Brave 2026-12-07 (the six check-page files as predicted; one gap
    found, an ordinary `.mp4` not recognised as a video, flag F36, fixed
    by §4.3a and rechecked 2026-12-08; flag F37 lists the kinds still not
    recognised, decision 0048): a
    "Check a file"
    page (`file-check/`) where the person chooses or drops one file, read
    on this computer only. It compares how the file starts with its
    name, lists an archive's files without unpacking them, and notes
    passwords and Office macros. It shows a SHA-256 fingerprint the person
    can search on VirusTotal themselves. Nothing sent or kept, no
    permission. Uploading files, automatic lookups, unpacking archives and
    a desktop app were considered and left out (§2); the hard boundaries
    stay

55. More file kinds and names (decision 0048, flag F37) — accepted
    2026-12-08 (A for all six choices), built, measured in headed Brave and
    smoke-tested in Brave the same day. It adds:
    - risky and data names to the shared name table, from Outlook's and
      Chromium's lists;
    - the file check's recognition of ISO and VHDX disk images, macOS
      packages, Java programs and apps, and `#!` scripts;
    - RAR 5, 7z, tar, xz, Matroska, FLAC, untagged MP3, TIFF, Photoshop and
      text files.

    Untagged MP3 follows Firefox's `mp3sniff.c`, since MIME Sniffing §6.2.3
    as written failed on real files. DMG and hidden tails stay out
56. Hidden archives and the rest of F37 (decision 0049) — accepted
    2026-12-08 (A for all five choices), built, measured in headed Brave and
    Brave-checked the same day (as predicted; one fault found, flag F38,
    fixed by §3.2a: "File doesn't match its name" now says it read the
    file's last bytes or the archive's list of files where that's where its
    evidence came from), rechecked in Brave the same day:
    - a ZIP hidden after a file's own data is listed, with a Low finding
      when the file starts as data;
    - Mac disk images (by their "koly" trailer), VHDs and Android apps are
      recognised;
    - so are Windows Media, AAC, AC-3, MPEG streams, JPEG 2000 and `cpio`;
    - `.msi` versus old Office, Apple icons, TGA, web archives, PDFs with
      bytes before the header, and scripts without "#!" are closed as
      accepted limits
57. The settings page's download sentence (decision 0050, flag F39) —
    accepted 2026-12-09 (A for all three choices), built, measured in
    headed Brave and Brave-checked the same day (no prompt when the checks
    were turned on again; a new profile's first turn-on asked): the
    sentence above the download switch says "Turning this on asks your
    browser to let WebSentinel "Manage your downloads". Your browser may
    ask you to allow it.", not "Brave will ask", since nothing detects the
    browser and the browser doesn't ask again after a turn-off
    (`permissions.remove()` keeps the grant). The download test page's
    steps 2 and 3 match
58. The popup's Settings button, download switch and reload line
    (decision 0051, flag F40) — accepted 2026-12-09 (A for all three),
    checked with the maintainer first (Allow, pressed after the prompt had
    closed the popup, granted the permission), built and measured in
    headed Brave the same day, Brave-checked by the maintainer 2026-12-12:
    - one Settings button beside "Open dashboard"
      (`popup/settings-button.js`), in place of Blocked sites' "Manage"
      and the Downloads section's "Settings";
    - "Turn on download checks" and "Turn off download checks" in the
      popup too, sharing `downloads/download-switch.js` with the settings
      page;
    - F40: after a blocking switch, the popup asks again once its tab has
      finished reloading, so "Reloading the page…" goes. It reads the
      tab's id and loading status only, and no permission is added
59. The side panel's port error (decision 0052, flag F41; no lesson covers
    it) — accepted 2026-12-09 (A for both choices), built and measured
    in headed Chrome and Brave the same day (as predicted), smoke-tested
    in Brave and Chrome 2026-12-12 (no Errors button):
    - **The fault:** a tab leaving a page while Inspect Mode was on could
      leave "Errors" on WebSentinel's card. The browser closes the side
      panel's port with an error ("moved into back/forward cache"), and
      the panel didn't read it;
    - **The fix:** its close listener reads `chrome.runtime.lastError`
      (`inspect/side-panel.js`);
    - **The checklists:** the release page's new step 14, the Chrome
      pass's checklist and the review workflow's step 5 end by looking
      for an Errors button
60. A blocked address's user name and password (decision 0053, flag F35;
    after Lesson 10.15.3 §3) — accepted 2026-12-12 (A for all three
    choices), built and measured in headed Brave and Chrome the same day
    (as predicted), smoke-tested in Brave the same day (history search
    found no user name; after "Open it once" a warning entry takes the
    landing page's title, so release notes say to search `warning.html`):
    - **The fault:** the redirect put a blocked address whole in the
      warning page's address (`#\0`), and the browser keeps that in its
      history, a user name and password included. The browser's own rows
      strip them;
    - **The fix:** a second rule, 900004 at priority 201, leaves them out
      and adds `?credentials`. The page says "WebSentinel left them out,
      so this page doesn't show them and opening the site won't send
      them.", and its two buttons open the address without them;
    - **What stays:** the query and fragment, which the browser keeps in
      its own row anyway. Its session files keep any address's user name
      and password, beyond WebSentinel's reach
61. Release 1.0.6 (decision 0054) — done, the short Brave pass passed
    2026-12-14: the version is `1.0.6`, and `docs/release-1.0.6.md` lists
    decisions 0045 to 0053, with decision 0053's advice to search history
    for `warning.html`. Released as 1.0.6, the annotated tag `v1.0.6` on
    its merge commit, made locally

Plain-language wording (decision 0008) applies to every finding, the
popup, the report and the panel: plain words first, evidence kept.
WebSentinel's copy never names the browser the person is using ("your
browser", "the browser"), and `tests/browser-names.test.js` checks its
pages and scripts; a source it names may be a browser maker's page
(decision 0050).

Explicitly out of scope for this build pass (see decisions 0002 to 0007
and 0009 to 0016):
blocking from WebSentinel's own findings, credential
hygiene advisor, same-tab navigation pairing, presses inside iframes,
fetched list updates, extended and procedural hiding rules, and scriptlets. Overlay detection
moved into scope with decision 0003, new-tab observation with decision
0004, filter-list blocking with decision 0005, element hiding with
decision 0006, Inspect Mode with decision 0007, pop-up blocking with
decision 0009, the user-managed destination blocking list (blocked sites)
with decision 0010, notification requests and the Allow-button rule with
decision 0011, download checks with decision 0012, the activity record and
dashboard with decision 0013, reports and their export with decision 0014,
the Page Scan Report with decision 0015.
Blocking or answering
notification prompts stays out (decision 0011 §10), and so does opening,
cancelling or blocking a download (decision 0012 §10). Sending, uploading
or printing a report stays out, and so do full page addresses in any
report (decision 0014 §10, decision 0015 §10). Uploading a file, looking
up a fingerprint, unpacking an archive and a desktop scanner stay out of
the file check (decision 0047 §2, §8). Fixing the integration
review's flags, pushing or publishing, and the Chrome pass stay out of
decision 0016 (§10).

## Review workflow

Each phase lands as its own branch and commit(s), reviewed before merging to `main`
— not all at once at the end. When reviewing a phase:

1. Check it against the four hard boundaries above before anything else.
2. Check the manifest permission ledger is updated if `manifest.json` changed.
3. Check scanner/detection/risk separation wasn't blurred (see above).
4. Check any new user-facing copy against the calibrated-language rule.
5. Load unpacked in Brave (the verification browser, per decision 0002 §1)
   and smoke-test before approving — on real sites and on
   `tests/fixtures/smoke-page.html`, `tests/fixtures/base-page.html`, `tests/fixtures/overlay-page.html`, `tests/fixtures/new-tab-page.html`, `tests/fixtures/clobber-page.html`, `tests/fixtures/blocking-page.html`, `tests/fixtures/hiding-benchmark.html`, `tests/fixtures/inspect-page.html`, `tests/fixtures/popup-page.html`, `tests/fixtures/blocked-sites-page.html` and `tests/fixtures/notification-page.html`, `tests/fixtures/download-page.html`, `tests/fixtures/dashboard-page.html`, `tests/fixtures/report-page.html`, `tests/fixtures/scan-report-page.html`, `tests/fixtures/release-page.html`, `tests/fixtures/links-page.html`, `tests/fixtures/overlay-states-page.html`, `tests/fixtures/controls-page.html`, `tests/fixtures/forms-page.html`, `tests/fixtures/frames-page.html` and `tests/fixtures/file-check-page.html` (serving instructions are on the pages) — a phase that doesn't
   load is not done, regardless of how the code reads. At the end,
   WebSentinel's card on the extensions page has no Errors button; if it
   has one, press Errors and send a screenshot (decision 0052).
6. Only then: normal code review (naming, duplication, test coverage, etc).

## Style

Plain JavaScript, no build step, no framework (per the curriculum's own scope —
Node/React/Vue are explicitly out of scope for this milestone). One exception,
decided in decision 0005: the filter-list rulesets are generated data, made
by `tools/filter-lists/convert.js` and committed; the extension still loads
plain files. `tools/filter-lists/refresh.js` downloads newer lists on the
maintainer's machine and reconverts them (decision 0005 §6's 2026-10-20
amendment). The extension itself never fetches them. Decision 0038 adds a
second: the list of link-shortening services,
`extension/detection/shortener-hosts.js`, made by
`tools/shortener-list/convert.js` from the bundled download and refreshed
the same way, by `tools/shortener-list/refresh.js`. Tests use Node's
built-in test runner — a testing-only dependency, not a build step for the extension
itself. `detection/` and `risk/` are tested directly as pure functions. `scanner/` and
`popup/` are tested by running the real files in a `node:vm` sandbox against a
minimal fake DOM (`tests/helpers/`), and the service worker by importing it after
installing a fake `chrome` global; that's regression coverage, not a substitute
for the browser smoke test. Each page in `tests/fixtures/` is both a manual
smoke-test page and the input to its own test (`smoke-page.html` →
`tests/smoke-page.test.js`, `base-page.html` → `tests/base-page.test.js`,
`overlay-page.html` and its `overlay-cases.js` → `tests/overlay-page.test.js`,
`new-tab-page.html` and its `new-tab-cases.js` → `tests/new-tab-page.test.js`,
`clobber-page.html` → `tests/clobber-page.test.js`,
`blocking-page.html` → `tests/blocking-page.test.js`,
`hiding-benchmark.html` → `tests/hiding-benchmark.test.js`,
`inspect-page.html` and its `inspect-cases.js` → `tests/inspect-page.test.js`,
`popup-page.html` and its `popup-cases.js` → `tests/popup-page.test.js`,
`blocked-sites-page.html` and its `blocked-sites-cases.js` → `tests/blocked-sites-page.test.js`,
`notification-page.html` and its `notification-cases.js` → `tests/notification-page.test.js`,
`download-page.html` and its `download-cases.js` → `tests/download-page.test.js`,
`dashboard-page.html` → `tests/dashboard-fixture.test.js`,
`report-page.html` → `tests/report-fixture.test.js`,
`scan-report-page.html` and its `scan-report-cases.js` → `tests/scan-report-fixture.test.js`,
`release-page.html` → `tests/release-fixture.test.js`,
`links-page.html` and its `links-cases.js` → `tests/links-page.test.js`,
`overlay-states-page.html` and its `overlay-states-cases.js` → `tests/overlay-states-page.test.js`,
`controls-page.html` and its `controls-cases.js` → `tests/controls-page.test.js`,
`forms-page.html` and its `forms-cases.js` → `tests/forms-page.test.js`,
`frames-page.html` and its `frames-cases.js` → `tests/frames-page.test.js`,
`file-check-page.html` and its `file-check-cases.js` → `tests/file-check-page.test.js`) —
change them together. Every fixture file must name only this machine or a
reserved name; `tests/fixture-destinations.test.js` checks each address
(decision 0018 §3). The fixtures are served by `node tests/serve.js`
(tested by `tests/serve.test.js`), not by `python3 -m http.server`.
