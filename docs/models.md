# WebSentinel — Data Model Contracts

This is the conceptual contract for WebSentinel's data shapes, per Lessons 7.2.1
(Findings) and 7.2.2 (Other WebSentinel Models). It is documentation, not code —
those two lessons are explicitly Foundation Lessons that say not to add production
model files until an implementation lesson needs them. Concrete files land where
noted under "Implemented in."

The point of writing this down now, before any of it is code: every later phase
(scanner, detection, risk engine, popup) needs to agree on these shapes to talk to
each other. Deciding them once, here, means Phase 4's scanner and Phase 6's
detection rules aren't improvising incompatible shapes independently.

## The pipeline these models sit in

```text
Observation → Signal → Detection Rule → Finding → Risk Assessment → Explanation
                                                        ↓
                                              (Interaction / Navigation
                                               provide context alongside
                                               Observation where relevant)
```

- **Observation** — objectively observable, not yet interpreted.
- **Signal** (optional) — an observation interpreted as potentially security-relevant.
  Only introduced where a detection rule's interpretation logic is reused across
  more than one rule; not created speculatively (per 7.2.2 — don't over-model).
- **Interaction** — a user interaction event, when a rule needs that context.
- **Navigation** — a navigation event (from/to), when a rule needs that context.
- **Finding** — the structured, explainable result of a detection rule.
- **Risk Assessment** — the Risk Engine's combination of findings.
- **Explanation** — the human-readable presentation of a Finding, owned by
  popup/ (Phase 7), not a data model of its own. Per Lesson 10.5.1: a Finding
  is machine-readable evidence (`type`/`severity`/`reasons`); an Explanation
  is what the popup renders from it for a person to read. Keeping this
  distinction named matters for the same reason the scanner/detection
  separation matters — the popup turning `reasons` into prose is not the
  same job as detection deciding what `reasons` are, and conflating them
  would blur CLAUDE.md's "the popup presents; it does not scan, score, or
  detect" rule.

Every shape below is a **plain JavaScript object literal** — no classes, no
build step, consistent with the project's "no framework for the MVP" scope
(`docs/architecture.md`).

---

## Observation

**Purpose:** what was observed, with zero interpretation.
**Owner:** scanner/ (Phase 4).
**Consumed by:** detection/ (Phase 6).
**Implemented in:** Phase 4, as the scanner's actual return shape — the exact
fields depend on what each scanner (link/button/form) collects, so this is
finalized there rather than guessed here.

```javascript
{
  property: "opacity",   // what was measured
  value: 0.02            // its value -- no judgment attached
}
```

Rule: an Observation never contains a verdict field (`suspicious`, `malicious`,
`risky`). If a scanner needs to express that, it has drifted into detection's job
— see CLAUDE.md's scanner/detection separation rule.

**Link observation, as implemented** (`scanner/link-scanner.js`). Every link
rule in `detection/` takes one of these. Recorded here because three rules now
depend on it:

```javascript
{
  text: "paypal.com",                 // visible text, trimmed
  url: {                              // null if href is missing/unparseable
    href,                             // without credentials, query, or fragment
    protocol, hostname, port, pathname,
    pathTruncated,                    // javascript: code cut at 100 characters
    hasQuery, hasHash, hasUrlCredentials  // whether those parts existed
  },
  destination: {                      // destination-classifier.js
    category: "cross-origin",         // same-origin | cross-origin | special-scheme | invalid
    isHttp: true,
    sameOrigin: false
  },
  signals: [{ type, reason }],        // url-heuristics.js; [] means none fired
  hasDownloadAttribute: false,        // <a download> present at all
  downloadFilename: null,             // its value if non-empty, else null
  target: "_blank",                   // raw attribute, or null
  effectiveTarget: "_blank",          // the target the browser uses: the link's own,
                                      // else the first <base target>; null = this tab
                                      // (decision 0028)
  targetsFrame: false,                // that target is the name attribute of an
                                      // <iframe>/<frame> on this page (decision 0032)
  rel: ["noopener"]                   // lowercase tokens, [] if absent
}
```

The whole scan result (`scanner/scanner.js`'s `scanPage()`) wraps these:

```javascript
{
  page: { host: "youtube.com", protocol: "https:" },  // host only, never path/query
  viewport: { width: 1440, height: 900 },             // innerWidth/innerHeight (Phase 8)
  elementCount: 4654,
  links: [ /* link observations, above */ ],
  buttons: [...], forms: [...], iframes: [...],
  overlays: [ /* overlay observations, below */ ],    // Phase 8
  hitTests: [ /* hit tests, below */ ],               // Phase 8, step 2
  newTabs: [ /* new-tab log entries, below */ ],      // Phase 9
  notificationRequests: [ /* request log entries, below */ ],  // Phase 18
  notificationPermission: "default"   // Notification.permission: "granted" | "denied" |
                                      // "default", or null without the API (Phase 18)
}
```

**Iframe observation, as implemented** (`scanner/iframe-scanner.js`). One per
`<iframe>` in the document, hidden ones included. The frame's own page is
never read. The box, the three styles and `coveredControls` were added with
decision 0037, for the frame rule (`detection/frame-over-page-rule.js`):

```javascript
{
  src: "https://consent.example/dialog",  // the src property, without credentials,
                                          // query or fragment; null with none
  title: "Consent",                       // the title attribute's text
  sandbox: [],                            // the sandbox tokens
  hasSrcdoc: false,                       // whether it has srcdoc; never its text
  rect: { left: 0, top: 0, width: 1440, height: 900 },  // getBoundingClientRect(),
                                          // viewport-relative; all 0 when hidden
  opacity: "1",                           // getComputedStyle(), as the browser reports it
  visibility: "visible",                  // getComputedStyle()
  pointerEvents: "auto",                  // getComputedStyle()
  coveredControls: ["button", "a"]        // the tags of the hit tests (below) whose
                                          // `coveredBy` names this frame: the click at
                                          // the control's centre would go to it; [] none
}
```

Inspect Mode sends the worker a selected frame's observation without its
`title` and `sandbox`, the rule's inputs only, with `coveredControls` from
its own hit tests (decision 0037 §3d).

**Overlay observation, as implemented** (`scanner/overlay-scanner.js`, Phase 8,
decision 0003). One per element with a non-zero box, uncapped:

```javascript
{
  tagName: "div",              // lowercased
  opacity: "0.02",             // getComputedStyle(), as the browser reports it
  pointerEvents: "auto",       // getComputedStyle()
  visibility: "visible",       // getComputedStyle(); added 2026-10-10 (decision 0003 §5)
  rect: { left: 0, top: 0, width: 1440, height: 900 },  // getBoundingClientRect(), viewport-relative
  paint: {                     // only for elements a hit test names (decision 0003 §5a)
    backgroundColor: "rgba(0, 0, 0, 0)",
    hasBackgroundImage: false, hasBorder: false, hasOutline: false,
    hasBoxShadow: false, hasBackdropFilter: false,
    hasPseudoContent: false,   // ::before or ::after content
    childElementCount: 0,
    hasText: false             // non-blank text of its own
  }
}
```

Nothing else: no text, id, class or attribute values. `analyzer/overlay-analyzer.js`
turns one of these plus the viewport into signals (`nearlyTransparent`,
`acceptsPointerEvents`, `coversMostViewport`, plus `notHiddenByVisibility`,
`interceptedControls` and `hitTestMismatch`, keeping `opacity` and
`coverageRatio`); `detection/click-interception-rule.js` decides.

**Hit test** (`scanner/overlay-scanner.js`, Phase 8 step 2). One per
interactive element (`a[href]`, `button`, non-hidden `input`, `select`,
`textarea`) whose centre is inside the viewport:

```javascript
{
  tagName: "button",
  coveredBy: [12]      // positions in `overlays` of the element document.elementFromPoint()
                       // returned at the centre and its ancestors, up to one that also
                       // contains the control; [] = the click reaches the control;
                       // null = the browser returned nothing. Where one of
                       // WebSentinel's own elements lies (a layer over a frame
                       // while inspecting, decision 0025; until decision 0026, the
                       // panel), the element is the first one under the point that
                       // isn't WebSentinel's (decision 0020)
}
```

The rule's overlay is at position `index` in `overlays`. It is passed as the
third argument by `collect-findings.js`, and the overlay intercepts a control
when `coveredBy` includes that index.

**New-tab log entry** (`scanner/new-tab-observer.js`, Phase 9, decision 0004).
One per tab opened from this page since it loaded, uncapped, in the order the
worker reported them. Kept in the page document's memory, not in storage:

```javascript
{
  press: {                     // the last trusted press before the tab, or null if none yet
    kind: "pointer",           // "pointer" (pointerdown, click) | "key" (keydown)
    button: 0,                 // MouseEvent.button for a pointer press; null for a key
    modifiers: false,          // Ctrl, Meta, Shift or Alt held. The key itself is never read.
    tagName: "img",            // the pressed element (composedPath()[0]), lowercased
    link: null,                // nearest a[href]/area[href] on the path: { target }, its
                               // own target or else <base target>, or "" -- else null
    control: null,             // tag of the nearest button/input/select/textarea/
                               // label/summary/option on the path, or null
    submitTarget: null         // for a submit control in a form: formtarget, else the
                               // form's target, else <base target>; else null
  },
  ageMs: 35,                   // press to log entry, whole ms; null when press is null
  closed: null                 // { list: "easylist" } when WebSentinel closed the tab as a
                               // pop-up (decision 0009 §5); added 2026-10-19
}
```

No text, address, id, class or key value. The worker names the new tab's id
in its two messages so the observer can pair them; the id isn't reported. `detection/new-tab-after-press-rule.js`
applies the time window and decides.

**Notification request log entry** (`scanner/notification-request-observer.js`,
Phase 18, decision 0011 §3). The page called `Notification.requestPermission()`
or `pushManager.subscribe()`, seen through `scanner/notification-request-hook.js`
in the page's own world. Calls before any press share one entry; calls after
the same press share that press's entry. Kept in the page document's memory:

```javascript
{
  atMs: 2105,                  // the first call, ms since the page started loading
  count: 3,                    // calls this entry stands for
  press: {                     // the last trusted press before it (new-tab-observer.js's
    kind: "pointer",           // record), or null if none yet
    tagName: "button",
    control: "button"
  },
  ageMs: 40,                   // press to the first call, whole ms; null without a press
  allowControl: {              // the pressed button or link, if labelled like Allow, as the
    tagName: "button",         // Allow-button check saw it when the page asked; else null
    pretextLabels: ["continue-gate"]
  }
}
```

No text, address or argument of the call. `detection/notification-request-rule.js`
applies the one-second window and decides.

**Allow-type control** (`scanner/allow-control-scanner.js`, Phase 18,
decision 0011 §6). Only Inspect Mode makes one, as `allowControls` (empty or
one entry) beside its other observations, with the site's
`notificationPermission` (null unless there's an entry):

```javascript
{
  tagName: "button",           // "button" | "a": only those can be Allow-type
  pretextLabels: ["verification"],  // of "download", "verification", "continue-gate",
                               // from the nearest container of three that matched
  requestAfterPressMs: 12      // soonest call after a press on this element, or null
}
```

The scanner reads the control's and up to three containers' `innerText`,
matches it and drops it: no page text is in the result (Lesson 10.12.2 §8).
`detection/allow-pretext-rule.js` decides.

**Form observation, as implemented** (`scanner/form-scanner.js`):

```javascript
{
  action: "https://accounts.example/login",  // resolved; the page itself if no action attribute;
                                             // stored without credentials, query, or fragment
  method: "post",                            // get | post | dialog
  target: "",                                // raw attribute, "" if absent
  controlCount: 2,
  hasPasswordField: true,                    // type "password", or autocomplete current-/new-password -- never its value
  hasPaymentCardField: false,                // autocomplete "cc-…" (added 2026-10-09)
  hasOneTimeCodeField: false,                // autocomplete "one-time-code" (added 2026-10-09)
  destination: { category, isHttp, sameOrigin },
  submitters: [                              // submit controls overriding action or method
    { action: "https://collector.example/post", method: "post", destination: { ... } }
  ],
  rel: ["opener"],                           // the form's rel, lowercase tokens (decision 0032)
  submissionTargets: [                       // where each submission opens (decision 0032): the
    { action, method, destination,           // form's own first, then each submit control setting
      effectiveTarget: "pay-window",         // formaction, formmethod or formtarget; its formtarget,
      targetsFrame: false,                   // else the form's target, else <base target>, else null
      viaSubmitButton: false }
  ]
}
```

`submitters` holds only submit controls that carry `formaction` or
`formmethod`, each with its *effective* action, method, and destination.
They're found across the document and matched through `.form`, not taken
from `elements`: MDN says `elements` omits `<input type="image">`, and a
button outside the `<form>` can belong to it through `form="…"`. Both form
rules check every submission (`detection/form-submissions.js`), skipping
any whose method is `dialog`.

The list is not capped. Lesson 10.11.3 §2 caps its own, but counts every
button before cutting the examples; here the rules read the list itself, so
a cap would hide destinations from them. A cap tried on 2026-10-09 let five
decoy buttons push a password form's real `http:` destination out, and the
form produced no finding (`docs/phases.md`).

`action`, `method`, `target` and the control list are read through
`HTMLFormElement.prototype`'s getters, because a control named `action` (common
on WordPress) otherwise shadows the form's own property. See the scanner's
header.

Link rules take `(link)`. Form rules take `(form, { page })`, because
"does this post somewhere other than here?" needs the page.

Every stored URL (link `url.href`, form `action`, each submitter's
`action`, iframe `src`) goes through `sanitizedHref()` in
`scanner/url-utils.js`. It clears credentials, query string and fragment on a
copy, following Lesson 10.4.1 §3 and §6: "`url.href` contains *all* of it".
Whether a link's URL had those parts is kept as booleans. The path is kept,
since the download rule needs file extensions, with two exceptions where
the "path" is a payload rather than a location:

- **`data:`** keeps only its media type (`data:text/plain;base64`). No rule
  needs the content.
- **`javascript:`** keeps its code, so detection can tell a placeholder
  (`javascript:void(0)`) from code that runs. The code is taken from the
  whole href, because the URL parser files anything after `?` or `#` under
  search and hash even here. It's capped at 100 characters, and
  `pathTruncated` records the cut, so detection never treats a cut-off
  script as a placeholder.

`page` carries only host and protocol. A full URL's path and query string can
contain session tokens (hard boundary #1), and the popup only needs to name the
page.

`hasDownloadAttribute` is recorded whether or not the browser would honour it.
Per MDN, `download` only takes effect on same-origin, `blob:`, and `data:`
URLs, but applying that rule is interpretation, so `detection/` does it.

---

## Finding

**Purpose:** the structured, explainable result of one detection rule.
**Owner:** detection/ (Phase 6).
**Consumed by:** risk/ (Phase 6) and popup/ (Phase 7).
**Implemented in:** Phase 6, per Lesson 10.5.3 (Creating Findings) — this is
the shape the whole MVP pipeline is built around, so it's pinned here first.

```javascript
{
  type: "possible-click-interception",   // detection category, not a verdict
  severity: "medium",                    // "low" | "medium" | "high"
  score: 65,                             // numeric contribution to risk (see below)
  reasons: [                             // evidence, in plain language
    "Element covers most of the viewport",
    "Element has very low opacity",
    "Element can receive pointer events"
  ],
  count: 4                               // how many elements this stands for
}
```

### `count` and aggregation

A detection rule examines one element and returns a Finding with `count: 1`
(`createFinding()`'s default — rules don't pass it). The exception is
`notification-permission-request` (Phase 18): one log entry can stand for
several calls, and its `count` is the number of calls, so the popup's
"· 3 requests" counts them. Before Findings reach
risk/ or popup/, `detection/aggregate-findings.js` collapses them to **one
Finding per type** for the whole page: `count` sums, `reasons` merge with
exact-duplicate text removed, and `severity` becomes the highest seen for
that type (not an average — one high-severity element among thirty low ones
is still a high-severity observation, and averaging would hide exactly the
element that matters most).

This exists because rules are element-scoped and pages are large. The
2026-09-29 smoke test found real pages with 700 links. Without aggregation,
any rule that fires on ordinary links emits hundreds of Findings, the risk
engine sums them all against its cap of 100, and the score pins there — a
page with three common-case matches and a page with three serious ones both
read as 100. The popup would also render hundreds of near-identical entries.
Aggregating means each type contributes its severity weight exactly once,
and magnitude is carried by `count` where it can be read separately from
severity.

**Consequence to keep in view while only one rule exists:** every Finding
today has type `suspicious-url-structure`, so the pipeline can currently
only return a score of 0, 10, 25, or 40. That is the design working as
intended — the range widens as each new rule type lands — but it does mean
the score is coarse until the other MVP finding types are built.

Hard rules (from CLAUDE.md's calibrated-language boundary and the privacy
boundary in `docs/decisions/0001-mvp-scope-decisions.md`):

- `reasons` describes **observable evidence**, never a conclusion like "This page
  is dangerous" — that's not a reason, it's the thing `reasons` is supposed to
  justify.
- `type` is a detection category (`possible-click-interception`,
  `suspicious-form-destination`, `unexpected-navigation`) — never `"malicious"`.
- Never include the value of a sensitive field. If a rule needs to flag a
  password field, the finding says `"The form declares a password field."` — a
  structural fact — never the field's value. "Declares", not "contains":
  Lesson 10.11.3 §5 notes the markup supports no stronger claim.
- No UI concerns leak into a Finding (`popupColor`, `showPopup`, DOM references).
  The popup decides how to present `type`/`severity`/`reasons`; the Finding
  doesn't know popup.js exists.
- A rule returning `null` means "the evidence available didn't satisfy this
  heuristic" — not "this element is confirmed safe." Absence of a finding is not
  proof of absence of risk.

**MVP finding types** (scope: link/button/form scanning + URL/destination
analysis, per `docs/decisions/0002-constraint-envelope.md`'s Core MVP scope).
Current status:

| Type | Rule | Status |
| --- | --- | --- |
| `suspicious-url-structure` | `detection/url-structure-rule.js` | implemented (Phase 6) |
| `text-destination-mismatch` | `detection/text-destination-mismatch-rule.js` | implemented |
| `download-indicator-link` | `detection/download-indicator-rule.js` | implemented; since 2026-10-05 double extensions only, at medium (`docs/phases.md`) |
| `new-tab-opener-access` | `detection/new-tab-opener-rule.js` | implemented, **narrowed** from "new-tab navigation" — see below |
| `unencrypted-form-submission` | `detection/unencrypted-form-rule.js` | implemented (form rule) |
| `sensitive-form-other-host` | `detection/sensitive-form-other-host-rule.js` | implemented (form rule). Was `password-form-other-host` until 2026-10-09; now also payment-card and one-time-code fields |
| `possible-click-interception` | `detection/click-interception-rule.js` | implemented in Phase 8 (decision 0003): three signals and not `visibility: hidden` give medium; high when the browser's hit test sends a link's, button's or form field's click to it |
| `new-tab-after-press` | `detection/new-tab-after-press-rule.js` | implemented in Phase 9 (decision 0004): a tab opened within 1,000 ms of a plain press; medium on nothing interactive, low on a same-tab link, nothing for new-tab links and submissions, other form controls, modifier keys or other buttons. Its `count` counts tabs, not elements |
| `other-site-frame-over-page` | `detection/frame-over-page-rule.js` | implemented in Phase 44 (decision 0037, MVP line 10): a frame from another site's http(s) address (not srcdoc), more than 70% of the window inside it, opacity 0.1 or more, taking clicks, with at least one link's, button's or field's centre sent to it by the hit test; medium. Also run on a frame selected in Inspect Mode |
| `shortened-link` | `detection/shortened-link-rule.js` | implemented in Phase 45 (decision 0038, MVP line 6): an http(s) link with a path, whose host is on PeterDaveHello/url-shorteners' list (bundled as `detection/shortener-hosts.js`) or a subdomain of a listed domain, and isn't the page's own site; low. Nothing is resolved or fetched |
| external destination | — | **not planned as its own rule** |

`external-destination` is deliberately not on the roadmap as a standalone
rule. `url-structure-rule.js`'s own header sets out the reasoning: treating
cross-origin alone as suspicious is the noisy heuristic the project chose not
to build, and `destination-classifier.js` already records cross-origin as a
neutral fact. If it earns a place later it belongs as a modifier that raises
an existing finding's severity, not as a finding of its own.

"New-tab navigation" was narrowed the same way. A link opening a new tab is
protected by default — per MDN, `target="_blank"` implies `rel="noopener"` —
so "opens a new tab" on its own describes most outbound links and isn't
evidence. The rule reports only a page explicitly opting back in with
`rel="opener"` on a cross-origin `target="_blank"` link, which gives the opened
page a `window.opener` reference to the original tab. Overlay detection
(`possible-click-interception`) was deferred by decision 0002 and brought into
scope by decision 0003.

---

## Risk Assessment

**Purpose:** the Risk Engine's combination of findings into an overall result.
**Owner:** `extension/risk/risk-engine.js` (Phase 6, Lesson 10.5.2).
**Consumed by:** the full-report page, through the stored scan record below.
The popup gets only `score`.
**Implemented in:** Phase 6. The shape below is what `calculateRisk()` actually
returns, per Lesson 10.5.2 — it supersedes the placeholder shape this section
speculated in Phase 3 (see "Course correction" below).

```javascript
{
  score: 65,                    // sum of finding severity weights, capped at 100
  contributions: [              // one entry per input finding, in order
    { type: "suspicious-url", severity: "medium", points: 25 },
    { type: "possible-click-interception", severity: "high", points: 40 }
  ]
}
```

Rule: a Finding's `score` field (its own contribution, per the Finding section
above) is not the same number as the Risk Assessment's overall `score` — don't
assume `finding.score === overall score` (7.2.2's explicit warning). Severity
weights (`low: 10, medium: 25, high: 40`) are a heuristic engineering choice,
tunable by design (Lesson 10.5.2 §4: "if testing later shows `medium` should
be worth 20 instead of 25, there's exactly one line to change") — and live
in one place (`SEVERITY_WEIGHTS` in risk-engine.js) so they can be retuned
without touching detection rules. `score` is explicitly **not** a probability
of maliciousness (Lesson 10.5.2 §2) and saturates at 100 rather than growing
unbounded (§3) — which is exactly why `contributions` is never dropped:
a saturated score alone can't distinguish 3 high-severity findings from 12.

**Course correction:** this section originally (Phase 3) speculated a
`{score, severity, findingCount}` shape before Lesson 10.5.2 was read. That
guess is replaced here rather than kept alongside the real one, per the
project's own "avoid redundancies" instruction — a superseded placeholder
sitting next to the real shape would just be confusing, not historical
record worth preserving. The actual lesson doesn't produce an overall
`severity` bucket for the Risk Assessment (only per-finding severity, inside
`contributions`). The current Lesson 10.5.2 defines no score-range labels at
all, and Lesson 10.9.2 §4 later labels findings by severity ("High concern")
rather than by score range, so no overall bucket is invented here.

---

## Scan record and popup summary

**Purpose:** what the service worker keeps for the full-report page, and the
smaller message it sends the popup. Added 2026-10-06 with the summary popup
(`docs/phases.md`).
**Owner:** `extension/background/service-worker.js`, with
`extension/storage/scan-store.js` building and storing the record.
**Consumed by:** `report/report.js` and `report/report-export.js` read the
record from `chrome.storage.session`, and so does the dashboard
(`dashboard/dashboard-data.js`, for the Page Scan Report, decision 0015);
`popup/popup.js` gets the summary.

The **scan record**, stored under `scan:<tabId>`, one per tab and replaced by
each new scan:

```javascript
{
  scannedAt: 1791288000000,                 // Date.now() when analysed
  page: { host: "localhost:8000", protocol: "http:" },
  counts: { elements: 300, links: 42, buttons: 7, forms: 13, iframes: 1 },
  findings: [ /* Findings as above, with reasons */ ],
  risk: { score: 100, contributions: [ /* as above */ ] }
}
```

How much a finding keeps (decision 0036): its first 25 reasons
(`MAX_REASONS_KEPT`), each at most 1,000 characters (`MAX_REASON_LENGTH`),
a longer one shortened in the middle (decision 0041): its first 498
characters, "...", and its last 499, without splitting a pair of code
units, so the rule's explanation, which comes last, stays.
When reasons were left out, the finding also holds their number:

```javascript
{ type: "download-indicator-link", severity: "medium", score: 25, count: 2000,
  reasons: [ /* the first 25 */ ], reasonsNotKept: 1975 }
```

Only the stored copy is cut: detection and the score use the findings as the
rules returned them, and the popup summary reads no reasons. The full
report page says "WebSentinel kept the first 25 reasons. 1,975 more like
these weren't kept." under such a finding's reasons, and the Page Scan
Report says the same in a note. No limit on the number of tabs (§3c).

No raw observations are kept. It lives in `chrome.storage.session`: memory
only, closed to content scripts by default, removed when its tab closes, and
cleared when the extension reloads or the browser restarts. Incognito tabs
are never stored (Lesson 10.10.3 §4).

The **popup summary**, the service worker's reply to `scan-page`. It holds
what the popup shows and nothing more (Lesson 9.4.1 §9):

```javascript
{
  type: "scan-response",
  tabId: 7,
  report: "saved",          // or "private-window", or "not-saved" (storage failed)
  page: { host: "localhost:8000", protocol: "http:" },
  counts: { elements: 300, links: 42, buttons: 7, forms: 13, iframes: 1 },
  score: 100,
  findings: [ { type: "suspicious-url-structure", severity: "high", count: 3 } ]
}
```

Failures reply `{ type: "scan-error", message }` with one of the service
worker's fixed messages, never text from the page.

---

## Blocked sites (Phase 17, decision 0010)

**Stored** in `chrome.storage.local` (`blocking/blocked-sites-store.js`),
locked to extension pages and the worker:

```javascript
{
  blockedSites: ["blocked.localhost", "example.com"],  // hostnames the person typed,
                                                      // normalised; at most 50
  blockedSiteAction: "warn"                           // "warn" (default) or "stop"
}
```

Nothing else is stored: no address, no count of blocks, no log. Three
places write it, all under the same Web Lock: the settings page, the
popup's "Block <site>" and Undo (decision 0010's 2026-10-24 amendment),
and the worker, when the warning page asks it to stop blocking a site.

**The warning page's messages** to the worker,
`{ type: "blocked-site-warning", request }`, with `request` one of:
- `"open"`, answered `{ ok: true, state }`;
- `"go-back"`;
- `"open-once"`;
- `"stop-blocking"`.

Each is answered `{ ok }`, or `{ ok: false, reason: "sender" | "state" |
"error" }`. `state` is `"warn"`, `"stop"`, `"not-listed"` or `"invalid"`,
decided from the page's own address (`sender.url`'s fragment) and the
current list. The page renders `"framed"` itself.

**The rules** (`buildBlockedSiteRules()`), dynamic, with ids 900001–900004:

| Rule | Priority | Condition |
| --- | --- | --- |
| Redirect to `warning/warning.html#<address>` | 200 | `regexFilter` `^https?://.*`, `requestDomains`: the list; `main_frame` |
| Redirect without a user name or password, to `warning/warning.html?credentials#<the rest>` (decision 0053) | 201 | `regexFilter` `^(https?://)[^/?#]*@(.*)$`, `requestDomains`: the list; `main_frame` |
| Block | 200 | `requestDomains`: the list, `excludedInitiatorDomains`: the list; `sub_frame` |
| Allow (open once, only with `"warn"`) | 300 | `requestDomains`: the list, `initiatorDomains`: the extension's id; `main_frame` |

## Download checks (Phase 19, decision 0012)

**A download observation** (`downloads/download-watch.js`'s `observeDownload()`),
from a completed `DownloadItem`, read once in the worker. Each value is a
lowercase extension the file-type table (`detection/file-types.js`) lists,
or `null`:

```javascript
{
  addressExtension: "mp4",   // the last extension of the address's path (DownloadItem.url,
                             // "before any redirects"); http(s) only
  fileExtension: "exe",      // the saved file's last extension
  innerExtension: null,      // the one before it ("report.pdf.exe" -> "pdf"); Chrome's
                             // " (1)" copy number removed first
  press: { ageMs: 120, kind: "pointer", tagName: "a" }   // only when placed on a page
}
```

**A tab's answer** to `{ type: "download-press-query" }`
(`scanner/download-press-reply.js`), when the download starts:
`{ type: "download-press", press: null }`, or, with a trusted press in the
last 5 seconds, `press: { ageMs, kind: "pointer" | "key", tagName,
startedAt }`. `tagName` is the link or form control on the press's path, or
the pressed element; `startedAt` is the page's `performance.timeOrigin`.

**Kept in `chrome.storage.session`:**

```javascript
{
  "downloads:checked": 3,                       // completed downloads checked
  "downloads:pending": [{ id: 12, placement }], // placed downloads still running; at most 20
  "downloads:findings": [                       // only downloads with a finding; at most 20
    {
      id: 12,                                   // the browser's download id, for "Show in folder"
      at: 1761468720000,                        // when it finished
      observation: { addressExtension, fileExtension, innerExtension },
      placement: { tabId: 7, startedAt: 1761468700123.4, press: { ageMs, kind, tagName } }  // or null
    }
  ]
}
```

No file name, path, address, MIME type, `danger` label, or page address.
The popup asks `{ type: "download-checks" }` and gets
`{ type: "download-checks", enabled: false }` or `{ enabled: true, checked,
findings: [{ id, at, exists, finding }] }`, newest first. A page scan adds
the findings placed on that tab's current page (same `tabId` and
`startedAt`) as `downloads` observations; the page itself never sends any.

---

## File check (Phase 54, decision 0047)

**A file observation** (`file-check/file-reader.js`'s
`readFileObservation()`), from one file the person chose or dropped on the
file check page. Held in that page's memory only; never stored, sent or
recorded:

```javascript
{
  readable: true,              // false (with name and size only) when not even its start could be read
  name: "invoice.pdf",         // File.name, the file's own text: shown with showElementText(), quoted
                               // in a reason only as an archive entry's name is (below)
  size: 2048,
  kind: "windows-program",     // how it starts, or for a few kinds ends (below): an id of detection/file-kinds.js, or null
  archive: null | { readable: false } | {
    readable: true,
    namesHidden: false,        // the first local header's flag bit 13: the names are hidden
    entries: [{ name: "photos/invoice.pdf.exe", encrypted: false, folder: false }],  // at most 100,000
    entriesNotRead: 0,         // entries past the limits (100,000, or 16 MB of directory)
    officePackage: null | { macroProject: true | false | null },  // null: couldn't read its Content Types
    package: null | "android-app" | "java-archive" | "word-document" | "excel-workbook" | "powerpoint-presentation"
           | "odf-text" | "odf-spreadsheet" | "odf-presentation" | "epub",  // decisions 0048 §3.2, §3.4 and 0049 §3.2
    hiddenAfter: 0                 // bytes before the archive: 0 when the file starts as a ZIP (decision 0049 §3.1)
  },
  fingerprint: { sha256: "ce79..." } | { skipped: "too-large" | "unreadable" }  // over 256 MB: too large
}
```

`archive` is there only for a file that starts like a ZIP, or an empty
ZIP. Nothing in an archive is unpacked; an Office package's Content Types
stream is the one entry decompressed, capped at 256 KB in and 1 MB out,
and an OpenDocument or EPUB package's first entry is read only when it's
stored. `kind` is read from the first 4,096 bytes; for ISO 9660, the 5
bytes at 32,769 (decision 0048 §3.2); and for a DMG or a fixed VHD, the
last 512 bytes, whose kinds are marked `end: true` in `detection/file-kinds.js`
(decision 0049 §3.2). For a file that doesn't start as a ZIP, `archive` is
a ZIP found after other data, with `hiddenAfter` over 0, or null; when the
whole start matched nothing, `kind` is read from the bytes before the
archive (decision 0049 §3.1).

**Its findings** use the Finding shape above, from
`detection/file-findings.js`: `file-name-mismatch` and
`archive-name-mismatch` (medium), `hidden-archive` (decision 0049 §3.1),
`archive-password` and `office-macros` (low). `file-name-mismatch`'s last
reason names the part of the file its evidence came from (decision 0049
§3.2a). `archive-name-mismatch`'s `count` is how many entries matched; the
others count 1. They belong to no page: no risk score adds them up, and the
page shows each with its severity badge. Their names are in
`presentation.js`'s `FILE_FINDING_TYPE_LABELS`, which the activity record
and the reports don't read.

---

## Activity record (Phase 20, decision 0013)

**An activity event** (`models/activity-event.js`, after Lesson 10.10.1),
built only by `createActivityEvent()`, frozen:

```javascript
{
  type: "finding-created",     // "scan-completed" | "element-inspected" | "finding-created"
  level: "notable",            // from the type: "routine", or "notable" for a finding.
                               // Never `severity`, so the risk engine scores an event 0
  timestamp: 1761468720000,    // when it was built; not an order (events tie)
  details: {                   // only the keys the type allows:
    findingType: "text-destination-mismatch",   // labels, cut to 64 characters
    findingSeverity: "medium",
    source: "scan"                              // "scan" | "inspect"
  }
}
```

| Type | Details |
| --- | --- |
| `scan-completed` | counts: `elementCount`, `linkCount`, `buttonCount`, `formCount`, `iframeCount`, `riskScore` |
| `element-inspected` | labels `tagName`, `destinationCategory` (left out when there's none); counts `urlSignalCount` (a link only), `findingCount` |
| `finding-created` | labels `findingType`, `findingSeverity`, `source` |

A count the result didn't hold is left out, never 0. No page address,
element text, id, class, field value or finding reason has a key to go
in. The worker builds the events from what it computed
(`activity/activity-record.js`): a scan's record, or an inspection's
observations and findings. Inspect's message to the worker carries
`element: { tagName, destinationCategory }` for this, never the text.

**Kept** in `chrome.storage.session` under `activity:<tabId>`, oldest
first:
- the newest 200 per tab;
- removed when the tab closes;
- cleared by the dashboard's "Clear activity", which the worker does
  inside the store's queue (`storage/activity-store.js`);
- nothing for a private window.

**The dashboard** (`dashboard/`) reads it with one
`chrome.storage.session.get(null)`, through shape gates
(`dashboard-data.js`). It turns each stored field into a label from a
fixed table, "Other …" or "Not recorded" (`dashboard-summaries.js`). It
sends two requests:
- `{ type: "download-checks" }`, answered as for the popup;
- `{ type: "clear-activity" }`, answered `{ type: "activity-cleared",
  cleared }` only for the dashboard page's top frame.

---

## Report (Phase 21, decision 0014; Phase 22, decision 0015)

**A report** (`models/report.js`, after Lesson 10.17.1), built only by
`createReport(kind, generatedAt, sections)`, deeply frozen, or `null`:

```javascript
{
  schemaVersion: 3,                // 2: sections gained `summary` (2026-10-29);
                                   // 3: `evidence` and page-text values (2026-10-29)
  kind: "page-scan",               // "session-activity" | "tab-activity" | "page-scan"
  title: "Page Scan Report",       // from the kind's table, never the caller's
  generatedAt: 1761527289000,      // when the data was read, or null.
                                   // The only time in a report
  sections: [
    {
      id: "finding-1",             // [a-z][a-z0-9-]{0,31}, unique
      heading: "Link text names a different site",
      summary: ["Level Medium, on 1 part of the page."],  // plain-language
                                   // sentences, none starting with a digit; "In short"
                                   // has several
      facts: [
        { label: "Level", value: "Medium" },       // value: a safe integer >= 0,
        { label: "Site", value: { page: "shop[.]example" } }  // our own words, or
      ],                                           // page text as { page }
      evidence: ['The link text says "paypal[.]com", but the link goes to evil[.]example.'],
                                   // page text: a finding's reasons, at most 10.
                                   // Empty in the activity reports
      notes: ["Links that show one site and go to another can be used to …"]
    }
  ]
}
```

**Our own words** match `^[A-Za-z0-9"][A-Za-z0-9 .,:;'()"-]*$`: letters,
digits, space and `. , : ; ' ( ) - "`, with no trailing space. Nothing
outside that list is escaped; the report is refused. A summary must also
start with a letter or `"`.

**Page text** (decision 0015 §3), the only text a page chose, is a fact's
`{ page }` value or an item of `evidence`. It must arrive already made by
`preparePageText()` (`models/page-text.js`), and the model checks that by
preparing it again and requiring nothing to change. Prepared text is:
- printable ASCII, at most 300 characters; a longer text is shortened in
  the middle, its first 148 characters, "...", and its last 149, never
  splitting a code or a defanged dot (decision 0041);
- every other character written as its code, `[U+202E]`;
- whitespace runs as one space;
- defanged: `hxxp://`, `[.]` and `[@]`.

The Markdown format escapes every ASCII punctuation character in it.

**Limits:** 20 sections, and per section 6 summaries, 100 facts (80 until
decision 0038, whose 14th kind of finding made the largest Findings section
83), 10 evidence items and 16 notes; headings of 80 characters, texts of
300.

**Built** in the dashboard from its snapshot (`dashboard/report-builders.js`),
through `dashboard-summaries.js`. The activity reports hold the dashboard's
labels and counts only. The Page Scan Report holds one tab's stored scan
record, read by `readScanRecord()`, which prepares the site name and every
reason. **Written** as plain text, Markdown or PDF (`report-formats.js`,
`report-pdf.js`): each format rebuilds the report with `createReport()`
first. **Handed over** as `{ content, fileName, mediaType }`
(`report-preview.js`), with one of nine fixed names
(`websentinel-session-activity`, `websentinel-tab-activity` or
`websentinel-page-scan`, `.txt`, `.md` or `.pdf`). The content is
printable ASCII and line feeds only. Nothing about a report is stored.

---

## Interaction (context model, used only where needed)

**Purpose:** what the user did, when a detection rule needs that context (e.g.
comparing expected vs. actual navigation after a click).
**Owner:** content/ (wherever the interaction is observed).
**Implemented in:** not needed for the MVP's link/button/form scanning, which
is static-page analysis, not interaction-tracking. Introduced only if a later
phase (e.g. a post-MVP "what just happened" timeline) actually needs it — per
7.2.2's warning against over-modeling. Listed here for completeness since the
lessons introduce it, and so a future phase doesn't invent an incompatible shape.

```javascript
{
  type: "click",
  timestamp: 1732000000000
}
```

## Navigation (context model, used only where needed)

**Purpose:** a navigation event's source and destination.
**Owner:** content/ or background/, wherever navigation is observed.
**Implemented in:** not needed for MVP static scanning; same status as
Interaction above.

```javascript
{
  from: "https://example.test/page",
  to: "https://example.test/next"
}
```

---

## Why this file exists instead of empty `.js` stubs

Lessons 7.2.1 and 7.2.2 are explicit: these are Foundation Lessons, and the
main codebase should not be modified until a Project Implementation Lesson
(10.5.3 for Finding, the scanner lessons for Observation) actually needs the
shape. Writing the contract down here means Phase 4 and Phase 6 build to an
agreed shape without either (a) guessing independently or (b) an empty
`extension/models/` directory sitting unused for two phases, which is exactly
the premature-structure mistake Lesson 7.3.1 warns against.
